import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Compass,
  Crown,
  Gamepad2,
  Monitor,
  Search,
  Sparkles,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { api } from '../api/axiosClient';
import {
  PASS_OFFERS,
  SITE_PAGES,
  SNACK_ADDON_ADS,
} from '../data/siteCatalog';
import { SnackItem, SnackMenuResponse, Station } from '../types';
import { useAuth } from '../context/AuthContext';
import { useCmsContent } from '../context/CmsContext';

type ResultCategory = 'Game' | 'Station' | 'Snacks & Drinks' | 'Membership' | 'Page';

interface SearchResultItem {
  id: string;
  category: ResultCategory;
  title: string;
  subtitle: string;
  badge?: string;
  image?: string;
  to: string;
  hash?: string;
  searchKeywords: string;
}

const QUICK_SUGGESTIONS = ['GTA 6', 'Valorant', 'PC', 'French Fries', 'Momos', 'Diamond Pass'];

interface SiteSearchProps {
  variant?: 'inline' | 'floating';
}

export const SiteSearch: React.FC<SiteSearchProps> = ({ variant = 'floating' }) => {
  const { user } = useAuth();
  const { cms } = useCmsContent();
  const navigate = useNavigate();
  const location = useLocation();

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const [stations, setStations] = useState<Station[]>([]);
  const [snacks, setSnacks] = useState<SnackItem[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Lazy-fetch live stations and snack menu the first time search is opened
  useEffect(() => {
    if (!open || catalogLoaded) return;
    setCatalogLoaded(true);
    Promise.all([
      api.get<Station[]>('/stations').catch(() => ({ data: [] as Station[] })),
      api.get<SnackMenuResponse>('/snacks').catch(() => ({ data: { items: [] as SnackItem[] } })),
    ]).then(([stRes, snRes]) => {
      setStations(stRes.data ?? []);
      setSnacks(snRes.data?.items ?? []);
    });
  }, [open, catalogLoaded]);

  // Global Ctrl+K / '/' shortcut to focus search bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
        inputRef.current?.focus();
      } else if (!isTyping && e.key === '/') {
        e.preventDefault();
        setOpen(true);
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  // Close dropdown when route changes cleanly
  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  const allItems = useMemo<SearchResultItem[]>(() => {
    const items: SearchResultItem[] = [];

    for (const g of cms.gamesCatalog.spotlightGames) {
      const upperPlat = g.platforms.toUpperCase();
      const zoneType =
        upperPlat.includes('PC') && !upperPlat.includes('PS5')
          ? 'PC'
          : upperPlat.includes('PS5')
          ? 'PS5'
          : undefined;
      const qs = new URLSearchParams();
      if (zoneType) qs.set('type', zoneType);
      qs.set('game', g.title);
      items.push({
        id: `spotlight-${g.id}`,
        category: 'Game',
        title: g.title,
        subtitle: `${g.genre} • ${g.platforms}`,
        badge: `${g.ratingLabel} ★ Spotlight`,
        image: g.image,
        to: `/stations?${qs.toString()}`,
        searchKeywords: `${g.title} ${g.genre} ${g.platforms} ${g.description} gta6 gta 6 spotlight`,
      });
    }

    for (const g of cms.gamesCatalog.exploreGames) {
      const upperPlat = g.platforms.toUpperCase();
      const zoneType =
        upperPlat.includes('PC') && !upperPlat.includes('PS5')
          ? 'PC'
          : upperPlat.includes('PS5') && !upperPlat.includes('PC')
          ? 'PS5'
          : undefined;
      const qs = new URLSearchParams();
      if (zoneType) qs.set('type', zoneType);
      qs.set('game', g.title);
      items.push({
        id: `explore-${g.title}`,
        category: 'Game',
        title: g.title,
        subtitle: `${g.genre} • ${g.platforms}`,
        badge: `${g.ratingLabel} ★`,
        image: g.image,
        to: `/stations?${qs.toString()}`,
        searchKeywords: `${g.title} ${g.genre} ${g.platforms} ${g.description} cs2 dota2`,
      });
    }

    for (const st of stations) {
      items.push({
        id: `station-${st.id}`,
        category: 'Station',
        title: `${st.code} — ${st.name}`,
        subtitle: st.specs,
        badge: `₹${Number(st.hourlyRate).toFixed(0)}/hr • ${st.type}`,
        image: st.imageUrl,
        to: `/stations?type=${st.type}`,
        searchKeywords: `${st.code} ${st.name} ${st.type} ${st.specs} booth station rig`,
      });
    }

    if (snacks.length > 0) {
      for (const sn of snacks) {
        items.push({
          id: `snack-${sn.id}`,
          category: 'Snacks & Drinks',
          title: sn.name,
          subtitle: sn.description,
          badge: `₹${Number(sn.price).toFixed(0)} • ${sn.category}`,
          image: sn.imageUrl,
          to: '/snacks',
          searchKeywords: `${sn.name} ${sn.category} ${sn.description} food beverage cafe addon`,
        });
      }
    } else {
      for (const sn of SNACK_ADDON_ADS) {
        items.push({
          id: `snack-ad-${sn.name}`,
          category: 'Snacks & Drinks',
          title: sn.name,
          subtitle: sn.description,
          badge: `${sn.price} • ${sn.category}`,
          image: sn.image,
          to: '/snacks',
          searchKeywords: `${sn.name} ${sn.category} ${sn.description} food beverage cafe addon`,
        });
      }
    }

    for (const pass of PASS_OFFERS) {
      items.push({
        id: `pass-${pass.name}`,
        category: 'Membership',
        title: pass.name,
        subtitle: `${pass.hours} • ${pass.discount}`,
        badge: pass.price,
        image: pass.image,
        to: '/memberships',
        searchKeywords: `${pass.name} ${pass.tag} ${pass.hours} ${pass.discount} premiere premiership nexuspass offer`,
      });
    }

    for (const pg of SITE_PAGES) {
      if (pg.adminOnly && user?.role !== 'ADMIN') continue;
      if (pg.requiresAuth && !user) continue;
      items.push({
        id: `page-${pg.path}`,
        category: 'Page',
        title: pg.title,
        subtitle: pg.subtitle,
        badge: pg.path,
        to: pg.path,
        searchKeywords: `${pg.title} ${pg.subtitle} ${pg.keywords}`,
      });
    }

    return items;
  }, [stations, snacks, user, cms.gamesCatalog]);

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return allItems.slice(0, 8);
    const terms = normalized.split(/\s+/).filter(Boolean);
    return allItems
      .filter((item) => {
        const haystack = `${item.title} ${item.subtitle} ${item.category} ${item.searchKeywords}`.toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .slice(0, 12);
  }, [allItems, query]);

  useEffect(() => {
    setHighlighted(0);
  }, [query, open]);

  const handleSelect = (item: SearchResultItem) => {
    setOpen(false);
    navigate(item.to);
    if (item.hash) {
      window.setTimeout(() => {
        const el = document.getElementById(item.hash!);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') setOpen(true);
      return;
    }
    if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlighted((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlighted((prev) =>
        results.length ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter' && results[highlighted]) {
      e.preventDefault();
      handleSelect(results[highlighted]);
    }
  };

  const categoryIcon = (category: ResultCategory) => {
    switch (category) {
      case 'Game':
        return <Gamepad2 className="w-4 h-4 text-indigo-600" />;
      case 'Station':
        return <Monitor className="w-4 h-4 text-sky-600" />;
      case 'Snacks & Drinks':
        return <UtensilsCrossed className="w-4 h-4 text-emerald-600" />;
      case 'Membership':
        return <Crown className="w-4 h-4 text-amber-600" />;
      case 'Page':
        return <Compass className="w-4 h-4 text-slate-600" />;
    }
  };

  const wrapperClass =
    variant === 'floating'
      ? 'fixed top-3.5 left-16 right-3 sm:top-4 sm:left-auto sm:right-4 sm:w-full sm:max-w-sm z-50'
      : 'relative w-full sm:max-w-xs lg:max-w-sm';

  return (
    <div ref={containerRef} className={wrapperClass}>
      <div
        className={`flex items-center gap-2 px-3.5 py-2 rounded-full border backdrop-blur-xl transition shadow-md shadow-sky-950/10 ${
          open
            ? 'bg-white border-indigo-500 ring-2 ring-indigo-500/20'
            : 'bg-white/95 border-[#DCE5F2] hover:border-indigo-300'
        }`}
      >
        <Search className="w-4 h-4 text-indigo-600 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search games, PCs, snacks, pass..."
          aria-label="Search site content"
          className="w-full bg-transparent text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="p-0.5 rounded-full text-slate-400 hover:text-slate-900"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          className={`mt-2 rounded-2xl border border-[#DCE5F2] bg-white/98 backdrop-blur-2xl shadow-2xl shadow-sky-950/15 overflow-hidden ${
            variant === 'floating'
              ? 'fixed inset-x-3 top-[4.25rem] sm:top-auto sm:inset-x-auto sm:mt-2 sm:absolute sm:right-0 sm:w-[420px] z-50'
              : 'absolute inset-x-0 sm:left-auto sm:right-0 sm:w-[420px] z-50'
          }`}
        >
          {!query.trim() && (
            <div className="px-3.5 pt-3 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                <Sparkles className="w-3 h-3 text-amber-500" />
                Quick Search
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SUGGESTIONS.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => {
                      setQuery(term);
                      inputRef.current?.focus();
                    }}
                    className="px-2.5 py-1 rounded-full bg-[#F4F7FC] hover:bg-indigo-50 border border-[#DCE5F2] hover:border-indigo-300 text-[11px] font-medium text-slate-700 hover:text-indigo-700 transition"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {results.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500">
                No matching content found for "<span className="font-semibold text-slate-900">{query}</span>".
              </div>
            ) : (
              results.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setHighlighted(index)}
                  onClick={() => handleSelect(item)}
                  className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-left transition ${
                    highlighted === index ? 'bg-indigo-50/90' : 'hover:bg-slate-50'
                  }`}
                >
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.title}
                      className="w-11 h-11 rounded-lg object-cover border border-[#DCE5F2] shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-[#F4F7FC] border border-[#DCE5F2] flex items-center justify-center shrink-0">
                      {categoryIcon(item.category)}
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                        {item.title}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-100 text-[10px] font-semibold text-indigo-700 shrink-0">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{item.subtitle}</p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.badge && (
                      <span className="hidden sm:inline text-[11px] font-bold text-sky-700">
                        {item.badge}
                      </span>
                    )}
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
