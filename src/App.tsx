import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Cloud, Menu } from 'lucide-react';
import { CustomizationProvider } from './core/contexts/CustomizationProvider';
import { ContextMenuProvider } from './shared/ui/ContextMenu';
import { Sidebar } from './shared/layout/Sidebar';
import { MobileHeaderModeBar } from './shared/layout/MobileHeaderModeBar';
import { getModuleAccentCss, getUniverseModules } from './core/registry/workspaceFormats';
import type { ArtModuleId } from './core/types/vault';
import {
  closeModuleWindow,
  openModuleWindow,
  resolveInitialOpenModules,
} from './shared/utils/sidebarWindowsLogic';
import { EmptyUniverseView } from './space/EmptyUniverseView';
import { DriveVaultStatusCard, FirebaseCloudPanel } from './shared/components/FirebaseCloudPanel';
import { CommandPalette } from './shared/components/CommandPalette';
import { CrossSpaceAssetModal } from './shared/components/CrossSpaceAssetModal';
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
  isUiSoundEnabled,
  playUiSound,
  subscribeUiSound,
  toggleUiSound,
} from './services/uiSoundService';
import {
  BLOCKED_ASSET_URL_EVENT,
  LOCAL_FILE_URL_WARNING,
  setStoredActiveSection,
} from './services/storageService';

const BaseHubView = lazy(() => import('./modules/base/BaseHubView'));
const VisualModuleView = lazy(() => import('./modules/visual'));
const LiteraryModuleView = lazy(() => import('./modules/literario'));
const MusicModuleView = lazy(() => import('./modules/musico'));
const CasualModuleView = lazy(() => import('./modules/casual'));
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

function ODirãShell() {
  const app = useVaultApp();
  useCursorGlowTracker();
  const [uiSoundOn, setUiSoundOn] = useState<boolean>(() => isUiSoundEnabled());
  const [crossSpacePickerOpen, setCrossSpacePickerOpen] = useState(false);
  const [showBaseHub, setShowBaseHub] = useState(false);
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
      const mods = getUniverseModules(app.activeUniverse);
      if (mods.includes('base')) {
        setShowBaseHub(false);
        app.setActiveArtModule('base');
        app.setActiveSection('inicio');
        return;
      }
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

  const [pendingQuimeRoom, setPendingQuimeRoom] = useState<{ roomId: string; isHost: boolean } | null>(() => {
    try {
      const code = new URLSearchParams(window.location.search).get('quimeRoom');
      return code ? { roomId: code.trim().toUpperCase(), isHost: false } : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (!pendingQuimeRoom) return;
    setShowBaseHub(false);
    app.ensureModuleAndOpen('casual', () => {
      app.setActiveCasualGame('pocket_monsters');
      app.setCasualShowHub(true);
    });
  }, [pendingQuimeRoom]);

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
      if (!app.appSettings.interaction.enableKeyboardShortcuts) return;
      if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [app.appSettings.interaction.enableKeyboardShortcuts]);

  useEffect(() => subscribeUiSound(setUiSoundOn), []);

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
            onToggleSpaceModule={app.handleToggleSpaceModule}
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
            onOpenCrossSpace={() => {
              playUiSound('click');
              setCrossSpacePickerOpen(true);
            }}
            uiSoundOn={uiSoundOn}
            onToggleUiSound={() => toggleUiSound()}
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

          {/* Main Content Shell (100vh on desktop, compact drawer trigger on mobile) */}
          <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
            <header
              data-testid="mobile-unified-header"
              className="md:hidden h-12 shrink-0 px-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md flex items-center justify-between gap-1.5"
            >
              <button
                type="button"
                onClick={() => app.setMobileOpen(true)}
                title="Abrir menu lateral"
                aria-label="Abrir menu lateral"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] shrink-0"
              >
                <Menu className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </button>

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
                  onClearActiveBook={() => app.setActiveBookId(null)}
                  musicTool={app.musicTool}
                  onSelectMusicTool={(tool) => {
                    setShowBaseHub(false);
                    app.setMusicTool(tool);
                  }}
                  casualShowHub={app.casualShowHub}
                  onSelectCasualHub={() => {
                    setShowBaseHub(false);
                    app.setCasualShowHub(true);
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
                <div className="flex-1" />
              )}

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    app.setSettingsInitialTab('drive');
                    app.setActiveSection('configuracoes');
                  }}
                  title={
                    app.driveConnected
                      ? app.firebaseSyncing
                        ? 'Sincronizando alterações com o Google Drive...'
                        : 'Conectado ao Google Drive'
                      : 'Conectar conta Google para sincronizar na nuvem'
                  }
                  aria-label="Sincronizar na nuvem"
                  className="relative min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition"
                >
                  <Cloud
                    className={`w-[16px] h-[16px] ${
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
              </div>
            </header>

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
                      onExportVaultJson={app.handleExportVaultJson}
                      onImportVaultJson={app.handleImportVaultFile}
                      onClearEntireVault={app.handleClearEntireVault}
                      onPruneOrphanBlobs={app.handlePruneOrphanBlobs}
                      onRestoreMergeRecoveryItem={app.handleRestoreMergeRecoveryItem}
                      onResetQuimePosition={app.handleResetQuimePosition}
                      onNotify={app.showNotice}
                    />
                  )}

                  {app.activeSection === 'chat' && (
                    <GlobalChatView
                      onRequestGoogleSignIn={app.handleFirebaseSignIn}
                      onJoinGameInvite={(gameId, invite) => {
                        app.setActiveSection('inicio');
                        setShowBaseHub(false);
                        if (invite.quimeRoomCode) {
                          setPendingQuimeRoom({ roomId: invite.quimeRoomCode, isHost: false });
                          app.ensureModuleAndOpen('casual', () => {
                            app.setActiveCasualGame('pocket_monsters');
                            app.setCasualShowHub(true);
                          });
                          app.showNotice(`Entrando na sala P2P ${invite.quimeRoomCode} de Quimê!`);
                          return;
                        }
                        app.ensureModuleAndOpen('casual', () => {
                          app.setActiveCasualGame(gameId);
                          app.setCasualShowHub(false);
                        });
                        app.showNotice('Abrindo jogo do convite!');
                      }}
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
                          casualData={app.activeCasualData}
                          activeCasualGame={app.activeCasualGame}
                          onJumpToModule={(mod) => {
                            setShowBaseHub(false);
                            app.ensureModuleAndOpen(mod, () => app.resetModuleToHome(mod));
                          }}
                          onOpenVisualTool={(tool) => {
                            setShowBaseHub(false);
                            app.handleSelectVisualTool(tool);
                            app.ensureModuleAndOpen('visual');
                          }}
                          onOpenLiteraryTool={(tool) => {
                            setShowBaseHub(false);
                            app.handleSelectLiteraryTool(tool);
                            app.ensureModuleAndOpen('literario');
                          }}
                          onOpenBook={(bookId) => {
                            setShowBaseHub(false);
                            app.setActiveBookId(bookId);
                            app.setLiteraryTool('biblioteca');
                            app.ensureModuleAndOpen('literario');
                          }}
                          onOpenNote={(noteId) => {
                            setShowBaseHub(false);
                            app.setActiveNoteId(noteId);
                            app.setLiteraryTool('documentos');
                            app.ensureModuleAndOpen('literario');
                          }}
                          onCreateNewChapter={() => {
                            setShowBaseHub(false);
                            app.ensureModuleAndOpen('literario');
                            app.setNewNoteOpen(true);
                          }}
                          onOpenMusicTool={(tool) => {
                            setShowBaseHub(false);
                            app.setMusicTool(tool);
                            app.ensureModuleAndOpen('musico');
                          }}
                          onOpenCasualGame={(gid) => {
                            setShowBaseHub(false);
                            app.ensureModuleAndOpen('casual', () => {
                              app.setActiveCasualGame(gid);
                              app.setCasualShowHub(false);
                            });
                          }}
                          onOpenCalendarSection={(sec) => {
                            setShowBaseHub(false);
                            app.setCalendarSection(sec);
                            app.ensureModuleAndOpen('pontual');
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
                            app.ensureModuleAndOpen(mod, () => app.resetModuleToHome(mod))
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
                          conlangDictionaries={app.spaceConlangDictionaries}
                          libraryData={app.activeLibraryData}
                          activeBookId={app.activeBookId}
                          activeNoteId={app.activeNoteId}
                          galleryItems={app.activeGalleryData.items}
                          moodboards={app.activeVisualData.moodboards}
                          scenes3d={app.activeVisualData.scenes3d}
                          albums={app.activeMusicData.albums}
                          sfxItems={app.activeMusicData.sfxItems}
                          crossLinks={app.spaceCrossLinks}
                          firebaseUid={app.firebaseUser?.uid || null}
                          onUpdateUniverseIdentity={app.handleUpdateUniverseIdentity}
                          onChangeLiteraryTool={app.handleSelectLiteraryTool}
                          onChangeWorldSubTab={app.setWorldSubTab}
                          onSelectBook={app.setActiveBookId}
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
                          onCreateLocation={app.handleCreateLocation}
                          onUpdateLocation={app.handleUpdateLocation}
                          onDeleteLocation={app.handleDeleteLocation}
                          onSaveBibleEntry={app.handleSaveBibleEntry}
                          onDeleteBibleEntry={app.handleDeleteBibleEntry}
                          onSaveConlangDict={app.handleSaveConlangDict}
                          onDeleteConlangDict={app.handleDeleteConlangDict}
                          onSaveWordToDictionary={app.handleSaveWordToDictionary}
                          onSaveAvatar={app.handleSaveAvatar}
                          onDeleteAvatar={app.handleDeleteAvatar}
                          onApplyAvatarToNote={app.handleApplyAvatarToNote}
                          quickNotes={app.spaceQuickNotes}
                          onAddQuickNote={app.handleAddQuickNote}
                          onUpdateQuickNote={app.handleUpdateQuickNote}
                          onDeleteQuickNote={app.handleDeleteQuickNote}
                          onNotify={app.showNotice}
                          onMajorChange={app.markMajorChange}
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

                      {app.activeArtModule === 'casual' && (
                        <CasualModuleView
                          key={app.activeSpaceId}
                          data={app.activeCasualData}
                          arkanyamonData={app.activeArkData}
                          activeGame={app.activeCasualGame}
                          showHub={app.casualShowHub}
                          onShowHubChange={app.setCasualShowHub}
                          onSelectGame={(gid) => {
                            app.setActiveCasualGame(gid);
                            app.setCasualShowHub(false);
                          }}
                          onUpdateCasual={app.handleUpdateCasual}
                          onUpdateArkanyamon={app.handleUpdateArkanyamon}
                          onInviteFriend={() => {
                            app.setActiveSection('chat');
                            app.showNotice('Use "Convidar para Jogo" no Chat Global!');
                          }}
                          onNotify={app.showNotice}
                          onRequestGoogleSignIn={app.handleFirebaseSignIn}
                          onMajorChange={app.markMajorChange}
                          quimeHighlightTarget={app.quimeHighlightTarget}
                          onClearQuimeHighlight={() => app.setQuimeHighlightTarget(null)}
                          pendingQuimeRoom={pendingQuimeRoom}
                          onConsumePendingQuimeRoom={() => setPendingQuimeRoom(null)}
                          allCharacterNotes={app.vault.notes.filter((n) => n.type === 'personagem')}
                          activeUniverseId={app.activeSpaceId}
                          onOpenCharacters={() => {
                            setShowBaseHub(false);
                            app.ensureModuleAndOpen('literario', () => {
                              app.handleSelectLiteraryTool('personagens');
                            });
                          }}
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
          </div>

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
            onToggleFocus={() => undefined}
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
              app.ensureModuleAndOpen(mod, () => app.resetModuleToHome(mod));
            }}
            onSelectGame={(gid) => {
              setShowBaseHub(false);
              app.ensureModuleAndOpen('casual', () => {
                app.setActiveCasualGame(gid);
                app.setCasualShowHub(false);
              });
            }}
            onSelectBook={(bookId) => {
              setShowBaseHub(false);
              app.setActiveBookId(bookId);
              app.setLiteraryTool('biblioteca');
              app.ensureModuleAndOpen('literario');
            }}
            onSelectNote={(noteId) => {
              setShowBaseHub(false);
              app.setActiveNoteId(noteId);
              app.setLiteraryTool('documentos');
              app.ensureModuleAndOpen('literario');
            }}
            onNavigate={(sec) => {
              setShowBaseHub(false);
              if (sec === 'chat' || sec === 'configuracoes') {
                app.setActiveSection(sec);
              } else if (sec === 'cronologia' || sec === 'mapas') {
                app.setWorldSubTab(sec === 'mapas' ? 'mapas' : 'cronologia');
                app.setLiteraryTool('worldbuilding');
                app.ensureModuleAndOpen('literario');
              } else if (sec === 'diario') {
                app.setCalendarSection('cal_agenda');
                app.ensureModuleAndOpen('pontual');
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

          <CrossSpaceAssetModal
            open={crossSpacePickerOpen}
            onClose={() => setCrossSpacePickerOpen(false)}
            vault={app.vault}
            activeUniverseId={app.activeSpaceId}
            onSelect={(asset) => {
              setShowBaseHub(false);
              if (asset.kind === 'note') {
                app.setActiveNoteId(asset.id.replace(/^note:/, ''));
                app.setLiteraryTool('documentos');
                app.ensureModuleAndOpen('literario');
              } else if (asset.category === 'audio') {
                app.ensureModuleAndOpen('musico');
              } else {
                app.ensureModuleAndOpen('visual');
              }
              app.showNotice(`Ativo "${asset.title}" aberto a partir de ${asset.universeName}!`);
            }}
          />

          <NewUniverseModal
            open={app.newUniverseOpen}
            existingUniverses={app.vault.universes}
            defaultModule={app.activeArtModule}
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
              app.ensureModuleAndOpen('musico');
              app.setMusicTool('albuns');
            }}
          />

          {app.driveNeedsReauth && app.firebasePending && (
            <button
              type="button"
              onClick={() => void app.handleDrivePillSync()}
              disabled={app.firebaseSyncing}
              className="fixed bottom-4 right-4 z-50 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-amber-400/50 bg-[var(--cg-surface)]/95 hover:bg-amber-500/15 text-xs font-semibold text-amber-200 shadow-2xl backdrop-blur-md transition cursor-pointer disabled:opacity-60"
            >
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              {app.firebaseSyncing ? 'Sincronizando Drive...' : 'Sincronizar Drive'}
            </button>
          )}

          {app.notice && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-[72px] md:bottom-16 right-4 z-50 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/95 backdrop-blur-md text-xs font-medium text-[var(--text-primary)] shadow-[var(--shadow-elevated)] odira-popover-enter"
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
