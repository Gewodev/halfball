// Prueba opcional sobre dist/mandos con dos navegadores móviles simulados.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

if (!process.argv[2]) throw new Error('Uso: node scripts/test-mandos.mjs <ruta al SDK v0.40.5>');
const sdk = file => import(pathToFileURL(resolve(process.argv[2], file)));
const fromSDK = createRequire(resolve(process.argv[2], 'package.json'));
const qr = fromSDK('qrcode');
const decode = fromSDK('jsqr');
const { PNG } = fromSDK('pngjs');
const { networkRelay } = await sdk('tests/network-relay-fixture.mjs');
const { withControllerTest, waitFor } = await sdk('testing/index.mjs');
const relay = await networkRelay();
const server = createServer(async (req, res) => {
  const path = req.url;
  if (!/^\/(mandos\.html|(src|sdk)\/(\w+\/)*[\w-]+\.(m?js|css))$/.test(path)) {
    return res.writeHead(404).end();
  }
  const socket = relay.origin.replace('http:', 'ws:');
  res.setHeader('Content-Security-Policy',
    `default-src 'self'; connect-src 'self' ${socket}; style-src 'self' 'unsafe-inline'; img-src 'self' data:`);
  res.setHeader('Content-Type', path.endsWith('.html') ? 'text/html' : path.endsWith('.css') ? 'text/css' : 'text/javascript');
  try {
    res.end(await readFile('dist/mandos' + path));
  } catch {
    res.writeHead(404).end();
  }
});

try {
  const qrSVG = await qr.toString(relay.created.joinURL, { type: 'svg' });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  await withControllerTest({}, async driver => {
    const page = await driver.openPage(`http://127.0.0.1:${server.address().port}/mandos.html`);
    await page.waitFor('document.querySelector("#seats button")');
    assert.equal(await page.evaluate('performance.getEntriesByType("resource").some(r => r.name.includes("/sdk/"))'), false);

    // Observar el motor sin exponerlo en el juego. Solo se sustituye el alta HTTP de la sala.
    await page.evaluate(`(async () => {
      const { GameEngine } = await import('/src/engine/simulation.js');
      const start = GameEngine.prototype.startMatch;
      GameEngine.prototype.startMatch = function(...args) {
        window.match = this.state;
        return start.apply(this, args);
      };
      window.fetch = async (url, options) => {
        if (url !== 'https://controller.plus/relay/api/rooms' || options.method !== 'POST') throw Error('Solicitud inesperada');
        return Response.json(${JSON.stringify({ ...relay.created, qrSVG })});
      };
    })()`);
    const join = async index => {
      await page.evaluate(`[...document.querySelectorAll('#seats button')].find(b => b.textContent === 'Conectar J${index}').click()`);
      await page.waitFor('!document.querySelector("#invite").hidden');
      const clip = await page.evaluate(`(async () => {
        const img = document.querySelector('#qr');
        await img.decode();
        const { x, y, width, height } = img.getBoundingClientRect();
        return { x, y, width, height, scale: 1 };
      })()`);
      const shot = await page.send('Page.captureScreenshot', { format: 'png', clip });
      const image = PNG.sync.read(Buffer.from(shot.data, 'base64'));
      const scan = decode(new Uint8ClampedArray(image.data), image.width, image.height);
      assert.ok(scan && scan.data === relay.created.joinURL, 'QR local ilegible o incorrecto');
      const phone = await driver.openPhone(scan.data, { name: 'Sol', orientation: 'landscape' });
      await phone.ready();
      await waitFor(async () => (await phone.snapshot()).view?.playerLabel?.startsWith('J' + index));
      return phone;
    };
    const tap = async (phone, id) => {
      await waitFor(async () => (await phone.controls()).some(c => c.id === id));
      await phone.tap(id);
    };
    const a = await join(1);
    const b = await join(2);
    assert.notEqual((await a.snapshot()).view.playerColor, (await b.snapshot()).view.playerColor);
    await tap(b, 'duo');
    await tap(a, '1V1');
    await tap(b, 'p2-start');
    await page.waitFor('window.match?.players.length === 2');
    for (const phone of [a, b]) await waitFor(async () => (await phone.snapshot()).view.kind === 'gamepad');
    await Promise.all([a.stick(1, 0), b.stick(0, -1)]);
    await page.waitFor('match.ball.owner === match.players[0] && match.players[1].y < 290');
    await a.press('face.south');
    await page.waitFor('match.players[0].kickCharging');
    await a.disconnect();
    await page.waitFor('!match.players[0].localStick && !match.players[0].kickCharging');
    assert.ok(await page.evaluate('match.ball.owner === match.players[0] && match.players[1].localStick.y < -0.9'));
    await a.release();
    await b.release();
    await a.reconnect();
    await waitFor(async () => (await a.snapshot()).view?.playerLabel === 'J1 / MANDO A' && (await a.snapshot()).connected);
    await tap(a, 'menu.start');
    await tap(b, 'pause-exit');
    await page.waitFor('match.screen === "IDLE" && !document.querySelector("#manage").textContent.includes("MANDO")');
    for (const client of [page, a, b]) assert.deepEqual(client.errors(), []);
    console.log('OK: 1v1, carga, corte, reconexión y salida');
  });
} finally {
  server.closeAllConnections();
  server.close();
  await relay.close();
}
