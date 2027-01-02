import type { FnafSavedProgress, FnafUpgradeId } from './fnafTypes';

export const FNAF_STORAGE_KEY_PREFIX = 'odira_quime_fnaf_v1_';

const UPGRADE_IDS: ReadonlyArray<FnafUpgradeId> = [
  'aux_battery',
  'silent_fan',
  'vent_sensor',
  'fast_winder',
  'fast_reboot',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampUnlockedNight(value: unknown): 1 | 2 | 3 | 4 | 5 | 6 {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 1;
  }
  const clamped = Math.max(1, Math.min(6, Math.floor(value)));
  if (clamped === 2 || clamped === 3 || clamped === 4 || clamped === 5 || clamped === 6) {
    return clamped;
  }
  return 1;
}

function clampUpgradeLevel(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(3, Math.floor(value)));
}

export function getFnafStorageKey(workspaceKey = 'default'): string {
  const safeWorkspace = (workspaceKey ?? 'default').trim() || 'default';
  return `${FNAF_STORAGE_KEY_PREFIX}${safeWorkspace}`;
}

export function createDefaultFnafProgress(): FnafSavedProgress {
  return {
    version: 1,
    unlockedNight: 1,
    completedNight6: false,
    completedCustom20: false,
    tokens: 0,
    upgrades: {
      aux_battery: 0,
      silent_fan: 0,
      vent_sensor: 0,
      fast_winder: 0,
      fast_reboot: 0,
    },
    muted: false,
    volume: 0.8,
    gentleMode: false,
  };
}

export function sanitizeFnafProgress(raw: unknown): FnafSavedProgress {
  const defaults = createDefaultFnafProgress();
  if (!isRecord(raw)) {
    return defaults;
  }

  const rawUpgrades = isRecord(raw.upgrades) ? raw.upgrades : {};
  const upgrades: Record<FnafUpgradeId, number> = {
    aux_battery: clampUpgradeLevel(rawUpgrades.aux_battery ?? defaults.upgrades.aux_battery),
    silent_fan: clampUpgradeLevel(rawUpgrades.silent_fan ?? defaults.upgrades.silent_fan),
    vent_sensor: clampUpgradeLevel(rawUpgrades.vent_sensor ?? defaults.upgrades.vent_sensor),
    fast_winder: clampUpgradeLevel(rawUpgrades.fast_winder ?? defaults.upgrades.fast_winder),
    fast_reboot: clampUpgradeLevel(rawUpgrades.fast_reboot ?? defaults.upgrades.fast_reboot),
  };

  for (const id of UPGRADE_IDS) {
    upgrades[id] = clampUpgradeLevel(upgrades[id] ?? 0);
  }

  const rawTokens = raw.tokens ?? defaults.tokens;
  const tokens =
    typeof rawTokens === 'number' && Number.isFinite(rawTokens)
      ? Math.max(0, Math.floor(rawTokens))
      : defaults.tokens;

  const rawVolume = raw.volume ?? defaults.volume;
  const volume =
    typeof rawVolume === 'number' && Number.isFinite(rawVolume)
      ? Math.max(0, Math.min(1, rawVolume))
      : defaults.volume;

  return {
    version: 1,
    unlockedNight: clampUnlockedNight(raw.unlockedNight ?? defaults.unlockedNight),
    completedNight6:
      typeof raw.completedNight6 === 'boolean' ? raw.completedNight6 : defaults.completedNight6,
    completedCustom20:
      typeof raw.completedCustom20 === 'boolean'
        ? raw.completedCustom20
        : defaults.completedCustom20,
    tokens,
    upgrades,
    muted: typeof raw.muted === 'boolean' ? raw.muted : defaults.muted,
    volume,
    gentleMode: typeof raw.gentleMode === 'boolean' ? raw.gentleMode : defaults.gentleMode,
  };
}

export function loadFnafProgress(workspaceKey = 'default'): FnafSavedProgress {
  const defaults = createDefaultFnafProgress();
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return defaults;
    }
    const raw = window.localStorage.getItem(getFnafStorageKey(workspaceKey));
    if (!raw) {
      return defaults;
    }
    const parsed: unknown = JSON.parse(raw);
    return sanitizeFnafProgress(parsed);
  } catch {
    return defaults;
  }
}

export function saveFnafProgress(
  workspaceKey: string,
  progress: FnafSavedProgress,
): FnafSavedProgress {
  const sanitized = sanitizeFnafProgress(progress);
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      window.localStorage.setItem(getFnafStorageKey(workspaceKey), JSON.stringify(sanitized));
    }
  } catch {
    // Ignore storage quota or private-mode security errors
  }
  return sanitized;
}
