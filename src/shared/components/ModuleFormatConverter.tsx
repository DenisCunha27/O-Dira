import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightLeft,
  Check,
  Copy,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  Printer,
  Upload,
  X,
} from 'lucide-react';
import {
  convertAudioBlob,
  convertDocumentText,
  convertImageSource,
  extractVideoFrameAsWebp,
  replaceFileExtension,
  triggerBlobDownload,
  transcodeVideoToWebm,
  type AudioExportFormat,
  type DocumentFormat,
  type ImageExportFormat,
} from '../utils/mediaConvert';
import { AccessibleTooltip } from '../ui';

export type ConverterDomain = 'image' | 'audio' | 'video' | 'document';

export interface ExistingDocSource {
  id: string;
  title: string;
  content: string;
}

interface ModuleFormatConverterButtonProps {
  domain: ConverterDomain;
  accentHex?: string;
  existingDocs?: ExistingDocSource[];
  onNotify?: (msg: string) => void;
  compact?: boolean;
  className?: string;
}

const DOMAIN_META: Record<
  ConverterDomain,
  { title: string; subtitle: string; buttonLabel: string; icon: typeof ImageIcon }
> = {
  image: {
    title: 'Conversor de Imagens',
    subtitle: 'Converta entre WebP, PNG, JPEG e BMP localmente.',
    buttonLabel: 'Conversor',
    icon: ImageIcon,
  },
  audio: {
    title: 'Conversor de Áudio',
    subtitle: 'Converta faixas para WAV (PCM 16-bit) ou WebM (Opus).',
    buttonLabel: 'Conversor',
    icon: Music,
  },
  video: {
    title: 'Conversor de Mídia',
    subtitle: 'Converta vídeos para WebM, extraia frames WebP ou áudio WAV.',
    buttonLabel: 'Conversor',
    icon: Film,
  },
  document: {
    title: 'Conversor de Documentos',
    subtitle: 'Converta textos e notas entre MD, TXT, HTML, JSON, CSV ou PDF.',
    buttonLabel: 'Conversor',
    icon: FileText,
  },
};

export function ModuleFormatConverterButton({
  domain,
  accentHex,
  existingDocs = [],
  onNotify,
  compact = false,
  className = '',
}: ModuleFormatConverterButtonProps) {
  const [open, setOpen] = useState(false);
  const meta = DOMAIN_META[domain];
  const Icon = meta.icon;

  return (
    <>
      <AccessibleTooltip title={meta.title} content={meta.subtitle} side="bottom">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={meta.title}
          className={`inline-flex items-center gap-1.5 ${
            compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
          } rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)]/60 text-xs font-semibold text-[var(--cg-ink)] transition cursor-pointer shrink-0 whitespace-nowrap ${className}`}
        >
          <ArrowRightLeft
            className="w-3.5 h-3.5 shrink-0"
            style={accentHex ? { color: accentHex } : undefined}
          />
          {!compact && <span>{meta.buttonLabel}</span>}
          {compact && <span className="hidden sm:inline">{meta.buttonLabel}</span>}
        </button>
      </AccessibleTooltip>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <FormatConverterModal
            domain={domain}
            accentHex={accentHex}
            existingDocs={existingDocs}
            onNotify={onNotify}
            onClose={() => setOpen(false)}
            Icon={Icon}
            meta={meta}
          />,
          document.body
        )}
    </>
  );
}

function FormatConverterModal({
  domain,
  accentHex = 'var(--cg-accent)',
  existingDocs,
  onNotify,
  onClose,
  Icon,
  meta,
}: {
  domain: ConverterDomain;
  accentHex?: string;
  existingDocs: ExistingDocSource[];
  onNotify?: (msg: string) => void;
  onClose: () => void;
  Icon: typeof ImageIcon;
  meta: { title: string; subtitle: string };
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Image options
  const [imgTarget, setImgTarget] = useState<ImageExportFormat>('webp');
  const [imgQuality, setImgQuality] = useState(92);
  const [imgMaxDim, setImgMaxDim] = useState<number>(0);

  // Audio options
  const [audioTarget, setAudioTarget] = useState<AudioExportFormat>('wav');
  const [audioMono, setAudioMono] = useState(false);

  // Video options
  const [videoMode, setVideoMode] = useState<'webm' | 'frame_webp' | 'audio_wav'>('webm');

  // Document options
  const [docSourceFmt, setDocSourceFmt] = useState<DocumentFormat>('md');
  const [docTargetFmt, setDocTargetFmt] = useState<DocumentFormat>('html');
  const [docTitle, setDocTitle] = useState('Documento');
  const [docText, setDocText] = useState('');
  const [copied, setCopied] = useState(false);

  const docPreview = useMemo(() => {
    if (domain !== 'document') return null;
    return convertDocumentText(docText, docSourceFmt, docTargetFmt, docTitle || 'Documento');
  }, [domain, docText, docSourceFmt, docTargetFmt, docTitle]);

  const handleFileChange = async (file?: File) => {
    if (!file) return;
    setSelectedFile(file);
    if (domain === 'document') {
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext === 'txt' || ext === 'html' || ext === 'json' || ext === 'csv' || ext === 'md') {
        setDocSourceFmt(ext);
      }
      setDocTitle(file.name.replace(/\.[a-z0-9]+$/i, '') || 'Documento');
      const txt = await file.text();
      setDocText(txt);
    }
  };

  const handleConvert = async () => {
    if (domain === 'document') {
      if (!docText.trim()) {
        onNotify?.('Digite ou selecione um documento primeiro.');
        return;
      }
      const res = convertDocumentText(docText, docSourceFmt, docTargetFmt, docTitle || 'Documento');
      const blob = new Blob([res.text], { type: res.mimeType });
      triggerBlobDownload(replaceFileExtension(docTitle || 'documento', res.extension), blob);
      onNotify?.(`Convertido para .${res.extension}!`);
      return;
    }

    if (!selectedFile) {
      onNotify?.('Selecione um arquivo primeiro.');
      return;
    }

    setBusy(true);
    setProgress(null);
    try {
      if (domain === 'image') {
        const blob = await convertImageSource(selectedFile, imgTarget, {
          quality: imgQuality / 100,
          maxWidth: imgMaxDim > 0 ? imgMaxDim : undefined,
          maxHeight: imgMaxDim > 0 ? imgMaxDim : undefined,
        });
        const outName = replaceFileExtension(selectedFile.name, imgTarget);
        triggerBlobDownload(outName, blob);
        onNotify?.(`Imagem convertida: ${outName}`);
      } else if (domain === 'audio') {
        const res = await convertAudioBlob(selectedFile, audioTarget, {
          channels: audioMono ? 1 : undefined,
        });
        const outName = replaceFileExtension(selectedFile.name, res.extension);
        triggerBlobDownload(outName, res.blob);
        onNotify?.(`Áudio convertido: ${outName}`);
      } else if (domain === 'video') {
        if (videoMode === 'frame_webp') {
          const webp = await extractVideoFrameAsWebp(selectedFile, 0.25, 0.92);
          const outName = replaceFileExtension(selectedFile.name, 'webp');
          triggerBlobDownload(outName, webp);
          onNotify?.(`Frame extraído em WebP: ${outName}`);
        } else if (videoMode === 'audio_wav') {
          const res = await convertAudioBlob(selectedFile, 'wav');
          const outName = replaceFileExtension(selectedFile.name, 'wav');
          triggerBlobDownload(outName, res.blob);
          onNotify?.(`Áudio extraído em WAV: ${outName}`);
        } else {
          const webm = await transcodeVideoToWebm(selectedFile, (pct) => setProgress(pct));
          const outName = replaceFileExtension(selectedFile.name, 'webm');
          triggerBlobDownload(outName, webm);
          onNotify?.(`Vídeo convertido para WebM: ${outName}`);
        }
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Falha na conversão.');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const acceptAttr =
    domain === 'image'
      ? 'image/*'
      : domain === 'audio'
        ? 'audio/*'
        : domain === 'video'
          ? 'video/*'
          : '.md,.txt,.html,.htm,.json,.csv';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
      data-testid="format-converter-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border-t sm:border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-2xl overflow-hidden flex flex-col max-h-[88dvh] sm:max-h-[90vh] odira-popover-enter">
        {/* Mobile drag-handle indicator */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0">
          <span className="w-9 h-1 rounded-full bg-[var(--cg-border)]" />
        </div>

        <div className="px-3.5 py-2.5 sm:px-4 sm:py-3 border-b border-[var(--cg-border)] flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: `color-mix(in srgb, ${accentHex} 16%, transparent)`,
                color: accentHex,
              }}
            >
              <Icon className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--cg-ink)] truncate">{meta.title}</h2>
              <p className="text-[11px] text-[var(--cg-ink-muted)] leading-snug line-clamp-2 sm:truncate">
                {meta.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar conversor"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 sm:p-4 space-y-3.5 sm:space-y-4 overflow-y-auto overscroll-contain min-h-0">
          <input
            ref={fileRef}
            type="file"
            accept={acceptAttr}
            className="hidden"
            onChange={(e) => void handleFileChange(e.target.files?.[0])}
          />

          {/* File drop / pick bar */}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full px-3.5 py-3.5 sm:p-4 rounded-xl border border-dashed border-[var(--cg-border)] hover:border-[var(--cg-accent)]/60 bg-[var(--cg-surface-soft)] flex items-center justify-center gap-2 text-xs text-[var(--cg-ink)] transition cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" style={{ color: accentHex }} />
            <span className="truncate font-medium text-left">
              {selectedFile
                ? `${selectedFile.name} (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)`
                : domain === 'document'
                  ? 'Carregar arquivo (.md, .txt, .html, .json, .csv)'
                  : 'Escolher arquivo do dispositivo'}
            </span>
          </button>

          {domain === 'image' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)] mb-1.5">
                  Formato de destino
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['webp', 'png', 'jpeg', 'bmp'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setImgTarget(fmt)}
                      className={`py-2.5 sm:py-2 rounded-xl border text-xs font-bold uppercase transition cursor-pointer ${
                        imgTarget === fmt
                          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-ink)]'
                          : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)]'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              {(imgTarget === 'webp' || imgTarget === 'jpeg') && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--cg-ink-muted)]">Qualidade</span>
                    <span className="font-mono font-semibold text-[var(--cg-ink)]">{imgQuality}%</span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={100}
                    value={imgQuality}
                    onChange={(e) => setImgQuality(Number(e.target.value))}
                    className="w-full odira-range"
                  />
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-3">
                <label htmlFor="conv-img-dim" className="text-xs text-[var(--cg-ink-muted)]">
                  Limitar largura/altura
                </label>
                <select
                  id="conv-img-dim"
                  value={imgMaxDim}
                  onChange={(e) => setImgMaxDim(Number(e.target.value))}
                  className="w-full sm:w-auto px-3 py-2 sm:px-2.5 sm:py-1.5 rounded-xl sm:rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-xs text-[var(--cg-ink)]"
                >
                  <option value={0}>Tamanho original</option>
                  <option value={1920}>Máx. 1920px (Full HD)</option>
                  <option value={1024}>Máx. 1024px</option>
                  <option value={512}>Máx. 512px (Avatar/Ícone)</option>
                </select>
              </div>
            </div>
          )}

          {domain === 'audio' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)] mb-1.5">
                  Formato de áudio
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'wav', label: 'WAV (Sem perdas)' },
                      { id: 'webm', label: 'WebM (Opus compacto)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAudioTarget(opt.id)}
                      className={`py-2.5 sm:py-2 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        audioTarget === opt.id
                          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-ink)]'
                          : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {audioTarget === 'wav' && (
                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-xs text-[var(--cg-ink)] cursor-pointer">
                  <span>Mixar em Mono (1 canal, arquivo menor)</span>
                  <input
                    type="checkbox"
                    checked={audioMono}
                    onChange={(e) => setAudioMono(e.target.checked)}
                    className="accent-[var(--cg-accent)] shrink-0"
                  />
                </label>
              )}
            </div>
          )}

          {domain === 'video' && (
            <div className="space-y-2">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                Conversão de vídeo
              </label>
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                {(
                  [
                    { id: 'webm', label: 'Vídeo WebM' },
                    { id: 'frame_webp', label: 'Frame WebP' },
                    { id: 'audio_wav', label: 'Áudio WAV' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVideoMode(opt.id)}
                    className={`py-2.5 sm:py-2 px-2 rounded-xl border text-[11px] sm:text-xs font-semibold transition cursor-pointer ${
                      videoMode === opt.id
                        ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-ink)]'
                        : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {progress !== null && (
                <div className="text-[11px] font-mono text-[var(--cg-ink-muted)]">
                  Processando: {progress}%
                </div>
              )}
            </div>
          )}

          {domain === 'document' && (
            <div className="space-y-3">
              {existingDocs.length > 0 && (
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Importar nota existente"
                    defaultValue=""
                    onChange={(e) => {
                      const doc = existingDocs.find((d) => d.id === e.target.value);
                      if (doc) {
                        setDocTitle(doc.title);
                        setDocText(doc.content);
                        setDocSourceFmt('md');
                      }
                    }}
                    className="w-full px-3 py-2 sm:px-2.5 sm:py-1.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-xs text-[var(--cg-ink)]"
                  >
                    <option value="">Carregar nota ou caderno do espaço...</option>
                    {existingDocs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-[10px] uppercase tracking-wider text-[var(--cg-ink-muted)] mb-1">
                    Origem
                  </label>
                  <select
                    value={docSourceFmt}
                    onChange={(e) => setDocSourceFmt(e.target.value as DocumentFormat)}
                    className="w-full px-2.5 py-2 sm:py-1.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-xs text-[var(--cg-ink)]"
                  >
                    <option value="md">Markdown (.md)</option>
                    <option value="txt">Texto (.txt)</option>
                    <option value="html">HTML (.html)</option>
                    <option value="json">JSON (.json)</option>
                    <option value="csv">CSV (.csv)</option>
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="block text-[10px] uppercase tracking-wider text-[var(--cg-ink-muted)] mb-1">
                    Destino
                  </label>
                  <select
                    value={docTargetFmt}
                    onChange={(e) => setDocTargetFmt(e.target.value as DocumentFormat)}
                    className="w-full px-2.5 py-2 sm:py-1.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-xs text-[var(--cg-ink)]"
                  >
                    <option value="md">Markdown (.md)</option>
                    <option value="txt">Texto (.txt)</option>
                    <option value="html">HTML (.html)</option>
                    <option value="json">JSON (.json)</option>
                    <option value="csv">CSV (.csv)</option>
                  </select>
                </div>
              </div>

              <textarea
                value={docText}
                onChange={(e) => setDocText(e.target.value)}
                rows={4}
                placeholder="Cole ou escreva o texto para converter..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-xs text-[var(--cg-ink)] font-mono outline-none focus:border-[var(--cg-accent)]"
              />

              {docPreview && docText.trim() && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[var(--cg-ink-muted)]">
                    <span>Pré-visualização ({docPreview.extension.toUpperCase()})</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(docPreview.text);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1600);
                        }}
                        className="inline-flex items-center gap-1 hover:text-[var(--cg-ink)] cursor-pointer"
                      >
                        {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        {copied ? 'Copiado' : 'Copiar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1 hover:text-[var(--cg-ink)] cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                        PDF
                      </button>
                    </div>
                  </div>
                  <pre className="max-h-24 overflow-auto p-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[10px] font-mono text-[var(--cg-ink-muted)] whitespace-pre-wrap">
                    {docPreview.text.slice(0, 600)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-3.5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-3 border-t border-[var(--cg-border)] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 bg-[var(--cg-surface-soft)]/60 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-3 py-2.5 sm:py-1.5 rounded-xl border border-[var(--cg-border)] text-xs font-medium text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer text-center"
          >
            Fechar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConvert()}
            style={{ backgroundColor: accentHex }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-1.5 rounded-xl text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer transition"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{busy ? 'Convertendo...' : 'Converter e Baixar'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
