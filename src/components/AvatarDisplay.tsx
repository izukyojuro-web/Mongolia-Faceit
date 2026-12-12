import React, { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { INVENTORY_CATALOG } from '../data/esportsCatalog';

interface AvatarDisplayProps {
  src: string;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  frameId?: string | null;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-lg',
  xl: 'w-20 h-20 text-2xl',
};

const SVG_PRESET_STYLES: Record<string, { bg: string; accent: string; ring: string }> = {
  'svg:ember': { bg: '#1C1410', accent: '#FF5500', ring: '#4A2511' },
  'svg:steel': { bg: '#14171C', accent: '#E4E4E7', ring: '#2E3440' },
  'svg:amber': { bg: '#1A1710', accent: '#F59E0B', ring: '#423515' },
  'svg:obsidian': { bg: '#121214', accent: '#FF7733', ring: '#27272A' },
};

export const AvatarDisplay: React.FC<AvatarDisplayProps> = ({
  src,
  alt,
  size = 'md',
  frameId,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  const sizeClass = SIZE_MAP[size];
  const initial = (alt || 'M').slice(0, 2).toUpperCase();
  const frameClass = frameId
    ? INVENTORY_CATALOG.find((x) => x.id === frameId && x.category === 'frame')?.frameClass ?? ''
    : '';

  if (src.startsWith('svg:') || failed || !src) {
    const preset = SVG_PRESET_STYLES[src] ?? SVG_PRESET_STYLES['svg:obsidian'];
    return (
      <div
        role="img"
        aria-label={alt}
        style={{ backgroundColor: preset.bg, borderColor: preset.ring }}
        className={`${sizeClass} relative shrink-0 rounded-md border flex items-center justify-center overflow-hidden select-none ${frameClass} ${className}`}
      >
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          <path d="M0 32L40 16V40H0V32Z" fill={preset.accent} fillOpacity="0.14" />
          <path d="M20 7L30 15L26 30H14L10 15L20 7Z" stroke={preset.accent} strokeWidth="1.75" fill="none" />
          <text
            x="20"
            y="23"
            textAnchor="middle"
            fill="#F4F4F5"
            fontSize="11"
            fontWeight="700"
            fontFamily="Barlow Condensed, sans-serif"
          >
            {initial}
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} relative shrink-0 rounded-md border border-white/10 bg-[#131316] overflow-hidden ${frameClass} ${className}`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
};

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#19191d] via-[#131316] to-[#0b0b0d] text-[#a1a1aa] border border-[#26262b] ${className}`}
      >
        <Shield className="w-6 h-6 text-[#FF5500]/70 mb-1.5" />
        <span className="text-xs font-medium tracking-wide text-zinc-300">
          {fallbackLabel ?? alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
