import React from 'react';

/**
 * Unified UX/UI-Pro "Cyber-Ice Esports" daylight arena backdrop shared across every route:
 * an airy Arctic Mist (#F4F7FC) canvas topped with an electric Indigo & Sky Scrimmed Horizon
 * and crisp tactical coordinate lines fading cleanly into white-glass clarity below.
 */
export const ScrimmedHeroSplitBg: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#F4F7FC]"
    >
      {/* Top Cyber-Ice Atmospheric Scrimmed Band */}
      <div
        className="absolute inset-x-0 top-0 h-[480px] sm:h-[540px]"
        style={{
          background:
            'linear-gradient(125deg, #EBF1FE 0%, #EEF4FF 45%, #E3F5FC 100%)',
        }}
      />

      {/* Top Horizon Indigo / Cyber-Sky Radial Glow */}
      <div
        className="absolute inset-x-0 top-0 h-[440px]"
        style={{
          background:
            'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(79, 70, 229, 0.14), rgba(14, 165, 233, 0.10) 58%, transparent 88%)',
        }}
      />

      {/* Crisp Cyber-Ice Architectural Grid */}
      <div
        className="absolute inset-x-0 top-0 h-[480px] opacity-80"
        style={{
          backgroundImage:
            'linear-gradient(rgba(79, 70, 229, 0.055) 1px, transparent 1px), linear-gradient(90deg, rgba(14, 165, 233, 0.055) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
          maskImage: 'linear-gradient(to bottom, black 35%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 35%, transparent 100%)',
        }}
      />

      {/* Smooth Scrimmed Vertical Fade Into Arctic Mist Canvas */}
      <div
        className="absolute inset-x-0 top-32 h-[420px]"
        style={{
          background:
            'linear-gradient(to bottom, rgba(244, 247, 252, 0) 0%, rgba(244, 247, 252, 0.65) 55%, #F4F7FC 100%)',
        }}
      />
    </div>
  );
};
