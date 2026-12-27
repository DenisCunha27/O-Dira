import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Cloud, Menu, Minimize2, Search } from 'lucide-react';
import { CustomizationProvider } from './core/contexts/CustomizationProvider';
import { ContextMenuProvider } from './shared/ui/ContextMenu';
import { Sidebar } from './shared/layout/Sidebar';
import { MobileHeaderModeBar } from './shared/layout/MobileHeaderModeBar';
import { MobileBottomNav } from './shared/layout/MobileBottomNav';
import { AccessibleTooltip } from './shared/ui';
import { getModuleAccentCss } from './core/registry/workspaceFormats';
import type { ArtModuleId } from './core/types/vault';
import {
  closeModuleWindow,
  openModuleWindow,
  resolveInitialOpenModules,
} from './shared/utils/sidebarWindowsLogic';
import { EmptyUniverseView } from './space/EmptyUniverseView';
import { DriveVaultStatusCard, FirebaseCloudPanel } from './shared/components/FirebaseCloudPanel';
import { CommandPalette } from './shared/components/CommandPalette';
import { NewNoteModal, NewUniverseModal, QuickCaptureModal } from './shared/components/QuickModals';
import { ModuleErrorBoundary } from './shared/components/ModuleErrorBoundary';
import { ConfirmDialog } from './shared/ui/ConfirmDialog';
import { ThematicBackground } from './shared/components/ThematicBackground';
import { AnimatedBackgroundLayer } from './shared/components/AnimatedBackgroundLayer';
import { CursorAmbientGlow, useCursorGlowTracker } from './shared/components/CursorAmbientGlow';
import { GlobalAudioProvider, GlobalMiniPlayer, useGlobalAudio } from './core/contexts/GlobalAudioContext';
import { useVaultApp } from './core/hooks/useVaultApp';
import { applyCuratedTheme, DEFAULT_SETTINGS, mergeSettings } from './core/data/settingsDefaults';
import {
  BLOCKED_ASSET_URL_EVENT,
  LOCAL_FILE_URL_WARNING,
  setStoredActiveSection,
} from './services/storageService';

const BaseHubView = lazy(() => import('./modules/base/BaseHubView'));
const VisualModuleView = lazy(() => import('./modules/visual'));
const LiteraryModuleView = lazy(() => import('./modules/literario'));
const LibraryModuleView = lazy(() => import('./modules/biblioteca'));
const MusicModuleView = lazy(() => import('./modules/musico'));
const PontualModuleView = lazy(() => import('./modules/pontual'));
const GlobalChatView = lazy(() =>
  import('./space/chat/GlobalChatView').then((m) => ({ default: m.GlobalChatView }))
);
const SettingsView = lazy(() =>
  import('./space/SettingsView').then((m) => ({ default: m.SettingsView }))
);

function ODirãLoadingFallback() {
  return (
    <div className="h-full flex items-center justify-center bg-transparent text-xs text-[var(--cg-ink-muted)]">
      Carregando módulo...
    </div>
  );
}

export default function App() {
  return (
    <ModuleErrorBoundary
      moduleName="O-DIRÃ Shell"
      layer="shell"
      resetKeys={['root']}
      onGoHome={() => {
        setStoredActiveSection('inicio');
      }}
    >
      <ODirãShell />
    </ModuleErrorBoundary>
  );
}


function PlaybackTabWatcher({
  activeModule,
  continueAcrossTabs,
}: {
  activeModule: string;
  continueAcrossTabs: boolean;
}) {
  const { isPlaying, stopAllPlayback } = useGlobalAudio();
  useEffect(() => {
    if (!continueAcrossTabs && activeModule !== 'musico' && isPlaying) {
      stopAllPlayback();
    }
  }, [activeModule, continueAcrossTabs, isPlaying, stopAllPlayback]);
  return null;
}

function DriveReauthPill({
  show,
  syncing,
  showGlobalMiniPlayer,
  onClick,
}: {
  show: boolean;
  syncing: boolean;
  showGlobalMiniPlayer: boolean;
  onClick: () => void;
}) {
  const { currentTrack } = useGlobalAudio();
  if (!show) return null;
  const miniPlayerVisible = Boolean(currentTrack && showGlobalMiniPlayer);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={syncing}
      className={`fixed right-4 z-50 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-amber-400/50 bg-[var(--cg-surface)]/95 hover:bg-amber-500/15 text-xs font-semibold text-amber-200 shadow-2xl backdrop-blur-md transition-[transform,opacity,background-color] cursor-pointer disabled:opacity-60 ${
        miniPlayerVisible ? 'bottom-[138px] md:bottom-[92px]' : 'bottom-[64px] md:bottom-4'
      }`}
    >
      <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
      {syncing ? 'Sincronizando Drive...' : 'Sincronizar Drive'}
    </button>
  );
}

function ODirãShell() {
  const app = useVaultApp();
  useCursorGlowTracker();
  const [showBaseHub, setShowBaseHub] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('odira_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });

  const [openModules, setOpenModules] = useState<ArtModuleId[]>(() =>
    resolveInitialOpenModules(app.activeArtModule)
  );
  const prevSpaceIdRef = useRef<string | null>(app.activeSpaceId);

  useEffect(() => {
    if (prevSpaceIdRef.current !== app.activeSpaceId) {
      prevSpaceIdRef.current = app.activeSpaceId;
      setOpenModules(resolveInitialOpenModules(app.activeArtModule));
      return;
    }
    if (app.activeArtModule !== 'base') {
      setOpenModules((prev) => openModuleWindow(prev, app.activeArtModule));
    }
  }, [app.activeSpaceId, app.activeArtModule]);

  const handleGoHome = useCallback(() => {
    if (app.activeUniverse) {
      setShowBaseHub(false);
      app.setActiveArtModule('base');
      app.setActiveSection('inicio');
      return;
    }
    setShowBaseHub(true);
    app.setActiveSection('inicio');
  }, [app.activeUniverse, app.setActiveArtModule, app.setActiveSection]);

  const handleCloseOpenModule = useCallback(
    (modId: ArtModuleId) => {
      const { openModules: nextOpen, nextActive } = closeModuleWindow(
        openModules,
        app.activeArtModule,
        modId
      );
      setOpenModules(nextOpen);
      if (nextActive !== app.activeArtModule) {
        if (nextActive === 'base') {
          handleGoHome();
        } else {
          setShowBaseHub(false);
          app.setActiveArtModule(nextActive);
          app.setActiveSection('inicio');
        }
      }
    },
    [openModules, app.activeArtModule, app.setActiveArtModule, app.setActiveSection, handleGoHome]
  );

  const isViewingBase =
    app.showEmptyHome ||
    (showBaseHub && app.activeSection !== 'chat' && app.activeSection !== 'configuracoes');

  const isIridescentAccent = app.appSettings.theme.accentMode === 'iridescent';
  const cursorGlowIridescent = isViewingBase || isIridescentAccent;
  const cursorGlowColor =
    !isViewingBase && app.activeUniverse && app.activeSection === 'inicio'
      ? getModuleAccentCss(app.activeArtModule)
      : 'var(--accent-primary)';

  useEffect(() => {
    try {
      localStorage.setItem('odira_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && zenMode) {
        setZenMode(false);
        return;
      }
      if (!app.appSettings.interaction.enableKeyboardShortcuts) return;
      if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setZenMode((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [app.appSettings.interaction.enableKeyboardShortcuts, zenMode]);

  useEffect(() => {
    const onBlockedUrl = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      app.showNotice(detail?.message || LOCAL_FILE_URL_WARNING);
    };
    window.addEventListener(BLOCKED_ASSET_URL_EVENT, onBlockedUrl);
    return () => window.removeEventListener(BLOCKED_ASSET_URL_EVENT, onBlockedUrl);
  }, [app.showNotice]);

  return (
    <ContextMenuProvider enabled={app.appSettings.interaction.enableContextMenus}>
    <CustomizationProvider
      settings={app.appSettings}
      onUpdateSettings={app.handleUpdateSettings}
    >
      <GlobalAudioProvider musicData={app.activeMusicData} onNotify={app.showNotice}>
      <PlaybackTabWatcher
        activeModule={app.activeSection === 'inicio' ? app.activeArtModule : app.activeSection}
        continueAcrossTabs={app.appSettings.music?.continuePlaybackAcrossTabs !== false}
      />
      <div
        className="h-screen w-screen overflow-hidden flex bg-transparent text-[var(--cg-ink)] relative isolate"
        style={{
          flexDirection:
            app.appSettings.chrome.sidebarPosition === 'right' ? 'row-reverse' : 'row',
        }}
      >
        {/* Layer 0: Fluid animated background (static for uploaded/downloaded images) */}
        <AnimatedBackgroundLayer resolvedBg={app.resolvedBg} className="z-0" />

        {/* Layer 1: Soft cursor-following glow strictly above the background and below EVERYTHING else */}
        <CursorAmbientGlow
          className="z-[1]"
          color={cursorGlowColor}
          iridescent={cursorGlowIridescent}
        />

        <div
          className="relative z-10 flex w-full h-full overflow-hidden"
          style={{
            flexDirection:
              app.appSettings.chrome.sidebarPosition === 'right' ? 'row-reverse' : 'row',
          }}
        >
          {!zenMode && (
          <Sidebar
            universes={app.vault.universes}
            activeUniverse={app.activeUniverse}
            activeSection={app.activeSection}
            activeArtModule={app.activeArtModule}
            showingBase={isViewingBase}
            mobileOpen={app.mobileOpen}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
            settings={app.appSettings}
            onCloseMobile={() => app.setMobileOpen(false)}
            onGoHome={handleGoHome}
            onSwitchUniverse={(id) => {
              setShowBaseHub(false);
              app.handleSwitchUniverse(id);
            }}
            onOpenNewUniverse={() => app.setNewUniverseOpen(true)}
            onRenameUniverse={app.handleRenameUniverse}
            onDuplicateUniverse={app.handleDuplicateUniverse}
            onDeleteUniverse={app.handleDeleteUniverse}
            onSelectArtModule={(modId) => {
              setShowBaseHub(false);
              app.handleSelectArtModule(modId);
            }}
            openModules={openModules}
            onCloseOpenModule={handleCloseOpenModule}
            onNavigate={(sec) => {
              setShowBaseHub(false);
              app.setActiveSection(sec);
            }}
            onOpenSearch={() => app.setSearchOpen(true)}
            onExportJson={app.handleExportVaultJson}
            onOpenSettings={() => {
              setShowBaseHub(false);
              app.setSettingsInitialTab('aparencia');
              app.setActiveSection('configuracoes');
            }}
            onReorderUniverses={(srcId, targetId) => {
              app.updateVault((prev) => {
                const list = [...prev.universes];
                const si = list.findIndex((u) => u.id === srcId);
                const ti = list.findIndex((u) => u.id === targetId);
                if (si < 0 || ti < 0) return prev;
                const [moved] = list.splice(si, 1);
                list.splice(ti, 0, moved);
                return { ...prev, universes: list };
              }, true);
            }}
            driveStatus={{
              connected: app.driveConnected,
              hasPending: app.firebasePending,
              needsReauth: app.driveNeedsReauth,
              syncing: app.firebaseSyncing,
            }}
            onOpenDrive={() => {
              setShowBaseHub(false);
              app.setSettingsInitialTab('drive');
              app.setActiveSection('configuracoes');
            }}
            localFolderStatus={app.localFolderStatus}
            onPickLocalFolder={app.handlePickLocalFolder}
            visualTool={app.visualTool}
            onSelectVisualTool={(tool) => {
              setShowBaseHub(false);
              app.handleSelectVisualTool(tool);
            }}
            literaryTool={app.literaryTool}
            onSelectLiteraryTool={(tool) => {
              setShowBaseHub(false);
              app.handleSelectLiteraryTool(tool);
            }}
            literaryCounts={{
              documentos: app.spaceNotes.filter((n) => n.type !== 'personagem' && n.noteStyle !== 'livre').length,
              biblia: app.spaceBibleEntries.length,
              personagens: app.spaceNotes.filter((n) => n.type === 'personagem').length,
              cronologia: app.spaceEvents.length,
              mapas: app.spaceMaps.length,
              dicionario: app.spaceConlangDictionaries.reduce((acc, d) => acc + d.entries.length, 0),
              ideias: app.spaceQuickNotes.length,
            }}
            libraryTool={app.libraryTool}
            onSelectLibraryTool={(tool) => {
              setShowBaseHub(false);
              app.handleSelectLibraryTool(tool);
            }}
            libraryData={app.activeLibraryData}
            activeBookId={app.activeBookId}
            onSelectBook={app.setActiveBookId}
            musicTool={app.musicTool}
            onSelectMusicTool={(tool) => {
              setShowBaseHub(false);
              app.setMusicTool(tool);
            }}
            musicData={app.activeMusicData}
            galleryData={app.activeGalleryData}
            calendarSection={app.calendarSection}
            onNavigateCalendar={(sec) => {
              setShowBaseHub(false);
              app.setCalendarSection(sec);
              if (sec === 'cal_horarios') app.setStudySubTab('horarios');
              else if (sec === 'cal_professores') app.setStudySubTab('professores');
            }}
          />
          )}

          {/* Main Content Shell (100vh on desktop, compact header + bottom nav on mobile) */}
          <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
            {!zenMode && (
            <header
              data-testid="mobile-unified-header"
              className="md:hidden h-12 shrink-0 px-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md flex items-center justify-between gap-1.5"
            >
              <AccessibleTooltip content="Abrir menu lateral" side="bottom">
                <button
                  type="button"
                  onClick={() => app.setMobileOpen(true)}
                  aria-label="Abrir menu lateral"
                  className="w-9 h-9 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] shrink-0 cursor-pointer"
                >
                  <Menu className="w-[18px] h-[18px]" strokeWidth={1.75} />
                </button>
              </AccessibleTooltip>

              {app.activeUniverse && app.activeSection === 'inicio' && !isViewingBase ? (
                <MobileHeaderModeBar
                  activeArtModule={app.activeArtModule}
                  visualTool={app.visualTool}
                  onSelectVisualTool={(tool) => {
                    setShowBaseHub(false);
                    app.handleSelectVisualTool(tool);
                  }}
                  literaryTool={app.literaryTool}
                  onSelectLiteraryTool={(tool) => {
                    setShowBaseHub(false);
                    app.handleSelectLiteraryTool(tool);
                  }}
                  libraryTool={app.libraryTool}
                  onSelectLibraryTool={(tool) => {
                    setShowBaseHub(false);
                    app.handleSelectLibraryTool(tool);
                  }}
                  onClearActiveBook={() => app.setActiveBookId(null)}
                  musicTool={app.musicTool}
                  onSelectMusicTool={(tool) => {
                    setShowBaseHub(false);
                    app.setMusicTool(tool);
                  }}
                  calendarSection={app.calendarSection}
                  onNavigateCalendar={(sec) => {
                    setShowBaseHub(false);
                    app.setCalendarSection(sec);
                    if (sec === 'cal_horarios') app.setStudySubTab('horarios');
                    else if (sec === 'cal_professores') app.setStudySubTab('professores');
                  }}
                />
              ) : (
                <div className="flex-1 min-w-0 px-1 flex items-center">
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {app.activeUniverse?.name || 'O-DIRÃ'}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-1 shrink-0">
                <AccessibleTooltip content="Buscar em espaços, módulos e comandos" side="bottom">
                  <button
                    type="button"
                    onClick={() => app.setSearchOpen(true)}
                    aria-label="Abrir busca global"
                    data-testid="mobile-search-trigger"
                    className="w-9 h-9 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-[transform,background-color,color] cursor-pointer"
                  >
                    <Search className="w-[17px] h-[17px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>

                <AccessibleTooltip
                  content={
                    app.driveConnected
                      ? app.firebaseSyncing
                        ? 'Sincronizando alterações com o Google Drive...'
                        : 'Conectado ao Google Drive'
                      : 'Conectar conta Google para sincronizar na nuvem'
                  }
                  side="bottom"
                >
                  <button
                    type="button"
                    onClick={() => {
                      app.setSettingsInitialTab('drive');
                      app.setActiveSection('configuracoes');
                    }}
                    aria-label="Sincronizar na nuvem"
                    className="relative w-9 h-9 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-[transform,background-color,color] cursor-pointer"
                  >
                    <Cloud
                      className={`w-[17px] h-[17px] ${
                        app.driveConnected
                          ? 'text-emerald-500 dark:text-emerald-400'
                          : 'text-[var(--text-secondary)]'
                      }`}
                      strokeWidth={1.75}
                    />
                    {app.firebasePending && (
                      <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-amber-400" />
                    )}
                  </button>
                </AccessibleTooltip>
              </div>
            </header>
            )}

            {/* Transparent workspace stage over unified animated background + cursor glow */}
            <main className="flex-1 min-h-0 overflow-hidden relative isolate bg-transparent odira-bg-stage">
              {/* Discrete Pure SVG Thematic Background Pattern per Module/Context (Base & Início share the unified multi-module pattern) */}
              {(isViewingBase || (app.activeUniverse && app.activeSection === 'inicio')) && (
                <ThematicBackground
                  context={isViewingBase ? 'base' : app.thematicBgContext}
                  enabled={app.appSettings.theme.canvasPattern !== 'liso'}
                  hasCustomBackground={app.resolvedBg.hasCustomLayer}
                />
              )}

              {/* Workspace Interactive Content */}
              <div className="relative z-10 h-full w-full overflow-hidden bg-transparent odira-workspace-content">
                <Suspense fallback={<ODirãLoadingFallback />}>
                  {isViewingBase && (
                    <EmptyUniverseView
                      settings={app.appSettings}
                      existingUniverses={app.vault.universes}
                      driveConnected={Boolean(app.firebaseUser)}
                      driveLoggingIn={app.firebaseLoggingIn}
                      driveUserEmail={app.firebaseUser?.email}
                      localFolderStatus={app.localFolderStatus}
                      onGoHome={handleGoHome}
                      onConnectDrive={app.handleFirebaseSignIn}
                      onSignOutDrive={app.handleFirebaseSignOut}
                      onOpenDriveSettings={() => {
                        setShowBaseHub(false);
                        app.setSettingsInitialTab('drive');
                        app.setActiveSection('configuracoes');
                      }}
                      onPickLocalFolder={app.handlePickLocalFolder}
                      onClearLocalFolder={app.handleClearLocalFolder}
                      onCreateUniverse={(data) => {
                        setShowBaseHub(false);
                        app.handleCreateWorkspace(data);
                      }}
                      onImportVaultFile={app.handleImportVaultFile}
                    />
                  )}

                  {app.activeSection === 'configuracoes' && (
                    <SettingsView
                      settings={app.appSettings}
                      universes={app.vault.universes}
                      activeUniverseId={app.activeSpaceId}
                      initialTab={app.settingsInitialTab}
                      accountDisplayName={app.firebaseUser?.displayName || app.firebaseUser?.email || null}
                      driveConnected={app.driveConnected}
                      firebaseUid={app.firebaseUser?.uid || null}
                      drivePanel={
                        <FirebaseCloudPanel
                          connected={Boolean(app.firebaseUser)}
                          driveConnected={app.driveConnected}
                          driveNeedsReauth={app.driveNeedsReauth}
                          driveFolderId={app.driveFolderId}
                          driveFolderName={app.driveFolderName}
                          firestoreCircuitOpen={app.firestoreCircuitOpen}
                          userProfile={app.firebaseUser}
                          loggingIn={app.firebaseLoggingIn}
                          syncing={app.firebaseSyncing}
                          hasPending={app.firebasePending}
                          lastSyncedAt={app.firebaseLastSyncedAt}
                          errorMsg={app.firebaseError}
                          onSignIn={app.handleFirebaseSignIn}
                          onSignOut={app.handleFirebaseSignOut}
                          onSaveNow={app.handleForceSyncDrive}
                          onLoadFromCloud={app.handleLoadFromDrive}
                        />
                      }
                      driveStatusCard={
                        <DriveVaultStatusCard
                          driveConnected={app.driveConnected}
                          driveNeedsReauth={app.driveNeedsReauth}
                          driveFolderName={app.driveFolderName}
                          firestoreCircuitOpen={app.firestoreCircuitOpen}
                          syncing={app.firebaseSyncing}
                          hasPending={app.firebasePending}
                          lastSyncedAt={app.firebaseLastSyncedAt}
                          onForceSync={app.handleForceSyncDrive}
                        />
                      }
                      onUpdateSettings={app.handleUpdateSettings}
                      onResetSettings={() =>
                        app.handleUpdateSettings(() => mergeSettings(DEFAULT_SETTINGS))
                      }
                      onOpenNewUniverse={() => app.setNewUniverseOpen(true)}
                      onSwitchUniverse={app.handleSwitchUniverse}
                      onRenameUniverse={app.handleRenameUniverse}
                      onChangeUniverseIcon={app.handleChangeUniverseIcon}
                      onDuplicateUniverse={app.handleDuplicateUniverse}
                      onDeleteUniverse={app.handleDeleteUniverse}
                      onUpdateUniverseTheme={(theme) => {
                        if (app.activeUniverse) {
                          app.handleUpdateUniverseTheme(app.activeUniverse.id, theme);
                        }
                      }}
                      onExportVaultJson={app.handleExportVaultJson}
                      onImportVaultJson={app.handleImportVaultFile}
                      onClearEntireVault={app.handleClearEntireVault}
                      onPruneOrphanBlobs={app.handlePruneOrphanBlobs}
                      onRestoreMergeRecoveryItem={app.handleRestoreMergeRecoveryItem}
                      onNotify={app.showNotice}
                    />
                  )}

                  {app.activeSection === 'chat' && (
                    <GlobalChatView
                      onRequestGoogleSignIn={app.handleFirebaseSignIn}
                      shareableGalleryItems={app.activeGalleryData.items}
                      shareableNotes={app.spaceNotes}
                      shareableBooks={app.activeLibraryData.books}
                      shareableTracks={app.activeMusicData.tracks}
                      onNotify={app.showNotice}
                    />
                  )}

                  {app.activeUniverse && app.activeSection === 'inicio' && !isViewingBase && (
                    <div
                      className="h-full w-full flex flex-col min-h-0"
                      data-odira-module={app.activeArtModule}
                    >
                      {app.activeArtModule === 'base' && (
                        <BaseHubView
                          key={app.activeSpaceId}
                          universe={app.activeUniverse}
                          userDisplayName={app.effectiveDisplayName}
                          customDisplayName={app.appSettings.identity.customDisplayName || ''}
                          onUpdateCustomDisplayName={(name) =>
                            app.handleUpdateSettings((prev) => ({
                              ...prev,
                              identity: {
                                ...prev.identity,
                                customDisplayName: name,
                              },
                            }))
                          }
                          quickNotes={app.spaceQuickNotes}
                          onAddQuickNote={app.handleAddQuickNote}
                          onUpdateQuickNote={app.handleUpdateQuickNote}
                          onDeleteQuickNote={app.handleDeleteQuickNote}
                          notes={app.spaceNotes}
                          avatars={app.spaceAvatars}
                          events={app.spaceEvents}
                          maps={app.spaceMaps}
                          bibleEntries={app.spaceBibleEntries}
                          visualData={app.activeVisualData}
                          galleryData={app.activeGalleryData}
                          libraryData={app.activeLibraryData}
                          musicData={app.activeMusicData}
                          calendarData={app.activeCalendarData}
                          onJumpToModule={(mod) => {
                            setShowBaseHub(false);
                            app.openArtModule(mod, () => app.resetModuleToHome(mod));
                          }}
                          onOpenVisualTool={(tool) => {
                            setShowBaseHub(false);
                            app.handleSelectVisualTool(tool);
                            app.openArtModule('visual');
                          }}
                          onOpenLiteraryTool={(tool) => {
                            setShowBaseHub(false);
                            app.handleSelectLiteraryTool(tool);
                            app.openArtModule('literario');
                          }}
                          onOpenBook={(bookId) => {
                            setShowBaseHub(false);
                            app.setActiveBookId(bookId);
                            app.setLibraryTool('estante');
                            app.openArtModule('biblioteca');
                          }}
                          onOpenNote={(noteId) => {
                            setShowBaseHub(false);
                            app.setActiveNoteId(noteId);
                            app.setLiteraryTool('documentos');
                            app.openArtModule('literario');
                          }}
                          onCreateNewChapter={() => {
                            setShowBaseHub(false);
                            app.openArtModule('literario');
                            app.setNewNoteOpen(true);
                          }}
                          onOpenMusicTool={(tool) => {
                            setShowBaseHub(false);
                            app.setMusicTool(tool);
                            app.openArtModule('musico');
                          }}
                          onOpenCalendarSection={(sec) => {
                            setShowBaseHub(false);
                            app.setCalendarSection(sec);
                            app.openArtModule('pontual');
                          }}
                          onToggleTodo={(todoId) => {
                            app.handleUpdateCalendar((prev) => ({
                              ...prev,
                              todos: (prev.todos || []).map((t) =>
                                t.id === todoId ? { ...t, checked: !t.checked } : t
                              ),
                            }));
                          }}
                        />
                      )}

                      {app.activeArtModule === 'visual' && (
                        <VisualModuleView
                          key={app.activeSpaceId}
                          universeId={app.activeUniverse.id}
                          visualData={app.activeVisualData}
                          galleryData={app.activeGalleryData}
                          studioData={app.activeStudioData}
                          avatars={app.spaceAvatars}
                          characterNotes={app.spaceNotes.filter((n) => n.type === 'personagem')}
                          onUpdateVisual={app.handleUpdateVisual}
                          onUpdateGallery={app.handleUpdateGallery}
                          onUpdateStudio={app.handleUpdateStudio}
                          onSaveAvatar={app.handleSaveAvatar}
                          onDeleteAvatar={app.handleDeleteAvatar}
                          onApplyToCharacterNote={app.handleApplyAvatarToNote}
                          onJumpToModule={(mod) =>
                            app.openArtModule(mod, () => app.resetModuleToHome(mod))
                          }
                          onNotify={app.showNotice}
                          onMajorChange={app.markMajorChange}
                        />
                      )}

                      {app.activeArtModule === 'literario' && (
                        <LiteraryModuleView
                          key={app.activeSpaceId}
                          universe={app.activeUniverse}
                          literaryTool={app.literaryTool}
                          literaryIdeaTab={app.literaryIdeaTab}
                          worldSubTab={app.worldSubTab}
                          focusedBibleId={app.focusedBibleId}
                          onClearFocusedBibleId={() => app.setFocusedBibleId(null)}
                          darkMode={app.themePreset.dark}
                          settings={app.appSettings}
                          notes={app.spaceNotes}
                          folders={app.spaceFolders}
                          avatars={app.spaceAvatars}
                          events={app.spaceEvents}
                          maps={app.spaceMaps}
                          locations={app.spaceLocations}
                          bibleEntries={app.spaceBibleEntries}
                          entities={app.spaceEntities}
                          visualBoard={app.spaceVisualBoard}
                          onSaveEntity={app.handleSaveEntity}
                          onDeleteEntity={app.handleDeleteEntity}
                          onUpdateUniverseTheme={(theme) =>
                            app.handleUpdateUniverseTheme(app.activeUniverse!.id, theme)
                          }
                          onAddCustomCategory={(cat) =>
                            app.handleAddUniverseCategory(app.activeUniverse!.id, cat)
                          }
                          onSaveVisualBoard={(board) =>
                            app.handleSaveVisualBoard(app.activeUniverse!.id, board)
                          }
                          onCreateManuscriptItem={app.handleCreateManuscriptItem}
                          onReorderManuscript={app.handleReorderManuscript}
                          conlangDictionaries={app.spaceConlangDictionaries}
                          libraryData={app.activeLibraryData}
                          activeNoteId={app.activeNoteId}
                          galleryItems={app.activeGalleryData.items}
                          moodboards={app.activeVisualData.moodboards}
                          scenes3d={app.activeVisualData.scenes3d}
                          crossLinks={app.spaceCrossLinks}
                          onUpdateUniverseIdentity={app.handleUpdateUniverseIdentity}
                          onChangeLiteraryTool={app.handleSelectLiteraryTool}
                          onChangeLiteraryIdeaTab={app.setLiteraryIdeaTab}
                          onChangeWorldSubTab={app.setWorldSubTab}
                          onSelectNote={app.setActiveNoteId}
                          onUpdateLibrary={app.handleUpdateLibrary}
                          onCreateDocument={(folderId) => {
                            app.setPendingDocFolderId(folderId ?? null);
                            app.setNewNoteOpen(true);
                          }}
                          onCreateCharacterNote={(created) => {
                            app.updateVault((prev) => ({ ...prev, notes: [created, ...prev.notes] }), true);
                          }}
                          onCreateLinkedNote={app.handleCreateLinkedNote}
                          onUpdateNote={app.handleUpdateNote}
                          onPatchNote={app.handlePatchNote}
                          onDeleteNote={app.handleDeleteNote}
                          onExportNoteMd={app.handleExportNoteMd}
                          onCreateFolder={app.handleCreateFolder}
                          onDeleteFolder={app.handleDeleteFolder}
                          onSaveEvent={app.handleSaveEvent}
                          onDeleteEvent={app.handleDeleteEvent}
                          onUpdateEras={app.handleUpdateEras}
                          onCreateMap={app.handleCreateMap}
                          onUpdateMap={app.handleUpdateMap}
                          onDeleteMap={app.handleDeleteMap}
                          onSaveBibleEntry={app.handleSaveBibleEntry}
                          onPatchBibleEntry={app.handlePatchBibleEntry}
                          onDeleteBibleEntry={app.handleDeleteBibleEntry}
                          onSaveConlangDict={app.handleSaveConlangDict}
                          onPatchConlangDict={app.handlePatchConlangDict}
                          onDeleteConlangDict={app.handleDeleteConlangDict}
                          onSaveAvatar={app.handleSaveAvatar}
                          onDeleteAvatar={app.handleDeleteAvatar}
                          onApplyAvatarToNote={app.handleApplyAvatarToNote}
                          quickNotes={app.spaceQuickNotes}
                          onAddQuickNote={app.handleAddQuickNote}
                          onUpdateQuickNote={app.handleUpdateQuickNote}
                          onDeleteQuickNote={app.handleDeleteQuickNote}
                          onNotify={app.showNotice}
                        />
                      )}

                      {app.activeArtModule === 'biblioteca' && (
                        <LibraryModuleView
                          key={app.activeSpaceId}
                          libraryData={app.activeLibraryData}
                          activeTool={app.libraryTool}
                          onSelectTool={app.handleSelectLibraryTool}
                          activeBookId={app.activeBookId}
                          onSelectBook={app.setActiveBookId}
                          onUpdateData={app.handleUpdateLibrary}
                          firebaseUid={app.firebaseUser?.uid || null}
                          onNotify={app.showNotice}
                          onMajorChange={app.markMajorChange}
                          onSaveWordToDictionary={app.handleSaveWordToDictionary}
                          onExtractExcerptToNote={(bookTitle, excerpt) => {
                            const createdId = app.handleCreateLinkedNote(
                              `Trecho — ${bookTitle}`,
                              `> ${excerpt}\n\n— Extraído de *${bookTitle}*`
                            );
                            if (createdId) {
                              app.setActiveNoteId(createdId);
                            }
                            app.setLiteraryTool('documentos');
                            app.openArtModule('literario');
                            app.showNotice('Trecho enviado para Literário → Manuscrito.');
                          }}
                        />
                      )}

                      {app.activeArtModule === 'musico' && (
                        <MusicModuleView
                          key={app.activeSpaceId}
                          data={app.activeMusicData}
                          studioData={app.activeStudioData}
                          activeTool={app.musicTool}
                          onChangeTool={app.setMusicTool}
                          onUpdateData={app.handleUpdateMusic}
                          onUpdateStudio={app.handleUpdateStudio}
                          onNotify={app.showNotice}
                          onMajorChange={app.markMajorChange}
                        />
                      )}

                      {app.activeArtModule === 'pontual' && (
                        <PontualModuleView
                          key={app.activeSpaceId}
                          workspaceName={app.activeUniverse.name}
                          calendarSection={app.calendarSection}
                          data={app.activeCalendarData}
                          studySubTab={app.studySubTab}
                          activeProfessorId={app.activeProfessorId}
                          activeStudyDocId={app.activeStudyDocId}
                          onUpdateData={app.handleUpdateCalendar}
                          onChangeCalendarSection={app.setCalendarSection}
                          onSelectSubTab={app.setStudySubTab}
                          onSelectProfessorId={app.setActiveProfessorId}
                          onSelectStudyDocId={app.setActiveStudyDocId}
                          onCreateStudyDocForSubject={app.handleCreateStudyDocForSubject}
                          onNotify={app.showNotice}
                        />
                      )}
                    </div>
                  )}
                </Suspense>
              </div>
            </main>

            {!zenMode && (
              <MobileBottomNav
                activeUniverse={app.activeUniverse}
                activeSection={app.activeSection}
                activeArtModule={app.activeArtModule}
                showingBase={isViewingBase}
                settings={app.appSettings}
                onGoHome={handleGoHome}
                onSelectArtModule={(modId) => {
                  setShowBaseHub(false);
                  app.handleSelectArtModule(modId);
                }}
                onNavigate={(sec) => {
                  setShowBaseHub(false);
                  app.setActiveSection(sec);
                }}
                onOpenSettings={() => {
                  setShowBaseHub(false);
                  app.setSettingsInitialTab('aparencia');
                  app.setActiveSection('configuracoes');
                }}
              />
            )}
          </div>

          {zenMode && (
            <AccessibleTooltip content="Sair do modo foco (Zen)" shortcut="Esc" side="left">
              <button
                type="button"
                onClick={() => setZenMode(false)}
                aria-label="Sair do modo foco"
                data-testid="exit-zen-mode-btn"
                className="fixed top-3 right-3 z-50 w-9 h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/90 backdrop-blur-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] shadow-[var(--shadow-elevated)] flex items-center justify-center transition-[transform,opacity,color] duration-150 active:scale-[0.95] cursor-pointer"
              >
                <Minimize2 className="w-[16px] h-[16px]" strokeWidth={1.75} />
              </button>
            </AccessibleTooltip>
          )}

          {/* Global Modals & Overlays */}
          <CommandPalette
            open={app.searchOpen}
            onClose={() => app.setSearchOpen(false)}
            vault={app.vault}
            universes={app.vault.universes}
            activeUniverseId={app.activeSpaceId}
            notes={app.spaceNotes}
            books={app.activeLibraryData.books}
            galleryItems={app.activeGalleryData.items}
            tracks={app.activeMusicData.tracks}
            events={app.spaceEvents}
            maps={app.spaceMaps}
            trees={app.spaceTrees}
            settings={app.appSettings}
            zenMode={zenMode}
            onToggleFocus={() => setZenMode((v) => !v)}
            onOpenNewUniverse={() => app.setNewUniverseOpen(true)}
            onNavigateTarget={(target) => {
              setShowBaseHub(false);
              app.navigateToGlobalTarget(target);
            }}
            onSwitchUniverse={(id) => {
              setShowBaseHub(false);
              app.handleSwitchUniverse(id);
            }}
            onSelectModule={(mod) => {
              setShowBaseHub(false);
              app.openArtModule(mod, () => app.resetModuleToHome(mod));
            }}
            onSelectLibraryTool={(tool) => {
              setShowBaseHub(false);
              app.handleSelectLibraryTool(tool);
              app.openArtModule('biblioteca');
            }}
            onSelectBook={(bookId) => {
              setShowBaseHub(false);
              app.setActiveBookId(bookId);
              app.setLibraryTool('estante');
              app.openArtModule('biblioteca');
            }}
            onSelectNote={(noteId) => {
              setShowBaseHub(false);
              app.setActiveNoteId(noteId);
              app.setLiteraryTool('documentos');
              app.openArtModule('literario');
            }}
            onNavigate={(sec) => {
              setShowBaseHub(false);
              if (sec === 'chat' || sec === 'configuracoes') {
                app.setActiveSection(sec);
              } else if (sec === 'cronologia' || sec === 'mapas') {
                app.handleSelectLiteraryTool(sec);
                app.openArtModule('literario');
              } else if (sec === 'diario') {
                app.setCalendarSection('cal_agenda');
                app.openArtModule('pontual');
              } else {
                app.setActiveSection('inicio');
              }
            }}
            onOpenNewNote={() => app.setNewNoteOpen(true)}
            onOpenQuickCapture={() => app.setQuickCaptureOpen(true)}
            onExportJson={app.handleExportVaultJson}
            onToggleTheme={() => {
              app.handleUpdateSettings((prev) => {
                const isWarmLight =
                  prev.background?.mode === 'solid' &&
                  prev.background.solidColor?.toLowerCase() === '#f5efe2';
                return applyCuratedTheme(
                  prev,
                  isWarmLight ? 'obsidian-padrao' : 'pergaminho-quente'
                );
              });
            }}
          />

          <NewUniverseModal
            open={app.newUniverseOpen}
            existingUniverses={app.vault.universes}
            onClose={() => app.setNewUniverseOpen(false)}
            onCreate={(data) => {
              setShowBaseHub(false);
              app.handleCreateWorkspace(data);
            }}
          />

          <NewNoteModal
            open={app.newNoteOpen}
            onClose={() => {
              app.setNewNoteOpen(false);
              app.setPendingDocFolderId(null);
            }}
            onCreate={app.handleCreateDocument}
          />

          <QuickCaptureModal
            open={app.quickCaptureOpen}
            onClose={() => app.setQuickCaptureOpen(false)}
            onCaptureInbox={app.handleCaptureInbox}
            onCaptureJournal={app.handleCaptureJournal}
          />

          <ConfirmDialog
            open={Boolean(app.confirmDialog)}
            title={app.confirmDialog?.title || ''}
            message={app.confirmDialog?.message || ''}
            confirmLabel={app.confirmDialog?.confirmLabel || 'Confirmar'}
            onConfirm={() => app.confirmDialog?.onConfirm()}
            onCancel={() => app.setConfirmDialog(null)}
          />

          <GlobalMiniPlayer
            onOpenTurntable={() => {
              setShowBaseHub(false);
              app.openArtModule('musico');
              app.setMusicTool('albuns');
            }}
          />

          <DriveReauthPill
            show={Boolean(app.driveNeedsReauth && app.firebasePending)}
            syncing={app.firebaseSyncing}
            showGlobalMiniPlayer={app.appSettings.music?.showGlobalMiniPlayer !== false}
            onClick={() => void app.handleDrivePillSync()}
          />

          {app.notice && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-[112px] md:bottom-16 right-4 z-50 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/95 backdrop-blur-md text-xs font-medium text-[var(--text-primary)] shadow-[var(--shadow-elevated)] odira-popover-enter"
            >
              {app.notice}
            </div>
          )}
        </div>
      </div>
      </GlobalAudioProvider>
    </CustomizationProvider>
    </ContextMenuProvider>
  );
}
