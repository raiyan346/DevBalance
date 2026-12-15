import { spawn } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { AudioAdapter, AudioPlaybackHandle } from './AudioAdapter';

interface LinuxPlayerCandidate {
  bin: string;
  supportsMp3: boolean;
  buildArgs: (filePath: string, volume01: number) => string[];
}

const CANDIDATES: LinuxPlayerCandidate[] = [
  {
    bin: 'mpv',
    supportsMp3: true,
    buildArgs: (filePath, vol) => [
      '--no-video',
      '--really-quiet',
      `--volume=${Math.round(vol * 100)}`,
      filePath
    ]
  },
  {
    bin: 'ffplay',
    supportsMp3: true,
    buildArgs: (filePath, vol) => [
      '-nodisp',
      '-autoexit',
      '-loglevel',
      'quiet',
      '-volume',
      String(Math.round(vol * 100)),
      filePath
    ]
  },
  {
    bin: 'cvlc',
    supportsMp3: true,
    buildArgs: (filePath, vol) => [
      '--play-and-exit',
      '--intf',
      'dummy',
      '--gain',
      vol.toFixed(2),
      filePath
    ]
  },
  {
    bin: 'mpg123',
    supportsMp3: true,
    buildArgs: (filePath, vol) => ['-q', '-f', String(Math.round(vol * 32768)), filePath]
  },
  {
    bin: 'paplay',
    supportsMp3: false,
    buildArgs: (filePath, vol) => [`--volume=${Math.round(vol * 65536)}`, filePath]
  },
  {
    bin: 'aplay',
    supportsMp3: false,
    buildArgs: (filePath) => ['-q', filePath]
  }
];

async function findExecutableInPath(binName: string): Promise<string | null> {
  const pathEnv = process.env.PATH ?? '';
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, binName);
    try {
      await fs.access(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // Continue scanning PATH
    }
  }
  return null;
}

export class LinuxAudioAdapter implements AudioAdapter {
  readonly platformName = 'linux';

  async isAvailable(): Promise<{ available: boolean; reason?: string }> {
    if (process.platform !== 'linux') {
      return { available: false, reason: 'Not running on Linux' };
    }
    const found = await this.resolvePlayer('mp3');
    if (found) {
      return { available: true };
    }
    return {
      available: false,
      reason:
        'No Linux MP3 audio CLI found. Install mpv, ffmpeg (ffplay), vlc (cvlc), or mpg123 to enable desktop Azan playback.'
    };
  }

  async play(filePath: string, volume01: number): Promise<AudioPlaybackHandle> {
    const ext = path.extname(filePath).toLowerCase() === '.wav' ? 'wav' : 'mp3';
    const resolved = await this.resolvePlayer(ext);
    if (!resolved) {
      throw new Error(
        'No compatible Linux audio player found (mpv, ffplay, cvlc, or mpg123). Install one to play desktop audio.'
      );
    }

    const clampedVol = Math.max(0, Math.min(1, volume01));
    const args = resolved.candidate.buildArgs(filePath, clampedVol);
    const child = spawn(resolved.binPath, args, {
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
      if (completed) return;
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
        finalize(
          new Error(
            stderrText.trim() || `${resolved.candidate.bin} exited with code ${code ?? 'unknown'}`
          )
        );
      }
    });

    return {
      stop: async () => {
        if (stopped || completed) return;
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

  private async resolvePlayer(
    format: 'mp3' | 'wav'
  ): Promise<{ candidate: LinuxPlayerCandidate; binPath: string } | null> {
    for (const candidate of CANDIDATES) {
      if (format === 'mp3' && !candidate.supportsMp3) {
        continue;
      }
      const binPath = await findExecutableInPath(candidate.bin);
      if (binPath) {
        return { candidate, binPath };
      }
    }
    return null;
  }
}
