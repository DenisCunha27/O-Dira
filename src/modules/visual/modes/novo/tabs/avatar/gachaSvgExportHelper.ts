/**
 * Inlines external <image href="/assets/..."> tags as base64 data URIs on a cloned SVG
 * so PNG/WebP canvas rasterization, standalone SVG downloads, and ZIP part exports
 * render every Gacha Nebula WebP layer cleanly in all browsers.
 */

const dataUrlCache = new Map<string, string>();

async function urlToDataUrl(url: string): Promise<string | null> {
  const cached = dataUrlCache.get(url);
  if (cached) return cached;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    if (dataUrl) dataUrlCache.set(url, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

export async function cloneSvgWithInlinedImages(
  svgEl: SVGSVGElement
): Promise<SVGSVGElement> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const images = Array.from(clone.querySelectorAll('image'));
  const uniqueUrls = new Set<string>();

  for (const img of images) {
    const href = img.getAttribute('href') || img.getAttribute('xlink:href') || '';
    if (href && !href.startsWith('data:')) {
      uniqueUrls.add(href);
    }
  }

  if (uniqueUrls.size === 0) return clone;

  await Promise.all(Array.from(uniqueUrls).map((u) => urlToDataUrl(u)));

  for (const img of images) {
    const href = img.getAttribute('href') || img.getAttribute('xlink:href') || '';
    if (href && !href.startsWith('data:')) {
      const inlined = dataUrlCache.get(href);
      if (inlined) {
        img.setAttribute('href', inlined);
        img.removeAttribute('xlink:href');
      }
    }
  }

  return clone;
}
