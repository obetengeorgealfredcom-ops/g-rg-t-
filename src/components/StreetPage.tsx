import {
  Bookmark,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Flag,
  Globe,
  HandHelping,
  Heart,
  Languages,
  LocateFixed,
  MapPin,
  MessageCircle,
  Mic,
  Phone,
  Plus,
  Radio,
  Send,
  Share2,
  Square,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  LanguageOption,
  LiveCategory,
  LiveStatusItem,
  LiveStreamItem,
  NearbyPerson,
  StoryItem,
  StreetPost,
} from '../types';
import {
  buildMapLink,
  downloadBlobOrUrlToPhone,
  extractVideoMetadata,
  formatDistanceLabel,
  formatMediaDuration,
  getSupportedAudioMimeType,
  readFileAsDataUrl,
  SpeechSessionHandle,
  startSpeechTranscript,
} from '../utils/deviceMedia';
import { translatePostText } from '../utils/translator';
import { CameraModal } from './CameraModal';
import { TrustBadge } from './TrustBadge';
import { VideoPlayer } from './VideoPlayer';
import { VoicePlayer } from './VoicePlayer';

interface StreetPageProps {
  currentStreet: string;
  locationMode?: 'gps' | 'manual';
  onOpenStreetPicker: () => void;
  onOpenNearbyFinder: () => void;
  onDetectGps: () => void;
  gpsActive: boolean;
  gpsLoading: boolean;
  gpsError?: string | null;
  gpsInfo?: {
    lat: number;
    lng: number;
    accuracyMeters: number;
    fullAddress: string;
    city: string;
    country: string;
  } | null;
  nearbyPeople: NearbyPerson[];
  liveStatuses: LiveStatusItem[];
  liveStreams: LiveStreamItem[];
  onOpenGoLive: () => void;
  onWatchStream: (streamId: string) => void;
  onDeleteStream: (streamId: string) => void;
  onPostLiveUpdate: (
    category: LiveCategory,
    statusText: string,
    isPositive: boolean
  ) => void;
  stories: StoryItem[];
  onAddStory: (payload: {
    mediaType: 'photo' | 'video';
    mediaUrl: string;
    posterUrl?: string;
    duration?: string;
    caption: string;
  }) => void;
  onDeleteStory: (storyId: string) => void;
  posts: StreetPost[];
  savedPostIds: string[];
  userTrustScore: number;
  userLanguage: LanguageOption;
  dataSaver: boolean;
  onToggleLike: (postId: string) => void;
  onToggleSavePost: (post: StreetPost) => void;
  onAddComment: (
    postId: string,
    payload: {
      text: string;
      photoUrl?: string;
      voiceDuration?: string;
      voiceUrl?: string;
    }
  ) => void;
  onDeleteComment: (postId: string, commentId: string) => void;
  onDeletePost: (postId: string) => void;
  onHelpFromPost: (post: StreetPost) => void;
  onCallPerson: (
    type: 'voice' | 'video',
    name: string,
    avatarUrl?: string,
    trustScore?: number,
    phoneNumber?: string
  ) => void;
  onOpenChatWithPerson: (person: NearbyPerson) => void;
  onReportPost: (postId: string) => void;
  onSharePost: (post: StreetPost) => void;
  onGoToPost: () => void;
  searchQuery: string;
}

export function StreetPage({
  currentStreet,
  locationMode = 'gps',
  onOpenStreetPicker,
  onOpenNearbyFinder,
  onDetectGps,
  gpsActive,
  gpsLoading,
  gpsError,
  gpsInfo,
  nearbyPeople,
  liveStatuses,
  liveStreams,
  onOpenGoLive,
  onWatchStream,
  onDeleteStream,
  onPostLiveUpdate,
  stories,
  onAddStory,
  onDeleteStory,
  posts,
  savedPostIds,
  userTrustScore,
  userLanguage,
  dataSaver,
  onToggleLike,
  onToggleSavePost,
  onAddComment,
  onDeleteComment,
  onDeletePost,
  onHelpFromPost,
  onCallPerson,
  onOpenChatWithPerson,
  onReportPost,
  onSharePost,
  onGoToPost,
  searchQuery,
}: StreetPageProps) {
  const [updatingItem, setUpdatingItem] = useState<LiveStatusItem | null>(null);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState<number>(0);
  const [customNote, setCustomNote] = useState('');

  // Stories state
  const [viewingStoryIdx, setViewingStoryIdx] = useState<number | null>(null);
  const [storyTranslated, setStoryTranslated] = useState(false);
  const [addStoryOpen, setAddStoryOpen] = useState(false);
  const [storyCameraMode, setStoryCameraMode] = useState<'photo' | 'video' | null>(null);
  const [newStoryType, setNewStoryType] = useState<'photo' | 'video'>('photo');
  const [newStoryMedia, setNewStoryMedia] = useState('');
  const [newStoryPoster, setNewStoryPoster] = useState('');
  const [newStoryDuration, setNewStoryDuration] = useState('0:12');
  const [newStoryCaption, setNewStoryCaption] = useState('');
  const [storyError, setStoryError] = useState('');

  // Feed state
  const [feedFilter, setFeedFilter] = useState<
    'all' | 'street' | 'world' | 'voice' | 'video'
  >('all');
  const [translatedIds, setTranslatedIds] = useState<Record<string, boolean>>({});
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentPhoto, setCommentPhoto] = useState('');
  const [commentRecording, setCommentRecording] = useState(false);
  const [commentRecSec, setCommentRecSec] = useState(0);
  const commentSecRef = useRef(0);
  const commentTimerRef = useRef<number | null>(null);
  const commentRecorderRef = useRef<MediaRecorder | null>(null);
  const commentChunksRef = useRef<Blob[]>([]);
  const commentSpeechRef = useRef<SpeechSessionHandle | null>(null);
  const commentTranscriptRef = useRef('');
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});
  const [savedNoticeId, setSavedNoticeId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (commentTimerRef.current) window.clearInterval(commentTimerRef.current);
      if (commentSpeechRef.current) commentSpeechRef.current.stop();
    };
  }, []);

  const shortStreetName = currentStreet.split(',').slice(0, 2).join(',');

  const openUpdateModal = (item: LiveStatusItem) => {
    setUpdatingItem(item);
    setSelectedOptionIdx(0);
    setCustomNote('');
  };

  const submitLiveUpdate = () => {
    if (!updatingItem) return;
    const picked = updatingItem.options[selectedOptionIdx];
    const finalStatus = customNote.trim() ? customNote.trim() : picked.statusText;
    onPostLiveUpdate(updatingItem.category, finalStatus, picked.isPositive);
    setUpdatingItem(null);
    setCustomNote('');
  };

  const toggleTranslate = (postId: string) => {
    setTranslatedIds((prev) => ({ ...prev, [postId]: !prev[postId] }));
  };

  const filteredPosts = posts.filter((post) => {
    if (feedFilter === 'street' && post.scope !== 'street') return false;
    if (feedFilter === 'world' && post.scope !== 'world') return false;
    if (feedFilter === 'voice' && post.type !== 'voice') return false;
    if (feedFilter === 'video' && post.type !== 'video') return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        post.content.toLowerCase().includes(q) ||
        post.author.toLowerCase().includes(q) ||
        post.street.toLowerCase().includes(q) ||
        (post.translatedEnglish?.toLowerCase().includes(q) ?? false)
      );
    }
    return true;
  });

  const handleCommentPhotoFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    setCommentPhoto(dataUrl);
  };

  const toggleCommentVoice = async (postId: string) => {
    if (commentRecording) {
      if (commentTimerRef.current) {
        window.clearInterval(commentTimerRef.current);
        commentTimerRef.current = null;
      }
      if (commentSpeechRef.current) {
        try {
          commentSpeechRef.current.stop();
        } catch {
          // Ignore
        }
        commentSpeechRef.current = null;
      }
      setCommentRecording(false);
      const dur = formatMediaDuration(Math.max(2, commentSecRef.current));
      const spokenText =
        commentTranscriptRef.current.trim() ||
        commentDraft.trim() ||
        'Voice comment';

      if (
        commentRecorderRef.current &&
        commentRecorderRef.current.state !== 'inactive'
      ) {
        const rec = commentRecorderRef.current;
        rec.onstop = () => {
          rec.stream.getTracks().forEach((t) => t.stop());
          const mime = rec.mimeType || 'audio/webm';
          const blob = new Blob(commentChunksRef.current, { type: mime });
          if (blob.size === 0) {
            onAddComment(postId, {
              text: spokenText,
              voiceDuration: dur,
            });
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            onAddComment(postId, {
              text: spokenText,
              voiceDuration: dur,
              voiceUrl: typeof reader.result === 'string' ? reader.result : undefined,
            });
          };
          reader.readAsDataURL(blob);
        };
        try {
          if (rec.state === 'recording') {
            rec.requestData();
          }
        } catch {
          // Ignore
        }
        rec.stop();
      } else {
        onAddComment(postId, {
          text: spokenText,
          voiceDuration: dur,
        });
      }

      setCommentDraft('');
      setCommentRecSec(0);
      commentSecRef.current = 0;
      commentTranscriptRef.current = '';
      return;
    }

    setCommentRecSec(0);
    commentSecRef.current = 0;
    commentTranscriptRef.current = '';
    setCommentRecording(true);
    commentTimerRef.current = window.setInterval(() => {
      commentSecRef.current += 1;
      setCommentRecSec(commentSecRef.current);
    }, 1000);

    commentSpeechRef.current = startSpeechTranscript((t) => {
      commentTranscriptRef.current = t;
    });

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = getSupportedAudioMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        commentRecorderRef.current = recorder;
        commentChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) commentChunksRef.current.push(ev.data);
        };
        recorder.start(250);
      }
    } catch {
      // Optional fallback
    }
  };

  const handleCommentSubmit = (postId: string) => {
    if (!commentDraft.trim() && !commentPhoto) return;
    onAddComment(postId, {
      text: commentDraft.trim() || 'Photo comment',
      photoUrl: commentPhoto || undefined,
    });
    setCommentDraft('');
    setCommentPhoto('');
  };

  const handleStoryFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStoryError('');
    const dataUrl = await readFileAsDataUrl(file);
    setNewStoryMedia(dataUrl);
    if (newStoryType === 'video') {
      const meta = await extractVideoMetadata(dataUrl);
      setNewStoryPoster(meta.posterUrl || '');
      setNewStoryDuration(meta.duration);
    }
  };

  const handlePublishStory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStoryMedia) {
      setStoryError(
        `Please snap/record or choose a real ${newStoryType} from your phone first.`
      );
      return;
    }
    onAddStory({
      mediaType: newStoryType,
      mediaUrl: newStoryMedia,
      posterUrl: newStoryType === 'video' ? newStoryPoster || undefined : undefined,
      duration: newStoryType === 'video' ? newStoryDuration : undefined,
      caption:
        newStoryCaption.trim() ||
        `Live moment from ${currentStreet.split(',')[0]}!`,
    });
    setAddStoryOpen(false);
    setNewStoryMedia('');
    setNewStoryPoster('');
    setNewStoryCaption('');
    setStoryError('');
  };

  const handleSavePhotoToPhone = async (url: string, label: string, id: string) => {
    await downloadBlobOrUrlToPhone(url, label, 'jpg');
    setSavedNoticeId(id);
    window.setTimeout(() => {
      setSavedNoticeId((prev) => (prev === id ? null : prev));
    }, 2500);
  };

  const activeStory =
    viewingStoryIdx !== null ? stories[viewingStoryIdx] || null : null;

  return (
    <div className="space-y-4">
      {/* STORIES STRIP */}
      <section
        aria-label="Street Stories"
        className="bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-sm rounded-2xl border border-black/8 dark:border-white/10 p-3 shadow-xs"
      >
        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
          {/* Add Story Circle */}
          <button
            type="button"
            onClick={() => {
              setStoryError('');
              setAddStoryOpen(true);
            }}
            className="flex flex-col items-center gap-1.5 min-w-[68px] shrink-0 cursor-pointer group"
          >
            <div className="w-16 h-16 rounded-full border-2 border-dashed border-[#0A7A42] bg-[#0A7A42]/8 flex items-center justify-center text-[#0A7A42] group-hover:bg-[#0A7A42] group-hover:text-white transition-colors">
              <Plus className="w-6 h-6" />
            </div>
            <span className="text-[11px] font-bold text-[#111111] dark:text-[#F5F5F5] whitespace-nowrap">
              Your Story
            </span>
          </button>

          {/* Go Live Stream Circle */}
          <button
            type="button"
            onClick={onOpenGoLive}
            className="flex flex-col items-center gap-1.5 min-w-[68px] shrink-0 cursor-pointer group"
          >
            <div className="w-16 h-16 rounded-full bg-[#C62828] text-white flex items-center justify-center shadow-sm border-2 border-[#FFC700] group-hover:scale-105 transition-transform">
              <Radio className="w-6 h-6 animate-pulse" />
            </div>
            <span className="text-[11px] font-extrabold text-[#C62828] dark:text-[#F87171] whitespace-nowrap">
              Go Live
            </span>
          </button>

          {stories.map((story, index) => (
            <button
              key={story.id}
              type="button"
              onClick={() => {
                setViewingStoryIdx(index);
                setStoryTranslated(false);
              }}
              className="flex flex-col items-center gap-1.5 min-w-[68px] shrink-0 cursor-pointer"
            >
              <div className="p-0.5 rounded-full bg-gradient-to-tr from-[#0A7A42] to-[#FFC700]">
                <div className="w-15 h-15 rounded-full overflow-hidden border-2 border-white dark:border-[#16191B] bg-[#0A7A42] flex items-center justify-center text-white font-bold">
                  {story.avatarUrl ? (
                    <img
                      src={story.avatarUrl}
                      alt={story.author}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{story.authorInitials}</span>
                  )}
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#111111] dark:text-[#F5F5F5] max-w-[70px] truncate">
                {story.author}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* LIVE STREAMS NOW */}
      {liveStreams.length > 0 && (
        <section className="bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-sm rounded-2xl border border-[#C62828]/25 p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#C62828] text-white flex items-center justify-center shrink-0">
                <Radio className="w-4 h-4 animate-pulse" />
              </span>
              <div>
                <h2 className="text-sm font-extrabold">
                  Live Streams on Your Street
                </h2>
                <p className="text-[11px] text-[#555555] dark:text-[#A1A1AA]">
                  Watch what neighbors are showing live right now
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenGoLive}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#C62828] text-white text-xs font-extrabold cursor-pointer"
            >
              + Go Live
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {liveStreams.map((stream) => (
              <div
                key={stream.id}
                className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-2xl p-3 flex items-center justify-between gap-3 border border-black/8 dark:border-white/10"
              >
                <button
                  type="button"
                  onClick={() => onWatchStream(stream.id)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-black shrink-0 flex items-center justify-center">
                    {stream.posterUrl ? (
                      <img
                        src={stream.posterUrl}
                        alt={stream.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Radio className="w-5 h-5 text-[#FFC700]" />
                    )}
                    <span
                      className={`absolute top-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                        stream.isLive
                          ? 'bg-[#C62828] text-white'
                          : 'bg-black/70 text-white'
                      }`}
                    >
                      {stream.isLive ? 'LIVE' : stream.duration || 'REPLAY'}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold truncate">
                      {stream.title}
                    </p>
                    <p className="text-[11px] text-[#0A7A42] dark:text-[#34D399] font-bold truncate">
                      {stream.hostName} · {stream.viewers} watching
                    </p>
                    <p className="text-[10px] text-[#666666] dark:text-[#A1A1AA] truncate">
                      {stream.street}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onWatchStream(stream.id)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#0A7A42] text-white text-[11px] font-bold cursor-pointer"
                  >
                    Watch
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteStream(stream.id)}
                    aria-label="Delete stream"
                    className="min-h-[34px] min-w-[34px] rounded-lg bg-white dark:bg-[#16191B] text-[#C62828] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Location Bar with Live GPS Activation */}
      <section className="bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-sm rounded-2xl border border-black/8 dark:border-white/10 px-4 py-3 space-y-2.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                gpsActive
                  ? 'bg-[#0A7A42] text-white'
                  : 'bg-[#0A7A42]/12 text-[#0A7A42]'
              }`}
            >
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-[#111111] dark:text-white truncate">
                {currentStreet}
              </p>
              <p className="text-xs text-[#0A7A42] dark:text-[#34D399] font-semibold flex items-center gap-1.5 flex-wrap">
                <span>
                  {gpsLoading
                    ? 'Detecting your real GPS location...'
                    : gpsActive && locationMode === 'gps' && gpsInfo
                      ? `LIVE GPS LOCKED · ±${gpsInfo.accuracyMeters}m`
                      : locationMode === 'manual' && gpsInfo
                        ? 'WORLD LOCATION SELECTED'
                        : 'Activate GPS or search your real street'}
                </span>
                {gpsInfo && (
                  <a
                    href={buildMapLink(gpsInfo.lat, gpsInfo.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-mono underline text-[#555555] dark:text-[#A1A1AA] hover:text-[#0A7A42]"
                  >
                    <span>
                      ({gpsInfo.lat.toFixed(4)}, {gpsInfo.lng.toFixed(4)})
                    </span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </p>
              {gpsInfo?.fullAddress &&
                gpsInfo.fullAddress.toLowerCase() !== currentStreet.toLowerCase() && (
                  <p className="text-[11px] text-[#555555] dark:text-[#A1A1AA] truncate">
                    {gpsInfo.fullAddress}
                  </p>
                )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onDetectGps}
              disabled={gpsLoading}
              title="Activate or refresh my real GPS location"
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                gpsActive && locationMode === 'gps'
                  ? 'bg-[#FFC700] text-[#111111]'
                  : 'bg-[#0A7A42] text-white hover:bg-[#075D32]'
              }`}
            >
              <LocateFixed className="w-4 h-4 shrink-0" />
              <span>
                {gpsLoading
                  ? 'Locating...'
                  : gpsActive && locationMode === 'gps'
                    ? 'Live GPS ✓'
                    : 'Use My Real GPS'}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenStreetPicker}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-[#111111] dark:text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Search World 🌍
            </button>
          </div>
        </div>

        {!gpsActive && locationMode === 'gps' && !gpsLoading && (
          <div className="bg-[#FFC700]/20 border border-[#FFC700] rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#111111] dark:text-white">
              {gpsError ||
                'Tap Activate Location so GEOFRED can show your real street wherever you are.'}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onDetectGps}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0A7A42] text-white text-xs font-extrabold cursor-pointer"
              >
                Activate Location
              </button>
              <button
                type="button"
                onClick={onOpenStreetPicker}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-white dark:bg-[#16191B] text-xs font-bold cursor-pointer"
              >
                Search Street
              </button>
            </div>
          </div>
        )}
      </section>

      {/* WHO IS CLOSE TO YOU QUICK RADAR */}
      <section className="bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-sm rounded-2xl border border-black/8 dark:border-white/10 p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#FFC700] text-[#111111] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold truncate">
                Close to You Now 📍
              </h2>
              <p className="text-[11px] text-[#555555] dark:text-[#A1A1AA]">
                See real locations · 1-tap Voice Call, Video Call, or Voice Note
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenNearbyFinder}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0A7A42]/12 text-[#0A7A42] dark:text-[#34D399] text-xs font-extrabold whitespace-nowrap cursor-pointer"
          >
            Find Anyone ({nearbyPeople.length})
          </button>
        </div>

        {nearbyPeople.length === 0 ? (
          <div className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-[#555555] dark:text-[#A1A1AA]">
              Activate your real location or search your street to see people near you and their exact locations.
            </p>
            <button
              type="button"
              onClick={onDetectGps}
              className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#0A7A42] text-white text-xs font-extrabold cursor-pointer shrink-0"
            >
              Activate GPS
            </button>
          </div>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
            {nearbyPeople.slice(0, 4).map((person) => (
              <div
                key={person.id}
                className="min-w-[225px] bg-[#F5F5F5] dark:bg-[#22262A] rounded-2xl p-3 space-y-2.5 border border-black/6 dark:border-white/8 shrink-0"
              >
                <div className="flex items-center gap-2.5">
                  {person.avatarUrl ? (
                    <img
                      src={person.avatarUrl}
                      alt={person.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#0A7A42] text-white font-bold flex items-center justify-center text-xs shrink-0">
                      {person.initials}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold truncate">
                      {person.name}
                    </p>
                    <p className="text-[11px] font-bold text-[#0A7A42] dark:text-[#34D399] truncate">
                      {formatDistanceLabel(person.distanceKm)}
                    </p>
                    <a
                      href={buildMapLink(person.lat, person.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] text-[#555555] dark:text-[#A1A1AA] hover:text-[#0A7A42] inline-flex items-center gap-1 max-w-full truncate underline"
                    >
                      <MapPin className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">{person.street}</span>
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onCallPerson(
                        'voice',
                        person.name,
                        person.avatarUrl,
                        person.trustScore,
                        person.phoneNumber
                      )
                    }
                    aria-label={`Voice call ${person.name}`}
                    className="min-h-[34px] rounded-lg bg-[#0A7A42] text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Phone className="w-3 h-3" />
                    <span>Call</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCallPerson(
                        'video',
                        person.name,
                        person.avatarUrl,
                        person.trustScore,
                        person.phoneNumber
                      )
                    }
                    aria-label={`Video call ${person.name}`}
                    className="min-h-[34px] rounded-lg bg-[#FFC700] text-[#111111] text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Video className="w-3 h-3" />
                    <span>Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenChatWithPerson(person)}
                    aria-label={`Send voice note or chat to ${person.name}`}
                    className="min-h-[34px] rounded-lg bg-white dark:bg-[#16191B] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Mic className="w-3 h-3 text-[#0A7A42]" />
                    <span>Voice</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* MY STREET LIVE CARD */}
      <section className="bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-sm rounded-2xl border border-black/8 dark:border-white/10 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div>
            <h1 className="text-base sm:text-lg font-extrabold text-[#111111] dark:text-white tracking-tight">
              MY STREET LIVE — {shortStreetName}
            </h1>
            <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
              Tap any card to update · +5 Trust Score for true reports
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[#555555] dark:text-[#A1A1AA]">Score:</span>
            <TrustBadge score={userTrustScore} compact />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {liveStatuses.map((item) => {
            const buttonLabel =
              item.category === 'light'
                ? 'Update Light'
                : item.category === 'fuel'
                  ? 'Update Fuel'
                  : item.category === 'market'
                    ? 'Update Price'
                    : 'Update Traffic';

            return (
              <div
                key={item.category}
                className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-2xl p-3.5 flex flex-col justify-between gap-3 border border-black/5 dark:border-white/8"
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span className="text-xs font-extrabold tracking-wide text-[#111111] dark:text-white flex items-center gap-1.5">
                      <span aria-hidden="true">{item.emoji}</span>
                      <span>{item.label}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                        item.isPositive
                          ? 'text-[#0A7A42] dark:text-[#34D399]'
                          : 'text-[#C62828] dark:text-[#F87171]'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          item.isPositive ? 'bg-[#0A7A42]' : 'bg-[#C62828]'
                        }`}
                      />
                      <span>{item.isPositive ? 'OK' : 'Alert'}</span>
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-[#111111] dark:text-[#F5F5F5] leading-snug">
                    {item.statusText}
                  </p>
                  <p className="text-[11px] text-[#666666] dark:text-[#A1A1AA] mt-1">
                    {item.updatedBy} · {item.updatedAgo}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openUpdateModal(item)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] active:scale-[0.98] text-white text-xs font-bold transition-all whitespace-nowrap cursor-pointer"
                >
                  {buttonLabel}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* LIVE FEED */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="text-sm sm:text-base font-extrabold text-[#111111] dark:text-white tracking-tight">
            LIVE FEED FROM YOUR STREET
          </h2>
          <div className="flex items-center gap-1 p-1 bg-white/95 dark:bg-[#16191B]/95 rounded-xl border border-black/8 dark:border-white/10 overflow-x-auto max-w-full">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'street', label: 'My Street' },
                { id: 'world', label: 'World' },
                { id: 'voice', label: 'Voice' },
                { id: 'video', label: 'Video' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFeedFilter(tab.id)}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  feedFilter === tab.id
                    ? 'bg-[#0A7A42] text-white'
                    : 'text-[#555555] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredPosts.length === 0 ? (
          <div className="bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-sm rounded-2xl border border-black/8 dark:border-white/10 p-8 text-center space-y-3">
            <p className="text-base font-extrabold text-[#111111] dark:text-white">
              {posts.length === 0
                ? 'Your street feed is brand new today'
                : 'No street posts match your filter'}
            </p>
            <p className="text-xs text-[#666666] dark:text-[#A1A1AA] max-w-sm mx-auto">
              {posts.length === 0
                ? `Be the first to share a voice note, photo, video, or text update from ${shortStreetName}.`
                : 'Switch filter or tap + to post to your street.'}
            </p>
            <button
              type="button"
              onClick={onGoToPost}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Post</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredPosts.map((post) => {
              const showTranslation = !!translatedIds[post.id];
              const translatedCopy = translatePostText(
                post.content,
                post.translatedEnglish,
                userLanguage
              );
              const commentsOpen = openCommentsId === post.id;
              const isSaved = savedPostIds.includes(post.id);

              return (
                <article
                  key={post.id}
                  className="bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-sm rounded-2xl border border-black/8 dark:border-white/10 p-4 space-y-3 shadow-xs"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {post.avatarUrl && !dataSaver ? (
                        <img
                          src={post.avatarUrl}
                          alt={post.author}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-full object-cover border border-black/10 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-[#0A7A42] text-white font-bold flex items-center justify-center text-base shrink-0">
                          {post.authorInitials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-sm text-[#111111] dark:text-white truncate">
                            {post.author}
                          </span>
                          <TrustBadge score={post.trustScore} />
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-[#555555] dark:text-[#A1A1AA] flex-wrap mt-0.5">
                          <span>{post.timeAgo}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{post.street}</span>
                          {post.scope === 'world' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-[#0A7A42] dark:text-[#34D399] font-bold">
                                <Globe className="w-3 h-3" /> Global
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onCallPerson(
                            'voice',
                            post.author,
                            post.avatarUrl,
                            post.trustScore
                          )
                        }
                        title={`Call ${post.author}`}
                        aria-label={`Call ${post.author}`}
                        className="min-h-[38px] min-w-[38px] rounded-lg bg-[#F5F5F5] dark:bg-[#22262A] text-[#0A7A42] flex items-center justify-center cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onCallPerson(
                            'video',
                            post.author,
                            post.avatarUrl,
                            post.trustScore
                          )
                        }
                        title={`Video call ${post.author}`}
                        aria-label={`Video call ${post.author}`}
                        className="min-h-[38px] min-w-[38px] rounded-lg bg-[#F5F5F5] dark:bg-[#22262A] text-[#0A7A42] flex items-center justify-center cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeletePost(post.id)}
                        title="Delete this post"
                        aria-label="Delete post"
                        className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#C62828] hover:bg-[#C62828]/10 inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Delete</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onReportPost(post.id)}
                        disabled={post.reported}
                        title="Report lie / scam (-20 Trust Score)"
                        className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          post.reported
                            ? 'text-[#C62828] bg-[#C62828]/10 cursor-default'
                            : 'text-[#666666] dark:text-[#A1A1AA] hover:text-[#C62828] hover:bg-[#F5F5F5] dark:hover:bg-white/5'
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Voice Post */}
                  {post.type === 'voice' && (
                    <div className="space-y-2.5">
                      <VoicePlayer
                        duration={post.voiceDuration || '0:32'}
                        transcript={post.content}
                        voiceUrl={post.voiceUrl}
                        sourceLanguage={post.originalLanguage}
                        defaultTargetLanguage={
                          userLanguage === 'English' ? 'Spanish' : userLanguage
                        }
                      />
                      <p className="text-sm font-bold text-[#111111] dark:text-white">
                        &ldquo;{post.content}&rdquo;
                      </p>
                    </div>
                  )}

                  {/* Text / Photo / Video Caption */}
                  {post.type !== 'voice' && (
                    <p className="text-[15px] leading-relaxed text-[#111111] dark:text-[#F5F5F5] font-medium">
                      {post.content}
                    </p>
                  )}

                  {/* Auto Translate Box */}
                  <div className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl px-3 py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                        Original: {post.originalLanguage}
                      </p>
                      {showTranslation ? (
                        <p className="text-xs sm:text-sm font-medium text-[#111111] dark:text-white mt-1">
                          <span className="text-[#0A7A42] dark:text-[#34D399] font-bold">
                            Translated ({userLanguage}):{' '}
                          </span>
                          {translatedCopy}
                        </p>
                      ) : (
                        <p className="text-xs text-[#666666] dark:text-[#A1A1AA] mt-0.5">
                          Tap Translate to read in {userLanguage}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleTranslate(post.id)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#16191B] border border-black/10 dark:border-white/15 hover:border-[#0A7A42] text-xs font-bold text-[#0A7A42] dark:text-[#34D399] inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                    >
                      <Languages className="w-3.5 h-3.5" />
                      <span>{showTranslation ? 'Hide' : 'Translate'}</span>
                    </button>
                  </div>

                  {/* Photo Post with direct Save to Phone */}
                  {post.type === 'photo' && post.imageUrl && (
                    <div className="relative rounded-2xl overflow-hidden bg-[#F5F5F5] dark:bg-[#22262A] border border-black/8 dark:border-white/10">
                      {dataSaver && !loadedImages[post.id] ? (
                        <div className="p-5 text-center space-y-2">
                          <p className="text-xs font-semibold">
                            Data Saver is ON — Tap to load photo
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setLoadedImages((prev) => ({
                                ...prev,
                                [post.id]: true,
                              }))
                            }
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0A7A42] text-white text-xs font-bold cursor-pointer"
                          >
                            Load Photo
                          </button>
                        </div>
                      ) : (
                        <>
                          <img
                            src={post.imageUrl}
                            alt={post.imageAlt || 'Street update photo'}
                            referrerPolicy="no-referrer"
                            style={{ filter: post.photoFilter || undefined }}
                            className="w-full max-h-80 object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleSavePhotoToPhone(
                                post.imageUrl!,
                                post.content,
                                post.id
                              )
                            }
                            className="absolute bottom-2.5 right-2.5 min-h-[36px] px-3 py-1 rounded-xl bg-black/75 hover:bg-black text-white text-xs font-bold inline-flex items-center gap-1.5 backdrop-blur-xs cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-[#FFC700]" />
                            <span>
                              {savedNoticeId === post.id
                                ? 'Saved to Phone!'
                                : 'Save to Phone'}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {/* Video Post */}
                  {post.type === 'video' && post.videoUrl && (
                    <VideoPlayer
                      videoUrl={post.videoUrl}
                      posterUrl={post.videoPosterUrl}
                      duration={post.videoDuration || '0:24'}
                      caption={post.content}
                    />
                  )}

                  {/* 5 Action Buttons: Like, Comment, Save, Share, Help */}
                  <div className="grid grid-cols-5 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onToggleLike(post.id)}
                      className={`min-h-[44px] px-1.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                        post.isLiked
                          ? 'bg-[#0A7A42]/15 text-[#0A7A42] dark:text-[#34D399]'
                          : 'bg-[#F5F5F5] dark:bg-[#22262A] text-[#111111] dark:text-white hover:bg-black/8'
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 shrink-0 ${
                          post.isLiked ? 'fill-[#0A7A42] text-[#0A7A42]' : ''
                        }`}
                      />
                      <span className="tabular-nums">{post.likes}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenCommentsId(commentsOpen ? null : post.id)
                      }
                      className="min-h-[44px] px-1.5 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] hover:bg-black/8 text-[#111111] dark:text-white text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span className="tabular-nums">{post.comments.length}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleSavePost(post)}
                      className={`min-h-[44px] px-1.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                        isSaved
                          ? 'bg-[#0A7A42] text-white'
                          : 'bg-[#F5F5F5] dark:bg-[#22262A] text-[#111111] dark:text-white hover:bg-black/8'
                      }`}
                    >
                      <Bookmark
                        className={`w-4 h-4 shrink-0 ${
                          isSaved ? 'fill-white' : ''
                        }`}
                      />
                      <span className="hidden sm:inline">
                        {isSaved ? 'Saved' : 'Save'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSharePost(post)}
                      className="min-h-[44px] px-1.5 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] hover:bg-black/8 text-[#111111] dark:text-white text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 shrink-0" />
                      <span className="hidden sm:inline">Share</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onHelpFromPost(post)}
                      className="min-h-[44px] px-1.5 py-2 rounded-xl bg-[#FFC700] hover:brightness-95 text-[#111111] text-xs font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer"
                    >
                      <HandHelping className="w-4 h-4 shrink-0" />
                      <span>Help</span>
                    </button>
                  </div>

                  {/* Comments Drawer (Text, Photo, Real Voice Note + Delete) */}
                  {commentsOpen && (
                    <div className="pt-3 border-t border-black/8 dark:border-white/10 space-y-2.5">
                      {post.comments.map((c) => (
                        <div
                          key={c.id}
                          className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl px-3 py-2.5 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#111111] dark:text-white inline-flex items-center gap-1.5">
                              {c.author}
                              <TrustBadge score={c.trustScore} compact />
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-[#666666] dark:text-[#A1A1AA]">
                                {c.timeAgo}
                              </span>
                              <button
                                type="button"
                                onClick={() => onDeleteComment(post.id, c.id)}
                                aria-label="Delete comment"
                                className="text-[#C62828] hover:opacity-80 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="text-[#111111] dark:text-[#F5F5F5]">
                            {c.text}
                          </p>
                          {c.photoUrl && (
                            <img
                              src={c.photoUrl}
                              alt="Comment attachment"
                              className="w-40 h-28 object-cover rounded-lg"
                            />
                          )}
                          {c.voiceDuration && (
                            <VoicePlayer
                              duration={c.voiceDuration}
                              transcript={c.text}
                              voiceUrl={c.voiceUrl}
                              compact
                            />
                          )}
                        </div>
                      ))}

                      {commentPhoto && (
                        <div className="relative inline-block">
                          <img
                            src={commentPhoto}
                            alt="Selected comment photo"
                            className="w-24 h-20 object-cover rounded-xl border border-black/10"
                          />
                          <button
                            type="button"
                            onClick={() => setCommentPhoto('')}
                            className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#111111] text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        <label
                          title="Attach photo comment"
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-center text-[#111111] dark:text-white cursor-pointer shrink-0"
                        >
                          <Camera className="w-4 h-4" />
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleCommentPhotoFile}
                            className="hidden"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => toggleCommentVoice(post.id)}
                          aria-label={
                            commentRecording
                              ? 'Send voice comment'
                              : 'Record voice comment'
                          }
                          className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1 text-xs font-bold shrink-0 cursor-pointer ${
                            commentRecording
                              ? 'bg-[#C62828] text-white'
                              : 'bg-[#F5F5F5] dark:bg-[#22262A] text-[#111111] dark:text-white'
                          }`}
                        >
                          {commentRecording ? (
                            <>
                              <Square className="w-3.5 h-3.5 fill-white" />
                              <span>{commentRecSec}s</span>
                            </>
                          ) : (
                            <Mic className="w-4 h-4 text-[#0A7A42]" />
                          )}
                        </button>

                        <input
                          type="text"
                          value={commentDraft}
                          onChange={(e) => setCommentDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleCommentSubmit(post.id);
                          }}
                          placeholder="Reply with text, photo, or voice..."
                          className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm focus:outline-none focus:border-[#0A7A42]"
                        />

                        <button
                          type="button"
                          onClick={() => handleCommentSubmit(post.id)}
                          aria-label="Send comment"
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Update Live Street Modal */}
      {updatingItem && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Update ${updatingItem.label}`}
        >
          <div className="bg-white dark:bg-[#16191B] w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-5 space-y-4">
            <div className="w-10 h-1.5 bg-black/15 dark:bg-white/20 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold">What is happening now?</h3>
                <p className="text-xs text-[#555555] dark:text-[#A1A1AA] mt-0.5">
                  {updatingItem.emoji} {updatingItem.label} · {shortStreetName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUpdatingItem(null)}
                aria-label="Close modal"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {updatingItem.options.map((opt, idx) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setSelectedOptionIdx(idx)}
                  className={`min-h-[52px] p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    selectedOptionIdx === idx
                      ? 'border-[#0A7A42] bg-[#0A7A42]/12'
                      : 'border-black/10 dark:border-white/10 bg-[#F5F5F5] dark:bg-[#22262A]'
                  }`}
                >
                  <p className="text-sm font-bold">{opt.label}</p>
                  <p className="text-[11px] text-[#555555] dark:text-[#A1A1AA] mt-0.5 leading-snug">
                    {opt.statusText}
                  </p>
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">
                Optional details (shop name, price, street)
              </label>
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder={updatingItem.options[selectedOptionIdx].statusText}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm focus:outline-none focus:border-[#0A7A42]"
              />
            </div>

            <button
              type="button"
              onClick={submitLiveUpdate}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white font-bold text-sm transition-colors cursor-pointer"
            >
              Post Live Update (+5 Trust Score)
            </button>
          </div>
        </div>
      )}

      {/* Story Viewer Modal with Delete + Save to Phone */}
      {activeStory && viewingStoryIdx !== null && (
        <div
          className="fixed inset-0 z-50 bg-black flex flex-col justify-between p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Story viewer"
        >
          <div className="space-y-3">
            <div className="flex gap-1.5">
              {stories.map((s, idx) => (
                <div
                  key={s.id}
                  className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden"
                >
                  <div
                    className={`h-full bg-[#FFC700] ${
                      idx <= viewingStoryIdx ? 'w-full' : 'w-0'
                    }`}
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-white gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-full overflow-hidden bg-[#0A7A42] flex items-center justify-center font-bold shrink-0">
                  {activeStory.avatarUrl ? (
                    <img
                      src={activeStory.avatarUrl}
                      alt={activeStory.author}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{activeStory.authorInitials}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm truncate">
                      {activeStory.author}
                    </span>
                    <TrustBadge score={activeStory.trustScore} compact />
                  </div>
                  <p className="text-xs text-white/75 truncate">
                    {activeStory.street} · {activeStory.timeAgo}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    downloadBlobOrUrlToPhone(
                      activeStory.mediaUrl,
                      activeStory.caption,
                      activeStory.mediaType === 'video' ? 'webm' : 'jpg'
                    )
                  }
                  aria-label="Save story to phone"
                  className="min-h-[42px] px-3 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span className="hidden sm:inline">Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const idToDelete = activeStory.id;
                    setViewingStoryIdx(null);
                    onDeleteStory(idToDelete);
                  }}
                  aria-label="Delete story"
                  className="min-h-[42px] min-w-[42px] rounded-xl bg-[#C62828]/85 text-white flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewingStoryIdx(null)}
                  aria-label="Close story"
                  className="min-h-[42px] min-w-[42px] rounded-xl bg-white/15 flex items-center justify-center text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          <div className="relative flex-1 flex items-center justify-center my-4">
            {viewingStoryIdx > 0 && (
              <button
                type="button"
                onClick={() => setViewingStoryIdx(viewingStoryIdx - 1)}
                aria-label="Previous story"
                className="absolute left-2 z-10 w-10 h-10 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <div className="max-w-md w-full">
              {activeStory.mediaType === 'video' ? (
                <VideoPlayer
                  videoUrl={activeStory.mediaUrl}
                  posterUrl={activeStory.posterUrl}
                  duration={activeStory.duration || '0:18'}
                  caption={activeStory.caption}
                />
              ) : (
                <img
                  src={activeStory.mediaUrl}
                  alt={activeStory.caption}
                  className="w-full max-h-[65vh] object-cover rounded-2xl"
                />
              )}
            </div>

            {viewingStoryIdx < stories.length - 1 && (
              <button
                type="button"
                onClick={() => setViewingStoryIdx(viewingStoryIdx + 1)}
                aria-label="Next story"
                className="absolute right-2 z-10 w-10 h-10 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          <div className="max-w-md mx-auto w-full bg-white/10 backdrop-blur-md rounded-2xl p-3.5 text-white space-y-2">
            <p className="text-sm font-semibold">
              {storyTranslated
                ? translatePostText(
                    activeStory.caption,
                    activeStory.translatedEnglish,
                    userLanguage
                  )
                : activeStory.caption}
            </p>
            <div className="flex items-center justify-between text-xs text-white/75">
              <span>Original: {activeStory.originalLanguage}</span>
              <button
                type="button"
                onClick={() => setStoryTranslated((v) => !v)}
                className="px-3 py-1 rounded-lg bg-[#FFC700] text-[#111111] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Languages className="w-3.5 h-3.5" />
                <span>{storyTranslated ? 'Original' : 'Translate'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Story Modal (Real Device Camera & Phone Media Only) */}
      {addStoryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add your story"
        >
          <form
            onSubmit={handlePublishStory}
            className="bg-white dark:bg-[#16191B] w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Add Street Story</h3>
              <button
                type="button"
                onClick={() => setAddStoryOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setNewStoryType('photo');
                  setNewStoryMedia('');
                  setStoryError('');
                }}
                className={`min-h-[44px] rounded-xl font-bold text-xs cursor-pointer ${
                  newStoryType === 'photo'
                    ? 'bg-[#0A7A42] text-white'
                    : 'bg-[#F5F5F5] dark:bg-[#22262A]'
                }`}
              >
                📸 Photo Story
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewStoryType('video');
                  setNewStoryMedia('');
                  setStoryError('');
                }}
                className={`min-h-[44px] rounded-xl font-bold text-xs cursor-pointer ${
                  newStoryType === 'video'
                    ? 'bg-[#0A7A42] text-white'
                    : 'bg-[#F5F5F5] dark:bg-[#22262A]'
                }`}
              >
                🎥 Video Story
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setStoryCameraMode(newStoryType)}
                className="min-h-[46px] px-3 py-2 rounded-xl bg-[#0A7A42] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {newStoryType === 'photo' ? (
                  <Camera className="w-4 h-4" />
                ) : (
                  <Video className="w-4 h-4" />
                )}
                <span>Live Camera</span>
              </button>

              <label className="min-h-[46px] px-3 py-2 rounded-xl bg-[#0A7A42]/12 text-[#0A7A42] dark:text-[#34D399] border border-[#0A7A42]/25 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Camera className="w-4 h-4" />
                <span>Phone Camera</span>
                <input
                  type="file"
                  accept={newStoryType === 'photo' ? 'image/*' : 'video/*'}
                  capture="environment"
                  onChange={handleStoryFile}
                  className="hidden"
                />
              </label>

              <label className="min-h-[46px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-4 h-4 text-[#0A7A42]" />
                <span>From Phone</span>
                <input
                  type="file"
                  accept={newStoryType === 'photo' ? 'image/*' : 'video/*'}
                  onChange={handleStoryFile}
                  className="hidden"
                />
              </label>
            </div>

            {newStoryMedia && (
              <div className="relative rounded-2xl overflow-hidden border border-black/10">
                {newStoryType === 'photo' ? (
                  <img
                    src={newStoryMedia}
                    alt="Story preview"
                    className="w-full max-h-56 object-cover"
                  />
                ) : (
                  <VideoPlayer
                    videoUrl={newStoryMedia}
                    posterUrl={newStoryPoster}
                    duration={newStoryDuration}
                    compact
                  />
                )}
                <button
                  type="button"
                  onClick={() => setNewStoryMedia('')}
                  className="absolute top-2 right-2 min-h-[34px] px-2.5 rounded-lg bg-black/75 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            )}

            <input
              type="text"
              value={newStoryCaption}
              onChange={(e) => setNewStoryCaption(e.target.value)}
              placeholder="Write short street story caption..."
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm"
            />

            {storyError && (
              <p className="text-xs font-bold text-[#C62828] dark:text-[#F87171]">
                {storyError}
              </p>
            )}

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-[#0A7A42] text-white font-bold text-sm cursor-pointer"
            >
              Share Story &amp; Save to Gallery
            </button>
          </form>
        </div>
      )}

      {storyCameraMode && (
        <CameraModal
          mode={storyCameraMode}
          onCapturePhoto={(dataUrl) => {
            setNewStoryType('photo');
            setNewStoryMedia(dataUrl);
            setStoryError('');
          }}
          onCaptureVideo={(vUrl, pUrl, dur) => {
            setNewStoryType('video');
            setNewStoryMedia(vUrl);
            setNewStoryPoster(pUrl);
            setNewStoryDuration(dur);
            setStoryError('');
          }}
          onClose={() => setStoryCameraMode(null)}
        />
      )}
    </div>
  );
}
