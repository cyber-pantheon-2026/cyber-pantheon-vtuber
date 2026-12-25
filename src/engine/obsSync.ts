import Peer, { DataConnection } from 'peerjs';
import { SyncPacket } from '../types';

export type SyncStatus = 'local' | 'webrtc-ready' | 'webrtc-connected' | 'offline';

export function generateRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function peerIdForRoom(roomId: string): string {
  return `cp-vtuber-host-${roomId.toLowerCase()}`;
}

export class ObsHostBroadcaster {
  private roomId: string;
  private bc: BroadcastChannel | null = null;
  private peer: Peer | null = null;
  private conns = new Set<DataConnection>();
  private onStatus: (status: SyncStatus) => void;
  private lastSendMs = 0;

  constructor(roomId: string, onStatus: (status: SyncStatus) => void) {
    this.roomId = roomId;
    this.onStatus = onStatus;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(`cp-vtuber-${roomId}`);
        this.onStatus('local');
      } catch {
        this.bc = null;
      }
    }

    this.initPeer();
  }

  private initPeer() {
    try {
      const peer = new Peer(peerIdForRoom(this.roomId), {
        debug: 0,
      });
      this.peer = peer;

      peer.on('open', () => {
        this.onStatus(this.conns.size > 0 ? 'webrtc-connected' : 'webrtc-ready');
      });

      peer.on('connection', (conn) => {
        this.conns.add(conn);
        conn.on('open', () => {
          this.onStatus('webrtc-connected');
        });
        conn.on('close', () => {
          this.conns.delete(conn);
          this.onStatus(this.conns.size > 0 ? 'webrtc-connected' : 'webrtc-ready');
        });
        conn.on('error', () => {
          this.conns.delete(conn);
        });
      });

      peer.on('error', () => {
        // Gracefully stay on BroadcastChannel local sync without throwing
        this.onStatus(this.bc ? 'local' : 'offline');
      });
    } catch {
      this.onStatus(this.bc ? 'local' : 'offline');
    }
  }

  public send(packet: SyncPacket) {
    const now = performance.now();
    if (now - this.lastSendMs < 28) return; // ~35fps cap for lightweight OBS sync
    this.lastSendMs = now;

    if (this.bc) {
      try {
        this.bc.postMessage(packet);
      } catch {
        // ignore closed channel
      }
    }

    if (this.conns.size > 0) {
      for (const conn of this.conns) {
        if (conn.open) {
          try {
            conn.send(packet);
          } catch {
            // ignore transient send error
          }
        }
      }
    }
  }

  public destroy() {
    for (const conn of this.conns) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.conns.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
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

export class ObsReceiverClient {
  private bc: BroadcastChannel | null = null;
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private retryTimer: number | null = null;
  private destroyed = false;

  constructor(
    roomId: string,
    onPacket: (packet: SyncPacket) => void,
    onConnected: (connected: boolean) => void
  ) {
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(`cp-vtuber-${roomId}`);
        this.bc.onmessage = (ev) => {
          if (ev.data && ev.data.type === 'state') {
            onConnected(true);
            onPacket(ev.data as SyncPacket);
          }
        };
      } catch {
        this.bc = null;
      }
    }

    this.connectPeer(roomId, onPacket, onConnected);
  }

  private connectPeer(
    roomId: string,
    onPacket: (packet: SyncPacket) => void,
    onConnected: (connected: boolean) => void
  ) {
    if (this.destroyed) return;
    try {
      const peer = new Peer({ debug: 0 });
      this.peer = peer;

      const dial = () => {
        if (this.destroyed || !this.peer || this.peer.destroyed) return;
        const conn = this.peer.connect(peerIdForRoom(roomId), { reliable: false });
        this.conn = conn;
        conn.on('open', () => onConnected(true));
        conn.on('data', (data) => {
          if (data && typeof data === 'object' && (data as SyncPacket).type === 'state') {
            onConnected(true);
            onPacket(data as SyncPacket);
          }
        });
        conn.on('close', () => {
          onConnected(false);
          if (!this.destroyed) {
            this.retryTimer = window.setTimeout(dial, 2500);
          }
        });
      };

      peer.on('open', dial);
      peer.on('error', () => {
        // Silent retry — BroadcastChannel still works locally
      });
    } catch {
      // ignore in offline environments
    }
  }

  public destroy() {
    this.destroyed = true;
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
    }
    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // ignore
      }
    }
  }
}
