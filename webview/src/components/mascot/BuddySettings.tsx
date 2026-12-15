import { useApp } from '../../context/AppContext';
import { buddyDefaults } from '../../../../src/types/mascot';
export function BuddySettings() {
  const { snapshot, send } = useApp();
  if (!snapshot) return null;
  const { buddy, hydration, general } = snapshot.settings;
  const ta = general.language === 'ta';
  const label = (en: string, tamil: string) => (ta ? tamil : en);
  function update(key: string, value: string | number | boolean) {
    send({
      type: 'updateSettings',
      patch:
        key in hydration && key !== 'enabled'
          ? { hydration: { [key]: value } }
          : { buddy: { [key]: value } }
    });
  }
  const numbers: [string, string, number, number, number, number?][] = [
    [
      'intervalMinutes',
      label('Reminder (min)', 'இடைவெளி (நிமி)'),
      hydration.intervalMinutes,
      5,
      360
    ],
    ['defaultGlassMl', label('Glass (ml)', 'அளவு (மிலி)'), hydration.defaultGlassMl, 50, 2000],
    ['snoozeMinutes', label('Snooze (min)', 'ஒத்திவை (நிமி)'), hydration.snoozeMinutes, 1, 120],
    ['size', label('Height (px)', 'உயரம் (px)'), buddy.size, 72, 200],
    ['speed', label('Walking speed ×', 'நடை வேகம் ×'), buddy.speed, 0.5, 3, 0.1],
    ['walkSeconds', label('Walk (sec)', 'நடை (வினாடி)'), buddy.walkSeconds, 1, 15, 0.5],
    ['bubbleSeconds', label('Message (sec)', 'செய்தி (வினாடி)'), buddy.bubbleSeconds, 3, 120]
  ];
  return (
    <details className="db-card p-3 space-y-3">
      <summary className="cursor-pointer font-semibold">
        {label('Hydration Buddy', 'தண்ணீர் நண்பன்')}
      </summary>
      <label className="flex justify-between">
        {label('Water reminders', 'தண்ணீர் நினைவூட்டல்கள்')}
        <input
          type="checkbox"
          checked={hydration.enabled}
          onChange={(e) =>
            send({ type: 'updateSettings', patch: { hydration: { enabled: e.target.checked } } })
          }
        />
      </label>
      {(
        [
          ['enabled', 'Animated buddy', 'அசைவூட்டம்'],
          ['autoReveal', 'Reveal panel automatically', 'தானாகக் காட்டு'],
          ['sound', 'Buddy chime', 'ஒலி'],
          ['reducedMotion', 'Reduce motion', 'அசைவைக் குறை'],
          ['random', 'Random messages', 'சீரற்ற செய்திகள்'],
          ['hideInactive', 'Hide desktop buddy when inactive', 'செயலற்றபோது மறை']
        ] as const
      ).map(([k, en, tm]) => (
        <label key={k} className="flex justify-between">
          {label(en, tm)}
          <input type="checkbox" checked={buddy[k]} onChange={(e) => update(k, e.target.checked)} />
        </label>
      ))}
      <div className="grid grid-cols-2 gap-2">
        {numbers.map(([k, title, value, min, max, step]) => (
          <label key={k}>
            {title}
            <input
              className="db-input"
              key={value}
              type="number"
              min={min}
              max={max}
              step={step ?? 1}
              defaultValue={value}
              list={k === 'intervalMinutes' ? 'intervals' : undefined}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              onBlur={(e) => {
                const input = e.target;
                if (input.value && input.checkValidity()) update(k, input.valueAsNumber);
                else input.value = String(value);
              }}
            />
          </label>
        ))}
      </div>
      <datalist id="intervals">
        {[15, 30, 45, 60, 90].map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <label className="block">
        {label('Direction', 'திசை')}
        <select
          className="db-input"
          value={buddy.direction}
          onChange={(e) => update('direction', e.target.value)}
        >
          <option value="right">→</option>
          <option value="left">←</option>
        </select>
      </label>
      <label className="block">
        {label('Display', 'காட்சி')}
        <select
          className="db-input"
          value={buddy.mode}
          onChange={(e) => update('mode', e.target.value)}
        >
          <option value="panel">{label('Native panel', 'கீழ் பலகை')}</option>
          <option value="desktop">{label('Desktop (Windows)', 'டெஸ்க்டாப்')}</option>
        </select>
      </label>
      {buddy.mode === 'desktop' && (
        <small>Run DevBalance: Connect Desktop Buddy. Otherwise the native panel is used.</small>
      )}
      <label className="block">
        {label('Custom message (overrides random)', 'தனிப்பயன் செய்தி')}
        <textarea
          className="db-input"
          key={buddy.message}
          maxLength={160}
          defaultValue={buddy.message}
          onBlur={(e) => update('message', e.target.value)}
        />
      </label>
      <button className="db-btn-primary" onClick={() => send({ type: 'previewBuddy' })}>
        {label('Preview animation', 'முன்னோட்டம்')}
      </button>{' '}
      <button
        className="db-btn-secondary"
        onClick={() => send({ type: 'updateSettings', patch: { buddy: buddyDefaults } })}
      >
        {label('Reset buddy', 'மீட்டமை')}
      </button>
    </details>
  );
}
