import {
  Bell,
  Bookmark,
  Camera,
  Check,
  Download,
  Edit3,
  Globe,
  Image as ImageIcon,
  Lock,
  LogOut,
  MapPin,
  Mic,
  Moon,
  Play,
  RotateCcw,
  Settings,
  ShieldCheck,
  Trash2,
  Video,
  Wifi,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  HelpRequest,
  LanguageOption,
  MediaGalleryItem,
  SavedVaultItem,
  StreetPost,
  TrustEventItem,
  UserProfile,
} from '../types';
import { downloadBlobOrUrlToPhone } from '../utils/deviceMedia';
import { TrustBadge } from './TrustBadge';
import { VideoPlayer } from './VideoPlayer';
import { VoicePlayer } from './VoicePlayer';

interface ProfilePageProps {
  profile: UserProfile;
  currentStreet: string;
  myPosts: StreetPost[];
  myHelps: HelpRequest[];
  gallery: MediaGalleryItem[];
  savedVault: SavedVaultItem[];
  trustEvents: TrustEventItem[];
  isSignedIn: boolean;
  authEmail?: string | null;
  onSignIn: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onDeleteGalleryItem: (itemId: string) => void;
  onDeletePost: (postId: string) => void;
  onRemoveSavedItem: (saveId: string) => void;
  onOpenStreetPicker: () => void;
  onResetDemo: () => void;
  onLogout: () => void;
}

const LANGUAGES: LanguageOption[] = [
  'English',
  'Pidgin',
  'Yoruba',
  'French',
  'Portuguese',
  'Arabic',
  'Spanish',
  'Hindi',
];

type ProfileSubTab =
  | 'posts'
  | 'photos'
  | 'videos'
  | 'voices'
  | 'saved'
  | 'settings';

export function ProfilePage({
  profile,
  currentStreet,
  myPosts,
  myHelps,
  gallery,
  savedVault,
  trustEvents,
  isSignedIn,
  authEmail,
  onSignIn,
  onUpdateProfile,
  onDeleteGalleryItem,
  onDeletePost,
  onRemoveSavedItem,
  onOpenStreetPicker,
  onResetDemo,
  onLogout,
}: ProfilePageProps) {
  const [subTab, setSubTab] = useState<ProfileSubTab>('photos');
  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState(profile.bio);
  const [openPhoto, setOpenPhoto] = useState<MediaGalleryItem | null>(null);
  const [openVideo, setOpenVideo] = useState<MediaGalleryItem | null>(null);
  const [savedNoticeId, setSavedNoticeId] = useState<string | null>(null);

  const pct = Math.min(100, Math.max(0, Math.round((profile.trustScore / 1000) * 100)));

  const myPhotos = gallery.filter((g) => g.kind === 'photo');
  const myVideos = gallery.filter((g) => g.kind === 'video');
  const myVoices = gallery.filter((g) => g.kind === 'voice');

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateProfile({ avatarUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-4">
      {/* Top Profile Identity + Gold Trust Passport */}
      <section className="bg-white dark:bg-[#16191B] rounded-2xl border border-black/8 dark:border-white/10 p-5 text-center space-y-4 shadow-xs">
        <div className="flex flex-col items-center">
          <div className="relative">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.name}
                referrerPolicy="no-referrer"
                className="w-22 h-22 rounded-full object-cover border-3 border-[#0A7A42]"
              />
            ) : (
              <div className="w-22 h-22 rounded-full bg-[#0A7A42] text-white text-2xl font-extrabold flex items-center justify-center border-3 border-[#FFC700]">
                {profile.name.trim().charAt(0).toUpperCase() || 'G'}
              </div>
            )}
            <label
              title="Change profile photo"
              className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#0A7A42] text-white border-2 border-white dark:border-[#16191B] flex items-center justify-center cursor-pointer shadow-sm"
            >
              <Camera className="w-3.5 h-3.5" />
              <input
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
              />
            </label>
          </div>

          <h1 className="text-lg sm:text-xl font-extrabold mt-3">
            {profile.name}
          </h1>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
            {isSignedIn ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#E8F5E9] dark:bg-[#0A7A42]/25 text-[#0A7A42] dark:text-[#34D399] text-[11px] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verified Account{authEmail ? ` · ${authEmail}` : ''}</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-3 py-1 rounded-lg bg-[#FFC700] text-[#111111] text-[11px] font-extrabold cursor-pointer"
              >
                Sign in with Google to Sync Cloud
              </button>
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#555555] dark:text-[#A1A1AA] flex items-center justify-center gap-1 mt-1">
            <MapPin className="w-3.5 h-3.5 text-[#0A7A42]" />
            <span>{currentStreet}</span>
          </p>

          {/* Bio with quick edit */}
          {editingBio ? (
            <div className="flex items-center gap-2 mt-2 max-w-sm w-full">
              <input
                type="text"
                value={bioDraft}
                onChange={(e) => setBioDraft(e.target.value)}
                className="flex-1 min-h-[38px] px-3 py-1 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] text-xs border border-black/10"
              />
              <button
                type="button"
                onClick={() => {
                  onUpdateProfile({ bio: bioDraft.trim() || profile.bio });
                  setEditingBio(false);
                }}
                className="min-h-[38px] px-3 rounded-xl bg-[#0A7A42] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setBioDraft(profile.bio);
                setEditingBio(true);
              }}
              className="mt-2 text-xs text-[#555555] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white inline-flex items-center gap-1.5 max-w-md cursor-pointer"
            >
              <span>{profile.bio}</span>
              <Edit3 className="w-3 h-3 shrink-0" />
            </button>
          )}
        </div>

        {/* Big Gold Trust Passport Card */}
        <div className="bg-[#FFC700] text-[#111111] rounded-2xl p-5 text-left space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold tracking-wide uppercase inline-flex items-center gap-1.5">
              <Globe className="w-4 h-4" />
              <span>TRUST PASSPORT 🌍</span>
            </span>
            <span className="text-xs font-bold tabular-nums">{pct}% Verified</span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums tracking-tight">
              {profile.trustScore}
            </span>
            <span className="text-sm font-bold text-[#111111]/75 font-mono tabular-nums">
              / 1000
            </span>
          </div>

          <div
            className="w-full h-3 bg-white rounded-full overflow-hidden"
            role="progressbar"
            aria-valuenow={profile.trustScore}
            aria-valuemin={0}
            aria-valuemax={1000}
          >
            <div
              className="h-full bg-[#0A7A42] rounded-full transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>

          <p className="text-xs sm:text-sm font-semibold leading-relaxed text-[#111111]">
            {profile.peopleHelped === 0
              ? 'Welcome to GEOFRED! You start with 100 Trust Score. Post live street updates (+5) and help neighbors (+10) so people in London, Brazil, and India trust you.'
              : `You don help ${profile.peopleHelped} ${profile.peopleHelped === 1 ? 'person' : 'people'}. You never scam anybody. People for London, Brazil, India go trust you because of this score.`}
          </p>

          <div className="flex flex-wrap gap-2 pt-1 text-xs font-bold">
            <span className="inline-flex items-center gap-1 bg-white/85 px-2.5 py-1 rounded-lg">
              Trusted Helper ✅
            </span>
            <span className="inline-flex items-center gap-1 bg-white/85 px-2.5 py-1 rounded-lg">
              Truth Teller ✅
            </span>
            <span className="inline-flex items-center gap-1 bg-white/85 px-2.5 py-1 rounded-lg">
              Street Reporter ✅
            </span>
          </div>
        </div>

        {/* 3 Stats Boxes */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl p-3 text-center">
            <p className="text-lg sm:text-xl font-extrabold font-mono tabular-nums">
              {profile.peopleHelped}
            </p>
            <p className="text-[11px] font-semibold text-[#555555] dark:text-[#A1A1AA] mt-0.5">
              People Helped
            </p>
          </div>
          <div className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl p-3 text-center">
            <p className="text-lg sm:text-xl font-extrabold font-mono tabular-nums">
              {profile.liveUpdates}
            </p>
            <p className="text-[11px] font-semibold text-[#555555] dark:text-[#A1A1AA] mt-0.5">
              Live Updates
            </p>
          </div>
          <div className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl p-3 text-center">
            <p className="text-lg sm:text-xl font-extrabold font-mono tabular-nums text-[#0A7A42] dark:text-[#34D399]">
              ₦{profile.moneyEarned.toLocaleString()}
            </p>
            <p className="text-[11px] font-semibold text-[#555555] dark:text-[#A1A1AA] mt-0.5">
              Money Earned
            </p>
          </div>
        </div>

        {/* Transparent Trust Score Audit History */}
        <div className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl p-3.5 text-left space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#111111] dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#0A7A42]" />
              <span>Verified Trust Ledger</span>
            </span>
            <span className="text-[11px] font-semibold text-[#555555] dark:text-[#A1A1AA]">
              Transparent Score Log
            </span>
          </div>
          {trustEvents.length === 0 ? (
            <p className="text-[11px] text-[#666666] dark:text-[#A1A1AA]">
              Your verified Trust Score changes (+5 Live Street updates, +10 completed Help, -20 reports) appear here cleanly.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {trustEvents.slice(0, 6).map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-2 bg-white dark:bg-[#16191B] px-2.5 py-1.5 rounded-lg text-[11px]"
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate text-[#111111] dark:text-white">
                      {ev.reason}
                    </p>
                    <p className="text-[10px] text-[#666666] dark:text-[#A1A1AA] truncate">
                      {ev.street || currentStreet} · {ev.timeAgo}
                    </p>
                  </div>
                  <span
                    className={`font-mono font-extrabold shrink-0 ${
                      ev.delta >= 0 ? 'text-[#0A7A42] dark:text-[#34D399]' : 'text-[#C62828]'
                    }`}
                  >
                    {ev.delta >= 0 ? `+${ev.delta}` : ev.delta}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* GALLERY + SAVED PLACE + SETTINGS */}
      <section className="bg-white dark:bg-[#16191B] rounded-2xl border border-black/8 dark:border-white/10 overflow-hidden shadow-xs">
        <div className="flex items-center gap-1 p-1.5 bg-[#F5F5F5] dark:bg-[#22262A] border-b border-black/8 dark:border-white/10 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'photos', label: `My Photos (${myPhotos.length})`, icon: ImageIcon },
              { id: 'videos', label: `My Videos (${myVideos.length})`, icon: Video },
              { id: 'voices', label: `Voice Notes (${myVoices.length})`, icon: Mic },
              { id: 'saved', label: `Saved Place (${savedVault.length})`, icon: Lock },
              { id: 'posts', label: `Posts (${myPosts.length + myHelps.length})`, icon: Bookmark },
              { id: 'settings', label: 'Settings', icon: Settings },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#16191B] text-[#0A7A42] dark:text-[#34D399] shadow-xs'
                    : 'text-[#555555] dark:text-[#A1A1AA]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-4">
          {/* MY PHOTOS GALLERY */}
          {subTab === 'photos' && (
            <div className="space-y-3">
              <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                Every photo you snap or post is saved permanently in your GEOFRED vault.
              </p>
              {myPhotos.length === 0 ? (
                <p className="text-xs text-center py-8 text-[#666666]">
                  No photos saved yet. Snap or post a photo from + Post!
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {myPhotos.map((photo) => (
                    <div
                      key={photo.id}
                      className="relative aspect-square rounded-xl overflow-hidden bg-[#F5F5F5] group"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenPhoto(photo)}
                        className="w-full h-full cursor-pointer"
                      >
                        <img
                          src={photo.url}
                          alt={photo.caption}
                          style={{ filter: photo.filter || undefined }}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </button>
                      <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await downloadBlobOrUrlToPhone(
                              photo.url,
                              photo.caption,
                              'jpg'
                            );
                            setSavedNoticeId(photo.id);
                          }}
                          aria-label="Save photo to phone"
                          className="w-7 h-7 rounded-lg bg-black/70 text-white flex items-center justify-center cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#FFC700]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteGalleryItem(photo.id)}
                          aria-label="Delete photo"
                          className="w-7 h-7 rounded-lg bg-black/70 text-white hover:bg-[#C62828] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MY VIDEOS GALLERY */}
          {subTab === 'videos' && (
            <div className="space-y-3">
              <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                All street videos you record or post stay saved here. Save to phone or delete anytime.
              </p>
              {myVideos.length === 0 ? (
                <p className="text-xs text-center py-8 text-[#666666]">
                  No videos recorded yet. Record one from + Post!
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {myVideos.map((vid) => (
                    <div
                      key={vid.id}
                      className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#111111] group"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenVideo(vid)}
                        className="w-full h-full text-left cursor-pointer"
                      >
                        <img
                          src={
                            vid.posterUrl ||
                            '/src/assets/images/fuel_station_lagos_1797442536651.jpg'
                          }
                          alt={vid.caption}
                          className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="w-11 h-11 rounded-full bg-[#0A7A42]/90 text-white flex items-center justify-center shadow-md">
                            <Play className="w-5 h-5 ml-0.5 fill-white" />
                          </span>
                        </div>
                        <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between text-[10px] font-bold text-white bg-black/60 px-2 py-0.5 rounded-md">
                          <span className="truncate">{vid.caption}</span>
                          <span className="font-mono shrink-0 ml-1">
                            {vid.duration || '0:20'}
                          </span>
                        </div>
                      </button>

                      <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            downloadBlobOrUrlToPhone(
                              vid.url,
                              vid.caption,
                              'webm'
                            )
                          }
                          aria-label="Save video to phone"
                          className="w-7 h-7 rounded-lg bg-black/70 text-white flex items-center justify-center cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#FFC700]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteGalleryItem(vid.id)}
                          aria-label="Delete video"
                          className="w-7 h-7 rounded-lg bg-black/70 text-white hover:bg-[#C62828] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MY VOICE NOTES */}
          {subTab === 'voices' && (
            <div className="space-y-3">
              <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                All voice notes you record are stored safely in your personal archive.
              </p>
              {myVoices.length === 0 ? (
                <p className="text-xs text-center py-8 text-[#666666]">
                  No voice notes yet. Tap + Post to record a voice post!
                </p>
              ) : (
                <div className="space-y-2.5">
                  {myVoices.map((v) => (
                    <div
                      key={v.id}
                      className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs text-[#555555] dark:text-[#A1A1AA]">
                        <span className="font-bold text-[#111111] dark:text-white">
                          {v.street}
                        </span>
                        <div className="flex items-center gap-2">
                          <span>{v.createdAt}</span>
                          <button
                            type="button"
                            onClick={() => onDeleteGalleryItem(v.id)}
                            aria-label="Delete voice note"
                            className="text-[#C62828] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <VoicePlayer
                        duration={v.duration || '0:18'}
                        transcript={v.caption}
                        voiceUrl={v.url || undefined}
                        compact
                      />
                      <p className="text-xs font-medium">{v.caption}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SAVED PLACE (PRIVATE SAFE BOX) */}
          {subTab === 'saved' && (
            <div className="space-y-3">
              <div className="bg-[#E8F5E9] dark:bg-[#0A7A42]/20 rounded-xl p-3 flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-[#0A7A42] dark:text-[#34D399] shrink-0" />
                <p className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5]">
                  Safe Place (Private Vault): Only you can see posts, photos &amp; videos saved here. Never deleted.
                </p>
              </div>

              {savedVault.length === 0 ? (
                <p className="text-xs text-center py-8 text-[#666666]">
                  Tap &ldquo;Save&rdquo; on any Street post to store it safely here.
                </p>
              ) : (
                <div className="space-y-3">
                  {savedVault.map((item) => (
                    <div
                      key={item.id}
                      className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-extrabold truncate">
                            {item.author}
                          </span>
                          <TrustBadge score={item.authorTrust} compact />
                          <span className="text-[11px] text-[#666666] dark:text-[#A1A1AA]">
                            · {item.savedAt}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveSavedItem(item.id)}
                          aria-label="Remove from Saved Place"
                          className="min-h-[34px] min-w-[34px] rounded-lg hover:bg-black/8 text-[#C62828] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-sm font-medium">{item.content}</p>

                      {item.imageUrl && (
                        <div className="relative">
                          <img
                            src={item.imageUrl}
                            alt={item.content}
                            className="w-full max-h-52 object-cover rounded-xl"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              downloadBlobOrUrlToPhone(
                                item.imageUrl!,
                                item.content,
                                'jpg'
                              )
                            }
                            className="absolute bottom-2 right-2 min-h-[32px] px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3 text-[#FFC700]" />
                            <span>Save to Phone</span>
                          </button>
                        </div>
                      )}
                      {item.videoUrl && (
                        <VideoPlayer
                          videoUrl={item.videoUrl}
                          posterUrl={item.videoPosterUrl}
                          duration={item.videoDuration || '0:24'}
                          compact
                        />
                      )}
                      {item.type === 'voice' && (
                        <VoicePlayer
                          duration={item.voiceDuration || '0:32'}
                          transcript={item.content}
                          compact
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MY POSTS & MY HELPS */}
          {subTab === 'posts' && (
            <div className="space-y-3">
              {myPosts.map((post) => (
                <div
                  key={post.id}
                  className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs text-[#555555] dark:text-[#A1A1AA]">
                    <span className="font-bold text-[#111111] dark:text-white">
                      {post.scope === 'world' ? 'Whole World 🌍' : post.street}
                    </span>
                    <div className="flex items-center gap-2">
                      <span>{post.timeAgo}</span>
                      <button
                        type="button"
                        onClick={() => onDeletePost(post.id)}
                        aria-label="Delete post"
                        className="text-[#C62828] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm font-medium">{post.content}</p>
                </div>
              ))}
              {myHelps.map((help) => (
                <div
                  key={help.id}
                  className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl p-3.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold">
                      Helped {help.poster} ({help.status})
                    </p>
                    <p className="text-xs text-[#555555] dark:text-[#A1A1AA] truncate">
                      {help.description}
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#0A7A42]">
                    ₦{help.amountNaira.toLocaleString()}
                  </span>
                </div>
              ))}
              {myPosts.length === 0 && myHelps.length === 0 && (
                <p className="text-xs text-center py-8 text-[#666666]">
                  Your new posts and accepted Help Me tasks will show here.
                </p>
              )}
            </div>
          )}

          {/* SETTINGS */}
          {subTab === 'settings' && (
            <div className="space-y-2.5">
              {/* Language */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A]">
                <div className="flex items-center gap-2.5">
                  <Globe className="w-4 h-4 text-[#0A7A42] shrink-0" />
                  <div>
                    <p className="text-sm font-bold">Auto-Translate Language</p>
                    <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                      Translate street posts &amp; chats
                    </p>
                  </div>
                </div>
                <select
                  value={profile.language}
                  onChange={(e) =>
                    onUpdateProfile({
                      language: e.target.value as LanguageOption,
                    })
                  }
                  aria-label="Language"
                  className="min-h-[42px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#16191B] border border-black/10 dark:border-white/15 text-xs font-bold"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              {/* Change Street */}
              <button
                type="button"
                onClick={onOpenStreetPicker}
                className="w-full min-h-[56px] p-3 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MapPin className="w-4 h-4 text-[#0A7A42] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold">Change Street</p>
                    <p className="text-xs text-[#555555] dark:text-[#A1A1AA] truncate">
                      {currentStreet}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-[#0A7A42]">Switch</span>
              </button>

              {/* Dark Mode */}
              <button
                type="button"
                onClick={() =>
                  onUpdateProfile({ darkMode: !profile.darkMode })
                }
                className="w-full min-h-[56px] p-3 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Moon className="w-4 h-4 text-[#0A7A42] shrink-0" />
                  <div>
                    <p className="text-sm font-bold">Dark Mode</p>
                    <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                      Night-friendly street display
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${
                    profile.darkMode
                      ? 'bg-[#0A7A42] text-white'
                      : 'bg-white dark:bg-[#16191B] border border-black/15 text-[#555555]'
                  }`}
                >
                  {profile.darkMode ? 'ON' : 'OFF'}
                </span>
              </button>

              {/* Notifications */}
              <button
                type="button"
                onClick={() =>
                  onUpdateProfile({
                    notificationsEnabled: !profile.notificationsEnabled,
                  })
                }
                className="w-full min-h-[56px] p-3 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Bell className="w-4 h-4 text-[#0A7A42] shrink-0" />
                  <div>
                    <p className="text-sm font-bold">Street Notifications</p>
                    <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                      Light, fuel, help &amp; save alerts
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${
                    profile.notificationsEnabled
                      ? 'bg-[#0A7A42] text-white'
                      : 'bg-white dark:bg-[#16191B] border border-black/15 text-[#555555]'
                  }`}
                >
                  {profile.notificationsEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              {/* Small Data Mode */}
              <button
                type="button"
                onClick={() =>
                  onUpdateProfile({ dataSaver: !profile.dataSaver })
                }
                className="w-full min-h-[56px] p-3 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Wifi className="w-4 h-4 text-[#0A7A42] shrink-0" />
                  <div>
                    <p className="text-sm font-bold">Small Data Mode</p>
                    <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                      Save data on cheap phones &amp; slow 3G
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${
                    profile.dataSaver
                      ? 'bg-[#0A7A42] text-white'
                      : 'bg-white dark:bg-[#16191B] border border-black/15 text-[#555555]'
                  }`}
                >
                  {profile.dataSaver ? 'ON' : 'OFF'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onResetDemo}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset App</span>
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-[#C62828]/35 text-[#C62828] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="bg-white dark:bg-[#16191B] rounded-2xl border border-black/8 dark:border-white/10 p-4 flex items-center gap-3">
        <ShieldCheck className="w-5 h-5 text-[#0A7A42] shrink-0" />
        <p className="text-xs text-[#555555] dark:text-[#A1A1AA] leading-relaxed">
          Your Street. Your World. Your Trust. Everything in your Gallery &amp; Saved Place stays preserved across refreshes.
        </p>
      </div>

      {/* Full Photo Lightbox */}
      {openPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex items-center justify-between text-white">
            <div>
              <p className="text-sm font-bold">{openPhoto.caption}</p>
              <p className="text-xs text-white/70">
                {openPhoto.street} · {openPhoto.createdAt}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  await downloadBlobOrUrlToPhone(
                    openPhoto.url,
                    openPhoto.caption,
                    'jpg'
                  );
                  setSavedNoticeId(openPhoto.id);
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>
                  {savedNoticeId === openPhoto.id ? 'Saved!' : 'Save to Phone'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = openPhoto.id;
                  setOpenPhoto(null);
                  onDeleteGalleryItem(id);
                }}
                aria-label="Delete photo"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#C62828]/85 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpenPhoto(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className="flex-1 flex items-center justify-center my-4">
            <img
              src={openPhoto.url}
              alt={openPhoto.caption}
              style={{ filter: openPhoto.filter || undefined }}
              className="max-h-[78vh] max-w-full rounded-2xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Full Video Lightbox */}
      {openVideo && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-xl w-full mx-auto space-y-3">
            <div className="flex items-center justify-between text-white">
              <span className="text-sm font-bold">{openVideo.caption}</span>
              <button
                type="button"
                onClick={() => setOpenVideo(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <VideoPlayer
              videoUrl={openVideo.url}
              posterUrl={openVideo.posterUrl}
              duration={openVideo.duration}
              caption={openVideo.caption}
            />
          </div>
        </div>
      )}
    </div>
  );
}
