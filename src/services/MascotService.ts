import * as vscode from 'vscode';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { z } from 'zod';
import { buildWebviewHtml } from '../providers/DashboardProvider';
import {
  BuddySession,
  messageFor,
  type Cue,
  type BuddyAction,
  type DesktopBuddyStatus
} from '../types/mascot';
import type { DevBalanceSettings } from '../types';

const reply = z.object({
  type: z.literal('action'),
  id: z.string().uuid(),
  action: z.enum(['drink', 'dismiss', 'snooze'])
});
function findDesktopApp(extensionPath: string) {
  if (process.platform !== 'win32' || vscode.env.remoteName) return;
  const bundled = path.join(extensionPath, 'dist', 'desktop');
  const source = path.join(extensionPath, 'desktop');
  return [
    { folder: bundled, executable: path.join(bundled, 'electron', 'electron.exe') },
    {
      folder: source,
      executable: path.join(source, 'node_modules', 'electron', 'dist', 'electron.exe')
    }
  ].find(
    ({ folder, executable }) => existsSync(executable) && existsSync(path.join(folder, 'main.cjs'))
  );
}

interface DesktopConnection {
  server: Server;
  startup: NodeJS.Timeout;
  child?: ChildProcess;
  socket?: Socket;
}

export class MascotService implements vscode.WebviewViewProvider {
  private readonly session = new BuddySession();
  private readonly samples = new BuddySession();
  private view?: vscode.WebviewView;
  private pending?: Cue;
  private ready = false;
  private desktop?: DesktopConnection;
  private readonly desktopApp: ReturnType<typeof findDesktopApp>;
  private connected = false;
  private desktopDelivery?: { cue: Cue; timer?: NodeJS.Timeout; fallback: () => void };
  private readonly subscriptions: vscode.Disposable[] = [];
  constructor(
    private context: vscode.ExtensionContext,
    private settings: () => DevBalanceSettings,
    private perform: (action: BuddyAction, cue: Cue) => Promise<void>,
    private onDesktopStateChange: () => void
  ) {
    this.desktopApp = findDesktopApp(context.extensionPath);
    this.subscriptions.push(
      vscode.window.registerWebviewViewProvider('devbalance.buddy', this, {
        webviewOptions: { retainContextWhenHidden: true }
      }),
      vscode.commands.registerCommand('devbalance.previewBuddy', () => this.preview()),
      vscode.commands.registerCommand('devbalance.connectBuddy', () => {
        this.launchDesktop();
      })
    );
  }
  get visible() {
    return !!this.view?.visible;
  }
  get desktopStatus(): DesktopBuddyStatus {
    if (!this.desktopApp) return 'unavailable';
    if (this.connected) return 'connected';
    return this.desktop ? 'connecting' : 'disconnected';
  }
  configure(s: DevBalanceSettings) {
    if (!s.hydration.enabled || s.general.remindersPaused) {
      this.finishDesktopDelivery();
      this.session.current = undefined;
    }
    if (s.buddy.mode !== 'desktop' || !s.buddy.enabled) {
      this.finishDesktopDelivery(this.desktopDelivery?.cue.preview === false);
      this.disconnect();
    }
    if (!s.buddy.enabled || s.general.remindersPaused || !s.hydration.enabled) {
      this.pending = undefined;
      this.send({ type: 'clear' });
    }
  }
  resolveWebviewView(view: vscode.WebviewView) {
    this.view = view;
    this.ready = false;
    const uri = this.context.extensionUri;
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: ['dist', 'assets'].map((folder) => vscode.Uri.joinPath(uri, folder))
    };
    const input = view.webview.onDidReceiveMessage((raw) => {
      if (raw?.type === 'ready') {
        this.ready = true;
        this.flush();
      } else if (raw?.type === 'preview') this.preview();
      else this.receive(raw);
    });
    const visibility = view.onDidChangeVisibility(() => {
      if (view.visible) this.flush();
    });
    view.onDidDispose(() => {
      input.dispose();
      visibility.dispose();
      if (this.view === view) {
        this.view = undefined;
        this.ready = false;
      }
    });
    view.webview.html = buildWebviewHtml(view.webview, uri, 'buddy');
  }
  private receive(raw: unknown) {
    const result = reply.safeParse(raw);
    if (result.success) void this.respond(result.data.id, result.data.action);
  }
  private flush() {
    if (!this.pending || !this.visible || !this.ready) return;
    const cue = this.pending;
    this.pending = undefined;
    void this.view?.webview.postMessage({ type: 'play', cue });
  }
  private send(msg: object) {
    void this.view?.webview.postMessage(msg);
    this.writeDesktop(msg);
  }
  private writeDesktop(msg: object) {
    if (this.connected) this.desktop?.socket?.write(JSON.stringify(msg) + '\n');
  }
  private finishDesktopDelivery(fallback = false) {
    const delivery = this.desktopDelivery;
    if (!delivery) return;
    this.desktopDelivery = undefined;
    clearTimeout(delivery.timer);
    if (fallback) {
      this.writeDesktop({ type: 'clear', id: delivery.cue.id });
      delivery.fallback();
    }
  }
  clearReminder() {
    const cue = this.session.current;
    if (!cue) return;
    this.session.current = undefined;
    if (this.pending?.id === cue.id) this.pending = undefined;
    if (this.desktopDelivery?.cue.id === cue.id) this.finishDesktopDelivery();
    this.send({ type: 'result', id: cue.id, action: 'dismiss' });
  }
  preview() {
    this.start(this.settings(), true);
  }
  start(s: DevBalanceSettings, preview = false, notify?: (cue: Cue) => void) {
    const ta = s.general.language === 'ta';
    const settings = {
      ...s.buddy,
      reducedMotion: s.buddy.reducedMotion || s.appearance.reducedMotion === 'reduce'
    };
    const cue = {
      id: randomUUID(),
      preview,
      ta,
      settings,
      message: messageFor(ta, settings, s.hydration.intervalMinutes),
      snooze: s.hydration.snoozeMinutes,
      amount: s.hydration.defaultGlassMl
    };
    if (!preview) {
      this.finishDesktopDelivery();
      this.samples.current = undefined;
      this.pending = undefined;
    }
    (preview ? this.samples : this.session).current = cue;
    if ((preview || settings.enabled) && settings.mode === 'desktop' && this.launchDesktop()) {
      this.finishDesktopDelivery(this.desktopDelivery?.cue.preview === false);
      this.desktopDelivery = {
        cue,
        fallback: () => {
          if (preview) {
            void vscode.window.showInformationMessage(
              ta
                ? 'VS Code சாளரத்தைச் செயல்படுத்தி மீண்டும் முன்னோட்டத்தைத் தேர்ந்தெடுக்கவும்.'
                : 'Hydration Buddy could not reach the VS Code window. Bring VS Code to the foreground and try Preview again.'
            );
          }
          if (
            !preview &&
            settings.enabled &&
            (settings.autoReveal || this.visible || settings.mode === 'desktop')
          )
            this.reveal(cue.id);
          notify?.(cue);
        }
      };
      this.playDesktopCue();
    } else {
      if (
        preview ||
        (settings.enabled && (settings.autoReveal || this.visible || settings.mode === 'desktop'))
      )
        this.reveal(cue.id);
      notify?.(cue);
    }
    return cue;
  }
  reveal(id: string) {
    const cue = [this.session.current, this.samples.current].find((c) => c?.id === id);
    if (!cue || (!cue.preview && !this.settings().buddy.enabled)) return;
    this.pending = cue;
    if (this.visible) this.flush();
    else if (this.view) this.view.show(true);
    else void vscode.commands.executeCommand('devbalance.buddy.focus', { preserveFocus: true });
  }
  async respond(id: string, action: BuddyAction) {
    const cue = this.session.claim(id) ?? this.samples.claim(id);
    if (!cue) return;
    if (this.desktopDelivery?.cue.id === id) this.finishDesktopDelivery();
    if (this.pending?.id === id) this.pending = undefined;
    try {
      if (!cue.preview) await this.perform(action, cue);
      this.send({ type: 'result', id, action });
    } catch (error) {
      this.send({ type: 'result', id, action: 'dismiss' });
      void vscode.window.showErrorMessage('Hydration Buddy: ' + String(error));
    }
  }
  private playDesktopCue() {
    const delivery = this.desktopDelivery;
    if (!this.connected || !delivery || delivery.timer) return;
    const { cue } = delivery;
    delivery.timer = setTimeout(
      () => this.finishDesktopDelivery(true),
      (cue.settings.walkSeconds / cue.settings.speed + 5) * 1000
    );
    this.writeDesktop({ type: 'play', cue });
  }

  private launchDesktop(): boolean {
    if (this.desktop) return true;
    if (!this.desktopApp) return false;

    const { executable, folder } = this.desktopApp;
    const pipe = '\\\\.\\pipe\\devbalance-buddy-' + randomUUID();
    const server = createServer();
    const close = () => {
      if (this.desktop === desktop) {
        this.disconnect();
        this.finishDesktopDelivery(true);
      }
    };
    const desktop: DesktopConnection = { server, startup: setTimeout(close, 15_000) };
    this.desktop = desktop;
    this.onDesktopStateChange();
    server.once('error', close);
    server.on('connection', (socket) => {
      if (this.desktop !== desktop || desktop.socket) {
        socket.destroy();
        return;
      }
      desktop.socket = socket;
      server.close();
      socket.once('error', close);
      socket.once('close', close);
      const reader = createInterface({ input: socket });
      reader.on('line', (line) => {
        if (this.desktop !== desktop) return;
        if (line === 'ready') {
          clearTimeout(desktop.startup);
          this.connected = true;
          this.playDesktopCue();
          this.onDesktopStateChange();
          return;
        }
        try {
          const message = JSON.parse(line);
          if (message?.type === 'notified' && message.id === this.desktopDelivery?.cue.id) {
            this.finishDesktopDelivery();
          } else {
            this.receive(message);
          }
        } catch {
          /* Ignore malformed helper messages. */
        }
      });
    });
    server.listen(pipe, () => {
      if (this.desktop !== desktop) return;
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        DEVBALANCE_BUDDY_PIPE: pipe,
        DEVBALANCE_BUDDY_WEBVIEW: path.join(
          this.context.extensionPath,
          'dist',
          'webview',
          'index.html'
        )
      };
      delete env.ELECTRON_RUN_AS_NODE;
      const child = spawn(executable, [folder], { windowsHide: true, stdio: 'ignore', env });
      desktop.child = child;
      child.once('error', close);
      child.once('exit', close);
    });
    return true;
  }
  private disconnect() {
    const desktop = this.desktop;
    this.desktop = undefined;
    this.connected = false;
    if (!desktop) return;
    clearTimeout(desktop.startup);
    if (desktop.server.listening) desktop.server.close();
    desktop.socket?.end();
    if (desktop.child && desktop.child.exitCode === null) {
      const child = desktop.child;
      const stop = setTimeout(() => child.kill(), 2000);
      stop.unref();
      child.once('close', () => clearTimeout(stop));
    }
    this.onDesktopStateChange();
  }
  dispose() {
    this.finishDesktopDelivery();
    this.disconnect();
    for (const item of this.subscriptions.splice(0)) item.dispose();
  }
}
