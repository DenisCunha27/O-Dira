import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  FlipHorizontal2,
  Layers,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  CharacterAvatarConfig,
  CustomHairExtra,
  CustomHairStrand,
} from '../../../../../../core/types/vault';
import {
  AVATAR_HAIR_AHOGE,
  AVATAR_HAIR_BACK,
  AVATAR_HAIR_FRONT,
  AVATAR_HAIR_SIDE,
} from '../../../../../../shared/utils/avatarCatalog';

const LIBRARY_STORAGE_KEY = 'odira_custom_hairstyles_v1';

export interface SavedCustomHairstyle {
  id: string;
  name: string;
  savedAt: number;
  hairBack: string;
  hairFront: string;
  hairSide: string;
  hairTop: string;
  hairColor: string;
  hairSecondaryColor?: string;
  hairColorMode?: CharacterAvatarConfig['hairColorMode'];
  customHairExtras: CustomHairExtra[];
  customHairStrands: CustomHairStrand[];
}

export interface HairDrawSettings {
  enabled: boolean;
  layer: 'front' | 'back';
  mirror: boolean;
  width: number;
  color: string; // empty = inherit hairColor
}

interface AvatarHairCreatorPanelProps {
  config: CharacterAvatarConfig;
  drawSettings: HairDrawSettings;
  onChangeDrawSettings: (next: HairDrawSettings) => void;
  onPatchConfig: (patch: Partial<CharacterAvatarConfig>) => void;
}

function loadHairLibrary(): SavedCustomHairstyle[] {
  try {
    const raw = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedCustomHairstyle[]) : [];
  } catch {
    return [];
  }
}

function saveHairLibrary(items: SavedCustomHairstyle[]) {
  try {
    localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

type StampKind = Exclude<CustomHairStrand['kind'], 'freehand'>;

const STAMP_OPTIONS: Array<{ id: StampKind; label: string }> = [
  { id: 'lock', label: 'Mecha' },
  { id: 'curl', label: 'Cacho' },
  { id: 'coil', label: 'Crespo' },
  { id: 'braid', label: 'Trança' },
  { id: 'puff', label: 'Puff' },
];

export function AvatarHairCreatorPanel({
  config,
  drawSettings,
  onChangeDrawSettings,
  onPatchConfig,
}: AvatarHairCreatorPanelProps) {
  const [subMode, setSubMode] = useState<'modular' | 'mechas'>('modular');
  const [selectedStrandId, setSelectedStrandId] = useState<string | null>(null);
  const [saveName, setSaveName] = useState('');
  const [library, setLibrary] = useState<SavedCustomHairstyle[]>(() => loadHairLibrary());

  useEffect(() => {
    saveHairLibrary(library);
  }, [library]);

  const extras = config.customHairExtras ?? [];
  const strands = config.customHairStrands ?? [];
  const selectedStrand = strands.find((s) => s.id === selectedStrandId) ?? strands[strands.length - 1] ?? null;

  const addExtraLayer = () => {
    if (extras.length >= 3) return;
    const newExtra: CustomHairExtra = {
      id: `ex_${Date.now().toString(36)}`,
      styleId: 'afro_puff_topo',
      layer: 'front',
      dx: 0,
      dy: 0,
      sx: 1,
      sy: 1,
      rot: 0,
      flipX: false,
    };
    onPatchConfig({ customHairExtras: [...extras, newExtra] });
  };

  const updateExtra = (id: string, patch: Partial<CustomHairExtra>) => {
    onPatchConfig({
      customHairExtras: extras.map((ex) => (ex.id === id ? { ...ex, ...patch } : ex)),
    });
  };

  const removeExtra = (id: string) => {
    onPatchConfig({ customHairExtras: extras.filter((ex) => ex.id !== id) });
  };

  const addStampStrand = (stampKind: StampKind) => {
    const id = `st_${Date.now().toString(36)}`;
    const newStrand: CustomHairStrand = {
      id,
      kind: stampKind,
      layer: drawSettings.layer,
      x: 152,
      y: 126,
      scale: 1,
      rotation: 0,
      width: drawSettings.width,
      color: drawSettings.color || undefined,
      mirror: drawSettings.mirror,
    };
    onPatchConfig({ customHairStrands: [...strands, newStrand] });
    setSelectedStrandId(id);
  };

  const updateStrand = (id: string, patch: Partial<CustomHairStrand>) => {
    onPatchConfig({
      customHairStrands: strands.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const undoLastStrand = () => {
    if (strands.length === 0) return;
    onPatchConfig({ customHairStrands: strands.slice(0, -1) });
  };

  const deleteStrand = (id: string) => {
    onPatchConfig({ customHairStrands: strands.filter((s) => s.id !== id) });
    if (selectedStrandId === id) setSelectedStrandId(null);
  };

  const handleSaveToLibrary = () => {
    const cleanName = saveName.trim() || `Penteado ${library.length + 1}`;
    const entry: SavedCustomHairstyle = {
      id: `hair_${Date.now().toString(36)}`,
      name: cleanName,
      savedAt: Date.now(),
      hairBack: config.hairBack,
      hairFront: config.hairFront,
      hairSide: config.hairSide,
      hairTop: config.hairTop || config.hairAhoge || 'nenhum',
      hairColor: config.hairColor,
      hairSecondaryColor: config.hairSecondaryColor,
      hairColorMode: config.hairColorMode,
      customHairExtras: extras,
      customHairStrands: strands,
    };
    setLibrary((prev) => [entry, ...prev]);
    setSaveName('');
  };

  const applyLibraryItem = (item: SavedCustomHairstyle) => {
    onPatchConfig({
      hairBack: item.hairBack,
      hairFront: item.hairFront,
      hairSide: item.hairSide,
      hairTop: item.hairTop,
      hairAhoge: item.hairTop,
      hairColor: item.hairColor,
      hairSecondaryColor: item.hairSecondaryColor,
      hairColorMode: item.hairColorMode,
      customHairExtras: item.customHairExtras,
      customHairStrands: item.customHairStrands,
    });
  };

  return (
    <div className="space-y-3 p-2.5 rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)]">
      {/* Sub-mode switcher: Modular Mix & Match vs Custom Canvas Strands */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--cg-surface-soft)]">
        <button
          type="button"
          onClick={() => {
            setSubMode('modular');
            if (drawSettings.enabled) onChangeDrawSettings({ ...drawSettings, enabled: false });
          }}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
            subMode === 'modular'
              ? 'bg-[#EF4444] text-white'
              : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Montador Modular</span>
        </button>
        <button
          type="button"
          onClick={() => setSubMode('mechas')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
            subMode === 'mechas'
              ? 'bg-[#EF4444] text-white'
              : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
          }`}
        >
          <Pencil className="w-3.5 h-3.5" />
          <span>Mechas no Canvas</span>
        </button>
      </div>

      {/* MODE 1: MODULAR MIX & MATCH */}
      {subMode === 'modular' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--cg-ink-muted)]">Base / Traseiro</span>
              <select
                value={config.hairBack}
                onChange={(e) => onPatchConfig({ hairBack: e.target.value })}
                className="w-full text-[11px] px-2 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              >
                {AVATAR_HAIR_BACK.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--cg-ink-muted)]">Franja</span>
              <select
                value={config.hairFront}
                onChange={(e) => onPatchConfig({ hairFront: e.target.value })}
                className="w-full text-[11px] px-2 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              >
                {AVATAR_HAIR_FRONT.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--cg-ink-muted)]">Laterais</span>
              <select
                value={config.hairSide}
                onChange={(e) => onPatchConfig({ hairSide: e.target.value })}
                className="w-full text-[11px] px-2 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              >
                {AVATAR_HAIR_SIDE.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--cg-ink-muted)]">Topo / Ahoge</span>
              <select
                value={config.hairTop || config.hairAhoge || 'nenhum'}
                onChange={(e) => onPatchConfig({ hairTop: e.target.value, hairAhoge: e.target.value })}
                className="w-full text-[11px] px-2 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              >
                {AVATAR_HAIR_AHOGE.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Up to 3 independent modular extras */}
          <div className="space-y-2 pt-2 border-t border-[var(--cg-border)]/60">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[var(--cg-ink)]">
                Camadas Extras ({extras.length}/3)
              </span>
              <button
                type="button"
                disabled={extras.length >= 3}
                onClick={addExtraLayer}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/40 hover:bg-[#EF4444]/25 disabled:opacity-40 transition cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Adicionar Extra</span>
              </button>
            </div>

            {extras.map((ex, idx) => (
              <div
                key={ex.id}
                className="p-2 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)]/70 space-y-2"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <select
                    aria-label={`Estilo da camada extra ${idx + 1}`}
                    value={ex.styleId}
                    onChange={(e) => updateExtra(ex.id, { styleId: e.target.value })}
                    className="flex-1 text-[11px] px-2 py-1 rounded-md bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                  >
                    {AVATAR_HAIR_AHOGE.filter((o) => o.id !== 'nenhum').map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => updateExtra(ex.id, { layer: ex.layer === 'front' ? 'back' : 'front' })}
                    className="px-1.5 py-1 rounded-md text-[10px] font-medium bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink)] cursor-pointer"
                  >
                    {ex.layer === 'front' ? 'Frente' : 'Trás'}
                  </button>
                  <button
                    type="button"
                    title="Espelhar horizontalmente"
                    aria-label="Espelhar camada extra horizontalmente"
                    onClick={() => updateExtra(ex.id, { flipX: !ex.flipX })}
                    className={`p-1 rounded-md border cursor-pointer ${
                      ex.flipX
                        ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                        : 'bg-[var(--cg-surface)] border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3 h-3" />
                  </button>
                  <input
                    type="color"
                    title="Cor própria da camada extra"
                    value={ex.color || config.hairColor}
                    onChange={(e) => updateExtra(ex.id, { color: e.target.value })}
                    className="w-6 h-6 rounded border border-[var(--cg-border)] bg-transparent cursor-pointer"
                  />
                  <button
                    type="button"
                    title="Remover camada extra"
                    aria-label="Remover camada extra"
                    onClick={() => removeExtra(ex.id)}
                    className="p-1 rounded-md text-red-400 hover:bg-red-500/15 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                  <label className="text-[10px] text-[var(--cg-ink-muted)]">
                    Pos X ({ex.dx})
                    <input
                      type="range"
                      min={-80}
                      max={80}
                      value={ex.dx}
                      onChange={(e) => updateExtra(ex.id, { dx: Number(e.target.value) })}
                      className="w-full accent-[#EF4444]"
                    />
                  </label>
                  <label className="text-[10px] text-[var(--cg-ink-muted)]">
                    Pos Y ({ex.dy})
                    <input
                      type="range"
                      min={-60}
                      max={80}
                      value={ex.dy}
                      onChange={(e) => updateExtra(ex.id, { dy: Number(e.target.value) })}
                      className="w-full accent-[#EF4444]"
                    />
                  </label>
                  <label className="text-[10px] text-[var(--cg-ink-muted)]">
                    Escala ({Math.round(ex.sx * 100)}%)
                    <input
                      type="range"
                      min={0.5}
                      max={1.6}
                      step={0.05}
                      value={ex.sx}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        updateExtra(ex.id, { sx: v, sy: v });
                      }}
                      className="w-full accent-[#EF4444]"
                    />
                  </label>
                  <label className="text-[10px] text-[var(--cg-ink-muted)]">
                    Rotação ({ex.rot}°)
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={ex.rot}
                      onChange={(e) => updateExtra(ex.id, { rot: Number(e.target.value) })}
                      className="w-full accent-[#EF4444]"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODE 2: FREEHAND DRAW & STAMP STRANDS ON CANVAS */}
      {subMode === 'mechas' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeDrawSettings({ ...drawSettings, enabled: !drawSettings.enabled })}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                drawSettings.enabled
                  ? 'bg-[#EF4444] border-[#EF4444] text-white'
                  : 'bg-[var(--cg-surface-soft)] border-[var(--cg-border)] text-[var(--cg-ink)] hover:border-[#EF4444]/60'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{drawSettings.enabled ? 'Desenhando no Canvas (Ativo)' : 'Desenhar Mecha no Canvas'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChangeDrawSettings({
                  ...drawSettings,
                  layer: drawSettings.layer === 'front' ? 'back' : 'front',
                })
              }
              className="px-2 py-1.5 rounded-lg text-[10.5px] font-medium bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] flex items-center justify-between cursor-pointer"
            >
              <span>Camada</span>
              <span className="text-[#EF4444] font-semibold">
                {drawSettings.layer === 'front' ? 'Frente' : 'Trás'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onChangeDrawSettings({ ...drawSettings, mirror: !drawSettings.mirror })}
              className={`px-2 py-1.5 rounded-lg text-[10.5px] font-medium border flex items-center justify-between cursor-pointer ${
                drawSettings.mirror
                  ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                  : 'bg-[var(--cg-surface-soft)] border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
              }`}
            >
              <span>Simetria</span>
              <span>{drawSettings.mirror ? 'Espelhada' : 'Livre'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label className="flex-1 text-[10px] text-[var(--cg-ink-muted)]">
              Espessura ({drawSettings.width}px)
              <input
                type="range"
                min={8}
                max={34}
                value={drawSettings.width}
                onChange={(e) => onChangeDrawSettings({ ...drawSettings, width: Number(e.target.value) })}
                className="w-full accent-[#EF4444]"
              />
            </label>
            <label className="flex flex-col items-center gap-0.5 text-[10px] text-[var(--cg-ink-muted)]">
              <span>Cor</span>
              <input
                type="color"
                value={drawSettings.color || config.hairColor}
                onChange={(e) => onChangeDrawSettings({ ...drawSettings, color: e.target.value })}
                className="w-7 h-6 rounded border border-[var(--cg-border)] bg-transparent cursor-pointer"
              />
            </label>
          </div>

          {/* Stamp Hair Modules */}
          <div className="space-y-1.5">
            <span className="text-[10.5px] font-medium text-[var(--cg-ink-muted)]">Carimbar Módulo na Cabeça</span>
            <div className="flex flex-wrap gap-1">
              {STAMP_OPTIONS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => addStampStrand(st.id)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-medium bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] hover:border-[#EF4444]/60 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 text-[#EF4444]" />
                  <span>{st.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Undo / Clear Strands */}
          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[var(--cg-border)]/60">
            <span className="text-[10.5px] text-[var(--cg-ink-muted)]">
              {strands.length} mecha(s) customizada(s)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={strands.length === 0}
                onClick={undoLastStrand}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
                <span>Desfazer</span>
              </button>
              {selectedStrand && (
                <button
                  type="button"
                  onClick={() => deleteStrand(selectedStrand.id)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] bg-red-500/15 border border-red-500/30 text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Apagar</span>
                </button>
              )}
            </div>
          </div>

          {/* Fine-tune controls for selected stamped strand */}
          {selectedStrand && selectedStrand.kind !== 'freehand' && (
            <div className="p-2 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)]/70 grid grid-cols-2 gap-2">
              <label className="text-[10px] text-[var(--cg-ink-muted)]">
                Pos X ({selectedStrand.x ?? 200})
                <input
                  type="range"
                  min={80}
                  max={320}
                  value={selectedStrand.x ?? 200}
                  onChange={(e) => updateStrand(selectedStrand.id, { x: Number(e.target.value) })}
                  className="w-full accent-[#EF4444]"
                />
              </label>
              <label className="text-[10px] text-[var(--cg-ink-muted)]">
                Pos Y ({selectedStrand.y ?? 140})
                <input
                  type="range"
                  min={30}
                  max={320}
                  value={selectedStrand.y ?? 140}
                  onChange={(e) => updateStrand(selectedStrand.id, { y: Number(e.target.value) })}
                  className="w-full accent-[#EF4444]"
                />
              </label>
              <label className="text-[10px] text-[var(--cg-ink-muted)]">
                Escala ({Math.round((selectedStrand.scale ?? 1) * 100)}%)
                <input
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.05}
                  value={selectedStrand.scale ?? 1}
                  onChange={(e) => updateStrand(selectedStrand.id, { scale: Number(e.target.value) })}
                  className="w-full accent-[#EF4444]"
                />
              </label>
              <label className="text-[10px] text-[var(--cg-ink-muted)]">
                Rotação ({selectedStrand.rotation ?? 0}°)
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={selectedStrand.rotation ?? 0}
                  onChange={(e) => updateStrand(selectedStrand.id, { rotation: Number(e.target.value) })}
                  className="w-full accent-[#EF4444]"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* Save Hairstyle to Personal Library */}
      <div className="pt-2.5 border-t border-[var(--cg-border)]/70 space-y-2">
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Nome do penteado..."
            className="flex-1 text-[11px] px-2.5 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
          />
          <button
            type="button"
            onClick={handleSaveToLibrary}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#EF4444] text-white hover:bg-[#DC2626] transition cursor-pointer shrink-0"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Salvar na Biblioteca</span>
          </button>
        </div>

        {library.length > 0 && (
          <div className="space-y-1">
            <span className="text-[10px] text-[var(--cg-ink-muted)]">
              Minha Biblioteca ({library.length})
            </span>
            <div className="flex flex-wrap gap-1">
              {library.map((item) => (
                <div
                  key={item.id}
                  className="inline-flex items-center gap-1 pl-2 pr-1 py-1 rounded-md bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[10.5px] text-[var(--cg-ink)]"
                >
                  <button
                    type="button"
                    onClick={() => applyLibraryItem(item)}
                    className="hover:text-[#EF4444] transition cursor-pointer"
                  >
                    {item.name}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover ${item.name}`}
                    onClick={() => setLibrary((prev) => prev.filter((x) => x.id !== item.id))}
                    className="p-0.5 text-[var(--cg-ink-muted)] hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
