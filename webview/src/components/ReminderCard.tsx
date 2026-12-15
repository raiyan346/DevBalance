import React from 'react';
import { Bell, Check, Copy, Pencil, Trash2 } from 'lucide-react';
import type { CustomReminder } from '../../../src/types';
import { useApp } from '../context/AppContext';

interface ReminderCardProps {
  reminder: CustomReminder;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onEdit: (reminder: CustomReminder) => void;
}

export const ReminderCard: React.FC<ReminderCardProps> = ({
  reminder,
  selected,
  onToggleSelect,
  onEdit
}) => {
  const { send, t, formatTime, snapshot } = useApp();
  const tz = snapshot?.prayerSchedule.timezone;
  const parsedTime = Date.parse(reminder.scheduledAt);
  const formattedDate = Number.isFinite(parsedTime)
    ? `${new Date(parsedTime).toLocaleDateString()} • ${formatTime(parsedTime, tz)}`
    : reminder.scheduledAt;

  return (
    <div className="db-card p-3 space-y-2 border-l-4" style={{ borderLeftColor: reminder.color || '#3b82f6' }}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <input
            type="checkbox"
            checked={selected}
            aria-label={`Select ${reminder.title}`}
            onChange={() => onToggleSelect(reminder.id)}
            className="mt-1 accent-blue-500 cursor-pointer"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Bell className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className={`text-xs font-semibold ${reminder.completed ? 'line-through opacity-60' : ''}`}>
                {reminder.title}
              </span>
              <span className="text-[10px] rounded px-1.5 py-0.5 bg-blue-500/15 text-blue-300">
                {t(`reminders.categories.${reminder.category}`)}
              </span>
              <span className="text-[10px] rounded px-1.5 py-0.5 bg-slate-500/15 opacity-80">
                {t(`reminders.recurrences.${reminder.recurrence.type}`)}
              </span>
            </div>
            {reminder.description && (
              <p className="text-[11px] opacity-75 mt-0.5">{reminder.description}</p>
            )}
            <div className="text-[10px] opacity-65 mt-1">{formattedDate}</div>
          </div>
        </div>

        <input
          type="checkbox"
          checked={reminder.enabled}
          aria-label={`Enable ${reminder.title}`}
          onChange={(e) =>
            send({ type: 'toggleCustomReminder', id: reminder.id, enabled: e.target.checked })
          }
          className="accent-blue-500 mt-0.5 cursor-pointer"
        />
      </div>

      <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-[var(--vscode-panel-border,rgba(128,128,128,0.16))]">
        <button
          type="button"
          onClick={() => send({ type: 'completeCustomReminder', id: reminder.id })}
          className="db-btn-secondary px-2 py-1 text-[11px] inline-flex items-center gap-1"
          title={t('common.complete')}
        >
          <Check className="w-3 h-3 text-emerald-400" />
          <span>{t('common.complete')}</span>
        </button>
        <button
          type="button"
          onClick={() => onEdit(reminder)}
          className="db-btn-secondary px-2 py-1 text-[11px]"
          title={t('common.edit')}
        >
          <Pencil className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => send({ type: 'duplicateCustomReminder', id: reminder.id })}
          className="db-btn-secondary px-2 py-1 text-[11px]"
          title={t('common.duplicate')}
        >
          <Copy className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => send({ type: 'deleteCustomReminder', id: reminder.id })}
          className="db-btn-secondary px-2 py-1 text-[11px] text-red-300"
          title={t('common.delete')}
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
