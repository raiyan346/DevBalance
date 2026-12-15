import * as vscode from 'vscode';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { z } from 'zod';
import { buildWebviewHtml } from '../providers/DashboardProvider';
import { BuddySession, messageFor, type Cue, type BuddyAction } from '../types/mascot';
import type { DevBalanceSettings } from '../types';

const reply = z.object({
  type: z.literal('action'),
  id: z.string().uuid(),
  action: z.enum(['drink', 'dismiss', 'snooze'])
});
export class MascotService implements vscode.WebviewViewProvider {
  private readonly session = new BuddySession();
  private readonly samples = new BuddySession();
  private view?: vscode.WebviewView;
  private pending?: Cue;
  private ready = false;
  private desktop?: ChildProcessWithoutNullStreams;
  private connected = false;
  private readonly subscriptions: vscode.Disposable[] = [];
  constructor(
    private context: vscode.ExtensionContext,
    private settings: () => DevBalanceSettings,
    private perform: (action: BuddyAction, cue: Cue) => Promise<void>
  ) {
    this.subscriptions.push(
      vscode.window.registerWebviewViewProvider('devbalance.buddy', this),
      vscode.commands.registerCommand('devbalance.previewBuddy', () => this.preview()),
      vscode.commands.registerCommand('devbalance.connectBuddy', () => this.connect())
    );
  }
  get visible() {
    return !!this.view?.visible;
  }
  configure(s: DevBalanceSettings) {
    if (!s.buddy.enabled || s.general.remindersPaused || !s.hydration.enabled) {
      this.pending = undefined;
      this.send({ type: 'clear' });
      if (!s.hydration.enabled || s.general.remindersPaused) this.session.current = undefined;
    }
    if (s.buddy.mode !== 'desktop' || !s.buddy.enabled) this.disconnect();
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
      else this.ready = false;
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
    if (this.connected) this.desktop?.stdin.write(JSON.stringify(msg) + '\n');
  }
  preview() {
    this.start(this.settings(), true);
  }
  start(s: DevBalanceSettings, preview = false) {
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
    (preview ? this.samples : this.session).current = cue;
    if (!preview) {
      this.samples.current = undefined;
      this.pending = undefined;
    }
    if (!preview && !settings.enabled) return cue;
    if (settings.mode === 'desktop' && this.connected) {
      this.desktop?.stdin.write(JSON.stringify({ type: 'play', cue }) + '\n');
    } else if (preview || settings.autoReveal || this.visible) this.reveal(cue.id);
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
    if (process.platform !== 'win32' || vscode.env.remoteName) {
      void vscode.window.showInformationMessage(
        'Desktop Buddy requires local Windows. Using the native panel.'
      );
      return;
    }
    if (this.desktop) return;
    const selected = await vscode.window.showOpenDialog({
      canSelectFolders: true,
      canSelectFiles: false,
      canSelectMany: false,
      openLabel: 'Choose trusted DevBalance desktop folder'
    });
    if (!selected?.length) return;
    const folder = selected[0].fsPath;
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
      path.join(folder, 'node_modules/electron/dist/electron.exe'),
      [folder, path.join(this.context.extensionPath, 'dist/webview/index.html')],
      { windowsHide: true, env }
    );
    this.desktop = child;
    child.stderr.resume();
    child.stdin.on('error', () => this.disconnect());
    const reader = createInterface({ input: child.stdout });
    reader.on('line', (line) => {
      if (child !== this.desktop) return;
      if (line === 'ready') {
        this.connected = true;
        void vscode.window.showInformationMessage(
          'Desktop Buddy connected. Select Desktop in Hydration Buddy settings.'
        );
        return;
      }
      try {
        this.receive(JSON.parse(line));
      } catch {
        /* Ignore Electron diagnostics. */
      }
    });
    const close = () => {
      reader.close();
      if (this.desktop === child) {
        this.connected = false;
        this.desktop = undefined;
        void vscode.window.showInformationMessage(
          'Desktop Buddy unavailable. Using native reminders.'
        );
      }
    };
    child.once('error', close);
    child.once('exit', close);
  }
  private disconnect() {
    const child = this.desktop;
    this.desktop = undefined;
    this.connected = false;
    child?.stdin.end();
    child?.kill();
  }
  dispose() {
    this.disconnect();
    for (const item of this.subscriptions.splice(0)) item.dispose();
  }
}
