import { describe, expect, it } from 'vitest';
import {
  buildSafeStoryExportHtml,
  escapeStoryJsonForScript,
  sanitizeRichHtml,
  sanitizeSvg,
  STORY_EXPORT_CSP_META,
} from '../shared/utils/xssSanitizer';
import {
  chunkBinaryPayload,
  createSignalingExpireAt,
  isSignalingDocExpired,
  P2P_BINARY_CHUNK_SIZE,
  reassembleBinaryChunks,
} from '../services/p2pSessionService';
import { shouldTriggerShortcut } from '../core/contexts/ShortcutManagerContext';
import {
  computeFsrsIntervalDays,
  computeFsrsRetrievability,
  createNewFsrsCard,
  reviewFsrsCard,
  reviewSm2Card,
} from '../shared/utils/fsrsEngine';

describe('P1: XSS Sanitization (SVG, contentEditable HTML, Story Engine Export)', () => {
  it('strips foreignObject, script, animate, set and inline event handlers from SVG', () => {
    const dirtySvg = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">
      <script>alert("xss")</script>
      <foreignObject width="100" height="100"><body xmlns="http://www.w3.org/1999/xhtml"><img src=x onerror=alert(1)></body></foreignObject>
      <animate attributeName="x" from="0" to="10" dur="1s" />
      <set attributeName="fill" to="red" />
      <circle cx="10" cy="10" r="5" fill="#fff" />
    </svg>`;
    const clean = sanitizeSvg(dirtySvg);
    expect(clean).not.toMatch(/<script/i);
    expect(clean).not.toMatch(/<foreignObject/i);
    expect(clean).not.toMatch(/<animate/i);
    expect(clean).not.toMatch(/<set\b/i);
    expect(clean).not.toMatch(/onload/i);
    expect(clean).toContain('<circle');
  });

  it('sanitizes WordCraft contentEditable pasted HTML', () => {
    const dirtyHtml = `<p>Olá <strong>Mundo</strong></p><script>steal()</script><img src="x" onerror="alert(1)" /><a href="javascript:alert(1)">link</a>`;
    const clean = sanitizeRichHtml(dirtyHtml);
    expect(clean).toContain('<strong>Mundo</strong>');
    expect(clean).not.toMatch(/<script/i);
    expect(clean).not.toMatch(/onerror/i);
    expect(clean).not.toMatch(/javascript:/i);
  });

  it('escapes <, >, &, \\u2028, \\u2029 in Story Engine JSON and includes restrictive CSP', () => {
    const payload = { title: 'A & B </script><script>alert(1)</script>\u2028\u2029' };
    const escaped = escapeStoryJsonForScript(payload);
    expect(escaped).not.toContain('</script>');
    expect(escaped).toContain('\\u003c/script\\u003e');
    expect(escaped).toContain('\\u0026');
    expect(escaped).toContain('\\u2028');
    expect(escaped).toContain('\\u2029');

    const html = buildSafeStoryExportHtml(payload.title, payload);
    expect(html).toContain(STORY_EXPORT_CSP_META);
    expect(html).toContain('type="application/json"');
    expect(html).toContain('textContent');
  });
});

describe('P2: WebRTC 16 KiB Binary Chunking, Signaling TTL & Scoped Shortcuts', () => {
  it('splits payloads into <= 16 KiB chunks and reassembles identically', () => {
    const data = new Uint8Array(50_000);
    for (let i = 0; i < data.length; i += 1) data[i] = i % 251;
    const chunks = chunkBinaryPayload(data);
    expect(chunks.length).toBe(Math.ceil(50_000 / P2P_BINARY_CHUNK_SIZE));
    for (const c of chunks) {
      expect(c.byteLength).toBeLessThanOrEqual(P2P_BINARY_CHUNK_SIZE);
    }
    const rebuilt = reassembleBinaryChunks(chunks);
    expect(rebuilt.byteLength).toBe(data.byteLength);
    expect(rebuilt[12345]).toBe(data[12345]);
  });

  it('computes +2h expireAt TTL and detects expired signaling docs', () => {
    const now = 1_700_000_000_000;
    const exp = createSignalingExpireAt(now);
    expect(exp.getTime() - now).toBe(2 * 60 * 60 * 1000);
    expect(isSignalingDocExpired(exp, now + 1000)).toBe(false);
    expect(isSignalingDocExpired(exp, exp.getTime() + 1)).toBe(true);
  });

  it('enforces ShortcutManager scope, editable-target guard, and modal lock', () => {
    const singleKey = { key: 'b', scope: 'left' as const };
    const modShortcut = { key: 'e', mod: true, shift: true, scope: 'global' as const };

    // Blocked inside input/textarea/contentEditable
    expect(
      shouldTriggerShortcut(singleKey, {
        key: 'b',
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        altKey: false,
        isEditableTarget: true,
        activeScope: 'left',
        modalLocked: false,
      })
    ).toBe(false);

    // Allowed when focused on matching scope and not editable
    expect(
      shouldTriggerShortcut(singleKey, {
        key: 'b',
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        altKey: false,
        isEditableTarget: false,
        activeScope: 'left',
        modalLocked: false,
      })
    ).toBe(true);

    // Blocked when modal is open
    expect(
      shouldTriggerShortcut(modShortcut, {
        key: 'e',
        ctrlKey: true,
        metaKey: false,
        shiftKey: true,
        altKey: false,
        isEditableTarget: false,
        activeScope: 'left',
        modalLocked: true,
      })
    ).toBe(false);
  });
});

describe('P3: FSRS (DSR)', () => {
  it('computes FSRS DSR reviews with increasing stability and legacy SM-2 compatibility', () => {
    const now = 1_700_000_000_000;
    const card = createNewFsrsCard(now);
    const r1 = reviewFsrsCard(card, 3, { nowMs: now, targetRetention: 0.9 });
    expect(r1.nextState.stability).toBeGreaterThan(0);
    expect(r1.intervalDays).toBeGreaterThanOrEqual(1);

    const later = now + r1.intervalDays * 86_400_000;
    const r2 = reviewFsrsCard(r1.nextState, 4, { nowMs: later, targetRetention: 0.9 });
    expect(r2.nextState.stability).toBeGreaterThan(r1.nextState.stability);
    expect(computeFsrsRetrievability(0, r2.nextState.stability)).toBe(1);
    expect(computeFsrsIntervalDays(r2.nextState.stability, 0.9)).toBeGreaterThanOrEqual(1);

    const sm2 = reviewSm2Card({ easeFactor: 2.5, intervalDays: 1, reps: 1 }, 4);
    expect(sm2.intervalDays).toBe(6);
  });
});
