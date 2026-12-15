import React from 'react';
import { useApp } from '../context/AppContext';
import { formatCountdownHMS, useLiveNow } from '../hooks/useCountdown';

export const PrayerCountdown: React.FC<{ targetTimestamp: number; className?: string }> = ({
  targetTimestamp,
  className = ''
}) => {
  const { isDocumentHidden } = useApp();
  const now = useLiveNow(isDocumentHidden, 1000);

  return (
    <span className={`tabular-nums font-mono font-semibold ${className}`}>
      {formatCountdownHMS(targetTimestamp, now)}
    </span>
  );
};
