import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { parseExternalMoodPaste } from './moodboardPaste';

describe('parseExternalMoodPaste', () => {
  it('parses TSV spreadsheet data into a structured table card', () => {
    const res = parseExternalMoodPaste({
      plainText: 'Nome\tFunção\tCor\nLyra\tMaga\tAzul\nKael\tGuarda\tÂmbar',
    });
    assert.ok(res);
    assert.equal(res.kind, 'table');
    assert.equal(res.tableData?.length, 3);
    assert.deepEqual(res.tableData?.[0], ['Nome', 'Função', 'Cor']);
    assert.deepEqual(res.tableData?.[1], ['Lyra', 'Maga', 'Azul']);
  });

  it('parses HTML tables from Sheets/Notion', () => {
    const res = parseExternalMoodPaste({
      html: '<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>',
    });
    assert.ok(res);
    assert.equal(res.kind, 'table');
    assert.deepEqual(res.tableData, [
      ['A', 'B'],
      ['1', '2'],
    ]);
  });

  it('parses markdown checklists into todo cards', () => {
    const res = parseExternalMoodPaste({
      plainText: '- [ ] Esboço inicial\n- [x] Paleta definida',
    });
    assert.ok(res);
    assert.equal(res.kind, 'todo');
    assert.equal(res.todos?.length, 2);
    assert.equal(res.todos?.[1].done, true);
  });

  it('extracts title and body from multi-line external notes', () => {
    const res = parseExternalMoodPaste({
      plainText: '# Ideia de Cena\nLuz quente entrando pela janela.',
    });
    assert.ok(res);
    assert.equal(res.kind, 'note');
    assert.equal(res.title, 'Ideia de Cena');
    assert.equal(res.content, 'Luz quente entrando pela janela.');
  });
});
