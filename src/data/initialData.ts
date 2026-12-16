import {
  ChatThread,
  HelpRequest,
  LiveStatusItem,
  MediaGalleryItem,
  NotificationItem,
  SavedVaultItem,
  StoryItem,
  StreetPost,
  UserProfile,
} from '../types';

import { computeDistanceKm } from '../utils/deviceMedia';
import type { NearbyPerson } from '../types';

export const STREETS_DIRECTORY = [
  { name: 'Agric, Ikorodu, Lagos', country: 'Nigeria', activeHelpers: 18, lat: 6.6254, lng: 3.4956 },
  { name: 'Mile 12, Lagos', country: 'Nigeria', activeHelpers: 14, lat: 6.6056, lng: 3.3958 },
  { name: 'Peckham, London', country: 'United Kingdom', activeHelpers: 12, lat: 51.4742, lng: -0.0691 },
  { name: 'Harlem, New York', country: 'United States', activeHelpers: 16, lat: 40.8116, lng: -73.9465 },
  { name: 'Andheri West, Mumbai', country: 'India', activeHelpers: 19, lat: 19.1197, lng: 72.8464 },
  { name: 'Vila Mariana, São Paulo', country: 'Brazil', activeHelpers: 11, lat: -23.5892, lng: -46.6347 },
  { name: 'Belleville, Paris', country: 'France', activeHelpers: 9, lat: 48.8722, lng: 2.3849 },
  { name: 'Deira, Dubai', country: 'UAE', activeHelpers: 15, lat: 25.2712, lng: 55.3294 },
  { name: 'Osu, Accra', country: 'Ghana', activeHelpers: 13, lat: 5.556, lng: -0.1816 },
];

export function findClosestStreetByCoords(lat: number, lng: number): {
  name: string;
  country: string;
  distanceKm: number;
} {
  let best = STREETS_DIRECTORY[0];
  let bestDist = computeDistanceKm(lat, lng, best.lat, best.lng);
  for (const st of STREETS_DIRECTORY) {
    const d = computeDistanceKm(lat, lng, st.lat, st.lng);
    if (d < bestDist) {
      bestDist = d;
      best = st;
    }
  }
  return { name: best.name, country: best.country, distanceKm: bestDist };
}

export function getNearbyPeopleForStreet(
  _streetName: string,
  _userCoords?: { lat: number; lng: number } | null
): NearbyPerson[] {
  // Only genuine verified users synced from Firestore or user-saved contacts are shown.
  return [];
}

export const INITIAL_USER_PROFILE: UserProfile = {
  name: 'GEOFRED User',
  location: 'Detecting your real location...',
  bio: 'Verified neighbor on GEOFRED. Sharing real updates from my street.',
  avatarUrl: '',
  trustScore: 100,
  peopleHelped: 0,
  liveUpdates: 0,
  moneyEarned: 0,
  language: 'English',
  dataSaver: false,
  darkMode: false,
  notificationsEnabled: true,
};

export const INITIAL_LIVE_STATUSES: LiveStatusItem[] = [
  {
    category: 'light',
    label: 'LIGHT',
    emoji: '⚡',
    statusText: 'No report yet — Tap to update',
    isPositive: true,
    updatedAgo: 'Today',
    updatedBy: 'Be first to report',
    options: [
      { label: 'Light ON', statusText: 'Light ON right now', isPositive: true },
      { label: 'Light OFF', statusText: 'Light OFF — Power Outage', isPositive: false },
    ],
  },
  {
    category: 'fuel',
    label: 'FUEL',
    emoji: '⛽',
    statusText: 'No report yet — Tap to update',
    isPositive: true,
    updatedAgo: 'Today',
    updatedBy: 'Be first to report',
    options: [
      {
        label: 'Fuel Available',
        statusText: 'Fuel Available, No Queue',
        isPositive: true,
      },
      {
        label: 'No Fuel / Queue',
        statusText: 'Long Queue / No Fuel',
        isPositive: false,
      },
    ],
  },
  {
    category: 'market',
    label: 'MARKET PRICE',
    emoji: '🍚',
    statusText: 'No price posted yet — Tap to update',
    isPositive: true,
    updatedAgo: 'Today',
    updatedBy: 'Be first to report',
    options: [
      {
        label: 'Price Good',
        statusText: 'Rice 5kg = ₦7,500 at local market',
        isPositive: true,
      },
      {
        label: 'Price High',
        statusText: 'Food prices up today',
        isPositive: false,
      },
    ],
  },
  {
    category: 'traffic',
    label: 'TRAFFIC',
    emoji: '🚦',
    statusText: 'No report yet — Tap to update',
    isPositive: true,
    updatedAgo: 'Today',
    updatedBy: 'Be first to report',
    options: [
      {
        label: 'Road Clear',
        statusText: 'Traffic Clear on main road',
        isPositive: true,
      },
      {
        label: 'Traffic Heavy',
        statusText: 'Traffic Heavy — Use Inner Road',
        isPositive: false,
      },
    ],
  },
];

export function getStreetLivePreset(streetName: string): LiveStatusItem[] {
  const short = streetName.split(',')[0];
  return INITIAL_LIVE_STATUSES.map((item) => ({
    ...item,
    statusText: `No ${item.label.toLowerCase()} report in ${short} yet`,
    updatedBy: 'Tap to report first',
    updatedAgo: 'Today',
  }));
}

export const INITIAL_STORIES: StoryItem[] = [];

export const INITIAL_POSTS: StreetPost[] = [];

export const INITIAL_HELP_REQUESTS: HelpRequest[] = [];

export const INITIAL_CHATS: ChatThread[] = [];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n-welcome',
    title: 'Welcome to GEOFRED 🌍',
    detail: 'Sign in with Google to sync your verified profile, real location, and Trust Score.',
    timeAgo: 'Now',
    unread: true,
    targetTab: 'profile',
  },
];

export const INITIAL_GALLERY: MediaGalleryItem[] = [];

export const INITIAL_SAVED_VAULT: SavedVaultItem[] = [];
