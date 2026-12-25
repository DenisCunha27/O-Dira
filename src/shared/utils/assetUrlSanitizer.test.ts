import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  containsBlockedLocalPathString,
  deepSanitizeVault,
  isBlockedLocalFileUrl,
  LOCAL_FILE_URL_WARNING,
  sanitizeAssetUrl,
} from './assetUrlSanitizer';

test('blocks file:// URLs and Windows/POSIX local paths', () => {
  const blockedSamples = [
    'file:///C:/Users/Denis/Pictures/art.png',
    'FILE://localhost/Users/denis/audio.mp3',
    'file:/home/user/book.pdf',
    'C:\\Users\\Denis\\Desktop\\foto.jpg',
    'D:/Projetos/O-Dira/som.wav',
    '\\\\servidor\\pasta\\imagem.png',
    '/Users/denis/Downloads/capa.png',
    '/home/antigravity/arquivo.mp3',
    '/Volumes/SSD/video.webm',
    '~/Pictures/avatar.png',
    'javascript:alert(1)',
  ];

  for (const sample of blockedSamples) {
    assert.equal(isBlockedLocalFileUrl(sample), true, `Expected blocked: ${sample}`);
    let warned = '';
    const result = sanitizeAssetUrl(sample, (msg) => {
      warned = msg;
    });
    assert.equal(result, '', `Expected empty string for: ${sample}`);
    assert.equal(warned, LOCAL_FILE_URL_WARNING);
  }
});

test('allows safe https, http, blob, data, and Vite/public relative URLs', () => {
  const allowedSamples = [
    'https://example.com/image.png',
    'http://localhost:3000/audio.wav',
    'blob:https://o-dira.vercel.app/550e8400-e29b-41d4-a716-446655440000',
    'data:image/png;base64,iVBORw0KGgo=',
    '/favicon.ico',
    '/assets/index-abc123.js',
    './icons/logo.svg',
    '../images/card.png',
  ];

  for (const sample of allowedSamples) {
    assert.equal(isBlockedLocalFileUrl(sample), false, `Expected allowed: ${sample}`);
    let warned = false;
    const result = sanitizeAssetUrl(sample, () => {
      warned = true;
    });
    assert.equal(result, sample);
    assert.equal(warned, false);
  }
});

test('deepSanitizeVault recursively strips file://, Windows C:\\/D:\\, and POSIX /Users//home/ on asset/URL keys while preserving user prose', () => {
  const dirtyVault = {
    version: 2,
    universes: [
      {
        id: 'u1',
        name: 'Mundo Seguro',
        coverImage: 'file:///C:/Users/Denis/capa.png',
        notes: [
          {
            title: 'Capítulo 1',
            imageUrl: 'C:\\Users\\Denis\\Pictures\\mapa.jpg',
            backupPath: 'D:\\Backups\\vault.json',
            avatarUrl: '/Users/alice/Documents/livro.pdf',
            audioUrl: '/home/bob/audio/trilha.mp3',
            lore: 'Veja file:///home/user/foto.png ou C:\\Docs\\nota.txt no texto',
            safeHttps: 'https://cdn.example.com/art.webp',
            safeData: 'data:image/png;base64,AAAA',
            safeRelative: '/models/mannequin.glb',
            safeText: 'Texto normal sem caminhos locais.',
          },
        ],
      },
    ],
    mediaUrl: [['/Users/test/a.png', 'https://ok.test/b.png'], ['file:///tmp/x']],
    counts: { total: 42, active: true, empty: null },
  };

  assert.equal(containsBlockedLocalPathString('C:\\Windows\\System32'), true);
  assert.equal(containsBlockedLocalPathString('D:\\Projetos\\odira'), true);
  assert.equal(containsBlockedLocalPathString('/Users/denis/file.png'), true);
  assert.equal(containsBlockedLocalPathString('/home/dev/file.png'), true);
  assert.equal(containsBlockedLocalPathString('https://example.com/file.png'), false);

  const clean = deepSanitizeVault(dirtyVault);

  assert.equal(clean.version, 2);
  assert.equal(clean.universes[0].name, 'Mundo Seguro');
  assert.equal(clean.universes[0].coverImage, '');
  const note = clean.universes[0].notes[0];
  assert.equal(note.imageUrl, '');
  assert.equal(note.backupPath, '');
  assert.equal(note.avatarUrl, '');
  assert.equal(note.audioUrl, '');
  assert.equal(note.lore, 'Veja file:///home/user/foto.png ou C:\\Docs\\nota.txt no texto');
  assert.equal(note.safeHttps, 'https://cdn.example.com/art.webp');
  assert.equal(note.safeData, 'data:image/png;base64,AAAA');
  assert.equal(note.safeRelative, '/models/mannequin.glb');
  assert.equal(note.safeText, 'Texto normal sem caminhos locais.');
  assert.deepEqual(clean.mediaUrl, [['', 'https://ok.test/b.png'], ['']]);
  assert.deepEqual(clean.counts, { total: 42, active: true, empty: null });
});

test('deepSanitizeVault handles circular references safely without stack overflow', () => {
  const circular: Record<string, unknown> = {
    badUrl: 'file:///C:/secret.txt',
    good: 'ok',
  };
  circular.self = circular;

  const cleaned = deepSanitizeVault(circular);
  assert.equal(cleaned.badUrl, '');
  assert.equal(cleaned.good, 'ok');
  assert.equal(cleaned.self, cleaned);
});

