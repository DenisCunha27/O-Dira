import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Crown,
  EyeOff,
  Flame,
  Loader2,
  LogOut,
  Palette,
  RotateCcw,
  Sparkles,
  Swords,
  Undo2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  applyChessMove,
  CHESS_PIECE_VALUES,
  createInitialCastlingRights,
  createInitialChessBoard,
  formatChessMoveNotation,
  getAllLegalChessMoves,
  getLegalChessMovesForSquare,
  isKingInCheck,
  pickChessBotMove,
  updateCastlingRights,
  type ChessBoard,
  type ChessCastlingRights,
  type ChessColor,
  type ChessDifficulty,
  type ChessMove,
  type ChessPiece,
  type ChessPieceType,
} from '../../../../shared/utils/casualGamesLogic';
import { casualSfx, isCasualAudioMuted, setCasualAudioMuted } from '../../../../shared/utils/casualAudio';
import { generateAiJson, useAiAvailability } from '../../../../services/aiService';
import { pairToChessCoord, parseChessBotMoveJson } from '../../../../shared/utils/aiJsonLogic';
import { AccessibleTooltip } from '../../../../shared/ui';
import { GameAiToggle } from '../../shared/GameAiToggle';
import {
  QUIME_PALETTE,
  QUIME_PIXEL_FONT_STACK,
  hexWithAlpha,
  hueShiftShade,
} from '../../quime/quimePixelSystem';
import { PixelBadge, PixelButton, PixelPanel } from '../../quime/QuimePixelUi';

type ChaosCardId = 'teleport_pawn' | 'queen_shield' | 'freeze_piece' | 'swap_pos';

interface ChaosCardDef {
  id: ChaosCardId;
  label: string;
  desc: string;
  emoji: string;
}

const CHAOS_CARDS: ChaosCardDef[] = [
  { id: 'teleport_pawn', label: 'Teleporte de Peão', desc: 'Teleporta um peão seu para uma casa livre avançada.', emoji: '⚡' },
  { id: 'queen_shield', label: 'Escudo na Rainha', desc: 'Protege sua Rainha contra captura no próximo turno.', emoji: '🛡️' },
  { id: 'freeze_piece', label: 'Congelar Peça', desc: 'Congela uma peça inimiga (não-Rei) por 1 turno.', emoji: '❄️' },
  { id: 'swap_pos', label: 'Troca de Posição', desc: 'Troca a posição de duas peças suas no tabuleiro.', emoji: '🔄' },
];

type ChessThemeId = 'madeira' | 'marmore' | 'neon';
type ChessClockMode = 'livre' | 'blitz5' | 'rapido10';
type ChessMatchStatus =
  | 'playing'
  | 'checkmate_w'
  | 'checkmate_b'
  | 'stalemate'
  | 'timeout_w'
  | 'timeout_b';

interface ChessBoardTheme {
  id: ChessThemeId;
  label: string;
  swatch: string;
  frameClass: string;
  innerBorderClass: string;
  lightSquare: string;
  darkSquare: string;
  lastLight: string;
  lastDark: string;
  selectedSquare: string;
  checkSquare: string;
  coordOnLight: string;
  coordOnDark: string;
  legalDot: string;
  lastRing: string;
}

const CHESS_THEMES: Record<ChessThemeId, ChessBoardTheme> = {
  madeira: {
    id: 'madeira',
    label: 'Casa de Repouso',
    swatch: QUIME_PALETTE.dirt[3],
    frameClass: 'bg-[#3A261E] border-[#825036] shadow-[6px_6px_0_0_#181425]',
    innerBorderClass: 'border-[#181425]',
    lightSquare:
      'bg-[#F4ECD8] shadow-[inset_2px_2px_0_rgba(244,236,216,0.5),inset_-2px_-2px_0_rgba(130,80,54,0.22)]',
    darkSquare:
      'bg-[#825036] shadow-[inset_2px_2px_0_rgba(219,171,116,0.2),inset_-2px_-2px_0_rgba(58,38,30,0.45)]',
    lastLight: 'bg-[#F7C648] shadow-[inset_2px_2px_0_rgba(244,236,216,0.45)]',
    lastDark: 'bg-[#B3784C] shadow-[inset_2px_2px_0_rgba(247,198,72,0.3)]',
    selectedSquare: 'bg-[#4FD17B]',
    checkSquare: 'bg-[#E84A63]',
    coordOnLight: 'text-[#593627]',
    coordOnDark: 'text-[#F4ECD8]',
    legalDot: 'bg-[#181425]/45',
    lastRing: 'ring-[#F7C648]',
  },
  marmore: {
    id: 'marmore',
    label: 'Mármore',
    swatch: QUIME_PALETTE.stone[3],
    frameClass: 'bg-[#222538] border-[#505D78] shadow-[6px_6px_0_0_#181425]',
    innerBorderClass: 'border-[#181425]',
    lightSquare:
      'bg-[#B5C2D1] shadow-[inset_2px_2px_0_rgba(244,236,216,0.45),inset_-2px_-2px_0_rgba(51,59,84,0.22)]',
    darkSquare:
      'bg-[#505D78] shadow-[inset_2px_2px_0_rgba(181,194,209,0.22),inset_-2px_-2px_0_rgba(34,37,56,0.45)]',
    lastLight: 'bg-[#9BE6E3]',
    lastDark: 'bg-[#3184BD]',
    selectedSquare: 'bg-[#54B7D6]',
    checkSquare: 'bg-[#E84A63]',
    coordOnLight: 'text-[#333B54]',
    coordOnDark: 'text-[#F4ECD8]',
    legalDot: 'bg-[#181425]/45',
    lastRing: 'ring-[#9BE6E3]',
  },
  neon: {
    id: 'neon',
    label: 'CRT Arcade',
    swatch: QUIME_PALETTE.water[3],
    frameClass: 'bg-[#120F24] border-[#54B7D6] shadow-[6px_6px_0_0_#181425]',
    innerBorderClass: 'border-[#3184BD]',
    lightSquare: 'bg-[#2F2D5C] shadow-[inset_2px_2px_0_rgba(94,197,242,0.18)]',
    darkSquare: 'bg-[#1E1A3B] shadow-[inset_2px_2px_0_rgba(24,20,37,0.48)]',
    lastLight: 'bg-[#265494]',
    lastDark: 'bg-[#1E3266]',
    selectedSquare: 'bg-[#54B7D6]',
    checkSquare: 'bg-[#B82E6B]',
    coordOnLight: 'text-[#9BE6E3]',
    coordOnDark: 'text-[#F26470]',
    legalDot: 'bg-[#9BE6E3]',
    lastRing: 'ring-[#9BE6E3]',
  },
};

const CLOCK_MODES: Array<{ id: ChessClockMode; label: string; seconds: number | null }> = [
  { id: 'livre', label: 'Livre', seconds: null },
  { id: 'blitz5', label: 'Blitz 5+0', seconds: 300 },
  { id: 'rapido10', label: 'Rápido 10+0', seconds: 600 },
];

function formatClockTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ========================
// Crisp 16x16 Pixel-Art Chess Pieces (Casa de Repouso)
// ========================
function PixelChessPieceSvg({
  piece,
  neonTheme = false,
}: {
  piece: ChessPiece;
  neonTheme?: boolean;
}) {
  const isW = piece.color === 'w';
  const fill = isW
    ? neonTheme
      ? QUIME_PALETTE.water[4]
      : QUIME_PALETTE.uiCream
    : neonTheme
      ? QUIME_PALETTE.night[1]
      : QUIME_PALETTE.inkUmber;
  const stroke = isW
    ? neonTheme
      ? QUIME_PALETTE.water[1]
      : QUIME_PALETTE.dirt[0]
    : neonTheme
      ? QUIME_PALETTE.neon[3]
      : QUIME_PALETTE.dirt[4];
  const shade = isW
    ? neonTheme
      ? QUIME_PALETTE.water[3]
      : hueShiftShade(QUIME_PALETTE.uiCream, -0.22)
    : neonTheme
      ? QUIME_PALETTE.night[2]
      : QUIME_PALETTE.dirt[1];

  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-[82%] h-[82%] pointer-events-none select-none"
      style={{
        imageRendering: 'pixelated',
        filter: neonTheme
          ? `drop-shadow(2px 2px 0 ${hexWithAlpha(isW ? QUIME_PALETTE.water[1] : QUIME_PALETTE.neon[2], 0.85)})`
          : `drop-shadow(2px 2px 0 ${hexWithAlpha(QUIME_PALETTE.inkDeep, 0.72)})`,
      }}
      aria-hidden="true"
    >
      {piece.type === 'P' && (
        <g>
          <rect x="6" y="3" width="4" height="1" fill={stroke} />
          <rect x="5" y="4" width="6" height="3" fill={stroke} />
          <rect x="6" y="7" width="4" height="1" fill={stroke} />
          <rect x="5" y="8" width="6" height="3" fill={stroke} />
          <rect x="4" y="11" width="8" height="1" fill={stroke} />
          <rect x="3" y="12" width="10" height="3" fill={stroke} />
          <rect x="6" y="4" width="4" height="3" fill={fill} />
          <rect x="7" y="7" width="2" height="1" fill={shade} />
          <rect x="6" y="8" width="4" height="3" fill={fill} />
          <rect x="8" y="8" width="2" height="3" fill={shade} />
          <rect x="4" y="12" width="8" height="2" fill={fill} />
          <rect x="5" y="12" width="6" height="1" fill={shade} />
        </g>
      )}
      {piece.type === 'R' && (
        <g>
          <rect x="3" y="2" width="3" height="3" fill={stroke} />
          <rect x="6" y="3" width="4" height="2" fill={stroke} />
          <rect x="10" y="2" width="3" height="3" fill={stroke} />
          <rect x="3" y="5" width="10" height="2" fill={stroke} />
          <rect x="4" y="7" width="8" height="4" fill={stroke} />
          <rect x="3" y="11" width="10" height="4" fill={stroke} />
          <rect x="4" y="3" width="1" height="2" fill={fill} />
          <rect x="7" y="4" width="2" height="1" fill={fill} />
          <rect x="11" y="3" width="1" height="2" fill={fill} />
          <rect x="4" y="5" width="8" height="1" fill={fill} />
          <rect x="5" y="6" width="6" height="5" fill={fill} />
          <rect x="9" y="6" width="2" height="5" fill={shade} />
          <rect x="4" y="12" width="8" height="2" fill={fill} />
          <rect x="4" y="11" width="8" height="1" fill={shade} />
        </g>
      )}
      {piece.type === 'N' && (
        <g>
          <rect x="7" y="2" width="3" height="1" fill={stroke} />
          <rect x="5" y="3" width="6" height="2" fill={stroke} />
          <rect x="3" y="5" width="9" height="3" fill={stroke} />
          <rect x="3" y="8" width="4" height="1" fill={stroke} />
          <rect x="6" y="8" width="6" height="3" fill={stroke} />
          <rect x="3" y="11" width="10" height="4" fill={stroke} />
          <rect x="8" y="3" width="2" height="1" fill={fill} />
          <rect x="6" y="4" width="4" height="2" fill={fill} />
          <rect x="4" y="6" width="7" height="1" fill={fill} />
          <rect x="4" y="7" width="2" height="1" fill={fill} />
          <rect x="7" y="7" width="4" height="4" fill={fill} />
          <rect x="9" y="5" width="2" height="6" fill={shade} />
          <rect x="6" y="5" width="1" height="1" fill={stroke} />
          <rect x="4" y="12" width="8" height="2" fill={fill} />
          <rect x="5" y="11" width="6" height="1" fill={shade} />
        </g>
      )}
      {piece.type === 'B' && (
        <g>
          <rect x="7" y="1" width="2" height="2" fill={stroke} />
          <rect x="6" y="3" width="4" height="2" fill={stroke} />
          <rect x="4" y="5" width="8" height="4" fill={stroke} />
          <rect x="5" y="9" width="6" height="2" fill={stroke} />
          <rect x="3" y="11" width="10" height="4" fill={stroke} />
          <rect x="7" y="2" width="2" height="1" fill={shade} />
          <rect x="7" y="4" width="2" height="1" fill={fill} />
          <rect x="5" y="5" width="6" height="4" fill={fill} />
          <rect x="9" y="5" width="2" height="4" fill={shade} />
          <rect x="7" y="6" width="2" height="2" fill={stroke} />
          <rect x="6" y="10" width="4" height="1" fill={shade} />
          <rect x="4" y="12" width="8" height="2" fill={fill} />
        </g>
      )}
      {piece.type === 'Q' && (
        <g>
          <rect x="2" y="3" width="2" height="2" fill={stroke} />
          <rect x="5" y="2" width="2" height="2" fill={stroke} />
          <rect x="9" y="2" width="2" height="2" fill={stroke} />
          <rect x="12" y="3" width="2" height="2" fill={stroke} />
          <rect x="3" y="4" width="10" height="5" fill={stroke} />
          <rect x="4" y="9" width="8" height="2" fill={stroke} />
          <rect x="3" y="11" width="10" height="4" fill={stroke} />
          <rect x="3" y="4" width="1" height="2" fill={fill} />
          <rect x="6" y="3" width="1" height="3" fill={fill} />
          <rect x="9" y="3" width="1" height="3" fill={fill} />
          <rect x="12" y="4" width="1" height="2" fill={fill} />
          <rect x="4" y="6" width="8" height="3" fill={fill} />
          <rect x="9" y="6" width="3" height="3" fill={shade} />
          <rect x="5" y="9" width="6" height="2" fill={fill} />
          <rect x="5" y="10" width="6" height="1" fill={shade} />
          <rect x="4" y="12" width="8" height="2" fill={fill} />
        </g>
      )}
      {piece.type === 'K' && (
        <g>
          <rect x="7" y="1" width="2" height="4" fill={stroke} />
          <rect x="5" y="2" width="6" height="2" fill={stroke} />
          <rect x="3" y="5" width="10" height="4" fill={stroke} />
          <rect x="4" y="9" width="8" height="2" fill={stroke} />
          <rect x="3" y="11" width="10" height="4" fill={stroke} />
          <rect x="7" y="2" width="2" height="2" fill={shade} />
          <rect x="4" y="6" width="8" height="3" fill={fill} />
          <rect x="9" y="6" width="3" height="3" fill={shade} />
          <rect x="5" y="9" width="6" height="2" fill={fill} />
          <rect x="5" y="10" width="6" height="1" fill={shade} />
          <rect x="4" y="12" width="8" height="2" fill={fill} />
        </g>
      )}
    </svg>
  );
}

interface ChessSnapshot {
  board: ChessBoard;
  turn: ChessColor;
  castling: ChessCastlingRights;
  lastMove: ChessMove | null;
  notation: string[];
  capturedByWhite: ChessPieceType[];
  capturedByBlack: ChessPieceType[];
  whiteClock: number;
  blackClock: number;
}

// ========================
// 7. XADREZ PREMIUM (Temas Visuais, Destaque Animado, Relógio Blitz/Rápido/Livre)
// ========================
export function ChessGamePanel({
  wins,
  onWin,
  onExit,
}: {
  wins: number;
  onWin: () => void;
  onExit?: () => void;
}) {
  const [board, setBoard] = useState<ChessBoard>(() => createInitialChessBoard());
  const [turn, setTurn] = useState<ChessColor>('w');
  const [castling, setCastling] = useState<ChessCastlingRights>(() => createInitialCastlingRights());
  const [vsBot, setVsBot] = useState(true);
  const [difficulty, setDifficulty] = useState<ChessDifficulty>('medio');
  const [themeId, setThemeId] = useState<ChessThemeId>('madeira');
  const [clockMode, setClockMode] = useState<ChessClockMode>('livre');
  const [whiteClock, setWhiteClock] = useState<number>(300);
  const [blackClock, setBlackClock] = useState<number>(300);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [lastMove, setLastMove] = useState<ChessMove | null>(null);
  const [moveAnimSeq, setMoveAnimSeq] = useState(0);
  const [history, setHistory] = useState<ChessSnapshot[]>([]);
  const [notation, setNotation] = useState<string[]>([]);
  const [capturedByWhite, setCapturedByWhite] = useState<ChessPieceType[]>([]);
  const [capturedByBlack, setCapturedByBlack] = useState<ChessPieceType[]>([]);
  const [pendingPromo, setPendingPromo] = useState<{ from: [number, number]; to: [number, number] } | null>(null);
  const [status, setStatus] = useState<ChessMatchStatus>('playing');
  const [muted, setMuted] = useState(isCasualAudioMuted());
  const { available: aiAvailable } = useAiAvailability();
  const [aiGemmaEnabled, setAiGemmaEnabled] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const [botReaction, setBotReaction] = useState<string | null>(null);

  // Xadrez Caótico & Névoa de Guerra
  const [chaosMode, setChaosMode] = useState(false);
  const [fogOfWar, setFogOfWar] = useState(false);
  const [whiteCards, setWhiteCards] = useState<ChaosCardId[]>([]);
  const [blackCards, setBlackCards] = useState<ChaosCardId[]>([]);
  const [queenShieldColor, setQueenShieldColor] = useState<ChessColor | null>(null);
  const [frozenSq, setFrozenSq] = useState<[number, number] | null>(null);
  const [chaosNotice, setChaosNotice] = useState<string | null>(null);
  const [turnCount, setTurnCount] = useState(0);

  const onWinRef = useRef(onWin);
  useEffect(() => {
    onWinRef.current = onWin;
  }, [onWin]);

  const theme = CHESS_THEMES[themeId];
  const clockSpec = CLOCK_MODES.find((m) => m.id === clockMode) ?? CLOCK_MODES[0];

  const legalMoves = useMemo(() => {
    if (!selected) return [];
    if (frozenSq && frozenSq[0] === selected[0] && frozenSq[1] === selected[1]) return [];
    const raw = getLegalChessMovesForSquare(board, selected[0], selected[1], castling);
    if (!queenShieldColor) return raw;
    return raw.filter(([tr, tc]) => {
      const t = board[tr][tc];
      return !(t && t.type === 'Q' && t.color === queenShieldColor);
    });
  }, [board, selected, castling, frozenSq, queenShieldColor]);

  // Fog of War: visible squares for the human perspective (or active turn in 2P)
  const fogViewer: ChessColor = vsBot ? 'w' : turn;
  const visibleSquares = useMemo(() => {
    if (!fogOfWar) return null;
    const vis = new Set<string>();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.color !== fogViewer) continue;
        vis.add(`${r}-${c}`);
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) vis.add(`${nr}-${nc}`);
          }
        }
        const moves = getLegalChessMovesForSquare(board, r, c, castling);
        for (const [mr, mc] of moves) vis.add(`${mr}-${mc}`);
      }
    }
    return vis;
  }, [board, castling, fogOfWar, fogViewer]);

  const materialDelta = useMemo(() => {
    const sum = (arr: ChessPieceType[]) =>
      arr.reduce((acc, p) => acc + Math.round(CHESS_PIECE_VALUES[p] / 100), 0);
    return sum(capturedByWhite) - sum(capturedByBlack);
  }, [capturedByWhite, capturedByBlack]);

  const useChaosCard = (cardId: ChaosCardId, idx: number) => {
    if (status !== 'playing' || (vsBot && turn === 'b')) return;
    const nextBoard = board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
    let applied = false;

    if (cardId === 'teleport_pawn') {
      const pawns: Array<[number, number]> = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (nextBoard[r][c]?.color === turn && nextBoard[r][c]?.type === 'P') {
            pawns.push([r, c]);
          }
        }
      }
      const dir = turn === 'w' ? -1 : 1;
      for (const [pr, pc] of pawns) {
        const tr = pr + dir * 2;
        if (tr >= 1 && tr <= 6 && !nextBoard[tr][pc]) {
          nextBoard[tr][pc] = nextBoard[pr][pc];
          nextBoard[pr][pc] = null;
          setBoard(nextBoard);
          setChaosNotice('⚡ Teleporte de Peão ativado! Peão avançou 2 casas.');
          applied = true;
          break;
        }
      }
      if (!applied) setChaosNotice('Nenhum peão com casa livre 2 passos à frente.');
    } else if (cardId === 'queen_shield') {
      setQueenShieldColor(turn);
      setChaosNotice('🛡️ Escudo na Rainha ativado por 1 turno!');
      applied = true;
    } else if (cardId === 'freeze_piece') {
      const opp: ChessColor = turn === 'w' ? 'b' : 'w';
      const targets: Array<[number, number]> = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = nextBoard[r][c];
          if (p && p.color === opp && p.type !== 'K') targets.push([r, c]);
        }
      }
      if (targets.length > 0) {
        const pick = targets[Math.floor(Math.random() * targets.length)];
        setFrozenSq(pick);
        setChaosNotice(`❄️ Peça inimiga em ${pairToChessCoord(pick)} congelada por 1 turno!`);
        applied = true;
      }
    } else if (cardId === 'swap_pos') {
      const mine: Array<[number, number]> = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = nextBoard[r][c];
          if (p && p.color === turn && p.type !== 'K') mine.push([r, c]);
        }
      }
      if (mine.length >= 2) {
        const [a, b] = [mine[0], mine[mine.length - 1]];
        const tmp = nextBoard[a[0]][a[1]];
        nextBoard[a[0]][a[1]] = nextBoard[b[0]][b[1]];
        nextBoard[b[0]][b[1]] = tmp;
        setBoard(nextBoard);
        setChaosNotice(
          `🔄 Troca de Posição entre ${pairToChessCoord(a)} e ${pairToChessCoord(b)}!`
        );
        applied = true;
      }
    }

    if (applied) {
      casualSfx.match();
      if (turn === 'w') {
        setWhiteCards((prev) => prev.filter((_, i) => i !== idx));
      } else {
        setBlackCards((prev) => prev.filter((_, i) => i !== idx));
      }
    }
  };

  const checkEndgame = useCallback(
    (nextBoard: ChessBoard, nextTurn: ChessColor, nextCastling: ChessCastlingRights) => {
      const nextLegal = getAllLegalChessMoves(nextBoard, nextTurn, nextCastling);
      if (nextLegal.length === 0) {
        if (isKingInCheck(nextBoard, nextTurn)) {
          if (nextTurn === 'b') {
            setStatus('checkmate_w');
            casualSfx.victory();
            onWinRef.current();
          } else {
            setStatus('checkmate_b');
            casualSfx.defeat();
          }
        } else {
          setStatus('stalemate');
          casualSfx.switch();
        }
        return true;
      }
      if (isKingInCheck(nextBoard, nextTurn)) {
        casualSfx.check();
      }
      return false;
    },
    []
  );

  const commitMove = useCallback(
    (move: ChessMove, saveUndo = true) => {
      const movingPiece = board[move.from[0]][move.from[1]];
      const targetPiece = board[move.to[0]][move.to[1]];
      if (!movingPiece) return;

      if (saveUndo) {
        setHistory((prev) => [
          ...prev.slice(-24),
          {
            board,
            turn,
            castling,
            lastMove,
            notation,
            capturedByWhite,
            capturedByBlack,
            whiteClock,
            blackClock,
          },
        ]);
      }

      const nextBoard = applyChessMove(board, move);
      const nextCastling = updateCastlingRights(castling, move, movingPiece);
      const note = formatChessMoveNotation(board, move, nextBoard);
      const nextTurn: ChessColor = turn === 'w' ? 'b' : 'w';

      if (targetPiece) {
        casualSfx.capture();
        if (movingPiece.color === 'w') {
          setCapturedByWhite((prev) => [...prev, targetPiece.type]);
        } else {
          setCapturedByBlack((prev) => [...prev, targetPiece.type]);
        }
      } else {
        casualSfx.move();
      }

      setBoard(nextBoard);
      setCastling(nextCastling);
      setLastMove(move);
      setMoveAnimSeq((seq) => seq + 1);
      setNotation((prev) => [...prev, note]);
      setSelected(null);
      setTurn(nextTurn);
      if (frozenSq && board[frozenSq[0]][frozenSq[1]]?.color === turn) {
        setFrozenSq(null);
      }
      if (queenShieldColor === nextTurn) {
        setQueenShieldColor(null);
      }
      const nextCount = turnCount + 1;
      setTurnCount(nextCount);
      if (chaosMode && nextCount % 3 === 0) {
        const drawn = CHAOS_CARDS[Math.floor(Math.random() * CHAOS_CARDS.length)].id;
        if (nextTurn === 'w') {
          setWhiteCards((prev) => (prev.length < 3 ? [...prev, drawn] : prev));
        } else {
          setBlackCards((prev) => (prev.length < 3 ? [...prev, drawn] : prev));
        }
        setChaosNotice(`🃏 Nova carta tática comprada!`);
      }
      checkEndgame(nextBoard, nextTurn, nextCastling);
    },
    [
      blackClock,
      board,
      capturedByBlack,
      capturedByWhite,
      castling,
      chaosMode,
      checkEndgame,
      frozenSq,
      lastMove,
      notation,
      queenShieldColor,
      turn,
      turnCount,
      whiteClock,
    ]
  );

  // Match clock countdown (starts once first move is made)
  useEffect(() => {
    if (clockSpec.seconds === null || status !== 'playing' || notation.length === 0) return;

    const timer = window.setInterval(() => {
      if (turn === 'w') {
        setWhiteClock((prev) => {
          if (prev <= 1) {
            setStatus('timeout_w');
            casualSfx.defeat();
            return 0;
          }
          return prev - 1;
        });
      } else {
        setBlackClock((prev) => {
          if (prev <= 1) {
            setStatus('timeout_b');
            casualSfx.victory();
            onWinRef.current();
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [clockSpec.seconds, notation.length, status, turn]);

  // Bot turn
  useEffect(() => {
    if (!vsBot || turn !== 'b' || status !== 'playing' || pendingPromo) return;

    if (!aiGemmaEnabled || !aiAvailable) {
      const timer = window.setTimeout(() => {
        const botMove = pickChessBotMove(board, 'b', difficulty, castling);
        if (!botMove) {
          checkEndgame(board, 'b', castling);
          return;
        }
        commitMove(botMove, false);
      }, 360);
      return () => window.clearTimeout(timer);
    }

    let cancelled = false;
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      const legalMoves = getAllLegalChessMoves(board, 'b', castling);
      if (legalMoves.length === 0) {
        checkEndgame(board, 'b', castling);
        return;
      }

      setAiThinking(true);
      try {
        const boardLines = board
          .map((row, r) => {
            const rank = 8 - r;
            const cells = row
              .map((cell) => (cell ? `${cell.color}${cell.type}` : '..'))
              .join(' ');
            return `${rank}: ${cells}`;
          })
          .join('\n');

        const moveList = legalMoves
          .slice(0, 48)
          .map((m) => `${pairToChessCoord(m.from)}->${pairToChessCoord(m.to)}`)
          .join(', ');

        const prompt = [
          `Você joga com as PRETAS (b) no Xadrez. Escolha um lance FORTE da lista de lances legais abaixo.`,
          `Tabuleiro (w=Brancas, b=Pretas):\n${boardLines}`,
          `Último lance: ${lastMove ? `${pairToChessCoord(lastMove.from)}->${pairToChessCoord(lastMove.to)}` : 'início'}`,
          `Lances legais disponíveis: ${moveList}`,
          `Responda APENAS JSON válido: {"from":"e7","to":"e5","reaction":"frase curta opcional (máx 8 palavras)"}`,
        ].join('\n');

        const res = await generateAiJson(
          {
            prompt,
            systemPrompt: 'Você é um enxadrista tático respondendo apenas em JSON válido.',
            temperature: 0.3,
            maxOutputTokens: 140,
            signal: ctrl.signal,
          },
          (raw) => parseChessBotMoveJson(raw, legalMoves)
        );

        if (cancelled) return;
        if (res.data.move) {
          setBotReaction(res.data.reaction || null);
          commitMove(res.data.move, false);
          return;
        }
      } catch {
        // silent deterministic fallback
      } finally {
        if (!cancelled) setAiThinking(false);
      }

      if (!cancelled) {
        const fallbackMove = pickChessBotMove(board, 'b', difficulty, castling);
        if (fallbackMove) commitMove(fallbackMove, false);
      }
    }, 260);

    return () => {
      cancelled = true;
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [
    vsBot,
    aiGemmaEnabled,
    aiAvailable,
    turn,
    status,
    pendingPromo,
    board,
    difficulty,
    castling,
    lastMove,
    commitMove,
    checkEndgame,
  ]);

  const handleSquareClick = (r: number, c: number) => {
    if (status !== 'playing' || pendingPromo) return;
    if (vsBot && turn === 'b') return;

    const isLegal = legalMoves.some(([mr, mc]) => mr === r && mc === c);
    if (selected && isLegal) {
      const piece = board[selected[0]][selected[1]];
      const promoRow = turn === 'w' ? 0 : 7;
      if (piece?.type === 'P' && r === promoRow) {
        setPendingPromo({ from: selected, to: [r, c] });
        return;
      }
      commitMove({ from: selected, to: [r, c] }, true);
      return;
    }

    const piece = board[r][c];
    if (piece && piece.color === turn) {
      setSelected([r, c]);
      casualSfx.click();
    } else {
      setSelected(null);
    }
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const snap = history[history.length - 1];
    setBoard(snap.board);
    setTurn(snap.turn);
    setCastling(snap.castling);
    setLastMove(snap.lastMove);
    setNotation(snap.notation);
    setCapturedByWhite(snap.capturedByWhite);
    setCapturedByBlack(snap.capturedByBlack);
    setWhiteClock(snap.whiteClock);
    setBlackClock(snap.blackClock);
    setHistory((prev) => prev.slice(0, -1));
    setSelected(null);
    setPendingPromo(null);
    setStatus('playing');
    setAiThinking(false);
    setBotReaction(null);
    casualSfx.click();
  };

  const resetChess = (nextClockMode?: ChessClockMode) => {
    const modeToUse = nextClockMode ?? clockMode;
    const targetSeconds = CLOCK_MODES.find((m) => m.id === modeToUse)?.seconds ?? 300;
    setBoard(createInitialChessBoard());
    setTurn('w');
    setCastling(createInitialCastlingRights());
    setSelected(null);
    setLastMove(null);
    setHistory([]);
    setNotation([]);
    setCapturedByWhite([]);
    setCapturedByBlack([]);
    setPendingPromo(null);
    setWhiteClock(targetSeconds);
    setBlackClock(targetSeconds);
    setStatus('playing');
    setAiThinking(false);
    setBotReaction(null);
    setWhiteCards([]);
    setBlackCards([]);
    setQueenShieldColor(null);
    setFrozenSq(null);
    setChaosNotice(null);
    setTurnCount(0);
    casualSfx.switch();
  };

  const inCheckColor: ChessColor | null =
    status === 'playing' && isKingInCheck(board, turn) ? turn : null;

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  return (
    <div
      className="quime-pixel-ui quime-pixel-shell w-full h-full flex items-center justify-center p-4 overflow-y-auto"
      style={{ imageRendering: 'pixelated', fontFamily: QUIME_PIXEL_FONT_STACK }}
    >
      <style>{`
        @keyframes chess-piece-pop {
          0% { transform: scale(0.84) translateY(-4px); opacity: 0.78; }
          65% { transform: scale(1.06) translateY(0); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes chess-check-pulse {
          0%, 100% { box-shadow: inset 0 0 0 2px #F7C648, inset 0 0 0 4px #E84A63; }
          50% { box-shadow: inset 0 0 0 3px #F4ECD8, inset 0 0 0 6px #A82628; }
        }
        @keyframes chess-last-glow {
          0% { opacity: 0.95; }
          100% { opacity: 0.45; }
        }
        @media (prefers-reduced-motion: reduce) {
          .chess-anim-reduce { animation: none !important; transition: none !important; }
        }
      `}</style>
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-[minmax(0,512px)_1fr] gap-5 items-start">
        {/* Left: Pixel-Art Casa de Repouso Chess Board + Optional Clocks */}
        <div className="relative mx-auto w-full max-w-[512px] space-y-2.5">
          {clockSpec.seconds !== null && (
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div
                className={`flex items-center gap-2 px-3 py-1.5 rounded-none border-2 text-xs font-bold shadow-[3px_3px_0_0_#181425] ${
                  turn === 'b' && status === 'playing'
                    ? blackClock <= 30
                      ? 'bg-[#3D1523] border-[#E84A63] text-[#FFE0E6] animate-pulse'
                      : 'bg-[#523819] border-[#F7C648] text-[#FFF2C2]'
                    : 'bg-[#3A261E] border-[#825036] text-[#DBAB74]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{vsBot ? 'IA (Pretas)' : 'Pretas'}</span>
                <span className="text-sm font-black tabular-nums">{formatClockTime(blackClock)}</span>
              </div>

              <div
                className={`flex items-center gap-2 px-3 py-1.5 rounded-none border-2 text-xs font-bold shadow-[3px_3px_0_0_#181425] ${
                  turn === 'w' && status === 'playing'
                    ? whiteClock <= 30
                      ? 'bg-[#3D1523] border-[#E84A63] text-[#FFE0E6] animate-pulse'
                      : 'bg-[#133126] border-[#4FD17B] text-[#DDFBE7]'
                    : 'bg-[#3A261E] border-[#825036] text-[#DBAB74]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Brancas</span>
                <span className="text-sm font-black tabular-nums">{formatClockTime(whiteClock)}</span>
              </div>
            </div>
          )}

          <div className={`relative rounded-none p-3 border-2 transition-colors ${theme.frameClass}`}>
            <span className="pointer-events-none absolute top-1 left-1 w-1.5 h-1.5 bg-[#DBAB74]/75" />
            <span className="pointer-events-none absolute top-1 right-1 w-1.5 h-1.5 bg-[#DBAB74]/75" />
            <span className="pointer-events-none absolute bottom-1 left-1 w-1.5 h-1.5 bg-[#DBAB74]/75" />
            <span className="pointer-events-none absolute bottom-1 right-1 w-1.5 h-1.5 bg-[#DBAB74]/75" />
            <div className={`grid grid-cols-8 aspect-square rounded-none overflow-hidden border-2 ${theme.innerBorderClass}`}>
              {board.map((row, r) =>
                row.map((cell, c) => {
                  const isLight = (r + c) % 2 === 0;
                  const isSelected = selected?.[0] === r && selected?.[1] === c;
                  const isLegal = legalMoves.some(([mr, mc]) => mr === r && mc === c);
                  const isLastFrom = lastMove?.from[0] === r && lastMove?.from[1] === c;
                  const isLastTo = lastMove?.to[0] === r && lastMove?.to[1] === c;
                  const isLast = isLastFrom || isLastTo;
                  const isCheckKing =
                    inCheckColor !== null && cell?.type === 'K' && cell.color === inCheckColor;
                  const isFogged = visibleSquares !== null && !visibleSquares.has(`${r}-${c}`);
                  const isFrozen = frozenSq !== null && frozenSq[0] === r && frozenSq[1] === c;
                  const isShieldedQueen =
                    queenShieldColor !== null && cell?.type === 'Q' && cell.color === queenShieldColor;

                  let bgClass = isLight ? theme.lightSquare : theme.darkSquare;
                  if (isLast && !isFogged) bgClass = isLight ? theme.lastLight : theme.lastDark;
                  if (isSelected) bgClass = theme.selectedSquare;
                  if (isCheckKing && !isFogged) bgClass = theme.checkSquare;

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onClick={() => handleSquareClick(r, c)}
                      style={
                        isCheckKing && !isFogged
                          ? { animation: 'chess-check-pulse 1.15s ease-in-out infinite' }
                          : undefined
                      }
                      className={`relative flex items-center justify-center transition-colors duration-200 cursor-pointer ${bgClass}`}
                    >
                      {isFogged && (
                        <span className="pointer-events-none absolute inset-0 bg-zinc-950/88 z-20" />
                      )}
                      {isFrozen && !isFogged && (
                        <span className="pointer-events-none absolute inset-0 bg-cyan-400/30 ring-2 ring-inset ring-cyan-300 z-10" />
                      )}
                      {isShieldedQueen && !isFogged && (
                        <span className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-amber-300 bg-amber-400/20 z-10" />
                      )}
                      {/* Subtle Last Move Animated Highlight Ring */}
                      {isLast && !isSelected && !isCheckKing && !isFogged && (
                        <span
                          key={`last-${moveAnimSeq}-${r}-${c}`}
                          className={`chess-anim-reduce pointer-events-none absolute inset-0.5 rounded-none ring-2 ring-inset ${theme.lastRing}`}
                          style={{ animation: 'chess-last-glow 0.7s steps(4) forwards' }}
                        />
                      )}

                      {/* Coordinate labels */}
                      {c === 0 && (
                        <span
                          className={`absolute top-0.5 left-1 text-[9px] font-bold leading-none ${
                            isLight ? theme.coordOnLight : theme.coordOnDark
                          }`}
                        >
                          {8 - r}
                        </span>
                      )}
                      {r === 7 && (
                        <span
                          className={`absolute bottom-0.5 right-1 text-[9px] font-bold leading-none ${
                            isLight ? theme.coordOnLight : theme.coordOnDark
                          }`}
                        >
                          {files[c]}
                        </span>
                      )}

                      {cell && (
                        <div
                          key={isLastTo ? `moved-${moveAnimSeq}` : undefined}
                          className="chess-anim-reduce w-full h-full flex items-center justify-center"
                          style={
                            isLastTo
                              ? { animation: 'chess-piece-pop 200ms steps(4)' }
                              : undefined
                          }
                        >
                          <PixelChessPieceSvg piece={cell} neonTheme={themeId === 'neon'} />
                        </div>
                      )}

                      {/* Pixel legal move indicator */}
                      {isLegal && !cell && (
                        <span className={`w-3 h-3 rounded-none pointer-events-none ${theme.legalDot}`} />
                      )}
                      {isLegal && cell && (
                        <span className="absolute inset-1 rounded-none border-[3px] border-rose-500 pointer-events-none" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Pawn Promotion Picker Overlay */}
          {pendingPromo && (
            <div
              className="absolute inset-0 flex items-center justify-center z-20"
              style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.82) }}
            >
              <PixelPanel tone="gold" elevated className="text-center">
                <p className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: QUIME_PALETTE.uiGold }}>
                  Promover Peão
                </p>
                <div className="flex items-center gap-2">
                  {(['Q', 'R', 'B', 'N'] as ChessPieceType[]).map((pt) => (
                    <PixelButton
                      key={pt}
                      tone="wood"
                      onClick={() => {
                        const move: ChessMove = { ...pendingPromo, promotion: pt };
                        setPendingPromo(null);
                        commitMove(move, true);
                      }}
                      className="w-14 h-14 !p-1"
                    >
                      <PixelChessPieceSvg piece={{ color: turn, type: pt }} neonTheme={themeId === 'neon'} />
                    </PixelButton>
                  ))}
                </div>
              </PixelPanel>
            </div>
          )}
        </div>

        {/* Right: Pixel-Art Casa de Repouso Match Panel */}
        <PixelPanel tone="wood" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#593627]">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4" style={{ color: QUIME_PALETTE.uiGold }} />
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiCream }}>
                  Mesa de Xadrez
                </h3>
                <p className="text-[10px]" style={{ color: QUIME_PALETTE.dirt[4] }}>Casa de Repouso</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <PixelBadge tone="gold">{wins} vitórias</PixelBadge>
              <PixelButton
                tone="wood"
                size="xs"
                onClick={() => {
                  const next = !muted;
                  setCasualAudioMuted(next);
                  setMuted(next);
                }}
                title={muted ? 'Ativar som' : 'Silenciar'}
                aria-label={muted ? 'Ativar som' : 'Silenciar'}
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </PixelButton>
              {onExit && (
                <PixelButton tone="rose" size="xs" onClick={onExit} title="Voltar">
                  <LogOut className="w-3 h-3" />
                  Sair
                </PixelButton>
              )}
            </div>
          </div>

          {/* Board Theme Selector */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] flex items-center gap-1 mr-0.5" style={{ color: QUIME_PALETTE.dirt[4] }}>
              <Palette className="w-3 h-3" />
              Tema:
            </span>
            {(Object.keys(CHESS_THEMES) as ChessThemeId[]).map((id) => {
              const t = CHESS_THEMES[id];
              return (
                <PixelButton
                  key={id}
                  tone="gold"
                  size="xs"
                  active={themeId === id}
                  onClick={() => {
                    setThemeId(id);
                    casualSfx.click();
                  }}
                >
                  <span
                    className="w-2.5 h-2.5 border border-[#181425]"
                    style={{ backgroundColor: t.swatch }}
                  />
                  {t.label}
                </PixelButton>
              );
            })}
          </div>

          {/* Clock Mode Selector */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] flex items-center gap-1 mr-0.5" style={{ color: QUIME_PALETTE.dirt[4] }}>
              <Clock className="w-3 h-3" />
              Relógio:
            </span>
            {CLOCK_MODES.map((m) => (
              <PixelButton
                key={m.id}
                tone="sky"
                size="xs"
                active={clockMode === m.id}
                onClick={() => {
                  setClockMode(m.id);
                  resetChess(m.id);
                }}
              >
                {m.label}
              </PixelButton>
            ))}
          </div>

          {/* Mode & Difficulty */}
          <div className="flex flex-wrap items-center gap-1.5">
            <PixelButton
              tone="wood"
              size="xs"
              onClick={() => {
                setVsBot((v) => !v);
                resetChess();
              }}
            >
              {vsBot ? <Swords className="w-3.5 h-3.5" style={{ color: QUIME_PALETTE.uiGold }} /> : <Users className="w-3.5 h-3.5" style={{ color: QUIME_PALETTE.uiSky }} />}
              {vsBot ? 'vs IA' : '2P Local'}
            </PixelButton>

            {vsBot &&
              (['facil', 'medio', 'mestre'] as ChessDifficulty[]).map((d) => (
                <PixelButton
                  key={d}
                  tone="gold"
                  size="xs"
                  active={difficulty === d}
                  onClick={() => {
                    setDifficulty(d);
                    casualSfx.click();
                  }}
                >
                  {d === 'facil' ? 'Fácil' : d === 'medio' ? 'Médio' : 'Mestre'}
                </PixelButton>
              ))}

            {vsBot && (
              <GameAiToggle
                enabled={aiGemmaEnabled}
                onChange={setAiGemmaEnabled}
                compact
              />
            )}

            <AccessibleTooltip content="Xadrez Caótico: compra 1 carta tática a cada 3 turnos (Teleporte, Escudo, Congelar, Troca)">
              <PixelButton
                tone="amber"
                size="xs"
                active={chaosMode}
                onClick={() => {
                  setChaosMode((v) => !v);
                  casualSfx.click();
                }}
              >
                <Flame className="w-3.5 h-3.5" />
                Caótico
              </PixelButton>
            </AccessibleTooltip>

            <AccessibleTooltip content="Névoa de Guerra: escurece casas fora do alcance/visão das suas peças">
              <PixelButton
                tone="violet"
                size="xs"
                active={fogOfWar}
                onClick={() => {
                  setFogOfWar((v) => !v);
                  casualSfx.click();
                }}
              >
                <EyeOff className="w-3.5 h-3.5" />
                Névoa
              </PixelButton>
            </AccessibleTooltip>
          </div>

          {/* Chaos Mode Tactical Cards Hand */}
          {chaosMode && (
            <PixelPanel tone="amber" elevated noPadding className="p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold flex items-center gap-1" style={{ color: QUIME_PALETTE.uiGold }}>
                  <Sparkles className="w-3 h-3" /> Cartas Táticas ({turn === 'w' ? 'Brancas' : 'Pretas'})
                </span>
                <span className="text-[10px]" style={{ color: QUIME_PALETTE.dirt[4] }}>
                  Próxima em {3 - (turnCount % 3)} turno(s)
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(turn === 'w' ? whiteCards : blackCards).length === 0 ? (
                  <span className="text-[11px]" style={{ color: QUIME_PALETTE.dirt[4] }}>
                    Jogue 3 turnos para comprar sua primeira carta de poder.
                  </span>
                ) : (
                  (turn === 'w' ? whiteCards : blackCards).map((cid, idx) => {
                    const def = CHAOS_CARDS.find((c) => c.id === cid)!;
                    return (
                      <AccessibleTooltip key={`${cid}-${idx}`} content={def.desc}>
                        <PixelButton tone="amber" size="xs" onClick={() => useChaosCard(cid, idx)}>
                          <span>{def.emoji}</span>
                          <span>{def.label}</span>
                        </PixelButton>
                      </AccessibleTooltip>
                    );
                  })
                )}
              </div>
              {chaosNotice && (
                <div className="text-[10px] font-medium" style={{ color: QUIME_PALETTE.uiCream }}>{chaosNotice}</div>
              )}
            </PixelPanel>
          )}

          {/* Status Banner */}
          <PixelPanel
            noPadding
            tone={
              status === 'checkmate_w' || status === 'timeout_b'
                ? 'emerald'
                : status === 'checkmate_b' || status === 'timeout_w' || inCheckColor
                  ? 'rose'
                  : 'wood'
            }
            className="px-3 py-2 text-xs font-bold"
          >
            {status === 'checkmate_w'
              ? 'Xeque-Mate! Vitória das Brancas!'
              : status === 'checkmate_b'
                ? 'Xeque-Mate! Vitória das Pretas.'
                : status === 'timeout_b'
                  ? 'Tempo esgotado das Pretas! Vitória das Brancas!'
                  : status === 'timeout_w'
                    ? 'Tempo esgotado das Brancas! Vitória das Pretas.'
                    : status === 'stalemate'
                      ? 'Empate por Afogamento!'
                      : inCheckColor
                        ? `XEQUE no Rei das ${inCheckColor === 'w' ? 'Brancas' : 'Pretas'}!`
                        : `Turno: ${turn === 'w' ? 'Brancas (Você)' : vsBot ? (aiThinking ? 'Gemma pensando...' : 'IA pensando...') : 'Pretas'}`}
          </PixelPanel>

          {vsBot && aiGemmaEnabled && (aiThinking || botReaction) && (
            <PixelPanel tone="violet" noPadding className="px-3 py-2 text-[11px] flex items-center gap-2">
              {aiThinking ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Gemma analisando posição...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: QUIME_PALETTE.uiViolet }} />
                  <span className="truncate">&ldquo;{botReaction}&rdquo;</span>
                </>
              )}
            </PixelPanel>
          )}

          {/* Captured Material */}
          <PixelPanel tone="wood" noPadding className="p-2.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px]" style={{ color: QUIME_PALETTE.dirt[4] }}>Capturas Brancas</span>
              {materialDelta > 0 && (
                <span className="text-[11px] font-bold" style={{ color: QUIME_PALETTE.uiEmerald }}>+{materialDelta}</span>
              )}
            </div>
            <div className="flex flex-wrap gap-0.5 min-h-[20px]">
              {capturedByWhite.length === 0 ? (
                <span className="text-[10px]" style={{ color: QUIME_PALETTE.dirt[3] }}>—</span>
              ) : (
                capturedByWhite.map((p, idx) => (
                  <div key={idx} className="w-5 h-5">
                    <PixelChessPieceSvg piece={{ color: 'b', type: p }} neonTheme={themeId === 'neon'} />
                  </div>
                ))
              )}
            </div>
            <div className="flex items-center justify-between pt-1 border-t-2 border-[#593627]">
              <span className="text-[11px]" style={{ color: QUIME_PALETTE.dirt[4] }}>Capturas Pretas</span>
              {materialDelta < 0 && (
                <span className="text-[11px] font-bold" style={{ color: QUIME_PALETTE.uiRose }}>+{Math.abs(materialDelta)}</span>
              )}
            </div>
            <div className="flex flex-wrap gap-0.5 min-h-[20px]">
              {capturedByBlack.length === 0 ? (
                <span className="text-[10px]" style={{ color: QUIME_PALETTE.dirt[3] }}>—</span>
              ) : (
                capturedByBlack.map((p, idx) => (
                  <div key={idx} className="w-5 h-5">
                    <PixelChessPieceSvg piece={{ color: 'w', type: p }} neonTheme={themeId === 'neon'} />
                  </div>
                ))
              )}
            </div>
          </PixelPanel>

          {/* Algebraic Move History */}
          <PixelPanel tone="wood" noPadding className="p-2.5">
            <div className="text-[11px] font-bold mb-1.5" style={{ color: QUIME_PALETTE.dirt[4] }}>
              Histórico ({notation.length} lances · Roque suportado)
            </div>
            <div className="h-28 overflow-y-auto quime-pixel-scroll grid grid-cols-2 gap-x-3 gap-y-1 text-xs pr-1">
              {notation.length === 0 ? (
                <span className="col-span-2 text-[11px]" style={{ color: QUIME_PALETTE.dirt[3] }}>
                  Mova uma peça branca para começar.
                </span>
              ) : (
                Array.from({ length: Math.ceil(notation.length / 2) }).map((_, i) => (
                  <React.Fragment key={i}>
                    <div style={{ color: QUIME_PALETTE.uiGold }}>
                      {i + 1}. {notation[i * 2]}
                    </div>
                    <div style={{ color: QUIME_PALETTE.uiCream }}>{notation[i * 2 + 1] || ''}</div>
                  </React.Fragment>
                ))
              )}
            </div>
          </PixelPanel>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <PixelButton
              tone="wood"
              onClick={handleUndo}
              disabled={history.length === 0}
              className="flex-1"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Desfazer
            </PixelButton>
            <PixelButton
              tone="gold"
              active
              onClick={() => resetChess()}
              className="flex-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Nova Partida
            </PixelButton>
          </div>
        </PixelPanel>
      </div>
    </div>
  );
}

export default ChessGamePanel;
