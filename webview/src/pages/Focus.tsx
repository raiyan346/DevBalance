import React from 'react';
import { FocusTimer } from '../components/FocusTimer';
import { WellnessCard } from '../components/WellnessCard';
import { useApp } from '../context/AppContext';

export const FocusPage: React.FC = () => {
  const { snapshot, send, t, compact } = useApp();
  if (!snapshot) return null;

  const { pomodoro, salah } = snapshot.settings;

  return (
    <div className="space-y-3">
      <FocusTimer compactCard={compact} />

      {/* Pomodoro Settings */}
      <div className="db-card p-3 space-y-2.5">
        <div className="text-xs font-semibold text-violet-300">{t('focus.title')}</div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          <label className="space-y-1">
            <span className="opacity-75">Focus (min)</span>
            <input
              type="number"
              min={1}
              max={180}
              value={pomodoro.focusMinutes}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: {
                    pomodoro: { focusMinutes: Math.max(1, Math.min(180, Number(e.target.value) || 25)) }
                  }
                })
              }
              className="db-input"
            />
          </label>
          <label className="space-y-1">
            <span className="opacity-75">Short Break</span>
            <input
              type="number"
              min={1}
              max={60}
              value={pomodoro.shortBreakMinutes}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: {
                    pomodoro: {
                      shortBreakMinutes: Math.max(1, Math.min(60, Number(e.target.value) || 5))
                    }
                  }
                })
              }
              className="db-input"
            />
          </label>
          <label className="space-y-1">
            <span className="opacity-75">Long Break</span>
            <input
              type="number"
              min={1}
              max={90}
              value={pomodoro.longBreakMinutes}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: {
                    pomodoro: {
                      longBreakMinutes: Math.max(1, Math.min(90, Number(e.target.value) || 15))
                    }
                  }
                })
              }
              className="db-input"
            />
          </label>
          <label className="space-y-1">
            <span className="opacity-75">{t('focus.dailyGoal')}</span>
            <input
              type="number"
              min={1}
              max={24}
              value={pomodoro.dailyGoalSessions}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: {
                    pomodoro: {
                      dailyGoalSessions: Math.max(1, Math.min(24, Number(e.target.value) || 8))
                    }
                  }
                })
              }
              className="db-input"
            />
          </label>
        </div>

        <div className="flex flex-col gap-1.5 pt-1 text-[11px]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={pomodoro.suppressNonEssentialReminders}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { pomodoro: { suppressNonEssentialReminders: e.target.checked } }
                })
              }
              className="accent-violet-500"
            />
            <span>{t('focus.focusModeToggle')}</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={!salah.suppressDuringFocus}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { salah: { suppressDuringFocus: !e.target.checked } }
                })
              }
              className="accent-emerald-500"
            />
            <span>{t('focus.salahDuringFocus')}</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={pomodoro.autoStartBreaks}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { pomodoro: { autoStartBreaks: e.target.checked } }
                })
              }
              className="accent-violet-500"
            />
            <span>{t('focus.autoBreaks')}</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={pomodoro.autoStartFocus}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { pomodoro: { autoStartFocus: e.target.checked } }
                })
              }
              className="accent-violet-500"
            />
            <span>{t('focus.autoFocus')}</span>
          </label>
        </div>
      </div>

      {/* Wellness Breaks Section */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold text-orange-300">{t('wellness.title')}</h2>
        <WellnessCard />
      </div>
    </div>
  );
};
