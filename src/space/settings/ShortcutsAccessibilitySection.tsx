import { Accessibility, Keyboard, Zap } from 'lucide-react';
import type { AppSettings } from '../../core/types/vault';
import {
  SettingsRangeRow,
  SettingsSectionCard,
  SettingsToggleRow,
} from './SettingsUiPrimitives';

interface ShortcutsAccessibilitySectionProps {
  settings: AppSettings;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
}

const KEYBOARD_SHORTCUTS_LIST: Array<{ keys: string; description: string }> = [
  { keys: 'Ctrl / Cmd + K', description: 'Abrir Busca Global e Comandos Rápidos' },
  { keys: 'Ctrl / Cmd + Shift + N', description: 'Abrir Captura Rápida de Nota/Tarefa' },
  { keys: 'Ctrl / Cmd + \\', description: 'Recolher ou expandir a barra lateral' },
  { keys: 'Esc', description: 'Fechar modais, menus ou paleta de busca' },
];

export function ShortcutsAccessibilitySection({
  settings,
  onUpdateSettings,
}: ShortcutsAccessibilitySectionProps) {
  return (
    <div className="space-y-4">
      <SettingsSectionCard
        title="Acessibilidade e Conforto Visual"
        description="Ajusta movimento, contraste, transparência e legendas em toda a interface."
        icon={<Accessibility className="w-4 h-4" />}
      >
        <SettingsToggleRow
          label="Animações e transições suaves"
          hint="Desative para reduzir drasticamente animações e movimentos na tela."
          checked={settings.theme.animations}
          onChange={(next) =>
            onUpdateSettings((prev) => ({
              ...prev,
              theme: { ...prev.theme, animations: next },
            }))
          }
        />
        <SettingsToggleRow
          label="Modo de alto contraste"
          hint="Reforça bordas, textos secundários e indicadores de foco de teclado."
          checked={Boolean(settings.accessibility?.highContrast)}
          onChange={(next) =>
            onUpdateSettings((prev) => ({
              ...prev,
              accessibility: { ...(prev.accessibility || {}), highContrast: next },
            }))
          }
        />
        <SettingsToggleRow
          label="Transparência reduzida"
          hint="Remove desfoque de vidro (backdrop-blur) para maior nitidez e desempenho."
          checked={Boolean(settings.chrome.reducedTransparency)}
          onChange={(next) =>
            onUpdateSettings((prev) => ({
              ...prev,
              chrome: { ...prev.chrome, reducedTransparency: next },
            }))
          }
        />
        <SettingsToggleRow
          label="Exibir legendas nos controles"
          hint="Mostra rótulos textuais ao lado de ícones na barra e módulos."
          checked={settings.chrome.showElementLegends !== false}
          onChange={(next) =>
            onUpdateSettings((prev) => ({
              ...prev,
              chrome: { ...prev.chrome, showElementLegends: next },
            }))
          }
        />
      </SettingsSectionCard>

      <SettingsSectionCard
        title="Produtividade e Salvamento"
        description="Controla atalhos globais, menus de contexto e intervalo de gravação local."
        icon={<Zap className="w-4 h-4" />}
      >
        <SettingsToggleRow
          label="Ativar atalhos globais de teclado"
          hint="Habilita Ctrl+K, Ctrl+Shift+N e Ctrl+\\."
          checked={settings.interaction.enableKeyboardShortcuts}
          onChange={(next) =>
            onUpdateSettings((prev) => ({
              ...prev,
              interaction: { ...prev.interaction, enableKeyboardShortcuts: next },
            }))
          }
        />
        <SettingsToggleRow
          label="Exibir notificações rápidas (toasts)"
          checked={settings.interaction.showToasts}
          onChange={(next) =>
            onUpdateSettings((prev) => ({
              ...prev,
              interaction: { ...prev.interaction, showToasts: next },
            }))
          }
        />
        <SettingsToggleRow
          label="Menus de contexto personalizados"
          checked={settings.interaction.enableContextMenus}
          onChange={(next) =>
            onUpdateSettings((prev) => ({
              ...prev,
              interaction: { ...prev.interaction, enableContextMenus: next },
            }))
          }
        />
        <SettingsRangeRow
          label="Intervalo de salvamento automático local"
          hint="Tempo de espera após cada edição antes de gravar no IndexedDB."
          value={settings.interaction.autoSaveMs ?? 120}
          min={80}
          max={1500}
          step={40}
          formatValue={(ms) => `${ms} ms`}
          onChange={(ms) =>
            onUpdateSettings((prev) => ({
              ...prev,
              interaction: { ...prev.interaction, autoSaveMs: ms },
            }))
          }
        />
      </SettingsSectionCard>

      <SettingsSectionCard
        title="Guia Rápido de Atalhos"
        icon={<Keyboard className="w-4 h-4" />}
      >
        <div className="divide-y divide-[var(--border-subtle)]/50">
          {KEYBOARD_SHORTCUTS_LIST.map((item) => (
            <div
              key={item.keys}
              className="py-2 flex items-center justify-between gap-3 text-xs"
            >
              <span className="text-[var(--text-secondary)]">{item.description}</span>
              <kbd className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] font-mono text-[11px] text-[var(--text-primary)] shrink-0">
                {item.keys}
              </kbd>
            </div>
          ))}
        </div>
      </SettingsSectionCard>
    </div>
  );
}
