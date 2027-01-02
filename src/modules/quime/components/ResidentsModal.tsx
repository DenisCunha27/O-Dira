import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookUser,
  Search,
  Shirt,
  Sparkles,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { AiOptionalBanner } from '../../../shared/components/AiOptionalBanner';
import { composeCharacterWalkSheet } from '../characterComposer';
import { getTintedAsset } from '../hueCache';
import { AVAILABLE_CHARACTER_SHEETS, AVAILABLE_FACESET_SHEETS } from '../storage';
import type {
  LiteraryCharacterSummary,
  LiteraryResidentRecord,
  MzCharacterRef,
  MzFacesetRef,
} from '../types';
import { CharacterAppearanceStudio } from './MzPickers';
import { PixelIconButton } from './PixelUi';

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Gera uma aparência pixel determinística (sprite + faceset) a partir do ID da ficha literária
 * para que qualquer personagem já chegue na vila com um visual próprio sem configuração extra.
 */
export function buildDefaultResidentAppearance(characterId: string): {
  character: MzCharacterRef;
  face: MzFacesetRef;
} {
  const h = hashString(characterId);
  const sheetIdx = h % 2; // Actor1 ou People1 (humanos/personagens de vila)
  const charIndex = (h >>> 3) % 8;
  const charSheet = AVAILABLE_CHARACTER_SHEETS[sheetIdx] ?? AVAILABLE_CHARACTER_SHEETS[0];
  const faceSheet = AVAILABLE_FACESET_SHEETS[sheetIdx] ?? AVAILABLE_FACESET_SHEETS[0];
  return {
    character: {
      path: charSheet.path,
      index: charIndex,
    },
    face: {
      path: faceSheet.path,
      index: charIndex,
      isExpressionSheet: false,
    },
  };
}

function ResidentSpriteThumb({
  character,
  avatarUrl,
  altName,
}: {
  character: MzCharacterRef;
  avatarUrl?: string;
  altName: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    if (character.recipe?.enabled) {
      void composeCharacterWalkSheet(character.recipe).then((sheet) => {
        if (cancelled) return;
        const fw = sheet.width / 3;
        const fh = sheet.height / 4;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sheet, fw, 0, fw, fh, 0, 0, canvas.width, canvas.height);
      });
      return () => {
        cancelled = true;
      };
    }

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled) return;
      const fw = img.naturalWidth / 12;
      const fh = img.naturalHeight / 8;
      if (!fw || !fh) return;
      const src = getTintedAsset(
        `ch:${character.path}`,
        img,
        character.hue,
        character.saturation
      );
      const bc = character.index % 4;
      const br = Math.floor(character.index / 4);
      const sx = (bc * 3 + 1) * fw;
      const sy = br * 4 * fh;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, sx, sy, fw, fh, 0, 0, canvas.width, canvas.height);
    };
    img.src = character.path;

    return () => {
      cancelled = true;
    };
  }, [character]);

  return (
    <div className="relative w-11 h-11 shrink-0 quime-pixel-slot flex items-center justify-center overflow-hidden">
      <canvas
        ref={canvasRef}
        width={48}
        height={48}
        className="w-10 h-10 block"
        style={{ imageRendering: 'pixelated' }}
        aria-hidden="true"
      />
      {avatarUrl && !avatarFailed && (
        <img
          src={avatarUrl}
          alt={altName}
          onError={() => setAvatarFailed(true)}
          className="absolute bottom-0 right-0 w-4 h-4 object-cover border border-[#090705]"
        />
      )}
    </div>
  );
}

export interface ResidentsModalProps {
  currentMapId: string;
  currentMapName: string;
  mapNamesById: Record<string, string>;
  literaryCharacters: LiteraryCharacterSummary[];
  residents: LiteraryResidentRecord[];
  aiReady: boolean;
  aiDialogueEnabled: boolean;
  onToggleResidentInCurrentMap: (character: LiteraryCharacterSummary) => void;
  onUpdateResidentAppearance: (
    characterId: string,
    appearance: { character: MzCharacterRef; face?: MzFacesetRef }
  ) => void;
  onClose: () => void;
}

export function ResidentsModal({
  currentMapId,
  currentMapName,
  mapNamesById,
  literaryCharacters,
  residents,
  aiReady,
  aiDialogueEnabled,
  onToggleResidentInCurrentMap,
  onUpdateResidentAppearance,
  onClose,
}: ResidentsModalProps) {
  const [query, setQuery] = useState('');
  const [editingCharId, setEditingCharId] = useState<string | null>(null);

  const residentsByCharId = useMemo(() => {
    const map = new Map<string, LiteraryResidentRecord>();
    for (const r of residents) {
      map.set(r.characterId, r);
    }
    return map;
  }, [residents]);

  const activeInCurrentMapCount = useMemo(
    () => residents.filter((r) => r.mapId === currentMapId).length,
    [residents, currentMapId]
  );

  const filteredCharacters = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return literaryCharacters;
    return literaryCharacters.filter((c) => {
      const hay = `${c.name} ${c.summary} ${c.personality ?? ''} ${c.occupation ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [literaryCharacters, query]);

  const editingCharacter = useMemo(
    () => literaryCharacters.find((c) => c.id === editingCharId) ?? null,
    [editingCharId, literaryCharacters]
  );

  const editingResident = editingCharId ? residentsByCharId.get(editingCharId) : undefined;
  const editingAppearance = useMemo(() => {
    if (!editingCharId) return null;
    if (editingResident) {
      return {
        character: editingResident.character,
        face: editingResident.face,
      };
    }
    return buildDefaultResidentAppearance(editingCharId);
  }, [editingCharId, editingResident]);

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Moradores das Fichas Literárias"
      data-testid="quime-residents-modal"
    >
      <div className="w-full max-w-[440px] max-h-[86vh] quime-pixel-panel flex flex-col overflow-hidden text-amber-50">
        {/* Header */}
        <div className="h-10 px-3 border-b-2 border-[#090705] bg-[#120d0a] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            {editingCharacter ? (
              <PixelIconButton
                label="Voltar à lista de moradores"
                size="sm"
                onClick={() => setEditingCharId(null)}
              >
                <ArrowLeft className="w-[14px] h-[14px]" strokeWidth={2} />
              </PixelIconButton>
            ) : (
              <BookUser className="w-4 h-4 text-emerald-300 shrink-0" strokeWidth={2} />
            )}
            <span className="text-[11px] font-bold uppercase text-emerald-300 truncate">
              {editingCharacter
                ? `Visual: ${editingCharacter.name}`
                : `Moradores · ${currentMapName}`}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!editingCharacter && (
              <span
                className="px-1.5 py-0.5 quime-pixel-slot text-[9px] font-bold text-amber-200"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {activeInCurrentMapCount}/{literaryCharacters.length}
              </span>
            )}
            <PixelIconButton
              label="Fechar painel de moradores"
              size="sm"
              tooltipSide="left"
              onClick={onClose}
            >
              <X className="w-[14px] h-[14px]" strokeWidth={2} />
            </PixelIconButton>
          </div>
        </div>

        {/* Body */}
        {editingCharacter && editingAppearance ? (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-3">
            <div className="p-2 quime-pixel-panel-dark text-[10px] text-amber-200/85">
              Personalize o sprite pixel de <strong>{editingCharacter.name}</strong>. As alterações são salvas automaticamente para este morador.
            </div>
            <CharacterAppearanceStudio
              character={editingAppearance.character}
              face={editingAppearance.face}
              onChange={({ character, face }) =>
                onUpdateResidentAppearance(editingCharacter.id, { character, face })
              }
            />
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-2.5">
            <p className="text-[10px] text-amber-200/80 leading-relaxed">
              Traga personagens das suas fichas do <strong>Literário</strong> para caminhar por{' '}
              <strong>{currentMapName}</strong> e conversar com você.
            </p>

            {literaryCharacters.length > 3 && (
              <div className="relative flex items-center">
                <Search
                  className="w-3.5 h-3.5 text-amber-200/60 absolute left-2 pointer-events-none"
                  strokeWidth={2}
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="FILTRAR PERSONAGEM..."
                  aria-label="Filtrar personagens das fichas literárias"
                  className="w-full h-7 pl-7 pr-2 quime-pixel-input"
                />
              </div>
            )}

            {literaryCharacters.length === 0 ? (
              <div className="p-4 quime-pixel-panel-dark text-center flex flex-col items-center gap-2">
                <BookUser className="w-6 h-6 text-amber-300/60" strokeWidth={1.8} />
                <span className="text-[11px] font-bold uppercase text-amber-100">
                  Nenhuma ficha encontrada
                </span>
                <span className="text-[10px] text-amber-200/70 leading-relaxed">
                  Crie personagens na aba <strong>Personagens</strong> do módulo{' '}
                  <strong>Literário</strong> para trazê-los como moradores vivos no Quimê.
                </span>
              </div>
            ) : filteredCharacters.length === 0 ? (
              <div className="p-3 quime-pixel-panel-dark text-center text-[10px] text-amber-200/75">
                Nenhum personagem encontrado para &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {filteredCharacters.map((char) => {
                  const record = residentsByCharId.get(char.id);
                  const isInCurrentMap = record?.mapId === currentMapId;
                  const isInOtherMap = Boolean(record && record.mapId !== currentMapId);
                  const otherMapName =
                    record && isInOtherMap
                      ? mapNamesById[record.mapId] ?? record.mapId
                      : null;
                  const previewAppearance =
                    record ?? buildDefaultResidentAppearance(char.id);
                  const snippet =
                    char.personality || char.summary || char.occupation || 'Sem descrição na ficha';

                  return (
                    <div
                      key={char.id}
                      className={`p-2 flex items-center gap-2.5 ${
                        isInCurrentMap ? 'quime-pixel-slot-active' : 'quime-pixel-panel-dark'
                      }`}
                    >
                      <ResidentSpriteThumb
                        character={previewAppearance.character}
                        avatarUrl={char.avatarUrl}
                        altName={char.name}
                      />

                      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[11px] font-bold text-amber-50 truncate">
                            {char.name}
                          </span>
                          {isInCurrentMap && (
                            <span className="px-1 py-px bg-emerald-400 text-[#090705] text-[8px] font-bold uppercase shrink-0">
                              NA VILA
                            </span>
                          )}
                          {otherMapName && (
                            <span className="px-1 py-px quime-pixel-slot text-[8px] font-bold uppercase text-amber-200/80 truncate max-w-[110px]">
                              {otherMapName}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-amber-200/75 truncate">
                          {snippet}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <PixelIconButton
                          label={`Personalizar aparência pixel de ${char.name}`}
                          size="sm"
                          onClick={() => setEditingCharId(char.id)}
                        >
                          <Shirt className="w-[13px] h-[13px]" strokeWidth={2} />
                        </PixelIconButton>

                        <button
                          type="button"
                          onClick={() => onToggleResidentInCurrentMap(char)}
                          aria-label={
                            isInCurrentMap
                              ? `Remover ${char.name} de ${currentMapName}`
                              : `Colocar ${char.name} como morador em ${currentMapName}`
                          }
                          data-testid={`quime-resident-toggle-${char.id}`}
                          className={`h-7 px-2 inline-flex items-center gap-1 text-[9px] font-bold uppercase cursor-pointer ${
                            isInCurrentMap
                              ? 'quime-pixel-btn quime-pixel-btn-danger'
                              : 'quime-pixel-btn quime-pixel-btn-active'
                          }`}
                        >
                          {isInCurrentMap ? (
                            <>
                              <UserMinus className="w-3 h-3" strokeWidth={2} />
                              <span>Remover</span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3 h-3" strokeWidth={2} />
                              <span>{isInOtherMap ? 'Mover' : 'Chamar'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* AI Dialogue Status */}
            <div className="pt-1 border-t-2 border-[#3c2d21]">
              {aiReady ? (
                <div className="px-2 py-1.5 quime-pixel-panel-dark flex items-center gap-2 text-[9px] text-emerald-300">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                  <span>
                    {aiDialogueEnabled
                      ? 'IA ativa: moradores respondem usando os dados da ficha literária.'
                      : 'IA configurada (pausada no botão de faísca da barra).'}
                  </span>
                </div>
              ) : (
                <AiOptionalBanner
                  compact
                  message="Configure a IA para diálogos vivos com suas fichas (falas offline funcionam normalmente)."
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
