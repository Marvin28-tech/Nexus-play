import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/axiosClient';
import {
  EXPLORE_GAMES,
  ExploreGame,
  SPOTLIGHT_GAMES,
  SpotlightGame,
} from '../data/siteCatalog';
import {
  CmsAnnouncementContent,
  CmsHeroContent,
  CmsSiteInfoContent,
} from '../types';
import { useArenaEvents } from '../hooks/useArenaEvents';

export interface CmsGamesCatalogContent {
  spotlightGames: SpotlightGame[];
  exploreGames: ExploreGame[];
}

export interface CmsBundle {
  announcement: CmsAnnouncementContent;
  hero: CmsHeroContent;
  gamesCatalog: CmsGamesCatalogContent;
  siteInfo: CmsSiteInfoContent;
}

export const DEFAULT_CMS_CONTENT: CmsBundle = {
  announcement: {
    enabled: false,
    badge: 'Arena Update',
    message: 'Weekend Squad Night: Book a 2h or 3h session and unlock combo café savings!',
    ctaLabel: 'Book Slot',
    ctaPath: '/stations',
    tone: 'indigo',
  },
  hero: {
    badgeText: '',
    hoursLabel: '10:00 AM – 11:30 PM',
    headingPrefix: 'Step Into',
    morphWords: ['NexusPlay', '240Hz PCs', '4K PS5 Pro', 'VR Worlds', 'Pro Esports'],
    subtitle:
      'Lock in 240Hz RTX 4080 PCs, 4K 120Hz PS5 Pro lounges, and room-scale VR pods from ₹80/30m — instant QR check-in and live café delivery to your seat.',
    primaryCtaLabel: 'Book Now',
    secondaryCtaLabel: 'Spotlight Games',
    tertiaryCtaLabel: 'NexusPass',
    zoneBannerLabel: 'Live Arena Zones • Zero Double-Booking',
  },
  gamesCatalog: {
    spotlightGames: SPOTLIGHT_GAMES,
    exploreGames: EXPLORE_GAMES,
  },
  siteInfo: {
    brandTagline: 'NexusPlay Esports Lounge',
    footerZonesLabel: 'PC • PS5 • VR Arena',
    email: 'nexusplay@gmail.com',
    phone: '+91 98452 73910',
    hours: '10:00 AM – 11:30 PM',
    address: 'NexusPlay Esports Hub, Chennai',
    supportHint: 'Replies within 2 hours',
  },
};

interface CmsContextValue {
  cms: CmsBundle;
  overriddenKeys: string[];
  refreshCms: () => void;
}

const CmsContext = createContext<CmsContextValue>({
  cms: DEFAULT_CMS_CONTENT,
  overriddenKeys: [],
  refreshCms: () => {},
});

function mergeBundle(raw: Record<string, Record<string, unknown>> | null | undefined): CmsBundle {
  if (!raw) return DEFAULT_CMS_CONTENT;

  const annRaw = raw.announcement as Partial<CmsAnnouncementContent> | undefined;
  const heroRaw = raw['intro-hero'] as Partial<CmsHeroContent> | undefined;
  const gamesRaw = raw['games-catalog'] as Partial<CmsGamesCatalogContent> | undefined;
  const siteRaw = raw['site-info'] as Partial<CmsSiteInfoContent> | undefined;

  return {
    announcement: {
      ...DEFAULT_CMS_CONTENT.announcement,
      ...(annRaw ?? {}),
    },
    hero: {
      ...DEFAULT_CMS_CONTENT.hero,
      ...(heroRaw ?? {}),
      morphWords:
        Array.isArray(heroRaw?.morphWords) && heroRaw.morphWords.length > 0
          ? heroRaw.morphWords.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
          : DEFAULT_CMS_CONTENT.hero.morphWords,
    },
    gamesCatalog: {
      spotlightGames:
        Array.isArray(gamesRaw?.spotlightGames) && gamesRaw.spotlightGames.length > 0
          ? gamesRaw.spotlightGames
          : DEFAULT_CMS_CONTENT.gamesCatalog.spotlightGames,
      exploreGames:
        Array.isArray(gamesRaw?.exploreGames) && gamesRaw.exploreGames.length > 0
          ? gamesRaw.exploreGames
          : DEFAULT_CMS_CONTENT.gamesCatalog.exploreGames,
    },
    siteInfo: {
      ...DEFAULT_CMS_CONTENT.siteInfo,
      ...(siteRaw ?? {}),
    },
  };
}

export const CmsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [rawMap, setRawMap] = useState<Record<string, Record<string, unknown>>>({});

  const refreshCms = useCallback(() => {
    api
      .get<Record<string, Record<string, unknown>>>('/cms/content')
      .then((res) => setRawMap(res.data ?? {}))
      .catch(() => {
        // Fallback to built-in defaults gracefully
      });
  }, []);

  useEffect(() => {
    refreshCms();
  }, [refreshCms]);

  useArenaEvents(() => {
    refreshCms();
  });

  const cms = useMemo(() => mergeBundle(rawMap), [rawMap]);
  const overriddenKeys = useMemo(() => Object.keys(rawMap), [rawMap]);

  return (
    <CmsContext.Provider
      value={{
        cms,
        overriddenKeys,
        refreshCms,
      }}
    >
      {children}
    </CmsContext.Provider>
  );
};

export function useCmsContent() {
  return useContext(CmsContext);
}
