import { useMemo, useState } from 'react';
import { Backpack, Footprints, RefreshCw, ShieldAlert, Sparkles, Swords } from 'lucide-react';
import { KANTO_151, TYPE_COLORS } from '../../../core/data/kanto151';
import type { QuimePocketMonsterSave, QuimePocketSave } from '../../../core/types/vault';
import {
  applyStatusTick,
  attemptPokeredCatch,
  awardPokeredXp,
  calcPokeredDamage,
  checkCanActStatus,
  getMoveCategory,
  getMoveMaxPp,
  usePocketItemOnMonster,
  type PocketBagItemId,
  type StatusCondition,
} from '../../../shared/utils/pokeredEngine';
import { KantoSpriteRenderer, PokeballIconSvg } from '../modes/games/KantoSpriteRenderer';
import { casualSfx } from '../../../shared/utils/casualAudio';
import { QUIME_PALETTE } from './quimePixelSystem';
import { PixelBadge, PixelButton, PixelModal, PixelPanel, PixelProgressBar } from './QuimePixelUi';

export interface ActiveBattleEncounter {
  kind: 'wild' | 'trainer';
  trainerId?: string;
  trainerName?: string;
  trainerPortraitUrl?: string;
  badgeName?: string;
  isLegendary?: boolean;
  auraColor?: string;
  disableCatch?: boolean;
  phaseLabel?: string;
  rewardCoins: number;
  intro: string;
  enemyParty: QuimePocketMonsterSave[];
}

interface QuimePokeBattleModalProps {
  pocket: QuimePocketSave;
  encounter: ActiveBattleEncounter;
  onFinishBattle: (result: {
    pocket: QuimePocketSave;
    outcome: 'victory' | 'caught' | 'fled' | 'defeat';
    summaryMessage: string;
  }) => void;
}

const SPECIES_MAP = new Map(KANTO_151.map((s) => [s.id, s]));

const STATUS_BADGE: Record<StatusCondition, { label: string; color: string } | null> = {
  none: null,
  par: { label: 'PAR', color: '#EAB308' },
  brn: { label: 'QUE', color: '#F97316' },
  psn: { label: 'ENV', color: '#A855F7' },
  slp: { label: 'SON', color: '#38BDF8' },
  frz: { label: 'GEL', color: '#67E8F9' },
};

export function QuimePokeBattleModal({
  pocket,
  encounter,
  onFinishBattle,
}: QuimePokeBattleModalProps) {
  const [party, setParty] = useState<QuimePocketMonsterSave[]>(() =>
    pocket.party.map((m) => ({ ...m, movePps: [...m.movePps] }))
  );
  const [storage, setStorage] = useState<QuimePocketMonsterSave[]>(() => [...pocket.storage]);
  const [inventory, setInventory] = useState(() => ({ ...pocket.inventory }));
  const [seenIds, setSeenIds] = useState<string[]>(() => {
    const set = new Set(pocket.seenIds);
    encounter.enemyParty.forEach((e) => set.add(e.speciesId));
    return Array.from(set);
  });
  const [caughtIds, setCaughtIds] = useState<string[]>(() => [...pocket.caughtIds]);

  const [activeIdx, setActiveIdx] = useState<number>(() => {
    const idx = pocket.party.findIndex((m) => m.hp > 0);
    return idx >= 0 ? idx : 0;
  });
  const [enemyParty, setEnemyParty] = useState<QuimePocketMonsterSave[]>(() =>
    encounter.enemyParty.map((m) => ({ ...m, movePps: [...m.movePps] }))
  );
  const [enemyIdx, setEnemyIdx] = useState(0);
  const [tab, setTab] = useState<'moves' | 'bag' | 'party'>('moves');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string>(encounter.intro);
  const [hitTarget, setHitTarget] = useState<'player' | 'enemy' | null>(null);

  const playerMon = party[activeIdx];
  const enemyMon = enemyParty[enemyIdx];
  const playerSpecies = useMemo(
    () => (playerMon ? SPECIES_MAP.get(playerMon.speciesId) || KANTO_151[0] : KANTO_151[0]),
    [playerMon]
  );
  const enemySpecies = useMemo(
    () => (enemyMon ? SPECIES_MAP.get(enemyMon.speciesId) || KANTO_151[0] : KANTO_151[0]),
    [enemyMon]
  );

  const commitFinish = (
    outcome: 'victory' | 'caught' | 'fled' | 'defeat',
    summaryMessage: string,
    nextParty: QuimePocketMonsterSave[],
    nextStorage: QuimePocketMonsterSave[],
    nextInv: typeof inventory,
    nextCaught: string[]
  ) => {
    const defeatedTrainers =
      outcome === 'victory' && encounter.trainerId
        ? Array.from(new Set([...pocket.defeatedTrainers, encounter.trainerId]))
        : pocket.defeatedTrainers;

    const badgeNames =
      outcome === 'victory' && encounter.badgeName
        ? Array.from(new Set([...pocket.badgeNames, encounter.badgeName]))
        : pocket.badgeNames;

    onFinishBattle({
      outcome,
      summaryMessage,
      pocket: {
        ...pocket,
        party: nextParty,
        storage: nextStorage,
        seenIds,
        caughtIds: nextCaught,
        defeatedTrainers,
        badgeNames,
        badges: badgeNames.length,
        inventory: {
          ...nextInv,
          coins: nextInv.coins + (outcome === 'victory' ? encounter.rewardCoins : 0),
        },
      },
    });
  };

  const executeEnemyTurn = (
    currentParty: QuimePocketMonsterSave[],
    currentActiveIdx: number,
    currentEnemyParty: QuimePocketMonsterSave[],
    currentEnemyIdx: number,
    currentStorage: QuimePocketMonsterSave[],
    currentInv: typeof inventory,
    currentCaught: string[],
    prefixLog: string
  ) => {
    const enemy = currentEnemyParty[currentEnemyIdx];
    const pMon = currentParty[currentActiveIdx];
    if (!enemy || enemy.hp <= 0 || !pMon || pMon.hp <= 0) {
      setBusy(false);
      return;
    }

    const eSpecies = SPECIES_MAP.get(enemy.speciesId) || KANTO_151[0];
    const actCheck = checkCanActStatus(enemy);
    let updatedEnemy: QuimePocketMonsterSave = { ...enemy, status: actCheck.nextStatus };
    const updatedParty = [...currentParty];
    let turnLog = prefixLog;

    if (!actCheck.canAct) {
      const reasonMsg =
        actCheck.reason === 'par'
          ? `${enemy.nickname} está paralisado e não conseguiu agir!`
          : actCheck.reason === 'slp'
            ? `${enemy.nickname} está dormindo profundamente!`
            : `${enemy.nickname} está congelado!`;
      turnLog += ` ${reasonMsg}`;
    } else {
      const move = eSpecies.moves[Math.floor(Math.random() * eSpecies.moves.length)];
      const dmgRes = calcPokeredDamage(updatedEnemy, pMon, move);
      if (dmgRes.missed) {
        turnLog += ` ${enemy.nickname} usou ${move.name}, mas errou!`;
      } else if (dmgRes.healed > 0) {
        updatedEnemy = {
          ...updatedEnemy,
          hp: Math.min(updatedEnemy.maxHp, updatedEnemy.hp + dmgRes.healed),
        };
        turnLog += ` ${enemy.nickname} recuperou ${dmgRes.healed} HP!`;
      } else {
        casualSfx.zap();
        setHitTarget('player');
        setTimeout(() => setHitTarget(null), 260);
        const nextHp = Math.max(0, pMon.hp - dmgRes.damage);
        const nextStatus =
          dmgRes.appliedStatus && pMon.status === 'none' && nextHp > 0
            ? dmgRes.appliedStatus
            : pMon.status;
        updatedParty[currentActiveIdx] = { ...pMon, hp: nextHp, status: nextStatus };
        turnLog += ` ${enemy.nickname} usou ${move.name} (-${dmgRes.damage} HP).`;
        if (dmgRes.effectiveness >= 2) turnLog += ' Super efetivo!';
        if (dmgRes.effectiveness === 0) turnLog += ' Não teve efeito!';
      }
    }

    // End-of-turn status ticks
    const tickPlayer = applyStatusTick(updatedParty[currentActiveIdx]);
    updatedParty[currentActiveIdx] = tickPlayer.monster;
    if (tickPlayer.damage > 0) {
      turnLog += ` ${tickPlayer.monster.nickname} sofreu ${tickPlayer.damage} de dano de status!`;
    }

    const nextEnemyParty = [...currentEnemyParty];
    nextEnemyParty[currentEnemyIdx] = updatedEnemy;
    setParty(updatedParty);
    setEnemyParty(nextEnemyParty);
    setLog(turnLog);

    if (updatedParty[currentActiveIdx].hp <= 0) {
      const nextAlive = updatedParty.findIndex((m) => m.hp > 0);
      if (nextAlive >= 0) {
        setActiveIdx(nextAlive);
        setLog(
          `${turnLog} ${updatedParty[currentActiveIdx].nickname} desmaiou! Vai, ${updatedParty[nextAlive].nickname}!`
        );
        setBusy(false);
      } else {
        setTimeout(() => {
          commitFinish(
            'defeat',
            'Todos os seus Pokémon desmaiaram! Você correu para o Centro Poké.',
            updatedParty,
            currentStorage,
            currentInv,
            currentCaught
          );
        }, 900);
      }
      return;
    }

    setBusy(false);
  };

  const handleUseMove = (moveIdx: number) => {
    if (busy || !playerMon || !enemyMon) return;
    const move = playerSpecies.moves[moveIdx];
    if (!move) return;
    const currentPp = playerMon.movePps[moveIdx] ?? getMoveMaxPp(move);
    if (currentPp <= 0) {
      setLog(`Sem PP restante para ${move.name}!`);
      return;
    }

    setBusy(true);

    // Deduct PP
    const nextParty = [...party];
    const nextPps = [...playerMon.movePps];
    nextPps[moveIdx] = Math.max(0, currentPp - 1);
    let workingPlayer: QuimePocketMonsterSave = { ...playerMon, movePps: nextPps };

    const actCheck = checkCanActStatus(workingPlayer);
    workingPlayer = { ...workingPlayer, status: actCheck.nextStatus };
    nextParty[activeIdx] = workingPlayer;

    if (!actCheck.canAct) {
      const reasonMsg =
        actCheck.reason === 'par'
          ? `${workingPlayer.nickname} está paralisado e não conseguiu agir!`
          : actCheck.reason === 'slp'
            ? `${workingPlayer.nickname} está dormindo!`
            : `${workingPlayer.nickname} está congelado!`;
      setParty(nextParty);
      setLog(reasonMsg);
      setTimeout(() => {
        executeEnemyTurn(
          nextParty,
          activeIdx,
          enemyParty,
          enemyIdx,
          storage,
          inventory,
          caughtIds,
          reasonMsg
        );
      }, 600);
      return;
    }

    const res = calcPokeredDamage(workingPlayer, enemyMon, move);
    let turnLog = '';
    const nextEnemyParty = [...enemyParty];

    if (res.missed) {
      turnLog = `${workingPlayer.nickname} usou ${move.name}, mas errou!`;
    } else if (res.healed > 0) {
      workingPlayer = {
        ...workingPlayer,
        hp: Math.min(workingPlayer.maxHp, workingPlayer.hp + res.healed),
      };
      nextParty[activeIdx] = workingPlayer;
      turnLog = `${workingPlayer.nickname} usou ${move.name} e recuperou ${res.healed} HP!`;
    } else {
      casualSfx.zap();
      setHitTarget('enemy');
      setTimeout(() => setHitTarget(null), 260);
      const nextEnemyHp = Math.max(0, enemyMon.hp - res.damage);
      const nextEnemyStatus =
        res.appliedStatus && enemyMon.status === 'none' && nextEnemyHp > 0
          ? res.appliedStatus
          : enemyMon.status;
      nextEnemyParty[enemyIdx] = {
        ...enemyMon,
        hp: nextEnemyHp,
        status: nextEnemyStatus,
      };
      turnLog = `${workingPlayer.nickname} usou ${move.name}!`;
      if (res.isCrit) turnLog += ' Crítico!';
      if (res.effectiveness >= 2) turnLog += ' É super efetivo!';
      else if (res.effectiveness > 0 && res.effectiveness < 1) turnLog += ' Não é muito efetivo...';
      else if (res.effectiveness === 0) turnLog += ' Não teve efeito!';
    }

    setParty(nextParty);
    setEnemyParty(nextEnemyParty);
    setLog(turnLog);

    if (nextEnemyParty[enemyIdx].hp <= 0) {
      const xpRes = awardPokeredXp(workingPlayer, enemyMon.level, encounter.kind === 'trainer');
      nextParty[activeIdx] = xpRes.monster;
      setParty(nextParty);

      let winText = `${turnLog} ${enemyMon.nickname} foi derrotado!`;
      if (xpRes.leveledUp) winText += ` ${xpRes.monster.nickname} subiu para Nv.${xpRes.monster.level}!`;
      if (xpRes.evolvedTo) winText += ` Evoluiu para ${xpRes.evolvedTo}!`;

      const nextEnemy = enemyIdx + 1;
      if (nextEnemy < nextEnemyParty.length) {
        setLog(`${winText} ${encounter.trainerName || 'Treinador'} enviou ${nextEnemyParty[nextEnemy].nickname}!`);
        setTimeout(() => {
          setEnemyIdx(nextEnemy);
          setBusy(false);
        }, 850);
      } else {
        setLog(winText);
        setTimeout(() => {
          commitFinish(
            'victory',
            encounter.kind === 'trainer'
              ? `Vitória contra ${encounter.trainerName}! +${encounter.rewardCoins} moedas.`
              : winText,
            nextParty,
            storage,
            inventory,
            caughtIds
          );
        }, 950);
      }
      return;
    }

    setTimeout(() => {
      executeEnemyTurn(
        nextParty,
        activeIdx,
        nextEnemyParty,
        enemyIdx,
        storage,
        inventory,
        caughtIds,
        turnLog
      );
    }, 650);
  };

  const handleThrowBall = (ballType: 'pokeball' | 'superball' | 'ultraball') => {
    if (busy || !enemyMon) return;
    if (encounter.kind === 'trainer') {
      setLog('Não é possível capturar o Pokémon de outro treinador!');
      return;
    }
    if (encounter.disableCatch) {
      setLog('Enfraqueça na Batalha de Alma antes de capturar na Fase 3!');
      return;
    }
    if (inventory[ballType] <= 0) {
      setLog('Você não tem mais dessa Poké Bola!');
      return;
    }

    setBusy(true);
    const nextInv = { ...inventory, [ballType]: inventory[ballType] - 1 };
    setInventory(nextInv);

    const catchRes = attemptPokeredCatch(enemyMon, ballType);
    if (catchRes.caught) {
      casualSfx.match?.();
      const nextCaught = Array.from(new Set([...caughtIds, enemyMon.speciesId]));
      setCaughtIds(nextCaught);
      let nextParty = [...party];
      let nextStorage = [...storage];
      let dest = 'equipe';
      if (nextParty.length < 6) {
        nextParty = [...nextParty, enemyMon];
      } else {
        nextStorage = [...nextStorage, enemyMon];
        dest = 'Box do PC';
      }
      setParty(nextParty);
      setStorage(nextStorage);
      setLog(`Gotcha! ${enemyMon.nickname} foi capturado e enviado para a ${dest}!`);
      setTimeout(() => {
        commitFinish(
          'caught',
          `${enemyMon.nickname} (Nv.${enemyMon.level}) capturado!`,
          nextParty,
          nextStorage,
          nextInv,
          nextCaught
        );
      }, 1000);
    } else {
      const msg = `A bola balançou ${catchRes.shakes}x... ${enemyMon.nickname} escapou!`;
      setLog(msg);
      setTimeout(() => {
        executeEnemyTurn(
          party,
          activeIdx,
          enemyParty,
          enemyIdx,
          storage,
          nextInv,
          caughtIds,
          msg
        );
      }, 750);
    }
  };

  const handleUseHealingItem = (itemId: PocketBagItemId) => {
    if (busy || !playerMon) return;
    if (inventory[itemId] <= 0) return;

    const res = usePocketItemOnMonster(playerMon, itemId);
    if (!res.applied) {
      setLog(res.message);
      return;
    }

    setBusy(true);
    const nextInv = { ...inventory, [itemId]: inventory[itemId] - 1 };
    const nextParty = [...party];
    nextParty[activeIdx] = res.monster;
    setInventory(nextInv);
    setParty(nextParty);
    setLog(res.message);
    setTab('moves');

    setTimeout(() => {
      executeEnemyTurn(
        nextParty,
        activeIdx,
        enemyParty,
        enemyIdx,
        storage,
        nextInv,
        caughtIds,
        res.message
      );
    }, 650);
  };

  const handleSwitchParty = (idx: number) => {
    if (busy || idx === activeIdx) return;
    const target = party[idx];
    if (!target || target.hp <= 0) return;
    setBusy(true);
    setActiveIdx(idx);
    setTab('moves');
    const msg = `Vai, ${target.nickname}!`;
    setLog(msg);
    setTimeout(() => {
      executeEnemyTurn(party, idx, enemyParty, enemyIdx, storage, inventory, caughtIds, msg);
    }, 650);
  };

  const handleFlee = () => {
    if (busy) return;
    if (encounter.kind === 'trainer') {
      setLog('Não dá para fugir de uma batalha contra treinador!');
      return;
    }
    commitFinish('fled', 'Você fugiu em segurança.', party, storage, inventory, caughtIds);
  };

  if (!playerMon || !enemyMon) return null;

  const pStatus = STATUS_BADGE[playerMon.status];
  const eStatus = STATUS_BADGE[enemyMon.status];

  return (
    <PixelModal
      open
      title={
        encounter.kind === 'trainer'
          ? `Batalha vs ${encounter.trainerName}`
          : 'Encontro Selvagem em Quimê'
      }
      subtitle={encounter.phaseLabel}
      tone="default"
      maxWidthClass="max-w-2xl"
      headerRight={
        <div className="flex items-center gap-2">
          {encounter.trainerPortraitUrl && (
            <img
              src={encounter.trainerPortraitUrl}
              alt={encounter.trainerName || 'Treinador'}
              className="w-6 h-6 object-cover border-2 border-[#181425]"
              style={{ imageRendering: 'pixelated' }}
            />
          )}
          <PixelBadge tone="gold">
            Bolas: {inventory.pokeball + inventory.superball + inventory.ultraball}
          </PixelBadge>
        </div>
      }
    >
      <div className="flex flex-col">
        {/* Cenario de Batalha em Bandas Pixeladas + Plataformas de Grama */}
        <div
          className="relative p-4 sm:p-6 border-b-2 border-[#181425] space-y-5 overflow-hidden"
          style={{
            backgroundColor: '#1E1A3B',
            backgroundImage:
              'linear-gradient(180deg, #1E1A3B 0%, #1E1A3B 32%, #2F2D5C 32%, #2F2D5C 58%, #296E52 58%, #296E52 78%, #1E4D45 78%, #1E4D45 100%)',
          }}
        >
          {/* Enemy Row */}
          <div className="flex items-center justify-between gap-4 relative z-10">
            <PixelPanel className="w-52 sm:w-64 !p-2.5 space-y-1.5" elevated>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="truncate flex items-center gap-1.5 text-[#F4ECD8]">
                  {enemyMon.nickname}
                  {enemyMon.isShiny && <Sparkles className="w-3 h-3 text-[#F7C648]" />}
                </span>
                <span className="text-[#F7C648]">Nv.{enemyMon.level}</span>
              </div>
              <PixelProgressBar
                value={enemyMon.hp}
                max={enemyMon.maxHp}
                tone={
                  enemyMon.hp / enemyMon.maxHp > 0.5
                    ? 'emerald'
                    : enemyMon.hp / enemyMon.maxHp > 0.2
                      ? 'gold'
                      : 'rose'
                }
                segments={12}
                height={10}
              />
              <div className="flex items-center justify-between text-[10px] text-[#A8AFC9]">
                <span>
                  {enemySpecies.type}
                  {enemySpecies.secondaryType ? `/${enemySpecies.secondaryType}` : ''}
                </span>
                {eStatus && (
                  <span
                    className="px-1.5 py-0.5 border border-[#181425] font-bold text-[#181425]"
                    style={{ backgroundColor: eStatus.color }}
                  >
                    {eStatus.label}
                  </span>
                )}
              </div>
            </PixelPanel>

            <div className="relative flex flex-col items-center justify-center pr-2 sm:pr-6">
              <div
                className="relative z-10 -mb-3"
              >
                <KantoSpriteRenderer
                  species={enemySpecies}
                  size={104}
                  hit={hitTarget === 'enemy'}
                  shiny={enemyMon.isShiny}
                  animateIdle
                />
              </div>
              {/* Plataforma pixelada em degraus (grama + borda de terra + sombra de contato) */}
              <div className="relative flex flex-col items-center">
                <div className="w-16 h-1.5 bg-[#181425]/45 -mb-1 relative z-10" />
                <div className="w-28 h-2.5 border-x-2 border-t-2 border-[#181425] bg-[#67BD52] shadow-[inset_0_2px_0_#A8E05F]" />
                <div className="w-32 h-2 border-2 border-[#181425] bg-[#593627] shadow-[inset_0_2px_0_#3D9455]" />
              </div>
            </div>
          </div>

          {/* Player Row */}
          <div className="flex items-center justify-between gap-4 relative z-10">
            <div className="relative flex flex-col items-center justify-center pl-2 sm:pl-6">
              <div className="relative z-10 -mb-3">
                <KantoSpriteRenderer
                  species={playerSpecies}
                  size={104}
                  back
                  hit={hitTarget === 'player'}
                  shiny={playerMon.isShiny}
                />
              </div>
              {/* Plataforma do jogador em degraus de grama e terra */}
              <div className="relative flex flex-col items-center">
                <div className="w-20 h-1.5 bg-[#181425]/45 -mb-1 relative z-10" />
                <div className="w-32 h-2.5 border-x-2 border-t-2 border-[#181425] bg-[#3D9455] shadow-[inset_0_2px_0_#67BD52]" />
                <div className="w-36 h-2 border-2 border-[#181425] bg-[#3A261E] shadow-[inset_0_2px_0_#296E52]" />
              </div>
            </div>

            <PixelPanel className="w-56 sm:w-68 !p-2.5 space-y-1.5" elevated>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="truncate text-[#F4ECD8]">{playerMon.nickname}</span>
                <span className="text-[#5EC5F2]">Nv.{playerMon.level}</span>
              </div>
              <PixelProgressBar
                value={playerMon.hp}
                max={playerMon.maxHp}
                tone={
                  playerMon.hp / playerMon.maxHp > 0.5
                    ? 'emerald'
                    : playerMon.hp / playerMon.maxHp > 0.2
                      ? 'gold'
                      : 'rose'
                }
                segments={12}
                height={10}
              />
              <div className="flex items-center justify-between text-[10px] text-[#F4ECD8]">
                <span>
                  HP {playerMon.hp}/{playerMon.maxHp}
                </span>
                {pStatus && (
                  <span
                    className="px-1.5 py-0.5 border border-[#181425] font-bold text-[#181425]"
                    style={{ backgroundColor: pStatus.color }}
                  >
                    {pStatus.label}
                  </span>
                )}
              </div>
              <PixelProgressBar
                value={playerMon.xp}
                max={Math.max(1, playerMon.xpToNext)}
                tone="sky"
                segments={16}
                height={7}
              />
            </PixelPanel>
          </div>
        </div>

        {/* Caixa de Dialogo RPG */}
        <div
          className="px-4 py-3 border-b-2 border-[#181425] text-xs min-h-[48px] flex items-center"
          style={{ backgroundColor: QUIME_PALETTE.uiBg, color: QUIME_PALETTE.uiCream }}
        >
          {log}
        </div>

        {/* Action Tabs + Controls */}
        <div className="p-3 bg-[#242038] space-y-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <PixelButton
              active={tab === 'moves'}
              tone={tab === 'moves' ? 'rose' : 'default'}
              onClick={() => setTab('moves')}
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Golpes</span>
            </PixelButton>
            <PixelButton
              active={tab === 'bag'}
              tone={tab === 'bag' ? 'rose' : 'default'}
              onClick={() => setTab('bag')}
            >
              <Backpack className="w-3.5 h-3.5" />
              <span>Mochila</span>
            </PixelButton>
            <PixelButton
              active={tab === 'party'}
              tone={tab === 'party' ? 'rose' : 'default'}
              onClick={() => setTab('party')}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Equipe ({party.length})</span>
            </PixelButton>
            <PixelButton
              disabled={busy}
              onClick={handleFlee}
              className="ml-auto"
            >
              <Footprints className="w-3.5 h-3.5" />
              <span>Fugir</span>
            </PixelButton>
          </div>

          {tab === 'moves' && (
            <div className="grid grid-cols-2 gap-2">
              {playerSpecies.moves.map((move, idx) => {
                const maxPp = getMoveMaxPp(move);
                const pp = playerMon.movePps[idx] ?? maxPp;
                const cat = getMoveCategory(move);
                return (
                  <button
                    key={move.id}
                    type="button"
                    disabled={busy || pp <= 0}
                    onClick={() => handleUseMove(idx)}
                    className="quime-pixel-btn p-2.5 border-2 border-[#565078] bg-[#191528] hover:border-[#F7C648] text-left cursor-pointer disabled:opacity-45"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#F4ECD8] truncate">{move.name}</span>
                      <span
                        className="px-1.5 py-0.5 border border-[#181425] text-[10px] font-bold text-[#181425]"
                        style={{ backgroundColor: TYPE_COLORS[move.type] }}
                      >
                        {move.type}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[#A8AFC9] mt-1">
                      <span>
                        {cat === 'physical' ? 'Físico' : cat === 'special' ? 'Especial' : 'Status'} ·{' '}
                        {move.power > 0 ? `Pwr ${move.power}` : 'Cura'}
                      </span>
                      <span>
                        PP {pp}/{maxPp}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'bag' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['pokeball', 'superball', 'ultraball'] as const).map((bId) => (
                <button
                  key={bId}
                  type="button"
                  disabled={busy || inventory[bId] <= 0 || encounter.kind === 'trainer'}
                  onClick={() => handleThrowBall(bId)}
                  className="quime-pixel-btn flex items-center gap-2 p-2 border-2 border-[#565078] bg-[#191528] hover:border-[#E84A63] text-left text-xs cursor-pointer disabled:opacity-40"
                >
                  <PokeballIconSvg variant={bId} size={20} />
                  <div>
                    <div className="font-bold text-[#F4ECD8]">
                      {bId === 'pokeball' ? 'Poké Bola' : bId === 'superball' ? 'Great Ball' : 'Ultra Ball'}
                    </div>
                    <div className="text-[10px] text-[#A8AFC9]">x{inventory[bId]}</div>
                  </div>
                </button>
              ))}
              {(
                [
                  { id: 'potion', label: 'Poção (+20)' },
                  { id: 'super_potion', label: 'Super (+50)' },
                  { id: 'hyper_potion', label: 'Hiper (+200)' },
                  { id: 'antidote', label: 'Antídoto' },
                ] as const
              ).map((it) => (
                <button
                  key={it.id}
                  type="button"
                  disabled={busy || inventory[it.id] <= 0}
                  onClick={() => handleUseHealingItem(it.id)}
                  className="quime-pixel-btn p-2 border-2 border-[#565078] bg-[#191528] hover:border-[#4FD17B] text-left text-xs cursor-pointer disabled:opacity-40"
                >
                  <div className="font-bold text-[#F4ECD8]">{it.label}</div>
                  <div className="text-[10px] text-[#A8AFC9]">x{inventory[it.id]}</div>
                </button>
              ))}
            </div>
          )}

          {tab === 'party' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {party.map((mon, idx) => {
                const sp = SPECIES_MAP.get(mon.speciesId) || KANTO_151[0];
                return (
                  <button
                    key={mon.uid}
                    type="button"
                    disabled={busy || idx === activeIdx || mon.hp <= 0}
                    onClick={() => handleSwitchParty(idx)}
                    className={`quime-pixel-btn flex items-center gap-2 p-2 border-2 text-left text-xs cursor-pointer disabled:opacity-45 ${
                      idx === activeIdx
                        ? 'border-[#E84A63] bg-[#3D1523]'
                        : 'border-[#565078] bg-[#191528] hover:border-[#5EC5F2]'
                    }`}
                  >
                    <KantoSpriteRenderer species={sp} size={32} />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold truncate text-[#F4ECD8]">{mon.nickname}</div>
                      <div className="text-[10px] text-[#A8AFC9]">
                        Nv.{mon.level} · {mon.hp}/{mon.maxHp}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </PixelModal>
  );
}

interface StarterPickerModalProps {
  onSelectStarter: (speciesId: string) => void;
}

export function QuimeStarterPickerModal({ onSelectStarter }: StarterPickerModalProps) {
  const starters = ['bulbasaur', 'charmander', 'squirtle', 'pikachu']
    .map((id) => SPECIES_MAP.get(id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  return (
    <PixelModal
      open
      title="Bem-vindo ao Poké Sabor em Quimê!"
      tone="gold"
      maxWidthClass="max-w-xl"
      headerRight={<ShieldAlert className="w-4 h-4 text-[#F7C648]" />}
    >
      <div className="space-y-4">
        <p className="text-xs text-[#A8AFC9]">
          Antes de explorar os gramados selvagens e desafiar treinadores no mapa de Quimê, escolha seu primeiro parceiro de Kanto:
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {starters.map((sp) => (
            <button
              key={sp.id}
              type="button"
              onClick={() => onSelectStarter(sp.id)}
              className="quime-pixel-btn group p-3 border-2 border-[#565078] bg-[#191528] hover:border-[#F7C648] flex flex-col items-center gap-2 cursor-pointer"
            >
              <KantoSpriteRenderer species={sp} size={72} animateIdle />
              <div className="text-xs font-bold text-[#F4ECD8] group-hover:text-[#F7C648]">
                {sp.name}
              </div>
              <span
                className="px-2 py-0.5 border border-[#181425] text-[10px] font-bold text-[#181425]"
                style={{ backgroundColor: TYPE_COLORS[sp.type] }}
              >
                {sp.type}
              </span>
            </button>
          ))}
        </div>
      </div>
    </PixelModal>
  );
}
