import React, { useId } from 'react';

interface LogoProps {
  className?: string;
}

/** PossumFit mark: a heart with a heartbeat line. Same artwork as public/favicon.svg. */
export const Logo: React.FC<LogoProps> = ({ className = 'w-10 h-10' }) => {
  // Unique per instance: a duplicated gradient id inside a hidden (display:none) copy breaks the others.
  const gradientId = useId();
  return (
  <svg
    viewBox="0 0 64 64"
    className={`${className} shrink-0 drop-shadow-sm`}
    role="img"
    aria-label="PossumFit"
  >
    <defs>
      <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#869a62" />
        <stop offset="1" stopColor="#536240" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="16" fill={`url(#${gradientId})`} />
    <path
      d="M32 50 C 18 41 11 33 11 24.5 C 11 18.5 15.6 14 21.4 14 C 25.6 14 29.6 16.5 32 20.2 C 34.4 16.5 38.4 14 42.6 14 C 48.4 14 53 18.5 53 24.5 C 53 33 46 41 32 50 Z"
      fill="#fbf6ef"
    />
    <polyline
      points="15,31 24,31 28,24 33,38 37,28 40,31 49,31"
      fill="none"
      stroke="#e07a5f"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
  );
};
