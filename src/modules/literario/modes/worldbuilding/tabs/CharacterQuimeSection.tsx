import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Heart,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Swords,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  CharacterProfileData,
  CharacterQuimeConfig,
  CharacterQuimePokemonSlot,
  QuimeAvatarConfig,
  QuimeFavoriteLocation,
  VaultNote,
} from '../../../../../core/types/vault';
import { QuimeAvatarSvg } from '../../../../casual/quime/QuimeAvatarSvg';
import { AccessibleTooltip } from '../../../../../shared/ui';
import {
  getPokemonOfficialSpriteUrl,
  getPokemonSpeciesById,
  searchPokemonSpecies,
} from '../../../../../shared/utils/quimePokemonCatalog';

const SKIN_TONES = ['#FDE2CA', '#F4C29F', '#DDA378', '#B87A50', '#845032', '#52301E'];
const HAIR_COLORS = ['#1E293B', '#4A2C1D', '#8B4513', '#D97706', '#FACC15', '#DC2626', '#EC4899', '#7C3AED', '#2563EB', '#E2E8F0'];
const SHIRT_COLORS = ['#EC4899', '#EF4444', '#F97316', '#EAB308', '#22C55E', '#0EA5E9', '#6366F1', '#8B5CF6', '#334155', '#F8FAFC'];
const PANTS_COLORS = ['#1E3A8A', '#0F172A', '#3F3F46', '#78350F', '#14532D', '#4C1D95'];
const ACCENT_COLORS = ['#FACC15', '#F43F5E', '#38BDF8', '#4ADE80', '#C084FC', '#FFFFFF'];

const HAIR_STYLES: Array<{ id: QuimeAvatarConfig['hairStyle']; label: string }> = [
  { id: 'spiky', label: 'Espetado' },
  { id: 'bob', label: 'Curto' },
  { id: 'long', label: 'Longo' },
  { id: 'ponytail', label: 'Rabo' },
  { id: 'cap', label: 'Boné' },
];

export const QUIME_FAVORITE_LOCATIONS: Array<{
  id: QuimeFavoriteLocation;
  label: string;
  group: 'Exterior' | 'Interior';
}> = [
  { id: 'praca_central', label: 'Praça Central', group: 'Exterior' },
  { id: 'ruas_cidade', label: 'Ruas da Cidade', group: 'Exterior' },
  { id: 'bosque_esmeralda', label: 'Bosque Esmeralda', group: 'Exterior' },
  { id: 'pradaria_dourada', label: 'Pradaria Dourada', group: 'Exterior' },
  { id: 'lagoa_safira', label: 'Lagoa Safira', group: 'Exterior' },
  { id: 'ruinas_antigas', label: 'Ruínas Antigas', group: 'Exterior' },
  { id: 'canion_rubi', label: 'Cânion Rubi', group: 'Exterior' },
  { id: 'casa_repouso', label: 'Casa de Repouso (Interior)', group: 'Interior' },
  { id: 'fnaf1', label: 'Pizzaria PHP Extreme (Interior)', group: 'Interior' },
  { id: 'arkanyamon', label: 'Arena de Duelos (Interior)', group: 'Interior' },
  { id: 'snake', label: 'Fliperama Retrô (Interior)', group: 'Interior' },
  { id: 'fogo_agua', label: 'Templo Elemental (Interior)', group: 'Interior' },
  { id: 'vizinho', label: 'Casa Misteriosa (Interior)', group: 'Interior' },
  { id: 'dino', label: 'Estação Pré-Histórica (Interior)', group: 'Interior' },
  { id: 'campo_minado', label: 'Bunker Tático (Interior)', group: 'Interior' },
  { id: 'poke_center', label: 'Centro Poké (Interior)', group: 'Interior' },
  { id: 'avatar_studio', label: 'Estúdio Visual (Interior)', group: 'Interior' },
  { id: 'poke_mart', label: 'Loja & Box (Interior)', group: 'Interior' },
];

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Deriva uma aparência pixel-art coerente a partir dos textos da ficha de personagem.
 */
export function deriveQuimeAppearanceFromNote(note: VaultNote): Omit<QuimeAvatarConfig, 'trainerName'> {
  const profile = note.characterProfile;
  const text = `${note.title} ${profile?.appearance ?? ''} ${profile?.personality ?? ''} ${note.summary}`.toLowerCase();
  const seed = hashString(note.id + note.title);

  let skinTone = SKIN_TONES[seed % SKIN_TONES.length];
  if (/(negra|negro|retinta|escura|ebano|ébano)/.test(text)) skinTone = '#52301E';
  else if (/(parda|pardo|morena|moreno|bronzead)/.test(text)) skinTone = '#B87A50';
  else if (/(pálida|palida|branca|albina|clara)/.test(text)) skinTone = '#FDE2CA';

  let hairColor = HAIR_COLORS[(seed >> 2) % HAIR_COLORS.length];
  if (/(loiro|loira|dourad)/.test(text)) hairColor = '#FACC15';
  else if (/(ruiv|vermelh|carmesim)/.test(text)) hairColor = '#DC2626';
  else if (/(branc|pratead|grisalh)/.test(text)) hairColor = '#E2E8F0';
  else if (/(rosa|pink)/.test(text)) hairColor = '#EC4899';
  else if (/(roxo|violeta|lilás)/.test(text)) hairColor = '#7C3AED';
  else if (/(azul|celeste)/.test(text)) hairColor = '#2563EB';
  else if (/(castanh|marrom)/.test(text)) hairColor = '#8B4513';
  else if (/(preto|negr)/.test(text)) hairColor = '#1E293B';

  let hairStyle: QuimeAvatarConfig['hairStyle'] = HAIR_STYLES[(seed >> 4) % HAIR_STYLES.length].id;
  if (/(boné|chapéu|chapeu|boina)/.test(text)) hairStyle = 'cap';
  else if (/(rabo de cavalo|coque|trança)/.test(text)) hairStyle = 'ponytail';
  else if (/(longo|comprid|ondas)/.test(text)) hairStyle = 'long';
  else if (/(curto|channel|bob)/.test(text)) hairStyle = 'bob';

  let shirtColor = SHIRT_COLORS[(seed >> 6) % SHIRT_COLORS.length];
  if (/(vermelh|rubi|sangue)/.test(text)) shirtColor = '#EF4444';
  else if (/(azul|marinho|safira)/.test(text)) shirtColor = '#0EA5E9';
  else if (/(verde|esmeralda)/.test(text)) shirtColor = '#22C55E';
  else if (/(roxo|violeta)/.test(text)) shirtColor = '#8B5CF6';
  else if (/(preto|sombri|escuro)/.test(text)) shirtColor = '#334155';
  else if (/(branc|claro)/.test(text)) shirtColor = '#F8FAFC';

  const pantsColor = PANTS_COLORS[(seed >> 8) % PANTS_COLORS.length];
  const accentColor = ACCENT_COLORS[(seed >> 10) % ACCENT_COLORS.length];

  return {
    skinTone,
    hairStyle,
    hairColor,
    shirtColor,
    pantsColor,
    accentColor,
  };
}

interface CharacterQuimeSectionProps {
  note: VaultNote;
  profile: CharacterProfileData;
  onPatchProfile: (patch: Partial<CharacterProfileData>) => void;
}

export function CharacterQuimeSection({
  note,
  profile,
  onPatchProfile,
}: CharacterQuimeSectionProps) {
  const [collapsed, setCollapsed] = useState(true);
  const [pickerSlotIdx, setPickerSlotIdx] = useState<number | null>(null);
  const [pokeSearch, setPokeSearch] = useState('');

  const quime: CharacterQuimeConfig = profile.quime ?? {};
  const isActive = Boolean(quime.ativoEmQuime);
  const syncFields = quime.sincronizarCamposFicha !== false;
  const team = quime.pokemonTeam ?? [];
  const canBattle = quime.podeBatalhar ?? team.length > 0;
  const effectiveFollowerIndex: number | null =
    quime.followerIndex === null
      ? null
      : typeof quime.followerIndex === 'number'
        ? quime.followerIndex < team.length
          ? quime.followerIndex
          : team.length > 0
            ? 0
            : null
        : team.length > 0
          ? 0
          : null;

  const appearance = useMemo(
    () => quime.aparenciaQuime ?? deriveQuimeAppearanceFromNote(note),
    [quime.aparenciaQuime, note]
  );

  const patchQuime = (patch: Partial<CharacterQuimeConfig>) => {
    onPatchProfile({
      quime: {
        ...quime,
        ...patch,
      },
    });
  };

  const patchAppearance = (patch: Partial<Omit<QuimeAvatarConfig, 'trainerName'>>) => {
    patchQuime({
      aparenciaQuime: {
        ...appearance,
        ...patch,
      },
    });
  };

  const updateTeam = (nextTeam: CharacterQuimePokemonSlot[]) => {
    const nextPatch: Partial<CharacterQuimeConfig> = {
      pokemonTeam: nextTeam,
    };
    if (nextTeam.length > 0 && team.length === 0 && quime.podeBatalhar === undefined) {
      nextPatch.podeBatalhar = true;
    }
    if (nextTeam.length === 0) {
      nextPatch.podeBatalhar = false;
      nextPatch.followerIndex = null;
    } else if (
      typeof quime.followerIndex === 'number' &&
      quime.followerIndex >= nextTeam.length
    ) {
      nextPatch.followerIndex = 0;
    }
    patchQuime(nextPatch);
  };

  const handleAddPokemon = (speciesId: string) => {
    if (team.length >= 6) return;
    if (pickerSlotIdx !== null && pickerSlotIdx < team.length) {
      const next = team.map((slot, idx) =>
        idx === pickerSlotIdx ? { ...slot, speciesId } : slot
      );
      updateTeam(next);
    } else {
      const next: CharacterQuimePokemonSlot[] = [
        ...team,
        { speciesId, level: 12 },
      ];
      updateTeam(next);
    }
    setPickerSlotIdx(null);
    setPokeSearch('');
  };

  const handleMoveSlot = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= team.length) return;
    const next = [...team];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    let nextFollower = quime.followerIndex;
    if (effectiveFollowerIndex === idx) nextFollower = target;
    else if (effectiveFollowerIndex === target) nextFollower = idx;
    patchQuime({ pokemonTeam: next, followerIndex: nextFollower });
  };

  const filteredSpecies = useMemo(() => searchPokemonSpecies(pokeSearch, 30), [pokeSearch]);

  return (
    <section className="rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-hidden">
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-expanded={!collapsed}
        className="w-full flex items-center justify-between px-3.5 py-2 text-xs font-semibold text-[var(--cg-ink)] hover:bg-white/[0.03]"
      >
        <span className="inline-flex items-center gap-2">
          {collapsed ? (
            <ChevronRight className="w-4 h-4 text-[var(--cg-ink-muted)]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--cg-ink-muted)]" />
          )}
          <MapPin className="w-3.5 h-3.5 text-emerald-400" />
          <span>Quimê (Cidade)</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
              isActive
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                : 'bg-white/[0.04] text-[var(--cg-ink-muted)] border-[var(--cg-border)]'
            }`}
          >
            {isActive ? 'Ativo na cidade' : 'Inativo'}
          </span>
          {team.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-pink-500/15 text-pink-300 border border-pink-500/30">
              {team.length} Pokémon
            </span>
          )}
        </span>
      </button>

      {!collapsed && (
        <div className="p-3.5 pt-2.5 border-t border-[var(--cg-border)] space-y-4">
          {/* Ativar em Quimê + Sincronizar Ficha */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)]">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--cg-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => patchQuime({ ativoEmQuime: e.target.checked })}
                className="accent-emerald-500 w-4 h-4 rounded"
              />
              <span>Aparecer como habitante em Quimê</span>
            </label>

            <label className="inline-flex items-center gap-2 text-[11px] text-[var(--cg-ink-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={syncFields}
                onChange={(e) => patchQuime({ sincronizarCamposFicha: e.target.checked })}
                className="accent-pink-500 w-3.5 h-3.5 rounded"
              />
              <span>IA lê campos preenchidos da ficha</span>
            </label>
          </div>

          {/* Aparência Pixel-Art + Local Favorito */}
          <div className="grid grid-cols-1 md:grid-cols-[136px_1fr] gap-3 p-3 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)]">
            <div className="flex flex-col items-center justify-center gap-2 p-2.5 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)]">
              <div className="w-20 h-20 rounded-lg bg-slate-900/90 border border-white/10 flex items-center justify-center">
                <QuimeAvatarSvg avatar={appearance} size={64} />
              </div>
              <AccessibleTooltip content="Gerar cores e cabelo automaticamente a partir da ficha">
                <button
                  type="button"
                  onClick={() => patchQuime({ aparenciaQuime: deriveQuimeAppearanceFromNote(note) })}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-pink-500/15 hover:bg-pink-500/25 text-pink-200 border border-pink-500/30 transition-colors cursor-pointer"
                >
                  <Wand2 className="w-3 h-3" />
                  <span>Puxar da ficha</span>
                </button>
              </AccessibleTooltip>
            </div>

            <div className="space-y-2.5 text-[11px]">
              {/* Cabelo estilo */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[var(--cg-ink-muted)] font-semibold w-16">Cabelo:</span>
                {HAIR_STYLES.map((hs) => (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() => patchAppearance({ hairStyle: hs.id })}
                    className={`px-2 py-0.5 rounded border text-[11px] transition-colors ${
                      appearance.hairStyle === hs.id
                        ? 'bg-pink-500/20 border-pink-400 text-pink-100 font-semibold'
                        : 'bg-white/[0.03] border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    {hs.label}
                  </button>
                ))}
              </div>

              {/* Paletas */}
              {(
                [
                  { label: 'Pele', key: 'skinTone', colors: SKIN_TONES },
                  { label: 'Cor Cab.', key: 'hairColor', colors: HAIR_COLORS },
                  { label: 'Roupa 1', key: 'shirtColor', colors: SHIRT_COLORS },
                  { label: 'Roupa 2', key: 'pantsColor', colors: PANTS_COLORS },
                  { label: 'Detalhe', key: 'accentColor', colors: ACCENT_COLORS },
                ] as const
              ).map((row) => (
                <div key={row.key} className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[var(--cg-ink-muted)] font-semibold w-16">{row.label}:</span>
                  {row.colors.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => patchAppearance({ [row.key]: hex })}
                      aria-label={`${row.label} ${hex}`}
                      className={`w-4 h-4 rounded-sm border transition-transform ${
                        appearance[row.key] === hex
                          ? 'scale-125 border-white ring-1 ring-pink-400'
                          : 'border-white/20 hover:scale-110'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>

          {/* Local Favorito + Estilo de Fala + Regras Extras */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-[var(--cg-ink-muted)]">
                Local Favorito em Quimê
              </span>
              <select
                value={quime.localFavorito ?? 'praca_central'}
                onChange={(e) =>
                  patchQuime({ localFavorito: e.target.value as QuimeFavoriteLocation })
                }
                className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              >
                <optgroup label="Ruas e Zonas Abertas">
                  {QUIME_FAVORITE_LOCATIONS.filter((l) => l.group === 'Exterior').map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Dentro de Prédios">
                  {QUIME_FAVORITE_LOCATIONS.filter((l) => l.group === 'Interior').map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-[var(--cg-ink-muted)]">
                Estilo de Fala (opcional)
              </span>
              <input
                type="text"
                value={quime.estiloDeFala ?? ''}
                onChange={(e) => patchQuime({ estiloDeFala: e.target.value })}
                placeholder="Ex.: seco, irônico, carinhoso, gírias..."
                className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-[var(--cg-ink-muted)]">
                Regras Extras em Quimê (opcional)
              </span>
              <input
                type="text"
                value={quime.regrasExtrasQuime ?? ''}
                onChange={(e) => patchQuime({ regrasExtrasQuime: e.target.value })}
                placeholder="Ex.: fala pouco, nunca menciona tal segredo"
                className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              />
            </label>
          </div>

          {/* Time Pokémon (até 6 slots) */}
          <div className="p-3 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-xs font-bold text-[var(--cg-ink)]">
                  Time Pokémon ({team.length}/6)
                </span>
                {team.length > 0 && (
                  <button
                    type="button"
                    onClick={() => patchQuime({ followerIndex: null })}
                    className={`px-2 py-0.5 rounded text-[10px] border transition-colors ${
                      effectiveFollowerIndex === null
                        ? 'bg-slate-700 text-white border-slate-500 font-semibold'
                        : 'bg-white/[0.03] text-[var(--cg-ink-muted)] border-[var(--cg-border)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    Companheiro: Nenhum
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--cg-ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canBattle && team.length > 0}
                    disabled={team.length === 0}
                    onChange={(e) => patchQuime({ podeBatalhar: e.target.checked })}
                    className="accent-rose-500 w-3.5 h-3.5 rounded"
                  />
                  <Swords className="w-3 h-3 text-rose-400" />
                  <span>Pode batalhar</span>
                </label>

                {team.length < 6 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPickerSlotIdx(team.length);
                      setPokeSearch('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-500/35"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Adicionar</span>
                  </button>
                )}
              </div>
            </div>

            {team.length === 0 ? (
              <p className="text-[11px] text-[var(--cg-ink-muted)]">
                Nenhum Pokémon configurado. Adicione até 6 espécies oficiais do Poké Sabor para acompanhar este personagem e liberar batalhas em Quimê.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {team.map((slot, idx) => {
                  const sp = getPokemonSpeciesById(slot.speciesId);
                  const isFollower = effectiveFollowerIndex === idx;
                  return (
                    <div
                      key={`${slot.speciesId}-${idx}`}
                      className={`p-2 rounded-lg border flex flex-col gap-1.5 ${
                        isFollower
                          ? 'bg-pink-500/10 border-pink-400/50'
                          : 'bg-[var(--cg-surface)] border-[var(--cg-border)]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <AccessibleTooltip content="Trocar espécie">
                          <button
                            type="button"
                            aria-label="Trocar espécie"
                            onClick={() => {
                              setPickerSlotIdx(idx);
                              setPokeSearch('');
                            }}
                            className="w-10 h-10 rounded-md bg-slate-900/90 border border-white/10 flex items-center justify-center shrink-0 hover:border-pink-400/60 cursor-pointer"
                          >
                            {sp ? (
                              <img
                                src={getPokemonOfficialSpriteUrl(sp.dexNumber)}
                                alt={sp.name}
                                className="w-9 h-9 object-contain"
                                style={{ imageRendering: 'pixelated' }}
                              />
                            ) : (
                              <span className="text-[10px] text-slate-400">?</span>
                            )}
                          </button>
                        </AccessibleTooltip>

                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold text-[var(--cg-ink)] truncate">
                            {sp ? `#${String(sp.dexNumber).padStart(3, '0')} ${sp.name}` : slot.speciesId}
                          </div>
                          <input
                            type="text"
                            value={slot.nickname ?? ''}
                            onChange={(e) =>
                              updateTeam(
                                team.map((s, i) =>
                                  i === idx ? { ...s, nickname: e.target.value } : s
                                )
                              )
                            }
                            placeholder="Apelido opcional"
                            className="w-full mt-0.5 px-1.5 py-0.5 rounded text-[10px] bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                          />
                        </div>

                        <div className="flex flex-col gap-0.5">
                          <AccessibleTooltip
                            content={
                              isFollower
                                ? 'Companheiro ativo (clique para remover)'
                                : 'Escolher como companheiro em Quimê'
                            }
                          >
                            <button
                              type="button"
                              onClick={() =>
                                patchQuime({ followerIndex: isFollower ? null : idx })
                              }
                              aria-label="Definir Pokémon companheiro"
                              className={`p-1 rounded transition-colors cursor-pointer ${
                                isFollower
                                  ? 'text-pink-400 bg-pink-500/20'
                                  : 'text-[var(--text-secondary)] hover:text-pink-300'
                              }`}
                            >
                              <Heart className={`w-3.5 h-3.5 ${isFollower ? 'fill-pink-400' : ''}`} />
                            </button>
                          </AccessibleTooltip>
                          <AccessibleTooltip content="Remover do time">
                            <button
                              type="button"
                              onClick={() => updateTeam(team.filter((_, i) => i !== idx))}
                              aria-label="Remover Pokémon"
                              className="p-1 rounded text-[var(--text-secondary)] hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </AccessibleTooltip>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <label className="inline-flex items-center gap-1 text-[var(--cg-ink-muted)]">
                          <span>Nv.</span>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={slot.level}
                            onChange={(e) => {
                              const lv = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                              updateTeam(
                                team.map((s, i) => (i === idx ? { ...s, level: lv } : s))
                              );
                            }}
                            className="w-12 px-1.5 py-0.5 rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] font-mono"
                          />
                        </label>

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveSlot(idx, -1)}
                            aria-label="Mover para cima"
                            className="p-0.5 rounded border border-[var(--cg-border)] disabled:opacity-30 hover:bg-white/5"
                          >
                            <ChevronUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === team.length - 1}
                            onClick={() => handleMoveSlot(idx, 1)}
                            aria-label="Mover para baixo"
                            className="p-0.5 rounded border border-[var(--cg-border)] disabled:opacity-30 hover:bg-white/5"
                          >
                            <ChevronDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Seletor pesquisável de Pokémon */}
            {pickerSlotIdx !== null && (
              <div className="p-2.5 rounded-lg bg-[var(--cg-surface)] border border-pink-500/40 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={pokeSearch}
                      onChange={(e) => setPokeSearch(e.target.value)}
                      placeholder="Buscar Pokémon por nome, número (#025) ou tipo..."
                      autoFocus
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-md text-xs bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setPickerSlotIdx(null)}
                    className="px-2 py-1 rounded text-[11px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] border border-[var(--cg-border)]"
                  >
                    Fechar
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-1.5 max-h-44 overflow-y-auto pr-1">
                  {filteredSpecies.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => handleAddPokemon(sp.id)}
                      className="flex items-center gap-1.5 p-1.5 rounded-md bg-[var(--cg-bg)] hover:bg-pink-500/15 border border-[var(--cg-border)] hover:border-pink-400/50 text-left transition-colors"
                    >
                      <img
                        src={getPokemonOfficialSpriteUrl(sp.dexNumber)}
                        alt={sp.name}
                        className="w-7 h-7 object-contain shrink-0"
                        style={{ imageRendering: 'pixelated' }}
                      />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-[var(--cg-ink)] truncate">
                          {sp.name}
                        </div>
                        <div className="text-[9px] text-[var(--cg-ink-muted)]">
                          #{String(sp.dexNumber).padStart(3, '0')}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
