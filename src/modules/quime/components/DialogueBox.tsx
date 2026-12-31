import { useEffect, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { getFacesetRect, MZ_FACE_SIZE } from '../mzAssets';
import type { ActiveDialogueState, MzFacesetRef } from '../types';

function FacePortrait({ face }: { face: MzFacesetRef }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const r = getFacesetRect(face);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, canvas.width, canvas.height);
    };
    img.src = face.path;
  }, [face]);

  return (
    <canvas
      ref={canvasRef}
      width={MZ_FACE_SIZE}
      height={MZ_FACE_SIZE}
      className="w-[68px] h-[68px] sm:w-[82px] sm:h-[82px] shrink-0 rounded-xl border border-amber-200/30 bg-[#1a1612] shadow-inner"
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    />
  );
}

export interface DialogueBoxProps {
  dialogue: ActiveDialogueState;
  onAdvance: () => void;
}

export function DialogueBox({ dialogue, onAdvance }: DialogueBoxProps) {
  const currentText = dialogue.lines[dialogue.index] ?? '';
  const isLast = dialogue.index >= dialogue.lines.length - 1;

  return (
    <div
      className="absolute inset-x-3 bottom-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[min(600px,calc(100%-24px))] z-30"
      role="dialog"
      aria-label={`Diálogo com ${dialogue.speaker}`}
      data-testid="quime-dialogue-box"
    >
      <button
        type="button"
        onClick={onAdvance}
        className="w-full text-left flex items-center gap-3.5 p-3 sm:p-3.5 rounded-2xl border border-amber-200/25 bg-[#1a1512]/92 backdrop-blur-md shadow-[0_12px_36px_rgba(0,0,0,0.45)] text-amber-50 hover:border-amber-200/40 transition-[opacity,transform,border-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
      >
        {dialogue.face && <FacePortrait face={dialogue.face} />}

        <div className="flex-1 min-w-0">
          {dialogue.speaker && (
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300/90 mb-0.5">
              {dialogue.speaker}
            </div>
          )}
          <p className="text-xs sm:text-[13px] leading-relaxed text-amber-50/95">
            {currentText}
          </p>
        </div>

        <div className="shrink-0 self-end flex items-center gap-1 text-[10px] font-semibold text-amber-200/75">
          {dialogue.lines.length > 1 && (
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
              {dialogue.index + 1}/{dialogue.lines.length}
            </span>
          )}
          {isLast ? (
            <span className="w-2 h-2 rounded-full bg-emerald-400/90" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-[15px] h-[15px] animate-pulse" strokeWidth={1.75} />
          )}
        </div>
      </button>
    </div>
  );
}
