import React, { useId } from 'react';

interface RupeeWalletIconProps {
  className?: string;
}

/**
 * Custom Rupee Wallet icon with top notes, right clasp, and bottom-left ₹ coin badge.
 */
export const RupeeWalletIcon: React.FC<RupeeWalletIconProps> = ({
  className = 'w-5 h-5',
}) => {
  const maskId = useId();

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <mask id={maskId}>
          <rect x="0" y="0" width="64" height="64" fill="white" />
          {/* Clasp border cutout */}
          <rect x="40" y="26" width="20" height="12" rx="6" fill="black" />
          {/* Coin outer halo cutout */}
          <circle cx="19" cy="44" r="15.5" fill="black" />
        </mask>
      </defs>

      <g mask={`url(#${maskId})`} fill="currentColor">
        {/* Two banknotes peeking from the top */}
        <polygon points="24,13 33,4 42,13" />
        <polygon points="36,13 42,7 50,13" />
        {/* Main rounded wallet body */}
        <rect x="13" y="15" width="44" height="33" rx="6" />
      </g>

      {/* Right-side wallet clasp & button */}
      <rect x="42" y="28" width="17" height="8" rx="4" fill="currentColor" />
      <circle cx="46.5" cy="32" r="2" fill="white" />

      {/* Bottom-left Rupee coin badge */}
      <circle cx="19" cy="44" r="13.5" fill="currentColor" />
      <path
        d="M14 38.5H24M14 42.5H24M18.5 38.5C21 38.5 22.5 39.9 22.5 41.8C22.5 43.9 20.8 45.3 18.2 45.3H15L22.2 51.5"
        stroke="white"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
