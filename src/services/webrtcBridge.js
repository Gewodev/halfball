const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

/**
 * Zero-config WebRTC DataChannel bridge for unordered/unreliable UDP-like
 * low-latency game state and input sync across LAN and Online peers.
 * Safely no-ops in non-browser runtimes (e.g., Node.js tests) or restricted NATs.
 */
export class WebRtcBridge {
  constructor({ onSignal, onData, onPeerStateChange } = {}) {
    this.onSignal = onSignal || (() => {});
    this.onData = onData || (() => {});
    this.onPeerStateChange = onPeerStateChange || (() => {});
    this.peers = new Map(); // peerId -> { pc, dc, pendingCandidates, isHostSide }
    this.supported = typeof RTCPeerConnection !== 'undefined';
  }

  hasPeer(peerId) {
    return this.peers.has(peerId);
  }

  hasOpenPeer(peerId) {
    const entry = this.peers.get(peerId);
    return Boolean(entry?.dc && entry.dc.readyState === 'open');
  }

  openPeerCount() {
    let count = 0;
    for (const entry of this.peers.values()) {
      if (entry?.dc && entry.dc.readyState === 'open') count++;
    }
    return count;
  }

  isClientP2pOpen() {
    return this.openPeerCount() > 0;
  }

  _wireDataChannel(peerId, dc) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    entry.dc = dc;

    dc.onopen = () => {
      this.onPeerStateChange(peerId, 'open');
    };
    dc.onclose = () => {
      this.onPeerStateChange(peerId, 'closed');
    };
    dc.onerror = () => {
      this.onPeerStateChange(peerId, 'error');
    };
    dc.onmessage = (ev) => {
      try {
        if (typeof ev.data !== 'string') return;
        const msg = JSON.parse(ev.data);
        if (msg) this.onData(peerId, msg);
      } catch {
        // Ignore malformed packets on unreliable channel
      }
    };
  }

  _createPeerEntry(peerId, isHostSide) {
    this.removePeer(peerId);
    const pc = new RTCPeerConnection(ICE_CONFIG);
    const entry = { pc, dc: null, pendingCandidates: [], isHostSide };
    this.peers.set(peerId, entry);

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        try {
          const cand = typeof ev.candidate.toJSON === 'function' ? ev.candidate.toJSON() : ev.candidate;
          this.onSignal(peerId, { kind: 'ice', candidate: cand });
        } catch {
          // ignore
        }
      }
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === 'failed' || st === 'closed' || st === 'disconnected') {
        this.onPeerStateChange(peerId, st);
        if (st === 'closed' || st === 'failed') this.removePeer(peerId);
      }
    };

    return entry;
  }

  async connectAsHost(peerId) {
    if (!this.supported || !peerId) return;
    try {
      const entry = this._createPeerEntry(peerId, true);
      const dc = entry.pc.createDataChannel('halfball-fast', {
        ordered: false,
        maxRetransmits: 0
      });
      this._wireDataChannel(peerId, dc);

      const offer = await entry.pc.createOffer();
      await entry.pc.setLocalDescription(offer);
      this.onSignal(peerId, {
        kind: 'offer',
        sdp: entry.pc.localDescription?.toJSON ? entry.pc.localDescription.toJSON() : offer
      });
    } catch {
      this.removePeer(peerId);
    }
  }

  async _flushCandidates(entry) {
    if (!entry?.pc?.remoteDescription || !entry.pendingCandidates.length) return;
    const queued = entry.pendingCandidates.splice(0, entry.pendingCandidates.length);
    for (const c of queued) {
      try {
        await entry.pc.addIceCandidate(c);
      } catch {
        // Ignore stale ICE candidates
      }
    }
  }

  async handleSignal(peerId, signal) {
    if (!this.supported || !peerId || !signal) return;
    try {
      if (signal.kind === 'offer' && signal.sdp) {
        const entry = this._createPeerEntry(peerId, false);
        entry.pc.ondatachannel = (ev) => {
          if (ev.channel) this._wireDataChannel(peerId, ev.channel);
        };
        await entry.pc.setRemoteDescription(signal.sdp);
        await this._flushCandidates(entry);
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        this.onSignal(peerId, {
          kind: 'answer',
          sdp: entry.pc.localDescription?.toJSON ? entry.pc.localDescription.toJSON() : answer
        });
      } else if (signal.kind === 'answer' && signal.sdp) {
        const entry = this.peers.get(peerId);
        if (!entry || entry.pc.signalingState === 'stable') return;
        await entry.pc.setRemoteDescription(signal.sdp);
        await this._flushCandidates(entry);
      } else if (signal.kind === 'ice' && signal.candidate) {
        const entry = this.peers.get(peerId);
        if (!entry) return;
        if (entry.pc.remoteDescription) {
          await entry.pc.addIceCandidate(signal.candidate);
        } else {
          entry.pendingCandidates.push(signal.candidate);
        }
      }
    } catch {
      // Relay remains active even if a peer rejects P2P negotiation
    }
  }

  sendToAll(obj) {
    const sentPeers = new Set();
    let totalOpen = 0;
    let raw = null;
    for (const [peerId, entry] of this.peers.entries()) {
      const dc = entry?.dc;
      if (!dc || dc.readyState !== 'open') continue;
      if (dc.bufferedAmount > 65536) continue; // Skip frame instead of queueing stale lag
      try {
        if (raw === null) raw = JSON.stringify(obj);
        dc.send(raw);
        sentPeers.add(peerId);
        totalOpen++;
      } catch {
        // Fallback to relay for this peer
      }
    }
    return { sentPeers, totalOpen };
  }

  sendToHost(obj) {
    for (const entry of this.peers.values()) {
      const dc = entry?.dc;
      if (!dc || dc.readyState !== 'open') continue;
      if (dc.bufferedAmount > 32768) return false;
      try {
        dc.send(JSON.stringify(obj));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  removePeer(peerId) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    this.peers.delete(peerId);
    try { entry.dc?.close(); } catch { /* ignore */ }
    try { entry.pc?.close(); } catch { /* ignore */ }
    this.onPeerStateChange(peerId, 'closed');
  }

  closeAll() {
    for (const peerId of [...this.peers.keys()]) {
      this.removePeer(peerId);
    }
  }
}
