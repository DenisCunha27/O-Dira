/**
 * XSS Sanitization utilities for O-DIRÃ:
 * - Inline SVG sanitization via DOMPurify (blocking foreignObject, script, animate, set)
 * - WordCraft contentEditable HTML sanitization via DOMPurify + progressive Element.setHTML()
 * - Story Engine .html export JSON escaping (<, >, &, \u2028, \u2029) + restrictive CSP meta tag
 */

import DOMPurify from 'dompurify';

const FORBID_SVG_TAGS = ['foreignObject', 'script', 'animate', 'animateTransform', 'animateMotion', 'set', 'iframe', 'object', 'embed'];

/**
 * Sanitizes an inline SVG string using DOMPurify with strict SVG profiles,
 * explicitly blocking `foreignObject`, `script`, `animate`, and `set`.
 */
export function sanitizeSvg(rawSvg: string): string {
  if (!rawSvg) return '';
  if (typeof window !== 'undefined' && typeof DOMPurify?.sanitize === 'function') {
    return DOMPurify.sanitize(rawSvg, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: FORBID_SVG_TAGS,
      FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus', 'href', 'xlink:href'],
    });
  }
  // Fallback deterministic stripper for Node/SSR test environments without DOM
  return rawSvg
    .replace(/<(script|foreignObject|animate|animateTransform|animateMotion|set|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|foreignObject|animate|animateTransform|animateMotion|set|iframe|object|embed)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');
}

/**
 * Sanitizes rich HTML (e.g., WordCraft contentEditable paste or document load)
 * using DOMPurify as the final step before DOM insertion.
 */
export function sanitizeRichHtml(
  rawHtml: string,
  options?: { allowStyle?: boolean }
): string {
  if (!rawHtml) return '';
  const forbidAttr = options?.allowStyle
    ? ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur']
    : ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'style'];
  if (typeof window !== 'undefined' && typeof DOMPurify?.sanitize === 'function') {
    return DOMPurify.sanitize(rawHtml, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button'],
      FORBID_ATTR: forbidAttr,
    });
  }
  return rawHtml
    .replace(/<(script|style|iframe|object|embed|form)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|input|textarea|button)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/href\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, 'href="#"');
}

/**
 * Progressively uses the native Sanitizer API `Element.setHTML()` when available,
 * always running DOMPurify beforehand as defense-in-depth.
 */
export function setSanitizedHtml(element: Element, rawHtml: string): void {
  const clean = sanitizeRichHtml(rawHtml);
  const elWithSetHtml = element as Element & { setHTML?: (html: string) => void };
  if (typeof elWithSetHtml.setHTML === 'function') {
    elWithSetHtml.setHTML(clean);
  } else {
    element.innerHTML = clean;
  }
}

/**
 * Escapes `<`, `>`, `&`, `\u2028`, and `\u2029` so JSON embedded inside
 * `<script type="application/json">` cannot break out of the script tag
 * or trigger JS line-terminator injection.
 */
export function escapeStoryJsonForScript(data: unknown): string {
  const json = JSON.stringify(data ?? null);
  return json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export const STORY_EXPORT_CSP_META =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:;">`;

/**
 * Builds a self-contained, XSS-hardened Story Engine HTML export with
 * escaped JSON inside `<script id="odira-story-data" type="application/json">`
 * read via `textContent` and a restrictive CSP meta tag.
 */
export function buildSafeStoryExportHtml(title: string, storyPayload: unknown): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const escapedJson = escapeStoryJsonForScript(storyPayload);
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${STORY_EXPORT_CSP_META}
  <title>${safeTitle}</title>
</head>
<body>
  <main id="app"></main>
  <script id="odira-story-data" type="application/json">${escapedJson}</script>
  <script>
    (function () {
      var el = document.getElementById('odira-story-data');
      var story = el ? JSON.parse(el.textContent || 'null') : null;
      var root = document.getElementById('app');
      if (root && story && story.title) {
        var h1 = document.createElement('h1');
        h1.textContent = String(story.title);
        root.appendChild(h1);
      }
    })();
  </script>
</body>
</html>`;
}
