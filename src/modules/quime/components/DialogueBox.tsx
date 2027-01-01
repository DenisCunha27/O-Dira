import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { ChevronRight } from 'lucide-react';
import { getFacesetRect, MZ_FACE_SIZE } from '../mzAssets';
import type { ActiveDialogueState, MzFacesetRef } from '../types';

export interface DialogueBoxHandle {
  /** Se ainda estiver digitando, completa a linha; caso contrário retorna false para avançar. */
  completeOrShouldAdvance(): boolean;
}

function FacePortrait({
  face,
  fallbackAvatarUrl,
  altName,
}: {
  face?: MzFacesetRef;
  fallbackAvatarUrl?: string;
  altName: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [fallbackAvatarUrl, face?.path, face?.index]);

  useEffect(() => {
    if (!face) return;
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

  if (fallbackAvatarUrl && !imgFailed) {
    return (
      <img
        src={fallbackAvatarUrl}
        alt={altName}
        onError={() => setImgFailed(true)}
        className="w-[68px] h-[68px] sm:w-[82px] sm:h-[82px] shrink-0 rounded-xl border border-amber-200/30 bg-[#1a1612] object-cover shadow-inner"
      />
    );
  }

  if (!face) return null;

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
  ref?: Ref<DialogueBoxHandle>;
}

const CHAR_DELAY_MS = 22;

export function DialogueBox({ dialogue, onAdvance, ref }: DialogueBoxProps) {
  const currentLine = dialogue.lines[dialogue.index];
  const fullText = currentLine?.text ?? '';
  const activeFace = currentLine?.face ?? dialogue.face;
  const isLast = dialogue.index >= dialogue.lines.length - 1;

  const [visibleChars, setVisibleChars] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setVisibleChars(fullText.length);
      return;
    }

    setVisibleChars(0);
    if (fullText.length === 0) return;

    const timer = window.setInterval(() => {
      setVisibleChars((prev) => {
        if (prev >= fullText.length) {
          window.clearInterval(timer);
          return fullText.length;
        }
        return prev + 1;
      });
    }, CHAR_DELAY_MS);

    return () => window.clearInterval(timer);
  }, [fullText, dialogue.index, dialogue.speaker]);

  const isTyping = visibleChars < fullText.length;

  useImperativeHandle(
    ref,
    () => ({
      completeOrShouldAdvance() {
        if (visibleChars < fullText.length) {
          setVisibleChars(fullText.length);
          return false;
        }
        return true;
      },
    }),
    [visibleChars, fullText.length]
  );

  const handleClick = () => {
    if (isTyping) {
      setVisibleChars(fullText.length);
      return;
    }
    onAdvance();
  };

  return (
    <div
      className="absolute inset-x-3 bottom-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[min(620px,calc(100%-24px))] z-30"
      role="dialog"
      aria-label={`Diálogo com ${dialogue.speaker}`}
      data-testid="quime-dialogue-box"
    >
      <button
        type="button"
        onClick={handleClick}
        className="w-full text-left flex items-center gap-3.5 p-3 sm:p-3.5 rounded-2xl border border-amber-200/25 bg-[#1a1512]/94 backdrop-blur-md shadow-[0_12px_36px_rgba(0,0,0,0.48)] text-amber-50 hover:border-amber-200/40 transition-[opacity,transform,border-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
      >
        {(activeFace || dialogue.fallbackAvatarUrl) && (
          <FacePortrait
            face={dialogue.fallbackAvatarUrl ? undefined : activeFace}
            fallbackAvatarUrl={dialogue.fallbackAvatarUrl}
            altName={dialogue.speaker}
          />
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            {dialogue.speaker && (
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300/95">
                {dialogue.speaker}
              </span>
            )}
            {dialogue.sourceBadge && (
              <span className="px-1.5 py-px rounded text-[9px] font-semibold uppercase tracking-wide bg-emerald-400/15 text-emerald-200/85 border border-emerald-300/20">
                {dialogue.sourceBadge === 'gemma' ? 'Gemma' : 'Ficha'}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-[13px] leading-relaxed text-amber-50/95 min-h-[1.4em]">
            {fullText.slice(0, visibleChars)}
          </p>
        </div>

        <div className="shrink-0 self-end flex items-center gap-1 text-[10px] font-semibold text-amber-200/75">
          {dialogue.lines.length > 1 && (
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
              {dialogue.index + 1}/{dialogue.lines.length}
            </span>
          )}
          {isTyping ? (
            <span className="w-1.5 h-3.5 bg-amber-200/80 animate-pulse rounded-xs" aria-hidden="true" />
          ) : isLast ? (
            <span className="w-2 h-2 rounded-full bg-emerald-400/90" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-[15px] h-[15px] animate-pulse" strokeWidth={1.75} />
          )}
        </div>
      </button>
    </div>
  );
}
