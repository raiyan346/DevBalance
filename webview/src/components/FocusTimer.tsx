import React from 'react';
import { Pause, Play, RotateCcw, SkipForward, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useLiveNow } from '../hooks/useCountdown';
import { AnimatedProgressRing } from './AnimatedProgress';

export const FocusTimer: React.FC<{ compactCard?: boolean }> = ({ compactCard = false }) => {
  const { snapshot, send, t, isDocumentHidden } = useApp();
  const now = useLiveNow(isDocumentHidden || !snapshot?.pomodoro.isRunning, 1000);

  if (!snapshot) return null;
  const { pomodoro, settings } = snapshot;

  const remaining =
    pomodoro.isRunning && pomodoro.phaseEndsAt !== null
      ? Math.max(0, Math.ceil((pomodoro.phaseEndsAt - now) / 1000))
      : pomodoro.remainingSeconds;

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const mmss = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const total = Math.max(1, pomodoro.totalPhaseSeconds);
  const elapsedPct = Math.round(((total - remaining) / total) * 100);

  return (
    <div className="db-card p-3.5 space-y-3 border-violet-500/30">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-violet-300">
            {t(`focus.phases.${pomodoro.phase}`)}
          </div>
          <div className="text-[11px] opacity-75">
            {t('focus.sessionsToday')}: {pomodoro.completedSessionsToday} /{' '}
            {settings.pomodoro.dailyGoalSessions}
          </div>
        </div>

        {pomodoro.focusModeActive && (
          <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/20 border border-violet-400/30 px-2 py-0.5 text-[10px] text-violet-200">
            <ShieldAlert className="w-3 h-3" />
            Focus Mode
          </span>
        )}
      </div>

      <div className="flex flex-col items-center justify-center py-1">
        <AnimatedProgressRing
          id="pomodoro"
          percent={pomodoro.phase === 'idle' ? 0 : elapsedPct}
          size={compactCard ? 104 : 138}
          strokeWidth={compactCard ? 7 : 9}
          colorStart="#8b5cf6"
          colorEnd="#6366f1"
        >
          <div className="text-center">
            <div className="text-xl font-bold font-mono tabular-nums">{mmss}</div>
            <div className="text-[10px] opacity-65">
              {t('focus.cycleProgress')} {(pomodoro.cycleSessionCount % settings.pomodoro.longBreakInterval) + (pomodoro.phase === 'focus' ? 1 : 0)}/
              {settings.pomodoro.longBreakInterval}
            </div>
          </div>
        </AnimatedProgressRing>
      </div>

      <div className="flex items-center justify-center gap-2 flex-wrap">
        {!pomodoro.isRunning ? (
          <button
            type="button"
            onClick={() =>
              send({
                type: 'pomodoroAction',
                action: pomodoro.isPaused ? 'resume' : 'start'
              })
            }
            className="db-btn-primary inline-flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 text-white"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{pomodoro.isPaused ? t('common.resume') : t('common.start')}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => send({ type: 'pomodoroAction', action: 'pause' })}
            className="db-btn-secondary inline-flex items-center gap-1.5"
          >
            <Pause className="w-3.5 h-3.5" />
            <span>{t('common.pause')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => send({ type: 'pomodoroAction', action: 'skip' })}
          className="db-btn-secondary inline-flex items-center gap-1"
          title={t('common.skip')}
        >
          <SkipForward className="w-3.5 h-3.5" />
          <span>{t('common.skip')}</span>
        </button>

        <button
          type="button"
          onClick={() => send({ type: 'pomodoroAction', action: 'reset' })}
          className="db-btn-secondary inline-flex items-center gap-1"
          title={t('common.reset')}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t('common.reset')}</span>
        </button>
      </div>
    </div>
  );
};
