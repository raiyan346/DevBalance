import { spawn } from 'node:child_process';
import * as fs from 'node:fs/promises';
import type { AudioAdapter, AudioPlaybackHandle } from './AudioAdapter';

const AFPLAY_PATH = '/usr/bin/afplay';

export class MacAudioAdapter implements AudioAdapter {
  readonly platformName = 'macos';

  async isAvailable(): Promise<{ available: boolean; reason?: string }> {
    if (process.platform !== 'darwin') {
      return { available: false, reason: 'Not running on macOS' };
    }
    try {
      await fs.access(AFPLAY_PATH, fs.constants.X_OK);
      return { available: true };
    } catch {
      return { available: false, reason: 'macOS built-in afplay utility not found at /usr/bin/afplay.' };
    }
  }

  async play(filePath: string, volume01: number): Promise<AudioPlaybackHandle> {
    const clampedVol = Math.max(0, Math.min(1, volume01));
    const child = spawn(AFPLAY_PATH, ['-v', clampedVol.toFixed(3), filePath], {
      shell: false,
      stdio: ['ignore', 'ignore', 'pipe']
    });

    let stopped = false;
    let stderrText = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderrText += chunk.toString('utf8');
    });

    const listeners = new Set<(error?: Error) => void>();
    let completed = false;
    let completionError: Error | undefined;

    const finalize = (err?: Error) => {
      if (completed) {
        return;
      }
      completed = true;
      completionError = err;
      for (const cb of listeners) {
        cb(err);
      }
      listeners.clear();
    };

    child.once('error', (err) => finalize(err));
    child.once('exit', (code) => {
      if (stopped || code === 0) {
        finalize(undefined);
      } else {
        finalize(new Error(stderrText.trim() || `afplay exited with code ${code ?? 'unknown'}`));
      }
    });

    return {
      stop: async () => {
        if (stopped || completed) {
          return;
        }
        stopped = true;
        child.kill('SIGTERM');
      },
      onComplete: (callback) => {
        if (completed) {
          callback(completionError);
        } else {
          listeners.add(callback);
        }
      }
    };
  }
}
