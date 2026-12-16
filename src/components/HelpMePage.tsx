import {
  Camera,
  CheckCircle2,
  Languages,
  LocateFixed,
  MapPin,
  MessageCircle,
  Mic,
  Phone,
  Plus,
  Search,
  Square,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { HelpRequest, LanguageOption, NearbyPerson } from '../types';
import {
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

interface HelpMePageProps {
  requests: HelpRequest[];
  currentStreet: string;
  userLanguage: LanguageOption;
  nearbyPeople: NearbyPerson[];
  gpsActive: boolean;
  gpsLoading: boolean;
  onDetectGps: () => void;
  onOpenNearbyFinder: () => void;
  onAcceptHelp: (requestId: string) => void;
  onCompleteHelp: (requestId: string) => void;
  onDeleteHelpRequest: (requestId: string) => void;
  onOpenChatForHelp: (request: HelpRequest) => void;
  onOpenChatWithPerson: (person: NearbyPerson) => void;
  onCallHelper: (
    type: 'voice' | 'video',
    name: string,
    avatarUrl?: string,
    trustScore?: number,
    phoneNumber?: string
  ) => void;
  onCreateHelpRequest: (payload: {
    description: string;
    location: string;
    amountNaira: number;
    mediaType?: 'photo' | 'video' | 'voice';
    mediaUrl?: string;
    videoPosterUrl?: string;
    voiceDuration?: string;
  }) => void;
}

export function HelpMePage({
  requests,
  currentStreet,
  userLanguage,
  nearbyPeople,
  gpsActive,
  gpsLoading,
  onDetectGps,
  onOpenNearbyFinder,
  onAcceptHelp,
  onCompleteHelp,
  onDeleteHelpRequest,
  onOpenChatForHelp,
  onOpenChatWithPerson,
  onCallHelper,
  onCreateHelpRequest,
}: HelpMePageProps) {
  const [query, setQuery] = useState('');
  const [activeHelpModal, setActiveHelpModal] = useState<HelpRequest | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [translatedIds, setTranslatedIds] = useState<Record<string, boolean>>({});
  const [cameraMode, setCameraMode] = useState<'photo' | 'video' | null>(null);

  const [newNeed, setNewNeed] = useState('');
  const [newLocation, setNewLocation] = useState(currentStreet);
  const [newLocationEdited, setNewLocationEdited] = useState(false);
  const [newAmount, setNewAmount] = useState('2500');
  const [mediaType, setMediaType] = useState<'none' | 'photo' | 'video' | 'voice'>('none');
  const [mediaUrl, setMediaUrl] = useState('');
  const [videoPosterUrl, setVideoPosterUrl] = useState('');
  const [videoDuration, setVideoDuration] = useState('0:12');
  const [voiceRec, setVoiceRec] = useState(false);
  const [voiceSec, setVoiceSec] = useState(0);
  const voiceSecRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRef = useRef<SpeechSessionHandle | null>(null);

  useEffect(() => {
    if (!newLocationEdited) {
      setNewLocation(currentStreet);
    }
  }, [currentStreet, newLocationEdited]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (speechRef.current) speechRef.current.stop();
    };
  }, []);

  const filteredRequests = requests.filter((req) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      req.description.toLowerCase().includes(q) ||
      req.location.toLowerCase().includes(q) ||
      req.poster.toLowerCase().includes(q)
    );
  });

  const handleIFitHelpClick = (req: HelpRequest) => {
    if (req.status === 'open') {
      onAcceptHelp(req.id);
      setActiveHelpModal({ ...req, status: 'accepted' });
    } else {
      setActiveHelpModal(req);
    }
  };

  const handleMarkWorkDone = () => {
    if (!activeHelpModal) return;
    onCompleteHelp(activeHelpModal.id);
    setActiveHelpModal(null);
  };

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'photo' | 'video'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    setMediaType(kind);
    setMediaUrl(dataUrl);
    if (kind === 'video') {
      const meta = await extractVideoMetadata(dataUrl);
      setVideoPosterUrl(meta.posterUrl || '');
      setVideoDuration(meta.duration);
    }
  };

  const toggleHelpVoice = async () => {
    if (voiceRec) {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (speechRef.current) {
        try {
          speechRef.current.stop();
        } catch {
          // Ignore
        }
        speechRef.current = null;
      }
      setVoiceRec(false);
      setMediaType('voice');
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      return;
    }

    setVoiceSec(0);
    voiceSecRef.current = 0;
    setVoiceRec(true);
    setMediaType('voice');
    setMediaUrl('');
    timerRef.current = window.setInterval(() => {
      voiceSecRef.current += 1;
      setVoiceSec(voiceSecRef.current);
    }, 1000);

    speechRef.current = startSpeechTranscript((spoken) => {
      if (spoken) setNewNeed(spoken);
    });

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = getSupportedAudioMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        recorderRef.current = recorder;
        chunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunksRef.current, {
            type: recorder.mimeType || mimeType || 'audio/webm',
          });
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setMediaUrl(reader.result);
            }
          };
          reader.readAsDataURL(blob);
        };
        recorder.start(250);
      }
    } catch {
      // Visual timer fallback
    }
  };

  const handleSubmitNewHelp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNeed.trim()) return;
    const parsed = Math.max(
      500,
      parseInt(newAmount.replace(/[^0-9]/g, ''), 10) || 1500
    );
    onCreateHelpRequest({
      description: newNeed.trim(),
      location: newLocation.trim() || currentStreet.split(',')[0],
      amountNaira: parsed,
      mediaType: mediaType === 'none' ? undefined : mediaType,
      mediaUrl: mediaUrl || undefined,
      videoPosterUrl: mediaType === 'video' ? videoPosterUrl || undefined : undefined,
      voiceDuration:
        mediaType === 'voice'
          ? formatMediaDuration(Math.max(4, voiceSecRef.current || voiceSec))
          : mediaType === 'video'
            ? videoDuration
            : undefined,
    });
    setNewNeed('');
    setNewAmount('2500');
    setMediaType('none');
    setMediaUrl('');
    setVideoPosterUrl('');
    setVoiceSec(0);
    voiceSecRef.current = 0;
    setShowNewForm(false);
  };

  return (
    <div className="space-y-4">
      {/* Top Header + CTA */}
      <section className="bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-sm rounded-2xl border border-black/8 dark:border-white/10 p-4 sm:p-5 space-y-3.5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
              Need Help? Someone Near You Can Help
            </h1>
            <p className="text-xs text-[#555555] dark:text-[#A1A1AA] mt-0.5">
              Real tasks near {currentStreet} · Earn cash &amp; +10 Trust Score
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onDetectGps}
              disabled={gpsLoading}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                gpsActive
                  ? 'bg-[#FFC700] text-[#111111]'
                  : 'bg-[#0A7A42]/12 text-[#0A7A42] border border-[#0A7A42]/25'
              }`}
            >
              <LocateFixed className="w-4 h-4 shrink-0" />
              <span>{gpsLoading ? 'Locating...' : gpsActive ? 'GPS On' : 'Activate GPS'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewForm(true)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Post Help Request</span>
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#666666] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="What do you need? carry load, cook, buy rice, bike..."
            className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm focus:outline-none focus:border-[#0A7A42]"
          />
        </div>
      </section>

      {/* Helpers Close to You */}
      <section className="bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-sm rounded-2xl border border-black/8 dark:border-white/10 p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 text-[#0A7A42] shrink-0" />
            <h2 className="text-sm font-extrabold truncate">
              Verified Helpers Close to You
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenNearbyFinder}
            className="text-xs font-extrabold text-[#0A7A42] dark:text-[#34D399] whitespace-nowrap cursor-pointer"
          >
            Find Anyone &amp; Filter Distance →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {nearbyPeople.slice(0, 3).map((person) => (
            <div
              key={person.id}
              className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl p-3 space-y-2 border border-black/6 dark:border-white/8"
            >
              <div className="flex items-center gap-2">
                {person.avatarUrl ? (
                  <img
                    src={person.avatarUrl}
                    alt={person.name}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-[#0A7A42] text-white font-bold flex items-center justify-center text-xs shrink-0">
                    {person.initials}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-extrabold truncate">
                    {person.name}
                  </p>
                  <p className="text-[11px] font-bold text-[#0A7A42] dark:text-[#34D399]">
                    {formatDistanceLabel(person.distanceKm)}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-[#555555] dark:text-[#A1A1AA] truncate">
                {person.skill}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onCallHelper(
                      'voice',
                      person.name,
                      person.avatarUrl,
                      person.trustScore,
                      person.phoneNumber
                    )
                  }
                  className="min-h-[34px] rounded-lg bg-[#0A7A42] text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Phone className="w-3 h-3" />
                  <span>Call</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCallHelper(
                      'video',
                      person.name,
                      person.avatarUrl,
                      person.trustScore,
                      person.phoneNumber
                    )
                  }
                  className="min-h-[34px] rounded-lg bg-[#FFC700] text-[#111111] text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Video className="w-3 h-3" />
                  <span>Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenChatWithPerson(person)}
                  className="min-h-[34px] rounded-lg bg-white dark:bg-[#16191B] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Mic className="w-3 h-3 text-[#0A7A42]" />
                  <span>Voice</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Help Cards */}
      {filteredRequests.length === 0 ? (
        <div className="bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-sm rounded-2xl border border-black/8 dark:border-white/10 p-8 text-center space-y-3">
          <p className="text-base font-extrabold">
            {requests.length === 0
              ? 'No help requests in your street yet'
              : `No help requests match "${query}"`}
          </p>
          <p className="text-xs text-[#666666] dark:text-[#A1A1AA] max-w-sm mx-auto">
            {requests.length === 0
              ? 'Post what you need help with — carry load, market errand, bike ride, or repairs — and neighbors near you can help.'
              : 'Clear search or post a new Help Request for neighbors nearby.'}
          </p>
          <button
            type="button"
            onClick={() => setShowNewForm(true)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Post Help Request</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
          {filteredRequests.map((req) => {
            const isTranslated = !!translatedIds[req.id];
            const translatedDesc = translatePostText(
              req.description,
              undefined,
              userLanguage
            );

            return (
              <article
                key={req.id}
                className="bg-white/95 dark:bg-[#16191B]/95 backdrop-blur-sm rounded-2xl border border-black/8 dark:border-white/10 p-4 flex flex-col justify-between gap-3.5 shadow-xs"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {req.avatarUrl ? (
                        <img
                          src={req.avatarUrl}
                          alt={req.poster}
                          className="w-11 h-11 rounded-full object-cover border border-black/10 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-[#0A7A42] text-white font-bold flex items-center justify-center text-sm shrink-0">
                          {req.posterInitials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-sm truncate">
                            {req.poster}
                          </span>
                          <TrustBadge score={req.trustScore} compact />
                        </div>
                        <p className="text-xs text-[#555555] dark:text-[#A1A1AA] flex items-center gap-1 mt-0.5 truncate">
                          <MapPin className="w-3.5 h-3.5 text-[#0A7A42] shrink-0" />
                          <span>
                            {req.location} · {req.distance}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono font-extrabold tabular-nums text-base text-[#0A7A42] dark:text-[#34D399]">
                        ₦{req.amountNaira.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteHelpRequest(req.id)}
                        aria-label="Delete help request"
                        title="Delete help request"
                        className="min-h-[34px] min-w-[34px] rounded-lg hover:bg-[#C62828]/10 text-[#C62828] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-[15px] font-medium leading-relaxed">
                    {req.description}
                  </p>

                  {req.mediaType === 'voice' && (
                    <VoicePlayer
                      duration={req.voiceDuration || '0:12'}
                      transcript={req.description}
                      voiceUrl={req.mediaUrl}
                      compact
                    />
                  )}
                  {req.mediaType === 'photo' && req.mediaUrl && (
                    <img
                      src={req.mediaUrl}
                      alt={`Help request from ${req.poster}`}
                      className="w-full h-40 object-cover rounded-xl border border-black/8"
                    />
                  )}
                  {req.mediaType === 'video' && req.mediaUrl && (
                    <VideoPlayer
                      videoUrl={req.mediaUrl}
                      posterUrl={req.videoPosterUrl}
                      duration={req.voiceDuration || '0:15'}
                      caption={req.description}
                      compact
                    />
                  )}

                  {isTranslated && (
                    <p className="text-xs bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl px-3 py-2">
                      <span className="font-bold text-[#0A7A42] dark:text-[#34D399]">
                        Translated ({userLanguage}):{' '}
                      </span>
                      {translatedDesc}
                    </p>
                  )}

                  <div className="flex items-center justify-between text-xs text-[#666666] dark:text-[#A1A1AA]">
                    <span>Posted {req.timeAgo}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setTranslatedIds((prev) => ({
                          ...prev,
                          [req.id]: !prev[req.id],
                        }))
                      }
                      className="inline-flex items-center gap-1 font-bold text-[#0A7A42] dark:text-[#34D399] hover:underline cursor-pointer"
                    >
                      <Languages className="w-3.5 h-3.5" />
                      <span>{isTranslated ? 'Hide' : 'Translate'}</span>
                    </button>
                  </div>
                </div>

                {/* Action Buttons: I Fit Help + Chat + Call + Video */}
                <div className="grid grid-cols-[1fr_auto_auto_auto] gap-1.5 pt-1">
                  {req.status === 'completed' ? (
                    <div className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Done (+10)</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleIFitHelpClick(req)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        req.status === 'accepted'
                          ? 'bg-[#FFC700] text-[#111111] hover:brightness-95'
                          : 'bg-[#0A7A42] hover:bg-[#075D32] text-white'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {req.status === 'accepted' ? 'Work Done' : 'I Fit Help'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenChatForHelp(req)}
                    aria-label="Chat"
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] hover:bg-black/8 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">Chat</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onCallHelper('voice', req.poster, req.avatarUrl, req.trustScore)
                    }
                    aria-label="Voice call"
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] hover:bg-black/8 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Phone className="w-4 h-4 text-[#0A7A42] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onCallHelper('video', req.poster, req.avatarUrl, req.trustScore)
                    }
                    aria-label="Video call"
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] hover:bg-black/8 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Video className="w-4 h-4 text-[#0A7A42] shrink-0" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Accepted Help Modal */}
      {activeHelpModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Help Accepted"
        >
          <div className="bg-white dark:bg-[#16191B] w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-5 space-y-4">
            <div className="w-10 h-1.5 bg-black/15 dark:bg-white/20 rounded-full mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#0A7A42]/12 text-[#0A7A42] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold">Help Accepted!</h3>
                  <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                    {activeHelpModal.poster} · ₦
                    {activeHelpModal.amountNaira.toLocaleString()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveHelpModal(null)}
                aria-label="Close modal"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl p-3.5 space-y-2">
              <p className="text-sm font-bold leading-relaxed">
                You don accept. Do work, click Work Done to get paid +10 Trust Score.
              </p>
              <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                {activeHelpModal.description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleMarkWorkDone}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white font-bold text-sm cursor-pointer"
              >
                Work Done (+10)
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = activeHelpModal;
                  setActiveHelpModal(null);
                  onOpenChatForHelp(target);
                }}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#FFC700] text-[#111111] font-bold text-sm cursor-pointer"
              >
                Chat {activeHelpModal.poster}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Help Request Modal with Real Device Camera / Video / Voice */}
      {showNewForm && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Post Help Request"
        >
          <form
            onSubmit={handleSubmitNewHelp}
            className="bg-white dark:bg-[#16191B] w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="w-10 h-1.5 bg-black/15 dark:bg-white/20 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold">Post Help Request</h3>
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                aria-label="Close form"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">
                  What do you need?
                </label>
                <textarea
                  required
                  rows={3}
                  value={newNeed}
                  onChange={(e) => setNewNeed(e.target.value)}
                  placeholder="e.g. I need someone to carry load or buy rice for market..."
                  className="w-full p-3 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm focus:outline-none focus:border-[#0A7A42]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Location</label>
                  <input
                    type="text"
                    required
                    value={newLocation}
                    onChange={(e) => {
                      setNewLocationEdited(true);
                      setNewLocation(e.target.value);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">
                    How much you go pay? (₦)
                  </label>
                  <input
                    type="number"
                    min={500}
                    step={500}
                    required
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Attach Photo / Video / Real Voice Note */}
              <div className="space-y-2">
                <p className="text-xs font-bold">
                  Explain with Camera, Phone Media, or Voice Note (Optional)
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCameraMode('photo')}
                    className="min-h-[44px] px-2 py-2 rounded-xl bg-[#0A7A42]/12 text-[#0A7A42] text-xs font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Snap</span>
                  </button>

                  <label className="min-h-[44px] px-2 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-xs font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer">
                    <Camera className="w-4 h-4 text-[#0A7A42]" />
                    <span>Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleFileChange(e, 'photo')}
                      className="hidden"
                    />
                  </label>

                  <label className="min-h-[44px] px-2 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-xs font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer">
                    <Video className="w-4 h-4 text-[#0A7A42]" />
                    <span>Video</span>
                    <input
                      type="file"
                      accept="video/*"
                      onChange={(e) => handleFileChange(e, 'video')}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={toggleHelpVoice}
                    className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                      voiceRec
                        ? 'bg-[#C62828] text-white'
                        : 'bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10'
                    }`}
                  >
                    {voiceRec ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-white" />
                        <span>{voiceSec}s</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4 text-[#0A7A42]" />
                        <span>Voice</span>
                      </>
                    )}
                  </button>
                </div>

                {mediaType !== 'none' && !voiceRec && (
                  <p className="text-xs text-[#0A7A42] font-bold">
                    ✓ {mediaType.toUpperCase()} attached to your Help Request
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white font-bold text-sm cursor-pointer"
            >
              Post Help Request
            </button>
          </form>
        </div>
      )}

      {cameraMode && (
        <CameraModal
          mode={cameraMode}
          onCapturePhoto={(dataUrl) => {
            setMediaType('photo');
            setMediaUrl(dataUrl);
          }}
          onCaptureVideo={(vUrl, pUrl, dur) => {
            setMediaType('video');
            setMediaUrl(vUrl);
            setVideoPosterUrl(pUrl);
            setVideoDuration(dur);
          }}
          onClose={() => setCameraMode(null)}
        />
      )}
    </div>
  );
}
