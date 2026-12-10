import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Clock,
  Coffee,
  Crown,
  Flame,
  Gamepad2,
  Glasses,
  Monitor,
  Pause,
  Play,
  Quote,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  UtensilsCrossed,
  Zap,
} from 'lucide-react';
import {
  PASS_OFFERS,
  SNACK_ADDON_ADS,
} from '../data/siteCatalog';
import { useCmsContent } from '../context/CmsContext';
import {
  EditorialSplitCarousel,
  EditorialSplitSlide,
} from '../components/EditorialSplitCarousel';
import { useLiveArenaPulse } from '../hooks/useLiveArenaPulse';
import { useSiteMediaSlots } from '../hooks/useSiteMediaSlots';
import { TextMorph } from '../components/ui/text-morph';
import { IntroScrollBattleEffects } from '../components/IntroScrollBattleEffects';

const SPOTLIGHT_THEME: Record<
  string,
  {
    brandBold: string;
    brandLight: string;
    watermarkText: string;
    titleColor: string;
    accentHex: string;
    panelBg: string;
  }
> = {
  'gta-6': {
    brandBold: 'Grand Theft ',
    brandLight: 'Auto VI',
    watermarkText: 'GTA VI',
    titleColor: 'text-indigo-700',
    accentHex: '#4F46E5',
    panelBg: 'linear-gradient(135deg, #4F46E5 0%, #6D28D9 100%)',
  },
  'marvels-wolverine': {
    brandBold: "Marvel's ",
    brandLight: 'Wolverine',
    watermarkText: 'WOLVERINE',
    titleColor: 'text-amber-700',
    accentHex: '#D97706',
    panelBg: 'linear-gradient(135deg, #D97706 0%, #B91C1C 100%)',
  },
  'phantom-blade-zero': {
    brandBold: 'Phantom ',
    brandLight: 'Blade Zero',
    watermarkText: 'PHANTOM BLADE ZERO',
    titleColor: 'text-cyan-700',
    accentHex: '#0E7490',
    panelBg: 'linear-gradient(135deg, #0891B2 0%, #1E293B 100%)',
  },
};

const StarRating: React.FC<{ rating: number; size?: 'sm' | 'md' }> = ({ rating, size = 'md' }) => {
  const iconClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  return (
    <div className="inline-flex items-center gap-0.5 text-amber-500" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${iconClass} ${
            star <= Math.round(rating) ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
          }`}
        />
      ))}
    </div>
  );
};

interface HoverGameplayMediaProps {
  title: string;
  image: string;
  gameplayEmbedUrl?: string;
  isPlaying: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onTogglePlay: () => void;
  badgeText?: string;
  aspectClass?: string;
}

function parseGameplayMedia(rawUrl?: string): { kind: 'video' | 'iframe'; src: string } | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  const trimmed = rawUrl.trim();

  if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(trimmed)) {
    return { kind: 'video', src: trimmed };
  }

  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      if (id) {
        return {
          kind: 'iframe',
          src: `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&rel=0&playsinline=1`,
        };
      }
    }

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const watchId = u.searchParams.get('v');
      if (watchId) {
        return {
          kind: 'iframe',
          src: `https://www.youtube.com/embed/${watchId}?autoplay=1&mute=1&rel=0&playsinline=1`,
        };
      }
      if (u.pathname.startsWith('/shorts/')) {
        const id = u.pathname.replace('/shorts/', '').split('/')[0];
        if (id) {
          return {
            kind: 'iframe',
            src: `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&rel=0&playsinline=1`,
          };
        }
      }
      if (u.pathname.startsWith('/embed/') && !u.search) {
        return {
          kind: 'iframe',
          src: `${trimmed}?autoplay=1&mute=1&rel=0&playsinline=1`,
        };
      }
    }

    if (host === 'vimeo.com') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      if (/^\d+$/.test(id)) {
        return {
          kind: 'iframe',
          src: `https://player.vimeo.com/video/${id}?autoplay=1&muted=1`,
        };
      }
    }
  } catch {
    // Allow relative paths or fallback gracefully
  }

  return { kind: 'iframe', src: trimmed };
}

const HoverGameplayMedia: React.FC<HoverGameplayMediaProps> = ({
  title,
  image,
  gameplayEmbedUrl,
  isPlaying,
  onMouseEnter,
  onMouseLeave,
  onTogglePlay,
  badgeText = 'Hover for Gameplay',
  aspectClass = 'aspect-video',
}) => {
  const media = parseGameplayMedia(gameplayEmbedUrl);

  return (
    <div
      className={`relative ${aspectClass} w-full h-full overflow-hidden bg-black/85`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {isPlaying && media ? (
        <>
          {media.kind === 'video' ? (
            <video
              src={media.src}
              autoPlay
              loop
              muted
              playsInline
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <iframe
              src={media.src}
              title={`${title} Gameplay Video`}
              className="absolute inset-0 w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          )}
          <button
            type="button"
            onClick={onTogglePlay}
            className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/80 hover:bg-black border border-white/20 text-xs font-semibold text-white transition"
          >
            <Square className="w-3 h-3 fill-current text-rose-400" />
            Stop Preview
          </button>
        </>
      ) : (
        <>
          <img
            src={image}
            alt={title}
            className="h-full w-full object-cover group-hover:scale-105 transition duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent pointer-events-none" />
          {media && (
            <button
              type="button"
              onClick={onTogglePlay}
              className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/80 hover:bg-indigo-600/90 backdrop-blur-md border border-white/20 text-xs font-semibold text-indigo-100 transition"
            >
              <Play className="w-3.5 h-3.5 fill-current text-rose-400" />
              {badgeText}
            </button>
          )}
        </>
      )}
    </div>
  );
};

export const IntroPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const arenaPulse = useLiveArenaPulse();
  const { resolveSlot } = useSiteMediaSlots();
  const { cms } = useCmsContent();
  const spotlightGames = cms.gamesCatalog.spotlightGames;
  const exploreGames = cms.gamesCatalog.exploreGames;
  const heroCopy = cms.hero;
  const [hoveredGame, setHoveredGame] = useState<string | null>(null);
  const [pinnedPreview, setPinnedPreview] = useState<string | null>(null);
  const [exploreFilter, setExploreFilter] = useState<'ALL' | 'PS5' | 'PC'>('ALL');

  const [isAutoMoving, setIsAutoMoving] = useState(true);
  const [activeSpotlightIndex, setActiveSpotlightIndex] = useState(0);

  useEffect(() => {
    const spotlightParam = searchParams.get('spotlight');
    if (spotlightParam) {
      const idx = spotlightGames.findIndex((g) => g.id === spotlightParam);
      if (idx >= 0) {
        setActiveSpotlightIndex(idx);
      }
    }
    const platformParam = searchParams.get('platform')?.toUpperCase();
    if (platformParam === 'PC' || platformParam === 'PS5' || platformParam === 'ALL') {
      setExploreFilter(platformParam);
    }
  }, [searchParams, spotlightGames]);

  useEffect(() => {
    if (activeSpotlightIndex >= spotlightGames.length && spotlightGames.length > 0) {
      setActiveSpotlightIndex(0);
    }
  }, [activeSpotlightIndex, spotlightGames.length]);

  const isGamePlaying = (key: string) => hoveredGame === key || pinnedPreview === key;
  const togglePinPreview = (key: string) =>
    setPinnedPreview((prev) => (prev === key ? null : key));

  const isSpotlightPlaying =
    Boolean(hoveredGame?.startsWith('spotlight:')) ||
    Boolean(pinnedPreview?.startsWith('spotlight:'));

  const goToSpotlight = (index: number) => {
    if (!spotlightGames.length) return;
    const normalized = (index + spotlightGames.length) % spotlightGames.length;
    setHoveredGame((prev) => (prev?.startsWith('spotlight:') ? null : prev));
    setPinnedPreview((prev) => (prev?.startsWith('spotlight:') ? null : prev));
    setActiveSpotlightIndex(normalized);
  };

  const stationUrlForGame = (title: string, platforms: string, preferPs5IfBoth = false) => {
    const upper = platforms.toUpperCase();
    const qs = new URLSearchParams();
    if (upper.includes('PC') && !upper.includes('PS5')) {
      qs.set('type', 'PC');
    } else if (upper.includes('PS5') && (!upper.includes('PC') || preferPs5IfBoth)) {
      qs.set('type', 'PS5');
    }
    qs.set('game', title);
    return `/stations?${qs.toString()}`;
  };

  const spotlightSlides: EditorialSplitSlide[] = spotlightGames.map((game) => {
    const key = `spotlight:${game.id}`;
    const theme = SPOTLIGHT_THEME[game.id] ?? SPOTLIGHT_THEME['gta-6'];
    const playing = isGamePlaying(key);

    return {
      id: game.id,
      brandBold: theme.brandBold,
      brandLight: theme.brandLight,
      eyebrow: game.badge,
      pillLabel: game.title,
      line1: game.description,
      titleColor: theme.titleColor,
      accentHex: theme.accentHex,
      panelBg: theme.panelBg,
      watermarkTop: theme.watermarkText,
      watermarkLayout: 'straight',
      image: resolveSlot(`spotlight:${game.id}`, game.image),
      imageAlt: game.title,
      hideWatermark: playing,
      ctaLabel: 'Book now',
      ctaTo: stationUrlForGame(game.title, game.platforms, true),
      topMetaNode: (
        <div className="mb-3 space-y-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-medium text-slate-600">
            <span className="font-semibold text-indigo-700">{game.platforms}</span>
            <span className="text-slate-300">|</span>
            <span>{game.genre}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <StarRating rating={game.rating} size="sm" />
              <span className="text-xs font-bold text-amber-700">{game.ratingLabel}</span>
              <span className="text-[11px] text-slate-500">({game.reviewsCount})</span>
            </div>

            <button
              type="button"
              onClick={() => setIsAutoMoving((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition cursor-pointer ${
                isAutoMoving
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                  : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {isAutoMoving ? (
                <>
                  <Pause className="w-3 h-3" />
                  Auto-Moving
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current" />
                  Paused
                </>
              )}
            </button>
          </div>
        </div>
      ),
      customBody: (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {game.reviews.map((review) => (
            <div
              key={review.author}
              className="rounded-xl border border-[#DCE5F2] bg-[#F8FAFD] p-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                  <Quote className="w-3 h-3 text-indigo-600 shrink-0" />
                  {review.author}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 font-bold text-amber-700 shrink-0">
                  {review.score}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                “{review.quote}”
              </p>
            </div>
          ))}
        </div>
      ),
      secondaryNode: (
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => togglePinPreview(key)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DCE5F2] bg-[#F8FAFD] hover:bg-indigo-50 text-xs font-semibold text-slate-700 hover:text-indigo-700 transition cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-rose-500 fill-current" />
            {playing ? 'Pause Gameplay' : 'Watch Gameplay'}
          </button>
          <a
            href="#explore-games"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
          >
            Explore More
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      ),
      customMedia: (
        <HoverGameplayMedia
          title={game.title}
          image={resolveSlot(`spotlight:${game.id}`, game.image)}
          gameplayEmbedUrl={game.gameplayEmbedUrl}
          isPlaying={playing}
          onMouseEnter={() => setHoveredGame(key)}
          onMouseLeave={() => setHoveredGame(null)}
          onTogglePlay={() => togglePinPreview(key)}
          badgeText="Hover for Gameplay"
          aspectClass="h-full"
        />
      ),
    };
  });

  const filteredExploreGames = exploreGames.filter((game) => {
    if (exploreFilter === 'ALL') return true;
    return game.platforms.toUpperCase().includes(exploreFilter);
  });
  const visibleExploreGames = filteredExploreGames;

  return (
    <div className="relative min-h-screen">
      <IntroScrollBattleEffects />

      {/* Intro Hero Section — Asymmetric UX/UI-Pro Cyber-Ice Showcase */}
      <section className="relative z-10 max-w-7xl mx-auto px-3 sm:px-4 pt-8 sm:pt-12 pb-8 sm:pb-12">
        <div className="relative grid grid-cols-1 lg:grid-cols-12 rounded-3xl bg-white/95 backdrop-blur-xl border border-[#DCE5F2] shadow-[0_24px_65px_-16px_rgba(15,23,42,0.16)] overflow-hidden">
          {/* Left Column: Editorial Hook, CTAs & Live Arena Zones */}
          <div className="lg:col-span-7 p-5 sm:p-8 lg:p-10 flex flex-col justify-between">
            <div>
              {/* Top Live Pulse Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-indigo-200 bg-indigo-50/90 text-indigo-700 text-[11px] sm:text-xs font-bold tracking-wide uppercase">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  {heroCopy.badgeText.trim()
                    ? heroCopy.badgeText
                    : arenaPulse.loading
                    ? 'Next-Gen Esports Lounge'
                    : arenaPulse.error
                    ? 'Chennai Esports Lounge'
                    : `${arenaPulse.freeBooths} of ${arenaPulse.totalBooths} Rigs Free Now`}
                </div>

                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F7FC] border border-[#DCE5F2] text-[11px] font-semibold text-slate-600">
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  {heroCopy.hoursLabel}
                </span>
              </div>

              {/* Bold Headline */}
              <h1 className="text-3xl sm:text-5xl xl:text-[3.25rem] font-extrabold tracking-tight text-slate-900 leading-[1.08]">
                {heroCopy.headingPrefix}{' '}
                <TextMorph
                  words={heroCopy.morphWords}
                  intervalMs={2600}
                  wordClassName="bg-gradient-to-r from-indigo-600 via-sky-600 to-emerald-600 bg-clip-text text-transparent pb-1"
                />
              </h1>

              {/* Value Hook */}
              <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                {heroCopy.subtitle}
              </p>

              {/* CTA Actions */}
              <div className="mt-6 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
                <Link
                  to="/stations"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm sm:text-base shadow-lg shadow-indigo-600/25 transition transform hover:-translate-y-0.5"
                >
                  {heroCopy.primaryCtaLabel}
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <a
                  href="#spotlight-games"
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] hover:bg-indigo-50 text-slate-800 font-semibold text-sm transition"
                >
                  <Flame className="w-4 h-4 text-amber-500" />
                  {heroCopy.secondaryCtaLabel}
                </a>

                <Link
                  to="/memberships"
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] hover:bg-indigo-50 text-slate-800 font-semibold text-sm transition"
                >
                  <Crown className="w-4 h-4 text-amber-500" />
                  {heroCopy.tertiaryCtaLabel}
                </Link>
              </div>
            </div>

            {/* Interactive Live 3-Zone Hook Cards */}
            <div className="mt-7 pt-5 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 mb-3 text-xs">
                <span className="font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  {heroCopy.zoneBannerLabel}
                </span>
                <Link
                  to="/snacks"
                  className="hidden sm:inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                >
                  <UtensilsCrossed className="w-3.5 h-3.5" />
                  Café Menu →
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    type: 'PC' as const,
                    label: 'PC Arena',
                    sub: '240Hz RTX 4080',
                    Icon: Monitor,
                    iconClass: 'text-indigo-600 bg-indigo-50 border-indigo-100',
                  },
                  {
                    type: 'PS5' as const,
                    label: 'PS5 Pro Lounge',
                    sub: '4K 120Hz Co-Op',
                    Icon: Gamepad2,
                    iconClass: 'text-sky-600 bg-sky-50 border-sky-100',
                  },
                  {
                    type: 'VR' as const,
                    label: 'VR Pods',
                    sub: 'Room-Scale 3D',
                    Icon: Glasses,
                    iconClass: 'text-emerald-600 bg-emerald-50 border-emerald-100',
                  },
                ].map(({ type, label, sub, Icon, iconClass }) => {
                  const zone = arenaPulse.zones[type];
                  const hasFree = zone.free > 0;
                  return (
                    <Link
                      key={type}
                      to={`/stations?type=${type}`}
                      className="group rounded-2xl border border-[#DCE5F2] bg-[#F8FAFD] hover:bg-white hover:border-indigo-400 p-3.5 transition shadow-sm hover:shadow-md flex flex-col justify-between"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className={`p-2 rounded-xl border ${iconClass}`}>
                          <Icon className="w-4 h-4" />
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            arenaPulse.loading
                              ? 'bg-slate-100 border-slate-200 text-slate-500'
                              : hasFree
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-amber-50 border-amber-200 text-amber-700'
                          }`}
                        >
                          {arenaPulse.loading ? '...' : `${zone.free} Free`}
                        </span>
                      </div>

                      <div className="mt-2.5">
                        <div className="text-sm font-bold text-slate-900 group-hover:text-indigo-700 transition flex items-center justify-between">
                          <span>{label}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition" />
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {sub} • From ₹{zone.minThirtyMinRate || 80}/30m
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Cyber-Ice Hero Artwork Stage + Floating Status Hook */}
          <div className="lg:col-span-5 relative p-4 sm:p-5 lg:p-6 bg-gradient-to-br from-[#EAF1FF] via-[#E5F6FD] to-[#E0E7FF] border-t lg:border-t-0 lg:border-l border-[#DCE5F2] flex flex-col">
            <div
              className="absolute inset-0 opacity-45 pointer-events-none"
              style={{
                backgroundImage:
                  'radial-gradient(rgba(79,70,229,0.2) 1px, transparent 1px)',
                backgroundSize: '10px 10px',
              }}
            />

            <div className="relative flex-1 min-h-[260px] sm:min-h-[340px] rounded-2xl overflow-hidden shadow-xl shadow-indigo-950/15 ring-1 ring-white/80 bg-white">
              <img
                src={resolveSlot('intro-hero', '/images/hero-cyber-arena.jpg')}
                alt="NexusPlay Cyber-Ice Esports Gaming Setup"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/10 to-transparent pointer-events-none" />

              <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-md border border-white text-[11px] font-bold text-indigo-700 shadow-sm">
                  <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  Instant QR Entry Pass
                </span>
                <span className="px-2.5 py-1 rounded-full bg-slate-900/75 backdrop-blur-md text-[11px] font-semibold text-white">
                  30m – 3h Flexible
                </span>
              </div>

              <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-3">
                <div className="text-white">
                  <div className="text-[11px] font-semibold text-sky-200 uppercase tracking-wider">
                    Live Capacity
                  </div>
                  <div className="text-base sm:text-lg font-extrabold leading-tight">
                    {arenaPulse.loading
                      ? 'Syncing Arena Slots...'
                      : `${arenaPulse.openSeats} Player Seats Open`}
                  </div>
                </div>

                <Link
                  to="/stations"
                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-50 text-xs font-bold text-indigo-700 shadow-md transition"
                >
                  Pick Seat
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Spotlight Games Editorial Split Showcase */}
      <section id="spotlight-games" className="relative z-10 max-w-7xl mx-auto px-4 pt-2 pb-12">
        <EditorialSplitCarousel
          slides={spotlightSlides}
          activeIndex={activeSpotlightIndex}
          onIndexChange={goToSpotlight}
          autoAdvanceMs={5500}
          paused={!isAutoMoving || isSpotlightPlaying}
          showOutsideArrows
        />
      </section>

      {/* NexusPass Premiership Offers Advertisement */}
      <section id="nexuspass-offers" className="relative z-10 max-w-7xl mx-auto px-4 pt-2 pb-14">
        <div className="relative overflow-hidden rounded-3xl border border-[#DCE5F2] bg-white shadow-xl shadow-sky-950/10">
          <div
            className="absolute inset-x-0 top-0 h-44 pointer-events-none opacity-65"
            style={{
              background:
                'linear-gradient(125deg, #EEF2FF 0%, #FEF9E7 50%, #E0F2FE 100%)',
            }}
          />

          <div className="relative z-10 p-6 sm:p-10">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-8 border-b border-slate-200">
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-xs font-bold uppercase tracking-wider text-amber-800">
                  <Crown className="w-4 h-4 text-amber-600" />
                  NexusPass Premiership Offers
                </span>
                <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
                  Ready to Go Pro?{' '}
                  <span className="bg-gradient-to-r from-indigo-600 via-sky-600 to-amber-600 bg-clip-text text-transparent">
                    Buy NexusPass Premiership
                  </span>
                </h2>
                <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed">
                  Unlock up to <span className="font-bold text-slate-900">18 Free Play Hours</span> plus{' '}
                  <span className="font-bold text-amber-700">up to 30% OFF</span> every extra PC,
                  PS5 Pro, and VR booking for 30 days. Why pay per hour when Premiership saves on
                  every session?
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  to="/memberships"
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-extrabold text-sm sm:text-base shadow-lg shadow-amber-500/20 transition transform hover:-translate-y-0.5"
                >
                  <Crown className="w-5 h-5" />
                  Buy Premiership Now
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* 3 Membership Offer Cards */}
            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-5">
              {PASS_OFFERS.map((offer) => (
                <div
                  key={offer.name}
                  className={`rounded-2xl border bg-[#F8FAFD] p-5 flex flex-col justify-between transition shadow-sm hover:shadow-md ${offer.accentBorder}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wide ${offer.tagClass}`}
                      >
                        <Sparkles className="w-3 h-3" />
                        {offer.tag}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">30 Days</span>
                    </div>

                    <div className="flex items-center gap-3.5">
                      <img
                        src={resolveSlot(`pass:${offer.name}`, offer.image)}
                        alt={offer.name}
                        className="w-14 h-14 rounded-xl object-cover border border-[#DCE5F2] shrink-0"
                      />
                      <div>
                        <h3 className="text-xl font-bold text-slate-900">{offer.name}</h3>
                        <div className="text-2xl font-extrabold text-indigo-700 leading-tight">
                          {offer.price}
                          <span className="text-xs font-normal text-slate-500"> / month</span>
                        </div>
                      </div>
                    </div>

                    <ul className="mt-4 space-y-2 text-xs sm:text-sm text-slate-700">
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                        {offer.hours}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                        {offer.discount}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                        Valid across PC, PS5 Pro &amp; VR
                      </li>
                    </ul>
                  </div>

                  <Link
                    to="/memberships"
                    className="mt-5 inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-white hover:bg-indigo-600 border border-[#DCE5F2] hover:border-indigo-600 text-xs sm:text-sm font-bold text-slate-800 hover:text-white transition"
                  >
                    {offer.ctaLabel}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Arena Café Snacks & Beverages Add-ons Advertisement */}
      <section id="snacks-addons" className="relative z-10 max-w-7xl mx-auto px-4 pt-2 pb-14">
        <div className="rounded-3xl border border-[#DCE5F2] bg-white p-6 sm:p-10 shadow-xl shadow-sky-950/10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-8 border-b border-slate-200">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold uppercase tracking-wider text-emerald-700">
                <UtensilsCrossed className="w-3.5 h-3.5" />
                Arena Café • Session Add-ons
              </span>
              <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
                Fuel Your Grind with{' '}
                <span className="bg-gradient-to-r from-emerald-600 via-sky-600 to-indigo-600 bg-clip-text text-transparent">
                  Snacks &amp; Beverages
                </span>
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
                Add crispy gamer bites and ice-cold drinks directly to your PC, PS5 Pro, or VR
                booth with instant UPI QR, GPay, PhonePe, or Wallet checkout.
              </p>
            </div>

            <Link
              to="/snacks"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm sm:text-base shadow-lg shadow-emerald-600/20 transition self-start lg:self-auto"
            >
              <Coffee className="w-5 h-5" />
              Order Add-ons Now
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {SNACK_ADDON_ADS.map((addon) => (
              <div
                key={addon.name}
                className="group overflow-hidden rounded-2xl border border-[#DCE5F2] bg-[#F8FAFD] hover:bg-white hover:border-emerald-400 transition shadow-sm hover:shadow-md flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900">
                    <img
                      src={addon.image}
                      alt={addon.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent pointer-events-none" />
                    <span
                      className={`absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold backdrop-blur-md border ${
                        addon.isDrink
                          ? 'bg-sky-900/75 border-sky-300/50 text-sky-100'
                          : 'bg-amber-900/75 border-amber-300/50 text-amber-100'
                      }`}
                    >
                      {addon.category}
                    </span>
                    <span className="absolute bottom-3 right-3 px-3 py-1 rounded-lg bg-white/95 border border-emerald-200 text-sm font-extrabold text-emerald-700 shadow">
                      {addon.price}
                    </span>
                  </div>

                  <div className="p-4">
                    <h3 className="text-lg font-bold text-slate-900">{addon.name}</h3>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                      {addon.description}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4">
                  <Link
                    to="/snacks"
                    className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-white hover:bg-emerald-600 border border-[#DCE5F2] hover:border-emerald-600 text-xs font-bold text-slate-800 hover:text-white transition"
                  >
                    Add as Booth Add-on
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Explore More Section */}
      <section id="explore-games" className="relative z-10 max-w-7xl mx-auto px-4 pt-4 pb-20">
        <div className="rounded-3xl bg-white/95 backdrop-blur-xl border border-[#DCE5F2] p-6 sm:p-8 mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5 shadow-lg shadow-sky-950/10">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600">
              <Gamepad2 className="w-4 h-4" />
              Ready to Play Library
            </span>
            <h2 className="text-3xl font-bold text-slate-900 mt-1">Explore More</h2>
            <p className="text-sm text-slate-600 mt-1">
              More blockbuster titles pre-installed across our high-refresh PCs and 4K PS5 Pro lounge booths.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'PS5', 'PC'] as const).map((platform) => (
              <button
                key={platform}
                type="button"
                onClick={() => setExploreFilter(platform)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                  exploreFilter === platform
                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                    : 'bg-[#F4F7FC] border-[#DCE5F2] text-slate-700 hover:border-indigo-300 hover:text-indigo-700'
                }`}
              >
                {platform === 'ALL' ? 'All Platforms' : platform}
              </button>
            ))}

            <Link
              to="/stations"
              className="ml-1 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-semibold text-indigo-700 transition"
            >
              View All Stations
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleExploreGames.map((game) => (
            <div
              key={game.title}
              className="group overflow-hidden rounded-2xl border border-[#DCE5F2] bg-white hover:border-indigo-400 transition shadow-md shadow-sky-950/5 hover:shadow-xl flex flex-col justify-between"
            >
              <HoverGameplayMedia
                title={game.title}
                image={resolveSlot(`explore:${game.title}`, game.image)}
                gameplayEmbedUrl={game.gameplayEmbedUrl}
                isPlaying={isGamePlaying(game.title)}
                onMouseEnter={() => game.gameplayEmbedUrl && setHoveredGame(game.title)}
                onMouseLeave={() => setHoveredGame(null)}
                onTogglePlay={() => togglePinPreview(game.title)}
                badgeText="Hover for Gameplay"
              />

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">{game.title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {game.genre} • <span className="text-indigo-600 font-semibold">{game.platforms}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <StarRating rating={game.rating} size="sm" />
                      <span className="text-xs font-bold text-amber-600">{game.ratingLabel}</span>
                    </div>
                  </div>

                  <p className="mt-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {game.description}
                  </p>
                  <p className="mt-2.5 text-xs text-slate-500 italic">{game.reviewSnippet}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => togglePinPreview(game.title)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-700 transition"
                  >
                    <Play className="w-3.5 h-3.5 text-rose-500 fill-current" />
                    {isGamePlaying(game.title) ? 'Stop Video' : 'Preview'}
                  </button>

                  <Link
                    to={stationUrlForGame(game.title, game.platforms)}
                    className="shrink-0 px-3.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 hover:bg-indigo-600 text-xs font-semibold text-indigo-700 hover:text-white transition"
                  >
                    Book Booth
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Link
            to="/stations"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition"
          >
            Explore Full Station Catalog
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
};
