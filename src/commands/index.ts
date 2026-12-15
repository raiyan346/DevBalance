import * as vscode from 'vscode';
import type { DevBalanceRuntime } from '../core/DevBalanceRuntime';
import type { AnalyticsProvider } from '../providers/AnalyticsProvider';
import type { PrayerOrJumuahName } from '../types';
import { t } from '../utils/i18n';
import { formatTimeForUser } from '../utils/time';

export function registerCommands(
  context: vscode.ExtensionContext,
  runtime: DevBalanceRuntime,
  analyticsProvider: AnalyticsProvider
): void {
  const register = (id: string, handler: () => unknown) => {
    context.subscriptions.push(vscode.commands.registerCommand(id, handler));
  };

  register('devbalance.openDashboard', async () => {
    await runtime.navigateTo('overview');
  });

  register('devbalance.openSettings', async () => {
    await runtime.navigateTo('settings');
  });

  register('devbalance.logWater', async () => {
    const settings = runtime.settingsManager.getSettings();
    const defaultMl = settings.hydration.defaultGlassMl;
    const picks = [
      { label: `${defaultMl} ml (Default glass)`, amount: defaultMl },
      { label: '100 ml', amount: 100 },
      { label: '150 ml', amount: 150 },
      { label: '200 ml', amount: 200 },
      { label: '250 ml', amount: 250 },
      { label: '500 ml', amount: 500 },
      { label: 'Custom amount...', amount: -1 }
    ];

    const selected = await vscode.window.showQuickPick(picks, {
      placeHolder: 'Select water intake amount to log'
    });
    if (!selected) return;

    let amount = selected.amount;
    if (amount === -1) {
      const input = await vscode.window.showInputBox({
        prompt: 'Enter water intake in ml',
        value: String(defaultMl),
        validateInput: (val) => {
          const n = Number(val);
          if (!Number.isInteger(n) || n < 10 || n > 5000) {
            return 'Enter a whole number between 10 and 5000 ml';
          }
          return null;
        }
      });
      if (!input) return;
      amount = Number(input);
    }

    await runtime.logWater(amount);
    const updated = runtime.hydrationService.getTodayHydration(settings);
    void vscode.window.showInformationMessage(
      `Logged ${amount} ml. Today's total: ${updated.totalMl} / ${updated.goalMl} ml.`
    );
  });

  register('devbalance.showPrayerTimes', async () => {
    const settings = runtime.settingsManager.getSettings();
    const lines = runtime.formatPrayerSummaryForQuickPick(settings);
    const schedule = runtime.prayerService.getDailySchedule(settings);
    const header = schedule.jumuahActive
      ? `${t(settings.general.language, 'prayers.jumuahMubarak')} — ${settings.salah.location.city}`
      : `${settings.salah.location.city} (${schedule.timezone})`;

    const choice = await vscode.window.showQuickPick(
      [...lines, 'Open Salah Dashboard...'],
      { placeHolder: header }
    );
    if (choice === 'Open Salah Dashboard...') {
      await runtime.navigateTo('salah');
    }
  });

  register('devbalance.markPrayerComplete', async () => {
    const settings = runtime.settingsManager.getSettings();
    const schedule = runtime.prayerService.getDailySchedule(settings);
    const lang = settings.general.language;

    const items = schedule.prayers.map((p) => ({
      label: `${p.completed ? '✓ ' : ''}${t(lang, `prayers.${p.name}`)}`,
      description: formatTimeForUser(
        p.timestamp,
        schedule.timezone,
        settings.general.timeFormat,
        lang
      ),
      prayer: p.name as PrayerOrJumuahName,
      currentlyCompleted: p.completed
    }));

    const selected = await vscode.window.showQuickPick(items, {
      placeHolder: 'Select prayer to toggle completion'
    });
    if (!selected) return;

    await runtime.markPrayerComplete(selected.prayer, !selected.currentlyCompleted);
    void vscode.window.showInformationMessage(
      `${t(lang, `prayers.${selected.prayer}`)} marked as ${!selected.currentlyCompleted ? 'completed' : 'not completed'}.`
    );
  });

  register('devbalance.enableAzanAudio', async () => {
    await runtime.settingsManager.updateSettings({ audio: { enabled: true } });
    void vscode.window.showInformationMessage('DevBalance Azan audio enabled.');
  });

  register('devbalance.disableAzanAudio', async () => {
    await runtime.settingsManager.updateSettings({ audio: { enabled: false } });
    void vscode.window.showInformationMessage('DevBalance Azan audio disabled.');
  });

  register('devbalance.previewAzanAudio', async () => {
    const res = await runtime.audioService.preview(runtime.settingsManager.getSettings());
    if (!res.ok) {
      void vscode.window.showErrorMessage(`Azan preview failed: ${res.error ?? 'Unknown error'}`);
    }
  });

  register('devbalance.stopAzanAudio', async () => {
    await runtime.audioService.stop();
  });

  register('devbalance.changeAzanAudio', async () => {
    await runtime.selectAndImportCustomAudio();
  });

  register('devbalance.addReminder', async () => {
    const title = await vscode.window.showInputBox({
      prompt: 'Reminder title (e.g., Lunch, Tea break, Medicine, Stand-up)',
      validateInput: (v) => (v.trim().length === 0 ? 'Title is required' : null)
    });
    if (!title) return;

    const timeInput = await vscode.window.showInputBox({
      prompt: 'Trigger time in HH:mm (24h, e.g., 14:30)',
      value: '14:30',
      validateInput: (v) => (/^([01]\d|2[0-3]):([0-5]\d)$/.test(v.trim()) ? null : 'Use HH:mm format')
    });
    if (!timeInput) return;

    const recurrencePick = await vscode.window.showQuickPick(
      [
        { label: 'One-time', value: 'once' as const },
        { label: 'Daily', value: 'daily' as const },
        { label: 'Weekdays (Mon-Fri)', value: 'weekdays' as const },
        { label: 'Weekly', value: 'weekly' as const }
      ],
      { placeHolder: 'Select recurrence' }
    );
    if (!recurrencePick) return;

    const [hh, mm] = timeInput.trim().split(':').map(Number);
    const target = new Date();
    target.setHours(hh, mm, 0, 0);
    if (target.getTime() <= Date.now() && recurrencePick.value === 'once') {
      target.setDate(target.getDate() + 1);
    }

    await runtime.customReminderService.create({
      title: title.trim(),
      category: 'personal',
      icon: 'bell',
      color: '#3b82f6',
      scheduledAt: target.toISOString(),
      recurrence: {
        type: recurrencePick.value,
        weekdays: recurrencePick.value === 'weekdays' ? [1, 2, 3, 4, 5] : undefined
      },
      enabled: true,
      snoozeMinutes: 10,
      notifySound: false,
      completed: false
    });
    await runtime.scheduler.reconcile();
    void vscode.window.showInformationMessage(`Created reminder "${title.trim()}".`);
  });

  register('devbalance.startFocusSession', async () => {
    runtime.pomodoroService.start(runtime.settingsManager.getSettings());
    await runtime.scheduler.reconcile();
    void vscode.window.showInformationMessage('DevBalance focus session started.');
  });

  register('devbalance.pauseFocusSession', async () => {
    runtime.pomodoroService.pause(runtime.settingsManager.getSettings());
    await runtime.scheduler.reconcile();
    void vscode.window.showInformationMessage('DevBalance focus session paused.');
  });

  register('devbalance.startEyeBreak', async () => {
    runtime.wellnessService.startBreak('eyeRest', runtime.settingsManager.getSettings());
    await runtime.navigateTo('overview');
  });

  register('devbalance.pauseReminders', async () => {
    await runtime.settingsManager.updateSettings({ general: { remindersPaused: true } });
    void vscode.window.showInformationMessage('DevBalance reminders paused.');
  });

  register('devbalance.resumeReminders', async () => {
    await runtime.settingsManager.updateSettings({ general: { remindersPaused: false } });
    void vscode.window.showInformationMessage('DevBalance reminders resumed.');
  });

  register('devbalance.showAnalytics', () => {
    analyticsProvider.show();
  });

  register('devbalance.testNotification', () => {
    runtime.notificationService.showTestNotification(runtime.settingsManager.getSettings());
  });

  register('devbalance.exportData', async () => {
    await runtime.exportDataWithSaveDialog();
  });

  register('devbalance.resetSettings', async () => {
    const confirm = await vscode.window.showWarningMessage(
      'Reset all DevBalance settings back to defaults?',
      { modal: true },
      'Reset Settings'
    );
    if (confirm === 'Reset Settings') {
      await runtime.settingsManager.resetToDefaults();
      void vscode.window.showInformationMessage('DevBalance settings reset to defaults.');
    }
  });
}
