const { app, BrowserWindow, ipcMain, screen } = require('electron');
const { spawn } = require('node:child_process');
const { createConnection } = require('node:net');
const { createInterface } = require('node:readline');
const path = require('node:path');
let win,
  tracking,
  cue,
  expiry,
  displayed = false,
  actionArea,
  mouseTimer,
  acceptsMouse = false;

function updateMouseInput() {
  let inside = false;
  if (actionArea && win.isVisible()) {
    const cursor = screen.getCursorScreenPoint();
    const bounds = win.getContentBounds();
    const x = cursor.x - bounds.x;
    const y = cursor.y - bounds.y;
    const area = actionArea;
    inside = x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height;
  }
  if (inside !== acceptsMouse) {
    acceptsMouse = inside;
    win.setIgnoreMouseEvents(!inside);
  }
}

function setActionArea(area) {
  actionArea = area;
  if (area) mouseTimer ??= setInterval(updateMouseInput, 16);
  else {
    clearInterval(mouseTimer);
    mouseTimer = undefined;
  }
  if (win && !win.isDestroyed()) updateMouseInput();
}

function stop() {
  clearTimeout(expiry);
  setActionArea(undefined);
  tracking?.kill();
  tracking = undefined;
  cue = undefined;
  displayed = false;
  if (win && !win.isDestroyed()) {
    win.webContents.send('cue', { type: 'clear' });
    win.hide();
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
      '-EncodedCommand',
      Buffer.from(
        require('node:fs').readFileSync(path.join(__dirname, 'bounds.ps1'), 'utf8'),
        'utf16le'
      ).toString('base64')
    ],
    {
      windowsHide: true,
      env: { ...process.env, BUDDY_BACKGROUND: cue.settings.hideInactive ? '0' : '1' }
    }
  ));
  tracker.stderr.pipe(process.stderr);
  tracker.on('error', (error) => {
    console.error(error);
    app.quit();
  });
  tracker.on('exit', () => {
    if (tracking === tracker) app.quit();
  });
  createInterface({ input: tracker.stdout }).on('line', (line) => {
    if (tracker !== tracking) return;
    if (line === 'minimized' || (line === 'inactive' && cue.settings.hideInactive)) {
      win.hide();
      updateMouseInput();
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
    updateMouseInput();
    if (!displayed) {
      displayed = true;
      win.webContents.send('cue', packet);
    }
  });
}
app
  .whenReady()
  .then(async () => {
    const { DEVBALANCE_BUDDY_PIPE: pipe, DEVBALANCE_BUDDY_WEBVIEW: webview } = process.env;
    if (!pipe || !webview) throw new Error('Missing Hydration Buddy connection details');
    const channel = createConnection(pipe);
    channel.once('error', (error) => {
      console.error(error);
      app.exit(1);
    });
    channel.once('close', () => app.quit());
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
    win.setIgnoreMouseEvents(true);
    ipcMain.on('buddy', (event, msg) => {
      if (event.sender !== win.webContents) return;
      if (msg.type === 'ready') channel.write('ready\n');
      if (!cue || msg.id !== cue.id) return;
      if (msg.type === 'action-area') {
        const area = msg.area;
        setActionArea(
          area &&
            [area.x, area.y, area.width, area.height].every(Number.isFinite) &&
            area.width > 0 &&
            area.height > 0
            ? area
            : undefined
        );
      }
      if (msg.type === 'finished') stop();
      if (msg.type === 'action' || (msg.type === 'notified' && win.isVisible())) {
        channel.write(JSON.stringify(msg) + '\n');
      }
    });
    const input = createInterface({ input: channel });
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
    await win.loadFile(webview, { hash: 'desktop-buddy' });
  })
  .catch((error) => {
    console.error(error);
    app.exit(1);
  });
app.on('before-quit', stop);
