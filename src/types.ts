export type TabId = 'street' | 'help' | 'post' | 'chat' | 'profile';

export type LanguageOption =
  | 'English'
  | 'Pidgin'
  | 'Yoruba'
  | 'French'
  | 'Portuguese'
  | 'Arabic'
  | 'Spanish'
  | 'Hindi';

export type LiveCategory = 'light' | 'fuel' | 'market' | 'traffic';

export interface LiveStatusItem {
  category: LiveCategory;
  label: string;
  emoji: string;
  statusText: string;
  isPositive: boolean;
  updatedAgo: string;
  updatedBy: string;
  options: {
    label: string;
    statusText: string;
    isPositive: boolean;
  }[];
}

export interface StoryItem {
  id: string;
  author: string;
  avatarUrl?: string;
  authorInitials: string;
  trustScore: number;
  street: string;
  mediaType: 'photo' | 'video';
  mediaUrl: string;
  posterUrl?: string;
  duration?: string;
  caption: string;
  originalLanguage: string;
  translatedEnglish?: string;
  timeAgo: string;
  viewed?: boolean;
}

export interface CommentItem {
  id: string;
  authorUid?: string;
  author: string;
  trustScore: number;
  text: string;
  photoUrl?: string;
  voiceDuration?: string;
  voiceUrl?: string;
  timeAgo: string;
}

export interface StreetPost {
  id: string;
  authorUid?: string;
  author: string;
  authorInitials: string;
  avatarUrl?: string;
  trustScore: number;
  timeAgo: string;
  street: string;
  scope: 'street' | 'world';
  type: 'voice' | 'photo' | 'video' | 'text';
  originalLanguage: string;
  content: string;
  translatedEnglish?: string;
  voiceDuration?: string;
  voiceUrl?: string;
  imageUrl?: string;
  imageAlt?: string;
  photoFilter?: string;
  videoUrl?: string;
  videoPosterUrl?: string;
  videoDuration?: string;
  likes: number;
  isLiked?: boolean;
  reported?: boolean;
  comments: CommentItem[];
}

export interface HelpRequest {
  id: string;
  posterUid?: string;
  poster: string;
  posterInitials: string;
  avatarUrl?: string;
  trustScore: number;
  location: string;
  distance: string;
  description: string;
  amountNaira: number;
  currencySymbol?: string;
  status: 'open' | 'accepted' | 'completed';
  helperUid?: string;
  helperName?: string;
  timeAgo: string;
  mediaType?: 'photo' | 'video' | 'voice';
  mediaUrl?: string;
  videoPosterUrl?: string;
  voiceDuration?: string;
}

export interface ChatMessage {
  id: string;
  senderUid?: string;
  sender: 'them' | 'me' | 'system';
  text?: string;
  photoUrl?: string;
  videoUrl?: string;
  videoPosterUrl?: string;
  videoDuration?: string;
  isVoiceNote?: boolean;
  voiceDuration?: string;
  voiceUrl?: string;
  documentName?: string;
  locationLabel?: string;
  lat?: number;
  lng?: number;
  time: string;
}

export interface ChatThread {
  id: string;
  otherUid?: string;
  name: string;
  initials: string;
  avatarUrl?: string;
  trustScore: number;
  lastMessage: string;
  timeAgo: string;
  unreadCount: number;
  online: boolean;
  helpRequestId?: string;
  helpAmountNaira?: number;
  helpTitle?: string;
  helpPaid?: boolean;
  helpDone?: boolean;
  messages: ChatMessage[];
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  timeAgo: string;
  unread: boolean;
  targetTab: TabId;
}

export interface MediaGalleryItem {
  id: string;
  kind: 'photo' | 'video' | 'voice';
  url: string;
  posterUrl?: string;
  caption: string;
  duration?: string;
  filter?: string;
  street: string;
  createdAt: string;
}

export interface SavedVaultItem {
  id: string;
  postId: string;
  author: string;
  authorTrust: number;
  street: string;
  type: 'voice' | 'photo' | 'video' | 'text';
  content: string;
  imageUrl?: string;
  videoUrl?: string;
  videoPosterUrl?: string;
  videoDuration?: string;
  voiceDuration?: string;
  savedAt: string;
}

export interface UserProfile {
  uid?: string;
  name: string;
  location: string;
  bio: string;
  avatarUrl: string;
  trustScore: number;
  peopleHelped: number;
  liveUpdates: number;
  moneyEarned: number;
  language: LanguageOption;
  dataSaver: boolean;
  darkMode: boolean;
  notificationsEnabled: boolean;
}

export interface NearbyPerson {
  id: string;
  uid?: string;
  name: string;
  initials: string;
  avatarUrl?: string;
  trustScore: number;
  street: string;
  skill: string;
  distanceKm: number;
  online: boolean;
  verifiedHelper: boolean;
  gpsVerified?: boolean;
  phoneNumber?: string;
  lat: number;
  lng: number;
}

export interface TrustEventItem {
  id: string;
  targetUid: string;
  actorUid: string;
  delta: number;
  reason: string;
  street?: string;
  timeAgo: string;
}

export interface LiveStreamComment {
  id: string;
  author: string;
  text: string;
  time: string;
}

export interface LiveStreamItem {
  id: string;
  hostName: string;
  hostInitials: string;
  hostAvatarUrl?: string;
  trustScore: number;
  title: string;
  street: string;
  scope: 'street' | 'world';
  isLive: boolean;
  viewers: number;
  likes: number;
  startedAt: string;
  duration?: string;
  videoUrl?: string;
  posterUrl?: string;
  comments: LiveStreamComment[];
}

