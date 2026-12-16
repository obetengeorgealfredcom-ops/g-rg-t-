import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TrustBadge } from './TrustBadge';

interface CallOverlayProps {
  type: 'voice' | 'video';
  name: string;
  avatarUrl?: string;
  trustScore?: number;
  phoneNumber?: string;
  onEndCall: () => void;
}

export function CallOverlay({
  type,
  name,
  avatarUrl,
  trustScore = 850,
  phoneNumber,
  onEndCall,
}: CallOverlayProps) {
  const [callType, setCallType] = useState<'voice' | 'video'>(type);
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [cameraOff, setCameraOff] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mediaStatus, setMediaStatus] = useState<
    'requesting' | 'active' | 'denied'
  >('requesting');

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startMedia = useCallback(
    async (mode: 'voice' | 'video', facing: 'user' | 'environment') => {
      stopTracks();
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setMediaStatus('denied');
        return;
      }

      setMediaStatus('requesting');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video:
            mode === 'video'
              ? { facingMode: { ideal: facing } }
              : false,
        });
        streamRef.current = stream;
        setMediaStatus('active');
      } catch {
        // If video failed, try audio-only fallback before marking denied
        if (mode === 'video') {
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: false,
            });
            streamRef.current = audioOnly;
            setCameraOff(true);
            setMediaStatus('active');
            return;
          } catch {
            // Fall through
          }
        }
        setMediaStatus('denied');
      }
    },
    [stopTracks]
  );

  useEffect(() => {
    startMedia(callType, facingMode);
    return () => {
      stopTracks();
    };
  }, [callType, facingMode, startMedia, stopTracks]);

  // Attach MediaStream after the <video> element mounts when mediaStatus becomes active
  useEffect(() => {
    const videoEl = localVideoRef.current;
    if (videoEl && streamRef.current && callType === 'video' && !cameraOff) {
      if (videoEl.srcObject !== streamRef.current) {
        videoEl.srcObject = streamRef.current;
      }
      videoEl.play().catch(() => {});
    }
  }, [mediaStatus, callType, cameraOff]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !next;
      });
    }
  };

  const toggleCameraOff = () => {
    const next = !cameraOff;
    setCameraOff(next);
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = !next;
      });
    }
  };

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const formattedTime = `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0D1310] text-white flex flex-col justify-between p-5 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${callType === 'video' ? 'Video' : 'Voice'} call with ${name}`}
    >
      {/* Top Status */}
      <div className="flex flex-col items-center text-center pt-4 space-y-2">
        <span className="text-xs font-bold uppercase tracking-wider text-[#FFC700]">
          GEOFRED {callType === 'video' ? 'Video Call' : 'Voice Call'}
        </span>
        <h2 className="text-2xl font-extrabold">{name}</h2>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <TrustBadge score={trustScore} compact />
          <span className="text-xs font-mono tabular-nums text-white/80">
            {seconds < 2 ? 'Ringing...' : `Connected · ${formattedTime}`}
          </span>
          {mediaStatus === 'active' && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#0A7A42]/30 text-[#34D399]">
              {muted ? 'Mic Muted' : 'Mic Live'}
            </span>
          )}
        </div>
      </div>

      {/* Center Visual */}
      <div className="flex-1 flex flex-col items-center justify-center my-4 gap-3 min-h-0">
        {callType === 'video' ? (
          <div className="relative w-full max-w-md h-80 sm:h-96 rounded-3xl overflow-hidden border border-white/15 bg-[#18211C] flex items-center justify-center">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-3 text-center px-6">
                <div className="w-24 h-24 rounded-full bg-[#0A7A42] text-white text-3xl font-extrabold flex items-center justify-center border-2 border-[#FFC700]">
                  {name.trim().charAt(0).toUpperCase() || 'U'}
                </div>
                <p className="text-xs text-white/75">
                  Your live camera &amp; mic preview active
                  {phoneNumber ? ' · Tap Dial for direct phone call' : ''}
                </p>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/65 to-transparent pointer-events-none" />

            {/* Live Self-Camera PiP */}
            <div className="absolute bottom-4 right-4 w-28 h-36 rounded-2xl overflow-hidden border-2 border-[#FFC700] bg-black shadow-lg flex items-center justify-center">
              {mediaStatus === 'active' && !cameraOff ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  }`}
                />
              ) : (
                <div className="flex flex-col items-center gap-1 text-center p-2 text-white/75">
                  <CameraOff className="w-5 h-5" />
                  <span className="text-[10px] font-bold">
                    {cameraOff ? 'Camera Off' : 'Your Cam'}
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="w-36 h-36 rounded-full p-1 bg-gradient-to-tr from-[#0A7A42] to-[#FFC700]">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full rounded-full object-cover border-4 border-[#0D1310]"
                />
              ) : (
                <div className="w-full h-full rounded-full bg-[#0A7A42] text-white text-4xl font-extrabold flex items-center justify-center border-4 border-[#0D1310]">
                  {name.trim().charAt(0).toUpperCase() || 'U'}
                </div>
              )}
            </div>
            <p className="text-xs text-white/70 text-center max-w-xs">
              Live mic active{phoneNumber ? ' · Tap Dial for direct mobile phone call' : ''}
            </p>
          </div>
        )}

        {mediaStatus === 'denied' && (
          <div className="bg-white/10 border border-white/15 rounded-2xl px-4 py-3 max-w-sm w-full text-center space-y-2">
            <p className="text-xs text-white/85 font-semibold">
              Allow microphone{callType === 'video' ? ' & camera' : ''} in your browser to talk live.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => startMedia(callType, facingMode)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0A7A42] text-white text-xs font-bold cursor-pointer"
              >
                Allow {callType === 'video' ? 'Mic & Camera' : 'Microphone'}
              </button>
              {phoneNumber && (
                <a
                  href={`tel:${phoneNumber}`}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Phone Dialer</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="flex flex-wrap items-center justify-center gap-3 pb-4">
        <button
          type="button"
          onClick={toggleMute}
          className={`w-14 h-14 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
            muted ? 'bg-white text-[#111111]' : 'bg-white/15 text-white'
          }`}
        >
          {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          <span>{muted ? 'Unmute' : 'Mute'}</span>
        </button>

        <button
          type="button"
          onClick={() =>
            setCallType((prev) => (prev === 'video' ? 'voice' : 'video'))
          }
          className="w-14 h-14 rounded-full bg-white/15 text-white flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer"
        >
          {callType === 'video' ? (
            <>
              <Phone className="w-5 h-5" />
              <span>Voice</span>
            </>
          ) : (
            <>
              <Video className="w-5 h-5" />
              <span>Video</span>
            </>
          )}
        </button>

        {callType === 'video' ? (
          <>
            <button
              type="button"
              onClick={toggleCameraOff}
              className={`w-14 h-14 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
                cameraOff ? 'bg-white text-[#111111]' : 'bg-white/15 text-white'
              }`}
            >
              {cameraOff ? (
                <CameraOff className="w-5 h-5" />
              ) : (
                <Camera className="w-5 h-5" />
              )}
              <span>{cameraOff ? 'Cam On' : 'Cam Off'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setFacingMode((f) => (f === 'user' ? 'environment' : 'user'))
              }
              className="w-14 h-14 rounded-full bg-white/15 text-white flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer"
            >
              <RefreshCw className="w-5 h-5" />
              <span>Flip</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setSpeaker((s) => !s)}
            className={`w-14 h-14 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
              speaker ? 'bg-white text-[#111111]' : 'bg-white/15 text-white'
            }`}
          >
            {speaker ? (
              <Volume2 className="w-5 h-5" />
            ) : (
              <VolumeX className="w-5 h-5" />
            )}
            <span>Speaker</span>
          </button>
        )}

        {phoneNumber && (
          <a
            href={`tel:${phoneNumber}`}
            className="w-14 h-14 rounded-full bg-[#FFC700] text-[#111111] flex flex-col items-center justify-center gap-0.5 text-[10px] font-extrabold cursor-pointer"
          >
            <Phone className="w-5 h-5" />
            <span>Dial</span>
          </a>
        )}

        <button
          type="button"
          onClick={() => {
            stopTracks();
            onEndCall();
          }}
          aria-label="End call"
          className="w-16 h-16 rounded-full bg-[#C62828] hover:bg-[#A61B1B] text-white flex items-center justify-center shadow-xl cursor-pointer"
        >
          <PhoneOff className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
