import React, { useMemo, useState } from 'react';
import { Globe, RefreshCw, Search } from 'lucide-react';
import { searchOfflineCities } from '../../../src/config/locations';
import type {
  CalculationMethodName,
  MadhabName,
  PrayerName,
  PrayerTimingMode
} from '../../../src/types';
import { AudioSettings } from '../components/AudioSettings';
import { FridayCard } from '../components/FridayCard';
import { PrayerCard } from '../components/PrayerCard';
import { useApp } from '../context/AppContext';

const CALC_METHODS: CalculationMethodName[] = [
  'MuslimWorldLeague',
  'Egyptian',
  'Karachi',
  'UmmAlQura',
  'Dubai',
  'MoonsightingCommittee',
  'NorthAmerica',
  'Kuwait',
  'Qatar',
  'Singapore',
  'Tehran',
  'Turkey',
  'Other'
];

const PRAYER_NAMES: PrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const SalahPage: React.FC = () => {
  const { snapshot, send, t, compact } = useApp();
  const [cityQuery, setCityQuery] = useState('');
  const [showCityDropdown, setShowCityDropdown] = useState(false);

  const cityMatches = useMemo(() => searchOfflineCities(cityQuery), [cityQuery]);

  if (!snapshot) return null;
  const { settings, prayerSchedule } = snapshot;
  const { salah, friday } = settings;

  return (
    <div className="space-y-3">
      {/* Friday Jumu'ah Banner */}
      <FridayCard />

      {/* Today's Schedule */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold">{t('overview.todaySchedule')}</h2>
          <button
            type="button"
            onClick={() => send({ type: 'recalculatePrayers' })}
            className="db-btn-secondary px-2 py-1 text-[11px] inline-flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{t('prayers.recalculate')}</span>
          </button>
        </div>

        {prayerSchedule.locationError && (
          <div className="text-[11px] text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-2">
            {prayerSchedule.locationError}
          </div>
        )}

        <div className="space-y-1.5">
          {prayerSchedule.prayers.map((p) => (
            <PrayerCard
              key={p.name}
              prayer={p}
              timezone={prayerSchedule.timezone}
              compact={compact}
            />
          ))}
        </div>
        <p className="text-[10px] opacity-65 px-0.5">{t('prayers.privacyNote')}</p>
      </div>

      {/* Location & Calculation Configuration */}
      <div className="db-card p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold">{t('prayers.locationTitle')}</span>
          <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
            <input
              type="checkbox"
              checked={salah.enabled}
              onChange={(e) =>
                send({ type: 'updateSettings', patch: { salah: { enabled: e.target.checked } } })
              }
              className="accent-emerald-500"
            />
            <span>{t('common.enabled')}</span>
          </label>
        </div>

        {/* Offline City Search */}
        <div className="relative space-y-1">
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 opacity-55 absolute left-2.5 top-2" />
              <input
                type="text"
                value={cityQuery}
                onFocus={() => setShowCityDropdown(true)}
                onChange={(e) => {
                  setCityQuery(e.target.value);
                  setShowCityDropdown(true);
                }}
                placeholder={t('prayers.searchCityPlaceholder')}
                className="db-input pl-7"
              />
            </div>
            {salah.location.allowOnlineGeocoding && cityQuery.trim() && (
              <button
                type="button"
                onClick={() => {
                  send({ type: 'geocodeCity', query: cityQuery.trim() });
                  setShowCityDropdown(false);
                }}
                className="db-btn-secondary px-2.5 text-[11px] inline-flex items-center gap-1 shrink-0"
              >
                <Globe className="w-3 h-3" />
                <span>{t('prayers.onlineLookupButton')}</span>
              </button>
            )}
          </div>

          {showCityDropdown && cityMatches.length > 0 && (
            <div className="max-h-40 overflow-y-auto rounded-lg border border-[var(--vscode-panel-border)] bg-[var(--vscode-editorWidget-background)] divide-y divide-[var(--vscode-panel-border,rgba(128,128,128,0.14))]">
              {cityMatches.map((item) => (
                <button
                  key={`${item.city}-${item.country}`}
                  type="button"
                  onClick={() => {
                    send({
                      type: 'updateSettings',
                      patch: {
                        salah: {
                          location: {
                            city: item.city,
                            region: item.region,
                            country: item.country,
                            latitude: item.latitude,
                            longitude: item.longitude,
                            timezone: item.timezone
                          },
                          calculationMethod: item.recommendedMethod
                        }
                      }
                    });
                    setCityQuery('');
                    setShowCityDropdown(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 text-[11px] hover:bg-[var(--vscode-list-hoverBackground)] flex items-center justify-between gap-2"
                >
                  <span>
                    {item.city}, {item.region}, {item.country}
                  </span>
                  <span className="opacity-65 font-mono text-[10px]">{item.timezone}</span>
                </button>
              ))}
            </div>
          )}

          <label className="inline-flex items-center gap-1.5 text-[10px] opacity-75 cursor-pointer pt-0.5">
            <input
              type="checkbox"
              checked={salah.location.allowOnlineGeocoding}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { salah: { location: { allowOnlineGeocoding: e.target.checked } } }
                })
              }
              className="accent-emerald-500"
            />
            <span>{t('prayers.useOnlineSearch')}</span>
          </label>
        </div>

        {/* Manual Coordinates & Timezone */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
          <label className="space-y-1">
            <span className="opacity-75">{t('prayers.city')}</span>
            <input
              type="text"
              value={salah.location.city}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { salah: { location: { city: e.target.value } } }
                })
              }
              className="db-input"
            />
          </label>
          <label className="space-y-1">
            <span className="opacity-75">{t('prayers.region')}</span>
            <input
              type="text"
              value={salah.location.region}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { salah: { location: { region: e.target.value } } }
                })
              }
              className="db-input"
            />
          </label>
          <label className="space-y-1">
            <span className="opacity-75">{t('prayers.country')}</span>
            <input
              type="text"
              value={salah.location.country}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { salah: { location: { country: e.target.value } } }
                })
              }
              className="db-input"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
          <label className="space-y-1">
            <span className="opacity-75">{t('prayers.latitude')}</span>
            <input
              type="number"
              step="0.0001"
              min={-90}
              max={90}
              value={salah.location.latitude}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= -90 && v <= 90) {
                  send({ type: 'updateSettings', patch: { salah: { location: { latitude: v } } } });
                }
              }}
              className="db-input"
            />
          </label>
          <label className="space-y-1">
            <span className="opacity-75">{t('prayers.longitude')}</span>
            <input
              type="number"
              step="0.0001"
              min={-180}
              max={180}
              value={salah.location.longitude}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= -180 && v <= 180) {
                  send({ type: 'updateSettings', patch: { salah: { location: { longitude: v } } } });
                }
              }}
              className="db-input"
            />
          </label>
          <label className="space-y-1">
            <span className="opacity-75">{t('prayers.timezone')}</span>
            <input
              type="text"
              value={salah.location.timezone}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { salah: { location: { timezone: e.target.value } } }
                })
              }
              className="db-input"
            />
          </label>
        </div>

        {/* Calculation Method, Madhab, Mode */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
          <label className="space-y-1">
            <span className="opacity-75">Calculation Method</span>
            <select
              value={salah.calculationMethod}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: {
                    salah: { calculationMethod: e.target.value as CalculationMethodName }
                  }
                })
              }
              className="db-input"
            >
              {CALC_METHODS.map((m) => (
                <option key={m} value={m}>
                  {t(`prayers.methods.${m}`)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="opacity-75">Asr Madhab</span>
            <select
              value={salah.madhab}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { salah: { madhab: e.target.value as MadhabName } }
                })
              }
              className="db-input"
            >
              <option value="Shafi">{t('prayers.madhab.Shafi')}</option>
              <option value="Hanafi">{t('prayers.madhab.Hanafi')}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="opacity-75">Timing Mode</span>
            <select
              value={salah.timingMode}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { salah: { timingMode: e.target.value as PrayerTimingMode } }
                })
              }
              className="db-input"
            >
              <option value="auto">{t('prayers.timingModes.auto')}</option>
              <option value="autoWithOffsets">{t('prayers.timingModes.autoWithOffsets')}</option>
              <option value="manual">{t('prayers.timingModes.manual')}</option>
            </select>
          </label>
        </div>

        {/* Offsets or Manual Times */}
        {salah.timingMode === 'autoWithOffsets' && (
          <div className="space-y-1.5 pt-1 border-t border-[var(--vscode-panel-border,rgba(128,128,128,0.16))]">
            <div className="text-[11px] font-medium">{t('prayers.offsetsTitle')}</div>
            <div className="grid grid-cols-5 gap-1.5 text-[11px]">
              {PRAYER_NAMES.map((p) => (
                <label key={p} className="space-y-0.5 text-center">
                  <span className="opacity-75 block">{t(`prayers.${p}`)}</span>
                  <input
                    type="number"
                    min={-180}
                    max={180}
                    value={salah.offsets[p]}
                    onChange={(e) =>
                      send({
                        type: 'updateSettings',
                        patch: { salah: { offsets: { [p]: Number(e.target.value) || 0 } } }
                      })
                    }
                    className="db-input text-center px-1"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {salah.timingMode === 'manual' && (
          <div className="space-y-1.5 pt-1 border-t border-[var(--vscode-panel-border,rgba(128,128,128,0.16))]">
            <div className="text-[11px] font-medium">{t('prayers.manualTimesTitle')}</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[11px]">
              {PRAYER_NAMES.map((p) => (
                <label key={p} className="space-y-0.5">
                  <span className="opacity-75 block">{t(`prayers.${p}`)}</span>
                  <input
                    type="time"
                    value={salah.manualTimes[p]}
                    onChange={(e) =>
                      send({
                        type: 'updateSettings',
                        patch: { salah: { manualTimes: { [p]: e.target.value } } }
                      })
                    }
                    className="db-input px-1.5"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Friday Jumu'ah Configuration */}
      <div className="db-card p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-emerald-300">{t('prayers.fridayTitle')}</span>
          <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
            <input
              type="checkbox"
              checked={friday.enabled}
              onChange={(e) =>
                send({ type: 'updateSettings', patch: { friday: { enabled: e.target.checked } } })
              }
              className="accent-emerald-500"
            />
            <span>{t('common.enabled')}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
          <label className="space-y-1">
            <span className="opacity-75">{t('prayers.congregationTime')}</span>
            <input
              type="time"
              value={friday.congregationTime ?? ''}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: {
                    friday: { congregationTime: e.target.value ? e.target.value : null }
                  }
                })
              }
              className="db-input"
            />
          </label>
          <label className="space-y-1">
            <span className="opacity-75">{t('prayers.khutbahTime')}</span>
            <input
              type="time"
              value={friday.khutbahTime ?? ''}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: {
                    friday: { khutbahTime: e.target.value ? e.target.value : null }
                  }
                })
              }
              className="db-input"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
          <label className="space-y-1">
            <span className="opacity-75">{t('prayers.mosqueName')}</span>
            <input
              type="text"
              value={friday.mosqueName}
              placeholder="Local Masjid"
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  patch: { friday: { mosqueName: e.target.value } }
                })
              }
              className="db-input"
            />
          </label>

          <label className="space-y-1">
            <span className="opacity-75">{t('prayers.prepReminder')}</span>
            <select
              value={friday.prepReminderEnabled ? String(friday.prepReminderMinutes) : 'off'}
              onChange={(e) => {
                if (e.target.value === 'off') {
                  send({
                    type: 'updateSettings',
                    patch: { friday: { prepReminderEnabled: false } }
                  });
                } else {
                  send({
                    type: 'updateSettings',
                    patch: {
                      friday: {
                        prepReminderEnabled: true,
                        prepReminderMinutes: Number(e.target.value)
                      }
                    }
                  });
                }
              }}
              className="db-input"
            >
              <option value="off">{t('prayers.noPrep')}</option>
              <option value="5">5 min</option>
              <option value="10">10 min</option>
              <option value="15">15 min</option>
              <option value="30">30 min</option>
              <option value="60">60 min</option>
            </select>
          </label>
        </div>
      </div>

      {/* Azan Audio Controls */}
      <AudioSettings />
    </div>
  );
};
