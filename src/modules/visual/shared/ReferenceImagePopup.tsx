import { useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent } from 'react';
import { CopyPlus, FlipHorizontal2, Plus, Upload, X } from 'lucide-react';
import type { GalleryMediaItem } from '../../../core/types/vault';
import { sanitizeAssetUrl } from '../../../services/storageService';
import {
  closeReferenceTab,
  openReferenceTab,
  type ReferenceTabEntry,
} from '../../../shared/utils/pixelStudioHelpers';
import { AccessibleTooltip } from '../../../shared/ui';
import { clampPopupPosition } from './visualModuleHelpers';

interface ReferenceImagePopupProps {
  spawnSignal: number;
  galleryItems: GalleryMediaItem[];
  onOpenCountChange?: (count: number) => void;
}

interface LocalReferenceAsset {
  id: string;
  name: string;
  dataUrl: string;
}

interface ReferenceWindowState {
  id: string;
  tabs: ReferenceTabEntry[];
  activeTabId: string | null;
  picking: boolean;
  pos: { x: number; y: number };
  size: { w: number; h: number };
  zIndex: number;
}

const MAX_REF_WINDOWS = 8;

/**
 * Multi-window Reference Image Pop-ups:
 * - Single collapsed draggable top bar (no title/icon header).
 * - Zero opacity bar — pure image with bottom-right resize grip.
 * - Supports opening multiple independent floating reference windows at once.
 */
export function ReferenceImagePopup({
  spawnSignal,
  galleryItems,
  onOpenCountChange,
}: ReferenceImagePopupProps) {
  const [localImages, setLocalImages] = useState<LocalReferenceAsset[]>([]);
  const [windows, setWindows] = useState<ReferenceWindowState[]>([]);
  const zCounterRef = useRef(31);
  const uploadTargetWinRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const prevSpawnRef = useRef(spawnSignal);

  const allImages = useMemo(() => {
    const fromGallery = galleryItems
      .filter((item) => item.kind === 'image' && item.thumbDataUrl)
      .map((item) => ({
        id: item.id,
        name: item.name,
        src: sanitizeAssetUrl(item.thumbDataUrl || ''),
      }));
    const fromLocal = localImages.map((img) => ({
      id: img.id,
      name: img.name,
      src: sanitizeAssetUrl(img.dataUrl),
    }));
    return [...fromLocal, ...fromGallery];
  }, [galleryItems, localImages]);

  const allImagesRef = useRef(allImages);
  allImagesRef.current = allImages;

  const spawnWindow = () => {
    setWindows((prev) => {
      if (prev.length >= MAX_REF_WINDOWS) return prev;
      const imgs = allImagesRef.current;
      const usedItemIds = new Set(prev.flatMap((w) => w.tabs.map((t) => t.itemId)));
      const nextUnused = imgs.find((img) => !usedItemIds.has(img.id)) || imgs[0] || null;
      const idx = prev.length;
      const stagger = (idx % 5) * 26;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
      const initW = Math.min(268, Math.max(196, vw - 24));
      const initH = Math.min(256, Math.max(164, vh - 120));
      const pos = clampPopupPosition(18 + stagger, 18 + stagger, initW, initH, vw, vh);
      zCounterRef.current += 1;
      const newWin: ReferenceWindowState = {
        id: `refwin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tabs: nextUnused ? [{ id: nextUnused.id, itemId: nextUnused.id, flipped: false }] : [],
        activeTabId: nextUnused?.id ?? null,
        picking: !nextUnused || prev.length > 0,
        pos,
        size: { w: initW, h: initH },
        zIndex: zCounterRef.current,
      };
      return [...prev, newWin];
    });
  };

  useEffect(() => {
    if (spawnSignal !== prevSpawnRef.current) {
      prevSpawnRef.current = spawnSignal;
      if (spawnSignal > 0) {
        spawnWindow();
      }
    }
  }, [spawnSignal]);

  useEffect(() => {
    onOpenCountChange?.(windows.length);
  }, [windows.length, onOpenCountChange]);

  // Clean up tabs if a gallery item was deleted externally
  useEffect(() => {
    const validIds = new Set(allImages.map((img) => img.id));
    setWindows((prev) => {
      let changed = false;
      const next = prev.map((win) => {
        const filtered = win.tabs.filter((t) => validIds.has(t.itemId));
        if (filtered.length !== win.tabs.length) {
          changed = true;
          const nextActive =
            win.activeTabId && filtered.some((t) => t.id === win.activeTabId)
              ? win.activeTabId
              : filtered[0]?.id ?? null;
          return {
            ...win,
            tabs: filtered,
            activeTabId: nextActive,
            picking: filtered.length === 0 ? true : win.picking,
          };
        }
        return win;
      });
      return changed ? next : prev;
    });
  }, [allImages]);

  const dragRef = useRef<
    | { winId: string; kind: 'move'; startX: number; startY: number; origX: number; origY: number }
    | { winId: string; kind: 'resize'; startX: number; startY: number; origW: number; origH: number }
    | null
  >(null);

  const bringToFront = (winId: string) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    setWindows((prev) => prev.map((w) => (w.id === winId ? { ...w, zIndex: nextZ } : w)));
  };

  const updateWindow = (
    winId: string,
    updater: (win: ReferenceWindowState) => ReferenceWindowState
  ) => {
    setWindows((prev) => prev.map((w) => (w.id === winId ? updater(w) : w)));
  };

  const closeWindow = (winId: string) => {
    setWindows((prev) => prev.filter((w) => w.id !== winId));
  };

  const handleOpenImageTab = (winId: string, itemId: string) => {
    updateWindow(winId, (win) => {
      const next = openReferenceTab(win.tabs, itemId);
      return {
        ...win,
        tabs: next.tabs,
        activeTabId: next.activeTabId,
        picking: false,
      };
    });
  };

  const handleCloseTab = (winId: string, tabId: string) => {
    updateWindow(winId, (win) => {
      const next = closeReferenceTab(win.tabs, win.activeTabId, tabId);
      return {
        ...win,
        tabs: next.tabs,
        activeTabId: next.activeTabId,
        picking: next.tabs.length === 0 ? true : win.picking,
      };
    });
  };

  const handleToggleFlip = (winId: string, tabId: string) => {
    updateWindow(winId, (win) => ({
      ...win,
      tabs: win.tabs.map((t) => (t.id === tabId ? { ...t, flipped: !t.flipped } : t)),
    }));
  };

  const handleLocalUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const targetWinId = uploadTargetWinRef.current || windows[windows.length - 1]?.id || null;
    files.forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        const id = `local_ref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const name = file.name.replace(/\.[^.]+$/, '') || 'Referência';
        setLocalImages((prev) => [{ id, name, dataUrl }, ...prev]);
        if (targetWinId) {
          updateWindow(targetWinId, (win) => {
            const next = openReferenceTab(win.tabs, id);
            return {
              ...win,
              tabs: next.tabs,
              activeTabId: next.activeTabId,
              picking: false,
            };
          });
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const dr = dragRef.current;
    if (!dr) return;
    const parent = e.currentTarget.offsetParent as HTMLElement | null;
    const boundsW = parent?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1024);
    const boundsH = parent?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 768);
    if (dr.kind === 'move') {
      updateWindow(dr.winId, (win) => ({
        ...win,
        pos: clampPopupPosition(
          dr.origX + (e.clientX - dr.startX),
          dr.origY + (e.clientY - dr.startY),
          win.size.w,
          win.size.h,
          boundsW,
          boundsH
        ),
      }));
    } else {
      updateWindow(dr.winId, (win) => ({
        ...win,
        size: {
          w: Math.max(196, Math.min(Math.min(560, boundsW - 16), dr.origW + (e.clientX - dr.startX))),
          h: Math.max(164, Math.min(Math.min(560, boundsH - 16), dr.origH + (e.clientY - dr.startY))),
        },
      }));
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  if (windows.length === 0) return null;

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleLocalUpload}
        className="hidden"
      />

      {windows.map((win) => {
        const activeTab = win.tabs.find((t) => t.id === win.activeTabId) || win.tabs[0] || null;
        const activeImage = activeTab
          ? allImages.find((img) => img.id === activeTab.itemId) || null
          : null;

        return (
          <div
            key={win.id}
            data-testid="reference-image-popup"
            style={{
              left: win.pos.x,
              top: win.pos.y,
              width: win.size.w,
              height: win.size.h,
              zIndex: win.zIndex,
              maxWidth: 'calc(100% - 16px)',
              maxHeight: 'calc(100% - 16px)',
            }}
            onPointerDown={() => bringToFront(win.id)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="absolute rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/95 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden select-none"
          >
            {/* Single Collapsed Draggable Top Bar (tabs + compact actions, no icon/title) */}
            <div
              data-testid="reference-popup-topbar"
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                bringToFront(win.id);
                dragRef.current = {
                  winId: win.id,
                  kind: 'move',
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: win.pos.x,
                  origY: win.pos.y,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              className="px-1.5 py-1 border-b border-[var(--cg-border)] bg-[var(--cg-surface-soft)] flex items-center justify-between gap-1 cursor-grab active:cursor-grabbing shrink-0 touch-none"
            >
              {/* Tabs + Add Tab */}
              <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto no-scrollbar">
                {win.tabs.map((tab) => {
                  const item = allImages.find((img) => img.id === tab.itemId);
                  if (!item) return null;
                  const isActive = !win.picking && activeTab?.id === tab.id;
                  return (
                    <div
                      key={tab.id}
                      data-testid={`ref-tab-${tab.id}`}
                      className={`group relative flex items-center gap-1 pl-1 pr-4 py-0.5 rounded-md border text-[10px] max-w-[96px] shrink-0 transition-colors ${
                        isActive
                          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-ink)]'
                          : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          updateWindow(win.id, (w) => ({ ...w, activeTabId: tab.id, picking: false }))
                        }
                        className="flex items-center gap-1 min-w-0 text-left cursor-pointer"
                      >
                        <img
                          src={item.src}
                          alt=""
                          className="w-3.5 h-3.5 rounded-[3px] object-cover shrink-0 border border-white/15"
                        />
                        <span className="truncate font-medium">{item.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCloseTab(win.id, tab.id);
                        }}
                        aria-label={`Fechar aba ${item.name}`}
                        title="Fechar aba"
                        className="absolute right-0.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-[#FCA5A5] hover:bg-white/10 cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  );
                })}

                <AccessibleTooltip content="Escolher imagem de referência" side="bottom">
                  <button
                    type="button"
                    onClick={() => updateWindow(win.id, (w) => ({ ...w, picking: !w.picking }))}
                    aria-label="Adicionar imagem de referência"
                    className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      win.picking
                        ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                        : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)]/60'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </AccessibleTooltip>
              </div>

              {/* Compact Right Controls: Upload, Flip, Spawn New Window, Close */}
              <div className="flex items-center gap-0.5 shrink-0 pl-1 border-l border-[var(--cg-border)]/70">
                <AccessibleTooltip content="Importar imagem do dispositivo" side="bottom">
                  <button
                    type="button"
                    onClick={() => {
                      uploadTargetWinRef.current = win.id;
                      fileInputRef.current?.click();
                    }}
                    aria-label="Importar imagem de referência"
                    className="p-1 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/10 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                  </button>
                </AccessibleTooltip>

                {activeTab && !win.picking && (
                  <AccessibleTooltip content="Espelhar referência" side="bottom">
                    <button
                      type="button"
                      onClick={() => handleToggleFlip(win.id, activeTab.id)}
                      aria-label="Espelhar imagem de referência"
                      className={`p-1 rounded transition-colors cursor-pointer ${
                        activeTab.flipped
                          ? 'text-[var(--cg-accent)] bg-[var(--cg-accent-soft)]'
                          : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3 h-3" />
                    </button>
                  </AccessibleTooltip>
                )}

                {windows.length < MAX_REF_WINDOWS && (
                  <AccessibleTooltip content="Abrir outra janela de referência" side="bottom">
                    <button
                      type="button"
                      data-testid="reference-popup-spawn-btn"
                      onClick={spawnWindow}
                      aria-label="Abrir outra janela de referência"
                      className="p-1 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/10 cursor-pointer"
                    >
                      <CopyPlus className="w-3 h-3" />
                    </button>
                  </AccessibleTooltip>
                )}

                <AccessibleTooltip content="Fechar janela de referência" side="bottom">
                  <button
                    type="button"
                    onClick={() => closeWindow(win.id)}
                    aria-label="Fechar janela de referência"
                    className="p-1 rounded text-[var(--cg-ink-muted)] hover:text-[#FCA5A5] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            </div>

            {/* Body (full height, zero opacity footer, clean corner resize handle) */}
            <div className="flex-1 min-h-0 relative bg-[#0A0E14] overflow-hidden">
              {win.picking || !activeImage ? (
                <div className="h-full overflow-y-auto p-2 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      uploadTargetWinRef.current = win.id;
                      fileInputRef.current?.click();
                    }}
                    className="w-full py-1.5 px-2 rounded-lg border border-dashed border-[var(--cg-border)] hover:border-[var(--cg-accent)] text-[11px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Abrir imagem do dispositivo</span>
                  </button>

                  {allImages.length === 0 ? (
                    <div className="py-5 flex items-center justify-center text-center text-[11px] text-[var(--cg-ink-muted)] px-3">
                      Carregue uma imagem acima ou salve artes na Galeria para usar como referência.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5">
                      {allImages.map((item) => {
                        const isOpen = win.tabs.some((t) => t.itemId === item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleOpenImageTab(win.id, item.id)}
                            title={item.name}
                            className={`relative aspect-square rounded-lg overflow-hidden border transition-all cursor-pointer ${
                              isOpen
                                ? 'border-[var(--cg-accent)] ring-1 ring-[var(--cg-accent)]'
                                : 'border-white/10 hover:border-white/30'
                            }`}
                          >
                            <img
                              src={item.src}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                            {isOpen && (
                              <span className="absolute bottom-1 right-1 px-1 rounded bg-black/75 text-[8px] font-semibold text-white">
                                Aberta
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <img
                  src={activeImage.src}
                  alt={activeImage.name}
                  draggable={false}
                  style={{
                    transform: activeTab?.flipped ? 'scaleX(-1)' : undefined,
                  }}
                  className="w-full h-full object-contain pointer-events-none"
                />
              )}

              {/* Floating bottom-right resize corner handle */}
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  bringToFront(win.id);
                  dragRef.current = {
                    winId: win.id,
                    kind: 'resize',
                    startX: e.clientX,
                    startY: e.clientY,
                    origW: win.size.w,
                    origH: win.size.h,
                  };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                title="Redimensionar referência"
                className="absolute right-0 bottom-0 z-10 w-5 h-5 cursor-nwse-resize flex items-end justify-end p-1 bg-gradient-to-tl from-black/45 to-transparent touch-none"
              >
                <span className="block w-2 h-2 border-r-2 border-b-2 border-white/60 rounded-br-sm" />
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
}
