import {
  Check,
  Download,
  Languages,
  Loader2,
  Pause,
  Play,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { downloadBlobOrUrlToPhone } from '../utils/deviceMedia';
import {
  LANGUAGE_LOCALE_CODES,
  VOICE_TARGET_LANGUAGES,
  fetchTranslatedSpeechAudio,
  translateVoiceNoteWithFallback,
} from '../utils/translator';

interface VoicePlayerProps {
  duration: string;
  transcript: string;
  voiceUrl?: string;
  sourceLanguage?: string;
  defaultTargetLanguage?: string;
  compact?: boolean;
}

const WAVE_BARS = [40, 75, 55, 95, 65, 85, 45, 90, 60, 80, 50, 70, 88, 52, 68, 42];

function parseDurationSeconds(duration: string): number {
  const parts = duration.split(':').map(Number);
  if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
    return Math.max(4, Math.min(20, parts[0] * 60 + parts[1]));
  }
  return 8;
}

export function VoicePlayer({
  duration,
  transcript,
  voiceUrl,
  sourceLanguage = 'Pidgin',
  defaultTargetLanguage = 'Spanish',
  compact = false,
}: VoicePlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  // Speech-to-text & Translation state
  const [targetLang, setTargetLang] = useState<string>(defaultTargetLanguage);
  const [customLang, setCustomLang] = useState<string>('');
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [speakingTranslation, setSpeakingTranslation] = useState(false);
  const [detectedTranscript, setDetectedTranscript] = useState(transcript);
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [savedAudio, setSavedAudio] = useState(false);

  const intervalRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const totalSec = parseDurationSeconds(duration);

  useEffect(() => {
    setDetectedTranscript(transcript);
  }, [transcript]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
      if (audioRef.current) audioRef.current.pause();
      if (ttsAudioRef.current) ttsAudioRef.current.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopOriginalPlayback = () => {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (audioRef.current) audioRef.current.pause();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
  };

  const togglePlayOriginal = () => {
    if (playing) {
      stopOriginalPlayback();
      return;
    }

    setPlaying(true);
    setProgress(0);

    if (voiceUrl) {
      try {
        const audio = new Audio(voiceUrl);
        audioRef.current = audio;
        audio.onended = () => {
          stopOriginalPlayback();
          setProgress(100);
        };
        audio.ontimeupdate = () => {
          if (audio.duration) {
            setProgress((audio.currentTime / audio.duration) * 100);
          }
        };
        audio.play().catch(() => {});
        return;
      } catch {
        // Fallback below
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(
          detectedTranscript || transcript
        );
        utterance.rate = 0.96;
        utterance.onend = () => {
          stopOriginalPlayback();
          setProgress(100);
        };
        window.speechSynthesis.speak(utterance);
      } catch {
        // Visual waveform fallback
      }
    }

    const start = Date.now();
    const durationMs = Math.min(totalSec, 6) * 1000;
    intervalRef.current = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        stopOriginalPlayback();
      }
    }, 80);
  };

  const effectiveTargetLang = isCustomMode
    ? customLang.trim() || 'Spanish'
    : targetLang;

  const handleTranslateVoice = async (chosenLanguage?: string) => {
    const lang = chosenLanguage || effectiveTargetLang;
    setTranslating(true);
    setTranslateError(null);

    const result = await translateVoiceNoteWithFallback({
      audioBase64: voiceUrl?.startsWith('data:audio') ? voiceUrl : undefined,
      transcript: detectedTranscript || transcript,
      sourceLanguage,
      targetLanguage: lang,
    });

    setTranslating(false);
    if (result.transcript) {
      setDetectedTranscript(result.transcript);
    }
    if (result.translatedText) {
      setTranslatedText(result.translatedText);
    }
    if (result.error && !result.translatedText) {
      setTranslateError(result.error);
    }
  };

  const handleListenTranslated = async () => {
    if (speakingTranslation) {
      if (ttsAudioRef.current) ttsAudioRef.current.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setSpeakingTranslation(false);
      return;
    }

    let textToSpeak = translatedText;
    if (!textToSpeak) {
      setTranslating(true);
      const res = await translateVoiceNoteWithFallback({
        audioBase64: voiceUrl?.startsWith('data:audio') ? voiceUrl : undefined,
        transcript: detectedTranscript || transcript,
        sourceLanguage,
        targetLanguage: effectiveTargetLang,
      });
      setTranslating(false);
      if (res.transcript) setDetectedTranscript(res.transcript);
      if (res.translatedText) {
        setTranslatedText(res.translatedText);
        textToSpeak = res.translatedText;
      }
    }

    if (!textToSpeak) return;

    setSpeakingTranslation(true);

    // Try Gemini TTS WAV audio first
    const ttsRes = await fetchTranslatedSpeechAudio(
      textToSpeak,
      effectiveTargetLang
    );
    if (ttsRes.audioDataUrl) {
      try {
        const audio = new Audio(ttsRes.audioDataUrl);
        ttsAudioRef.current = audio;
        audio.onended = () => setSpeakingTranslation(false);
        audio.onerror = () => setSpeakingTranslation(false);
        await audio.play();
        return;
      } catch {
        // Fall through to browser Web Speech synthesis
      }
    }

    // Browser localized speech synthesis fallback (works offline/without billing)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(textToSpeak);
        const locale = LANGUAGE_LOCALE_CODES[effectiveTargetLang] || 'en-US';
        utterance.lang = locale;
        const voices = window.speechSynthesis.getVoices();
        const matchingVoice = voices.find((v) =>
          v.lang.toLowerCase().startsWith(locale.slice(0, 2).toLowerCase())
        );
        if (matchingVoice) {
          utterance.voice = matchingVoice;
        }
        utterance.rate = 0.95;
        utterance.onend = () => setSpeakingTranslation(false);
        utterance.onerror = () => setSpeakingTranslation(false);
        window.speechSynthesis.speak(utterance);
        return;
      } catch {
        // Ignore
      }
    }

    setSpeakingTranslation(false);
  };

  const isArabic = effectiveTargetLang.toLowerCase() === 'arabic';

  return (
    <div
      className={`rounded-xl border border-black/8 dark:border-white/10 bg-[#F5F5F5] dark:bg-[#232629] ${
        compact ? 'p-2.5 space-y-2' : 'p-3 space-y-2.5'
      }`}
    >
      {/* Audio Waveform Player */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlayOriginal}
          aria-label={playing ? 'Pause voice note' : 'Play voice note'}
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[#0A7A42] hover:bg-[#075D32] text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          {playing ? (
            <Pause className="w-4 h-4" />
          ) : (
            <Play className="w-4 h-4 ml-0.5" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#111111] dark:text-[#F5F5F5] mb-1.5">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Volume2 className="w-3.5 h-3.5 text-[#0A7A42] shrink-0" />
              <span className="truncate">Voice Note</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {voiceUrl && (
                <button
                  type="button"
                  onClick={async () => {
                    await downloadBlobOrUrlToPhone(
                      voiceUrl,
                      'geofred-voice-note',
                      'webm'
                    );
                    setSavedAudio(true);
                    window.setTimeout(() => setSavedAudio(false), 2500);
                  }}
                  title="Save voice note to phone"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A7A42] dark:text-[#34D399] hover:underline cursor-pointer"
                >
                  {savedAudio ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Download className="w-3 h-3" />
                  )}
                  <span>{savedAudio ? 'Saved' : 'Save'}</span>
                </button>
              )}
              <span className="font-mono tabular-nums text-[#555555] dark:text-[#A1A1AA]">
                {duration}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 h-5">
            {WAVE_BARS.map((heightPct, idx) => {
              const barProgress = ((idx + 1) / WAVE_BARS.length) * 100;
              const active = playing
                ? progress >= barProgress - 8
                : progress >= barProgress;
              return (
                <span
                  key={idx}
                  className={`flex-1 rounded-full transition-colors duration-150 ${
                    active ? 'bg-[#0A7A42]' : 'bg-black/15 dark:bg-white/20'
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Instant Speech-to-Text Translation Controls */}
      <div className="pt-2 border-t border-black/8 dark:border-white/10 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={isCustomMode ? '__custom__' : targetLang}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '__custom__') {
                setIsCustomMode(true);
              } else {
                setIsCustomMode(false);
                setTargetLang(val);
                if (translatedText) {
                  handleTranslateVoice(val);
                }
              }
            }}
            aria-label="Choose translation language"
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#16191B] border border-black/10 dark:border-white/15 text-xs font-bold text-[#111111] dark:text-white"
          >
            {VOICE_TARGET_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
            <option value="__custom__">Other Language...</option>
          </select>

          {isCustomMode && (
            <input
              type="text"
              value={customLang}
              onChange={(e) => setCustomLang(e.target.value)}
              placeholder="e.g. Korean, Italian..."
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#16191B] border border-black/10 dark:border-white/15 text-xs w-32"
            />
          )}

          <button
            type="button"
            disabled={translating}
            onClick={() => handleTranslateVoice()}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-white dark:bg-[#16191B] border border-black/10 dark:border-white/15 hover:border-[#0A7A42] text-xs font-bold text-[#0A7A42] dark:text-[#34D399] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {translating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Languages className="w-3.5 h-3.5" />
            )}
            <span>{translating ? 'Translating...' : 'Read Translation'}</span>
          </button>

          <button
            type="button"
            onClick={handleListenTranslated}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              speakingTranslation
                ? 'bg-[#FFC700] text-[#111111]'
                : 'bg-[#0A7A42] hover:bg-[#075D32] text-white'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>
              {speakingTranslation
                ? 'Stop Audio'
                : `Listen (${effectiveTargetLang})`}
            </span>
          </button>
        </div>

        {/* Translated Speech-to-Text Output */}
        {translatedText && (
          <div className="bg-white dark:bg-[#16191B] rounded-lg px-3 py-2 border border-black/8 dark:border-white/10 space-y-1">
            <p className="text-[11px] font-semibold text-[#555555] dark:text-[#A1A1AA]">
              Speech-to-Text ({sourceLanguage}): &ldquo;{detectedTranscript}&rdquo;
            </p>
            <p
              dir={isArabic ? 'rtl' : 'ltr'}
              className="text-xs sm:text-sm font-bold text-[#111111] dark:text-white leading-relaxed"
            >
              <span className="text-[#0A7A42] dark:text-[#34D399] mr-1">
                {effectiveTargetLang}:
              </span>
              {translatedText}
            </p>
          </div>
        )}

        {translateError && (
          <p className="text-[11px] font-semibold text-[#C62828] dark:text-[#F87171]">
            {translateError}
          </p>
        )}
      </div>
    </div>
  );
}
