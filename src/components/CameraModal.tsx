import {
  Camera,
  Check,
  Download,
  RefreshCw,
  RotateCcw,
  Square,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  downloadBlobOrUrlToPhone,
  extractVideoMetadata,
  formatMediaDuration,
  readFileAsDataUrl,
} from '../utils/deviceMedia';

interface CameraModalProps {
  mode: 'photo' | 'video';
  onCapturePhoto: (dataUrl: string) => void;
  onCaptureVideo: (videoUrl: string, posterUrl: string, duration: string) => void;
  onClose: () => void;
}

function getSupportedVideoMimeType(): string | undefined {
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

async function openCameraStreamWithFallback(
  mode: 'photo' | 'video',
  facingMode: 'environment' | 'user'
): Promise<MediaStream> {
  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: mode === 'video',
    },
    {
      video: { facingMode: { ideal: facingMode } },
      audio: mode === 'video',
    },
    {
      video: true,
      audio: mode === 'video',
    },
    {
      video: true,
      audio: false,
    },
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

export function CameraModal({
  mode,
  onCapturePhoto,
  onCaptureVideo,
  onClose,
}: CameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const secondsRef = useRef<number>(0);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [retryToken, setRetryToken] = useState(0);

  // Preview captured media before confirming
  const [capturedPhoto, setCapturedPhoto] = useState<string>('');
  const [capturedVideo, setCapturedVideo] = useState<{
    videoUrl: string;
    posterUrl: string;
    duration: string;
  } | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (capturedPhoto || capturedVideo) return;
    let active = true;

    async function startCamera() {
      setCameraReady(false);
      setCameraError(null);
      stopStream();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (active) {
          setCameraError('Live browser camera is not supported here.');
        }
        return;
      }

      try {
        const stream = await openCameraStreamWithFallback(mode, facingMode);
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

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
          // Fallback in case metadata events already fired
          window.setTimeout(() => {
            if (active && streamRef.current && videoRef.current?.srcObject) {
              setCameraReady(true);
            }
          }, 350);
        }
      } catch (err) {
        if (active) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Camera permission was blocked or unavailable.';
          setCameraError(msg);
        }
      }
    }

    startCamera();

    return () => {
      active = false;
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      stopStream();
    };
  }, [mode, facingMode, capturedPhoto, capturedVideo, retryToken, stopStream]);

  const handleSnap = () => {
    const videoEl = videoRef.current;
    if (!videoEl || !cameraReady) return;
    const width = videoEl.videoWidth || videoEl.clientWidth || 1280;
    const height = videoEl.videoHeight || videoEl.clientHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoEl, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    stopStream();
    setCapturedPhoto(dataUrl);
    setSavedNotice(false);
  };

  const toggleVideoRecord = () => {
    if (recording) {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setRecording(false);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          if (recorderRef.current.state === 'recording') {
            recorderRef.current.requestData();
          }
        } catch {
          // Ignore
        }
        recorderRef.current.stop();
      }
      return;
    }

    if (!cameraReady || !streamRef.current || typeof MediaRecorder === 'undefined') {
      setCameraError('Video recording is not supported on this browser.');
      return;
    }

    try {
      chunksRef.current = [];
      secondsRef.current = 0;
      setSeconds(0);

      const mimeType = getSupportedVideoMimeType();
      const recorder = mimeType
        ? new MediaRecorder(streamRef.current, { mimeType })
        : new MediaRecorder(streamRef.current);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blobType = recorder.mimeType || mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: blobType });
        const reader = new FileReader();
        reader.onload = async () => {
          if (typeof reader.result !== 'string') return;
          const vUrl = reader.result;
          const meta = await extractVideoMetadata(vUrl);
          const recordedDur = formatMediaDuration(Math.max(1, secondsRef.current));
          stopStream();
          setCapturedVideo({
            videoUrl: vUrl,
            posterUrl: meta.posterUrl || '',
            duration: secondsRef.current > 0 ? recordedDur : meta.duration,
          });
          setSavedNotice(false);
        };
        reader.readAsDataURL(blob);
      };

      recorder.start(250);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
      }, 1000);
    } catch {
      setCameraError('Could not start video recording on this camera.');
    }
  };

  const handleNativeDeviceFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const dataUrl = await readFileAsDataUrl(file);
    stopStream();

    if (mode === 'photo') {
      setCapturedPhoto(dataUrl);
      setSavedNotice(false);
    } else {
      const meta = await extractVideoMetadata(dataUrl);
      setCapturedVideo({
        videoUrl: dataUrl,
        posterUrl: meta.posterUrl || '',
        duration: meta.duration,
      });
      setSavedNotice(false);
    }
  };

  const handleSavePreviewToPhone = async () => {
    if (capturedPhoto) {
      await downloadBlobOrUrlToPhone(capturedPhoto, 'geofred-photo', 'jpg');
      setSavedNotice(true);
    } else if (capturedVideo) {
      await downloadBlobOrUrlToPhone(capturedVideo.videoUrl, 'geofred-video', 'webm');
      setSavedNotice(true);
    }
  };

  const handleRetake = () => {
    setCapturedPhoto('');
    setCapturedVideo(null);
    setSavedNotice(false);
    setSeconds(0);
  };

  const handleConfirmUse = () => {
    if (capturedPhoto) {
      onCapturePhoto(capturedPhoto);
      onClose();
    } else if (capturedVideo) {
      onCaptureVideo(
        capturedVideo.videoUrl,
        capturedVideo.posterUrl,
        capturedVideo.duration
      );
      onClose();
    }
  };

  const inReview = Boolean(capturedPhoto || capturedVideo);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'photo' ? 'Take Photo' : 'Record Video'}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between text-white gap-2">
        <span className="text-sm font-bold flex items-center gap-2">
          {mode === 'photo' ? (
            <Camera className="w-4 h-4 text-[#FFC700]" />
          ) : (
            <Video className="w-4 h-4 text-[#FFC700]" />
          )}
          <span>
            {inReview
              ? mode === 'photo'
                ? 'Review Raw Photo'
                : 'Review Video'
              : mode === 'photo'
                ? 'Live Camera — Snap Photo'
                : 'Live Camera — Record Video'}
          </span>
        </span>

        <div className="flex items-center gap-2">
          {!inReview && !cameraError && !recording && (
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) =>
                  prev === 'environment' ? 'user' : 'environment'
                )
              }
              aria-label="Flip camera"
              className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 flex items-center gap-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span className="hidden sm:inline">Flip</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Close camera"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Viewfinder or Review Area */}
      <div className="flex-1 flex items-center justify-center my-4 min-h-0">
        {capturedPhoto ? (
          <img
            src={capturedPhoto}
            alt="Captured photo preview"
            className="max-h-[68vh] max-w-full rounded-2xl object-contain bg-black"
          />
        ) : capturedVideo ? (
          <video
            src={capturedVideo.videoUrl}
            poster={capturedVideo.posterUrl || undefined}
            controls
            playsInline
            autoPlay
            className="max-h-[68vh] max-w-full rounded-2xl bg-black"
          />
        ) : !cameraError ? (
          <div className="relative w-full max-w-lg max-h-[68vh] rounded-2xl overflow-hidden bg-black flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full max-h-[68vh] rounded-2xl object-cover bg-black ${
                facingMode === 'user' ? 'scale-x-[-1]' : ''
              }`}
            />
            {!cameraReady && (
              <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-3 text-white p-4 text-center">
                <Camera className="w-8 h-8 text-[#FFC700] animate-pulse" />
                <p className="text-sm font-bold">Opening your camera...</p>
                <p className="text-xs text-white/70">
                  Allow camera access if your browser asks
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-md w-full rounded-2xl bg-[#181B1D] border border-white/12 p-6 text-center text-white space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#0A7A42]/25 text-[#FFC700] flex items-center justify-center">
              {mode === 'photo' ? (
                <Camera className="w-7 h-7" />
              ) : (
                <Video className="w-7 h-7" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-base font-extrabold">
                Allow Camera or Use Phone Camera
              </p>
              <p className="text-xs text-white/75">{cameraError}</p>
            </div>
            <button
              type="button"
              onClick={() => setRetryToken((t) => t + 1)}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold cursor-pointer"
            >
              Allow &amp; Retry Live Camera
            </button>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer">
                {mode === 'photo' ? (
                  <Camera className="w-4 h-4" />
                ) : (
                  <Video className="w-4 h-4" />
                )}
                <span>Phone Camera App</span>
                <input
                  type="file"
                  accept={mode === 'photo' ? 'image/*' : 'video/*'}
                  capture="environment"
                  onChange={handleNativeDeviceFile}
                  className="hidden"
                />
              </label>

              <label className="min-h-[48px] px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>Choose from Phone</span>
                <input
                  type="file"
                  accept={mode === 'photo' ? 'image/*' : 'video/*'}
                  onChange={handleNativeDeviceFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="flex flex-col items-center gap-3 pb-3">
        {inReview ? (
          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full max-w-md">
            <button
              type="button"
              onClick={handleRetake}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Retake</span>
            </button>

            <button
              type="button"
              onClick={handleSavePreviewToPhone}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#FFC700] text-[#111111] font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              {savedNotice ? (
                <Check className="w-4 h-4" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{savedNotice ? 'Saved to Phone!' : 'Save to Phone'}</span>
            </button>

            <button
              type="button"
              onClick={handleConfirmUse}
              className="flex-1 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white font-extrabold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{mode === 'photo' ? 'Use Photo' : 'Use Video'}</span>
            </button>
          </div>
        ) : (
          <>
            {recording && (
              <span className="text-xs font-mono font-bold text-[#FFC700] tabular-nums">
                REC {formatMediaDuration(seconds)}
              </span>
            )}

            {!cameraError && (
              <div className="flex flex-wrap items-center justify-center gap-3">
                {mode === 'photo' ? (
                  <button
                    type="button"
                    disabled={!cameraReady}
                    onClick={handleSnap}
                    className="min-h-[54px] px-7 py-3 rounded-full bg-[#0A7A42] hover:bg-[#075D32] disabled:opacity-50 text-white font-extrabold text-sm flex items-center gap-2 shadow-lg cursor-pointer"
                  >
                    <Camera className="w-5 h-5" />
                    <span>{cameraReady ? 'Snap Raw Photo' : 'Wait...'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!cameraReady}
                    onClick={toggleVideoRecord}
                    className={`min-h-[54px] px-7 py-3 rounded-full disabled:opacity-50 text-white font-extrabold text-sm flex items-center gap-2 shadow-lg cursor-pointer ${
                      recording
                        ? 'bg-[#C62828]'
                        : 'bg-[#0A7A42] hover:bg-[#075D32]'
                    }`}
                  >
                    {recording ? (
                      <>
                        <Square className="w-4 h-4 fill-white" />
                        <span>Stop &amp; Preview</span>
                      </>
                    ) : (
                      <>
                        <Video className="w-5 h-5" />
                        <span>{cameraReady ? 'Start Recording' : 'Wait...'}</span>
                      </>
                    )}
                  </button>
                )}

                {!recording && (
                  <label className="min-h-[48px] px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>From Phone</span>
                    <input
                      type="file"
                      accept={mode === 'photo' ? 'image/*' : 'video/*'}
                      onChange={handleNativeDeviceFile}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
