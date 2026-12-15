import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface WaterWaveProps {
  totalMl: number;
  goalMl: number;
  size?: number;
}

export const WaterWave: React.FC<WaterWaveProps> = ({ totalMl, goalMl, size = 144 }) => {
  const { shouldReduceMotion, isDocumentHidden, t } = useApp();
  const safeGoal = Math.max(100, goalMl);
  const rawPct = Math.round((totalMl / safeGoal) * 100);
  const clampedPct = Math.max(0, Math.min(100, rawPct));
  const goalMet = totalMl >= safeGoal;

  const [displayPct, setDisplayPct] = useState(rawPct);
  const [showDroplet, setShowDroplet] = useState(false);

  useEffect(() => {
    setDisplayPct(rawPct);
    if (totalMl > 0 && !shouldReduceMotion) {
      setShowDroplet(true);
      const id = window.setTimeout(() => setShowDroplet(false), 650);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [rawPct, totalMl, shouldReduceMotion]);

  const pauseAnim = shouldReduceMotion || isDocumentHidden;
  // Convert percentage (0..100) into Y coordinate in 0..100 viewBox (top=0, bottom=100)
  const waterTopY = 100 - clampedPct;
  const ringR = 54;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC - (clampedPct / 100) * ringC;

  return (
    <div
      className={`relative flex flex-col items-center justify-center ${pauseAnim ? 'db-paused-anim' : ''}`}
    >
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 120 120" className="w-full h-full" aria-label={`${rawPct}% ${t('hydration.title')}`}>
          <defs>
            <clipPath id="db-water-circle">
              <circle cx="60" cy="60" r="46" />
            </clipPath>
            <linearGradient id="db-water-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
            <linearGradient id="db-water-ring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#06b6d4" />
            </linearGradient>
          </defs>

          {/* Outer progress ring */}
          <circle
            cx="60"
            cy="60"
            r={ringR}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.14}
            strokeWidth="5"
          />
          <circle
            cx="60"
            cy="60"
            r={ringR}
            fill="none"
            stroke="url(#db-water-ring)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={ringC}
            strokeDashoffset={ringOffset}
            transform="rotate(-90 60 60)"
            style={{ transition: 'stroke-dashoffset 500ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          />

          {/* Glass container background */}
          <circle cx="60" cy="60" r="46" fill="rgba(14, 165, 233, 0.08)" />

          {/* Clipped liquid & waves */}
          <g clipPath="url(#db-water-circle)">
            <g
              style={{
                transform: `translateY(${waterTopY * 0.92}px)`,
                transition: shouldReduceMotion ? 'none' : 'transform 550ms cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            >
              {/* Back translucent wave */}
              <g className="db-wave-back">
                <path
                  d="M0 10 Q 15 4, 30 10 T 60 10 T 90 10 T 120 10 T 150 10 T 180 10 T 210 10 T 240 10 V 140 H 0 Z"
                  fill="#06b6d4"
                  fillOpacity="0.4"
                />
              </g>
              {/* Front ocean wave */}
              <g className="db-wave-front">
                <path
                  d="M0 12 Q 15 17, 30 12 T 60 12 T 90 12 T 120 12 T 150 12 T 180 12 T 210 12 T 240 12 V 140 H 0 Z"
                  fill="url(#db-water-grad)"
                  fillOpacity="0.88"
                />
              </g>
            </g>

            {/* Floating bubbles when liquid > 15% */}
            {clampedPct > 15 && !pauseAnim && (
              <>
                <circle className="db-bubble" cx="42" cy="96" r="2.1" fill="#e0f2fe" />
                <circle
                  className="db-bubble"
                  cx="68"
                  cy="98"
                  r="1.6"
                  fill="#bae6fd"
                  style={{ animationDelay: '1.1s' }}
                />
                <circle
                  className="db-bubble"
                  cx="55"
                  cy="99"
                  r="2.4"
                  fill="#e0f2fe"
                  style={{ animationDelay: '2.0s' }}
                />
              </>
            )}
          </g>

          {/* Animated water droplet on log */}
          <AnimatePresence>
            {showDroplet && (
              <motion.path
                initial={{ opacity: 0.9, y: -18, scale: 0.7 }}
                animate={{ opacity: 0, y: 12, scale: 1.05 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.55 }}
                d="M60 22 C60 22 55 29 55 32.5 C55 35.3 57.2 37.5 60 37.5 C62.8 37.5 65 35.3 65 32.5 C65 29 60 22 60 22 Z"
                fill="#7dd3fc"
              />
            )}
          </AnimatePresence>

          {/* Inner container border */}
          <circle
            cx="60"
            cy="60"
            r="46"
            fill="none"
            stroke="rgba(56, 189, 248, 0.35)"
            strokeWidth="1.5"
          />
        </svg>

        {/* Center text readout */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-xl font-bold tabular-nums drop-shadow-sm">{displayPct}%</span>
          <span className="text-[10px] opacity-85 tabular-nums">
            {totalMl} / {goalMl} {t('common.ml')}
          </span>
        </div>
      </div>

      {goalMet && (
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mt-2 inline-flex items-center gap-1 rounded-full bg-cyan-500/15 border border-cyan-400/30 px-2.5 py-0.5 text-[11px] font-medium text-cyan-300"
        >
          <Sparkles className="w-3 h-3" />
          <span>{t('hydration.goalReached')}</span>
        </motion.div>
      )}
    </div>
  );
};
