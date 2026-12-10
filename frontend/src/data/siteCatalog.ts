export interface GameReview {
  author: string;
  score: string;
  quote: string;
}

export interface SpotlightGame {
  id: string;
  badge: string;
  title: string;
  genre: string;
  platforms: string;
  rating: number;
  ratingLabel: string;
  reviewsCount: string;
  description: string;
  image: string;
  gameplayEmbedUrl: string;
  reviews: GameReview[];
}

export interface ExploreGame {
  title: string;
  genre: string;
  platforms: string;
  rating: number;
  ratingLabel: string;
  description: string;
  reviewSnippet: string;
  image: string;
  gameplayEmbedUrl?: string;
}

export interface PassOffer {
  name: string;
  tag: string;
  price: string;
  hours: string;
  discount: string;
  image: string;
  accentBorder: string;
  tagClass: string;
  ctaLabel: string;
}

export interface SnackAddonAd {
  name: string;
  category: 'Snack Add-on' | 'Beverage Add-on';
  price: string;
  description: string;
  image: string;
  isDrink?: boolean;
}

export interface SitePageLink {
  title: string;
  subtitle: string;
  path: string;
  keywords: string;
  requiresAuth?: boolean;
  adminOnly?: boolean;
}

export const SPOTLIGHT_GAMES: SpotlightGame[] = [
  {
    id: 'gta-6',
    badge: 'Spotlight #1 • Most Anticipated',
    title: 'Grand Theft Auto VI',
    genre: 'Open World • Action Crime',
    platforms: 'PS5 Pro • PC (Arena Ready)',
    rating: 4.9,
    ratingLabel: '4.9 / 5.0',
    reviewsCount: '18.4k Player Ratings',
    description:
      'Return to the sun-drenched, neon-lit streets of Leonida and Vice City in Rockstar’s biggest open-world leap yet. Pull off high-stakes dual-protagonist heists across vibrant cities, swamps, and coastlines rendered in crisp 4K 120Hz on our lounge booths.',
    image: '/images/games/gta-6.jpg',
    gameplayEmbedUrl: 'https://www.youtube.com/embed/QdBZY2fkU-0?autoplay=1&mute=1&rel=0&playsinline=1',
    reviews: [
      {
        author: 'IGN Preview',
        score: '10 / 10',
        quote: 'An astonishing leap in open-world density, ray-traced lighting, and cinematic storytelling.',
      },
      {
        author: 'Aarav K. • Diamond Member',
        score: '5.0 ★',
        quote: 'Vice City in 4K HDR on the PS5 Pro booth feels surreal — worth booking a 3-hour squad slot.',
      },
    ],
  },
  {
    id: 'marvels-wolverine',
    badge: 'Spotlight #2 • Console Showcase',
    title: "Marvel's Wolverine",
    genre: 'Action Adventure • Superhero',
    platforms: 'PS5 • 4K HDR Lounge',
    rating: 4.8,
    ratingLabel: '4.8 / 5.0',
    reviewsCount: '11.2k Player Ratings',
    description:
      'Crafted by Insomniac Games, unleash Logan’s berserker fury in a brutal, story-driven thriller built from the ground up for PS5. Tear through destructible battlegrounds with razor-sharp adamantium combat and custom DualSense haptic triggers.',
    image: '/images/games/wolverine.jpg',
    gameplayEmbedUrl: 'https://www.youtube.com/embed/Zcj9AzHv_l8?autoplay=1&mute=1&rel=0&playsinline=1',
    reviews: [
      {
        author: 'GameSpot Editorial',
        score: '9.5 / 10',
        quote: 'Insomniac’s fluid combat mastery meets Logan’s raw ferocity in one of PS5’s boldest exclusives.',
      },
      {
        author: 'Rohan M. • VIP Regular',
        score: '4.9 ★',
        quote: 'Heavy, visceral combat and surround-sound booth audio make every slash hit hard.',
      },
    ],
  },
  {
    id: 'phantom-blade-zero',
    badge: 'Spotlight #3 • Kung-Fu Punk',
    title: 'Phantom Blade Zero',
    genre: 'Action RPG • Martial Arts',
    platforms: 'PS5 • RTX 4080 PC',
    rating: 4.9,
    ratingLabel: '4.9 / 5.0',
    reviewsCount: '9.6k Player Ratings',
    description:
      'Step into a dark wuxia-dieselpunk world as elite assassin Soul with 66 days to uncover a ruthless conspiracy. Chain lightning-fast parries, dual-blade combos, and acrobatic wall-runs at locked high frame rates on NexusPlay’s 240Hz OLED monitors.',
    image: '/images/games/phantom-blade-zero.jpg',
    gameplayEmbedUrl: 'https://www.youtube.com/embed/byaeiTQ804E?autoplay=1&mute=1&rel=0&playsinline=1',
    reviews: [
      {
        author: 'PC Gamer Hands-On',
        score: '9.6 / 10',
        quote: 'Blisteringly fast swordplay that fuses classic kung-fu choreography with modern parrying.',
      },
      {
        author: 'Vikram S. • Esports Tier',
        score: '5.0 ★',
        quote: 'Zero input delay on the RTX 4080 rigs makes boss deflects feel surgical and endlessly replayable.',
      },
    ],
  },
];

export const EXPLORE_GAMES: ExploreGame[] = [
  {
    title: 'Counter-Strike 2',
    genre: 'Tactical FPS • Competitive',
    platforms: 'PC',
    rating: 4.8,
    ratingLabel: '4.8',
    description:
      'Valve’s Source 2 tactical shooter with dynamic volumetric smokes, sub-tick precision, and 240Hz tournament-grade gunplay.',
    reviewSnippet: '“Crisp sub-tick hit registration built for 5v5 LAN clutches.” — 9.3/10',
    image: '/images/games/cs2.jpg',
    gameplayEmbedUrl: 'https://www.youtube.com/embed/nSE38xjMLqE?autoplay=1&mute=1&rel=0&playsinline=1',
  },
  {
    title: 'Dota 2',
    genre: 'MOBA • Strategy Arena',
    platforms: 'PC',
    rating: 4.9,
    ratingLabel: '4.9',
    description:
      'Command over 120 unique heroes in high-stakes 5v5 strategic battles where every teamfight, draft, and Roshan contest decides glory.',
    reviewSnippet: '“The deepest competitive MOBA ever crafted — unmatched 5-stack thrills.” — 9.6/10',
    image: '/images/games/dota-2.jpg',
    gameplayEmbedUrl: 'https://www.youtube.com/embed/-cSFPIwMEq4?autoplay=1&mute=1&rel=0&playsinline=1',
  },
  {
    title: 'PUBG: Battlegrounds',
    genre: 'Battle Royale • Tactical Survival',
    platforms: 'PC',
    rating: 4.7,
    ratingLabel: '4.7',
    description:
      'Drop onto massive tactical battlegrounds, loot realistic weaponry, and outlast 99 rivals until the final circle closes.',
    reviewSnippet: '“Heart-pounding final zones and razor-sharp long-range ballistics.” — 9.0/10',
    image: '/images/games/pubg.jpg',
    gameplayEmbedUrl: 'https://www.youtube.com/embed/AE2EaNTYGIk?autoplay=1&mute=1&rel=0&playsinline=1',
  },
  {
    title: 'Valorant',
    genre: 'Tactical Hero FPS • Esports',
    platforms: 'PC',
    rating: 4.8,
    ratingLabel: '4.8',
    description:
      'Blend precise tactical gunplay with signature agent abilities on low-latency RTX 4080 rigs tuned for competitive ranked climbs.',
    reviewSnippet: '“Tight site executes, snappy gunplay, and zero input lag at 240 FPS.” — 9.4/10',
    image: '/images/games/valorant.jpg',
    gameplayEmbedUrl: 'https://www.youtube.com/embed/IhhjcB2ZjIM?autoplay=1&mute=1&rel=0&playsinline=1',
  },
  {
    title: 'God of War Ragnarök',
    genre: 'Action Adventure • RPG',
    platforms: 'PS5 • PC',
    rating: 4.9,
    ratingLabel: '4.9',
    description: 'Journey through the Nine Realms with Kratos and Atreus in sweeping mythic boss battles.',
    reviewSnippet: '“Monumental combat and unforgettable set-pieces.” — 9.5/10',
    image: '/images/games/god-of-war.jpg',
    gameplayEmbedUrl: 'https://www.youtube.com/embed/ebF_DC7PhPo?autoplay=1&mute=1&rel=0&playsinline=1',
  },
  {
    title: 'Call of Duty: Modern Warfare',
    genre: 'Tactical FPS • Multiplayer',
    platforms: 'PC • PS5',
    rating: 4.7,
    ratingLabel: '4.7',
    description: 'Squad up for low-ping competitive gunfights at 240Hz across tournament-ready arenas.',
    reviewSnippet: '“Crisp gunplay built for 5v5 LAN nights.” — 9.0/10',
    image: '/images/games/cod-mw.jpg',
    gameplayEmbedUrl: 'https://www.youtube.com/embed/ffj69-a6r2k?autoplay=1&mute=1&rel=0&playsinline=1',
  },
  {
    title: "Marvel's Spider-Man",
    genre: 'Open World • Action',
    platforms: 'PS5 • PC',
    rating: 4.8,
    ratingLabel: '4.8',
    description: 'Web-swing across ray-traced New York skylines with acrobatic gadgets and smooth combos.',
    reviewSnippet: '“Pure joy from the very first web-zip.” — 9.4/10',
    image: '/images/games/spider-man.jpg',
    gameplayEmbedUrl: 'https://www.youtube.com/embed/LetoCFtmveo?autoplay=1&mute=1&rel=0&playsinline=1',
  },
  {
    title: "Assassin's Creed Shadows",
    genre: 'Stealth • Action RPG',
    platforms: 'PC • PS5',
    rating: 4.6,
    ratingLabel: '4.6',
    description: 'Master shinobi stealth and samurai duels across dynamic seasonal landscapes in feudal Japan.',
    reviewSnippet: '“Lush lighting and rewarding dual-style infiltration.” — 8.9/10',
    image: '/images/games/ac-shadows.jpg',
    gameplayEmbedUrl: 'https://www.youtube.com/embed/kH9faLXla_M?autoplay=1&mute=1&rel=0&playsinline=1',
  },
];

export const PASS_OFFERS: PassOffer[] = [
  {
    name: 'Silver Pass',
    tag: 'Starter Offer',
    price: '₹499',
    hours: '3 Free Play Hours',
    discount: '10% Off All Extra Bookings',
    image: '/images/passes/silver-char.jpg',
    accentBorder: 'border-slate-300 hover:border-slate-400',
    tagClass: 'bg-slate-100 border-slate-300 text-slate-700',
    ctaLabel: 'Get Silver Pass',
  },
  {
    name: 'Gold Pass',
    tag: 'Most Popular',
    price: '₹999',
    hours: '8 Free Play Hours',
    discount: '20% Off All Extra Bookings',
    image: '/images/passes/gold-char.jpg',
    accentBorder: 'border-amber-300 hover:border-amber-400',
    tagClass: 'bg-amber-50 border-amber-300 text-amber-700',
    ctaLabel: 'Upgrade to Gold',
  },
  {
    name: 'Diamond Pass',
    tag: 'Premiership • Best Value',
    price: '₹1,999',
    hours: '18 Free Play Hours',
    discount: '30% Off All Extra Bookings',
    image: '/images/passes/diamond-char.jpg',
    accentBorder: 'border-sky-300 hover:border-sky-500',
    tagClass: 'bg-sky-50 border-sky-300 text-sky-700',
    ctaLabel: 'Buy Premiership',
  },
];

export const SNACK_ADDON_ADS: SnackAddonAd[] = [
  {
    name: 'French Fries',
    category: 'Snack Add-on',
    price: '₹60',
    description: 'Crispy golden salted fries served hot in a gamer basket.',
    image: '/images/snacks/french-fries.jpg',
  },
  {
    name: 'Momos',
    category: 'Snack Add-on',
    price: '₹80',
    description: 'Freshly steamed and pan-seared dumplings served with spicy red chutney.',
    image: '/images/snacks/momos.jpg',
  },
  {
    name: 'Chicken Burger',
    category: 'Snack Add-on',
    price: '₹100',
    description: 'Crispy fried chicken fillet, melted cheddar & house sauce in a toasted brioche bun.',
    image: '/images/snacks/chicken-burger.jpg',
  },
  {
    name: 'Coke',
    category: 'Beverage Add-on',
    price: '₹60',
    description: 'Ice-cold chilled fizzy cola served over ice with fresh lime.',
    image: '/images/snacks/coke.jpg',
    isDrink: true,
  },
];

export const SITE_PAGES: SitePageLink[] = [
  {
    title: 'Home & Spotlight Games',
    subtitle: 'Featured trailers, PC & PS5 library, passes, and café add-ons',
    path: '/',
    keywords: 'home intro spotlight games trailer reviews explore',
  },
  {
    title: 'Arena Stations (PC • PS5 • VR)',
    subtitle: 'Browse rigs, check live availability & book booth slots',
    path: '/stations',
    keywords: 'stations rigs pc ps5 vr booth book slot availability',
  },
  {
    title: 'Snacks & Beverages Café',
    subtitle: 'Order French Fries, Momos, Chicken Burger, Coke with UPI or Wallet',
    path: '/snacks',
    keywords: 'snacks drinks beverages food cafe fries momos burger coke upi',
  },
  {
    title: 'NexusPass Memberships & Premiership',
    subtitle: 'Silver, Gold & Diamond passes with free play hours and 10–30% off',
    path: '/memberships',
    keywords: 'nexuspass membership premiere premiership silver gold diamond offer discount',
  },
  {
    title: 'My Bookings & Show Details',
    subtitle: 'Active / Completed slot status, QR entry pass, extend +30m/+60m',
    path: '/bookings',
    keywords: 'my bookings active completed status qr pass extend cancel',
    requiresAuth: true,
  },
  {
    title: 'NexusWallet & UPI Top-Up',
    subtitle: 'View wallet balance, transaction history & add funds via UPI',
    path: '/wallet',
    keywords: 'wallet balance upi topup money refund transactions',
    requiresAuth: true,
  },
  {
    title: 'Contact & Arena Support',
    subtitle: 'Chennai arena hours, directions, email & phone support',
    path: '/contact',
    keywords: 'contact support location phone email help chennai hours',
  },
  {
    title: 'Admin Console',
    subtitle: 'Manage stations, bookings, café orders & revenue reports',
    path: '/admin',
    keywords: 'admin dashboard console manage reports',
    requiresAuth: true,
    adminOnly: true,
  },
];

export interface SiteMediaSlotDefinition {
  slotKey: string;
  label: string;
  group: 'Intro Hero' | 'Spotlight Games' | 'Explore Games' | 'Offer Banners' | 'NexusPass Cards';
  defaultUrl: string;
}

export const SITE_MEDIA_SLOTS: SiteMediaSlotDefinition[] = [
  {
    slotKey: 'intro-hero',
    label: 'Intro Hero Banner (Step Into NexusPlay)',
    group: 'Intro Hero',
    defaultUrl: '/images/hero-cyber-arena.jpg',
  },
  ...SPOTLIGHT_GAMES.map((g) => ({
    slotKey: `spotlight:${g.id}`,
    label: `Spotlight — ${g.title}`,
    group: 'Spotlight Games' as const,
    defaultUrl: g.image,
  })),
  ...EXPLORE_GAMES.map((g) => ({
    slotKey: `explore:${g.title}`,
    label: `Explore Game — ${g.title}`,
    group: 'Explore Games' as const,
    defaultUrl: g.image,
  })),
  {
    slotKey: 'offer:extended-play',
    label: 'Stations Carousel — Extended Play Banner',
    group: 'Offer Banners',
    defaultUrl: '/images/ads/extended-play-game.jpg',
  },
  {
    slotKey: 'offer:come-and-play',
    label: 'Stations Carousel — Come & Play Banner',
    group: 'Offer Banners',
    defaultUrl: '/images/ads/come-and-play-game.jpg',
  },
  {
    slotKey: 'offer:combo-rush',
    label: 'Snacks Carousel — Combo Rush Banner',
    group: 'Offer Banners',
    defaultUrl: '/images/snacks/chicken-burger.jpg',
  },
  {
    slotKey: 'offer:seat-delivery',
    label: 'Snacks Carousel — Seat Delivery Banner',
    group: 'Offer Banners',
    defaultUrl: '/images/snacks/momos.jpg',
  },
  ...PASS_OFFERS.map((p) => ({
    slotKey: `pass:${p.name}`,
    label: `Intro Pass Card — ${p.name}`,
    group: 'NexusPass Cards' as const,
    defaultUrl: p.image,
  })),
];
