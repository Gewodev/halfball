import { Room } from '@colyseus/core';

const MAX_ROOM_SLOTS = 20; // Hasta 10 por equipo

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

export class HalfBallRoom extends Room {
  onCreate(options = {}) {
    this.roomCode = (options.code || makeRoomCode()).toUpperCase();
    this.lobbyTitle = String(options.roomName || options.title || 'SALA HALFBALL').slice(0, 20).toUpperCase();
    this.isPublic = options.isPublic !== false;
    this.maxClients = Math.min(MAX_ROOM_SLOTS, Math.max(2, Number(options.maxPlayers) || MAX_ROOM_SLOTS));
    this.roomStatus = 'lobby';
    this.hostClientId = null;
    this.hostClient = null;
    this.lastSnapSeq = 0;
    this.players = {}; // { [slot]: { sessionId, uid, name, team, outfit, powerId } }
    this.sessionToSlot = new Map();
    this.roomConfig = {
      modeIndex: 0,
      targetScoreIndex: 1,
      botDifficulty: 'MEDIUM',
      team1ColorIndex: 0,
      team2ColorIndex: 1,
      withGoalkeeper: true,
      powersEnabled: true,
      specialEffects: true,
      team1Bots: 1,
      team2Bots: 1,
      ...(options.config || {})
    };

    this.syncMetadata();

    this.onMessage('ping', (client, payload) => {
      client.send('pong', { clientTs: payload?.clientTs || Date.now(), serverTs: Date.now() });
    });

    this.onMessage('sync_me', (client) => {
      const slot = this.sessionToSlot.get(client.sessionId);
      if (slot === undefined) return;
      client.send('assigned_slot', {
        slot,
        code: this.roomCode,
        isHost: client.sessionId === this.hostClientId
      });
      client.send('room_state', {
        code: this.roomCode,
        name: this.lobbyTitle,
        status: this.roomStatus,
        maxPlayers: this.maxClients,
        hostClientId: this.hostClientId,
        config: this.roomConfig,
        players: this.players
      });
    });

    this.onMessage('swap_team', (client) => {
      const slot = this.sessionToSlot.get(client.sessionId);
      if (slot === undefined || this.roomStatus !== 'lobby') return;
      const p = this.players[String(slot)];
      if (!p) return;
      p.team = p.team === 'LEFT' ? 'RIGHT' : 'LEFT';
      this.broadcastRoomState();
    });

    this.onMessage('update_config', (client, partial) => {
      if (client.sessionId !== this.hostClientId || !partial || typeof partial !== 'object') return;
      this.roomConfig = { ...this.roomConfig, ...partial };
      this.syncMetadata();
      this.broadcastRoomState();
    });

    this.onMessage('start_match', (client) => {
      if (client.sessionId !== this.hostClientId) return;
      this.roomStatus = 'playing';
      this.lastSnapSeq = 0;
      this.syncMetadata();
      this.broadcastRoomState();
      this.broadcast('match_started', { config: this.roomConfig, players: this.players });
    });

    this.onMessage('finish_match', (client) => {
      if (client.sessionId !== this.hostClientId) return;
      this.roomStatus = 'finished';
      this.syncMetadata();
      this.broadcastRoomState();
    });

    this.onMessage('input', (client, payload) => {
      const slot = this.sessionToSlot.get(client.sessionId);
      if (slot === undefined || !this.hostClientId || !this.hostClient) return;
      this.hostClient.send('remote_input', {
        slot,
        x: Number(payload?.x) || 0,
        y: Number(payload?.y) || 0,
        action: payload?.action || null,
        actionSeq: Number(payload?.actionSeq) || 0
      });
    });

    this.onMessage('snapshot', (client, snap) => {
      if (client.sessionId !== this.hostClientId || !snap) return;
      if (Number.isFinite(snap.seq) && snap.seq <= this.lastSnapSeq) return;
      if (Number.isFinite(snap.seq)) this.lastSnapSeq = snap.seq;
      this.broadcast('snapshot', snap, { except: client });
    });

    this.onMessage('rtc_signal', (client, payload) => {
      if (!payload?.toUid || !payload?.signal) return;
      const senderSlot = this.sessionToSlot.get(client.sessionId);
      const fromUid = senderSlot !== undefined ? this.players[String(senderSlot)]?.uid : null;
      if (!fromUid) return;

      let targetClient = null;
      if (payload.toUid === 'HOST') {
        targetClient = this.hostClient;
      } else {
        for (const c of this.clients) {
          const s = this.sessionToSlot.get(c.sessionId);
          if (s !== undefined && this.players[String(s)]?.uid === payload.toUid) {
            targetClient = c;
            break;
          }
        }
      }
      if (targetClient && targetClient.sessionId !== client.sessionId) {
        targetClient.send('rtc_signal', { fromUid, signal: payload.signal });
      }
    });
  }

  onJoin(client, options = {}) {
    if (this.roomStatus !== 'lobby' && Object.keys(this.players).length > 0) {
      throw new Error('La partida ya comenzó.');
    }

    let slot = -1;
    for (let i = 0; i < this.maxClients; i++) {
      if (!this.players[String(i)]) {
        slot = i;
        break;
      }
    }
    if (slot < 0) throw new Error(`Sala llena (${this.maxClients}/${this.maxClients}).`);

    if (!this.hostClientId) {
      this.hostClientId = client.sessionId;
      this.hostClient = client;
    }

    const leftCount = Object.values(this.players).filter(p => p.team === 'LEFT').length;
    const rightCount = Object.values(this.players).filter(p => p.team === 'RIGHT').length;
    const team = leftCount <= rightCount ? 'LEFT' : 'RIGHT';

    const participant = options.participant || {};
    this.players[String(slot)] = {
      sessionId: client.sessionId,
      uid: participant.uid || client.sessionId,
      name: String(participant.name || `JUGADOR ${slot + 1}`).slice(0, 12).toUpperCase(),
      team,
      outfit: participant.outfit || {},
      powerId: participant.powerId || 'lightning_dash'
    };
    this.sessionToSlot.set(client.sessionId, slot);

    this.syncMetadata();
    this.broadcastRoomState(client);
  }

  onLeave(client) {
    const slot = this.sessionToSlot.get(client.sessionId);
    if (slot !== undefined) {
      delete this.players[String(slot)];
      this.sessionToSlot.delete(client.sessionId);
    }

    if (client.sessionId === this.hostClientId) {
      const remaining = this.clients.filter(c => c.sessionId !== client.sessionId);
      if (remaining.length > 0) {
        this.hostClient = remaining[0];
        this.hostClientId = this.hostClient.sessionId;
        const newHostSlot = this.sessionToSlot.get(this.hostClientId);
        this.hostClient.send('promoted_host', { slot: newHostSlot });
      } else {
        this.hostClientId = null;
        this.hostClient = null;
      }
    }

    this.syncMetadata();
    this.broadcastRoomState();
  }

  syncMetadata() {
    this.setMetadata({
      code: this.roomCode,
      name: this.lobbyTitle,
      hostName: this.players['0']?.name || Object.values(this.players)[0]?.name || 'HOST',
      status: this.roomStatus,
      playerCount: Object.keys(this.players).length,
      maxPlayers: this.maxClients,
      isPublic: this.isPublic,
      modeLabel: `${this.roomConfig.withGoalkeeper ? 'GK ON' : 'GK OFF'} · ${this.maxClients / 2}v${this.maxClients / 2}`
    });
  }

  broadcastRoomState(exceptClient = null) {
    const payload = {
      code: this.roomCode,
      name: this.lobbyTitle,
      status: this.roomStatus,
      maxPlayers: this.maxClients,
      hostClientId: this.hostClientId,
      config: this.roomConfig,
      players: this.players
    };
    if (exceptClient) this.broadcast('room_state', payload, { except: exceptClient });
    else this.broadcast('room_state', payload);
  }
}
