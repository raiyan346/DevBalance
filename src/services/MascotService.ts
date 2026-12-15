import * as vscode from 'vscode';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';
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
const electronPath = (folder: string) =>
  path.join(folder, 'node_modules/electron/dist/electron.exe');

export class MascotService implements vscode.WebviewViewProvider {
  private readonly session = new BuddySession();
  private readonly samples = new BuddySession();
  private view?: vscode.WebviewView;
  private pending?: Cue;
  private ready = false;
  private desktop?: ChildProcessWithoutNullStreams;
  private connected = false;
  private desktopDelivery?: { id: string; timer: NodeJS.Timeout; fallback: () => void };
  private readonly subscriptions: vscode.Disposable[] = [];
  constructor(
    private context: vscode.ExtensionContext,
    private settings: () => DevBalanceSettings,
    private perform: (action: BuddyAction, cue: Cue) => Promise<void>,
    private onDesktopStateChange: () => void
  ) {
    this.subscriptions.push(
      vscode.window.registerWebviewViewProvider('devbalance.buddy', this, {
        webviewOptions: { retainContextWhenHidden: true }
      }),
      vscode.commands.registerCommand('devbalance.previewBuddy', () => this.preview()),
      vscode.commands.registerCommand('devbalance.connectBuddy', () => this.connect())
    );
  }
  get visible() {
    return !!this.view?.visible;
  }
  get desktopStatus(): DesktopBuddyStatus {
    if (process.platform !== 'win32' || vscode.env.remoteName) return 'unavailable';
    if (this.connected) return 'connected';
    return this.desktop ? 'connecting' : 'disconnected';
  }
  configure(s: DevBalanceSettings) {
    if (!s.hydration.enabled || s.general.remindersPaused) {
      this.finishDesktopDelivery();
      this.session.current = undefined;
    }
    if (s.buddy.mode !== 'desktop' || !s.buddy.enabled) {
      this.finishDesktopDelivery(true);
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
    if (this.connected) this.desktop?.stdin.write(JSON.stringify(msg) + '\n');
  }
  private finishDesktopDelivery(fallback = false) {
    const delivery = this.desktopDelivery;
    if (!delivery) return;
    this.desktopDelivery = undefined;
    clearTimeout(delivery.timer);
    if (fallback) {
      this.writeDesktop({ type: 'clear', id: delivery.id });
      delivery.fallback();
    }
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
    if ((preview || settings.enabled) && settings.mode === 'desktop' && this.connected) {
      this.finishDesktopDelivery(true);
      if (notify) {
        this.desktopDelivery = {
          id: cue.id,
          timer: setTimeout(
            () => this.finishDesktopDelivery(true),
            (settings.walkSeconds / settings.speed + 5) * 1000
          ),
          fallback: () => notify(cue)
        };
      }
      this.writeDesktop({ type: 'play', cue });
    } else {
      if (preview || (settings.enabled && (settings.autoReveal || this.visible)))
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
    if (this.desktopDelivery?.id === id) this.finishDesktopDelivery();
    if (this.pending?.id === id) this.pending = undefined;
    try {
      if (!cue.preview) await this.perform(action, cue);
      this.send({ type: 'result', id, action });
    } catch (error) {
      this.send({ type: 'result', id, action: 'dismiss' });
      void vscode.window.showErrorMessage('Hydration Buddy: ' + String(error));
    }
  }
  private async connect() {
    if (this.desktopStatus === 'unavailable') {
      void vscode.window.showInformationMessage(
        'Desktop Buddy requires local Windows. Using the native panel.'
      );
      return;
    }
    if (this.desktop) return;
    const local = path.join(this.context.extensionPath, 'desktop');
    const folder = existsSync(electronPath(local))
      ? local
      : (
          await vscode.window.showOpenDialog({
            canSelectFolders: true,
            canSelectFiles: false,
            canSelectMany: false,
            openLabel: 'Choose DevBalance desktop folder'
          })
        )?.[0]?.fsPath;
    if (!folder) return;
    if (!existsSync(electronPath(folder)) || !existsSync(path.join(folder, 'main.cjs'))) {
      void vscode.window.showErrorMessage(
        'Desktop Buddy could not find Electron. Run npm ci --prefix desktop in the DevBalance source folder, then connect again.'
      );
      return;
    }
    if (
      (await vscode.window.showWarningMessage(
        'Run Electron and the desktop companion from ' +
          folder +
          '? Only run code you trust. It reads foreground window bounds for positioning.',
        { modal: true },
        'Launch'
      )) !== 'Launch'
    )
      return;
    if (this.desktop) return;
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(
      electronPath(folder),
      [folder, path.join(this.context.extensionPath, 'dist/webview/index.html')],
      { windowsHide: true, env }
    );
    this.desktop = child;
    this.onDesktopStateChange();
    child.stderr.resume();
    const reader = createInterface({ input: child.stdout });
    reader.on('line', (line) => {
      if (child !== this.desktop) return;
      if (line === 'ready') {
        clearTimeout(startup);
        this.connected = true;
        this.onDesktopStateChange();
        return;
      }
      try {
        const msg = JSON.parse(line);
        if (msg?.type === 'notified' && msg.id === this.desktopDelivery?.id) {
          this.finishDesktopDelivery();
        } else {
          this.receive(msg);
        }
      } catch {
        /* Ignore Electron diagnostics. */
      }
    });
    const close = () => {
      clearTimeout(startup);
      reader.close();
      if (this.desktop === child) {
        this.disconnect();
        this.finishDesktopDelivery(true);
        void vscode.window.showInformationMessage(
          'Desktop Buddy unavailable. Using native reminders.'
        );
      }
    };
    const startup = setTimeout(close, 15_000);
    child.stdin.on('error', close);
    child.once('error', close);
    child.once('exit', close);
  }
  private disconnect() {
    const child = this.desktop;
    this.desktop = undefined;
    this.connected = false;
    child?.stdin.end();
    child?.kill();
    if (child) this.onDesktopStateChange();
  }
  dispose() {
    this.finishDesktopDelivery();
    this.disconnect();
    for (const item of this.subscriptions.splice(0)) item.dispose();
  }
}
