import React, { useEffect, useRef, useState } from 'react';

/**
 * Scroll-driven cinematic overlays for IntroPage:
 * 1) Early scroll (4% -> 36%): Frost Leviathan Axe thrown left -> right, strikes & disappears.
 */
export const IntroScrollBattleEffects: React.FC = () => {
  const [scrollP, setScrollP] = useState(0);
  const [vw, setVw] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1280));
  const [vh, setVh] = useState(() => (typeof window !== 'undefined' ? window.innerHeight : 800));
  const [axeBurstKey, setAxeBurstKey] = useState(0);
  const axeStruckRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) return;

    let raf = 0;
    const update = () => {
      raf = 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, window.scrollY / max));
      setScrollP(p);
      setVw(window.innerWidth);
      setVh(window.innerHeight);

      const axePhase = (p - 0.04) / 0.32;
      if (axePhase >= 0.68 && axePhase < 0.98) {
        if (!axeStruckRef.current) {
          axeStruckRef.current = true;
          setAxeBurstKey((k) => k + 1);
        }
      } else {
        axeStruckRef.current = false;
      }

    };

    const onScrollOrResize = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, []);

  // --- Sequence 1: Axe Throw (4% -> 36% of page scroll) ---
  const axeActive = scrollP >= 0.04 && scrollP <= 0.37;
  const axeNorm = Math.min(1, Math.max(0, (scrollP - 0.04) / 0.32));
  const axeFlight = Math.min(1, axeNorm / 0.68); // 0 -> 1 during flight
  const axeEase = 1 - Math.pow(1 - axeFlight, 2);
  const axeStruck = axeNorm >= 0.68;
  const axeFadeIn = Math.min(1, axeNorm / 0.08);
  const axeFadeOut = axeNorm > 0.82 ? Math.max(0, 1 - (axeNorm - 0.82) / 0.18) : 1;
  const axeOpacity = axeActive ? Math.min(axeFadeIn, axeFadeOut) : 0;

  const axeSize = vw < 640 ? 110 : 155;
  const axeStartX = 20;
  const axeEndX = Math.max(axeStartX + 120, vw - axeSize - 28);
  const axeStartY = Math.round(vh * 0.46);
  const axeEndY = Math.round(vh * 0.34);
  const axeArc = Math.sin(axeFlight * Math.PI) * -Math.min(140, vh * 0.18);
  const axeX = axeStartX + (axeEndX - axeStartX) * axeEase;
  const axeY = axeStartY + (axeEndY - axeStartY) * axeEase + axeArc;
  const axeAngle = axeStruck ? -32 : -22 + axeEase * 710;
  const axeScale = axeNorm > 0.82 ? 1 - (1 - axeFadeOut) * 0.18 : 1;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
    >
      {/* Sequence 1: Leviathan Axe Throw -> Strike -> Disappear */}
      {axeOpacity > 0.01 && (
        <div className="absolute inset-0" style={{ opacity: axeOpacity }}>
          {/* Frost speed trail mid-flight */}
          {!axeStruck && axeFlight > 0.08 && (
            <div
              className="absolute h-1.5 rounded-full"
              style={{
                left: `${Math.max(0, axeX - 130)}px`,
                top: `${axeY + axeSize * 0.42}px`,
                width: '150px',
                background: 'linear-gradient(90deg, transparent, #38bdf8, #e0f2fe)',
                filter: 'blur(2px)',
              }}
            />
          )}

          {/* Impact shockwave + crack on right side */}
          {axeStruck && (
            <>
              <div
                key={`axe-wave-${axeBurstKey}`}
                className="absolute rounded-full border-2 border-sky-400 animate-ping"
                style={{
                  width: '110px',
                  height: '110px',
                  left: `${axeEndX + axeSize * 0.18}px`,
                  top: `${axeEndY + axeSize * 0.12}px`,
                  animationDuration: '650ms',
                  animationIterationCount: 1,
                }}
              />
              <svg
                className="absolute drop-shadow-[0_0_10px_rgba(56,189,248,0.8)]"
                style={{
                  left: `${axeEndX + axeSize * 0.38}px`,
                  top: `${axeEndY + axeSize * 0.26}px`,
                  width: '64px',
                  height: '84px',
                }}
                viewBox="0 0 46 64"
              >
                <path
                  d="M38 6 L24 22 L32 30 L14 48 L22 58"
                  stroke="#38bdf8"
                  strokeWidth="2.8"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M24 22 L10 20 M32 30 L42 36"
                  stroke="#bae6fd"
                  strokeWidth="1.8"
                  fill="none"
                  strokeLinecap="round"
                />
              </svg>
            </>
          )}

          <img
            src={axeStruck ? '/images/fx/axe-steel.png' : '/images/fx/axe-frost.png'}
            alt=""
            className="absolute object-contain"
            style={{
              width: `${axeSize}px`,
              height: `${axeSize}px`,
              left: `${axeX}px`,
              top: `${axeY}px`,
              transform: `rotate(${axeAngle}deg) scale(${axeScale})`,
              filter: axeStruck
                ? 'drop-shadow(0 10px 22px rgba(15, 23, 42, 0.35))'
                : 'drop-shadow(0 8px 24px rgba(56, 189, 248, 0.65))',
            }}
          />
        </div>
      )}

    </div>
  );
};
