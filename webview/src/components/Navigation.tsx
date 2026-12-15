import React from 'react';
import {
  BarChart3,
  Bell,
  Clock,
  Droplets,
  LayoutDashboard,
  MoonStar,
  Settings as SettingsIcon
} from 'lucide-react';
import type { DashboardSection } from '../../../src/types';
import { useApp } from '../context/AppContext';

const ITEMS: Array<{
  id: DashboardSection;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}> = [
  { id: 'overview', labelKey: 'nav.overview', icon: LayoutDashboard, accentClass: 'text-sky-400' },
  { id: 'salah', labelKey: 'nav.salah', icon: MoonStar, accentClass: 'text-emerald-400' },
  { id: 'hydration', labelKey: 'nav.hydration', icon: Droplets, accentClass: 'text-cyan-400' },
  { id: 'focus', labelKey: 'nav.focus', icon: Clock, accentClass: 'text-violet-400' },
  { id: 'reminders', labelKey: 'nav.reminders', icon: Bell, accentClass: 'text-blue-400' },
  { id: 'analytics', labelKey: 'nav.analytics', icon: BarChart3, accentClass: 'text-amber-400' },
  { id: 'settings', labelKey: 'nav.settings', icon: SettingsIcon, accentClass: 'text-slate-300' }
];

export const Navigation: React.FC = () => {
  const { section, setSection, compact, t } = useApp();

  return (
    <nav
      aria-label="DevBalance Sections"
      className="flex items-center gap-1 overflow-x-auto pb-1.5 border-b border-[var(--vscode-panel-border,rgba(128,128,128,0.2))]"
    >
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = section === item.id;
        const label = t(item.labelKey);
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            title={label}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--vscode-focusBorder)] ${
              active
                ? 'bg-[var(--vscode-editorWidget-background)] text-[var(--vscode-foreground)] border border-[var(--vscode-focusBorder)] shadow-sm'
                : 'text-[var(--vscode-descriptionForeground)] hover:bg-[var(--vscode-list-hoverBackground,rgba(128,128,128,0.12))] border border-transparent'
            }`}
          >
            <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? item.accentClass : ''}`} />
            {!compact && <span>{label}</span>}
          </button>
        );
      })}
    </nav>
  );
};
