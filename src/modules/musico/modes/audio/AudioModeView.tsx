import { lazy, Suspense, useMemo } from 'react';
import type { StudioProject, StudioWorkspaceData } from '../../../../core/types/vault';
import { ModuleShell } from '../../../../shared/ui/ModuleShell';
import {
  getActiveStudioProject,
  StudioProjectBar,
} from '../../../../shared/ui/StudioProjectBar';

const SoundCraftTab = lazy(() =>
  import('./tabs/SoundCraftTab').then((m) => ({ default: m.SoundCraftTab }))
);

export interface AudioModeViewProps {
  studioData: StudioWorkspaceData;
  onUpdateStudio: (updater: (prev: StudioWorkspaceData) => StudioWorkspaceData) => void;
  onSendToDaw?: (payload: { title: string; blob: Blob; duration: number; bpm: number }) => void;
  onNotify: (msg: string) => void;
}

/**
 * Áudio & Equalização mode hosted inside the Músico module.
 */
export function AudioModeView({
  studioData,
  onUpdateStudio,
  onSendToDaw,
  onNotify,
}: AudioModeViewProps) {
  const activeProject = useMemo(() => getActiveStudioProject(studioData), [studioData]);
  if (!activeProject) return null;

  const updateActive = (patch: Partial<StudioProject>) => {
    onUpdateStudio((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? { ...p, ...patch, updatedAt: new Date().toISOString() }
          : p
      ),
    }));
  };

  return (
    <ModuleShell
      header={
        <StudioProjectBar
          data={studioData}
          onUpdateData={onUpdateStudio}
          onNotify={onNotify}
          domain="audio"
          accentHex="#34D399"
          defaultTab="sound"
        />
      }
    >
      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center bg-transparent">
            <div className="w-5 h-5 rounded-full border-2 border-[var(--cg-border)] border-t-[#34D399] animate-spin" />
          </div>
        }
      >
        <SoundCraftTab
          key={activeProject.id}
          project={activeProject}
          onUpdate={updateActive}
          onSendToDaw={onSendToDaw}
          onNotify={onNotify}
        />
      </Suspense>
    </ModuleShell>
  );
}
