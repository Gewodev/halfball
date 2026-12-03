import { spawn } from 'node:child_process';
import os from 'node:os';

function getLanIps() {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal) ips.push(iface.address);
    }
  }
  return ips;
}

const ips = getLanIps();
console.log('===================================================================');
console.log(' HALFBALL v2.1 - ENTORNO COMPLETO (VITE + COLYSEUS 10v10 + LAN)');
console.log('===================================================================');
console.log(' Local Browser : http://localhost:3000');
if (ips.length) {
  console.log(` LAN Wi-Fi URL : http://${ips[0]}:3000  (Comparte esto en tu red!)`);
  console.log(` Colyseus LAN  : ws://${ips[0]}:2567`);
}
console.log('===================================================================\n');

const isWin = process.platform === 'win32';
const pnpmBin = isWin ? 'pnpm.cmd' : 'pnpm';

const serverProc = spawn(pnpmBin, ['--dir', 'server', 'run', 'start'], { stdio: 'inherit', shell: isWin });
const clientProc = spawn(pnpmBin, ['run', 'dev'], { stdio: 'inherit', shell: isWin });

const shutdown = () => {
  serverProc.kill();
  clientProc.kill();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
