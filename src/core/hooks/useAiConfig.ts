import { useEffect, useState } from 'react';
import {
  isAiReady,
  loadAiConfig,
  openAiSettings,
  saveAiConfig,
  subscribeAiConfig,
  type AiConfig,
} from '../../services/aiService';

export function useAiConfig() {
  const [config, setConfig] = useState<AiConfig>(() => loadAiConfig());

  useEffect(() => subscribeAiConfig(setConfig), []);

  const updateConfig = (updater: (prev: AiConfig) => AiConfig) => {
    const next = updater(loadAiConfig());
    saveAiConfig(next);
    setConfig(next);
  };

  return {
    config,
    ready: isAiReady(config),
    updateConfig,
    openAiSettings,
  };
}
