export function triggerBlobDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export type ImageExportFormat = 'webp' | 'png' | 'jpeg' | 'bmp';
export type DocumentFormat = 'md' | 'txt' | 'html' | 'json' | 'csv';
export type AudioExportFormat = 'wav' | 'webm';

/**
 * Resolves the effective display name shown in greetings and user badges:
 * prefers explicit customDisplayName, otherwise falls back to account displayName or email.
 */
export function resolveEffectiveDisplayName(
  customDisplayName?: string | null,
  accountDisplayName?: string | null,
  accountEmail?: string | null
): string {
  const custom = (customDisplayName || '').trim();
  if (custom) return custom;
  const acct = (accountDisplayName || '').trim();
  if (acct) return acct;
  const mail = (accountEmail || '').trim();
  if (mail) return mail;
  return 'Criador';
}

export function extractGreetingFirstName(rawName?: string | null): string {
  if (!rawName || !rawName.trim()) return 'Criador';
  const trimmed = rawName.trim();
  if (trimmed.includes('@') && !trimmed.includes(' ')) {
    const localPart = trimmed.split('@')[0];
    const token = localPart.split(/[._-]+/).find(Boolean) || localPart;
    return token.charAt(0).toUpperCase() + token.slice(1);
  }
  const firstWord = trimmed.split(/\s+/)[0];
  return firstWord || 'Criador';
}

export function replaceFileExtension(filename: string, ext: string): string {
  const cleanExt = ext.replace(/^\.+/, '').toLowerCase();
  const safeBase = (filename || 'arquivo').trim() || 'arquivo';
  const stripped = safeBase.replace(/\.[a-z0-9]{2,6}$/i, '');
  return `${stripped || 'arquivo'}.${cleanExt}`;
}

export function toWebpFilename(filename: string): string {
  return replaceFileExtension(filename, 'webp');
}

export function mimeToImageFormat(mime: string): ImageExportFormat {
  const lower = (mime || '').toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpeg';
  if (lower.includes('bmp')) return 'bmp';
  return 'webp';
}

export function hsvToHex(h: number, s: number, v: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const val = Math.max(0, Math.min(1, v));
  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) {
    r1 = c;
    g1 = x;
  } else if (hue < 120) {
    r1 = x;
    g1 = c;
  } else if (hue < 180) {
    g1 = c;
    b1 = x;
  } else if (hue < 240) {
    g1 = x;
    b1 = c;
  } else if (hue < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }
  const r = Math.round((r1 + m) * 255);
  const g = Math.round((g1 + m) * 255);
  const b = Math.round((b1 + m) * 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = (hex || '').replace('#', '').trim();
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return { h: 0, s: 0, v: 0.85 };
  }
  const num = parseInt(full, 16);
  const r = ((num >> 16) & 0xff) / 255;
  const g = ((num >> 8) & 0xff) / 255;
  const b = (num & 0xff) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h: Math.round(h), s, v: max };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripMarkdownToPlainText(md: string): string {
  return md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '• ')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .trim();
}

function stripHtmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function markdownToSimpleHtml(md: string, title: string): string {
  const lines = md.split(/\r?\n/);
  const htmlLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return '<p><br/></p>';
    if (trimmed.startsWith('### ')) return `<h3>${escapeHtml(trimmed.slice(4))}</h3>`;
    if (trimmed.startsWith('## ')) return `<h2>${escapeHtml(trimmed.slice(3))}</h2>`;
    if (trimmed.startsWith('# ')) return `<h1>${escapeHtml(trimmed.slice(2))}</h1>`;
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      return `<li>${escapeHtml(trimmed.slice(2))}</li>`;
    }
    return `<p>${escapeHtml(line)}</p>`;
  });
  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8" />',
    `<title>${escapeHtml(title || 'Documento')}</title>`,
    '<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:740px;margin:2.5rem auto;padding:0 1.25rem;line-height:1.65;color:#111827}</style>',
    '</head>',
    '<body>',
    ...htmlLines,
    '</body>',
    '</html>',
  ].join('\n');
}

export function convertDocumentText(
  input: string,
  sourceFormat: DocumentFormat,
  targetFormat: DocumentFormat,
  title = 'Documento'
): { text: string; mimeType: string; extension: string } {
  let normalizedMd = input || '';
  if (sourceFormat === 'html') {
    normalizedMd = stripHtmlToPlainText(input);
  } else if (sourceFormat === 'json') {
    try {
      const parsed = JSON.parse(input);
      if (typeof parsed === 'string') normalizedMd = parsed;
      else if (parsed && typeof parsed === 'object' && 'content' in parsed) {
        normalizedMd = String((parsed as { content: unknown }).content || '');
      } else {
        normalizedMd = JSON.stringify(parsed, null, 2);
      }
    } catch {
      normalizedMd = input;
    }
  } else if (sourceFormat === 'csv') {
    normalizedMd = input
      .split(/\r?\n/)
      .map((row) => row.split(',').map((c) => c.trim().replace(/^"|"$/g, '')).join(' · '))
      .join('\n');
  }

  switch (targetFormat) {
    case 'md': {
      const text = normalizedMd.startsWith('#') || !title ? normalizedMd : `# ${title}\n\n${normalizedMd}`;
      return { text, mimeType: 'text/markdown;charset=utf-8', extension: 'md' };
    }
    case 'txt': {
      const text = stripMarkdownToPlainText(normalizedMd);
      return { text, mimeType: 'text/plain;charset=utf-8', extension: 'txt' };
    }
    case 'html': {
      return {
        text: markdownToSimpleHtml(normalizedMd, title),
        mimeType: 'text/html;charset=utf-8',
        extension: 'html',
      };
    }
    case 'json': {
      const lines = stripMarkdownToPlainText(normalizedMd)
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const payload = {
        title,
        exportedAt: new Date().toISOString(),
        lines,
        content: normalizedMd,
      };
      return {
        text: JSON.stringify(payload, null, 2),
        mimeType: 'application/json;charset=utf-8',
        extension: 'json',
      };
    }
    case 'csv': {
      const rows = stripMarkdownToPlainText(normalizedMd)
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .map((line, idx) => {
          const escaped = `"${line.replace(/"/g, '""')}"`;
          return `${idx + 1},${escaped}`;
        });
      return {
        text: ['linha,conteudo', ...rows].join('\n'),
        mimeType: 'text/csv;charset=utf-8',
        extension: 'csv',
      };
    }
  }
}

export function imageDataToBmpBlob(imageData: ImageData): Blob {
  const { width, height, data } = imageData;
  const rowSize = width * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);

  // BITMAPFILEHEADER (14 bytes)
  view.setUint8(0, 0x42); // B
  view.setUint8(1, 0x4d); // M
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER (40 bytes)
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, -height, true); // top-down DIB
  view.setUint16(26, 1, true);
  view.setUint16(28, 32, true); // BGRA
  view.setUint32(30, 0, true);
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, 2835, true);
  view.setInt32(42, 2835, true);
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  let offset = 54;
  for (let i = 0; i < data.length; i += 4) {
    view.setUint8(offset++, data[i + 2]); // B
    view.setUint8(offset++, data[i + 1]); // G
    view.setUint8(offset++, data[i]); // R
    view.setUint8(offset++, data[i + 3]); // A
  }

  return new Blob([buffer], { type: 'image/bmp' });
}

export async function canvasToImageBlob(
  canvas: HTMLCanvasElement,
  format: ImageExportFormat,
  quality = 0.92
): Promise<Blob> {
  if (format === 'bmp') {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível');
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return imageDataToBmpBlob(imgData);
  }
  const mime =
    format === 'png'
      ? 'image/png'
      : format === 'jpeg'
        ? 'image/jpeg'
        : 'image/webp';
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Falha ao gerar ${mime}`));
      },
      mime,
      format === 'png' ? undefined : quality
    );
  });
}

export async function canvasToWebpBlob(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  return canvasToImageBlob(canvas, 'webp', quality);
}

async function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao carregar imagem para conversão'));
    img.src = src;
  });
}

export async function convertImageSource(
  source: Blob | HTMLCanvasElement | string,
  target: ImageExportFormat = 'webp',
  options?: { quality?: number; maxWidth?: number; maxHeight?: number; backgroundColor?: string }
): Promise<Blob> {
  const quality = options?.quality ?? 0.92;
  if (source instanceof HTMLCanvasElement) {
    if (!options?.maxWidth && !options?.maxHeight && !options?.backgroundColor) {
      return canvasToImageBlob(source, target, quality);
    }
  }

  let objectUrl: string | null = null;
  let canvas: HTMLCanvasElement;

  if (source instanceof HTMLCanvasElement) {
    canvas = source;
  } else {
    const src = source instanceof Blob ? (objectUrl = URL.createObjectURL(source)) : source;
    try {
      const img = await loadImageFromSrc(src);
      const naturalW = Math.max(1, img.naturalWidth || img.width || 512);
      const naturalH = Math.max(1, img.naturalHeight || img.height || 512);
      let w = naturalW;
      let h = naturalH;
      if (options?.maxWidth && w > options.maxWidth) {
        const scale = options.maxWidth / w;
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
      if (options?.maxHeight && h > options.maxHeight) {
        const scale = options.maxHeight / h;
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
      canvas = document.createElement('canvas');
      canvas.width = Math.max(1, w);
      canvas.height = Math.max(1, h);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D indisponível');
      if (target === 'jpeg' || options?.backgroundColor) {
        ctx.fillStyle = options?.backgroundColor || '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }

  if (source instanceof HTMLCanvasElement && (options?.maxWidth || options?.maxHeight || options?.backgroundColor)) {
    let w = source.width;
    let h = source.height;
    if (options?.maxWidth && w > options.maxWidth) {
      const scale = options.maxWidth / w;
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }
    if (options?.maxHeight && h > options.maxHeight) {
      const scale = options.maxHeight / h;
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }
    const resized = document.createElement('canvas');
    resized.width = Math.max(1, w);
    resized.height = Math.max(1, h);
    const ctx = resized.getContext('2d');
    if (ctx) {
      if (target === 'jpeg' || options?.backgroundColor) {
        ctx.fillStyle = options?.backgroundColor || '#ffffff';
        ctx.fillRect(0, 0, resized.width, resized.height);
      }
      ctx.drawImage(source, 0, 0, resized.width, resized.height);
      return canvasToImageBlob(resized, target, quality);
    }
  }

  return canvasToImageBlob(canvas, target, quality);
}

export async function blobToWebpBlob(blob: Blob, quality = 0.92): Promise<Blob> {
  if (blob.type === 'image/webp') return blob;
  return convertImageSource(blob, 'webp', { quality });
}

export async function svgElementToWebpBlob(
  svgEl: SVGSVGElement,
  width = 1024,
  height = 1024,
  quality = 0.92
): Promise<Blob> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('[data-sculpt-ui="true"]').forEach((node) => node.remove());
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  if (!clone.getAttribute('preserveAspectRatio')) {
    clone.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  }
  const xml = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível');
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await loadImageFromSrc(url);
    ctx.drawImage(img, 0, 0, width, height);
  } finally {
    URL.revokeObjectURL(url);
  }
  return canvasToWebpBlob(canvas, quality);
}

/**
 * Mandatory automatic WebP optimization for every downloaded image across O-DIRÃ.
 */
export async function downloadImageAsWebp(
  filename: string,
  source: Blob | HTMLCanvasElement | string,
  quality = 0.92
): Promise<void> {
  const webpBlob = await convertImageSource(source, 'webp', { quality });
  triggerBlobDownload(toWebpFilename(filename), webpBlob);
}

export function audioBufferToWavBlob(buffer: AudioBuffer, targetChannels?: 1 | 2): Blob {
  const numChannels = targetChannels ?? (buffer.numberOfChannels > 1 ? 2 : 1);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const dataSize = length * numChannels * 2;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;

  let pos = 44;
  for (let i = 0; i < length; i++) {
    if (numChannels === 1) {
      const mono = buffer.numberOfChannels > 1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
      const clamped = Math.max(-1, Math.min(1, mono));
      view.setInt16(pos, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      pos += 2;
    } else {
      const l = Math.max(-1, Math.min(1, ch0[i]));
      const r = Math.max(-1, Math.min(1, ch1[i]));
      view.setInt16(pos, l < 0 ? l * 0x8000 : l * 0x7fff, true);
      view.setInt16(pos + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
      pos += 4;
    }
  }

  return new Blob([out], { type: 'audio/wav' });
}

export async function convertAudioBlob(
  source: Blob,
  target: AudioExportFormat,
  options?: { channels?: 1 | 2 }
): Promise<{ blob: Blob; mimeType: string; extension: AudioExportFormat }> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    const arr = await source.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr.slice(0));
    if (target === 'wav') {
      const wavBlob = audioBufferToWavBlob(decoded, options?.channels);
      return { blob: wavBlob, mimeType: 'audio/wav', extension: 'wav' };
    }

    // Encode to WebM via MediaStreamDestination
    const dest = ctx.createMediaStreamDestination();
    const srcNode = ctx.createBufferSource();
    srcNode.buffer = decoded;
    srcNode.connect(dest);
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(dest.stream, { mimeType });
    const done = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onerror = () => reject(new Error('Erro ao gravar áudio WebM'));
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    });
    recorder.start();
    srcNode.start();
    await new Promise<void>((resolve) => {
      srcNode.onended = () => {
        setTimeout(() => {
          if (recorder.state !== 'inactive') recorder.stop();
          resolve();
        }, 80);
      };
    });
    const webmBlob = await done;
    return { blob: webmBlob, mimeType, extension: 'webm' };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function extractVideoFrameAsWebp(
  videoBlob: Blob,
  timeSec = 0.25,
  quality = 0.92
): Promise<Blob> {
  const url = URL.createObjectURL(videoBlob);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Falha ao carregar vídeo'));
    });
    const safeTime = Math.min(Math.max(0, timeSec), Math.max(0, (video.duration || 1) - 0.05));
    video.currentTime = safeTime;
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      setTimeout(() => resolve(), 350);
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, video.videoWidth || 1280);
    canvas.height = Math.max(2, video.videoHeight || 720);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return await canvasToWebpBlob(canvas, quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function transcodeVideoToWebm(
  videoBlob: Blob,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  if (videoBlob.type === 'video/webm') return videoBlob;
  const url = URL.createObjectURL(videoBlob);
  try {
    const video = document.createElement('video');
    video.playsInline = true;
    video.muted = true;
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Vídeo inválido para conversão'));
    });
    const width = Math.max(2, video.videoWidth || 1280);
    const height = Math.max(2, video.videoHeight || 720);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível');

    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    const done = new Promise<Blob>((resolve, reject) => {
      recorder.onerror = () => reject(new Error('Erro ao converter vídeo para WebM'));
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    });

    recorder.start();
    await video.play();

    let rafId = 0;
    const drawFrame = () => {
      ctx.drawImage(video, 0, 0, width, height);
      if (video.duration > 0 && onProgress) {
        onProgress(Math.min(99, Math.round((video.currentTime / video.duration) * 100)));
      }
      if (!video.ended && !video.paused) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };
    rafId = requestAnimationFrame(drawFrame);

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        cancelAnimationFrame(rafId);
        if (err) {
          try {
            if (recorder.state !== 'inactive') recorder.stop();
          } catch {
            // ignore
          }
          reject(err);
          return;
        }
        onProgress?.(100);
        setTimeout(() => {
          if (recorder.state !== 'inactive') recorder.stop();
          resolve();
        }, 80);
      };
      video.onended = () => finish();
      video.onerror = () => finish(new Error('Erro durante a reprodução do vídeo na conversão'));
    });

    return await done;
  } finally {
    URL.revokeObjectURL(url);
  }
}
