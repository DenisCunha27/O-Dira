import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, FileText, Loader2, Search, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { BlackboardPhoto, CalendarWorkspaceData } from '../../../../../core/types/vault';
import { formatDateShortPt, toIsoDate } from '../../../../../shared/utils/calendarLogic';
import { deleteBlob, getBlob, saveBlob } from '../../../../../core/store/blobDb';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { useAiConfig } from '../../../../../core/hooks/useAiConfig';
import { AiOptionalBanner } from '../../../../../shared/components/AiOptionalBanner';
import { AccessibleTooltip } from '../../../../../shared/ui';
import {
  getBlackboardImageDataUrl,
  summarizeBlackboardPhotoWithAi,
} from '../studyAiHelpers';

interface BlackboardGalleryViewProps {
  data: CalendarWorkspaceData;
  onUpdateData: (updater: (prev: CalendarWorkspaceData) => CalendarWorkspaceData) => void;
  onNotify?: (msg: string) => void;
}

async function buildPhotoThumbnail(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 640;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('no-ctx');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const out = canvas.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(url);
        resolve(out);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export function BlackboardGalleryView({
  data,
  onUpdateData,
  onNotify,
}: BlackboardGalleryViewProps) {
  const { ready: aiReady } = useAiConfig();
  const photos = data.blackboardPhotos || [];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [uploadSubject, setUploadSubject] = useState('');
  const [uploading, setUploading] = useState(false);
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [fullImageUrl, setFullImageUrl] = useState<string | null>(null);
  const [showSummaryPanel, setShowSummaryPanel] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<{ message: string; hint?: string } | null>(null);
  const [showAiBanner, setShowAiBanner] = useState(false);
  const activePhotoIdRef = useRef<string | null>(null);
  activePhotoIdRef.current = activePhotoId;

  const subjects = useMemo(() => {
    const s = new Set<string>();
    for (const p of photos) if (p.subject.trim()) s.add(p.subject.trim());
    for (const t of data.timetable) if (t.subject.trim()) s.add(t.subject.trim());
    for (const pr of data.professors) if (pr.subject.trim()) s.add(pr.subject.trim());
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [data.professors, data.timetable, photos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...photos]
      .filter((p) => {
        if (subjectFilter && p.subject !== subjectFilter) return false;
        if (q) {
          const hay = `${p.subject} ${p.caption || ''} ${p.notes || ''} ${p.date}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [photos, query, subjectFilter]);

  const activePhoto = useMemo(
    () => photos.find((p) => p.id === activePhotoId) || null,
    [activePhotoId, photos]
  );

  useEffect(() => {
    let revoked: string | null = null;
    let cancelled = false;
    if (!activePhoto) {
      setFullImageUrl(null);
      return;
    }
    setFullImageUrl(activePhoto.thumbDataUrl || null);
    if (!activePhoto.blobId) return;
    getBlob(activePhoto.blobId)
      .then((blob) => {
        if (cancelled || !blob) return;
        const url = URL.createObjectURL(blob);
        revoked = url;
        setFullImageUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [activePhoto]);

  useEffect(() => {
    setAiError(null);
    setShowAiBanner(false);
    setAiLoading(false);
  }, [activePhotoId]);

  useEffect(() => {
    if (aiReady) setShowAiBanner(false);
  }, [aiReady]);

  useEffect(() => {
    if (!activePhotoId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePhotoId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePhotoId]);

  const handleSummarizeBlackboard = async (photo: BlackboardPhoto) => {
    if (!aiReady) {
      setShowAiBanner(true);
      setAiError(null);
      return;
    }
    setShowAiBanner(false);
    setAiError(null);
    setAiLoading(true);
    setShowSummaryPanel(true);
    const targetId = photo.id;
    try {
      const imageDataUrl = await getBlackboardImageDataUrl(photo);
      const res = await summarizeBlackboardPhotoWithAi(photo, imageDataUrl);
      if (activePhotoIdRef.current !== targetId) return;
      if (!res.ok || !res.summary) {
        setAiError({
          message: res.error || 'Não foi possível gerar o resumo da lousa.',
          hint: res.hint,
        });
        return;
      }
      updatePhoto(targetId, { notes: res.summary });
      onNotify?.('Resumo da lousa gerado com IA!');
    } finally {
      if (activePhotoIdRef.current === targetId) {
        setAiLoading(false);
      }
    }
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    const now = new Date();
    const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
    const added: BlackboardPhoto[] = [];

    try {
      for (const file of Array.from(fileList)) {
        if (!file.type.startsWith('image/')) continue;
        const id = generateId('lousa');
        const blobId = `lousa_${id}`;
        await saveBlob(blobId, file, { name: file.name, type: file.type || 'image/jpeg' });
        let thumbDataUrl: string | undefined;
        try {
          thumbDataUrl = await buildPhotoThumbnail(file);
        } catch {
          thumbDataUrl = undefined;
        }
        added.push({
          id,
          subject: uploadSubject.trim() || subjectFilter || 'Geral',
          date: todayIso,
          caption: file.name.replace(/\.[^.]+$/, ''),
          blobId,
          thumbDataUrl,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        });
      }
      if (added.length > 0) {
        onUpdateData((prev) => ({
          ...prev,
          blackboardPhotos: [...added, ...(prev.blackboardPhotos || [])],
        }));
        onNotify?.(
          added.length === 1
            ? 'Foto da lousa adicionada!'
            : `${added.length} fotos da lousa adicionadas!`
        );
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const updatePhoto = (id: string, patch: Partial<BlackboardPhoto>) => {
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => ({
      ...prev,
      blackboardPhotos: (prev.blackboardPhotos || []).map((p) =>
        p.id === id ? { ...p, ...patch, updatedAt: nowIso } : p
      ),
    }));
  };

  const removePhoto = (photo: BlackboardPhoto) => {
    if (photo.blobId) deleteBlob(photo.blobId).catch(() => {});
    onUpdateData((prev) => ({
      ...prev,
      blackboardPhotos: (prev.blackboardPhotos || []).filter((p) => p.id !== photo.id),
    }));
    if (activePhotoId === photo.id) setActivePhotoId(null);
  };

  return (
    <div className="h-full flex flex-col bg-transparent">
      <div className="px-3 sm:px-4 py-2 sm:py-2.5 min-h-11 sm:min-h-12 border-b border-[var(--cg-border)] flex flex-wrap items-center gap-2.5 bg-[var(--cg-surface)]">
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar foto da lousa..."
            aria-label="Buscar foto da lousa"
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
          />
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          aria-label="Filtrar por matéria"
          className="px-2.5 py-1.5 text-xs rounded-md bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none"
        >
          <option value="">Todas as matérias</option>
          {subjects.map((sub) => (
            <option key={sub} value={sub}>
              {sub}
            </option>
          ))}
        </select>

        <div className="ml-auto flex items-center gap-2">
          <input
            type="text"
            list="lousa-subjects-list-photos"
            value={uploadSubject}
            onChange={(e) => setUploadSubject(e.target.value)}
            placeholder="Matéria (opcional)"
            aria-label="Matéria para nova foto"
            className="w-36 px-2.5 py-1.5 text-xs rounded-md bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
          />
          <datalist id="lousa-subjects-list-photos">
            {subjects.map((sub) => (
              <option key={sub} value={sub} />
            ))}
          </datalist>

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[var(--cg-accent)] text-white hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Salvando...' : 'Adicionar foto'}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        {filtered.length === 0 ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center max-w-sm mx-auto">
            <Camera className="w-9 h-9 text-[var(--cg-ink-muted)] opacity-55 mb-3" />
            <p className="text-sm font-medium text-[var(--cg-ink)]">Nenhuma foto de lousa</p>
            <p className="text-xs text-[var(--cg-ink-muted)] mt-1">
              Organize fotos das lousas e quadros por matéria e data de aula.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-[var(--cg-accent)] text-white hover:opacity-90 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Enviar primeira foto</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {filtered.map((photo) => (
              <div
                key={photo.id}
                className="group rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-hidden flex flex-col hover:border-[var(--cg-border-strong)] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setActivePhotoId(photo.id)}
                  className="aspect-[4/3] w-full bg-[#090C10] overflow-hidden relative cursor-pointer"
                >
                  {photo.thumbDataUrl ? (
                    <img
                      src={photo.thumbDataUrl}
                      alt={photo.caption || photo.subject}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[var(--cg-ink-muted)]">
                      <Camera className="w-6 h-6 opacity-40" />
                    </div>
                  )}
                </button>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-medium text-[var(--cg-ink)] truncate">
                        {photo.subject || 'Geral'}
                      </span>
                      {photo.notes?.trim() && (
                        <AccessibleTooltip content="Possui resumo salvo" side="top">
                          <span
                            tabIndex={0}
                            aria-label="Possui resumo salvo"
                            className="inline-flex items-center text-[var(--cg-accent-text)] shrink-0"
                          >
                            <FileText className="w-3 h-3" />
                          </span>
                        </AccessibleTooltip>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--cg-ink-muted)] truncate">
                      {formatDateShortPt(photo.date)}
                      {photo.caption ? ` · ${photo.caption}` : ''}
                    </div>
                  </div>
                  <AccessibleTooltip content="Excluir foto" side="top">
                    <button
                      type="button"
                      onClick={() => removePhoto(photo)}
                      aria-label="Excluir foto"
                      className="p-1 rounded text-[var(--cg-ink-muted)] hover:text-rose-400 opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {activePhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActivePhotoId(null)}
        >
          <div
            className="w-full max-w-5xl rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--cg-border)] flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={activePhoto.subject}
                onChange={(e) => updatePhoto(activePhoto.id, { subject: e.target.value })}
                placeholder="Matéria"
                aria-label="Matéria da foto"
                className="px-2 py-1 text-xs font-medium rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] w-32 sm:w-36"
              />
              <input
                type="date"
                value={activePhoto.date}
                onChange={(e) => updatePhoto(activePhoto.id, { date: e.target.value })}
                aria-label="Data da foto"
                className="px-2 py-1 text-xs rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              />
              <input
                type="text"
                value={activePhoto.caption || ''}
                onChange={(e) => updatePhoto(activePhoto.id, { caption: e.target.value })}
                placeholder="Legenda ou tópico da aula..."
                aria-label="Legenda da foto"
                className="flex-1 min-w-[150px] px-2 py-1 text-xs rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              />
              <AccessibleTooltip content="Gerar resumo estruturado da lousa com IA" side="bottom">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleSummarizeBlackboard(activePhoto)}
                  aria-label="Resumir lousa com IA"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[var(--cg-accent-soft)] border border-[var(--cg-accent)]/40 text-[var(--cg-accent-text)] hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer shrink-0"
                >
                  {aiLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{aiLoading ? 'Resumindo...' : 'Resumir com IA'}</span>
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip
                content={showSummaryPanel ? 'Ocultar painel de resumo' : 'Mostrar painel de resumo'}
                side="bottom"
              >
                <button
                  type="button"
                  onClick={() => setShowSummaryPanel((v) => !v)}
                  aria-label={showSummaryPanel ? 'Ocultar painel de resumo' : 'Mostrar painel de resumo'}
                  aria-pressed={showSummaryPanel}
                  className={`p-1.5 rounded cursor-pointer transition-colors ${
                    showSummaryPanel
                      ? 'bg-white/10 text-[var(--cg-ink)]'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Excluir foto" side="bottom">
                <button
                  type="button"
                  onClick={() => removePhoto(activePhoto)}
                  aria-label="Excluir foto"
                  className="p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Fechar" side="bottom">
                <button
                  type="button"
                  onClick={() => setActivePhotoId(null)}
                  aria-label="Fechar"
                  className="p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </AccessibleTooltip>
            </div>

            {showAiBanner && !aiReady && (
              <div className="px-4 py-2 border-b border-[var(--cg-border)] bg-[var(--cg-bg)]">
                <AiOptionalBanner
                  compact
                  message="Ative a IA opcional para ler a imagem da lousa e gerar um resumo estruturado."
                />
              </div>
            )}

            {aiError && (
              <div className="px-4 py-2 border-b border-rose-500/25 bg-rose-500/10 text-xs text-rose-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span>{aiError.message}</span>
                  {aiError.hint && (
                    <span className="text-rose-200/75 ml-1.5">({aiError.hint})</span>
                  )}
                </div>
                <AccessibleTooltip content="Fechar aviso" side="left">
                  <button
                    type="button"
                    onClick={() => setAiError(null)}
                    aria-label="Fechar aviso de erro"
                    className="p-0.5 rounded hover:bg-white/10 shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            )}

            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              <div className="flex-1 min-h-[220px] overflow-auto bg-[#07090D] flex items-center justify-center p-4">
                {fullImageUrl ? (
                  <img
                    src={fullImageUrl}
                    alt={activePhoto.caption || activePhoto.subject}
                    className="max-h-[68vh] max-w-full object-contain rounded"
                  />
                ) : (
                  <Camera className="w-10 h-10 text-[var(--cg-ink-muted)] opacity-40" />
                )}
              </div>

              {showSummaryPanel && (
                <div className="w-full lg:w-80 xl:w-96 border-t lg:border-t-0 lg:border-l border-[var(--cg-border)] bg-[var(--cg-surface)] flex flex-col shrink-0">
                  <div className="px-3.5 py-2.5 border-b border-[var(--cg-border)] flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--cg-ink)]">
                      Resumo da lousa
                    </span>
                    {activePhoto.notes?.trim() && (
                      <button
                        type="button"
                        onClick={() => updatePhoto(activePhoto.id, { notes: '' })}
                        className="text-[11px] text-[var(--cg-ink-muted)] hover:text-rose-300 transition-colors cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                  <textarea
                    value={activePhoto.notes || ''}
                    onChange={(e) => updatePhoto(activePhoto.id, { notes: e.target.value })}
                    placeholder="Clique em 'Resumir com IA' para extrair e estruturar os pontos da lousa, ou escreva suas próprias anotações aqui..."
                    aria-label="Resumo editável da lousa"
                    className="flex-1 min-h-[150px] lg:min-h-0 w-full p-3.5 bg-transparent text-xs text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)]/55 leading-relaxed resize-none focus:outline-none odira-scroll"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
