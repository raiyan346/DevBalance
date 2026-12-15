import React, { useState } from 'react';
import { Clock, Droplets, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { WaterWave } from '../components/WaterWave';
import { BuddySettings } from '../components/mascot/BuddySettings';
import { useApp } from '../context/AppContext';
import { formatCountdownHMS, useLiveNow } from '../hooks/useCountdown';

const PRESET_ML = [100, 150, 200, 250, 500];

export const HydrationPage: React.FC = () => {
  const { snapshot, send, t, formatTime, isDocumentHidden } = useApp();
  const [customMl, setCustomMl] = useState('300');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const now = useLiveNow(isDocumentHidden, 1000);

  if (!snapshot) return null;
  const { todayHydration, settings, nextHydrationAt, prayerSchedule } = snapshot;
  const remaining = Math.max(0, todayHydration.goalMl - todayHydration.totalMl);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.round(Number(customMl));
    if (Number.isFinite(val) && val >= 10 && val <= 5000) {
      send({ type: 'logWater', amountMl: val });
    }
  };

  return (
    <div className="space-y-3">
      {/* Main Wave Card */}
      <div className="db-card p-4 flex flex-col items-center space-y-3 border-sky-500/35">
        <WaterWave totalMl={todayHydration.totalMl} goalMl={todayHydration.goalMl} size={156} />

        <div className="text-center space-y-1">
          <div className="text-xs opacity-80">
            {remaining > 0
              ? t('hydration.remaining', { amount: remaining })
              : t('hydration.goalReached')}
          </div>
          {nextHydrationAt && settings.hydration.enabled && !settings.general.remindersPaused && (
            <div className="text-[11px] text-sky-300 inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              <span>
                {t('hydration.nextReminder')}: {formatCountdownHMS(nextHydrationAt, now)}
              </span>
            </div>
          )}
        </div>

        {/* Quick add presets */}
        <div className="flex flex-wrap justify-center gap-1.5">
          {PRESET_ML.map((ml) => (
            <button
              key={ml}
              type="button"
              onClick={() => send({ type: 'logWater', amountMl: ml })}
              className="db-btn-secondary px-2.5 py-1.5 text-[11px] border-sky-500/30 hover:border-sky-400 inline-flex items-center gap-1"
            >
              <Droplets className="w-3 h-3 text-sky-400" />
              <span>
                +{ml} {t('common.ml')}
              </span>
            </button>
          ))}
        </div>

        {/* Custom amount + Undo + Snooze */}
        <form onSubmit={handleCustomSubmit} className="flex items-center gap-1.5 w-full max-w-xs">
          <input
            type="number"
            min={10}
            max={5000}
            value={customMl}
            onChange={(e) => setCustomMl(e.target.value)}
            aria-label={t('hydration.customAmount')}
            className="db-input text-center"
          />
          <button type="submit" className="db-btn-primary shrink-0">
            {t('common.add')}
          </button>
          <button
            type="button"
            onClick={() => send({ type: 'undoLastWater' })}
            disabled={todayHydration.entries.length === 0}
            title={t('common.undo')}
            className="db-btn-secondary shrink-0 disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => send({ type: 'snoozeHydration' })}
            className="db-btn-secondary shrink-0 text-[11px]"
          >
            {t('common.snooze')}
          </button>
        </form>
      </div>

      {/* Inline Editable Hydration Settings */}
      <div className="db-card p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold">{t('hydration.title')}</span>
          <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.hydration.enabled}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { hydration: { enabled: e.target.checked } }
                })
              }
              className="accent-sky-500"
            />
            <span>{t('common.enabled')}</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <label className="space-y-1">
            <span className="opacity-75">{t('hydration.intervalLabel')} (min)</span>
            <input
              type="number"
              min={5}
              max={360}
              value={settings.hydration.intervalMinutes}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: {
                    hydration: {
                      intervalMinutes: Math.max(5, Math.min(360, Number(e.target.value) || 30))
                    }
                  }
                })
              }
              className="db-input"
            />
          </label>
          <label className="space-y-1">
            <span className="opacity-75">{t('hydration.goalLabel')}</span>
            <input
              type="number"
              min={250}
              max={10000}
              step={50}
              value={settings.hydration.dailyGoalMl}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: {
                    hydration: {
                      dailyGoalMl: Math.max(250, Math.min(10000, Number(e.target.value) || 2000))
                    }
                  }
                })
              }
              className="db-input"
            />
          </label>
          <label className="space-y-1">
            <span className="opacity-75">{t('hydration.glassLabel')} (ml)</span>
            <input
              type="number"
              min={50}
              max={2000}
              step={25}
              value={settings.hydration.defaultGlassMl}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: {
                    hydration: {
                      defaultGlassMl: Math.max(50, Math.min(2000, Number(e.target.value) || 250))
                    }
                  }
                })
              }
              className="db-input"
            />
          </label>
          <label className="space-y-1">
            <span className="opacity-75">{t('hydration.snoozeLabel')} (min)</span>
            <input
              type="number"
              min={1}
              max={120}
              value={settings.hydration.snoozeMinutes}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: {
                    hydration: {
                      snoozeMinutes: Math.max(1, Math.min(120, Number(e.target.value) || 5))
                    }
                  }
                })
              }
              className="db-input"
            />
          </label>
        </div>

        <label className="inline-flex items-center gap-2 text-[11px] cursor-pointer">
          <input
            type="checkbox"
            checked={settings.hydration.respectWorkingHours}
            onChange={(e) =>
              send({
                type: 'updateSettings',
                patch: { hydration: { respectWorkingHours: e.target.checked } }
              })
            }
            className="accent-sky-500"
          />
          <span>{t('hydration.workingHoursNote')}</span>
        </label>
      </div>

      <BuddySettings showHydrationControls={false} />

      {/* Today's Entries History */}
      <div className="db-card p-3 space-y-2">
        <div className="text-xs font-semibold">{t('hydration.todayEntries')}</div>
        {todayHydration.entries.length === 0 ? (
          <div className="text-[11px] opacity-65">{t('hydration.noEntries')}</div>
        ) : (
          <div className="space-y-1.5">
            {[...todayHydration.entries].reverse().map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 text-[11px] py-1 border-b last:border-b-0 border-[var(--vscode-panel-border,rgba(128,128,128,0.14))]"
              >
                {editingId === entry.id ? (
                  <div className="flex items-center gap-1.5 flex-1">
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      className="db-input w-20 py-0.5"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Math.round(Number(editValue));
                        if (val >= 10 && val <= 5000) {
                          send({ type: 'editWaterEntry', entryId: entry.id, amountMl: val });
                        }
                        setEditingId(null);
                      }}
                      className="db-btn-primary py-0.5 px-2 text-[10px]"
                    >
                      {t('common.save')}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Droplets className="w-3 h-3 text-sky-400" />
                    <span className="font-semibold tabular-nums">
                      {entry.amountMl} {t('common.ml')}
                    </span>
                    <span className="opacity-65 tabular-nums">
                      {formatTime(entry.timestamp, prayerSchedule.timezone)}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(entry.id);
                      setEditValue(String(entry.amountMl));
                    }}
                    className="p-1 opacity-75 hover:opacity-100"
                    title={t('common.edit')}
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => send({ type: 'deleteWaterEntry', entryId: entry.id })}
                    className="p-1 text-red-400 opacity-75 hover:opacity-100"
                    title={t('common.delete')}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
