import { VirtualGameControls, type VirtualControlLayout } from './shared/VirtualGameControls';
import { lazy, Suspense, useMemo, useState } from 'react';
import { DEFAULT_QUIME_AVATAR } from './quime/QuimeAvatarSvg';
import type { QuimeGameLaunchContext } from './quime/QuimeWorldView';
import { deriveQuimeAppearanceFromNote } from '../literario/modes/worldbuilding/tabs/CharacterQuimeSection';
import {
  ArrowLeft,
  Bomb,
  Camera,
  Compass,
  Crown,
  Flame,
  Gamepad2,
  Grid3X3,
  Heart,
  Home,
  MessageCircle,
  Music,
  ScanEye,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import type {
  ArkanyamonWorkspaceData,
  CasualGameId,
  CasualWorkspaceData,
  VaultNote,
} from '../../core/types/vault';
import { resolveUnlockedDinoSkins } from '../../shared/utils/casualGamesLogic';
import { applyQuimeEconomyUpdate, BUFF_DURATION_MS } from '../../shared/utils/quimeEconomy';
import { AccessibleTooltip } from '../../shared/ui';
import { ModuleErrorBoundary } from '../../shared/components/ModuleErrorBoundary';

const QuimeWorldView = lazy(() =>
  import('./quime/QuimeWorldView').then((m) => ({ default: m.QuimeWorldView }))
);

const ArkanyamonView = lazy(() =>
  import('./modes/games/arkanyamon/ArkanyamonView').then((m) => ({ default: m.ArkanyamonView }))
);
const FnafGame = lazy(() =>
  import('./modes/games/FnafGame').then((m) => ({ default: m.FnafGame }))
);
const MinesweeperGame = lazy(() =>
  import('./modes/games/MinesweeperGame').then((m) => ({ default: m.MinesweeperGame }))
);
const FireWaterGame = lazy(() =>
  import('./modes/games/FireWaterGame').then((m) => ({ default: m.FireWaterGame }))
);
const NotMyNeighborGame = lazy(() =>
  import('./modes/games/NotMyNeighborGame').then((m) => ({ default: m.NotMyNeighborGame }))
);
const ChessGamePanel = lazy(() =>
  import('./modes/games/ChessGame').then((m) => ({ default: m.ChessGamePanel }))
);
const TicTacToePanel = lazy(() =>
  import('./modes/games/TicTacToeGame').then((m) => ({ default: m.TicTacToePanel }))
);
const MemoryGamePanel = lazy(() =>
  import('./modes/games/MemoryGame').then((m) => ({ default: m.MemoryGamePanel }))
);
const SnakeGamePanel = lazy(() =>
  import('./modes/games/SnakeGame').then((m) => ({ default: m.SnakeGamePanel }))
);
const DinoRunPanel = lazy(() =>
  import('./modes/games/DinoRunGame').then((m) => ({ default: m.DinoRunPanel }))
);
const FnfGamePanel = lazy(() =>
  import('./modes/games/FnfGame').then((m) => ({
    default: m.FnfGamePanel,
  }))
);
const SoulBattleGamePanel = lazy(() =>
  import('./modes/games/SoulBattleGame').then((m) => ({
    default: m.SoulBattleGamePanel,
  }))
);

interface CasualGamesViewProps {
  data: CasualWorkspaceData;
  arkanyamonData: ArkanyamonWorkspaceData;
  activeGame: CasualGameId;
  showHub?: boolean;
  onShowHubChange?: (show: boolean) => void;
  onSelectGame: (game: CasualGameId) => void;
  onUpdateCasual: (updater: (prev: CasualWorkspaceData) => CasualWorkspaceData) => void;
  onUpdateArkanyamon: (updater: (prev: ArkanyamonWorkspaceData) => ArkanyamonWorkspaceData) => void;
  onInviteFriend?: (game: CasualGameId) => void;
  onNotify: (msg: string) => void;
  onRequestGoogleSignIn?: () => void;
  onMajorChange?: () => void;
  quimeHighlightTarget?: { id: string; ts: number } | null;
  onClearQuimeHighlight?: () => void;
  pendingQuimeRoom?: { roomId: string; isHost: boolean } | null;
  onConsumePendingQuimeRoom?: () => void;
  allCharacterNotes?: VaultNote[];
  activeUniverseId?: string;
  onOpenCharacters?: () => void;
}

interface CasualGameMeta {
  id: CasualGameId;
  label: string;
  tier: 'destaque' | 'arcade';
  desc: string;
  accent: string;
  icon: typeof Gamepad2;
  getRecordLabel: (data: CasualWorkspaceData, ark: ArkanyamonWorkspaceData) => string;
}

const GAME_LIST: CasualGameMeta[] = [
  // Destaques (1 a 4)
  {
    id: 'arkanyamon',
    label: 'Arkanyamon',
    tier: 'destaque',
    desc: 'Coleção por franquias, construtor de baralhos e Arena 2P / Bot.',
    accent: '#EC4899',
    icon: Sparkles,
    getRecordLabel: (_d, ark) =>
      `${ark.cards?.length || 0} cartas · ${ark.decks?.length || 0} baralhos`,
  },
  {
    id: 'pocket_monsters',
    label: 'Poké Sabor',
    tier: 'destaque',
    desc: '8 rotas de Kanto, capturas, evoluções, Shiny e Pokédex 151.',
    accent: '#F472B6',
    icon: Compass,
    getRecordLabel: (d) => `Pokédex: ${d.highScores.pocketDexCaught || 0}/151`,
  },
  {
    id: 'fogo_agua',
    label: 'SharkLava e BoyGirl',
    tier: 'destaque',
    desc: '5 fases no Templo Elemental + modo fase aleatória.',
    accent: '#DB2777',
    icon: Flame,
    getRecordLabel: (d) => `${d.highScores.fireWaterLevelsCleared || 0}/5 fases`,
  },
  // Arcade, Estratégia & Tabuleiro
  {
    id: 'vizinho',
    label: 'Três Batidinhas Na Porta',
    tier: 'arcade',
    desc: 'Inspeção de documentos e fotos para detectar doppelgängers.',
    accent: '#EC4899',
    icon: ScanEye,
    getRecordLabel: (d) => `${d.highScores.neighborShiftsCleared || 0} turnos`,
  },
  {
    id: 'xadrez',
    label: 'Xadrez',
    tier: 'arcade',
    desc: 'Partida clássica completa com notação algébrica e saldo material.',
    accent: '#F472B6',
    icon: Crown,
    getRecordLabel: (d) => `${d.highScores.chessWins || 0} vitórias`,
  },
  {
    id: 'snake',
    label: 'Lúcia, A Cobra',
    tier: 'arcade',
    desc: 'Arcade retrô 60 FPS com maçãs douradas e 3 modos.',
    accent: '#DB2777',
    icon: Gamepad2,
    getRecordLabel: (d) => `Recorde: ${d.highScores.snake || 0} pts`,
  },
  {
    id: 'dino',
    label: 'Jurassir: Projeto Verão',
    tier: 'arcade',
    desc: 'Corrida infinita com pulo duplo e skins desbloqueáveis.',
    accent: '#EC4899',
    icon: Zap,
    getRecordLabel: (d) => `Recorde: ${d.highScores.dino || 0} pts`,
  },
  {
    id: 'velha',
    label: 'Asilo',
    tier: 'arcade',
    desc: 'Modo clássico imbatível e Modo Infinito (Bolt).',
    accent: '#F472B6',
    icon: Grid3X3,
    getRecordLabel: (d) => `${d.highScores.tttWins || 0} vitórias`,
  },
  {
    id: 'memoria',
    label: 'Alzheimer',
    tier: 'arcade',
    desc: 'Desafio de pares cronometrado em 3 tamanhos de tabuleiro.',
    accent: '#DB2777',
    icon: Trophy,
    getRecordLabel: (d) =>
      d.highScores.memoryBestMoves > 0
        ? `Melhor: ${d.highScores.memoryBestMoves} jogadas`
        : 'Sem recorde',
  },
  {
    id: 'fnaf1',
    label: 'PHP Extreme',
    tier: 'arcade',
    desc: '12 animatrônicos (IA 0–20) até 6:00 AM + Crie sua Pizzaria.',
    accent: '#EC4899',
    icon: Camera,
    getRecordLabel: (d) =>
      `Noites: ${d.highScores.fnafNightsCleared || 0} · IA: ${d.highScores.fnafBestCustomTotal || 0}`,
  },
  {
    id: 'campo_minado',
    label: 'Menção Honrosa',
    tier: 'arcade',
    desc: 'Dedução lógica clássica com cronômetro e 3 dificuldades.',
    accent: '#F472B6',
    icon: Bomb,
    getRecordLabel: (d) =>
      d.highScores.minesweeperIniciante != null
        ? `Melhor: ${d.highScores.minesweeperIniciante}s`
        : 'Sem recorde',
  },
  {
    id: 'fnf',
    label: 'Five Night Fucking Slá',
    tier: 'arcade',
    desc: 'Ritmo 60 FPS com 4 pistas, notas hold/perigo, áudio próprio e Chart Editor.',
    accent: '#DB2777',
    icon: Music,
    getRecordLabel: (d) => `Recorde: ${d.highScores.fnfBestScore || 0} pts`,
  },
  {
    id: 'soul_battle',
    label: 'Conto de Baixo',
    tier: 'arcade',
    desc: 'Turnos + bullet-hell estilo Undertale com Lutar, Agir (IA), Item e Poupar.',
    accent: '#EC4899',
    icon: Heart,
    getRecordLabel: (d) => `${d.highScores.soulBattleWins || 0} vitórias`,
  },
];

export function CasualGamesView({
  data,
  arkanyamonData,
  activeGame,
  showHub: controlledShowHub,
  onShowHubChange,
  onSelectGame,
  onUpdateCasual,
  onUpdateArkanyamon,
  onInviteFriend,
  onNotify,
  onRequestGoogleSignIn,
  onMajorChange,
  quimeHighlightTarget,
  onClearQuimeHighlight,
  pendingQuimeRoom,
  onConsumePendingQuimeRoom,
  allCharacterNotes = [],
  activeUniverseId,
  onOpenCharacters,
}: CasualGamesViewProps) {
  const [internalShowHub, setInternalShowHub] = useState(true);
  const [launchContext, setLaunchContext] = useState<QuimeGameLaunchContext | null>(null);
  const showHub = controlledShowHub ?? internalShowHub;
  const setShowHub = (next: boolean) => {
    if (next) setLaunchContext(null);
    if (onShowHubChange) onShowHubChange(next);
    else setInternalShowHub(next);
  };
  const isShowingQuimeWorld = showHub || activeGame === 'pocket_monsters';
  const activeGameMeta = GAME_LIST.find((g) => g.id === activeGame) || GAME_LIST[0];

  const playerAvatar = data.quime?.avatar ?? DEFAULT_QUIME_AVATAR;

  const fireWaterGuestOptions = useMemo(
    () =>
      allCharacterNotes.map((note) => {
        const name = (note.characterProfile?.fullName?.trim() || note.title.trim() || 'OC').slice(0, 24);
        const appearance =
          note.characterProfile?.quime?.aparenciaQuime ?? deriveQuimeAppearanceFromNote(note);
        return {
          id: note.id,
          name,
          avatar: { trainerName: name, ...appearance },
        };
      }),
    [allCharacterNotes]
  );

  const openGame = (gid: CasualGameId, ctx?: QuimeGameLaunchContext) => {
    setLaunchContext(ctx ?? null);
    onSelectGame(gid);
    setShowHub(gid === 'pocket_monsters');
  };

  return (
    <div className="quime-pixel-ui quime-pixel-shell flex flex-col h-full bg-[#191528] text-[#F4ECD8]">
      {/* Mobile Compact Return Bar when inside an embedded game (< md) */}
      {!isShowingQuimeWorld && (
        <div className="flex md:hidden h-10 items-center justify-between gap-2 px-2.5 border-b-2 border-[#181425] bg-[#242038] shrink-0">
          <button
            type="button"
            onClick={() => setShowHub(true)}
            aria-label="Voltar a Quimê"
            className="quime-pixel-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Quimê</span>
          </button>

          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#F7C648] min-w-0 flex-1 justify-center">
            <activeGameMeta.icon className="w-3.5 h-3.5 text-[#E84A63] shrink-0" />
            <span className="truncate">{activeGameMeta.label}</span>
          </div>

          {onInviteFriend && (
            <button
              type="button"
              onClick={() => onInviteFriend(activeGame)}
              aria-label="Desafiar no Chat"
              className="quime-pixel-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#F4ECD8] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0 text-[#5EC5F2]" />
              <span>Desafiar</span>
            </button>
          )}
        </div>
      )}

      {/* Desktop Header Bar (Mobile uses unified top header mode/game shortcuts) */}
      <div
        data-custom-id="cas:header"
        data-custom-label="Cabeçalho Casual"
        className="hidden md:flex h-12 items-center justify-between gap-2 px-4 border-b-2 border-[#181425] bg-[#242038] shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {!isShowingQuimeWorld ? (
            <AccessibleTooltip content="Voltar para o mundo de Quimê" side="bottom">
              <button
                type="button"
                onClick={() => setShowHub(true)}
                aria-label="Voltar a Quimê"
                className="quime-pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span className="cg-legend">Voltar a Quimê</span>
              </button>
            </AccessibleTooltip>
          ) : (
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4ECD8] min-w-0 truncate">
              <Home className="w-3.5 h-3.5 text-[#E84A63] shrink-0" />
              <span className="tabular-nums truncate">Mundo Quimê · Cidade, Interiores & Poké Sabor</span>
            </div>
          )}

          {!isShowingQuimeWorld && (
            <div className="flex items-center gap-2 text-xs font-bold text-[#F7C648] min-w-0 truncate">
              <activeGameMeta.icon className="w-3.5 h-3.5 text-[#E84A63] shrink-0" />
              <span className="truncate">{activeGameMeta.label}</span>
            </div>
          )}
        </div>

        {onInviteFriend && (
          <AccessibleTooltip content="Convidar amigo no Chat Global para jogar" side="bottom">
            <button
              type="button"
              onClick={() => onInviteFriend(activeGame)}
              aria-label="Convidar amigo no Chat"
              data-custom-id="cas:invite"
              data-custom-label="Convidar"
              data-custom-icon="message-circle"
              className="quime-pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#F4ECD8] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0 text-[#5EC5F2]" />
              <span className="cg-legend">Desafiar no Chat</span>
            </button>
          </AccessibleTooltip>
        )}
      </div>

      {/* Quimê Overworld Hub OR Active Lazy-Loaded Game */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {isShowingQuimeWorld ? (
          <ModuleErrorBoundary
            moduleName="Mundo Quimê"
            asyncScope="casual:quime"
            layer="module"
          >
            <Suspense
              fallback={
                <div className="h-full flex items-center justify-center text-xs text-[var(--cg-ink-muted)]">
                  Carregando Mundo Quimê...
                </div>
              }
            >
              <QuimeWorldView
                data={data}
                onUpdateCasual={(patch) => onUpdateCasual((prev) => ({ ...prev, ...patch }))}
                onEnterGame={(gid, ctx) => openGame(gid, ctx)}
                onNotify={onNotify}
                highlightTarget={quimeHighlightTarget}
                onClearHighlight={onClearQuimeHighlight}
                pendingQuimeRoom={pendingQuimeRoom}
                onConsumePendingQuimeRoom={onConsumePendingQuimeRoom}
                allCharacterNotes={allCharacterNotes}
                activeUniverseId={activeUniverseId}
                onOpenCharacters={onOpenCharacters}
              />
            </Suspense>
          </ModuleErrorBoundary>
        ) : (
          <div className="h-full flex flex-col min-h-0">
            <div className="flex-1 min-h-0">
              <ModuleErrorBoundary
                moduleName={activeGameMeta.label}
                asyncScope={`casual:${activeGame}`}
                layer="module"
                resetKeys={[activeGame]}
              >
                <Suspense
                  fallback={
                    <div className="h-full flex items-center justify-center text-xs text-[var(--cg-ink-muted)]">
                      Carregando {activeGameMeta.label}...
                    </div>
                  }
                >
                {activeGame === 'arkanyamon' && (
              <ArkanyamonView
                data={arkanyamonData}
                onUpdateData={onUpdateArkanyamon}
                onInviteFriend={onInviteFriend ? () => onInviteFriend('arkanyamon') : undefined}
                onNotify={onNotify}
                onRequestGoogleSignIn={onRequestGoogleSignIn}
                onMajorChange={onMajorChange}
                onMatchVictory={() => {
                  onUpdateCasual((prev) =>
                    applyQuimeEconomyUpdate(prev, (eco) => ({
                      ...eco,
                      coins: eco.coins + 140,
                      resources: {
                        ...eco.resources,
                        tacticalRelics: eco.resources.tacticalRelics + 1,
                      },
                    }))
                  );
                  onNotify('Vitória em Arkanyamon! +140 Q$ e +1 Relíquia Tática!');
                }}
              />
            )}
            {activeGame === 'fogo_agua' && (
              <FireWaterGame
                levelsCleared={data.highScores.fireWaterLevelsCleared || 0}
                playerAvatar={playerAvatar}
                guestOptions={fireWaterGuestOptions}
                onRecordLevelCleared={(cleared) => {
                  onUpdateCasual((prev) =>
                    applyQuimeEconomyUpdate(
                      {
                        ...prev,
                        highScores: {
                          ...prev.highScores,
                          fireWaterLevelsCleared: Math.max(
                            prev.highScores.fireWaterLevelsCleared || 0,
                            cleared
                          ),
                        },
                      },
                      (eco) => ({
                        ...eco,
                        coins: eco.coins + 120,
                        resources: {
                          ...eco.resources,
                          fireCrystals: eco.resources.fireCrystals + 1,
                          waterCrystals: eco.resources.waterCrystals + 1,
                        },
                      })
                    )
                  );
                  onNotify(`Fase ${cleared} concluída! +120 Q$, +1 Cristal de Fogo e +1 Cristal de Água!`);
                }}
                onExit={() => setShowHub(true)}
              />
            )}
            {activeGame === 'vizinho' && (
              <NotMyNeighborGame
                shiftsCleared={data.highScores.neighborShiftsCleared || 0}
                playerAvatar={playerAvatar}
                inWorld
                onExit={() => setShowHub(true)}
                onShiftCleared={(shiftNum) => {
                  onUpdateCasual((prev) =>
                    applyQuimeEconomyUpdate(
                      {
                        ...prev,
                        highScores: {
                          ...prev.highScores,
                          neighborShiftsCleared: Math.max(
                            prev.highScores.neighborShiftsCleared || 0,
                            shiftNum
                          ),
                        },
                      },
                      (eco) => ({
                        ...eco,
                        coins: eco.coins + 150,
                        resources: {
                          ...eco.resources,
                          mysteryKeys: eco.resources.mysteryKeys + 1,
                        },
                        buffs: {
                          ...eco.buffs,
                          nervosDeAcoUntil: Date.now() + BUFF_DURATION_MS,
                        },
                      })
                    )
                  );
                  onNotify(`Turno ${shiftNum} concluído! +150 Q$, +1 Chave Misteriosa e Buff Nervos de Aço!`);
                }}
              />
            )}
            {activeGame === 'xadrez' && (
              <ChessGamePanel
                wins={data.highScores.chessWins}
                onExit={() => setShowHub(true)}
                onWin={() => {
                  onUpdateCasual((prev) =>
                    applyQuimeEconomyUpdate(
                      {
                        ...prev,
                        highScores: { ...prev.highScores, chessWins: prev.highScores.chessWins + 1 },
                      },
                      (eco) => ({
                        ...eco,
                        coins: eco.coins + 180,
                        buffs: { ...eco.buffs, menteAfiadaUntil: Date.now() + BUFF_DURATION_MS },
                      })
                    )
                  );
                  onNotify('Vitória no Xadrez! +180 Q$ e Buff Mente Afiada (+25% XP / -15% Energia)!');
                }}
              />
            )}
            {activeGame === 'snake' && (
              <SnakeGamePanel
                bestScore={data.highScores.snake}
                playerAvatar={playerAvatar}
                onExit={() => setShowHub(true)}
                onSaveBest={(s) => {
                  if (s > data.highScores.snake) {
                    onUpdateCasual((prev) => ({
                      ...prev,
                      highScores: { ...prev.highScores, snake: s },
                    }));
                  }
                }}
                onGameOver={(s) => {
                  if (s <= 0) return;
                  const rewardQ = Math.min(240, 25 + Math.floor(s / 4));
                  const tokens = Math.max(2, Math.min(40, Math.floor(s / 15) + 2));
                  onUpdateCasual((prev) =>
                    applyQuimeEconomyUpdate(prev, (eco) => ({
                      ...eco,
                      coins: eco.coins + rewardQ,
                      arcadeTokens: eco.arcadeTokens + tokens,
                    }))
                  );
                  onNotify(`Lúcia, A Cobra: +${rewardQ} Q$ e +${tokens} Fichas Arcade!`);
                }}
              />
            )}
            {activeGame === 'dino' && (
              <DinoRunPanel
                bestScore={data.highScores.dino}
                unlockedSkins={data.unlockedDinoSkins}
                selectedSkinId={data.selectedDinoSkin}
                playerAvatar={playerAvatar}
                onExit={() => setShowHub(true)}
                onSelectSkin={(skinId) =>
                  onUpdateCasual((prev) => ({ ...prev, selectedDinoSkin: skinId }))
                }
                onRecordScore={(s) => {
                  const best = Math.max(data.highScores.dino, s);
                  const unlocked = Array.from(
                    new Set([...data.unlockedDinoSkins, ...resolveUnlockedDinoSkins(best)])
                  );
                  const rewardQ = Math.min(250, 20 + Math.floor(s / 12));
                  const droppedFossil = s >= 250 ? 1 : 0;
                  const unlockedTurbo = s >= 500;
                  onUpdateCasual((prev) =>
                    applyQuimeEconomyUpdate(
                      {
                        ...prev,
                        highScores: { ...prev.highScores, dino: best },
                        unlockedDinoSkins: unlocked,
                      },
                      (eco) => ({
                        ...eco,
                        coins: eco.coins + rewardQ,
                        resources: {
                          ...eco.resources,
                          fossils: eco.resources.fossils + droppedFossil,
                        },
                        upgrades: {
                          ...eco.upgrades,
                          turboSneakers: eco.upgrades.turboSneakers || unlockedTurbo,
                        },
                      })
                    )
                  );
                  onNotify(
                    `Jurassir: +${rewardQ} Q$${droppedFossil ? ' +1 Fóssil' : ''}${unlockedTurbo ? ' · Tênis Turbo desbloqueado!' : ''}!`
                  );
                }}
              />
            )}
            {activeGame === 'velha' && (
              <TicTacToePanel
                wins={data.highScores.tttWins}
                onExit={() => setShowHub(true)}
                onWin={() => {
                  onUpdateCasual((prev) =>
                    applyQuimeEconomyUpdate(
                      {
                        ...prev,
                        highScores: { ...prev.highScores, tttWins: prev.highScores.tttWins + 1 },
                      },
                      (eco) => ({
                        ...eco,
                        coins: eco.coins + 90,
                        buffs: { ...eco.buffs, menteAfiadaUntil: Date.now() + BUFF_DURATION_MS },
                      })
                    )
                  );
                  onNotify('Vitória no Asilo! +90 Q$ e Buff Mente Afiada!');
                }}
              />
            )}
            {activeGame === 'memoria' && (
              <MemoryGamePanel
                bestMoves={data.highScores.memoryBestMoves}
                onExit={() => setShowHub(true)}
                onComplete={(moves) => {
                  onUpdateCasual((prev) =>
                    applyQuimeEconomyUpdate(
                      {
                        ...prev,
                        highScores: {
                          ...prev.highScores,
                          memoryBestMoves:
                            prev.highScores.memoryBestMoves === 0
                              ? moves
                              : Math.min(prev.highScores.memoryBestMoves, moves),
                        },
                      },
                      (eco) => ({
                        ...eco,
                        coins: eco.coins + 110,
                        buffs: { ...eco.buffs, menteAfiadaUntil: Date.now() + BUFF_DURATION_MS },
                      })
                    )
                  );
                  onNotify('Alzheimer concluído! +110 Q$ e Buff Mente Afiada!');
                }}
              />
            )}
            {activeGame === 'fnaf1' && (
              <FnafGame
                nightsCleared={data.highScores.fnafNightsCleared || 0}
                bestCustomTotal={data.highScores.fnafBestCustomTotal || 0}
                onShiftVictory={(nightNum, aiTotal) => {
                  onUpdateCasual((prev) =>
                    applyQuimeEconomyUpdate(
                      {
                        ...prev,
                        highScores: {
                          ...prev.highScores,
                          fnafNightsCleared: Math.max(
                            prev.highScores.fnafNightsCleared || 0,
                            nightNum
                          ),
                          fnafBestCustomTotal: Math.max(
                            prev.highScores.fnafBestCustomTotal || 0,
                            aiTotal
                          ),
                        },
                      },
                      (eco) => ({
                        ...eco,
                        coins: eco.coins + 220,
                        resources: {
                          ...eco.resources,
                          pizzaSnacks: eco.resources.pizzaSnacks + 2,
                          trophies: eco.resources.trophies + 1,
                        },
                      })
                    )
                  );
                  onNotify(`Noite ${nightNum} vencida! +220 Q$, +2 Pizzas e +1 Troféu!`);
                }}
                onExit={() => setShowHub(true)}
              />
            )}
            {activeGame === 'campo_minado' && (
              <MinesweeperGame
                onExit={() => setShowHub(true)}
                records={{
                  iniciante: data.highScores.minesweeperIniciante ?? null,
                  intermediario: data.highScores.minesweeperIntermediario ?? null,
                  experiente: data.highScores.minesweeperExperiente ?? null,
                }}
                onWin={(presetKey, seconds) => {
                  onUpdateCasual((prev) =>
                    applyQuimeEconomyUpdate(prev, (eco) => ({
                      ...eco,
                      coins: eco.coins + 140,
                      upgrades: { ...eco.upgrades, treasureDetector: true },
                    }))
                  );
                  onNotify(`Menção Honrosa (${presetKey}, ${seconds}s): +140 Q$ e Detector de Tesouros ativo!`);
                }}
                onNewRecord={(presetKey, seconds) => {
                  onUpdateCasual((prev) => ({
                    ...prev,
                    highScores: {
                      ...prev.highScores,
                      minesweeperIniciante:
                        presetKey === 'iniciante'
                          ? seconds
                          : prev.highScores.minesweeperIniciante ?? null,
                      minesweeperIntermediario:
                        presetKey === 'intermediario'
                          ? seconds
                          : prev.highScores.minesweeperIntermediario ?? null,
                      minesweeperExperiente:
                        presetKey === 'experiente'
                          ? seconds
                          : prev.highScores.minesweeperExperiente ?? null,
                    },
                  }));
                  onNotify(`Novo recorde em Menção Honrosa (${presetKey}): ${seconds}s!`);
                }}
              />
            )}
            {activeGame === 'fnf' && (
              <FnfGamePanel
                bestScore={data.highScores.fnfBestScore || 0}
                playerAvatar={playerAvatar}
                worldOpponent={
                  launchContext?.worldEncounter?.kind === 'fnf'
                    ? {
                        id: launchContext.worldEncounter.id,
                        name: launchContext.worldEncounter.name,
                        title: launchContext.worldEncounter.subtitle,
                        difficulty: launchContext.worldEncounter.difficulty,
                        avatar: launchContext.worldEncounter.avatar,
                        accentColor: launchContext.worldEncounter.accentColor,
                      }
                    : undefined
                }
                onExit={() => setShowHub(true)}
                onSaveBest={(s) => {
                  onUpdateCasual((prev) =>
                    applyQuimeEconomyUpdate(
                      {
                        ...prev,
                        highScores: {
                          ...prev.highScores,
                          fnfBestScore: Math.max(prev.highScores.fnfBestScore || 0, s),
                        },
                      },
                      (eco) => ({
                        ...eco,
                        coins: eco.coins + 130,
                        upgrades: {
                          ...eco.upgrades,
                          musicalPopularity: eco.upgrades.musicalPopularity + 1,
                        },
                      })
                    )
                  );
                  onNotify('Show em Five Night Fucking Slá! +130 Q$ e +1 Popularidade Musical!');
                }}
                onNotify={onNotify}
              />
            )}
            {activeGame === 'soul_battle' && (
              <SoulBattleGamePanel
                wins={data.highScores.soulBattleWins || 0}
                playerAvatar={playerAvatar}
                worldEncounter={
                  launchContext?.worldEncounter?.kind === 'soul_battle'
                    ? {
                        id: launchContext.worldEncounter.id,
                        name: launchContext.worldEncounter.name,
                        subtitle: launchContext.worldEncounter.subtitle,
                        hp: launchContext.worldEncounter.hp ?? 100,
                        accentColor: launchContext.worldEncounter.accentColor,
                      }
                    : undefined
                }
                onExit={() => setShowHub(true)}
                onWin={() => {
                  onUpdateCasual((prev) =>
                    applyQuimeEconomyUpdate(
                      {
                        ...prev,
                        highScores: {
                          ...prev.highScores,
                          soulBattleWins: (prev.highScores.soulBattleWins || 0) + 1,
                        },
                      },
                      (eco) => ({
                        ...eco,
                        coins: eco.coins + 160,
                        resources: {
                          ...eco.resources,
                          soulFragments: eco.resources.soulFragments + 1,
                        },
                        buffs: {
                          ...eco.buffs,
                          soulGuardUntil: Date.now() + BUFF_DURATION_MS,
                        },
                      })
                    )
                  );
                  onNotify('Vitória em Conto de Baixo! +160 Q$, +1 Fragmento de Alma e Guarda da Alma!');
                }}
                onNotify={onNotify}
              />
            )}
                </Suspense>
              </ModuleErrorBoundary>
            </div>
            {(() => {
              const layoutMap: Partial<Record<CasualGameId, VirtualControlLayout>> = {
                fogo_agua: 'dual',
                snake: 'dpad',
                dino: 'jump',
                fnf: 'rhythm',
                soul_battle: 'dpad_action',
              };
              const layout = layoutMap[activeGame];
              return layout ? <VirtualGameControls layout={layout} /> : null;
            })()}
          </div>
        )}
      </div>
    </div>
  );
}
