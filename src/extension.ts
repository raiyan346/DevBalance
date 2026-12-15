import * as vscode from 'vscode';
import { registerCommands } from './commands';
import { DevBalanceRuntime } from './core/DevBalanceRuntime';
import { AnalyticsProvider } from './providers/AnalyticsProvider';
import { DashboardProvider } from './providers/DashboardProvider';
import { StatusBarProvider } from './providers/StatusBarProvider';

let runtimeInstance: DevBalanceRuntime | null = null;

export async function activate(context: vscode.ExtensionContext): Promise<DevBalanceRuntime> {
  const runtime = new DevBalanceRuntime(context);
  runtimeInstance = runtime;

  const dashboardProvider = new DashboardProvider(context.extensionUri, runtime);
  const analyticsProvider = new AnalyticsProvider(context.extensionUri, runtime);
  const statusBarProvider = new StatusBarProvider(runtime);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(DashboardProvider.viewType, dashboardProvider, {
      webviewOptions: { retainContextWhenHidden: false }
    }),
    dashboardProvider,
    analyticsProvider,
    statusBarProvider,
    runtime
  );

  registerCommands(context, runtime, analyticsProvider);
  await runtime.initialize();

  return runtime;
}

export function deactivate(): void {
  runtimeInstance?.dispose();
  runtimeInstance = null;
}
