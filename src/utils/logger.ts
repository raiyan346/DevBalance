import * as vscode from 'vscode';
import { OUTPUT_CHANNEL_NAME } from '../config/constants';

export class Logger {
  private channel: vscode.OutputChannel | null = null;
  private readonly recentErrors = new Map<string, number>();

  constructor(private readonly enableChannel = true) {
    if (this.enableChannel && typeof vscode.window?.createOutputChannel === 'function') {
      this.channel = vscode.window.createOutputChannel(OUTPUT_CHANNEL_NAME);
    }
  }

  info(message: string, meta?: Record<string, string | number | boolean>): void {
    this.write('INFO', message, meta);
  }

  warn(message: string, meta?: Record<string, string | number | boolean>): void {
    this.write('WARN', message, meta);
  }

  error(message: string, err?: unknown): void {
    const detail = err instanceof Error ? err.message : err ? String(err) : '';
    this.write('ERROR', detail ? `${message}: ${detail}` : message);
  }

  /**
   * Prevents repeatedly displaying the same user-facing error notification within cooldownMs.
   */
  shouldNotifyError(key: string, cooldownMs = 60_000): boolean {
    const now = Date.now();
    const last = this.recentErrors.get(key) ?? 0;
    if (now - last < cooldownMs) {
      return false;
    }
    this.recentErrors.set(key, now);
    return true;
  }

  show(): void {
    this.channel?.show(true);
  }

  dispose(): void {
    this.channel?.dispose();
    this.channel = null;
  }

  private write(
    level: 'INFO' | 'WARN' | 'ERROR',
    message: string,
    meta?: Record<string, string | number | boolean>
  ): void {
    const ts = new Date().toISOString();
    const metaSuffix = meta ? ` ${JSON.stringify(meta)}` : '';
    const line = `[${ts}] [${level}] ${message}${metaSuffix}`;
    this.channel?.appendLine(line);
  }
}
