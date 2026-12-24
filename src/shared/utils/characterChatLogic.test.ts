import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { CharacterChatMessage, VaultNote, WorldBibleEntry, WorldLocation } from '../../core/types/vault';
import {
  buildRoleplayApiPayload,
  compileCharacterSystemPrompt,
  formatRoleplaySegments,
} from './characterChatLogic';

const sampleChar: VaultNote = {
  id: 'char_1',
  universeId: 'u_1',
  title: 'Lyra Vance',
  aliases: [],
  type: 'personagem',
  supertags: [],
  summary: 'Cartógrafa rebelde de [[Vespera]] que guarda segredos sobre a [[Ordem da Bruma]].',
  editorMode: 'documento',
  blocks: [],
  properties: { status: 'canonico', papel: 'Protagonista', linhagem: 'Casa Vance', custom: {} },
  characterProfile: {
    age: '26',
    personality: 'Calculista e irônica',
    roleplayTone: 'Fala rápido com metáforas náuticas',
    roleplayExamples: 'Usuário: Onde está o mapa?\nLyra: *dobra o pergaminho* Depende de quanto você confia na maré.',
    roleplayGuidelines: 'Nunca revela o paradeiro do Relicário Solar.',
  },
  snapshots: [],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const sampleLoc: WorldLocation = {
  id: 'loc_1',
  universeId: 'u_1',
  name: 'Vespera',
  region: 'Mar Cinzento',
  kind: 'Cidade Portuária',
  summary: 'Porto enevoado governado por guildas de navegadores.',
  lore: '',
  linkedNoteIds: [],
  tags: [],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const sampleBible: WorldBibleEntry = {
  id: 'wb_1',
  universeId: 'u_1',
  category: 'faccoes',
  title: 'Ordem da Bruma',
  summary: 'Sociedade secreta que controla rotas submersas.',
  lore: '',
  tags: [],
  fields: [],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

test('compileCharacterSystemPrompt injects sheet fields, scenario, and wiki-linked lore', () => {
  const prompt = compileCharacterSystemPrompt(sampleChar, {
    allNotes: [sampleChar],
    locations: [sampleLoc],
    bibleEntries: [sampleBible],
    scenario: 'Noite chuvosa no cais norte.',
  });

  assert.match(prompt, /Lyra Vance/);
  assert.match(prompt, /Fala rápido com metáforas náuticas/);
  assert.match(prompt, /Relicário Solar/);
  assert.match(prompt, /Vespera/);
  assert.match(prompt, /Porto enevoado governado por guildas/);
  assert.match(prompt, /Ordem da Bruma/);
  assert.match(prompt, /Noite chuvosa no cais norte/);
});

test('buildRoleplayApiPayload places system prompt into contents for Gemma and limits history to 16 turns', () => {
  const history: CharacterChatMessage[] = Array.from({ length: 24 }, (_, idx) => ({
    id: `m_${idx}`,
    role: idx % 2 === 0 ? 'user' : 'model',
    swipes: [`msg ${idx}`],
    activeSwipeIndex: 0,
    createdAt: '2026-01-01T00:00:00Z',
  }));

  const gemmaPayload = buildRoleplayApiPayload('gemma-3-27b-it', 'SYS_PROMPT', history, 'Nova fala');
  assert.equal(gemmaPayload.systemInstruction, undefined);
  assert.equal(gemmaPayload.contents[0].role, 'user');
  assert.match(gemmaPayload.contents[0].parts[0].text, /SYS_PROMPT/);
  assert.equal(gemmaPayload.contents[1].role, 'model');
  // 2 injected turns + 16 history turns + 1 latestUserMessage = 19
  assert.equal(gemmaPayload.contents.length, 19);
  assert.equal(gemmaPayload.contents[2].parts[0].text, 'msg 8');
  assert.equal(gemmaPayload.contents[18].parts[0].text, 'Nova fala');

  const geminiPayload = buildRoleplayApiPayload('gemini-2.5-flash', 'SYS_PROMPT', history);
  assert.equal(geminiPayload.systemInstruction?.parts[0].text, 'SYS_PROMPT');
  assert.equal(geminiPayload.contents.length, 16);
});

test('formatRoleplaySegments separates *actions* from spoken prose', () => {
  const segments = formatRoleplaySegments('*olha para o horizonte* Não temos tempo.');
  assert.deepEqual(segments, [
    { kind: 'action', text: 'olha para o horizonte' },
    { kind: 'speech', text: ' Não temos tempo.' },
  ]);
});
