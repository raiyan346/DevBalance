import React from 'react';
import { FolderOpen, Play, RotateCcw, Square, Music2, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';

function formatDuration(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '--';
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(1).padStart(4, '0');
  return mins > 0 ? `${mins}:${rem}` : `${sec.toFixed(2)}s`;
}

export const AudioPlayer: React.FC = () => {
  const { snapshot, send, t } = useApp();
  if (!snapshot) return null;
  const { audio, settings } = snapshot;
  const isPlaying = audio.status === 'playing';

  return (
    <div className="db-card p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Music2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate">{audio.fileName}</div>
            <div className="text-[11px] opacity-70 flex items-center gap-2">
              <span>
                {t('audio.duration')}: {formatDuration(audio.durationSeconds)}
              </span>
              <span>•</span>
              <span
                className={
                  isPlaying
                    ? 'text-emerald-400 font-medium'
                    : audio.status === 'error'
                      ? 'text-red-400 font-medium'
                      : ''
                }
              >
                {isPlaying
                  ? t('audio.statusPlaying')
                  : audio.status === 'error'
                    ? t('audio.statusError')
                    : t('audio.statusIdle')}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isPlaying ? (
            <button
              type="button"
              onClick={() => send({ type: 'previewAudio' })}
              className="db-btn-primary inline-flex items-center gap-1"
              title={t('audio.preview')}
            >
              <Play className="w-3.5 h-3.5" />
              <span>{t('audio.preview')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => send({ type: 'stopAudio' })}
              className="db-btn-secondary inline-flex items-center gap-1 border-red-500/40 text-red-300"
              title={t('audio.stop')}
            >
              <Square className="w-3.5 h-3.5" />
              <span>{t('audio.stop')}</span>
            </button>
          )}
        </div>
      </div>

      {audio.lastError && (
        <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{audio.lastError}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => send({ type: 'selectCustomAudio' })}
          className="db-btn-secondary inline-flex items-center gap-1.5 text-[11px]"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>{t('audio.changeFile')}</span>
        </button>

        {settings.audio.customFilePath && (
          <button
            type="button"
            onClick={() => send({ type: 'resetDefaultAudio' })}
            className="db-btn-secondary inline-flex items-center gap-1.5 text-[11px]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('audio.resetDefault')}</span>
          </button>
        )}
      </div>
    </div>
  );
};
