import * as vscode from 'vscode';
import type { DevBalanceRuntime } from '../core/DevBalanceRuntime';
import { buildWebviewHtml } from './DashboardProvider';

export class AnalyticsProvider {
  private panel: vscode.WebviewPanel | null = null;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly runtime: DevBalanceRuntime
  ) {}

  show(): void {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.One);
      void this.panel.webview.postMessage({
        type: 'snapshot',
        payload: this.runtime.getSnapshot()
      });
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      'devbalance.analyticsPanel',
      'DevBalance Analytics',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: false,
        localResourceRoots: [
          vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview'),
          vscode.Uri.joinPath(this.extensionUri, 'assets')
        ]
      }
    );

    panel.iconPath = vscode.Uri.joinPath(this.extensionUri, 'assets', 'icon.png');
    panel.webview.html = buildWebviewHtml(panel.webview, this.extensionUri, 'analytics');

    const msgSub = panel.webview.onDidReceiveMessage((raw) => {
      void this.runtime.handleWebviewMessage(raw, panel.webview);
    });

    const runtimeSub = this.runtime.onDidSendMessage((msg) => {
      void panel.webview.postMessage(msg);
    });

    panel.onDidDispose(() => {
      msgSub.dispose();
      runtimeSub.dispose();
      if (this.panel === panel) {
        this.panel = null;
      }
    });

    this.panel = panel;
  }

  dispose(): void {
    this.panel?.dispose();
    this.panel = null;
  }
}
