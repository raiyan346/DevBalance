const { app, BrowserWindow, ipcMain, screen } = require('electron');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const path = require('node:path');
let win,
  tracking,
  cue,
  expiry,
  displayed = false;
function stop() {
  clearTimeout(expiry);
  tracking?.kill();
  tracking = undefined;
  cue = undefined;
  displayed = false;
  if (win && !win.isDestroyed()) {
    win.webContents.send('cue', { type: 'clear' });
    win.hide();
    win.setIgnoreMouseEvents(true, { forward: true });
  }
}
function show(packet) {
  stop();
  cue = packet.cue;
  expiry = setTimeout(
    stop,
    1000 * (cue.settings.bubbleSeconds + (2 * cue.settings.walkSeconds) / cue.settings.speed + 12)
  );
  const tracker = (tracking = spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      require('node:fs').readFileSync(path.join(__dirname, 'bounds.ps1'), 'utf8')
    ],
    {
      windowsHide: true,
      env: { ...process.env, BUDDY_BACKGROUND: cue.settings.hideInactive ? '0' : '1' }
    }
  ));
  tracker.on('error', () => app.quit());
  tracker.on('exit', () => {
    if (tracking === tracker) app.quit();
  });
  createInterface({ input: tracker.stdout }).on('line', (line) => {
    if (tracker !== tracking) return;
    if (line === 'minimized' || (line === 'inactive' && cue.settings.hideInactive)) {
      win.hide();
      return;
    }
    const values = line.split(',').map(Number);
    if (values.length !== 4 || !values.every(Number.isFinite)) return;
    const [x, y, width, height] = values;
    const r = screen.screenToDipRect(null, { x, y, width, height });
    const h = Math.min(370, r.height);
    win.setBounds({
      x: r.x,
      y: r.y + r.height - h,
      width: r.width,
      height: h
    });
    if (!win.isVisible()) win.showInactive();
    if (!displayed) {
      displayed = true;
      win.webContents.send('cue', packet);
    }
  });
}
app
  .whenReady()
  .then(async () => {
    win = new BrowserWindow({
      show: false,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      focusable: false,
      skipTaskbar: true,
      hasShadow: false,
      resizable: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.setIgnoreMouseEvents(true, { forward: true });
    ipcMain.on('hit', (event, hit) => {
      if (event.sender === win.webContents) win.setIgnoreMouseEvents(!hit, { forward: true });
    });
    ipcMain.on('buddy', (event, msg) => {
      if (event.sender !== win.webContents) return;
      if (msg.type === 'ready') process.stdout.write('ready\n');
      if (!cue || msg.id !== cue.id) return;
      if (msg.type === 'finished') stop();
      if (msg.type === 'action' || (msg.type === 'notified' && win.isVisible())) {
        process.stdout.write(JSON.stringify(msg) + '\n');
      }
    });
    const input = createInterface({ input: process.stdin });
    input.on('close', () => app.quit());
    input.on('line', (line) => {
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (msg.type === 'play') show(msg);
      else if (msg.type === 'clear' && (!msg.id || msg.id === cue?.id)) {
        stop();
      } else if (msg.type === 'result' && msg.id === cue?.id) win.webContents.send('cue', msg);
    });
    await win.loadFile(process.argv[2], { hash: 'desktop-buddy' });
  })
  .catch(() => app.quit());
app.on('before-quit', stop);
