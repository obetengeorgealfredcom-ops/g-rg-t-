import {
  Bell,
  Globe,
  HandHelping,
  Home,
  LogIn,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CallOverlay } from './components/CallOverlay';
import { ChatPage } from './components/ChatPage';
import { GeofredLogo } from './components/GeofredLogo';
import { HelpMePage } from './components/HelpMePage';
import { LiveStreamModal } from './components/LiveStreamModal';
import { NearbyPeopleModal } from './components/NearbyPeopleModal';
import { PostPage } from './components/PostPage';
import { ProfilePage } from './components/ProfilePage';
import { StreetPage } from './components/StreetPage';
import { TrustBadge } from './components/TrustBadge';
import {
  INITIAL_CHATS,
  INITIAL_GALLERY,
  INITIAL_HELP_REQUESTS,
  INITIAL_LIVE_STATUSES,
  INITIAL_NOTIFICATIONS,
  INITIAL_POSTS,
  INITIAL_SAVED_VAULT,
  INITIAL_STORIES,
  INITIAL_USER_PROFILE,
  STREETS_DIRECTORY,
  getStreetLivePreset,
} from './data/initialData';
import {
  User as FirebaseUser,
  auth,
  onAuthStateChanged,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './firebase';
import {
  acceptHelpRequestInCloud,
  addCommentToCloud,
  awardOwnTrustEvent,
  completeHelpRequestInCloud,
  createHelpRequestInCloud,
  deleteHelpRequestInCloud,
  deletePostFromCloud,
  ensureChatThreadInCloud,
  ensureUserProfiles,
  getInitialsFromName,
  publishPostToCloud,
  removeFromCloudVault,
  reportPostWithTrustPenalty,
  savePostToCloudVault,
  sendChatMessageInCloud,
  subscribeChatMessages,
  subscribeHelpRequestsFeed,
  subscribePostsFeed,
  subscribePublicNeighbors,
  subscribeSavedVault,
  subscribeStreetStatusesForStreet,
  subscribeTrustEvents,
  subscribeUserChats,
  toggleLikePostInCloud,
  updateUserPrivatePrefs,
  updateUserPublicLocationAndBio,
  upsertStreetStatusReport,
} from './services/firestoreService';
import {
  ChatMessage,
  ChatThread,
  HelpRequest,
  LiveCategory,
  LiveStatusItem,
  LiveStreamComment,
  LiveStreamItem,
  MediaGalleryItem,
  NearbyPerson,
  NotificationItem,
  SavedVaultItem,
  StoryItem,
  StreetPost,
  TabId,
  TrustEventItem,
  UserProfile,
} from './types';
import {
  WorldPlaceResult,
  computeDistanceKm,
  requestBrowserCoordinates,
  reverseGeocodeCoords,
  searchWorldLocations,
  watchBrowserCoordinates,
} from './utils/deviceMedia';
import {
  clearAppState,
  loadAppState,
  loadSyncFallback,
  saveAppState,
} from './utils/storage';

interface PersistedVaultState {
  currentStreet: string;
  locationMode?: 'gps' | 'manual';
  manualCoords?: { lat: number; lng: number } | null;
  customNeighbors?: NearbyPerson[];
  profile: UserProfile;
  liveStatuses: LiveStatusItem[];
  liveStreams?: LiveStreamItem[];
  stories: StoryItem[];
  posts: StreetPost[];
  helpRequests: HelpRequest[];
  chats: ChatThread[];
  notifications: NotificationItem[];
  gallery: MediaGalleryItem[];
  savedVault: SavedVaultItem[];
}

function getDefaultState(): PersistedVaultState {
  return {
    currentStreet: 'Detecting your real location...',
    locationMode: 'gps',
    manualCoords: null,
    customNeighbors: [],
    profile: INITIAL_USER_PROFILE,
    liveStatuses: INITIAL_LIVE_STATUSES,
    stories: INITIAL_STORIES,
    posts: INITIAL_POSTS,
    helpRequests: INITIAL_HELP_REQUESTS,
    chats: INITIAL_CHATS,
    notifications: INITIAL_NOTIFICATIONS,
    gallery: INITIAL_GALLERY,
    savedVault: INITIAL_SAVED_VAULT,
  };
}

function sanitizeBootStreet(saved: PersistedVaultState): PersistedVaultState {
  if (
    saved.locationMode !== 'manual' &&
    saved.currentStreet === 'Agric, Ikorodu, Lagos'
  ) {
    return {
      ...saved,
      currentStreet: 'Detecting your real location...',
      profile: {
        ...saved.profile,
        location: 'Detecting your real location...',
      },
    };
  }
  return saved;
}

export default function App() {
  const rawSyncBoot = loadSyncFallback<PersistedVaultState>() || getDefaultState();
  const syncBoot = sanitizeBootStreet(rawSyncBoot);

  const [activeTab, setActiveTab] = useState<TabId>('street');
  const [currentStreet, setCurrentStreet] = useState<string>(syncBoot.currentStreet);
  const [profile, setProfile] = useState<UserProfile>(syncBoot.profile);
  const [liveStatuses, setLiveStatuses] = useState<LiveStatusItem[]>(
    syncBoot.liveStatuses
  );
  const [stories, setStories] = useState<StoryItem[]>(syncBoot.stories);
  const [posts, setPosts] = useState<StreetPost[]>(syncBoot.posts);
  const [helpRequests, setHelpRequests] = useState<HelpRequest[]>(
    syncBoot.helpRequests
  );
  const [chats, setChats] = useState<ChatThread[]>(syncBoot.chats);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    syncBoot.notifications
  );
  const [gallery, setGallery] = useState<MediaGalleryItem[]>(syncBoot.gallery);
  const [savedVault, setSavedVault] = useState<SavedVaultItem[]>(
    syncBoot.savedVault
  );
  const [liveStreams, setLiveStreams] = useState<LiveStreamItem[]>(
    syncBoot.liveStreams || []
  );
  const [liveModal, setLiveModal] = useState<
    { mode: 'broadcast' } | { mode: 'watch'; streamId: string } | null
  >(null);
  const [hydrated, setHydrated] = useState(false);

  // Global UI states
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [bellOpen, setBellOpen] = useState(false);
  const [streetPickerOpen, setStreetPickerOpen] = useState(false);
  const [customStreetInput, setCustomStreetInput] = useState('');
  const [worldSearchResults, setWorldSearchResults] = useState<WorldPlaceResult[]>([]);
  const [worldSearching, setWorldSearching] = useState(false);
  const [nearbyFinderOpen, setNearbyFinderOpen] = useState(false);
  const [locationMode, setLocationMode] = useState<'gps' | 'manual'>(
    syncBoot.locationMode || 'gps'
  );
  const [manualCoords, setManualCoords] = useState<{ lat: number; lng: number } | null>(
    syncBoot.manualCoords || null
  );
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [gpsInfo, setGpsInfo] = useState<{
    lat: number;
    lng: number;
    accuracyMeters: number;
    fullAddress: string;
    city: string;
    country: string;
  } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [customNeighbors, setCustomNeighbors] = useState<NearbyPerson[]>(
    syncBoot.customNeighbors || []
  );
  const lastGeocodedCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const geocodingInFlightRef = useRef(false);
  const [loggedOut, setLoggedOut] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [cloudNeighbors, setCloudNeighbors] = useState<NearbyPerson[]>([]);
  const [trustEvents, setTrustEvents] = useState<TrustEventItem[]>([]);
  const [cloudPosts, setCloudPosts] = useState<StreetPost[] | null>(null);
  const [cloudHelps, setCloudHelps] = useState<HelpRequest[] | null>(null);
  const [cloudChats, setCloudChats] = useState<ChatThread[] | null>(null);
  const [activeChatCloudMsgs, setActiveChatCloudMsgs] = useState<ChatMessage[] | null>(null);
  const [cloudSavedVault, setCloudSavedVault] = useState<SavedVaultItem[] | null>(null);
  const [cloudStatusOverlay, setCloudStatusOverlay] = useState<
    Partial<
      Record<
        LiveCategory,
        {
          statusText: string;
          isPositive: boolean;
          updatedBy: string;
          updatedAgo: string;
        }
      >
    >
  >({});
  const [toast, setToast] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<{
    type: 'voice' | 'video';
    name: string;
    avatarUrl?: string;
    trustScore?: number;
    phoneNumber?: string;
  } | null>(null);

  const actorName = profile.name || firebaseUser?.displayName || 'GEOFRED User';
  const actorInitials = getInitialsFromName(actorName);

  // Load IndexedDB vault on mount (handles larger media permanently)
  useEffect(() => {
    let mounted = true;
    loadAppState<PersistedVaultState>().then((rawSaved) => {
      if (!mounted) return;
      if (rawSaved) {
        const saved = sanitizeBootStreet(rawSaved);
        setCurrentStreet(saved.currentStreet);
        setLocationMode(saved.locationMode || 'gps');
        setManualCoords(saved.manualCoords || null);
        setCustomNeighbors(saved.customNeighbors || []);
        setProfile(saved.profile);
        setLiveStatuses(saved.liveStatuses);
        setStories(saved.stories || INITIAL_STORIES);
        setPosts(saved.posts);
        setHelpRequests(saved.helpRequests);
        setChats(saved.chats);
        setNotifications(saved.notifications);
        setGallery(saved.gallery || INITIAL_GALLERY);
        setSavedVault(saved.savedVault || INITIAL_SAVED_VAULT);
        setLiveStreams(saved.liveStreams || []);
      }
      setHydrated(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Automatically activate live GPS location & track movement whenever locationMode === 'gps'
  useEffect(() => {
    if (!hydrated || locationMode !== 'gps') return;
    let cancelled = false;

    const applyGpsFix = async (fix: {
      lat: number;
      lng: number;
      accuracyMeters: number;
    }) => {
      if (cancelled) return;
      setUserCoords({ lat: fix.lat, lng: fix.lng });
      setGpsError(null);

      const prevGeo = lastGeocodedCoordsRef.current;
      const movedKm = prevGeo
        ? computeDistanceKm(prevGeo.lat, prevGeo.lng, fix.lat, fix.lng)
        : 999;

      if (movedKm < 0.12 && prevGeo) {
        setGpsInfo((prev) =>
          prev
            ? {
                ...prev,
                lat: fix.lat,
                lng: fix.lng,
                accuracyMeters: fix.accuracyMeters,
              }
            : null
        );
        return;
      }

      if (geocodingInFlightRef.current) return;
      geocodingInFlightRef.current = true;
      try {
        const geo = await reverseGeocodeCoords(fix.lat, fix.lng);
        if (cancelled) return;
        lastGeocodedCoordsRef.current = { lat: fix.lat, lng: fix.lng };
        setGpsInfo({
          lat: fix.lat,
          lng: fix.lng,
          accuracyMeters: fix.accuracyMeters,
          fullAddress: geo.fullAddress,
          city: geo.city,
          country: geo.country,
        });
        setCurrentStreet((prevStreet) => {
          if (prevStreet !== geo.streetLabel) {
            setLiveStatuses(getStreetLivePreset(geo.streetLabel));
          }
          return geo.streetLabel;
        });
        setProfile((prev) => ({ ...prev, location: geo.streetLabel }));
        if (firebaseUser) {
          updateUserPublicLocationAndBio(firebaseUser.uid, {
            street: geo.streetLabel,
            city: geo.city,
            country: geo.country,
            lat: fix.lat,
            lng: fix.lng,
            gpsVerified: true,
          }).catch(() => {});
        }
      } finally {
        geocodingInFlightRef.current = false;
      }
    };

    const bootGps = async () => {
      setGpsLoading(true);
      try {
        const fix = await requestBrowserCoordinates();
        await applyGpsFix(fix);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Allow location permission in your browser to see your real street.';
        setGpsError(msg);
      } finally {
        if (!cancelled) setGpsLoading(false);
      }
    };

    bootGps();

    const stopWatch = watchBrowserCoordinates(
      (fix) => {
        setGpsLoading(false);
        applyGpsFix(fix);
      },
      (errMsg) => {
        if (!cancelled) setGpsError(errMsg);
      }
    );

    return () => {
      cancelled = true;
      stopWatch();
    };
  }, [hydrated, locationMode]);

  // Debounced worldwide street/city search inside Change Street modal
  useEffect(() => {
    if (!streetPickerOpen) return;
    const q = customStreetInput.trim();
    if (q.length < 2) {
      setWorldSearchResults([]);
      setWorldSearching(false);
      return;
    }
    let cancelled = false;
    setWorldSearching(true);
    const timer = window.setTimeout(async () => {
      const results = await searchWorldLocations(q);
      if (!cancelled) {
        setWorldSearchResults(results);
        setWorldSearching(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [customStreetInput, streetPickerOpen]);

  // Sync Dark Mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', profile.darkMode);
  }, [profile.darkMode]);

  // Persist everything to IndexedDB + localStorage whenever state updates
  useEffect(() => {
    if (!hydrated) return;
    saveAppState<PersistedVaultState>({
      currentStreet,
      locationMode,
      manualCoords,
      customNeighbors,
      profile,
      liveStatuses,
      liveStreams,
      stories,
      posts,
      helpRequests,
      chats,
      notifications,
      gallery,
      savedVault,
    });
  }, [
    hydrated,
    currentStreet,
    locationMode,
    manualCoords,
    customNeighbors,
    profile,
    liveStatuses,
    liveStreams,
    stories,
    posts,
    helpRequests,
    chats,
    notifications,
    gallery,
    savedVault,
  ]);

  // Boot Firestore connection probe & Firebase Authentication listener
  useEffect(() => {
    testConnection().catch(() => {});
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setLoggedOut(false);
        try {
          const loaded = await ensureUserProfiles(user, {
            street: currentStreet,
            city: gpsInfo?.city,
            country: gpsInfo?.country,
            lat: userCoords?.lat,
            lng: userCoords?.lng,
            gpsVerified: Boolean(userCoords),
            language: profile.language,
            dataSaver: profile.dataSaver,
            darkMode: profile.darkMode,
            notificationsEnabled: profile.notificationsEnabled,
          });
          setProfile((prev) => ({
            ...prev,
            ...loaded.publicProfile,
            avatarUrl:
              prev.avatarUrl && !prev.avatarUrl.includes('avatar_fred')
                ? prev.avatarUrl
                : loaded.publicProfile.avatarUrl,
            location:
              userCoords && currentStreet && !currentStreet.startsWith('Detecting')
                ? currentStreet
                : loaded.publicProfile.location,
          }));
        } catch {
          // Keep local profile operational if offline or permission blocked
        }
      } else {
        setCloudNeighbors([]);
        setCloudPosts(null);
        setCloudHelps(null);
        setCloudChats(null);
        setCloudSavedVault(null);
        setTrustEvents([]);
      }
    });
    return () => unsubAuth();
  }, []);

  // Subscribe to Firestore live collections ONLY when authReady && firebaseUser is signed in
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;
    const unsubPosts = subscribePostsFeed((items) => setCloudPosts(items));
    const unsubHelps = subscribeHelpRequestsFeed((items) => setCloudHelps(items));
    const unsubChats = subscribeUserChats(uid, (items) => setCloudChats(items));
    const unsubSaved = subscribeSavedVault(uid, (items) => setCloudSavedVault(items));
    const unsubTrust = subscribeTrustEvents(uid, (items) => setTrustEvents(items));
    const unsubStatuses = subscribeStreetStatusesForStreet(currentStreet, (map) =>
      setCloudStatusOverlay(map)
    );
    const unsubNeighbors = subscribePublicNeighbors(uid, userCoords || manualCoords, (list) =>
      setCloudNeighbors(list)
    );

    return () => {
      unsubPosts();
      unsubHelps();
      unsubChats();
      unsubSaved();
      unsubTrust();
      unsubStatuses();
      unsubNeighbors();
    };
  }, [authReady, firebaseUser, currentStreet, userCoords, manualCoords]);

  // Subscribe to active chat messages in Firestore when viewing a cloud chat
  useEffect(() => {
    if (!authReady || !firebaseUser || !activeChatId) {
      setActiveChatCloudMsgs(null);
      return;
    }
    const isCloudChat = cloudChats?.some((c) => c.id === activeChatId);
    if (!isCloudChat) {
      setActiveChatCloudMsgs(null);
      return;
    }
    const unsub = subscribeChatMessages(activeChatId, firebaseUser.uid, (msgs) =>
      setActiveChatCloudMsgs(msgs)
    );
    return () => unsub();
  }, [authReady, firebaseUser, activeChatId, cloudChats]);

  const handleSignInWithGoogle = async () => {
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      setLoggedOut(false);
      showToast('Signed in with Google! Your verified Trust Passport is live.');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google Sign-In was cancelled.';
      showToast(msg.includes('popup-closed') ? 'Sign-in cancelled.' : 'Could not sign in right now.');
    } finally {
      setAuthLoading(false);
    }
  };

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  };

  const pushNotification = (title: string, detail: string, targetTab: TabId) => {
    if (!profile.notificationsEnabled) return;
    setNotifications((prev) => [
      {
        id: `n-${Date.now()}`,
        title,
        detail,
        timeAgo: 'Just now',
        unread: true,
        targetTab,
      },
      ...prev,
    ]);
  };

  const unreadNotifCount = notifications.filter((n) => n.unread).length;
  const unreadChatCount = chats.reduce((sum, c) => sum + c.unreadCount, 0);

  const handleStartLiveStream = (payload: {
    id: string;
    title: string;
    scope: 'street' | 'world';
    posterUrl?: string;
  }) => {
    const created: LiveStreamItem = {
      id: payload.id,
      hostName: actorName,
      hostInitials: actorInitials,
      hostAvatarUrl: profile.avatarUrl,
      trustScore: profile.trustScore,
      title: payload.title,
      street: currentStreet,
      scope: payload.scope,
      isLive: true,
      viewers: 1,
      likes: 0,
      startedAt: 'Live now',
      posterUrl: payload.posterUrl,
      comments: [],
    };
    setLiveStreams((prev) => [created, ...prev]);
    setProfile((prev) => ({
      ...prev,
      trustScore: Math.min(1000, prev.trustScore + 5),
    }));
    if (firebaseUser) {
      awardOwnTrustEvent({
        uid: firebaseUser.uid,
        delta: 5,
        reason: `Started live street stream: ${payload.title}`,
        street: currentStreet,
        currentTrustScore: profile.trustScore,
        currentLiveUpdates: profile.liveUpdates,
        currentPeopleHelped: profile.peopleHelped,
        currentMoneyEarned: profile.moneyEarned,
      }).catch(() => {});
    }
    pushNotification(
      'Live Stream Started 🔴',
      `${payload.title} · Live in ${currentStreet}`,
      'street'
    );
    showToast('You are LIVE now! +5 Trust Score');
  };

  const handleFinishLiveStream = (payload: {
    streamId: string;
    title: string;
    scope: 'street' | 'world';
    duration: string;
    videoUrl?: string;
    posterUrl?: string;
    publishToFeed: boolean;
    comments: LiveStreamComment[];
    likes: number;
    viewers: number;
  }) => {
    setLiveStreams((prev) =>
      prev.map((s) =>
        s.id === payload.streamId
          ? {
              ...s,
              isLive: false,
              duration: payload.duration,
              videoUrl: payload.videoUrl,
              posterUrl: payload.posterUrl || s.posterUrl,
              comments: payload.comments,
              likes: payload.likes,
              viewers: payload.viewers,
            }
          : s
      )
    );

    if (payload.publishToFeed) {
      const replayPostId = `post-${Date.now()}`;
      if (payload.videoUrl) {
        const post: StreetPost = {
          id: replayPostId,
          authorUid: firebaseUser?.uid,
          author: actorName,
          authorInitials: actorInitials,
          avatarUrl: profile.avatarUrl,
          trustScore: profile.trustScore,
          timeAgo: 'Just now',
          street: currentStreet,
          scope: payload.scope,
          type: 'video',
          originalLanguage: 'English',
          content: `🔴 LIVE REPLAY: ${payload.title}`,
          videoUrl: payload.videoUrl,
          videoPosterUrl: payload.posterUrl,
          videoDuration: payload.duration,
          likes: payload.likes,
          isLiked: false,
          comments: [],
        };
        setPosts((prev) => [post, ...prev]);
        setGallery((prev) => [
          {
            id: `gal-${Date.now()}`,
            kind: 'video',
            url: payload.videoUrl!,
            posterUrl: payload.posterUrl,
            caption: `Live Stream: ${payload.title}`,
            duration: payload.duration,
            street: currentStreet,
            createdAt: 'Just now',
          },
          ...prev,
        ]);
        if (firebaseUser) {
          publishPostToCloud({
            id: replayPostId,
            authorUid: firebaseUser.uid,
            author: actorName,
            avatarUrl: profile.avatarUrl,
            trustScore: profile.trustScore,
            street: currentStreet,
            scope: payload.scope,
            type: 'video',
            originalLanguage: 'English',
            content: `🔴 LIVE REPLAY: ${payload.title}`,
            gpsVerified: Boolean(userCoords),
            lat: activeCoords?.lat,
            lng: activeCoords?.lng,
            videoDuration: payload.duration,
          }).catch(() => {});
        }
      } else {
        const post: StreetPost = {
          id: replayPostId,
          authorUid: firebaseUser?.uid,
          author: actorName,
          authorInitials: actorInitials,
          avatarUrl: profile.avatarUrl,
          trustScore: profile.trustScore,
          timeAgo: 'Just now',
          street: currentStreet,
          scope: payload.scope,
          type: 'text',
          originalLanguage: 'English',
          content: `🔴 Streamed LIVE (${payload.duration}): ${payload.title}`,
          likes: payload.likes,
          isLiked: false,
          comments: [],
        };
        setPosts((prev) => [post, ...prev]);
        if (firebaseUser) {
          publishPostToCloud({
            id: replayPostId,
            authorUid: firebaseUser.uid,
            author: actorName,
            avatarUrl: profile.avatarUrl,
            trustScore: profile.trustScore,
            street: currentStreet,
            scope: payload.scope,
            type: 'text',
            originalLanguage: 'English',
            content: `🔴 Streamed LIVE (${payload.duration}): ${payload.title}`,
            gpsVerified: Boolean(userCoords),
            lat: activeCoords?.lat,
            lng: activeCoords?.lng,
          }).catch(() => {});
        }
      }
      setActiveTab('street');
      showToast('Live Stream Replay posted to your Street & saved!');
    } else {
      showToast('Live Stream ended');
    }
  };

  const handleAddLiveStreamComment = (streamId: string, text: string) => {
    setLiveStreams((prev) =>
      prev.map((s) =>
        s.id === streamId
          ? {
              ...s,
              comments: [
                ...s.comments,
                {
                  id: `lc-${Date.now()}`,
                  author: actorName,
                  text,
                  time: 'Now',
                },
              ],
            }
          : s
      )
    );
  };

  const handleLikeLiveStream = (streamId: string) => {
    setLiveStreams((prev) =>
      prev.map((s) => (s.id === streamId ? { ...s, likes: s.likes + 1 } : s))
    );
  };

  const handleDeleteLiveStream = (streamId: string) => {
    setLiveStreams((prev) => prev.filter((s) => s.id !== streamId));
    showToast('Live stream removed');
  };

  const handleSnapPhotoDuringStream = (dataUrl: string, caption: string) => {
    setGallery((prev) => [
      {
        id: `gal-${Date.now()}`,
        kind: 'photo',
        url: dataUrl,
        caption,
        street: currentStreet,
        createdAt: 'Just now',
      },
      ...prev,
    ]);
  };

  // Live Street update (+5 Trust Score + Street Notification)
  const handlePostLiveUpdate = (
    category: LiveCategory,
    statusText: string,
    isPositive: boolean
  ) => {
    setLiveStatuses((prev) =>
      prev.map((item) =>
        item.category === category
          ? {
              ...item,
              statusText,
              isPositive,
              updatedAgo: 'Just now',
              updatedBy: actorName,
            }
          : item
      )
    );
    setProfile((prev) => ({
      ...prev,
      liveUpdates: prev.liveUpdates + 1,
      trustScore: Math.min(1000, prev.trustScore + 5),
    }));
    if (firebaseUser) {
      upsertStreetStatusReport({
        streetName: currentStreet,
        category,
        statusText,
        isPositive,
        reporterUid: firebaseUser.uid,
        reporterName: actorName,
        gpsVerified: Boolean(userCoords),
      }).catch(() => {});
      awardOwnTrustEvent({
        uid: firebaseUser.uid,
        delta: 5,
        reason: `Verified Live ${category.toUpperCase()} report: ${statusText}`,
        street: currentStreet,
        currentTrustScore: profile.trustScore,
        currentLiveUpdates: profile.liveUpdates,
        currentPeopleHelped: profile.peopleHelped,
        currentMoneyEarned: profile.moneyEarned,
        addLiveUpdate: 1,
      }).catch(() => {});
    }
    pushNotification(
      `${category.toUpperCase()} update for your street`,
      `${statusText} · Shared with everyone in ${currentStreet.split(',')[0]}`,
      'street'
    );
    showToast(`Live update posted to ${currentStreet.split(',')[0]}! +5 Trust Score`);
  };

  // Add Story (saves to Stories + Gallery)
  const handleAddStory = (payload: {
    mediaType: 'photo' | 'video';
    mediaUrl: string;
    posterUrl?: string;
    duration?: string;
    caption: string;
  }) => {
    const newStory: StoryItem = {
      id: `story-${Date.now()}`,
      author: actorName,
      avatarUrl: profile.avatarUrl,
      authorInitials: actorInitials,
      trustScore: profile.trustScore,
      street: currentStreet.split(',')[0],
      mediaType: payload.mediaType,
      mediaUrl: payload.mediaUrl,
      posterUrl: payload.posterUrl,
      duration: payload.duration,
      caption: payload.caption,
      originalLanguage: 'English',
      timeAgo: 'Just now',
    };
    setStories((prev) => [newStory, ...prev]);

    setGallery((prev) => [
      {
        id: `gal-${Date.now()}`,
        kind: payload.mediaType,
        url: payload.mediaUrl,
        posterUrl: payload.posterUrl,
        caption: payload.caption,
        duration: payload.duration,
        street: currentStreet,
        createdAt: 'Just now',
      },
      ...prev,
    ]);
    showToast('Story shared & saved to your Gallery!');
  };

  const handleDeleteStory = (storyId: string) => {
    setStories((prev) => prev.filter((s) => s.id !== storyId));
    showToast('Story deleted');
  };

  // Merged live cloud + local vault collections
  const displayLiveStatuses = useMemo(() => {
    if (!firebaseUser || Object.keys(cloudStatusOverlay).length === 0) {
      return liveStatuses;
    }
    return liveStatuses.map((item) => {
      const cloud = cloudStatusOverlay[item.category];
      return cloud
        ? {
            ...item,
            statusText: cloud.statusText,
            isPositive: cloud.isPositive,
            updatedBy: cloud.updatedBy,
            updatedAgo: cloud.updatedAgo,
          }
        : item;
    });
  }, [firebaseUser, liveStatuses, cloudStatusOverlay]);

  const displayPosts = useMemo(() => {
    if (!firebaseUser || cloudPosts === null) return posts;
    const localMap = new Map(posts.map((p) => [p.id, p]));
    const mergedCloud = cloudPosts.map((cp) => {
      const local = localMap.get(cp.id);
      if (!local) return cp;
      return {
        ...cp,
        imageUrl: local.imageUrl || cp.imageUrl,
        videoUrl: local.videoUrl || cp.videoUrl,
        videoPosterUrl: local.videoPosterUrl || cp.videoPosterUrl,
        voiceUrl: local.voiceUrl || cp.voiceUrl,
        photoFilter: local.photoFilter || cp.photoFilter,
        isLiked: local.isLiked,
        reported: local.reported,
        comments: local.comments.length > 0 ? local.comments : cp.comments,
      };
    });
    const localGuestOnly = posts.filter(
      (p) => !p.authorUid && !cloudPosts.some((cp) => cp.id === p.id)
    );
    return [...localGuestOnly, ...mergedCloud];
  }, [firebaseUser, cloudPosts, posts]);

  const displayHelps = useMemo(() => {
    if (!firebaseUser || cloudHelps === null) return helpRequests;
    const localMap = new Map(helpRequests.map((h) => [h.id, h]));
    const mergedCloud = cloudHelps.map((ch) => {
      const local = localMap.get(ch.id);
      if (!local) return ch;
      return {
        ...ch,
        mediaType: local.mediaType,
        mediaUrl: local.mediaUrl,
        videoPosterUrl: local.videoPosterUrl,
        voiceDuration: local.voiceDuration,
      };
    });
    const localGuestOnly = helpRequests.filter(
      (h) => !h.posterUid && !cloudHelps.some((ch) => ch.id === h.id)
    );
    return [...localGuestOnly, ...mergedCloud];
  }, [firebaseUser, cloudHelps, helpRequests]);

  const displaySavedVault = useMemo(() => {
    if (!firebaseUser || cloudSavedVault === null) return savedVault;
    const localMap = new Map(savedVault.map((s) => [s.postId, s]));
    return cloudSavedVault.map((cs) => {
      const local = localMap.get(cs.postId);
      if (!local) return cs;
      return {
        ...cs,
        imageUrl: local.imageUrl,
        videoUrl: local.videoUrl,
        videoPosterUrl: local.videoPosterUrl,
        videoDuration: local.videoDuration,
        voiceDuration: local.voiceDuration,
      };
    });
  }, [firebaseUser, cloudSavedVault, savedVault]);

  const displayChats = useMemo(() => {
    if (!firebaseUser || cloudChats === null) return chats;
    const localMap = new Map(chats.map((c) => [c.id, c]));
    const mergedCloud = cloudChats.map((cc) => {
      const local = localMap.get(cc.id);
      const msgs =
        cc.id === activeChatId && activeChatCloudMsgs
          ? activeChatCloudMsgs.map((cm) => {
              const localMsg = local?.messages.find((lm) => lm.id === cm.id);
              return localMsg
                ? {
                    ...cm,
                    photoUrl: localMsg.photoUrl,
                    videoUrl: localMsg.videoUrl,
                    videoPosterUrl: localMsg.videoPosterUrl,
                    voiceUrl: localMsg.voiceUrl,
                  }
                : cm;
            })
          : local?.messages || cc.messages;
      return {
        ...cc,
        unreadCount: local?.unreadCount ?? cc.unreadCount,
        messages: msgs,
      };
    });
    const localOnly = chats.filter((c) => !cloudChats.some((cc) => cc.id === c.id));
    return [...mergedCloud, ...localOnly];
  }, [firebaseUser, cloudChats, chats, activeChatId, activeChatCloudMsgs]);

  // Feed post interactions
  const handleToggleLike = (postId: string) => {
    const target = displayPosts.find((p) => p.id === postId);
    const wasLiked = Boolean(target?.isLiked);
    const prevCount = target?.likes ?? 0;

    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const nextLiked = !p.isLiked;
        return {
          ...p,
          isLiked: nextLiked,
          likes: nextLiked ? p.likes + 1 : Math.max(0, p.likes - 1),
        };
      })
    );

    if (firebaseUser && cloudPosts?.some((cp) => cp.id === postId)) {
      toggleLikePostInCloud(postId, firebaseUser.uid, wasLiked, prevCount).catch(() => {});
    }
  };

  const handleDeletePost = (postId: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    if (firebaseUser && cloudPosts?.some((cp) => cp.id === postId)) {
      deletePostFromCloud(postId).catch(() => {});
    }
    showToast('Post deleted');
  };

  const handleToggleSavePost = (post: StreetPost) => {
    const existing = displaySavedVault.find((s) => s.postId === post.id);
    if (existing) {
      setSavedVault((prev) => prev.filter((s) => s.postId !== post.id));
      if (firebaseUser) {
        removeFromCloudVault(firebaseUser.uid, existing.id).catch(() => {});
      }
      showToast('Removed from Saved Place');
      return;
    }

    const savedItem: SavedVaultItem = {
      id: `save_${Date.now()}`,
      postId: post.id,
      author: post.author,
      authorTrust: post.trustScore,
      street: post.street,
      type: post.type,
      content: post.content,
      imageUrl: post.imageUrl,
      videoUrl: post.videoUrl,
      videoPosterUrl: post.videoPosterUrl,
      videoDuration: post.videoDuration,
      voiceDuration: post.voiceDuration,
      savedAt: 'Saved just now',
    };
    setSavedVault((prev) => [savedItem, ...prev]);
    if (firebaseUser) {
      savePostToCloudVault(firebaseUser.uid, savedItem).catch(() => {});
    }
    showToast('Saved to your private Saved Place 🔒');
  };

  const handleAddComment = (
    postId: string,
    payload: {
      text: string;
      photoUrl?: string;
      voiceDuration?: string;
      voiceUrl?: string;
    }
  ) => {
    const commentId = `c_${Date.now()}`;
    setPosts((prev) => {
      const existsLocally = prev.some((p) => p.id === postId);
      const basePost = existsLocally
        ? prev
        : displayPosts.filter((p) => p.id === postId).concat(prev);
      return basePost.map((p) => {
        if (p.id !== postId) return p;
        return {
          ...p,
          comments: [
            ...p.comments,
            {
              id: commentId,
              authorUid: firebaseUser?.uid,
              author: actorName,
              trustScore: profile.trustScore,
              text: payload.text,
              photoUrl: payload.photoUrl,
              voiceDuration: payload.voiceDuration,
              voiceUrl: payload.voiceUrl,
              timeAgo: 'Just now',
            },
          ],
        };
      });
    });

    if (firebaseUser && cloudPosts?.some((cp) => cp.id === postId)) {
      addCommentToCloud({
        postId,
        commentId,
        authorUid: firebaseUser.uid,
        author: actorName,
        trustScore: profile.trustScore,
        text: payload.text,
        voiceDuration: payload.voiceDuration,
      }).catch(() => {});
    }
    showToast('Comment saved!');
  };

  const handleDeleteComment = (postId: string, commentId: string) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) }
          : p
      )
    );
    showToast('Comment deleted');
  };

  const handleReportPost = (postId: string) => {
    const target = displayPosts.find((p) => p.id === postId);
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              reported: true,
              trustScore: Math.max(0, p.trustScore - 20),
            }
          : p
      )
    );
    if (firebaseUser && target && target.authorUid && target.authorUid !== firebaseUser.uid) {
      reportPostWithTrustPenalty({
        postId,
        reporterUid: firebaseUser.uid,
        authorUid: target.authorUid,
        currentReportsCount: 0,
        authorCurrentTrustScore: target.trustScore,
        reason: 'Reported false or misleading update',
        street: target.street,
      }).catch(() => {});
    }
    showToast('Reported false info (-20 Trust Score penalty applied)');
  };

  const handleSharePost = async (post: StreetPost) => {
    const shareText = `GEOFRED (${post.street}): ${post.content}`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
      }
    } catch {
      // Clipboard optional
    }
    showToast(`Copied & shared ${post.author}'s post!`);
  };

  const handleHelpFromPost = async (post: StreetPost) => {
    const existing = displayChats.find(
      (c) =>
        (post.authorUid && c.otherUid === post.authorUid) ||
        c.name.toLowerCase() === post.author.toLowerCase()
    );
    if (existing) {
      setActiveChatId(existing.id);
      setActiveTab('chat');
      return;
    }
    if (firebaseUser && post.authorUid && post.authorUid !== firebaseUser.uid) {
      try {
        const chatId = await ensureChatThreadInCloud({
          myUid: firebaseUser.uid,
          myName: actorName,
          otherUid: post.authorUid,
          otherName: post.author,
          initialMessage: `Discussing street post: ${post.content.slice(0, 80)}`,
        });
        setActiveChatId(chatId);
        setActiveTab('chat');
        return;
      } catch {
        // Fallback below
      }
    }
    const newChat: ChatThread = {
      id: `chat-${Date.now()}`,
      otherUid: post.authorUid,
      name: post.author,
      initials: post.authorInitials,
      avatarUrl: post.avatarUrl,
      trustScore: post.trustScore,
      lastMessage: `Hey ${post.author}, I saw your street post!`,
      timeAgo: 'Now',
      unreadCount: 0,
      online: true,
      messages: [
        {
          id: `m-${Date.now()}`,
          sender: 'me',
          text: `Hey ${post.author}, I saw your post: "${post.content}". How can I help?`,
          time: 'Now',
        },
      ],
    };
    setChats((prev) => [newChat, ...prev]);
    setActiveChatId(newChat.id);
    setActiveTab('chat');
  };

  // Help Me handlers
  const handleAcceptHelp = (requestId: string) => {
    setHelpRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status: 'accepted' } : r))
    );
    if (firebaseUser) {
      acceptHelpRequestInCloud(requestId, firebaseUser.uid, actorName).catch(() => {});
    }
  };

  const handleCompleteHelp = (requestId: string) => {
    const target = displayHelps.find((r) => r.id === requestId);
    if (!target || target.status === 'completed') return;

    setHelpRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status: 'completed' } : r))
    );
    setProfile((prev) => ({
      ...prev,
      trustScore: Math.min(1000, prev.trustScore + 10),
      peopleHelped: prev.peopleHelped + 1,
      moneyEarned: prev.moneyEarned + target.amountNaira,
    }));
    if (firebaseUser) {
      completeHelpRequestInCloud(requestId).catch(() => {});
      awardOwnTrustEvent({
        uid: firebaseUser.uid,
        delta: 10,
        reason: `Completed neighborhood help: ${target.description.slice(0, 80)}`,
        street: target.location,
        currentTrustScore: profile.trustScore,
        currentLiveUpdates: profile.liveUpdates,
        currentPeopleHelped: profile.peopleHelped,
        currentMoneyEarned: profile.moneyEarned,
        addPeopleHelped: 1,
        addMoneyEarned: target.amountNaira,
      }).catch(() => {});
    }
    showToast(
      `Work Done! Earned ₦${target.amountNaira.toLocaleString()} & +10 Trust Score`
    );
  };

  const handleDeleteHelpRequest = (requestId: string) => {
    setHelpRequests((prev) => prev.filter((r) => r.id !== requestId));
    if (firebaseUser && cloudHelps?.some((h) => h.id === requestId)) {
      deleteHelpRequestInCloud(requestId).catch(() => {});
    }
    showToast('Help Request deleted');
  };

  const handleDeleteGalleryItem = (itemId: string) => {
    setGallery((prev) => prev.filter((g) => g.id !== itemId));
    showToast('Removed from Gallery');
  };

  const activeCoords = useMemo(() => {
    if (locationMode === 'gps') return userCoords;
    return manualCoords || userCoords;
  }, [locationMode, userCoords, manualCoords]);

  const nearbyPeople = useMemo(() => {
    const combined = [...cloudNeighbors, ...customNeighbors];
    const recalculated = combined.map((person) => {
      if (!activeCoords || (person.lat === 0 && person.lng === 0)) return person;
      return {
        ...person,
        distanceKm: Math.max(
          0.1,
          computeDistanceKm(activeCoords.lat, activeCoords.lng, person.lat, person.lng)
        ),
      };
    });
    return recalculated.sort((a, b) => a.distanceKm - b.distanceKm);
  }, [cloudNeighbors, customNeighbors, activeCoords]);

  const handleDetectGps = async () => {
    setGpsLoading(true);
    setGpsError(null);
    lastGeocodedCoordsRef.current = null;
    try {
      const fix = await requestBrowserCoordinates();
      setUserCoords({ lat: fix.lat, lng: fix.lng });
      const geo = await reverseGeocodeCoords(fix.lat, fix.lng);
      lastGeocodedCoordsRef.current = { lat: fix.lat, lng: fix.lng };
      setGpsInfo({
        lat: fix.lat,
        lng: fix.lng,
        accuracyMeters: fix.accuracyMeters,
        fullAddress: geo.fullAddress,
        city: geo.city,
        country: geo.country,
      });
      setLocationMode('gps');
      setManualCoords(null);
      setCurrentStreet((prevStreet) => {
        if (prevStreet !== geo.streetLabel) {
          setLiveStatuses(getStreetLivePreset(geo.streetLabel));
        }
        return geo.streetLabel;
      });
      setProfile((prev) => ({ ...prev, location: geo.streetLabel }));
      if (firebaseUser) {
        updateUserPublicLocationAndBio(firebaseUser.uid, {
          street: geo.streetLabel,
          city: geo.city,
          country: geo.country,
          lat: fix.lat,
          lng: fix.lng,
          gpsVerified: true,
        }).catch(() => {});
      }
      setStreetPickerOpen(false);
      showToast(`Real location active: ${geo.streetLabel}`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Allow location access in browser to detect your real street.';
      setGpsError(msg);
      showToast('Allow location permission in your browser to use real GPS.');
    } finally {
      setGpsLoading(false);
    }
  };

  const handleAddNeighbor = (payload: {
    name: string;
    skill: string;
    phoneNumber?: string;
    street?: string;
    lat?: number;
    lng?: number;
  }) => {
    const baseLat = payload.lat ?? activeCoords?.lat ?? 0;
    const baseLng = payload.lng ?? activeCoords?.lng ?? 0;
    const area = currentStreet.split(',')[0].trim() || 'Your Street';
    const realDist =
      activeCoords && (payload.lat !== undefined || activeCoords.lat !== 0)
        ? Math.max(0.1, computeDistanceKm(activeCoords.lat, activeCoords.lng, baseLat, baseLng))
        : 0.1;

    const created: NearbyPerson = {
      id: `near-custom-${Date.now()}`,
      name: payload.name,
      initials: getInitialsFromName(payload.name),
      trustScore: 100,
      street: payload.street || `${area}`,
      skill: payload.skill,
      distanceKm: realDist,
      online: true,
      verifiedHelper: true,
      phoneNumber: payload.phoneNumber,
      lat: baseLat,
      lng: baseLng,
    };
    setCustomNeighbors((prev) => [created, ...prev]);
    showToast(`${payload.name} (${created.street}) added!`);
  };

  const handleOpenChatWithPerson = async (person: NearbyPerson) => {
    const existing = displayChats.find(
      (c) =>
        (person.uid && c.otherUid === person.uid) ||
        c.name.toLowerCase() === person.name.toLowerCase()
    );
    if (existing) {
      setChats((prev) =>
        prev.map((c) => (c.id === existing.id ? { ...c, unreadCount: 0 } : c))
      );
      setActiveChatId(existing.id);
      setActiveTab('chat');
      return;
    }

    if (firebaseUser && person.uid && person.uid !== firebaseUser.uid) {
      try {
        const chatId = await ensureChatThreadInCloud({
          myUid: firebaseUser.uid,
          myName: actorName,
          otherUid: person.uid,
          otherName: person.name,
          initialMessage: `Connected with ${person.name}`,
        });
        setActiveChatId(chatId);
        setActiveTab('chat');
        return;
      } catch {
        // Fallback to local thread
      }
    }

    const created: ChatThread = {
      id: `chat-${Date.now()}`,
      otherUid: person.uid,
      name: person.name,
      initials: person.initials,
      avatarUrl: person.avatarUrl,
      trustScore: person.trustScore,
      lastMessage: `${person.street} · Tap to send a real message or call`,
      timeAgo: 'Now',
      unreadCount: 0,
      online: person.online,
      messages: [],
    };
    setChats((prev) => [created, ...prev]);
    setActiveChatId(created.id);
    setActiveTab('chat');
  };

  const handleOpenChatForHelp = async (req: HelpRequest) => {
    const existing = displayChats.find(
      (c) =>
        (req.posterUid && c.otherUid === req.posterUid) ||
        c.name.toLowerCase() === req.poster.toLowerCase()
    );
    if (existing) {
      setChats((prev) =>
        prev.map((c) => (c.id === existing.id ? { ...c, unreadCount: 0 } : c))
      );
      setActiveChatId(existing.id);
      setActiveTab('chat');
      return;
    }

    if (firebaseUser && req.posterUid && req.posterUid !== firebaseUser.uid) {
      try {
        const chatId = await ensureChatThreadInCloud({
          myUid: firebaseUser.uid,
          myName: actorName,
          otherUid: req.posterUid,
          otherName: req.poster,
          initialMessage: req.description,
          helpRequestId: req.id,
          helpTitle: req.description.slice(0, 80),
          helpAmountNaira: req.amountNaira,
        });
        setActiveChatId(chatId);
        setActiveTab('chat');
        return;
      } catch {
        // Fallback below
      }
    }

    const created: ChatThread = {
      id: `chat-${Date.now()}`,
      otherUid: req.posterUid,
      name: req.poster,
      initials: req.posterInitials,
      avatarUrl: req.avatarUrl,
      trustScore: req.trustScore,
      lastMessage: req.description,
      timeAgo: 'Now',
      unreadCount: 0,
      online: true,
      helpRequestId: req.id,
      helpAmountNaira: req.amountNaira,
      helpTitle: req.description.slice(0, 42),
      helpPaid: false,
      helpDone: false,
      messages: [],
    };
    setChats((prev) => [created, ...prev]);
    setActiveChatId(created.id);
    setActiveTab('chat');
  };

  const handleCreateHelpRequest = (payload: {
    description: string;
    location: string;
    amountNaira: number;
    mediaType?: 'photo' | 'video' | 'voice';
    mediaUrl?: string;
    videoPosterUrl?: string;
    voiceDuration?: string;
  }) => {
    const reqId = `help_${Date.now()}`;
    const created: HelpRequest = {
      id: reqId,
      posterUid: firebaseUser?.uid,
      poster: actorName,
      posterInitials: actorInitials,
      avatarUrl: profile.avatarUrl,
      trustScore: profile.trustScore,
      location: payload.location,
      distance: '0.1km away',
      description: payload.description,
      amountNaira: payload.amountNaira,
      status: 'open',
      timeAgo: 'Just now',
      mediaType: payload.mediaType,
      mediaUrl: payload.mediaUrl,
      videoPosterUrl: payload.videoPosterUrl,
      voiceDuration: payload.voiceDuration,
    };
    setHelpRequests((prev) => [created, ...prev]);
    if (firebaseUser) {
      createHelpRequestInCloud({
        id: reqId,
        posterUid: firebaseUser.uid,
        poster: actorName,
        avatarUrl: profile.avatarUrl,
        trustScore: profile.trustScore,
        location: payload.location,
        lat: activeCoords?.lat,
        lng: activeCoords?.lng,
        description: payload.description,
        amountNaira: payload.amountNaira,
      }).catch(() => {});
    }
    setActiveTab('help');
    showToast('Help Request posted to neighbors near you!');
  };

  // Post Composer handler (auto-saves to Feed + Gallery!)
  const handleCreatePost = (payload: {
    type: 'voice' | 'text' | 'photo' | 'video';
    content: string;
    scope: 'street' | 'world';
    originalLanguage: string;
    locationLabel: string;
    voiceDuration?: string;
    voiceUrl?: string;
    imageUrl?: string;
    photoFilter?: string;
    videoUrl?: string;
    videoPosterUrl?: string;
    videoDuration?: string;
  }) => {
    const postId = `post_${Date.now()}`;
    const newPost: StreetPost = {
      id: postId,
      authorUid: firebaseUser?.uid,
      author: actorName,
      authorInitials: actorInitials,
      avatarUrl: profile.avatarUrl,
      trustScore: profile.trustScore,
      timeAgo: 'Just now',
      street: payload.locationLabel,
      scope: payload.scope,
      type: payload.type,
      originalLanguage: payload.originalLanguage,
      content: payload.content,
      voiceDuration: payload.voiceDuration,
      voiceUrl: payload.voiceUrl,
      imageUrl: payload.imageUrl,
      photoFilter: payload.photoFilter,
      imageAlt: payload.type === 'photo' ? payload.content : undefined,
      videoUrl: payload.videoUrl,
      videoPosterUrl: payload.videoPosterUrl,
      videoDuration: payload.videoDuration,
      likes: 0,
      isLiked: false,
      comments: [],
    };
    setPosts((prev) => [newPost, ...prev]);

    if (firebaseUser) {
      publishPostToCloud({
        id: postId,
        authorUid: firebaseUser.uid,
        author: actorName,
        avatarUrl: profile.avatarUrl,
        trustScore: profile.trustScore,
        street: payload.locationLabel,
        scope: payload.scope,
        type: payload.type,
        originalLanguage: payload.originalLanguage,
        content: payload.content,
        gpsVerified: Boolean(userCoords),
        lat: activeCoords?.lat,
        lng: activeCoords?.lng,
        photoFilter: payload.photoFilter,
        voiceDuration: payload.voiceDuration,
        videoDuration: payload.videoDuration,
      }).catch(() => {});
    }

    // Save automatically to User Gallery Vault!
    if (payload.type === 'photo' && payload.imageUrl) {
      setGallery((prev) => [
        {
          id: `gal-${Date.now()}`,
          kind: 'photo',
          url: payload.imageUrl!,
          caption: payload.content,
          filter: payload.photoFilter,
          street: payload.locationLabel,
          createdAt: 'Just now',
        },
        ...prev,
      ]);
    } else if (payload.type === 'video' && payload.videoUrl) {
      setGallery((prev) => [
        {
          id: `gal-${Date.now()}`,
          kind: 'video',
          url: payload.videoUrl!,
          posterUrl: payload.videoPosterUrl,
          caption: payload.content,
          duration: payload.videoDuration,
          street: payload.locationLabel,
          createdAt: 'Just now',
        },
        ...prev,
      ]);
    } else if (payload.type === 'voice') {
      setGallery((prev) => [
        {
          id: `gal-${Date.now()}`,
          kind: 'voice',
          url: payload.voiceUrl || '',
          caption: payload.content,
          duration: payload.voiceDuration,
          street: payload.locationLabel,
          createdAt: 'Just now',
        },
        ...prev,
      ]);
    }

    setActiveTab('street');
    showToast('Posted & saved forever to your Gallery!');
  };

  // Real Chat handlers (NO fake bot replies!)
  const handleSelectChat = (chatId: string | null) => {
    setActiveChatId(chatId);
    if (chatId) {
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c))
      );
    }
  };

  const handleSendChatMessage = (
    chatId: string,
    payload: Omit<ChatMessage, 'id' | 'sender' | 'time'>
  ) => {
    const msgId = `m_${Date.now()}`;
    const newMsg: ChatMessage = {
      id: msgId,
      senderUid: firebaseUser?.uid,
      sender: 'me',
      time: 'Now',
      ...payload,
    };

    const previewLabel = payload.isVoiceNote
      ? `🎙️ Voice Note (${payload.voiceDuration || '0:14'})`
      : payload.photoUrl
        ? '📸 Photo'
        : payload.videoUrl
          ? '🎥 Video'
          : payload.documentName
            ? `📄 ${payload.documentName}`
            : payload.locationLabel
              ? `📍 ${payload.locationLabel}`
              : payload.text || 'Message';

    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? {
              ...c,
              lastMessage: previewLabel,
              timeAgo: 'Now',
              messages: [...c.messages, newMsg],
            }
          : c
      )
    );

    if (firebaseUser && cloudChats?.some((cc) => cc.id === chatId)) {
      const kind = payload.isVoiceNote
        ? 'voice'
        : payload.documentName
          ? 'doc'
          : payload.locationLabel
            ? 'location'
            : 'text';
      sendChatMessageInCloud({
        chatId,
        messageId: msgId,
        senderUid: firebaseUser.uid,
        senderName: actorName,
        kind,
        text: payload.text || (payload.photoUrl ? 'Sent a photo' : payload.videoUrl ? 'Sent a video' : undefined),
        locationLabel: payload.locationLabel,
        lat: payload.lat,
        lng: payload.lng,
        voiceDuration: payload.voiceDuration,
        documentName: payload.documentName,
        previewLabel,
      }).catch(() => {});
    }

    // Save chat media to Gallery automatically
    if (payload.photoUrl) {
      setGallery((prev) => [
        {
          id: `gal-${Date.now()}`,
          kind: 'photo',
          url: payload.photoUrl!,
          caption: 'Chat photo memory',
          street: currentStreet,
          createdAt: 'Just now',
        },
        ...prev,
      ]);
    } else if (payload.videoUrl) {
      setGallery((prev) => [
        {
          id: `gal-${Date.now()}`,
          kind: 'video',
          url: payload.videoUrl!,
          posterUrl: payload.videoPosterUrl,
          caption: 'Chat video memory',
          duration: payload.videoDuration,
          street: currentStreet,
          createdAt: 'Just now',
        },
        ...prev,
      ]);
    } else if (payload.isVoiceNote) {
      setGallery((prev) => [
        {
          id: `gal-${Date.now()}`,
          kind: 'voice',
          url: payload.voiceUrl || '',
          caption: payload.text || 'Chat voice note',
          duration: payload.voiceDuration,
          street: currentStreet,
          createdAt: 'Just now',
        },
        ...prev,
      ]);
    }
  };

  const handleCreateNewChat = async (name: string) => {
    const matchedNeighbor = nearbyPeople.find(
      (p) => p.name.toLowerCase() === name.trim().toLowerCase()
    );
    const existing = displayChats.find(
      (c) =>
        (matchedNeighbor?.uid && c.otherUid === matchedNeighbor.uid) ||
        c.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      setActiveChatId(existing.id);
      return;
    }

    if (firebaseUser && matchedNeighbor?.uid) {
      try {
        const chatId = await ensureChatThreadInCloud({
          myUid: firebaseUser.uid,
          myName: actorName,
          otherUid: matchedNeighbor.uid,
          otherName: matchedNeighbor.name,
        });
        setActiveChatId(chatId);
        return;
      } catch {
        // Fallback below
      }
    }

    const created: ChatThread = {
      id: `chat-${Date.now()}`,
      otherUid: matchedNeighbor?.uid,
      name,
      initials: getInitialsFromName(name),
      trustScore: matchedNeighbor?.trustScore ?? 100,
      lastMessage: 'Start a real conversation',
      timeAgo: 'Now',
      unreadCount: 0,
      online: true,
      messages: [],
    };
    setChats((prev) => [created, ...prev]);
    setActiveChatId(created.id);
  };

  const handlePayForHelp = (chatId: string) => {
    const target = displayChats.find((c) => c.id === chatId);
    if (!target || target.helpPaid) return;

    const msgId = `m_pay_${Date.now()}`;
    const confirmText = `Payment confirmed: ₦${target.helpAmountNaira?.toLocaleString()} sent to ${target.name} (+10 Trust Score)`;

    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? {
              ...c,
              helpPaid: true,
              lastMessage: `Paid ₦${c.helpAmountNaira?.toLocaleString()} via GEOFRED`,
              messages: [
                ...c.messages,
                {
                  id: msgId,
                  sender: 'system',
                  text: confirmText,
                  time: 'Now',
                },
              ],
            }
          : c
      )
    );
    setProfile((prev) => ({
      ...prev,
      trustScore: Math.min(1000, prev.trustScore + 10),
    }));
    if (firebaseUser) {
      if (cloudChats?.some((cc) => cc.id === chatId)) {
        sendChatMessageInCloud({
          chatId,
          messageId: msgId,
          senderUid: firebaseUser.uid,
          senderName: actorName,
          kind: 'system',
          text: confirmText,
          previewLabel: `Paid ₦${target.helpAmountNaira?.toLocaleString()} via GEOFRED`,
          helpPaid: true,
        }).catch(() => {});
      }
      awardOwnTrustEvent({
        uid: firebaseUser.uid,
        delta: 10,
        reason: `Verified Help payment to ${target.name}`,
        street: currentStreet,
        currentTrustScore: profile.trustScore,
        currentLiveUpdates: profile.liveUpdates,
        currentPeopleHelped: profile.peopleHelped,
        currentMoneyEarned: profile.moneyEarned,
      }).catch(() => {});
    }
    showToast(
      `Paid ₦${target.helpAmountNaira?.toLocaleString()} successfully! +10 Trust Score`
    );
  };

  const handleMarkChatWorkDone = (chatId: string) => {
    const target = displayChats.find((c) => c.id === chatId);
    if (!target || target.helpDone) return;

    const msgId = `m_done_${Date.now()}`;
    const doneText = 'Work Done verified! +10 Trust Score awarded.';

    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? {
              ...c,
              helpDone: true,
              messages: [
                ...c.messages,
                {
                  id: msgId,
                  sender: 'system',
                  text: doneText,
                  time: 'Now',
                },
              ],
            }
          : c
      )
    );
    setProfile((prev) => ({
      ...prev,
      trustScore: Math.min(1000, prev.trustScore + 10),
      peopleHelped: prev.peopleHelped + 1,
    }));
    if (firebaseUser) {
      if (cloudChats?.some((cc) => cc.id === chatId)) {
        sendChatMessageInCloud({
          chatId,
          messageId: msgId,
          senderUid: firebaseUser.uid,
          senderName: actorName,
          kind: 'system',
          text: doneText,
          previewLabel: 'Work Done verified!',
          helpDone: true,
        }).catch(() => {});
      }
      awardOwnTrustEvent({
        uid: firebaseUser.uid,
        delta: 10,
        reason: `Verified Help completion with ${target.name}`,
        street: currentStreet,
        currentTrustScore: profile.trustScore,
        currentLiveUpdates: profile.liveUpdates,
        currentPeopleHelped: profile.peopleHelped,
        currentMoneyEarned: profile.moneyEarned,
        addPeopleHelped: 1,
      }).catch(() => {});
    }
    showToast('Work Done verified! +10 Trust Score');
  };

  // Switch City / Street globally & update Street Live
  const selectStreet = (streetName: string) => {
    const matched = STREETS_DIRECTORY.find(
      (s) => s.name.toLowerCase() === streetName.toLowerCase()
    );
    setLocationMode('manual');
    if (matched) {
      setManualCoords({ lat: matched.lat, lng: matched.lng });
      setGpsInfo({
        lat: matched.lat,
        lng: matched.lng,
        accuracyMeters: 100,
        fullAddress: `${matched.name}, ${matched.country}`,
        city: matched.name.split(',').pop()?.trim() || matched.name,
        country: matched.country,
      });
    } else {
      setManualCoords(null);
    }
    setCurrentStreet(streetName);
    setProfile((prev) => ({ ...prev, location: streetName }));
    if (firebaseUser) {
      updateUserPublicLocationAndBio(firebaseUser.uid, {
        street: streetName,
        city: matched ? matched.name.split(',').pop()?.trim() || matched.name : streetName,
        country: matched?.country,
        lat: matched?.lat,
        lng: matched?.lng,
        gpsVerified: false,
      }).catch(() => {});
    }
    setLiveStatuses(getStreetLivePreset(streetName));
    setStreetPickerOpen(false);
    setCustomStreetInput('');
    setWorldSearchResults([]);
    showToast(`Live Street switched to ${streetName}`);
  };

  const selectWorldPlace = (place: WorldPlaceResult) => {
    setLocationMode('manual');
    setManualCoords({ lat: place.lat, lng: place.lng });
    setGpsInfo({
      lat: place.lat,
      lng: place.lng,
      accuracyMeters: 50,
      fullAddress: place.fullAddress,
      city: place.city,
      country: place.country,
    });
    setCurrentStreet(place.streetLabel);
    setProfile((prev) => ({ ...prev, location: place.streetLabel }));
    if (firebaseUser) {
      updateUserPublicLocationAndBio(firebaseUser.uid, {
        street: place.streetLabel,
        city: place.city,
        country: place.country,
        lat: place.lat,
        lng: place.lng,
        gpsVerified: false,
      }).catch(() => {});
    }
    setLiveStatuses(getStreetLivePreset(place.streetLabel));
    setStreetPickerOpen(false);
    setCustomStreetInput('');
    setWorldSearchResults([]);
    showToast(`Location set to ${place.streetLabel}`);
  };

  const handleResetDemo = async () => {
    await clearAppState();
    const def = getDefaultState();
    setLocationMode('gps');
    setManualCoords(null);
    setCustomNeighbors([]);
    setCurrentStreet(def.currentStreet);
    setProfile(def.profile);
    setLiveStatuses(def.liveStatuses);
    setStories(def.stories);
    setPosts(def.posts);
    setHelpRequests(def.helpRequests);
    setChats(def.chats);
    setNotifications(def.notifications);
    setGallery(def.gallery);
    setSavedVault(def.savedVault);
    setActiveChatId(null);
    showToast('App restored to fresh Day-1 state');
  };

  if (loggedOut) {
    return (
      <div className="min-h-screen geofred-canvas flex items-center justify-center p-4">
        <div className="bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-sm rounded-2xl border border-black/8 dark:border-white/10 max-w-sm w-full p-6 text-center space-y-4 shadow-md">
          <div className="flex justify-center">
            <GeofredLogo size="lg" showTagline />
          </div>
          <h1 className="text-lg font-extrabold">
            Signed out of GEOFRED
          </h1>
          <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
            Your Trust Passport ({profile.trustScore} / 1000) &amp; Saved Place remain securely protected.
          </p>
          <button
            type="button"
            onClick={handleSignInWithGoogle}
            disabled={authLoading}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>{authLoading ? 'Signing in...' : 'Sign In with Google'}</span>
          </button>
          <button
            type="button"
            onClick={() => setLoggedOut(false)}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] text-xs font-bold cursor-pointer"
          >
            Continue Offline Preview
          </button>
        </div>
      </div>
    );
  }

  const navItems: { id: TabId; label: string; icon: typeof Home; badge?: number }[] =
    [
      { id: 'street', label: 'Street', icon: Home },
      { id: 'help', label: 'Help Me', icon: HandHelping },
      { id: 'post', label: 'Post', icon: Plus },
      { id: 'chat', label: 'Chat', icon: MessageCircle, badge: unreadChatCount },
      { id: 'profile', label: 'Profile', icon: User },
    ];

  return (
    <div className="min-h-screen geofred-canvas text-[#111111] dark:text-[#F5F5F5] pb-24 lg:pb-8 transition-colors">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 h-15 bg-white/92 dark:bg-[#16191B]/92 backdrop-blur-md border-b border-black/8 dark:border-white/10">
        <div className="max-w-7xl mx-auto h-full px-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('street')}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <GeofredLogo size="md" />
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {authReady && !firebaseUser ? (
              <button
                type="button"
                onClick={handleSignInWithGoogle}
                disabled={authLoading}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>{authLoading ? 'Signing in...' : 'Sign In'}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setNearbyFinderOpen(true)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Near Me</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSearchOpen((v) => !v);
                setBellOpen(false);
              }}
              aria-label="Search GEOFRED"
              className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-[#F5F5F5] dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setBellOpen((v) => !v);
                setSearchOpen(false);
                setNotifications((prev) =>
                  prev.map((n) => ({ ...n, unread: false }))
                );
              }}
              aria-label="Notifications"
              className="relative min-h-[44px] min-w-[44px] rounded-xl hover:bg-[#F5F5F5] dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifCount > 0 && (
                <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#FFC700] text-[#111111] text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                  {unreadNotifCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Verified Identity Trust Callout when not signed in */}
      {authReady && !firebaseUser && (
        <div className="bg-[#E8F5E9] dark:bg-[#0A7A42]/20 border-b border-[#0A7A42]/20">
          <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#111111] dark:text-white">
              <ShieldCheck className="w-4 h-4 text-[#0A7A42] shrink-0" />
              <span>
                Sign in with Google to verify your Trust Passport, sync live street updates, and connect with real neighbors worldwide.
              </span>
            </div>
            <button
              type="button"
              onClick={handleSignInWithGoogle}
              disabled={authLoading}
              className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0A7A42] text-white font-extrabold text-xs cursor-pointer shrink-0"
            >
              {authLoading ? 'Connecting...' : 'Sign in with Google'}
            </button>
          </div>
        </div>
      )}

      {/* Global Search Drawer */}
      {searchOpen && (
        <div className="bg-white dark:bg-[#16191B] border-b border-black/8 dark:border-white/10">
          <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center gap-2">
            <Search className="w-4 h-4 text-[#666666] shrink-0" />
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (activeTab !== 'street') setActiveTab('street');
              }}
              placeholder="Search people, street, help, market price, photo, video..."
              className="flex-1 min-h-[40px] text-sm bg-transparent focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-bold text-[#0A7A42] px-2 py-1 cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              aria-label="Close search"
              className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-[#F5F5F5] dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Notifications Dropdown */}
      {bellOpen && (
        <div className="max-w-7xl mx-auto px-4 pt-3">
          <div className="bg-white dark:bg-[#16191B] rounded-2xl border border-black/10 dark:border-white/10 p-4 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold">Notifications</h2>
              <button
                type="button"
                onClick={() => setBellOpen(false)}
                className="text-xs font-bold text-[#0A7A42] cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="divide-y divide-black/6 dark:divide-white/8">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(n.targetTab);
                    setBellOpen(false);
                  }}
                  className="w-full text-left py-2.5 hover:bg-[#F5F5F5] dark:hover:bg-white/5 rounded-xl px-2 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{n.title}</span>
                    <span className="text-[11px] text-[#666666] dark:text-[#A1A1AA]">
                      {n.timeAgo}
                    </span>
                  </div>
                  <p className="text-xs text-[#555555] dark:text-[#A1A1AA] mt-0.5">
                    {n.detail}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Responsive Layout */}
      <div className="max-w-7xl mx-auto px-3 sm:px-4 pt-4 lg:grid lg:grid-cols-[230px_1fr] xl:grid-cols-[240px_1fr_300px] lg:gap-6 items-start">
        {/* Desktop Left Navigation Rail */}
        <aside className="hidden lg:flex flex-col gap-3 sticky top-20">
          <nav
            aria-label="Desktop primary navigation"
            className="bg-white dark:bg-[#16191B] rounded-2xl border border-black/8 dark:border-white/10 p-2 space-y-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#0A7A42] text-white'
                      : 'hover:bg-[#F5F5F5] dark:hover:bg-white/5'
                  }`}
                >
                  <span className="inline-flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span
                      className={`text-xs font-mono px-2 py-0.5 rounded-md tabular-nums ${
                        isActive
                          ? 'bg-white text-[#0A7A42]'
                          : 'bg-[#FFC700] text-[#111111]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="bg-[#FFC700] rounded-2xl p-4 text-[#111111] space-y-2">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span>TRUST PASSPORT 🌍</span>
              <ShieldCheck className="w-4 h-4" />
            </div>
            <p className="text-2xl font-extrabold font-mono tabular-nums">
              {profile.trustScore}{' '}
              <span className="text-xs font-bold opacity-75">/ 1000</span>
            </p>
            <p className="text-xs font-semibold">
              {profile.peopleHelped} helped · {gallery.length} saved memories
            </p>
          </div>
        </aside>

        {/* Main Active Tab Content */}
        <main className="min-w-0">
          {activeTab === 'street' && (
            <StreetPage
              currentStreet={currentStreet}
              locationMode={locationMode}
              onOpenStreetPicker={() => setStreetPickerOpen(true)}
              onOpenNearbyFinder={() => setNearbyFinderOpen(true)}
              onDetectGps={handleDetectGps}
              gpsActive={Boolean(userCoords)}
              gpsLoading={gpsLoading}
              gpsError={gpsError}
              gpsInfo={gpsInfo}
              nearbyPeople={nearbyPeople}
              liveStatuses={displayLiveStatuses}
              liveStreams={liveStreams}
              onOpenGoLive={() => setLiveModal({ mode: 'broadcast' })}
              onWatchStream={(streamId) =>
                setLiveModal({ mode: 'watch', streamId })
              }
              onDeleteStream={handleDeleteLiveStream}
              onPostLiveUpdate={handlePostLiveUpdate}
              stories={stories}
              onAddStory={handleAddStory}
              onDeleteStory={handleDeleteStory}
              posts={displayPosts}
              savedPostIds={displaySavedVault.map((s) => s.postId)}
              userTrustScore={profile.trustScore}
              userLanguage={profile.language}
              dataSaver={profile.dataSaver}
              onToggleLike={handleToggleLike}
              onToggleSavePost={handleToggleSavePost}
              onAddComment={handleAddComment}
              onDeleteComment={handleDeleteComment}
              onDeletePost={handleDeletePost}
              onHelpFromPost={handleHelpFromPost}
              onCallPerson={(type, name, avatarUrl, trustScore, phoneNumber) =>
                setActiveCall({ type, name, avatarUrl, trustScore, phoneNumber })
              }
              onOpenChatWithPerson={handleOpenChatWithPerson}
              onReportPost={handleReportPost}
              onSharePost={handleSharePost}
              onGoToPost={() => setActiveTab('post')}
              searchQuery={searchQuery}
            />
          )}

          {activeTab === 'help' && (
            <HelpMePage
              requests={displayHelps}
              currentStreet={currentStreet}
              userLanguage={profile.language}
              nearbyPeople={nearbyPeople}
              gpsActive={Boolean(userCoords)}
              gpsLoading={gpsLoading}
              onDetectGps={handleDetectGps}
              onOpenNearbyFinder={() => setNearbyFinderOpen(true)}
              onAcceptHelp={handleAcceptHelp}
              onCompleteHelp={handleCompleteHelp}
              onDeleteHelpRequest={handleDeleteHelpRequest}
              onOpenChatForHelp={handleOpenChatForHelp}
              onOpenChatWithPerson={handleOpenChatWithPerson}
              onCallHelper={(type, name, avatarUrl, trustScore, phoneNumber) =>
                setActiveCall({ type, name, avatarUrl, trustScore, phoneNumber })
              }
              onCreateHelpRequest={handleCreateHelpRequest}
            />
          )}

          {activeTab === 'post' && (
            <PostPage
              currentStreet={currentStreet}
              onCreatePost={handleCreatePost}
              onCreateHelpFromPost={handleCreateHelpRequest}
              onOpenGoLive={() => setLiveModal({ mode: 'broadcast' })}
            />
          )}

          {activeTab === 'chat' && (
            <ChatPage
              chats={displayChats}
              activeChatId={activeChatId}
              userLanguage={profile.language}
              currentStreet={currentStreet}
              gpsInfo={gpsInfo}
              nearbyPeople={nearbyPeople}
              onOpenNearbyFinder={() => setNearbyFinderOpen(true)}
              onOpenChatWithPerson={handleOpenChatWithPerson}
              onSelectChat={handleSelectChat}
              onSendMessage={handleSendChatMessage}
              onCreateNewChat={handleCreateNewChat}
              onPayForHelp={handlePayForHelp}
              onMarkChatWorkDone={handleMarkChatWorkDone}
              onStartCall={(type, name, avatarUrl, trustScore, phoneNumber) => {
                const matched = nearbyPeople.find(
                  (p) => p.name.toLowerCase() === name.toLowerCase()
                );
                setActiveCall({
                  type,
                  name,
                  avatarUrl,
                  trustScore,
                  phoneNumber: phoneNumber || matched?.phoneNumber,
                });
              }}
            />
          )}

          {activeTab === 'profile' && (
            <ProfilePage
              profile={profile}
              currentStreet={currentStreet}
              myPosts={displayPosts.filter((p) =>
                firebaseUser
                  ? p.authorUid === firebaseUser.uid || p.author === actorName
                  : p.author === actorName
              )}
              myHelps={displayHelps.filter((h) => h.status !== 'open')}
              gallery={gallery}
              savedVault={displaySavedVault}
              trustEvents={trustEvents}
              isSignedIn={Boolean(firebaseUser)}
              authEmail={firebaseUser?.email}
              onSignIn={handleSignInWithGoogle}
              onUpdateProfile={(patch) => {
                setProfile((prev) => ({ ...prev, ...patch }));
                if (firebaseUser) {
                  if (patch.bio !== undefined || patch.avatarUrl !== undefined || patch.name !== undefined) {
                    updateUserPublicLocationAndBio(firebaseUser.uid, {
                      displayName: patch.name,
                      bio: patch.bio,
                      avatarUrl: patch.avatarUrl,
                    }).catch(() => {});
                  }
                  if (
                    patch.language !== undefined ||
                    patch.dataSaver !== undefined ||
                    patch.darkMode !== undefined ||
                    patch.notificationsEnabled !== undefined
                  ) {
                    updateUserPrivatePrefs(firebaseUser.uid, {
                      language: patch.language,
                      dataSaver: patch.dataSaver,
                      darkMode: patch.darkMode,
                      notificationsEnabled: patch.notificationsEnabled,
                    }).catch(() => {});
                  }
                }
                if (patch.language) showToast(`Language switched to ${patch.language}`);
                if (patch.avatarUrl) showToast('Profile photo updated & saved!');
              }}
              onDeleteGalleryItem={handleDeleteGalleryItem}
              onDeletePost={handleDeletePost}
              onRemoveSavedItem={(saveId) => {
                setSavedVault((prev) => prev.filter((s) => s.id !== saveId));
                if (firebaseUser) {
                  removeFromCloudVault(firebaseUser.uid, saveId).catch(() => {});
                }
                showToast('Removed from Saved Place');
              }}
              onOpenStreetPicker={() => setStreetPickerOpen(true)}
              onResetDemo={handleResetDemo}
              onLogout={() => {
                signOutUser().catch(() => {});
                setLoggedOut(true);
              }}
            />
          )}
        </main>

        {/* Desktop Right Global Cities Rail */}
        <aside className="hidden xl:flex flex-col gap-4 sticky top-20">
          <div className="bg-white dark:bg-[#16191B] rounded-2xl border border-black/8 dark:border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold">Global Streets Live</h2>
              <Globe className="w-4 h-4 text-[#0A7A42]" />
            </div>
            <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
              Switch to any city in the world to see live street conditions.
            </p>
            <div className="divide-y divide-black/6 dark:divide-white/8">
              {STREETS_DIRECTORY.slice(0, 6).map((st) => {
                const selected = st.name === currentStreet;
                return (
                  <button
                    key={st.name}
                    type="button"
                    onClick={() => selectStreet(st.name)}
                    className="w-full text-left py-2.5 flex items-center justify-between gap-2 hover:bg-[#F5F5F5] dark:hover:bg-white/5 px-2 rounded-xl transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-bold truncate ${
                          selected ? 'text-[#0A7A42] dark:text-[#34D399]' : ''
                        }`}
                      >
                        {st.name}
                      </p>
                      <p className="text-[11px] text-[#666666] dark:text-[#A1A1AA]">
                        {st.country} · {st.activeHelpers} helpers
                      </p>
                    </div>
                    {selected && (
                      <span className="text-[11px] font-extrabold text-[#0A7A42] shrink-0">
                        Live
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white dark:bg-[#16191B] rounded-2xl border border-black/8 dark:border-white/10 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold">Trust Score System</span>
              <TrustBadge score={profile.trustScore} compact />
            </div>
            <ul className="text-xs text-[#555555] dark:text-[#A1A1AA] space-y-1.5">
              <li>Every user starts with 100 Trust</li>
              <li>+10 when you complete Help</li>
              <li>+5 for verified Live Street updates</li>
              <li>-20 when flagged for scam / lie</li>
            </ul>
          </div>
        </aside>
      </div>

      {/* Bottom 5-Tab Navigation (Mobile) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-md border-t border-black/10 dark:border-white/10 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            if (item.id === 'post') {
              return (
                <div key={item.id} className="flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => setActiveTab('post')}
                    aria-label="Create post"
                    className="w-13 h-13 -mt-3 rounded-full bg-[#0A7A42] hover:bg-[#075D32] active:scale-95 text-white flex items-center justify-center shadow-lg border-4 border-[#F5F5F5] dark:border-[#0D0F10] transition-transform cursor-pointer"
                  >
                    <Plus className="w-6 h-6" strokeWidth={2.6} />
                  </button>
                </div>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#0A7A42] dark:text-[#34D399]'
                    : 'text-[#555555] dark:text-[#A1A1AA]'
                }`}
              >
                <span className="relative">
                  <Icon className="w-5 h-5" strokeWidth={isActive ? 2.4 : 1.9} />
                  {item.badge ? (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FFC700] text-[#111111] text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </span>
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Change Street Global Modal */}
      {streetPickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Change Street"
        >
          <div className="bg-white dark:bg-[#16191B] w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="w-10 h-1.5 bg-black/15 dark:bg-white/20 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold">Search Any Location 🌍</h3>
                <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                  Use your real GPS or search any street, town, or city worldwide
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStreetPickerOpen(false)}
                aria-label="Close street picker"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleDetectGps}
              disabled={gpsLoading}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#FFC700] text-[#111111] font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <MapPin className="w-4 h-4 shrink-0" />
              <span>
                {gpsLoading
                  ? 'Finding your real location...'
                  : 'Use My Real Current Location (GPS)'}
              </span>
            </button>

            {/* Live Global Address Search */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (worldSearchResults.length > 0) {
                  selectWorldPlace(worldSearchResults[0]);
                  return;
                }
                if (!customStreetInput.trim()) return;
                selectStreet(customStreetInput.trim());
              }}
              className="space-y-2"
            >
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={customStreetInput}
                    onChange={(e) => setCustomStreetInput(e.target.value)}
                    placeholder="Search any street, city, or country in the world..."
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm focus:outline-none focus:border-[#0A7A42]"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0A7A42] text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Use
                </button>
              </div>

              {worldSearching && (
                <p className="text-xs text-[#0A7A42] font-semibold px-1">
                  Searching worldwide map...
                </p>
              )}

              {worldSearchResults.length > 0 && (
                <div className="space-y-1.5 bg-[#F5F5F5] dark:bg-[#22262A] p-2 rounded-xl border border-black/8 dark:border-white/10">
                  <p className="text-[11px] font-extrabold text-[#0A7A42] px-1">
                    Tap a real place from the world map:
                  </p>
                  {worldSearchResults.map((place, idx) => (
                    <button
                      key={`${place.lat}-${place.lng}-${idx}`}
                      type="button"
                      onClick={() => selectWorldPlace(place)}
                      className="w-full text-left px-3 py-2 rounded-xl bg-white dark:bg-[#16191B] hover:border-[#0A7A42] border border-black/6 dark:border-white/10 flex items-start justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">
                          {place.streetLabel}
                        </p>
                        <p className="text-[11px] text-[#555555] dark:text-[#A1A1AA] truncate">
                          {place.fullAddress}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono text-[#0A7A42] shrink-0">
                        {place.lat.toFixed(2)}, {place.lng.toFixed(2)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </form>

            <div className="space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#555555] dark:text-[#A1A1AA]">
                Popular World Cities
              </p>
              {STREETS_DIRECTORY.map((st) => {
                const active = st.name === currentStreet;
                return (
                  <button
                    key={st.name}
                    type="button"
                    onClick={() => selectStreet(st.name)}
                    className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#0A7A42] bg-[#0A7A42]/12'
                        : 'border-black/10 dark:border-white/10 bg-[#F5F5F5] dark:bg-[#22262A]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MapPin className="w-4 h-4 text-[#0A7A42] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">{st.name}</p>
                        <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                          {st.country} · {st.activeHelpers} active helpers
                        </p>
                      </div>
                    </div>
                    {active && (
                      <span className="text-xs font-extrabold text-[#0A7A42] shrink-0">
                        Live
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Nearby People Finder Modal */}
      {nearbyFinderOpen && (
        <NearbyPeopleModal
          currentStreet={currentStreet}
          people={nearbyPeople}
          gpsActive={Boolean(userCoords)}
          gpsLoading={gpsLoading}
          gpsError={gpsError}
          gpsInfo={gpsInfo}
          onDetectGps={handleDetectGps}
          onStartCall={(type, name, avatarUrl, trustScore, phoneNumber) =>
            setActiveCall({ type, name, avatarUrl, trustScore, phoneNumber })
          }
          onOpenChatWithPerson={handleOpenChatWithPerson}
          onAddNeighbor={handleAddNeighbor}
          onClose={() => setNearbyFinderOpen(false)}
        />
      )}

      {/* Live Stream Studio / Watch Modal */}
      {liveModal && (
        <LiveStreamModal
          mode={liveModal.mode}
          currentStreet={currentStreet}
          hostName={actorName}
          hostInitials={actorInitials}
          hostAvatarUrl={profile.avatarUrl}
          trustScore={profile.trustScore}
          watchStream={
            liveModal.mode === 'watch'
              ? liveStreams.find((s) => s.id === liveModal.streamId) || null
              : null
          }
          onStartStream={handleStartLiveStream}
          onFinishStream={handleFinishLiveStream}
          onAddWatchComment={handleAddLiveStreamComment}
          onLikeWatchStream={handleLikeLiveStream}
          onDeleteStream={handleDeleteLiveStream}
          onSnapPhotoDuringStream={handleSnapPhotoDuringStream}
          onClose={() => setLiveModal(null)}
        />
      )}

      {/* Voice / Video Call Screen */}
      {activeCall && (
        <CallOverlay
          type={activeCall.type}
          name={activeCall.name}
          avatarUrl={activeCall.avatarUrl}
          trustScore={activeCall.trustScore}
          phoneNumber={activeCall.phoneNumber}
          onEndCall={() => {
            setActiveCall(null);
            showToast('Call ended');
          }}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#111111] dark:bg-white text-white dark:text-[#111111] text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl shadow-lg max-w-[90vw] text-center"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
