/**
 * Instant Local LAN Channel using BroadcastChannel API.
 * Allows local multiplayer rooms across browser tabs/windows without requiring external servers,
 * complementing Firebase RTDB Online/Network servers.
 */
const CHANNEL_NAME = 'halfball-lan-v2';

export class LanChannel {
  constructor() {
    this.supported = typeof window !== 'undefined' && 'BroadcastChannel' in window;
    this.channel = this.supported ? new BroadcastChannel(CHANNEL_NAME) : null;
    this.clientId = 'lan_' + Math.random().toString(36).slice(2, 10);
    this.discoveredRooms = new Map();
    this.handlers = new Set();
    this.announceTimer = null;

    if (this.channel) {
      this.channel.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || msg.sender === this.clientId) return;
        if (msg.type === 'ANNOUNCE_ROOM' && msg.room) {
          this.discoveredRooms.set(msg.room.code, { ...msg.room, lastSeen: Date.now() });
        } else if (msg.type === 'CLOSE_ROOM' && msg.code) {
          this.discoveredRooms.delete(msg.code);
        }
        this.handlers.forEach(fn => fn(msg));
      };
    }
  }

  onMessage(fn) {
    this.handlers.add(fn);
    return () => this.handlers.delete(fn);
  }

  send(payload) {
    if (!this.channel) return;
    this.channel.postMessage({ ...payload, sender: this.clientId, ts: Date.now() });
  }

  requestDiscovery() {
    this.pruneRooms();
    this.send({ type: 'DISCOVER' });
  }

  pruneRooms() {
    const now = Date.now();
    for (const [code, room] of this.discoveredRooms.entries()) {
      if (now - room.lastSeen > 8000) this.discoveredRooms.delete(code);
    }
  }

  getActiveRooms() {
    this.pruneRooms();
    return [...this.discoveredRooms.values()];
  }

  startAnnouncing(getRoomMeta) {
    this.stopAnnouncing();
    const push = () => {
      const room = getRoomMeta();
      if (room) this.send({ type: 'ANNOUNCE_ROOM', room });
    };
    push();
    this.announceTimer = setInterval(push, 2000);
  }

  stopAnnouncing(code = null) {
    if (this.announceTimer) {
      clearInterval(this.announceTimer);
      this.announceTimer = null;
    }
    if (code) this.send({ type: 'CLOSE_ROOM', code });
  }
}

export const lanChannel = new LanChannel();
