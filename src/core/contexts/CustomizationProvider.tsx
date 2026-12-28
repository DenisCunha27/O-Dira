import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { AppSettings } from '../types/vault';
import {
  applyCustomElementOrder,
  reorderIdList,
  resolveElementMeta,
  type CustomElementOverride,
} from '../../shared/utils/customizationLogic';
import { mergeDefaultOrder } from '../../shared/utils/reorderLogic';
import { resolveFontStack } from '../data/settingsDefaults';

interface CustomizationContextValue {
  settings: AppSettings;
  showLegends: boolean;
  getElementMeta: (
    id: string,
    defaults: { label: string; icon?: string; description?: string }
  ) => {
    label: string;
    icon?: string;
    ariaTitle: string;
    hidden: boolean;
    style: CSSProperties;
    override?: CustomElementOverride;
  };
  orderItems: <T>(groupKey: string, items: T[], getId: (item: T) => string) => T[];
  reorderGroup: (groupKey: string, defaultIds: string[], srcId: string, targetId: string) => void;
  setGachaAssetTags: (assetKey: string, tags: string[]) => void;
}

const CustomizationContext = createContext<CustomizationContextValue | null>(null);

export function useCustomization(): CustomizationContextValue | null {
  return useContext(CustomizationContext);
}

export function CustomizationProvider({
  settings,
  onUpdateSettings,
  children,
}: {
  settings: AppSettings;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  children: ReactNode;
}) {

  // Sync typography, spacing scale, density, and glass blur variables on :root
  useEffect(() => {
    const root = document.documentElement;
    const headingStack = resolveFontStack(settings.theme.headingFont);
    if (headingStack) {
      root.style.setProperty('--cg-font-heading', headingStack);
      root.style.setProperty('--cg-font-display', headingStack);
    } else {
      root.style.removeProperty('--cg-font-heading');
      root.style.removeProperty('--cg-font-display');
    }

    const bodyStack = resolveFontStack(settings.theme.bodyFont);
    if (bodyStack) {
      root.style.setProperty('--cg-font-body', bodyStack);
    } else {
      root.style.removeProperty('--cg-font-body');
    }

    const spacingScale = settings.theme.spacingScale || 'normal';
    root.dataset.cgSpacing = spacingScale;
    const spacingMultiplier =
      spacingScale === 'compact' ? '0.85' : spacingScale === 'comfortable' ? '1.15' : '1';
    root.style.setProperty('--cg-spacing-scale', spacingMultiplier);

    const density = settings.theme.density || 'equilibrado';
    root.dataset.cgDensity = density;
    const densityPad =
      density === 'compacto' ? '0.75rem' : density === 'arejado' ? '1.5rem' : '1.125rem';
    const densityGap =
      density === 'compacto' ? '0.5rem' : density === 'arejado' ? '1rem' : '0.75rem';
    root.style.setProperty('--odira-pad', densityPad);
    root.style.setProperty('--odira-gap', densityGap);

    const rawBlur =
      typeof settings.theme.glassBlurPx === 'number'
        ? settings.theme.glassBlurPx
        : Number(settings.chrome.backdropBlurPx ?? 8);
    const effectiveBlur = settings.chrome.reducedTransparency
      ? 0
      : Math.max(0, Math.min(24, rawBlur));
    root.style.setProperty('--cg-surface-blur', `${effectiveBlur}px`);
  }, [
    settings.theme.headingFont,
    settings.theme.bodyFont,
    settings.theme.spacingScale,
    settings.theme.density,
    settings.theme.glassBlurPx,
    settings.chrome.backdropBlurPx,
    settings.chrome.reducedTransparency,
  ]);

  const showLegends = settings.chrome.showElementLegends !== false;

  const getElementMeta = useCallback(
    (id: string, defaults: { label: string; icon?: string; description?: string }) =>
      resolveElementMeta(id, defaults, settings.customElements),
    [settings.customElements]
  );

  const orderItems = useCallback(
    <T,>(groupKey: string, items: T[], getId: (item: T) => string) =>
      applyCustomElementOrder(items, getId, settings.elementOrder?.[groupKey]),
    [settings.elementOrder]
  );

  const reorderGroup = useCallback(
    (groupKey: string, defaultIds: string[], srcId: string, targetId: string) => {
      onUpdateSettings((prev) => {
        const merged = mergeDefaultOrder(prev.elementOrder?.[groupKey], defaultIds);
        const nextOrder = reorderIdList(merged, srcId, targetId);
        return {
          ...prev,
          elementOrder: {
            ...(prev.elementOrder || {}),
            [groupKey]: nextOrder,
          },
        };
      });
    },
    [onUpdateSettings]
  );

  const setGachaAssetTags = useCallback(
    (assetKey: string, tags: string[]) => {
      const cleaned = Array.from(
        new Set(
          tags
            .map((t) => t.trim().slice(0, 32))
            .filter((t) => t.length > 0)
        )
      ).slice(0, 12);
      onUpdateSettings((prev) => {
        const curVisual = prev.visual ?? {
          threeDQuality: 'equilibrado' as const,
          threeDShadows: true,
          moodboardZoomSensitivity: 1,
          avatarZoomSensitivity: 1,
        };
        const nextTags: Record<string, string[]> = { ...(curVisual.gachaAssetTags ?? {}) };
        if (cleaned.length > 0) {
          nextTags[assetKey] = cleaned;
        } else {
          delete nextTags[assetKey];
        }
        return {
          ...prev,
          visual: {
            ...curVisual,
            gachaAssetTags: nextTags,
          },
        };
      });
    },
    [onUpdateSettings]
  );

  const value = useMemo<CustomizationContextValue>(
    () => ({
      settings,
      showLegends,
      getElementMeta,
      orderItems,
      reorderGroup,
      setGachaAssetTags,
    }),
    [
      settings,
      showLegends,
      getElementMeta,
      orderItems,
      reorderGroup,
      setGachaAssetTags,
    ]
  );

  return (
    <CustomizationContext.Provider value={value}>
      {children}
    </CustomizationContext.Provider>
  );
}
