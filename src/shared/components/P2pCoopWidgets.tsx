import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Download, Headphones, Radio, Send, Upload, Users, X } from 'lucide-react';
import {
  createP2pRoomCode,
  P2pFileReceiver,
  P2pSessionRoom,
  sendFileOverP2p,
  type P2pPeerInfo,
  type ReceivedP2pFile,
  type RemoteCursorState,
} from '../../services/p2pSessionService';
import { useGlobalAudio } from '../../core/contexts/GlobalAudioContext';
import { AccessibleTooltip } from '../ui';

const CURSOR_COLORS = ['#38bdf8', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#fb7185'];

function pickColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return CURSOR_COLORS[Math.abs(hash) % CURSOR_COLORS.length];
}

/**
 * Collaborative P2P Cursors overlay & compact room bar for MoodBoard.
 */
export function CollaborativeCursorsOverlay({
  boardId,
  displayName,
  containerRef,
  showBar = true,
}: {
  boardId: string;
  displayName: string;
  containerRef: React.RefObject<HTMLElement | null>;
  showBar?: boolean;
}) {
  const [roomCode, setRoomCode] = useState('');
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [peers, setPeers] = useState<P2pPeerInfo[]>([]);
  const [cursors, setCursors] = useState<Record<string, RemoteCursorState>>({});
  const roomRef = useRef<P2pSessionRoom | null>(null);
  const myColor = useRef(pickColor(displayName || boardId));
  const lastSentRef = useRef(0);

  const disconnect = useCallback(() => {
    roomRef.current?.close();
    roomRef.current = null;
    setActiveCode(null);
    setPeers([]);
    setCursors({});
  }, []);

  const connect = useCallback(
    async (code: string, isHost: boolean) => {
      disconnect();
      const trimmed = code.trim().toUpperCase();
      if (!trimmed) return;
      const room = new P2pSessionRoom({
        roomId: trimmed,
        kind: 'coop',
        isHost,
        displayName: displayName || 'Criador',
      });
      room.onPeersChange(setPeers);
      room.onPacket((pkt) => {
        if (pkt.type === 'cursor_move' && pkt.boardId === boardId) {
          setCursors((prev) => ({
            ...prev,
            [pkt.peerId]: {
              peerId: pkt.peerId,
              name: pkt.name,
              color: pkt.color,
              boardId: pkt.boardId,
              x: pkt.x,
              y: pkt.y,
              updatedAt: Date.now(),
            },
          }));
        }
      });
      await room.start();
      roomRef.current = room;
      setActiveCode(trimmed);
      setRoomCode(trimmed);
    },
    [boardId, disconnect, displayName]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !activeCode) return;
    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastSentRef.current < 40) return;
      lastSentRef.current = now;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      roomRef.current?.send({
        type: 'cursor_move',
        peerId: roomRef.current.peerId,
        name: displayName || 'Criador',
        color: myColor.current,
        boardId,
        x,
        y,
      });
    };
    el.addEventListener('pointermove', onMove);
    return () => el.removeEventListener('pointermove', onMove);
  }, [activeCode, boardId, containerRef, displayName]);

  useEffect(() => () => disconnect(), [disconnect]);

  return (
    <>
      {/* Compact P2P Co-op Pop-up (anchored top-right right below the Co-op button) */}
      {showBar && (
      <div className="absolute top-[3.25rem] right-3 sm:right-4 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/95 backdrop-blur-md shadow-lg text-[11px] max-w-[calc(100vw-1.5rem)]">
        <Users className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
        {activeCode ? (
          <>
            <span className="font-mono font-bold text-emerald-400">{activeCode}</span>
            <span className="text-[10px] text-[var(--cg-ink-muted)]">({peers.length} P2P)</span>
            <AccessibleTooltip content="Sair da sala P2P de cursores" side="bottom">
              <button
                type="button"
                onClick={disconnect}
                aria-label="Desconectar cursores P2P"
                className="p-0.5 rounded hover:bg-white/10 text-[var(--cg-ink-muted)] hover:text-rose-400"
              >
                <X className="w-3 h-3" />
              </button>
            </AccessibleTooltip>
          </>
        ) : (
          <>
            <input
              type="text"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              placeholder="COOP-..."
              aria-label="Código da sala P2P"
              className="w-20 px-1.5 py-0.5 rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[10px] font-mono"
            />
            <button
              type="button"
              onClick={() => void connect(roomCode || createP2pRoomCode('coop'), !roomCode.trim())}
              className="px-2 py-0.5 rounded bg-[var(--cg-accent)] text-white font-semibold text-[10px]"
            >
              {roomCode.trim() ? 'Entrar' : 'Co-op'}
            </button>
          </>
        )}
      </div>
      )}

      {/* Remote Cursors Layer */}
      <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
        {Object.values(cursors).map((c) => (
          <div
            key={c.peerId}
            style={{ left: `${c.x}%`, top: `${c.y}%` }}
            className="absolute -translate-x-1 -translate-y-1 transition-all duration-75"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill={c.color}>
              <path d="M1 1 L14 6 L8 8 L6 14 Z" stroke="#090b10" strokeWidth="1.2" />
            </svg>
            <span
              style={{ backgroundColor: c.color }}
              className="ml-3 -mt-1 inline-block px-1.5 py-0.5 rounded-full text-[9px] font-bold text-slate-950 shadow"
            >
              {c.name}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * Listen Party ("Ouvir Juntos") P2P controller for the Vitrola.
 */
export function ListenPartyBar({ displayName }: { displayName: string }) {
  const audio = useGlobalAudio();
  const [open, setOpen] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [peers, setPeers] = useState<P2pPeerInfo[]>([]);
  const roomRef = useRef<P2pSessionRoom | null>(null);
  const suppressBroadcastRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const audioRef = useRef(audio);
  audioRef.current = audio;

  const leave = useCallback(() => {
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
    roomRef.current?.close();
    roomRef.current = null;
    setActiveCode(null);
    setPeers([]);
  }, []);

  const join = useCallback(
    async (code: string, isHost: boolean) => {
      leave();
      const trimmed = code.trim().toUpperCase();
      if (!trimmed) return;
      const room = new P2pSessionRoom({
        roomId: trimmed,
        kind: 'listen',
        isHost,
        displayName: displayName || 'Ouvinte',
      });
      room.onPeersChange(setPeers);
      room.onPacket((pkt) => {
        if (pkt.type !== 'listen_party_sync') return;
        const liveAudio = audioRef.current;
        suppressBroadcastRef.current = true;
        if (pkt.albumId && typeof pkt.trackIndex === 'number' && pkt.action === 'track') {
          void liveAudio.playTrack(pkt.albumId, pkt.trackIndex);
        } else if (pkt.action === 'seek') {
          liveAudio.seek(pkt.positionSec);
        } else if (pkt.action === 'play' && !liveAudio.isPlaying) {
          void liveAudio.togglePlayPause();
        } else if (pkt.action === 'pause' && liveAudio.isPlaying) {
          void liveAudio.togglePlayPause();
        }
        if (suppressTimerRef.current !== null) {
          window.clearTimeout(suppressTimerRef.current);
        }
        suppressTimerRef.current = window.setTimeout(() => {
          suppressBroadcastRef.current = false;
          suppressTimerRef.current = null;
        }, 250);
      });
      await room.start();
      roomRef.current = room;
      setActiveCode(trimmed);
      setCodeInput(trimmed);
    },
    [displayName, leave]
  );

  // Broadcast play/pause/track changes while in a Listen Party
  useEffect(() => {
    if (!activeCode || suppressBroadcastRef.current || !roomRef.current) return;
    roomRef.current.send({
      type: 'listen_party_sync',
      action: audio.isPlaying ? 'play' : 'pause',
      albumId: audio.activeVinylId || undefined,
      trackIndex: audio.currentTrackIndex,
      trackTitle: audio.currentTrack?.title,
      positionSec: audio.currentTimeSec,
      isPlaying: audio.isPlaying,
      sentAt: Date.now(),
    });
  }, [activeCode, audio.isPlaying, audio.activeVinylId, audio.currentTrackIndex]);

  useEffect(() => () => leave(), [leave]);

  return (
    <div className="relative inline-flex items-center gap-1.5 shrink-0">
      <AccessibleTooltip
        content="Sincronize a Vitrola em tempo real com amigos via P2P para ouvir os mesmos vinis juntos"
        side="bottom"
      >
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Abrir ou fechar Listen Party Ouvir Juntos"
          className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border whitespace-nowrap shrink-0 transition cursor-pointer ${
            activeCode
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
          }`}
        >
          <Headphones className="w-3.5 h-3.5 shrink-0" />
          <span className={activeCode ? 'inline' : 'hidden sm:inline'}>
            {activeCode ? `Ouvindo (${peers.length})` : 'Ouvir Juntos'}
          </span>
        </button>
      </AccessibleTooltip>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 z-40 sm:static sm:mt-0 flex items-center gap-1 bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-xl px-2 py-1 shadow-lg sm:shadow-none">
          {activeCode ? (
            <>
              <span className="font-mono text-[10px] text-emerald-400">{activeCode}</span>
              <AccessibleTooltip content="Desconectar desta sessão de escuta compartilhada" side="bottom">
                <button
                  type="button"
                  onClick={leave}
                  aria-label="Sair da sala Ouvir Juntos"
                  className="text-[10px] text-rose-400 hover:underline ml-1 whitespace-nowrap"
                >
                  Sair
                </button>
              </AccessibleTooltip>
            </>
          ) : (
            <>
              <AccessibleTooltip content="Cole o código de uma sala existente ou deixe vazio para gerar um código novo" side="bottom">
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="LISTEN-..."
                  aria-label="Código da sala Ouvir Juntos"
                  className="w-24 px-1.5 py-0.5 rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[10px] font-mono"
                />
              </AccessibleTooltip>
              <AccessibleTooltip
                content={codeInput.trim() ? 'Entrar na sala usando o código digitado' : 'Criar nova sala P2P e gerar código de convite'}
                side="bottom"
              >
                <button
                  type="button"
                  onClick={() =>
                    void join(codeInput || createP2pRoomCode('listen'), !codeInput.trim())
                  }
                  aria-label={codeInput.trim() ? 'Entrar na sala Ouvir Juntos' : 'Criar sala Ouvir Juntos'}
                  className="px-2 py-0.5 rounded bg-[var(--cg-accent)] text-white text-[10px] font-semibold whitespace-nowrap"
                >
                  {codeInput.trim() ? 'Entrar' : 'Criar'}
                </button>
              </AccessibleTooltip>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Direct P2P File Transfer panel for Global Chat (zero Firestore binary storage).
 */
export function P2pFileTransferBar({
  displayName,
  onNotify,
}: {
  displayName: string;
  onNotify?: (msg: string) => void;
}) {
  const [roomCode, setRoomCode] = useState('');
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [peers, setPeers] = useState<P2pPeerInfo[]>([]);
  const [progress, setProgress] = useState<{ label: string; pct: number } | null>(null);
  const [receivedFiles, setReceivedFiles] = useState<ReceivedP2pFile[]>([]);
  const roomRef = useRef<P2pSessionRoom | null>(null);
  const receiverRef = useRef(new P2pFileReceiver());

  const disconnect = useCallback(() => {
    roomRef.current?.close();
    roomRef.current = null;
    setActiveCode(null);
    setPeers([]);
  }, []);

  const connect = useCallback(
    async (code: string, isHost: boolean) => {
      disconnect();
      const trimmed = code.trim().toUpperCase();
      if (!trimmed) return;
      const room = new P2pSessionRoom({
        roomId: trimmed,
        kind: 'transfer',
        isHost,
        displayName: displayName || 'Usuário',
      });
      room.onPeersChange(setPeers);
      room.onPacket((pkt) => {
        const res = receiverRef.current.handlePacket(pkt);
        if (res.progress) {
          setProgress({ label: `Recebendo ${res.progress.fileName}`, pct: res.progress.pct });
        }
        if (res.completed) {
          setProgress(null);
          setReceivedFiles((prev) => [res.completed!, ...prev].slice(0, 8));
          onNotify?.(`Arquivo P2P recebido: ${res.completed.fileName}`);
        }
      });
      await room.start();
      roomRef.current = room;
      setActiveCode(trimmed);
      setRoomCode(trimmed);
    },
    [disconnect, displayName, onNotify]
  );

  const handleSendFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0 || !roomRef.current) return;
      for (const file of Array.from(files)) {
        setProgress({ label: `Enviando ${file.name}`, pct: 0 });
        await sendFileOverP2p(roomRef.current, file, file.name, displayName || 'Usuário', (pct) => {
          setProgress({ label: `Enviando ${file.name}`, pct });
        });
        onNotify?.(`Enviado via P2P: ${file.name}`);
      }
      setProgress(null);
    },
    [displayName, onNotify]
  );

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      void handleSendFiles(e.dataTransfer.files);
    },
    [handleSendFiles]
  );

  useEffect(() => () => disconnect(), [disconnect]);

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      className="px-3 py-2 border-b border-[var(--cg-border)] bg-[var(--cg-surface)]/80 space-y-1.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 font-semibold text-[var(--cg-ink)]">
          <Radio className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
          <span>Transferência Direta P2P</span>
          {activeCode && (
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
              {activeCode} · {peers.length} peer(s)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {activeCode ? (
            <>
              <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--cg-accent)] text-white font-semibold cursor-pointer text-[10px]">
                <Upload className="w-3 h-3" /> Enviar Ativo
                <input
                  type="file"
                  accept=".png,.wav,.json,.odira-story.json,.md,.html"
                  className="hidden"
                  onChange={(e) => void handleSendFiles(e.target.files)}
                />
              </label>
              <button
                type="button"
                onClick={disconnect}
                className="px-2 py-0.5 rounded border border-[var(--cg-border)] text-[10px] text-[var(--cg-ink-muted)] hover:text-rose-400"
              >
                Encerrar
              </button>
            </>
          ) : (
            <>
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                placeholder="P2P-..."
                className="w-24 px-2 py-0.5 rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[10px] font-mono"
              />
              <button
                type="button"
                onClick={() => void connect(roomCode || createP2pRoomCode('p2p'), !roomCode.trim())}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--cg-accent)] text-white text-[10px] font-semibold"
              >
                <Send className="w-3 h-3" /> {roomCode.trim() ? 'Conectar' : 'Abrir Canal P2P'}
              </button>
            </>
          )}
        </div>
      </div>

      {progress && (
        <div className="space-y-0.5">
          <div className="flex justify-between text-[10px] text-[var(--cg-ink-muted)]">
            <span>{progress.label}</span>
            <span>{progress.pct}%</span>
          </div>
          <div className="h-1 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-[var(--cg-accent)]" style={{ width: `${progress.pct}%` }} />
          </div>
        </div>
      )}

      {receivedFiles.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {receivedFiles.map((rf) => (
            <button
              key={rf.transferId}
              type="button"
              onClick={() => {
                const url = URL.createObjectURL(rf.blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = rf.fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.setTimeout(() => URL.revokeObjectURL(url), 1500);
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-[10px]"
            >
              <Download className="w-3 h-3" /> {rf.fileName} ({rf.senderName})
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
