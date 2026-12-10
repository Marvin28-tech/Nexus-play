import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Film,
  Globe,
  Image as ImageIcon,
  Megaphone,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../api/axiosClient';
import { DEFAULT_CMS_CONTENT, useCmsContent } from '../context/CmsContext';
import { ExploreGame, SpotlightGame } from '../data/siteCatalog';
import {
  CmsAnnouncementContent,
  CmsHeroContent,
  CmsSiteInfoContent,
  MediaLibraryResponse,
} from '../types';
import { MediaPickerModal } from './AdminMediaLibrary';

interface AdminCmsManagerProps {
  mediaLibrary: MediaLibraryResponse;
  onRefreshMedia: () => Promise<void> | void;
}

type CmsSubTab = 'announcement' | 'hero' | 'games' | 'site-info';

export const AdminCmsManager: React.FC<AdminCmsManagerProps> = ({
  mediaLibrary,
  onRefreshMedia,
}) => {
  const { cms, overriddenKeys, refreshCms } = useCmsContent();
  const [subTab, setSubTab] = useState<CmsSubTab>('announcement');

  const [ann, setAnn] = useState<CmsAnnouncementContent>(cms.announcement);
  const [hero, setHero] = useState<CmsHeroContent>(cms.hero);
  const [morphCsv, setMorphCsv] = useState(cms.hero.morphWords.join(', '));
  const [spotlightGames, setSpotlightGames] = useState<SpotlightGame[]>(cms.gamesCatalog.spotlightGames);
  const [exploreGames, setExploreGames] = useState<ExploreGame[]>(cms.gamesCatalog.exploreGames);
  const [siteInfo, setSiteInfo] = useState<CmsSiteInfoContent>(cms.siteInfo);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusErr, setStatusErr] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<
    | null
    | { kind: 'spotlight' | 'explore'; index: number; mediaType: 'IMAGE' | 'VIDEO' }
  >(null);

  useEffect(() => {
    setAnn(cms.announcement);
    setHero(cms.hero);
    setMorphCsv(cms.hero.morphWords.join(', '));
    setSpotlightGames(cms.gamesCatalog.spotlightGames);
    setExploreGames(cms.gamesCatalog.exploreGames);
    setSiteInfo(cms.siteInfo);
  }, [cms]);

  const saveBlock = async (
    blockKey: string,
    section: string,
    title: string,
    content: unknown
  ) => {
    setSaving(true);
    setStatusMsg(null);
    setStatusErr(null);
    try {
      await api.put(`/admin/cms/${blockKey}`, {
        section,
        title,
        content,
        published: true,
      });
      refreshCms();
      setStatusMsg(`Published "${title}" live across the site.`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not save CMS block.';
      setStatusErr(msg);
    } finally {
      setSaving(false);
    }
  };

  const resetBlock = async (blockKey: string, title: string) => {
    setSaving(true);
    setStatusMsg(null);
    setStatusErr(null);
    try {
      await api.delete(`/admin/cms/${blockKey}`);
      refreshCms();
      setStatusMsg(`Reset "${title}" back to built-in defaults.`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not reset CMS block.';
      setStatusErr(msg);
    } finally {
      setSaving(false);
    }
  };

  const moveItem = <T,>(list: T[], idx: number, dir: -1 | 1): T[] => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= list.length) return list;
    const copy = [...list];
    const [picked] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, picked);
    return copy;
  };

  const handleSaveHero = (e: React.FormEvent) => {
    e.preventDefault();
    const words = morphCsv
      .split(',')
      .map((w) => w.trim())
      .filter(Boolean);
    saveBlock('intro-hero', 'HERO', 'Intro Hero Section', {
      ...hero,
      morphWords: words.length > 0 ? words : DEFAULT_CMS_CONTENT.hero.morphWords,
    });
  };

  return (
    <div className="space-y-5">
      {/* Header + Section Switcher */}
      <div className="rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              Frontend Content Management System (CMS)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Update site-wide announcements, Intro Hero copy, Spotlight &amp; Explore Games, and Contact/Footer details live without code edits.
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#EEF3FB] border border-[#DCE5F2] text-slate-700">
            {overriddenKeys.length} Custom Block{overriddenKeys.length === 1 ? '' : 's'} Active
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'announcement' as const, label: 'Announcement Bar', key: 'announcement', Icon: Megaphone },
            { id: 'hero' as const, label: 'Intro Hero Copy', key: 'intro-hero', Icon: Sparkles },
            { id: 'games' as const, label: 'Games Catalog', key: 'games-catalog', Icon: ImageIcon },
            { id: 'site-info' as const, label: 'Footer & Contact Info', key: 'site-info', Icon: Globe },
          ].map(({ id, label, key, Icon }) => {
            const active = subTab === id;
            const custom = overriddenKeys.includes(key);
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSubTab(id);
                  setStatusMsg(null);
                  setStatusErr(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  active
                    ? 'bg-indigo-600 border-indigo-500 text-white shadow'
                    : 'bg-[#F4F7FC] border-[#DCE5F2] text-slate-700 hover:bg-[#EEF3FB]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
                {custom && (
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-emerald-500/15 text-emerald-700'
                    }`}
                  >
                    Live
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {statusMsg && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-xs sm:text-sm text-emerald-700">
            {statusMsg}
          </div>
        )}
        {statusErr && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs sm:text-sm text-rose-700">
            {statusErr}
          </div>
        )}
      </div>

      {/* 1. Announcement Bar Editor */}
      {subTab === 'announcement' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveBlock('announcement', 'ANNOUNCEMENT', 'Site Announcement Banner', ann);
          }}
          className="rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">Top Announcement Bar</h3>
              <p className="text-xs text-slate-500">
                Displays a sticky promotional or maintenance notice across every public and player page.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={ann.enabled}
                onChange={(e) => setAnn({ ...ann, enabled: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              Enable Banner
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Badge Label</label>
              <input
                type="text"
                value={ann.badge}
                onChange={(e) => setAnn({ ...ann, badge: e.target.value })}
                placeholder="Arena Update"
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tone</label>
              <select
                value={ann.tone}
                onChange={(e) =>
                  setAnn({ ...ann, tone: e.target.value as 'indigo' | 'emerald' | 'amber' })
                }
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              >
                <option value="indigo">Indigo (Arena Blue)</option>
                <option value="emerald">Emerald (Promo Green)</option>
                <option value="amber">Amber (Notice Gold)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">CTA Text</label>
              <input
                type="text"
                value={ann.ctaLabel}
                onChange={(e) => setAnn({ ...ann, ctaLabel: e.target.value })}
                placeholder="Book Slot"
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">CTA Route</label>
              <input
                type="text"
                value={ann.ctaPath}
                onChange={(e) => setAnn({ ...ann, ctaPath: e.target.value })}
                placeholder="/stations"
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Message</label>
            <input
              type="text"
              value={ann.message}
              onChange={(e) => setAnn({ ...ann, message: e.target.value })}
              required
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold text-white"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Publishing...' : 'Save Announcement'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => resetBlock('announcement', 'Site Announcement Banner')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD7EA] bg-[#F4F7FC] hover:bg-[#EEF3FB] text-xs font-semibold text-slate-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default
            </button>
          </div>
        </form>
      )}

      {/* 2. Intro Hero Section Editor */}
      {subTab === 'hero' && (
        <form
          onSubmit={handleSaveHero}
          className="rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900">Intro Page Hero Section</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Headline Prefix
              </label>
              <input
                type="text"
                value={hero.headingPrefix}
                onChange={(e) => setHero({ ...hero, headingPrefix: e.target.value })}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Animated Morph Words (comma-separated)
              </label>
              <input
                type="text"
                value={morphCsv}
                onChange={(e) => setMorphCsv(e.target.value)}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Custom Top Badge (optional — leave blank for live rig count)
              </label>
              <input
                type="text"
                value={hero.badgeText}
                onChange={(e) => setHero({ ...hero, badgeText: e.target.value })}
                placeholder="e.g. Tournament Week Live!"
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Operating Hours Pill
              </label>
              <input
                type="text"
                value={hero.hoursLabel}
                onChange={(e) => setHero({ ...hero, hoursLabel: e.target.value })}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Hero Subtitle Copy
            </label>
            <textarea
              rows={2}
              value={hero.subtitle}
              onChange={(e) => setHero({ ...hero, subtitle: e.target.value })}
              required
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Primary CTA</label>
              <input
                type="text"
                value={hero.primaryCtaLabel}
                onChange={(e) => setHero({ ...hero, primaryCtaLabel: e.target.value })}
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Secondary CTA</label>
              <input
                type="text"
                value={hero.secondaryCtaLabel}
                onChange={(e) => setHero({ ...hero, secondaryCtaLabel: e.target.value })}
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tertiary CTA</label>
              <input
                type="text"
                value={hero.tertiaryCtaLabel}
                onChange={(e) => setHero({ ...hero, tertiaryCtaLabel: e.target.value })}
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Zones Strip Label</label>
              <input
                type="text"
                value={hero.zoneBannerLabel}
                onChange={(e) => setHero({ ...hero, zoneBannerLabel: e.target.value })}
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold text-white"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Publishing...' : 'Save Hero Copy'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => resetBlock('intro-hero', 'Intro Hero Section')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD7EA] bg-[#F4F7FC] hover:bg-[#EEF3FB] text-xs font-semibold text-slate-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default
            </button>
          </div>
        </form>
      )}

      {/* 3. Games Catalog Editor */}
      {subTab === 'games' && (
        <div className="space-y-5">
          {/* Spotlight Games */}
          <div className="rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Spotlight Games Carousel ({spotlightGames.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Featured showcase slides on Intro &amp; global Search.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSpotlightGames((prev) => [
                    ...prev,
                    {
                      id: `custom-${Date.now()}`,
                      badge: 'New Arena Feature',
                      title: 'New Spotlight Title',
                      genre: 'Action • Multiplayer',
                      platforms: 'PC • PS5 Pro',
                      rating: 4.8,
                      ratingLabel: '4.8 / 5.0',
                      reviewsCount: '1.2k Player Ratings',
                      description: 'Describe why players should try this game at NexusPlay.',
                      image: '/images/games/valorant.jpg',
                      gameplayEmbedUrl: '',
                      reviews: [],
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-bold text-indigo-700"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Spotlight Game
              </button>
            </div>

            <div className="space-y-3">
              {spotlightGames.map((g, idx) => (
                <div
                  key={g.id}
                  className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={g.image}
                        alt={g.title}
                        className="w-16 h-11 rounded-lg object-cover border border-[#CBD7EA] shrink-0"
                      />
                      <div>
                        <div className="text-sm font-bold text-slate-900">{g.title}</div>
                        <button
                          type="button"
                          onClick={() =>
                            setPickerTarget({ kind: 'spotlight', index: idx, mediaType: 'IMAGE' })
                          }
                          className="text-[11px] font-semibold text-indigo-600 hover:underline"
                        >
                          Change Cover from Media Library
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => setSpotlightGames((p) => moveItem(p, idx, -1))}
                        aria-label="Move up"
                        className="p-1.5 rounded-lg bg-white border border-[#CBD7EA] disabled:opacity-40 text-slate-700"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === spotlightGames.length - 1}
                        onClick={() => setSpotlightGames((p) => moveItem(p, idx, 1))}
                        aria-label="Move down"
                        className="p-1.5 rounded-lg bg-white border border-[#CBD7EA] disabled:opacity-40 text-slate-700"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {spotlightGames.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSpotlightGames((p) => p.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove game"
                          className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-600 hover:text-white"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                    <input
                      value={g.title}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSpotlightGames((p) => p.map((x, i) => (i === idx ? { ...x, title: v } : x)));
                      }}
                      placeholder="Game Title"
                      className="rounded-lg border border-[#CBD7EA] bg-white px-2.5 py-1.5 text-slate-900"
                    />
                    <input
                      value={g.badge}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSpotlightGames((p) => p.map((x, i) => (i === idx ? { ...x, badge: v } : x)));
                      }}
                      placeholder="Badge"
                      className="rounded-lg border border-[#CBD7EA] bg-white px-2.5 py-1.5 text-slate-900"
                    />
                    <input
                      value={g.genre}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSpotlightGames((p) => p.map((x, i) => (i === idx ? { ...x, genre: v } : x)));
                      }}
                      placeholder="Genre"
                      className="rounded-lg border border-[#CBD7EA] bg-white px-2.5 py-1.5 text-slate-900"
                    />
                    <input
                      value={g.platforms}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSpotlightGames((p) =>
                          p.map((x, i) => (i === idx ? { ...x, platforms: v } : x))
                        );
                      }}
                      placeholder="Platforms (PC • PS5)"
                      className="rounded-lg border border-[#CBD7EA] bg-white px-2.5 py-1.5 text-slate-900"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={g.description}
                    onChange={(e) => {
                      const v = e.target.value;
                      setSpotlightGames((p) =>
                        p.map((x, i) => (i === idx ? { ...x, description: v } : x))
                      );
                    }}
                    className="w-full rounded-lg border border-[#CBD7EA] bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Hover Gameplay Video (YouTube URL, .mp4/.webm link, or manual video upload)
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={g.gameplayEmbedUrl ?? ''}
                        onChange={(e) => {
                          const v = e.target.value;
                          setSpotlightGames((p) =>
                            p.map((x, i) => (i === idx ? { ...x, gameplayEmbedUrl: v } : x))
                          );
                        }}
                        placeholder="https://youtube.com/watch?v=... or /api/media/files/...mp4"
                        className="flex-1 min-w-[200px] rounded-lg border border-[#CBD7EA] bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPickerTarget({ kind: 'spotlight', index: idx, mediaType: 'VIDEO' })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[11px] font-semibold text-indigo-700 shrink-0"
                      >
                        <Film className="w-3.5 h-3.5" />
                        Upload / Pick Video
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Explore More Games */}
          <div className="rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Explore More Library ({exploreGames.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Pre-installed titles shown in Explore More grid &amp; Search.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setExploreGames((prev) => [
                    ...prev,
                    {
                      title: `New Arena Game ${prev.length + 1}`,
                      genre: 'Competitive • Esports',
                      platforms: 'PC',
                      rating: 4.8,
                      ratingLabel: '4.8',
                      description: 'Available on high-refresh 240Hz RTX rigs.',
                      reviewSnippet: '“Arena favorite.” — 9.2/10',
                      image: '/images/games/cs2.jpg',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-700"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Explore Game
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {exploreGames.map((g, idx) => (
                <div
                  key={`${g.title}-${idx}`}
                  className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={g.image}
                        alt={g.title}
                        className="w-12 h-9 rounded-lg object-cover border border-[#CBD7EA] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{g.title}</div>
                        <button
                          type="button"
                          onClick={() =>
                            setPickerTarget({ kind: 'explore', index: idx, mediaType: 'IMAGE' })
                          }
                          className="text-[11px] font-semibold text-indigo-600 hover:underline"
                        >
                          Change Image
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => setExploreGames((p) => moveItem(p, idx, -1))}
                        className="p-1 rounded bg-white border border-[#CBD7EA] disabled:opacity-40"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === exploreGames.length - 1}
                        onClick={() => setExploreGames((p) => moveItem(p, idx, 1))}
                        className="p-1 rounded bg-white border border-[#CBD7EA] disabled:opacity-40"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      {exploreGames.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setExploreGames((p) => p.filter((_, i) => i !== idx))}
                          className="p-1 rounded bg-rose-50 border border-rose-200 text-rose-700"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <input
                      value={g.title}
                      onChange={(e) => {
                        const v = e.target.value;
                        setExploreGames((p) => p.map((x, i) => (i === idx ? { ...x, title: v } : x)));
                      }}
                      placeholder="Title"
                      className="rounded-lg border border-[#CBD7EA] bg-white px-2 py-1 text-slate-900"
                    />
                    <input
                      value={g.platforms}
                      onChange={(e) => {
                        const v = e.target.value;
                        setExploreGames((p) =>
                          p.map((x, i) => (i === idx ? { ...x, platforms: v } : x))
                        );
                      }}
                      placeholder="Platforms"
                      className="rounded-lg border border-[#CBD7EA] bg-white px-2 py-1 text-slate-900"
                    />
                  </div>
                  <input
                    value={g.genre}
                    onChange={(e) => {
                      const v = e.target.value;
                      setExploreGames((p) => p.map((x, i) => (i === idx ? { ...x, genre: v } : x)));
                    }}
                    placeholder="Genre"
                    className="w-full rounded-lg border border-[#CBD7EA] bg-white px-2 py-1 text-xs text-slate-900"
                  />
                  <div className="flex gap-1.5 items-center">
                    <input
                      type="text"
                      value={g.gameplayEmbedUrl ?? ''}
                      onChange={(e) => {
                        const v = e.target.value;
                        setExploreGames((p) =>
                          p.map((x, i) => (i === idx ? { ...x, gameplayEmbedUrl: v } : x))
                        );
                      }}
                      placeholder="Hover video link (YouTube, .mp4, or upload)"
                      className="flex-1 min-w-0 rounded-lg border border-[#CBD7EA] bg-white px-2 py-1 text-[11px] text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPickerTarget({ kind: 'explore', index: idx, mediaType: 'VIDEO' })
                      }
                      title="Upload or pick manual video"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[11px] font-semibold text-indigo-700 shrink-0"
                    >
                      <Film className="w-3 h-3" />
                      Video
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#DCE5F2]">
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  saveBlock('games-catalog', 'GAMES', 'Games Catalog', {
                    spotlightGames,
                    exploreGames,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold text-white"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Publishing...' : 'Save Games Catalog'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => resetBlock('games-catalog', 'Games Catalog')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD7EA] bg-[#F4F7FC] hover:bg-[#EEF3FB] text-xs font-semibold text-slate-700"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Site Contact & Footer Editor */}
      {subTab === 'site-info' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveBlock('site-info', 'FOOTER_CONTACT', 'Footer & Contact Info', siteInfo);
          }}
          className="rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900">Footer &amp; Contact Information</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Brand Tagline (Footer)
              </label>
              <input
                type="text"
                value={siteInfo.brandTagline}
                onChange={(e) => setSiteInfo({ ...siteInfo, brandTagline: e.target.value })}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Footer Zones Subtitle
              </label>
              <input
                type="text"
                value={siteInfo.footerZonesLabel}
                onChange={(e) => setSiteInfo({ ...siteInfo, footerZonesLabel: e.target.value })}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Support Email
              </label>
              <input
                type="email"
                value={siteInfo.email}
                onChange={(e) => setSiteInfo({ ...siteInfo, email: e.target.value })}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Arena Desk Phone
              </label>
              <input
                type="text"
                value={siteInfo.phone}
                onChange={(e) => setSiteInfo({ ...siteInfo, phone: e.target.value })}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Lounge Address
              </label>
              <input
                type="text"
                value={siteInfo.address}
                onChange={(e) => setSiteInfo({ ...siteInfo, address: e.target.value })}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Support SLA / Hint
              </label>
              <input
                type="text"
                value={siteInfo.supportHint}
                onChange={(e) => setSiteInfo({ ...siteInfo, supportHint: e.target.value })}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold text-white"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Publishing...' : 'Save Contact & Footer'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => resetBlock('site-info', 'Footer & Contact Info')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD7EA] bg-[#F4F7FC] hover:bg-[#EEF3FB] text-xs font-semibold text-slate-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default
            </button>
          </div>
        </form>
      )}

      <MediaPickerModal
        open={Boolean(pickerTarget)}
        title={
          pickerTarget?.mediaType === 'VIDEO'
            ? 'Upload or Pick Gameplay Video'
            : 'Choose Game Cover from Media Library'
        }
        defaultCategory={pickerTarget?.mediaType === 'VIDEO' ? 'VIDEO' : 'GAME'}
        mediaTypeFilter={pickerTarget?.mediaType ?? 'IMAGE'}
        library={mediaLibrary}
        onSelect={(url) => {
          if (!pickerTarget) return;
          const field = pickerTarget.mediaType === 'VIDEO' ? 'gameplayEmbedUrl' : 'image';
          if (pickerTarget.kind === 'spotlight') {
            setSpotlightGames((p) =>
              p.map((g, i) => (i === pickerTarget.index ? { ...g, [field]: url } : g))
            );
          } else {
            setExploreGames((p) =>
              p.map((g, i) => (i === pickerTarget.index ? { ...g, [field]: url } : g))
            );
          }
        }}
        onClose={() => setPickerTarget(null)}
        onRefresh={onRefreshMedia}
      />
    </div>
  );
};
