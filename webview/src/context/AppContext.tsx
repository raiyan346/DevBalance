import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import enDict from '../../../src/i18n/en.json';
import taDict from '../../../src/i18n/ta.json';
import type {
  DashboardSection,
  DashboardSnapshot,
  ExtensionToWebviewMessage,
  LanguageCode,
  WebviewToExtensionMessage
} from '../../../src/types';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { getVsCodeApi, postToExtension } from '../hooks/useVsCodeApi';

type ThemeKind = 'dark' | 'light' | 'highContrast';

interface ToastState {
  level: 'info' | 'warning' | 'error';
  message: string;
}

interface AppContextValue {
  snapshot: DashboardSnapshot | null;
  section: DashboardSection;
  setSection: (s: DashboardSection) => void;
  viewMode: 'sidebar' | 'analytics';
  logoUri: string;
  compact: boolean;
  themeKind: ThemeKind;
  shouldReduceMotion: boolean;
  isDocumentHidden: boolean;
  toast: ToastState | null;
  dismissToast: () => void;
  send: (msg: WebviewToExtensionMessage) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  formatTime: (epochMs: number, timezone?: string) => string;
}

const dictionaries = { en: enDict, ta: taDict } as const;

function resolveTranslation(lang: LanguageCode, key: string, params?: Record<string, string | number>): string {
  const resolveObj = (obj: Record<string, unknown>): string | null => {
    let cur: unknown = obj;
    for (const part of key.split('.')) {
      if (cur && typeof cur === 'object' && part in (cur as Record<string, unknown>)) {
        cur = (cur as Record<string, unknown>)[part];
      } else {
        return null;
      }
    }
    return typeof cur === 'string' ? cur : null;
  };
  const dict = dictionaries[lang] ?? dictionaries.en;
  const tpl =
    resolveObj(dict as unknown as Record<string, unknown>) ??
    resolveObj(dictionaries.en as unknown as Record<string, unknown>) ??
    key;
  if (!params) return tpl;
  return tpl.replace(/\{(\w+)\}/g, (_, k: string) => (k in params ? String(params[k]) : `{${k}}`));
}

function detectBodyTheme(): ThemeKind {
  if (typeof document === 'undefined') return 'dark';
  const cls = document.body.classList;
  if (cls.contains('vscode-high-contrast') || cls.contains('vscode-high-contrast-light')) {
    return 'highContrast';
  }
  if (cls.contains('vscode-light')) {
    return 'light';
  }
  return 'dark';
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{
  initialViewMode: 'sidebar' | 'analytics';
  logoUri: string;
  children: React.ReactNode;
}> = ({ initialViewMode, logoUri, children }) => {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [section, setSectionState] = useState<DashboardSection>(() => {
    if (initialViewMode === 'analytics') return 'analytics';
    const saved = getVsCodeApi().getState<{ section?: DashboardSection }>();
    return saved?.section ?? 'overview';
  });
  const [containerWidth, setContainerWidth] = useState<number>(
    typeof window !== 'undefined' ? window.innerWidth : 400
  );
  const [themeKind, setThemeKind] = useState<ThemeKind>(detectBodyTheme);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const reducedPref = snapshot?.settings.appearance.reducedMotion ?? 'system';
  const { shouldReduceMotion, isDocumentHidden } = useReducedMotion(reducedPref);

  const showToast = useCallback((next: ToastState) => {
    setToast(next);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4500);
  }, []);

  useEffect(() => {
    document.body.dataset.view = initialViewMode;
  }, [initialViewMode]);

  useEffect(() => {
    const onResize = () => setContainerWidth(window.innerWidth);
    window.addEventListener('resize', onResize);

    const observer = new MutationObserver(() => {
      setThemeKind(detectBodyTheme());
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    const onMessage = (event: MessageEvent<ExtensionToWebviewMessage>) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'snapshot') {
        setSnapshot(msg.payload);
        if (msg.payload.activeSectionHint && initialViewMode !== 'analytics') {
          setSectionState(msg.payload.activeSectionHint);
        }
      } else if (msg.type === 'navigate' && initialViewMode !== 'analytics') {
        setSectionState(msg.section);
        getVsCodeApi().setState({ section: msg.section });
      } else if (msg.type === 'toast') {
        showToast({ level: msg.level, message: msg.message });
      } else if (msg.type === 'themeChanged') {
        setThemeKind(msg.kind);
      } else if (msg.type === 'settingsImported') {
        showToast({
          level: msg.ok ? 'info' : 'error',
          message: msg.message ?? (msg.ok ? 'Settings imported' : 'Import failed')
        });
      }
    };

    window.addEventListener('message', onMessage);
    postToExtension({ type: 'ready' });

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('message', onMessage);
      observer.disconnect();
    };
  }, [initialViewMode, showToast]);

  const setSection = useCallback((next: DashboardSection) => {
    setSectionState(next);
    getVsCodeApi().setState({ section: next });
    postToExtension({ type: 'navigate', section: next });
  }, []);

  const compactSetting = snapshot?.settings.appearance.compactMode ?? 'auto';
  const compact =
    compactSetting === 'compact'
      ? true
      : compactSetting === 'expanded'
        ? false
        : containerWidth < 340;

  const lang: LanguageCode = snapshot?.settings.general.language ?? 'en';
  const timeFormat = snapshot?.settings.general.timeFormat ?? '12h';

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => resolveTranslation(lang, key, params),
    [lang]
  );

  const formatTime = useCallback(
    (epochMs: number, timezone?: string) => {
      const locale = lang === 'ta' ? 'ta-IN' : 'en-US';
      try {
        return new Intl.DateTimeFormat(locale, {
          hour: 'numeric',
          minute: '2-digit',
          hour12: timeFormat === '12h',
          timeZone: timezone || snapshot?.prayerSchedule.timezone || undefined
        }).format(new Date(epochMs));
      } catch {
        return new Date(epochMs).toLocaleTimeString();
      }
    },
    [lang, timeFormat, snapshot?.prayerSchedule.timezone]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      snapshot,
      section,
      setSection,
      viewMode: initialViewMode,
      logoUri,
      compact,
      themeKind,
      shouldReduceMotion,
      isDocumentHidden,
      toast,
      dismissToast: () => setToast(null),
      send: postToExtension,
      t,
      formatTime
    }),
    [
      snapshot,
      section,
      setSection,
      initialViewMode,
      logoUri,
      compact,
      themeKind,
      shouldReduceMotion,
      isDocumentHidden,
      toast,
      t,
      formatTime
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
