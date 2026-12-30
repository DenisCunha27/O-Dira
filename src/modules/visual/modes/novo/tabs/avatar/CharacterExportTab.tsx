import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  FileCode2,
  Film,
  FolderArchive,
  Image as ImageIcon,
  Layers,
  PenTool,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { CharacterAvatarConfig } from '../../../../../../core/types/vault';
import {
  normalizeGachaNebulaConfig,
  type GachaNebulaConfig,
} from '../../../../../../shared/utils/gachaNebulaTypes';
import {
  exportGachaNebulaCode,
  importGachaNebulaCode,
  type GachaCodeFormat,
} from '../../../../../../shared/utils/gachaNebulaCode';
import {
  parseSvgForCustomAsset,
  type CustomGachaVectorAsset,
} from '../../../../../../shared/utils/gachaCustomAssets';
import {
  MODULAR_PART_CATEGORY_LABELS,
  MODULAR_PART_CATEGORY_ORDER,
  type ModularAvatarPartDef,
  type PartExportFraming,
} from './avatarPartExporter';
import { AvatarSvg } from './AvatarSvg';

export interface CharacterExportTabProps {
  svgRef?: React.Ref<SVGSVGElement>;
  name: string;
  config: CharacterAvatarConfig;
  availableParts: ModularAvatarPartDef[];
  selectedPartIds: Set<string>;
  onTogglePartId: (id: string) => void;
  onSelectAllParts: () => void;
  onClearAllParts: () => void;
  onRefreshParts: () => void;
  partFraming: PartExportFraming;
  onChangeFraming: (next: PartExportFraming) => void;
  onExportWebp: () => void;
  onExportSvg: () => void;
  onExportToGallery?: () => void;
  onDownloadPartsZip: () => void;
  onExportJson: () => void;
  onCopyJson: () => void;
  onImportJsonFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSendToStudio?: (
    target: 'pixel_anim' | 'vector' | 'video' | 'rig_json',
    mode?: 'image' | 'layered_group'
  ) => void;
  onApplyImportedCode: (config: GachaNebulaConfig, importedName?: string) => void;
  onAddCustomVectorAsset: (asset: CustomGachaVectorAsset) => void;
  onNotify: (msg: string) => void;
}

export function CharacterExportTab({
  svgRef,
  name,
  config,
  availableParts,
  selectedPartIds,
  onTogglePartId,
  onSelectAllParts,
  onClearAllParts,
  onRefreshParts,
  partFraming,
  onChangeFraming,
  onExportWebp,
  onExportSvg,
  onExportToGallery,
  onDownloadPartsZip,
  onExportJson,
  onCopyJson,
  onImportJsonFile,
  onSendToStudio,
  onApplyImportedCode,
  onAddCustomVectorAsset,
  onNotify,
}: CharacterExportTabProps) {
  const [studioExportMode, setStudioExportMode] = useState<'image' | 'layered_group'>('layered_group');
  const [targetCodeFormat, setTargetCodeFormat] = useState<'nebula_offline' | 'gn1'>('nebula_offline');
  const [converterInput, setConverterInput] = useState('');
  const [converterOutput, setConverterOutput] = useState('');
  const [converterDetected, setConverterDetected] = useState<GachaCodeFormat | null>(null);
  const [copiedCurrent, setCopiedCurrent] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const svgAssetInputRef = useRef<HTMLInputElement | null>(null);

  const gacha = useMemo(() => normalizeGachaNebulaConfig(config.gachaNebula), [config.gachaNebula]);

  const currentCode = useMemo(
    () => exportGachaNebulaCode(gacha, name || 'Personagem', targetCodeFormat),
    [gacha, name, targetCodeFormat]
  );

  const handleCopyCurrentCode = async () => {
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopiedCurrent(true);
      onNotify('Código da personagem copiado.');
      window.setTimeout(() => setCopiedCurrent(false), 1400);
    } catch {
      onNotify('Falha ao copiar código.');
    }
  };

  const handleConvertCode = () => {
    try {
      const parsed = importGachaNebulaCode(converterInput);
      setConverterDetected(parsed.format);
      const out = exportGachaNebulaCode(
        parsed.config,
        parsed.name ?? (name || 'Personagem'),
        targetCodeFormat
      );
      setConverterOutput(out);
      onNotify('Código convertido com sucesso.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Código inválido para conversão.');
    }
  };

  const handleImportConverted = () => {
    try {
      const parsed = importGachaNebulaCode(converterInput);
      onApplyImportedCode(parsed.config, parsed.name);
      onNotify('Personagem importada do código!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Código inválido.');
    }
  };

  const handleImportSvgAsset = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const parsed = parseSvgForCustomAsset(raw, file.name.replace(/\.svg$/i, ''), 'headAcc');
      if (!parsed) {
        onNotify('SVG inválido para peça personalizada.');
        return;
      }
      onAddCustomVectorAsset(parsed);
      onNotify(`Asset vetorial "${parsed.name}" importado e adicionado à personagem!`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
      {/* Left: Live Transparent Export Preview */}
      <section className="w-full lg:w-[340px] xl:w-[380px] shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--cg-border)] p-3 flex flex-col gap-3 lg:overflow-y-auto bg-[var(--cg-bg)]">
        <div
          className="relative aspect-[3/4] max-h-[420px] w-full mx-auto rounded-2xl border border-[var(--cg-border)] overflow-hidden shadow-lg p-2 flex items-center justify-center"
          style={{
            backgroundImage:
              'linear-gradient(45deg, rgba(148,163,184,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.12) 75%)',
            backgroundSize: '18px 18px',
            backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
          }}
        >
          <AvatarSvg
            svgRef={svgRef}
            config={config}
            name={name}
            cropMode="full"
            transparent
            className="w-full h-full"
          />
          <div
            className="absolute bottom-2 left-2 right-2 px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 text-[11px]"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--cg-surface) 90%, transparent)',
              borderColor: 'var(--cg-border)',
            }}
          >
            <span className="font-semibold text-[var(--cg-ink)] truncate">
              {name || 'Personagem'}
            </span>
            <span className="text-[10px] font-medium text-[var(--cg-ink-muted)] shrink-0">
              Sem fundo
            </span>
          </div>
        </div>
      </section>

      {/* Right: Rich Export Cards, Piece Selector, Studio Bridge & Code Converter */}
      <section className="flex-1 min-w-0 p-3.5 lg:overflow-y-auto space-y-4 bg-[var(--cg-surface)]">
        {/* 1. Piece Selector */}
        <div className="rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]/50 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-[var(--cg-ink)] flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[var(--cg-accent)]" />
                <span>Seleção de Peças ({selectedPartIds.size}/{availableParts.length})</span>
              </h3>
              <p className="text-[11px] text-[var(--cg-ink-muted)]">
                Escolha exatamente quais peças entram no ZIP, SVG modular ou Grupo de Camadas
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onRefreshParts}
                className="h-7 px-2 rounded-lg border border-[var(--cg-border)] text-[11px] inline-flex items-center gap-1 cursor-pointer text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Atualizar</span>
              </button>
              <button
                type="button"
                onClick={onSelectAllParts}
                className="h-7 px-2 rounded-lg border border-[var(--cg-border)] text-[11px] cursor-pointer text-[var(--cg-ink)]"
              >
                Todas
              </button>
              <button
                type="button"
                onClick={onClearAllParts}
                className="h-7 px-2 rounded-lg border border-[var(--cg-border)] text-[11px] cursor-pointer text-[var(--cg-ink-muted)]"
              >
                Limpar
              </button>
              <button
                type="button"
                onClick={() => onChangeFraming(partFraming === 'tight' ? 'full' : 'tight')}
                className="h-7 px-2 rounded-lg border border-[var(--cg-border)] text-[11px] cursor-pointer text-[var(--cg-ink)]"
              >
                {partFraming === 'tight' ? 'Recorte justo' : 'Posição exata (Canvas)'}
              </button>
            </div>
          </div>

          {availableParts.length === 0 ? (
            <div className="text-[11px] text-[var(--cg-ink-muted)] py-3 text-center">
              Clique em &ldquo;Atualizar&rdquo; para listar as peças ativas da personagem.
            </div>
          ) : (
            <div className="space-y-2.5">
              {MODULAR_PART_CATEGORY_ORDER.map((cat) => {
                const items = availableParts.filter((p) => p.category === cat);
                if (items.length === 0) return null;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--cg-ink-muted)]">
                      {MODULAR_PART_CATEGORY_LABELS[cat]}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map((part) => {
                        const checked = selectedPartIds.has(part.id);
                        return (
                          <button
                            key={part.id}
                            type="button"
                            onClick={() => onTogglePartId(part.id)}
                            className="px-2.5 py-1 text-[11px] rounded-lg border inline-flex items-center gap-1 cursor-pointer transition-colors"
                            style={{
                              backgroundColor: checked ? 'var(--cg-accent-soft)' : 'var(--cg-surface)',
                              borderColor: checked ? 'var(--cg-accent)' : 'var(--cg-border)',
                              color: checked ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                            }}
                          >
                            {checked ? <Check className="w-3 h-3" /> : null}
                            <span>{part.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. Send to Visual (Pixel / Vector / Video) — Flat Image OR Layered Group */}
        {onSendToStudio ? (
          <div className="rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]/50 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-[var(--cg-ink)] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[var(--cg-accent)]" />
                  <span>Enviar para o Módulo Visual</span>
                </h3>
                <p className="text-[11px] text-[var(--cg-ink-muted)]">
                  Exporte com rig pronto e animável (ossos + pupilas) direto no projeto aberto em Desenho, ou como imagem única
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-[var(--cg-border)] p-0.5 bg-[var(--cg-surface)]">
                <button
                  type="button"
                  onClick={() => setStudioExportMode('layered_group')}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer"
                  style={{
                    backgroundColor: studioExportMode === 'layered_group' ? 'var(--cg-accent)' : 'transparent',
                    color: studioExportMode === 'layered_group' ? '#ffffff' : 'var(--cg-ink-muted)',
                  }}
                >
                  Rig Animável
                </button>
                <button
                  type="button"
                  onClick={() => setStudioExportMode('image')}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer"
                  style={{
                    backgroundColor: studioExportMode === 'image' ? 'var(--cg-accent)' : 'transparent',
                    color: studioExportMode === 'image' ? '#ffffff' : 'var(--cg-ink-muted)',
                  }}
                >
                  Imagem Única
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => onSendToStudio('pixel_anim', studioExportMode)}
                className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] text-left space-y-1 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cg-ink)]">
                  <Layers className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                  <span>Desenho (Pixel)</span>
                </div>
                <div className="text-[10px] text-[var(--cg-ink-muted)]">
                  {studioExportMode === 'layered_group'
                    ? `Personagem "${name || 'Personagem'}" riggado (ossos + pupilas) no projeto aberto`
                    : 'Camada única raster no projeto aberto'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSendToStudio('vector', studioExportMode)}
                className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] text-left space-y-1 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cg-ink)]">
                  <PenTool className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                  <span>Desenho (Vetor)</span>
                </div>
                <div className="text-[10px] text-[var(--cg-ink-muted)]">
                  {studioExportMode === 'layered_group'
                    ? `Personagem "${name || 'Personagem'}" riggado no projeto aberto`
                    : 'Vetor completo unificado no projeto aberto'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSendToStudio('video', 'image')}
                className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] text-left space-y-1 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cg-ink)]">
                  <Film className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                  <span>Vídeo</span>
                </div>
                <div className="text-[10px] text-[var(--cg-ink-muted)]">
                  Enviar sprite PNG para a timeline
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSendToStudio('rig_json', 'layered_group')}
                className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] text-left space-y-1 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cg-ink)]">
                  <FileCode2 className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                  <span>Rig 2D (SVG+JSON)</span>
                </div>
                <div className="text-[10px] text-[var(--cg-ink-muted)]">
                  Esqueleto articulado + manifesto
                </div>
              </button>
            </div>
          </div>
        ) : null}

        {/* 3. Direct File Downloads & Vector Asset Bridge */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]/50 p-3.5 space-y-2.5">
            <h3 className="text-xs font-semibold text-[var(--cg-ink)] flex items-center gap-1.5">
              <Download className="w-4 h-4 text-[var(--cg-accent)]" />
              <span>Arquivos & Pacotes</span>
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onExportWebp}
                className="h-9 px-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                <span>WebP Sem Fundo</span>
              </button>
              {onExportToGallery ? (
                <button
                  type="button"
                  onClick={onExportToGallery}
                  className="h-9 px-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                  <span>Enviar p/ Galeria</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={onExportSvg}
                className="h-9 px-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                <span>SVG Completo</span>
              </button>
              <button
                type="button"
                disabled={selectedPartIds.size === 0}
                onClick={onDownloadPartsZip}
                className="h-9 px-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] disabled:opacity-40 inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <FolderArchive className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                <span>ZIP Partes</span>
              </button>
              <button
                type="button"
                onClick={onExportJson}
                className="h-9 px-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                <span>Baixar JSON</span>
              </button>
              <button
                type="button"
                onClick={onCopyJson}
                className="h-9 px-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                <span>Copiar JSON</span>
              </button>
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="h-9 px-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                <span>Importar JSON</span>
              </button>
            </div>
            <input
              ref={jsonInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={onImportJsonFile}
            />
          </div>

          {/* VectorCraft <-> Character Studio Asset Bridge */}
          <div className="rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]/50 p-3.5 space-y-2.5">
            <h3 className="text-xs font-semibold text-[var(--cg-ink)] flex items-center gap-1.5">
              <PenTool className="w-4 h-4 text-[var(--cg-accent)]" />
              <span>Ponte Vetor ↔ Personagem (Peças Personalizadas)</span>
            </h3>
            <p className="text-[11px] text-[var(--cg-ink-muted)]">
              Importe arquivos SVG criados no modo Vetor como peças personalizadas editáveis na personagem, ou envie peças selecionadas para editar no Vetor.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => svgAssetInputRef.current?.click()}
                className="h-9 px-3 rounded-xl inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importar Peça SVG</span>
              </button>
              {onSendToStudio ? (
                <button
                  type="button"
                  disabled={selectedPartIds.size === 0}
                  onClick={() => onSendToStudio('vector', 'layered_group')}
                  className="h-9 px-3 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] disabled:opacity-40 inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                  <span>Exportar Peças para Vetor</span>
                </button>
              ) : null}
            </div>
            <input
              ref={svgAssetInputRef}
              type="file"
              accept="image/svg+xml,.svg"
              className="hidden"
              onChange={handleImportSvgAsset}
            />
          </div>
        </div>

        {/* 4. Gacha Nebula Code Export & Bidirectional Converter */}
        <div className="rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]/50 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--cg-ink)] flex items-center gap-1.5">
              <ArrowLeftRight className="w-4 h-4 text-[var(--cg-accent)]" />
              <span>Código Gacha Nebula (Exportar, Importar & Converter)</span>
            </h3>
            <div className="inline-flex rounded-lg border border-[var(--cg-border)] p-0.5 bg-[var(--cg-surface)]">
              <button
                type="button"
                onClick={() => setTargetCodeFormat('nebula_offline')}
                className="px-2 py-1 text-[11px] rounded-md cursor-pointer"
                style={{
                  backgroundColor: targetCodeFormat === 'nebula_offline' ? 'var(--cg-accent)' : 'transparent',
                  color: targetCodeFormat === 'nebula_offline' ? '#ffffff' : 'var(--cg-ink-muted)',
                }}
              >
                Gacha Nebula (|)
              </button>
              <button
                type="button"
                onClick={() => setTargetCodeFormat('gn1')}
                className="px-2 py-1 text-[11px] rounded-md cursor-pointer"
                style={{
                  backgroundColor: targetCodeFormat === 'gn1' ? 'var(--cg-accent)' : 'transparent',
                  color: targetCodeFormat === 'gn1' ? '#ffffff' : 'var(--cg-ink-muted)',
                }}
              >
                O-Dirã Completo (GN1)
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[var(--cg-ink-muted)]">
                Código da personagem atual ({targetCodeFormat === 'nebula_offline' ? 'Gacha Nebula Offline' : 'GN1 Lossless'})
              </span>
              <button
                type="button"
                onClick={() => void handleCopyCurrentCode()}
                className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
              >
                {copiedCurrent ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCurrent ? 'Copiado' : 'Copiar Código'}</span>
              </button>
            </div>
            <textarea
              readOnly
              value={currentCode}
              rows={3}
              aria-label="Código atual da personagem"
              className="w-full p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-bg)] text-[10px] font-mono text-[var(--cg-ink-muted)] resize-none"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-[var(--cg-border)]">
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-[var(--cg-ink)]">
                Código de Entrada (Gacha Nebula |, GN1: ou JSON)
              </label>
              <textarea
                value={converterInput}
                onChange={(e) => setConverterInput(e.target.value)}
                placeholder="Cole um código do Gacha Nebula ou GN1 para converter ou importar..."
                rows={3}
                className="w-full p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-bg)] text-[10px] font-mono text-[var(--cg-ink)] resize-none"
              />
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={!converterInput.trim()}
                  onClick={handleConvertCode}
                  className="h-7 px-2.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] disabled:opacity-40 text-[11px] font-medium cursor-pointer"
                >
                  Converter para {targetCodeFormat === 'nebula_offline' ? 'Nebula (|)' : 'GN1'}
                </button>
                <button
                  type="button"
                  disabled={!converterInput.trim()}
                  onClick={handleImportConverted}
                  className="h-7 px-2.5 rounded-lg disabled:opacity-40 text-[11px] font-medium cursor-pointer"
                  style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
                >
                  Importar na Personagem
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[var(--cg-ink)]">
                  Resultado Convertido {converterDetected ? `(de ${converterDetected})` : ''}
                </span>
                {converterOutput ? (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(converterOutput);
                      onNotify('Código convertido copiado.');
                    }}
                    className="text-[11px] text-[var(--cg-accent-text)] hover:underline cursor-pointer"
                  >
                    Copiar
                  </button>
                ) : null}
              </div>
              <textarea
                readOnly
                value={converterOutput}
                placeholder="O código convertido aparecerá aqui..."
                rows={3}
                aria-label="Resultado do código convertido"
                className="w-full p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-bg)] text-[10px] font-mono text-[var(--cg-ink-muted)] resize-none"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
