import { LanguageOption } from '../types';

export const VOICE_TARGET_LANGUAGES = [
  'Spanish',
  'Hindi',
  'Arabic',
  'English',
  'Pidgin',
  'Yoruba',
  'French',
  'Portuguese',
  'Swahili',
  'Mandarin',
  'German',
  'Japanese',
] as const;

export const LANGUAGE_LOCALE_CODES: Record<string, string> = {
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
  German: 'de-DE',
  Japanese: 'ja-JP',
};

const PHRASE_MAP: Record<string, string> = {
  'light don come for my street o!': 'Power is back on in my street!',
  'light don come': 'Electricity is back on',
  'light don come for agric junction now!':
    'Electricity is back on at Agric junction right now!',
  'nepa don take light': 'Power has gone out',
  'no light for': 'There is no electricity in',
  'rice cheap for mile 12 today, 5kg ₦7,500':
    'Rice is affordable at Mile 12 market today: 5kg costs ₦7,500.',
  'fuel don finish for nnpc agric, go total':
    'Fuel has run out at NNPC Agric station; go to Total instead.',
  'fuel available at total agric now, zero queue!':
    'Fuel is available at Total Agric right now with zero queue!',
  'fuel don finish': 'Fuel is out of stock',
  'i need person to help me carry load to new house tomorrow. i go pay ₦5,000':
    'I need someone to help move my belongings to a new house tomorrow. I will pay ₦5,000.',
  'i need bike rider to carry me go mile 12 now. ₦1,500':
    'I need a motorcycle rider to take me to Mile 12 right now. Fare: ₦1,500.',
  'i need person to buy 5kg rice for me for market. i go pay + ₦1,000 for stress':
    'I need someone to buy 5kg of rice from the market for me. I will pay the cost plus ₦1,000 errand fee.',
  'i fit help you carry load tomorrow': 'I can help you carry the load tomorrow.',
  'i dey come, bike don ready': 'I am on my way, the bike is ready.',
  'i dey on my way now, make we meet for junction.':
    'I am on my way now, let us meet at the junction.',
  'hello! i fit help you carry load tomorrow. i dey agric.':
    'Hello! I can help you carry the load tomorrow. I am in Agric.',
  'thank you! how much?': 'Thank you! How much will it cost?',
  '₦5,000, i get trolley and bike standby.':
    '₦5,000, I have a trolley and motorcycle ready.',
  'i dey come around 8am sharp.': 'I will arrive right at 8:00 AM.',
  'traffic clear for ikorodu road, bike dey move fast.':
    'Traffic is clear on Ikorodu Road, bikes are moving fast.',
  'e kaaro! tomatoes cheap for mile 12 morning market today.':
    'Good morning! Tomatoes are affordable at Mile 12 morning market today.',
  'feira livre na rua hoje com frutas frescas e preço bom até 13h!':
    'Street market open today with fresh fruit and good prices until 1:00 PM!',
  'rye lane fresh fruit market open now! apples 2 bowls for £3.':
    'Rye Lane fresh fruit market is open now! Apples 2 bowls for £3.',
  'welcome to geofred! your trust score is 100. help someone to increase am.':
    'Welcome to GEOFRED! Your starting Trust Score is 100. Help neighbors to raise it.',
};

const WORD_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bi dey\b/gi, 'I am'],
  [/\bu dey\b/gi, 'you are'],
  [/\bwe dey\b/gi, 'we are'],
  [/\bdem dey\b/gi, 'they are'],
  [/\bi fit\b/gi, 'I can'],
  [/\bi no fit\b/gi, 'I cannot'],
  [/\bi go\b/gi, 'I will'],
  [/\bno go\b/gi, 'do not go'],
  [/\bdon come\b/gi, 'has arrived'],
  [/\bdon finish\b/gi, 'has finished'],
  [/\bdon ready\b/gi, 'is ready'],
  [/\bdon happen\b/gi, 'has happened'],
  [/\bdon\b/gi, 'has'],
  [/\buna\b/gi, 'you all'],
  [/\babeg\b/gi, 'please'],
  [/\bsharp sharp\b/gi, 'quickly'],
  [/\bwahala\b/gi, 'trouble'],
  [/\bpikin\b/gi, 'child'],
  [/\bchop\b/gi, 'eat'],
  [/\bwaka\b/gi, 'walk'],
  [/\bsabi\b/gi, 'know'],
  [/\bmake we\b/gi, 'let us'],
  [/\bmake you\b/gi, 'please'],
  [/\bfor my street\b/gi, 'on my street'],
  [/\bfor market\b/gi, 'at the market'],
  [/\bincrease am\b/gi, 'increase it'],
  [/\bcheck am\b/gi, 'verified it'],
  [/\btranslate am\b/gi, 'translate it'],
  [/\bcarry me go\b/gi, 'take me to'],
  [/\bperson\b/gi, 'someone'],
  [/\be kaaro\b/gi, 'Good morning'],
  [/\be ku ise\b/gi, 'Well done'],
  [/\bko si ina\b/gi, 'There is no electricity'],
  [/\bina ti de\b/gi, 'Electricity is back on'],
  [/\boja\b/gi, 'market'],
  [/\b o!\b/gi, '!'],
];

export function translatePostText(
  text: string,
  precomputedEnglish?: string,
  targetLanguage: LanguageOption | string = 'English'
): string {
  const normalized = text.trim().toLowerCase();

  let englishResult = precomputedEnglish || PHRASE_MAP[normalized];

  if (!englishResult) {
    let transformed = text.trim();
    for (const [pattern, replacement] of WORD_REPLACEMENTS) {
      transformed = transformed.replace(pattern, replacement);
    }
    transformed = transformed.replace(/\s+/g, ' ').trim();
    if (transformed.length > 0) {
      transformed = transformed.charAt(0).toUpperCase() + transformed.slice(1);
    }
    englishResult = transformed;
  }

  switch (targetLanguage) {
    case 'English':
      return englishResult;
    case 'French':
      if (normalized.includes('light'))
        return 'L’électricité est revenue dans notre rue !';
      if (normalized.includes('rice'))
        return 'Le riz 5 kg est à 7 500 ₦ au marché Mile 12 aujourd’hui.';
      if (normalized.includes('fuel'))
        return 'Carburant disponible à Total sans file d’attente.';
      if (normalized.includes('junction') || normalized.includes('on my way'))
        return 'Je suis en route maintenant, retrouvons-nous au carrefour.';
      if (normalized.includes('8am'))
        return 'J’arriverai à 8h00 précises.';
      if (normalized.includes('carry load'))
        return 'J’ai besoin de quelqu’un pour m’aider à transporter mes affaires demain. Je paie 5 000 ₦.';
      return englishResult;
    case 'Portuguese':
      if (normalized.includes('light'))
        return 'A energia voltou na nossa rua!';
      if (normalized.includes('rice'))
        return 'Arroz 5 kg está por ₦7.500 no mercado Mile 12 hoje.';
      if (normalized.includes('fuel'))
        return 'Combustível disponível no posto Total sem fila.';
      if (normalized.includes('junction') || normalized.includes('on my way'))
        return 'Estou a caminho agora, vamos nos encontrar no cruzamento.';
      if (normalized.includes('8am'))
        return 'Chegarei exatamente às 8h00.';
      if (normalized.includes('carry load'))
        return 'Preciso de alguém para ajudar a carregar minha mudança amanhã. Pago ₦5.000.';
      return englishResult;
    case 'Spanish':
      if (normalized.includes('light'))
        return '¡Volvió la luz en nuestra calle!';
      if (normalized.includes('rice'))
        return 'El arroz de 5 kg cuesta ₦7,500 hoy en el mercado Mile 12.';
      if (normalized.includes('fuel'))
        return 'Hay combustible disponible en la estación Total sin fila.';
      if (normalized.includes('junction') || normalized.includes('on my way'))
        return 'Ya voy en camino, nos vemos en el cruce.';
      if (normalized.includes('8am'))
        return 'Llegaré puntual a las 8:00 de la mañana.';
      if (normalized.includes('carry load'))
        return 'Necesito a alguien que me ayude a cargar mis cosas mañana. Pagaré ₦5,000.';
      if (normalized.includes('traffic'))
        return 'El tráfico está despejado en Ikorodu Road, las motos avanzan rápido.';
      if (normalized.includes('tomatoes'))
        return '¡Buenos días! Los tomates están baratos hoy en el mercado de Mile 12.';
      return englishResult;
    case 'Hindi':
      if (normalized.includes('light'))
        return 'हमारी गली में बिजली वापस आ गई है!';
      if (normalized.includes('rice'))
        return 'आज माइल 12 बाज़ार में 5 किलो चावल ₦7,500 का है।';
      if (normalized.includes('fuel'))
        return 'Total पेट्रोल पंप पर बिना कतार के ईंधन उपलब्ध है।';
      if (normalized.includes('junction') || normalized.includes('on my way'))
        return 'मैं अभी रास्ते में हूँ, चलिए चौराहे पर मिलते हैं।';
      if (normalized.includes('8am'))
        return 'मैं सुबह ठीक 8 बजे पहुँच जाऊँगा।';
      if (normalized.includes('carry load'))
        return 'मुझे कल सामान ले जाने में मदद के लिए किसी की ज़रूरत है। मैं ₦5,000 दूँगा।';
      if (normalized.includes('traffic'))
        return 'इकोरोडु रोड पर ट्रैफ़िक साफ़ है, बाइक तेज़ी से चल रही है।';
      return englishResult;
    case 'Arabic':
      if (normalized.includes('light'))
        return 'عادت الكهرباء في شارعنا الآن!';
      if (normalized.includes('rice'))
        return 'الأرز 5 كجم بسعر 7,500 نايرا في سوق Mile 12 اليوم.';
      if (normalized.includes('fuel'))
        return 'الوقود متوفر في محطة Total بدون طابور الآن.';
      if (normalized.includes('junction') || normalized.includes('on my way'))
        return 'أنا في طريقي الآن، لنلتقِ عند التقاطع.';
      if (normalized.includes('8am'))
        return 'سأصل في تمام الساعة الثامنة صباحاً.';
      if (normalized.includes('carry load'))
        return 'أحتاج لشخص يساعدني في نقل الأغراض غداً. سأدفع 5,000 نايرا.';
      if (normalized.includes('traffic'))
        return 'حركة المرور سالكة في طريق إيكورودو الآن.';
      return englishResult;
    case 'Yoruba':
      if (normalized.includes('light'))
        return 'Iná ti dé ní òpópónà wa!';
      if (normalized.includes('rice'))
        return 'Ìrẹsì 5kg jẹ́ ₦7,500 ní ọjà Mile 12 lónìí.';
      if (normalized.includes('fuel'))
        return 'Epo wà ní Total láì sí ìlà.';
      return englishResult;
    case 'Pidgin':
      return text;
    default:
      return englishResult;
  }
}

export interface VoiceTranslateResponse {
  transcript: string;
  translatedText: string;
  targetLanguage: string;
  source: 'gemini' | 'local';
  error?: string;
}

export async function translateVoiceNoteWithFallback(params: {
  audioBase64?: string;
  transcript?: string;
  sourceLanguage?: string;
  targetLanguage: string;
}): Promise<VoiceTranslateResponse> {
  try {
    const res = await fetch('/api/voice/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audioBase64: params.audioBase64,
        mimeType: 'audio/webm',
        transcript: params.transcript,
        sourceLanguage: params.sourceLanguage,
        targetLanguage: params.targetLanguage,
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        transcript: string;
        translatedText: string;
        targetLanguage: string;
      };
      return {
        transcript: data.transcript,
        translatedText: data.translatedText,
        targetLanguage: data.targetLanguage,
        source: 'gemini',
      };
    }

    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    // If Gemini key isn't set (503) and we have local text, fall back cleanly to built-in phrase engine
    if (res.status === 503 && params.transcript) {
      return {
        transcript: params.transcript,
        translatedText: translatePostText(
          params.transcript,
          undefined,
          params.targetLanguage
        ),
        targetLanguage: params.targetLanguage,
        source: 'local',
      };
    }

    if (params.transcript) {
      return {
        transcript: params.transcript,
        translatedText: translatePostText(
          params.transcript,
          undefined,
          params.targetLanguage
        ),
        targetLanguage: params.targetLanguage,
        source: 'local',
        error: errBody.error,
      };
    }

    return {
      transcript: '',
      translatedText: '',
      targetLanguage: params.targetLanguage,
      source: 'local',
      error: errBody.error || 'Voice transcription service unavailable.',
    };
  } catch {
    const fallbackTranscript = params.transcript || '';
    return {
      transcript: fallbackTranscript,
      translatedText: fallbackTranscript
        ? translatePostText(fallbackTranscript, undefined, params.targetLanguage)
        : '',
      targetLanguage: params.targetLanguage,
      source: 'local',
    };
  }
}

export async function fetchTranslatedSpeechAudio(
  text: string,
  targetLanguage: string
): Promise<{ audioDataUrl?: string; error?: string }> {
  try {
    const res = await fetch('/api/voice/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, targetLanguage }),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      return { error: errBody.error };
    }
    const data = (await res.json()) as { audioBase64: string; mimeType: string };
    return {
      audioDataUrl: `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`,
    };
  } catch {
    return { error: 'Offline TTS fallback' };
  }
}
