import React from 'react';
import type { AudioTimingMode, PrayerOrJumuahName } from '../../../src/types';
import { useApp } from '../context/AppContext';
import { AudioPlayer } from './AudioPlayer';
import { VolumeSlider } from './VolumeSlider';

const PRAYER_LIST: PrayerOrJumuahName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'jumuah'];

export const AudioSettings: React.FC = () => {
  const { snapshot, send, t } = useApp();
  if (!snapshot) return null;

  const { audio } = snapshot.settings;

  return (
    <div className="space-y-3">
      <div className="db-card p-3 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-semibold">{t('audio.enableAzan')}</div>
            <p className="text-[11px] opacity-70">{t('audio.disabledByDefaultHint')}</p>
          </div>
          <input
            type="checkbox"
            checked={audio.enabled}
            aria-label={t('audio.enableAzan')}
            onChange={(e) => send({ type: 'updateSettings', patch: { audio: { enabled: e.target.checked } } })}
            className="h-4 w-4 accent-emerald-500 cursor-pointer mt-0.5"
          />
        </div>

        <VolumeSlider
          value={audio.volume}
          label={t('audio.volume')}
          onChange={(volume) => send({ type: 'updateSettings', patch: { audio: { volume } } })}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="space-y-1 text-[11px]">
            <span className="opacity-75 block">{t('audio.timing')}</span>
            <select
              value={audio.timing}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { audio: { timing: e.target.value as AudioTimingMode } }
                })
              }
              className="db-input"
            >
              <option value="atTime">{t('audio.timings.atTime')}</option>
              <option value="before5">{t('audio.timings.before5')}</option>
              <option value="before10">{t('audio.timings.before10')}</option>
              <option value="before15">{t('audio.timings.before15')}</option>
              <option value="custom">{t('audio.timings.custom')}</option>
            </select>
          </label>

          {audio.timing === 'custom' && (
            <label className="space-y-1 text-[11px]">
              <span className="opacity-75 block">{t('audio.timings.custom')}</span>
              <input
                type="number"
                min={0}
                max={60}
                value={audio.customOffsetMinutes}
                onChange={(e) =>
                  send({
                    type: 'updateSettings',
                    patch: {
                      audio: { customOffsetMinutes: Math.max(0, Math.min(60, Number(e.target.value) || 0)) }
                    }
                  })
                }
                className="db-input"
              />
            </label>
          )}
        </div>

        <div className="space-y-1.5 pt-1 border-t border-[var(--vscode-panel-border,rgba(128,128,128,0.2))]">
          <div className="text-[11px] font-medium opacity-85">{t('audio.perPrayer')}</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {PRAYER_LIST.map((prayer) => (
              <label
                key={prayer}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--vscode-panel-border,rgba(128,128,128,0.2))] px-2.5 py-1.5 text-[11px] cursor-pointer"
              >
                <span>{t(`prayers.${prayer}`)}</span>
                <input
                  type="checkbox"
                  checked={audio.perPrayer[prayer]}
                  onChange={(e) =>
                    send({
                      type: 'updateSettings',
                      patch: { audio: { perPrayer: { [prayer]: e.target.checked } } }
                    })
                  }
                  className="accent-emerald-500"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-4 pt-1 text-[11px]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={audio.respectQuietHours}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { audio: { respectQuietHours: e.target.checked } }
                })
              }
              className="accent-emerald-500"
            />
            <span>{t('audio.respectQuietHours')}</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={audio.respectFocusMode}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { audio: { respectFocusMode: e.target.checked } }
                })
              }
              className="accent-emerald-500"
            />
            <span>{t('audio.respectFocusMode')}</span>
          </label>
        </div>
      </div>

      <AudioPlayer />
    </div>
  );
};
