import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  DoorOpen,
  FolderOpen,
  Loader2,
  Lock,
  LockOpen,
  MessageSquare,
  PhoneCall,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { QuimeAvatarConfig } from '../../../../core/types/vault';
import { DEFAULT_QUIME_AVATAR, QuimeAvatarSvg } from '../../quime/QuimeAvatarSvg';
import { casualSfx } from '../../../../shared/utils/casualAudio';
import {
  BUILDING_RESIDENTS,
  advanceToNextVisitor,
  calculateShiftRank,
  createShift,
  evaluateVisitorDecision,
  type NeighborShiftState,
  type ResidentAppearance,
  type ShiftVisitor,
} from '../../../../shared/utils/neighborLogic';
import { generateAiJson, generateAiText, useAiAvailability } from '../../../../services/aiService';
import { parseNeighborProfileJson } from '../../../../shared/utils/aiJsonLogic';
import { AccessibleTooltip } from '../../../../shared/ui';
import { GameAiToggle } from '../../shared/GameAiToggle';
import {
  QUIME_PALETTE,
  QUIME_PIXEL_FONT_STACK,
  coloredOutlineFor,
  hexWithAlpha,
  hueShiftShade,
} from '../../quime/quimePixelSystem';
import { PixelBadge, PixelButton, PixelPanel } from '../../quime/QuimePixelUi';

export interface NotMyNeighborGameProps {
  shiftsCleared: number;
  onShiftCleared: (shiftNumber: number) => void;
  playerAvatar?: QuimeAvatarConfig;
  inWorld?: boolean;
  onExit?: () => void;
}

const ACCESSORY_LABEL: Record<ResidentAppearance['accessory'], string> = {
  nenhum: 'Nenhum',
  oculos: 'Óculos',
  chapeu: 'Chapéu',
  boina: 'Boina',
  brinco: 'Brinco',
};

const FEATURE_LABEL: Record<ResidentAppearance['facialFeature'], string> = {
  nenhum: 'Nenhum',
  bigode: 'Bigode',
  pinta: 'Pinta',
  cicatriz: 'Cicatriz',
  barba: 'Barba',
};

function ResidentPortraitSvg({
  appearance,
  size = 160,
  dimmed = false,
  sabotageDark = false,
}: {
  appearance: ResidentAppearance;
  size?: number;
  dimmed?: boolean;
  sabotageDark?: boolean;
}) {
  const {
    skinColor,
    hairColor,
    hairStyle,
    eyeColor,
    eyeAnomaly = 'normal',
    accessory,
    facialFeature,
    shirtColor,
    mouthAnomaly = 'normal',
  } = appearance;

  const skin = skinColor;
  const skinDark = hueShiftShade(skin, -0.26);
  const skinHi = hueShiftShade(skin, 0.2);
  const skinInk = coloredOutlineFor(skin);

  const hair = hairColor;
  const hairDark = hueShiftShade(hair, -0.32);
  const hairHi = hueShiftShade(hair, 0.28);
  const hairInk = coloredOutlineFor(hair);

  const shirt = shirtColor;
  const shirtDark = hueShiftShade(shirt, -0.28);
  const shirtInk = coloredOutlineFor(shirt);

  const scleraCol = QUIME_PALETTE.uiCream;
  const pupilCol = QUIME_PALETTE.inkDeep;
  const irisCol = eyeAnomaly === 'vermelho' ? QUIME_PALETTE.uiRose : eyeColor;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      shapeRendering="crispEdges"
      role="img"
      aria-label="Retrato do visitante"
      className={`shrink-0 ${dimmed ? 'opacity-70' : ''}`}
      style={{ imageRendering: 'pixelated' }}
    >
      {/* Moldura pixelada do olho magico / retrato */}
      <rect x="0" y="0" width="32" height="32" fill={QUIME_PALETTE.inkDeep} />
      <rect x="1" y="1" width="30" height="30" fill={QUIME_PALETTE.dirt[0]} />
      <rect x="2" y="2" width="28" height="28" fill="#1F2420" />
      {/* Halo sutil de lanterna em degraus pixelados atras da cabeca */}
      <rect x="5" y="4" width="22" height="23" fill={sabotageDark ? '#1A1C1E' : '#262D27'} />
      <rect x="7" y="6" width="18" height="19" fill={sabotageDark ? '#202226' : '#2F3830'} />

      {/* Cabelo de fundo */}
      {hairStyle === 'ondulado' && (
        <g>
          <rect x="8" y="6" width="16" height="17" fill={hairInk} />
          <rect x="9" y="7" width="14" height="15" fill={hairDark} />
          <rect x="8" y="12" width="2" height="10" fill={hair} />
          <rect x="22" y="12" width="2" height="10" fill={hair} />
        </g>
      )}
      {hairStyle === 'coque' && (
        <g>
          <rect x="13" y="3" width="6" height="4" fill={hairInk} />
          <rect x="14" y="4" width="4" height="3" fill={hair} />
          <rect x="14" y="4" width="2" height="1" fill={hairHi} />
        </g>
      )}

      {/* Busto / Camisa com gola social */}
      <rect x="6" y="23" width="20" height="7" fill={shirtInk} />
      <rect x="7" y="24" width="18" height="6" fill={shirt} />
      <rect x="7" y="27" width="18" height="3" fill={shirtDark} />
      {/* Gola */}
      <rect x="13" y="23" width="6" height="4" fill={QUIME_PALETTE.uiCream} />
      <rect x="14" y="27" width="4" height="2" fill={QUIME_PALETTE.uiCream} />
      <rect x="15" y="27" width="2" height="3" fill={QUIME_PALETTE.uiMuted} />

      {/* Pescoco + sombra do queixo */}
      <rect x="13" y="19" width="6" height="5" fill={skinInk} />
      <rect x="14" y="19" width="4" height="5" fill={skin} />
      <rect x="14" y="20" width="4" height="2" fill={skinDark} />

      {/* Orelhas */}
      <rect x="8" y="13" width="2" height="3" fill={skinInk} />
      <rect x="9" y="13" width="1" height="2" fill={skin} />
      <rect x="22" y="13" width="2" height="3" fill={skinInk} />
      <rect x="22" y="13" width="1" height="2" fill={skin} />
      {accessory === 'brinco' && (
        <g>
          <rect x="8" y="16" width="2" height="2" fill={QUIME_PALETTE.uiGold} />
          <rect x="22" y="16" width="2" height="2" fill={QUIME_PALETTE.uiGold} />
        </g>
      )}

      {/* Cabeca (silhueta pixelada com sel-out colorido) */}
      <rect x="10" y="6" width="12" height="15" fill={skinInk} />
      <rect x="9" y="8" width="14" height="11" fill={skinInk} />
      <rect x="11" y="7" width="10" height="13" fill={skin} />
      <rect x="10" y="9" width="12" height="9" fill={skin} />
      <rect x="11" y="18" width="10" height="2" fill={skinDark} />
      {/* Brilho sutil na testa/bochecha */}
      <rect x="12" y="8" width="3" height="1" fill={skinHi} />
      <rect x="11" y="15" width="2" height="1" fill={hexWithAlpha(QUIME_PALETTE.uiRose, 0.25)} />
      <rect x="19" y="15" width="2" height="1" fill={hexWithAlpha(QUIME_PALETTE.uiRose, 0.25)} />

      {/* Cabelo frontal */}
      {hairStyle === 'curto' && (
        <g>
          <rect x="10" y="5" width="12" height="4" fill={hairInk} />
          <rect x="9" y="7" width="14" height="3" fill={hairInk} />
          <rect x="11" y="6" width="10" height="3" fill={hair} />
          <rect x="10" y="8" width="12" height="2" fill={hair} />
          <rect x="12" y="6" width="6" height="1" fill={hairHi} />
        </g>
      )}
      {hairStyle === 'franja' && (
        <g>
          <rect x="9" y="5" width="14" height="5" fill={hairInk} />
          <rect x="10" y="6" width="12" height="4" fill={hair} />
          <rect x="11" y="10" width="2" height="2" fill={hair} />
          <rect x="15" y="10" width="3" height="2" fill={hair} />
          <rect x="19" y="10" width="2" height="2" fill={hair} />
          <rect x="12" y="6" width="7" height="1" fill={hairHi} />
        </g>
      )}
      {hairStyle === 'ondulado' && (
        <g>
          <rect x="9" y="5" width="14" height="5" fill={hairInk} />
          <rect x="10" y="6" width="12" height="3" fill={hair} />
          <rect x="10" y="9" width="2" height="4" fill={hair} />
          <rect x="20" y="9" width="2" height="4" fill={hair} />
          <rect x="12" y="6" width="6" height="1" fill={hairHi} />
        </g>
      )}
      {hairStyle === 'coque' && (
        <g>
          <rect x="10" y="6" width="12" height="3" fill={hairInk} />
          <rect x="11" y="7" width="10" height="2" fill={hair} />
          <rect x="13" y="7" width="5" height="1" fill={hairHi} />
        </g>
      )}

      {/* Barba */}
      {facialFeature === 'barba' && (
        <g>
          <rect x="10" y="16" width="12" height="5" fill={hairInk} />
          <rect x="11" y="16" width="10" height="4" fill={hair} />
          <rect x="12" y="19" width="8" height="2" fill={hairDark} />
        </g>
      )}

      {/* Sobrancelhas */}
      <rect x="11" y="11" width="4" height="1" fill={hairInk} />
      <rect x="17" y="11" width="4" height="1" fill={hairInk} />

      {/* Olhos & Anomalias */}
      {eyeAnomaly === 'oco' ? (
        <g>
          <rect x="11" y="12" width="4" height="3" fill={QUIME_PALETTE.inkDeep} />
          <rect x="17" y="12" width="4" height="3" fill={QUIME_PALETTE.inkDeep} />
        </g>
      ) : eyeAnomaly === 'desalinhado' ? (
        <g>
          <rect x="11" y="11" width="4" height="3" fill={scleraCol} />
          <rect x="12" y="12" width="2" height="2" fill={irisCol} />
          <rect x="13" y="12" width="1" height="1" fill={pupilCol} />
          <rect x="17" y="14" width="4" height="3" fill={scleraCol} />
          <rect x="18" y="15" width="2" height="2" fill={irisCol} />
          <rect x="19" y="15" width="1" height="1" fill={pupilCol} />
        </g>
      ) : (
        <g>
          <rect x="11" y="12" width="4" height="3" fill={scleraCol} />
          <rect x="12" y="12" width="2" height="2" fill={irisCol} />
          <rect x="13" y="13" width="1" height="1" fill={pupilCol} />
          <rect x="17" y="12" width="4" height="3" fill={scleraCol} />
          <rect x="18" y="12" width="2" height="2" fill={irisCol} />
          <rect x="19" y="13" width="1" height="1" fill={pupilCol} />
        </g>
      )}

      {/* Nariz discreto */}
      <rect x="15" y="14" width="2" height="2" fill={skinDark} />

      {/* Pinta, Cicatriz, Bigode */}
      {facialFeature === 'pinta' && <rect x="19" y="17" width="1" height="1" fill={QUIME_PALETTE.inkDeep} />}
      {facialFeature === 'cicatriz' && (
        <g>
          <rect x="11" y="15" width="1" height="1" fill={QUIME_PALETTE.uiRose} />
          <rect x="12" y="16" width="1" height="1" fill={QUIME_PALETTE.fire[1]} />
          <rect x="13" y="17" width="1" height="1" fill={QUIME_PALETTE.uiRose} />
        </g>
      )}
      {facialFeature === 'bigode' && (
        <g>
          <rect x="12" y="16" width="8" height="2" fill={hairInk} />
          <rect x="13" y="16" width="6" height="1" fill={hair} />
        </g>
      )}

      {/* Boca & Anomalias */}
      {mouthAnomaly === 'sem_boca' ? null : mouthAnomaly === 'sorriso_largo' ? (
        <g>
          <rect x="11" y="17" width="10" height="3" fill={QUIME_PALETTE.inkDeep} />
          <rect x="12" y="18" width="2" height="1" fill={scleraCol} />
          <rect x="15" y="18" width="2" height="1" fill={scleraCol} />
          <rect x="18" y="18" width="2" height="1" fill={scleraCol} />
        </g>
      ) : (
        <rect x="14" y="18" width="4" height="1" fill={QUIME_PALETTE.inkUmber} />
      )}

      {/* Acessorios (Oculos, Chapeu, Boina) */}
      {accessory === 'oculos' && (
        <g>
          <rect x="10" y="11" width="5" height="4" fill={hexWithAlpha(QUIME_PALETTE.water[4], 0.25)} />
          <rect x="17" y="11" width="5" height="4" fill={hexWithAlpha(QUIME_PALETTE.water[4], 0.25)} />
          <rect x="10" y="11" width="5" height="1" fill={QUIME_PALETTE.inkDeep} />
          <rect x="10" y="14" width="5" height="1" fill={QUIME_PALETTE.inkDeep} />
          <rect x="10" y="11" width="1" height="4" fill={QUIME_PALETTE.inkDeep} />
          <rect x="14" y="11" width="1" height="4" fill={QUIME_PALETTE.inkDeep} />
          <rect x="17" y="11" width="5" height="1" fill={QUIME_PALETTE.inkDeep} />
          <rect x="17" y="14" width="5" height="1" fill={QUIME_PALETTE.inkDeep} />
          <rect x="17" y="11" width="1" height="4" fill={QUIME_PALETTE.inkDeep} />
          <rect x="21" y="11" width="1" height="4" fill={QUIME_PALETTE.inkDeep} />
          <rect x="15" y="12" width="2" height="1" fill={QUIME_PALETTE.inkDeep} />
          <rect x="11" y="12" width="1" height="1" fill={scleraCol} />
          <rect x="18" y="12" width="1" height="1" fill={scleraCol} />
        </g>
      )}
      {accessory === 'chapeu' && (
        <g>
          <rect x="10" y="2" width="12" height="5" fill={QUIME_PALETTE.inkDeep} />
          <rect x="11" y="3" width="10" height="4" fill={QUIME_PALETTE.stone[1]} />
          <rect x="11" y="6" width="10" height="1" fill={QUIME_PALETTE.uiAmber} />
          <rect x="6" y="7" width="20" height="2" fill={QUIME_PALETTE.inkDeep} />
          <rect x="7" y="7" width="18" height="1" fill={QUIME_PALETTE.stone[2]} />
        </g>
      )}
      {accessory === 'boina' && (
        <g>
          <rect x="8" y="4" width="15" height="4" fill={QUIME_PALETTE.inkWine} />
          <rect x="9" y="5" width="13" height="2" fill={QUIME_PALETTE.fire[1]} />
          <rect x="11" y="5" width="6" height="1" fill={QUIME_PALETTE.uiRose} />
          <rect x="15" y="3" width="2" height="1" fill={QUIME_PALETTE.inkWine} />
        </g>
      )}

      {/* Borda interna do olho magico + vinheta dramatica nas quinas */}
      <rect x="2" y="2" width="2" height="2" fill={QUIME_PALETTE.inkDeep} />
      <rect x="28" y="2" width="2" height="2" fill={QUIME_PALETTE.inkDeep} />
      <rect x="2" y="28" width="2" height="2" fill={QUIME_PALETTE.inkDeep} />
      <rect x="28" y="28" width="2" height="2" fill={QUIME_PALETTE.inkDeep} />
      {sabotageDark && (
        <rect x="2" y="2" width="28" height="28" fill={hexWithAlpha(QUIME_PALETTE.night[0], 0.56)} />
      )}
      <rect x="1" y="1" width="30" height="1" fill={QUIME_PALETTE.dirt[2]} />
      <rect x="1" y="30" width="30" height="1" fill={QUIME_PALETTE.inkUmber} />
    </svg>
  );
}

function SecurityBoothHeader({
  avatar,
  inWorld,
  doorState,
  peepholeActive,
  onExit,
}: {
  avatar: QuimeAvatarConfig;
  inWorld?: boolean;
  doorState: 'locked' | 'open' | 'alarm';
  peepholeActive: boolean;
  onExit?: () => void;
}) {
  return (
    <div
      className="quime-pixel-ui flex flex-wrap items-center justify-between gap-3 px-3.5 py-2 border-b-[3px]"
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.dirt[0],
        borderColor: QUIME_PALETTE.dirt[2],
        color: QUIME_PALETTE.uiCream,
        imageRendering: 'pixelated',
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        {/* Vinheta Pixel do Quartinho */}
        <div
          className="flex items-center gap-2 px-2 py-1 border-2"
          style={{
            backgroundColor: QUIME_PALETTE.inkDeep,
            borderColor: QUIME_PALETTE.dirt[2],
            boxShadow: `2px 2px 0 ${QUIME_PALETTE.inkUmber}`,
          }}
        >
          <QuimeAvatarSvg avatar={avatar} facing="right" size={32} />
          <div className="h-7 w-[2px]" style={{ backgroundColor: QUIME_PALETTE.dirt[1] }} aria-hidden="true" />
          <div className="flex items-center gap-1.5" title="Porta e Olho Mágico da Casa Misteriosa">
            <svg
              width="24"
              height="28"
              viewBox="0 0 12 14"
              shapeRendering="crispEdges"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect x="0" y="0" width="12" height="14" fill={QUIME_PALETTE.inkUmber} />
              <rect x="1" y="1" width="10" height="12" fill={QUIME_PALETTE.dirt[2]} />
              <rect x="2" y="2" width="8" height="4" fill={QUIME_PALETTE.dirt[1]} />
              <rect x="2" y="8" width="8" height="4" fill={QUIME_PALETTE.dirt[1]} />
              <rect
                x="5"
                y="3"
                width="2"
                height="2"
                fill={
                  doorState === 'alarm'
                    ? QUIME_PALETTE.uiRose
                    : peepholeActive
                      ? QUIME_PALETTE.uiGold
                      : QUIME_PALETTE.inkDeep
                }
              />
              <rect x="8" y="7" width="1" height="2" fill={QUIME_PALETTE.uiAmber} />
            </svg>
            <PixelBadge
              tone={doorState === 'alarm' ? 'rose' : doorState === 'open' ? 'emerald' : 'gold'}
            >
              {doorState === 'open' ? (
                <LockOpen className="w-3 h-3" />
              ) : (
                <Lock className="w-3 h-3" />
              )}
              <span>
                {doorState === 'alarm'
                  ? 'ALARME'
                  : doorState === 'open'
                    ? 'DESTRANCADA'
                    : 'TRANCADA'}
              </span>
            </PixelBadge>
          </div>
        </div>

        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider truncate" style={{ color: QUIME_PALETTE.uiGold }}>
            {inWorld
              ? 'Quimê · Casa Misteriosa · Quartinho de Segurança'
              : 'Quartinho de Segurança · Casa Misteriosa de Quimê'}
          </div>
          <div className="text-xs font-bold truncate" style={{ color: QUIME_PALETTE.uiCream }}>
            Porteiro: {avatar.trainerName || 'Viajante'}
          </div>
        </div>
      </div>

      {onExit && (
        <PixelButton tone="wood" size="xs" onClick={onExit}>
          <DoorOpen className="w-3.5 h-3.5" />
          <span>Voltar à Casa Misteriosa</span>
        </PixelButton>
      )}
    </div>
  );
}

export function NotMyNeighborGame({
  shiftsCleared,
  onShiftCleared,
  playerAvatar,
  inWorld = false,
  onExit,
}: NotMyNeighborGameProps) {
  const activeAvatar = playerAvatar ?? DEFAULT_QUIME_AVATAR;
  const [shift, setShift] = useState<NeighborShiftState>(() => ({
    ...createShift(1),
    status: 'title',
  }));
  const [drawerTab, setDrawerTab] = useState<'moradores' | 'lista'>('moradores');
  const [selectedFloor, setSelectedFloor] = useState<number>(1);
  const [phoneLog, setPhoneLog] = useState<string | null>(null);
  const [dialogText, setDialogText] = useState<string | null>(null);
  const [checks, setChecks] = useState({ rosto: false, id: false, selo: false, lista: false });
  const [stampState, setStampState] = useState<{ kind: 'APROVADO' | 'NEGADO'; seq: number } | null>(null);
  const [comparedResidentId, setComparedResidentId] = useState<string | null>(null);
  const [inspectLens, setInspectLens] = useState(false);
  const { available: aiAvailable } = useAiAvailability();
  const [aiGemmaEnabled, setAiGemmaEnabled] = useState(false);
  const [nightmareMode, setNightmareMode] = useState(false);
  const [escapedImpostorPending, setEscapedImpostorPending] = useState(false);
  const [sabotageLights, setSabotageLights] = useState(false);
  const [invasionCountdown, setInvasionCountdown] = useState<number | null>(null);

  useEffect(() => {
    if (invasionCountdown === null) return;
    if (invasionCountdown <= 0) {
      setInvasionCountdown(null);
      setSabotageLights(false);
      casualSfx.jumpscare();
      setShift((prev) => ({ ...prev, status: 'jumpscare' }));
      return;
    }
    const id = window.setTimeout(() => {
      setInvasionCountdown((prev) => (prev === null ? null : Math.max(0, Number((prev - 0.1).toFixed(1)))));
    }, 100);
    return () => window.clearTimeout(id);
  }, [invasionCountdown]);
  const [aiLoading, setAiLoading] = useState(false);
  const [customQuestion, setCustomQuestion] = useState('');
  const [customQuestionsLeft, setCustomQuestionsLeft] = useState(2);
  const [qaLog, setQaLog] = useState<Array<{ q: string; a: string }>>([]);
  const aiAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
    };
  }, []);

  const visitor = shift.visitors[shift.currentIndex];
  const floorResidents = useMemo(
    () => BUILDING_RESIDENTS.filter((r) => r.floor === selectedFloor),
    [selectedFloor]
  );
  const comparedResident = useMemo(
    () => BUILDING_RESIDENTS.find((r) => r.id === comparedResidentId) ?? null,
    [comparedResidentId]
  );

  // Subtle visual clues derived deterministically from the presented document & portrait
  const documentClues = useMemo(() => {
    if (!visitor) {
      return {
        hasInkSmudge: false,
        idPatternOdd: false,
        aptMismatch: false,
        isExpiredDoc: false,
        validityDate: '12/1956',
        hasPortraitAnomaly: false,
      };
    }
    const hasInkSmudge = !visitor.document.hasValidSeal;
    const idPatternOdd = !/^DDD-\d{4}$/.test(visitor.document.shownIdNumber);
    const isExpiredDoc = hasInkSmudge || idPatternOdd;
    const seedNum = visitor.document.shownIdNumber.charCodeAt(visitor.document.shownIdNumber.length - 1) || 5;
    const validityDate = isExpiredDoc
      ? `${String((seedNum % 9) + 1).padStart(2, '0')}/1954`
      : `${String((seedNum % 11) + 1).padStart(2, '0')}/1957`;
    const hasPortraitAnomaly =
      (visitor.appearance.eyeAnomaly && visitor.appearance.eyeAnomaly !== 'normal') ||
      (visitor.appearance.mouthAnomaly && visitor.appearance.mouthAnomaly !== 'normal');
    const aptMismatch = comparedResident
      ? comparedResident.apartment !== visitor.document.shownApartment ||
        comparedResident.idNumber !== visitor.document.shownIdNumber ||
        comparedResident.name !== visitor.document.shownName
      : false;
    return {
      hasInkSmudge,
      idPatternOdd,
      aptMismatch,
      isExpiredDoc,
      validityDate,
      hasPortraitAnomaly: Boolean(hasPortraitAnomaly),
    };
  }, [visitor, comparedResident]);

  const requestVisitorAiGreeting = async (targetVisitor: ShiftVisitor | undefined) => {
    aiAbortRef.current?.abort();
    if (!targetVisitor || !aiGemmaEnabled || !aiAvailable) return;
    const ctrl = new AbortController();
    aiAbortRef.current = ctrl;
    setAiLoading(true);
    try {
      const resident = BUILDING_RESIDENTS.find((r) => r.id === targetVisitor.residentId);
      const prompt = [
        `Gere uma saudação e álibi curtos (em português, estilo 1955) de um visitante na portaria.`,
        `Nome no documento: ${targetVisitor.document.shownName}. Apartamento: ${targetVisitor.document.shownApartment}.`,
        `Motivo informado: ${targetVisitor.document.entryPassReason}. Profissão real do morador: ${resident?.occupation ?? 'Desconhecida'}.`,
        targetVisitor.isDoppelganger
          ? `Segredo: é um doppelgänger tentando se passar pelo morador (anomalias: ${targetVisitor.anomalies.join(', ') || 'sutil'}). Seja sutilmente estranho sem confessar.`
          : `É o morador verdadeiro voltando para casa.`,
        `Responda APENAS JSON válido: {"greeting":"...","alibi":"..."}`,
      ].join('\n');
      const res = await generateAiJson(
        {
          prompt,
          systemPrompt: 'Você interpreta personagens de mistério em 1955 em um prédio vigiado pelo D.D.D.',
          temperature: 0.7,
          maxOutputTokens: 200,
          signal: ctrl.signal,
        },
        parseNeighborProfileJson
      );
      if (!ctrl.signal.aborted && res.data) {
        setDialogText(`${res.data.greeting} ${res.data.alibi !== res.data.greeting ? res.data.alibi : ''}`.trim());
      }
    } catch {
      // fallback to deterministic greeting silently
    } finally {
      if (!ctrl.signal.aborted) setAiLoading(false);
    }
  };

  const handleCustomInterrogation = async () => {
    const trimmed = customQuestion.trim();
    if (!trimmed || !visitor || shift.status !== 'inspecting' || !aiGemmaEnabled || !aiAvailable) return;
    if (customQuestionsLeft <= 0 || aiLoading) return;
    aiAbortRef.current?.abort();
    const ctrl = new AbortController();
    aiAbortRef.current = ctrl;
    setAiLoading(true);
    try {
      const resident = BUILDING_RESIDENTS.find((r) => r.id === visitor.residentId);
      const prompt = [
        `Você está na portaria de um prédio em 1955 respondendo ao porteiro em até 2 frases curtas (português).`,
        `Identidade apresentada: ${visitor.document.shownName}, Apto ${visitor.document.shownApartment}. Motivo: ${visitor.document.entryPassReason}.`,
        `Profissão do morador oficial: ${resident?.occupation ?? 'Desconhecida'}.`,
        visitor.isDoppelganger
          ? `Você é um impostor/doppelgänger (falhas: ${visitor.anomalies.join(', ')}). Nunca confesse diretamente, mas dê uma resposta levemente nervosa, vaga ou contraditória.`
          : `Você é o morador real. Responda com naturalidade e coerência.`,
        `Pergunta do porteiro: "${trimmed}"`,
      ].join('\n');
      const res = await generateAiText({
        prompt,
        temperature: 0.7,
        maxOutputTokens: 150,
        signal: ctrl.signal,
      });
      if (!ctrl.signal.aborted) {
        setQaLog((prev) => [...prev, { q: trimmed, a: res.text.slice(0, 260) }]);
        setCustomQuestion('');
        setCustomQuestionsLeft((n) => Math.max(0, n - 1));
        casualSfx.click();
      }
    } catch {
      // keep question if failed
    } finally {
      if (!ctrl.signal.aborted) setAiLoading(false);
    }
  };

  const startNewShift = (shiftNumber: number) => {
    aiAbortRef.current?.abort();
    const fresh = createShift(shiftNumber);
    setShift({ ...fresh, status: 'inspecting' });
    setPhoneLog(null);
    setChecks({ rosto: false, id: false, selo: false, lista: false });
    setStampState(null);
    setComparedResidentId(null);
    setQaLog([]);
    setCustomQuestion('');
    setCustomQuestionsLeft(2);
    setAiLoading(false);
    setDialogText(fresh.visitors[0]?.greeting || null);
    casualSfx.switch();
    void requestVisitorAiGreeting(fresh.visitors[0]);
  };

  const handleCallApartment = () => {
    if (!visitor || shift.status !== 'inspecting') return;
    setShift((prev) => ({ ...prev, inspectedPhone: true }));
    setPhoneLog(visitor.phoneResponse.text);
    casualSfx.click();
  };

  const handleAskVisitor = () => {
    if (!visitor || shift.status !== 'inspecting') return;
    setShift((prev) => ({ ...prev, askedQuestion: true }));
    setDialogText(visitor.questionAnswer);
    casualSfx.click();
  };

  const handleDecision = (decision: 'allow' | 'ddd') => {
    if (!visitor || shift.status !== 'inspecting') return;
    setStampState((prev) => ({
      kind: decision === 'allow' ? 'APROVADO' : 'NEGADO',
      seq: (prev?.seq ?? 0) + 1,
    }));
    const next = evaluateVisitorDecision(shift, decision);
    if (nightmareMode && decision === 'allow' && visitor.isDoppelganger) {
      setEscapedImpostorPending(true);
      setShift({ ...next, status: 'resolved_ok' });
      casualSfx.defeat();
      return;
    }
    setShift(next);
    if (next.status === 'jumpscare') {
      casualSfx.jumpscare();
    } else if (decision === 'ddd' && visitor.isDoppelganger) {
      casualSfx.check();
    } else if (decision === 'allow' && !visitor.isDoppelganger) {
      casualSfx.match();
    } else {
      casualSfx.defeat();
    }
  };

  const handleNextVisitor = () => {
    aiAbortRef.current?.abort();
    const next = advanceToNextVisitor(shift);
    setShift(next);
    setPhoneLog(null);
    setStampState(null);
    setComparedResidentId(null);
    setQaLog([]);
    setCustomQuestion('');
    setCustomQuestionsLeft(2);
    setAiLoading(false);
    setChecks({ rosto: false, id: false, selo: false, lista: false });
    if (escapedImpostorPending && next.status !== 'shift_complete') {
      setEscapedImpostorPending(false);
      setSabotageLights(true);
      setInvasionCountdown(3.0);
      casualSfx.defeat();
    }
    if (next.status === 'shift_complete') {
      casualSfx.victory();
      onShiftCleared(next.shiftNumber);
    } else {
      const nextVisitor = next.visitors[next.currentIndex];
      setDialogText(nextVisitor?.greeting || null);
      casualSfx.switch();
      void requestVisitorAiGreeting(nextVisitor);
    }
  };

  const doorState: 'locked' | 'open' | 'alarm' =
    invasionCountdown !== null || shift.status === 'jumpscare' || shift.status === 'resolved_ddd'
      ? 'alarm'
      : shift.status === 'resolved_ok'
        ? 'open'
        : 'locked';

  if (shift.status === 'title') {
    return (
      <div
        className="quime-pixel-ui quime-pixel-shell h-full flex flex-col"
        style={{
          fontFamily: QUIME_PIXEL_FONT_STACK,
          backgroundColor: QUIME_PALETTE.uiBg,
          color: QUIME_PALETTE.uiCream,
          imageRendering: 'pixelated',
        }}
      >
        <SecurityBoothHeader
          avatar={activeAvatar}
          inWorld={inWorld}
          doorState="locked"
          peepholeActive={false}
          onExit={onExit}
        />
        <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <PixelPanel tone="wood" className="max-w-lg w-full space-y-4">
            <div className="space-y-2">
              <PixelBadge tone="gold">
                QUARTINHO DE SEGURANÇA · CASA MISTERIOSA · D.D.D. 1955
              </PixelBadge>
              <h2 className="text-xl sm:text-2xl font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiCream }}>
                Três Batidinhas Na Porta
              </h2>
              <p className="text-xs leading-relaxed" style={{ color: QUIME_PALETTE.uiMuted }}>
                Do quartinho de segurança da Casa Misteriosa, confira pelo olho mágico o rosto na janela,
                a identidade, o selo D.D.D. e a Lista de Hoje antes de destrancar a porta. Se algo estiver
                errado, ligue para o apartamento ou acione a emergência.
              </p>
            </div>

            <div
              className="flex items-center justify-between text-xs border-y-2 py-2.5 tabular-nums"
              style={{ borderColor: QUIME_PALETTE.dirt[2], color: QUIME_PALETTE.uiMuted }}
            >
              <span>
                Turnos concluídos: <strong style={{ color: QUIME_PALETTE.uiGold }}>{shiftsCleared}</strong>
              </span>
              <span>8 Moradores · 4 Andares</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <PixelButton
                data-start="true"
                tone="gold"
                size="md"
                className="flex-1 min-w-[200px]"
                onClick={() => startNewShift(Math.max(1, shiftsCleared + 1))}
              >
                <Play className="w-4 h-4" />
                <span>Iniciar Turno {Math.max(1, shiftsCleared + 1)}</span>
              </PixelButton>
              {onExit && (
                <PixelButton tone="default" size="md" onClick={onExit}>
                  <DoorOpen className="w-4 h-4" />
                  <span>Sair do Quartinho</span>
                </PixelButton>
              )}
            </div>
          </PixelPanel>
        </div>
      </div>
    );
  }

  return (
    <div
      className="quime-pixel-ui quime-pixel-shell flex flex-col h-full"
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.uiBg,
        color: QUIME_PALETTE.uiCream,
        imageRendering: 'pixelated',
      }}
    >
      <SecurityBoothHeader
        avatar={activeAvatar}
        inWorld={inWorld}
        doorState={doorState}
        peepholeActive={shift.status === 'inspecting'}
        onExit={onExit}
      />

      {/* Compact Shift Strip */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b-[3px] text-xs shrink-0 tabular-nums"
        style={{
          backgroundColor: QUIME_PALETTE.uiSurface,
          borderColor: QUIME_PALETTE.dirt[1],
        }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <PixelBadge tone="gold">Turno {shift.shiftNumber}</PixelBadge>
          <span className="text-[11px]" style={{ color: QUIME_PALETTE.uiCream }}>
            Visitante {Math.min(shift.currentIndex + 1, shift.visitors.length)}/{shift.visitors.length}
          </span>
          <span className="text-[11px] font-bold" style={{ color: QUIME_PALETTE.uiEmerald }}>
            Acertos: {shift.correctCount}
          </span>
          {shift.wronglyDeniedCount > 0 && (
            <span className="text-[11px] font-bold" style={{ color: QUIME_PALETTE.uiRose }}>
              Erros: {shift.wronglyDeniedCount}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AccessibleTooltip
            title="Modo Pesadelo / Invasão"
            content="Se um impostor passar, ele retorna no próximo turno sabotando luzes/interfone com contagem de 3s para travar a blindagem!"
            side="bottom"
          >
            <PixelButton
              tone={nightmareMode ? 'rose' : 'default'}
              active={nightmareMode}
              size="xs"
              aria-pressed={nightmareMode}
              onClick={() => setNightmareMode((v) => !v)}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Pesadelo: {nightmareMode ? 'On' : 'Off'}</span>
            </PixelButton>
          </AccessibleTooltip>
          <GameAiToggle
            enabled={aiGemmaEnabled}
            onChange={setAiGemmaEnabled}
            compact
          />
          {invasionCountdown !== null && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.inkWine, 0.9) }}
            >
              <PixelPanel tone="rose" className="w-full max-w-md text-center space-y-4">
                <div className="text-[10px] tracking-widest uppercase" style={{ color: QUIME_PALETTE.uiRose }}>
                  ALERTA D.D.D. · SABOTAGEM DE LUZES E INTERFONE
                </div>
                <h3 className="text-xl font-bold uppercase" style={{ color: QUIME_PALETTE.uiCream }}>
                  IMPOSTOR RETORNANDO!
                </h3>
                <div className="text-3xl font-bold tabular-nums" style={{ color: QUIME_PALETTE.uiRose }}>
                  {invasionCountdown.toFixed(1)}s
                </div>
                <PixelButton
                  tone="rose"
                  size="md"
                  className="w-full py-3"
                  onClick={() => {
                    setInvasionCountdown(null);
                    setSabotageLights(false);
                    casualSfx.check();
                    setDialogText('Blindagem travada a tempo! O impostor foi repelido pelo D.D.D.');
                  }}
                >
                  TRAVAR BLINDAGEM (LOCKDOWN)
                </PixelButton>
              </PixelPanel>
            </div>
          )}
          {sabotageLights && invasionCountdown === null && (
            <PixelBadge tone="rose">INTERFONE INSTÁVEL</PixelBadge>
          )}
          {false && (
            <button type="button" disabled={!aiAvailable} onClick={() => setAiGemmaEnabled((v) => !v)}>
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          )}
          <PixelButton tone="default" size="xs" onClick={() => startNewShift(shift.shiftNumber)}>
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reiniciar</span>
          </PixelButton>
        </div>
      </div>

      {/* Main Split: Left Inspection Booth Window + Right Reference Dossier */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {/* Booth Window & Controls */}
        <div
          className="lg:col-span-7 flex flex-col p-4 gap-3 border-b-[3px] lg:border-b-0 lg:border-r-[3px] overflow-y-auto quime-pixel-scroll"
          style={{
            backgroundColor: QUIME_PALETTE.uiBg,
            borderColor: QUIME_PALETTE.dirt[1],
          }}
        >
          {shift.status === 'jumpscare' ? (
            <PixelPanel tone="rose" className="flex-1 flex flex-col items-center justify-center text-center gap-4 p-6">
              <AlertTriangle className="w-12 h-12" style={{ color: QUIME_PALETTE.uiRose }} />
              {visitor && <ResidentPortraitSvg appearance={visitor.appearance} size={148} sabotageDark />}
              <div className="space-y-1 max-w-md">
                <h3 className="text-xl font-bold uppercase" style={{ color: QUIME_PALETTE.uiRose }}>
                  INVASÃO NO PRÉDIO!
                </h3>
                <p className="text-xs" style={{ color: QUIME_PALETTE.uiCream }}>{shift.lastFeedback}</p>
              </div>
              <PixelButton
                data-start="true"
                tone="rose"
                size="md"
                onClick={() => startNewShift(shift.shiftNumber)}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Tentar Turno Novamente</span>
              </PixelButton>
            </PixelPanel>
          ) : shift.status === 'shift_complete' ? (
            <PixelPanel tone="emerald" className="flex-1 flex flex-col items-center justify-center text-center gap-4 p-6">
              <CheckCircle2 className="w-12 h-12" style={{ color: QUIME_PALETTE.uiEmerald }} />
              <div className="space-y-1">
                <h3 className="text-xl font-bold uppercase" style={{ color: QUIME_PALETTE.uiEmerald }}>
                  Turno {shift.shiftNumber} Concluído · Nota {calculateShiftRank(shift)}
                </h3>
                <p className="text-xs" style={{ color: QUIME_PALETTE.uiCream }}>
                  Doppelgängers barrados: {shift.doppelgangersCaught} · Moradores barrados por engano:{' '}
                  {shift.wronglyDeniedCount}
                </p>
              </div>
              <PixelButton
                data-start="true"
                tone="emerald"
                size="md"
                onClick={() => startNewShift(shift.shiftNumber + 1)}
              >
                <Play className="w-4 h-4" />
                <span>Próximo Turno ({shift.shiftNumber + 1})</span>
              </PixelButton>
            </PixelPanel>
          ) : (
            <>
              {/* Security Window + Visitor Document */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
                {/* Glass Window */}
                <PixelPanel
                  tone="wood"
                  noPadding
                  className="sm:col-span-5 flex flex-col items-center justify-center p-3.5 relative"
                  style={{ backgroundColor: QUIME_PALETTE.inkDeep }}
                >
                  <div className="w-full flex items-center justify-between text-[10px] mb-2" style={{ color: QUIME_PALETTE.uiGold }}>
                    <span>OLHO MÁGICO · JANELA</span>
                    <PixelButton
                      tone={inspectLens ? 'gold' : 'default'}
                      active={inspectLens}
                      size="xs"
                      onClick={() => setInspectLens((v) => !v)}
                    >
                      {inspectLens ? 'Lupa ON' : 'Lupa'}
                    </PixelButton>
                  </div>
                  {visitor && (
                    <div className={`flex items-center justify-center gap-2 ${comparedResident ? 'flex-row' : 'flex-col'}`}>
                      <div className="flex flex-col items-center">
                        <ResidentPortraitSvg
                          appearance={visitor.appearance}
                          size={comparedResident ? 116 : 164}
                          dimmed={shift.status !== 'inspecting'}
                          sabotageDark={sabotageLights}
                        />
                        {comparedResident && (
                          <span className="mt-1 text-[9px]" style={{ color: QUIME_PALETTE.uiMuted }}>VISITANTE</span>
                        )}
                      </div>
                      {comparedResident && (
                        <div className="flex flex-col items-center">
                          <div className="relative">
                            <ResidentPortraitSvg appearance={comparedResident.appearance} size={116} />
                            <PixelButton
                              tone="rose"
                              size="xs"
                              onClick={() => setComparedResidentId(null)}
                              className="absolute -top-1.5 -right-1.5 px-1.5 py-0.5"
                              title="Fechar comparação"
                            >
                              X
                            </PixelButton>
                          </div>
                          <span className="mt-1 text-[9px] truncate max-w-[116px]" style={{ color: QUIME_PALETTE.uiGold }}>
                            FICHA: {comparedResident.name.split(' ')[0]}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                  {shift.status !== 'inspecting' && (
                    <div className="mt-2 text-xs font-bold text-center" style={{ color: QUIME_PALETTE.uiGold }}>
                      {shift.status === 'resolved_ok'
                        ? 'Porta liberada.'
                        : 'Protocolo D.D.D. acionado.'}
                    </div>
                  )}
                </PixelPanel>

                {/* Presented Documents */}
                <div className="sm:col-span-7 flex flex-col justify-between gap-3">
                  {visitor && (
                    <PixelPanel
                      tone="wood"
                      className="relative overflow-hidden space-y-2.5"
                      style={{ backgroundColor: '#262018' }}
                    >
                      <style>{`
                        @keyframes dddStampSlam {
                          0% { transform: scale(2.15) rotate(-22deg); opacity: 0; }
                          65% { transform: scale(0.94) rotate(-11deg); opacity: 1; }
                          100% { transform: scale(1) rotate(-12deg); opacity: 1; }
                        }
                      `}</style>

                      {/* Pixel Coffee Ring & Ink Stain Clues (zero blur / zero rounded-full) */}
                      <div
                        className="pointer-events-none absolute top-1 right-1 w-10 h-10 border-[3px] opacity-30"
                        style={{ borderColor: QUIME_PALETTE.dirt[3] }}
                        aria-hidden="true"
                      />
                      {documentClues.hasInkSmudge && (
                        <svg
                          width="56"
                          height="24"
                          viewBox="0 0 14 6"
                          shapeRendering="crispEdges"
                          className="pointer-events-none absolute top-8 right-6 opacity-80"
                          aria-hidden="true"
                        >
                          <rect x="2" y="1" width="9" height="3" fill={QUIME_PALETTE.inkWine} />
                          <rect x="4" y="0" width="5" height="5" fill={QUIME_PALETTE.inkWine} />
                          <rect x="0" y="2" width="3" height="2" fill={QUIME_PALETTE.inkDeep} />
                          <rect x="10" y="3" width="3" height="2" fill={QUIME_PALETTE.inkDeep} />
                        </svg>
                      )}

                      {/* Animated Physical Rubber Stamp Slam */}
                      {stampState && (
                        <div
                          key={stampState.seq}
                          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
                        >
                          <div
                            style={{
                              animation: 'dddStampSlam 260ms steps(4) forwards',
                              backgroundColor:
                                stampState.kind === 'APROVADO'
                                  ? hexWithAlpha('#133126', 0.92)
                                  : hexWithAlpha(QUIME_PALETTE.inkWine, 0.92),
                              borderColor:
                                stampState.kind === 'APROVADO' ? QUIME_PALETTE.uiEmerald : QUIME_PALETTE.uiRose,
                              color:
                                stampState.kind === 'APROVADO' ? QUIME_PALETTE.uiEmerald : QUIME_PALETTE.uiRose,
                              boxShadow: `4px 4px 0 ${QUIME_PALETTE.inkDeep}`,
                            }}
                            className="px-4 py-1.5 border-4 font-bold tracking-[0.2em] text-lg uppercase"
                          >
                            {stampState.kind}
                          </div>
                        </div>
                      )}

                      <div
                        className="flex items-center justify-between border-b-2 pb-2 relative gap-2"
                        style={{ borderColor: QUIME_PALETTE.dirt[2] }}
                      >
                        <span className="text-[11px] font-bold tracking-wider" style={{ color: QUIME_PALETTE.uiGold }}>
                          IDENTIDADE APRESENTADA
                        </span>
                        <div className="flex items-center gap-1.5">
                          {/* Selo D.D.D. 16x16 crispEdges */}
                          <svg
                            width="20"
                            height="20"
                            viewBox="0 0 16 16"
                            shapeRendering="crispEdges"
                            aria-hidden="true"
                            className="shrink-0"
                          >
                            {visitor.document.hasValidSeal ? (
                              <g>
                                <rect x="3" y="1" width="10" height="14" fill={QUIME_PALETTE.uiEmerald} />
                                <rect x="1" y="3" width="14" height="10" fill={QUIME_PALETTE.uiEmerald} />
                                <rect x="3" y="3" width="10" height="10" fill="#133126" />
                                <rect x="5" y="6" width="6" height="4" fill={QUIME_PALETTE.uiEmerald} />
                              </g>
                            ) : (
                              <g>
                                <rect x="2" y="2" width="12" height="12" fill={QUIME_PALETTE.inkWine} />
                                <rect x="4" y="4" width="2" height="2" fill={QUIME_PALETTE.uiRose} />
                                <rect x="10" y="4" width="2" height="2" fill={QUIME_PALETTE.uiRose} />
                                <rect x="7" y="7" width="2" height="2" fill={QUIME_PALETTE.uiRose} />
                                <rect x="4" y="10" width="2" height="2" fill={QUIME_PALETTE.uiRose} />
                                <rect x="10" y="10" width="2" height="2" fill={QUIME_PALETTE.uiRose} />
                              </g>
                            )}
                          </svg>
                          <span
                            className="text-[10px] font-bold"
                            style={{
                              color: visitor.document.hasValidSeal ? QUIME_PALETTE.uiEmerald : QUIME_PALETTE.uiRose,
                            }}
                          >
                            {visitor.document.hasValidSeal ? 'SELO D.D.D. VÁLIDO' : 'SELO AUSENTE / BORRADO'}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-2 gap-x-2 text-xs relative">
                        <div>
                          <div className="text-[10px]" style={{ color: QUIME_PALETTE.uiMuted }}>Nome</div>
                          <div className="font-bold text-xs" style={{ color: QUIME_PALETTE.uiCream }}>
                            {visitor.document.shownName}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px]" style={{ color: QUIME_PALETTE.uiMuted }}>Apartamento</div>
                          <div className="font-bold text-xs" style={{ color: QUIME_PALETTE.uiGold }}>
                            Apto {visitor.document.shownApartment}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px]" style={{ color: QUIME_PALETTE.uiMuted }}>Validade</div>
                          <div
                            className="font-bold text-xs"
                            style={{
                              color:
                                inspectLens && documentClues.isExpiredDoc
                                  ? QUIME_PALETTE.uiRose
                                  : documentClues.isExpiredDoc
                                    ? QUIME_PALETTE.uiAmber
                                    : QUIME_PALETTE.uiEmerald,
                              textDecoration: inspectLens && documentClues.isExpiredDoc ? 'underline' : undefined,
                            }}
                          >
                            {documentClues.validityDate}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px]" style={{ color: QUIME_PALETTE.uiMuted }}>Nº Registro</div>
                          <div
                            className="font-bold text-xs"
                            style={{
                              color:
                                inspectLens && (documentClues.idPatternOdd || documentClues.aptMismatch)
                                  ? QUIME_PALETTE.uiRose
                                  : QUIME_PALETTE.uiCream,
                              textDecoration:
                                inspectLens && (documentClues.idPatternOdd || documentClues.aptMismatch)
                                  ? 'underline'
                                  : undefined,
                            }}
                          >
                            {visitor.document.shownIdNumber}
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <div className="text-[10px]" style={{ color: QUIME_PALETTE.uiMuted }}>Motivo</div>
                          <div className="truncate text-[11px]" style={{ color: QUIME_PALETTE.uiCream }}>
                            {visitor.document.entryPassReason}
                          </div>
                        </div>
                      </div>

                      {inspectLens && (
                        <div
                          className="pt-2 border-t-2 flex flex-wrap gap-1.5 text-[10px]"
                          style={{ borderColor: QUIME_PALETTE.dirt[2] }}
                        >
                          <PixelBadge tone={documentClues.hasInkSmudge ? 'rose' : 'emerald'}>
                            {documentClues.hasInkSmudge ? 'Pista: borrão no selo' : 'Selo nítido'}
                          </PixelBadge>
                          <PixelBadge tone={documentClues.isExpiredDoc ? 'rose' : 'emerald'}>
                            {documentClues.isExpiredDoc
                              ? `Validade vencida (${documentClues.validityDate})`
                              : `Validade OK (${documentClues.validityDate})`}
                          </PixelBadge>
                          <PixelBadge tone={documentClues.idPatternOdd ? 'rose' : 'default'}>
                            {documentClues.idPatternOdd ? 'Pista: formato ID atípico' : 'Padrão ID DDD-####'}
                          </PixelBadge>
                          {documentClues.hasPortraitAnomaly && (
                            <PixelBadge tone="rose">Lupa: traço facial anômalo!</PixelBadge>
                          )}
                          {comparedResident && (
                            <PixelBadge tone={documentClues.aptMismatch ? 'rose' : 'emerald'}>
                              {documentClues.aptMismatch
                                ? 'Divergência c/ Ficha selecionada!'
                                : 'Dados batem c/ Ficha'}
                            </PixelBadge>
                          )}
                        </div>
                      )}
                    </PixelPanel>
                  )}

                  {/* Speech & Phone Transcript */}
                  <PixelPanel tone="default" className="space-y-2 text-xs">
                    {dialogText && (
                      <p className="leading-relaxed" style={{ color: QUIME_PALETTE.uiCream }}>
                        <span className="font-bold" style={{ color: QUIME_PALETTE.uiGold }}>Visitante: </span>
                        {dialogText}
                        {aiLoading && (
                          <Loader2 className="inline-block w-3 h-3 ml-1.5 animate-spin" style={{ color: QUIME_PALETTE.uiGold }} />
                        )}
                      </p>
                    )}
                    {qaLog.map((entry, idx) => (
                      <div key={idx} className="border-t-2 pt-1.5 space-y-0.5" style={{ borderColor: QUIME_PALETTE.uiBorderMid }}>
                        <p style={{ color: QUIME_PALETTE.uiMuted }}>
                          <span className="font-bold" style={{ color: QUIME_PALETTE.uiCream }}>Você: </span>
                          {entry.q}
                        </p>
                        <p style={{ color: QUIME_PALETTE.uiCream }}>
                          <span className="font-bold" style={{ color: QUIME_PALETTE.uiGold }}>Visitante: </span>
                          {entry.a}
                        </p>
                      </div>
                    ))}
                    {phoneLog && (
                      <p className="border-t-2 pt-2 leading-relaxed" style={{ borderColor: QUIME_PALETTE.uiBorderMid, color: QUIME_PALETTE.uiSky }}>
                        <span className="font-bold">Interfone: </span>
                        {phoneLog}
                      </p>
                    )}
                    {shift.status !== 'inspecting' && (
                      <p className="border-t-2 pt-2 font-bold" style={{ borderColor: QUIME_PALETTE.uiBorderMid, color: QUIME_PALETTE.uiGold }}>
                        {shift.lastFeedback}
                      </p>
                    )}

                    {aiGemmaEnabled && aiAvailable && shift.status === 'inspecting' && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleCustomInterrogation();
                        }}
                        className="flex items-center gap-1.5 pt-2 border-t-2"
                        style={{ borderColor: QUIME_PALETTE.uiBorderMid }}
                      >
                        <input
                          type="text"
                          value={customQuestion}
                          onChange={(e) => setCustomQuestion(e.target.value)}
                          disabled={customQuestionsLeft <= 0 || aiLoading}
                          maxLength={140}
                          placeholder={
                            customQuestionsLeft > 0
                              ? `Pergunta livre ao visitante (${customQuestionsLeft} restantes)...`
                              : 'Limite de perguntas atingido'
                          }
                          className="flex-1 min-w-0 px-2.5 py-1.5 border-2 text-xs focus:outline-none disabled:opacity-50"
                          style={{
                            fontFamily: QUIME_PIXEL_FONT_STACK,
                            backgroundColor: QUIME_PALETTE.inkDeep,
                            borderColor: QUIME_PALETTE.uiBorderMid,
                            color: QUIME_PALETTE.uiCream,
                          }}
                        />
                        <PixelButton
                          type="submit"
                          tone="gold"
                          size="xs"
                          disabled={customQuestionsLeft <= 0 || aiLoading || !customQuestion.trim()}
                        >
                          {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                          <span>Perguntar</span>
                        </PixelButton>
                      </form>
                    )}
                  </PixelPanel>
                </div>
              </div>

              {/* Interactive Inspection Checklist (Security Desk Pad) */}
              <PixelPanel tone="default" className="space-y-2">
                <div className="flex items-center justify-between text-[10px]" style={{ color: QUIME_PALETTE.uiMuted }}>
                  <span>PRANCHETA DE CONFERÊNCIA</span>
                  <span>Marque o que já verificou na Pasta / Lista</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ['rosto', 'Aparência'],
                      ['id', 'Nº Registro & Apto'],
                      ['selo', 'Selo D.D.D.'],
                      ['lista', 'Lista de Hoje'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 px-2.5 py-2 border-2 text-[11px] cursor-pointer"
                      style={{
                        backgroundColor: checks[key] ? '#133126' : QUIME_PALETTE.inkDeep,
                        borderColor: checks[key] ? QUIME_PALETTE.uiEmerald : QUIME_PALETTE.uiBorderMid,
                        color: checks[key] ? QUIME_PALETTE.uiEmerald : QUIME_PALETTE.uiCream,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checks[key]}
                        onChange={(e) =>
                          setChecks((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="accent-emerald-500"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </PixelPanel>

              {/* Booth Action Desk */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t-2"
                style={{ borderColor: QUIME_PALETTE.dirt[1] }}
              >
                <div className="flex items-center gap-2">
                  <PixelButton
                    tone="sky"
                    size="sm"
                    disabled={shift.status !== 'inspecting'}
                    onClick={handleCallApartment}
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Ligar pro Apto</span>
                  </PixelButton>
                  <PixelButton
                    tone="default"
                    size="sm"
                    disabled={shift.status !== 'inspecting'}
                    onClick={handleAskVisitor}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Interrogar</span>
                  </PixelButton>
                </div>

                {shift.status === 'inspecting' ? (
                  <div className="flex items-center gap-2">
                    <PixelButton tone="emerald" size="md" onClick={() => handleDecision('allow')}>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Deixar Entrar</span>
                    </PixelButton>
                    <PixelButton tone="rose" size="md" onClick={() => handleDecision('ddd')}>
                      <ShieldAlert className="w-4 h-4" />
                      <span>Acionar D.D.D.</span>
                    </PixelButton>
                  </div>
                ) : (
                  <PixelButton tone="gold" size="md" onClick={handleNextVisitor}>
                    <span>
                      {shift.currentIndex + 1 >= shift.visitors.length
                        ? 'Finalizar Turno'
                        : 'Chamar Próximo'}
                    </span>
                  </PixelButton>
                )}
              </div>
            </>
          )}
        </div>

        {/* Right Side: Reference Folder & Today's Entry List */}
        <div
          className="lg:col-span-5 flex flex-col min-h-0 p-4 gap-3"
          style={{ backgroundColor: QUIME_PALETTE.uiSurface }}
        >
          <div className="flex items-center gap-2">
            <PixelButton
              tone={drawerTab === 'moradores' ? 'gold' : 'default'}
              active={drawerTab === 'moradores'}
              size="xs"
              className="flex-1"
              onClick={() => setDrawerTab('moradores')}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Pasta de Moradores</span>
            </PixelButton>
            <PixelButton
              tone={drawerTab === 'lista' ? 'gold' : 'default'}
              active={drawerTab === 'lista'}
              size="xs"
              className="flex-1"
              onClick={() => setDrawerTab('lista')}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Lista de Hoje ({shift.todayListIds.length})</span>
            </PixelButton>
          </div>

          {drawerTab === 'moradores' ? (
            <>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4].map((floor) => (
                  <PixelButton
                    key={floor}
                    tone={selectedFloor === floor ? 'gold' : 'default'}
                    active={selectedFloor === floor}
                    size="xs"
                    className="flex-1"
                    onClick={() => setSelectedFloor(floor)}
                  >
                    {floor}º Andar
                  </PixelButton>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto quime-pixel-scroll space-y-2.5 pr-1">
                {floorResidents.map((res) => {
                  const isComparing = comparedResidentId === res.id;
                  return (
                    <PixelPanel
                      key={res.id}
                      tone={isComparing ? 'gold' : 'default'}
                      noPadding
                      className="flex items-center gap-3 p-2.5"
                    >
                      <ResidentPortraitSvg appearance={res.appearance} size={84} />
                      <div className="min-w-0 flex-1 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-bold text-xs truncate" style={{ color: QUIME_PALETTE.uiCream }}>
                            {res.name}
                          </div>
                          <PixelButton
                            tone={isComparing ? 'gold' : 'default'}
                            active={isComparing}
                            size="xs"
                            onClick={() =>
                              setComparedResidentId((prev) => (prev === res.id ? null : res.id))
                            }
                          >
                            {isComparing ? 'Comparando' : 'Comparar foto'}
                          </PixelButton>
                        </div>
                        <div className="text-[11px]" style={{ color: QUIME_PALETTE.uiGold }}>
                          Apto {res.apartment} · {res.idNumber}
                        </div>
                        <div className="text-[10px]" style={{ color: QUIME_PALETTE.uiMuted }}>{res.occupation}</div>
                        <div className="text-[10px]" style={{ color: QUIME_PALETTE.uiMuted }}>
                          Acessório:{' '}
                          <span style={{ color: QUIME_PALETTE.uiCream }}>
                            {ACCESSORY_LABEL[res.appearance.accessory]}
                          </span>{' '}
                          · Traço:{' '}
                          <span style={{ color: QUIME_PALETTE.uiCream }}>
                            {FEATURE_LABEL[res.appearance.facialFeature]}
                          </span>
                        </div>
                      </div>
                    </PixelPanel>
                  );
                })}
              </div>
            </>
          ) : (
            <PixelPanel tone="default" className="flex-1 overflow-y-auto quime-pixel-scroll space-y-2">
              <div className="text-xs font-bold border-b-2 pb-2" style={{ borderColor: QUIME_PALETTE.dirt[2], color: QUIME_PALETTE.uiGold }}>
                MORADORES ESPERADOS HOJE
              </div>
              {shift.todayListIds.map((id) => {
                const res = BUILDING_RESIDENTS.find((r) => r.id === id);
                if (!res) return null;
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between py-1.5 border-b text-xs"
                    style={{ borderColor: QUIME_PALETTE.uiBorderDark }}
                  >
                    <span className="font-bold" style={{ color: QUIME_PALETTE.uiCream }}>{res.name}</span>
                    <span className="text-[11px]" style={{ color: QUIME_PALETTE.uiMuted }}>
                      Apto {res.apartment} · {res.idNumber}
                    </span>
                  </div>
                );
              })}
              <p className="text-[10px] pt-2" style={{ color: QUIME_PALETTE.uiMuted }}>
                Qualquer visitante cujo nome não esteja nesta lista é suspeito.
              </p>
            </PixelPanel>
          )}
        </div>
      </div>
    </div>
  );
}
