import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractJsonFromAiText,
  pairToChessCoord,
  parseAiFlashcardsJson,
  parseArkBotDecisionJson,
  parseChessBotMoveJson,
  parseDailyChallengeJson,
  parseNeighborProfileJson,
  parsePocketEncounterJson,
  type ChessMoveRef as ChessMove,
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
    assert.equal(cards[0].subject, 'Biologia');
    assert.equal(cards[0].hint, '2 células idênticas');
    assert.equal(cards[1].hint, undefined);
  });

  it('validates chess moves against legal moves list and rejects illegal coords', () => {
    const legalMoves: ChessMove[] = [
      { from: [1, 4], to: [3, 4] }, // e7 -> e5
      { from: [0, 6], to: [2, 5] }, // g8 -> f6
    ];
    assert.equal(pairToChessCoord([1, 4]), 'e7');
    assert.equal(pairToChessCoord([3, 4]), 'e5');

    const valid = parseChessBotMoveJson(
      '{"from":"e7","to":"e5","reaction":"Abertura clássica!"}',
      legalMoves
    );
    assert.deepEqual(valid.move, { from: [1, 4], to: [3, 4] });
    assert.equal(valid.reaction, 'Abertura clássica!');

    const illegal = parseChessBotMoveJson(
      '{"from":"e7","to":"e4","reaction":"Tentando trapacear"}',
      legalMoves
    );
    assert.equal(illegal.move, null);
  });

  it('validates Arkanyamon actionId against allowed actions', () => {
    const parsed = parseArkBotDecisionJson(
      '```json\n{"actionId": "atk1", "reaction": "Prepare-se para o impacto!"}\n```',
      ['atk1', 'pass']
    );
    assert.equal(parsed.actionId, 'atk1');
    assert.equal(parsed.reaction, 'Prepare-se para o impacto!');

    const invalid = parseArkBotDecisionJson('{"actionId": "hack"}', ['atk1', 'pass']);
    assert.equal(invalid.actionId, null);
  });

  it('parses neighbor profile and clamps pocket encounter rewards safely', () => {
    const neighbor = parseNeighborProfileJson(
      '{"greeting":"Boa noite, cheguei tarde da biblioteca.","alibi":"Fiquei catalogando livros raros."}'
    );
    assert.ok(neighbor);
    assert.match(neighbor.greeting, /biblioteca/);

    const encounter = parsePocketEncounterJson(
      JSON.stringify({
        title: 'Viajante na Trilha',
        description: 'Um mochileiro oferece uma troca rápida.',
        choices: [
          { label: 'Aceitar lanche', outcomeText: 'Sua equipe recuperou energia!', coinsDelta: 999, healPct: 90 },
          { label: 'Seguir caminho', outcomeText: 'Nada mudou.', coinsDelta: -50, healPct: 0 },
        ],
      })
    );
    assert.ok(encounter);
    assert.equal(encounter.choices[0].coinsDelta, 45);
    assert.equal(encounter.choices[0].healPct, 40);
    assert.equal(encounter.choices[1].coinsDelta, -20);
  });

  it('validates daily challenge gameId against known games', () => {
    const ch = parseDailyChallengeJson(
      '{"gameId":"xadrez","title":"Xeque Relâmpago","goal":"Vença em Blitz 5+0","twist":"Sem desfazer jogadas"}',
      ['xadrez', 'snake', 'dino']
    );
    assert.ok(ch);
    assert.equal(ch.gameId, 'xadrez');
  });
});
