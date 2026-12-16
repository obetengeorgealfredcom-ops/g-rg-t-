import {
  Check,
  Download,
  Maximize2,
  Pause,
  Play,
  Video as VideoIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { downloadBlobOrUrlToPhone } from '../utils/deviceMedia';

interface VideoPlayerProps {
  videoUrl: string;
  posterUrl?: string;
  duration?: string;
  caption?: string;
  compact?: boolean;
}

export function VideoPlayer({
  videoUrl,
  posterUrl,
  duration = '0:15',
  caption,
  compact = false,
}: VideoPlayerProps) {
  const isNativeVideo =
    videoUrl.startsWith('data:video') ||
    videoUrl.startsWith('blob:') ||
    videoUrl.startsWith('http');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const togglePlay = () => {
    if (isNativeVideo && videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
        setPlaying(true);
      } else {
        videoRef.current.pause();
        setPlaying(false);
      }
      return;
    }

    if (playing) {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setPlaying(false);
      return;
    }

    setPlaying(true);
    const start = Date.now() - (progress / 100) * 8000;
    timerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, (elapsed / 8000) * 100);
      setProgress(pct);
      if (pct >= 100) {
        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = null;
        setPlaying(false);
        setProgress(0);
      }
    }, 60);
  };

  const handleDownloadVideo = async () => {
    if (!isNativeVideo) return;
    await downloadBlobOrUrlToPhone(videoUrl, caption || 'geofred-video', 'webm');
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2500);
  };

  return (
    <>
      <div
        className={`relative rounded-2xl overflow-hidden bg-[#111111] border border-black/10 ${
          compact ? 'max-h-48' : 'max-h-80'
        }`}
      >
        {isNativeVideo ? (
          <video
            ref={videoRef}
            src={videoUrl}
            poster={posterUrl || undefined}
            muted={muted}
            playsInline
            onEnded={() => setPlaying(false)}
            onTimeUpdate={() => {
              if (!videoRef.current || !videoRef.current.duration) return;
              setProgress(
                (videoRef.current.currentTime / videoRef.current.duration) * 100
              );
            }}
            className="w-full h-full max-h-80 object-cover bg-black"
          />
        ) : (
          <div className="relative w-full h-56 sm:h-64 overflow-hidden bg-[#111111] flex items-center justify-center">
            {posterUrl ? (
              <img
                src={posterUrl}
                alt={caption || 'Street video report'}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover transition-transform duration-1000 ${
                  playing ? 'scale-110' : 'scale-100'
                }`}
              />
            ) : (
              <VideoIcon className="w-12 h-12 text-white/30" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
          </div>
        )}

        {/* Top Duration Badge */}
        <div className="absolute top-2.5 left-2.5 bg-black/70 text-white text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md">
          {playing ? 'PLAYING' : 'VIDEO'} · {duration}
        </div>

        {/* Center Play Trigger when paused */}
        {!playing && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label="Play video"
            className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-[#0A7A42]/95 hover:bg-[#0A7A42] text-white flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
          >
            <Play className="w-6 h-6 ml-0.5 fill-white" />
          </button>
        )}

        {/* Bottom Controls Bar */}
        <div className="absolute bottom-0 left-0 right-0 p-2.5 bg-gradient-to-t from-black/85 to-transparent flex items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause video' : 'Play video'}
            className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            {playing ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4 ml-0.5" />
            )}
          </button>

          <div
            className="flex-1 h-1.5 bg-white/25 rounded-full overflow-hidden cursor-pointer"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(
                0,
                Math.min(1, (e.clientX - rect.left) / rect.width)
              );
              setProgress(ratio * 100);
              if (isNativeVideo && videoRef.current && videoRef.current.duration) {
                videoRef.current.currentTime = ratio * videoRef.current.duration;
              }
            }}
          >
            <div
              className="h-full bg-[#FFC700] rounded-full transition-all duration-75"
              style={{ width: `${progress}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute video' : 'Mute video'}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>

          {isNativeVideo && (
            <button
              type="button"
              onClick={handleDownloadVideo}
              title="Save video to phone"
              aria-label="Save video to phone"
              className={`h-9 px-2.5 rounded-full flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors ${
                savedFeedback
                  ? 'bg-[#FFC700] text-[#111111]'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {savedFeedback ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {savedFeedback ? 'Saved' : 'Save'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setFullscreenOpen(true)}
            aria-label="Open fullscreen video"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Fullscreen Video Modal */}
      {fullscreenOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen video player"
        >
          <div className="flex items-center justify-between text-white gap-2">
            <span className="text-sm font-bold truncate">
              {caption || 'GEOFRED Street Video'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {isNativeVideo && (
                <button
                  type="button"
                  onClick={handleDownloadVideo}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {savedFeedback ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>{savedFeedback ? 'Saved!' : 'Save to Phone'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setFullscreenOpen(false)}
                aria-label="Close fullscreen video"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center my-4">
            {isNativeVideo ? (
              <video
                src={videoUrl}
                poster={posterUrl || undefined}
                controls
                autoPlay
                playsInline
                className="max-h-[75vh] max-w-full rounded-2xl"
              />
            ) : (
              <div className="relative max-w-2xl w-full rounded-2xl overflow-hidden bg-[#181B1D] flex items-center justify-center">
                {posterUrl ? (
                  <img
                    src={posterUrl}
                    alt={caption || 'Fullscreen street video'}
                    className={`w-full max-h-[70vh] object-cover transition-transform duration-1000 ${
                      playing ? 'scale-105' : 'scale-100'
                    }`}
                  />
                ) : (
                  <div className="h-64 flex items-center justify-center">
                    <VideoIcon className="w-16 h-16 text-white/30" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={togglePlay}
                  className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-[#0A7A42] text-white flex items-center justify-center shadow-xl cursor-pointer"
                >
                  {playing ? (
                    <Pause className="w-7 h-7" />
                  ) : (
                    <Play className="w-7 h-7 ml-0.5 fill-white" />
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="text-center text-xs text-white/75">
            Duration: {duration} · Saved safely in GEOFRED Vault
          </div>
        </div>
      )}
    </>
  );
}
