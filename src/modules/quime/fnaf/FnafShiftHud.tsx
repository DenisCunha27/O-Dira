import { useEffect } from 'react';
import {
  FNAF_ANIMATRONIC_ORDER,
  FNAF_ANIMATRONICS,
  FNAF_CAMERA_LIST,
  FNAF_CAMPAIGN_NIGHTS,
  FNAF_CUSTOM_PRESETS,
  FNAF_RADIO_PINGS,
  FNAF_ROOMS,
  FNAF_TASK_LIST,
  FNAF_UPGRADE_LIST,
} from './fnafData';
import { getAnimatronicPortraitDataUrl } from './fnafSprites';
import type {
  FnafAnimatronicId,
  FnafClientActionKind,
  FnafCoopLobbySummary,
  FnafPlayerLocalGear,
  FnafRadioPingId,
  FnafRoomId,
  FnafSavedProgress,
  FnafShiftState,
  FnafSystemId,
  FnafTaskId,
  FnafUpgradeId,
} from './fnafTypes';
import { PixelBadge, PixelIconButton, PixelPanel } from '../components/PixelUi';

export interface FnafShiftHudProps {
  isOnForestMap: boolean;
  isOnPizzeriaMap: boolean;
  isOnlineReady: boolean;
  currentUid: string | null;
  progress: FnafSavedProgress;
  shift: FnafShiftState | null;
  gear: FnafPlayerLocalGear;
  punchClockOpen: boolean;
  upgradesModalOpen: boolean;
  punchTab: 'campaign' | 'custom' | 'coop';
  selectedNight: 1 | 2 | 3 | 4 | 5 | 6;
  customAiLevels: Record<FnafAnimatronicId, number>;
  openLobbies: FnafCoopLobbySummary[];
  activeLobby: FnafCoopLobbySummary | null;
  lastVictoryTokens: number;
  onChangePunchTab: (tab: 'campaign' | 'custom' | 'coop') => void;
  onSelectNight: (night: 1 | 2 | 3 | 4 | 5 | 6) => void;
  onChangeCustomAi: (id: FnafAnimatronicId, level: number) => void;
  onApplyPreset: (levels: Record<FnafAnimatronicId, number>) => void;
  onClosePunchClock: () => void;
  onCloseUpgradesModal: () => void;
  onBuyUpgrade: (id: FnafUpgradeId) => void;
  onToggleMute: () => void;
  onToggleGentleMode: () => void;
  onStartSoloShift: (kind: 'campaign' | 'custom') => void;
  onCreateCoopLobby: (kind: 'campaign' | 'custom') => void;
  onJoinCoopLobby: (lobby: FnafCoopLobbySummary) => void;
  onLeaveCoopLobby: () => void;
  onHostLaunchCoopShift: () => void;
  onAbortOrFinishShift: () => void;
  onReplayShift: () => void;
  onShiftAction: (kind: FnafClientActionKind, target?: string) => void;
  onToggleLocalCctv: () => void;
  onToggleLocalTerminal: () => void;
  onToggleLocalMask: () => void;
  onSelectLocalCamera: (roomId: FnafRoomId) => void;
}

/**
 * SVGs inline nativos 15x15 com stroke-width="1.75" padronizado (minimal-icon-ui).
 */
function SvgIcon({
  children,
  size = 15,
}: {
  children: React.ReactNode;
  size?: 15 | 18;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function FnafShiftHud({
  isOnForestMap,
  isOnPizzeriaMap,
  isOnlineReady,
  currentUid,
  progress,
  shift,
  gear,
  punchClockOpen,
  upgradesModalOpen,
  punchTab,
  selectedNight,
  customAiLevels,
  openLobbies,
  activeLobby,
  lastVictoryTokens,
  onChangePunchTab,
  onSelectNight,
  onChangeCustomAi,
  onApplyPreset,
  onClosePunchClock,
  onCloseUpgradesModal,
  onBuyUpgrade,
  onToggleMute,
  onToggleGentleMode,
  onStartSoloShift,
  onCreateCoopLobby,
  onJoinCoopLobby,
  onLeaveCoopLobby,
  onHostLaunchCoopShift,
  onAbortOrFinishShift,
  onReplayShift,
  onShiftAction,
  onToggleLocalCctv,
  onToggleLocalTerminal,
  onToggleLocalMask,
  onSelectLocalCamera,
}: FnafShiftHudProps) {
  const isShiftRunning = Boolean(
    isOnPizzeriaMap &&
      shift &&
      (shift.status === 'running' || shift.status === 'blackout')
  );
  const isShiftEnded = Boolean(
    isOnPizzeriaMap &&
      shift &&
      (shift.status === 'victory' ||
        (shift.status === 'jumpscare' && shift.jumpscareTimerSec >= 1.25))
  );

  // Atalhos rápidos de teclado dentro do Escritório de Segurança durante o Turno Noturno
  useEffect(() => {
    if (!isShiftRunning || !shift) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Escape') {
        if (gear.cctvOpen) {
          e.preventDefault();
          onToggleLocalCctv();
          return;
        }
        if (gear.terminalOpen) {
          e.preventDefault();
          onToggleLocalTerminal();
          return;
        }
        if (gear.maskOn) {
          e.preventDefault();
          onToggleLocalMask();
          return;
        }
      }

      if (shift.status !== 'running') return;

      switch (e.code) {
        case 'KeyQ':
          e.preventDefault();
          onShiftAction('toggle_left_door');
          break;
        case 'KeyR':
          e.preventDefault();
          onShiftAction('toggle_right_door');
          break;
        case 'KeyZ':
          e.preventDefault();
          onShiftAction('toggle_left_light');
          break;
        case 'KeyX':
          e.preventDefault();
          onShiftAction('toggle_right_light');
          break;
        case 'KeyV':
          e.preventDefault();
          onShiftAction('toggle_vent_seal');
          break;
        case 'KeyF':
          e.preventDefault();
          onShiftAction('toggle_fan');
          break;
        case 'KeyM':
          e.preventDefault();
          onToggleLocalMask();
          break;
        case 'KeyT':
          e.preventDefault();
          onToggleLocalTerminal();
          break;
        case 'KeyC':
        case 'Tab':
          e.preventDefault();
          onToggleLocalCctv();
          break;
        case 'Digit1':
        case 'Digit2':
        case 'Digit3':
        case 'Digit4':
        case 'Digit5':
        case 'Digit6': {
          const idx = Number.parseInt(e.code.replace('Digit', ''), 10) - 1;
          const ping = FNAF_RADIO_PINGS[idx];
          if (ping) {
            e.preventDefault();
            onShiftAction('send_radio_ping', ping.id);
          }
          break;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    gear.cctvOpen,
    gear.maskOn,
    gear.terminalOpen,
    isShiftRunning,
    onShiftAction,
    onToggleLocalCctv,
    onToggleLocalMask,
    onToggleLocalTerminal,
    shift,
  ]);

  if (!isOnForestMap && !isOnPizzeriaMap) return null;

  const activeCamMeta = FNAF_ROOMS[gear.selectedCam] ?? FNAF_ROOMS.show_stage;

  return (
    <>
      {/* Strip compacta de Áudio, Modo Suave & Fichas de Turno (sempre disponível na Floresta e Pizzaria) */}
      <div
        className="absolute top-12 left-3 z-20 flex items-center gap-1 p-1 quime-pixel-panel"
        role="toolbar"
        aria-label="Controles Fazbear de áudio e conforto"
      >
        <PixelBadge active={progress.tokens > 0}>
          <span>FICHAS</span>
          <span>{progress.tokens}</span>
        </PixelBadge>

        <PixelIconButton
          size="sm"
          label={progress.muted ? 'Ativar áudio da pizzaria' : 'Silenciar áudio da pizzaria'}
          active={!progress.muted}
          onClick={onToggleMute}
        >
          {progress.muted ? (
            <SvgIcon>
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <line x1="22" y1="9" x2="16" y2="15" />
              <line x1="16" y1="9" x2="22" y2="15" />
            </SvgIcon>
          ) : (
            <SvgIcon>
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M15.5 8.5a5 5 0 0 1 0 7" />
              <path d="M19 5a10 10 0 0 1 0 14" />
            </SvgIcon>
          )}
        </PixelIconButton>

        <PixelIconButton
          size="sm"
          amber={progress.gentleMode}
          label={
            progress.gentleMode
              ? 'Modo Suave ativo (sem flashes e sustos reduzidos)'
              : 'Ativar Modo Suave (reduz flashes e suaviza jumpscares)'
          }
          onClick={onToggleGentleMode}
        >
          <SvgIcon>
            <path d="M12 3l1.9 4.6L18.5 9l-4.6 1.4L12 15l-1.9-4.6L5.5 9l4.6-1.4L12 3z" />
          </SvgIcon>
        </PixelIconButton>

        {isOnPizzeriaMap && activeLobby && activeLobby.status === 'lobby' && !punchClockOpen && (
          <PixelIconButton
            size="sm"
            active
            label={`Abrir sala Co-op ${activeLobby.roomCode} (${activeLobby.memberUids.length}/4)`}
            onClick={() => onChangePunchTab('coop')}
          >
            <SvgIcon>
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            </SvgIcon>
          </PixelIconButton>
        )}
      </div>

      {/* ===================================================================== */}
      {/* HUD DE TURNO NOTURNO ATIVO (12:00 AM - 06:00 AM) NO PRÓPRIO MAPA       */}
      {/* ===================================================================== */}
      {isShiftRunning && shift && (
        <>
          {/* Painel superior de telemetria do turno (Hora, Bateria, Uso, Temp, Ruído e Alertas) */}
          <PixelPanel className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center gap-2 px-2.5 py-1.5 text-[10px] text-amber-50">
            <span
              className="px-2 py-0.5 quime-pixel-slot-active font-bold text-emerald-300 text-[11px]"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {shift.hourDisplay === 12 ? '12:00' : `0${shift.hourDisplay}:00`} AM
            </span>

            <PixelBadge>
              {shift.isCustomNight ? 'CUSTOM' : `NOITE ${shift.nightNumber}`}
            </PixelBadge>

            {shift.mode === 'coop' && (
              <PixelBadge active>CO-OP {shift.guardCount}P</PixelBadge>
            )}

            {/* Bateria + Barras de Consumo */}
            <div
              className="flex items-center gap-1 px-1.5 py-0.5 quime-pixel-slot"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              <span
                className={
                  shift.battery <= 20
                    ? 'text-rose-400 font-bold quime-pixel-blink'
                    : 'text-amber-100 font-bold'
                }
              >
                {Math.ceil(shift.battery)}%
              </span>
              <div className="flex items-center gap-0.5" aria-label={`Uso elétrico: ${shift.usageBars} de 5`}>
                {[1, 2, 3, 4, 5].map((bar) => (
                  <span
                    key={bar}
                    className={`w-1.5 h-2.5 ${
                      bar <= shift.usageBars
                        ? bar >= 4
                          ? 'bg-rose-500'
                          : bar === 3
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        : 'bg-stone-800'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Temperatura */}
            <span
              className={`px-1.5 py-0.5 quime-pixel-slot font-bold ${
                shift.temperatureF >= 102
                  ? 'text-rose-400 quime-pixel-blink'
                  : shift.temperatureF >= 88
                    ? 'text-amber-300'
                    : 'text-sky-300'
              }`}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {Math.round(shift.temperatureF)}°F
            </span>

            {/* Ruído */}
            <div className="hidden sm:flex items-center gap-1 px-1.5 py-0.5 quime-pixel-slot">
              <span className="text-[9px] text-amber-200/80">SOM</span>
              <div className="w-10 h-2 bg-[#090705] border border-[#3c2d21]">
                <div
                  className={`h-full ${
                    shift.noiseLevel > 65
                      ? 'bg-rose-500'
                      : shift.noiseLevel > 38
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.min(100, Math.round(shift.noiseLevel))}%` }}
                />
              </div>
            </div>

            {/* Alertas de Duto / Falha de Sistema / Music Box baixa */}
            {shift.musicBoxCharge <= 28 && shift.animatronics.puppet.aiLevel > 0 && (
              <span className="px-1.5 py-0.5 bg-rose-700 text-amber-50 font-bold quime-pixel-blink">
                BOX!
              </span>
            )}
            {shift.ventAlertActive && (
              <span className="px-1.5 py-0.5 bg-amber-600 text-[#090705] font-bold quime-pixel-blink">
                DUTO!
              </span>
            )}
            {(shift.faults.video || shift.faults.audio || shift.faults.ventilation) && (
              <span className="px-1.5 py-0.5 bg-rose-800 text-rose-100 font-bold quime-pixel-blink">
                ERR!
              </span>
            )}

            <PixelIconButton
              size="sm"
              danger
              label="Encerrar turno noturno e voltar ao modo exploração"
              onClick={onAbortOrFinishShift}
            >
              <SvgIcon>
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </SvgIcon>
            </PixelIconButton>
          </PixelPanel>

          {/* Barra de Pings Rápidos de Rádio (1..6) para comunicação tática no Escritório */}
          <div
            className="absolute top-14 right-3 z-20 flex flex-col gap-1 p-1 quime-pixel-panel-dark"
            role="toolbar"
            aria-label="Pings rápidos de rádio da guarda noturna"
          >
            {FNAF_RADIO_PINGS.map((ping, idx) => (
              <PixelIconButton
                key={ping.id}
                size="sm"
                tooltipSide="left"
                amber={shift.lastRadioPing?.id === ping.id}
                label={`Rádio [${ping.hotkey}]: ${ping.shortLabel}`}
                onClick={() => onShiftAction('send_radio_ping', ping.id as FnafRadioPingId)}
              >
                <span
                  className="text-[9px] font-bold"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  R{idx + 1}
                </span>
              </PixelIconButton>
            ))}
          </div>

          {/* ================================================================= */}
          {/* OVERLAY DO MONITOR CCTV AO VIVO (Filmando o próprio Canvas real!) */}
          {/* ================================================================= */}
          {gear.cctvOpen && shift.status === 'running' && (
            <>
              {/* Controles de Ação da Câmera Atual (Corda da Music Box / Audio Lure / Reboot Rápido) */}
              <PixelPanel
                dark
                className="absolute bottom-16 left-3 z-20 p-2 flex flex-col gap-1.5 w-[228px] text-[10px] text-amber-50"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-300 uppercase">
                    {activeCamMeta.camCode} · {activeCamMeta.name}
                  </span>
                  <PixelIconButton
                    size="sm"
                    label="Baixar Monitor CCTV [C]"
                    onClick={onToggleLocalCctv}
                  >
                    <SvgIcon>
                      <polyline points="6 9 12 15 18 9" />
                    </SvgIcon>
                  </PixelIconButton>
                </div>

                {/* Controle da Music Box na Prize Corner (CAM 11) */}
                {activeCamMeta.hasMusicBox && (
                  <div className="flex flex-col gap-1 p-1.5 quime-pixel-slot">
                    <div
                      className="flex items-center justify-between text-[9px]"
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      <span className="font-bold text-purple-300">MUSIC BOX</span>
                      <span>{Math.round(shift.musicBoxCharge)}%</span>
                    </div>
                    <div className="w-full h-2 bg-[#090705] border border-[#3c2d21]">
                      <div
                        className={`h-full ${
                          shift.musicBoxCharge < 25 ? 'bg-rose-500' : 'bg-purple-400'
                        }`}
                        style={{ width: `${Math.round(shift.musicBoxCharge)}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      aria-label="Segurar para dar corda na Caixa de Música"
                      onPointerDown={() => onShiftAction('set_winding_music_box', '1')}
                      onPointerUp={() => onShiftAction('set_winding_music_box', '0')}
                      onPointerLeave={() => onShiftAction('set_winding_music_box', '0')}
                      onPointerCancel={() => onShiftAction('set_winding_music_box', '0')}
                      className={`h-8 px-2 font-bold uppercase cursor-pointer select-none ${
                        shift.isWindingMusicBox
                          ? 'quime-pixel-btn quime-pixel-btn-active'
                          : 'quime-pixel-btn quime-pixel-btn-amber'
                      }`}
                    >
                      {shift.isWindingMusicBox ? 'DANDO CORDA...' : 'SEGURAR CORDA'}
                    </button>
                  </div>
                )}

                {/* Controle de Audio Lure nas salas/dutos adjacentes */}
                {activeCamMeta.canAudioLure && (
                  <button
                    type="button"
                    disabled={shift.faults.audio || shift.audioLureCooldownSec > 0}
                    aria-label="Disparar isca sonora nesta sala para atrair Springtrap"
                    onClick={() => onShiftAction('trigger_audio_lure', activeCamMeta.id)}
                    className="h-8 px-2 quime-pixel-btn font-bold uppercase cursor-pointer disabled:opacity-40"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {shift.faults.audio
                      ? 'ERR ÁUDIO'
                      : shift.audioLureCooldownSec > 0
                        ? `ISCA (${Math.ceil(shift.audioLureCooldownSec)}S)`
                        : 'TOCAR ÁUDIO'}
                  </button>
                )}

                {/* Reboot Rápido de Sistemas dentro do Monitor */}
                <div className="flex items-center gap-1 pt-0.5">
                  {(['video', 'audio', 'ventilation'] as const).map((sys: FnafSystemId) => {
                    const fault = shift.faults[sys];
                    const isRebooting = shift.rebootingSystem === sys;
                    const short = sys === 'video' ? 'VID' : sys === 'audio' ? 'AUD' : 'VENT';
                    return (
                      <button
                        key={sys}
                        type="button"
                        disabled={Boolean(shift.rebootingSystem)}
                        aria-label={`Reiniciar sistema de ${sys}`}
                        onClick={() => onShiftAction('start_reboot', sys)}
                        className={`flex-1 h-7 text-[9px] font-bold uppercase cursor-pointer disabled:opacity-50 ${
                          fault
                            ? 'quime-pixel-btn quime-pixel-btn-danger'
                            : isRebooting
                              ? 'quime-pixel-btn quime-pixel-btn-amber'
                              : 'quime-pixel-btn'
                        }`}
                      >
                        {isRebooting ? `${Math.round(shift.rebootProgress)}%` : short}
                      </button>
                    );
                  })}
                </div>
              </PixelPanel>

              {/* Minimapa Interativo das 13 Câmeras da Pizzaria (canto inferior direito) */}
              <PixelPanel
                dark
                className="absolute bottom-16 right-3 z-20 p-2 w-[232px] h-[186px] select-none"
                aria-label="Mapa de câmeras CCTV da pizzaria"
              >
                <div className="relative w-full h-full border border-emerald-500/35 bg-[#070b0a]/90">
                  {FNAF_CAMERA_LIST.map((cam) => {
                    const selected = gear.selectedCam === cam.id;
                    const lureHere = shift.audioLureRoom === cam.id;
                    return (
                      <button
                        key={cam.id}
                        type="button"
                        aria-label={`Selecionar ${cam.camCode}: ${cam.name}`}
                        onClick={() => onSelectLocalCamera(cam.id)}
                        style={{
                          left: `${cam.miniMapX}%`,
                          top: `${cam.miniMapY}%`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className={`absolute px-1 h-5 text-[8px] font-bold uppercase cursor-pointer ${
                          selected
                            ? 'quime-pixel-btn quime-pixel-btn-active'
                            : lureHere
                              ? 'quime-pixel-btn quime-pixel-btn-amber'
                              : 'quime-pixel-btn'
                        }`}
                      >
                        {cam.camCode.replace('CAM ', '')}
                      </button>
                    );
                  })}
                  <span
                    style={{ left: '50%', top: '92%', transform: 'translate(-50%, -50%)' }}
                    className="pointer-events-none absolute px-1 py-px bg-amber-400/20 border border-amber-400/50 text-[7px] font-bold text-amber-200"
                  >
                    VOCÊ
                  </span>
                </div>
              </PixelPanel>
            </>
          )}

          {/* ================================================================= */}
          {/* PAINEL DO TERMINAL DE TAREFAS & MANUTENÇÃO DO SIMULATOR           */}
          {/* ================================================================= */}
          {gear.terminalOpen && shift.status === 'running' && (
            <div
              className="absolute inset-0 z-25 flex items-center justify-center bg-black/55 p-3"
              role="dialog"
              aria-modal="true"
              aria-label="Terminal de Serviço Fazbear"
            >
              <PixelPanel className="w-full max-w-[360px] flex flex-col text-amber-50 overflow-hidden">
                <div className="h-10 px-3 border-b-2 border-[#090705] bg-[#0c1711] flex items-center justify-between">
                  <span className="text-[11px] font-bold text-emerald-300 uppercase">
                    TERMINAL DE SERVIÇO · +{shift.tokensEarnedInShift} FICHAS
                  </span>
                  <PixelIconButton
                    size="sm"
                    label="Fechar Terminal de Serviço [T]"
                    onClick={onToggleLocalTerminal}
                  >
                    <SvgIcon>
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </SvgIcon>
                  </PixelIconButton>
                </div>

                <div className="p-3 flex flex-col gap-2 text-[10px]">
                  {FNAF_TASK_LIST.map((task) => {
                    const running = shift.activeTask === task.id;
                    const prog = Math.round(shift.taskProgress[task.id] ?? 0);
                    return (
                      <div
                        key={task.id}
                        className="p-2 quime-pixel-panel-dark flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold uppercase text-amber-100">{task.name}</span>
                          <PixelBadge active={running}>+{task.rewardTokens}</PixelBadge>
                        </div>
                        <div className="w-full h-2 bg-[#090705] border border-[#3c2d21]">
                          <div
                            className="h-full bg-emerald-400"
                            style={{ width: `${prog}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <span
                            className="text-[9px] text-amber-200/75"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            RUÍDO +{task.noiseAdded} · {prog}%
                          </span>
                          <button
                            type="button"
                            aria-label={
                              running ? `Pausar ${task.name}` : `Executar ${task.name}`
                            }
                            onClick={() => onShiftAction('toggle_task', task.id as FnafTaskId)}
                            className={`px-2.5 h-7 text-[9px] font-bold uppercase cursor-pointer ${
                              running
                                ? 'quime-pixel-btn quime-pixel-btn-amber'
                                : 'quime-pixel-btn quime-pixel-btn-active'
                            }`}
                          >
                            {running ? 'PAUSAR' : 'EXECUTAR'}
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {/* Seção de Reboot de Sistemas */}
                  <div className="p-2 quime-pixel-panel-dark flex flex-col gap-1.5">
                    <span className="text-[9px] font-bold text-amber-200/80 uppercase">
                      REINICIALIZAÇÃO DE SISTEMAS
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['video', 'audio', 'ventilation'] as const).map((sys) => {
                        const fault = shift.faults[sys];
                        const rebooting = shift.rebootingSystem === sys;
                        const label =
                          sys === 'video' ? 'VÍDEO' : sys === 'audio' ? 'ÁUDIO' : 'VENT.';
                        return (
                          <button
                            key={sys}
                            type="button"
                            disabled={Boolean(shift.rebootingSystem)}
                            aria-label={`Reiniciar ${label}`}
                            onClick={() => onShiftAction('start_reboot', sys)}
                            className={`h-8 text-[9px] font-bold uppercase cursor-pointer disabled:opacity-45 ${
                              fault
                                ? 'quime-pixel-btn quime-pixel-btn-danger'
                                : rebooting
                                  ? 'quime-pixel-btn quime-pixel-btn-amber'
                                  : 'quime-pixel-btn'
                            }`}
                          >
                            {rebooting ? `${Math.round(shift.rebootProgress)}%` : label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </PixelPanel>
            </div>
          )}

          {/* ================================================================= */}
          {/* BARRA INFERIOR DE CONTROLES DO ESCRITÓRIO (Icon-Only + ARIA!)     */}
          {/* ================================================================= */}
          {shift.status === 'running' && (
            <div
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 p-1 quime-pixel-panel"
              role="toolbar"
              aria-label="Painel rápido do Escritório de Segurança"
            >
              {/* Porta Esquerda [Q] */}
              <PixelIconButton
                tooltipSide="top"
                danger={shift.leftDoorClosed}
                label={`Porta Esquerda [Q]: ${shift.leftDoorClosed ? 'Fechada' : 'Aberta'}`}
                onClick={() => onShiftAction('toggle_left_door')}
              >
                <SvgIcon>
                  <rect x="4" y="3" width="8" height="18" />
                  <line x1="10" y1="12" x2="10.01" y2="12" />
                </SvgIcon>
              </PixelIconButton>

              {/* Luz Esquerda [Z] */}
              <PixelIconButton
                tooltipSide="top"
                amber={shift.leftLightOn}
                label={`Luz do Corredor Esquerdo [Z]: ${shift.leftLightOn ? 'Acesa' : 'Apagada'}`}
                onClick={() => onShiftAction('toggle_left_light')}
              >
                <SvgIcon>
                  <path d="M9 18h6" />
                  <path d="M10 22h4" />
                  <path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
                </SvgIcon>
              </PixelIconButton>

              {/* Trava de Duto [V] */}
              <PixelIconButton
                tooltipSide="top"
                danger={shift.ventSealed}
                label={`Trava de Duto Central [V]: ${shift.ventSealed ? 'Selada' : 'Aberta'}`}
                onClick={() => onShiftAction('toggle_vent_seal')}
              >
                <SvgIcon>
                  <rect x="3" y="4" width="18" height="16" />
                  <line x1="3" y1="9" x2="21" y2="9" />
                  <line x1="3" y1="15" x2="21" y2="15" />
                </SvgIcon>
              </PixelIconButton>

              {/* Ventilador [F] */}
              <PixelIconButton
                tooltipSide="top"
                active={shift.fanOn}
                label={`Ventilador da Mesa [F]: ${shift.fanOn ? 'Ligado' : 'Desligado'}`}
                onClick={() => onShiftAction('toggle_fan')}
              >
                <SvgIcon>
                  <circle cx="12" cy="12" r="2.5" />
                  <path d="M12 9.5C12 6 15 4 17 6s-1 5-2.5 5.5" />
                  <path d="M14.5 12c3.5 0 5.5 3 3.5 5s-5-1-5.5-2.5" />
                  <path d="M12 14.5c0 3.5-3 5.5-5 3.5s1-5 2.5-5.5" />
                  <path d="M9.5 12C6 12 4 9 6 7s5 1 5.5 2.5" />
                </SvgIcon>
              </PixelIconButton>

              {/* Máscara do Freddy [M] */}
              <PixelIconButton
                tooltipSide="top"
                amber={gear.maskOn}
                label={`Máscara do Freddy [M]: ${gear.maskOn ? 'Vestida' : 'Tirada'}`}
                onClick={onToggleLocalMask}
              >
                <SvgIcon>
                  <path d="M4 10a8 8 0 0 1 16 0v4a6 6 0 0 1-16 0v-4z" />
                  <circle cx="9" cy="11" r="1.5" />
                  <circle cx="15" cy="11" r="1.5" />
                </SvgIcon>
              </PixelIconButton>

              {/* Terminal de Tarefas [T] */}
              <PixelIconButton
                tooltipSide="top"
                active={gear.terminalOpen || Boolean(shift.activeTask)}
                label="Terminal de Serviço e Reboot [T]"
                onClick={onToggleLocalTerminal}
              >
                <SvgIcon>
                  <rect x="3" y="4" width="18" height="14" />
                  <polyline points="7 9 10 11 7 13" />
                  <line x1="12" y1="13" x2="16" y2="13" />
                </SvgIcon>
              </PixelIconButton>

              {/* Monitor CCTV Ao Vivo [C] */}
              <PixelIconButton
                tooltipSide="top"
                active={gear.cctvOpen}
                label={`Monitor CCTV Ao Vivo [C]: ${gear.cctvOpen ? 'Aberto' : 'Fechado'}`}
                onClick={onToggleLocalCctv}
              >
                <SvgIcon>
                  <path d="M23 7l-7 5 7 5V7z" />
                  <rect x="1" y="5" width="15" height="14" />
                </SvgIcon>
              </PixelIconButton>

              {/* Luz Direita [X] */}
              <PixelIconButton
                tooltipSide="top"
                amber={shift.rightLightOn}
                label={`Luz do Corredor Direito [X]: ${shift.rightLightOn ? 'Acesa' : 'Apagada'}`}
                onClick={() => onShiftAction('toggle_right_light')}
              >
                <SvgIcon>
                  <path d="M9 18h6" />
                  <path d="M10 22h4" />
                  <path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
                </SvgIcon>
              </PixelIconButton>

              {/* Porta Direita [R] */}
              <PixelIconButton
                tooltipSide="top"
                danger={shift.rightDoorClosed}
                label={`Porta Direita [R]: ${shift.rightDoorClosed ? 'Fechada' : 'Aberta'}`}
                onClick={() => onShiftAction('toggle_right_door')}
              >
                <SvgIcon>
                  <rect x="12" y="3" width="8" height="18" />
                  <line x1="14" y1="12" x2="14.01" y2="12" />
                </SvgIcon>
              </PixelIconButton>
            </div>
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* MODAL DE FIM DE TURNO (06:00 AM VITÓRIA OU FIM DE JOGO JUMPSCARE)     */}
      {/* ===================================================================== */}
      {isShiftEnded && shift && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-3"
          role="dialog"
          aria-modal="true"
          aria-label={shift.status === 'victory' ? '06:00 AM Turno Concluído' : 'Fim de Turno'}
        >
          <PixelPanel className="w-full max-w-[340px] p-4 flex flex-col items-center gap-3 text-center text-amber-50">
            {shift.status === 'victory' ? (
              <>
                <span className="quime-pixel-arcade-title text-[22px] font-bold text-emerald-300">
                  06:00 AM
                </span>
                <span className="text-[11px] font-bold uppercase text-amber-200">
                  TURNO CONCLUÍDO COM SUCESSO!
                </span>
                <div
                  className="w-full p-2.5 quime-pixel-panel-dark flex flex-col gap-1 text-[10px]"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  <div className="flex justify-between">
                    <span>TAREFAS EXTRAS</span>
                    <span className="font-bold text-emerald-300">{shift.completedTasksCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>BATERIA RESTANTE</span>
                    <span className="font-bold">{Math.ceil(shift.battery)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span>FICHAS GANHAS</span>
                    <span className="font-bold text-amber-300">+{lastVictoryTokens}</span>
                  </div>
                </div>
              </>
            ) : (
              <>
                <span className="quime-pixel-arcade-title text-[16px] font-bold text-rose-400">
                  FIM DE TURNO
                </span>
                {shift.jumpscareBy && (
                  <div className="flex items-center gap-2 px-3 py-1.5 quime-pixel-panel-dark">
                    <img
                      src={getAnimatronicPortraitDataUrl(shift.jumpscareBy)}
                      alt={FNAF_ANIMATRONICS[shift.jumpscareBy].name}
                      className="w-8 h-8"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    <div className="text-left">
                      <div className="text-[10px] font-bold uppercase text-rose-300">
                        {FNAF_ANIMATRONICS[shift.jumpscareBy].name}
                      </div>
                      <div className="text-[9px] text-amber-200/80">
                        {FNAF_ANIMATRONICS[shift.jumpscareBy].countermeasureHint}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="w-full flex gap-2">
              {shift.mode === 'solo' && (
                <button
                  type="button"
                  onClick={onReplayShift}
                  className="flex-1 h-8 quime-pixel-btn quime-pixel-btn-active text-[10px] font-bold uppercase cursor-pointer"
                >
                  JOGAR DE NOVO
                </button>
              )}
              <button
                type="button"
                onClick={onAbortOrFinishShift}
                className="flex-1 h-8 quime-pixel-btn text-[10px] font-bold uppercase cursor-pointer"
              >
                VOLTAR AO MAPA
              </button>
            </div>
          </PixelPanel>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL DO RELÓGIO DE PONTO (CAMPANHA 1-6, CUSTOM 0-20 & CO-OP)         */}
      {/* ===================================================================== */}
      {isOnPizzeriaMap && !isShiftRunning && punchClockOpen && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Relógio de Ponto — Iniciar Turno Noturno"
        >
          <PixelPanel className="w-full max-w-[430px] max-h-[88vh] flex flex-col overflow-hidden text-amber-50">
            <div className="h-10 px-3 border-b-2 border-[#090705] bg-[#120d0a] flex items-center justify-between shrink-0">
              <span className="text-[11px] font-bold uppercase text-amber-300">
                RELÓGIO DE PONTO · FAZBEAR SHIFT
              </span>
              <PixelIconButton
                size="sm"
                tooltipSide="left"
                label="Fechar Relógio de Ponto"
                onClick={onClosePunchClock}
              >
                <SvgIcon>
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </SvgIcon>
              </PixelIconButton>
            </div>

            {/* Abas principais (1-2 palavras permitidas por minimal-icon-ui) */}
            <div className="grid grid-cols-3 gap-1 p-2 bg-[#16100c] border-b-2 border-[#090705] shrink-0">
              <button
                type="button"
                onClick={() => onChangePunchTab('campaign')}
                className={`h-8 text-[10px] font-bold uppercase cursor-pointer ${
                  punchTab === 'campaign'
                    ? 'quime-pixel-btn quime-pixel-btn-active'
                    : 'quime-pixel-btn'
                }`}
              >
                NOITES 1–6
              </button>
              <button
                type="button"
                onClick={() => onChangePunchTab('custom')}
                className={`h-8 text-[10px] font-bold uppercase cursor-pointer ${
                  punchTab === 'custom'
                    ? 'quime-pixel-btn quime-pixel-btn-active'
                    : 'quime-pixel-btn'
                }`}
              >
                CUSTOM 0–20
              </button>
              <button
                type="button"
                onClick={() => onChangePunchTab('coop')}
                className={`h-8 text-[10px] font-bold uppercase cursor-pointer ${
                  punchTab === 'coop'
                    ? 'quime-pixel-btn quime-pixel-btn-active'
                    : 'quime-pixel-btn'
                }`}
              >
                CO-OP ({openLobbies.length})
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-2.5 text-[10px]">
              {punchTab === 'campaign' && (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FNAF_CAMPAIGN_NIGHTS.map((spec) => {
                      const unlocked = spec.night <= progress.unlockedNight;
                      const chosen = selectedNight === spec.night;
                      return (
                        <button
                          key={spec.night}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => onSelectNight(spec.night)}
                          className={`p-2 text-left flex flex-col gap-0.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                            chosen
                              ? 'quime-pixel-btn quime-pixel-btn-active'
                              : 'quime-pixel-btn'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-bold uppercase">NOITE {spec.night}</span>
                            <span
                              className="text-[9px] text-amber-300"
                              style={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              +{spec.rewardTokens}
                            </span>
                          </div>
                          <span className="text-[9px] opacity-80 truncate">
                            {unlocked ? spec.title.replace(`Noite ${spec.night} — `, '') : 'BLOQUEADA'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onStartSoloShift('campaign')}
                      className="flex-1 h-9 quime-pixel-btn quime-pixel-btn-active font-bold uppercase cursor-pointer"
                    >
                      INICIAR SOLO
                    </button>
                    <button
                      type="button"
                      disabled={!isOnlineReady}
                      onClick={() => onCreateCoopLobby('campaign')}
                      className="flex-1 h-9 quime-pixel-btn quime-pixel-btn-amber font-bold uppercase cursor-pointer disabled:opacity-35"
                    >
                      CRIAR CO-OP
                    </button>
                  </div>
                </>
              )}

              {punchTab === 'custom' && (
                <>
                  {/* Presets Rápidos */}
                  <div className="flex flex-wrap gap-1">
                    {FNAF_CUSTOM_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onApplyPreset(preset.aiLevels)}
                        className="px-2 h-6 quime-pixel-btn text-[9px] font-bold uppercase cursor-pointer"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>

                  {/* Grade dos 7 Animatrônicos 0..20 */}
                  <div className="grid grid-cols-2 gap-1.5">
                    {FNAF_ANIMATRONIC_ORDER.map((id) => {
                      const meta = FNAF_ANIMATRONICS[id];
                      const lv = customAiLevels[id] ?? 0;
                      return (
                        <div
                          key={id}
                          className="p-1.5 quime-pixel-panel-dark flex items-center justify-between gap-1.5"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <img
                              src={getAnimatronicPortraitDataUrl(id)}
                              alt={meta.name}
                              className="w-7 h-7 shrink-0 border border-[#090705]"
                              style={{ imageRendering: 'pixelated' }}
                            />
                            <span className="text-[9px] font-bold uppercase truncate">
                              {meta.shortName}
                            </span>
                          </div>
                          <div
                            className="flex items-center gap-1 shrink-0"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            <PixelIconButton
                              size="sm"
                              label={`Reduzir IA de ${meta.name}`}
                              onClick={() => onChangeCustomAi(id, Math.max(0, lv - 1))}
                            >
                              <span>-</span>
                            </PixelIconButton>
                            <span className="w-5 text-center font-bold text-amber-300">{lv}</span>
                            <PixelIconButton
                              size="sm"
                              label={`Aumentar IA de ${meta.name}`}
                              onClick={() => onChangeCustomAi(id, Math.min(20, lv + 1))}
                            >
                              <span>+</span>
                            </PixelIconButton>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onStartSoloShift('custom')}
                      className="flex-1 h-9 quime-pixel-btn quime-pixel-btn-active font-bold uppercase cursor-pointer"
                    >
                      SOLO CUSTOM
                    </button>
                    <button
                      type="button"
                      disabled={!isOnlineReady}
                      onClick={() => onCreateCoopLobby('custom')}
                      className="flex-1 h-9 quime-pixel-btn quime-pixel-btn-amber font-bold uppercase cursor-pointer disabled:opacity-35"
                    >
                      CO-OP CUSTOM
                    </button>
                  </div>
                </>
              )}

              {punchTab === 'coop' && (
                <>
                  {!isOnlineReady ? (
                    <div className="p-3 quime-pixel-panel-dark text-amber-200/85">
                      CONECTE SUA CONTA VERIFICADA PARA CRIAR OU ENTRAR EM TURNOS CO-OP (2–4 GUARDAS).
                    </div>
                  ) : activeLobby ? (
                    <div className="p-2.5 quime-pixel-panel-dark flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-300 uppercase">
                          SALA #{activeLobby.roomCode} ·{' '}
                          {activeLobby.isCustomNight
                            ? 'CUSTOM NIGHT'
                            : `NOITE ${activeLobby.nightNumber}`}
                        </span>
                        <PixelBadge active>{activeLobby.memberUids.length}/4</PixelBadge>
                      </div>

                      <div className="flex flex-col gap-1">
                        {activeLobby.members.map((m) => (
                          <div
                            key={m.uid}
                            className="px-2 py-1 quime-pixel-slot flex items-center justify-between"
                          >
                            <span className="font-bold">{m.name}</span>
                            <span className="text-[9px] text-emerald-300 uppercase">
                              {m.uid === activeLobby.hostUid ? 'CHEFE' : 'PRONTO'}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex gap-2 pt-1">
                        {activeLobby.hostUid === currentUid && (
                          <button
                            type="button"
                            onClick={onHostLaunchCoopShift}
                            className="flex-1 h-9 quime-pixel-btn quime-pixel-btn-active font-bold uppercase cursor-pointer"
                          >
                            INICIAR TURNO ({activeLobby.memberUids.length}P)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onLeaveCoopLobby}
                          className="px-3 h-9 quime-pixel-btn quime-pixel-btn-danger font-bold uppercase cursor-pointer"
                        >
                          SAIR
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {openLobbies.filter((l) => l.status === 'lobby').length === 0 ? (
                        <div className="p-3 quime-pixel-panel-dark text-amber-200/75">
                          NENHUM TURNO CO-OP ABERTO AGORA. CRIE UM NA ABA NOITES 1–6 OU CUSTOM!
                        </div>
                      ) : (
                        openLobbies
                          .filter((l) => l.status === 'lobby')
                          .map((lobby) => (
                            <div
                              key={lobby.shiftId}
                              className="p-2 quime-pixel-panel-dark flex items-center justify-between gap-2"
                            >
                              <div>
                                <div className="font-bold uppercase text-amber-100">
                                  #{lobby.roomCode} · {lobby.hostName}
                                </div>
                                <div className="text-[9px] text-amber-200/75">
                                  {lobby.isCustomNight
                                    ? 'CUSTOM NIGHT'
                                    : `NOITE ${lobby.nightNumber}`}{' '}
                                  · {lobby.memberUids.length}/4 GUARDAS
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={lobby.memberUids.length >= 4}
                                onClick={() => onJoinCoopLobby(lobby)}
                                className="px-3 h-8 quime-pixel-btn quime-pixel-btn-active font-bold uppercase cursor-pointer disabled:opacity-40"
                              >
                                ENTRAR
                              </button>
                            </div>
                          ))
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </PixelPanel>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL DO TERMINAL DE UPGRADES DO SIMULATOR (MODO EXPLORAÇÃO)          */}
      {/* ===================================================================== */}
      {isOnPizzeriaMap && !isShiftRunning && upgradesModalOpen && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Terminal de Upgrades Fazbear"
        >
          <PixelPanel className="w-full max-w-[400px] max-h-[86vh] flex flex-col overflow-hidden text-amber-50">
            <div className="h-10 px-3 border-b-2 border-[#090705] bg-[#120d0a] flex items-center justify-between shrink-0">
              <span className="text-[11px] font-bold uppercase text-emerald-300">
                UPGRADES DO ESCRITÓRIO · {progress.tokens} FICHAS
              </span>
              <PixelIconButton
                size="sm"
                tooltipSide="left"
                label="Fechar Terminal de Upgrades"
                onClick={onCloseUpgradesModal}
              >
                <SvgIcon>
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </SvgIcon>
              </PixelIconButton>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-2 text-[10px]">
              {FNAF_UPGRADE_LIST.map((up) => {
                const lv = progress.upgrades[up.id] ?? 0;
                const maxed = lv >= up.maxLevel;
                const cost = maxed ? 0 : up.costs[lv];
                const canAfford = !maxed && progress.tokens >= cost;
                return (
                  <div
                    key={up.id}
                    className="p-2 quime-pixel-panel-dark flex items-center justify-between gap-2"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold uppercase text-amber-100">{up.name}</span>
                        <div className="flex gap-0.5">
                          {[1, 2, 3].map((step) => (
                            <span
                              key={step}
                              className={`w-2 h-2 ${
                                step <= lv ? 'bg-emerald-400' : 'bg-stone-700'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <span className="text-[9px] text-amber-200/75">{up.effectLabel}</span>
                    </div>

                    <button
                      type="button"
                      disabled={maxed || !canAfford}
                      aria-label={
                        maxed
                          ? `${up.name} no nível máximo`
                          : `Comprar ${up.name} por ${cost} fichas`
                      }
                      onClick={() => onBuyUpgrade(up.id)}
                      className={`px-2.5 h-8 shrink-0 text-[9px] font-bold uppercase cursor-pointer disabled:opacity-40 ${
                        maxed
                          ? 'quime-pixel-btn'
                          : 'quime-pixel-btn quime-pixel-btn-active'
                      }`}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {maxed ? 'MÁX' : `${cost} F`}
                    </button>
                  </div>
                );
              })}
            </div>
          </PixelPanel>
        </div>
      )}
    </>
  );
}
