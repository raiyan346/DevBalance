import React, { useState } from 'react';
import { BellPlus, Trash2 } from 'lucide-react';
import type { CustomReminder } from '../../../src/types';
import { CustomReminderModal } from '../components/CustomReminderModal';
import { ReminderCard } from '../components/ReminderCard';
import { useApp } from '../context/AppContext';

export const RemindersPage: React.FC = () => {
  const { snapshot, send, t } = useApp();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<CustomReminder | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulk, setConfirmBulk] = useState(false);

  if (!snapshot) return null;
  const reminders = snapshot.customReminders;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xs font-semibold">{t('reminders.title')}</h1>
        <div className="flex items-center gap-1.5">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmBulk(true)}
              className="db-btn-secondary text-[11px] text-red-300 border-red-500/40 inline-flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              <span>
                {t('reminders.bulkDelete')} ({selectedIds.length})
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setShowModal(true);
            }}
            className="db-btn-primary text-[11px] inline-flex items-center gap-1"
          >
            <BellPlus className="w-3.5 h-3.5" />
            <span>{t('reminders.addReminder')}</span>
          </button>
        </div>
      </div>

      {confirmBulk && (
        <div className="db-card p-3 border-red-500/50 bg-red-500/10 space-y-2">
          <p className="text-xs text-red-200">
            {t('reminders.confirmBulkDelete', { count: selectedIds.length })}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                send({ type: 'bulkDeleteCustomReminders', ids: selectedIds });
                setSelectedIds([]);
                setConfirmBulk(false);
              }}
              className="db-btn-primary bg-red-600 text-white text-[11px]"
            >
              {t('common.confirm')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmBulk(false)}
              className="db-btn-secondary text-[11px]"
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}

      {showModal && (
        <CustomReminderModal
          initial={editing}
          onClose={() => {
            setShowModal(false);
            setEditing(null);
          }}
        />
      )}

      {reminders.length === 0 ? (
        <div className="db-card p-6 text-center text-xs opacity-70">
          {t('reminders.noReminders')}
        </div>
      ) : (
        <div className="space-y-2">
          {reminders.map((r) => (
            <ReminderCard
              key={r.id}
              reminder={r}
              selected={selectedIds.includes(r.id)}
              onToggleSelect={toggleSelect}
              onEdit={(target) => {
                setEditing(target);
                setShowModal(true);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
};
