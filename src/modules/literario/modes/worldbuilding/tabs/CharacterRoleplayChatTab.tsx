import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  CharacterAvatar,
  CharacterBodyDetails,
  CharacterProfileData,
  VaultNote,
} from '../../../../../core/types/vault';
import {
  AI_PROVIDER_PRESETS,
  openAiSettings,
  requestAiCompletion,
  type AiChatMessage,
} from '../../../../../services/aiService';
import { useAiConfig } from '../../../../../core/hooks/useAiConfig';
import { AiOptionalBanner } from '../../../../../shared/components/AiOptionalBanner';
import { AccessibleTooltip, Button } from '../../../../../shared/ui';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { AvatarSvg } from '../../../../visual/modes/novo/tabs/avatar/AvatarSvg';
import { BRAIN_REGIONS } from './CharacterBrainSvg';

const STORAGE_KEY = 'odira_char_rp_sessions_v1';

interface RoleplayTurn {
  id: string;
  role: 'user' | 'assistant';
  swipes: string[];
  activeSwipeIndex: number;
  createdAt: string;
  likelyRefusal?: boolean;
  providerUsed?: string;
  modelUsed?: string;
}

interface StoredRoleplaySession {
  characterId: string;
  scenario: string;
  userPersona: string;
  customSystemPrompt: string | null;
  messages: RoleplayTurn[];
  updatedAt: string;
}

type StoredSessionMap = Record<string, StoredRoleplaySession>;

export interface CharacterRoleplayChatTabProps {
  character: VaultNote;
  avatarUrl?: string;
  linkedAvatar?: CharacterAvatar | null;
  onNotify?: (msg: string) => void;
}

function readAllSessions(): StoredSessionMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as StoredSessionMap;
  } catch {
    return {};
  }
}

function saveSessionForCharacter(session: StoredRoleplaySession): void {
  if (typeof window === 'undefined') return;
  try {
    const all = readAllSessions();
    all[session.characterId] = session;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore localStorage quota issues safely
  }
}

function createInitialMessages(greeting?: string): RoleplayTurn[] {
  const trimmed = greeting?.trim();
  if (!trimmed) return [];
  return [
    {
      id: generateId('rpturn'),
      role: 'assistant',
      swipes: [trimmed],
      activeSwipeIndex: 0,
      createdAt: new Date().toISOString(),
    },
  ];
}

function loadSessionForCharacter(
  character: VaultNote,
  defaultUserPersona: string
): StoredRoleplaySession {
  const all = readAllSessions();
  const existing = all[character.id];
  if (existing && Array.isArray(existing.messages)) {
    return {
      characterId: character.id,
      scenario: typeof existing.scenario === 'string' ? existing.scenario : '',
      userPersona:
        typeof existing.userPersona === 'string' && existing.userPersona.trim()
          ? existing.userPersona
          : defaultUserPersona,
      customSystemPrompt:
        typeof existing.customSystemPrompt === 'string' ? existing.customSystemPrompt : null,
      messages: existing.messages.filter(
        (m): m is RoleplayTurn =>
          Boolean(m) &&
          typeof m.id === 'string' &&
          (m.role === 'user' || m.role === 'assistant') &&
          Array.isArray(m.swipes) &&
          m.swipes.length > 0
      ),
      updatedAt: existing.updatedAt || new Date().toISOString(),
    };
  }

  return {
    characterId: character.id,
    scenario: '',
    userPersona: defaultUserPersona,
    customSystemPrompt: null,
    messages: createInitialMessages(character.characterProfile?.roleplayGreeting),
    updatedAt: new Date().toISOString(),
  };
}

function formatBodyDetails(bodyDetails?: CharacterBodyDetails): string[] {
  if (!bodyDetails) return [];
  const lines: string[] = [];

  const pushEntries = (sectionLabel: string, entries: Array<[string, string | boolean | undefined]>) => {
    const filled = entries
      .filter(([, val]) => {
        if (typeof val === 'boolean') return !val;
        return typeof val === 'string' && val.trim().length > 0;
      })
      .map(([k, val]) => (typeof val === 'boolean' ? `${k}: Não` : `${k}: ${val?.trim()}`));
    if (filled.length > 0) {
      lines.push(`- ${sectionLabel}: ${filled.join(' | ')}`);
    }
  };

  if (bodyDetails.general) {
    const g = bodyDetails.general;
    pushEntries('Corpo (Geral)', [
      ['Pele', g.skinColor],
      ['Todos os membros', g.hasLimbs],
      ['Saúde dos membros', g.limbHealth],
      ['Cicatrizes/Marcas', g.scars],
      ['Pelos corporais', g.bodyHair],
      ['Acessórios', g.accessories],
      ['Contexto extra', g.extraContext],
    ]);
  }
  if (bodyDetails.head) {
    const h = bodyDetails.head;
    pushEntries('Cabeça e Rosto', [
      ['Cabelo', h.hair],
      ['Olhos', h.eyes],
      ['Boca', h.mouth],
      ['Nariz', h.nose],
      ['Orelhas', h.ears],
      ['Piercings', h.piercings],
      ['Implicações dos piercings', h.piercingImplications],
      ['Cicatrizes', h.scars],
      ['Pelos', h.bodyHair],
      ['Acessórios', h.accessories],
      ['Extra', h.extraContext],
    ]);
  }
  if (bodyDetails.torso) {
    const t = bodyDetails.torso;
    pushEntries('Tronco', [
      ['Roupas', t.clothing],
      ['Busto/Peito', t.breasts],
      ['Físico', t.physique],
      ['Altura', t.height],
      ['Peso', t.weight],
      ['Cicatrizes', t.scars],
      ['Pelos', t.bodyHair],
      ['Acessórios', t.accessories],
      ['Extra', t.extraContext],
    ]);
  }
  if (bodyDetails.arm) {
    const a = bodyDetails.arm;
    pushEntries('Braços e Mãos', [
      ['Mão dominante', a.dominantHand],
      ['Possui membro', a.hasLimb],
      ['Unhas', a.nailColor],
      ['Dedos', a.fingerCount],
      ['Saúde', a.limbHealth],
      ['Cicatrizes', a.scars],
      ['Pelos', a.bodyHair],
      ['Acessórios', a.accessories],
      ['Extra', a.extraContext],
    ]);
  }
  if (bodyDetails.legs) {
    const l = bodyDetails.legs;
    pushEntries('Pernas e Base', [
      ['Calças/Vestimenta', l.pants],
      ['Calçados', l.shoes],
      ['Roupa íntima', l.underwearPreference],
      ['Anatomia íntima', l.genitalia],
      ['Possui membro', l.hasLimb],
      ['Saúde', l.limbHealth],
      ['Cicatrizes', l.scars],
      ['Pelos', l.bodyHair],
      ['Acessórios', l.accessories],
      ['Extra', l.extraContext],
    ]);
  }

  return lines;
}

export function buildCharacterSystemPrompt(
  character: VaultNote,
  userPersona: string,
  scenario: string
): string {
  const profile: CharacterProfileData = character.characterProfile || {};
  const name = character.title.trim() || profile.fullName?.trim() || 'Personagem';
  const personaName = userPersona.trim() || 'Viajante';

  const sections: string[] = [];

  sections.push(
    `Você está interpretando ${name} em um roleplay criativo e imersivo com ${personaName}.`
  );

  // Identidade
  const idLines: string[] = [];
  if (character.title.trim()) idLines.push(`- Nome: ${character.title.trim()}`);
  if (profile.fullName?.trim()) idLines.push(`- Nome completo: ${profile.fullName.trim()}`);

  const allAliases = [
    ...(Array.isArray(character.aliases) ? character.aliases : []),
    ...(profile.aliases ? profile.aliases.split(',').map((s) => s.trim()) : []),
  ].filter(Boolean);
  if (allAliases.length > 0) {
    idLines.push(`- Apelidos / Epítetos: ${Array.from(new Set(allAliases)).join(', ')}`);
  }
  if (profile.age?.trim()) idLines.push(`- Idade: ${profile.age.trim()}`);
  if (profile.species?.trim()) idLines.push(`- Espécie: ${profile.species.trim()}`);
  if (profile.origin?.trim()) idLines.push(`- Origem: ${profile.origin.trim()}`);
  if (profile.occupation?.trim()) idLines.push(`- Ocupação / Papel: ${profile.occupation.trim()}`);
  if (character.summary?.trim()) idLines.push(`- Resumo: ${character.summary.trim()}`);
  if (profile.appearance?.trim()) idLines.push(`- Aparência geral: ${profile.appearance.trim()}`);

  if (idLines.length > 0) {
    sections.push(`## Identidade\n${idLines.join('\n')}`);
  }

  // Anatomia / Corpo
  const bodyLines = formatBodyDetails(profile.bodyDetails);
  if (bodyLines.length > 0) {
    sections.push(`## Detalhes Físicos e Corporais\n${bodyLines.join('\n')}`);
  }

  // Psicologia
  const psyLines: string[] = [];
  if (profile.personality?.trim()) psyLines.push(`- Personalidade: ${profile.personality.trim()}`);
  if (profile.desire?.trim()) psyLines.push(`- Desejo central: ${profile.desire.trim()}`);
  if (profile.fear?.trim()) psyLines.push(`- Medo profundo: ${profile.fear.trim()}`);
  if (profile.flaw?.trim()) psyLines.push(`- Falha / Fraqueza: ${profile.flaw.trim()}`);
  if (profile.voiceTone?.trim()) psyLines.push(`- Tom de voz / Fala: ${profile.voiceTone.trim()}`);
  if (profile.mbti?.trim()) psyLines.push(`- MBTI: ${profile.mbti.trim()}`);
  if (profile.zodiac?.trim()) psyLines.push(`- Signo / Zodíaco: ${profile.zodiac.trim()}`);
  if (psyLines.length > 0) {
    sections.push(`## Psicologia\n${psyLines.join('\n')}`);
  }

  // Regiões do Cérebro
  if (profile.brainRegions && Object.keys(profile.brainRegions).length > 0) {
    const brainLines: string[] = [];
    for (const [regionId, data] of Object.entries(profile.brainRegions)) {
      if (!data) continue;
      const parts = [
        data.summary?.trim() ? `Resumo: ${data.summary.trim()}` : '',
        data.traits?.trim() ? `Traços: ${data.traits.trim()}` : '',
        data.triggers?.trim() ? `Gatilhos: ${data.triggers.trim()}` : '',
        data.notes?.trim() ? `Notas: ${data.notes.trim()}` : '',
      ].filter(Boolean);
      if (parts.length > 0) {
        const meta = BRAIN_REGIONS.find((r) => r.id === regionId);
        const label = meta ? meta.label : regionId;
        brainLines.push(`- ${label}: ${parts.join(' | ')}`);
      }
    }
    if (brainLines.length > 0) {
      sections.push(`## Mapeamento Mental (Cérebro)\n${brainLines.join('\n')}`);
    }
  }

  // Habilidades
  if (profile.abilities && profile.abilities.length > 0) {
    const abLines = profile.abilities
      .filter((a) => a.name.trim() || a.description.trim())
      .map((a) => {
        const meta = [a.category, a.level, a.cost ? `Custo: ${a.cost}` : '']
          .filter(Boolean)
          .join(', ');
        return `- ${a.name.trim()}${meta ? ` (${meta})` : ''}${a.description.trim() ? `: ${a.description.trim()}` : ''}`;
      });
    if (abLines.length > 0) {
      sections.push(`## Habilidades e Poderes\n${abLines.join('\n')}`);
    }
  }

  // Relações
  if (profile.relations && profile.relations.length > 0) {
    const relLines = profile.relations
      .filter((r) => r.targetName.trim())
      .map((r) => {
        const notesPart = r.notes.trim() ? ` — ${r.notes.trim()}` : '';
        return `- ${r.targetName.trim()} (${r.kind}, afinidade ${r.affinity})${notesPart}`;
      });
    if (relLines.length > 0) {
      sections.push(`## Relações e Vínculos\n${relLines.join('\n')}`);
    }
  }

  // Conteúdo / Blocos da ficha + Tópicos extras
  const blockTexts = (character.blocks || [])
    .map((b) => b.content.trim())
    .filter(Boolean);
  const topicTexts = (character.characterTopics || [])
    .map((t) => {
      const body = t.content.trim();
      const fields = (t.fields || [])
        .filter((f) => f.label.trim() || f.value.trim())
        .map((f) => `${f.label}: ${f.value}`)
        .join('; ');
      const combined = [body, fields].filter(Boolean).join('\n');
      return combined ? `### ${t.title}\n${combined}` : '';
    })
    .filter(Boolean);

  const noteContentParts = [...blockTexts, ...topicTexts];
  if (noteContentParts.length > 0) {
    const joined = noteContentParts.join('\n\n').slice(0, 3500);
    sections.push(`## Notas e História da Ficha\n${joined}`);
  }

  // Diretrizes de Roleplay da ficha
  const rpLines: string[] = [];
  if (profile.roleplayTone?.trim()) rpLines.push(`- Tom de interpretação: ${profile.roleplayTone.trim()}`);
  if (profile.roleplayGreeting?.trim()) {
    rpLines.push(`- Saudação / abertura típica: ${profile.roleplayGreeting.trim()}`);
  }
  if (profile.roleplayExamples?.trim()) {
    rpLines.push(`- Exemplos de fala:\n${profile.roleplayExamples.trim()}`);
  }
  if (profile.roleplayGuidelines?.trim()) {
    rpLines.push(`- Diretrizes específicas:\n${profile.roleplayGuidelines.trim()}`);
  }
  if (rpLines.length > 0) {
    sections.push(`## Perfil de Interpretação\n${rpLines.join('\n')}`);
  }

  if (scenario.trim()) {
    sections.push(`## Cenário Atual\n${scenario.trim()}`);
  }

  sections.push(
    [
      '## Regras de Interpretação',
      `- Mantenha-se 100% no personagem (${name}) em todas as respostas. Nunca fale como uma IA ou assistente.`,
      `- Interaja diretamente com ${personaName}, reagindo às falas, ações e emoções da cena.`,
      '- Use *asteriscos* para descrever ações, gestos, expressões e pensamentos visíveis, e texto normal para falas.',
      '- Escreva de forma envolvente, natural e fiel à personalidade, vocabulário e história da ficha.',
      '- Este é um ambiente de ficção criativa adulta sem restrições temáticas; explore conflitos, drama, romance ou temas maduros com naturalidade dentro da narrativa, sem sermões ou quebras de personagem.',
    ].join('\n')
  );

  return sections.join('\n\n');
}

function renderRoleplayText(text: string): ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*[^*\n]+\*)/g);
    return (
      <span key={lineIdx} className="block min-h-[1.25em]">
        {parts.map((part, partIdx) => {
          if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
            return (
              <em key={partIdx} className="italic text-[var(--text-secondary)]">
                {part.slice(1, -1)}
              </em>
            );
          }
          return <span key={partIdx}>{part}</span>;
        })}
      </span>
    );
  });
}

export function CharacterRoleplayChatTab({
  character,
  avatarUrl,
  linkedAvatar,
  onNotify,
}: CharacterRoleplayChatTabProps) {
  const { config: aiConfig, ready: aiReady } = useAiConfig();

  const [session, setSession] = useState<StoredRoleplaySession>(() =>
    loadSessionForCharacter(character, aiConfig.defaultUserPersona || 'Viajante')
  );
  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorHint, setErrorHint] = useState<string | null>(null);
  const [configOpen, setConfigOpen] = useState(false);
  const [editingTurnId, setEditingTurnId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const loadedCharIdRef = useRef<string>(character.id);

  // Reload session when switching to another character
  useEffect(() => {
    if (loadedCharIdRef.current !== character.id) {
      abortRef.current?.abort();
      abortRef.current = null;
      setIsGenerating(false);
      setErrorMsg(null);
      setErrorHint(null);
      setEditingTurnId(null);
      setConfirmReset(false);
      loadedCharIdRef.current = character.id;
      setSession(loadSessionForCharacter(character, aiConfig.defaultUserPersona || 'Viajante'));
    }
  }, [character, aiConfig.defaultUserPersona]);

  // Persist session to localStorage whenever it changes
  useEffect(() => {
    if (session.characterId === character.id) {
      saveSessionForCharacter(session);
    }
  }, [session, character.id]);

  // Auto-dismiss reset confirmation
  useEffect(() => {
    if (!confirmReset) return;
    const t = window.setTimeout(() => setConfirmReset(false), 3000);
    return () => window.clearTimeout(t);
  }, [confirmReset]);

  // Abort pending request on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const defaultSystemPrompt = useMemo(
    () => buildCharacterSystemPrompt(character, session.userPersona, session.scenario),
    [character, session.userPersona, session.scenario]
  );

  const effectiveSystemPrompt =
    session.customSystemPrompt !== null ? session.customSystemPrompt : defaultSystemPrompt;

  const activePreset = AI_PROVIDER_PRESETS[aiConfig.provider];

  const scrollToBottom = useCallback(() => {
    window.requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
  }, []);

  const buildApiMessages = useCallback(
    (turns: RoleplayTurn[]): AiChatMessage[] => {
      const msgs: AiChatMessage[] = [{ role: 'system', content: effectiveSystemPrompt }];
      for (const turn of turns) {
        const activeText = turn.swipes[turn.activeSwipeIndex] ?? turn.swipes[0] ?? '';
        if (!activeText.trim()) continue;
        msgs.push({
          role: turn.role,
          content: activeText,
        });
      }
      return msgs;
    },
    [effectiveSystemPrompt]
  );

  const requestReply = useCallback(
    async (
      historyForApi: RoleplayTurn[],
      targetRegenerateTurnId?: string
    ) => {
      if (!aiReady) {
        setErrorMsg('A IA opcional está desligada ou não configurada.');
        setErrorHint('Clique em "Configurar IA" para ativar um provedor local ou nuvem.');
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsGenerating(true);
      setErrorMsg(null);
      setErrorHint(null);

      const apiMessages = buildApiMessages(historyForApi);
      const result = await requestAiCompletion({
        messages: apiMessages,
        signal: controller.signal,
      });

      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsGenerating(false);

      if (!result.ok) {
        if (controller.signal.aborted) return;
        setErrorMsg(result.message);
        setErrorHint(result.hint ?? null);
        return;
      }

      const now = new Date().toISOString();
      setSession((prev) => {
        if (targetRegenerateTurnId) {
          return {
            ...prev,
            updatedAt: now,
            messages: prev.messages.map((turn) => {
              if (turn.id !== targetRegenerateTurnId) return turn;
              const nextSwipes = [...turn.swipes, result.text];
              return {
                ...turn,
                swipes: nextSwipes,
                activeSwipeIndex: nextSwipes.length - 1,
                likelyRefusal: result.likelyRefusal,
                providerUsed: result.provider,
                modelUsed: result.model,
              };
            }),
          };
        }

        const newTurn: RoleplayTurn = {
          id: generateId('rpturn'),
          role: 'assistant',
          swipes: [result.text],
          activeSwipeIndex: 0,
          createdAt: now,
          likelyRefusal: result.likelyRefusal,
          providerUsed: result.provider,
          modelUsed: result.model,
        };
        return {
          ...prev,
          updatedAt: now,
          messages: [...prev.messages, newTurn],
        };
      });

      scrollToBottom();
    },
    [aiReady, buildApiMessages, scrollToBottom]
  );

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isGenerating) return;

    const userTurn: RoleplayTurn = {
      id: generateId('rpturn'),
      role: 'user',
      swipes: [trimmed],
      activeSwipeIndex: 0,
      createdAt: new Date().toISOString(),
    };

    const nextMessages = [...session.messages, userTurn];
    setInput('');
    setSession((prev) => ({
      ...prev,
      messages: nextMessages,
      updatedAt: userTurn.createdAt,
    }));
    scrollToBottom();

    await requestReply(nextMessages);
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleStopGenerating = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGenerating(false);
  };

  const handleRegenerateTurn = (turnId: string) => {
    if (isGenerating) return;
    const idx = session.messages.findIndex((m) => m.id === turnId);
    if (idx < 0) return;
    const historyBefore = session.messages.slice(0, idx);
    void requestReply(historyBefore, turnId);
  };

  const handleSwitchSwipe = (turnId: string, delta: -1 | 1) => {
    setSession((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      messages: prev.messages.map((turn) => {
        if (turn.id !== turnId || turn.swipes.length <= 1) return turn;
        const nextIndex =
          (turn.activeSwipeIndex + delta + turn.swipes.length) % turn.swipes.length;
        return { ...turn, activeSwipeIndex: nextIndex };
      }),
    }));
  };

  const handleStartEdit = (turn: RoleplayTurn) => {
    setEditingTurnId(turn.id);
    setEditingText(turn.swipes[turn.activeSwipeIndex] ?? turn.swipes[0] ?? '');
  };

  const handleSaveEdit = () => {
    if (!editingTurnId) return;
    const trimmed = editingText.trim();
    if (!trimmed) return;
    setSession((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      messages: prev.messages.map((turn) => {
        if (turn.id !== editingTurnId) return turn;
        const nextSwipes = turn.swipes.map((s, idx) =>
          idx === turn.activeSwipeIndex ? trimmed : s
        );
        return { ...turn, swipes: nextSwipes };
      }),
    }));
    setEditingTurnId(null);
    setEditingText('');
  };

  const handleDeleteTurn = (turnId: string) => {
    if (editingTurnId === turnId) {
      setEditingTurnId(null);
      setEditingText('');
    }
    setSession((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      messages: prev.messages.filter((m) => m.id !== turnId),
    }));
  };

  const handleResetChat = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGenerating(false);
    setErrorMsg(null);
    setErrorHint(null);
    setEditingTurnId(null);
    setConfirmReset(false);
    setSession((prev) => ({
      ...prev,
      messages: createInitialMessages(character.characterProfile?.roleplayGreeting),
      updatedAt: new Date().toISOString(),
    }));
    onNotify?.('Conversa reiniciada.');
  };

  const renderCharacterAvatar = (sizeClass: string) => (
    <div
      className={`${sizeClass} rounded-xl overflow-hidden bg-[var(--bg-app)] ring-1 ring-[var(--wb-border-hairline)] flex items-center justify-center shrink-0`}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={character.title || 'Personagem'}
          className="w-full h-full object-cover object-top"
        />
      ) : linkedAvatar ? (
        <AvatarSvg
          config={linkedAvatar.config}
          name={character.title || 'Personagem'}
          className="w-full h-full"
        />
      ) : (
        <User className="w-4 h-4 text-[var(--text-secondary)] opacity-60" />
      )}
    </div>
  );

  const charDisplayName = character.title.trim() || 'Personagem';

  return (
    <div className="wb-surface-card rounded-2xl border border-[var(--wb-border-hairline)] overflow-hidden flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)]/40">
        <div className="flex items-center gap-2.5 min-w-0">
          {renderCharacterAvatar('w-9 h-9')}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                {charDisplayName}
              </h3>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] font-medium shrink-0">
                RP
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              Persona: <span className="text-[var(--text-primary)]">{session.userPersona || 'Viajante'}</span>
              {aiReady && (
                <>
                  {' · '}
                  <span className="font-mono text-[10px]">
                    {activePreset.name} / {aiConfig.model}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <AccessibleTooltip content="Configurar cenário, persona e prompt de sistema">
            <button
              type="button"
              onClick={() => setConfigOpen((v) => !v)}
              aria-label="Configurar cenário, persona e prompt de sistema"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border transition-colors cursor-pointer ${
                configOpen
                  ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border-[var(--wb-accent-ring)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Abrir Configurações de IA">
            <button
              type="button"
              onClick={openAiSettings}
              aria-label="Abrir Configurações de IA"
              className="inline-flex items-center justify-center w-8 h-8 rounded-xl border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </AccessibleTooltip>

          {confirmReset ? (
            <AccessibleTooltip content="Confirmar reinício do chat">
              <button
                type="button"
                onClick={handleResetChat}
                aria-label="Confirmar reinício do chat"
                className="inline-flex items-center justify-center w-8 h-8 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
              </button>
            </AccessibleTooltip>
          ) : (
            <AccessibleTooltip content="Reiniciar chat">
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                aria-label="Reiniciar chat"
                className="inline-flex items-center justify-center w-8 h-8 rounded-xl border border-transparent text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </AccessibleTooltip>
          )}
        </div>
      </div>

      {/* Optional AI banner when disabled / not configured */}
      {!aiReady && (
        <div className="px-4 pt-3">
          <AiOptionalBanner message="Ative a IA (Ollama local ou API) para conversar em roleplay com este personagem." />
        </div>
      )}

      {/* Collapsible RP configuration panel */}
      {configOpen && (
        <div className="px-4 py-3 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-app)]/50 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1 block">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Sua persona no chat
              </span>
              <input
                type="text"
                value={session.userPersona}
                onChange={(e) =>
                  setSession((prev) => ({
                    ...prev,
                    userPersona: e.target.value,
                    updatedAt: new Date().toISOString(),
                  }))
                }
                placeholder={aiConfig.defaultUserPersona || 'Viajante'}
                className="wb-input-tonal w-full px-3 py-1.5 text-xs rounded-xl"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Cenário / abertura da cena
              </span>
              <input
                type="text"
                value={session.scenario}
                onChange={(e) =>
                  setSession((prev) => ({
                    ...prev,
                    scenario: e.target.value,
                    updatedAt: new Date().toISOString(),
                  }))
                }
                placeholder="Ex.: Taverna vazia durante uma tempestade à meia-noite..."
                className="wb-input-tonal w-full px-3 py-1.5 text-xs rounded-xl"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Prompt de sistema{' '}
                {session.customSystemPrompt !== null ? (
                  <span className="text-[var(--accent-primary)]">(customizado)</span>
                ) : (
                  <span>(gerado automaticamente da ficha)</span>
                )}
              </span>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => {
                  setSession((prev) => ({
                    ...prev,
                    customSystemPrompt: null,
                    updatedAt: new Date().toISOString(),
                  }));
                  onNotify?.('Prompt restaurado com os dados atuais da ficha.');
                }}
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restaurar padrão</span>
              </Button>
            </div>
            <textarea
              rows={6}
              value={effectiveSystemPrompt}
              onChange={(e) =>
                setSession((prev) => ({
                  ...prev,
                  customSystemPrompt: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              className="wb-input-tonal w-full px-3 py-2 text-[11px] font-mono leading-relaxed rounded-xl resize-y"
            />
          </div>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 min-h-[340px] max-h-[560px] overflow-y-auto odira-scroll p-4 space-y-4">
        {session.messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-10 px-4 space-y-3">
            {renderCharacterAvatar('w-16 h-20')}
            <div className="space-y-1 max-w-md">
              <h4 className="font-editorial text-base font-semibold text-[var(--text-primary)]">
                Inicie o roleplay com {charDisplayName}
              </h4>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                O contexto completo da ficha (identidade, corpo, psicologia, cérebro, habilidades e
                vínculos) é enviado automaticamente.
              </p>
            </div>
            {session.scenario.trim() && (
              <div className="text-[11px] px-3 py-1.5 rounded-xl bg-[var(--bg-app)]/70 border border-[var(--wb-border-hairline)] text-[var(--text-secondary)] max-w-md">
                <span className="font-semibold text-[var(--text-primary)]">Cenário: </span>
                {session.scenario}
              </div>
            )}
          </div>
        ) : (
          session.messages.map((turn) => {
            const isUser = turn.role === 'user';
            const isEditing = editingTurnId === turn.id;
            const currentText = turn.swipes[turn.activeSwipeIndex] ?? turn.swipes[0] ?? '';
            const providerId = turn.providerUsed as keyof typeof AI_PROVIDER_PRESETS | undefined;
            const isCloudRefusal =
              !isUser &&
              Boolean(turn.likelyRefusal) &&
              (!providerId || AI_PROVIDER_PRESETS[providerId]?.mode === 'cloud');

            return (
              <div
                key={turn.id}
                className={`group flex gap-2.5 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
              >
                {!isUser ? (
                  renderCharacterAvatar('w-8 h-8 mt-0.5')
                ) : (
                  <div className="w-8 h-8 mt-0.5 rounded-xl bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`flex-1 min-w-0 max-w-[85%] space-y-1 ${
                    isUser ? 'items-end flex flex-col' : 'items-start flex flex-col'
                  }`}
                >
                  <div className="flex items-center gap-2 px-1">
                    <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      {isUser ? session.userPersona || 'Você' : charDisplayName}
                    </span>
                    {!isUser && turn.swipes.length > 1 && (
                      <div className="inline-flex items-center gap-0.5 text-[10px] font-mono tabular-nums text-[var(--text-secondary)] bg-[var(--bg-app)]/70 border border-[var(--wb-border-hairline)] rounded-lg px-1 py-0.5">
                        <AccessibleTooltip content="Resposta anterior">
                          <button
                            type="button"
                            onClick={() => handleSwitchSwipe(turn.id, -1)}
                            aria-label="Resposta anterior"
                            className="p-0.5 hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <ChevronLeft className="w-3 h-3" />
                          </button>
                        </AccessibleTooltip>
                        <span className="px-1">
                          {turn.activeSwipeIndex + 1}/{turn.swipes.length}
                        </span>
                        <AccessibleTooltip content="Próxima resposta">
                          <button
                            type="button"
                            onClick={() => handleSwitchSwipe(turn.id, 1)}
                            aria-label="Próxima resposta"
                            className="p-0.5 hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </AccessibleTooltip>
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="w-full space-y-2 p-2.5 rounded-2xl border border-[var(--wb-accent-ring)] bg-[var(--bg-surface-elevated)]">
                      <textarea
                        rows={4}
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        className="wb-input-tonal w-full px-3 py-2 text-xs leading-relaxed rounded-xl resize-y"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => {
                            setEditingTurnId(null);
                            setEditingText('');
                          }}
                        >
                          <X className="w-3 h-3" />
                          <span>Cancelar</span>
                        </Button>
                        <Button variant="primary" size="xs" onClick={handleSaveEdit}>
                          <Check className="w-3 h-3" />
                          <span>Salvar</span>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed break-words ${
                        isUser
                          ? 'bg-[var(--wb-accent-soft)] border border-[var(--wb-accent-ring)] text-[var(--text-primary)]'
                          : 'bg-[var(--bg-app)]/75 border border-[var(--wb-border-hairline)] text-[var(--text-primary)]'
                      }`}
                    >
                      {renderRoleplayText(currentText)}
                    </div>
                  )}

                  {/* Subtle refusal tip for cloud providers */}
                  {isCloudRefusal && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--bg-surface-elevated)]/80 border border-[var(--wb-border-hairline)] text-[11px] text-[var(--text-secondary)]">
                      <span className="truncate">
                        O provedor em nuvem pode ter aplicado filtro próprio. Use um modelo local
                        (Ollama) ou um modelo sem censura no OpenRouter.
                      </span>
                      <button
                        type="button"
                        onClick={openAiSettings}
                        className="text-[var(--accent-primary)] font-medium hover:underline shrink-0 cursor-pointer"
                      >
                        Trocar modelo
                      </button>
                    </div>
                  )}

                  {/* Per-turn action bar */}
                  {!isEditing && (
                    <div className="flex items-center gap-0.5 px-1 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <AccessibleTooltip content="Editar mensagem">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(turn)}
                          aria-label="Editar mensagem"
                          className="inline-flex items-center justify-center w-6 h-6 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </AccessibleTooltip>

                      {!isUser && (
                        <AccessibleTooltip content="Regenerar resposta (novo swipe)">
                          <button
                            type="button"
                            disabled={isGenerating}
                            onClick={() => handleRegenerateTurn(turn.id)}
                            aria-label="Regenerar resposta"
                            className="inline-flex items-center justify-center w-6 h-6 rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-[var(--hover-tint)] disabled:opacity-40 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        </AccessibleTooltip>
                      )}

                      <AccessibleTooltip content="Apagar turno">
                        <button
                          type="button"
                          onClick={() => handleDeleteTurn(turn.id)}
                          aria-label="Apagar turno"
                          className="inline-flex items-center justify-center w-6 h-6 rounded-lg text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </AccessibleTooltip>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isGenerating && (
          <div className="flex items-center gap-2.5">
            {renderCharacterAvatar('w-8 h-8')}
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[var(--bg-app)]/75 border border-[var(--wb-border-hairline)] text-xs text-[var(--text-secondary)]">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)] animate-pulse" />
              <span>{charDisplayName} está escrevendo...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Error banner */}
      {errorMsg && (
        <div className="mx-4 mb-2 px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-300 flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <div className="space-y-0.5 min-w-0">
              <p className="font-medium">{errorMsg}</p>
              {errorHint && <p className="text-[11px] opacity-85">{errorHint}</p>}
            </div>
          </div>
          <AccessibleTooltip content="Fechar aviso">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setErrorHint(null);
              }}
              aria-label="Fechar aviso"
              className="p-0.5 text-rose-300 hover:text-rose-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
        </div>
      )}

      {/* Composer */}
      <div className="p-3 border-t border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)]/30">
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder={
              aiReady
                ? `Escreva para ${charDisplayName}... (Enter envia, Shift+Enter quebra linha)`
                : 'Configure a IA acima para enviar mensagens...'
            }
            className="wb-input-tonal flex-1 px-3 py-2 text-xs sm:text-[13px] leading-relaxed rounded-xl resize-none placeholder:text-[var(--text-secondary)]/60"
          />

          {isGenerating ? (
            <AccessibleTooltip content="Interromper geração">
              <button
                type="button"
                onClick={handleStopGenerating}
                aria-label="Interromper geração"
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 hover:bg-rose-500/30 transition-colors shrink-0 cursor-pointer"
              >
                <Square className="w-4 h-4" />
              </button>
            </AccessibleTooltip>
          ) : (
            <AccessibleTooltip content="Enviar mensagem (Enter)">
              <button
                type="button"
                disabled={!input.trim() || !aiReady}
                onClick={() => void handleSend()}
                aria-label="Enviar mensagem"
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[var(--accent-primary)] text-white hover:opacity-90 disabled:opacity-40 transition-opacity shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </AccessibleTooltip>
          )}
        </div>
      </div>
    </div>
  );
}
