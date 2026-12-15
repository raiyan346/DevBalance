import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { Eye, Activity, Footprints, Armchair, CheckCircle2, Play, SkipForward } from 'lucide-react';
import type { WellnessReminderType } from '../../../src/types';
import { useApp } from '../context/AppContext';
import { useLiveNow } from '../hooks/useCountdown';

const WELLNESS_ICONS: Record<WellnessReminderType, React.ComponentType<{ className?: string }>> = {
  eyeRest: Eye,
  stretch: Activity,
  stand: Armchair,
  walk: Footprints,
  posture: CheckCircle2
};

export const WellnessCard: React.FC = () => {
  const { snapshot, send, t, shouldReduceMotion, isDocumentHidden } = useApp();
  const activeBreak = snapshot?.activeWellnessBreak ?? null;
  const now = useLiveNow(!activeBreak || isDocumentHidden, 1000);

  useEffect(() => {
    if (activeBreak && now >= activeBreak.endsAt) {
      send({ type: 'completeWellnessBreak', wellnessType: activeBreak.type });
    }
  }, [activeBreak, now, send]);

  if (!snapshot) return null;

  const { wellness } = snapshot.settings;
  const types: WellnessReminderType[] = ['eyeRest', 'stretch', 'stand', 'walk', 'posture'];

  return (
    <div className="space-y-2.5">
      {activeBreak && (
        <div className="db-card p-3.5 border-orange-500/50 bg-orange-500/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <motion.div
                animate={shouldReduceMotion ? undefined : { scale: [1, 1.08, 1] }}
                transition={{ duration: 2.2, repeat: Infinity }}
                className="w-8 h-8 rounded-lg bg-orange-500/20 flex items-center justify-center text-orange-300"
              >
                <Eye className="w-4 h-4" />
              </motion.div>
              <div>
                <div className="text-xs font-semibold text-orange-200">
                  {t(`wellness.${activeBreak.type}`)} — {t('wellness.breakActive')}
                </div>
                <div className="text-[11px] opacity-80">{t(`wellness.${activeBreak.type}Desc`)}</div>
              </div>
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-orange-300">
              {Math.max(0, Math.ceil((activeBreak.endsAt - now) / 1000))}s
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => send({ type: 'completeWellnessBreak', wellnessType: activeBreak.type })}
              className="db-btn-primary text-[11px]"
            >
              {t('common.complete')}
            </button>
            <button
              type="button"
              onClick={() => send({ type: 'skipWellnessBreak', wellnessType: activeBreak.type })}
              className="db-btn-secondary text-[11px]"
            >
              {t('wellness.skipBreak')}
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2">
        {types.map((wType) => {
          const Icon = WELLNESS_ICONS[wType];
          const item = wellness[wType];
          const nextTs = snapshot.nextWellnessAt[wType];
          return (
            <div key={wType} className="db-card p-2.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-orange-500/15 text-orange-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{t(`wellness.${wType}`)}</div>
                    <div className="text-[11px] opacity-70">{t(`wellness.${wType}Desc`)}</div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={item.enabled}
                  aria-label={t(`wellness.${wType}`)}
                  onChange={(e) =>
                    send({
                      type: 'updateSettings',
                      patch: { wellness: { [wType]: { enabled: e.target.checked } } }
                    })
                  }
                  className="accent-orange-500 mt-1 cursor-pointer"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--vscode-panel-border,rgba(128,128,128,0.16))]">
                <div className="flex items-center gap-2 text-[11px]">
                  <label className="inline-flex items-center gap-1">
                    <span className="opacity-70">{t('wellness.intervalMinutes')}:</span>
                    <input
                      type="number"
                      min={1}
                      max={360}
                      value={item.intervalMinutes}
                      onChange={(e) =>
                        send({
                          type: 'updateSettings',
                          patch: {
                            wellness: {
                              [wType]: {
                                intervalMinutes: Math.max(1, Math.min(360, Number(e.target.value) || 20))
                              }
                            }
                          }
                        })
                      }
                      className="db-input w-14 py-0.5 px-1.5 text-[11px]"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1">
                    <span className="opacity-70">{t('wellness.breakSeconds')}:</span>
                    <input
                      type="number"
                      min={5}
                      max={1800}
                      value={item.breakSeconds}
                      onChange={(e) =>
                        send({
                          type: 'updateSettings',
                          patch: {
                            wellness: {
                              [wType]: {
                                breakSeconds: Math.max(5, Math.min(1800, Number(e.target.value) || 20))
                              }
                            }
                          }
                        })
                      }
                      className="db-input w-14 py-0.5 px-1.5 text-[11px]"
                    />
                  </label>
                </div>

                <div className="flex items-center gap-1.5">
                  {nextTs && item.enabled && (
                    <span className="text-[10px] opacity-65 tabular-nums">
                      ~{Math.max(1, Math.ceil((nextTs - Date.now()) / 60_000))}m
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => send({ type: 'startWellnessBreak', wellnessType: wType })}
                    className="db-btn-secondary px-2 py-1 text-[11px] inline-flex items-center gap-1"
                  >
                    <Play className="w-3 h-3 text-orange-400" />
                    <span>{t('wellness.startBreak')}</span>
                  </button>
                  {activeBreak?.type === wType && (
                    <button
                      type="button"
                      onClick={() => send({ type: 'skipWellnessBreak', wellnessType: wType })}
                      className="db-btn-secondary px-2 py-1 text-[11px]"
                      title={t('wellness.skipBreak')}
                    >
                      <SkipForward className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
