import { MascotService } from '../services/MascotService';
import * as fs from 'node:fs/promises';
import * as vscode from 'vscode';
import { OFFLINE_CITIES, searchOfflineCities } from '../config/locations';
import { AnalyticsService } from '../services/AnalyticsService';
import { AudioService } from '../services/AudioService';
import { CustomReminderService } from '../services/CustomReminderService';
import { HydrationService } from '../services/HydrationService';
import { PomodoroService } from '../services/PomodoroService';
import { PrayerService } from '../services/PrayerService';
import { WellnessService } from '../services/WellnessService';
import { HistoryManager } from '../storage/HistoryManager';
import { SettingsManager } from '../storage/SettingsManager';
import { StorageManager } from '../storage/StorageManager';
import type {
  DashboardSection,
  DashboardSnapshot,
  DevBalanceSettings,
  ExtensionToWebviewMessage,
  FullExportBundle,
  PrayerOrJumuahName,
  WebviewToExtensionMessage,
  WellnessReminderType
} from '../types';
import { t } from '../utils/i18n';
import { Logger } from '../utils/logger';
import { formatTimeForUser } from '../utils/time';
import { WebviewMessageSchema } from '../validation/schemas';
import { NotificationService, type NotificationHandlers } from './NotificationService';
import { ReminderManager } from './ReminderManager';
import { Scheduler } from './Scheduler';
import { SchedulerCoordinator } from './SchedulerCoordinator';

export class DevBalanceRuntime implements vscode.Disposable {
  readonly logger: Logger;
  readonly storage: StorageManager;
  readonly settingsManager: SettingsManager;
  readonly historyManager: HistoryManager;
  readonly audioService: AudioService;
  readonly prayerService: PrayerService;
  readonly hydrationService: HydrationService;
  readonly pomodoroService: PomodoroService;
  readonly wellnessService: WellnessService;
  readonly customReminderService: CustomReminderService;
  readonly analyticsService: AnalyticsService;
  readonly notificationService: NotificationService;
  readonly reminderManager: ReminderManager;
  readonly coordinator: SchedulerCoordinator;
  readonly scheduler: Scheduler;

  private readonly snapshotListeners = new Set<(snapshot: DashboardSnapshot) => void>();
  private readonly messageListeners = new Set<(msg: ExtensionToWebviewMessage) => void>();
  private readonly disposables: vscode.Disposable[] = [];
  private activeSectionHint: DashboardSection | undefined;

  readonly buddy: MascotService;
  constructor(context: vscode.ExtensionContext) {
    this.logger = new Logger(true);
    this.storage = StorageManager.fromExtensionContext(context, this.logger);
    this.settingsManager = new SettingsManager(this.storage, this.logger, true);
    this.historyManager = new HistoryManager(this.storage, this.logger);
    this.audioService = new AudioService(context.extensionPath, this.storage, this.logger);
    this.prayerService = new PrayerService(this.historyManager, this.logger);
    this.hydrationService = new HydrationService(this.historyManager, this.storage);
    this.pomodoroService = new PomodoroService(this.historyManager, this.storage);
    this.wellnessService = new WellnessService(this.historyManager, this.storage);
    this.customReminderService = new CustomReminderService(this.storage, this.historyManager);
    this.analyticsService = new AnalyticsService(this.historyManager);
    this.notificationService = new NotificationService(this.storage, this.logger);
    this.reminderManager = new ReminderManager(
      this.hydrationService,
      this.prayerService,
      this.wellnessService,
      this.pomodoroService,
      this.customReminderService
    );
    this.coordinator = new SchedulerCoordinator(this.storage.getStorageDir(), this.logger, () =>
      this.emitSnapshot()
    );

    this.buddy = new MascotService(
      context,
      () => this.settingsManager.getSettings(),
      async (action, cue) => {
        if (action === 'drink') await this.logWater(cue.amount);
        if (action === 'snooze') {
          await this.hydrationService.snooze(cue.snooze);
          await this.scheduler.reconcile();
          this.emitSnapshot();
        }
      },
      () => this.emitSnapshot()
    );
    const notificationHandlers: NotificationHandlers = {
      buddy: this.buddy,
      onMarkPrayerComplete: async (prayer) => {
        await this.markPrayerComplete(prayer, true);
      },
      onRemindPrayerLater: async (event, minutes) => {
        const now = Date.now();
        this.reminderManager.addSnoozedEvent({
          ...event,
          id: `${event.id}:snooze:${now}`,
          triggerAt: now + minutes * 60_000,
          payload: { ...event.payload, isAudioEligible: false }
        });
        await this.scheduler.reconcile();
        this.emitSnapshot();
      },
      onStopAzan: async () => {
        await this.audioService.stop();
        this.emitSnapshot();
      },
      onOpenPrayerSchedule: async () => {
        await vscode.commands.executeCommand('devbalance.showPrayerTimes');
      },
      onStartWellnessBreak: async (type) => {
        this.wellnessService.startBreak(type, this.settingsManager.getSettings());
        this.emitSnapshot();
        await vscode.commands.executeCommand('devbalance.openDashboard');
      },
      onSnoozeWellness: async (type, minutes) => {
        this.wellnessService.snooze(type, minutes);
        await this.scheduler.reconcile();
        this.emitSnapshot();
      },
      onSkipWellnessBreak: async (type) => {
        this.wellnessService.skipBreak(type);
        await this.scheduler.reconcile();
        this.emitSnapshot();
      },
      onCompleteCustomReminder: async (id) => {
        await this.customReminderService.markComplete(id, this.settingsManager.getSettings());
        await this.scheduler.reconcile();
        this.emitSnapshot();
      },
      onSnoozeCustomReminder: async (id, minutes) => {
        await this.customReminderService.snoozeReminder(id, minutes);
        await this.scheduler.reconcile();
        this.emitSnapshot();
      },
      onPomodoroNextAction: async () => {
        this.pomodoroService.start(this.settingsManager.getSettings());
        await this.scheduler.reconcile();
        this.emitSnapshot();
      }
    };

    this.scheduler = new Scheduler(
      this.settingsManager,
      this.reminderManager,
      this.notificationService,
      this.audioService,
      this.hydrationService,
      this.prayerService,
      this.wellnessService,
      this.pomodoroService,
      this.customReminderService,
      this.coordinator,
      this.logger,
      notificationHandlers
    );
  }

  async initialize(): Promise<void> {
    this.logger.info('Activating DevBalance extension');
    await this.storage.ensureStorageDir();

    const { recoveredFromCorruption } = await this.historyManager.load();
    if (recoveredFromCorruption && this.logger.shouldNotifyError('corrupted-history')) {
      void vscode.window.showWarningMessage(
        'DevBalance recovered from a corrupted history file. Previous file was backed up in extension storage.'
      );
    }

    await this.audioService.refreshMetadata(this.settingsManager.getSettings().audio);

    this.disposables.push(
      this.settingsManager.onDidChange((nextSettings) => {
        this.buddy.configure(nextSettings);
        void this.handleSettingsUpdated(nextSettings);
      }),
      this.audioService.onDidChangeState(() => {
        this.emitSnapshot();
      }),
      vscode.window.onDidChangeWindowState((state) => {
        if (state.focused) void this.focusScheduler();
      }),
      this.scheduler.onDidChangeSchedule(() => {
        const settings = this.settingsManager.getSettings();
        const at = this.hydrationService.getNextReminderTimestamp(settings);
        this.coordinator.publishWater(
          at === null
            ? undefined
            : {
                at,
                minutes: settings.hydration.intervalMinutes,
                snoozed: this.hydrationService.isSnoozed
              }
        );
        this.emitSnapshot();
      }),
      vscode.window.onDidChangeActiveColorTheme((theme) => {
        const kind =
          theme.kind === vscode.ColorThemeKind.Light ||
          theme.kind === vscode.ColorThemeKind.HighContrastLight
            ? 'light'
            : theme.kind === vscode.ColorThemeKind.HighContrast
              ? 'highContrast'
              : 'dark';
        this.broadcastMessage({ type: 'themeChanged', kind });
      })
    );

    if (vscode.window.state.focused && this.coordinator.focus())
      this.hydrationService.adoptDeadline(
        this.coordinator.waterDeadline(),
        this.settingsManager.getSettings()
      );
    await this.scheduler.start();

    const snapshot = this.getSnapshot();
    if (
      snapshot.prayerSchedule.jumuahNeedsConfiguration &&
      this.logger.shouldNotifyError('jumuah-missing-config', 6 * 60 * 60 * 1000)
    ) {
      const lang = snapshot.settings.general.language;
      const btn = t(lang, 'prayers.configureJumuah');
      void vscode.window
        .showInformationMessage(t(lang, 'prayers.jumuahNeedsConfig'), btn)
        .then(async (choice) => {
          if (choice === btn) {
            await this.navigateTo('salah');
          }
        });
    }

    if (
      snapshot.audio.isDefaultAssetMissing &&
      snapshot.audio.activeSource === 'default' &&
      this.logger.shouldNotifyError('missing-azan-asset', 12 * 60 * 60 * 1000)
    ) {
      void vscode.window.showWarningMessage(
        t(snapshot.settings.general.language, 'audio.missingDefault')
      );
    }
  }

  onDidUpdateSnapshot(listener: (snapshot: DashboardSnapshot) => void): vscode.Disposable {
    this.snapshotListeners.add(listener);
    return {
      dispose: () => {
        this.snapshotListeners.delete(listener);
      }
    };
  }

  onDidSendMessage(listener: (msg: ExtensionToWebviewMessage) => void): vscode.Disposable {
    this.messageListeners.add(listener);
    return {
      dispose: () => {
        this.messageListeners.delete(listener);
      }
    };
  }

  setActiveSectionHint(section: DashboardSection): void {
    this.activeSectionHint = section;
  }

  async navigateTo(section: DashboardSection): Promise<void> {
    this.activeSectionHint = section;
    await vscode.commands.executeCommand('devbalance.dashboardView.focus');
    this.broadcastMessage({ type: 'navigate', section });
  }

  getSnapshot(nowMs = Date.now()): DashboardSnapshot {
    const settings = this.settingsManager.getSettings();
    const todayHydration = this.hydrationService.getTodayHydration(settings, nowMs);
    const prayerSchedule = this.prayerService.getDailySchedule(settings, nowMs);
    const pomodoro = this.pomodoroService.getState(settings, nowMs);
    const audio = this.audioService.getState();
    const customReminders = this.customReminderService.list();
    const upcomingEvents = this.scheduler.getUpcomingEvents(8);
    const activeWellnessBreak = this.wellnessService.getActiveBreak(nowMs);
    const nextHydrationAt = this.hydrationService.getNextReminderTimestamp(settings, nowMs);
    const nextWellnessAt = this.wellnessService.getNextTimestamps(settings, nowMs);

    const daily = this.analyticsService.buildSummary('daily', settings, nowMs);
    const weekly = this.analyticsService.buildSummary('weekly', settings, nowMs);
    const monthly = this.analyticsService.buildSummary('monthly', settings, nowMs);
    const todayPoint = daily.points[0];

    const warnings: string[] = [];
    if (prayerSchedule.locationError) {
      warnings.push(prayerSchedule.locationError);
    }
    if (prayerSchedule.jumuahNeedsConfiguration) {
      warnings.push(t(settings.general.language, 'prayers.jumuahNeedsConfig'));
    }
    if (audio.isDefaultAssetMissing && audio.activeSource === 'default') {
      warnings.push(t(settings.general.language, 'audio.missingDefault'));
    }

    return {
      now: nowMs,
      settings,
      desktopBuddyStatus: this.buddy.desktopStatus,
      todayHydration,
      prayerSchedule,
      pomodoro,
      audio,
      customReminders,
      upcomingEvents,
      activeWellnessBreak,
      nextHydrationAt,
      hydrationSnoozed: this.hydrationService.isSnoozed,
      nextWellnessAt,
      todayStats: {
        focusMinutes: todayPoint?.focusMinutes ?? 0,
        focusSessions: todayPoint?.focusSessions ?? 0,
        wellnessBreaks: todayPoint?.wellnessBreaks ?? 0,
        customCompleted: todayPoint?.customCompleted ?? 0,
        prayersCompleted: todayPoint?.prayersCompleted ?? 0
      },
      analytics: { daily, weekly, monthly },
      activeSectionHint: this.activeSectionHint,
      isSchedulerOwner: this.scheduler.isOwner(),
      warnings
    };
  }

  async logWater(amountMl: number, note?: string): Promise<void> {
    const settings = this.settingsManager.getSettings();
    this.buddy.clearReminder();
    await this.hydrationService.logWater(amountMl, settings, Date.now(), note);
    await this.scheduler.reconcile();
    this.emitSnapshot();
  }

  async markPrayerComplete(
    prayer: PrayerOrJumuahName,
    completed: boolean,
    dateKey?: string
  ): Promise<void> {
    const settings = this.settingsManager.getSettings();
    await this.prayerService.markPrayerComplete(prayer, completed, settings, dateKey);
    this.prayerService.invalidateCache();
    this.emitSnapshot();
  }

  async selectAndImportCustomAudio(): Promise<void> {
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: false,
      openLabel: 'Select Azan Audio (MP3 or WAV)',
      filters: {
        Audio: ['mp3', 'wav']
      }
    });
    if (!picked || picked.length === 0) {
      return;
    }

    try {
      const imported = await this.audioService.importCustomAudioFile(picked[0].fsPath);
      await this.settingsManager.updateSettings({
        audio: {
          customFilePath: imported.filePath,
          customFileName: imported.fileName
        }
      });
      this.broadcastMessage({
        type: 'toast',
        level: 'info',
        message: `Imported custom Azan audio: ${imported.fileName}`
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error('Failed importing custom audio file', err);
      void vscode.window.showErrorMessage(`Could not import audio file: ${msg}`);
    }
  }

  async exportDataWithSaveDialog(): Promise<void> {
    const bundle: FullExportBundle = {
      exportedAt: new Date().toISOString(),
      settings: this.settingsManager.getSettings(),
      customReminders: this.customReminderService.list(),
      history: this.historyManager.getHistory()
    };

    const uri = await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file(
        `devbalance-backup-${new Date().toISOString().slice(0, 10)}.json`
      ),
      filters: { JSON: ['json'], CSV: ['csv'] }
    });
    if (!uri) {
      return;
    }

    const isCsv = uri.fsPath.toLowerCase().endsWith('.csv');
    const content = isCsv
      ? this.analyticsService.exportCsv(bundle.settings)
      : JSON.stringify(bundle, null, 2);

    await fs.writeFile(uri.fsPath, content, 'utf8');
    void vscode.window.showInformationMessage(`Exported DevBalance data to ${uri.fsPath}`);
  }

  async handleWebviewMessage(
    rawMessage: unknown,
    replyTarget?: { postMessage(msg: ExtensionToWebviewMessage): Thenable<boolean> }
  ): Promise<void> {
    const parsed = WebviewMessageSchema.safeParse(rawMessage);
    if (!parsed.success) {
      this.logger.warn('Rejected invalid webview message', {
        issues: parsed.error.issues.map((i) => i.message).join(', ')
      });
      return;
    }

    const msg = parsed.data as WebviewToExtensionMessage;
    try {
      switch (msg.type) {
        case 'previewBuddy':
          this.buddy.preview();
          break;
        case 'ready':
          this.emitSnapshot();
          break;
        case 'navigate':
          this.activeSectionHint = msg.section;
          break;
        case 'openAnalyticsPanel':
          await vscode.commands.executeCommand('devbalance.showAnalytics');
          break;
        case 'updateSettings':
          await this.settingsManager.updateSettings(msg.patch as Record<string, unknown>);
          break;
        case 'resetSettings':
          await this.settingsManager.resetToDefaults();
          this.broadcastMessage({
            type: 'toast',
            level: 'info',
            message: 'Settings reset to defaults.'
          });
          break;
        case 'exportSettings': {
          const json = this.settingsManager.exportJson();
          const uri = await vscode.window.showSaveDialog({
            defaultUri: vscode.Uri.file('devbalance-settings.json'),
            filters: { JSON: ['json'] }
          });
          if (uri) {
            await fs.writeFile(uri.fsPath, json, 'utf8');
            this.broadcastMessage({
              type: 'toast',
              level: 'info',
              message: `Settings exported to ${uri.fsPath}`
            });
          }
          break;
        }
        case 'importSettings':
          try {
            await this.settingsManager.importJson(msg.json);
            replyTarget?.postMessage({
              type: 'settingsImported',
              ok: true,
              message: 'Settings imported successfully.'
            });
          } catch (err) {
            replyTarget?.postMessage({
              type: 'settingsImported',
              ok: false,
              message: err instanceof Error ? err.message : String(err)
            });
          }
          break;
        case 'logWater':
          await this.logWater(msg.amountMl, msg.note);
          break;
        case 'undoLastWater':
          await this.hydrationService.undoLastWater(this.settingsManager.getSettings());
          this.emitSnapshot();
          break;
        case 'editWaterEntry':
          await this.hydrationService.editWaterEntry(msg.entryId, msg.amountMl);
          this.emitSnapshot();
          break;
        case 'deleteWaterEntry':
          await this.hydrationService.deleteWaterEntry(msg.entryId);
          this.emitSnapshot();
          break;
        case 'snoozeHydration':
          this.buddy.clearReminder();
          await this.hydrationService.snooze(
            msg.minutes ?? this.settingsManager.getSettings().hydration.snoozeMinutes
          );
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        case 'togglePauseReminders':
          await this.settingsManager.updateSettings({
            general: { remindersPaused: msg.paused }
          });
          break;
        case 'markPrayerComplete':
          await this.markPrayerComplete(msg.prayer, msg.completed, msg.dateKey);
          break;
        case 'recalculatePrayers':
          this.prayerService.invalidateCache();
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        case 'previewAudio': {
          const res = await this.audioService.preview(this.settingsManager.getSettings());
          if (!res.ok && res.error) {
            this.broadcastMessage({ type: 'toast', level: 'error', message: res.error });
          }
          break;
        }
        case 'stopAudio':
          await this.audioService.stop();
          break;
        case 'selectCustomAudio':
          await this.selectAndImportCustomAudio();
          break;
        case 'resetDefaultAudio':
          await this.settingsManager.updateSettings({
            audio: { customFilePath: null, customFileName: null }
          });
          break;
        case 'pomodoroAction': {
          const settings = this.settingsManager.getSettings();
          if (msg.action === 'start') {
            this.pomodoroService.start(settings);
          } else if (msg.action === 'pause') {
            this.pomodoroService.pause(settings);
          } else if (msg.action === 'resume') {
            this.pomodoroService.resume(settings);
          } else if (msg.action === 'reset') {
            this.pomodoroService.reset(settings);
          } else if (msg.action === 'skip') {
            await this.pomodoroService.skip(settings);
          }
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        }
        case 'startWellnessBreak':
          this.wellnessService.startBreak(
            msg.wellnessType as WellnessReminderType,
            this.settingsManager.getSettings()
          );
          this.emitSnapshot();
          break;
        case 'completeWellnessBreak':
          await this.wellnessService.completeBreak(
            msg.wellnessType as WellnessReminderType,
            this.settingsManager.getSettings()
          );
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        case 'skipWellnessBreak':
          this.wellnessService.skipBreak(msg.wellnessType as WellnessReminderType);
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        case 'snoozeWellness':
          this.wellnessService.snooze(msg.wellnessType as WellnessReminderType, msg.minutes ?? 5);
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        case 'createCustomReminder':
          await this.customReminderService.create(msg.reminder);
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        case 'updateCustomReminder':
          await this.customReminderService.update(msg.reminder);
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        case 'deleteCustomReminder':
          await this.customReminderService.delete(msg.id);
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        case 'duplicateCustomReminder':
          await this.customReminderService.duplicate(msg.id);
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        case 'toggleCustomReminder':
          await this.customReminderService.toggleEnabled(msg.id, msg.enabled);
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        case 'completeCustomReminder':
          await this.customReminderService.markComplete(msg.id, this.settingsManager.getSettings());
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        case 'bulkDeleteCustomReminders':
          await this.customReminderService.bulkDelete(msg.ids);
          await this.scheduler.reconcile();
          this.emitSnapshot();
          break;
        case 'exportHistory': {
          const settings = this.settingsManager.getSettings();
          const content =
            msg.format === 'csv'
              ? this.analyticsService.exportCsv(settings)
              : this.analyticsService.exportJson();
          const uri = await vscode.window.showSaveDialog({
            defaultUri: vscode.Uri.file(
              `devbalance-analytics-${new Date().toISOString().slice(0, 10)}.${msg.format}`
            ),
            filters: msg.format === 'csv' ? { CSV: ['csv'] } : { JSON: ['json'] }
          });
          if (uri) {
            await fs.writeFile(uri.fsPath, content, 'utf8');
            this.broadcastMessage({
              type: 'toast',
              level: 'info',
              message: `Analytics exported to ${uri.fsPath}`
            });
          }
          break;
        }
        case 'deleteHistoryItem':
          await this.historyManager.deleteHistoryItem(msg.kind, msg.dateKey, msg.id);
          this.prayerService.invalidateCache();
          this.emitSnapshot();
          break;
        case 'resetAllHistory':
          await this.historyManager.resetAll();
          this.prayerService.invalidateCache();
          this.emitSnapshot();
          this.broadcastMessage({
            type: 'toast',
            level: 'info',
            message: 'All history cleared.'
          });
          break;
        case 'geocodeCity': {
          const settings = this.settingsManager.getSettings();
          if (!settings.salah.location.allowOnlineGeocoding) {
            const offline = searchOfflineCities(msg.query);
            if (offline.length > 0) {
              const first = offline[0];
              await this.settingsManager.updateSettings({
                salah: {
                  location: {
                    city: first.city,
                    region: first.region,
                    country: first.country,
                    latitude: first.latitude,
                    longitude: first.longitude,
                    timezone: first.timezone
                  },
                  calculationMethod: first.recommendedMethod
                }
              });
            }
            return;
          }
          try {
            const matches = await this.prayerService.geocodeCityOnline(msg.query);
            if (matches.length === 0) {
              this.broadcastMessage({
                type: 'toast',
                level: 'warning',
                message: `No online location results found for "${msg.query}".`
              });
              return;
            }
            const top = matches[0];
            await this.settingsManager.updateSettings({
              salah: {
                location: {
                  city: top.city,
                  region: top.region,
                  country: top.country,
                  latitude: top.latitude,
                  longitude: top.longitude
                }
              }
            });
            this.broadcastMessage({
              type: 'toast',
              level: 'info',
              message: `Updated coordinates for ${top.city} (${top.latitude}, ${top.longitude}). Verify timezone if needed.`
            });
          } catch (err) {
            this.logger.error('Optional online city lookup failed', err);
            this.broadcastMessage({
              type: 'toast',
              level: 'error',
              message:
                'Online city lookup failed. You can select from the offline catalog or enter coordinates manually.'
            });
          }
          break;
        }
        case 'testNotification':
          this.notificationService.showTestNotification(this.settingsManager.getSettings());
          break;
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Error handling webview message ${msg.type}`, err);
      this.broadcastMessage({ type: 'toast', level: 'error', message: errMsg });
    }
  }

  formatPrayerSummaryForQuickPick(settings: DevBalanceSettings): string[] {
    const schedule = this.prayerService.getDailySchedule(settings);
    const lang = settings.general.language;
    return schedule.prayers.map((p) => {
      const label = t(lang, `prayers.${p.name}`);
      const time = formatTimeForUser(
        p.timestamp,
        schedule.timezone,
        settings.general.timeFormat,
        lang
      );
      const badge = p.completed ? ' [✓]' : p.isNext ? ' [Next]' : '';
      return `${label}: ${time}${badge}`;
    });
  }

  getOfflineCityCatalog() {
    return OFFLINE_CITIES;
  }

  dispose(): void {
    this.buddy.dispose();
    this.scheduler.dispose();
    void this.audioService.dispose();
    this.settingsManager.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
    this.snapshotListeners.clear();
    this.messageListeners.clear();
    this.logger.dispose();
  }

  private async focusScheduler() {
    if (!this.coordinator.focus()) return;
    this.settingsManager.refreshFromStorage();
    const settings = this.settingsManager.getSettings();
    this.hydrationService.adoptDeadline(this.coordinator.waterDeadline(), settings);
    await Promise.all([this.notificationService.loadLedger(true), this.historyManager.load()]);
    this.prayerService.invalidateCache();
    await this.scheduler.reconcile(true);
  }

  private async handleSettingsUpdated(next: DevBalanceSettings): Promise<void> {
    this.prayerService.invalidateCache();
    await this.historyManager.updateWaterGoal(
      this.hydrationService.getTodayDateKey(next),
      next.hydration.dailyGoalMl
    );
    await this.audioService.handleSettingsChanged(next);
    await this.scheduler.reconcile();
    this.emitSnapshot();
  }

  private emitSnapshot(): void {
    const snapshot = this.getSnapshot();
    for (const listener of this.snapshotListeners) {
      listener(snapshot);
    }
    this.broadcastMessage({ type: 'snapshot', payload: snapshot });
  }

  private broadcastMessage(msg: ExtensionToWebviewMessage): void {
    for (const listener of this.messageListeners) {
      listener(msg);
    }
  }
}
