import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npxBin = isWin ? 'npx.cmd' : 'npx';

const ext = spawn(process.execPath, ['esbuild.config.mjs', '--watch'], {
  stdio: 'inherit'
});

const webview = spawn(npxBin, ['vite', 'build', '--watch', '--config', 'webview/vite.config.ts'], {
  stdio: 'inherit',
  shell: isWin
});

function shutdown() {
  ext.kill();
  webview.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
