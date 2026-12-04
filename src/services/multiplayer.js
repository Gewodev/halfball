import { Client } from '@colyseus/sdk';
import { GAME_MODES, MAX_ONLINE_SLOTS } from '../data/constants.js';
import { resolveRuntimeConfig } from './db/config.js';
import { databaseManager } from './db/index.js';
import { lanChannel } from './lanChannel.js';

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function wsToHttpUrl(wsUrl) {
  return String(wsUrl || 'ws://localhost:2567')
    .replace(/^wss:/i, 'https:')
    .replace(/^ws:/i, 'http:')
    .replace(/\/+$/, '');
}

class MultiplayerManager {
  constructor() {
    this.transport = 'lan'; // 'colyseus' | 'supabase' | 'lan'
    this.colyseusUrl = resolveRuntimeConfig().colyseusUrl;
    this.colyseusOnline = false;
    this.lanInfo = null;

    this.active = false;
    this.isHost = false;
    this.roomCode = null;
    this.roomName = 'SALA HALFBALL';
    this.isPublic = true;
    this.maxPlayers = MAX_ONLINE_SLOTS;
    this.localSlot = -1;
    this.players = {};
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
      team2Bots: 1
    };
    this.roomStatus = 'lobby';
    this.remoteInputs = {};
    this.actionSeq = 0;
    this.lastActionSeq = {};
    this.lastSnapshotAt = 0;
    this.lastInputSentAt = 0;
    this.lastInputDir = '';
    this.latencyMs = 0;
    this.publicServers = [];

    // Active transport handles
    this.colyseusClient = null;
    this.colyseusRoom = null;
    this.pingTimer = null;
    this.supabaseChannel = null;
    this.heartbeatTimer = null;

    this.listeners = new Set();
    this.engineHooks = null;

    lanChannel.onMessage(msg => this.handleLanMessage(msg));
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.listeners.forEach(fn => fn(this));
  }

  attachEngineHooks(hooks) {
    this.engineHooks = hooks;
  }

  setColyseusUrl(url) {
    if (url && url.trim()) {
      this.colyseusUrl = url.trim();
    }
  }

  async probeColyseusServer(customUrl = null) {
    const targetWs = (customUrl || this.colyseusUrl || 'ws://localhost:2567').trim();
    const httpBase = wsToHttpUrl(targetWs);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1600);
      const healthRes = await fetch(`${httpBase}/api/health`, { signal: controller.signal });
      clearTimeout(timer);
      if (!healthRes.ok) throw new Error('Offline');
      const health = await healthRes.json();
      this.colyseusOnline = Boolean(health?.ok);
      if (this.colyseusOnline) {
        try {
          const infoRes = await fetch(`${httpBase}/api/lan-info`);
          if (infoRes.ok) this.lanInfo = await infoRes.json();
        } catch {
          // ignore
        }
      }
      this.emit();
      return this.colyseusOnline;
    } catch {
      this.colyseusOnline = false;
      this.lanInfo = null;
      this.emit();
      return false;
    }
  }

  async autoSelectBestTransport() {
    this.colyseusUrl = resolveRuntimeConfig().colyseusUrl;
    const hasColyseus = await this.probeColyseusServer();
    if (hasColyseus) {
      this.transport = 'colyseus';
    } else if (databaseManager.isSupabaseActive) {
      this.transport = 'supabase';
    } else {
      this.transport = 'lan';
    }
    await this.refreshServers();
  }

  setTransport(mode) {
    if (this.active) return;
    if (['colyseus', 'supabase', 'lan'].includes(mode)) {
      this.transport = mode;
    }
    this.refreshServers();
    this.emit();
  }

  getMyParticipant(profile) {
    return {
      uid: profile?.id || lanChannel.clientId,
      name: (profile?.username || 'JUGADOR').slice(0, 12).toUpperCase(),
      team: 'LEFT',
      outfit: profile?.outfit || {},
      powerId: profile?.equippedPowerId || 'lightning_dash'
    };
  }

  /* ========================================================================
     1. LAN INSTANTANEO (BROADCASTCHANNEL - MISMO DISPOSITIVO / 0 CONFIG)
     ======================================================================== */
  handleLanMessage(msg) {
    if (this.transport !== 'lan') return;
    if (msg.type === 'DISCOVER' && this.active && this.isHost) {
      lanChannel.send({ type: 'ANNOUNCE_ROOM', room: this.buildLanRoomMeta() });
    } else if (msg.type === 'ANNOUNCE_ROOM' || msg.type === 'CLOSE_ROOM') {
      this.publicServers = lanChannel.getActiveRooms();
      if (!this.active) this.emit();
    } else if (msg.type === 'JOIN_REQ' && this.active && this.isHost && msg.code === this.roomCode) {
      if (this.roomStatus !== 'lobby') return;
      let slot = -1;
      for (let i = 0; i < this.maxPlayers; i++) {
        if (!this.players[String(i)]) { slot = i; break; }
      }
      if (slot < 0) return;
      const leftCount = Object.values(this.players).filter(p => p.team === 'LEFT').length;
      const rightCount = Object.values(this.players).filter(p => p.team === 'RIGHT').length;
      const team = leftCount <= rightCount ? 'LEFT' : 'RIGHT';
      this.players[String(slot)] = { ...msg.participant, team };
      lanChannel.send({
        type: 'JOIN_OK',
        to: msg.sender,
        code: this.roomCode,
        slot,
        room: this.buildRoomStateObj()
      });
      this.broadcastLanState();
      this.emit();
    } else if (msg.type === 'JOIN_OK' && msg.to === lanChannel.clientId && msg.code) {
      this.active = true;
      this.isHost = false;
      this.roomCode = msg.code;
      this.localSlot = msg.slot;
      this.applyRoomStateObj(msg.room);
      this.startLanPing();
      this.emit();
    } else if (msg.type === 'LAN_PING' && this.active && this.isHost && msg.code === this.roomCode) {
      lanChannel.send({ type: 'LAN_PONG', code: this.roomCode, to: msg.sender, t: msg.t });
    } else if (msg.type === 'LAN_PONG' && msg.to === lanChannel.clientId && msg.code === this.roomCode) {
      const rtt = Math.max(1, Math.round((Date.now() - (msg.t || Date.now())) * 0.5));
      this.latencyMs = this.latencyMs ? Math.round(this.latencyMs * 0.65 + rtt * 0.35) : rtt;
    } else if (msg.type === 'ROOM_STATE' && this.active && !this.isHost && msg.code === this.roomCode) {
      const prevStatus = this.roomStatus;
      this.applyRoomStateObj(msg.room);
      if (prevStatus !== 'playing' && this.roomStatus === 'playing') {
        this.lastInputDir = '';
        this.remoteInputs = {};
        this.engineHooks?.onRemoteMatchStart?.(this);
      }
      this.emit();
    } else if (msg.type === 'SWAP_TEAM' && this.active && this.isHost && msg.code === this.roomCode) {
      const p = this.players[String(msg.slot)];
      if (p && this.roomStatus === 'lobby') {
        p.team = p.team === 'LEFT' ? 'RIGHT' : 'LEFT';
        this.broadcastLanState();
        this.emit();
      }
    } else if (msg.type === 'CLIENT_LEAVE' && this.active && this.isHost && msg.code === this.roomCode) {
      delete this.players[String(msg.slot)];
      this.broadcastLanState();
      this.emit();
    } else if (msg.type === 'CLOSE_ROOM' && this.active && !this.isHost && msg.code === this.roomCode) {
      this.leaveRoom(false);
    } else if (msg.type === 'INPUT' && this.active && this.isHost && msg.code === this.roomCode) {
      this.remoteInputs[msg.slot] = { x: msg.x || 0, y: msg.y || 0 };
      if (msg.actionSeq > (this.lastActionSeq[msg.slot] || 0)) {
        this.lastActionSeq[msg.slot] = msg.actionSeq;
        this.engineHooks?.onRemoteAction?.(msg.slot, msg.action);
      }
    } else if (msg.type === 'SNAPSHOT' && this.active && !this.isHost && msg.code === this.roomCode) {
      const rawLat = Math.max(1, Date.now() - (msg.ts || Date.now()));
      this.latencyMs = this.latencyMs ? Math.round(this.latencyMs * 0.7 + rawLat * 0.3) : rawLat;
      this.engineHooks?.onRemoteSnapshot?.(msg.snap, this.players);
    }
  }

  buildLanRoomMeta() {
    const mode = GAME_MODES[this.roomConfig.modeIndex] || GAME_MODES[0];
    return {
      code: this.roomCode,
      name: this.roomName,
      hostName: this.players['0']?.name || 'HOST',
      status: this.roomStatus,
      playerCount: Object.keys(this.players).length,
      maxPlayers: this.maxPlayers,
      modeLabel: `${mode.label} · ${this.roomConfig.withGoalkeeper ? 'GK ON' : 'GK OFF'}`,
      transport: 'lan'
    };
  }

  buildRoomStateObj() {
    return {
      name: this.roomName,
      status: this.roomStatus,
      maxPlayers: this.maxPlayers,
      config: { ...this.roomConfig },
      players: { ...this.players }
    };
  }

  applyRoomStateObj(room) {
    if (!room) return;
    this.roomName = room.name || this.roomName;
    this.roomStatus = room.status || 'lobby';
    this.maxPlayers = Number(room.maxPlayers) || MAX_ONLINE_SLOTS;
    this.roomConfig = { ...this.roomConfig, ...(room.config || {}) };
    this.players = { ...(room.players || {}) };
  }

  broadcastLanState() {
    if (!this.active || !this.isHost) return;
    lanChannel.send({ type: 'ROOM_STATE', code: this.roomCode, room: this.buildRoomStateObj() });
  }

  /* ========================================================================
     2. DISCOVERY (COLYSEUS / SUPABASE / LAN)
     ======================================================================== */
  async refreshServers() {
    if (this.transport === 'lan') {
      lanChannel.requestDiscovery();
      this.publicServers = lanChannel.getActiveRooms();
      this.emit();
      return;
    }

    if (this.transport === 'colyseus') {
      const alive = await this.probeColyseusServer();
      if (!alive) {
        this.publicServers = [];
        this.emit();
        return;
      }
      try {
        const res = await fetch(`${wsToHttpUrl(this.colyseusUrl)}/api/rooms`);
        const json = await res.json();
        this.publicServers = (json.rooms || []).map(r => ({ ...r, transport: 'colyseus' }));
      } catch {
        this.publicServers = [];
      }
      this.emit();
      return;
    }

    if (this.transport === 'supabase') {
      if (!databaseManager.isSupabaseActive) {
        this.publicServers = [];
        this.emit();
        return;
      }
      const rows = await databaseManager.supabase.listPublicServers();
      this.publicServers = rows.map(r => ({
        code: r.code,
        name: r.name,
        hostName: r.host_name,
        playerCount: r.player_count,
        maxPlayers: r.max_players,
        modeLabel: r.mode_label,
        transport: 'supabase'
      }));
      this.emit();
    }
  }

  /* ========================================================================
     3. CREATE / JOIN ROOM (UNIFIED)
     ======================================================================== */
  async createRoom(profile, opts = {}) {
    await this.leaveRoom(false);
    this.roomName = (opts.roomName || `${profile?.username || 'HOST'} ARENA`).trim().slice(0, 18).toUpperCase();
    this.isPublic = opts.isPublic !== false;
    this.maxPlayers = Math.min(MAX_ONLINE_SLOTS, Math.max(2, Number(opts.maxPlayers) || MAX_ONLINE_SLOTS));
    if (opts.config) this.roomConfig = { ...this.roomConfig, ...opts.config };

    const code = makeRoomCode();
    const me = this.getMyParticipant(profile);

    if (this.transport === 'lan') {
      this.active = true;
      this.isHost = true;
      this.roomCode = code;
      this.localSlot = 0;
      this.roomStatus = 'lobby';
      this.players = { '0': me };
      lanChannel.startAnnouncing(() => (this.isPublic && this.active && this.isHost ? this.buildLanRoomMeta() : null));
      this.emit();
      return code;
    }

    if (this.transport === 'colyseus') {
      if (!this.colyseusClient || this.colyseusClient.settings?.hostname !== undefined) {
        this.colyseusClient = new Client(this.colyseusUrl);
      }
      this.colyseusClient = new Client(this.colyseusUrl);
      const room = await this.colyseusClient.create('halfball', {
        code,
        roomName: this.roomName,
        isPublic: this.isPublic,
        maxPlayers: this.maxPlayers,
        config: this.roomConfig,
        participant: me
      });
      this.wireColyseusRoom(room, code, true, me);
      await this.syncSupabaseDirectory(profile, code);
      this.emit();
      return code;
    }

    // Supabase Realtime Broadcast + Presence
    if (!databaseManager.isSupabaseActive) {
      throw new Error('Configura Supabase URL + Anon Key primero, o usa Colyseus / LAN.');
    }
    this.active = true;
    this.isHost = true;
    this.roomCode = code;
    this.localSlot = 0;
    this.roomStatus = 'lobby';
    this.players = { '0': me };
    this.wireSupabaseChannel(code);
    await this.syncSupabaseDirectory(profile, code);
    this.emit();
    return code;
  }

  async joinRoom(rawCode, profile) {
    const code = (rawCode || '').trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
      throw new Error('El código de sala debe tener 8 caracteres.');
    }
    await this.leaveRoom(false);
    const me = this.getMyParticipant(profile);

    if (this.transport === 'lan') {
      lanChannel.send({ type: 'JOIN_REQ', code, participant: me });
      return code;
    }

    if (this.transport === 'colyseus') {
      this.colyseusClient = new Client(this.colyseusUrl);
      const room = await this.colyseusClient.join('halfball', { code, participant: me });
      this.wireColyseusRoom(room, code, false, me);
      this.emit();
      return code;
    }

    if (!databaseManager.isSupabaseActive) {
      throw new Error('Configura Supabase URL + Anon Key primero.');
    }
    this.active = true;
    this.isHost = false;
    this.roomCode = code;
    this.wireSupabaseChannel(code, me);
    this.emit();
    return code;
  }

  wireColyseusRoom(room, code, isHostGuess, me) {
    this.colyseusRoom = room;
    this.active = true;
    this.isHost = isHostGuess;
    this.roomCode = code;
    this.localSlot = isHostGuess ? 0 : -1;
    this.players = isHostGuess ? { '0': me } : {};

    room.onMessage('assigned_slot', (msg) => {
      this.localSlot = msg.slot;
      this.isHost = Boolean(msg.isHost);
      this.roomCode = msg.code || this.roomCode;
      this.emit();
    });

    room.onMessage('promoted_host', () => {
      this.isHost = true;
      this.emit();
    });

    room.onMessage('room_state', (state) => {
      this.applyRoomStateObj(state);
      this.emit();
    });

    room.onMessage('match_started', (payload) => {
      if (payload?.config) this.roomConfig = { ...this.roomConfig, ...payload.config };
      if (payload?.players) this.players = payload.players;
      this.roomStatus = 'playing';
      if (!this.isHost) this.engineHooks?.onRemoteMatchStart?.(this);
      this.emit();
    });

    room.onMessage('remote_input', (msg) => {
      if (!this.isHost) return;
      this.remoteInputs[msg.slot] = { x: msg.x || 0, y: msg.y || 0 };
      if (msg.actionSeq > (this.lastActionSeq[msg.slot] || 0)) {
        this.lastActionSeq[msg.slot] = msg.actionSeq;
        this.engineHooks?.onRemoteAction?.(msg.slot, msg.action);
      }
    });

    room.onMessage('snapshot', (snap) => {
      if (this.isHost) return;
      this.engineHooks?.onRemoteSnapshot?.(snap, this.players);
    });

    room.onMessage('pong', (msg) => {
      if (msg?.clientTs) {
        this.latencyMs = Math.max(1, Math.round((Date.now() - msg.clientTs) * 0.5));
        this.emit();
      }
    });

    room.onLeave(() => {
      if (this.active) this.leaveRoom(true);
    });

    room.send('sync_me');

    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => {
      if (this.colyseusRoom) {
        this.colyseusRoom.send('ping', { clientTs: Date.now() });
      }
    }, 2500);
  }

  wireSupabaseChannel(code, joiningParticipant = null) {
    const sb = databaseManager.getSupabaseClient();
    if (!sb) return;
    const channel = sb.channel(`halfball-room-${code}`, { config: { broadcast: { self: false } } });
    this.supabaseChannel = channel;

    channel
      .on('broadcast', { event: 'join_req' }, ({ payload }) => {
        if (!this.isHost || this.roomStatus !== 'lobby') return;
        let slot = -1;
        for (let i = 0; i < this.maxPlayers; i++) {
          if (!this.players[String(i)]) { slot = i; break; }
        }
        if (slot < 0) return;
        const leftCount = Object.values(this.players).filter(p => p.team === 'LEFT').length;
        const rightCount = Object.values(this.players).filter(p => p.team === 'RIGHT').length;
        const team = leftCount <= rightCount ? 'LEFT' : 'RIGHT';
        this.players[String(slot)] = { ...payload.participant, team };
        channel.send({ type: 'broadcast', event: 'join_ok', payload: { to: payload.participant.uid, slot, room: this.buildRoomStateObj() } });
        channel.send({ type: 'broadcast', event: 'room_state', payload: this.buildRoomStateObj() });
        this.emit();
      })
      .on('broadcast', { event: 'join_ok' }, ({ payload }) => {
        if (this.isHost || !joiningParticipant || payload.to !== joiningParticipant.uid) return;
        this.localSlot = payload.slot;
        this.applyRoomStateObj(payload.room);
        this.emit();
      })
      .on('broadcast', { event: 'room_state' }, ({ payload }) => {
        if (this.isHost) return;
        const prev = this.roomStatus;
        this.applyRoomStateObj(payload);
        if (prev !== 'playing' && this.roomStatus === 'playing') {
          this.engineHooks?.onRemoteMatchStart?.(this);
        }
        this.emit();
      })
      .on('broadcast', { event: 'swap_team' }, ({ payload }) => {
        if (!this.isHost || this.roomStatus !== 'lobby') return;
        const p = this.players[String(payload.slot)];
        if (p) {
          p.team = p.team === 'LEFT' ? 'RIGHT' : 'LEFT';
          channel.send({ type: 'broadcast', event: 'room_state', payload: this.buildRoomStateObj() });
          this.emit();
        }
      })
      .on('broadcast', { event: 'input' }, ({ payload }) => {
        if (!this.isHost) return;
        this.remoteInputs[payload.slot] = { x: payload.x || 0, y: payload.y || 0 };
        if (payload.actionSeq > (this.lastActionSeq[payload.slot] || 0)) {
          this.lastActionSeq[payload.slot] = payload.actionSeq;
          this.engineHooks?.onRemoteAction?.(payload.slot, payload.action);
        }
      })
      .on('broadcast', { event: 'snapshot' }, ({ payload }) => {
        if (this.isHost) return;
        this.latencyMs = Math.max(1, Date.now() - (payload.ts || Date.now()));
        this.engineHooks?.onRemoteSnapshot?.(payload.snap, this.players);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && !this.isHost && joiningParticipant) {
          channel.send({ type: 'broadcast', event: 'join_req', payload: { participant: joiningParticipant } });
        }
      });

    if (this.isHost) {
      this.heartbeatTimer = setInterval(() => {
        if (this.active && this.isHost && this.isPublic && databaseManager.isSupabaseActive) {
          const mode = GAME_MODES[this.roomConfig.modeIndex] || GAME_MODES[0];
          databaseManager.supabase.upsertPublicServer({
            code: this.roomCode,
            host_id: this.players['0']?.uid,
            host_name: this.players['0']?.name || 'HOST',
            name: this.roomName,
            transport: 'supabase',
            status: this.roomStatus,
            player_count: Object.keys(this.players).length,
            max_players: this.maxPlayers,
            mode_label: `${mode.label} · ${this.roomConfig.withGoalkeeper ? 'GK ON' : 'GK OFF'}`,
            is_public: true
          });
        }
      }, 5000);
    }
  }

  async syncSupabaseDirectory(profile, code) {
    if (!this.isPublic || !databaseManager.isSupabaseActive || !profile?.id) return;
    if (profile.authProvider === 'guest' || String(profile.id).startsWith('local_') || String(profile.id).startsWith('guest_')) return;
    const mode = GAME_MODES[this.roomConfig.modeIndex] || GAME_MODES[0];
    await databaseManager.supabase.upsertPublicServer({
      code,
      host_id: profile.id,
      host_name: profile.username,
      name: this.roomName,
      transport: this.transport,
      ws_url: this.transport === 'colyseus' ? this.colyseusUrl : null,
      status: this.roomStatus,
      player_count: Object.keys(this.players).length,
      max_players: this.maxPlayers,
      mode_label: `${mode.label} · ${this.roomConfig.withGoalkeeper ? 'GK ON' : 'GK OFF'}`,
      is_public: true
    });
  }

  /* ========================================================================
     4. LOBBY ACTIONS & REALTIME GAME SYNC
     ======================================================================== */
  async swapTeam() {
    if (!this.active || this.localSlot < 0 || this.roomStatus !== 'lobby') return;
    if (this.transport === 'colyseus' && this.colyseusRoom) {
      this.colyseusRoom.send('swap_team');
      return;
    }
    const me = this.players[String(this.localSlot)];
    if (!me) return;
    const nextTeam = me.team === 'LEFT' ? 'RIGHT' : 'LEFT';

    if (this.transport === 'lan') {
      if (this.isHost) { me.team = nextTeam; this.broadcastLanState(); this.emit(); }
      else lanChannel.send({ type: 'SWAP_TEAM', code: this.roomCode, slot: this.localSlot });
      return;
    }

    if (this.transport === 'supabase' && this.supabaseChannel) {
      if (this.isHost) {
        me.team = nextTeam;
        this.supabaseChannel.send({ type: 'broadcast', event: 'room_state', payload: this.buildRoomStateObj() });
        this.emit();
      } else {
        this.supabaseChannel.send({ type: 'broadcast', event: 'swap_team', payload: { slot: this.localSlot } });
      }
    }
  }

  async updateHostConfig(partialConfig) {
    this.roomConfig = { ...this.roomConfig, ...partialConfig };
    if (!this.active || !this.isHost) { this.emit(); return; }

    if (this.transport === 'colyseus' && this.colyseusRoom) {
      this.colyseusRoom.send('update_config', partialConfig);
    } else if (this.transport === 'lan') {
      this.broadcastLanState();
      this.emit();
    } else if (this.transport === 'supabase' && this.supabaseChannel) {
      this.supabaseChannel.send({ type: 'broadcast', event: 'room_state', payload: this.buildRoomStateObj() });
      this.emit();
    }
  }

  startLanPing() {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => {
      if (this.active && !this.isHost && this.transport === 'lan') {
        lanChannel.send({ type: 'LAN_PING', code: this.roomCode, t: Date.now() });
      }
    }, 2000);
  }

  async startMatch() {
    if (!this.active || !this.isHost) return;
    this.roomStatus = 'playing';
    this.lastInputDir = '';
    this.remoteInputs = {};
    this.lastSnapshotAt = 0;
    if (this.transport === 'colyseus' && this.colyseusRoom) {
      this.colyseusRoom.send('start_match');
    } else if (this.transport === 'lan') {
      this.broadcastLanState();
      this.emit();
    } else if (this.transport === 'supabase' && this.supabaseChannel) {
      this.supabaseChannel.send({ type: 'broadcast', event: 'room_state', payload: this.buildRoomStateObj() });
      this.emit();
    }
  }

  async finishMatchStatus() {
    if (!this.active || !this.isHost) return;
    this.roomStatus = 'finished';
    if (this.transport === 'colyseus' && this.colyseusRoom) {
      this.colyseusRoom.send('finish_match');
    } else if (this.transport === 'lan') {
      this.broadcastLanState();
    } else if (this.transport === 'supabase' && this.supabaseChannel) {
      this.supabaseChannel.send({ type: 'broadcast', event: 'room_state', payload: this.buildRoomStateObj() });
    }
  }

  sendInput(controls, keysDown, action = null, analogVec = null) {
    if (!this.active || this.isHost || this.localSlot < 0) return;
    let x = 0;
    let y = 0;
    if (controls) {
      if (keysDown.has(controls.left) || keysDown.has('ArrowLeft')) x -= 1;
      if (keysDown.has(controls.right) || keysDown.has('ArrowRight')) x += 1;
      if (keysDown.has(controls.up) || keysDown.has('ArrowUp')) y -= 1;
      if (keysDown.has(controls.down) || keysDown.has('ArrowDown')) y += 1;
    }
    x = Math.max(-1, Math.min(1, x));
    y = Math.max(-1, Math.min(1, y));
    if (x === 0 && y === 0 && analogVec?.active) {
      x = analogVec.x;
      y = analogVec.y;
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    x = Math.round(x * 100) / 100;
    y = Math.round(y * 100) / 100;
    const dirKey = `${x},${y}`;
    const now = performance.now();
    // Never throttle direction changes or discrete actions; only deduplicate unchanged direction heartbeats.
    if (!action && dirKey === this.lastInputDir && now - this.lastInputSentAt < 25) return;
    this.lastInputDir = dirKey;
    this.lastInputSentAt = now;

    if (action) this.actionSeq++;
    const payload = { x, y };
    if (action) {
      payload.action = action;
      payload.actionSeq = this.actionSeq;
    }

    if (this.transport === 'colyseus' && this.colyseusRoom) {
      this.colyseusRoom.send('input', payload);
    } else if (this.transport === 'lan') {
      lanChannel.send({ type: 'INPUT', code: this.roomCode, slot: this.localSlot, ...payload });
    } else if (this.transport === 'supabase' && this.supabaseChannel) {
      this.supabaseChannel.send({ type: 'broadcast', event: 'input', payload: { slot: this.localSlot, ...payload } });
    }
  }

  publishSnapshot(timestamp, engine, forceMeta = false) {
    const minInterval = this.transport === 'lan' ? 16 : (this.transport === 'colyseus' ? 20 : 45);
    if (!this.active || !this.isHost || (!forceMeta && timestamp - this.lastSnapshotAt < minInterval)) return;
    this.lastSnapshotAt = timestamp;
    const snap = engine.serializeSnapshot(Date.now(), forceMeta);

    if (this.transport === 'colyseus' && this.colyseusRoom) {
      this.colyseusRoom.send('snapshot', snap);
    } else if (this.transport === 'lan') {
      lanChannel.send({ type: 'SNAPSHOT', code: this.roomCode, ts: Date.now(), snap });
    } else if (this.transport === 'supabase' && this.supabaseChannel) {
      this.supabaseChannel.send({ type: 'broadcast', event: 'snapshot', payload: { ts: Date.now(), snap } });
    }
  }

  async leaveRoom(notify = true) {
    const wasHost = this.isHost;
    const code = this.roomCode;

    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    if (this.colyseusRoom) {
      const r = this.colyseusRoom;
      this.colyseusRoom = null;
      await r.leave().catch(() => {});
    }

    if (this.supabaseChannel) {
      const ch = this.supabaseChannel;
      this.supabaseChannel = null;
      await ch.unsubscribe().catch(() => {});
    }

    if (this.transport === 'lan') {
      if (wasHost) lanChannel.stopAnnouncing(code);
      else if (this.active && this.localSlot >= 0) lanChannel.send({ type: 'CLIENT_LEAVE', code, slot: this.localSlot });
    }

    if (wasHost && code && databaseManager.isSupabaseActive) {
      await databaseManager.supabase.removePublicServer(code).catch(() => {});
    }

    this.active = false;
    this.isHost = false;
    this.roomCode = null;
    this.localSlot = -1;
    this.players = {};
    this.roomStatus = 'lobby';
    this.remoteInputs = {};
    this.lastActionSeq = {};
    this.lastInputDir = '';
    this.lastSnapshotAt = 0;
    this.latencyMs = 0;
    if (notify) this.emit();
  }
}

export const multiplayer = new MultiplayerManager();
