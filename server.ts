import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const audioAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  return { ai, audioAi };
}

const clients = getGeminiClients();

const LANGUAGE_BCP47: Record<string, string> = {
  English: 'en-US',
  Pidgin: 'en-NG',
  Yoruba: 'yo-NG',
  Spanish: 'es-ES',
  Hindi: 'hi-IN',
  Arabic: 'ar-SA',
  French: 'fr-FR',
  Portuguese: 'pt-BR',
  Swahili: 'sw-KE',
  Mandarin: 'zh-CN',
  Japanese: 'ja-JP',
  German: 'de-DE',
  Korean: 'ko-KR',
  Turkish: 'tr-TR',
};

async function startServer() {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=*, microphone=*, geolocation=*, display-capture=*'
    );
    next();
  });
  app.use(express.json({ limit: '20mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasGeminiKey: Boolean(clients) });
  });

  // Real GPS Reverse Geocoding endpoint (Nominatim + Photon + BigDataCloud fallback)
  app.get('/api/location/reverse', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const formatParts = (parts: Array<string | undefined>) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const raw of parts) {
        const clean = (raw || '').trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          out.push(clean);
        }
      }
      return out;
    };

    try {
      const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1`;
      const nomResp = await fetch(nomUrl, {
        headers: {
          'User-Agent': 'GEOFRED-Street-App/1.0',
          'Accept-Language': 'en',
        },
        signal: AbortSignal.timeout(6500),
      });

      if (nomResp.ok) {
        const data = (await nomResp.json()) as {
          display_name?: string;
          address?: Record<string, string | undefined>;
        };
        const addr = data.address || {};
        const roadBase =
          addr.road ||
          addr.pedestrian ||
          addr.residential ||
          addr.street ||
          addr.footway ||
          addr.path;
        const road =
          addr.house_number && roadBase
            ? `${addr.house_number} ${roadBase}`
            : roadBase;
        const area =
          addr.neighbourhood ||
          addr.suburb ||
          addr.quarter ||
          addr.city_district ||
          addr.village ||
          addr.hamlet;
        const city =
          addr.city ||
          addr.town ||
          addr.municipality ||
          addr.county ||
          addr.state_district ||
          addr.state;
        const country = addr.country;

        const labelParts = formatParts([road, area, city, country]);
        const streetLabel =
          labelParts.slice(0, 4).join(', ') ||
          data.display_name?.split(',').slice(0, 4).join(',').trim();

        if (streetLabel) {
          res.json({
            streetLabel,
            shortArea: formatParts([roadBase, area])[0] || area || city || streetLabel,
            city: city || '',
            country: country || '',
            fullAddress: data.display_name || labelParts.join(', '),
            lat,
            lng,
            source: 'nominatim',
          });
          return;
        }
      }
    } catch {
      // Fall through to Photon
    }

    try {
      const photonUrl = `https://photon.komoot.io/reverse?lon=${encodeURIComponent(
        lng
      )}&lat=${encodeURIComponent(lat)}`;
      const pResp = await fetch(photonUrl, {
        signal: AbortSignal.timeout(5500),
      });
      if (pResp.ok) {
        const pData = (await pResp.json()) as {
          features?: Array<{
            properties?: {
              name?: string;
              street?: string;
              housenumber?: string;
              district?: string;
              locality?: string;
              city?: string;
              state?: string;
              country?: string;
            };
          }>;
        };
        const props = pData.features?.[0]?.properties;
        if (props) {
          const road =
            props.housenumber && props.street
              ? `${props.housenumber} ${props.street}`
              : props.street || props.name;
          const labelParts = formatParts([
            road,
            props.district || props.locality,
            props.city || props.state,
            props.country,
          ]);
          const streetLabel = labelParts.slice(0, 4).join(', ');
          if (streetLabel) {
            res.json({
              streetLabel,
              shortArea: road || props.district || props.city || streetLabel,
              city: props.city || props.state || '',
              country: props.country || '',
              fullAddress: labelParts.join(', '),
              lat,
              lng,
              source: 'photon',
            });
            return;
          }
        }
      }
    } catch {
      // Fall through to BigDataCloud
    }

    try {
      const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        lat
      )}&longitude=${encodeURIComponent(lng)}&localityLanguage=en`;
      const bdcResp = await fetch(bdcUrl, {
        signal: AbortSignal.timeout(6500),
      });
      if (bdcResp.ok) {
        const data = (await bdcResp.json()) as {
          locality?: string;
          city?: string;
          principalSubdivision?: string;
          countryName?: string;
        };
        const labelParts = formatParts([
          data.locality,
          data.city,
          data.principalSubdivision,
          data.countryName,
        ]);
        const streetLabel = labelParts.slice(0, 4).join(', ');
        if (streetLabel) {
          res.json({
            streetLabel,
            shortArea: data.locality || data.city || streetLabel,
            city: data.city || data.principalSubdivision || '',
            country: data.countryName || '',
            fullAddress: labelParts.join(', '),
            lat,
            lng,
            source: 'bigdatacloud',
          });
          return;
        }
      }
    } catch {
      // Fall through to coordinate response
    }

    const latDir = lat >= 0 ? 'N' : 'S';
    const lngDir = lng >= 0 ? 'E' : 'W';
    const fallbackCoordLabel = `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(
      4
    )}° ${lngDir}`;
    res.json({
      streetLabel: fallbackCoordLabel,
      shortArea: fallbackCoordLabel,
      city: '',
      country: '',
      fullAddress: fallbackCoordLabel,
      lat,
      lng,
      source: 'coordinates',
    });
  });

  // Global location search across the entire world (streets, neighborhoods, cities, countries)
  app.get('/api/location/search', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q || q.length < 2) {
      res.json({ results: [] });
      return;
    }

    const formatParts = (parts: Array<string | undefined>) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const raw of parts) {
        const clean = (raw || '').trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          out.push(clean);
        }
      }
      return out;
    };

    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
        q
      )}&addressdetails=1&limit=8`;
      const resp = await fetch(url, {
        headers: {
          'User-Agent': 'GEOFRED-Street-App/1.0',
          'Accept-Language': 'en',
        },
        signal: AbortSignal.timeout(6500),
      });
      if (resp.ok) {
        const rows = (await resp.json()) as Array<{
          lat: string;
          lon: string;
          display_name: string;
          name?: string;
          address?: Record<string, string | undefined>;
        }>;
        const results = rows.map((row) => {
          const addr = row.address || {};
          const road = addr.road || addr.neighbourhood || addr.suburb || row.name;
          const city = addr.city || addr.town || addr.village || addr.state;
          const country = addr.country || '';
          const parts = formatParts([road, addr.suburb, city, country]);
          return {
            streetLabel:
              parts.slice(0, 4).join(', ') ||
              row.display_name.split(',').slice(0, 3).join(',').trim(),
            fullAddress: row.display_name,
            city: city || '',
            country,
            lat: Number(row.lat),
            lng: Number(row.lon),
          };
        });
        res.json({ results });
        return;
      }
    } catch {
      // Fall through to Photon search
    }

    try {
      const pUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8`;
      const pResp = await fetch(pUrl, { signal: AbortSignal.timeout(5500) });
      if (pResp.ok) {
        const data = (await pResp.json()) as {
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
        const results = (data.features || [])
          .filter((f) => f.geometry?.coordinates?.length === 2)
          .map((f) => {
            const p = f.properties || {};
            const [lng, lat] = f.geometry!.coordinates!;
            const parts = formatParts([
              p.name || p.street,
              p.district,
              p.city || p.state,
              p.country,
            ]);
            return {
              streetLabel: parts.join(', '),
              fullAddress: parts.join(', '),
              city: p.city || p.state || '',
              country: p.country || '',
              lat,
              lng,
            };
          });
        res.json({ results });
        return;
      }
    } catch {
      // Return empty results cleanly
    }

    res.json({ results: [] });
  });

  // Speech-to-Text Transcription + Translation endpoint
  app.post('/api/voice/translate', async (req, res) => {
    const {
      audioBase64,
      mimeType,
      transcript: providedTranscript,
      sourceLanguage,
      targetLanguage = 'Spanish',
    } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      transcript?: string;
      sourceLanguage?: string;
      targetLanguage?: string;
    };

    if (!clients) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Configure it in Settings > Secrets to enable AI voice transcription.',
      });
      return;
    }

    try {
      let transcriptText = (providedTranscript || '').trim();

      // Step 1: Transcribe audio using gemini-3.5-transcribe when raw audio is supplied
      if (audioBase64) {
        const cleanBase64 = audioBase64.includes(',')
          ? audioBase64.split(',')[1]
          : audioBase64;
        const audioMime = mimeType || 'audio/webm';

        const transcribeInteraction = await clients.audioAi.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              data: cleanBase64,
              mime_type: audioMime,
            },
            {
              type: 'text',
              text: 'Transcribe this voice note accurately in its original spoken language (which may be Nigerian Pidgin, Yoruba, English, or another global language). Return only the transcript text.',
            },
          ],
          store: false,
        });

        const transcribed = transcribeInteraction.output_text?.trim();
        if (transcribed) {
          transcriptText = transcribed;
        }
      }

      if (!transcriptText) {
        res.status(400).json({
          error: 'No audio or transcript text was provided to translate.',
        });
        return;
      }

      // Step 2: Translate transcript into the requested target language using gemini-4-hydrogen
      const translateInteraction = await clients.ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are an accurate, natural translator for GEOFRED, a global street and community app. Understand Nigerian Pidgin, Yoruba, English, and all world languages. Return ONLY the natural translated text in the requested target language with no extra preamble or quotes.',
        input: `Translate this ${sourceLanguage || 'spoken'} voice note into ${targetLanguage}:\n\n${transcriptText}`,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const translatedText =
        translateInteraction.output_text?.trim() || transcriptText;

      res.json({
        transcript: transcriptText,
        translatedText,
        targetLanguage,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Voice translation failed.';
      res.status(500).json({ error: message });
    }
  });

  // Text-to-Speech endpoint so users can LISTEN to translated voice notes
  app.post('/api/voice/speak', async (req, res) => {
    const { text, targetLanguage = 'English' } = req.body as {
      text?: string;
      targetLanguage?: string;
    };

    if (!text || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech playback.' });
      return;
    }

    if (!clients) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Configure it in Settings > Secrets for Gemini TTS audio.',
      });
      return;
    }

    try {
      const bcp47 = LANGUAGE_BCP47[targetLanguage] || 'en-US';
      const ttsInteraction = await clients.audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: text.trim(),
            annotations: [
              {
                type: 'speech_metadata',
                style: `Natural, warm, clear native speaker in ${targetLanguage}`,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: bcp47,
              voice: 'Kore',
            },
          ],
        },
        store: false,
      });

      const audio = ttsInteraction.output_audio;
      if (!audio?.data) {
        res.status(500).json({ error: 'No audio returned by TTS model.' });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Speech generation failed.';
      res.status(500).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*path}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GEOFRED server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
