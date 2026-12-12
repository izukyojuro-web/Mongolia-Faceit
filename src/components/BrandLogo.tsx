import React, { useState } from 'react';
import { ASSETS } from '../data/gameAssets';

interface BrandLogoProps {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, size = 'md' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const boxSize =
    size === 'lg'
      ? 'w-14 h-14 rounded-2xl'
      : size === 'sm'
      ? 'w-8 h-8 rounded-lg'
      : 'w-9 h-9 rounded-xl';

  return (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      <div
        className={`${boxSize} overflow-hidden bg-[#0b0b0d] border border-[#26262b] shadow-[0_0_18px_rgba(255,85,0,0.22)] flex items-center justify-center shrink-0`}
      >
        {!imgFailed ? (
          <img
            src={ASSETS.brandLogo}
            alt="MONGOL FACEIT Logo"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover scale-[1.08]"
          />
        ) : (
          <svg
            viewBox="0 0 36 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="w-full h-full p-1"
          >
            <path
              d="M18 2L32 7.5V19.5C32 27.1 25.9 32.1 18 34.5C10.1 32.1 4 27.1 4 19.5V7.5L18 2Z"
              fill="#131316"
              stroke="#FF5500"
              strokeWidth="1.4"
            />
            <path
              d="M9.5 24.5L13.6 12L18 19.4L22.4 12L26.5 24.5H22.4L20.8 18.8L18 23.6L15.2 18.8L13.6 24.5H9.5Z"
              fill="#FF5500"
            />
          </svg>
        )}
      </div>
      {!compact && (
        <span className="font-display text-lg sm:text-[19px] font-bold tracking-wider uppercase text-[#FFFFFF] whitespace-nowrap shrink-0">
          MONGOL <span className="text-[#FF5500]">FACEIT</span>
        </span>
      )}
    </div>
  );
};
