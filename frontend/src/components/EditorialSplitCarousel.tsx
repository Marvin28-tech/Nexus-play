import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface EditorialSplitChip {
  top: string;
  val: string;
}

export interface EditorialSplitSlide {
  id: string;
  brandBold: string;
  brandLight: string;
  eyebrow: string;
  pillLabel: string;
  line1: string;
  line2?: string;
  chips?: EditorialSplitChip[];
  customBody?: React.ReactNode;
  ctaLabel: string;
  ctaHref?: string;
  ctaTo?: string;
  onCtaClick?: () => void;
  secondaryNode?: React.ReactNode;
  topMetaNode?: React.ReactNode;
  titleColor: string;
  accentHex: string;
  panelBg: string;
  watermarkTop: string;
  watermarkBottom?: string;
  watermarkLayout?: 'stacked' | 'straight';
  image: string;
  imageAlt: string;
  customMedia?: React.ReactNode;
  hideWatermark?: boolean;
}

interface EditorialSplitCarouselProps {
  slides: EditorialSplitSlide[];
  activeIndex?: number;
  onIndexChange?: (nextIdx: number) => void;
  autoAdvanceMs?: number;
  paused?: boolean;
  showOutsideArrows?: boolean;
  className?: string;
}

export const EditorialSplitCarousel: React.FC<EditorialSplitCarouselProps> = ({
  slides,
  activeIndex: controlledIndex,
  onIndexChange,
  autoAdvanceMs = 6500,
  paused = false,
  showOutsideArrows = false,
  className = '',
}) => {
  const [internalIndex, setInternalIndex] = useState(0);
  const [hoverPaused, setHoverPaused] = useState(false);

  const isControlled = typeof controlledIndex === 'number';
  const activeIdx = slides.length
    ? ((isControlled ? controlledIndex : internalIndex) % slides.length + slides.length) %
      slides.length
    : 0;

  const setIndex = (next: number) => {
    if (!slides.length) return;
    const normalized = ((next % slides.length) + slides.length) % slides.length;
    if (!isControlled) setInternalIndex(normalized);
    onIndexChange?.(normalized);
  };

  useEffect(() => {
    if (paused || hoverPaused || slides.length <= 1 || autoAdvanceMs <= 0) return;
    const id = window.setInterval(() => {
      if (isControlled) {
        onIndexChange?.((activeIdx + 1) % slides.length);
      } else {
        setInternalIndex((prev) => (prev + 1) % slides.length);
      }
    }, autoAdvanceMs);
    return () => window.clearInterval(id);
  }, [paused, hoverPaused, slides.length, autoAdvanceMs, isControlled, activeIdx, onIndexChange]);

  if (!slides.length) return null;
  const active = slides[activeIdx];

  const ctaClass =
    'inline-flex items-center gap-3 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white shadow-md hover:brightness-110 transition cursor-pointer';

  return (
    <div
      className={`pt-6 sm:pt-8 ${className}`}
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
    >
      <div className={showOutsideArrows ? 'flex items-center gap-2 sm:gap-4' : ''}>
        {showOutsideArrows && slides.length > 1 && (
          <button
            type="button"
            onClick={() => setIndex(activeIdx - 1)}
            aria-label="Previous slide"
            className="hidden sm:inline-flex shrink-0 p-3 rounded-full bg-white hover:bg-indigo-600 border border-[#DCE5F2] text-slate-700 hover:text-white shadow-lg transition cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <div className="flex-1 min-w-0 relative grid grid-cols-1 md:grid-cols-12 rounded-3xl bg-white shadow-[0_24px_60px_-16px_rgba(15,23,42,0.18)] ring-1 ring-[#DCE5F2] overflow-visible">
          {/* Left Crisp Editorial Column */}
          <div className="md:col-span-6 p-5 sm:p-8 lg:p-9 flex flex-col justify-between bg-white rounded-t-3xl md:rounded-tr-none md:rounded-l-3xl text-slate-800">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className={`text-2xl sm:text-3xl tracking-tight ${active.titleColor}`}>
                  <span className="font-bold">{active.brandBold}</span>
                  <span className="font-light">{active.brandLight}</span>
                </h2>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                  {active.eyebrow}
                </span>
              </div>

              {active.topMetaNode}

              <p className="text-sm text-slate-500 leading-relaxed">{active.line1}</p>
              {active.line2 && (
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">{active.line2}</p>
              )}

              {active.customBody}

              {active.chips && active.chips.length > 0 && (
                <div className="mt-5 grid grid-cols-3 gap-2">
                  {active.chips.map((chip) => (
                    <div
                      key={chip.top}
                      className="rounded-xl bg-[#F8FAFD] border border-[#DCE5F2] px-2 py-2 text-center"
                    >
                      <div className="text-[10px] font-medium text-slate-500 leading-tight">
                        {chip.top}
                      </div>
                      <div className="text-xs sm:text-sm font-extrabold text-slate-900 mt-0.5 leading-tight">
                        {chip.val}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              {active.onCtaClick ? (
                <button
                  type="button"
                  onClick={active.onCtaClick}
                  style={{ backgroundColor: active.accentHex }}
                  className={ctaClass}
                >
                  <span>{active.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : active.ctaTo ? (
                <Link
                  to={active.ctaTo}
                  style={{ backgroundColor: active.accentHex }}
                  className={ctaClass}
                >
                  <span>{active.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <a
                  href={active.ctaHref || '#'}
                  style={{ backgroundColor: active.accentHex }}
                  className={ctaClass}
                >
                  <span>{active.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              )}

              {active.secondaryNode}
            </div>
          </div>

          {/* Right Saturated Textured Panel + Stacked Watermark + Pop-out Visual */}
          <div className="md:col-span-6 relative min-h-[250px] sm:min-h-[300px] rounded-b-3xl md:rounded-bl-none md:rounded-r-3xl flex items-end justify-end p-5 sm:p-7 overflow-visible">
            <div
              className="absolute inset-0 rounded-b-3xl md:rounded-bl-none md:rounded-r-3xl overflow-hidden"
              style={{ background: active.panelBg }}
            >
              <div
                className="absolute inset-0 opacity-60 pointer-events-none"
                style={{
                  backgroundImage:
                    'radial-gradient(rgba(0,0,0,0.16) 1px, transparent 1px)',
                  backgroundSize: '6px 6px',
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-tr from-black/20 via-transparent to-white/10 pointer-events-none" />
            </div>

            {/* Pop-out Visual Frame breaking slightly above top border */}
            <div className="relative md:absolute md:right-5 md:-top-7 md:bottom-5 z-10 w-[88%] sm:w-[78%] h-[210px] sm:h-[250px] md:h-auto md:w-[78%] -mt-6 md:mt-0 ml-auto rounded-2xl overflow-hidden shadow-[0_24px_50px_-10px_rgba(15,23,42,0.55)] ring-2 ring-white/40 bg-slate-950 transition-all duration-500">
              {active.customMedia ? (
                active.customMedia
              ) : (
                <>
                  <img
                    src={active.image}
                    alt={active.imageAlt}
                    className="w-full h-full object-cover object-top"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent pointer-events-none" />
                </>
              )}
            </div>

            {/* Typographic Watermark: Straight single-line or Stacked two-line */}
            {!active.hideWatermark &&
              (active.watermarkLayout === 'straight' || !active.watermarkBottom ? (
                <div
                  aria-hidden="true"
                  className="absolute left-4 right-4 sm:left-7 sm:right-7 bottom-4 sm:bottom-6 z-20 select-none pointer-events-none font-black uppercase tracking-tight leading-none whitespace-nowrap overflow-hidden text-ellipsis text-white/95 drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
                >
                  <span
                    className={
                      active.watermarkTop.length > 13
                        ? 'text-lg sm:text-2xl lg:text-[2rem]'
                        : active.watermarkTop.length > 7
                        ? 'text-2xl sm:text-4xl lg:text-[2.85rem]'
                        : 'text-3xl sm:text-5xl lg:text-[3.5rem]'
                    }
                  >
                    {active.watermarkTop}
                  </span>
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="absolute left-4 sm:left-7 bottom-4 sm:bottom-7 z-20 select-none pointer-events-none leading-[0.82] font-black uppercase tracking-tight text-white/95 drop-shadow-[0_4px_16px_rgba(0,0,0,0.28)]"
                >
                  <div
                    className={
                      active.watermarkTop.length > 6
                        ? 'text-2xl sm:text-4xl lg:text-[3rem]'
                        : 'text-3xl sm:text-5xl lg:text-[4rem]'
                    }
                  >
                    {active.watermarkTop}
                  </div>
                  <div
                    className={
                      active.watermarkTop.length > 6
                        ? 'text-2xl sm:text-4xl lg:text-[3rem]'
                        : 'text-3xl sm:text-5xl lg:text-[4rem]'
                    }
                  >
                    {active.watermarkBottom}
                  </div>
                </div>
              ))}
          </div>
        </div>

        {showOutsideArrows && slides.length > 1 && (
          <button
            type="button"
            onClick={() => setIndex(activeIdx + 1)}
            aria-label="Next slide"
            className="hidden sm:inline-flex shrink-0 p-3 rounded-full bg-white hover:bg-indigo-600 border border-[#DCE5F2] text-slate-700 hover:text-white shadow-lg transition cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Centered Pagination Dots + Slide Selector Pills Below Card */}
      {slides.length > 1 && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setIndex(activeIdx - 1)}
            aria-label="Previous offer"
            className="p-1.5 rounded-full border border-[#DCE5F2] bg-white text-slate-600 hover:text-indigo-700 hover:border-indigo-300 shadow-sm transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2.5">
            {slides.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setIndex(idx)}
                aria-label={`Show ${item.pillLabel}`}
                title={item.pillLabel}
                className={`w-3.5 h-3.5 rounded-full border-2 transition-all cursor-pointer ${
                  activeIdx === idx
                    ? 'bg-indigo-600 border-indigo-600 scale-110 shadow'
                    : 'bg-transparent border-slate-400 hover:border-indigo-500'
                }`}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs">
            {slides.map((item, idx) => (
              <button
                key={`pill-${item.id}`}
                type="button"
                onClick={() => setIndex(idx)}
                className={`px-3 py-1 rounded-full font-semibold transition cursor-pointer ${
                  activeIdx === idx
                    ? 'bg-white text-indigo-700 border border-indigo-200 shadow-sm'
                    : 'text-slate-600 hover:text-indigo-700'
                }`}
              >
                {item.pillLabel}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIndex(activeIdx + 1)}
            aria-label="Next offer"
            className="p-1.5 rounded-full border border-[#DCE5F2] bg-white text-slate-600 hover:text-indigo-700 hover:border-indigo-300 shadow-sm transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
