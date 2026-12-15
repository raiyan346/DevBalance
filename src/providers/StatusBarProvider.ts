import * as vscode from 'vscode';
import type { DevBalanceRuntime } from '../core/DevBalanceRuntime';
import type { DashboardSnapshot } from '../types';
import { t } from '../utils/i18n';
import { formatCompactCountdown, formatTimeForUser } from '../utils/time';

export class StatusBarProvider implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;
  private timer: NodeJS.Timeout | null = null;
  private isFastTick = false;
  private readonly snapshotSub: vscode.Disposable;

  constructor(private readonly runtime: DevBalanceRuntime) {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.item.command = 'devbalance.openDashboard';
    this.snapshotSub = this.runtime.onDidUpdateSnapshot((snapshot) => {
      this.render(snapshot);
      this.ensureTimerMode(snapshot.pomodoro.isRunning);
    });

    const initial = this.runtime.getSnapshot();
    this.render(initial);
    this.ensureTimerMode(initial.pomodoro.isRunning);
  }

  dispose(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.snapshotSub.dispose();
    this.item.dispose();
  }

  private ensureTimerMode(fast: boolean): void {
    if (this.timer && this.isFastTick === fast) {
      return;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isFastTick = fast;
    this.timer = setInterval(() => {
      this.render(this.runtime.getSnapshot());
    }, fast ? 1000 : 30_000);
    this.timer.unref?.();
  }

  private render(snapshot: DashboardSnapshot): void {
    const { settings, now } = snapshot;
    if (!settings.statusBar.enabled) {
      this.item.hide();
      return;
    }

    const lang = settings.general.language;
    const parts: string[] = [];

    if (!settings.statusBar.compact) {
      parts.push('$(heart) DevBalance');
    } else {
      parts.push('$(heart)');
    }

    if (settings.general.remindersPaused) {
      parts.push(t(lang, 'common.paused'));
    } else {
      if (settings.statusBar.showFocusTimer && snapshot.pomodoro.isRunning) {
        const mins = Math.floor(snapshot.pomodoro.remainingSeconds / 60);
        const secs = snapshot.pomodoro.remainingSeconds % 60;
        const mmss = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        const label = snapshot.pomodoro.phase === 'focus' ? 'Focus' : 'Break';
        parts.push(`${label}: ${mmss}`);
      }

      if (settings.statusBar.showWaterCountdown && snapshot.nextHydrationAt) {
        parts.push(`Water: ${formatCompactCountdown(snapshot.nextHydrationAt, now)}`);
      }

      if (settings.statusBar.showNextPrayer && snapshot.prayerSchedule.nextPrayer) {
        const nextP = snapshot.prayerSchedule.nextPrayer;
        const pName = t(lang, `prayers.${nextP.name}`);
        parts.push(`${pName}: ${formatCompactCountdown(nextP.timestamp, now)}`);
      }
    }

    this.item.text = parts.join(' | ');

    const waterLine = `Hydration: ${snapshot.todayHydration.totalMl} / ${snapshot.todayHydration.goalMl} ml`;
    const nextPrayerLine = snapshot.prayerSchedule.nextPrayer
      ? `Next Prayer: ${t(lang, `prayers.${snapshot.prayerSchedule.nextPrayer.name}`)} at ${formatTimeForUser(
          snapshot.prayerSchedule.nextPrayer.timestamp,
          snapshot.prayerSchedule.timezone,
          settings.general.timeFormat,
          lang
        )}`
      : 'Salah reminders disabled or unavailable';

    const md = new vscode.MarkdownString(
      `**DevBalance** — ${t(lang, 'app.tagline')}\n\n- ${waterLine}\n- ${nextPrayerLine}\n\nClick to open dashboard.`
    );
    this.item.tooltip = md;
    this.item.show();
  }
}
