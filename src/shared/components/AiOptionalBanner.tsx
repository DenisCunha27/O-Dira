import { Settings, Sparkles } from 'lucide-react';
import { openAiSettings } from '../../services/aiService';
import { AccessibleTooltip } from '../ui';

interface AiOptionalBannerProps {
  message?: string;
  compact?: boolean;
}

export function AiOptionalBanner({
  message = 'IA opcional desligada ou não configurada.',
  compact = false,
}: AiOptionalBannerProps) {
  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 ${
        compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
      } text-[var(--text-secondary)]`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Sparkles
          className="w-[15px] h-[15px] text-[var(--accent-primary)] shrink-0"
          strokeWidth={1.75}
        />
        <span className="truncate">{message}</span>
      </div>
      <AccessibleTooltip content="Abrir Configurações → IA">
        <button
          type="button"
          onClick={openAiSettings}
          aria-label="Abrir Configurações de IA"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--accent-primary)] hover:opacity-90 shrink-0 cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Configurar IA</span>
        </button>
      </AccessibleTooltip>
    </div>
  );
}
