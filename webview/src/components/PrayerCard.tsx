import React from 'react';
import { motion } from 'framer-motion';
import { Check, Volume2, VolumeX } from 'lucide-react';
import type { CalculatedPrayerItem } from '../../../src/types';
import { useApp } from '../context/AppContext';
import { PrayerIllustration } from './PrayerIllustrations';
import { PrayerCountdown } from './PrayerCountdown';

interface PrayerCardProps {
  prayer: CalculatedPrayerItem;
  timezone: string;
  compact?: boolean;
}

export const PrayerCard: React.FC<PrayerCardProps> = ({ prayer, timezone, compact = false }) => {
  const { snapshot, send, t, formatTime, shouldReduceMotion } = useApp();
  const completionTracking = snapshot?.settings.salah.enableCompletionTracking ?? true;
  const audioGlobal = snapshot?.settings.audio.enabled ?? false;
  const audioForPrayer = snapshot?.settings.audio.perPrayer[prayer.name] ?? false;

  return (
    <div
      className={`db-card px-3 py-2.5 flex items-center justify-between gap-2 ${
        prayer.isNext
          ? 'border-emerald-500/60 bg-emerald-500/[0.07]'
          : prayer.isPassed
            ? 'opacity-75'
            : ''
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <PrayerIllustration prayer={prayer.name} size={compact ? 28 : 34} animate={!shouldReduceMotion} />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-[13px] truncate">
              {t(`prayers.${prayer.name}`)}
            </span>
            <span className="text-[11px] opacity-65 font-normal">
              {t(`prayers.arabic.${prayer.name}`)}
            </span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
              {t(`prayers.sourceLabels.${prayer.source}`)}
              {prayer.offsetMinutes !== 0
                ? ` (${prayer.offsetMinutes > 0 ? `+${prayer.offsetMinutes}` : prayer.offsetMinutes}m)`
                : ''}
            </span>
          </div>

          <div className="text-[11px] opacity-75 flex items-center gap-2 mt-0.5">
            <span className="tabular-nums font-medium">{formatTime(prayer.timestamp, timezone)}</span>
            {prayer.isNext && (
              <span className="text-emerald-400">
                • {t('overview.inTime')}{' '}
                <PrayerCountdown targetTimestamp={prayer.timestamp} />
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {audioGlobal && (
          <span
            title={audioForPrayer ? t('audio.enableAzan') : t('common.disabled')}
            className={`p-1 rounded ${audioForPrayer ? 'text-emerald-400' : 'opacity-35'}`}
          >
            {audioForPrayer ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </span>
        )}

        {completionTracking && (
          <button
            type="button"
            onClick={() =>
              send({
                type: 'markPrayerComplete',
                prayer: prayer.name,
                completed: !prayer.completed
              })
            }
            aria-label={t('prayers.markPrayed')}
            title={prayer.completed ? t('prayers.prayed') : t('prayers.markPrayed')}
            className={`h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors border ${
              prayer.completed
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : 'border-[var(--vscode-panel-border,rgba(128,128,128,0.25))] hover:bg-[var(--vscode-list-hoverBackground)]'
            }`}
          >
            <motion.span
              initial={false}
              animate={prayer.completed && !shouldReduceMotion ? { scale: [0.7, 1.15, 1] } : { scale: 1 }}
              transition={{ duration: 0.25 }}
            >
              <Check className="w-3.5 h-3.5" />
            </motion.span>
            {!compact && <span>{prayer.completed ? t('prayers.prayed') : t('prayers.markPrayed')}</span>}
          </button>
        )}
      </div>
    </div>
  );
};
