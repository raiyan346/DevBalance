import { useEffect, useState } from 'react';
import type { ReducedMotionPreference } from '../../../src/types';

export function useReducedMotion(preference: ReducedMotionPreference = 'system'): {
  shouldReduceMotion: boolean;
  isDocumentHidden: boolean;
} {
  const [systemReduces, setSystemReduces] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [isDocumentHidden, setIsDocumentHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setSystemReduces(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      setIsDocumentHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const shouldReduceMotion =
    preference === 'reduce' ? true : preference === 'no-preference' ? false : systemReduces;

  return { shouldReduceMotion, isDocumentHidden };
}
