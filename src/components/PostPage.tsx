import {
  Camera,
  Check,
  Download,
  FileText,
  Globe,
  HandHelping,
  MapPin,
  Mic,
  Radio,
  Smile,
  Square,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  downloadBlobOrUrlToPhone,
  extractVideoMetadata,
  formatMediaDuration,
  getSupportedAudioMimeType,
  readFileAsDataUrl,
  SpeechSessionHandle,
  startSpeechTranscript,
} from '../utils/deviceMedia';
import { CameraModal } from './CameraModal';
import { VideoPlayer } from './VideoPlayer';
import { VoicePlayer } from './VoicePlayer';

type ComposerMode = 'voice' | 'text' | 'photo' | 'video' | 'help';

interface PostPageProps {
  currentStreet: string;
  onCreatePost: (payload: {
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
  }) => void;
  onCreateHelpFromPost: (payload: {
    description: string;
    location: string;
    amountNaira: number;
    mediaType?: 'photo' | 'video' | 'voice';
    mediaUrl?: string;
    videoPosterUrl?: string;
    voiceDuration?: string;
  }) => void;
  onOpenGoLive: () => void;
}

const PHOTO_FILTERS = [
  { id: 'none', label: 'Normal', css: 'none' },
  { id: 'warm', label: 'Warm Lagos', css: 'sepia(0.18) saturate(1.25) brightness(1.04)' },
  { id: 'crisp', label: 'Crisp', css: 'contrast(1.12) saturate(1.1)' },
  { id: 'bw', label: 'B&W Street', css: 'grayscale(1) contrast(1.1)' },
  { id: 'vivid', label: 'Vibrant', css: 'saturate(1.45) contrast(1.05)' },
];

const QUICK_EMOJIS = ['⚡', '⛽', '🍚', '🚦', '🌍', '🔥', '✅', '🙏'];

export function PostPage({
  currentStreet,
  onCreatePost,
  onCreateHelpFromPost,
  onOpenGoLive,
}: PostPageProps) {
  const [mode, setMode] = useState<ComposerMode>('photo');
  const [scope, setScope] = useState<'street' | 'world'>('street');
  const [language, setLanguage] = useState('English');
  const [textContent, setTextContent] = useState('');
  const [locationTag, setLocationTag] = useState(currentStreet);
  const [locationEdited, setLocationEdited] = useState(false);
  const [saveToPhoneOnPost, setSaveToPhoneOnPost] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedCopyHint, setSavedCopyHint] = useState(false);

  // Voice recording state (real MediaRecorder + audio upload from device)
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [hasRecordedVoice, setHasRecordedVoice] = useState(false);
  const [recordedVoiceUrl, setRecordedVoiceUrl] = useState<string>('');
  const [micWarning, setMicWarning] = useState(false);
  const timerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechSessionHandle | null>(null);

  // Photo state
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [photoFilter, setPhotoFilter] = useState<string>('none');

  // Video state
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string>('');
  const [videoPosterUrl, setVideoPosterUrl] = useState<string>('');
  const [videoDuration, setVideoDuration] = useState<string>('0:10');

  // Help request state
  const [helpLocation, setHelpLocation] = useState(currentStreet);
  const [helpLocationEdited, setHelpLocationEdited] = useState(false);
  const [helpAmount, setHelpAmount] = useState('3000');

  // Camera modal
  const [cameraMode, setCameraMode] = useState<'photo' | 'video' | null>(null);

  useEffect(() => {
    if (!locationEdited) setLocationTag(currentStreet);
    if (!helpLocationEdited) setHelpLocation(currentStreet);
  }, [currentStreet, locationEdited, helpLocationEdited]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recognitionRef.current) recognitionRef.current.stop();
    };
  }, []);

  const toggleRecording = async () => {
    setFormError(null);
    if (isRecording) {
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
      setIsRecording(false);
      setHasRecordedVoice(true);
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    setRecordSeconds(0);
    setHasRecordedVoice(false);
    setRecordedVoiceUrl('');
    setMicWarning(false);
    setIsRecording(true);
    timerRef.current = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);

    recognitionRef.current = startSpeechTranscript((combined) => {
      setTextContent(combined);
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
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || mimeType || 'audio/webm',
          });
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setRecordedVoiceUrl(reader.result);
            }
          };
          reader.readAsDataURL(blob);
        };
        recorder.start(250);
      } else {
        setMicWarning(true);
      }
    } catch {
      setMicWarning(true);
    }
  };

  const handleAudioFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    const dataUrl = await readFileAsDataUrl(file);
    setRecordedVoiceUrl(dataUrl);
    setHasRecordedVoice(true);
    if (!recordSeconds) setRecordSeconds(10);
  };

  const deleteRecordedVoice = () => {
    setHasRecordedVoice(false);
    setRecordedVoiceUrl('');
    setRecordSeconds(0);
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    const dataUrl = await readFileAsDataUrl(file);
    setPhotoPreview(dataUrl);
  };

  const handleVideoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    const dataUrl = await readFileAsDataUrl(file);
    const meta = await extractVideoMetadata(dataUrl);
    setVideoPreviewUrl(dataUrl);
    setVideoPosterUrl(meta.posterUrl || '');
    setVideoDuration(meta.duration);
  };

  const handleSavePreviewToPhone = async () => {
    if (mode === 'photo' && photoPreview) {
      await downloadBlobOrUrlToPhone(photoPreview, 'geofred-photo', 'jpg');
    } else if (mode === 'video' && videoPreviewUrl) {
      await downloadBlobOrUrlToPhone(videoPreviewUrl, 'geofred-video', 'webm');
    } else if (mode === 'voice' && recordedVoiceUrl) {
      await downloadBlobOrUrlToPhone(recordedVoiceUrl, 'geofred-voice', 'webm');
    }
    setSavedCopyHint(true);
    window.setTimeout(() => setSavedCopyHint(false), 2500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (mode === 'photo' && !photoPreview) {
      setFormError('Please take a photo or choose one from your phone.');
      return;
    }

    if (mode === 'video' && !videoPreviewUrl) {
      setFormError('Please record a video or pick one from your phone.');
      return;
    }

    if (mode === 'voice' && !hasRecordedVoice && !recordedVoiceUrl && !textContent.trim()) {
      setFormError('Please tap the Mic to record or upload a voice note from your phone.');
      return;
    }

    if (mode === 'text' && !textContent.trim()) {
      setFormError('Write something to post to your street.');
      return;
    }

    if (mode === 'help') {
      if (!textContent.trim() && !photoPreview && !videoPreviewUrl && !recordedVoiceUrl) {
        setFormError('Describe what help you need, or attach a photo, video, or voice note.');
        return;
      }
      const amount = Math.max(
        500,
        parseInt(helpAmount.replace(/[^0-9]/g, ''), 10) || 2000
      );
      onCreateHelpFromPost({
        description:
          textContent.trim() || 'Help needed nearby — check attached media.',
        location: helpLocation.trim() || currentStreet.split(',')[0],
        amountNaira: amount,
        mediaType: photoPreview
          ? 'photo'
          : videoPreviewUrl
            ? 'video'
            : recordedVoiceUrl
              ? 'voice'
              : undefined,
        mediaUrl: photoPreview || videoPreviewUrl || recordedVoiceUrl || undefined,
        videoPosterUrl: videoPreviewUrl ? videoPosterUrl : undefined,
        voiceDuration: recordedVoiceUrl
          ? formatMediaDuration(Math.max(4, recordSeconds))
          : undefined,
      });
      setTextContent('');
      setPhotoPreview('');
      setVideoPreviewUrl('');
      setRecordedVoiceUrl('');
      setHasRecordedVoice(false);
      return;
    }

    const finalContent =
      textContent.trim() ||
      (mode === 'voice'
        ? 'Voice note from my street'
        : mode === 'photo'
          ? 'Photo update from my street'
          : 'Video update from my street');

    const selectedCss =
      PHOTO_FILTERS.find((f) => f.id === photoFilter)?.css || 'none';

    if (saveToPhoneOnPost) {
      if (mode === 'photo' && photoPreview) {
        await downloadBlobOrUrlToPhone(photoPreview, finalContent, 'jpg');
      } else if (mode === 'video' && videoPreviewUrl) {
        await downloadBlobOrUrlToPhone(videoPreviewUrl, finalContent, 'webm');
      } else if (mode === 'voice' && recordedVoiceUrl) {
        await downloadBlobOrUrlToPhone(recordedVoiceUrl, finalContent, 'webm');
      }
    }

    onCreatePost({
      type: mode,
      content: finalContent,
      scope,
      originalLanguage: language,
      locationLabel: locationTag.trim() || currentStreet,
      voiceDuration:
        mode === 'voice'
          ? formatMediaDuration(Math.max(4, recordSeconds))
          : undefined,
      voiceUrl: mode === 'voice' ? recordedVoiceUrl || undefined : undefined,
      imageUrl: mode === 'photo' ? photoPreview : undefined,
      photoFilter: mode === 'photo' ? selectedCss : undefined,
      videoUrl: mode === 'video' ? videoPreviewUrl : undefined,
      videoPosterUrl: mode === 'video' ? videoPosterUrl || undefined : undefined,
      videoDuration: mode === 'video' ? videoDuration : undefined,
    });

    setTextContent('');
    setHasRecordedVoice(false);
    setRecordedVoiceUrl('');
    setRecordSeconds(0);
    setPhotoPreview('');
    setPhotoFilter('none');
    setVideoPreviewUrl('');
    setVideoPosterUrl('');
  };

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#16191B] rounded-2xl border border-black/8 dark:border-white/10 p-4 sm:p-6 space-y-5 shadow-xs"
      >
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
            Post Directly From Your Phone
          </h1>
          <p className="text-xs text-[#555555] dark:text-[#A1A1AA] mt-0.5">
            Snap pictures, record videos, upload files, and save copies directly to your phone or GEOFRED Vault
          </p>
        </div>

        {/* 6 Mode Selector Cards (including Go Live Stream) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {(
            [
              { id: 'photo', label: 'Photo Post', emoji: '📸', icon: Camera },
              { id: 'video', label: 'Video Post', emoji: '🎥', icon: Video },
              { id: 'voice', label: 'Voice Post', emoji: '🎤', icon: Mic },
              { id: 'text', label: 'Text Post', emoji: '📝', icon: FileText },
              { id: 'help', label: 'Help Request', emoji: '🆘', icon: HandHelping },
            ] as const
          ).map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMode(item.id);
                  setFormError(null);
                }}
                className={`min-h-[54px] p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[#0A7A42] bg-[#0A7A42] text-white'
                    : 'border-black/10 dark:border-white/10 bg-[#F5F5F5] dark:bg-[#22262A] hover:border-black/25'
                }`}
              >
                <span className="text-base block leading-none mb-1" aria-hidden="true">
                  {item.emoji}
                </span>
                <span className="text-xs font-bold block whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenGoLive}
            className="min-h-[54px] p-2.5 rounded-xl border border-[#C62828] bg-[#C62828] hover:bg-[#A61B1B] text-white text-left transition-all cursor-pointer"
          >
            <span className="flex items-center gap-1 text-base leading-none mb-1">
              <Radio className="w-4 h-4 animate-pulse" />
            </span>
            <span className="text-xs font-extrabold block whitespace-nowrap">
              Go Live 🔴
            </span>
          </button>
        </div>

        {/* 1. VOICE POST MODE */}
        {mode === 'voice' && (
          <div className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-2xl p-4 sm:p-5 text-center space-y-4 border border-black/8 dark:border-white/10">
            <p className="text-xs sm:text-sm font-semibold max-w-md mx-auto">
              Record with your phone microphone or pick an audio file from your device.
            </p>

            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={toggleRecording}
                className={`w-20 h-20 rounded-full flex items-center justify-center text-white shadow-md transition-transform active:scale-95 cursor-pointer ${
                  isRecording ? 'bg-[#C62828]' : 'bg-[#0A7A42] hover:bg-[#075D32]'
                }`}
                aria-label={isRecording ? 'Stop recording' : 'Record voice post'}
              >
                {isRecording ? (
                  <Square className="w-7 h-7 fill-white" />
                ) : (
                  <Mic className="w-8 h-8" />
                )}
              </button>

              <span className="text-xs font-bold font-mono tabular-nums">
                {isRecording
                  ? `Recording... ${formatMediaDuration(recordSeconds)} (Tap to stop)`
                  : hasRecordedVoice
                    ? `Voice ready (${formatMediaDuration(Math.max(4, recordSeconds))})`
                    : 'Tap Mic to Record Voice Note'}
              </span>

              {micWarning && (
                <p className="text-[11px] font-bold text-[#C62828] dark:text-[#F87171]">
                  Microphone access was blocked — allow mic in browser or upload audio below.
                </p>
              )}

              {!isRecording && !hasRecordedVoice && (
                <label className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-[#16191B] border border-black/10 dark:border-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:border-[#0A7A42]">
                  <Upload className="w-4 h-4 text-[#0A7A42]" />
                  <span>Or Upload Audio From Phone</span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={handleAudioFileSelect}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {hasRecordedVoice && (
              <div className="space-y-2 text-left max-w-md mx-auto">
                <VoicePlayer
                  duration={formatMediaDuration(Math.max(4, recordSeconds))}
                  transcript={textContent || 'Voice note from my phone'}
                  voiceUrl={recordedVoiceUrl || undefined}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={deleteRecordedVoice}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#16191B] text-[#C62828] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Recording</span>
                  </button>
                  {recordedVoiceUrl && (
                    <button
                      type="button"
                      onClick={handleSavePreviewToPhone}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#FFC700] text-[#111111] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {savedCopyHint ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>{savedCopyHint ? 'Saved to Phone!' : 'Save to Phone'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. PHOTO POST MODE */}
        {mode === 'photo' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setCameraMode('photo')}
                className="min-h-[52px] px-3 py-2.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white flex items-center justify-center gap-2 text-xs font-extrabold cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Snap Live Picture</span>
              </button>

              <label className="min-h-[52px] px-3 py-2.5 rounded-xl bg-[#0A7A42]/12 text-[#0A7A42] dark:text-[#34D399] border border-[#0A7A42]/25 flex items-center justify-center gap-2 text-xs font-bold cursor-pointer">
                <Camera className="w-4 h-4" />
                <span>Phone Camera App</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>

              <label className="min-h-[52px] px-3 py-2.5 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 flex items-center justify-center gap-2 text-xs font-bold cursor-pointer hover:border-[#0A7A42]">
                <Upload className="w-4 h-4 text-[#0A7A42]" />
                <span>Phone Gallery</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>
            </div>

            {photoPreview && (
              <div className="space-y-2.5">
                <div className="relative">
                  <img
                    src={photoPreview}
                    alt="Selected photo preview"
                    style={{
                      filter:
                        PHOTO_FILTERS.find((f) => f.id === photoFilter)?.css ||
                        'none',
                    }}
                    className="w-full max-h-72 object-cover rounded-2xl border border-black/10"
                  />
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSavePreviewToPhone}
                      className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1 shadow-md cursor-pointer"
                    >
                      {savedCopyHint ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>{savedCopyHint ? 'Saved!' : 'Save to Phone'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoPreview('')}
                      aria-label="Remove selected photo"
                      className="min-h-[36px] min-w-[36px] rounded-xl bg-black/75 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Filter Strip */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {PHOTO_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPhotoFilter(f.id)}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                        photoFilter === f.id
                          ? 'bg-[#0A7A42] text-white'
                          : 'bg-[#F5F5F5] dark:bg-[#22262A]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. VIDEO POST MODE */}
        {mode === 'video' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setCameraMode('video')}
                className="min-h-[52px] px-3 py-2.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white flex items-center justify-center gap-2 text-xs font-extrabold cursor-pointer"
              >
                <Video className="w-4 h-4" />
                <span>Record Live Video</span>
              </button>

              <label className="min-h-[52px] px-3 py-2.5 rounded-xl bg-[#0A7A42]/12 text-[#0A7A42] dark:text-[#34D399] border border-[#0A7A42]/25 flex items-center justify-center gap-2 text-xs font-bold cursor-pointer">
                <Video className="w-4 h-4" />
                <span>Phone Video Camera</span>
                <input
                  type="file"
                  accept="video/*"
                  capture="environment"
                  onChange={handleVideoSelect}
                  className="hidden"
                />
              </label>

              <label className="min-h-[52px] px-3 py-2.5 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 flex items-center justify-center gap-2 text-xs font-bold cursor-pointer hover:border-[#0A7A42]">
                <Upload className="w-4 h-4 text-[#0A7A42]" />
                <span>Phone Videos</span>
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleVideoSelect}
                  className="hidden"
                />
              </label>
            </div>

            {videoPreviewUrl && (
              <div className="space-y-2">
                <VideoPlayer
                  videoUrl={videoPreviewUrl}
                  posterUrl={videoPosterUrl}
                  duration={videoDuration}
                  caption={textContent || 'My device video'}
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleSavePreviewToPhone}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {savedCopyHint ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {savedCopyHint ? 'Saved to Phone!' : 'Save Video to Phone'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVideoPreviewUrl('');
                      setVideoPosterUrl('');
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] text-[#C62828] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Video</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Help Mode optional device media */}
        {mode === 'help' && (
          <div className="space-y-2.5 bg-[#F5F5F5] dark:bg-[#22262A] rounded-2xl p-3.5 border border-black/8 dark:border-white/10">
            <p className="text-xs font-bold">
              Attach Photo or Video from your phone (Optional)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCameraMode('photo')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-[#16191B] border border-black/10 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[#0A7A42]" />
                <span>Photo From Phone</span>
              </button>
              <button
                type="button"
                onClick={() => setCameraMode('video')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-[#16191B] border border-black/10 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Video className="w-4 h-4 text-[#0A7A42]" />
                <span>Video From Phone</span>
              </button>
            </div>
            {photoPreview && (
              <div className="relative inline-block">
                <img
                  src={photoPreview}
                  alt="Help attachment"
                  className="h-28 rounded-xl object-cover"
                />
                <button
                  type="button"
                  onClick={() => setPhotoPreview('')}
                  className="mt-1 text-xs font-bold text-[#C62828] block cursor-pointer"
                >
                  Remove photo
                </button>
              </div>
            )}
            {videoPreviewUrl && (
              <div className="space-y-1">
                <VideoPlayer
                  videoUrl={videoPreviewUrl}
                  posterUrl={videoPosterUrl}
                  duration={videoDuration}
                  compact
                />
                <button
                  type="button"
                  onClick={() => setVideoPreviewUrl('')}
                  className="text-xs font-bold text-[#C62828] cursor-pointer"
                >
                  Remove video
                </button>
              </div>
            )}
          </div>
        )}

        {/* Text / Caption Box + Emoji Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold">
              {mode === 'voice'
                ? 'Voice transcript / note (auto-translates globally)'
                : mode === 'help'
                  ? 'What help do you need?'
                  : 'Caption / Street message'}
            </label>
            {mode !== 'help' && (
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label="Original language"
                className="text-xs font-bold bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5"
              >
                <option value="English">English</option>
                <option value="Pidgin">Pidgin</option>
                <option value="Yoruba">Yoruba</option>
                <option value="French">French</option>
                <option value="Portuguese">Portuguese</option>
                <option value="Spanish">Spanish</option>
                <option value="Hindi">Hindi</option>
                <option value="Arabic">Arabic</option>
              </select>
            )}
          </div>

          <textarea
            rows={3}
            value={textContent}
            onChange={(e) => {
              setTextContent(e.target.value);
              setFormError(null);
            }}
            placeholder={
              mode === 'help'
                ? 'e.g. I need person to help carry load or buy rice...'
                : 'Write what is happening in your street...'
            }
            className="w-full p-3.5 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm focus:outline-none focus:border-[#0A7A42]"
          />

          {/* Quick Emoji & Location Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <Smile className="w-4 h-4 text-[#666666] mr-1" />
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setTextContent((prev) => `${prev}${em}`)}
                  className="w-8 h-8 rounded-lg hover:bg-[#F5F5F5] dark:hover:bg-white/10 text-base flex items-center justify-center cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
            {mode !== 'help' && (
              <input
                type="text"
                value={locationTag}
                onChange={(e) => {
                  setLocationEdited(true);
                  setLocationTag(e.target.value);
                }}
                aria-label="Post location"
                className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-xs font-semibold max-w-[210px]"
              />
            )}
          </div>
        </div>

        {/* Help Fields */}
        {mode === 'help' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">Location</label>
              <input
                type="text"
                value={helpLocation}
                onChange={(e) => {
                  setHelpLocationEdited(true);
                  setHelpLocation(e.target.value);
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                Pay Amount (₦)
              </label>
              <input
                type="number"
                min={500}
                step={500}
                value={helpAmount}
                onChange={(e) => setHelpAmount(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
        )}

        {/* Save direct to phone toggle for media posts */}
        {(mode === 'photo' || mode === 'video' || mode === 'voice') && (
          <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/8 dark:border-white/10 cursor-pointer">
            <div className="flex items-center gap-2 min-w-0">
              <Download className="w-4 h-4 text-[#0A7A42] shrink-0" />
              <span className="text-xs font-bold">
                Also download a copy direct to my phone when I post
              </span>
            </div>
            <input
              type="checkbox"
              checked={saveToPhoneOnPost}
              onChange={(e) => setSaveToPhoneOnPost(e.target.checked)}
              className="w-4 h-4 accent-[#0A7A42] shrink-0"
            />
          </label>
        )}

        {/* Street vs Whole World Toggle */}
        {mode !== 'help' && (
          <div className="space-y-1.5">
            <span className="block text-xs font-bold">Post visibility</span>
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#F5F5F5] dark:bg-[#22262A] rounded-xl border border-black/8 dark:border-white/10">
              <button
                type="button"
                onClick={() => setScope('street')}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  scope === 'street'
                    ? 'bg-white dark:bg-[#16191B] text-[#0A7A42] dark:text-[#34D399] shadow-xs'
                    : 'text-[#555555] dark:text-[#A1A1AA]'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>Post to My Street Only</span>
              </button>
              <button
                type="button"
                onClick={() => setScope('world')}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  scope === 'world'
                    ? 'bg-white dark:bg-[#16191B] text-[#0A7A42] dark:text-[#34D399] shadow-xs'
                    : 'text-[#555555] dark:text-[#A1A1AA]'
                }`}
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span>Post to Whole World 🌍</span>
              </button>
            </div>
          </div>
        )}

        {formError && (
          <p className="text-xs font-bold text-[#C62828] dark:text-[#F87171] bg-[#C62828]/10 px-3 py-2 rounded-xl">
            {formError}
          </p>
        )}

        <button
          type="submit"
          className="w-full min-h-[52px] px-5 py-3 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] active:scale-[0.99] text-white font-extrabold text-sm sm:text-base transition-all cursor-pointer"
        >
          POST NOW 🚀
        </button>
      </form>

      {cameraMode && (
        <CameraModal
          mode={cameraMode}
          onCapturePhoto={(dataUrl) => {
            setPhotoPreview(dataUrl);
            setFormError(null);
          }}
          onCaptureVideo={(vUrl, pUrl, dur) => {
            setVideoPreviewUrl(vUrl);
            setVideoPosterUrl(pUrl);
            setVideoDuration(dur);
            setFormError(null);
          }}
          onClose={() => setCameraMode(null)}
        />
      )}
    </>
  );
}
