import React, { useState } from 'react';
import type { CustomReminder, RecurrenceType, ReminderCategory } from '../../../src/types';
import { useApp } from '../context/AppContext';

interface CustomReminderModalProps {
  initial?: CustomReminder | null;
  onClose: () => void;
}

const WEEKDAY_LABELS = [
  { id: 1, label: 'M' },
  { id: 2, label: 'T' },
  { id: 3, label: 'W' },
  { id: 4, label: 'T' },
  { id: 5, label: 'F' },
  { id: 6, label: 'S' },
  { id: 7, label: 'S' }
];

function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date(Date.now() + 30 * 60_000);
    return toLocalInputValue(fallback.toISOString());
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const CustomReminderModal: React.FC<CustomReminderModalProps> = ({ initial, onClose }) => {
  const { send, t } = useApp();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [category, setCategory] = useState<ReminderCategory>(initial?.category ?? 'personal');
  const [color, setColor] = useState(initial?.color ?? '#3b82f6');
  const [scheduledLocal, setScheduledLocal] = useState(() =>
    toLocalInputValue(initial?.scheduledAt ?? new Date(Date.now() + 30 * 60_000).toISOString())
  );
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>(
    initial?.recurrence.type ?? 'once'
  );
  const [weekdays, setWeekdays] = useState<number[]>(
    initial?.recurrence.weekdays ?? [1, 2, 3, 4, 5]
  );
  const [intervalMinutes, setIntervalMinutes] = useState<number>(
    initial?.recurrence.intervalMinutes ?? 60
  );
  const [snoozeMinutes, setSnoozeMinutes] = useState<number>(initial?.snoozeMinutes ?? 10);
  const [error, setError] = useState<string | null>(null);

  const toggleDay = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }
    const dt = new Date(scheduledLocal);
    if (Number.isNaN(dt.getTime())) {
      setError('Invalid date and time.');
      return;
    }
    if (recurrenceType === 'weekdays' && weekdays.length === 0) {
      setError('Select at least one weekday.');
      return;
    }

    const payload = {
      title: title.trim(),
      description: description.trim() || undefined,
      category,
      icon: 'bell',
      color,
      scheduledAt: dt.toISOString(),
      recurrence: {
        type: recurrenceType,
        weekdays: recurrenceType === 'weekdays' ? weekdays : undefined,
        intervalMinutes: recurrenceType === 'interval' ? Math.max(1, intervalMinutes) : undefined,
        dayOfMonth: recurrenceType === 'monthly' ? dt.getDate() : undefined
      },
      enabled: initial?.enabled ?? true,
      snoozeMinutes: Math.max(1, Math.min(180, snoozeMinutes)),
      notifySound: initial?.notifySound ?? false,
      completed: false
    };

    if (initial) {
      send({
        type: 'updateCustomReminder',
        reminder: {
          ...initial,
          ...payload
        }
      });
    } else {
      send({
        type: 'createCustomReminder',
        reminder: payload
      });
    }
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="db-card p-3.5 space-y-2.5 border-blue-500/40">
      <div className="text-xs font-semibold text-blue-300">
        {initial ? t('reminders.editReminder') : t('reminders.addReminder')}
      </div>

      {error && <div className="text-[11px] text-red-400">{error}</div>}

      <label className="block space-y-1 text-[11px]">
        <span className="opacity-75">{t('reminders.reminderTitle')}</span>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Lunch, Stand-up, Medicine..."
          className="db-input"
          required
        />
      </label>

      <label className="block space-y-1 text-[11px]">
        <span className="opacity-75">{t('reminders.description')}</span>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="db-input"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 text-[11px]">
          <span className="opacity-75">{t('reminders.category')}</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ReminderCategory)}
            className="db-input"
          >
            <option value="meal">{t('reminders.categories.meal')}</option>
            <option value="health">{t('reminders.categories.health')}</option>
            <option value="meeting">{t('reminders.categories.meeting')}</option>
            <option value="deadline">{t('reminders.categories.deadline')}</option>
            <option value="study">{t('reminders.categories.study')}</option>
            <option value="personal">{t('reminders.categories.personal')}</option>
            <option value="other">{t('reminders.categories.other')}</option>
          </select>
        </label>

        <label className="space-y-1 text-[11px]">
          <span className="opacity-75">{t('reminders.recurrence')}</span>
          <select
            value={recurrenceType}
            onChange={(e) => setRecurrenceType(e.target.value as RecurrenceType)}
            className="db-input"
          >
            <option value="once">{t('reminders.recurrences.once')}</option>
            <option value="daily">{t('reminders.recurrences.daily')}</option>
            <option value="weekdays">{t('reminders.recurrences.weekdays')}</option>
            <option value="weekly">{t('reminders.recurrences.weekly')}</option>
            <option value="monthly">{t('reminders.recurrences.monthly')}</option>
            <option value="interval">{t('reminders.recurrences.interval')}</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 text-[11px]">
          <span className="opacity-75">{t('reminders.scheduledAt')}</span>
          <input
            type="datetime-local"
            value={scheduledLocal}
            onChange={(e) => setScheduledLocal(e.target.value)}
            className="db-input"
            required
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[11px]">
            <span className="opacity-75">{t('reminders.snoozeMinutes')}</span>
            <input
              type="number"
              min={1}
              max={180}
              value={snoozeMinutes}
              onChange={(e) => setSnoozeMinutes(Number(e.target.value) || 10)}
              className="db-input"
            />
          </label>
          <label className="space-y-1 text-[11px]">
            <span className="opacity-75">Color</span>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="db-input h-8 p-1 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {recurrenceType === 'weekdays' && (
        <div className="space-y-1 text-[11px]">
          <span className="opacity-75 block">{t('reminders.weekdays')}</span>
          <div className="flex gap-1">
            {WEEKDAY_LABELS.map((wd) => (
              <button
                key={wd.id}
                type="button"
                onClick={() => toggleDay(wd.id)}
                className={`w-7 h-7 rounded-md text-[11px] font-medium border ${
                  weekdays.includes(wd.id)
                    ? 'bg-blue-500/25 border-blue-400 text-blue-200'
                    : 'border-[var(--vscode-panel-border)] opacity-60'
                }`}
              >
                {wd.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {recurrenceType === 'interval' && (
        <label className="block space-y-1 text-[11px]">
          <span className="opacity-75">{t('reminders.intervalMinutes')}</span>
          <input
            type="number"
            min={1}
            max={10080}
            value={intervalMinutes}
            onChange={(e) => setIntervalMinutes(Number(e.target.value) || 60)}
            className="db-input"
          />
        </label>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="db-btn-secondary">
          {t('common.cancel')}
        </button>
        <button type="submit" className="db-btn-primary">
          {t('common.save')}
        </button>
      </div>
    </form>
  );
};
