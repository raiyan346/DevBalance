import * as vscode from 'vscode';
import { STORAGE_KEYS } from '../config/constants';
import { createDefaultSettings } from '../config/defaults';
import type { DevBalanceSettings } from '../types';
import type { Logger } from '../utils/logger';
import { DevBalanceSettingsSchema } from '../validation/schemas';
import type { StorageManager } from './StorageManager';

type SettingsListener = (settings: DevBalanceSettings) => void;

const CONFIG_KEY_MAP: Array<{
  vsCodeKey: string;
  read: (s: DevBalanceSettings) => unknown;
  write: (s: DevBalanceSettings, val: unknown) => void;
}> = [
  {
    vsCodeKey: 'general.language',
    read: (s) => s.general.language,
    write: (s, val) => {
      if (val === 'en' || val === 'ta') s.general.language = val;
    }
  },
  {
    vsCodeKey: 'general.timeFormat',
    read: (s) => s.general.timeFormat,
    write: (s, val) => {
      if (val === '12h' || val === '24h') s.general.timeFormat = val;
    }
  },
  {
    vsCodeKey: 'general.missedReminderBehavior',
    read: (s) => s.general.missedReminderBehavior,
    write: (s, val) => {
      if (val === 'skip' || val === 'summarize' || val === 'deliverLatest') {
        s.general.missedReminderBehavior = val;
      }
    }
  },
  {
    vsCodeKey: 'statusBar.enabled',
    read: (s) => s.statusBar.enabled,
    write: (s, val) => {
      if (typeof val === 'boolean') s.statusBar.enabled = val;
    }
  },
  {
    vsCodeKey: 'statusBar.showNextPrayer',
    read: (s) => s.statusBar.showNextPrayer,
    write: (s, val) => {
      if (typeof val === 'boolean') s.statusBar.showNextPrayer = val;
    }
  },
  {
    vsCodeKey: 'statusBar.showWaterCountdown',
    read: (s) => s.statusBar.showWaterCountdown,
    write: (s, val) => {
      if (typeof val === 'boolean') s.statusBar.showWaterCountdown = val;
    }
  },
  {
    vsCodeKey: 'statusBar.showFocusTimer',
    read: (s) => s.statusBar.showFocusTimer,
    write: (s, val) => {
      if (typeof val === 'boolean') s.statusBar.showFocusTimer = val;
    }
  },
  {
    vsCodeKey: 'statusBar.compact',
    read: (s) => s.statusBar.compact,
    write: (s, val) => {
      if (typeof val === 'boolean') s.statusBar.compact = val;
    }
  },
  {
    vsCodeKey: 'hydration.enabled',
    read: (s) => s.hydration.enabled,
    write: (s, val) => {
      if (typeof val === 'boolean') s.hydration.enabled = val;
    }
  },
  {
    vsCodeKey: 'hydration.intervalMinutes',
    read: (s) => s.hydration.intervalMinutes,
    write: (s, val) => {
      if (typeof val === 'number') s.hydration.intervalMinutes = val;
    }
  },
  {
    vsCodeKey: 'hydration.dailyGoalMl',
    read: (s) => s.hydration.dailyGoalMl,
    write: (s, val) => {
      if (typeof val === 'number') s.hydration.dailyGoalMl = val;
    }
  },
  {
    vsCodeKey: 'hydration.defaultGlassMl',
    read: (s) => s.hydration.defaultGlassMl,
    write: (s, val) => {
      if (typeof val === 'number') s.hydration.defaultGlassMl = val;
    }
  },
  {
    vsCodeKey: 'hydration.snoozeMinutes',
    read: (s) => s.hydration.snoozeMinutes,
    write: (s, val) => {
      if (typeof val === 'number') s.hydration.snoozeMinutes = val;
    }
  },
  {
    vsCodeKey: 'salah.enabled',
    read: (s) => s.salah.enabled,
    write: (s, val) => {
      if (typeof val === 'boolean') s.salah.enabled = val;
    }
  },
  {
    vsCodeKey: 'salah.calculationMethod',
    read: (s) => s.salah.calculationMethod,
    write: (s, val) => {
      if (typeof val === 'string') {
        s.salah.calculationMethod = val as DevBalanceSettings['salah']['calculationMethod'];
      }
    }
  },
  {
    vsCodeKey: 'salah.madhab',
    read: (s) => s.salah.madhab,
    write: (s, val) => {
      if (val === 'Shafi' || val === 'Hanafi') s.salah.madhab = val;
    }
  },
  {
    vsCodeKey: 'salah.timingMode',
    read: (s) => s.salah.timingMode,
    write: (s, val) => {
      if (val === 'auto' || val === 'manual' || val === 'autoWithOffsets') {
        s.salah.timingMode = val;
      }
    }
  },
  {
    vsCodeKey: 'friday.enabled',
    read: (s) => s.friday.enabled,
    write: (s, val) => {
      if (typeof val === 'boolean') s.friday.enabled = val;
    }
  },
  {
    vsCodeKey: 'audio.enabled',
    read: (s) => s.audio.enabled,
    write: (s, val) => {
      if (typeof val === 'boolean') s.audio.enabled = val;
    }
  },
  {
    vsCodeKey: 'audio.volume',
    read: (s) => s.audio.volume,
    write: (s, val) => {
      if (typeof val === 'number') s.audio.volume = val;
    }
  },
  {
    vsCodeKey: 'pomodoro.focusMinutes',
    read: (s) => s.pomodoro.focusMinutes,
    write: (s, val) => {
      if (typeof val === 'number') s.pomodoro.focusMinutes = val;
    }
  },
  {
    vsCodeKey: 'pomodoro.shortBreakMinutes',
    read: (s) => s.pomodoro.shortBreakMinutes,
    write: (s, val) => {
      if (typeof val === 'number') s.pomodoro.shortBreakMinutes = val;
    }
  },
  {
    vsCodeKey: 'pomodoro.longBreakMinutes',
    read: (s) => s.pomodoro.longBreakMinutes,
    write: (s, val) => {
      if (typeof val === 'number') s.pomodoro.longBreakMinutes = val;
    }
  }
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function deepMerge<T extends Record<string, unknown>>(
  base: T,
  patch: Record<string, unknown>
): T {
  const result: Record<string, unknown> = { ...base };
  for (const [key, val] of Object.entries(patch)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    if (isPlainObject(val) && isPlainObject(result[key])) {
      result[key] = deepMerge(result[key] as Record<string, unknown>, val);
    } else if (val !== undefined) {
      result[key] = val;
    }
  }
  return result as T;
}

export class SettingsManager {
  private current: DevBalanceSettings;
  private readonly listeners = new Set<SettingsListener>();
  private isSyncingToVsCode = false;
  private configDisposable: vscode.Disposable | null = null;

  constructor(
    private readonly storage: StorageManager,
    private readonly logger: Logger,
    private readonly syncWithVsCodeConfig = true
  ) {
    this.current = this.loadInitialSettings();
    if (
      this.syncWithVsCodeConfig &&
      typeof vscode.workspace?.onDidChangeConfiguration === 'function'
    ) {
      this.configDisposable = vscode.workspace.onDidChangeConfiguration((e) => {
        if (this.isSyncingToVsCode || !e.affectsConfiguration('devbalance')) {
          return;
        }
        void this.applyVsCodeConfigChanges();
      });
    }
  }

  refreshFromStorage() {
    this.current = this.loadInitialSettings();
  }

  getSettings(): DevBalanceSettings {
    return structuredClone(this.current);
  }

  onDidChange(listener: SettingsListener): vscode.Disposable {
    this.listeners.add(listener);
    return {
      dispose: () => {
        this.listeners.delete(listener);
      }
    };
  }

  async updateSettings(patch: Record<string, unknown>): Promise<DevBalanceSettings> {
    const merged = deepMerge(this.current as unknown as Record<string, unknown>, patch);
    const parsed = DevBalanceSettingsSchema.safeParse(merged);
    if (!parsed.success) {
      const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      throw new Error(`Invalid settings update: ${msg}`);
    }
    this.current = parsed.data;
    await this.storage.setState(STORAGE_KEYS.SETTINGS, this.current);
    await this.pushToVsCodeConfiguration(this.current);
    this.logger.info('Settings updated');
    this.emitChange();
    return this.getSettings();
  }

  async resetToDefaults(): Promise<DevBalanceSettings> {
    this.current = createDefaultSettings();
    await this.storage.setState(STORAGE_KEYS.SETTINGS, this.current);
    await this.pushToVsCodeConfiguration(this.current);
    this.logger.info('Settings reset to defaults');
    this.emitChange();
    return this.getSettings();
  }

  exportJson(): string {
    return JSON.stringify(this.current, null, 2);
  }

  async importJson(rawJson: string): Promise<DevBalanceSettings> {
    let raw: unknown;
    try {
      raw = JSON.parse(rawJson);
    } catch {
      throw new Error('Settings import is not valid JSON.');
    }
    const merged = deepMerge(
      createDefaultSettings() as unknown as Record<string, unknown>,
      isPlainObject(raw) ? raw : {}
    );
    const parsed = DevBalanceSettingsSchema.safeParse(merged);
    if (!parsed.success) {
      const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      throw new Error(`Invalid imported settings: ${msg}`);
    }
    this.current = parsed.data;
    this.current.version = Math.max(this.current.version, createDefaultSettings().version);
    await this.storage.setState(STORAGE_KEYS.SETTINGS, this.current);
    await this.pushToVsCodeConfiguration(this.current);
    this.logger.info('Settings imported successfully');
    this.emitChange();
    return this.getSettings();
  }

  dispose(): void {
    this.configDisposable?.dispose();
    this.configDisposable = null;
    this.listeners.clear();
  }

  private loadInitialSettings(): DevBalanceSettings {
    const defaults = createDefaultSettings();
    const persisted = this.storage.getState<unknown>(STORAGE_KEYS.SETTINGS);

    let candidate = defaults;
    if (isPlainObject(persisted)) {
      const merged = deepMerge(defaults as unknown as Record<string, unknown>, persisted);
      const parsed = DevBalanceSettingsSchema.safeParse(merged);
      if (parsed.success) {
        candidate = parsed.data;
        if (candidate.version === 1) {
          if (process.platform === 'win32' && !vscode.env.remoteName) {
            candidate.buddy.mode = defaults.buddy.mode;
          }
          candidate.version = defaults.version;
        }
      } else {
        this.logger.warn('Persisted settings invalid; recovering with defaults');
      }
    }

    if (this.syncWithVsCodeConfig && typeof vscode.workspace?.getConfiguration === 'function') {
      const cfg = vscode.workspace.getConfiguration('devbalance');
      for (const mapping of CONFIG_KEY_MAP) {
        const inspected = cfg.inspect<unknown>(mapping.vsCodeKey);
        if (inspected?.globalValue !== undefined) {
          mapping.write(candidate, inspected.globalValue);
        }
      }
      const validated = DevBalanceSettingsSchema.safeParse(candidate);
      if (validated.success) {
        candidate = validated.data;
      }
    }

    return candidate;
  }

  private async applyVsCodeConfigChanges(): Promise<void> {
    if (typeof vscode.workspace?.getConfiguration !== 'function') {
      return;
    }
    const cfg = vscode.workspace.getConfiguration('devbalance');
    const draft = this.getSettings();
    for (const mapping of CONFIG_KEY_MAP) {
      const inspected = cfg.inspect<unknown>(mapping.vsCodeKey);
      const value = inspected?.globalValue ?? inspected?.defaultValue;
      if (value !== undefined) {
        mapping.write(draft, value);
      }
    }
    const validated = DevBalanceSettingsSchema.safeParse(draft);
    if (!validated.success) {
      this.logger.warn('Ignored invalid VS Code configuration change');
      return;
    }
    this.current = validated.data;
    await this.storage.setState(STORAGE_KEYS.SETTINGS, this.current);
    this.logger.info('Applied VS Code configuration update');
    this.emitChange();
  }

  private async pushToVsCodeConfiguration(settings: DevBalanceSettings): Promise<void> {
    if (!this.syncWithVsCodeConfig || typeof vscode.workspace?.getConfiguration !== 'function') {
      return;
    }
    this.isSyncingToVsCode = true;
    try {
      const cfg = vscode.workspace.getConfiguration('devbalance');
      for (const mapping of CONFIG_KEY_MAP) {
        const desired = mapping.read(settings);
        const inspected = cfg.inspect<unknown>(mapping.vsCodeKey);
        if ((inspected?.globalValue ?? inspected?.defaultValue) !== desired) {
          await cfg.update(mapping.vsCodeKey, desired, vscode.ConfigurationTarget.Global);
        }
      }
    } catch (err) {
      this.logger.warn(`Failed syncing settings to VS Code configuration: ${String(err)}`);
    } finally {
      this.isSyncingToVsCode = false;
    }
  }

  private emitChange(): void {
    const copy = this.getSettings();
    for (const listener of this.listeners) {
      listener(copy);
    }
  }
}
