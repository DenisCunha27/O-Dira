import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { computeAutoFamilyTreeLayout } from './familyTreeLayout';
import type { GenealogyMember, GenealogyRelation } from '../../core/types/vault';

const mkPerson = (id: string, name: string): GenealogyMember => ({
  id,
  name,
  epithet: '',
  house: 'Casa A',
  birthYear: '',
  deathYear: '',
  status: 'vivo',
  generation: 0,
  x: 0,
  y: 0,
  color: '#3B82F6',
  notes: '',
});

describe('computeAutoFamilyTreeLayout', () => {
  it('assigns generations automatically from filiacao and keeps unions on the same row', () => {
    const people = [
      mkPerson('p1', 'Avô'),
      mkPerson('p2', 'Avó'),
      mkPerson('p3', 'Filho'),
      mkPerson('p4', 'Neto'),
    ];
    const relations: GenealogyRelation[] = [
      { id: 'r1', fromId: 'p1', toId: 'p2', kind: 'uniao' },
      { id: 'r2', fromId: 'p1', toId: 'p3', kind: 'filiacao' },
      { id: 'r3', fromId: 'p3', toId: 'p4', kind: 'filiacao' },
    ];

    const layout = computeAutoFamilyTreeLayout(people, relations);
    const byId = new Map(layout.nodes.map((n) => [n.member.id, n]));

    assert.equal(byId.get('p1')?.generation, 0);
    assert.equal(byId.get('p2')?.generation, 0);
    assert.equal(byId.get('p3')?.generation, 1);
    assert.equal(byId.get('p4')?.generation, 2);
    assert.equal(layout.generations.length, 3);
    assert.equal(layout.edges.length, 3);
    // Partners should sit on the exact same Y level
    assert.equal(byId.get('p1')?.y, byId.get('p2')?.y);
    assert.ok((byId.get('p3')?.y ?? 0) > (byId.get('p1')?.y ?? 0));
  });

  it('handles empty people list safely', () => {
    const layout = computeAutoFamilyTreeLayout([], []);
    assert.equal(layout.nodes.length, 0);
    assert.equal(layout.edges.length, 0);
  });
});
