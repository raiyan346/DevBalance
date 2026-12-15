import { BuddySettings } from './components/mascot/BuddySettings';
import { HydrationBuddy, HydrationBuddyPrompt } from './components/mascot/HydrationBuddy';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BarChart, Bar, Tooltip, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { AppProvider, useApp } from './context/AppContext';
import { Navigation } from './components/Navigation';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardPage } from './pages/Dashboard';
import { FocusPage } from './pages/Focus';
import { HydrationPage } from './pages/Hydration';
import { SalahPage } from './pages/Salah';
import { RemindersPage } from './pages/Reminders';
import './styles/index.css';

function Analytics() {
  const { snapshot, t, send, viewMode } = useApp();
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [confirm, setConfirm] = useState(false);
  if (!snapshot) return null;
  const { points, totals } = snapshot.analytics[range];
  return (
    <section className="space-y-3">
      <h2>{t('analytics.title')}</h2>
      {viewMode === 'sidebar' && (
        <button onClick={() => send({ type: 'openAnalyticsPanel' })}>
          {t('analytics.openFullPanel')} ↗
        </button>
      )}
      <div className="flex gap-2">
        {(['daily', 'weekly', 'monthly'] as const).map((r) => (
          <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>
            {t('analytics.' + r)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {Object.entries({
          totalWater: totals.waterMl + ' ml',
          avgWater: Math.round(totals.averageWaterMl) + ' ml',
          goalDays: totals.goalDaysMet,
          totalFocus: totals.focusMinutes + ' min',
          completedSessions: totals.focusSessions,
          salahHistoryChart: totals.prayersCompleted,
          'categories.wellness': totals.wellnessBreaks,
          'nav.reminders': totals.customCompleted
        }).map(([k, v]) => (
          <div className="db-card p-3" key={k}>
            {t(
              k.startsWith('categories')
                ? 'settings.' + k
                : k.startsWith('nav')
                  ? k
                  : 'analytics.' + k
            )}
            <strong className="block text-lg">{v}</strong>
          </div>
        ))}
      </div>
      {Object.values(totals).every((n) => !n) && <p>{t('analytics.emptyState')}</p>}
      <div className="grid lg:grid-cols-2 gap-3">
        {[
          ['waterMl', 'analytics.waterIntakeChart', '#0ea5e9'],
          ['focusMinutes', 'analytics.totalFocus', '#9575ef'],
          ['wellnessBreaks', 'settings.categories.wellness', '#f59e0b'],
          ['prayersCompleted', 'analytics.salahHistoryChart', '#10b981']
        ].map(([key, label, color]) => (
          <div className="db-card min-w-0 p-3" key={key}>
            {t(label)}
            <ResponsiveContainer width="100%" height={176}>
              <BarChart data={points}>
                <XAxis dataKey="label" fontSize={10} stroke="currentColor" />
                <YAxis width={40} fontSize={10} allowDecimals={false} stroke="currentColor" />
                <Tooltip contentStyle={{ background: 'var(--vscode-editor-background)' }} />
                <Bar
                  name={t(label)}
                  dataKey={key}
                  fill={color}
                  maxBarSize={42}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ))}
      </div>
      {(['json', 'csv'] as const).map((format) => (
        <button key={format} onClick={() => send({ type: 'exportHistory', format })}>
          {t(format === 'csv' ? 'analytics.exportCsv' : 'analytics.exportJson')}
        </button>
      ))}
      {confirm ? (
        <div>
          {t('analytics.confirmResetHistory')}
          <button
            onClick={() => {
              send({ type: 'resetAllHistory' });
              setConfirm(false);
            }}
          >
            {t('common.delete')}
          </button>
          <button onClick={() => setConfirm(false)}>{t('common.cancel')}</button>
        </div>
      ) : (
        <button onClick={() => setConfirm(true)}>{t('analytics.resetHistory')}</button>
      )}
    </section>
  );
}

function Settings() {
  const { snapshot, t, send } = useApp();
  const [confirm, setConfirm] = useState(false);
  if (!snapshot) return null;
  const labels: Record<string, string> = {
    enabled: 'statusBarEnabled',
    showNextPrayer: 'statusBarNextPrayer',
    showWaterCountdown: 'statusBarWater',
    showFocusTimer: 'statusBarFocus',
    compact: 'statusBarCompact',
    respectQuietHours: 'quietHoursEnabled',
    missedReminderBehavior: 'missedBehavior'
  };
  const choices: Record<string, string[]> = {
    language: ['en', 'ta'],
    timeFormat: ['12h', '24h'],
    missedReminderBehavior: ['skip', 'summarize', 'deliverLatest'],
    compactMode: ['auto', 'compact', 'expanded'],
    reducedMotion: ['system', 'reduce', 'no-preference']
  };
  return (
    <section className="space-y-3">
      <h2>{t('settings.title')}</h2>
      <BuddySettings />
      {(['general', 'statusBar', 'notifications', 'appearance'] as const).map((group) => (
        <div key={group} className="db-card p-3 space-y-3">
          <strong>
            {group === 'statusBar' ? 'Status bar' : t('settings.categories.' + group)}
          </strong>
          {Object.entries(snapshot.settings[group])
            .filter(([k]) => !['soundEnabled', 'showDailySummary', 'remindersPaused'].includes(k))
            .map(([key, value]) => {
              const update = (v: string | boolean) =>
                send({ type: 'updateSettings', patch: { [group]: { [key]: v } } });
              return (
                <label className="flex justify-between items-center gap-2" key={key}>
                  {t('settings.' + (labels[key] ?? key))}
                  {choices[key] ? (
                    <select
                      className="db-input max-w-[55%]"
                      value={String(value)}
                      onChange={(e) => update(e.target.value)}
                    >
                      {choices[key].map((v) => (
                        <option value={v} key={v}>
                          {key === 'missedReminderBehavior'
                            ? t('settings.missedBehaviors.' + v)
                            : v === 'ta'
                              ? 'தமிழ்'
                              : v === 'en'
                                ? 'English'
                                : v}
                        </option>
                      ))}
                    </select>
                  ) : typeof value === 'boolean' ? (
                    <input
                      type="checkbox"
                      checked={value}
                      onChange={(e) => update(e.target.checked)}
                    />
                  ) : (
                    <input
                      type="time"
                      value={String(value)}
                      onChange={(e) => e.target.value && update(e.target.value)}
                    />
                  )}
                </label>
              );
            })}
        </div>
      ))}
      <p>{t('settings.privacySummary')}</p>
      <button onClick={() => send({ type: 'exportSettings' })}>
        {t('settings.exportSettings')}
      </button>
      <label className="block">
        {t('settings.importSettings')}
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) send({ type: 'importSettings', json: await file.text() });
          }}
        />
      </label>
      <button
        onClick={() => {
          if (confirm) send({ type: 'resetSettings' });
          setConfirm(!confirm);
        }}
      >
        {t(confirm ? 'common.reset' : 'settings.resetDefaults')}
      </button>
      {confirm && <button onClick={() => setConfirm(false)}>{t('common.cancel')}</button>}
    </section>
  );
}

function App() {
  const { snapshot, section, viewMode, logoUri, toast, dismissToast, send, t } = useApp();
  if (!snapshot) return <p role="status">DevBalance…</p>;
  const Page = {
    overview: DashboardPage,
    hydration: HydrationPage,
    salah: SalahPage,
    focus: FocusPage,
    reminders: RemindersPage,
    analytics: Analytics,
    settings: Settings
  }[section];
  const paused = snapshot.settings.general.remindersPaused;
  return (
    <main className="mx-auto max-w-6xl p-3 space-y-3">
      <header className="flex items-center gap-2">
        <img width="28" src={logoUri} alt="" />
        <strong className="mr-auto text-sm">DevBalance</strong>
        <button onClick={() => send({ type: 'togglePauseReminders', paused: !paused })}>
          {t(paused ? 'common.resume' : 'common.pause')}
        </button>
      </header>
      {viewMode === 'sidebar' && <Navigation />}
      {section !== 'overview' &&
        snapshot.warnings.map((w) => (
          <p role="alert" key={w}>
            {w}
          </p>
        ))}
      {toast && (
        <button role="status" className="db-card sticky top-1 z-50 p-2" onClick={dismissToast}>
          {toast.message} ×
        </button>
      )}
      <Page />
    </main>
  );
}
const root = document.getElementById('root')!;
createRoot(root).render(
  <ErrorBoundary>
    {location.hash === '#desktop-buddy-prompt' ? (
      <HydrationBuddyPrompt />
    ) : root.dataset.view === 'buddy' || location.hash === '#desktop-buddy' ? (
      <HydrationBuddy />
    ) : (
      <AppProvider
        logoUri={root.dataset.logoUri ?? ''}
        initialViewMode={root.dataset.view === 'analytics' ? 'analytics' : 'sidebar'}
      >
        <App />
      </AppProvider>
    )}
  </ErrorBoundary>
);
