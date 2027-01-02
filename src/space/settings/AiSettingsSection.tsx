import { useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  PlugZap,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import {
  AI_PROVIDER_LIST,
  AI_PROVIDER_PRESETS,
  switchAiProvider,
  testAiConnection,
  type AiConnectionTestResult,
  type AiProviderId,
} from '../../services/aiService';
import { useAiConfig } from '../../core/hooks/useAiConfig';
import { AccessibleTooltip } from '../../shared/ui';

interface AiSettingsSectionProps {
  onNotify: (msg: string) => void;
}

const FIELD_CLS =
  'w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none transition-colors';

const TAG_BADGE_MAP: Record<'leve' | 'rp-livre' | 'geral' | 'rapido', string> = {
  leve: 'Leve',
  'rp-livre': 'RP Livre',
  geral: 'Geral',
  rapido: 'Rápido',
};

const OLLAMA_CORS_PS = `[System.Environment]::SetEnvironmentVariable('OLLAMA_ORIGINS', '*', 'User')`;
const OLLAMA_CORS_CMD = `setx OLLAMA_ORIGINS "*"`;

export function AiSettingsSection({ onNotify }: AiSettingsSectionProps) {
  const { config, ready, updateConfig } = useAiConfig();
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AiConnectionTestResult | null>(null);
  const [guideTab, setGuideTab] = useState<'local' | 'nuvem'>('local');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const preset = AI_PROVIDER_PRESETS[config.provider];

  const handleSelectProvider = (providerId: AiProviderId) => {
    setTestResult(null);
    updateConfig((prev) => switchAiProvider(prev, providerId));
  };

  const handleCopyCommand = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(id);
      onNotify('Comando copiado!');
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === id ? null : curr));
      }, 1800);
    } catch {
      onNotify('Não foi possível copiar automaticamente.');
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testAiConnection(config);
      setTestResult(res);
      onNotify(res.ok ? 'Conexão com a IA confirmada!' : res.message);
    } finally {
      setTesting(false);
    }
  };

  const localProviders = AI_PROVIDER_LIST.filter((p) => p.mode === 'local');
  const cloudProviders = AI_PROVIDER_LIST.filter((p) => p.mode === 'cloud');

  return (
    <div className="space-y-5">
      {/* Cabeçalho + Toggle Master */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
            <Sparkles className="w-[18px] h-[18px]" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Central de IA (100% Opcional)
              </h3>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                  ready
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : config.enabled
                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                      : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                }`}
              >
                {ready ? 'Pronta' : config.enabled ? 'Falta configurar' : 'Desativada'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Offline ou desligada, o O-Dirã segue funcionando normalmente em todos os módulos.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={config.enabled}
            aria-label={config.enabled ? 'Desativar IA opcional' : 'Ativar IA opcional'}
            onClick={() => updateConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              config.enabled ? 'bg-[var(--accent-primary)]' : 'bg-[var(--border-subtle)]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                config.enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Troca rápida de provedor */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <Cpu className="w-[15px] h-[15px] text-[var(--accent-primary)]" strokeWidth={1.75} />
            Provedor & Modelo
          </div>
          <span className="text-[10px] text-[var(--text-secondary)] flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
            Chaves salvas só localmente neste navegador
          </span>
        </div>

        <div className="space-y-2.5">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
              IA Local (Gratuita • Sem restrições)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {localProviders.map((item) => {
                const active = config.provider === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectProvider(item.id)}
                    className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 hover:border-[var(--accent-primary)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {item.name}
                      </span>
                      <Server className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)] truncate mt-0.5">
                      {item.badge}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
              APIs na Nuvem
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {cloudProviders.map((item) => {
                const active = config.provider === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectProvider(item.id)}
                    className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 hover:border-[var(--accent-primary)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {item.name}
                      </span>
                      <KeyRound className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)] truncate mt-0.5">
                      {item.badge}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Campos de conexão */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Endpoint / URL Base
            </span>
            <input
              type="text"
              value={config.baseUrl}
              onChange={(e) => updateConfig((prev) => ({ ...prev, baseUrl: e.target.value }))}
              placeholder={preset.defaultBaseUrl}
              className={`${FIELD_CLS} font-mono`}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Modelo
            </span>
            <input
              type="text"
              value={config.model}
              onChange={(e) => updateConfig((prev) => ({ ...prev, model: e.target.value }))}
              placeholder={preset.defaultModel}
              className={`${FIELD_CLS} font-mono`}
            />
          </label>
        </div>

        {/* Chips de modelos sugeridos + detectados */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-medium text-[var(--text-secondary)]">
            Sugestões rápidas para {preset.name}:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {preset.models.map((m) => {
              const selected = config.model.trim() === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateConfig((prev) => ({ ...prev, model: m.id }))}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] border transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{m.label}</span>
                  <span className="text-[9px] uppercase tracking-wider px-1 py-0.5 rounded bg-[var(--bg-surface)]/80 text-[var(--accent-primary)]">
                    {TAG_BADGE_MAP[m.tag]}
                  </span>
                </button>
              );
            })}
            {testResult?.modelsDetected &&
              testResult.modelsDetected
                .filter((id) => !preset.models.some((m) => m.id === id))
                .slice(0, 8)
                .map((detectedId) => (
                  <button
                    key={detectedId}
                    type="button"
                    onClick={() => updateConfig((prev) => ({ ...prev, model: detectedId }))}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono border transition-colors cursor-pointer ${
                      config.model.trim() === detectedId
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400'
                    }`}
                  >
                    {detectedId}
                  </button>
                ))}
          </div>
        </div>

        {/* API Key (quando nuvem ou opcional em custom) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Chave de API {preset.requiresApiKey ? '(obrigatória)' : '(opcional em local)'}
              </span>
              {preset.keyUrl && (
                <a
                  href={preset.keyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--accent-primary)] hover:underline"
                >
                  Gerar chave
                  <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
                </a>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type={showKey ? 'text' : 'password'}
                value={config.apiKey}
                onChange={(e) => updateConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
                placeholder={
                  preset.requiresApiKey
                    ? 'Cole sua chave aqui (salva só no navegador)...'
                    : 'Não precisa para Ollama/LM Studio'
                }
                autoComplete="off"
                className={`${FIELD_CLS} font-mono`}
              />
              <AccessibleTooltip content={showKey ? 'Ocultar chave' : 'Mostrar chave'}>
                <button
                  type="button"
                  aria-label={showKey ? 'Ocultar chave' : 'Mostrar chave'}
                  onClick={() => setShowKey((v) => !v)}
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {showKey ? (
                    <EyeOff className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  ) : (
                    <Eye className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  )}
                </button>
              </AccessibleTooltip>
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Sua persona padrão nos chats de RP
            </span>
            <input
              type="text"
              value={config.defaultUserPersona}
              onChange={(e) =>
                updateConfig((prev) => ({ ...prev, defaultUserPersona: e.target.value }))
              }
              placeholder="Ex.: Viajante, Narrador, seu nome..."
              className={FIELD_CLS}
            />
          </label>
        </div>

        {/* Temperatura, Max Tokens e Botão Testar Conexão */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]/70">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <span>Criatividade</span>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={config.temperature}
                onChange={(e) =>
                  updateConfig((prev) => ({ ...prev, temperature: Number(e.target.value) }))
                }
                className="w-24 accent-[var(--accent-primary)]"
              />
              <span className="font-mono tabular-nums text-[var(--text-primary)] w-8">
                {config.temperature.toFixed(2)}
              </span>
            </label>

            <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <span>Limite</span>
              <select
                value={config.maxTokens}
                onChange={(e) =>
                  updateConfig((prev) => ({ ...prev, maxTokens: Number(e.target.value) }))
                }
                className="px-2 py-1 text-xs rounded-md bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-mono tabular-nums"
              >
                <option value={512}>512 tokens</option>
                <option value={1024}>1024 tokens</option>
                <option value={2048}>2048 tokens</option>
                <option value={4096}>4096 tokens</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            disabled={testing}
            onClick={handleTest}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
          >
            {testing ? (
              <RefreshCw className="w-[15px] h-[15px] animate-spin" strokeWidth={1.75} />
            ) : (
              <PlugZap className="w-[15px] h-[15px]" strokeWidth={1.75} />
            )}
            <span>{testing ? 'Testando...' : 'Testar Conexão'}</span>
          </button>
        </div>

        {/* Resultado do teste */}
        {testResult && (
          <div
            className={`rounded-lg px-3 py-2.5 text-xs border space-y-1 ${
              testResult.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            <div className="font-medium">{testResult.message}</div>
            {testResult.hint && (
              <div className="text-[11px] opacity-90">{testResult.hint}</div>
            )}
          </div>
        )}
      </div>

      {/* Guia Passo a Passo Embutido */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <Terminal className="w-[15px] h-[15px] text-[var(--accent-primary)]" strokeWidth={1.75} />
            Guia Rápido de Configuração
          </div>
          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-0.5">
            <button
              type="button"
              onClick={() => setGuideTab('local')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                guideTab === 'local'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              IA Local (Gratuita)
            </button>
            <button
              type="button"
              onClick={() => setGuideTab('nuvem')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                guideTab === 'nuvem'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              APIs na Nuvem
            </button>
          </div>
        </div>

        {guideTab === 'local' ? (
          <div className="space-y-3 text-xs text-[var(--text-secondary)]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <a
                href="https://ollama.com/download"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 hover:border-[var(--accent-primary)] text-[var(--text-primary)] transition-colors"
              >
                <div>
                  <div className="font-semibold text-xs">1. Baixar Ollama</div>
                  <div className="text-[10px] text-[var(--text-secondary)]">
                    ollama.com/download
                  </div>
                </div>
                <ExternalLink className="w-[15px] h-[15px] text-[var(--accent-primary)] shrink-0" strokeWidth={1.75} />
              </a>

              <a
                href="https://lmstudio.ai"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 hover:border-[var(--accent-primary)] text-[var(--text-primary)] transition-colors"
              >
                <div>
                  <div className="font-semibold text-xs">Ou usar LM Studio</div>
                  <div className="text-[10px] text-[var(--text-secondary)]">
                    lmstudio.ai (ativar Local Server + CORS)
                  </div>
                </div>
                <ExternalLink className="w-[15px] h-[15px] text-[var(--accent-primary)] shrink-0" strokeWidth={1.75} />
              </a>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[var(--text-primary)]">
                2. Liberar CORS no Windows (para o navegador conectar ao Ollama):
              </div>
              <div className="space-y-1.5">
                {[
                  { id: 'cors-ps', label: 'PowerShell', cmd: OLLAMA_CORS_PS },
                  { id: 'cors-cmd', label: 'CMD', cmd: OLLAMA_CORS_CMD },
                ].map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="text-[10px] font-semibold text-[var(--accent-primary)] shrink-0">
                        {item.label}
                      </span>
                      <code className="text-[11px] font-mono text-[var(--text-primary)] truncate">
                        {item.cmd}
                      </code>
                    </div>
                    <AccessibleTooltip content="Copiar comando">
                      <button
                        type="button"
                        aria-label={`Copiar comando ${item.label}`}
                        onClick={() => void handleCopyCommand(item.id, item.cmd)}
                        className="w-7 h-7 rounded-md inline-flex items-center justify-center shrink-0 hover:bg-[var(--hover-tint)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {copiedKey === item.id ? (
                          <Check className="w-[15px] h-[15px] text-emerald-400" strokeWidth={1.75} />
                        ) : (
                          <Copy className="w-[15px] h-[15px]" strokeWidth={1.75} />
                        )}
                      </button>
                    </AccessibleTooltip>
                  </div>
                ))}
              </div>
              <div className="text-[10px] text-[var(--text-secondary)]">
                Após rodar o comando, feche o Ollama na bandeja do Windows e abra novamente.
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-[var(--text-primary)]">
                3. Baixar um modelo (leve ou sem censura para RP):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {[
                  { id: 'pull-gemma', label: 'Leve (rápido)', cmd: 'ollama pull gemma4:e2b' },
                  { id: 'pull-dolphin', label: 'RP sem censura', cmd: 'ollama pull dolphin-mistral:7b' },
                ].map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] text-[var(--accent-primary)] font-semibold">
                        {item.label}
                      </div>
                      <code className="text-[11px] font-mono text-[var(--text-primary)] block truncate">
                        {item.cmd}
                      </code>
                    </div>
                    <AccessibleTooltip content="Copiar comando">
                      <button
                        type="button"
                        aria-label={`Copiar ${item.cmd}`}
                        onClick={() => void handleCopyCommand(item.id, item.cmd)}
                        className="w-7 h-7 rounded-md inline-flex items-center justify-center shrink-0 hover:bg-[var(--hover-tint)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {copiedKey === item.id ? (
                          <Check className="w-[15px] h-[15px] text-emerald-400" strokeWidth={1.75} />
                        ) : (
                          <Copy className="w-[15px] h-[15px]" strokeWidth={1.75} />
                        )}
                      </button>
                    </AccessibleTooltip>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 text-xs text-[var(--text-secondary)]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <a
                href="https://openrouter.ai/keys"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 hover:border-[var(--accent-primary)] text-[var(--text-primary)] transition-colors"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-xs truncate">OpenRouter</div>
                  <div className="text-[10px] text-[var(--text-secondary)] truncate">
                    Modelos livres & RP + grátis
                  </div>
                </div>
                <ExternalLink className="w-[15px] h-[15px] text-[var(--accent-primary)] shrink-0" strokeWidth={1.75} />
              </a>

              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 hover:border-[var(--accent-primary)] text-[var(--text-primary)] transition-colors"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-xs truncate">Google AI Studio</div>
                  <div className="text-[10px] text-[var(--text-secondary)] truncate">
                    Chave gratuita Gemini
                  </div>
                </div>
                <ExternalLink className="w-[15px] h-[15px] text-[var(--accent-primary)] shrink-0" strokeWidth={1.75} />
              </a>

              <a
                href="https://console.groq.com/keys"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 hover:border-[var(--accent-primary)] text-[var(--text-primary)] transition-colors"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-xs truncate">Groq Console</div>
                  <div className="text-[10px] text-[var(--text-secondary)] truncate">
                    Llama ultra rápido
                  </div>
                </div>
                <ExternalLink className="w-[15px] h-[15px] text-[var(--accent-primary)] shrink-0" strokeWidth={1.75} />
              </a>
            </div>

            <div className="px-3 py-2 rounded-lg bg-[var(--bg-surface-elevated)]/60 border border-[var(--border-subtle)] text-[11px]">
              Gere a chave no provedor desejado, selecione o provedor acima e cole no campo{' '}
              <strong className="text-[var(--text-primary)]">Chave de API</strong>. Ela fica
              armazenada apenas localmente no seu navegador e nunca é enviada para a nuvem do
              O-Dirã.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
