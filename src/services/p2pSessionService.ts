import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, guardFirestoreWrite, isFirestoreCircuitOpen } from './firebaseClient';

export type P2pRoomKind = 'coop' | 'listen' | 'transfer';

export interface P2pPeerInfo {
  peerId: string;
  name: string;
  role: 'host' | 'guest';
  connected: boolean;
}

export interface RemoteCursorState {
  peerId: string;
  name: string;
  color: string;
  boardId: string;
  x: number;
  y: number;
  updatedAt: number;
}

export interface ReceivedP2pFile {
  transferId: string;
  fileName: string;
  mimeType: string;
  size: number;
  senderName: string;
  blob: Blob;
  receivedAt: string;
}

export type P2pPacket =
  | { type: 'peer_hello'; peerId: string; name: string }
  | {
      type: 'cursor_move';
      peerId: string;
      name: string;
      color: string;
      boardId: string;
      x: number;
      y: number;
    }
  | { type: 'board_sync'; boardId: string; action: string; payload: Record<string, unknown> }
  | {
      type: 'listen_party_sync';
      action: 'play' | 'pause' | 'seek' | 'track';
      albumId?: string;
      trackIndex?: number;
      trackTitle?: string;
      positionSec: number;
      isPlaying: boolean;
      sentAt: number;
    }
  | {
      type: 'file_offer';
      transferId: string;
      fileName: string;
      mimeType: string;
      size: number;
      totalChunks: number;
      senderName: string;
    }
  | { type: 'file_chunk'; transferId: string; index: number; dataBase64: string }
  | { type: 'file_complete'; transferId: string }
  | {
      type: 'minigame_fast';
      stationKey: string;
      senderUid: string;
      senderName: string;
      seq: number;
      kind: string;
      payload: Record<string, unknown>;
    };

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
];

let cachedIceServers: RTCIceServer[] | null = null;
let cachedIceExpiresAt = 0;

async function resolveRtcConfig(): Promise<RTCConfiguration> {
  const now = Date.now();
  if (cachedIceServers && now < cachedIceExpiresAt) {
    return { iceServers: cachedIceServers };
  }
  if (typeof fetch !== 'undefined') {
    try {
      const res = await fetch('/api/turn-credentials', { method: 'GET' });
      if (res.ok) {
        const data = (await res.json()) as {
          iceServers?: RTCIceServer[];
          ttlSec?: number;
        };
        if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          cachedIceServers = data.iceServers;
          cachedIceExpiresAt = now + Math.max(60, (data.ttlSec ?? 600) - 60) * 1000;
          return { iceServers: cachedIceServers };
        }
      }
    } catch {
      // Fallback to STUN seamlessly
    }
  }
  return { iceServers: DEFAULT_ICE_SERVERS };
}

function makePeerId(): string {
  return `peer_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Gerenciador de Sala WebRTC P2P (Star Topology: 1 Host/Mestre <-> N Peers).
 * Usa Firestore exclusivamente para sinalização inicial (offer/answer/ICE)
 * e transfere todo o estado em tempo real via RTCDataChannel (com fallback
 * local via BroadcastChannel para testes entre abas).
 */
export class P2pSessionRoom {
  public readonly roomId: string;
  public readonly kind: P2pRoomKind;
  public readonly isHost: boolean;
  public readonly peerId: string;
  public readonly displayName: string;

  private peers = new Map<string, RTCPeerConnection>();
  private channels = new Map<string, RTCDataChannel>();
  private peerNames = new Map<string, string>();
  private unsubs: Unsubscribe[] = [];
  private bc: BroadcastChannel | null = null;
  private packetListeners = new Set<(packet: P2pPacket, fromPeerId: string) => void>();
  private peerListeners = new Set<(peers: P2pPeerInfo[]) => void>();
  private closed = false;

  constructor(opts: {
    roomId: string;
    kind: P2pRoomKind;
    isHost: boolean;
    displayName: string;
  }) {
    this.roomId = opts.roomId;
    this.kind = opts.kind;
    this.isHost = opts.isHost;
    this.displayName = opts.displayName || 'Participante';
    this.peerId = makePeerId();
  }

  public onPacket(cb: (packet: P2pPacket, fromPeerId: string) => void): () => void {
    this.packetListeners.add(cb);
    return () => this.packetListeners.delete(cb);
  }

  public onPeersChange(cb: (peers: P2pPeerInfo[]) => void): () => void {
    this.peerListeners.add(cb);
    cb(this.getPeers());
    return () => this.peerListeners.delete(cb);
  }

  public getPeers(): P2pPeerInfo[] {
    const out: P2pPeerInfo[] = [];
    this.channels.forEach((ch, id) => {
      out.push({
        peerId: id,
        name: this.peerNames.get(id) || 'Jogador',
        role: this.isHost ? 'guest' : 'host',
        connected: ch.readyState === 'open',
      });
    });
    return out;
  }

  private emitPeers(): void {
    const list = this.getPeers();
    this.peerListeners.forEach((fn) => fn(list));
  }

  private handleIncomingRaw(raw: string, fromPeerId: string): void {
    try {
      const packet = JSON.parse(raw) as P2pPacket;
      if (packet.type === 'peer_hello') {
        this.peerNames.set(fromPeerId, packet.name);
        this.emitPeers();
      }
      this.packetListeners.forEach((fn) => fn(packet, fromPeerId));
    } catch {
      // ignore malformed packets
    }
  }

  public async start(): Promise<void> {
    // Local BroadcastChannel for zero-latency same-browser testing / offline fallback
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(`odira_p2p_${this.roomId}`);
        this.bc.onmessage = (ev) => {
          const data = ev.data as { from?: string; raw?: string } | null;
          if (!data || data.from === this.peerId || !data.raw) return;
          this.handleIncomingRaw(data.raw, data.from || 'local');
        };
      } catch {
        this.bc = null;
      }
    }

    if (isFirestoreCircuitOpen() || !auth.currentUser) return;

    const signalsCol = collection(db, 'p2pRooms', this.roomId, 'signals');

    if (this.isHost) {
      // Host listens for guest join offers
      const unsub = onSnapshot(signalsCol, (snap) => {
        if (this.closed) return;
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added' && change.type !== 'modified') return;
          const data = change.doc.data() as {
            peerId?: string;
            name?: string;
            offer?: RTCSessionDescriptionInit;
          };
          const guestId = data.peerId || change.doc.id;
          if (!guestId || guestId === this.peerId || !data.offer) return;
          if (this.peers.has(guestId)) return;
          if (data.name) this.peerNames.set(guestId, data.name);
          void this.acceptGuestOffer(guestId, data.offer);
        });
      });
      this.unsubs.push(unsub);
    } else {
      // Guest creates offer and listens for host answer
      await this.connectAsGuest();
    }
  }

  private async acceptGuestOffer(
    guestId: string,
    offer: RTCSessionDescriptionInit
  ): Promise<void> {
    if (typeof RTCPeerConnection === 'undefined') return;
    const rtcConfig = await resolveRtcConfig();
    if (this.closed) return;
    const pc = new RTCPeerConnection(rtcConfig);
    this.peers.set(guestId, pc);

    pc.ondatachannel = (ev) => {
      this.wireDataChannel(guestId, ev.channel);
    };

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      // Wait briefly for ICE gathering
      await new Promise<void>((resolve) => {
        if (pc.iceGatheringState === 'complete') return resolve();
        const timer = window.setTimeout(resolve, 1200);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') {
            window.clearTimeout(timer);
            resolve();
          }
        };
      });

      const localDesc = pc.localDescription;
      if (localDesc && !isFirestoreCircuitOpen()) {
        await guardFirestoreWrite(async () => {
          await setDoc(
            doc(db, 'p2pRooms', this.roomId, 'signals', guestId),
            {
              answer: { type: localDesc.type, sdp: localDesc.sdp },
              hostId: this.peerId,
              hostName: this.displayName,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          return true;
        });
      }
    } catch {
      this.peers.delete(guestId);
    }
  }

  private async connectAsGuest(): Promise<void> {
    if (typeof RTCPeerConnection === 'undefined') return;
    const rtcConfig = await resolveRtcConfig();
    if (this.closed) return;
    const pc = new RTCPeerConnection(rtcConfig);
    this.peers.set('host', pc);

    const dc = pc.createDataChannel('odira-sync');
    this.wireDataChannel('host', dc);

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      await new Promise<void>((resolve) => {
        if (pc.iceGatheringState === 'complete') return resolve();
        const timer = window.setTimeout(resolve, 1200);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') {
            window.clearTimeout(timer);
            resolve();
          }
        };
      });

      const localDesc = pc.localDescription;
      if (!localDesc || isFirestoreCircuitOpen()) return;

      const mySignalRef = doc(db, 'p2pRooms', this.roomId, 'signals', this.peerId);
      await guardFirestoreWrite(async () => {
        await setDoc(mySignalRef, {
          peerId: this.peerId,
          name: this.displayName,
          kind: this.kind,
          offer: { type: localDesc.type, sdp: localDesc.sdp },
          createdAt: serverTimestamp(),
        });
        return true;
      });

      const unsub = onSnapshot(mySignalRef, (snap) => {
        if (this.closed || !snap.exists()) return;
        const data = snap.data() as {
          answer?: RTCSessionDescriptionInit;
          hostName?: string;
        };
        if (data.hostName) this.peerNames.set('host', data.hostName);
        if (data.answer && !pc.currentRemoteDescription) {
          void pc.setRemoteDescription(new RTCSessionDescription(data.answer)).catch(() => undefined);
        }
      });
      this.unsubs.push(unsub);
    } catch {
      // ignore
    }
  }

  private wireDataChannel(remoteId: string, dc: RTCDataChannel): void {
    this.channels.set(remoteId, dc);
    dc.onopen = () => {
      this.emitPeers();
      this.send({ type: 'peer_hello', peerId: this.peerId, name: this.displayName });
    };
    dc.onclose = () => {
      this.channels.delete(remoteId);
      this.emitPeers();
    };
    dc.onmessage = (ev) => {
      if (typeof ev.data === 'string') {
        this.handleIncomingRaw(ev.data, remoteId);
      }
    };
  }

  public send(packet: P2pPacket): void {
    const raw = JSON.stringify(packet);
    this.channels.forEach((ch) => {
      if (ch.readyState === 'open') {
        try {
          ch.send(raw);
        } catch {
          // ignore
        }
      }
    });
    if (this.bc) {
      try {
        this.bc.postMessage({ from: this.peerId, raw });
      } catch {
        // ignore
      }
    }
  }

  public close(): void {
    this.closed = true;
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    this.channels.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    this.channels.clear();
    this.peers.forEach((p) => {
      try {
        p.close();
      } catch {
        // ignore
      }
    });
    this.peers.clear();
    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // ignore
      }
      this.bc = null;
    }
  }
}

export function createP2pRoomCode(
  prefix: 'game' | 'coop' | 'listen' | 'p2p' = 'coop'
): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

const P2P_FILE_CHUNK_BYTES = 16 * 1024;

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Sends a Blob/File in 16KB chunks over RTCDataChannel (and BroadcastChannel fallback)
 * with zero Firestore write overhead.
 */
export async function sendFileOverP2p(
  room: P2pSessionRoom,
  file: Blob,
  fileName: string,
  senderName: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const transferId = `xfer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const buffer = await file.arrayBuffer();
  const totalChunks = Math.max(1, Math.ceil(buffer.byteLength / P2P_FILE_CHUNK_BYTES));

  room.send({
    type: 'file_offer',
    transferId,
    fileName,
    mimeType: file.type || 'application/octet-stream',
    size: buffer.byteLength,
    totalChunks,
    senderName,
  });

  for (let i = 0; i < totalChunks; i++) {
    const slice = buffer.slice(i * P2P_FILE_CHUNK_BYTES, (i + 1) * P2P_FILE_CHUNK_BYTES);
    room.send({
      type: 'file_chunk',
      transferId,
      index: i,
      dataBase64: arrayBufferToBase64(slice),
    });
    if (onProgress) {
      onProgress(Math.round(((i + 1) / totalChunks) * 100));
    }
    if (i % 8 === 7) {
      await new Promise((r) => window.setTimeout(r, 8));
    }
  }

  room.send({ type: 'file_complete', transferId });
  return transferId;
}

interface IncomingTransferBuffer {
  transferId: string;
  fileName: string;
  mimeType: string;
  size: number;
  totalChunks: number;
  senderName: string;
  chunks: Array<Uint8Array | null>;
  receivedCount: number;
}

export class P2pFileReceiver {
  private buffers = new Map<string, IncomingTransferBuffer>();

  public handlePacket(packet: P2pPacket): {
    progress?: { transferId: string; fileName: string; pct: number };
    completed?: ReceivedP2pFile;
  } {
    if (packet.type === 'file_offer') {
      this.buffers.set(packet.transferId, {
        transferId: packet.transferId,
        fileName: packet.fileName,
        mimeType: packet.mimeType,
        size: packet.size,
        totalChunks: packet.totalChunks,
        senderName: packet.senderName,
        chunks: new Array<Uint8Array | null>(packet.totalChunks).fill(null),
        receivedCount: 0,
      });
      return {
        progress: { transferId: packet.transferId, fileName: packet.fileName, pct: 0 },
      };
    }

    if (packet.type === 'file_chunk') {
      const buf = this.buffers.get(packet.transferId);
      if (!buf || packet.index < 0 || packet.index >= buf.totalChunks) return {};
      if (!buf.chunks[packet.index]) {
        buf.chunks[packet.index] = base64ToUint8Array(packet.dataBase64);
        buf.receivedCount++;
      }
      return {
        progress: {
          transferId: buf.transferId,
          fileName: buf.fileName,
          pct: Math.round((buf.receivedCount / buf.totalChunks) * 100),
        },
      };
    }

    if (packet.type === 'file_complete') {
      const buf = this.buffers.get(packet.transferId);
      if (!buf) return {};
      this.buffers.delete(packet.transferId);
      const parts: BlobPart[] = [];
      for (const c of buf.chunks) {
        if (c) parts.push(c.buffer.slice(c.byteOffset, c.byteOffset + c.byteLength) as ArrayBuffer);
      }
      const blob = new Blob(parts, { type: buf.mimeType });
      return {
        completed: {
          transferId: buf.transferId,
          fileName: buf.fileName,
          mimeType: buf.mimeType,
          size: blob.size,
          senderName: buf.senderName,
          blob,
          receivedAt: new Date().toISOString(),
        },
      };
    }

    return {};
  }
}

/* ============================================================================
 * 16 KiB BINARY CHUNKING + BACKPRESSURE & SIGNALING TTL (+2h)
 * ============================================================================ */

export const P2P_BINARY_CHUNK_SIZE = 16 * 1024; // 16 KiB (Firefox <-> Chrome safe)
export const P2P_BUFFERED_AMOUNT_LOW_THRESHOLD = 64 * 1024; // 64 KiB backpressure threshold
export const P2P_SIGNALING_TTL_MS = 2 * 60 * 60 * 1000; // +2 hours

export function createSignalingExpireAt(nowMs = Date.now()): Date {
  return new Date(nowMs + P2P_SIGNALING_TTL_MS);
}

export function isSignalingDocExpired(
  expireAt: Date | { toMillis?: () => number } | number | string | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!expireAt) return false;
  if (expireAt instanceof Date) return expireAt.getTime() <= nowMs;
  if (typeof expireAt === 'number') return expireAt <= nowMs;
  if (typeof expireAt === 'string') return Date.parse(expireAt) <= nowMs;
  if (typeof expireAt === 'object' && typeof expireAt.toMillis === 'function') {
    return expireAt.toMillis() <= nowMs;
  }
  return false;
}

export function chunkBinaryPayload(
  data: Uint8Array,
  chunkSize = P2P_BINARY_CHUNK_SIZE
): Uint8Array[] {
  const safeSize = Math.max(1, Math.min(P2P_BINARY_CHUNK_SIZE, Math.floor(chunkSize)));
  if (data.byteLength === 0) return [new Uint8Array(0)];
  const chunks: Uint8Array[] = [];
  for (let offset = 0; offset < data.byteLength; offset += safeSize) {
    chunks.push(data.subarray(offset, Math.min(offset + safeSize, data.byteLength)));
  }
  return chunks;
}

export function reassembleBinaryChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Streams a binary payload over an RTCDataChannel in 16 KiB chunks with
 * `bufferedAmountLowThreshold` / `bufferedamountlow` backpressure.
 */
export async function sendChunkedOverDataChannel(
  channel: Pick<
    RTCDataChannel,
    'readyState' | 'bufferedAmount' | 'bufferedAmountLowThreshold' | 'send' | 'addEventListener' | 'removeEventListener'
  >,
  payload: Uint8Array,
  chunkSize = P2P_BINARY_CHUNK_SIZE
): Promise<number> {
  const chunks = chunkBinaryPayload(payload, chunkSize);
  channel.bufferedAmountLowThreshold = P2P_BUFFERED_AMOUNT_LOW_THRESHOLD;

  const waitForDrain = () =>
    new Promise<void>((resolve) => {
      const onLow = () => {
        channel.removeEventListener('bufferedamountlow', onLow);
        resolve();
      };
      channel.addEventListener('bufferedamountlow', onLow);
    });

  let sentCount = 0;
  for (const chunk of chunks) {
    if (channel.readyState !== 'open') {
      throw new Error('RTCDataChannel fechado durante envio em chunks.');
    }
    if (channel.bufferedAmount > P2P_BUFFERED_AMOUNT_LOW_THRESHOLD) {
      await waitForDrain();
    }
    const copy = new Uint8Array(chunk.byteLength);
    copy.set(chunk);
    channel.send(copy.buffer);
    sentCount += 1;
  }
  return sentCount;
}

