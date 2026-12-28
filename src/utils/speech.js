// Browser SpeechRecognition + SpeechSynthesis helpers

const PREFERRED_VOICE_PATTERNS = [
  /google uk english female/i,
  /microsoft sonia/i,
  /microsoft libby/i,
  /microsoft aria/i,
  /microsoft jenny/i,
  /microsoft hazel/i,
  /microsoft susan/i,
  /microsoft zira/i,
  /samantha/i,
  /karen/i,
  /moira/i,
  /tessa/i,
  /serena/i,
  /martha/i,
  /fiona/i,
  /victoria/i,
  /allison/i,
  /ava/i,
  /kate/i,
  /female/i,
];

export function getSpeechRecognitionConstructor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported() {
  return Boolean(getSpeechRecognitionConstructor());
}

export function isSpeechSynthesisSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function pickMargaretVoice(voices) {
  if (!Array.isArray(voices) || voices.length === 0) return null;

  const englishVoices = voices.filter((v) => /^en(-|_|$)/i.test(v.lang));
  const pool = englishVoices.length > 0 ? englishVoices : voices;

  for (const pattern of PREFERRED_VOICE_PATTERNS) {
    const match = pool.find((v) => pattern.test(v.name));
    if (match) return match;
  }

  return pool.find((v) => /en-(gb|au|ie|nz)/i.test(v.lang)) || pool[0] || null;
}

export function stopSpeaking() {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore browser synthesis cancel errors
  }
}

export function speakAsMargaret(text, { onStart, onEnd, onError, rate = 0.9, pitch = 0.98 } = {}) {
  if (!isSpeechSynthesisSupported() || !text || !text.trim()) {
    onEnd?.();
    return false;
  }

  stopSpeaking();

  const utterance = new SpeechSynthesisUtterance(text.trim());
  utterance.rate = rate;
  utterance.pitch = pitch;
  utterance.volume = 1;

  const assignVoice = () => {
    const voices = window.speechSynthesis.getVoices();
    const chosen = pickMargaretVoice(voices);
    if (chosen) {
      utterance.voice = chosen;
      utterance.lang = chosen.lang;
    } else {
      utterance.lang = 'en-GB';
    }
  };

  assignVoice();

  utterance.onstart = () => onStart?.();
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onError?.();

  try {
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onError?.();
    return false;
  }
}
