import { useEffect } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { IconButton } from '../../shared/ui';

export type ToastTone = 'info' | 'success' | 'warning';

export interface ToastProps {
  message: string | null;
  tone?: ToastTone;
  durationMs?: number;
  onDismiss?: () => void;
}

const TONE_STYLES: Record<ToastTone, string> = {
  info: 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]',
  success: 'border-emerald-500/40 bg-[var(--bg-surface-elevated)] text-emerald-300',
  warning: 'border-amber-500/40 bg-[var(--bg-surface-elevated)] text-amber-200',
};

export function Toast({ message, tone = 'info', durationMs = 3400, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!message || !onDismiss || durationMs <= 0) return;
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [message, durationMs, onDismiss]);

  if (!message) return null;

  const Icon = tone === 'success' ? CheckCircle2 : tone === 'warning' ? AlertTriangle : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`odira-toast-enter fixed bottom-16 md:bottom-5 right-4 z-[120] max-w-sm flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-[var(--shadow-elevated)] backdrop-blur-md text-xs font-medium ${TONE_STYLES[tone]}`}
    >
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span className="flex-1 min-w-0 leading-snug text-[var(--text-primary)]">{message}</span>
      {onDismiss && (
        <IconButton label="Dispensar aviso" size="xs" variant="ghost" onClick={onDismiss}>
          <X className="w-3.5 h-3.5" />
        </IconButton>
      )}
    </div>
  );
}
