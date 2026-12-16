import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, User, db, handleFirestoreError } from '../firebase';
import {
  ChatMessage,
  ChatThread,
  HelpRequest,
  LanguageOption,
  LiveCategory,
  NearbyPerson,
  SavedVaultItem,
  StreetPost,
  TrustEventItem,
  UserProfile,
} from '../types';
import { computeDistanceKm } from '../utils/deviceMedia';

export function slugifyFirestoreId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || 'id').slice(0, 128);
}

function clampStr(val: string | undefined, max: number, fallback = ''): string {
  const trimmed = (val || fallback).trim();
  if (!trimmed) return fallback.slice(0, max);
  return trimmed.slice(0, max);
}

function safeShortUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2000) return undefined;
  return trimmed;
}

export function getInitialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase().slice(0, 4);
}

export function formatTimeAgo(ts: unknown): string {
  if (!ts) return 'Just now';
  let date: Date | null = null;
  if (ts instanceof Timestamp) {
    date = ts.toDate();
  } else if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    date = (ts as { toDate: () => Date }).toDate();
  }
  if (!date) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function getTimestampMillis(ts: unknown): number {
  if (!ts) return Date.now();
  if (ts instanceof Timestamp) return ts.toMillis();
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export interface LoadedUserProfiles {
  publicProfile: UserProfile;
  shareLocation: boolean;
  gpsVerified: boolean;
}

export async function ensureUserProfiles(
  user: User,
  defaults: {
    street: string;
    city?: string;
    country?: string;
    lat?: number;
    lng?: number;
    gpsVerified: boolean;
    language: LanguageOption;
    dataSaver: boolean;
    darkMode: boolean;
    notificationsEnabled: boolean;
  }
): Promise<LoadedUserProfiles> {
  const uid = slugifyFirestoreId(user.uid);
  const pubRef = doc(db, 'usersPublic', uid);
  const privRef = doc(db, 'usersPrivate', uid);

  let pubSnap;
  try {
    pubSnap = await getDoc(pubRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usersPublic/${uid}`);
  }

  let privSnap;
  try {
    privSnap = await getDoc(privRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usersPrivate/${uid}`);
  }

  const fallbackName = clampStr(user.displayName || user.email?.split('@')[0], 80, 'GEOFRED Neighbor');
  const initials = getInitialsFromName(fallbackName);
  const shortPhoto = safeShortUrl(user.photoURL || undefined);

  if (!pubSnap.exists()) {
    const newPub: Record<string, unknown> = {
      uid,
      displayName: fallbackName,
      initials,
      bio: 'Verified GEOFRED neighbor. Sharing real street truth.',
      skill: 'Street Neighbor & Helper',
      street: clampStr(defaults.street, 160, 'Detecting your real location...'),
      gpsVerified: defaults.gpsVerified,
      shareLocation: true,
      trustScore: 100,
      peopleHelped: 0,
      liveUpdates: 0,
      moneyEarned: 0,
      online: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (shortPhoto) newPub.avatarUrl = shortPhoto;
    if (defaults.city) newPub.city = clampStr(defaults.city, 100);
    if (defaults.country) newPub.country = clampStr(defaults.country, 100);
    if (typeof defaults.lat === 'number') newPub.lat = defaults.lat;
    if (typeof defaults.lng === 'number') newPub.lng = defaults.lng;

    try {
      await setDoc(pubRef, newPub);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `usersPublic/${uid}`);
    }
  }

  if (!privSnap.exists()) {
    const newPriv: Record<string, unknown> = {
      uid,
      language: defaults.language,
      dataSaver: defaults.dataSaver,
      darkMode: defaults.darkMode,
      notificationsEnabled: defaults.notificationsEnabled,
      updatedAt: serverTimestamp(),
    };
    if (user.email) newPriv.email = clampStr(user.email, 180);

    try {
      await setDoc(privRef, newPriv);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `usersPrivate/${uid}`);
    }
  }

  const latestPub = pubSnap.exists() ? pubSnap.data() : null;
  const latestPriv = privSnap.exists() ? privSnap.data() : null;

  return {
    publicProfile: {
      uid,
      name: (latestPub?.displayName as string) || fallbackName,
      location: (latestPub?.street as string) || defaults.street,
      bio: (latestPub?.bio as string) || 'Verified GEOFRED neighbor. Sharing real street truth.',
      avatarUrl: (latestPub?.avatarUrl as string) || shortPhoto || '',
      trustScore: typeof latestPub?.trustScore === 'number' ? latestPub.trustScore : 100,
      peopleHelped: typeof latestPub?.peopleHelped === 'number' ? latestPub.peopleHelped : 0,
      liveUpdates: typeof latestPub?.liveUpdates === 'number' ? latestPub.liveUpdates : 0,
      moneyEarned: typeof latestPub?.moneyEarned === 'number' ? latestPub.moneyEarned : 0,
      language: (latestPriv?.language as LanguageOption) || defaults.language,
      dataSaver: typeof latestPriv?.dataSaver === 'boolean' ? latestPriv.dataSaver : defaults.dataSaver,
      darkMode: typeof latestPriv?.darkMode === 'boolean' ? latestPriv.darkMode : defaults.darkMode,
      notificationsEnabled:
        typeof latestPriv?.notificationsEnabled === 'boolean'
          ? latestPriv.notificationsEnabled
          : defaults.notificationsEnabled,
    },
    shareLocation: typeof latestPub?.shareLocation === 'boolean' ? latestPub.shareLocation : true,
    gpsVerified: typeof latestPub?.gpsVerified === 'boolean' ? latestPub.gpsVerified : defaults.gpsVerified,
  };
}

export async function updateUserPublicLocationAndBio(
  uid: string,
  patch: {
    displayName?: string;
    bio?: string;
    avatarUrl?: string;
    street?: string;
    city?: string;
    country?: string;
    lat?: number;
    lng?: number;
    gpsVerified?: boolean;
    shareLocation?: boolean;
    online?: boolean;
  }
): Promise<void> {
  const safeUid = slugifyFirestoreId(uid);
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.displayName !== undefined) {
    updateData.displayName = clampStr(patch.displayName, 80, 'Neighbor');
    updateData.initials = getInitialsFromName(patch.displayName);
  }
  if (patch.bio !== undefined) updateData.bio = clampStr(patch.bio, 280);
  if (patch.avatarUrl !== undefined) {
    const shortUrl = safeShortUrl(patch.avatarUrl);
    if (shortUrl) updateData.avatarUrl = shortUrl;
  }
  if (patch.street !== undefined) updateData.street = clampStr(patch.street, 160, 'World');
  if (patch.city !== undefined && patch.city.trim()) updateData.city = clampStr(patch.city, 100);
  if (patch.country !== undefined && patch.country.trim()) updateData.country = clampStr(patch.country, 100);
  if (typeof patch.lat === 'number' && patch.lat >= -90 && patch.lat <= 90) updateData.lat = patch.lat;
  if (typeof patch.lng === 'number' && patch.lng >= -180 && patch.lng <= 180) updateData.lng = patch.lng;
  if (typeof patch.gpsVerified === 'boolean') updateData.gpsVerified = patch.gpsVerified;
  if (typeof patch.shareLocation === 'boolean') updateData.shareLocation = patch.shareLocation;
  if (typeof patch.online === 'boolean') updateData.online = patch.online;

  try {
    await updateDoc(doc(db, 'usersPublic', safeUid), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `usersPublic/${safeUid}`);
  }
}

export async function updateUserPrivatePrefs(
  uid: string,
  patch: {
    language?: LanguageOption;
    dataSaver?: boolean;
    darkMode?: boolean;
    notificationsEnabled?: boolean;
    phoneNumber?: string;
  }
): Promise<void> {
  const safeUid = slugifyFirestoreId(uid);
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.language !== undefined) updateData.language = patch.language;
  if (typeof patch.dataSaver === 'boolean') updateData.dataSaver = patch.dataSaver;
  if (typeof patch.darkMode === 'boolean') updateData.darkMode = patch.darkMode;
  if (typeof patch.notificationsEnabled === 'boolean') {
    updateData.notificationsEnabled = patch.notificationsEnabled;
  }
  if (patch.phoneNumber !== undefined) {
    updateData.phoneNumber = clampStr(patch.phoneNumber, 40);
  }

  try {
    await updateDoc(doc(db, 'usersPrivate', safeUid), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `usersPrivate/${safeUid}`);
  }
}

export async function awardOwnTrustEvent(params: {
  uid: string;
  delta: 5 | 10;
  reason: string;
  street: string;
  currentTrustScore: number;
  currentLiveUpdates: number;
  currentPeopleHelped: number;
  currentMoneyEarned: number;
  addLiveUpdate?: number;
  addPeopleHelped?: number;
  addMoneyEarned?: number;
}): Promise<void> {
  const safeUid = slugifyFirestoreId(params.uid);
  const nextTrust = Math.min(1000, params.currentTrustScore + params.delta);
  const eventId = slugifyFirestoreId(`te_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

  try {
    await updateDoc(doc(db, 'usersPublic', safeUid), {
      trustScore: nextTrust,
      liveUpdates: params.currentLiveUpdates + (params.addLiveUpdate || 0),
      peopleHelped: params.currentPeopleHelped + (params.addPeopleHelped || 0),
      moneyEarned: params.currentMoneyEarned + Math.min(1000000, Math.max(0, params.addMoneyEarned || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `usersPublic/${safeUid}`);
  }

  try {
    await setDoc(doc(db, 'trustEvents', eventId), {
      id: eventId,
      targetUid: safeUid,
      actorUid: safeUid,
      delta: params.delta,
      reason: clampStr(params.reason, 240, 'Verified community contribution'),
      street: clampStr(params.street, 160),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `trustEvents/${eventId}`);
  }
}

export function subscribePublicNeighbors(
  currentUid: string,
  userCoords: { lat: number; lng: number } | null,
  onNeighbors: (people: NearbyPerson[]) => void
): () => void {
  const q = query(
    collection(db, 'usersPublic'),
    where('shareLocation', '==', true),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: NearbyPerson[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const uid = String(d.uid || docSnap.id);
        if (uid === currentUid) return;
        const lat = typeof d.lat === 'number' ? d.lat : 0;
        const lng = typeof d.lng === 'number' ? d.lng : 0;
        const dist =
          userCoords && (lat !== 0 || lng !== 0)
            ? Math.max(0.1, computeDistanceKm(userCoords.lat, userCoords.lng, lat, lng))
            : 999;

        list.push({
          id: uid,
          uid,
          name: String(d.displayName || 'Neighbor'),
          initials: String(d.initials || 'N'),
          avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : undefined,
          trustScore: typeof d.trustScore === 'number' ? d.trustScore : 100,
          street: String(d.street || 'Unknown Street'),
          skill: String(d.skill || 'Street Neighbor'),
          distanceKm: dist,
          online: Boolean(d.online),
          verifiedHelper: true,
          gpsVerified: Boolean(d.gpsVerified),
          lat,
          lng,
        });
      });
      list.sort((a, b) => a.distanceKm - b.distanceKm);
      onNeighbors(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'usersPublic')
  );
}

export function subscribeStreetStatusesForStreet(
  streetName: string,
  onStatusMap: (
    updates: Partial<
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
  ) => void
): () => void {
  const streetKey = slugifyFirestoreId(streetName.toLowerCase());
  const categories: LiveCategory[] = ['light', 'fuel', 'market', 'traffic'];
  const currentMap: Partial<
    Record<
      LiveCategory,
      {
        statusText: string;
        isPositive: boolean;
        updatedBy: string;
        updatedAgo: string;
      }
    >
  > = {};

  const unsubs = categories.map((category) => {
    const statusId = slugifyFirestoreId(`${streetKey}_${category}`);
    return onSnapshot(
      doc(db, 'streetStatuses', statusId),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          currentMap[category] = {
            statusText: String(d.statusText || ''),
            isPositive: Boolean(d.isPositive),
            updatedBy: String(d.reporterName || 'Neighbor'),
            updatedAgo: formatTimeAgo(d.updatedAt),
          };
        } else {
          delete currentMap[category];
        }
        onStatusMap({ ...currentMap });
      },
      (error) => handleFirestoreError(error, OperationType.GET, `streetStatuses/${statusId}`)
    );
  });

  return () => unsubs.forEach((u) => u());
}

export async function upsertStreetStatusReport(params: {
  streetName: string;
  category: LiveCategory;
  statusText: string;
  isPositive: boolean;
  reporterUid: string;
  reporterName: string;
  gpsVerified: boolean;
}): Promise<void> {
  const streetKey = slugifyFirestoreId(params.streetName.toLowerCase());
  const statusId = slugifyFirestoreId(`${streetKey}_${params.category}`);
  const ref = doc(db, 'streetStatuses', statusId);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `streetStatuses/${statusId}`);
  }

  try {
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: statusId,
        streetKey,
        streetName: clampStr(params.streetName, 160, 'World'),
        category: params.category,
        statusText: clampStr(params.statusText, 240, 'Updated'),
        isPositive: params.isPositive,
        reporterUid: slugifyFirestoreId(params.reporterUid),
        reporterName: clampStr(params.reporterName, 80, 'Neighbor'),
        gpsVerified: params.gpsVerified,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        statusText: clampStr(params.statusText, 240, 'Updated'),
        isPositive: params.isPositive,
        reporterUid: slugifyFirestoreId(params.reporterUid),
        reporterName: clampStr(params.reporterName, 80, 'Neighbor'),
        gpsVerified: params.gpsVerified,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `streetStatuses/${statusId}`);
  }
}

export function subscribePostsFeed(
  onPosts: (posts: StreetPost[]) => void
): () => void {
  const q = query(
    collection(db, 'posts'),
    where('scope', 'in', ['street', 'world']),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: Array<{ post: StreetPost; ms: number }> = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const post: StreetPost = {
          id: String(d.id || docSnap.id),
          authorUid: String(d.authorUid || ''),
          author: String(d.author || 'Neighbor'),
          authorInitials: String(d.authorInitials || 'N'),
          avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : undefined,
          trustScore: typeof d.trustScore === 'number' ? d.trustScore : 100,
          timeAgo: formatTimeAgo(d.createdAt),
          street: String(d.street || 'Unknown Street'),
          scope: d.scope === 'world' ? 'world' : 'street',
          type: (d.type as StreetPost['type']) || 'text',
          originalLanguage: String(d.originalLanguage || 'English'),
          content: String(d.content || ''),
          photoFilter: typeof d.photoFilter === 'string' ? d.photoFilter : undefined,
          voiceDuration: typeof d.voiceDuration === 'string' ? d.voiceDuration : undefined,
          videoDuration: typeof d.videoDuration === 'string' ? d.videoDuration : undefined,
          likes: typeof d.likesCount === 'number' ? d.likesCount : 0,
          comments: [],
        };
        items.push({ post, ms: getTimestampMillis(d.createdAt) });
      });
      items.sort((a, b) => b.ms - a.ms);
      onPosts(items.map((x) => x.post));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'posts')
  );
}

export async function publishPostToCloud(params: {
  id: string;
  authorUid: string;
  author: string;
  avatarUrl?: string;
  trustScore: number;
  street: string;
  scope: 'street' | 'world';
  type: 'voice' | 'photo' | 'video' | 'text';
  originalLanguage: string;
  content: string;
  gpsVerified: boolean;
  lat?: number;
  lng?: number;
  photoFilter?: string;
  voiceDuration?: string;
  videoDuration?: string;
}): Promise<void> {
  const postId = slugifyFirestoreId(params.id);
  const data: Record<string, unknown> = {
    id: postId,
    authorUid: slugifyFirestoreId(params.authorUid),
    author: clampStr(params.author, 80, 'Neighbor'),
    authorInitials: getInitialsFromName(params.author),
    trustScore: Math.min(1000, Math.max(0, params.trustScore)),
    street: clampStr(params.street, 160, 'World'),
    scope: params.scope,
    type: params.type,
    originalLanguage: clampStr(params.originalLanguage, 40, 'English'),
    content: clampStr(params.content, 2000, 'Street update'),
    gpsVerified: params.gpsVerified,
    likesCount: 0,
    reportsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const shortAvatar = safeShortUrl(params.avatarUrl);
  if (shortAvatar) data.avatarUrl = shortAvatar;
  if (typeof params.lat === 'number' && params.lat >= -90 && params.lat <= 90) data.lat = params.lat;
  if (typeof params.lng === 'number' && params.lng >= -180 && params.lng <= 180) data.lng = params.lng;
  if (params.photoFilter) data.photoFilter = clampStr(params.photoFilter, 120);
  if (params.voiceDuration) data.voiceDuration = clampStr(params.voiceDuration, 16);
  if (params.videoDuration) data.videoDuration = clampStr(params.videoDuration, 16);

  try {
    await setDoc(doc(db, 'posts', postId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${postId}`);
  }
}

export async function deletePostFromCloud(postId: string): Promise<void> {
  const safeId = slugifyFirestoreId(postId);
  try {
    await deleteDoc(doc(db, 'posts', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${safeId}`);
  }
}

export async function toggleLikePostInCloud(
  postId: string,
  uid: string,
  currentlyLiked: boolean,
  currentLikesCount: number
): Promise<void> {
  const safePostId = slugifyFirestoreId(postId);
  const safeUid = slugifyFirestoreId(uid);
  const postRef = doc(db, 'posts', safePostId);
  const likeRef = doc(db, 'posts', safePostId, 'likes', safeUid);
  const batch = writeBatch(db);

  if (currentlyLiked) {
    batch.delete(likeRef);
    batch.update(postRef, {
      likesCount: Math.max(0, currentLikesCount - 1),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(likeRef, {
      uid: safeUid,
      postId: safePostId,
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, {
      likesCount: currentLikesCount + 1,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${safePostId}`);
  }
}

export async function addCommentToCloud(params: {
  postId: string;
  commentId: string;
  authorUid: string;
  author: string;
  trustScore: number;
  text: string;
  voiceDuration?: string;
}): Promise<void> {
  const safePostId = slugifyFirestoreId(params.postId);
  const safeCommentId = slugifyFirestoreId(params.commentId);
  const data: Record<string, unknown> = {
    id: safeCommentId,
    postId: safePostId,
    authorUid: slugifyFirestoreId(params.authorUid),
    author: clampStr(params.author, 80, 'Neighbor'),
    trustScore: Math.min(1000, Math.max(0, params.trustScore)),
    text: clampStr(params.text, 1000, 'Comment'),
    createdAt: serverTimestamp(),
  };
  if (params.voiceDuration) {
    data.voiceDuration = clampStr(params.voiceDuration, 16);
  }

  try {
    await setDoc(doc(db, 'posts', safePostId, 'comments', safeCommentId), data);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `posts/${safePostId}/comments/${safeCommentId}`
    );
  }
}

export async function reportPostWithTrustPenalty(params: {
  postId: string;
  reporterUid: string;
  authorUid: string;
  currentReportsCount: number;
  authorCurrentTrustScore: number;
  reason: string;
  street: string;
}): Promise<void> {
  const safePostId = slugifyFirestoreId(params.postId);
  const safeReporterUid = slugifyFirestoreId(params.reporterUid);
  const safeAuthorUid = slugifyFirestoreId(params.authorUid);

  const batch = writeBatch(db);
  batch.set(doc(db, 'posts', safePostId, 'reports', safeReporterUid), {
    uid: safeReporterUid,
    postId: safePostId,
    reason: clampStr(params.reason, 240, 'Reported false or misleading update'),
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'posts', safePostId), {
    reportsCount: params.currentReportsCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `posts/${safePostId}/reports/${safeReporterUid}`);
  }

  if (safeAuthorUid && safeAuthorUid !== safeReporterUid) {
    const nextTrust =
      params.authorCurrentTrustScore >= 20 ? params.authorCurrentTrustScore - 20 : 0;
    try {
      await updateDoc(doc(db, 'usersPublic', safeAuthorUid), {
        trustScore: nextTrust,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `usersPublic/${safeAuthorUid}`);
    }

    const eventId = slugifyFirestoreId(`te_rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    try {
      await setDoc(doc(db, 'trustEvents', eventId), {
        id: eventId,
        targetUid: safeAuthorUid,
        actorUid: safeReporterUid,
        delta: -20,
        reason: clampStr(params.reason, 240, 'Community false report penalty'),
        street: clampStr(params.street, 160),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `trustEvents/${eventId}`);
    }
  }
}

export function subscribeHelpRequestsFeed(
  onHelps: (reqs: HelpRequest[]) => void
): () => void {
  const q = query(
    collection(db, 'helpRequests'),
    where('status', 'in', ['open', 'accepted', 'completed']),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: Array<{ req: HelpRequest; ms: number }> = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const req: HelpRequest = {
          id: String(d.id || docSnap.id),
          posterUid: String(d.posterUid || ''),
          poster: String(d.poster || 'Neighbor'),
          posterInitials: String(d.posterInitials || 'N'),
          avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : undefined,
          trustScore: typeof d.trustScore === 'number' ? d.trustScore : 100,
          location: String(d.location || 'Street'),
          distance: 'Nearby',
          description: String(d.description || ''),
          amountNaira: typeof d.amountNaira === 'number' ? d.amountNaira : 0,
          status: (d.status as HelpRequest['status']) || 'open',
          helperUid: typeof d.helperUid === 'string' ? d.helperUid : undefined,
          helperName: typeof d.helperName === 'string' ? d.helperName : undefined,
          timeAgo: formatTimeAgo(d.createdAt),
        };
        items.push({ req, ms: getTimestampMillis(d.createdAt) });
      });
      items.sort((a, b) => b.ms - a.ms);
      onHelps(items.map((x) => x.req));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'helpRequests')
  );
}

export async function createHelpRequestInCloud(params: {
  id: string;
  posterUid: string;
  poster: string;
  avatarUrl?: string;
  trustScore: number;
  location: string;
  lat?: number;
  lng?: number;
  description: string;
  amountNaira: number;
}): Promise<void> {
  const reqId = slugifyFirestoreId(params.id);
  const data: Record<string, unknown> = {
    id: reqId,
    posterUid: slugifyFirestoreId(params.posterUid),
    poster: clampStr(params.poster, 80, 'Neighbor'),
    posterInitials: getInitialsFromName(params.poster),
    trustScore: Math.min(1000, Math.max(0, params.trustScore)),
    location: clampStr(params.location, 160, 'World'),
    description: clampStr(params.description, 1000, 'Need street help'),
    amountNaira: Math.min(100000000, Math.max(0, Math.round(params.amountNaira))),
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const shortAvatar = safeShortUrl(params.avatarUrl);
  if (shortAvatar) data.avatarUrl = shortAvatar;
  if (typeof params.lat === 'number' && params.lat >= -90 && params.lat <= 90) data.lat = params.lat;
  if (typeof params.lng === 'number' && params.lng >= -180 && params.lng <= 180) data.lng = params.lng;

  try {
    await setDoc(doc(db, 'helpRequests', reqId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `helpRequests/${reqId}`);
  }
}

export async function acceptHelpRequestInCloud(
  requestId: string,
  helperUid: string,
  helperName: string
): Promise<void> {
  const safeId = slugifyFirestoreId(requestId);
  try {
    await updateDoc(doc(db, 'helpRequests', safeId), {
      status: 'accepted',
      helperUid: slugifyFirestoreId(helperUid),
      helperName: clampStr(helperName, 80, 'Helper'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `helpRequests/${safeId}`);
  }
}

export async function completeHelpRequestInCloud(requestId: string): Promise<void> {
  const safeId = slugifyFirestoreId(requestId);
  try {
    await updateDoc(doc(db, 'helpRequests', safeId), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `helpRequests/${safeId}`);
  }
}

export async function deleteHelpRequestInCloud(requestId: string): Promise<void> {
  const safeId = slugifyFirestoreId(requestId);
  try {
    await deleteDoc(doc(db, 'helpRequests', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `helpRequests/${safeId}`);
  }
}

export function getDeterministicChatId(uidA: string, uidB: string): string {
  const sorted = [slugifyFirestoreId(uidA), slugifyFirestoreId(uidB)].sort();
  return slugifyFirestoreId(`chat_${sorted[0]}__${sorted[1]}`);
}

export function subscribeUserChats(
  currentUid: string,
  onChats: (threads: ChatThread[]) => void
): () => void {
  const safeUid = slugifyFirestoreId(currentUid);
  const q = query(
    collection(db, 'chats'),
    where('participants', 'array-contains', safeUid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: Array<{ thread: ChatThread; ms: number }> = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const participants: string[] = Array.isArray(d.participants)
          ? d.participants.map(String)
          : [];
        const otherUid = participants.find((p) => p !== safeUid) || participants[0] || '';
        const namesMap = (d.participantNames || {}) as Record<string, string>;
        const otherName = namesMap[otherUid] || 'GEOFRED Neighbor';
        const thread: ChatThread = {
          id: String(d.id || docSnap.id),
          otherUid,
          name: otherName,
          initials: getInitialsFromName(otherName),
          trustScore: 100,
          lastMessage: String(d.lastMessage || ''),
          timeAgo: formatTimeAgo(d.updatedAt),
          unreadCount: 0,
          online: true,
          helpRequestId: typeof d.helpRequestId === 'string' ? d.helpRequestId : undefined,
          helpTitle: typeof d.helpTitle === 'string' ? d.helpTitle : undefined,
          helpAmountNaira: typeof d.helpAmountNaira === 'number' ? d.helpAmountNaira : undefined,
          helpPaid: Boolean(d.helpPaid),
          helpDone: Boolean(d.helpDone),
          messages: [],
        };
        items.push({ thread, ms: getTimestampMillis(d.updatedAt) });
      });
      items.sort((a, b) => b.ms - a.ms);
      onChats(items.map((x) => x.thread));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'chats')
  );
}

export function subscribeChatMessages(
  chatId: string,
  currentUid: string,
  onMessages: (msgs: ChatMessage[]) => void
): () => void {
  const safeChatId = slugifyFirestoreId(chatId);
  const safeUid = slugifyFirestoreId(currentUid);
  const q = query(
    collection(db, 'chats', safeChatId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs: ChatMessage[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const kind = String(d.kind || 'text');
        const senderUid = String(d.senderUid || '');
        msgs.push({
          id: String(d.id || docSnap.id),
          senderUid,
          sender:
            kind === 'system'
              ? 'system'
              : senderUid === safeUid
                ? 'me'
                : 'them',
          text: typeof d.text === 'string' ? d.text : undefined,
          locationLabel: typeof d.locationLabel === 'string' ? d.locationLabel : undefined,
          lat: typeof d.lat === 'number' ? d.lat : undefined,
          lng: typeof d.lng === 'number' ? d.lng : undefined,
          isVoiceNote: kind === 'voice',
          voiceDuration: typeof d.voiceDuration === 'string' ? d.voiceDuration : undefined,
          documentName: typeof d.documentName === 'string' ? d.documentName : undefined,
          time: formatTimeAgo(d.createdAt),
        });
      });
      onMessages(msgs);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `chats/${safeChatId}/messages`)
  );
}

export async function ensureChatThreadInCloud(params: {
  myUid: string;
  myName: string;
  otherUid: string;
  otherName: string;
  initialMessage?: string;
  helpRequestId?: string;
  helpTitle?: string;
  helpAmountNaira?: number;
}): Promise<string> {
  const safeMyUid = slugifyFirestoreId(params.myUid);
  const safeOtherUid = slugifyFirestoreId(params.otherUid);
  const chatId = getDeterministicChatId(safeMyUid, safeOtherUid);
  const chatRef = doc(db, 'chats', chatId);

  let snap;
  try {
    snap = await getDoc(chatRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `chats/${chatId}`);
  }

  if (!snap.exists()) {
    const participants = [safeMyUid, safeOtherUid].sort();
    const data: Record<string, unknown> = {
      id: chatId,
      participants,
      participantNames: {
        [safeMyUid]: clampStr(params.myName, 80, 'Neighbor'),
        [safeOtherUid]: clampStr(params.otherName, 80, 'Neighbor'),
      },
      lastMessage: clampStr(params.initialMessage, 500, 'Started conversation'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.helpRequestId) data.helpRequestId = slugifyFirestoreId(params.helpRequestId);
    if (params.helpTitle) data.helpTitle = clampStr(params.helpTitle, 120);
    if (typeof params.helpAmountNaira === 'number') {
      data.helpAmountNaira = Math.max(0, Math.round(params.helpAmountNaira));
      data.helpPaid = false;
      data.helpDone = false;
    }

    try {
      await setDoc(chatRef, data);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `chats/${chatId}`);
    }
  }
  return chatId;
}

export async function sendChatMessageInCloud(params: {
  chatId: string;
  messageId: string;
  senderUid: string;
  senderName: string;
  kind: 'text' | 'location' | 'system' | 'voice' | 'doc';
  text?: string;
  locationLabel?: string;
  lat?: number;
  lng?: number;
  voiceDuration?: string;
  documentName?: string;
  previewLabel: string;
  helpPaid?: boolean;
  helpDone?: boolean;
}): Promise<void> {
  const safeChatId = slugifyFirestoreId(params.chatId);
  const safeMessageId = slugifyFirestoreId(params.messageId);

  const msgData: Record<string, unknown> = {
    id: safeMessageId,
    chatId: safeChatId,
    senderUid: slugifyFirestoreId(params.senderUid),
    senderName: clampStr(params.senderName, 80, 'Neighbor'),
    kind: params.kind,
    createdAt: serverTimestamp(),
  };
  if (params.text) msgData.text = clampStr(params.text, 1500);
  if (params.locationLabel) msgData.locationLabel = clampStr(params.locationLabel, 240);
  if (typeof params.lat === 'number' && params.lat >= -90 && params.lat <= 90) msgData.lat = params.lat;
  if (typeof params.lng === 'number' && params.lng >= -180 && params.lng <= 180) msgData.lng = params.lng;
  if (params.voiceDuration) msgData.voiceDuration = clampStr(params.voiceDuration, 16);
  if (params.documentName) msgData.documentName = clampStr(params.documentName, 160);

  try {
    await setDoc(doc(db, 'chats', safeChatId, 'messages', safeMessageId), msgData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chats/${safeChatId}/messages/${safeMessageId}`);
  }

  const chatUpdate: Record<string, unknown> = {
    lastMessage: clampStr(params.previewLabel, 500, 'Message'),
    updatedAt: serverTimestamp(),
  };
  if (typeof params.helpPaid === 'boolean') chatUpdate.helpPaid = params.helpPaid;
  if (typeof params.helpDone === 'boolean') chatUpdate.helpDone = params.helpDone;

  try {
    await updateDoc(doc(db, 'chats', safeChatId), chatUpdate);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${safeChatId}`);
  }
}

export function subscribeSavedVault(
  uid: string,
  onSaved: (items: SavedVaultItem[]) => void
): () => void {
  const safeUid = slugifyFirestoreId(uid);
  const q = query(
    collection(db, 'usersPrivate', safeUid, 'savedVault'),
    where('ownerUid', '==', safeUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: Array<{ item: SavedVaultItem; ms: number }> = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          item: {
            id: String(d.id || docSnap.id),
            postId: String(d.postId || ''),
            author: String(d.author || 'Neighbor'),
            authorTrust: typeof d.authorTrust === 'number' ? d.authorTrust : 100,
            street: String(d.street || 'Street'),
            type: (d.type as SavedVaultItem['type']) || 'text',
            content: String(d.content || ''),
            savedAt: formatTimeAgo(d.createdAt),
          },
          ms: getTimestampMillis(d.createdAt),
        });
      });
      items.sort((a, b) => b.ms - a.ms);
      onSaved(items.map((x) => x.item));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `usersPrivate/${safeUid}/savedVault`)
  );
}

export async function savePostToCloudVault(uid: string, item: SavedVaultItem): Promise<void> {
  const safeUid = slugifyFirestoreId(uid);
  const safeId = slugifyFirestoreId(item.id);
  try {
    await setDoc(doc(db, 'usersPrivate', safeUid, 'savedVault', safeId), {
      id: safeId,
      ownerUid: safeUid,
      postId: slugifyFirestoreId(item.postId),
      author: clampStr(item.author, 80, 'Neighbor'),
      authorTrust: Math.min(1000, Math.max(0, item.authorTrust)),
      street: clampStr(item.street, 160, 'World'),
      type: item.type,
      content: clampStr(item.content, 1500, ''),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `usersPrivate/${safeUid}/savedVault/${safeId}`);
  }
}

export async function removeFromCloudVault(uid: string, saveId: string): Promise<void> {
  const safeUid = slugifyFirestoreId(uid);
  const safeId = slugifyFirestoreId(saveId);
  try {
    await deleteDoc(doc(db, 'usersPrivate', safeUid, 'savedVault', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `usersPrivate/${safeUid}/savedVault/${safeId}`);
  }
}

export function subscribeTrustEvents(
  uid: string,
  onEvents: (events: TrustEventItem[]) => void
): () => void {
  const safeUid = slugifyFirestoreId(uid);
  const q = query(
    collection(db, 'trustEvents'),
    where('targetUid', '==', safeUid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: Array<{ ev: TrustEventItem; ms: number }> = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          ev: {
            id: String(d.id || docSnap.id),
            targetUid: String(d.targetUid || ''),
            actorUid: String(d.actorUid || ''),
            delta: typeof d.delta === 'number' ? d.delta : 0,
            reason: String(d.reason || ''),
            street: typeof d.street === 'string' ? d.street : undefined,
            timeAgo: formatTimeAgo(d.createdAt),
          },
          ms: getTimestampMillis(d.createdAt),
        });
      });
      items.sort((a, b) => b.ms - a.ms);
      onEvents(items.map((x) => x.ev));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'trustEvents')
  );
}
