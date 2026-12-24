import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, ShieldAlert, Trash2, Wifi, XCircle } from 'lucide-react';
import type { AppSettings } from '../../core/types/vault';
import {
  DEFAULT_AI_MODEL,
  FALLBACK_AI_MODEL,
  generateAiText,
  getLocalGeminiApiKey,
  LOCAL_GEMINI_KEY_STORAGE,
  setLocalGeminiApiKey,
} from '../../services/aiService';
import {
  SETTINGS_BTN_PRIMARY_CLS,
  SETTINGS_BTN_SECONDARY_CLS,
  SETTINGS_FIELD_CLS,
  SettingsSectionCard,
} from './SettingsUiPrimitives';

interface AiSettingsSectionProps {
  settings: AppSettings;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onNotify: (msg: string) => void;
}

export function AiSettingsSection({ onNotify }: AiSettingsSectionProps) {
  const [apiKeyInput, setApiKeyInput] = useState<string>(() => getLocalGeminiApiKey());
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSaveKey = () => {
    setLocalGeminiApiKey(apiKeyInput);
    setTestResult(null);
    onNotify(
      apiKeyInput.trim()
        ? 'Chave local da API Gemini / Gemma salva apenas neste navegador.'
        : 'Chave local removida deste navegador.'
    );
  };

  const handleClearKey = () => {
    setApiKeyInput('');
    setLocalGeminiApiKey('');
    setTestResult(null);
    onNotify('Chave local removida deste navegador.');
  };

  const handleTestConnection = async () => {
    const clean = apiKeyInput.trim();
    if (!clean) return;
    setLocalGeminiApiKey(clean);
    setTesting(true);
    setTestResult(null);
    try {
      const res = await generateAiText({
        prompt: 'Responda apenas com OK.',
        maxOutputTokens: 12,
      });
      setTestResult({
        ok: true,
        message: `Conexão ativa (${res.modelUsed}).`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Falha ao testar a chave.',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-4">
      <SettingsSectionCard
        title="Chave Local da API Gemini / Gemma"
        description={`Usada pelos assistentes de estudos e geração inteligente (${DEFAULT_AI_MODEL} com fallback ${FALLBACK_AI_MODEL}).`}
        icon={<KeyRound className="w-4 h-4" />}
      >
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <span>
            <strong>Armazenamento exclusivamente local:</strong> esta chave fica gravada somente em{' '}
            <code className="font-mono">{LOCAL_GEMINI_KEY_STORAGE}</code> no seu navegador e{' '}
            <strong>nunca</strong> é exportada no cofre nem enviada na sincronização com o Google Drive.
          </span>
        </div>

        <div className="pt-2 space-y-2">
          <label className="block text-xs font-medium text-[var(--text-primary)]">
            Chave da API Google AI Studio
          </label>
          <div className="flex items-center gap-2">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="AIza..."
              autoComplete="off"
              spellCheck={false}
              className={SETTINGS_FIELD_CLS}
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? 'Ocultar chave' : 'Mostrar chave'}
              className={SETTINGS_BTN_SECONDARY_CLS}
            >
              {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="button" onClick={handleSaveKey} className={SETTINGS_BTN_PRIMARY_CLS}>
              Salvar chave local
            </button>
            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={testing || !apiKeyInput.trim()}
              className={SETTINGS_BTN_SECONDARY_CLS}
            >
              <Wifi className="w-3.5 h-3.5" />
              {testing ? 'Testando...' : 'Testar Conexão'}
            </button>
            <button
              type="button"
              onClick={handleClearKey}
              disabled={!apiKeyInput.trim()}
              className={SETTINGS_BTN_SECONDARY_CLS}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpar
            </button>
          </div>

          {testResult && (
            <div
              role="status"
              className={`mt-2 rounded-lg border px-3 py-2 text-xs flex items-center gap-2 ${
                testResult.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>
      </SettingsSectionCard>
    </div>
  );
}
