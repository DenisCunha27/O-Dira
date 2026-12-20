import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  DoorOpen,
  Eraser,
  Flame,
  Gamepad2,
  Gift,
  ImagePlus,
  Lamp,
  Music2,
  PartyPopper,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Star,
  Users,
  UtensilsCrossed,
  Wind,
  Wrench,
} from 'lucide-react';
import {
  calculatePizzeriaStats,
  createDefaultCustomPizzeria,
  CUSTOM_OFFICE_COL,
  CUSTOM_OFFICE_ROW,
  PIZZERIA_THEMES,
  PIZZERIA_TILE_PALETTE,
  type CustomPizzeriaConfig,
  type PizzeriaThemeId,
  type PizzeriaTileType,
} from '../../../../shared/utils/fnafLogic';
import { AccessibleTooltip } from '../../../../shared/ui';
import {
  QUIME_PALETTE,
  QUIME_PIXEL_FONT_STACK,
  hexWithAlpha,
  hueShiftShade,
  pxOutlineRect,
  pxPixelCircle,
  pxRect,
  pxShadowOval,
  pxStepHalo,
  setupCrispContext,
} from '../../quime/quimePixelSystem';
import { PixelBadge, PixelButton, PixelPanel, PixelProgressBar } from '../../quime/QuimePixelUi';

interface PizzeriaChaosEvent {
  kind: 'inspection' | 'malfunction';
  title: string;
  desc: string;
  actionLabel: string;
}

interface FnafPizzeriaBuilderProps {
  config: CustomPizzeriaConfig;
  onChange: (next: CustomPizzeriaConfig) => void;
  onPlayCustomPizzeria: () => void;
}

type DecorItemId =
  | 'party_tables'
  | 'balloons'
  | 'neon_sign'
  | 'star_carpet'
  | 'fazbear_statue'
  | 'jukebox';

interface DecorItemSpec {
  id: DecorItemId;
  label: string;
  color: string;
  funBonus: number;
  atmoBonus: number;
}

const DECOR_ITEMS: DecorItemSpec[] = [
  { id: 'party_tables', label: 'Mesas de Festa', color: '#F59E0B', funBonus: 6, atmoBonus: 4 },
  { id: 'balloons', label: 'Arco de Balões', color: '#EC4899', funBonus: 7, atmoBonus: 5 },
  { id: 'neon_sign', label: 'Letreiro Neon', color: '#38BDF8', funBonus: 4, atmoBonus: 9 },
  { id: 'star_carpet', label: 'Tapete Estrelado', color: '#A855F7', funBonus: 3, atmoBonus: 8 },
  { id: 'fazbear_statue', label: 'Estátua Fazbear', color: '#EAB308', funBonus: 8, atmoBonus: 6 },
  { id: 'jukebox', label: 'Caixa de Som', color: '#34D399', funBonus: 7, atmoBonus: 5 },
];

const DECOR_STORAGE_KEY = 'odira_fnaf_pizzeria_decor_v1';

function loadSavedDecor(): DecorItemId[] {
  try {
    const raw = localStorage.getItem(DECOR_STORAGE_KEY);
    if (!raw) return ['party_tables', 'balloons', 'neon_sign'];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return ['party_tables', 'balloons'];
    return parsed.filter((item): item is DecorItemId =>
      DECOR_ITEMS.some((d) => d.id === item)
    );
  } catch {
    return ['party_tables', 'balloons'];
  }
}

interface AnimatedGuest {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  shirtColor: string;
  hatColor: string;
  hasBalloon: boolean;
  speed: number;
  pauseTimer: number;
  phase: number;
}

function getTileIcon(type: PizzeriaTileType) {
  switch (type) {
    case 'stage':
      return <Sparkles className="w-4 h-4" />;
    case 'pirate_cove':
      return <ShieldAlert className="w-4 h-4" />;
    case 'prize_corner':
      return <Gift className="w-4 h-4" />;
    case 'arcade':
      return <Gamepad2 className="w-4 h-4" />;
    case 'kitchen':
      return <UtensilsCrossed className="w-4 h-4" />;
    case 'vent':
      return <Wind className="w-4 h-4" />;
    case 'office':
      return <DoorOpen className="w-4 h-4" />;
    case 'empty':
      return <Eraser className="w-3.5 h-3.5" />;
    default:
      return <Building2 className="w-4 h-4" />;
  }
}

function getDecorIcon(id: DecorItemId) {
  switch (id) {
    case 'party_tables':
      return <UtensilsCrossed className="w-3.5 h-3.5" />;
    case 'balloons':
      return <PartyPopper className="w-3.5 h-3.5" />;
    case 'neon_sign':
      return <Lamp className="w-3.5 h-3.5" />;
    case 'star_carpet':
      return <Star className="w-3.5 h-3.5" />;
    case 'fazbear_statue':
      return <Sparkles className="w-3.5 h-3.5" />;
    case 'jukebox':
      return <Music2 className="w-3.5 h-3.5" />;
  }
}

export const FnafPizzeriaBuilder: React.FC<FnafPizzeriaBuilderProps> = ({
  config,
  onChange,
  onPlayCustomPizzeria,
}) => {
  const [selectedBrush, setSelectedBrush] = useState<PizzeriaTileType>('stage');
  const [selectedCellKey, setSelectedCellKey] = useState<string | null>(null);
  const [activeDecor, setActiveDecor] = useState<DecorItemId[]>(loadSavedDecor);
  const [chaosMode, setChaosMode] = useState<boolean>(false);
  const [chaosEvent, setChaosEvent] = useState<PizzeriaChaosEvent | null>(null);
  const [chaosPenalty, setChaosPenalty] = useState<number>(0);
  const [customPosterUrl, setCustomPosterUrl] = useState<string | null>(null);
  const [customFaceUrl, setCustomFaceUrl] = useState<string | null>(null);
  const loungeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!chaosMode) {
      setChaosEvent(null);
      return;
    }
    const timer = window.setInterval(() => {
      setChaosEvent((cur) => {
        if (cur) return cur;
        const isInspection = Math.random() < 0.5;
        return isInspection
          ? {
              kind: 'inspection',
              title: 'Inspeção Sanitária Surpresa!',
              desc: 'O inspetor encontrou óleo de animatrônico na cozinha! Limpe agora para evitar multa.',
              actionLabel: 'Limpar Cozinha',
            }
          : {
              kind: 'malfunction',
              title: 'Falha de Animatrônico no Palco!',
              desc: 'Freddy começou a soltar faíscas no meio do show! Reinicie os servos imediatamente.',
              actionLabel: 'Reiniciar Servos',
            };
      });
    }, 9000);
    return () => window.clearInterval(timer);
  }, [chaosMode]);

  const handleImageFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'poster' | 'face'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (target === 'poster') setCustomPosterUrl(reader.result);
        else setCustomFaceUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const baseStats = useMemo(() => calculatePizzeriaStats(config), [config]);
  const decorBonus = useMemo(() => {
    let fun = 0;
    let atmo = 0;
    for (const id of activeDecor) {
      const spec = DECOR_ITEMS.find((d) => d.id === id);
      if (spec) {
        fun += spec.funBonus;
        atmo += spec.atmoBonus;
      }
    }
    return { fun, atmo };
  }, [activeDecor]);

  const stats = useMemo(
    () => ({
      ...baseStats,
      funRating: Math.max(0, Math.min(100, baseStats.funRating + decorBonus.fun - chaosPenalty)),
      atmosphereRating: Math.min(100, baseStats.atmosphereRating + decorBonus.atmo),
      riskRating: Math.min(100, baseStats.riskRating + (chaosEvent ? 18 : 0)),
    }),
    [baseStats, chaosEvent, chaosPenalty, decorBonus]
  );

  const activeTheme = useMemo(
    () => PIZZERIA_THEMES.find((t) => t.id === config.theme) ?? PIZZERIA_THEMES[0],
    [config.theme]
  );

  const selectedCell = useMemo(() => {
    if (!selectedCellKey) return null;
    return config.cells.find((c) => `${c.col},${c.row}` === selectedCellKey) ?? null;
  }, [config.cells, selectedCellKey]);

  const configRef = useRef(config);
  const decorRef = useRef(activeDecor);
  const themeRef = useRef(activeTheme);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    decorRef.current = activeDecor;
    try {
      localStorage.setItem(DECOR_STORAGE_KEY, JSON.stringify(activeDecor));
    } catch {
      // ignore storage errors
    }
  }, [activeDecor]);

  useEffect(() => {
    themeRef.current = activeTheme;
  }, [activeTheme]);

  // Live animated Pizzeria Lounge with strolling guests & decorative items (270x95 pixel-crisp 2x)
  useEffect(() => {
    const canvas = loungeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 270;
    const H = 95;
    const SHIRTS = [
      QUIME_PALETTE.uiSky,
      QUIME_PALETTE.neon[3],
      QUIME_PALETTE.uiEmerald,
      QUIME_PALETTE.uiGold,
      QUIME_PALETTE.uiViolet,
      QUIME_PALETTE.uiRose,
    ];
    const HATS = [
      QUIME_PALETTE.uiGold,
      QUIME_PALETTE.uiRose,
      QUIME_PALETTE.uiSky,
      QUIME_PALETTE.uiViolet,
      QUIME_PALETTE.grass[4],
    ];

    const pickWaypoint = (): { x: number; y: number } => {
      const cells = configRef.current.cells.filter(
        (c) => c.type !== 'empty' && c.type !== 'office' && c.type !== 'vent'
      );
      if (cells.length > 0 && Math.random() < 0.72) {
        const chosen = cells[Math.floor(Math.random() * cells.length)];
        return {
          x: Math.round(22 + (chosen.col / 5) * (W - 44) + (Math.random() - 0.5) * 18),
          y: Math.round(24 + (chosen.row / 3) * (H - 38) + (Math.random() - 0.5) * 10),
        };
      }
      return {
        x: Math.round(18 + Math.random() * (W - 36)),
        y: Math.round(24 + Math.random() * (H - 36)),
      };
    };

    const guests: AnimatedGuest[] = Array.from({ length: 10 }, (_, idx) => {
      const start = pickWaypoint();
      const target = pickWaypoint();
      return {
        x: start.x,
        y: start.y,
        targetX: target.x,
        targetY: target.y,
        shirtColor: SHIRTS[idx % SHIRTS.length],
        hatColor: HATS[idx % HATS.length],
        hasBalloon: idx % 3 === 0,
        speed: 14 + (idx % 4) * 4,
        pauseTimer: Math.random() * 1.6,
        phase: idx * 1.1,
      };
    });

    let rafId = 0;
    let prev = performance.now();

    const draw = (now: number) => {
      setupCrispContext(ctx);
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;
      const curConfig = configRef.current;
      const curDecor = decorRef.current;
      const theme = themeRef.current;

      // Piso xadrez pixelado da pizzaria
      pxRect(ctx, 0, 0, W, H, theme.wallBg);
      const tile = 11;
      for (let r = 0; r < Math.ceil(H / tile); r++) {
        for (let c = 0; c < Math.ceil(W / tile); c++) {
          ctx.fillStyle =
            (r + c) % 2 === 0
              ? hexWithAlpha(QUIME_PALETTE.uiCream, 0.05)
              : hexWithAlpha(QUIME_PALETTE.inkDeep, 0.34);
          ctx.fillRect(c * tile, r * tile, tile, tile);
        }
      }

      // Star carpet decor
      if (curDecor.includes('star_carpet')) {
        pxOutlineRect(
          ctx,
          20,
          Math.round(H / 2 - 11),
          W - 40,
          22,
          hexWithAlpha(QUIME_PALETTE.uiViolet, 0.25),
          QUIME_PALETTE.uiViolet,
          undefined,
          1
        );
        for (let sx = 36; sx < W - 32; sx += 29) {
          pxRect(ctx, sx - 1, Math.round(H / 2 - 1), 2, 2, QUIME_PALETTE.uiGold);
        }
      }

      // Neon Sign na parede superior
      if (curDecor.includes('neon_sign')) {
        const pulseStep = Math.floor(now / 320) % 2 === 0 ? 1 : 0.72;
        ctx.save();
        ctx.globalAlpha = pulseStep;
        pxOutlineRect(
          ctx,
          Math.round(W / 2 - 58),
          3,
          116,
          12,
          QUIME_PALETTE.night[0],
          QUIME_PALETTE.uiSky,
          QUIME_PALETTE.water[4],
          1
        );
        ctx.fillStyle = QUIME_PALETTE.uiCream;
        ctx.font = `bold 6px ${QUIME_PIXEL_FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.fillText(
          (curConfig.name || 'FAZBEAR PIZZA').toUpperCase().slice(0, 22),
          Math.round(W / 2),
          11
        );
        ctx.restore();
      }

      // Zonas das salas em miniatura pixelada
      for (const cell of curConfig.cells) {
        if (cell.type === 'empty') continue;
        const pal = PIZZERIA_TILE_PALETTE.find((p) => p.type === cell.type);
        const cx = Math.round(21 + (cell.col / 5) * (W - 42));
        const cy = Math.round(24 + (cell.row / 3) * (H - 37));
        const col = pal?.color ?? QUIME_PALETTE.stone[2];
        pxOutlineRect(
          ctx,
          cx - 14,
          cy - 7,
          28,
          14,
          hexWithAlpha(col, 0.2),
          hexWithAlpha(col, 0.55),
          undefined,
          1
        );
      }

      // Mesas de festa com sombra de contato real e pizza pixelada
      if (curDecor.includes('party_tables')) {
        const tablePos: Array<[number, number]> = [
          [68, 46],
          [135, 59],
          [202, 46],
        ];
        for (const [tx, ty] of tablePos) {
          pxShadowOval(ctx, tx, ty + 4, 10, 3, QUIME_PALETTE.inkShadowStrong, 1);
          pxOutlineRect(ctx, tx - 10, ty - 4, 20, 8, QUIME_PALETTE.uiCream, QUIME_PALETTE.inkDeep, QUIME_PALETTE.stone[4], 1);
          pxRect(ctx, tx - 9, ty - 3, 18, 2, QUIME_PALETTE.uiRose);
          pxPixelCircle(ctx, tx, ty, 2, QUIME_PALETTE.uiGold, 1);
        }
      }

      // Estatua Fazbear dourada
      if (curDecor.includes('fazbear_statue')) {
        const sx = Math.round(W / 2);
        pxShadowOval(ctx, sx, 29, 7, 2, QUIME_PALETTE.inkShadowStrong, 1);
        pxOutlineRect(ctx, sx - 6, 21, 12, 8, QUIME_PALETTE.dirt[1], QUIME_PALETTE.inkUmber, QUIME_PALETTE.dirt[2], 1);
        pxOutlineRect(ctx, sx - 4, 15, 8, 7, QUIME_PALETTE.uiGold, QUIME_PALETTE.inkUmber, QUIME_PALETTE.fire[4], 1);
        pxRect(ctx, sx - 5, 13, 3, 3, QUIME_PALETTE.uiAmber);
        pxRect(ctx, sx + 2, 13, 3, 3, QUIME_PALETTE.uiAmber);
      }

      // Jukebox com onda sonora em degraus pixelados
      if (curDecor.includes('jukebox')) {
        pxShadowOval(ctx, 15, H - 10, 5, 2, QUIME_PALETTE.inkShadowStrong, 1);
        pxOutlineRect(ctx, 11, H - 23, 9, 14, QUIME_PALETTE.uiEmerald, QUIME_PALETTE.inkDeep, QUIME_PALETTE.grass[4], 1);
        const step = Math.floor(now / 180) % 3;
        pxRect(ctx, 21 + step * 2, H - 19, 2, 6, hexWithAlpha(QUIME_PALETTE.uiEmerald, 0.72));
      }

      // Baloes em pixel art
      if (curDecor.includes('balloons')) {
        const bColors = [QUIME_PALETTE.uiRose, QUIME_PALETTE.uiSky, QUIME_PALETTE.uiGold, QUIME_PALETTE.uiViolet];
        for (let i = 0; i < 4; i++) {
          const bx = W - 13 - i * 5;
          const by = Math.round(20 + Math.sin(now / 260 + i) * 1.5);
          pxRect(ctx, bx, by + 3, 1, 7, QUIME_PALETTE.uiMuted);
          pxPixelCircle(ctx, bx, by, 3, bColors[i], 1);
          pxRect(ctx, bx - 1, by - 1, 1, 1, hueShiftShade(bColors[i], 0.45));
        }
      }

      // Clientes pixelados com Y-sorting e sombra de contato
      guests.sort((a, b) => a.y - b.y);
      for (const g of guests) {
        if (g.pauseTimer > 0) {
          g.pauseTimer -= dt;
        } else {
          const dx = g.targetX - g.x;
          const dy = g.targetY - g.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 2) {
            const next = pickWaypoint();
            g.targetX = next.x;
            g.targetY = next.y;
            g.pauseTimer = 0.6 + Math.random() * 1.4;
          } else {
            g.x += (dx / dist) * g.speed * dt;
            g.y += (dy / dist) * g.speed * dt;
          }
        }

        const gx = Math.round(g.x);
        const gy = Math.round(g.y);
        const bob = g.pauseTimer > 0 ? 0 : Math.floor(now / 150 + g.phase) % 2 === 0 ? -1 : 0;

        pxShadowOval(ctx, gx, gy + 4, 3, 1, QUIME_PALETTE.inkShadowStrong, 1);
        // Corpo + contorno colorido escuro
        pxOutlineRect(ctx, gx - 3, gy - 1 + bob, 6, 5, g.shirtColor, QUIME_PALETTE.inkDeep, hueShiftShade(g.shirtColor, 0.35), 1);
        // Cabeca
        pxOutlineRect(ctx, gx - 2, gy - 5 + bob, 4, 4, QUIME_PALETTE.skin[3], QUIME_PALETTE.inkUmber, QUIME_PALETTE.skin[4], 1);
        // Chapeu de festa
        pxRect(ctx, gx - 1, gy - 7 + bob, 3, 2, g.hatColor);
        pxRect(ctx, gx, gy - 8 + bob, 1, 1, QUIME_PALETTE.uiCream);

        if (g.hasBalloon && curDecor.includes('balloons')) {
          const bOff = Math.floor(now / 260 + g.phase) % 2 === 0 ? 1 : 0;
          pxRect(ctx, gx + 3, gy - 8 + bob, 1, 7, QUIME_PALETTE.uiMuted);
          pxPixelCircle(ctx, gx + 4 + bOff, gy - 10 + bob, 2, g.hatColor, 1);
        }
      }

      // Halo pixelado em degraus do palco (zero radialGradient)
      pxStepHalo(ctx, Math.round(W * 0.5), 18, 48, theme.accent, 2, 0.65);

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleCellClick = (col: number, row: number) => {
    if (col === CUSTOM_OFFICE_COL && row === CUSTOM_OFFICE_ROW) return;
    const key = `${col},${row}`;
    const existing = config.cells.find((c) => c.col === col && c.row === row);
    const nextType: PizzeriaTileType =
      existing && existing.type === selectedBrush ? 'empty' : selectedBrush;

    const nextCells = config.cells.map((cell) =>
      cell.col === col && cell.row === row
        ? { ...cell, type: nextType, label: nextType === 'empty' ? undefined : cell.label }
        : cell
    );

    onChange({ ...config, cells: nextCells });
    setSelectedCellKey(nextType === 'empty' ? null : key);
  };

  const handleRenameSelectedCell = (label: string) => {
    if (!selectedCell) return;
    const nextCells = config.cells.map((cell) =>
      cell.col === selectedCell.col && cell.row === selectedCell.row
        ? { ...cell, label }
        : cell
    );
    onChange({ ...config, cells: nextCells });
  };

  const handleThemeChange = (theme: PizzeriaThemeId) => {
    onChange({ ...config, theme });
  };

  const toggleDecorItem = (id: DecorItemId) => {
    setActiveDecor((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleReset = () => {
    onChange(createDefaultCustomPizzeria());
    setSelectedCellKey(null);
  };

  return (
    <div className="quime-pixel-ui grid grid-cols-1 lg:grid-cols-12 gap-4 items-start" style={{ fontFamily: QUIME_PIXEL_FONT_STACK }}>
      {/* Left: Name, Theme, Animated Lounge & Interactive Floorplan */}
      <div className="lg:col-span-8 space-y-4">
        <PixelPanel tone="default" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3 justify-between">
            <div className="flex-1">
              <label
                htmlFor="fnaf-pizzeria-name"
                className="block text-[10px] font-bold uppercase tracking-wider mb-1.5"
                style={{ color: QUIME_PALETTE.uiMuted }}
              >
                Nome da Pizzaria
              </label>
              <input
                id="fnaf-pizzeria-name"
                type="text"
                maxLength={36}
                value={config.name}
                onChange={(e) => onChange({ ...config, name: e.target.value })}
                placeholder="Ex: Pizzaria do Caos"
                className="w-full border-2 px-3 py-2 text-xs font-bold focus:outline-none"
                style={{
                  backgroundColor: QUIME_PALETTE.uiBg,
                  borderColor: QUIME_PALETTE.uiBorderMid,
                  color: QUIME_PALETTE.uiCream,
                }}
              />
            </div>

            <div className="flex items-center gap-2">
              <PixelButton tone="default" size="sm" onClick={handleReset}>
                <RotateCcw className="w-3.5 h-3.5" />
                Padrão
              </PixelButton>
              <PixelButton tone="gold" size="sm" onClick={onPlayCustomPizzeria}>
                <Play className="w-3.5 h-3.5 fill-current" />
                Jogar Pizzaria
              </PixelButton>
            </div>
          </div>

          {/* Visual Theme Selector */}
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: QUIME_PALETTE.uiMuted }}>
              Estilo da Pizzaria
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PIZZERIA_THEMES.map((theme) => {
                const active = config.theme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => handleThemeChange(theme.id)}
                    className="quime-pixel-card text-left p-2.5 border-2 cursor-pointer"
                    style={{
                      backgroundColor: active ? QUIME_PALETTE.uiSurfaceElevated : QUIME_PALETTE.uiBg,
                      borderColor: active ? QUIME_PALETTE.uiGold : QUIME_PALETTE.uiBorderMid,
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 shrink-0 border"
                        style={{ backgroundColor: theme.accent, borderColor: QUIME_PALETTE.inkDeep }}
                      />
                      <span className="text-[11px] font-bold truncate" style={{ color: QUIME_PALETTE.uiCream }}>
                        {theme.name}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </PixelPanel>

        {/* Live Animated Dining Hall with Strolling Customers & Decorations */}
        <PixelPanel tone="default" className="p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-bold" style={{ color: QUIME_PALETTE.uiCream }}>
              <Users className="w-4 h-4" style={{ color: QUIME_PALETTE.uiGold }} />
              Salão ao Vivo · Clientes Passeando
            </div>
            <PixelBadge tone="default">
              {activeDecor.length}/{DECOR_ITEMS.length} itens
            </PixelBadge>
          </div>
          <div className="overflow-hidden border-2" style={{ borderColor: QUIME_PALETTE.inkDeep, backgroundColor: QUIME_PALETTE.inkDeep }}>
            <canvas
              ref={loungeCanvasRef}
              width={270}
              height={95}
              className="w-full h-auto block"
              style={{ imageRendering: 'pixelated' }}
            />
          </div>
        </PixelPanel>

        {/* Interactive 6x4 Floorplan Grid */}
        <PixelPanel
          tone="default"
          className="p-4 space-y-3"
          style={{ backgroundColor: activeTheme.wallBg }}
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase" style={{ color: QUIME_PALETTE.uiCream }}>
                Planta das Salas &amp; Câmeras
              </h3>
              <p className="text-[10px]" style={{ color: QUIME_PALETTE.uiMuted }}>
                Clique para construir ou remover salas. Cada sala vira uma câmera no turno.
              </p>
            </div>
            <PixelBadge tone="default">{stats.roomCount} salas</PixelBadge>
          </div>

          <div className="grid grid-cols-6 gap-2">
            {config.cells.map((cell) => {
              const isOffice = cell.type === 'office';
              const palette = PIZZERIA_TILE_PALETTE.find((p) => p.type === cell.type);
              const cellKey = `${cell.col},${cell.row}`;
              const isSelected = selectedCellKey === cellKey;
              const title = isOffice
                ? 'Escritório'
                : cell.label?.trim() || palette?.short || '';

              return (
                <button
                  key={cellKey}
                  type="button"
                  disabled={isOffice}
                  onClick={() => handleCellClick(cell.col, cell.row)}
                  aria-label={`Bloco ${cell.col + 1}-${cell.row + 1}: ${isOffice ? 'Escritório (fixo)' : title || 'Vazio'}`}
                  className="quime-pixel-card relative h-16 sm:h-[72px] border-2 flex flex-col items-center justify-center gap-1 px-1 text-center cursor-pointer"
                  style={
                    isOffice
                      ? {
                          backgroundColor: '#133126',
                          borderColor: QUIME_PALETTE.uiEmerald,
                          color: QUIME_PALETTE.uiCream,
                          cursor: 'default',
                        }
                      : cell.type === 'empty'
                        ? {
                            backgroundColor: QUIME_PALETTE.uiBg,
                            borderColor: QUIME_PALETTE.uiBorderDark,
                            color: QUIME_PALETTE.uiMuted,
                          }
                        : {
                            backgroundColor: `${palette?.color ?? QUIME_PALETTE.stone[2]}33`,
                            borderColor: isSelected ? QUIME_PALETTE.uiGold : palette?.color ?? QUIME_PALETTE.uiBorderMid,
                            color: QUIME_PALETTE.uiCream,
                          }
                  }
                >
                  <span style={!isOffice && palette ? { color: palette.color } : undefined}>
                    {getTileIcon(cell.type)}
                  </span>
                  <span className="text-[9px] font-bold leading-tight truncate max-w-full">
                    {cell.type === 'empty' ? '+' : title}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedCell && selectedCell.type !== 'empty' && selectedCell.type !== 'office' && (
            <div className="flex items-center gap-3 pt-2 border-t-2" style={{ borderColor: QUIME_PALETTE.uiBorderDark }}>
              <label htmlFor="fnaf-room-label" className="text-[11px] shrink-0" style={{ color: QUIME_PALETTE.uiMuted }}>
                Nome da sala:
              </label>
              <input
                id="fnaf-room-label"
                type="text"
                maxLength={22}
                value={selectedCell.label ?? ''}
                onChange={(e) => handleRenameSelectedCell(e.target.value)}
                placeholder={
                  PIZZERIA_TILE_PALETTE.find((p) => p.type === selectedCell.type)?.label ?? 'Sala'
                }
                className="flex-1 border-2 px-2.5 py-1 text-xs focus:outline-none"
                style={{
                  backgroundColor: QUIME_PALETTE.uiBg,
                  borderColor: QUIME_PALETTE.uiBorderMid,
                  color: QUIME_PALETTE.uiCream,
                }}
              />
            </div>
          )}
        </PixelPanel>
      </div>

      {/* Right: Room Brush Palette, Decorative Items & Live Pizzeria Stats */}
      <div className="lg:col-span-4 space-y-4">
        <PixelPanel tone="default" className="space-y-3">
          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiMuted }}>
            Catálogo de Salas
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {PIZZERIA_TILE_PALETTE.map((item) => {
              const active = selectedBrush === item.type;
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => setSelectedBrush(item.type)}
                  className="quime-pixel-card flex items-center gap-2 px-2.5 py-2 border-2 text-left text-[11px] font-bold cursor-pointer"
                  style={{
                    backgroundColor: active ? QUIME_PALETTE.uiSurfaceElevated : QUIME_PALETTE.uiBg,
                    borderColor: active ? QUIME_PALETTE.uiGold : QUIME_PALETTE.uiBorderMid,
                    color: active ? QUIME_PALETTE.uiGold : QUIME_PALETTE.uiCream,
                  }}
                >
                  <span
                    className="w-2.5 h-2.5 shrink-0 border"
                    style={{ backgroundColor: item.color, borderColor: QUIME_PALETTE.inkDeep }}
                  />
                  <span className="truncate">{item.short}</span>
                </button>
              );
            })}
          </div>
        </PixelPanel>

        {/* New Decorative Items Selector */}
        <PixelPanel tone="default" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiMuted }}>
              Itens Decorativos
            </span>
            <PixelBadge tone="gold">
              +{decorBonus.fun} Div · +{decorBonus.atmo} Atm
            </PixelBadge>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {DECOR_ITEMS.map((item) => {
              const enabled = activeDecor.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleDecorItem(item.id)}
                  className="quime-pixel-card flex items-center gap-2 px-2 py-1.5 border-2 text-left text-[10px] font-bold cursor-pointer"
                  style={{
                    backgroundColor: enabled ? '#3B2814' : QUIME_PALETTE.uiBg,
                    borderColor: enabled ? QUIME_PALETTE.uiGold : QUIME_PALETTE.uiBorderMid,
                    color: enabled ? QUIME_PALETTE.uiCream : QUIME_PALETTE.uiMuted,
                  }}
                >
                  <span style={{ color: item.color }}>{getDecorIcon(item.id)}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </PixelPanel>

        <PixelPanel tone="default" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiMuted }}>
              Avaliação da Pizzaria
            </span>
            <PixelBadge tone="emerald">+{stats.powerBonus}% Energia</PixelBadge>
          </div>

          {(
            [
              { label: 'Diversão', value: stats.funRating, tone: 'gold' },
              { label: 'Atmosfera', value: stats.atmosphereRating, tone: 'violet' },
              { label: 'Risco', value: stats.riskRating, tone: 'rose' },
            ] as const
          ).map((bar) => (
            <div key={bar.label} className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span style={{ color: QUIME_PALETTE.uiMuted }}>{bar.label}</span>
                <span className="font-bold tabular-nums" style={{ color: QUIME_PALETTE.uiCream }}>{bar.value}/100</span>
              </div>
              <PixelProgressBar value={bar.value} max={100} tone={bar.tone} segments={10} height={10} />
            </div>
          ))}

          <p className="text-[10px] pt-1" style={{ color: QUIME_PALETTE.uiMuted }}>
            Palco, Fliperamas e decorações aumentam a diversão e dão até +10% de energia extra no turno.
          </p>
        </PixelPanel>

        {/* Modo Caos na Pizzaria & Imagens Customizadas */}
        <PixelPanel tone="default" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: QUIME_PALETTE.uiMuted }}>
              <Flame className="w-3.5 h-3.5" style={{ color: QUIME_PALETTE.uiAmber }} />
              Modo Caos &amp; Extras
            </span>
            <AccessibleTooltip content="Ativa eventos aleatórios: Inspeção Sanitária e falhas de animatrônicos no palco">
              <PixelButton
                tone={chaosMode ? 'rose' : 'default'}
                active={chaosMode}
                size="xs"
                onClick={() => {
                  setChaosMode((v) => !v);
                  setChaosPenalty(0);
                }}
              >
                Caos: {chaosMode ? 'ON' : 'OFF'}
              </PixelButton>
            </AccessibleTooltip>
          </div>

          {chaosEvent && (
            <PixelPanel tone="rose" className="p-2.5 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: QUIME_PALETTE.uiRose }}>
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{chaosEvent.title}</span>
              </div>
              <p className="text-[10px]" style={{ color: QUIME_PALETTE.uiCream }}>{chaosEvent.desc}</p>
              <PixelButton tone="rose" size="xs" className="w-full" onClick={() => setChaosEvent(null)}>
                <Wrench className="w-3.5 h-3.5" />
                {chaosEvent.actionLabel}
              </PixelButton>
            </PixelPanel>
          )}

          {/* Custom Poster & Animatronic Face Image Uploaders */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <label
              className="flex flex-col items-center justify-center gap-1.5 p-2 border-2 border-dashed cursor-pointer text-center"
              style={{ backgroundColor: QUIME_PALETTE.uiBg, borderColor: QUIME_PALETTE.uiBorderMid }}
            >
              {customPosterUrl ? (
                <img
                  src={customPosterUrl}
                  alt="Pôster customizado"
                  className="w-full h-14 object-cover border-2"
                  style={{ borderColor: QUIME_PALETTE.uiGold, imageRendering: 'pixelated' }}
                />
              ) : (
                <ImagePlus className="w-4 h-4" style={{ color: QUIME_PALETTE.uiGold }} />
              )}
              <span className="text-[10px] font-bold" style={{ color: QUIME_PALETTE.uiCream }}>Pôster</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImageFile(e, 'poster')}
              />
            </label>

            <label
              className="flex flex-col items-center justify-center gap-1.5 p-2 border-2 border-dashed cursor-pointer text-center"
              style={{ backgroundColor: QUIME_PALETTE.uiBg, borderColor: QUIME_PALETTE.uiBorderMid }}
            >
              {customFaceUrl ? (
                <img
                  src={customFaceUrl}
                  alt="Rosto de animatrônico"
                  className="w-14 h-14 object-cover border-2"
                  style={{ borderColor: QUIME_PALETTE.neon[3], imageRendering: 'pixelated' }}
                />
              ) : (
                <ImagePlus className="w-4 h-4" style={{ color: QUIME_PALETTE.neon[3] }} />
              )}
              <span className="text-[10px] font-bold" style={{ color: QUIME_PALETTE.uiCream }}>Rosto</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImageFile(e, 'face')}
              />
            </label>
          </div>
        </PixelPanel>
      </div>
    </div>
  );
};
