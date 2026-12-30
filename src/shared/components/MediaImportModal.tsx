import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Pin,
  Upload,
  X,
} from 'lucide-react';
import { blobToDataUrl, isSafeHttpsUrl } from '../utils/formatters';
import {
  isBlockedLocalFileUrl,
  LOCAL_FILE_URL_WARNING,
  sanitizeAssetUrl,
} from '../../services/storageService';
import { AccessibleTooltip } from '../ui';

export interface ImportedMediaResult {
  name: string;
  mimeType: string;
  blob?: Blob;
  dataUrl: string;
  source: 'upload' | 'pinterest' | 'google_photos' | 'url';
  sourceUrl?: string;
  albumName?: string;
}

interface MediaImportModalProps {
  open: boolean;
  onClose: () => void;
  multiple?: boolean;
  includeVideos?: boolean;
  initialTab?: 'pinterest' | 'google_photos' | 'upload';
  title?: string;
  onImport: (items: ImportedMediaResult[]) => void | Promise<void>;
}

const CLIPBOARD_FALLBACK_FN =
  "const cp=(out,msg)=>navigator.clipboard.writeText(out).then(()=>alert(msg)).catch(()=>{if(typeof copy==='function'){copy(out);alert(msg);return;}const d=document.createElement('div');d.style.cssText='position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;padding:16px;font-family:sans-serif';const b=document.createElement('div');b.style.cssText='background:#18181b;color:#fff;padding:16px;border-radius:12px;max-width:480px;width:100%;border:1px solid #3f3f46';const p=document.createElement('p');p.textContent=msg+' Clique em Copiar abaixo:';p.style.margin='0 0 8px';const ta=document.createElement('textarea');ta.value=out;ta.rows=6;ta.style.cssText='width:100%;background:#09090b;color:#e4e4e7;border:1px solid #3f3f46;border-radius:8px;padding:8px;font-size:11px';const row=document.createElement('div');row.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:10px';const btn=document.createElement('button');btn.textContent='Copiar';btn.style.cssText='background:#e60023;color:#fff;border:0;border-radius:8px;padding:8px 14px;cursor:pointer;font-weight:600';btn.onclick=()=>{ta.select();navigator.clipboard.writeText(out).then(()=>{btn.textContent='Copiado!';setTimeout(()=>d.remove(),700);});};const cls=document.createElement('button');cls.textContent='Fechar';cls.style.cssText='background:#27272a;color:#fff;border:0;border-radius:8px;padding:8px 12px;cursor:pointer';cls.onclick=()=>d.remove();row.append(cls,btn);b.append(p,ta,row);d.append(b);document.body.append(d);ta.select();});";

const PINTEREST_BOOKMARKLET =
  `javascript:(async()=>{${CLIPBOARD_FALLBACK_FN}const t=(document.querySelector('h1,[data-test-id="board-name"]')?.textContent||document.title.replace(/\\s*\\|\\s*Pinterest.*$/i,'')||'Pasta Pinterest').trim();const seen=new Set();const norm=s=>s.replace(/\\/\\d+x\\//,'/736x/');const grab=()=>{document.querySelectorAll('img').forEach(img=>{const cand=[img.currentSrc,img.src,...(img.srcset||'').split(',').map(x=>x.trim().split(' ')[0])].filter(Boolean);for(const s of cand){if(s.includes('pinimg.com')&&!s.includes('/75x75')&&!s.includes('/30x30')&&!s.includes('/45x45')&&!s.includes('/60x60')){seen.add(norm(s));break;}}});};let stop=false;const hud=document.createElement('div');hud.style.cssText='position:fixed;bottom:16px;right:16px;z-index:999999;background:#18181b;color:#fff;padding:10px 14px;border-radius:12px;border:1px solid #3f3f46;font:600 12px/1.4 sans-serif;display:flex;align-items:center;gap:10px;box-shadow:0 12px 32px rgba(0,0,0,.45)';const lbl=document.createElement('span');const sbtn=document.createElement('button');sbtn.textContent='Parar e copiar';sbtn.style.cssText='background:#e60023;color:#fff;border:0;border-radius:8px;padding:5px 10px;cursor:pointer;font:600 11px sans-serif';sbtn.onclick=()=>{stop=true;};hud.append(lbl,sbtn);document.body.append(hud);const wait=ms=>new Promise(r=>setTimeout(r,ms));let idle=0,prevY=-1,prevN=0;for(let i=0;i<150&&!stop;i++){grab();lbl.textContent='Coletando pins: '+seen.size+'...';const curY=window.scrollY;if(seen.size===prevN&&Math.abs(curY-prevY)<4){idle++;if(idle>=5)break;}else{idle=0;}prevY=curY;prevN=seen.size;window.scrollBy(0,Math.max(550,Math.floor(window.innerHeight*0.8)));await wait(500);}grab();hud.remove();const u=[...seen];const out='PASTA:'+t+'\\n'+u.join('\\n');cp(out,u.length+' pins da pasta "'+t+'"!');})();`;

const GOOGLE_PHOTOS_ALBUM_BOOKMARKLET =
  `javascript:(()=>{${CLIPBOARD_FALLBACK_FN}const t=(document.querySelector('h1,[role=heading]')?.textContent||'Album Google Photos').trim();const urls=[...new Set([...document.querySelectorAll('img')].map(i=>i.src).filter(s=>s.includes('googleusercontent.com')&&!s.includes('=s32')&&!s.includes('=s48')&&!s.includes('=s64')&&!s.includes('=w36')).map(s=>s.replace(/=[^=?]+$/,'=w1600-h1600-no')))];const out='ALBUM:'+t+'\\n'+urls.join('\\n');cp(out,urls.length+' foto(s) do álbum \"'+t+'\"!');})();`;

export function extractSafeImageUrls(rawText: string): string[] {
  const matches = rawText.match(/https:\/\/[^\s"'<>()]+/gi) || [];
  const unique = new Set<string>();
  for (const raw of matches) {
    const cleaned = sanitizeAssetUrl(raw.replace(/[.,;]+$/, ''));
    if (!cleaned || !isSafeHttpsUrl(cleaned)) continue;
    unique.add(cleaned);
  }
  return Array.from(unique);
}

export function extractGooglePhotosUrls(rawText: string): { albumName: string; urls: string[] } {
  let albumName = '';
  const albumMatch = rawText.match(/^ALBUM:\s*(.+)$/im);
  if (albumMatch) {
    albumName = albumMatch[1].trim();
  }
  const all = extractSafeImageUrls(rawText);
  const direct = all
    .filter((u) => !/photos\.app\.goo\.gl|photos\.google\.com\/(?:share|album|u\/\d+\/album)/i.test(u))
    .map((u) => {
      if (u.includes('googleusercontent.com')) {
        return u.includes('=') ? u.replace(/=[^=?]+$/, '=w1600-h1600-no') : `${u}=w1600-h1600-no`;
      }
      return u;
    });
  return { albumName, urls: Array.from(new Set(direct)) };
}

export function MediaImportModal({
  open,
  onClose,
  multiple = false,
  includeVideos = false,
  initialTab = 'pinterest',
  title = 'Importar mídia (Pinterest / Google Photos / Arquivo)',
  onImport,
}: MediaImportModalProps) {
  const [tab, setTab] = useState<'pinterest' | 'google_photos' | 'upload'>(initialTab);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [pinInput, setPinInput] = useState('');
  const [pinFolderName, setPinFolderName] = useState('');
  const [fetchingBoard, setFetchingBoard] = useState(false);
  const [fetchProgressText, setFetchProgressText] = useState<string | null>(null);
  const [photosInput, setPhotosInput] = useState('');
  const [albumNameInput, setAlbumNameInput] = useState('');
  const [parsedUrls, setParsedUrls] = useState<string[]>([]);
  const [selectedUrls, setSelectedUrls] = useState<Set<string>>(new Set());
  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);
  const [copiedPhotosCollector, setCopiedPhotosCollector] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const photosFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, importing, onClose]);

  if (!open) return null;

  const isPinterestPageUrl = (u: string): boolean =>
    /(?:pinterest\.[a-z.]+|pin\.it)\//i.test(u) && !/pinimg\.com/i.test(u);

  const fetchFullPinterestBoard = async (boardUrl: string) => {
    setFetchingBoard(true);
    setFetchProgressText('Conectando ao Pinterest...');
    setError(null);
    const collected: string[] = [];
    const seen = new Set<string>();
    let detectedBoardName = '';
    let cursor: unknown = undefined;
    let totalExpected: number | undefined;
    const MAX_PINS = 2500;

    try {
      for (let page = 0; page < 30; page++) {
        const res = await fetch('/api/pinterest-board', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(page === 0 ? { url: boardUrl } : { cursor }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          boardName?: string;
          totalPinCount?: number;
          pins?: Array<{ imageUrl: string }>;
          hasMore?: boolean;
          nextCursor?: unknown;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          throw new Error(
            data.error ||
              'Não foi possível ler esta pasta do Pinterest. Se ela for privada, use o coletor de pasta abaixo.'
          );
        }
        if (data.boardName && !detectedBoardName) {
          detectedBoardName = data.boardName;
        }
        if (typeof data.totalPinCount === 'number' && !totalExpected) {
          totalExpected = data.totalPinCount;
        }
        for (const p of data.pins || []) {
          if (p.imageUrl && !seen.has(p.imageUrl)) {
            seen.add(p.imageUrl);
            collected.push(p.imageUrl);
          }
        }
        setFetchProgressText(
          totalExpected
            ? `Carregados ${collected.length} de ~${totalExpected} pins...`
            : `Carregados ${collected.length} pins...`
        );
        if (!data.hasMore || !data.nextCursor || collected.length >= MAX_PINS) {
          break;
        }
        cursor = data.nextCursor;
      }

      if (collected.length === 0) {
        setError('Nenhum pin encontrado nesta pasta do Pinterest.');
        setParsedUrls([]);
        setSelectedUrls(new Set());
        return;
      }

      if (detectedBoardName) {
        setPinFolderName((prev) => prev.trim() || detectedBoardName);
      }
      setParsedUrls(collected);
      setSelectedUrls(new Set(multiple ? collected : collected.slice(0, 1)));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível buscar a pasta do Pinterest.'
      );
      setParsedUrls([]);
      setSelectedUrls(new Set());
    } finally {
      setFetchingBoard(false);
      setFetchProgressText(null);
    }
  };

  const handleParsePins = async (overrideInput?: string) => {
    const raw = overrideInput ?? pinInput;
    const pastaMatch = raw.match(/^PASTA:\s*(.+)$/im);
    if (pastaMatch && !pinFolderName.trim()) {
      setPinFolderName(pastaMatch[1].trim());
    }
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.some((line) => isBlockedLocalFileUrl(line))) {
      setError(LOCAL_FILE_URL_WARNING);
      setParsedUrls([]);
      setSelectedUrls(new Set());
      return;
    }
    const urls = extractSafeImageUrls(raw);
    const pinBoardUrls = urls.filter(isPinterestPageUrl);
    const directUrls = urls.filter((u) => !pinBoardUrls.includes(u));
    const upgraded = directUrls.map((u) =>
      u.includes('pinimg.com') ? u.replace(/\/\d+x\//, '/736x/') : u
    );
    if (upgraded.length === 0 && pinBoardUrls.length > 0) {
      await fetchFullPinterestBoard(pinBoardUrls[0]);
      return;
    }
    if (upgraded.length === 0) {
      setError('Nenhuma URL HTTPS de pasta ou imagem do Pinterest encontrada.');
      setParsedUrls([]);
      setSelectedUrls(new Set());
      return;
    }
    setError(null);
    setParsedUrls(upgraded);
    setSelectedUrls(new Set(multiple ? upgraded : upgraded.slice(0, 1)));
  };

  const handleParseGooglePhotos = async () => {
    const raw = photosInput.trim();
    if (!raw) return;
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.some((line) => isBlockedLocalFileUrl(line))) {
      setError(LOCAL_FILE_URL_WARNING);
      setParsedUrls([]);
      setSelectedUrls(new Set());
      return;
    }

    const { albumName, urls } = extractGooglePhotosUrls(raw);
    if (albumName && !albumNameInput.trim()) {
      setAlbumNameInput(albumName);
    }

    const shareUrls = extractSafeImageUrls(raw).filter((u) =>
      /photos\.app\.goo\.gl|photos\.google\.com\/(?:share|album|u\/\d+\/album)/i.test(u)
    );

    if (urls.length === 0 && shareUrls.length > 0) {
      setError(
        'Links de álbum do Google Photos restringem leitura direta por CORS no navegador. Abra o álbum no Google Photos, execute o Coletor de Álbum (1 clique) abaixo para copiar todas as fotos e cole o resultado aqui — ou envie o arquivo baixado do álbum.'
      );
      setParsedUrls([]);
      setSelectedUrls(new Set());
      return;
    }

    if (urls.length === 0) {
      setError('Nenhuma URL de foto do Google Photos encontrada. Cole os links diretos ou use o coletor de álbum.');
      setParsedUrls([]);
      setSelectedUrls(new Set());
      return;
    }

    setError(null);
    setParsedUrls(urls);
    setSelectedUrls(new Set(multiple ? urls : urls.slice(0, 1)));
  };

  const toggleUrlSelect = (url: string) => {
    setSelectedUrls((prev) => {
      const next = new Set(multiple ? prev : []);
      if (prev.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  };

  const handleImportUrlSelected = async (sourceMode: 'pinterest' | 'google_photos') => {
    const list = parsedUrls.filter((u) => selectedUrls.has(u));
    if (list.length === 0) return;
    setImporting(true);
    setError(null);
    const resolvedAlbum =
      sourceMode === 'google_photos'
        ? albumNameInput.trim() || undefined
        : pinFolderName.trim() || undefined;
    try {
      const results: Array<ImportedMediaResult | null> = new Array(list.length).fill(null);
      let cursorIdx = 0;
      const CONCURRENCY = 4;

      const worker = async () => {
        while (cursorIdx < list.length) {
          const i = cursorIdx++;
          const url = list[i];
          const fallbackName =
            sourceMode === 'google_photos'
              ? `${resolvedAlbum ? `${resolvedAlbum}-` : 'foto-'}${i + 1}.jpg`
              : `pin-${i + 1}.jpg`;
          const rawTail = decodeURIComponent(url.split('/').pop()?.split('?')[0] || '');
          const guessedName =
            rawTail && /\.(jpe?g|png|webp|gif|svg)$/i.test(rawTail) ? rawTail : fallbackName;
          let blob: Blob | undefined;
          let dataUrl = url;
          let mimeType = 'image/jpeg';
          try {
            const res = await fetch(url, { mode: 'cors' });
            if (res.ok) {
              blob = await res.blob();
              mimeType = blob.type || mimeType;
              dataUrl = await blobToDataUrl(blob);
            }
          } catch {
            // Try server-side proxy for i.pinimg.com when browser CORS blocks direct fetch
            if (url.includes('pinimg.com')) {
              try {
                const proxyRes = await fetch(
                  `/api/pinterest-board?proxyImage=${encodeURIComponent(url)}`
                );
                if (proxyRes.ok) {
                  blob = await proxyRes.blob();
                  mimeType = blob.type || mimeType;
                  dataUrl = await blobToDataUrl(blob);
                }
              } catch {
                // Keep direct HTTPS URL fallback
              }
            }
          }
          results[i] = {
            name: guessedName,
            mimeType,
            blob,
            dataUrl,
            source:
              sourceMode === 'google_photos'
                ? 'google_photos'
                : url.includes('pinimg.com')
                  ? 'pinterest'
                  : 'url',
            sourceUrl: url,
            albumName: resolvedAlbum,
          };
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, list.length) }, () => worker())
      );

      await onImport(results.filter((r): r is ImportedMediaResult => Boolean(r)));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao importar imagens.');
    } finally {
      setImporting(false);
    }
  };

  const handleUploadLocalFiles = async (files: FileList | null, albumName?: string) => {
    if (!files || files.length === 0) return;
    setImporting(true);
    setError(null);
    try {
      const results: ImportedMediaResult[] = [];
      const arr = Array.from(files).slice(0, multiple ? 60 : 1);
      for (const file of arr) {
        const dataUrl = await blobToDataUrl(file);
        results.push({
          name: file.name,
          mimeType: file.type || 'image/png',
          blob: file,
          dataUrl,
          source: albumName ? 'google_photos' : 'upload',
          albumName: albumName || undefined,
        });
      }
      await onImport(results);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao ler arquivo local.');
    } finally {
      setImporting(false);
    }
  };

  const copyBookmarklet = async (kind: 'pinterest' | 'google_photos') => {
    try {
      await navigator.clipboard.writeText(
        kind === 'pinterest' ? PINTEREST_BOOKMARKLET : GOOGLE_PHOTOS_ALBUM_BOOKMARKLET
      );
      if (kind === 'pinterest') {
        setCopiedBookmarklet(true);
        setTimeout(() => setCopiedBookmarklet(false), 2000);
      } else {
        setCopiedPhotosCollector(true);
        setTimeout(() => setCopiedPhotosCollector(false), 2000);
      }
    } catch {
      setError('Não foi possível copiar automaticamente.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--cg-border)]">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-[var(--cg-accent-text)]" />
            <h3 className="text-sm font-semibold text-[var(--cg-ink)]">{title}</h3>
          </div>
          <div className="flex items-center gap-1 bg-[var(--cg-surface-soft)] p-0.5 rounded-lg border border-[var(--cg-border)]">
            <button
              type="button"
              onClick={() => {
                setTab('pinterest');
                setError(null);
                setParsedUrls([]);
                setSelectedUrls(new Set());
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                tab === 'pinterest'
                  ? 'bg-[#e60023] text-white'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
              Pinterest / URLs
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('google_photos');
                setError(null);
                setParsedUrls([]);
                setSelectedUrls(new Set());
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                tab === 'google_photos'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Google Photos
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('upload');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                tab === 'upload'
                  ? 'bg-[var(--cg-accent)] text-white'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Arquivo
            </button>
          </div>
          <AccessibleTooltip content="Fechar modal (Esc)" side="bottom">
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {error && (
            <div className="px-3 py-2 rounded-xl bg-[#3A181B] border border-[#6B272D] text-xs text-[#FECACA]">
              {error}
            </div>
          )}

          {tab === 'pinterest' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-xs">
                <a
                  href="https://www.pinterest.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[var(--cg-ink)] hover:text-[#ff4d67]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir Pinterest
                </a>
                <AccessibleTooltip content="Copia um script coletor para extrair todos os pins de uma pasta do Pinterest em 1 clique">
                  <button
                    type="button"
                    onClick={() => void copyBookmarklet('pinterest')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                  >
                    {copiedBookmarklet ? (
                      <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedBookmarklet ? 'Coletor copiado' : 'Copiar coletor de pasta'}
                  </button>
                </AccessibleTooltip>
              </div>

              <div className="flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-[#ff4d67] shrink-0" />
                <input
                  type="text"
                  value={pinFolderName}
                  onChange={(e) => setPinFolderName(e.target.value)}
                  placeholder="Nome da pasta na Galeria (preenchido automaticamente com o nome da pasta)"
                  aria-label="Nome da pasta do Pinterest na Galeria"
                  className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[#e60023]"
                />
              </div>

              <textarea
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData?.getData('text') || '';
                  if (pasted && isPinterestPageUrl(pasted) && !pasted.includes('\n')) {
                    setTimeout(() => void handleParsePins(pasted), 0);
                  }
                }}
                rows={3}
                placeholder="Cole o link da pasta do Pinterest (https://www.pinterest.com/usuario/pasta/) ou URLs diretas..."
                className="w-full p-3 text-xs font-mono rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] resize-none"
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleParsePins()}
                    disabled={!pinInput.trim() || fetchingBoard}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-xs font-medium text-[var(--cg-ink)] hover:border-[#e60023] disabled:opacity-40 cursor-pointer"
                  >
                    {fetchingBoard && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#e60023]" />}
                    {fetchingBoard ? 'Buscando pasta...' : 'Buscar pasta / pins'}
                  </button>
                  {fetchProgressText && (
                    <span className="text-[11px] text-[var(--cg-ink-muted)] tabular-nums">
                      {fetchProgressText}
                    </span>
                  )}
                </div>
                {parsedUrls.length > 0 && multiple && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedUrls(
                        selectedUrls.size === parsedUrls.length ? new Set() : new Set(parsedUrls)
                      )
                    }
                    className="text-xs text-[var(--cg-accent-text)] hover:underline cursor-pointer"
                  >
                    {selectedUrls.size === parsedUrls.length ? 'Desmarcar tudo' : 'Selecionar tudo'}
                  </button>
                )}
              </div>

              {parsedUrls.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                  {parsedUrls.map((url) => {
                    const active = selectedUrls.has(url);
                    return (
                      <button
                        key={url}
                        type="button"
                        onClick={() => toggleUrlSelect(url)}
                        className={`relative aspect-square rounded-xl overflow-hidden border bg-[var(--cg-surface-soft)] cursor-pointer ${
                          active
                            ? 'border-[#e60023] ring-2 ring-[#e60023]/40'
                            : 'border-[var(--cg-border)]'
                        }`}
                      >
                        <img
                          src={url}
                          alt="Pin"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {active && (
                          <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#e60023] text-white flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'google_photos' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-xs">
                <a
                  href="https://photos.google.com/albums"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[var(--cg-ink)] hover:text-[#60A5FA]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir Google Photos (Álbuns)
                </a>
                <div className="flex items-center gap-1.5">
                  <AccessibleTooltip content="Copia coletor para extrair todas as fotos e o nome de um álbum aberto no Google Photos">
                    <button
                      type="button"
                      onClick={() => void copyBookmarklet('google_photos')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                    >
                      {copiedPhotosCollector ? (
                        <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedPhotosCollector ? 'Coletor copiado' : 'Coletor de Álbum'}
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content="Enviar fotos baixadas de um álbum do Google Photos direto para uma nova pasta">
                    <button
                      type="button"
                      onClick={() => photosFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#2563EB]/20 border border-[#2563EB]/40 text-[#93C5FD] hover:bg-[#2563EB]/30 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Subir fotos do álbum
                    </button>
                  </AccessibleTooltip>
                  <input
                    ref={photosFileRef}
                    type="file"
                    multiple
                    accept={includeVideos ? 'image/*,video/*' : 'image/*'}
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadLocalFiles(
                        e.target.files,
                        albumNameInput.trim() || 'Álbum Google Photos'
                      );
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-[#60A5FA] shrink-0" />
                <input
                  type="text"
                  value={albumNameInput}
                  onChange={(e) => setAlbumNameInput(e.target.value)}
                  placeholder="Nome do álbum / pasta a criar automaticamente (opcional)"
                  aria-label="Nome do álbum do Google Photos"
                  className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <textarea
                value={photosInput}
                onChange={(e) => setPhotosInput(e.target.value)}
                rows={4}
                placeholder="Cole links diretos do Google Photos (https://lh3.googleusercontent.com/...) ou a saída do Coletor de Álbum..."
                className="w-full p-3 text-xs font-mono rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] resize-none"
              />

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleParseGooglePhotos()}
                  disabled={!photosInput.trim()}
                  className="px-3 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-xs font-medium text-[var(--cg-ink)] hover:border-[#2563EB] disabled:opacity-40 cursor-pointer"
                >
                  Pré-visualizar fotos
                </button>
                {parsedUrls.length > 0 && multiple && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedUrls(
                        selectedUrls.size === parsedUrls.length ? new Set() : new Set(parsedUrls)
                      )
                    }
                    className="text-xs text-[#60A5FA] hover:underline cursor-pointer"
                  >
                    {selectedUrls.size === parsedUrls.length ? 'Desmarcar tudo' : 'Selecionar tudo'}
                  </button>
                )}
              </div>

              {parsedUrls.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                  {parsedUrls.map((url) => {
                    const active = selectedUrls.has(url);
                    return (
                      <button
                        key={url}
                        type="button"
                        onClick={() => toggleUrlSelect(url)}
                        className={`relative aspect-square rounded-xl overflow-hidden border bg-[var(--cg-surface-soft)] cursor-pointer ${
                          active
                            ? 'border-[#2563EB] ring-2 ring-[#2563EB]/40'
                            : 'border-[var(--cg-border)]'
                        }`}
                      >
                        <img
                          src={url}
                          alt="Foto"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {active && (
                          <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'upload' && (
            <div className="py-10 border-2 border-dashed border-[var(--cg-border)] rounded-2xl text-center space-y-3 bg-[var(--cg-surface-soft)]/40">
              <Upload className="w-8 h-8 mx-auto text-[var(--cg-accent-text)]" />
              <div className="text-xs text-[var(--cg-ink)]">
                Envie imagens do seu dispositivo{includeVideos ? ' (ou vídeos)' : ''} ou cole diretamente com Ctrl+V na galeria.
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Escolher arquivo(s)</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                multiple={multiple}
                accept={includeVideos ? 'image/*,video/*' : 'image/*,.svg'}
                className="hidden"
                onChange={(e) => {
                  void handleUploadLocalFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-[var(--cg-border)] bg-[var(--cg-surface-soft)]/50">
          <span className="text-xs text-[var(--cg-ink-muted)] tabular-nums">
            {tab === 'pinterest'
              ? `${selectedUrls.size} pin(s) selecionado(s)`
              : tab === 'google_photos'
                ? `${selectedUrls.size} foto(s) selecionada(s)${albumNameInput.trim() ? ` · Pasta "${albumNameInput.trim()}"` : ''}`
                : 'Selecione um arquivo do dispositivo'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs rounded-lg border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
            >
              Cancelar
            </button>
            {(tab === 'pinterest' || tab === 'google_photos') && (
              <button
                type="button"
                disabled={importing || selectedUrls.size === 0}
                onClick={() => void handleImportUrlSelected(tab)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--cg-accent)] text-white hover:bg-[var(--cg-accent-hover)] disabled:opacity-45 cursor-pointer"
              >
                {importing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {tab === 'google_photos' && albumNameInput.trim() ? 'Importar Álbum' : 'Importar'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
