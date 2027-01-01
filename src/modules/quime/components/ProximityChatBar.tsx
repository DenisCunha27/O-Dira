import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import type { NpcEmoteKind } from '../types';
import { PixelIconButton } from './PixelUi';

const QUICK_EMOTES: ReadonlyArray<{ kind: NpcEmoteKind; glyph: string; label: string }> = [
  { kind: 'heart', glyph: '♥', label: 'Emote: Coração' },
  { kind: 'music', glyph: '♪', label: 'Emote: Música' },
  { kind: 'exclaim', glyph: '!', label: 'Emote: Exclamação' },
  { kind: 'question', glyph: '?', label: 'Emote: Dúvida' },
  { kind: 'sweat', glyph: '💧', label: 'Emote: Gota' },
  { kind: 'dots', glyph: '…', label: 'Emote: Pensando' },
];

export interface ProximityChatBarProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onSendMessage: (text: string) => void;
  onSendEmote: (emote: NpcEmoteKind) => void;
}

export function ProximityChatBar({
  open,
  onOpen,
  onClose,
  onSendMessage,
  onSendEmote,
}: ProximityChatBarProps) {
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 15);
    }
  }, [open]);

  if (!open) {
    return (
      <div className="absolute bottom-3 right-3 z-20 hidden md:flex items-center gap-1">
        <PixelIconButton
          label="Falar por proximidade (Enter)"
          tooltipSide="left"
          onClick={onOpen}
          data-testid="quime-proximity-chat-btn"
        >
          <MessageSquare className="w-[14px] h-[14px]" strokeWidth={2} />
        </PixelIconButton>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (trimmed) {
      onSendMessage(trimmed);
    }
    setText('');
    onClose();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="absolute bottom-14 md:bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(430px,94vw)] p-1.5 quime-pixel-panel flex flex-col gap-1.5"
      aria-label="Chat por proximidade"
      data-testid="quime-proximity-chat-bar"
    >
      <div className="flex items-center gap-1">
        <input
          ref={inputRef}
          type="text"
          maxLength={120}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              e.preventDefault();
              setText('');
              onClose();
            }
          }}
          placeholder="FALAR PERTO (~5 TILES)..."
          aria-label="Mensagem de fala por proximidade"
          className="flex-1 min-w-0 h-7 px-2 quime-pixel-input text-[11px]"
        />
        <PixelIconButton label="Enviar fala (Enter)" active size="sm" type="submit">
          <Send className="w-[12px] h-[12px]" strokeWidth={2} />
        </PixelIconButton>
        <PixelIconButton
          label="Fechar chat (Esc)"
          size="sm"
          onClick={() => {
            setText('');
            onClose();
          }}
        >
          <X className="w-[13px] h-[13px]" strokeWidth={2} />
        </PixelIconButton>
      </div>

      <div className="flex items-center justify-between gap-1 px-0.5">
        <span className="text-[8px] font-bold uppercase text-amber-200/70">
          SÓ QUEM ESTÁ PERTO OUVE
        </span>
        <div className="flex items-center gap-1">
          {QUICK_EMOTES.map((em) => (
            <button
              key={em.kind}
              type="button"
              aria-label={em.label}
              title={em.label}
              onClick={() => {
                onSendEmote(em.kind);
                onClose();
              }}
              className="w-6 h-5 quime-pixel-btn text-[10px] font-bold cursor-pointer inline-flex items-center justify-center"
            >
              {em.glyph}
            </button>
          ))}
        </div>
      </div>
    </form>
  );
}
