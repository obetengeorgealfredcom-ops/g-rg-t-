import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  CreditCard,
  FileText,
  Languages,
  MapPin,
  Mic,
  Paperclip,
  Phone,
  Plus,
  Search,
  Send,
  Smile,
  Square,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ChatMessage, ChatThread, LanguageOption, NearbyPerson } from '../types';
import {
  buildMapLink,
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

interface ChatPageProps {
  chats: ChatThread[];
  activeChatId: string | null;
  userLanguage: LanguageOption;
  currentStreet: string;
  gpsInfo?: {
    lat: number;
    lng: number;
    accuracyMeters: number;
    fullAddress: string;
    city: string;
    country: string;
  } | null;
  nearbyPeople: NearbyPerson[];
  onOpenNearbyFinder: () => void;
  onOpenChatWithPerson: (person: NearbyPerson) => void;
  onSelectChat: (chatId: string | null) => void;
  onSendMessage: (
    chatId: string,
    payload: Omit<ChatMessage, 'id' | 'sender' | 'time'>
  ) => void;
  onCreateNewChat: (name: string) => void;
  onPayForHelp: (chatId: string) => void;
  onMarkChatWorkDone: (chatId: string) => void;
  onStartCall: (
    type: 'voice' | 'video',
    name: string,
    avatarUrl?: string,
    trustScore?: number,
    phoneNumber?: string
  ) => void;
}

const CHAT_EMOJIS = ['👍', '✅', '🙏', '😂', '⚡', '🚗', '💰', '🌍'];

export function ChatPage({
  chats,
  activeChatId,
  userLanguage,
  currentStreet,
  gpsInfo,
  nearbyPeople,
  onOpenNearbyFinder,
  onOpenChatWithPerson,
  onSelectChat,
  onSendMessage,
  onCreateNewChat,
  onPayForHelp,
  onMarkChatWorkDone,
  onStartCall,
}: ChatPageProps) {
  const [chatSearch, setChatSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [liveSpeechPreview, setLiveSpeechPreview] = useState('');
  const [micDenied, setMicDenied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const recordSecRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const liveTranscriptRef = useRef<string>('');
  const recognitionRef = useRef<SpeechSessionHandle | null>(null);
  const cancelRecordingRef = useRef(false);

  const [attachOpen, setAttachOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<'photo' | 'video' | null>(null);
  const [newChatModal, setNewChatModal] = useState(false);
  const [newChatName, setNewChatName] = useState('');
  const [payConfirmOpen, setPayConfirmOpen] = useState(false);
  const [translatedMsgIds, setTranslatedMsgIds] = useState<Record<string, boolean>>({});
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recognitionRef.current) recognitionRef.current.stop();
    };
  }, []);

  const filteredChats = chats.filter((c) =>
    chatSearch.trim()
      ? c.name.toLowerCase().includes(chatSearch.toLowerCase()) ||
        c.lastMessage.toLowerCase().includes(chatSearch.toLowerCase())
      : true
  );

  const selectedChat = chats.find((c) => c.id === activeChatId) || chats[0] || null;
  const mobileThreadOpen = activeChatId !== null && selectedChat !== null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChat || !draft.trim()) return;
    onSendMessage(selectedChat.id, { text: draft.trim() });
    setDraft('');
    setEmojiOpen(false);
    setAttachOpen(false);
  };

  const stopVoiceRecording = (shouldSend: boolean) => {
    if (!selectedChat) return;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    cancelRecordingRef.current = !shouldSend;
    setRecordingVoice(false);
    const dur = formatMediaDuration(Math.max(2, recordSecRef.current));
    const transcriptText =
      liveTranscriptRef.current.trim() || 'Voice note';

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      const targetChatId = selectedChat.id;
      const recorder = mediaRecorderRef.current;
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((t) => t.stop());
        if (cancelRecordingRef.current) return;
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mime });
        if (blob.size === 0) {
          onSendMessage(targetChatId, {
            isVoiceNote: true,
            voiceDuration: dur,
            text: transcriptText,
          });
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          onSendMessage(targetChatId, {
            isVoiceNote: true,
            voiceDuration: dur,
            voiceUrl: typeof reader.result === 'string' ? reader.result : undefined,
            text: transcriptText,
          });
        };
        reader.readAsDataURL(blob);
      };
      try {
        if (recorder.state === 'recording') {
          recorder.requestData();
        }
      } catch {
        // Ignore requestData unsupported
      }
      recorder.stop();
    } else if (shouldSend) {
      onSendMessage(selectedChat.id, {
        isVoiceNote: true,
        voiceDuration: dur,
        text: transcriptText,
      });
    }

    setRecordSec(0);
    recordSecRef.current = 0;
    liveTranscriptRef.current = '';
    setLiveSpeechPreview('');
  };

  const toggleVoiceNote = async () => {
    if (!selectedChat) return;
    if (recordingVoice) {
      stopVoiceRecording(true);
      return;
    }

    setMicDenied(false);
    cancelRecordingRef.current = false;
    setRecordSec(0);
    recordSecRef.current = 0;
    liveTranscriptRef.current = '';
    setLiveSpeechPreview('');
    setRecordingVoice(true);
    timerRef.current = window.setInterval(() => {
      recordSecRef.current += 1;
      setRecordSec(recordSecRef.current);
    }, 1000);

    recognitionRef.current = startSpeechTranscript((text) => {
      liveTranscriptRef.current = text;
      setLiveSpeechPreview(text);
    });

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = getSupportedAudioMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        audioChunksRef.current = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        recorder.start(250);
      } else {
        setMicDenied(true);
      }
    } catch {
      setMicDenied(true);
    }
  };

  const handleFileAttach = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'photo' | 'video' | 'doc' | 'audio'
  ) => {
    if (!selectedChat) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachOpen(false);

    if (kind === 'doc') {
      onSendMessage(selectedChat.id, {
        documentName: file.name,
        text: `Document: ${file.name}`,
      });
      return;
    }

    const dataUrl = await readFileAsDataUrl(file);
    if (kind === 'photo') {
      onSendMessage(selectedChat.id, {
        photoUrl: dataUrl,
        text: 'Photo sent',
      });
    } else if (kind === 'audio') {
      onSendMessage(selectedChat.id, {
        isVoiceNote: true,
        voiceDuration: '0:12',
        voiceUrl: dataUrl,
        text: file.name.replace(/\.[^/.]+$/, '') || 'Voice note',
      });
    } else {
      onSendMessage(selectedChat.id, {
        videoUrl: dataUrl,
        videoPosterUrl: '/src/assets/images/fuel_station_lagos_1797442536651.jpg',
        videoDuration: '0:16',
        text: 'Video sent',
      });
    }
  };

  return (
    <>
      <div className="bg-white dark:bg-[#16191B] rounded-2xl border border-black/8 dark:border-white/10 overflow-hidden md:grid md:grid-cols-[310px_1fr] min-h-[580px] shadow-xs">
        {/* Chat List */}
        <div
          className={`border-b md:border-b-0 md:border-r border-black/8 dark:border-white/10 flex flex-col ${
            mobileThreadOpen ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-3.5 border-b border-black/8 dark:border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-base font-extrabold">Chats</h1>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenNearbyFinder}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Close to Me</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewChatModal(true)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder="Search chats..."
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] text-xs focus:outline-none"
              />
            </div>

            {/* 1-Tap Close Neighbors Strip */}
            {nearbyPeople.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-0.5">
                {nearbyPeople.slice(0, 4).map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => onOpenChatWithPerson(person)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#E8F5E9] dark:bg-[#0A7A42]/20 border border-[#0A7A42]/20 shrink-0 cursor-pointer"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#0A7A42]" />
                    <span className="text-[11px] font-extrabold text-[#111111] dark:text-white whitespace-nowrap">
                      {person.name.split(' ')[0]}
                    </span>
                    <span className="text-[10px] font-bold text-[#0A7A42] dark:text-[#34D399] whitespace-nowrap">
                      {formatDistanceLabel(person.distanceKm)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="divide-y divide-black/6 dark:divide-white/8 overflow-y-auto flex-1">
            {filteredChats.map((chat) => {
              const isSelected = selectedChat?.id === chat.id;
              return (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => onSelectChat(chat.id)}
                  className={`w-full text-left px-3.5 py-3 flex items-center gap-3 min-h-[68px] transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0A7A42]/10'
                      : 'hover:bg-[#F5F5F5] dark:hover:bg-white/5'
                  }`}
                >
                  {chat.avatarUrl ? (
                    <img
                      src={chat.avatarUrl}
                      alt={chat.name}
                      className="w-11 h-11 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-[#0A7A42] text-white font-bold flex items-center justify-center text-sm shrink-0">
                      {chat.initials}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-extrabold text-sm truncate">
                          {chat.name}
                        </span>
                        <TrustBadge score={chat.trustScore} compact />
                      </div>
                      <span className="text-[11px] text-[#666666] dark:text-[#A1A1AA] shrink-0">
                        {chat.timeAgo}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <p className="text-xs text-[#555555] dark:text-[#A1A1AA] truncate">
                        {chat.lastMessage}
                      </p>
                      {chat.unreadCount > 0 && (
                        <span className="w-5 h-5 rounded-full bg-[#0A7A42] text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {chat.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Conversation Panel */}
        {selectedChat && (
          <div
            className={`flex flex-col justify-between min-h-[580px] ${
              mobileThreadOpen ? 'flex' : 'hidden md:flex'
            }`}
          >
            {/* Top Header */}
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 py-3 border-b border-black/8 dark:border-white/10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectChat(null)}
                    aria-label="Back to chat list"
                    className="md:hidden min-h-[44px] min-w-[44px] -ml-2 rounded-xl flex items-center justify-center hover:bg-[#F5F5F5] dark:hover:bg-white/10 cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  {selectedChat.avatarUrl ? (
                    <img
                      src={selectedChat.avatarUrl}
                      alt={selectedChat.name}
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#0A7A42] text-white font-bold flex items-center justify-center text-sm shrink-0">
                      {selectedChat.initials}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-extrabold text-sm truncate">
                        {selectedChat.name}
                      </span>
                      <TrustBadge score={selectedChat.trustScore} compact />
                    </div>
                    <p className="text-xs text-[#0A7A42] dark:text-[#34D399] font-semibold">
                      {selectedChat.online ? 'Online now' : 'Recently active'}
                    </p>
                  </div>
                </div>

                {/* Voice Call & Video Call Icons */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onStartCall(
                        'voice',
                        selectedChat.name,
                        selectedChat.avatarUrl,
                        selectedChat.trustScore
                      )
                    }
                    aria-label="Voice call"
                    className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Phone className="w-4 h-4" />
                    <span className="hidden sm:inline">Call</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartCall(
                        'video',
                        selectedChat.name,
                        selectedChat.avatarUrl,
                        selectedChat.trustScore
                      )
                    }
                    aria-label="Video call"
                    className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                    <span className="hidden sm:inline">Video</span>
                  </button>
                </div>
              </div>

              {/* Help Me Escrow Bar */}
              {selectedChat.helpAmountNaira && (
                <div className="bg-[#F5F5F5] dark:bg-[#22262A] px-4 py-2.5 border-b border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">
                      Help Me: {selectedChat.helpTitle}
                    </p>
                    <p className="text-[11px] text-[#555555] dark:text-[#A1A1AA] font-mono tabular-nums">
                      ₦{selectedChat.helpAmountNaira.toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={selectedChat.helpPaid}
                      onClick={() => setPayConfirmOpen(true)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                        selectedChat.helpPaid
                          ? 'bg-[#0A7A42]/15 text-[#0A7A42] cursor-default'
                          : 'bg-[#0A7A42] hover:bg-[#075D32] text-white'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>
                        {selectedChat.helpPaid
                          ? 'Paid'
                          : `Pay Now ₦${selectedChat.helpAmountNaira.toLocaleString()}`}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={selectedChat.helpDone}
                      onClick={() => onMarkChatWorkDone(selectedChat.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                        selectedChat.helpDone
                          ? 'bg-[#FFC700]/45 text-[#111111] cursor-default'
                          : 'bg-[#FFC700] text-[#111111]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{selectedChat.helpDone ? 'Done (+10)' : 'Work Done'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Messages Feed */}
              <div className="flex-1 p-4 space-y-3 max-h-[370px] overflow-y-auto bg-[#FAFAFA] dark:bg-[#101214]">
                {selectedChat.messages.map((msg) => {
                  if (msg.sender === 'system') {
                    return (
                      <div
                        key={msg.id}
                        className="text-center text-xs font-bold text-[#0A7A42] dark:text-[#34D399] bg-[#E8F5E9] dark:bg-[#0A7A42]/20 rounded-xl py-2 px-3 mx-auto max-w-sm"
                      >
                        {msg.text}
                      </div>
                    );
                  }

                  const isMe = msg.sender === 'me';
                  const showTrans = !!translatedMsgIds[msg.id];
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm space-y-2 ${
                          isMe
                            ? 'bg-[#0A7A42] text-white rounded-br-sm'
                            : 'bg-[#E8F5E9] dark:bg-[#1F2923] text-[#111111] dark:text-[#F5F5F5] rounded-bl-sm'
                        }`}
                      >
                        {msg.photoUrl && (
                          <button
                            type="button"
                            onClick={() => setLightboxPhoto(msg.photoUrl || null)}
                            className="block rounded-xl overflow-hidden cursor-pointer"
                          >
                            <img
                              src={msg.photoUrl}
                              alt="Chat attachment"
                              className="max-h-48 w-full object-cover rounded-xl"
                            />
                          </button>
                        )}

                        {msg.videoUrl && (
                          <div className="min-w-[220px]">
                            <VideoPlayer
                              videoUrl={msg.videoUrl}
                              posterUrl={msg.videoPosterUrl}
                              duration={msg.videoDuration || '0:16'}
                              compact
                            />
                          </div>
                        )}

                        {msg.isVoiceNote && (
                          <div className="min-w-[220px]">
                            <VoicePlayer
                              duration={msg.voiceDuration || '0:24'}
                              transcript={msg.text || 'Voice note'}
                              voiceUrl={msg.voiceUrl}
                              defaultTargetLanguage={
                                userLanguage === 'English' ? 'Spanish' : userLanguage
                              }
                              compact
                            />
                          </div>
                        )}

                        {msg.documentName && (
                          <div className="flex items-center gap-2 bg-black/10 rounded-xl p-2 text-xs font-bold">
                            <FileText className="w-4 h-4 shrink-0" />
                            <span className="truncate">{msg.documentName}</span>
                          </div>
                        )}

                        {msg.locationLabel && (
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            <MapPin className="w-4 h-4 shrink-0" />
                            <span>{msg.locationLabel}</span>
                          </div>
                        )}

                        {msg.text && <p className="leading-relaxed">{msg.text}</p>}

                        {msg.text && showTrans && (
                          <p
                            className={`text-xs pt-1 border-t ${
                              isMe
                                ? 'border-white/20 text-white/90'
                                : 'border-black/10 dark:border-white/15 text-[#0A7A42] dark:text-[#34D399]'
                            }`}
                          >
                            {translatePostText(msg.text, undefined, userLanguage)}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 mt-1 px-1">
                        <span className="text-[10px] text-[#666666] dark:text-[#A1A1AA] tabular-nums">
                          {msg.time}
                        </span>
                        {msg.text && (
                          <button
                            type="button"
                            onClick={() =>
                              setTranslatedMsgIds((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            className="text-[10px] font-bold text-[#0A7A42] dark:text-[#34D399] inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <Languages className="w-3 h-3" />
                            <span>{showTrans ? 'Hide' : 'Translate'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Attach / Emoji Popovers + Full Input Bar */}
            <div className="border-t border-black/8 dark:border-white/10 bg-white dark:bg-[#16191B]">
              {attachOpen && (
                <div className="p-3 border-b border-black/8 dark:border-white/10 grid grid-cols-5 gap-2 bg-[#F5F5F5] dark:bg-[#22262A]">
                  <label className="min-h-[52px] rounded-xl bg-white dark:bg-[#16191B] flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer">
                    <Camera className="w-4 h-4 text-[#0A7A42]" />
                    <span>Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleFileAttach(e, 'photo')}
                      className="hidden"
                    />
                  </label>
                  <label className="min-h-[52px] rounded-xl bg-white dark:bg-[#16191B] flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer">
                    <Video className="w-4 h-4 text-[#0A7A42]" />
                    <span>Video</span>
                    <input
                      type="file"
                      accept="video/*"
                      onChange={(e) => handleFileAttach(e, 'video')}
                      className="hidden"
                    />
                  </label>
                  <label className="min-h-[52px] rounded-xl bg-white dark:bg-[#16191B] flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer">
                    <Mic className="w-4 h-4 text-[#0A7A42]" />
                    <span>Audio</span>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={(e) => handleFileAttach(e, 'audio')}
                      className="hidden"
                    />
                  </label>
                  <label className="min-h-[52px] rounded-xl bg-white dark:bg-[#16191B] flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer">
                    <FileText className="w-4 h-4 text-[#0A7A42]" />
                    <span>Doc</span>
                    <input
                      type="file"
                      onChange={(e) => handleFileAttach(e, 'doc')}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachOpen(false);
                      const exactLabel = gpsInfo
                        ? `${gpsInfo.fullAddress || currentStreet} (${gpsInfo.lat.toFixed(
                            5
                          )}, ${gpsInfo.lng.toFixed(5)})`
                        : currentStreet;
                      onSendMessage(selectedChat.id, {
                        locationLabel: exactLabel,
                        text: gpsInfo
                          ? `My real GPS location: ${exactLabel} — ${buildMapLink(
                              gpsInfo.lat,
                              gpsInfo.lng
                            )}`
                          : `Shared location: ${exactLabel}`,
                      });
                    }}
                    className="min-h-[52px] rounded-xl bg-white dark:bg-[#16191B] flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 text-[#0A7A42]" />
                    <span>Location</span>
                  </button>
                </div>
              )}

              {recordingVoice && (
                <div className="px-3.5 py-2.5 border-b border-black/8 dark:border-white/10 bg-[#E8F5E9] dark:bg-[#0A7A42]/20 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#C62828] animate-pulse shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#111111] dark:text-white tabular-nums">
                        {micDenied
                          ? `Mic blocked — allow microphone or attach Audio (${formatMediaDuration(recordSec)})`
                          : `Recording Voice Note · ${formatMediaDuration(recordSec)}`}
                      </p>
                      {liveSpeechPreview && (
                        <p className="text-[11px] text-[#0A7A42] dark:text-[#34D399] truncate">
                          &ldquo;{liveSpeechPreview}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {micDenied && (
                      <button
                        type="button"
                        onClick={() => {
                          stopVoiceRecording(false);
                          window.setTimeout(() => {
                            toggleVoiceNote();
                          }, 80);
                        }}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#FFC700] text-[#111111] text-xs font-extrabold cursor-pointer"
                      >
                        Retry Mic
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording(false)}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#16191B] text-[#C62828] text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording(true)}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0A7A42] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </div>
                </div>
              )}

              {emojiOpen && (
                <div className="px-3 py-2 border-b border-black/8 dark:border-white/10 flex items-center gap-1.5 bg-[#F5F5F5] dark:bg-[#22262A]">
                  {CHAT_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setDraft((d) => `${d}${em}`)}
                      className="w-9 h-9 rounded-lg hover:bg-white dark:hover:bg-[#16191B] text-lg flex items-center justify-center cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleSend} className="p-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAttachOpen((v) => !v);
                    setEmojiOpen(false);
                  }}
                  aria-label="Attach photo, video, document, or location"
                  className="min-h-[42px] min-w-[42px] rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setCameraMode('photo')}
                  aria-label="Open camera"
                  className="min-h-[42px] min-w-[42px] rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEmojiOpen((v) => !v);
                    setAttachOpen(false);
                  }}
                  aria-label="Emoji picker"
                  className="hidden sm:flex min-h-[42px] min-w-[42px] rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] items-center justify-center shrink-0 cursor-pointer"
                >
                  <Smile className="w-4 h-4" />
                </button>

                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={
                    recordingVoice
                      ? `Recording ${recordSec}s... tap Mic to send`
                      : 'Type message...'
                  }
                  className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm focus:outline-none focus:border-[#0A7A42]"
                />

                <button
                  type="button"
                  onClick={toggleVoiceNote}
                  aria-label={recordingVoice ? 'Send voice note' : 'Record voice note'}
                  className={`min-h-[42px] min-w-[42px] px-2.5 rounded-xl flex items-center justify-center gap-1 text-xs font-bold shrink-0 cursor-pointer ${
                    recordingVoice
                      ? 'bg-[#C62828] text-white'
                      : 'bg-[#F5F5F5] dark:bg-[#22262A]'
                  }`}
                >
                  {recordingVoice ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-white" />
                      <span>{recordSec}s</span>
                    </>
                  ) : (
                    <Mic className="w-4 h-4 text-[#0A7A42]" />
                  )}
                </button>

                <button
                  type="submit"
                  aria-label="Send message"
                  className="min-h-[42px] min-w-[42px] rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Pay Confirmation Popup */}
      {payConfirmOpen && selectedChat && selectedChat.helpAmountNaira && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Payment"
        >
          <div className="bg-white dark:bg-[#16191B] w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Confirm Help Payment</h3>
              <button
                type="button"
                onClick={() => setPayConfirmOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl p-4 space-y-1">
              <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
                Paying {selectedChat.name} for: {selectedChat.helpTitle}
              </p>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-[#0A7A42]">
                ₦{selectedChat.helpAmountNaira.toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPayConfirmOpen(false);
                onPayForHelp(selectedChat.id);
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white font-bold text-sm cursor-pointer"
            >
              Confirm Pay ₦{selectedChat.helpAmountNaira.toLocaleString()} (+10 Trust)
            </button>
          </div>
        </div>
      )}

      {/* New Chat Modal */}
      {newChatModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Start New Chat"
        >
          <div className="bg-white dark:bg-[#16191B] w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Start New Chat</h3>
              <button
                type="button"
                onClick={() => setNewChatModal(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#0A7A42]">
                People Close to You Now
              </p>
              {nearbyPeople.map((person) => (
                <div
                  key={person.id}
                  className="p-2.5 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChatWithPerson(person);
                      setNewChatModal(false);
                    }}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <p className="text-sm font-extrabold truncate">{person.name}</p>
                    <p className="text-[11px] text-[#0A7A42] dark:text-[#34D399] font-bold truncate">
                      {person.street} · {formatDistanceLabel(person.distanceKm)}
                    </p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setNewChatModal(false);
                        onStartCall(
                          'voice',
                          person.name,
                          person.avatarUrl,
                          person.trustScore,
                          person.phoneNumber
                        );
                      }}
                      aria-label={`Call ${person.name}`}
                      className="w-9 h-9 rounded-lg bg-[#0A7A42] text-white flex items-center justify-center cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewChatModal(false);
                        onStartCall(
                          'video',
                          person.name,
                          person.avatarUrl,
                          person.trustScore,
                          person.phoneNumber
                        );
                      }}
                      aria-label={`Video call ${person.name}`}
                      className="w-9 h-9 rounded-lg bg-[#FFC700] text-[#111111] flex items-center justify-center cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newChatName.trim()) return;
                onCreateNewChat(newChatName.trim());
                setNewChatName('');
                setNewChatModal(false);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={newChatName}
                onChange={(e) => setNewChatName(e.target.value)}
                placeholder="Or enter neighbor name..."
                className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[#0A7A42] text-white text-xs font-bold cursor-pointer"
              >
                Chat
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Photo Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            aria-label="Close photo"
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-xl bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxPhoto}
            alt="Full size chat photo"
            className="max-h-[85vh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}

      {cameraMode && selectedChat && (
        <CameraModal
          mode={cameraMode}
          onCapturePhoto={(dataUrl) => {
            onSendMessage(selectedChat.id, {
              photoUrl: dataUrl,
              text: 'Snapped live street photo',
            });
          }}
          onCaptureVideo={(vUrl, pUrl, dur) => {
            onSendMessage(selectedChat.id, {
              videoUrl: vUrl,
              videoPosterUrl: pUrl,
              videoDuration: dur,
              text: 'Recorded live street video',
            });
          }}
          onClose={() => setCameraMode(null)}
        />
      )}
    </>
  );
}
