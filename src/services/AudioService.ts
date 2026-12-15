import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { AudioAdapter, AudioPlaybackHandle } from '../audio/AudioAdapter';
import { LinuxAudioAdapter } from '../audio/LinuxAudioAdapter';
import { MacAudioAdapter } from '../audio/MacAudioAdapter';
import { WindowsAudioAdapter } from '../audio/WindowsAudioAdapter';
import { DEFAULT_AZAN_ASSET_RELATIVE, FILE_NAMES } from '../config/constants';
import type { StorageManager } from '../storage/StorageManager';
import type { AudioSettings, AudioState, DevBalanceSettings, PrayerOrJumuahName } from '../types';
import { inspectAudioFile } from '../utils/audioMetadata';
import type { Logger } from '../utils/logger';

type AudioStateListener = (state: AudioState) => void;

export function createPlatformAudioAdapter(): AudioAdapter {
  switch (process.platform) {
    case 'win32':
      return new WindowsAudioAdapter();
    case 'darwin':
      return new MacAudioAdapter();
    default:
      return new LinuxAudioAdapter();
  }
}

export class AudioService {
  private activeHandle: AudioPlaybackHandle | null = null;
  private isAutomaticPlayback = false;
  private readonly playedEventIds = new Map<string, number>();
  private readonly listeners = new Set<AudioStateListener>();
  private state: AudioState;

  constructor(
    private readonly extensionPath: string,
    private readonly storage: StorageManager,
    private readonly logger: Logger,
    private readonly adapter: AudioAdapter = createPlatformAudioAdapter()
  ) {
    const defaultPath = this.getDefaultAudioPath();
    this.state = {
      status: 'idle',
      activeSource: 'default',
      fileName: 'azan.mp3',
      filePath: defaultPath,
      durationSeconds: null,
      isDefaultAssetMissing: false,
      lastError: null
    };
  }

  getDefaultAudioPath(): string {
    return path.join(this.extensionPath, ...DEFAULT_AZAN_ASSET_RELATIVE);
  }

  getState(): AudioState {
    return { ...this.state };
  }

  onDidChangeState(listener: AudioStateListener): { dispose(): void } {
    this.listeners.add(listener);
    return {
      dispose: () => {
        this.listeners.delete(listener);
      }
    };
  }

  async refreshMetadata(audioSettings: AudioSettings): Promise<AudioState> {
    const defaultPath = this.getDefaultAudioPath();
    const defaultInspection = await inspectAudioFile(defaultPath);
    const hasCustom = Boolean(audioSettings.customFilePath);
    const targetPath =
      hasCustom && audioSettings.customFilePath ? audioSettings.customFilePath : defaultPath;

    const inspection =
      targetPath === defaultPath ? defaultInspection : await inspectAudioFile(targetPath);

    this.state = {
      ...this.state,
      activeSource: hasCustom && inspection.valid ? 'custom' : 'default',
      fileName:
        hasCustom && inspection.valid && audioSettings.customFileName
          ? audioSettings.customFileName
          : path.basename(defaultPath),
      filePath: hasCustom && inspection.valid ? targetPath : defaultPath,
      durationSeconds: inspection.valid ? inspection.durationSeconds : null,
      isDefaultAssetMissing: !defaultInspection.valid,
      lastError: inspection.valid ? null : (inspection.error ?? 'Audio asset unavailable')
    };

    if (!defaultInspection.valid) {
      this.logger.warn('Default Azan audio file missing or invalid', {
        path: defaultPath,
        reason: defaultInspection.error ?? 'unknown'
      });
    }

    this.emitState();
    return this.getState();
  }

  async handleSettingsChanged(settings: DevBalanceSettings): Promise<void> {
    if (!settings.audio.enabled && this.activeHandle && this.isAutomaticPlayback) {
      this.logger.info('Stopping active automatic Azan playback because audio was disabled');
      await this.stop();
    }
    await this.refreshMetadata(settings.audio);
  }

  async playPrayerAzan(
    prayer: PrayerOrJumuahName,
    settings: DevBalanceSettings,
    options: {
      eventId: string;
      isQuietHours: boolean;
      isFocusMode: boolean;
    }
  ): Promise<{ played: boolean; reason?: string }> {
    if (!settings.audio.enabled) {
      return { played: false, reason: 'Global Azan audio disabled' };
    }
    if (!settings.audio.perPrayer[prayer]) {
      return { played: false, reason: `Audio disabled for ${prayer}` };
    }
    if (settings.audio.respectQuietHours && options.isQuietHours) {
      return { played: false, reason: 'Quiet hours active' };
    }
    if (settings.audio.respectFocusMode && options.isFocusMode) {
      return { played: false, reason: 'Focus mode active' };
    }
    if (this.hasAlreadyPlayedEvent(options.eventId)) {
      return { played: false, reason: 'Duplicate event prevented' };
    }

    this.markEventPlayed(options.eventId);
    const ok = await this.startPlayback(settings.audio, prayer, true);
    return ok
      ? { played: true }
      : { played: false, reason: this.state.lastError ?? 'Playback failed' };
  }

  async preview(settings: DevBalanceSettings): Promise<{ ok: boolean; error?: string }> {
    const ok = await this.startPlayback(settings.audio, 'preview', false);
    return ok
      ? { ok: true }
      : { ok: false, error: this.state.lastError ?? 'Audio playback failed' };
  }

  async stop(): Promise<void> {
    const handle = this.activeHandle;
    this.activeHandle = null;
    this.isAutomaticPlayback = false;
    if (handle) {
      try {
        await handle.stop();
      } catch (err) {
        this.logger.error('Failed stopping audio playback cleanly', err);
      }
    }
    this.state = {
      ...this.state,
      status: 'idle',
      currentPrayer: undefined
    };
    this.emitState();
  }

  async importCustomAudioFile(sourceFilePath: string): Promise<{
    filePath: string;
    fileName: string;
    durationSeconds: number | null;
  }> {
    const inspection = await inspectAudioFile(sourceFilePath);
    if (!inspection.valid) {
      throw new Error(inspection.error ?? 'Selected file is not a valid MP3 or WAV audio file.');
    }

    const customDir = this.storage.getFilePath(FILE_NAMES.CUSTOM_AUDIO_DIR);
    await fs.mkdir(customDir, { recursive: true });
    const ext = path.extname(sourceFilePath).toLowerCase();
    const originalName = path.basename(sourceFilePath);
    const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const destPath = path.join(customDir, `custom-${Date.now()}-${safeName}`);
    await fs.copyFile(sourceFilePath, destPath);

    this.logger.info('Imported custom Azan audio file', {
      fileName: originalName,
      format: inspection.format,
      durationSeconds: inspection.durationSeconds ?? 0
    });

    return {
      filePath: destPath,
      fileName: originalName.endsWith(ext) ? originalName : `${originalName}${ext}`,
      durationSeconds: inspection.durationSeconds
    };
  }

  async dispose(): Promise<void> {
    await this.stop();
    this.listeners.clear();
  }

  private async startPlayback(
    audioSettings: AudioSettings,
    context: PrayerOrJumuahName | 'preview',
    automatic: boolean
  ): Promise<boolean> {
    await this.stop();
    await this.refreshMetadata(audioSettings);

    const targetPath = this.state.filePath;
    const inspection = await inspectAudioFile(targetPath);
    if (!inspection.valid) {
      const errMsg = inspection.error ?? 'Audio file missing or invalid.';
      this.state = {
        ...this.state,
        status: 'error',
        lastError: errMsg,
        currentPrayer: undefined
      };
      this.logger.error('Cannot play Azan audio', errMsg);
      this.emitState();
      return false;
    }

    const availability = await this.adapter.isAvailable();
    if (!availability.available) {
      const errMsg =
        availability.reason ??
        `Audio playback unavailable on platform ${this.adapter.platformName}`;
      this.state = {
        ...this.state,
        status: 'error',
        lastError: errMsg,
        currentPrayer: undefined
      };
      this.logger.error('Audio adapter unavailable', errMsg);
      this.emitState();
      return false;
    }

    let pendingHandle: AudioPlaybackHandle | null = null;
    try {
      const volume01 = Math.max(0, Math.min(1, audioSettings.volume / 100));
      const handle = await this.adapter.play(targetPath, volume01);
      pendingHandle = handle;
      this.activeHandle = handle;
      this.isAutomaticPlayback = automatic;
      if (handle.ready) await handle.ready;
      if (this.activeHandle !== handle) return false;
      this.state = {
        ...this.state,
        status: 'playing',
        lastError: null,
        currentPrayer: context
      };
      this.emitState();

      handle.onComplete((err) => {
        if (this.activeHandle !== handle) {
          return;
        }
        this.activeHandle = null;
        this.isAutomaticPlayback = false;
        this.state = {
          ...this.state,
          status: err ? 'error' : 'idle',
          lastError: err ? err.message : null,
          currentPrayer: undefined
        };
        if (err) {
          this.logger.error('Audio playback failed during play', err);
        }
        this.emitState();
      });

      return true;
    } catch (err) {
      if (pendingHandle && this.activeHandle !== pendingHandle) return false;
      const msg = err instanceof Error ? err.message : String(err);
      this.activeHandle = null;
      this.isAutomaticPlayback = false;
      this.state = {
        ...this.state,
        status: 'error',
        lastError: msg,
        currentPrayer: undefined
      };
      this.logger.error('Failed to start audio playback', err);
      this.emitState();
      return false;
    }
  }

  private hasAlreadyPlayedEvent(eventId: string): boolean {
    const now = Date.now();
    for (const [id, ts] of this.playedEventIds.entries()) {
      if (now - ts > 24 * 60 * 60 * 1000) {
        this.playedEventIds.delete(id);
      }
    }
    return this.playedEventIds.has(eventId);
  }

  private markEventPlayed(eventId: string): void {
    this.playedEventIds.set(eventId, Date.now());
  }

  private emitState(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
