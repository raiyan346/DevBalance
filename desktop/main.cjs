const { app, BrowserWindow, ipcMain, screen } = require('electron');
const { spawn } = require('node:child_process');
const { createConnection } = require('node:net');
const { createInterface } = require('node:readline');
const path = require('node:path');
let win,
  prompt,
  channel,
  tracking,
  cue,
  expiry,
  displayed = false,
  actionArea,
  promptShown = false,
  actionSubmitted = false,
  quitting = false;

function positionWindow(window, bounds) {
  const current = window.getBounds();
  if (Object.keys(bounds).some((key) => bounds[key] !== current[key])) window.setBounds(bounds);
}

function updatePrompt() {
  if (!prompt || prompt.isDestroyed()) return;
  if (!cue || !actionArea || actionSubmitted || !win.isVisible()) {
    prompt.hide();
    return;
  }
  const { x, y } = win.getContentBounds();
  positionWindow(prompt, {
    x: x + Math.floor(actionArea.x),
    y: y + Math.floor(actionArea.y),
    width: Math.ceil(actionArea.width),
    height: Math.ceil(actionArea.height)
  });
  if (!promptShown) prompt.webContents.send('cue', { type: 'play', cue });
  if (!prompt.isVisible()) {
    prompt.showInactive();
    prompt.moveTop();
  }
  if (!promptShown) {
    promptShown = true;
    channel.write(JSON.stringify({ type: 'notified', id: cue.id }) + '\n');
  }
}

function submitAction(action) {
  if (!cue || actionSubmitted || !prompt.isVisible()) return;
  actionSubmitted = true;
  updatePrompt();
  win.webContents.send('cue', { type: 'working', id: cue.id });
  channel.write(JSON.stringify({ type: 'action', id: cue.id, action }) + '\n');
}

function stop() {
  clearTimeout(expiry);
  actionArea = undefined;
  promptShown = false;
  actionSubmitted = false;
  if (prompt && !prompt.isDestroyed()) {
    prompt.hide();
    prompt.webContents.send('cue', { type: 'clear' });
  }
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
      env: {
        ...process.env,
        BUDDY_BACKGROUND: cue.settings.hideInactive ? '0' : '1',
        BUDDY_OVERLAY_PID: String(process.pid)
      }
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
      updatePrompt();
      return;
    }
    const values = line.split(',').map(Number);
    if (values.length !== 4 || !values.every(Number.isFinite)) return;
    const [x, y, width, height] = values;
    const r = screen.screenToDipRect(null, { x, y, width, height });
    const h = Math.min(370, r.height);
    positionWindow(win, {
      x: r.x,
      y: r.y + r.height - h,
      width: r.width,
      height: h
    });
    if (!win.isVisible()) win.showInactive();
    updatePrompt();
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
    channel = createConnection(pipe);
    channel.once('error', (error) => {
      console.error(error);
      app.exit(1);
    });
    channel.once('close', () => app.quit());
    const windowOptions = {
      show: false,
      frame: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    };
    win = new BrowserWindow({
      ...windowOptions,
      transparent: true,
      focusable: false,
      hasShadow: false
    });
    prompt = new BrowserWindow({
      ...windowOptions,
      parent: win,
      backgroundColor: '#112c2a'
    });
    for (const window of [win, prompt]) {
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      window.webContents.on('will-navigate', (event) => event.preventDefault());
    }
    win.setIgnoreMouseEvents(true);
    prompt.on('close', (event) => {
      if (quitting) return;
      event.preventDefault();
      submitAction('dismiss');
    });
    const ready = new Set();
    ipcMain.on('buddy', (event, msg) => {
      const fromStage = event.sender === win.webContents;
      const fromPrompt = event.sender === prompt.webContents;
      if (!fromStage && !fromPrompt) return;
      if (msg.type === 'ready') {
        ready.add(event.sender);
        if (ready.size === 2) channel.write('ready\n');
        return;
      }
      if (!cue || msg.id !== cue.id) return;
      if (fromStage && msg.type === 'action-area') {
        const area = msg.area;
        actionArea =
          area &&
          [area.x, area.y, area.width, area.height].every(Number.isFinite) &&
          area.width > 0 &&
          area.height > 0
            ? area
            : undefined;
        updatePrompt();
      } else if (fromStage && msg.type === 'finished') {
        stop();
      } else if (
        fromPrompt &&
        msg.type === 'action' &&
        ['drink', 'snooze', 'dismiss'].includes(msg.action)
      ) {
        submitAction(msg.action);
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
    await Promise.all([
      win.loadFile(webview, { hash: 'desktop-buddy' }),
      prompt.loadFile(webview, { hash: 'desktop-buddy-prompt' })
    ]);
  })
  .catch((error) => {
    console.error(error);
    app.exit(1);
  });
app.on('before-quit', () => {
  quitting = true;
  stop();
});
