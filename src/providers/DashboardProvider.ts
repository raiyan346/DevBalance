import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import type { ExtensionToWebviewMessage } from '../types';
import type { DevBalanceRuntime } from '../core/DevBalanceRuntime';

export function buildWebviewHtml(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
  viewMode: 'sidebar' | 'analytics' | 'buddy'
): string {
  const nonce = randomBytes(16).toString('base64');
  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'dist', 'webview', 'assets', 'index.js')
  );
  const styleUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'dist', 'webview', 'assets', 'index.css')
  );
  const logoUri = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'assets', 'icon.png'));

  const csp = [
    `default-src 'none'`,
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    `img-src ${webview.cspSource} data:`,
    `font-src ${webview.cspSource}`,
    `script-src 'nonce-${nonce}' ${webview.cspSource}`,
    `connect-src 'none'`
  ].join('; ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>DevBalance</title>
  <link rel="stylesheet" href="${styleUri.toString()}" />
</head>
<body>
  <div id="root" data-view="${viewMode}" data-logo-uri="${logoUri.toString()}"></div>
  <script type="module" nonce="${nonce}" src="${scriptUri.toString()}"></script>
</body>
</html>`;
}

export class DashboardProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'devbalance.dashboardView';
  private view: vscode.WebviewView | null = null;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly runtime: DevBalanceRuntime
  ) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview'),
        vscode.Uri.joinPath(this.extensionUri, 'assets')
      ]
    };

    webviewView.webview.html = buildWebviewHtml(webviewView.webview, this.extensionUri, 'sidebar');

    const msgListener = webviewView.webview.onDidReceiveMessage((raw) => {
      void this.runtime.handleWebviewMessage(raw, webviewView.webview);
    });

    const visListener = webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) {
        this.postMessage({ type: 'snapshot', payload: this.runtime.getSnapshot() });
      }
    });

    const runtimeListener = this.runtime.onDidSendMessage((msg) => {
      this.postMessage(msg);
    });

    webviewView.onDidDispose(() => {
      msgListener.dispose();
      visListener.dispose();
      runtimeListener.dispose();
      if (this.view === webviewView) {
        this.view = null;
      }
    });
  }

  postMessage(msg: ExtensionToWebviewMessage): void {
    if (this.view) {
      void this.view.webview.postMessage(msg);
    }
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
