import { Eye, Globe, Monitor, UserPlus } from 'lucide-react';
import { PixelBadge, PixelIconButton } from '../components/PixelUi';
import { useMinigameStationContext } from './useMinigameStationSession';

export function MinigameStationBar() {
  const {
    maxSeats,
    isOnlineCapable,
    onlineActive,
    setOnlineActive,
    myUid,
    mySeatIndex,
    isHost,
    isSpectator,
    p2pConnectedCount,
    station,
    seats,
    takeFreeSeat,
  } = useMinigameStationContext();

  const seatedCount = seats.length;
  const hasFreeSeat = seatedCount < maxSeats;
  const someoneWaitingOnStation = !onlineActive && seatedCount > 0;

  return (
    <div
      className="px-3 py-1.5 border-b-2 border-[#090705] bg-[#16100c] flex flex-wrap items-center justify-between gap-2 shrink-0"
      role="region"
      aria-label="Mesa multiplayer da estação física"
      data-testid="minigame-station-bar"
    >
      {/* Left: Local vs Physical Station Online Mode Switch */}
      <div className="flex items-center gap-1" role="group" aria-label="Conexão da estação">
        <PixelIconButton
          size="sm"
          active={!onlineActive}
          label="Modo Local (Solo / IA / 2P no mesmo dispositivo)"
          onClick={() => setOnlineActive(false)}
          data-testid="minigame-mode-local"
        >
          <Monitor className="w-[15px] h-[15px] pointer-events-none" strokeWidth={1.75} />
        </PixelIconButton>

        <PixelIconButton
          size="sm"
          active={onlineActive}
          amber={someoneWaitingOnStation}
          disabled={!isOnlineCapable}
          label={
            !isOnlineCapable
              ? 'Entre na conta verificada para jogar online nesta estação'
              : onlineActive
                ? `Mesa Online ativa (${seatedCount}/${maxSeats})`
                : someoneWaitingOnStation
                  ? `Entrar na Mesa Online desta estação (${seatedCount}/${maxSeats} na mesa)`
                  : `Abrir Mesa Online nesta estação (até ${maxSeats} jogadores)`
          }
          onClick={() => setOnlineActive(!onlineActive)}
          data-testid="minigame-mode-online"
        >
          <Globe className="w-[15px] h-[15px] pointer-events-none" strokeWidth={1.75} />
        </PixelIconButton>

        <PixelBadge active={onlineActive || someoneWaitingOnStation}>
          <span>{onlineActive ? 'ONLINE' : someoneWaitingOnStation ? 'MESA ABERTA' : 'LOCAL'}</span>
          {(onlineActive || someoneWaitingOnStation) && (
            <span>
              {seatedCount}/{maxSeats}
            </span>
          )}
        </PixelBadge>

        {onlineActive && p2pConnectedCount > 0 && (
          <PixelBadge active>P2P</PixelBadge>
        )}
      </div>

      {/* Right: Seated Players + Spectator / Take Seat Controls */}
      {(onlineActive || seatedCount > 0) && (
        <div className="flex items-center gap-1 flex-wrap">
          {seats.map((member) => {
            const isMe = member.uid === myUid;
            const isSeatHost = station?.hostUid === member.uid;
            return (
              <span
                key={member.uid}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold border ${
                  isMe
                    ? 'bg-[#261c15] border-amber-300 text-amber-100'
                    : 'bg-[#120d0a] border-[#3c2d21] text-amber-100/85'
                }`}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                <span
                  className="w-2 h-2 border border-[#090705] shrink-0"
                  style={{ backgroundColor: member.color }}
                  aria-hidden="true"
                />
                <span className="max-w-[76px] truncate">
                  P{member.seatIndex + 1} {member.name}
                </span>
                {isSeatHost && (
                  <span className="text-[8px] text-amber-300">★</span>
                )}
              </span>
            );
          })}

          {onlineActive && isSpectator && (
            <PixelBadge>
              <Eye className="w-3 h-3 pointer-events-none" strokeWidth={1.75} />
              <span>ESPECTADOR</span>
            </PixelBadge>
          )}

          {onlineActive && mySeatIndex < 0 && hasFreeSeat && (
            <PixelIconButton
              size="sm"
              amber
              label="Ocupar assento livre na mesa"
              tooltipSide="left"
              onClick={() => void takeFreeSeat()}
            >
              <UserPlus className="w-[15px] h-[15px] pointer-events-none" strokeWidth={1.75} />
            </PixelIconButton>
          )}

          {onlineActive && isHost && seatedCount < 2 && (
            <span className="text-[9px] font-bold uppercase text-amber-200/75">
              AGUARDANDO P2
            </span>
          )}
        </div>
      )}
    </div>
  );
}
