import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractJsonFromAiText,
  parseAiFlashcardsJson,
} from './aiJsonLogic.ts';

describe('aiJsonLogic', () => {
  it('extracts JSON wrapped in markdown fences and conversational prose', () => {
    const raw = 'Aqui está sua resposta:\n```json\n{"cards": [{"front": "P?", "back": "R!"}]}\n```\nBons estudos!';
    const extracted = extractJsonFromAiText(raw);
    assert.equal(extracted, '{"cards": [{"front": "P?", "back": "R!"}]}');
  });

  it('parses flashcards JSON with optional hint and caps/deduplicates safely', () => {
    const raw = JSON.stringify({
      cards: [
        { front: 'O que é mitose?', back: 'Divisão celular equacional.', hint: '2 células idênticas' },
        { front: 'O que é mitose?', back: 'Duplicata ignorada' },
        { front: 'Meiose?', back: 'Divisão reducional.' },
      ],
    });
    const cards = parseAiFlashcardsJson(raw, 'Biologia', 'Resumo IA');
    assert.equal(cards.length, 2);
    assert.equal(cards[0].hint, '2 células idênticas');
    assert.equal(cards[0].subject, 'Biologia');
    assert.equal(cards[0].sourceTitle, 'Resumo IA');
  });
});
