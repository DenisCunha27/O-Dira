import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Film,
  Link2,
  Palette,
  Play,
  Plus,
  Scissors,
  Shirt,
  Smile,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import type {
  CharacterAvatar,
  CharacterAvatarConfig,
  VaultNote,
} from '../../../../../../core/types/vault';
import {
  normalizeGachaNebulaConfig,
  type GachaLoopAnimation,
  type GachaNebulaConfig,
} from '../../../../../../shared/utils/gachaNebulaTypes';
import {
  exportGachaNebulaCode,
  importGachaNebulaCode,
} from '../../../../../../shared/utils/gachaNebulaCode';
import {
  applyWardrobeEntry,
  createWardrobeEntry,
  loadWardrobeEntries,
  saveWardrobeEntries,
  type WardrobeEntry,
  type WardrobeItemKind,
} from '../../../../../../shared/utils/gachaWardrobe';
import {
  GACHA_LOOP_PRESETS,
  loadSavedAnimations,
} from '../../../../../../shared/utils/gachaKeyframes';
import { AccessibleTooltip } from '../../../../../../shared/ui';
import { AvatarSvg } from './AvatarSvg';

export interface CharacterSavedTabProps {
  svgRef?: React.Ref<SVGSVGElement>;
  avatars: CharacterAvatar[];
  activeAvatarId: string | null;
  currentName: string;
  currentConfig: CharacterAvatarConfig;
  currentLinkedNoteId: string;
  characterNotes: VaultNote[];
  onSelectForStudio: (avatar: CharacterAvatar) => void;
  onNewCharacter: () => void;
  onDeleteAvatar: (id: string) => void;
  onDuplicateVariant: (source: CharacterAvatar, variantName: string) => void;
  onLinkNote: (avatar: CharacterAvatar | null, noteId: string) => void;
  onApplyGachaToCurrent: (next: GachaNebulaConfig, label: string, newName?: string) => void;
  onNotify: (msg: string) => void;
}

type ViewerSection = 'info' | 'codigo' | 'guardaroupa' | 'expressoes' | 'animacoes' | 'variantes';

const EXPRESSION_QUICK_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  patch: Partial<GachaNebulaConfig>;
}> = [
  { id: 'neutro', label: 'Neutro', patch: { mouth: 6, eyebrowLeft: 18, eyebrowRight: 18, blush: 0, eyeGazeX: 0, eyeGazeY: 0 } },
  { id: 'feliz', label: 'Feliz', patch: { mouth: 12, eyebrowLeft: 14, eyebrowRight: 14, blush: 4, eyeGazeX: 0, eyeGazeY: -1 } },
  { id: 'surpreso', label: 'Surpreso', patch: { mouth: 28, eyebrowLeft: 6, eyebrowRight: 6, blush: 2, eyeGazeX: 0, eyeGazeY: -2 } },
  { id: 'serio', label: 'Sério', patch: { mouth: 19, eyebrowLeft: 25, eyebrowRight: 25, blush: 0, eyeGazeX: 2, eyeGazeY: 0 } },
  { id: 'timido', label: 'Tímido', patch: { mouth: 8, eyebrowLeft: 32, eyebrowRight: 32, blush: 12, eyeGazeX: -3, eyeGazeY: 2 } },
];

export function CharacterSavedTab({
  svgRef,
  avatars,
  activeAvatarId,
  currentName,
  currentConfig,
  currentLinkedNoteId,
  characterNotes,
  onSelectForStudio,
  onNewCharacter,
  onDeleteAvatar,
  onDuplicateVariant,
  onLinkNote,
  onApplyGachaToCurrent,
  onNotify,
}: CharacterSavedTabProps) {
  const [inspectedId, setInspectedId] = useState<string | null>(
    activeAvatarId ?? avatars[0]?.id ?? null
  );
  const [viewerSection, setViewerSection] = useState<ViewerSection>('info');
  const [codeFormat, setCodeFormat] = useState<'nebula_offline' | 'gn1'>('nebula_offline');
  const [codeInput, setCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [wardrobeKind, setWardrobeKind] = useState<WardrobeItemKind>('outfit');
  const [wardrobeEntries, setWardrobeEntries] = useState<WardrobeEntry[]>(() => loadWardrobeEntries());
  const [wardrobeDraftName, setWardrobeDraftName] = useState('');
  const [variantDraftName, setVariantDraftName] = useState('');

  const inspectedAvatar = useMemo(() => {
    if (inspectedId) {
      const found = avatars.find((a) => a.id === inspectedId);
      if (found) return found;
    }
    return avatars[0] ?? null;
  }, [avatars, inspectedId]);

  const activeConfig = inspectedAvatar ? inspectedAvatar.config : currentConfig;
  const activeName = inspectedAvatar ? inspectedAvatar.name : currentName;
  const activeGacha = useMemo(
    () => normalizeGachaNebulaConfig(activeConfig.gachaNebula),
    [activeConfig.gachaNebula]
  );

  const generatedCode = useMemo(
    () => exportGachaNebulaCode(activeGacha, activeName, codeFormat),
    [activeGacha, activeName, codeFormat]
  );

  const allAnimations = useMemo<GachaLoopAnimation[]>(() => {
    const saved = loadSavedAnimations();
    const seen = new Set(GACHA_LOOP_PRESETS.map((p) => p.id));
    return [...GACHA_LOOP_PRESETS, ...saved.filter((s) => !seen.has(s.id))];
  }, []);

  const filteredWardrobe = useMemo(
    () => wardrobeEntries.filter((e) => e.kind === wardrobeKind),
    [wardrobeEntries, wardrobeKind]
  );

  const relatedVariants = useMemo(() => {
    if (!inspectedAvatar) return [];
    const baseRoot = inspectedAvatar.name.split('(')[0].trim().toLowerCase();
    return avatars.filter(
      (a) =>
        a.id !== inspectedAvatar.id &&
        (a.name.toLowerCase().startsWith(baseRoot) ||
          (inspectedAvatar.linkedNoteId && a.linkedNoteId === inspectedAvatar.linkedNoteId))
    );
  }, [avatars, inspectedAvatar]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopiedCode(true);
      onNotify('Código copiado para a área de transferência.');
      window.setTimeout(() => setCopiedCode(false), 1400);
    } catch {
      onNotify('Não foi possível copiar o código.');
    }
  };

  const handleImportCode = () => {
    try {
      const imported = importGachaNebulaCode(codeInput);
      onApplyGachaToCurrent(imported.config, 'Código Gacha Nebula importado', imported.name);
      setCodeInput('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Código inválido.');
    }
  };

  const handleSaveWardrobeEntry = () => {
    const label =
      wardrobeDraftName.trim() ||
      `${wardrobeKind === 'outfit' ? 'Outfit' : wardrobeKind === 'hair' ? 'Penteado' : 'Paleta'} (${activeName})`;
    const entry = createWardrobeEntry(wardrobeKind, label, activeGacha);
    const next = [entry, ...wardrobeEntries];
    setWardrobeEntries(next);
    saveWardrobeEntries(next);
    setWardrobeDraftName('');
    onNotify(`Salvo no guarda-roupa: ${label}`);
  };

  const handleDeleteWardrobeEntry = (id: string) => {
    const next = wardrobeEntries.filter((e) => e.id !== id);
    setWardrobeEntries(next);
    saveWardrobeEntries(next);
  };

  const linkedValue = inspectedAvatar ? (inspectedAvatar.linkedNoteId ?? '') : currentLinkedNoteId;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
      {/* Left: Saved Characters Gallery */}
      <section className="flex-1 min-w-0 flex flex-col border-b lg:border-b-0 lg:border-r border-[var(--cg-border)] lg:overflow-y-auto p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold text-[var(--cg-ink)]">
              Personagens Salvos ({avatars.length})
            </h2>
            <p className="text-[11px] text-[var(--cg-ink-muted)]">
              Clique 1x para inspecionar e gerenciar à direita
            </p>
          </div>
          <AccessibleTooltip content="Criar novo personagem no Estúdio">
            <button
              type="button"
              aria-label="Criar novo personagem"
              onClick={onNewCharacter}
              className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
              style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo</span>
            </button>
          </AccessibleTooltip>
        </div>

        {avatars.length === 0 ? (
          <div className="flex-1 min-h-[200px] rounded-xl border border-dashed border-[var(--cg-border)] flex flex-col items-center justify-center gap-2 p-6 text-center">
            <User className="w-7 h-7 text-[var(--cg-ink-muted)]" />
            <p className="text-xs font-medium text-[var(--cg-ink)]">
              Nenhum personagem salvo ainda
            </p>
            <p className="text-[11px] text-[var(--cg-ink-muted)] max-w-xs">
              Edite na aba Estúdio e salve (Ctrl+S) para construir sua galeria de personagens.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {avatars.map((av) => {
              const selected = inspectedAvatar?.id === av.id;
              const isEditing = activeAvatarId === av.id;
              const linkedNote = av.linkedNoteId
                ? characterNotes.find((n) => n.id === av.linkedNoteId)
                : undefined;

              return (
                <div
                  key={av.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setInspectedId(av.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setInspectedId(av.id);
                    }
                  }}
                  className="group relative rounded-xl border overflow-hidden cursor-pointer transition-transform duration-150 active:scale-[0.98]"
                  style={{
                    backgroundColor: selected ? 'var(--cg-accent-soft)' : 'var(--cg-surface)',
                    borderColor: selected ? 'var(--cg-accent)' : 'var(--cg-border)',
                  }}
                >
                  <div className="aspect-[3/4] w-full bg-[var(--cg-bg)]/40 overflow-hidden relative p-1.5 flex items-center justify-center">
                    {av.previewDataUrl ? (
                      <img
                        src={av.previewDataUrl}
                        alt={av.name}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <AvatarSvg config={av.config} name={av.name} transparent className="w-full h-full" />
                    )}
                    {isEditing ? (
                      <span
                        className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wide"
                        style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
                      >
                        Ativo
                      </span>
                    ) : null}
                    <AccessibleTooltip content={`Excluir ${av.name}`}>
                      <button
                        type="button"
                        aria-label={`Excluir ${av.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteAvatar(av.id);
                          if (inspectedId === av.id) setInspectedId(null);
                        }}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md inline-flex items-center justify-center bg-black/55 text-red-400 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                  </div>
                  <div className="p-2 space-y-0.5">
                    <div className="text-xs font-semibold text-[var(--cg-ink)] truncate">
                      {av.name}
                    </div>
                    <div className="text-[10px] text-[var(--cg-ink-muted)] truncate">
                      {linkedNote ? `Ficha: ${linkedNote.title || 'Sem título'}` : 'Sem vínculo'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Right: Character Inspector / Viewer */}
      <aside className="w-full lg:w-[400px] xl:w-[440px] shrink-0 flex flex-col bg-[var(--cg-surface)] lg:overflow-y-auto">
        {/* Preview + Quick Actions Header */}
        <div className="p-3 border-b border-[var(--cg-border)] flex items-center gap-3">
          <div className="w-20 h-24 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-bg)]/40 overflow-hidden shrink-0 p-1 flex items-center justify-center">
            <AvatarSvg svgRef={svgRef} config={activeConfig} name={activeName} transparent className="w-full h-full" />
          </div>
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="text-sm font-semibold text-[var(--cg-ink)] truncate">
              {activeName || 'Personagem Atual'}
            </div>
            <div className="text-[11px] text-[var(--cg-ink-muted)]">
              {inspectedAvatar
                ? `Atualizado em ${new Date(inspectedAvatar.updatedAt).toLocaleDateString('pt-BR')}`
                : 'Rascunho atual do Estúdio'}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {inspectedAvatar ? (
                <button
                  type="button"
                  onClick={() => onSelectForStudio(inspectedAvatar)}
                  className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer"
                  style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar no Estúdio</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Link to Character Note (moved from old Scene tab) */}
        <div className="px-3 py-2.5 border-b border-[var(--cg-border)] bg-[var(--cg-surface-soft)]/50 space-y-1.5">
          <label
            htmlFor="saved-link-note"
            className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--cg-ink-muted)]"
          >
            <Link2 className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
            <span>Vincular à Ficha (exibe o busto)</span>
          </label>
          <select
            id="saved-link-note"
            value={linkedValue}
            onChange={(e) => onLinkNote(inspectedAvatar, e.target.value)}
            className="w-full h-8 px-2 text-xs rounded-lg border outline-none"
            style={{
              backgroundColor: 'var(--cg-surface)',
              borderColor: 'var(--cg-border)',
              color: 'var(--cg-ink)',
            }}
          >
            <option value="">Sem vínculo</option>
            {characterNotes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title || 'Sem título'}
              </option>
            ))}
          </select>
        </div>

        {/* Viewer Section Icon Pills */}
        <div
          className="px-3 py-2 border-b border-[var(--cg-border)] flex items-center gap-1 overflow-x-auto no-scrollbar"
          role="tablist"
          aria-label="Seções do visualizador"
        >
          {(
            [
              { id: 'info', label: 'Informações', icon: <User className="w-3.5 h-3.5" /> },
              { id: 'codigo', label: 'Código Gacha Nebula', icon: <Copy className="w-3.5 h-3.5" /> },
              { id: 'guardaroupa', label: 'Guarda-Roupas & Penteados', icon: <Shirt className="w-3.5 h-3.5" /> },
              { id: 'expressoes', label: 'Expressões', icon: <Smile className="w-3.5 h-3.5" /> },
              { id: 'animacoes', label: 'Animações', icon: <Film className="w-3.5 h-3.5" /> },
              { id: 'variantes', label: 'Variantes', icon: <Sparkles className="w-3.5 h-3.5" /> },
            ] as const
          ).map((sec) => {
            const active = viewerSection === sec.id;
            return (
              <AccessibleTooltip key={sec.id} content={sec.label} side="bottom">
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={sec.label}
                  onClick={() => setViewerSection(sec.id)}
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--cg-accent)' : 'var(--cg-surface-soft)',
                    color: active ? '#ffffff' : 'var(--cg-ink-muted)',
                  }}
                >
                  {sec.icon}
                </button>
              </AccessibleTooltip>
            );
          })}
        </div>

        {/* Viewer Section Body */}
        <div className="p-3 space-y-3 flex-1">
          {viewerSection === 'info' ? (
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]">
                  <div className="text-[10px] text-[var(--cg-ink-muted)]">Escala Corpo / Cabeça</div>
                  <div className="font-mono text-xs text-[var(--cg-ink)]">
                    {Math.round(activeGacha.bodyScale * 100)}% / {Math.round(activeGacha.headScale * 100)}%
                  </div>
                </div>
                <div className="p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]">
                  <div className="text-[10px] text-[var(--cg-ink-muted)]">Peças & Membros Extras</div>
                  <div className="font-mono text-xs text-[var(--cg-ink)]">
                    {(activeGacha.extraItems ?? []).length} item(ns)
                  </div>
                </div>
                <div className="p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]">
                  <div className="text-[10px] text-[var(--cg-ink-muted)]">Pose Base</div>
                  <div className="font-mono text-xs text-[var(--cg-ink)]">
                    #{activeGacha.poseIndex + 1}
                  </div>
                </div>
                <div className="p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]">
                  <div className="text-[10px] text-[var(--cg-ink-muted)]">Animação Ativa</div>
                  <div className="text-xs text-[var(--cg-ink)] truncate">
                    {activeGacha.loopAnimation?.name ?? 'Nenhuma'}
                  </div>
                </div>
              </div>
              <div className="p-2.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--cg-ink-muted)]">
                  Paleta Principal
                </div>
                <div className="flex items-center gap-2">
                  {[
                    { label: 'Pele', hex: activeGacha.skinColor },
                    { label: 'Cabelo', hex: activeGacha.hairColors.c1 },
                    { label: 'Olhos', hex: activeGacha.eyeLeftColors.c1 },
                    { label: 'Roupa', hex: activeGacha.shirtColors.c1 },
                    { label: 'Calça', hex: activeGacha.pantsColors.c1 },
                  ].map((sw) => (
                    <AccessibleTooltip key={sw.label} content={`${sw.label}: ${sw.hex}`}>
                      <span
                        className="w-6 h-6 rounded-full border border-[var(--cg-border)] inline-block"
                        style={{ backgroundColor: sw.hex }}
                      />
                    </AccessibleTooltip>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {viewerSection === 'codigo' ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-[var(--cg-border)] p-0.5 bg-[var(--cg-surface-soft)]">
                  <button
                    type="button"
                    onClick={() => setCodeFormat('nebula_offline')}
                    className="px-2 py-1 text-[11px] rounded-md cursor-pointer"
                    style={{
                      backgroundColor: codeFormat === 'nebula_offline' ? 'var(--cg-accent)' : 'transparent',
                      color: codeFormat === 'nebula_offline' ? '#ffffff' : 'var(--cg-ink-muted)',
                    }}
                  >
                    Gacha Nebula (|)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeFormat('gn1')}
                    className="px-2 py-1 text-[11px] rounded-md cursor-pointer"
                    style={{
                      backgroundColor: codeFormat === 'gn1' ? 'var(--cg-accent)' : 'transparent',
                      color: codeFormat === 'gn1' ? '#ffffff' : 'var(--cg-ink-muted)',
                    }}
                  >
                    Completo (GN1)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                  style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>
              <textarea
                readOnly
                value={generatedCode}
                rows={4}
                aria-label="Código exportado da personagem"
                className="w-full p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-bg)] text-[10px] font-mono text-[var(--cg-ink-muted)] resize-none"
              />
              <div className="space-y-1.5 pt-1 border-t border-[var(--cg-border)]">
                <label className="text-[11px] font-medium text-[var(--cg-ink)]">
                  Importar Código Gacha Nebula / GN1 / JSON
                </label>
                <textarea
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="Cole aqui o código offline do Gacha Nebula, GN1: ou JSON..."
                  rows={3}
                  className="w-full p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-bg)] text-[10px] font-mono text-[var(--cg-ink)] resize-none"
                />
                <button
                  type="button"
                  disabled={!codeInput.trim()}
                  onClick={handleImportCode}
                  className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium disabled:opacity-40 cursor-pointer"
                  style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Aplicar Código no Estúdio</span>
                </button>
              </div>
            </div>
          ) : null}

          {viewerSection === 'guardaroupa' ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'outfit', label: 'Outfits', icon: <Shirt className="w-3.5 h-3.5" /> },
                    { id: 'hair', label: 'Penteados', icon: <Scissors className="w-3.5 h-3.5" /> },
                    { id: 'palette', label: 'Paletas', icon: <Palette className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setWardrobeKind(k.id)}
                    className="flex-1 h-7 rounded-lg border inline-flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: wardrobeKind === k.id ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                      borderColor: wardrobeKind === k.id ? 'var(--cg-accent)' : 'var(--cg-border)',
                      color: wardrobeKind === k.id ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                    }}
                  >
                    {k.icon}
                    <span>{k.label}</span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={wardrobeDraftName}
                  onChange={(e) => setWardrobeDraftName(e.target.value)}
                  placeholder="Nome para salvar o atual..."
                  aria-label="Nome do item de guarda-roupa"
                  className="flex-1 h-7 px-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-bg)] text-xs text-[var(--cg-ink)]"
                />
                <button
                  type="button"
                  onClick={handleSaveWardrobeEntry}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-medium cursor-pointer shrink-0"
                  style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
                >
                  Salvar
                </button>
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {filteredWardrobe.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--cg-ink)] truncate">
                        {entry.name}
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        {entry.previewColors.slice(0, 4).map((sw, i) => (
                          <span
                            key={`${entry.id}-${i}`}
                            className="w-3 h-3 rounded-full border border-black/25"
                            style={{ backgroundColor: sw }}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const next = applyWardrobeEntry(activeGacha, entry);
                          onApplyGachaToCurrent(next, entry.name);
                        }}
                        className="h-7 px-2 rounded-md text-[11px] font-medium cursor-pointer"
                        style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
                      >
                        Aplicar
                      </button>
                      {!entry.builtIn ? (
                        <AccessibleTooltip content="Remover do guarda-roupa">
                          <button
                            type="button"
                            aria-label={`Remover ${entry.name}`}
                            onClick={() => handleDeleteWardrobeEntry(entry.id)}
                            className="w-7 h-7 rounded-md inline-flex items-center justify-center text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </AccessibleTooltip>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {viewerSection === 'expressoes' ? (
            <div className="grid grid-cols-2 gap-1.5">
              {EXPRESSION_QUICK_PRESETS.map((expr) => (
                <button
                  key={expr.id}
                  type="button"
                  onClick={() =>
                    onApplyGachaToCurrent(
                      { ...activeGacha, ...expr.patch },
                      `Expressão: ${expr.label}`
                    )
                  }
                  className="p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] text-left text-xs font-medium text-[var(--cg-ink)] cursor-pointer"
                >
                  {expr.label}
                </button>
              ))}
            </div>
          ) : null}

          {viewerSection === 'animacoes' ? (
            <div className="space-y-1.5">
              {allAnimations.map((anim) => {
                const isActive = activeGacha.loopAnimation?.id === anim.id;
                return (
                  <div
                    key={anim.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg border"
                    style={{
                      backgroundColor: isActive ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                      borderColor: isActive ? 'var(--cg-accent)' : 'var(--cg-border)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--cg-ink)] truncate">
                        {anim.name}
                      </div>
                      <div className="text-[10px] text-[var(--cg-ink-muted)]">
                        {anim.keyframes.length} keyframes • {(anim.durationMs / 1000).toFixed(1)}s
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onApplyGachaToCurrent(
                          { ...activeGacha, loopAnimation: anim },
                          `Animação: ${anim.name}`
                        )
                      }
                      className="h-7 px-2.5 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                      style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
                    >
                      <Play className="w-3 h-3" />
                      <span>Usar</span>
                    </button>
                  </div>
                );
              })}
            </div>
          ) : null}

          {viewerSection === 'variantes' ? (
            <div className="space-y-2.5">
              {inspectedAvatar ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={variantDraftName}
                    onChange={(e) => setVariantDraftName(e.target.value)}
                    placeholder={`Ex: ${inspectedAvatar.name} (Inverno)`}
                    aria-label="Nome da variante"
                    className="flex-1 h-8 px-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-bg)] text-xs text-[var(--cg-ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const vName =
                        variantDraftName.trim() || `${inspectedAvatar.name} (Variante)`;
                      onDuplicateVariant(inspectedAvatar, vName);
                      setVariantDraftName('');
                    }}
                    className="h-8 px-2.5 rounded-lg text-xs font-medium cursor-pointer shrink-0"
                    style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
                  >
                    Criar Variante
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-[var(--cg-ink-muted)]">
                  Salve a personagem primeiro para criar variantes vinculadas.
                </p>
              )}

              {relatedVariants.length > 0 ? (
                <div className="space-y-1.5">
                  {relatedVariants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setInspectedId(v.id)}
                      className="w-full flex items-center gap-2 p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] text-left cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-md overflow-hidden bg-black/20 shrink-0">
                        {v.previewDataUrl ? (
                          <img src={v.previewDataUrl} alt={v.name} className="w-full h-full object-cover" />
                        ) : (
                          <AvatarSvg config={v.config} name={v.name} className="w-full h-full" />
                        )}
                      </div>
                      <span className="text-xs font-medium text-[var(--cg-ink)] truncate">
                        {v.name}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--cg-ink-muted)]">
                  Nenhuma variante relacionada encontrada.
                </p>
              )}
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
