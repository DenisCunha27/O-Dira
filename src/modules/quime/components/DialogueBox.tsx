import { useEffect, useImperativeHandle, useRef, useState, type FormEvent, type Ref } from 'react';
import { ChevronRight, Loader2, SendHorizontal, Sparkles } from 'lucide-react';
import { composeCharacterFaceCanvas } from '../characterComposer';
import { getFacesetRect, MZ_FACE_SIZE } from '../mzAssets';
import type { ActiveDialogueState, MzFacesetRef, PortraitMood } from '../types';
import { PixelIconButton } from './PixelUi';
import '../quime.css';

export interface DialogueBoxHandle {
  completeOrShouldAdvance(): boolean;
}

function FacePortrait({
  face,
  fallbackAvatarUrl,
  altName,
  mood,
  moodKey,
}: {
  face?: MzFacesetRef;
  fallbackAvatarUrl?: string;
  altName: string;
  mood: PortraitMood;
  moodKey: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [fallbackAvatarUrl, face?.path, face?.index, face?.recipe]);

  useEffect(() => {
    if (!face) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    if (face.recipe?.enabled) {
      void composeCharacterFaceCanvas(face.recipe).then((composed) => {
        if (cancelled) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(composed, 0, 0, canvas.width, canvas.height);
      });
      return () => {
        cancelled = true;
      };
    }

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled) return;
      const r = getFacesetRect(face);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, canvas.width, canvas.height);
    };
    img.src = face.path;
    return () => {
      cancelled = true;
    };
  }, [face]);

  const moodClass =
    mood === 'happy'
      ? 'quime-mood-happy'
      : mood === 'surprised'
        ? 'quime-mood-surprised'
        : '';

  if (fallbackAvatarUrl && !imgFailed && !face?.recipe?.enabled) {
    return (
      <div
        key={moodKey}
        className={`w-[76px] h-[76px] sm:w-[88px] sm:h-[88px] shrink-0 p-1 quime-pixel-slot ${moodClass}`}
      >
        <img
          src={fallbackAvatarUrl}
          alt={altName}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover block"
          style={{ imageRendering: 'pixelated' }}
        />
      </div>
    );
  }

  if (!face) return null;

  return (
    <div
      key={moodKey}
      className={`w-[76px] h-[76px] sm:w-[88px] sm:h-[88px] shrink-0 p-1 quime-pixel-slot ${moodClass}`}
    >
      <canvas
        ref={canvasRef}
        width={MZ_FACE_SIZE}
        height={MZ_FACE_SIZE}
        className="w-full h-full block"
        style={{ imageRendering: 'pixelated' }}
        aria-hidden="true"
      />
    </div>
  );
}

export interface DialogueBoxProps {
  dialogue: ActiveDialogueState;
  onAdvance: () => void;
  onReply?: (message: string) => void;
  ref?: Ref<DialogueBoxHandle>;
}

const CHAR_DELAY_MS = 20;

export function DialogueBox({ dialogue, onAdvance, onReply, ref }: DialogueBoxProps) {
  const currentLine = dialogue.lines[dialogue.index];
  const fullText = currentLine?.text ?? '';
  const isLast = dialogue.index >= dialogue.lines.length - 1;
  const mood: PortraitMood = currentLine?.mood ?? 'idle';

  const activeFace: MzFacesetRef | undefined =
    dialogue.face?.isExpressionSheet && currentLine?.face
      ? currentLine.face
      : dialogue.face;

  const [visibleChars, setVisibleChars] = useState(0);
  const [replyDraft, setReplyDraft] = useState('');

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

  const handleReplySubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const clean = replyDraft.trim();
    if (!clean || !onReply || dialogue.isLoadingAi) return;
    setReplyDraft('');
    onReply(clean);
  };

  const showReplyBar = Boolean(dialogue.canReply && onReply && isLast);
  const badgeText =
    dialogue.sourceBadge === 'ia' || dialogue.sourceBadge === 'gemma'
      ? 'IA'
      : dialogue.sourceBadge === 'ficha'
        ? 'FICHA'
        : null;

  return (
    <div
      className="quime-pixel-root absolute inset-x-3 bottom-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[min(640px,calc(100%-24px))] z-30"
      role="dialog"
      aria-label={`Diálogo com ${dialogue.speaker}`}
      data-testid="quime-dialogue-box"
    >
      <div className="quime-pixel-panel text-amber-50 overflow-hidden">
        <button
          type="button"
          onClick={handleClick}
          className="w-full text-left flex items-center gap-3.5 p-3 sm:p-3.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          {(activeFace || dialogue.fallbackAvatarUrl) && (
            <FacePortrait
              face={activeFace}
              fallbackAvatarUrl={dialogue.fallbackAvatarUrl}
              altName={dialogue.speaker}
              mood={mood}
              moodKey={dialogue.index}
            />
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              {dialogue.speaker && (
                <span className="inline-flex items-center px-2 py-0.5 quime-pixel-slot-active text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  {dialogue.speaker}
                </span>
              )}
              {badgeText && (
                <span className="inline-flex items-center gap-1 px-1.5 py-px quime-pixel-slot text-[9px] font-bold uppercase text-amber-200">
                  {badgeText === 'IA' && <Sparkles className="w-2.5 h-2.5 text-emerald-300" strokeWidth={2} />}
                  {badgeText}
                </span>
              )}
              {dialogue.isLoadingAi && (
                <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase text-emerald-300/90">
                  <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2} />
                  <span>pensando...</span>
                </span>
              )}
            </div>
            <p className="quime-pixel-text text-[19px] sm:text-[21px] leading-snug text-amber-50 min-h-[1.5em]">
              {fullText.slice(0, visibleChars)}
            </p>
          </div>

          <div className="shrink-0 self-end flex items-center gap-1 text-[10px] font-bold text-amber-200">
            {dialogue.lines.length > 1 && (
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                {dialogue.index + 1}/{dialogue.lines.length}
              </span>
            )}
            {isTyping ? (
              <span className="w-2 h-3.5 bg-amber-300 animate-pulse" aria-hidden="true" />
            ) : isLast ? (
              <span className="w-2.5 h-2.5 bg-emerald-400" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-[15px] h-[15px] animate-pulse" strokeWidth={2} />
            )}
          </div>
        </button>

        {showReplyBar && (
          <form
            onSubmit={handleReplySubmit}
            className="px-3 pb-2.5 pt-1.5 border-t-2 border-[#3c2d21] bg-[#140f0b] flex items-center gap-1.5"
          >
            <input
              type="text"
              maxLength={140}
              value={replyDraft}
              onChange={(e) => setReplyDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.code === 'Escape') return;
                e.stopPropagation();
              }}
              disabled={Boolean(dialogue.isLoadingAi)}
              placeholder={`Responder para ${dialogue.speaker}...`}
              aria-label={`Responder para ${dialogue.speaker}`}
              data-testid="quime-dialogue-reply-input"
              className="flex-1 min-w-0 h-7 px-2 quime-pixel-input disabled:opacity-50"
            />
            <PixelIconButton
              type="submit"
              label="Enviar resposta"
              size="sm"
              active
              disabled={Boolean(dialogue.isLoadingAi) || !replyDraft.trim()}
              data-testid="quime-dialogue-reply-send"
            >
              <SendHorizontal className="w-[13px] h-[13px]" strokeWidth={2} />
            </PixelIconButton>
          </form>
        )}
      </div>
    </div>
  );
}
