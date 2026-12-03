import http from 'node:http';
import os from 'node:os';
import express from 'express';
import cors from 'cors';
import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { HalfBallRoom } from './rooms/HalfBallRoom.mjs';

const PORT = Number(process.env.PORT || 2567);

function getLocalLanIps() {
  const ips = [];
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return [...new Set(ips)];
}

export function createHalfBallServer() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      engine: 'colyseus',
      maxPlayersPerRoom: 20,
      port: PORT
    });
  });

  app.get('/api/lan-info', (_req, res) => {
    const lanIps = getLocalLanIps();
    res.json({
      port: PORT,
      lanIps,
      suggestedClientUrls: lanIps.map(ip => `http://${ip}:3000`),
      suggestedWsUrls: lanIps.map(ip => `ws://${ip}:${PORT}`)
    });
  });

  app.get('/api/rooms', async (_req, res) => {
    try {
      const rooms = await matchMaker.query({ name: 'halfball' });
      const list = rooms
        .filter(r => r.metadata?.isPublic !== false && r.metadata?.status === 'lobby')
        .map(r => ({
          roomId: r.roomId,
          code: r.metadata?.code || r.roomId,
          name: r.metadata?.name || 'SALA HALFBALL',
          hostName: r.metadata?.hostName || 'HOST',
          status: r.metadata?.status || 'lobby',
          playerCount: r.clients || r.metadata?.playerCount || 1,
          maxPlayers: r.maxClients || r.metadata?.maxPlayers || 20,
          modeLabel: r.metadata?.modeLabel || '10v10'
        }));
      res.json({ rooms: list });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  const httpServer = http.createServer(app);
  const gameServer = new Server({
    transport: new WebSocketTransport({ server: httpServer })
  });

  gameServer.define('halfball', HalfBallRoom).filterBy(['code']);

  return { app, httpServer, gameServer };
}

const isEntry = Boolean(process.argv[1]) && (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('index.mjs'));
if (isEntry) {
  const { gameServer } = createHalfBallServer();
  gameServer.listen(PORT).then(() => {
    const ips = getLocalLanIps();
    console.log(`[HalfBall Colyseus Server] Listening on ws://localhost:${PORT} (max 20 players/room)`);
    if (ips.length) {
      console.log(`[HalfBall LAN Wi-Fi] Share client URL: http://${ips[0]}:3000 | WS: ws://${ips[0]}:${PORT}`);
    }
  });
}
