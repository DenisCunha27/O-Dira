import { useEffect, useMemo, useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import type {
  StudioAspectPreset,
  StudioProject,
  StudioWorkspaceData,
} from '../../core/types/vault';
import {
  createStudioProject,
  STUDIO_ASPECT_DIMENSIONS,
} from '../utils/craftLogic';
import { deleteBlobsByIds } from '../../core/store/blobDb';
import { generateId } from '../utils/vaultLogic';
import { AccessibleTooltip } from './AccessibleTooltip';
import { ModuleFormatConverterButton } from '../components/ModuleFormatConverter';

const ASPECTS: StudioAspectPreset[] = ['1:1', '9:16', '16:9', '4:5', 'A4'];

export interface StudioProjectBarProps {
  data: StudioWorkspaceData;
  onUpdateData: (updater: (prev: StudioWorkspaceData) => StudioWorkspaceData) => void;
  onNotify: (msg: string) => void;
  domain: 'video' | 'audio';
  accentHex: string;
  defaultTab: 'film' | 'sound';
  showAspect?: boolean;
}

/**
 * Resolves the active StudioProject with a safe fallback to the first project.
 */
export function getActiveStudioProject(data: StudioWorkspaceData): StudioProject | undefined {
  return data.projects.find((p) => p.id === data.activeProjectId) || data.projects[0];
}

/**
 * Shared project selector, creation, duplication, deletion (with blob cleanup),
 * optional canvas aspect ratio, and format converter bar for Vídeo & Áudio modes.
 */
export function StudioProjectBar({
  data,
  onUpdateData,
  onNotify,
  domain,
  accentHex,
  defaultTab,
  showAspect = false,
}: StudioProjectBarProps) {
  const activeProject = useMemo(() => getActiveStudioProject(data), [data]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [activeProject?.id]);

  useEffect(() => {
    if (!confirmDelete) return;
    const t = window.setTimeout(() => setConfirmDelete(false), 3500);
    return () => window.clearTimeout(t);
  }, [confirmDelete]);

  if (!activeProject) return null;

  const updateActive = (patch: Partial<StudioProject>) => {
    onUpdateData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? { ...p, ...patch, updatedAt: new Date().toISOString() }
          : p
      ),
    }));
  };

  const handleNewProject = (aspect: StudioAspectPreset = '16:9') => {
    const id = generateId('proj');
    const created: StudioProject = {
      ...createStudioProject(id, `Projeto ${data.projects.length + 1}`, aspect),
      activeTab: defaultTab,
    };
    onUpdateData((prev) => ({
      activeProjectId: id,
      projects: [created, ...prev.projects],
    }));
  };

  const handleDuplicate = () => {
    const id = generateId('proj');
    const copy: StudioProject = {
      ...structuredClone(activeProject),
      id,
      name: `${activeProject.name} cópia`,
      updatedAt: new Date().toISOString(),
    };
    onUpdateData((prev) => ({
      activeProjectId: id,
      projects: [copy, ...prev.projects],
    }));
    onNotify('Projeto duplicado.');
  };

  const handleDelete = async () => {
    if (data.projects.length <= 1) return;
    const targetId = activeProject.id;
    const restSnapshot = data.projects.filter((p) => p.id !== targetId);
    const usedByOthers = new Set<string>();
    for (const p of restSnapshot) {
      if (p.photoBlobId) usedByOthers.add(p.photoBlobId);
      if (p.audioTrack?.blobId) usedByOthers.add(p.audioTrack.blobId);
      for (const c of p.filmClips) {
        if (c.blobId) usedByOthers.add(c.blobId);
      }
    }
    const ids = [
      activeProject.photoBlobId,
      activeProject.audioTrack?.blobId,
      ...activeProject.filmClips.map((c) => c.blobId),
    ].filter((x): x is string => typeof x === 'string' && x.length > 0 && !usedByOthers.has(x));
    await deleteBlobsByIds(ids);
    onUpdateData((prev) => {
      if (prev.projects.length <= 1) return prev;
      const nextProjects = prev.projects.filter((p) => p.id !== targetId);
      if (nextProjects.length === 0) return prev;
      return {
        ...prev,
        projects: nextProjects,
        activeProjectId:
          prev.activeProjectId === targetId ? nextProjects[0].id : prev.activeProjectId,
      };
    });
    setConfirmDelete(false);
    onNotify('Projeto removido.');
  };

  return (
    <div className="flex h-11 md:h-12 px-2.5 sm:px-4 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] items-center justify-between gap-2 overflow-x-auto no-scrollbar shrink-0">
      <div className="flex items-center gap-1.5 shrink-0">
        <select
          value={activeProject.id}
          onChange={(e) =>
            onUpdateData((prev) => ({ ...prev, activeProjectId: e.target.value }))
          }
          aria-label="Projeto"
          className="px-2 py-1 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] max-w-[120px] sm:max-w-[200px]"
        >
          {data.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <AccessibleTooltip content="Novo projeto" side="bottom">
          <button
            type="button"
            onClick={() => handleNewProject()}
            aria-label="Novo projeto"
            className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>
        </AccessibleTooltip>
        <AccessibleTooltip content="Duplicar projeto" side="bottom">
          <button
            type="button"
            onClick={handleDuplicate}
            aria-label="Duplicar projeto"
            className="inline-flex p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition cursor-pointer shrink-0"
          >
            <Copy className="w-4 h-4" />
          </button>
        </AccessibleTooltip>
        {data.projects.length > 1 && (
          <AccessibleTooltip
            content={confirmDelete ? 'Clique novamente para confirmar exclusão' : 'Excluir projeto'}
            side="bottom"
          >
            <button
              type="button"
              onClick={() => {
                if (!confirmDelete) {
                  setConfirmDelete(true);
                  return;
                }
                void handleDelete();
              }}
              aria-label={confirmDelete ? 'Confirmar exclusão do projeto' : 'Excluir projeto'}
              className={`inline-flex items-center gap-1 p-1.5 rounded-lg transition cursor-pointer shrink-0 ${
                confirmDelete
                  ? 'bg-rose-600 text-white px-2 text-[11px] font-semibold'
                  : 'text-[var(--cg-ink-muted)] hover:text-rose-400 hover:bg-rose-500/10'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              {confirmDelete && <span>Excluir?</span>}
            </button>
          </AccessibleTooltip>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0 ml-auto">
        {showAspect && (
          <AccessibleTooltip content="Proporção do canvas" side="bottom">
            <select
              value={activeProject.aspect}
              onChange={(e) => {
                const aspect = e.target.value as StudioAspectPreset;
                const dim = STUDIO_ASPECT_DIMENSIONS[aspect];
                updateActive({ aspect, width: dim.width, height: dim.height });
              }}
              aria-label="Proporção do canvas"
              className="px-2 py-1 text-[11px] font-mono rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
            >
              {ASPECTS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </AccessibleTooltip>
        )}
        <ModuleFormatConverterButton
          domain={domain}
          accentHex={accentHex}
          compact
          onNotify={onNotify}
        />
      </div>
    </div>
  );
}
