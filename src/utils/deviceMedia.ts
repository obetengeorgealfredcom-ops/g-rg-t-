// Helpers for real device media capture, video thumbnail extraction, and saving directly to the user's phone

export function downloadToPhone(url: string, filename: string): boolean {
  if (!url || typeof document === 'undefined') return false;

  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}

export async function downloadBlobOrUrlToPhone(
  url: string,
  baseName: string,
  fallbackExt: string
): Promise<boolean> {
  if (!url || typeof document === 'undefined') return false;

  const cleanBase = baseName
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || 'geofred-media';

  let ext = fallbackExt;
  if (url.startsWith('data:')) {
    const mimeMatch = url.match(/^data:([^;]+);/);
    const mime = mimeMatch?.[1] || '';
    if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
    else if (mime.includes('png')) ext = 'png';
    else if (mime.includes('webp')) ext = 'webp';
    else if (mime.includes('mp4')) ext = 'mp4';
    else if (mime.includes('quicktime')) ext = 'mov';
    else if (mime.includes('webm')) ext = 'webm';
    else if (mime.includes('ogg')) ext = 'ogg';
    else if (mime.includes('mpeg') || mime.includes('mp3')) ext = 'mp3';
    else if (mime.includes('wav')) ext = 'wav';
  }

  const filename = `${cleanBase}-${Date.now()}.${ext}`;

  try {
    // Convert remote/data URLs to Blob URL so iOS/Android/Desktop download reliably
    const response = await fetch(url);
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const ok = downloadToPhone(objectUrl, filename);
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 3000);
    return ok;
  } catch {
    return downloadToPhone(url, filename);
  }
}

export function formatMediaDuration(seconds: number): string {
  const safe = Math.max(1, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

export function extractVideoMetadata(
  sourceUrl: string
): Promise<{ posterUrl?: string; duration: string }> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve({ duration: '0:10' });
      return;
    }

    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = sourceUrl;

    let settled = false;
    const finish = (posterUrl?: string, durationSec?: number) => {
      if (settled) return;
      settled = true;
      video.src = '';
      resolve({
        posterUrl,
        duration: durationSec && Number.isFinite(durationSec)
          ? formatMediaDuration(durationSec)
          : '0:10',
      });
    };

    const timeout = window.setTimeout(() => finish(undefined, 10), 4000);

    video.onloadedmetadata = () => {
      const targetTime = Math.min(0.25, (video.duration || 1) / 4);
      try {
        video.currentTime = targetTime;
      } catch {
        window.clearTimeout(timeout);
        finish(undefined, video.duration);
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timeout);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 360;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const posterUrl = canvas.toDataURL('image/jpeg', 0.8);
          finish(posterUrl, video.duration);
          return;
        }
      } catch {
        // Ignore canvas taint/draw errors
      }
      finish(undefined, video.duration);
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      finish(undefined, 10);
    };
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

export function getSupportedAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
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

export interface SpeechSessionHandle {
  stop: () => void;
}

export function startSpeechTranscript(
  onTranscript: (text: string) => void,
  lang = 'en-NG'
): SpeechSessionHandle | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: new () => {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      start: () => void;
      stop: () => void;
    };
  };
  const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!SpeechRec) return null;

  try {
    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = lang;
    rec.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        parts.push(event.results[i][0].transcript);
      }
      const combined = parts.join(' ').trim();
      if (combined) onTranscript(combined);
    };
    rec.start();
    return rec;
  } catch {
    return null;
  }
}

export function computeDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function formatDistanceLabel(distanceKm: number): string {
  if (distanceKm < 1) {
    const meters = Math.max(50, Math.round(distanceKm * 1000 / 50) * 50);
    return `${meters}m away`;
  }
  return `${distanceKm.toFixed(1)}km away`;
}

export interface GpsFix {
  lat: number;
  lng: number;
  accuracyMeters: number;
}

export interface ReverseGeocodedLocation {
  streetLabel: string;
  shortArea: string;
  city: string;
  country: string;
  fullAddress: string;
  lat: number;
  lng: number;
}

export function formatCoordinatesLabel(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

export function requestBrowserCoordinates(): Promise<GpsFix> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('GPS location is not supported on this browser'));
      return;
    }

    const onSuccess = (pos: GeolocationPosition) => {
      resolve({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracyMeters: Math.round(pos.coords.accuracy || 50),
      });
    };

    // Try high-accuracy GPS first; if it times out or position is unavailable indoors,
    // immediately fall back to network/Wi-Fi geolocation so laptops & indoor phones work reliably.
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              'Location permission is blocked. Click the lock/location icon in your browser bar and allow Location.'
            )
          );
          return;
        }
        navigator.geolocation.getCurrentPosition(
          onSuccess,
          (fallbackErr) => {
            if (fallbackErr.code === fallbackErr.PERMISSION_DENIED) {
              reject(
                new Error(
                  'Location permission is blocked. Allow Location access in your browser to see your real street.'
                )
              );
            } else {
              reject(
                new Error(
                  fallbackErr.message ||
                    'Could not get a GPS fix right now. Ensure device location is turned on and try again.'
                )
              );
            }
          },
          { enableHighAccuracy: false, timeout: 12000, maximumAge: 180000 }
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  });
}

export async function reverseGeocodeCoords(
  lat: number,
  lng: number
): Promise<ReverseGeocodedLocation> {
  try {
    const resp = await fetch(
      `/api/location/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
    );
    if (resp.ok) {
      const data = (await resp.json()) as ReverseGeocodedLocation;
      if (data.streetLabel) return data;
    }
  } catch {
    // Fall back to direct client BigDataCloud lookup
  }

  try {
    const resp = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        lat
      )}&longitude=${encodeURIComponent(lng)}&localityLanguage=en`
    );
    if (resp.ok) {
      const data = (await resp.json()) as {
        locality?: string;
        city?: string;
        principalSubdivision?: string;
        countryName?: string;
      };
      const parts = [
        data.locality,
        data.city,
        data.principalSubdivision,
        data.countryName,
      ].filter((v): v is string => Boolean(v && v.trim()));
      const unique: string[] = [];
      for (const p of parts) {
        if (!unique.some((u) => u.toLowerCase() === p.toLowerCase())) {
          unique.push(p);
        }
      }
      const streetLabel = unique.slice(0, 3).join(', ');
      if (streetLabel) {
        return {
          streetLabel,
          shortArea: data.locality || data.city || streetLabel,
          city: data.city || data.principalSubdivision || '',
          country: data.countryName || '',
          fullAddress: unique.join(', '),
          lat,
          lng,
        };
      }
    }
  } catch {
    // Fall back to formatted GPS coordinates
  }

  const coordLabel = formatCoordinatesLabel(lat, lng);
  return {
    streetLabel: coordLabel,
    shortArea: coordLabel,
    city: '',
    country: '',
    fullAddress: coordLabel,
    lat,
    lng,
  };
}

export function watchBrowserCoordinates(
  onFix: (fix: GpsFix) => void,
  onError?: (message: string) => void
): () => void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return () => {};
  }
  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      onFix({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracyMeters: Math.round(pos.coords.accuracy || 50),
      });
    },
    (err) => {
      if (err.code === err.PERMISSION_DENIED && onError) {
        onError(
          'Location permission is blocked. Allow Location in your browser to see your real street.'
        );
      }
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
  );
  return () => {
    navigator.geolocation.clearWatch(watchId);
  };
}

export interface WorldPlaceResult {
  streetLabel: string;
  fullAddress: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
}

export async function searchWorldLocations(
  query: string
): Promise<WorldPlaceResult[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];

  try {
    const resp = await fetch(
      `/api/location/search?q=${encodeURIComponent(clean)}`
    );
    if (resp.ok) {
      const data = (await resp.json()) as { results?: WorldPlaceResult[] };
      if (data.results && data.results.length > 0) return data.results;
    }
  } catch {
    // Fall through to Photon direct search
  }

  try {
    const resp = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(clean)}&limit=8`
    );
    if (resp.ok) {
      const data = (await resp.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            name?: string;
            street?: string;
            district?: string;
            city?: string;
            state?: string;
            country?: string;
          };
        }>;
      };
      return (data.features || [])
        .filter((f) => f.geometry?.coordinates?.length === 2)
        .map((f) => {
          const p = f.properties || {};
          const [lng, lat] = f.geometry!.coordinates!;
          const parts = [
            p.name || p.street,
            p.district,
            p.city || p.state,
            p.country,
          ].filter((v): v is string => Boolean(v && v.trim()));
          return {
            streetLabel: parts.join(', '),
            fullAddress: parts.join(', '),
            city: p.city || p.state || '',
            country: p.country || '',
            lat,
            lng,
          };
        });
    }
  } catch {
    // Ignore
  }

  return [];
}

export function buildMapLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(
    6
  )}#map=17/${lat.toFixed(6)}/${lng.toFixed(6)}`;
}


