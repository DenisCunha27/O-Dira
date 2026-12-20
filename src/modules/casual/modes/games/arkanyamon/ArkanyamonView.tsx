import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { sanitizeAssetUrl } from '../../../../../services/storageService';
import {
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  Folder,
  FolderOpen,
  ImagePlus,
  Layers,
  Maximize2,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  Save,
  Search,
  Shuffle,
  Sparkles,
  Swords,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ArkAbilityEffect,
  ArkAbilityType,
  ArkAccount,
  ArkanyamonWorkspaceData,
  ArkCard,
  ArkEssenceCost,
  ArkEssenceId,
  ArkFranchiseId,
  ArkTcgRarity,
} from '../../../../../core/types/vault';
import {
  ARK_ABILITY_EFFECT_LABELS,
  ARK_ABILITY_TYPE_LABELS,
  ARK_ABILITY_TYPE_SHORT,
  ARK_DEFAULT_ESSENCES,
  ARK_ESSENCES,
  ARK_ESSENCE_MAP,
  ARK_FRANCHISES,
  ARK_FRANCHISE_MAP,
  ARK_MAX_ATTACK_COST,
  ARK_MAX_DECK,
  ARK_MAX_ESSENCES,
  ARK_SUPPORTS,
  ARK_SUPPORT_IDS,
  ARK_TRAY_COLORS,
  ARK_TRAY_DEFAULT,
  OFFICIAL_ARK_SPECIALISTS,
  getCardFranchiseBadge,
  migrateLegacyEssenceId,
  officialSpecialistToArkCard,
  resolveCardBattleStats,
  resolveCardFranchise,
  safeHexColor,
  suggestEssencesForCards,
  totalCostOrbs,
} from '../../../../../core/data/arkanyamonCatalog';
import { shuffleArray } from '../../../../../shared/utils/workspaceExtrasLogic';
import { triggerFileDownload } from '../../../../../core/store/vaultDb';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { MediaImportModal } from '../../../../../shared/components/MediaImportModal';
import { CardBackSlot, EssenceGlyphOrb, SpecialistCard } from './SpecialistCard';
import { applyFighterHover, resolveInspectedCardId } from '../../../../../shared/utils/arkanyamonPreviewLogic';
import { ArkanyamonArena } from './ArkanyamonArena';
import {
  QUIME_PALETTE,
  QUIME_PIXEL_FONT_STACK,
  hexWithAlpha,
  hueShiftShade,
} from '../../../quime/quimePixelSystem';
import { PixelBadge, PixelButton, PixelModal, PixelPanel } from '../../../quime/QuimePixelUi';
import {
  ARK_SYNTH_SFX_PRESETS,
  isCustomArkSfx,
  listSavedMusicoSfx,
  playArkSynthSfx,
} from './arkSfx';

export type ArkTab = 'cartas' | 'baralhos' | 'mesa' | 'contas';

interface ArkanyamonViewProps {
  data: ArkanyamonWorkspaceData;
  activeTab?: ArkTab;
  onChangeTab?: (tab: ArkTab) => void;
  onUpdateData: (updater: (prev: ArkanyamonWorkspaceData) => ArkanyamonWorkspaceData) => void;
  onInviteFriend?: () => void;
  onNotify: (msg: string) => void;
  onRequestGoogleSignIn?: () => void;
  onMajorChange?: () => void;
  onMatchVictory?: () => void;
}

const AVATAR_SWATCHES = [
  '#d8004c',
  '#8a0082',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#6366f1',
  '#06b6d4',
  '#ef4444',
];

function createEmptyCardDraft(creatorAccountId?: string): ArkCard {
  const now = new Date().toISOString();
  return {
    id: generateId('ark_card'),
    name: '',
    franchise: 'customizadas',
    element: 'Vida',
    archetype: 'Customizadas',
    rarity: 'Custom',
    tcgRarity: 'CUSTOM',
    creatorAccountId,
    artUrl: '',
    colorPrimary: '#28031a',
    colorSecondary: '#f3d4ff',
    corHp: '#f3d4ff',
    borderStyle: 'classico',
    foil: false,
    customizada: true,
    hp: 150,
    atk1: 55,
    atk2: 95,
    nomeAtk1: 'Ataque 1',
    nomeAtk2: 'Ataque 2',
    custo1: [{ tipo: 'artifize', qtd: 1 }, { tipo: 'distincao', qtd: 1 }],
    custo2: [{ tipo: 'fervor', qtd: 2 }, { tipo: 'vetor', qtd: 1 }],
    habNome: 'Pulso de Essys',
    habTipo: 'ativa',
    habCargaMax: 3,
    habEfeito: 'cura',
    habValor: 25,
    habDesc: 'Recupera 25 HP do especialista.',
    traits: [],
    abilities: [],
    lore: '',
    tags: ['customizadas'],
    createdAt: now,
    updatedAt: now,
  };
}

function createEmptyAccountDraft(): ArkAccount {
  return {
    id: generateId('ark_acc'),
    name: '',
    handle: '',
    bio: '',
    avatarColor: AVATAR_SWATCHES[Math.floor(Math.random() * AVATAR_SWATCHES.length)],
    bannerColor: '#28031a',
    trayColor: ARK_TRAY_DEFAULT,
    deckCardIds: [],
    deckEssences: [...ARK_DEFAULT_ESSENCES],
    ownedCardIds: {},
    createdAt: new Date().toISOString(),
  };
}

function FighterSelectTile({
  card,
  selected,
  inDeck,
  onClick,
  onDoubleClick,
  onEdit,
  onHoverChange,
}: {
  card: ArkCard;
  selected?: boolean;
  inDeck?: boolean;
  onClick: () => void;
  onDoubleClick?: () => void;
  onEdit: () => void;
  onHoverChange?: (hovering: boolean) => void;
}) {
  const stats = resolveCardBattleStats(card);
  const badge = getCardFranchiseBadge(card);
  const safeArt = card.artUrl ? sanitizeAssetUrl(card.artUrl) : '';
  const monogram = (card.name || 'AR').slice(0, 2).toUpperCase();

  const isPokemonArt = badge.franchise === 'pokemon';

  return (
    <button
      type="button"
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onEdit();
      }}
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
      onFocus={() => onHoverChange?.(true)}
      onBlur={() => onHoverChange?.(false)}
      aria-pressed={Boolean(selected)}
      aria-label={`${card.name} — HP ${stats.hp}, Ataque ${stats.atk1}. Clique para selecionar, botão direito para editar.`}
      data-ark-fighter={card.id}
      className={`quime-pixel-ui group relative aspect-square w-full rounded-none overflow-hidden text-left select-none cursor-pointer border-2 transition-transform duration-150 focus:outline-none ${
        selected ? 'z-10' : 'hover:z-10'
      }`}
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: hueShiftShade(safeHexColor(card.colorPrimary, QUIME_PALETTE.uiSurface), -0.45),
        borderColor: selected ? QUIME_PALETTE.uiRose : inDeck ? QUIME_PALETTE.uiEmerald : QUIME_PALETTE.uiBorderMid,
        boxShadow: selected
          ? `0 0 0 2px ${QUIME_PALETTE.uiRose}, 4px 4px 0 ${QUIME_PALETTE.inkDeep}`
          : `3px 3px 0 ${QUIME_PALETTE.inkDeep}`,
      }}
    >
      {/* Franchise accent edge */}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1 z-20"
        style={{ backgroundColor: badge.color }}
      />

      {/* Full-bleed character square portrait */}
      {safeArt ? (
        <img
          src={safeArt}
          alt={card.name}
          loading="lazy"
          style={isPokemonArt ? { imageRendering: 'pixelated' } : undefined}
          className={
            isPokemonArt
              ? 'w-full h-full object-contain p-2 transition-transform duration-150 group-hover:scale-105'
              : 'w-full h-full object-cover object-top transition-transform duration-150 group-hover:scale-105'
          }
        />
      ) : (
        <div
          className="w-full h-full flex items-center justify-center font-bold text-2xl tracking-tight"
          style={{
            backgroundColor: hueShiftShade(badge.color, -0.55),
            color: QUIME_PALETTE.uiCream,
          }}
        >
          {monogram}
        </div>
      )}

      {/* Deck marker */}
      {inDeck && (
        <span
          className="absolute top-1.5 left-1.5 z-20 px-1.5 py-0.5 rounded-none border text-[9px] font-bold tracking-wide"
          style={{
            backgroundColor: QUIME_PALETTE.uiEmerald,
            borderColor: QUIME_PALETTE.inkDeep,
            color: QUIME_PALETTE.inkDeep,
          }}
        >
          DECK
        </span>
      )}

      {/* Selected fighter corner tag */}
      {selected && (
        <span
          className="absolute top-1.5 right-1.5 z-20 w-5 h-5 rounded-none border flex items-center justify-center"
          style={{
            backgroundColor: QUIME_PALETTE.uiRose,
            borderColor: QUIME_PALETTE.inkDeep,
            color: QUIME_PALETTE.uiCream,
          }}
        >
          <Check className="w-3 h-3 stroke-[3]" />
        </span>
      )}

      {/* Base nameplate (always visible when not hovered) */}
      <div
        className="absolute inset-x-0 bottom-0 z-10 px-2 py-1 border-t transition-opacity duration-150 group-hover:opacity-0 group-focus-visible:opacity-0"
        style={{
          backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.88),
          borderColor: hexWithAlpha(QUIME_PALETTE.uiBorderMid, 0.7),
        }}
      >
        <div
          className="text-[10px] font-bold leading-tight truncate"
          style={{ color: QUIME_PALETTE.uiCream }}
        >
          {card.name}
        </div>
      </div>

      {/* Fighting-game hover stats overlay (crisp pixel card, no backdrop-blur) */}
      <div
        className="absolute inset-0 z-20 p-2 flex flex-col justify-between gap-1 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150"
        style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.94) }}
      >
        <div className="pt-0.5 space-y-0.5 min-w-0">
          <div className="text-[10px] font-bold truncate leading-tight" style={{ color: QUIME_PALETTE.uiCream }}>
            {card.name}
          </div>
          <div
            className="text-[10px] font-bold tabular-nums leading-none"
            style={{ color: stats.corHp }}
          >
            HP {stats.hp}
          </div>
        </div>

        <div className="space-y-1 min-w-0">
          <div className="grid grid-cols-2 gap-1 text-[10px] tabular-nums">
            <div
              className="rounded-none border px-1 py-0.5 flex items-center justify-between gap-0.5"
              style={{ backgroundColor: QUIME_PALETTE.uiSurface, borderColor: QUIME_PALETTE.uiBorderMid }}
            >
              <span className="text-[8px]" style={{ color: QUIME_PALETTE.uiMuted }}>A1</span>
              <span className="font-bold" style={{ color: QUIME_PALETTE.uiCream }}>{stats.atk1}</span>
            </div>
            <div
              className="rounded-none border px-1 py-0.5 flex items-center justify-between gap-0.5"
              style={{ backgroundColor: QUIME_PALETTE.uiSurface, borderColor: QUIME_PALETTE.uiBorderMid }}
            >
              <span className="text-[8px]" style={{ color: QUIME_PALETTE.uiMuted }}>A2</span>
              <span className="font-bold" style={{ color: QUIME_PALETTE.uiCream }}>{stats.atk2 > 0 ? stats.atk2 : '—'}</span>
            </div>
          </div>
          <div className="text-[9px] truncate leading-tight" style={{ color: QUIME_PALETTE.uiGold }} title={stats.habNome}>
            ✦ {stats.habNome}
          </div>
        </div>
      </div>
    </button>
  );
}

export function ArkanyamonView({
  data,
  activeTab: controlledTab,
  onChangeTab,
  onUpdateData,
  onInviteFriend,
  onNotify,
  onRequestGoogleSignIn,
  onMajorChange,
  onMatchVictory,
}: ArkanyamonViewProps) {
  const [internalTab, setInternalTab] = useState<ArkTab>('cartas');
  const tab = controlledTab ?? internalTab;
  const setTab = onChangeTab ?? setInternalTab;

  // Filters, collapsible franchise folders & inspector (Cartas)
  const [search, setSearch] = useState('');
  const [franchiseFilter, setFranchiseFilter] = useState<'TODAS' | ArkFranchiseId>('TODAS');
  const [expandedFolders, setExpandedFolders] = useState<Record<ArkFranchiseId, boolean>>({
    arkanis: true,
    pokemon: true,
    fnaf: false,
    steven_universo: false,
    my_little_pony: false,
    ordem_paranormal: false,
    miraculous: false,
    customizadas: true,
  });
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [previewCardId, setPreviewCardId] = useState<string | null>(null);
  const [onlyInDeck, setOnlyInDeck] = useState(false);
  const [zoomedCard, setZoomedCard] = useState<ArkCard | null>(null);

  // Card Creator / Editor modal
  const [editingCard, setEditingCard] = useState<ArkCard | null>(null);
  const [isNewCard, setIsNewCard] = useState(false);
  const [addToCreatorDeck, setAddToCreatorDeck] = useState(true);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const cardArtInputRef = useRef<HTMLInputElement>(null);

  // Deck builder state
  const [deckAccountId, setDeckAccountId] = useState<string>(
    data.player1AccountId || data.activeAccountId || data.accounts[0]?.id || ''
  );
  const [deckSearch, setDeckSearch] = useState('');
  const [showSupportsRef, setShowSupportsRef] = useState(false);

  // Account creator/editor modal
  const [editingAccount, setEditingAccount] = useState<ArkAccount | null>(null);
  const [isNewAccount, setIsNewAccount] = useState(false);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const autoSyncedRef = useRef(false);

  // Auto-populate all 182 official franchise cards once when entering Arkanyamon if missing
  useEffect(() => {
    if (autoSyncedRef.current) return;
    const existingCodes = new Set(data.cards.map((c) => c.tcgCode).filter(Boolean));
    const existingIds = new Set(data.cards.map((c) => c.id));
    const missing = OFFICIAL_ARK_SPECIALISTS.filter(
      (s) => !existingCodes.has(s.codigo) && !existingIds.has(`ark_off_${s.codigo}`)
    );
    autoSyncedRef.current = true;
    if (missing.length > 0) {
      const now = new Date().toISOString();
      const added = missing.map((s) => officialSpecialistToArkCard(s, now));
      onUpdateData((prev) => ({
        ...prev,
        cards: [...prev.cards, ...added],
      }));
    }
  }, [data.cards, onUpdateData]);

  // Sync selected deck account ID when accounts change
  useEffect(() => {
    if (data.accounts.length === 0) {
      setDeckAccountId('');
      return;
    }
    if (!data.accounts.some((a) => a.id === deckAccountId)) {
      setDeckAccountId(data.player1AccountId || data.accounts[0].id);
    }
  }, [data.accounts, data.player1AccountId, deckAccountId]);

  // Escape key closes open modals cleanly
  useEffect(() => {
    if (!editingCard && !editingAccount && !zoomedCard) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (mediaModalOpen) return;
      if (zoomedCard) setZoomedCard(null);
      else if (editingCard) setEditingCard(null);
      else if (editingAccount) setEditingAccount(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingCard, editingAccount, zoomedCard, mediaModalOpen]);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const playPreviewAudio = (url?: string) => {
    if (!url) return;
    const vol = typeof data.audioVolume === 'number' ? data.audioVolume : 0.7;
    if (isCustomArkSfx(url)) {
      playArkSynthSfx(url, vol);
      return;
    }
    const safeUrl = sanitizeAssetUrl(url);
    if (!safeUrl) return;
    try {
      previewAudioRef.current?.pause();
      const audio = new Audio(safeUrl);
      audio.volume = vol;
      previewAudioRef.current = audio;
      void audio.play().catch(() => {
        // ignore autoplay restrictions
      });
    } catch {
      // ignore
    }
  };

  const missingOfficialCount = useMemo(() => {
    const existingCodes = new Set(data.cards.map((c) => c.tcgCode).filter(Boolean));
    const existingIds = new Set(data.cards.map((c) => c.id));
    return OFFICIAL_ARK_SPECIALISTS.filter(
      (s) => !existingCodes.has(s.codigo) && !existingIds.has(`ark_off_${s.codigo}`)
    ).length;
  }, [data.cards]);

  const handleImportOfficials = () => {
    const existingCodes = new Set(data.cards.map((c) => c.tcgCode).filter(Boolean));
    const existingIds = new Set(data.cards.map((c) => c.id));
    const now = new Date().toISOString();
    const toAdd = OFFICIAL_ARK_SPECIALISTS.filter(
      (s) => !existingCodes.has(s.codigo) && !existingIds.has(`ark_off_${s.codigo}`)
    ).map((s) => officialSpecialistToArkCard(s, now));

    if (toAdd.length === 0) {
      onNotify(`Todas as ${OFFICIAL_ARK_SPECIALISTS.length} cartas oficiais já estão na coleção.`);
      return;
    }

    onUpdateData((prev) => ({
      ...prev,
      cards: [...prev.cards, ...toAdd],
    }));
    onMajorChange?.();
    onNotify(`${toAdd.length} carta(s) oficial(is) importada(s)!`);
  };

  const handleExportJson = () => {
    triggerFileDownload(
      `arkanyamon-colecao-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(data, null, 2),
      'application/json'
    );
    onNotify('Backup do Arkanyamon exportado.');
  };

  // --- Card CRUD ---
  const openNewCardCreator = () => {
    setIsNewCard(true);
    setAddToCreatorDeck(true);
    setEditingCard(createEmptyCardDraft(data.activeAccountId || data.accounts[0]?.id));
  };

  const openEditCard = (card: ArkCard) => {
    const stats = resolveCardBattleStats(card);
    setIsNewCard(false);
    setAddToCreatorDeck(false);
    setEditingCard({
      ...card,
      franchise: resolveCardFranchise(card),
      tcgRarity: card.tcgRarity || (card.customizada ? 'CUSTOM' : 'BASICO'),
      hp: stats.hp,
      atk1: stats.atk1,
      atk2: stats.atk2,
      nomeAtk1: stats.nomeAtk1,
      nomeAtk2: stats.nomeAtk2,
      custo1: stats.custo1.map((c) => ({ ...c })),
      custo2: stats.custo2.map((c) => ({ ...c })),
      corHp: stats.corHp,
      habNome: stats.habNome,
      habTipo: stats.habTipo,
      habCargaMax: stats.habCargaMax,
      habEfeito: stats.habEfeito,
      habValor: stats.habValor,
      habDesc: stats.habDesc,
    });
  };

  const handleCardArtUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      onNotify('Escolha uma imagem de até 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditingCard((prev) => (prev ? { ...prev, artUrl: reader.result as string } : prev));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const adjustDraftCost = (slot: 1 | 2, essId: ArkEssenceId, delta: 1 | -1) => {
    setEditingCard((prev) => {
      if (!prev) return prev;
      const key = slot === 1 ? 'custo1' : 'custo2';
      const current = [...(prev[key] || [])];
      const total = totalCostOrbs(current);
      if (delta > 0 && total >= ARK_MAX_ATTACK_COST) return prev;
      const idx = current.findIndex((c) => c.tipo === essId);
      if (idx >= 0) {
        const nextQty = current[idx].qtd + delta;
        if (nextQty <= 0) current.splice(idx, 1);
        else current[idx] = { tipo: essId, qtd: nextQty };
      } else if (delta > 0) {
        current.push({ tipo: essId, qtd: 1 });
      }
      return { ...prev, [key]: current };
    });
  };

  const handleSaveCard = (e: FormEvent) => {
    e.preventDefault();
    if (!editingCard) return;
    const cleanName = editingCard.name.trim();
    if (cleanName.length < 2) {
      onNotify('Digite um nome com ao menos 2 caracteres.');
      return;
    }
    const c1 = (editingCard.custo1 || []).filter((c) => c.qtd > 0);
    if (c1.length === 0) {
      onNotify('Defina ao menos 1 essência no custo do Ataque 1.');
      return;
    }
    const atk2Val = Math.max(0, Math.min(300, Math.trunc(Number(editingCard.atk2) || 0)));
    const c2 = atk2Val > 0 ? (editingCard.custo2 || []).filter((c) => c.qtd > 0) : [];
    if (atk2Val > 0 && c2.length === 0) {
      onNotify('Defina ao menos 1 essência no Ataque 2 (ou deixe ATK 2 = 0).');
      return;
    }

    const now = new Date().toISOString();
    const franchise: ArkFranchiseId = editingCard.franchise || 'customizadas';
    const franchiseDef = ARK_FRANCHISE_MAP[franchise];
    const rar: ArkTcgRarity = franchise === 'customizadas' ? 'CUSTOM' : editingCard.tcgRarity || 'BASICO';
    const primaryEss = ARK_ESSENCE_MAP[migrateLegacyEssenceId(c1[0].tipo)];
    const corHp = safeHexColor(editingCard.corHp, '#f3d4ff');

    const saved: ArkCard = {
      ...editingCard,
      franchise,
      name: cleanName.slice(0, 48),
      tcgRarity: rar,
      rarity: franchiseDef.sigla,
      archetype: franchiseDef.nome,
      customizada: franchise === 'customizadas',
      foil: editingCard.foil,
      element: primaryEss?.elemento || editingCard.element || 'Regras',
      corHp,
      colorSecondary: corHp,
      hp: Math.max(40, Math.min(400, Math.trunc(Number(editingCard.hp) || 140))),
      atk1: Math.max(10, Math.min(300, Math.trunc(Number(editingCard.atk1) || 45))),
      atk2: atk2Val,
      nomeAtk1: (editingCard.nomeAtk1 || 'Ataque 1').trim().slice(0, 36),
      nomeAtk2: atk2Val > 0 ? (editingCard.nomeAtk2 || 'Ataque 2').trim().slice(0, 36) : '',
      custo1: c1,
      custo2: c2,
      habNome: (editingCard.habNome || 'Pulso de Essys').trim().slice(0, 36),
      habTipo: editingCard.habTipo || 'ativa',
      habCargaMax: Math.max(1, Math.min(6, Math.trunc(Number(editingCard.habCargaMax) || 3))),
      habEfeito: editingCard.habEfeito || 'cura',
      habValor: Math.max(1, Math.min(200, Math.trunc(Number(editingCard.habValor) || 25))),
      habDesc: (editingCard.habDesc || '').trim().slice(0, 140),
      updatedAt: now,
    };

    onUpdateData((prev) => {
      const exists = prev.cards.some((c) => c.id === saved.id);
      const nextCards = exists
        ? prev.cards.map((c) => (c.id === saved.id ? saved : c))
        : [saved, ...prev.cards];

      let nextAccounts = prev.accounts;
      if (isNewCard && saved.creatorAccountId) {
        nextAccounts = prev.accounts.map((acc) => {
          if (acc.id !== saved.creatorAccountId) return acc;
          const nextOwned = {
            ...(acc.ownedCardIds || {}),
            [saved.id]: (acc.ownedCardIds?.[saved.id] || 0) + 1,
          };
          const currentDeck = [...(acc.deckCardIds || [])];
          if (addToCreatorDeck && currentDeck.length < ARK_MAX_DECK && !currentDeck.includes(saved.id)) {
            currentDeck.push(saved.id);
          }
          return { ...acc, ownedCardIds: nextOwned, deckCardIds: currentDeck };
        });
      }

      return { ...prev, cards: nextCards, accounts: nextAccounts };
    });

    setSelectedCardId(saved.id);
    setEditingCard(null);
    onMajorChange?.();
    onNotify(isNewCard ? `Carta "${saved.name}" criada!` : `Carta "${saved.name}" atualizada.`);
  };

  const handleDuplicateCard = (card: ArkCard) => {
    const now = new Date().toISOString();
    const copy: ArkCard = {
      ...card,
      id: generateId('ark_card'),
      tcgCode: undefined,
      name: `${card.name} (Cópia)`.slice(0, 32),
      tcgRarity: 'CUSTOM',
      rarity: 'CUSTOM',
      customizada: true,
      custo1: card.custo1?.map((c) => ({ ...c })),
      custo2: card.custo2?.map((c) => ({ ...c })),
      createdAt: now,
      updatedAt: now,
    };
    onUpdateData((prev) => ({ ...prev, cards: [copy, ...prev.cards] }));
    setSelectedCardId(copy.id);
    onNotify(`"${card.name}" duplicada.`);
  };

  const handleDeleteCard = (cardId: string) => {
    const target = data.cards.find((c) => c.id === cardId);
    onUpdateData((prev) => ({
      ...prev,
      cards: prev.cards.filter((c) => c.id !== cardId),
      accounts: prev.accounts.map((acc) => {
        const nextOwned = { ...(acc.ownedCardIds || {}) };
        delete nextOwned[cardId];
        return {
          ...acc,
          ownedCardIds: nextOwned,
          deckCardIds: (acc.deckCardIds || []).filter((id) => id !== cardId),
        };
      }),
      decks: prev.decks.map((d) => ({
        ...d,
        cards: d.cards.filter((c) => c.cardId !== cardId),
      })),
    }));
    if (selectedCardId === cardId) setSelectedCardId(null);
    if (previewCardId === cardId) setPreviewCardId(null);
    onMajorChange?.();
    if (target) onNotify(`"${target.name}" removida.`);
  };

  // --- Deck CRUD ---
  const toggleCardInAccountDeck = (accountId: string, cardId: string) => {
    const acc = data.accounts.find((a) => a.id === accountId);
    if (!acc) return;
    const current = (acc.deckCardIds || []).filter((id) => data.cards.some((c) => c.id === id));
    if (current.includes(cardId)) {
      const next = current.filter((id) => id !== cardId);
      onUpdateData((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => (a.id === accountId ? { ...a, deckCardIds: next } : a)),
      }));
      return;
    }
    if (current.length >= ARK_MAX_DECK) {
      onNotify(`Deck de ${acc.name} já tem ${ARK_MAX_DECK}/${ARK_MAX_DECK} especialistas.`);
      return;
    }
    const next = [...current, cardId];
    onUpdateData((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a.id === accountId ? { ...a, deckCardIds: next } : a)),
    }));
  };

  const toggleEssenceInAccountDeck = (accountId: string, essId: ArkEssenceId) => {
    const acc = data.accounts.find((a) => a.id === accountId);
    if (!acc) return;
    const current = [...(acc.deckEssences || [])];
    if (current.includes(essId)) {
      if (current.length <= 1) {
        onNotify('Mantenha ao menos 1 essência no deck.');
        return;
      }
      onUpdateData((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === accountId ? { ...a, deckEssences: current.filter((id) => id !== essId) } : a
        ),
      }));
      return;
    }
    if (current.length >= ARK_MAX_ESSENCES) {
      onNotify(`Limite máximo de ${ARK_MAX_ESSENCES} essências atingido.`);
      return;
    }
    onUpdateData((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accountId ? { ...a, deckEssences: [...current, essId] } : a
      ),
    }));
  };

  const handleQuickAutoDeck = (accountId: string) => {
    if (data.cards.length === 0) {
      onNotify('Crie ou importe especialistas primeiro.');
      return;
    }
    const picked = shuffleArray(data.cards).slice(0, ARK_MAX_DECK);
    const suggestedEss = suggestEssencesForCards(picked);
    onUpdateData((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accountId
          ? {
              ...a,
              deckCardIds: picked.map((c) => c.id),
              deckEssences: suggestedEss,
            }
          : a
      ),
    }));
    const accName = data.accounts.find((a) => a.id === accountId)?.name || 'Conta';
    onNotify(`Deck de ${accName} sorteado (${picked.length} cartas + ${suggestedEss.length} essências).`);
  };

  const handleSuggestDeckEssences = (accountId: string) => {
    const acc = data.accounts.find((a) => a.id === accountId);
    if (!acc) return;
    const deckCards = (acc.deckCardIds || [])
      .map((id) => data.cards.find((c) => c.id === id))
      .filter((c): c is ArkCard => Boolean(c));
    const suggested = suggestEssencesForCards(deckCards);
    onUpdateData((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accountId ? { ...a, deckEssences: suggested } : a
      ),
    }));
    onNotify(`${suggested.length} essência(s) ajustada(s) aos golpes do deck.`);
  };

  // --- Account CRUD (zero points, zero levels) ---
  const openNewAccount = () => {
    setIsNewAccount(true);
    setEditingAccount(createEmptyAccountDraft());
  };

  const openEditAccount = (acc: ArkAccount) => {
    setIsNewAccount(false);
    setEditingAccount({
      ...acc,
      trayColor: safeHexColor(acc.trayColor, ARK_TRAY_DEFAULT),
      deckCardIds: [...(acc.deckCardIds || [])],
      deckEssences:
        acc.deckEssences && acc.deckEssences.length > 0
          ? [...acc.deckEssences]
          : [...ARK_DEFAULT_ESSENCES],
    });
  };

  const handleSaveAccount = (e: FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;
    const cleanName = editingAccount.name.trim();
    if (!cleanName) {
      onNotify('Digite o nome da conta.');
      return;
    }
    const cleanHandle =
      editingAccount.handle.trim() ||
      `@${cleanName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '')}`;
    const saved: ArkAccount = {
      ...editingAccount,
      name: cleanName.slice(0, 24),
      handle: cleanHandle.slice(0, 28),
      trayColor: safeHexColor(editingAccount.trayColor, ARK_TRAY_DEFAULT),
      deckEssences:
        editingAccount.deckEssences && editingAccount.deckEssences.length > 0
          ? editingAccount.deckEssences.slice(0, ARK_MAX_ESSENCES)
          : [...ARK_DEFAULT_ESSENCES],
    };

    onUpdateData((prev) => {
      const exists = prev.accounts.some((a) => a.id === saved.id);
      const nextAccounts = exists
        ? prev.accounts.map((a) => (a.id === saved.id ? saved : a))
        : [...prev.accounts, saved];
      const nextActive = prev.activeAccountId || saved.id;
      const nextP1 = prev.player1AccountId || nextAccounts[0]?.id || '';
      const nextP2 =
        prev.player2AccountId && prev.player2AccountId !== nextP1
          ? prev.player2AccountId
          : nextAccounts.find((a) => a.id !== nextP1)?.id || '';
      return {
        ...prev,
        accounts: nextAccounts,
        activeAccountId: nextActive,
        player1AccountId: nextP1,
        player2AccountId: nextP2,
      };
    });

    setDeckAccountId(saved.id);
    setEditingAccount(null);
    onMajorChange?.();
    onNotify(isNewAccount ? `Conta "${saved.name}" criada!` : `Conta "${saved.name}" atualizada.`);
  };

  const handleDeleteAccount = (accId: string) => {
    const target = data.accounts.find((a) => a.id === accId);
    onUpdateData((prev) => {
      const rest = prev.accounts.filter((a) => a.id !== accId);
      const nextActive = prev.activeAccountId === accId ? rest[0]?.id || '' : prev.activeAccountId;
      const nextP1 = prev.player1AccountId === accId ? rest[0]?.id || '' : prev.player1AccountId;
      const nextP2 =
        prev.player2AccountId === accId || prev.player2AccountId === nextP1
          ? rest.find((a) => a.id !== nextP1)?.id || ''
          : prev.player2AccountId;
      return {
        ...prev,
        accounts: rest,
        activeAccountId: nextActive,
        player1AccountId: nextP1,
        player2AccountId: nextP2,
      };
    });
    onMajorChange?.();
    if (target) onNotify(`Conta "${target.name}" removida.`);
  };

  // Filtered lists grouped by the 8 collapsible franchise folders
  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.cards.filter((c) => {
      const fr = resolveCardFranchise(c);
      if (franchiseFilter !== 'TODAS' && fr !== franchiseFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.nomeAtk1 || '').toLowerCase().includes(q) ||
        (c.nomeAtk2 || '').toLowerCase().includes(q) ||
        (c.habNome || '').toLowerCase().includes(q) ||
        (c.element || '').toLowerCase().includes(q) ||
        (ARK_FRANCHISE_MAP[fr]?.nome || '').toLowerCase().includes(q)
      );
    });
  }, [data.cards, search, franchiseFilter]);

  const cardsByFranchise = useMemo(() => {
    const map: Record<ArkFranchiseId, ArkCard[]> = {
      arkanis: [],
      pokemon: [],
      fnaf: [],
      steven_universo: [],
      my_little_pony: [],
      ordem_paranormal: [],
      miraculous: [],
      customizadas: [],
    };
    for (const c of filteredCards) {
      map[resolveCardFranchise(c)].push(c);
    }
    return map;
  }, [filteredCards]);

  const toggleFolder = (id: ArkFranchiseId) => {
    setExpandedFolders((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const inspectedCard = useMemo(() => {
    const validIds = new Set(data.cards.map((c) => c.id));
    const resolvedId = resolveInspectedCardId(previewCardId, selectedCardId, validIds);
    return resolvedId ? data.cards.find((c) => c.id === resolvedId) || null : null;
  }, [data.cards, previewCardId, selectedCardId]);

  const activeDeckAccount = useMemo(
    () => data.accounts.find((a) => a.id === deckAccountId) || data.accounts[0] || null,
    [data.accounts, deckAccountId]
  );

  const deckCardsResolved = useMemo(() => {
    if (!activeDeckAccount) return [];
    const map = new Map(data.cards.map((c) => [c.id, c]));
    return (activeDeckAccount.deckCardIds || [])
      .map((id) => map.get(id))
      .filter((c): c is ArkCard => Boolean(c));
  }, [activeDeckAccount, data.cards]);

  const deckNeededEssences = useMemo(() => {
    const set = new Set<ArkEssenceId>();
    for (const card of deckCardsResolved) {
      const s = resolveCardBattleStats(card);
      for (const c of [...s.custo1, ...s.custo2]) set.add(c.tipo);
    }
    return set;
  }, [deckCardsResolved]);

  const deckEssenceCurve = useMemo(() => {
    const buckets: Array<{ label: string; cards: number; attacks: number }> = [
      { label: '0', cards: 0, attacks: 0 },
      { label: '1', cards: 0, attacks: 0 },
      { label: '2', cards: 0, attacks: 0 },
      { label: '3', cards: 0, attacks: 0 },
      { label: '4+', cards: 0, attacks: 0 },
    ];
    let totalPrimaryCost = 0;
    for (const card of deckCardsResolved) {
      const st = resolveCardBattleStats(card);
      const c1 = totalCostOrbs(st.custo1);
      totalPrimaryCost += c1;
      const idx1 = c1 >= 4 ? 4 : Math.max(0, c1);
      buckets[idx1].cards += 1;
      buckets[idx1].attacks += 1;
      if (st.atk2 > 0 && st.custo2.length > 0) {
        const c2 = totalCostOrbs(st.custo2);
        const idx2 = c2 >= 4 ? 4 : Math.max(0, c2);
        buckets[idx2].attacks += 1;
      }
    }
    const maxCount = Math.max(1, ...buckets.map((b) => Math.max(b.cards, b.attacks)));
    const avgCost =
      deckCardsResolved.length > 0 ? totalPrimaryCost / deckCardsResolved.length : 0;
    return { buckets, maxCount, avgCost };
  }, [deckCardsResolved]);

  const deckFilteredCatalog = useMemo(() => {
    const q = deckSearch.trim().toLowerCase();
    if (!q) return data.cards;
    return data.cards.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.habNome || '').toLowerCase().includes(q) ||
        (c.nomeAtk1 || '').toLowerCase().includes(q) ||
        ARK_FRANCHISE_MAP[resolveCardFranchise(c)].nome.toLowerCase().includes(q)
    );
  }, [data.cards, deckSearch]);

  // --- If on Mesa tab, give full viewport to the real 2P Battle Arena ---
  const showTopSubBar = tab !== 'mesa';

  return (
    <div
      className="quime-pixel-ui quime-pixel-shell h-full flex flex-col overflow-hidden"
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.uiBg,
        color: QUIME_PALETTE.uiCream,
      }}
    >
      {/* Single unified pixel top bar (hidden when inside live Arena so battle gets max vertical space) */}
      {showTopSubBar && (
        <header
          className="px-4 py-2.5 border-b-[3px] flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: QUIME_PALETTE.uiSurface,
            borderColor: QUIME_PALETTE.uiBorderMid,
          }}
        >
          <div className="flex items-center gap-2 min-w-0 overflow-x-auto">
            <div
              className="inline-flex items-center gap-1.5 p-1 border-2 rounded-none"
              style={{
                backgroundColor: QUIME_PALETTE.inkDeep,
                borderColor: QUIME_PALETTE.uiBorderMid,
              }}
            >
              {(
                [
                  ['cartas', 'Cartas', Sparkles],
                  ['baralhos', 'Baralhos', Layers],
                  ['mesa', 'Arena 2P', Swords],
                  ['contas', 'Contas', Users],
                ] as Array<[ArkTab, string, typeof Sparkles]>
              ).map(([id, label, Icon]) => (
                <PixelButton
                  key={id}
                  tone="rose"
                  size="xs"
                  active={tab === id}
                  onClick={() => setTab(id)}
                  title={label}
                  aria-label={label}
                  className="whitespace-nowrap"
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="cg-legend">{label}</span>
                </PixelButton>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {missingOfficialCount > 0 && (
              <PixelButton
                tone="rose"
                size="xs"
                onClick={handleImportOfficials}
                title={`Importar ${missingOfficialCount} especialistas oficiais do Arkanyamon`}
                aria-label={`Importar ${missingOfficialCount} especialistas oficiais`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>+{missingOfficialCount}</span>
              </PixelButton>
            )}
            <PixelButton
              tone="default"
              size="xs"
              onClick={handleExportJson}
              title="Exportar backup JSON do Arkanyamon"
              aria-label="Exportar backup JSON do Arkanyamon"
            >
              <Download className="w-3.5 h-3.5" />
            </PixelButton>
            <PixelButton
              tone="default"
              size="xs"
              onClick={openNewAccount}
              title="Nova conta"
              aria-label="Nova conta"
            >
              <UserPlus className="w-3.5 h-3.5" />
            </PixelButton>
            {onInviteFriend && (
              <PixelButton
                tone="rose"
                size="xs"
                onClick={onInviteFriend}
                title="Convidar amigo no Chat"
                aria-label="Convidar amigo no Chat"
                data-custom-id="cas:invite"
                data-custom-label="Convidar"
                data-custom-icon="message-circle"
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </PixelButton>
            )}
            <PixelButton
              tone="gold"
              active
              size="xs"
              onClick={openNewCardCreator}
              title="Nova carta"
              aria-label="Nova carta"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="cg-legend">Nova carta</span>
            </PixelButton>
          </div>
        </header>
      )}

      {/* TAB: CARTAS (Especialistas) */}
      {tab === 'cartas' && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            {/* Clean search, quick filters & fighter-select hint strip */}
            <div className="px-4 py-2.5 border-b border-[var(--cg-border)] bg-[var(--cg-bg)]/60 shrink-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--cg-ink-muted)]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar personagem, golpe ou habilidade..."
                    className="w-full h-8.5 pl-8.5 pr-8 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] focus:border-[#EC4899] focus:outline-none text-xs text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)] transition-colors"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Limpar busca"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <select
                  value={franchiseFilter}
                  onChange={(e) => setFranchiseFilter(e.target.value as 'TODAS' | ArkFranchiseId)}
                  aria-label="Filtrar por franquia"
                  className="h-8.5 px-3 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-xs font-medium text-[var(--cg-ink)]"
                >
                  <option value="TODAS">Todas as franquias</option>
                  {ARK_FRANCHISES.map((fr) => (
                    <option key={fr.id} value={fr.id}>
                      {fr.nome}
                    </option>
                  ))}
                </select>
                {activeDeckAccount && (
                  <button
                    type="button"
                    onClick={() => setOnlyInDeck((v) => !v)}
                    className={`h-8.5 px-2.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      onlyInDeck
                        ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                        : 'bg-[var(--cg-surface)] border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    No deck ({(activeDeckAccount.deckCardIds || []).length}/{ARK_MAX_DECK})
                  </button>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const allOpen = ARK_FRANCHISES.every((f) => expandedFolders[f.id]);
                      const next = Object.fromEntries(
                        ARK_FRANCHISES.map((f) => [f.id, !allOpen])
                      ) as Record<ArkFranchiseId, boolean>;
                      setExpandedFolders(next);
                    }}
                    className="h-8 px-2.5 rounded-lg text-[11px] font-medium border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface)] transition-colors cursor-pointer"
                  >
                    {ARK_FRANCHISES.every((f) => expandedFolders[f.id])
                      ? 'Recolher tudo'
                      : 'Expandir tudo'}
                  </button>
                  <span className="text-[11px] font-mono tabular-nums px-2 py-1 rounded-md bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)]">
                    {onlyInDeck && activeDeckAccount
                      ? filteredCards.filter((c) => activeDeckAccount.deckCardIds?.includes(c.id)).length
                      : filteredCards.length}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--cg-ink-muted)]">
                <span>
                  Passe o mouse para ver stats · <strong className="text-[var(--cg-ink)] font-medium">Clique</strong> para selecionar · <strong className="text-[var(--cg-ink)] font-medium">Clique duplo</strong> para deck · <strong className="text-[#F472B6] font-medium">Botão direito</strong> para editar
                </span>
              </div>
            </div>

            {/* 8 Collapsible Franchise Rosters (Fighting-Game Select Squares) */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
              {ARK_FRANCHISES.filter(
                (fr) => franchiseFilter === 'TODAS' || franchiseFilter === fr.id
              ).map((fr) => {
                const rawFolderCards = cardsByFranchise[fr.id] || [];
                const folderCards =
                  onlyInDeck && activeDeckAccount
                    ? rawFolderCards.filter((c) => activeDeckAccount.deckCardIds?.includes(c.id))
                    : rawFolderCards;
                const isOpen = Boolean(search.trim()) || onlyInDeck || expandedFolders[fr.id];
                if ((search.trim() || onlyInDeck) && folderCards.length === 0) return null;

                return (
                  <section
                    key={fr.id}
                    className="rounded-none border-2 overflow-hidden"
                    style={{
                      backgroundColor: QUIME_PALETTE.uiSurface,
                      borderColor: QUIME_PALETTE.uiBorderMid,
                      boxShadow: `3px 3px 0 ${QUIME_PALETTE.inkDeep}`,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleFolder(fr.id)}
                      aria-expanded={isOpen}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:brightness-110 transition-colors text-left relative cursor-pointer"
                    >
                      <span
                        className="w-1.5 self-stretch rounded-none shrink-0"
                        style={{ backgroundColor: fr.cor }}
                      />
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 shrink-0" style={{ color: QUIME_PALETTE.uiMuted }} />
                      ) : (
                        <ChevronRight className="w-4 h-4 shrink-0" style={{ color: QUIME_PALETTE.uiMuted }} />
                      )}
                      {isOpen ? (
                        <FolderOpen className="w-4 h-4 shrink-0" style={{ color: fr.cor }} />
                      ) : (
                        <Folder className="w-4 h-4 shrink-0" style={{ color: fr.cor }} />
                      )}
                      <span className="text-xs font-bold tracking-tight" style={{ color: QUIME_PALETTE.uiCream }}>
                        {fr.nome}
                      </span>
                      <span
                        className="text-[11px] tabular-nums px-1.5 py-0.5 rounded-none border"
                        style={{
                          backgroundColor: QUIME_PALETTE.inkDeep,
                          borderColor: QUIME_PALETTE.uiBorderMid,
                          color: QUIME_PALETTE.uiMuted,
                        }}
                      >
                        {folderCards.length}
                      </span>
                      {fr.id === 'customizadas' && (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            openNewCardCreator();
                          }}
                          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-none border-2"
                          style={{
                            backgroundColor: QUIME_PALETTE.uiSurfaceElevated,
                            borderColor: QUIME_PALETTE.uiGold,
                            color: QUIME_PALETTE.uiGold,
                          }}
                        >
                          <Plus className="w-3 h-3" />
                          Criar
                        </span>
                      )}
                    </button>

                    {isOpen && (
                      <div
                        className="px-3.5 pb-3.5 pt-2.5 border-t-2"
                        style={{
                          borderColor: QUIME_PALETTE.uiBorderMid,
                          backgroundColor: QUIME_PALETTE.inkDeep,
                        }}
                      >
                        {folderCards.length === 0 ? (
                          <div className="py-5 text-center text-xs text-[var(--cg-ink-muted)]">
                            {fr.id === 'customizadas'
                              ? 'Nenhuma carta customizada ainda. Clique em "Nova carta" para criar.'
                              : 'Nenhuma carta nesta pasta.'}
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-2.5">
                            {folderCards.map((card) => (
                              <FighterSelectTile
                                key={card.id}
                                card={card}
                                selected={selectedCardId === card.id}
                                inDeck={Boolean(activeDeckAccount?.deckCardIds?.includes(card.id))}
                                onClick={() => {
                                  setSelectedCardId(card.id);
                                  setPreviewCardId(card.id);
                                }}
                                onDoubleClick={() => {
                                  if (activeDeckAccount) {
                                    toggleCardInAccountDeck(activeDeckAccount.id, card.id);
                                  }
                                }}
                                onEdit={() => {
                                  setSelectedCardId(card.id);
                                  setPreviewCardId(card.id);
                                  openEditCard(card);
                                }}
                                onHoverChange={(hovering) =>
                                  setPreviewCardId((prev) =>
                                    applyFighterHover(prev, card.id, hovering)
                                  )
                                }
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </div>

          {/* Right PC Card Preview Column (always keeps reserved empty space; sticky hover + full trading-card layout) */}
          <aside
            data-testid="arkanyamon-card-preview"
            data-preview-card-id={inspectedCard?.id || ''}
            className="w-[300px] xl:w-[324px] shrink-0 border-l border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-y-auto p-4 hidden lg:flex flex-col"
          >
            {inspectedCard && (() => {
              const st = resolveCardBattleStats(inspectedCard);
              return (
                <div className="space-y-3.5">
                  {/* Full Trading-Card Layout Preview */}
                  <div
                    className="w-full max-w-[264px] mx-auto"
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      openEditCard(inspectedCard);
                    }}
                  >
                    <SpecialistCard
                      card={inspectedCard}
                      size="grande"
                      interactiveHolo
                      selected={selectedCardId === inspectedCard.id}
                      onClick={() => setZoomedCard(inspectedCard)}
                      ariaLabel={`Ampliar carta ${inspectedCard.name}`}
                    />
                  </div>

                  {/* Utility actions */}
                  <div
                    className="flex items-center justify-between gap-1.5 pt-2 border-t-2"
                    style={{ borderColor: QUIME_PALETTE.uiBorderMid }}
                  >
                    <div className="flex items-center gap-1">
                      <PixelButton
                        tone="default"
                        size="xs"
                        onClick={() => setZoomedCard(inspectedCard)}
                        title="Ampliar carta (holográfica)"
                        aria-label="Ampliar carta com efeito holográfico"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </PixelButton>
                      {inspectedCard.soundUrl && (
                        <PixelButton
                          tone="default"
                          size="xs"
                          onClick={() => playPreviewAudio(inspectedCard.soundUrl)}
                          title="Ouvir áudio de entrada"
                          aria-label="Ouvir áudio de entrada"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </PixelButton>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <PixelButton
                        tone="rose"
                        size="xs"
                        onClick={() => openEditCard(inspectedCard)}
                        title="Editar carta"
                      >
                        <Pencil className="w-3 h-3" />
                        Editar
                      </PixelButton>
                      <PixelButton
                        tone="default"
                        size="xs"
                        onClick={() => handleDuplicateCard(inspectedCard)}
                        title="Duplicar carta"
                        aria-label="Duplicar carta"
                      >
                        <Copy className="w-3 h-3" />
                      </PixelButton>
                      <PixelButton
                        tone="rose"
                        size="xs"
                        onClick={() => handleDeleteCard(inspectedCard.id)}
                        title="Excluir carta"
                        aria-label="Excluir carta"
                      >
                        <Trash2 className="w-3 h-3" />
                      </PixelButton>
                    </div>
                  </div>

                  {/* Ability summary */}
                  <PixelPanel tone="default" noPadding className="p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate" style={{ color: QUIME_PALETTE.uiCream }}>
                        {st.habNome}
                      </span>
                      <span className="text-[10px] shrink-0" style={{ color: QUIME_PALETTE.uiGold }}>
                        {ARK_ABILITY_TYPE_SHORT[st.habTipo]} · {st.habCargaMax}t
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed" style={{ color: QUIME_PALETTE.uiMuted }}>
                      {st.habDesc || `${ARK_ABILITY_EFFECT_LABELS[st.habEfeito]} (${st.habValor})`}
                    </p>
                  </PixelPanel>

                  {inspectedCard.lore && (
                    <p
                      className="text-[11px] border-l-2 pl-2.5"
                      style={{ color: QUIME_PALETTE.uiMuted, borderColor: QUIME_PALETTE.uiBorderMid }}
                    >
                      {inspectedCard.lore}
                    </p>
                  )}

                  {/* Quick toggle in accounts' decks */}
                  {data.accounts.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiMuted }}>
                        Decks das contas
                      </span>
                      <div className="flex flex-col gap-1.5">
                        {data.accounts.map((acc) => {
                          const inAccDeck = (acc.deckCardIds || []).includes(inspectedCard.id);
                          return (
                            <PixelButton
                              key={acc.id}
                              tone={inAccDeck ? 'emerald' : 'default'}
                              active={inAccDeck}
                              size="xs"
                              onClick={() => toggleCardInAccountDeck(acc.id, inspectedCard.id)}
                              className="w-full justify-between"
                            >
                              <span className="truncate">{acc.name}</span>
                              <span className="text-[10px] shrink-0">
                                {inAccDeck ? 'No deck ✓' : `+ (${(acc.deckCardIds || []).length}/${ARK_MAX_DECK})`}
                              </span>
                            </PixelButton>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </aside>
        </div>
      )}

      {/* TAB: BARALHOS (6 Especialistas + até 6 Essências por conta + guia de 8 Suportes) */}
      {tab === 'baralhos' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-6xl mx-auto space-y-5">
            {data.accounts.length === 0 ? (
              <PixelPanel tone="default" className="p-10 text-center space-y-3">
                <p className="text-sm font-bold">Crie uma conta para montar o deck de duelo.</p>
                <PixelButton tone="rose" active size="sm" onClick={openNewAccount}>
                  <UserPlus className="w-3.5 h-3.5" />
                  Nova conta
                </PixelButton>
              </PixelPanel>
            ) : (
              activeDeckAccount && (
                <>
                  {/* Account selector pills */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {data.accounts.map((acc) => {
                        const sel = acc.id === activeDeckAccount.id;
                        const cnt = (acc.deckCardIds || []).filter((id) =>
                          data.cards.some((c) => c.id === id)
                        ).length;
                        return (
                          <PixelButton
                            key={acc.id}
                            tone="rose"
                            active={sel}
                            size="xs"
                            onClick={() => setDeckAccountId(acc.id)}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-none border border-[#181425] shrink-0"
                              style={{ backgroundColor: safeHexColor(acc.trayColor, ARK_TRAY_DEFAULT) }}
                            />
                            <span>{acc.name}</span>
                            <span className="text-[10px] opacity-85">
                              {cnt}/{ARK_MAX_DECK}
                            </span>
                          </PixelButton>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <PixelButton
                        tone="default"
                        size="xs"
                        onClick={() => handleQuickAutoDeck(activeDeckAccount.id)}
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        Sortear 6
                      </PixelButton>
                      <PixelButton
                        tone="amber"
                        size="xs"
                        active={showSupportsRef}
                        onClick={() => setShowSupportsRef((v) => !v)}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        8 Suportes
                      </PixelButton>
                      <PixelButton tone="rose" active size="xs" onClick={() => setTab('mesa')}>
                        <Swords className="w-3.5 h-3.5" />
                        Ir para arena
                      </PixelButton>
                    </div>
                  </div>

                  {/* 6 Specialist slots */}
                  <PixelPanel tone="default" className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold" style={{ color: QUIME_PALETTE.uiCream }}>
                          Deck de Especialistas ({deckCardsResolved.length}/{ARK_MAX_DECK})
                        </h2>
                        <p className="text-[11px]" style={{ color: QUIME_PALETTE.uiMuted }}>
                          No duelo, +DECK sorteia 3 destes especialistas para o banco. Clique em uma carta para remover.
                        </p>
                      </div>
                      {deckCardsResolved.length > 0 && (
                        <PixelButton
                          tone="rose"
                          size="xs"
                          onClick={() =>
                            onUpdateData((prev) => ({
                              ...prev,
                              accounts: prev.accounts.map((a) =>
                                a.id === activeDeckAccount.id ? { ...a, deckCardIds: [] } : a
                              ),
                            }))
                          }
                        >
                          Limpar
                        </PixelButton>
                      )}
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                      {Array.from({ length: ARK_MAX_DECK }).map((_, idx) => {
                        const card = deckCardsResolved[idx];
                        return card ? (
                          <SpecialistCard
                            key={card.id}
                            card={card}
                            size="compacta"
                            inDeck
                            onClick={() => toggleCardInAccountDeck(activeDeckAccount.id, card.id)}
                            ariaLabel={`Remover ${card.name} do deck`}
                          />
                        ) : (
                          <CardBackSlot key={`slot-${idx}`} label={`Vaga ${idx + 1}`} />
                        );
                      })}
                    </div>

                    {/* Curva de Essência / Custo (0, 1, 2, 3, 4+) */}
                    <div className="pt-3 border-t-2" style={{ borderColor: QUIME_PALETTE.uiBorderMid }}>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-1.5">
                          <BarChart3 className="w-3.5 h-3.5" style={{ color: QUIME_PALETTE.uiViolet }} />
                          <span className="text-xs font-bold" style={{ color: QUIME_PALETTE.uiCream }}>
                            Curva de Essência / Custo
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] tabular-nums" style={{ color: QUIME_PALETTE.uiMuted }}>
                          <span>
                            Média:{' '}
                            <strong style={{ color: QUIME_PALETTE.uiGold }}>
                              {deckEssenceCurve.avgCost.toFixed(1)}
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px]">
                            <span className="w-2 h-2 rounded-none" style={{ backgroundColor: QUIME_PALETTE.uiRose }} />
                            Cartas (Atk 1)
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px]">
                            <span className="w-2 h-2 rounded-none" style={{ backgroundColor: QUIME_PALETTE.uiSky }} />
                            Golpes totais
                          </span>
                        </div>
                      </div>
                      <div
                        className="grid grid-cols-5 gap-2 items-end h-24 px-3 pt-4 pb-2 rounded-none border-2"
                        style={{ backgroundColor: QUIME_PALETTE.inkDeep, borderColor: QUIME_PALETTE.uiBorderMid }}
                      >
                        {deckEssenceCurve.buckets.map((bucket) => {
                          const cardPct = Math.round(
                            (bucket.cards / deckEssenceCurve.maxCount) * 100
                          );
                          const atkPct = Math.round(
                            (bucket.attacks / deckEssenceCurve.maxCount) * 100
                          );
                          return (
                            <div
                              key={bucket.label}
                              title={`Custo ${bucket.label}: ${bucket.cards} carta(s) no Golpe 1 · ${bucket.attacks} golpe(s) totais`}
                              className="h-full flex flex-col items-center justify-end gap-1"
                            >
                              <span className="text-[10px] tabular-nums leading-none" style={{ color: QUIME_PALETTE.uiMuted }}>
                                {bucket.cards}
                                {bucket.attacks > bucket.cards && (
                                  <span style={{ color: QUIME_PALETTE.uiSky }}>/{bucket.attacks}</span>
                                )}
                              </span>
                              <div className="w-full max-w-[44px] h-12 flex items-end justify-center gap-1">
                                <div
                                  className="w-4 rounded-none transition-all duration-200"
                                  style={{
                                    height: bucket.cards > 0 ? `${Math.max(16, cardPct)}%` : '3px',
                                    backgroundColor: QUIME_PALETTE.uiRose,
                                    opacity: bucket.cards > 0 ? 1 : 0.25,
                                  }}
                                />
                                <div
                                  className="w-2.5 rounded-none transition-all duration-200"
                                  style={{
                                    height: bucket.attacks > 0 ? `${Math.max(16, atkPct)}%` : '3px',
                                    backgroundColor: QUIME_PALETTE.uiSky,
                                    opacity: bucket.attacks > 0 ? 0.9 : 0.2,
                                  }}
                                />
                              </div>
                              <span className="text-[10px] font-bold leading-none" style={{ color: QUIME_PALETTE.uiCream }}>
                                {bucket.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </PixelPanel>

                  {/* 9 Essências selector (max 6) */}
                  <PixelPanel tone="default" className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold" style={{ color: QUIME_PALETTE.uiCream }}>
                          Essências do Deck ({(activeDeckAccount.deckEssences || []).length}/{ARK_MAX_ESSENCES} máx.)
                        </h2>
                        <p className="text-[11px]" style={{ color: QUIME_PALETTE.uiMuted }}>
                          Escolha até 6 das 9 essências para aparecerem no sorteio +8 ITENS (peso 4 vs peso 1 dos suportes).
                        </p>
                      </div>
                      <PixelButton
                        tone="violet"
                        size="xs"
                        onClick={() => handleSuggestDeckEssences(activeDeckAccount.id)}
                      >
                        <Wand2 className="w-3 h-3" />
                        Sugerir pelos golpes
                      </PixelButton>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                      {ARK_ESSENCES.map((ess) => {
                        const active = (activeDeckAccount.deckEssences || [])
                          .map((e) => migrateLegacyEssenceId(e))
                          .includes(ess.id);
                        const needed = deckNeededEssences.has(ess.id);
                        return (
                          <button
                            key={ess.id}
                            type="button"
                            onClick={() => toggleEssenceInAccountDeck(activeDeckAccount.id, ess.id)}
                            className="rounded-none p-3 border-2 flex flex-col items-center gap-1.5 relative cursor-pointer"
                            style={{
                              backgroundColor: active ? '#133126' : QUIME_PALETTE.inkDeep,
                              borderColor: active ? QUIME_PALETTE.uiEmerald : QUIME_PALETTE.uiBorderMid,
                              color: QUIME_PALETTE.uiCream,
                              opacity: active ? 1 : 0.72,
                              boxShadow: `2px 2px 0 ${QUIME_PALETTE.inkDeep}`,
                            }}
                          >
                            {active && (
                              <span
                                className="absolute top-1.5 right-1.5 w-4 h-4 rounded-none flex items-center justify-center"
                                style={{ backgroundColor: QUIME_PALETTE.uiEmerald, color: QUIME_PALETTE.inkDeep }}
                              >
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                            {needed && !active && (
                              <span
                                title="Usada nos golpes do deck"
                                className="absolute top-1.5 right-1.5 px-1 py-0.5 rounded-none text-[8px] font-bold"
                                style={{ backgroundColor: QUIME_PALETTE.uiGold, color: QUIME_PALETTE.inkDeep }}
                              >
                                USADA
                              </span>
                            )}
                            <EssenceGlyphOrb essenceId={ess.id} size="lg" />
                            <span className="text-xs font-bold truncate">{ess.nome}</span>
                            <span className="text-[10px] leading-none" style={{ color: QUIME_PALETTE.uiMuted }}>
                              {ess.elemento}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </PixelPanel>

                  {/* Optional 8 Supports quick reference */}
                  {showSupportsRef && (
                    <PixelPanel tone="gold" className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold">Cartas de Suporte Oficiais (8)</h2>
                        <PixelButton tone="default" size="xs" onClick={() => setShowSupportsRef(false)}>
                          Ocultar
                        </PixelButton>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                        {ARK_SUPPORT_IDS.map((sid) => {
                          const sup = ARK_SUPPORTS[sid];
                          return (
                            <button
                              key={sid}
                              type="button"
                              onClick={() => playPreviewAudio(sup.som)}
                              title={`Clique para ouvir áudio · ${sup.desc}`}
                              className="rounded-none border-2 p-1.5 text-left space-y-1 cursor-pointer"
                              style={{
                                backgroundColor: QUIME_PALETTE.inkDeep,
                                borderColor: QUIME_PALETTE.uiAmber,
                              }}
                            >
                              <div className="aspect-[5/7] w-full rounded-none overflow-hidden">
                                <img
                                  src={sup.img}
                                  alt={sup.nome}
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                />
                              </div>
                              <div className="text-[10px] font-bold truncate" style={{ color: QUIME_PALETTE.uiGold }}>
                                {sup.nome}
                              </div>
                              <p className="text-[9px] leading-snug line-clamp-3" style={{ color: QUIME_PALETTE.uiMuted }}>
                                {sup.desc}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </PixelPanel>
                  )}

                  {/* Full specialist catalog to toggle in deck */}
                  <PixelPanel tone="default" className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold">
                        Adicionar especialistas ({data.cards.length})
                      </h2>
                      <div className="relative w-full sm:w-64">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cg-ink-muted)]" />
                        <input
                          type="search"
                          value={deckSearch}
                          onChange={(e) => setDeckSearch(e.target.value)}
                          placeholder="Filtrar carta..."
                          className="w-full h-8 pl-8 pr-3 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-xs"
                        />
                      </div>
                    </div>
                    {data.cards.length === 0 ? (
                      <div className="py-8 text-center space-y-2">
                        <p className="text-xs text-[var(--cg-ink-muted)]">
                          Sem cartas na coleção ainda.
                        </p>
                        <button
                          type="button"
                          onClick={handleImportOfficials}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Importar 27 oficiais
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 gap-2">
                        {deckFilteredCatalog.map((card) => {
                          const inDeck = (activeDeckAccount.deckCardIds || []).includes(card.id);
                          return (
                            <FighterSelectTile
                              key={card.id}
                              card={card}
                              inDeck={inDeck}
                              onClick={() => toggleCardInAccountDeck(activeDeckAccount.id, card.id)}
                              onEdit={() => openEditCard(card)}
                            />
                          );
                        })}
                      </div>
                    )}
                  </PixelPanel>
                </>
              )
            )}
          </div>
        </div>
      )}

      {/* TAB: MESA (Authentic 2P Local Battle Arena) */}
      {tab === 'mesa' && (
        <div className="flex-1 min-h-0 overflow-hidden">
          <ArkanyamonArena
            data={data}
            onUpdateData={onUpdateData}
            onOpenDecks={() => setTab('baralhos')}
            onOpenAccounts={() => setTab('contas')}
            onImportOfficials={handleImportOfficials}
            onMatchVictory={onMatchVictory}
            onQuickAutoDeck={handleQuickAutoDeck}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* TAB: CONTAS (ZERO pontuação, ZERO vitórias/derrotas, ZERO níveis) */}
      {tab === 'contas' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-5xl mx-auto space-y-4">
            {data.accounts.length === 0 ? (
              <PixelPanel tone="default" className="p-10 text-center space-y-3">
                <p className="text-sm font-bold">Nenhuma conta criada ainda.</p>
                <p className="text-xs" style={{ color: QUIME_PALETTE.uiMuted }}>
                  As contas guardam o nome, o deck de 6 especialistas, até 6 essências e a cor da bandeja na arena — sem placar nem níveis.
                </p>
                <PixelButton tone="rose" active size="sm" onClick={openNewAccount}>
                  <UserPlus className="w-3.5 h-3.5" />
                  Criar primeira conta
                </PixelButton>
              </PixelPanel>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {data.accounts.map((acc) => {
                  const deckCount = (acc.deckCardIds || []).filter((id) =>
                    data.cards.some((c) => c.id === id)
                  ).length;
                  const essCount = (acc.deckEssences || []).length || 6;
                  const ownedTotal = Object.values(acc.ownedCardIds || {}).reduce(
                    (s, n) => s + (n || 0),
                    0
                  );
                  const isP1 = data.player1AccountId === acc.id;
                  const isP2 = data.player2AccountId === acc.id;
                  const tray = safeHexColor(acc.trayColor, ARK_TRAY_DEFAULT);

                  return (
                    <PixelPanel key={acc.id} tone="default" noPadding className="overflow-hidden flex flex-col">
                      <div
                        className="h-14 px-4 flex items-end justify-between pb-2 border-b-2"
                        style={{
                          backgroundColor: hueShiftShade(tray, -0.25),
                          borderColor: QUIME_PALETTE.uiBorderMid,
                        }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-9 h-9 rounded-none border-2 flex items-center justify-center text-sm font-bold shrink-0"
                            style={{
                              backgroundColor: acc.avatarColor,
                              borderColor: QUIME_PALETTE.inkDeep,
                              color: QUIME_PALETTE.uiCream,
                              boxShadow: `2px 2px 0 ${QUIME_PALETTE.inkDeep}`,
                            }}
                          >
                            {acc.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold truncate" style={{ color: QUIME_PALETTE.uiCream }}>{acc.name}</div>
                            <div className="text-[11px] truncate" style={{ color: QUIME_PALETTE.uiMuted }}>{acc.handle}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {isP1 && <PixelBadge tone="gold">1º a jogar</PixelBadge>}
                          {isP2 && <PixelBadge tone="rose">Desafiante</PixelBadge>}
                        </div>
                      </div>

                      <div className="p-4 space-y-3 flex-1 flex flex-col">
                        {acc.bio && (
                          <p className="text-xs line-clamp-2" style={{ color: QUIME_PALETTE.uiMuted }}>{acc.bio}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 text-[11px] tabular-nums" style={{ color: QUIME_PALETTE.uiMuted }}>
                          <span>
                            Deck: {deckCount}/{ARK_MAX_DECK}
                          </span>
                          <span>
                            Essências: {essCount}/{ARK_MAX_ESSENCES}
                          </span>
                          <span>Coleção: {ownedTotal}</span>
                        </div>

                        <div
                          className="mt-auto flex flex-wrap items-center gap-1.5 pt-2 border-t-2"
                          style={{ borderColor: QUIME_PALETTE.uiBorderMid }}
                        >
                          <PixelButton
                            tone="default"
                            size="xs"
                            onClick={() => {
                              setDeckAccountId(acc.id);
                              setTab('baralhos');
                            }}
                          >
                            Deck
                          </PixelButton>
                          <PixelButton
                            tone="default"
                            size="xs"
                            onClick={() => handleQuickAutoDeck(acc.id)}
                          >
                            Sortear deck
                          </PixelButton>
                          <PixelButton
                            tone="gold"
                            size="xs"
                            active={isP1}
                            onClick={() =>
                              onUpdateData((prev) => ({
                                ...prev,
                                player1AccountId: acc.id,
                                player2AccountId:
                                  prev.player2AccountId === acc.id
                                    ? prev.accounts.find((x) => x.id !== acc.id)?.id || ''
                                    : prev.player2AccountId,
                              }))
                            }
                          >
                            Definir 1º
                          </PixelButton>
                          <PixelButton
                            tone="rose"
                            size="xs"
                            active={isP2}
                            onClick={() =>
                              onUpdateData((prev) => ({
                                ...prev,
                                player2AccountId: acc.id,
                                player1AccountId:
                                  prev.player1AccountId === acc.id
                                    ? prev.accounts.find((x) => x.id !== acc.id)?.id || ''
                                    : prev.player1AccountId,
                              }))
                            }
                          >
                            Definir desafiante
                          </PixelButton>
                          <PixelButton
                            tone="default"
                            size="xs"
                            onClick={() => openEditAccount(acc)}
                            title="Editar conta"
                            className="ml-auto"
                          >
                            <Pencil className="w-3 h-3" />
                          </PixelButton>
                          <PixelButton
                            tone="rose"
                            size="xs"
                            onClick={() => handleDeleteAccount(acc.id)}
                            title="Excluir conta"
                          >
                            <Trash2 className="w-3 h-3" />
                          </PixelButton>
                        </div>
                      </div>
                    </PixelPanel>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: SPECIALIST CARD CREATOR / EDITOR (PixelModal) */}
      {editingCard && (
        <PixelModal
          open
          onClose={() => setEditingCard(null)}
          title={isNewCard ? 'Criar especialista' : `Editar · ${editingCard.name}`}
          tone="default"
          maxWidthClass="max-w-4xl"
        >
          <div className="flex flex-col">

            <form
              id="ark-card-editor-form"
              onSubmit={handleSaveCard}
              className="flex-1 min-h-0 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-5"
            >
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="sm:col-span-2 space-y-1 text-xs">
                    <span className="text-[var(--cg-ink-muted)]">Nome da personagem</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={32}
                      value={editingCard.name}
                      onChange={(e) => setEditingCard({ ...editingCard, name: e.target.value })}
                      placeholder="Ex.: Black Diamond"
                      className="w-full h-9 px-3 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-sm"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-[var(--cg-ink-muted)]">Franquia</span>
                    <select
                      value={editingCard.franchise || 'customizadas'}
                      onChange={(e) => {
                        const fr = e.target.value as ArkFranchiseId;
                        setEditingCard({
                          ...editingCard,
                          franchise: fr,
                          customizada: fr === 'customizadas',
                          tcgRarity: fr === 'customizadas' ? 'CUSTOM' : 'BASICO',
                        });
                      }}
                      className="w-full h-9 px-2.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-xs"
                    >
                      {ARK_FRANCHISES.map((fr) => (
                        <option key={fr.id} value={fr.id}>
                          {fr.nome}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Image & HP color */}
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
                  <div className="space-y-1 text-xs">
                    <span className="text-[var(--cg-ink-muted)] block">Ilustração de fundo</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={cardArtInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleCardArtUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => cardArtInputRef.current?.click()}
                        className="h-9 px-3 rounded-lg text-xs font-medium border border-[var(--cg-border)] hover:bg-[var(--cg-surface-soft)] inline-flex items-center gap-1.5"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        Enviar imagem
                      </button>
                      <button
                        type="button"
                        onClick={() => setMediaModalOpen(true)}
                        className="h-9 px-3 rounded-lg text-xs font-medium border border-[var(--cg-border)] hover:bg-[var(--cg-surface-soft)] inline-flex items-center gap-1.5"
                      >
                        <Cloud className="w-3.5 h-3.5" />
                        Photos / Pinterest
                      </button>
                      {editingCard.artUrl && (
                        <button
                          type="button"
                          onClick={() => setEditingCard({ ...editingCard, artUrl: '' })}
                          className="h-9 px-2.5 rounded-lg text-xs text-rose-300 hover:bg-rose-500/10"
                        >
                          Remover
                        </button>
                      )}
                    </div>
                  </div>

                  <label className="space-y-1 text-xs">
                    <span className="text-[var(--cg-ink-muted)] block">Cor HP / Dano</span>
                    <input
                      type="color"
                      value={safeHexColor(editingCard.corHp, '#f3d4ff')}
                      onChange={(e) => setEditingCard({ ...editingCard, corHp: e.target.value })}
                      className="w-16 h-9 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] cursor-pointer"
                    />
                  </label>
                </div>

                {/* HP / ATK 1 / ATK 2 */}
                <div className="grid grid-cols-3 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="text-[var(--cg-ink-muted)]">HP (40–400)</span>
                    <input
                      type="number"
                      min={40}
                      max={400}
                      required
                      value={editingCard.hp ?? 140}
                      onChange={(e) =>
                        setEditingCard({ ...editingCard, hp: Number(e.target.value) })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] font-mono tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-[var(--cg-ink-muted)]">ATK 1 (10–300)</span>
                    <input
                      type="number"
                      min={10}
                      max={300}
                      required
                      value={editingCard.atk1 ?? 45}
                      onChange={(e) =>
                        setEditingCard({ ...editingCard, atk1: Number(e.target.value) })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] font-mono tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-[var(--cg-ink-muted)]">ATK 2 (0–300)</span>
                    <input
                      type="number"
                      min={0}
                      max={300}
                      value={editingCard.atk2 ?? 0}
                      onChange={(e) =>
                        setEditingCard({ ...editingCard, atk2: Number(e.target.value) })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] font-mono tabular-nums"
                    />
                  </label>
                </div>

                {/* Attack names */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="text-[var(--cg-ink-muted)]">Nome do Ataque 1</span>
                    <input
                      type="text"
                      maxLength={32}
                      value={editingCard.nomeAtk1 || ''}
                      onChange={(e) =>
                        setEditingCard({ ...editingCard, nomeAtk1: e.target.value })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-xs"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-[var(--cg-ink-muted)]">Nome do Ataque 2 (vazio se 0)</span>
                    <input
                      type="text"
                      maxLength={32}
                      disabled={(editingCard.atk2 ?? 0) <= 0}
                      value={editingCard.nomeAtk2 || ''}
                      onChange={(e) =>
                        setEditingCard({ ...editingCard, nomeAtk2: e.target.value })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-xs disabled:opacity-40"
                    />
                  </label>
                </div>

                {/* Efeito Sonoro por Carta (Web Audio Synth / Musico) */}
                <div className="rounded-none bg-[#181425] border-2 border-[#565078] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-fuchsia-400" />
                      Efeito Sonoro do Ataque (SFX)
                    </span>
                    <button
                      type="button"
                      disabled={!editingCard.soundUrl}
                      onClick={() => playPreviewAudio(editingCard.soundUrl)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/40 hover:bg-fuchsia-500/30 disabled:opacity-40"
                    >
                      <Volume2 className="w-3 h-3" />
                      Testar SFX
                    </button>
                  </div>
                  <select
                    value={editingCard.soundUrl || ''}
                    onChange={(e) =>
                      setEditingCard({
                        ...editingCard,
                        soundUrl: e.target.value || undefined,
                      })
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-xs"
                  >
                    <option value="">Padrão da Arena</option>
                    <optgroup label="Sintetizador Web Audio">
                      {ARK_SYNTH_SFX_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.label}
                        </option>
                      ))}
                    </optgroup>
                    {listSavedMusicoSfx().length > 0 && (
                      <optgroup label="Salvos no Musico (odira_sfx_*)">
                        {listSavedMusicoSfx().map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                {/* Essence cost selectors */}
                {([1, 2] as const).map((slot) => {
                  if (slot === 2 && (editingCard.atk2 ?? 0) <= 0) return null;
                  const costArr: ArkEssenceCost[] =
                    slot === 1 ? editingCard.custo1 || [] : editingCard.custo2 || [];
                  const total = totalCostOrbs(costArr);
                  return (
                    <div
                      key={slot}
                      className="rounded-none bg-[#181425] border-2 border-[#565078] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">Custo do Ataque {slot}</span>
                        <span className="font-mono tabular-nums text-[var(--cg-ink-muted)]">
                          {total}/{ARK_MAX_ATTACK_COST}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                        {ARK_ESSENCES.map((ess) => {
                          const qty = costArr.find((c) => migrateLegacyEssenceId(c.tipo) === ess.id)?.qtd || 0;
                          return (
                            <div
                              key={ess.id}
                              className={`rounded-lg border p-1.5 flex flex-col items-center gap-1 ${
                                qty > 0
                                  ? 'border-[var(--cg-accent)] bg-[var(--cg-surface)]'
                                  : 'border-[var(--cg-border)]'
                              }`}
                            >
                              <EssenceGlyphOrb essenceId={ess.id} size="sm" />
                              <span className="text-[9px] font-semibold truncate max-w-full">
                                {ess.nome}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => adjustDraftCost(slot, ess.id, -1)}
                                  disabled={qty === 0}
                                  className="w-4 h-4 rounded bg-white/5 hover:bg-white/15 flex items-center justify-center disabled:opacity-30"
                                >
                                  <Minus className="w-2.5 h-2.5" />
                                </button>
                                <span className="text-[10px] font-mono tabular-nums w-2.5 text-center">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => adjustDraftCost(slot, ess.id, 1)}
                                  disabled={total >= ARK_MAX_ATTACK_COST}
                                  className="w-4 h-4 rounded bg-white/5 hover:bg-white/15 flex items-center justify-center disabled:opacity-30"
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Chargeable Ability Builder */}
                <div className="rounded-none bg-[#181425] border-2 border-[#565078] p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">Habilidade carregável</span>
                    <span className="text-[11px] text-[var(--cg-ink-muted)]">
                      +1 carga por turno
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="space-y-1 text-xs">
                      <span className="text-[var(--cg-ink-muted)]">Nome</span>
                      <input
                        type="text"
                        maxLength={32}
                        required
                        value={editingCard.habNome || ''}
                        onChange={(e) =>
                          setEditingCard({ ...editingCard, habNome: e.target.value })
                        }
                        className="w-full h-8 px-2.5 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-xs"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[var(--cg-ink-muted)]">Tipo de carga</span>
                      <select
                        value={editingCard.habTipo || 'ativa'}
                        onChange={(e) =>
                          setEditingCard({
                            ...editingCard,
                            habTipo: e.target.value as ArkAbilityType,
                          })
                        }
                        className="w-full h-8 px-2 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-xs"
                      >
                        {(Object.keys(ARK_ABILITY_TYPE_LABELS) as ArkAbilityType[]).map((k) => (
                          <option key={k} value={k}>
                            {ARK_ABILITY_TYPE_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <label className="space-y-1 text-xs">
                      <span className="text-[var(--cg-ink-muted)]">Efeito</span>
                      <select
                        value={editingCard.habEfeito || 'cura'}
                        onChange={(e) =>
                          setEditingCard({
                            ...editingCard,
                            habEfeito: e.target.value as ArkAbilityEffect,
                          })
                        }
                        className="w-full h-8 px-2 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-xs"
                      >
                        {(Object.keys(ARK_ABILITY_EFFECT_LABELS) as ArkAbilityEffect[]).map((k) => (
                          <option key={k} value={k}>
                            {ARK_ABILITY_EFFECT_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[var(--cg-ink-muted)]">Valor (1–200)</span>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        required
                        value={editingCard.habValor ?? 25}
                        onChange={(e) =>
                          setEditingCard({ ...editingCard, habValor: Number(e.target.value) })
                        }
                        className="w-full h-8 px-2 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-xs font-mono"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[var(--cg-ink-muted)]">Carga máx. (1–6)</span>
                      <input
                        type="number"
                        min={1}
                        max={6}
                        required
                        value={editingCard.habCargaMax ?? 3}
                        onChange={(e) =>
                          setEditingCard({ ...editingCard, habCargaMax: Number(e.target.value) })
                        }
                        className="w-full h-8 px-2 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-xs font-mono"
                      />
                    </label>
                  </div>
                  <label className="space-y-1 text-xs block">
                    <span className="text-[var(--cg-ink-muted)]">Descrição</span>
                    <input
                      type="text"
                      maxLength={120}
                      value={editingCard.habDesc || ''}
                      onChange={(e) =>
                        setEditingCard({ ...editingCard, habDesc: e.target.value })
                      }
                      placeholder="Ex.: Recupera 25 HP do especialista."
                      className="w-full h-8 px-2.5 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-xs"
                    />
                  </label>
                </div>

                {/* Creator account + auto-add to deck */}
                {isNewCard && data.accounts.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="flex items-center gap-2 text-xs text-[var(--cg-ink-muted)]">
                      <span>Criador:</span>
                      <select
                        value={editingCard.creatorAccountId || ''}
                        onChange={(e) =>
                          setEditingCard({ ...editingCard, creatorAccountId: e.target.value })
                        }
                        className="h-8 px-2 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-xs text-[var(--cg-ink)]"
                      >
                        {data.accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={addToCreatorDeck}
                        onChange={(e) => setAddToCreatorDeck(e.target.checked)}
                        className="accent-[var(--cg-accent)]"
                      />
                      <span>Adicionar ao deck se houver vaga</span>
                    </label>
                  </div>
                )}

              </div>

              {/* Live preview column */}
              <div className="space-y-3 lg:sticky lg:top-0 self-start">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                    Prévia ao vivo
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-fuchsia-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingCard.foil)}
                      onChange={(e) =>
                        setEditingCard({ ...editingCard, foil: e.target.checked })
                      }
                      className="accent-fuchsia-500"
                    />
                    <span>Foil Holográfica</span>
                  </label>
                </div>
                <SpecialistCard card={editingCard} size="grande" interactiveHolo />
                <div className="rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] p-2.5 text-[11px] space-y-0.5">
                  <div className="font-bold flex items-center justify-between gap-2">
                    <span className="truncate">{editingCard.habNome || 'Habilidade'}</span>
                    <span className="font-mono text-[10px] text-[var(--cg-ink-muted)] shrink-0">
                      {ARK_ABILITY_TYPE_SHORT[editingCard.habTipo || 'ativa']} ·{' '}
                      {editingCard.habCargaMax || 3}t
                    </span>
                  </div>
                  <p className="text-[var(--cg-ink-muted)]">
                    {editingCard.habDesc ||
                      `${ARK_ABILITY_EFFECT_LABELS[editingCard.habEfeito || 'cura']} (${editingCard.habValor ?? 25})`}
                  </p>
                </div>
              </div>
            </form>

            <div
              className="px-5 py-3 border-t-2 flex items-center justify-end gap-2 shrink-0"
              style={{
                backgroundColor: QUIME_PALETTE.uiSurface,
                borderColor: QUIME_PALETTE.uiBorderMid,
              }}
            >
              <PixelButton tone="default" size="sm" onClick={() => setEditingCard(null)}>
                Cancelar
              </PixelButton>
              <PixelButton type="submit" form="ark-card-editor-form" tone="rose" active size="sm">
                <Save className="w-3.5 h-3.5" />
                Salvar carta
              </PixelButton>
            </div>
          </div>
        </PixelModal>
      )}

      {/* MODAL: ACCOUNT CREATOR / EDITOR (PixelModal) */}
      {editingAccount && (
        <PixelModal
          open
          onClose={() => setEditingAccount(null)}
          title={isNewAccount ? 'Nova conta' : `Editar · ${editingAccount.name}`}
          tone="default"
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleSaveAccount} className="p-5 space-y-4">

            <div className="space-y-3">
              <label className="space-y-1 text-xs block">
                <span className="text-[var(--cg-ink-muted)]">Nome</span>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={24}
                  value={editingAccount.name}
                  onChange={(e) =>
                    setEditingAccount({ ...editingAccount, name: e.target.value })
                  }
                  placeholder="Ex.: Maria"
                  className="w-full h-9 px-3 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-sm"
                />
              </label>

              <label className="space-y-1 text-xs block">
                <span className="text-[var(--cg-ink-muted)]">Identificador (opcional)</span>
                <input
                  type="text"
                  maxLength={28}
                  value={editingAccount.handle}
                  onChange={(e) =>
                    setEditingAccount({ ...editingAccount, handle: e.target.value })
                  }
                  placeholder="@maria"
                  className="w-full h-9 px-3 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-xs"
                />
              </label>

              <label className="space-y-1 text-xs block">
                <span className="text-[var(--cg-ink-muted)]">Notas / descrição (opcional)</span>
                <textarea
                  rows={2}
                  value={editingAccount.bio || ''}
                  onChange={(e) =>
                    setEditingAccount({ ...editingAccount, bio: e.target.value })
                  }
                  className="w-full p-2.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-xs resize-none"
                />
              </label>

              <div className="space-y-1.5 text-xs">
                <span className="text-[var(--cg-ink-muted)] block">Cor do avatar</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {AVATAR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setEditingAccount({ ...editingAccount, avatarColor: hex })}
                      className={`w-6 h-6 rounded-md border ${
                        editingAccount.avatarColor === hex ? 'border-white scale-110' : 'border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                <span className="text-[var(--cg-ink-muted)] block">Cor da bandeja na arena</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {ARK_TRAY_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.nome}
                      onClick={() => setEditingAccount({ ...editingAccount, trayColor: c.hex })}
                      className={`w-6 h-6 rounded-md border ${
                        (editingAccount.trayColor || ARK_TRAY_DEFAULT).toLowerCase() === c.hex
                          ? 'border-white scale-110'
                          : 'border-white/20'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={safeHexColor(editingAccount.trayColor, ARK_TRAY_DEFAULT)}
                    onChange={(e) =>
                      setEditingAccount({ ...editingAccount, trayColor: e.target.value })
                    }
                    className="w-6 h-6 rounded bg-transparent border border-white/25 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <PixelButton tone="default" size="sm" onClick={() => setEditingAccount(null)}>
                Cancelar
              </PixelButton>
              <PixelButton type="submit" tone="rose" active size="sm">
                Salvar conta
              </PixelButton>
            </div>
          </form>
        </PixelModal>
      )}

      {/* MODAL: ENLARGED HOLOGRAPHIC CARD PREVIEW */}
      {zoomedCard && (
        <div
          onClick={() => setZoomedCard(null)}
          className="quime-pixel-ui fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.88) }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-3 max-w-[330px] w-full"
          >
            <div className="w-full flex items-center justify-between text-xs px-1" style={{ color: QUIME_PALETTE.uiCream }}>
              <PixelBadge tone="violet">
                <Sparkles className="w-3.5 h-3.5" />
                Passe o mouse (3D Holo)
              </PixelBadge>
              <PixelButton
                tone="rose"
                size="xs"
                onClick={() => setZoomedCard(null)}
                aria-label="Fechar prévia ampliada"
              >
                <X className="w-4 h-4" />
              </PixelButton>
            </div>
            <div className="w-full max-w-[300px]">
              <SpecialistCard card={zoomedCard} size="grande" interactiveHolo />
            </div>
            <PixelPanel tone="default" noPadding className="w-full p-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold truncate" style={{ color: QUIME_PALETTE.uiCream }}>
                  {resolveCardBattleStats(zoomedCard).habNome}
                </span>
                <span className="text-[10px] shrink-0" style={{ color: QUIME_PALETTE.uiViolet }}>
                  {ARK_ABILITY_TYPE_SHORT[resolveCardBattleStats(zoomedCard).habTipo]} ·{' '}
                  {resolveCardBattleStats(zoomedCard).habCargaMax}t
                </span>
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: QUIME_PALETTE.uiMuted }}>
                {resolveCardBattleStats(zoomedCard).habDesc ||
                  ARK_ABILITY_EFFECT_LABELS[resolveCardBattleStats(zoomedCard).habEfeito]}
              </p>
            </PixelPanel>
          </div>
        </div>
      )}

      {/* Google Photos / Pinterest art picker modal */}
      <MediaImportModal
        open={mediaModalOpen}
        onClose={() => setMediaModalOpen(false)}
        multiple={false}
        includeVideos={false}
        title="Importar arte para especialista"
        onImport={(items) => {
          const first = items[0];
          if (first?.dataUrl) {
            setEditingCard((prev) => (prev ? { ...prev, artUrl: first.dataUrl } : prev));
          }
          setMediaModalOpen(false);
        }}
      />
    </div>
  );
}
