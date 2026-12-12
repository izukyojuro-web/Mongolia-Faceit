import React from 'react';
import { getRankTier, RankTier } from '../types/platform';

interface RankBadgeProps {
  elo: number;
  showLabel?: boolean;
  size?: 'sm' | 'md';
}

const TIER_STYLES: Record<
  RankTier,
  { fill: string; stroke: string; textClass: string; short: string }
> = {
  Silver: {
    fill: '#71717a',
    stroke: '#a1a1aa',
    textClass: 'text-[#d1d5db]',
    short: 'SLV',
  },
  Gold: {
    fill: '#e69500',
    stroke: '#ffcc00',
    textClass: 'text-[#ffcc00]',
    short: 'GLD',
  },
  Platinum: {
    fill: '#0ea5e9',
    stroke: '#5b9bd5',
    textClass: 'text-[#5b9bd5]',
    short: 'PLT',
  },
  Diamond: {
    fill: '#2563eb',
    stroke: '#4a9eff',
    textClass: 'text-[#4a9eff]',
    short: 'DMD',
  },
  Master: {
    fill: '#9333ea',
    stroke: '#c084fc',
    textClass: 'text-[#c084fc]',
    short: 'MST',
  },
  'Mongol Challenger': {
    fill: '#ff5500',
    stroke: '#ff9d5c',
    textClass: 'text-[#ff5500]',
    short: 'MNC',
  },
};

export const RankBadge: React.FC<RankBadgeProps> = ({
  elo,
  showLabel = false,
  size = 'sm',
}) => {
  const tier = getRankTier(elo);
  const style = TIER_STYLES[tier];
  const dim = size === 'md' ? 'w-6 h-6' : 'w-4 h-4';

  return (
    <span className="inline-flex items-center gap-1.5 shrink-0" title={`${tier} (${elo} ELO)`}>
      <svg viewBox="0 0 24 24" className={dim} aria-hidden="true">
        <polygon
          points="12,2 21,7 21,17 12,22 3,17 3,7"
          fill="#0b0b0d"
          stroke={style.stroke}
          strokeWidth="1.8"
        />
        <polygon points="12,5.5 17.5,9 17.5,15 12,18.5 6.5,15 6.5,9" fill={style.fill} fillOpacity="0.9" />
        <polygon points="12,8.5 14.8,12 12,15.5 9.2,12" fill="#ffffff" fillOpacity="0.92" />
      </svg>
      {showLabel && (
        <span className={`text-xs font-semibold whitespace-nowrap ${style.textClass}`}>
          {tier}
        </span>
      )}
    </span>
  );
};
