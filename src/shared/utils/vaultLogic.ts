import type {
  BlockType,
  EditorialStatus,
  EntityType,
  GenealogyMember,
  GenealogyRelation,
  NoteBlock,
  TimelineEvent,
  VaultNote,
} from '../../core/types/vault';

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const stamp = Date.now().toString(36).slice(-5);
  return `${prefix}_${stamp}${rand}`;
}

export interface ExtractedWikilink {
  raw: string;
  target: string;
  heading?: string;
  alias?: string;
  blockId: string;
}

const WIKILINK_REGEX = /\[\[([^[\]]+)\]\]/g;
const BLOCK_REF_REGEX = /\(\(([a-zA-Z0-9_-]+)\)\)/g;

export function extractWikilinks(blocks: NoteBlock[]): ExtractedWikilink[] {
  const results: ExtractedWikilink[] = [];
  for (const block of blocks) {
    const text = block.content || '';
    WIKILINK_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = WIKILINK_REGEX.exec(text)) !== null) {
      const inner = match[1].trim();
      if (!inner) continue;
      const [beforePipe, aliasPart] = inner.split('|');
      const [targetPart, headingPart] = beforePipe.split('#');
      const target = targetPart.trim();
      if (!target) continue;
      results.push({
        raw: match[0],
        target,
        heading: headingPart?.trim() || undefined,
        alias: aliasPart?.trim() || undefined,
        blockId: block.id,
      });
    }
  }
  return results;
}

export function extractBlockRefs(blocks: NoteBlock[]): string[] {
  const refs = new Set<string>();
  for (const block of blocks) {
    BLOCK_REF_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = BLOCK_REF_REGEX.exec(block.content || '')) !== null) {
      refs.add(match[1]);
    }
  }
  return Array.from(refs);
}

export function resolveNoteByTitleOrAlias(
  target: string,
  notes: VaultNote[]
): VaultNote | undefined {
  const norm = normalizeText(target);
  if (!norm) return undefined;
  return notes.find((note) => {
    if (normalizeText(note.title) === norm) return true;
    return note.aliases.some((a) => normalizeText(a) === norm);
  });
}

export function countNoteWords(note: VaultNote): number {
  const parts = [note.title, note.summary, ...note.blocks.map((b) => b.content)];
  const joined = parts
    .join(' ')
    .replace(/\[\[|\]\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!joined) return 0;
  return joined.split(' ').length;
}

export interface BacklinkMatch {
  sourceNote: VaultNote;
  blockId: string;
  snippet: string;
}

export interface UnlinkedMention {
  sourceNote: VaultNote;
  blockId: string;
  matchedTerm: string;
  snippet: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function computeBacklinksAndUnlinked(
  targetNote: VaultNote,
  allNotes: VaultNote[]
): { backlinks: BacklinkMatch[]; unlinkedMentions: UnlinkedMention[] } {
  const backlinks: BacklinkMatch[] = [];
  const unlinkedMentions: UnlinkedMention[] = [];

  const terms = [targetNote.title, ...targetNote.aliases]
    .map((t) => t.trim())
    .filter((t) => t.length >= 3);
  const normTerms = new Set(terms.map(normalizeText));

  for (const note of allNotes) {
    if (note.id === targetNote.id) continue;

    for (const block of note.blocks) {
      const content = block.content || '';
      if (!content.trim()) continue;

      const links = extractWikilinks([block]);
      const hasDirectLink = links.some((l) => normTerms.has(normalizeText(l.target)));

      if (hasDirectLink) {
        backlinks.push({
          sourceNote: note,
          blockId: block.id,
          snippet: content.slice(0, 180),
        });
        continue;
      }

      // Remove existing wikilinks before scanning plain text for unlinked mentions
      const stripped = content.replace(WIKILINK_REGEX, ' ');
      const normStripped = normalizeText(stripped);

      for (const term of terms) {
        const normTerm = normalizeText(term);
        if (!normTerm) continue;
        const regex = new RegExp(`(^|[^a-z0-9])${escapeRegExp(normTerm)}($|[^a-z0-9])`, 'i');
        if (regex.test(normStripped)) {
          unlinkedMentions.push({
            sourceNote: note,
            blockId: block.id,
            matchedTerm: term,
            snippet: content.slice(0, 180),
          });
          break;
        }
      }
    }
  }

  return { backlinks, unlinkedMentions };
}

export function linkFirstMentionInText(text: string, term: string, canonicalTitle: string): string {
  const escaped = escapeRegExp(term.trim());
  if (!escaped) return text;
  const regex = new RegExp(`(^|[^\\p{L}\\p{N}_])(${escaped})(?=$|[^\\p{L}\\p{N}_])`, 'giu');
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const prefix = match[1];
    const matched = match[2];
    const matchStart = match.index + prefix.length;
    const before = text.slice(0, matchStart);
    const lastOpen = before.lastIndexOf('[[');
    const lastClose = before.lastIndexOf(']]');
    if (lastOpen > lastClose) {
      continue;
    }
    const replacement =
      normalizeText(matched) === normalizeText(canonicalTitle)
        ? `[[${canonicalTitle}]]`
        : `[[${canonicalTitle}|${matched}]]`;
    return text.slice(0, matchStart) + replacement + text.slice(matchStart + matched.length);
  }
  return text;
}

export interface AggregatedNoteTask {
  noteId: string;
  noteTitle: string;
  noteType: EntityType;
  blockId: string;
  text: string;
  checked: boolean;
}

export function extractInlineTasks(notes: VaultNote[]): AggregatedNoteTask[] {
  const tasks: AggregatedNoteTask[] = [];
  for (const note of notes) {
    for (const block of note.blocks) {
      if (block.type === 'task') {
        tasks.push({
          noteId: note.id,
          noteTitle: note.title,
          noteType: note.type,
          blockId: block.id,
          text: block.content,
          checked: Boolean(block.checked),
        });
      }
    }
  }
  return tasks;
}

export interface SearchResultItem {
  note: VaultNote;
  score: number;
  matchedIn: 'titulo' | 'alias' | 'etiqueta' | 'conteudo';
  snippet: string;
}

export function fuzzySearchNotes(
  query: string,
  notes: VaultNote[],
  filters?: { type?: EntityType | 'todos'; supertag?: string }
): SearchResultItem[] {
  const filtered = notes.filter((n) => {
    if (filters?.type && filters.type !== 'todos' && n.type !== filters.type) return false;
    if (
      filters?.supertag &&
      !n.supertags.some((t) => normalizeText(t) === normalizeText(filters.supertag!))
    ) {
      return false;
    }
    return true;
  });

  const normQuery = normalizeText(query);
  if (!normQuery) {
    return filtered
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((note) => ({
        note,
        score: 1,
        matchedIn: 'titulo',
        snippet: note.summary || note.blocks[0]?.content || '',
      }));
  }

  const tokens = normQuery.split(/\s+/).filter(Boolean);
  const scored: SearchResultItem[] = [];

  for (const note of filtered) {
    const normTitle = normalizeText(note.title);
    const normAliases = note.aliases.map(normalizeText);
    const normTags = note.supertags.map(normalizeText);
    const normSummary = normalizeText(note.summary);
    const bodyText = note.blocks.map((b) => b.content).join(' ');
    const normBody = normalizeText(bodyText);

    let score = 0;
    let matchedIn: SearchResultItem['matchedIn'] = 'conteudo';
    let snippet = note.summary || note.blocks[0]?.content || '';
    let matchedTokens = 0;

    for (const token of tokens) {
      let tokenHit = false;
      if (normTitle === token) {
        score += 120;
        matchedIn = 'titulo';
        tokenHit = true;
      } else if (normTitle.startsWith(token)) {
        score += 80;
        matchedIn = 'titulo';
        tokenHit = true;
      } else if (normTitle.includes(token)) {
        score += 55;
        matchedIn = 'titulo';
        tokenHit = true;
      }

      if (normAliases.some((a) => a.includes(token))) {
        score += 42;
        if (matchedIn === 'conteudo') matchedIn = 'alias';
        tokenHit = true;
      }

      if (normTags.some((t) => t.includes(token))) {
        score += 30;
        if (matchedIn === 'conteudo') matchedIn = 'etiqueta';
        tokenHit = true;
      }

      if (normSummary.includes(token)) {
        score += 20;
        tokenHit = true;
      }

      const bodyIdx = normBody.indexOf(token);
      if (bodyIdx >= 0) {
        score += 12;
        const start = Math.max(0, bodyIdx - 35);
        snippet = bodyText.slice(start, start + 140).trim();
        tokenHit = true;
      } else if (!tokenHit && token.length >= 4) {
        // Light typo tolerance (subsequence check)
        if (isSubsequence(token, normTitle)) {
          score += 10;
          matchedIn = 'titulo';
          tokenHit = true;
        }
      }

      if (tokenHit) matchedTokens++;
    }

    if (matchedTokens > 0 && (tokens.length === 1 || matchedTokens >= Math.ceil(tokens.length * 0.6))) {
      // Bonus for exact phrase
      if (tokens.length > 1 && normTitle.includes(normQuery)) score += 60;
      if (tokens.length > 1 && normBody.includes(normQuery)) score += 25;
      scored.push({ note, score, matchedIn, snippet });
    }
  }

  return scored.sort((a, b) => b.score - a.score);
}

function isSubsequence(needle: string, haystack: string): boolean {
  let i = 0;
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (needle[i] === haystack[j]) i++;
  }
  return i === needle.length;
}

export function serializeNoteToMarkdown(note: VaultNote): string {
  const yamlLines = [
    '---',
    `id: "${note.id}"`,
    `titulo: "${note.title.replace(/"/g, '\\"')}"`,
    `tipo: ${note.type}`,
    `status: ${note.properties.status}`,
    note.aliases.length > 0
      ? `aliases: [${note.aliases.map((a) => `"${a.replace(/"/g, '\\"')}"`).join(', ')}]`
      : 'aliases: []',
    note.supertags.length > 0
      ? `supertags: [${note.supertags.map((t) => `"${t.replace(/"/g, '\\"')}"`).join(', ')}]`
      : 'supertags: []',
  ];

  if (note.properties.mundoNome) yamlLines.push(`mundo: "${note.properties.mundoNome}"`);
  if (note.properties.era) yamlLines.push(`era: "${note.properties.era}"`);
  if (note.properties.ano !== undefined && note.properties.ano !== null) {
    yamlLines.push(`ano: ${note.properties.ano}`);
  }
  if (note.properties.importancia) yamlLines.push(`importancia: ${note.properties.importancia}`);
  if (note.properties.papel) yamlLines.push(`papel: "${note.properties.papel}"`);
  if (note.properties.linhagem) yamlLines.push(`linhagem: "${note.properties.linhagem}"`);
  if (note.summary) yamlLines.push(`resumo: "${note.summary.replace(/"/g, '\\"')}"`);
  yamlLines.push(`modo: ${note.editorMode}`);
  yamlLines.push(`atualizado_em: "${note.updatedAt}"`);
  yamlLines.push('---', '');

  const bodyLines: string[] = [];
  for (const b of note.blocks) {
    const pad = '  '.repeat(Math.max(0, b.indent || 0));
    switch (b.type) {
      case 'h1':
        bodyLines.push(`# ${b.content}`);
        break;
      case 'h2':
        bodyLines.push(`## ${b.content}`);
        break;
      case 'h3':
        bodyLines.push(`### ${b.content}`);
        break;
      case 'bullet':
        bodyLines.push(`${pad}- ${b.content}`);
        break;
      case 'numbered':
        bodyLines.push(`${pad}1. ${b.content}`);
        break;
      case 'task':
        bodyLines.push(`${pad}- [${b.checked ? 'x' : ' '}] ${b.content}`);
        break;
      case 'quote':
        bodyLines.push(`> ${b.content}`);
        break;
      case 'callout':
        bodyLines.push(`> [!nota] ${b.content}`);
        break;
      case 'code':
        bodyLines.push(`\`\`\`${b.language || ''}\n${b.content}\n\`\`\``);
        break;
      case 'divider':
        bodyLines.push('---');
        break;
      case 'table':
        if (b.tableData && b.tableData.length > 0) {
          const [header, ...rows] = b.tableData;
          bodyLines.push(`| ${header.join(' | ')} |`);
          bodyLines.push(`| ${header.map(() => '---').join(' | ')} |`);
          for (const r of rows) {
            bodyLines.push(`| ${r.join(' | ')} |`);
          }
        }
        break;
      default:
        bodyLines.push(`${pad}${b.content}`);
        break;
    }
  }

  return `${yamlLines.join('\n')}${bodyLines.join('\n')}\n`;
}

const VALID_TYPES = new Set<EntityType>([
  'mundo',
  'personagem',
  'historia',
  'lugar',
  'faccao',
  'artefato',
  'diario',
  'nota',
]);
const VALID_STATUSES = new Set<EditorialStatus>([
  'rascunho',
  'revisao',
  'canonico',
  'arquivado',
]);

function parseInlineYamlArray(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return [];
  const inner = trimmed.slice(1, -1).trim();
  if (!inner) return [];
  return inner
    .split(',')
    .map((item) => item.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean);
}

export function parseMarkdownToNote(
  markdown: string,
  universeId: string,
  fallbackTitle = 'Nota importada'
): VaultNote {
  const now = new Date().toISOString();
  let body = markdown;
  const meta: Record<string, string> = {};

  if (markdown.startsWith('---\n') || markdown.startsWith('---\r\n')) {
    const endIdx = markdown.indexOf('\n---', 3);
    if (endIdx !== -1) {
      const yamlSection = markdown.slice(4, endIdx);
      body = markdown.slice(endIdx + 4).replace(/^\r?\n+/, '');
      for (const line of yamlSection.split(/\r?\n/)) {
        const colon = line.indexOf(':');
        if (colon === -1) continue;
        const key = line.slice(0, colon).trim().toLowerCase();
        const val = line.slice(colon + 1).trim();
        meta[key] = val.replace(/^["']|["']$/g, '').replace(/\\"/g, '"');
        if (val.startsWith('[')) meta[`__raw_${key}`] = val;
      }
    }
  }

  const lines = body.split(/\r?\n/);
  const blocks: NoteBlock[] = [];
  let inCode = false;
  let codeLang = '';
  let codeBuf: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('```')) {
      if (!inCode) {
        inCode = true;
        codeLang = line.slice(3).trim();
        codeBuf = [];
      } else {
        blocks.push({
          id: generateId('blk'),
          type: 'code',
          language: codeLang,
          content: codeBuf.join('\n'),
          indent: 0,
        });
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }

    if (!line.trim()) continue;

    const leadingSpaces = line.match(/^(\s*)/)?.[1].length || 0;
    const indent = Math.min(5, Math.floor(leadingSpaces / 2));
    const trimmed = line.trim();

    if (trimmed === '---' || trimmed === '***') {
      blocks.push({ id: generateId('blk'), type: 'divider', content: '', indent: 0 });
    } else if (trimmed.startsWith('### ')) {
      blocks.push({ id: generateId('blk'), type: 'h3', content: trimmed.slice(4), indent: 0 });
    } else if (trimmed.startsWith('## ')) {
      blocks.push({ id: generateId('blk'), type: 'h2', content: trimmed.slice(3), indent: 0 });
    } else if (trimmed.startsWith('# ')) {
      blocks.push({ id: generateId('blk'), type: 'h1', content: trimmed.slice(2), indent: 0 });
    } else if (/^-\s+\[(x|X|\s)\]\s+/.test(trimmed)) {
      const checked = /^-\s+\[(x|X)\]/.test(trimmed);
      const content = trimmed.replace(/^-\s+\[(x|X|\s)\]\s+/, '');
      blocks.push({ id: generateId('blk'), type: 'task', content, checked, indent });
    } else if (/^[-*]\s+/.test(trimmed)) {
      blocks.push({
        id: generateId('blk'),
        type: 'bullet',
        content: trimmed.slice(2),
        indent,
      });
    } else if (/^\d+\.\s+/.test(trimmed)) {
      blocks.push({
        id: generateId('blk'),
        type: 'numbered',
        content: trimmed.replace(/^\d+\.\s+/, ''),
        indent,
      });
    } else if (trimmed.startsWith('> [!')) {
      const content = trimmed.replace(/^>\s*\[![^\]]+\]\s*/, '');
      blocks.push({ id: generateId('blk'), type: 'callout', content, indent: 0 });
    } else if (trimmed.startsWith('> ')) {
      blocks.push({ id: generateId('blk'), type: 'quote', content: trimmed.slice(2), indent: 0 });
    } else {
      blocks.push({
        id: generateId('blk'),
        type: 'paragraph' as BlockType,
        content: trimmed,
        indent,
      });
    }
  }

  if (inCode) {
    blocks.push({
      id: generateId('blk'),
      type: 'code',
      language: codeLang,
      content: codeBuf.join('\n'),
      indent: 0,
    });
  }

  if (blocks.length === 0) {
    blocks.push({ id: generateId('blk'), type: 'paragraph', content: '', indent: 0 });
  }

  const rawType = (meta.tipo || 'nota') as EntityType;
  const type: EntityType = VALID_TYPES.has(rawType) ? rawType : 'nota';
  const rawStatus = (meta.status || 'rascunho') as EditorialStatus;
  const status: EditorialStatus = VALID_STATUSES.has(rawStatus) ? rawStatus : 'rascunho';

  const parsedYear = meta.ano !== undefined && meta.ano !== '' ? Number(meta.ano) : null;
  const parsedImp = meta.importancia ? Number(meta.importancia) : 3;

  return {
    id: generateId('note'),
    universeId,
    title: meta.titulo || fallbackTitle,
    aliases: parseInlineYamlArray(meta.__raw_aliases || ''),
    type,
    supertags: parseInlineYamlArray(meta.__raw_supertags || ''),
    summary: meta.resumo || '',
    editorMode: meta.modo === 'outliner' ? 'outliner' : 'documento',
    blocks,
    properties: {
      status,
      mundoNome: meta.mundo || undefined,
      era: meta.era || undefined,
      ano: Number.isFinite(parsedYear) ? parsedYear : null,
      importancia: Number.isFinite(parsedImp) ? Math.max(1, Math.min(5, parsedImp)) : 3,
      papel: meta.papel || undefined,
      linhagem: meta.linhagem || undefined,
      custom: {},
    },
    snapshots: [],
    createdAt: now,
    updatedAt: meta.atualizado_em || now,
  };
}

export function sortTimelineEvents(events: TimelineEvent[]): TimelineEvent[] {
  return events.slice().sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    if (b.importance !== a.importance) return b.importance - a.importance;
    return a.title.localeCompare(b.title, 'pt-BR');
  });
}

/**
 * Safe deterministic arithmetic evaluator for database formula columns.
 * Supports: numbers, named variables (palavras, blocos, links, importancia, ano),
 * operators (+, -, *, /), parentheses, and rounding. Never uses eval/Function.
 */
export function evaluateFormula(
  expression: string,
  vars: Record<string, number>
): number | null {
  const cleaned = expression.trim();
  if (!cleaned) return null;

  type Token = { kind: 'num'; val: number } | { kind: 'op'; val: string };
  const tokens: Token[] = [];
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        numStr += cleaned[i++];
      }
      const n = Number(numStr);
      if (!Number.isFinite(n)) return null;
      tokens.push({ kind: 'num', val: n });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < cleaned.length && /[a-zA-Z0-9_]/.test(cleaned[i])) {
        ident += cleaned[i++];
      }
      const key = normalizeText(ident);
      if (!(key in vars)) return null;
      tokens.push({ kind: 'num', val: vars[key] });
      continue;
    }
    if ('+-*/()'.includes(ch)) {
      tokens.push({ kind: 'op', val: ch });
      i++;
      continue;
    }
    return null;
  }

  let pos = 0;

  function parseExpr(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < tokens.length && tokens[pos].kind === 'op' && (tokens[pos].val === '+' || tokens[pos].val === '-')) {
      const op = tokens[pos++].val;
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    while (pos < tokens.length && tokens[pos].kind === 'op' && (tokens[pos].val === '*' || tokens[pos].val === '/')) {
      const op = tokens[pos++].val;
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/') {
        if (right === 0) return 0;
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  function parseFactor(): number | null {
    if (pos >= tokens.length) return null;
    const tok = tokens[pos];
    if (tok.kind === 'op' && tok.val === '-') {
      pos++;
      const inner = parseFactor();
      return inner === null ? null : -inner;
    }
    if (tok.kind === 'op' && tok.val === '(') {
      pos++;
      const inner = parseExpr();
      if (inner === null || pos >= tokens.length || tokens[pos].kind !== 'op' || tokens[pos].val !== ')') {
        return null;
      }
      pos++;
      return inner;
    }
    if (tok.kind === 'num') {
      pos++;
      return tok.val;
    }
    return null;
  }

  const value = parseExpr();
  if (value === null || pos !== tokens.length || !Number.isFinite(value)) return null;
  return Math.round(value * 100) / 100;
}

export function computeGenealogyLayout(
  members: GenealogyMember[],
  relations: GenealogyRelation[]
): GenealogyMember[] {
  if (members.length === 0) return [];

  const childrenByParent = new Map<string, string[]>();
  const parentsByChild = new Map<string, string[]>();
  for (const m of members) {
    childrenByParent.set(m.id, []);
    parentsByChild.set(m.id, []);
  }
  for (const r of relations) {
    if (r.kind === 'filiacao' || r.kind === 'adocao') {
      childrenByParent.get(r.fromId)?.push(r.toId);
      parentsByChild.get(r.toId)?.push(r.fromId);
    }
  }

  const genMap = new Map<string, number>();
  // Compute generation via parent depth
  const visiting = new Set<string>();
  function getGen(id: string): number {
    if (genMap.has(id)) return genMap.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const parents = parentsByChild.get(id) || [];
    const gen = parents.length === 0 ? 0 : Math.max(...parents.map((p) => getGen(p) + 1));
    visiting.delete(id);
    genMap.set(id, gen);
    return gen;
  }

  for (const m of members) getGen(m.id);

  // Align spouses to the same generation (max of pair)
  for (const r of relations) {
    if (r.kind === 'uniao') {
      const gA = genMap.get(r.fromId) ?? 0;
      const gB = genMap.get(r.toId) ?? 0;
      const aligned = Math.max(gA, gB);
      genMap.set(r.fromId, aligned);
      genMap.set(r.toId, aligned);
    }
  }

  const rows = new Map<number, GenealogyMember[]>();
  for (const m of members) {
    const g = genMap.get(m.id) ?? m.generation ?? 0;
    const list = rows.get(g) || [];
    list.push(m);
    rows.set(g, list);
  }

  const cardSpacingX = 250;
  const rowSpacingY = 185;
  const startY = 80;

  const updated = new Map<string, { x: number; y: number; generation: number }>();
  const sortedGens = Array.from(rows.keys()).sort((a, b) => a - b);

  // Place spouses adjacent within each generation row
  const spouseOf = new Map<string, string>();
  for (const r of relations) {
    if (r.kind === 'uniao') {
      spouseOf.set(r.fromId, r.toId);
      spouseOf.set(r.toId, r.fromId);
    }
  }

  for (const gen of sortedGens) {
    const row = rows.get(gen)!;
    const ordered: GenealogyMember[] = [];
    const placed = new Set<string>();
    for (const m of row) {
      if (placed.has(m.id)) continue;
      ordered.push(m);
      placed.add(m.id);
      const spId = spouseOf.get(m.id);
      if (spId && !placed.has(spId)) {
        const sp = row.find((x) => x.id === spId);
        if (sp) {
          ordered.push(sp);
          placed.add(sp.id);
        }
      }
    }
    const rowWidth = (ordered.length - 1) * cardSpacingX;
    const startX = Math.max(80, 560 - rowWidth / 2);
    ordered.forEach((m, idx) => {
      updated.set(m.id, {
        x: Math.round(startX + idx * cardSpacingX),
        y: startY + gen * rowSpacingY,
        generation: gen,
      });
    });
  }

  return members.map((m) => {
    const pos = updated.get(m.id);
    if (!pos) return m;
    return { ...m, x: pos.x, y: pos.y, generation: pos.generation };
  });
}

export function computeRouteDistance(
  points: Array<{ x: number; y: number }>,
  scaleFactor: number
): number {
  if (points.length < 2) return 0;
  let totalPercent = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    totalPercent += Math.hypot(dx, dy);
  }
  return Math.round((totalPercent / 10) * scaleFactor * 10) / 10;
}

export function formatShortDatePt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function snapCoord(value: number, enabled: boolean, gridSize = 20): number {
  if (!enabled || gridSize <= 1) return Math.round(value);
  return Math.round(value / gridSize) * gridSize;
}

export interface FrameLikeItem {
  id: string;
  kind: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StrokeLike {
  id: string;
  points: Array<{ x: number; y: number }>;
}

/**
 * Returns IDs of items whose center point sits inside the given frame bounds.
 * Nested frames are only included if they are strictly smaller than the dragged frame.
 */
export function getItemsInsideFrame<T extends FrameLikeItem>(
  frame: T,
  allItems: T[]
): string[] {
  const frameArea = frame.width * frame.height;
  const xMin = frame.x;
  const xMax = frame.x + frame.width;
  const yMin = frame.y;
  const yMax = frame.y + frame.height;

  const ids: string[] = [];
  for (const item of allItems) {
    if (item.id === frame.id) continue;
    if (item.kind === 'frame' && item.width * item.height >= frameArea) continue;
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2;
    if (cx >= xMin && cx <= xMax && cy >= yMin && cy <= yMax) {
      ids.push(item.id);
    }
  }
  return ids;
}

/**
 * Returns IDs of freehand strokes whose bounding-box center lies inside the frame bounds.
 */
export function getStrokesInsideFrame<S extends StrokeLike>(
  frame: FrameLikeItem,
  allStrokes: S[]
): string[] {
  const xMin = frame.x;
  const xMax = frame.x + frame.width;
  const yMin = frame.y;
  const yMax = frame.y + frame.height;

  const ids: string[] = [];
  for (const stroke of allStrokes) {
    if (!stroke.points.length) continue;
    let sxMin = Infinity;
    let sxMax = -Infinity;
    let syMin = Infinity;
    let syMax = -Infinity;
    for (const pt of stroke.points) {
      if (pt.x < sxMin) sxMin = pt.x;
      if (pt.x > sxMax) sxMax = pt.x;
      if (pt.y < syMin) syMin = pt.y;
      if (pt.y > syMax) syMax = pt.y;
    }
    const cx = (sxMin + sxMax) / 2;
    const cy = (syMin + syMax) / 2;
    if (cx >= xMin && cx <= xMax && cy >= yMin && cy <= yMax) {
      ids.push(stroke.id);
    }
  }
  return ids;
}

export function moveFrameWithChildren<T extends FrameLikeItem, S extends StrokeLike>(
  items: T[],
  strokes: S[],
  frameId: string,
  dx: number,
  dy: number,
  moveChildren = true
): { items: T[]; strokes: S[] } {
  const frame = items.find((i) => i.id === frameId);
  if (!frame) return { items, strokes };

  const childItemIds = moveChildren ? new Set(getItemsInsideFrame(frame, items)) : new Set<string>();
  const childStrokeIds = moveChildren
    ? new Set(getStrokesInsideFrame(frame, strokes))
    : new Set<string>();

  return {
    items: items.map((it) =>
      it.id === frameId || childItemIds.has(it.id)
        ? { ...it, x: Math.round(it.x + dx), y: Math.round(it.y + dy) }
        : it
    ),
    strokes: strokes.map((st) =>
      childStrokeIds.has(st.id)
        ? { ...st, points: st.points.map((p) => ({ x: Math.round(p.x + dx), y: Math.round(p.y + dy) })) }
        : st
    ),
  };
}

