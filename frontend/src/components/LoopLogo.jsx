import React from 'react';

export default function LoopLogo({ size = 'md', showTagline = false }) {
  const iconSize = size === 'lg' ? 48 : size === 'sm' ? 28 : 36;
  return (
    <div className="inline-flex items-center gap-2.5">
      <svg
        width={iconSize}
        height={iconSize * 0.6}
        viewBox="0 0 64 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M18 6C11.3726 6 6 11.3726 6 18C6 24.6274 11.3726 30 18 30C24.5 30 28.5 23.5 32 18C35.5 12.5 39.5 6 46 6C52.6274 6 58 11.3726 58 18C58 24.6274 52.6274 30 46 30C39.5 30 35.5 23.5 32 18"
          stroke="#008080"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d="M32 18C28.5 12.5 24.5 6 18 6"
          stroke="#40E0D0"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </svg>
      <div>
        <span
          className={`font-bold tracking-tight text-[#008080] block leading-none ${
            size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg'
          }`}
          style={{ fontFamily: '"Montserrat", sans-serif' }}
        >
          Laundry Loop
        </span>
        {showTagline && (
          <span className="text-[11px] text-slate-500 font-medium">
            Clean Clothes. More Free time.
          </span>
        )}
      </div>
    </div>
  );
}
