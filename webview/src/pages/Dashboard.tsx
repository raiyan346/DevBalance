import React from 'react';
import {
  Bell,
  BellOff,
  Droplets,
  Flame,
  MapPin,
  Pause,
  Play,
  Settings as SettingsIcon,
  Sparkles,
  AlertTriangle
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FridayCard } from '../components/FridayCard';
import { PrayerCard } from '../components/PrayerCard';
import { PrayerCountdown } from '../components/PrayerCountdown';
import { WaterWave } from '../components/WaterWave';
import { formatCountdownHMS, useLiveNow } from '../hooks/useCountdown';

function getGreetingKey(hour: number): string {
  if (hour >= 5 && hour < 12) return 'greetings.morning';
  if (hour >= 12 && hour < 17) return 'greetings.afternoon';
  if (hour >= 17 && hour < 21) return 'greetings.evening';
  return 'greetings.night';
}

export const DashboardPage: React.FC = () => {
  const { snapshot, send, t, setSection, formatTime, compact, isDocumentHidden } = useApp();
  const now = useLiveNow(isDocumentHidden, 1000);

  if (!snapshot) return null;

  const { settings, prayerSchedule, todayHydration, pomodoro, upcomingEvents, todayStats, warnings } =
    snapshot;
  const lang = settings.general.language;

  const currentHour = new Date(now).getHours();
  const formattedDate = new Intl.DateTimeFormat(lang === 'ta' ? 'ta-IN' : 'en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    timeZone: prayerSchedule.timezone
  }).format(new Date(now));

  const nextPrayer = prayerSchedule.nextPrayer;
  const glassMl = settings.hydration.defaultGlassMl;

  return (
    <div className="space-y-3">
      {/* Header Greeting & Location */}
      <div className="db-card p-3.5 bg-gradient-to-br from-sky-500/[0.08] via-transparent to-emerald-500/[0.08]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-sm font-bold tracking-tight">{t(getGreetingKey(currentHour))}</h1>
            <div className="text-[11px] opacity-75 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{formattedDate}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-emerald-400" />
                {settings.salah.location.city}, {settings.salah.location.country}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                send({
                  type: 'togglePauseReminders',
                  paused: !settings.general.remindersPaused
                })
              }
              title={
                settings.general.remindersPaused
                  ? t('common.resume')
                  : t('common.pause')
              }
              className={`p-1.5 rounded-lg border text-xs ${
                settings.general.remindersPaused
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-[var(--vscode-panel-border)] hover:bg-[var(--vscode-list-hoverBackground)]'
              }`}
            >
              {settings.general.remindersPaused ? (
                <BellOff className="w-3.5 h-3.5" />
              ) : (
                <Bell className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setSection('settings')}
              title={t('common.quickSettings')}
              className="p-1.5 rounded-lg border border-[var(--vscode-panel-border)] hover:bg-[var(--vscode-list-hoverBackground)]"
            >
              <SettingsIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Banners */}
      {settings.general.remindersPaused && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 flex items-center justify-between gap-2">
          <span>{t('overview.remindersPausedBanner')}</span>
          <button
            type="button"
            onClick={() => send({ type: 'togglePauseReminders', paused: false })}
            className="underline font-medium"
          >
            {t('common.resume')}
          </button>
        </div>
      )}

      {pomodoro.focusModeActive && (
        <div className="rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-[11px] text-violet-200">
          {t('overview.focusModeBanner')}
        </div>
      )}

      {warnings.map((w, idx) => (
        <div
          key={idx}
          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{w}</span>
        </div>
      ))}

      {/* Friday Jumu'ah Card */}
      <FridayCard />

      {/* Next Prayer Hero + Hydration Hero */}
      <div className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
        {/* Next Prayer */}
        <div className="db-card p-3 space-y-2 border-emerald-500/35">
          <div className="flex items-center justify-between text-[11px] opacity-75">
            <span>{t('overview.nextPrayer')}</span>
            <button
              type="button"
              onClick={() => setSection('salah')}
              className="text-emerald-400 hover:underline"
            >
              {t('nav.salah')}
            </button>
          </div>
          {nextPrayer ? (
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-base font-bold text-emerald-300">
                    {t(`prayers.${nextPrayer.name}`)}
                  </span>
                  <span className="ml-1.5 text-xs opacity-65">
                    {t(`prayers.arabic.${nextPrayer.name}`)}
                  </span>
                </div>
                <span className="text-xs font-medium tabular-nums">
                  {formatTime(nextPrayer.timestamp, prayerSchedule.timezone)}
                </span>
              </div>
              <div className="text-lg text-emerald-400">
                <PrayerCountdown targetTimestamp={nextPrayer.timestamp} />
              </div>
            </div>
          ) : (
            <div className="text-xs opacity-70">{t('common.noData')}</div>
          )}
        </div>

        {/* Daily Water Progress */}
        <div className="db-card p-3 flex items-center justify-between gap-3 border-sky-500/35">
          <div className="space-y-2 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] opacity-75">
              <Droplets className="w-3.5 h-3.5 text-sky-400" />
              <span>{t('overview.dailyHydration')}</span>
            </div>
            <div className="text-sm font-bold tabular-nums">
              {todayHydration.totalMl} / {todayHydration.goalMl} {t('common.ml')}
            </div>
            <button
              type="button"
              onClick={() => send({ type: 'logWater', amountMl: glassMl })}
              className="db-btn-primary bg-sky-600 hover:bg-sky-500 text-white text-[11px] inline-flex items-center gap-1"
            >
              <Droplets className="w-3 h-3" />
              <span>{t('overview.quickLogWater', { amount: glassMl })}</span>
            </button>
          </div>
          <div className="shrink-0">
            <WaterWave
              totalMl={todayHydration.totalMl}
              goalMl={todayHydration.goalMl}
              size={84}
            />
          </div>
        </div>
      </div>

      {/* Active Focus Timer Compact Strip */}
      <div className="db-card p-3 flex items-center justify-between gap-2 border-violet-500/30">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-violet-500/15 text-violet-300 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate">{t(`focus.phases.${pomodoro.phase}`)}</div>
            <div className="text-[11px] font-mono tabular-nums opacity-80">
              {String(
                Math.floor(
                  (pomodoro.isRunning && pomodoro.phaseEndsAt
                    ? Math.max(0, Math.ceil((pomodoro.phaseEndsAt - now) / 1000))
                    : pomodoro.remainingSeconds) / 60
                )
              ).padStart(2, '0')}
              :
              {String(
                (pomodoro.isRunning && pomodoro.phaseEndsAt
                  ? Math.max(0, Math.ceil((pomodoro.phaseEndsAt - now) / 1000))
                  : pomodoro.remainingSeconds) % 60
              ).padStart(2, '0')}{' '}
              • {pomodoro.completedSessionsToday}/{settings.pomodoro.dailyGoalSessions}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              send({
                type: 'pomodoroAction',
                action: pomodoro.isRunning ? 'pause' : pomodoro.isPaused ? 'resume' : 'start'
              })
            }
            className="db-btn-secondary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
          >
            {pomodoro.isRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>
              {pomodoro.isRunning
                ? t('common.pause')
                : pomodoro.isPaused
                  ? t('common.resume')
                  : t('common.start')}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSection('focus')}
            className="text-[11px] text-violet-400 hover:underline px-1"
          >
            {t('nav.focus')}
          </button>
        </div>
      </div>

      {/* Today's Five Prayers */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-semibold opacity-90">{t('overview.todaySchedule')}</h2>
          <button
            type="button"
            onClick={() => setSection('salah')}
            className="text-[11px] text-emerald-400 hover:underline"
          >
            {t('common.edit')}
          </button>
        </div>
        <div className="space-y-1.5">
          {prayerSchedule.prayers.map((prayer) => (
            <PrayerCard
              key={prayer.name}
              prayer={prayer}
              timezone={prayerSchedule.timezone}
              compact={compact}
            />
          ))}
        </div>
      </div>

      {/* Daily Wellness Summary */}
      {settings.appearance.showDailySummary && (
        <div className="db-card p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-orange-400" />
              {t('overview.dailyWellness')}
            </span>
            <button
              type="button"
              onClick={() => setSection('analytics')}
              className="text-[11px] text-amber-400 hover:underline"
            >
              {t('nav.analytics')}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-lg bg-emerald-500/10 p-2">
              <div className="text-sm font-bold tabular-nums text-emerald-300">
                {todayStats.prayersCompleted}/5
              </div>
              <div className="text-[10px] opacity-75">{t('overview.prayersCompleted')}</div>
            </div>
            <div className="rounded-lg bg-sky-500/10 p-2">
              <div className="text-sm font-bold tabular-nums text-sky-300">
                {Math.round((todayHydration.totalMl / Math.max(1, todayHydration.goalMl)) * 100)}%
              </div>
              <div className="text-[10px] opacity-75">{t('overview.waterGoal')}</div>
            </div>
            <div className="rounded-lg bg-violet-500/10 p-2">
              <div className="text-sm font-bold tabular-nums text-violet-300">
                {todayStats.focusMinutes}m
              </div>
              <div className="text-[10px] opacity-75">{t('overview.focusMinutes')}</div>
            </div>
            <div className="rounded-lg bg-orange-500/10 p-2">
              <div className="text-sm font-bold tabular-nums text-orange-300">
                {todayStats.wellnessBreaks}
              </div>
              <div className="text-[10px] opacity-75">{t('overview.wellnessBreaks')}</div>
            </div>
          </div>
        </div>
      )}

      {/* Upcoming Reminders Queue */}
      <div className="db-card p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold">{t('overview.upcomingReminders')}</span>
          <button
            type="button"
            onClick={() => setSection('reminders')}
            className="text-[11px] text-blue-400 hover:underline"
          >
            {t('nav.reminders')}
          </button>
        </div>
        {upcomingEvents.length === 0 ? (
          <div className="text-[11px] opacity-65">{t('overview.noUpcoming')}</div>
        ) : (
          <div className="space-y-1">
            {upcomingEvents.slice(0, 5).map((evt) => (
              <div
                key={evt.id}
                className="flex items-center justify-between gap-2 text-[11px] py-1 border-b last:border-b-0 border-[var(--vscode-panel-border,rgba(128,128,128,0.12))]"
              >
                <span className="truncate font-medium">{evt.title}</span>
                <span className="tabular-nums opacity-75 shrink-0 font-mono">
                  {formatTime(evt.triggerAt, prayerSchedule.timezone)} (
                  {formatCountdownHMS(evt.triggerAt, now)})
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
