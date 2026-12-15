import React from 'react';
import type { PrayerOrJumuahName } from '../../../src/types';

export const PrayerIllustration: React.FC<{
  prayer: PrayerOrJumuahName;
  size?: number;
  animate?: boolean;
}> = ({ prayer, size = 32, animate = true }) => {
  switch (prayer) {
    case 'fajr':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="fajrSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.45" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#fajrSky)" />
          <path d="M6 25H30" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M11 25A7 7 0 0 1 25 25" fill="#fbbf24" fillOpacity="0.7" />
          <path d="M18 11V14M11.5 14L13.5 16M24.5 14L22.5 16" stroke="#fde68a" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'dhuhr':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="32" height="32" rx="9" fill="#0ea5e9" fillOpacity="0.16" />
          <circle cx="18" cy="18" r="6" fill="#fbbf24" />
          <g
            stroke="#f59e0b"
            strokeWidth="1.6"
            strokeLinecap="round"
            style={animate ? { transformOrigin: '18px 18px' } : undefined}
          >
            <path d="M18 7V10M18 26V29M7 18H10M26 18H29M10.2 10.2L12.3 12.3M23.7 23.7L25.8 25.8M25.8 10.2L23.7 12.3M12.3 23.7L10.2 25.8" />
          </g>
        </svg>
      );
    case 'asr':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="32" height="32" rx="9" fill="#f59e0b" fillOpacity="0.15" />
          <circle cx="21" cy="16" r="5.5" fill="#fb923c" />
          <path d="M6 26H30" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M9 21H20" stroke="#fdba74" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.7" />
        </svg>
      );
    case 'maghrib':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="maghribGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#f97316" stopOpacity="0.5" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#maghribGrad)" />
          <path d="M12 24A6 6 0 0 1 24 24" fill="#fb923c" />
          <path d="M6 24H30" stroke="#fdba74" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M10 12H16M22 10H26" stroke="#ddd6fe" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
    case 'isha':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="32" height="32" rx="9" fill="#1e1b4b" fillOpacity="0.65" />
          <path
            d="M20.5 11.5C16.9 12 14.3 15.2 14.8 18.8C15.2 22.1 17.9 24.6 21.2 24.8C16.9 25.9 12.3 23.1 11.4 18.6C10.5 14.1 13.7 9.9 18.3 10.1C19.1 10.1 19.9 10.6 20.5 11.5Z"
            fill="#a7f3d0"
          />
          <circle cx="24" cy="13" r="1.2" fill="#fde68a" />
          <circle cx="26" cy="20" r="1" fill="#e0e7ff" />
        </svg>
      );
    case 'jumuah':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="32" height="32" rx="9" fill="#065f46" fillOpacity="0.55" stroke="#fbbf24" strokeOpacity="0.5" strokeWidth="1" />
          {/* Subtle 8-point geometric star */}
          <rect x="11" y="11" width="14" height="14" stroke="#34d399" strokeOpacity="0.45" strokeWidth="1.1" />
          <rect x="11" y="11" width="14" height="14" transform="rotate(45 18 18)" stroke="#fbbf24" strokeOpacity="0.55" strokeWidth="1.1" />
          <path
            d="M19.8 13.5C17.2 13.9 15.4 16.2 15.7 18.8C16 21.1 17.9 22.8 20.3 23C17.2 23.8 13.9 21.8 13.3 18.6C12.7 15.4 15 12.4 18.2 12.5C18.8 12.5 19.3 12.9 19.8 13.5Z"
            fill="#fbbf24"
          />
        </svg>
      );
  }
};
