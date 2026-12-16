import {
  Camera,
  CameraOff,
  Check,
  Download,
  Eye,
  Globe,
  Heart,
  MapPin,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveStreamComment, LiveStreamItem } from '../types';
import {
  downloadBlobOrUrlToPhone,
  extractVideoMetadata,
  formatMediaDuration,
} from '../utils/deviceMedia';

interface LiveStreamModalProps {
  mode: 'broadcast' | 'watch';
  currentStreet: string;
  hostName: string;
  hostInitials: string;
  hostAvatarUrl?: string;
  trustScore: number;
  watchStream?: LiveStreamItem | null;
  onStartStream: (payload: {
    id: string;
    title: string;
    scope: 'street' | 'world';
    posterUrl?: string;
  }) => void;
  onFinishStream: (payload: {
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
  }) => void;
  onAddWatchComment?: (streamId: string, text: string) => void;
  onLikeWatchStream?: (streamId: string) => void;
  onDeleteStream?: (streamId: string) => void;
  onSnapPhotoDuringStream?: (dataUrl: string, caption: string) => void;
  onClose: () => void;
}

function getSupportedStreamMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // Ignore
    }
  }
  return undefined;
}

async function openBroadcastMedia(
  facingMode: 'environment' | 'user'
): Promise<MediaStream> {
  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: true,
    },
    { video: { facingMode: { ideal: facingMode } }, audio: true },
    { video: true, audio: true },
    { video: true, audio: false },
  ];
  let lastErr: unknown;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Camera unavailable');
}

export function LiveStreamModal({
  mode,
  currentStreet,
  hostName,
  hostAvatarUrl,
  watchStream,
  onStartStream,
  onFinishStream,
  onAddWatchComment,
  onLikeWatchStream,
  onDeleteStream,
  onSnapPhotoDuringStream,
  onClose,
}: LiveStreamModalProps) {
  // Broadcaster state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const viewerTimerRef = useRef<number | null>(null);
  const secondsRef = useRef(0);
  const streamIdRef = useRef(`live-${Date.now()}`);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  const [title, setTitle] = useState('');
  const [scope, setScope] = useState<'street' | 'world'>('street');
  const [isStreaming, setIsStreaming] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [viewers, setViewers] = useState(1);
  const [likes, setLikes] = useState(0);
  const [liveComments, setLiveComments] = useState<LiveStreamComment[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [snapToast, setSnapToast] = useState('');

  // Ended / replay review state
  const [endedData, setEndedData] = useState<{
    videoUrl?: string;
    posterUrl?: string;
    duration: string;
  } | null>(null);
  const [savedPhone, setSavedPhone] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (mode !== 'broadcast' || endedData) return;
    let active = true;

    async function initCamera() {
      setCameraReady(false);
      setCameraError(null);
      stopCamera();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (active) {
          setCameraError('Live camera streaming is not supported in this browser.');
        }
        return;
      }

      try {
        const stream = await openBroadcastMedia(facingMode);
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        stream.getAudioTracks().forEach((t) => {
          t.enabled = !micMuted;
        });
        stream.getVideoTracks().forEach((t) => {
          t.enabled = !camOff;
        });

        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          videoEl.onloadedmetadata = () => {
            if (!active) return;
            videoEl.play().catch(() => {});
            setCameraReady(true);
          };
          videoEl.oncanplay = () => {
            if (!active) return;
            setCameraReady(true);
          };
          videoEl.play().catch(() => {});
          window.setTimeout(() => {
            if (active && streamRef.current && videoRef.current?.srcObject) {
              setCameraReady(true);
            }
          }, 350);
        }
      } catch (err) {
        if (active) {
          setCameraError(
            err instanceof Error
              ? err.message
              : 'Allow camera and microphone access to go live.'
          );
        }
      }
    }

    initCamera();

    return () => {
      active = false;
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (viewerTimerRef.current) window.clearInterval(viewerTimerRef.current);
      stopCamera();
    };
  }, [mode, facingMode, retryToken, endedData, stopCamera]);

  const toggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
  };

  const toggleCam = () => {
    const next = !camOff;
    setCamOff(next);
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
  };

  const captureFramePoster = (): string | undefined => {
    const videoEl = videoRef.current;
    if (!videoEl || !videoEl.videoWidth) return undefined;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoEl.videoWidth;
      canvas.height = videoEl.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return undefined;
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.85);
    } catch {
      return undefined;
    }
  };

  const handleGoLive = () => {
    if (!streamRef.current || !cameraReady) return;
    const cleanTitle =
      title.trim() || `Live from ${currentStreet.split(',')[0]}`;
    const id = `live-${Date.now()}`;
    streamIdRef.current = id;
    const posterUrl = captureFramePoster();

    setIsStreaming(true);
    setElapsedSec(0);
    secondsRef.current = 0;
    setViewers(3);
    setLikes(1);
    setLiveComments([
      {
        id: `lc-${Date.now()}`,
        author: 'GEOFRED Live',
        text: `Neighbors in ${currentStreet.split(',')[0]} can watch your live stream now!`,
        time: 'Now',
      },
    ]);

    onStartStream({
      id,
      title: cleanTitle,
      scope,
      posterUrl,
    });

    // Start recording the live broadcast so it can be replayed or saved to phone
    if (typeof MediaRecorder !== 'undefined') {
      try {
        chunksRef.current = [];
        const mimeType = getSupportedStreamMimeType();
        const recorder = mimeType
          ? new MediaRecorder(streamRef.current, { mimeType })
          : new MediaRecorder(streamRef.current);
        recorderRef.current = recorder;
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        recorder.start(500);
      } catch {
        // Live streaming continues even if MediaRecorder unavailable
      }
    }

    timerRef.current = window.setInterval(() => {
      secondsRef.current += 1;
      setElapsedSec(secondsRef.current);
    }, 1000);

    viewerTimerRef.current = window.setInterval(() => {
      setViewers((v) => v + 1);
    }, 4500);
  };

  const handleStopLive = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (viewerTimerRef.current) {
      window.clearInterval(viewerTimerRef.current);
      viewerTimerRef.current = null;
    }
    setIsStreaming(false);

    const dur = formatMediaDuration(Math.max(2, secondsRef.current));
    const fallbackPoster = captureFramePoster();

    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      const rec = recorderRef.current;
      rec.onstop = () => {
        const mime = rec.mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size === 0) {
          stopCamera();
          setEndedData({ posterUrl: fallbackPoster, duration: dur });
          return;
        }
        const reader = new FileReader();
        reader.onload = async () => {
          const vUrl =
            typeof reader.result === 'string' ? reader.result : undefined;
          let poster = fallbackPoster;
          if (vUrl && !poster) {
            const meta = await extractVideoMetadata(vUrl);
            poster = meta.posterUrl;
          }
          stopCamera();
          setEndedData({ videoUrl: vUrl, posterUrl: poster, duration: dur });
        };
        reader.readAsDataURL(blob);
      };
      try {
        if (rec.state === 'recording') rec.requestData();
      } catch {
        // Ignore
      }
      rec.stop();
    } else {
      stopCamera();
      setEndedData({ posterUrl: fallbackPoster, duration: dur });
    }
  };

  const handleSnapDuringStream = () => {
    const snap = captureFramePoster();
    if (!snap || !onSnapPhotoDuringStream) return;
    onSnapPhotoDuringStream(
      snap,
      title.trim() || `Live moment in ${currentStreet.split(',')[0]}`
    );
    setSnapToast('Photo snapped & saved!');
    window.setTimeout(() => setSnapToast(''), 2200);
  };

  const handleSendComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentInput.trim()) return;
    if (mode === 'watch' && watchStream && onAddWatchComment) {
      onAddWatchComment(watchStream.id, commentInput.trim());
    } else {
      setLiveComments((prev) => [
        ...prev,
        {
          id: `lc-${Date.now()}`,
          author: hostName.split(' - ')[0] || 'You',
          text: commentInput.trim(),
          time: 'Now',
        },
      ]);
    }
    setCommentInput('');
  };

  // WATCH MODE RENDER
  if (mode === 'watch' && watchStream) {
    return (
      <div
        className="fixed inset-0 z-50 bg-black/95 text-white flex flex-col justify-between p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`Watching ${watchStream.title}`}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2 max-w-2xl w-full mx-auto">
          <div className="flex items-center gap-2.5 min-w-0">
            {watchStream.hostAvatarUrl ? (
              <img
                src={watchStream.hostAvatarUrl}
                alt={watchStream.hostName}
                className="w-10 h-10 rounded-full object-cover border-2 border-[#0A7A42] shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#0A7A42] flex items-center justify-center font-bold text-sm shrink-0">
                {watchStream.hostInitials}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold truncate">
                  {watchStream.hostName}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                    watchStream.isLive
                      ? 'bg-[#C62828] text-white'
                      : 'bg-white/20 text-white'
                  }`}
                >
                  {watchStream.isLive ? 'LIVE' : 'REPLAY'}
                </span>
              </div>
              <p className="text-[11px] text-white/75 truncate">
                {watchStream.title} · {watchStream.street}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-white/15 text-xs font-bold inline-flex items-center gap-1">
              <Eye className="w-3.5 h-3.5 text-[#FFC700]" />
              <span>{watchStream.viewers}</span>
            </span>
            {onDeleteStream && (
              <button
                type="button"
                onClick={() => {
                  onDeleteStream(watchStream.id);
                  onClose();
                }}
                aria-label="Delete stream"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-[#C62828] flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close stream"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Stream Video / Visual */}
        <div className="flex-1 flex items-center justify-center my-3 min-h-0 max-w-2xl w-full mx-auto">
          {watchStream.videoUrl ? (
            <video
              src={watchStream.videoUrl}
              poster={watchStream.posterUrl || undefined}
              controls
              autoPlay
              playsInline
              className="max-h-[55vh] w-full rounded-2xl bg-black object-contain"
            />
          ) : watchStream.posterUrl ? (
            <div className="relative w-full max-h-[55vh] rounded-2xl overflow-hidden bg-[#181B1D]">
              <img
                src={watchStream.posterUrl}
                alt={watchStream.title}
                className="w-full max-h-[55vh] object-cover"
              />
              <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-[#C62828] text-xs font-extrabold flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>Streaming Live from {watchStream.street}</span>
              </div>
            </div>
          ) : (
            <div className="w-full h-64 rounded-2xl bg-[#181B1D] border border-white/10 flex flex-col items-center justify-center gap-2 text-center p-6">
              <Radio className="w-10 h-10 text-[#FFC700] animate-pulse" />
              <p className="text-sm font-extrabold">{watchStream.title}</p>
              <p className="text-xs text-white/70">{watchStream.street}</p>
            </div>
          )}
        </div>

        {/* Live Comments & Actions */}
        <div className="max-w-2xl w-full mx-auto space-y-2.5">
          <div className="max-h-28 overflow-y-auto space-y-1.5 bg-white/8 rounded-2xl p-3">
            {watchStream.comments.length === 0 ? (
              <p className="text-xs text-white/60">
                Be the first neighbor to comment on this stream!
              </p>
            ) : (
              watchStream.comments.map((c) => (
                <p key={c.id} className="text-xs">
                  <span className="font-extrabold text-[#FFC700] mr-1.5">
                    {c.author}:
                  </span>
                  <span>{c.text}</span>
                </p>
              ))
            )}
          </div>

          <div className="flex items-center gap-2">
            <form onSubmit={handleSendComment} className="flex-1 flex gap-2">
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="Write a live comment..."
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-white/12 border border-white/15 text-xs text-white placeholder:text-white/50 focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[42px] px-3.5 rounded-xl bg-[#0A7A42] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>

            {onLikeWatchStream && (
              <button
                type="button"
                onClick={() => onLikeWatchStream(watchStream.id)}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Heart className="w-4 h-4 fill-[#C62828] text-[#C62828]" />
                <span>{watchStream.likes}</span>
              </button>
            )}

            {watchStream.videoUrl && (
              <button
                type="button"
                onClick={() =>
                  downloadBlobOrUrlToPhone(
                    watchStream.videoUrl!,
                    'geofred-livestream',
                    'webm'
                  )
                }
                aria-label="Save stream to phone"
                className="min-h-[42px] px-3 rounded-xl bg-white/15 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // BROADCAST MODE RENDER
  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 text-white flex flex-col justify-between p-4"
      role="dialog"
      aria-modal="true"
      aria-label="GEOFRED Live Stream Studio"
    >
      {/* Top Status Bar */}
      <div className="flex items-center justify-between gap-2 max-w-2xl w-full mx-auto">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 ${
              isStreaming ? 'bg-[#C62828] text-white' : 'bg-[#0A7A42] text-white'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${isStreaming ? 'animate-pulse' : ''}`} />
            <span>
              {endedData
                ? 'STREAM ENDED'
                : isStreaming
                  ? `LIVE · ${formatMediaDuration(elapsedSec)}`
                  : 'LIVE STUDIO'}
            </span>
          </span>

          {isStreaming && (
            <span className="px-2.5 py-1 rounded-full bg-white/15 text-xs font-bold inline-flex items-center gap-1">
              <Eye className="w-3.5 h-3.5 text-[#FFC700]" />
              <span>{viewers} watching</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!endedData && !cameraError && (
            <button
              type="button"
              onClick={() =>
                setFacingMode((f) =>
                  f === 'environment' ? 'user' : 'environment'
                )
              }
              aria-label="Flip camera"
              className="min-h-[40px] px-3 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span className="hidden sm:inline">Flip</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (isStreaming) {
                handleStopLive();
              } else {
                stopCamera();
                onClose();
              }
            }}
            aria-label="Close live stream"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/12 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Live Camera Stage */}
      <div className="flex-1 flex flex-col items-center justify-center my-3 min-h-0 max-w-2xl w-full mx-auto relative">
        {endedData ? (
          <div className="w-full space-y-4 text-center">
            {endedData.videoUrl ? (
              <video
                src={endedData.videoUrl}
                poster={endedData.posterUrl || undefined}
                controls
                playsInline
                className="max-h-[52vh] w-full rounded-2xl bg-black"
              />
            ) : (
              <div className="bg-[#181B1D] rounded-2xl p-6 space-y-2 border border-white/12">
                <Radio className="w-10 h-10 text-[#FFC700] mx-auto" />
                <p className="text-base font-extrabold">
                  Live Stream Completed ({endedData.duration})
                </p>
                <p className="text-xs text-white/75">
                  {viewers} neighbors watched · {likes} likes
                </p>
              </div>
            )}
          </div>
        ) : !cameraError ? (
          <div className="relative w-full h-full max-h-[58vh] rounded-2xl overflow-hidden bg-black flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full max-h-[58vh] object-cover ${
                facingMode === 'user' ? 'scale-x-[-1]' : ''
              } ${camOff ? 'opacity-20' : ''}`}
            />

            {!cameraReady && (
              <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-2 text-center p-4">
                <Camera className="w-8 h-8 text-[#FFC700] animate-pulse" />
                <p className="text-sm font-bold">Activating camera &amp; mic...</p>
              </div>
            )}

            {camOff && cameraReady && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                {hostAvatarUrl && (
                  <img
                    src={hostAvatarUrl}
                    alt={hostName}
                    className="w-20 h-20 rounded-full object-cover border-2 border-[#FFC700]"
                  />
                )}
                <span className="text-xs font-bold bg-black/70 px-3 py-1 rounded-full">
                  Camera Paused (Audio Still Live)
                </span>
              </div>
            )}

            {snapToast && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-[#0A7A42] text-white text-xs font-bold shadow-lg">
                {snapToast}
              </div>
            )}

            {/* Overlay Live Comments while Streaming */}
            {isStreaming && (
              <div className="absolute bottom-3 left-3 right-3 max-h-28 overflow-y-auto space-y-1 pointer-events-none">
                {liveComments.slice(-4).map((c) => (
                  <div
                    key={c.id}
                    className="bg-black/60 backdrop-blur-xs rounded-xl px-3 py-1.5 text-xs inline-block max-w-full"
                  >
                    <span className="font-extrabold text-[#FFC700] mr-1.5">
                      {c.author}:
                    </span>
                    <span>{c.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-md w-full rounded-2xl bg-[#181B1D] border border-white/12 p-6 text-center space-y-4">
            <Radio className="w-10 h-10 text-[#FFC700] mx-auto" />
            <p className="text-base font-extrabold">
              Allow Camera &amp; Mic to Stream Live
            </p>
            <p className="text-xs text-white/75">{cameraError}</p>
            <button
              type="button"
              onClick={() => setRetryToken((t) => t + 1)}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold cursor-pointer"
            >
              Allow &amp; Activate Camera
            </button>
          </div>
        )}
      </div>

      {/* Bottom Studio Controls */}
      <div className="max-w-2xl w-full mx-auto space-y-3 pb-2">
        {endedData ? (
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {endedData.videoUrl && (
              <button
                type="button"
                onClick={async () => {
                  await downloadBlobOrUrlToPhone(
                    endedData.videoUrl!,
                    'geofred-live-replay',
                    'webm'
                  );
                  setSavedPhone(true);
                }}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savedPhone ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{savedPhone ? 'Saved to Phone!' : 'Save to Phone'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onFinishStream({
                  streamId: streamIdRef.current,
                  title:
                    title.trim() || `Live from ${currentStreet.split(',')[0]}`,
                  scope,
                  duration: endedData.duration,
                  videoUrl: endedData.videoUrl,
                  posterUrl: endedData.posterUrl,
                  publishToFeed: true,
                  comments: liveComments,
                  likes,
                  viewers,
                });
                onClose();
              }}
              className="flex-1 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white text-sm font-extrabold cursor-pointer"
            >
              Post Live Replay to Street
            </button>

            <button
              type="button"
              onClick={() => {
                onFinishStream({
                  streamId: streamIdRef.current,
                  title:
                    title.trim() || `Live from ${currentStreet.split(',')[0]}`,
                  scope,
                  duration: endedData.duration,
                  videoUrl: endedData.videoUrl,
                  posterUrl: endedData.posterUrl,
                  publishToFeed: false,
                  comments: liveComments,
                  likes,
                  viewers,
                });
                onClose();
              }}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-white/15 text-white text-xs font-bold cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : isStreaming ? (
          <div className="space-y-2.5">
            <form onSubmit={handleSendComment} className="flex gap-2">
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="Say something to viewers watching..."
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-white/12 border border-white/15 text-xs text-white placeholder:text-white/55 focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[42px] px-3.5 rounded-xl bg-[#0A7A42] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={toggleMic}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  micMuted ? 'bg-white text-[#111111]' : 'bg-white/15 text-white'
                }`}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{micMuted ? 'Unmute' : 'Mic On'}</span>
              </button>

              <button
                type="button"
                onClick={toggleCam}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  camOff ? 'bg-white text-[#111111]' : 'bg-white/15 text-white'
                }`}
              >
                {camOff ? (
                  <CameraOff className="w-4 h-4" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <span>{camOff ? 'Cam Off' : 'Cam On'}</span>
              </button>

              {onSnapPhotoDuringStream && (
                <button
                  type="button"
                  onClick={handleSnapDuringStream}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Snap</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleStopLive}
                className="min-h-[46px] px-5 rounded-xl bg-[#C62828] hover:bg-[#A61B1B] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-4 h-4 fill-white" />
                <span>End Live</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`What are you showing live in ${currentStreet.split(',')[0]}?`}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/12 border border-white/15 text-sm text-white placeholder:text-white/55 focus:outline-none focus:border-[#FFC700]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setScope('street')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                    scope === 'street'
                      ? 'bg-[#FFC700] text-[#111111]'
                      : 'bg-white/12 text-white'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>My Street</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScope('world')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                    scope === 'world'
                      ? 'bg-[#FFC700] text-[#111111]'
                      : 'bg-white/12 text-white'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Whole World</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleMic}
                  className="min-h-[38px] px-3 rounded-xl bg-white/12 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{micMuted ? 'Muted' : 'Mic'}</span>
                </button>
                <button
                  type="button"
                  disabled={!cameraReady}
                  onClick={handleGoLive}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#C62828] hover:bg-[#A61B1B] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <Radio className="w-4 h-4" />
                  <span>{cameraReady ? 'START LIVE STREAM' : 'Opening Camera...'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
