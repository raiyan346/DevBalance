import React from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, MapPin, Clock, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PrayerCountdown } from './PrayerCountdown';

export const FridayCard: React.FC<{ onConfigureClick?: () => void }> = ({ onConfigureClick }) => {
  const { snapshot, t, formatTime, shouldReduceMotion, isDocumentHidden, setSection } = useApp();
  if (!snapshot) return null;

  const { prayerSchedule, settings } = snapshot;
  if (!prayerSchedule.isFriday) return null;

  const jumuahItem = prayerSchedule.prayers.find((p) => p.name === 'jumuah');

  return (
    <div className="relative overflow-hidden rounded-xl border border-emerald-500/40 bg-gradient-to-br from-emerald-950/60 via-teal-950/40 to-amber-950/30 p-3.5">
      {/* Subtle Islamic geometric background lattice */}
      <svg
        className="absolute right-0 top-0 h-full w-40 opacity-15 pointer-events-none"
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
      >
        <rect x="35" y="15" width="50" height="50" stroke="#fbbf24" strokeWidth="1.2" />
        <rect
          x="35"
          y="15"
          width="50"
          height="50"
          transform="rotate(45 60 40)"
          stroke="#34d399"
          strokeWidth="1.2"
        />
        <circle cx="60" cy="40" r="16" stroke="#fbbf24" strokeWidth="1" strokeDasharray="3 3" />
      </svg>

      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-amber-300 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('prayers.jumuahMubarak')}</span>
          </div>

          {prayerSchedule.jumuahNeedsConfiguration ? (
            <div className="space-y-2 pt-1">
              <p className="text-xs text-amber-200/90 flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{t('prayers.jumuahNeedsConfig')}</span>
              </p>
              <button
                type="button"
                onClick={() => (onConfigureClick ? onConfigureClick() : setSection('salah'))}
                className="db-btn-primary text-xs"
              >
                {t('prayers.configureJumuah')}
              </button>
            </div>
          ) : jumuahItem ? (
            <div className="space-y-1">
              <div className="text-lg font-bold text-emerald-200 flex items-baseline gap-2">
                <span className="tabular-nums">
                  {formatTime(jumuahItem.timestamp, prayerSchedule.timezone)}
                </span>
                {!jumuahItem.isPassed && (
                  <span className="text-xs font-medium text-amber-300">
                    ({t('overview.inTime')} <PrayerCountdown targetTimestamp={jumuahItem.timestamp} />)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] opacity-85">
                {prayerSchedule.mosqueName && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-emerald-400" />
                    {prayerSchedule.mosqueName}
                  </span>
                )}
                {prayerSchedule.khutbahTimeIso && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-amber-300" />
                    Khutbah:{' '}
                    {formatTime(new Date(prayerSchedule.khutbahTimeIso).getTime(), prayerSchedule.timezone)}
                  </span>
                )}
                {settings.friday.prepReminderEnabled && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-200">
                    Prep: {settings.friday.prepReminderMinutes}m before
                  </span>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Animated crescent moon */}
        <motion.svg
          width="42"
          height="42"
          viewBox="0 0 42 42"
          fill="none"
          aria-hidden="true"
          animate={
            shouldReduceMotion || isDocumentHidden
              ? undefined
              : { rotate: [-2, 3, -2], y: [0, -2, 0] }
          }
          transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
          className="shrink-0"
        >
          <path
            d="M25.5 9.5C19.8 10.3 15.8 15.4 16.5 21.1C17.2 26.4 21.5 30.3 26.8 30.7C20.1 32.5 13 28.1 11.6 21C10.2 13.9 15.2 7.2 22.3 7.5C23.5 7.6 24.6 8.3 25.5 9.5Z"
            fill="#fbbf24"
          />
          <circle cx="30" cy="14" r="1.5" fill="#fde68a" />
        </motion.svg>
      </div>
    </div>
  );
};
