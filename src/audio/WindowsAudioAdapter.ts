import { spawn } from 'node:child_process';
import type { AudioAdapter, AudioPlaybackHandle } from './AudioAdapter';

const POWERSHELL_MEDIA_SCRIPT = [
  'Add-Type -AssemblyName PresentationCore,WindowsBase;',
  '$audioPath = $env:DEVBALANCE_AUDIO_PATH;',
  'if (-not $audioPath -or -not (Test-Path -LiteralPath $audioPath)) { Write-Error "Missing audio file"; exit 2 }',
  '$resolved = (Resolve-Path -LiteralPath $audioPath).Path;',
  '$vol = 0.8;',
  '[void][double]::TryParse($env:DEVBALANCE_AUDIO_VOLUME, [System.Globalization.NumberStyles]::Float, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$vol);',
  '$vol = [Math]::Max(0.0, [Math]::Min(1.0, $vol));',
  '$player = New-Object System.Windows.Media.MediaPlayer;',
  '$player.Volume = $vol;',
  '$frame = New-Object System.Windows.Threading.DispatcherFrame;',
  '$exitCode = 0;',
  '$player.Add_MediaEnded({ $frame.Continue = $false });',
  '$player.Add_MediaFailed({ param($s,$e); $script:exitCode = 3; $frame.Continue = $false });',
  '$timer = New-Object System.Windows.Threading.DispatcherTimer;',
  '$timer.Interval = [TimeSpan]::FromMinutes(5);',
  '$timer.Add_Tick({ $frame.Continue = $false });',
  '$timer.Start();',
  '$player.Open([System.Uri]::new($resolved));',
  '$player.Play();',
  '[System.Windows.Threading.Dispatcher]::PushFrame($frame);',
  '$timer.Stop();',
  '$player.Close();',
  'exit $exitCode;'
].join(' ');

export class WindowsAudioAdapter implements AudioAdapter {
  readonly platformName = 'windows';

  async isAvailable(): Promise<{ available: boolean; reason?: string }> {
    if (process.platform !== 'win32') {
      return { available: false, reason: 'Not running on Windows' };
    }
    return { available: true };
  }

  async play(filePath: string, volume01: number): Promise<AudioPlaybackHandle> {
    const clampedVol = Math.max(0, Math.min(1, volume01));
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-STA', '-Command', POWERSHELL_MEDIA_SCRIPT],
      {
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'pipe'],
        env: {
          ...process.env,
          DEVBALANCE_AUDIO_PATH: filePath,
          DEVBALANCE_AUDIO_VOLUME: clampedVol.toFixed(3)
        }
      }
    );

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

    child.once('error', (err) => {
      finalize(err);
    });

    child.once('exit', (code) => {
      if (stopped || code === 0) {
        finalize(undefined);
      } else {
        finalize(new Error(stderrText.trim() || `Windows audio player exited with code ${code ?? 'unknown'}`));
      }
    });

    return {
      stop: async () => {
        if (stopped || completed) {
          return;
        }
        stopped = true;
        child.kill();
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
