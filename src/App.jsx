import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import StatusBar from './components/StatusBar.jsx';
import SafetyPauseBanner from './components/SafetyPauseBanner.jsx';
import TranscriptFeed from './components/TranscriptFeed.jsx';
import VoiceControls from './components/VoiceControls.jsx';
import FeedbackPanel from './components/FeedbackPanel.jsx';
import {
  getSpeechRecognitionConstructor,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  pickMargaretVoice,
  speakAsMargaret,
  stopSpeaking,
} from './utils/speech.js';

function nowTimeLabel() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function createInitialMessages() {
  const timeLabel = nowTimeLabel();
  return [
    {
      id: 'sys-intro',
      role: 'system',
      text: 'Practice scenario: Margaret (fictional, 82, mild memory loss) is sitting in her armchair and does not want to take a shower. Speak calmly, respect her choices, and watch how her mood and trust respond.',
      timeLabel,
    },
    {
      id: 'margaret-opening',
      role: 'margaret',
      text: "Oh, hello there. I do hope you haven't come to fuss about that shower again. I'm quite comfortable right here in my cardigan, and I think I had a wash earlier anyway.",
      timeLabel,
    },
  ];
}

export default function App() {
  const [messages, setMessages] = useState(() => createInitialMessages());
  const [mood, setMood] = useState('guarded');
  const [trust, setTrust] = useState(2);
  const [isThinking, setIsThinking] = useState(false);
  const [isLoadingFeedback, setIsLoadingFeedback] = useState(false);
  const [safetyPaused, setSafetyPaused] = useState(false);
  const [safetyMessage, setSafetyMessage] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [apiError, setApiError] = useState('');

  // Voice state
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeVoiceName, setActiveVoiceName] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [micError, setMicError] = useState('');

  const speechRecSupported = useMemo(() => isSpeechRecognitionSupported(), []);
  const speechSynthSupported = useMemo(() => isSpeechSynthesisSupported(), []);

  const recognitionRef = useRef(null);
  const capturedFinalRef = useRef('');
  const capturedInterimRef = useRef('');
  const sendInFlightRef = useRef(false);
  const safetyPausedRef = useRef(false);
  const isMutedRef = useRef(false);
  const messageSeqRef = useRef(1);

  useEffect(() => {
    safetyPausedRef.current = safetyPaused;
  }, [safetyPaused]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const nextId = (prefix) => {
    messageSeqRef.current += 1;
    return `${prefix}-${Date.now()}-${messageSeqRef.current}`;
  };

  // Load TTS voice metadata cleanly for Chrome/Edge/Safari
  useEffect(() => {
    if (!speechSynthSupported) return undefined;

    const updateVoice = () => {
      const voice = pickMargaretVoice(window.speechSynthesis.getVoices());
      setActiveVoiceName(voice?.name || '');
    };

    updateVoice();
    window.speechSynthesis.addEventListener?.('voiceschanged', updateVoice);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', updateVoice);
      stopSpeaking();
    };
  }, [speechSynthSupported]);

  const stopRecognition = useCallback((abort = false) => {
    const rec = recognitionRef.current;
    if (!rec) return;
    try {
      if (abort) {
        rec.abort();
      } else {
        rec.stop();
      }
    } catch {
      // Ignore already-stopped recognition errors
    }
  }, []);

  useEffect(() => {
    return () => {
      stopRecognition(true);
      stopSpeaking();
    };
  }, [stopRecognition]);

  const speakText = useCallback(
    (text) => {
      if (!speechSynthSupported || isMutedRef.current || safetyPausedRef.current || !text) {
        return;
      }
      speakAsMargaret(text, {
        rate: 0.9,
        pitch: 0.98,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    },
    [speechSynthSupported]
  );

  const lastMargaretMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'margaret') return messages[i].text;
    }
    return '';
  }, [messages]);

  const studentTurnCount = useMemo(
    () => messages.filter((m) => m.role === 'student').length,
    [messages]
  );

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      if (next) {
        stopSpeaking();
        setIsSpeaking(false);
      }
      return next;
    });
  };

  const handleReplayLast = () => {
    if (!lastMargaretMessage || safetyPaused) return;
    speakText(lastMargaretMessage);
  };

  const handleReplayMessage = (text) => {
    if (!text || safetyPaused) return;
    if (isMuted) {
      // Explicit replay unmutes just for user convenience
      setIsMuted(false);
      isMutedRef.current = false;
    }
    speakAsMargaret(text, {
      rate: 0.9,
      pitch: 0.98,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const triggerSafetyPause = useCallback(
    (messageText) => {
      stopSpeaking();
      setIsSpeaking(false);
      stopRecognition(true);
      setIsListening(false);
      setInterimTranscript('');
      setSafetyPaused(true);
      safetyPausedRef.current = true;

      const notice =
        messageText ||
        'This training roleplay has paused because it sounds like you may be feeling distressed or overwhelmed right now. Please step back and speak with your trainer or supervisor before continuing.';

      setSafetyMessage(notice);
      setMessages((prev) => [
        ...prev,
        {
          id: nextId('safety'),
          role: 'safety',
          text: `Safety pause activated: ${notice}`,
          timeLabel: nowTimeLabel(),
        },
      ]);
    },
    [stopRecognition]
  );

  const sendMessage = useCallback(
    async (rawText) => {
      const text = rawText.trim();
      if (!text || sendInFlightRef.current || safetyPausedRef.current) return;

      setApiError('');
      setMicError('');
      stopSpeaking();
      setIsSpeaking(false);

      const studentEntry = {
        id: nextId('student'),
        role: 'student',
        text,
        timeLabel: nowTimeLabel(),
      };

      const nextHistory = [...messages, studentEntry];
      setMessages(nextHistory);
      setIsThinking(true);
      sendInFlightRef.current = true;

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'turn',
            messages: nextHistory
              .filter((m) => m.role === 'student' || m.role === 'margaret')
              .map((m) => ({ role: m.role, text: m.text })),
            state: { mood, trust },
          }),
        });

        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || `Request failed with status ${res.status}.`);
        }

        if (data?.mode === 'safety_pause') {
          triggerSafetyPause(data.safetyMessage);
          return;
        }

        const replyText = data?.reply?.trim();
        if (!replyText) {
          throw new Error('The server returned an empty response from Margaret.');
        }

        const nextMood = data?.mood || mood;
        const nextTrust = typeof data?.trust === 'number' ? data.trust : trust;

        setMood(nextMood);
        setTrust(nextTrust);

        const margaretEntry = {
          id: nextId('margaret'),
          role: 'margaret',
          text: replyText,
          timeLabel: nowTimeLabel(),
          memoryCue: data?.memoryCue || '',
        };

        setMessages((prev) => [...prev, margaretEntry]);
        speakText(replyText);
      } catch (err) {
        setApiError(err.message || 'Could not contact /api/chat. Please check your configuration.');
      } finally {
        setIsThinking(false);
        sendInFlightRef.current = false;
      }
    },
    [messages, mood, trust, speakText, triggerSafetyPause]
  );

  const handleToggleListening = () => {
    if (!speechRecSupported || safetyPaused || isThinking) return;

    if (isListening) {
      stopRecognition(false);
      return;
    }

    stopSpeaking();
    setIsSpeaking(false);
    setMicError('');
    capturedFinalRef.current = '';
    capturedInterimRef.current = '';
    setInterimTranscript('');

    const RecognitionCtor = getSpeechRecognitionConstructor();
    const recognition = new RecognitionCtor();
    recognition.lang = navigator.language || 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const chunk = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          capturedFinalRef.current += `${chunk} `;
        } else {
          interim += chunk;
        }
      }
      capturedInterimRef.current = interim;
      setInterimTranscript(`${capturedFinalRef.current}${interim}`.trim());
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setMicError('Microphone permission was blocked. Please allow mic access or use the text input below.');
      } else if (event.error === 'no-speech') {
        setMicError('No speech was detected. Try speaking a little closer to your microphone or type below.');
      } else if (event.error !== 'aborted') {
        setMicError(`Voice capture paused (${event.error}). You can try again or use the text input below.`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
      const combined = `${capturedFinalRef.current} ${capturedInterimRef.current}`.trim();
      capturedFinalRef.current = '';
      capturedInterimRef.current = '';
      setInterimTranscript('');

      if (combined && !safetyPausedRef.current) {
        sendMessage(combined);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setMicError('Could not start the microphone. Please try again or use the text input below.');
      setIsListening(false);
      recognitionRef.current = null;
    }
  };

  const handleGetFeedback = async () => {
    if (studentTurnCount === 0 || isLoadingFeedback) return;

    setApiError('');
    stopSpeaking();
    setIsSpeaking(false);
    stopRecognition(true);
    setIsLoadingFeedback(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'feedback',
          messages: messages
            .filter((m) => m.role === 'student' || m.role === 'margaret')
            .map((m) => ({ role: m.role, text: m.text })),
          state: { mood, trust, safetyPaused },
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || `Could not generate feedback (HTTP ${res.status}).`);
      }

      setFeedback(data);
      setShowFeedback(true);
    } catch (err) {
      setApiError(err.message || 'Unable to generate feedback right now.');
    } finally {
      setIsLoadingFeedback(false);
    }
  };

  const handleResetDemo = () => {
    stopSpeaking();
    stopRecognition(true);
    setIsSpeaking(false);
    setIsListening(false);
    setInterimTranscript('');
    setMicError('');
    setApiError('');
    setSafetyPaused(false);
    safetyPausedRef.current = false;
    setSafetyMessage('');
    setFeedback(null);
    setShowFeedback(false);
    setMood('guarded');
    setTrust(2);
    setMessages(createInitialMessages());
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <p className="brand-eyebrow">Care Communication Training · Fictional Prototype</p>
          <h1 className="brand-title">Speaking with Margaret</h1>
          <p className="brand-subtitle">
            Voice-first roleplay practicing empathy, consent, and dignity in aged care.
          </p>
        </div>

        <div className="header-actions">
          <button type="button" className="btn btn-ghost" onClick={handleResetDemo}>
            Reset Demo
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleGetFeedback}
            disabled={studentTurnCount === 0 || isThinking || isLoadingFeedback}
            title={
              studentTurnCount === 0
                ? 'Send at least one message to generate end-of-session feedback'
                : 'Generate Communication, Consent, and Dignity scorecard'
            }
          >
            {isLoadingFeedback ? 'Generating...' : 'End Session & Get Feedback'}
          </button>
        </div>
      </header>

      <StatusBar
        mood={mood}
        trust={trust}
        isMuted={isMuted}
        isSpeaking={isSpeaking}
        canReplay={Boolean(lastMargaretMessage)}
        voiceSupported={speechSynthSupported}
        safetyPaused={safetyPaused}
        activeVoiceName={activeVoiceName}
        onToggleMute={handleToggleMute}
        onReplayLast={handleReplayLast}
      />

      {safetyPaused && !showFeedback && (
        <SafetyPauseBanner
          message={safetyMessage}
          onReset={handleResetDemo}
          onGetFeedback={handleGetFeedback}
          canGetFeedback={studentTurnCount > 0}
          isLoadingFeedback={isLoadingFeedback}
        />
      )}

      {apiError && (
        <div className="error-banner" role="alert">
          <span>{apiError}</span>
          <button
            type="button"
            className="error-dismiss"
            onClick={() => setApiError('')}
            aria-label="Dismiss error"
          >
            Dismiss
          </button>
        </div>
      )}

      {showFeedback && feedback ? (
        <FeedbackPanel
          feedback={feedback}
          messages={messages}
          mood={mood}
          trust={trust}
          safetyPaused={safetyPaused}
          onReset={handleResetDemo}
          onBackToChat={() => setShowFeedback(false)}
        />
      ) : (
        <main className="roleplay-card">
          <TranscriptFeed
            messages={messages}
            isThinking={isThinking}
            isListening={isListening}
            interimTranscript={interimTranscript}
            voiceSupported={speechSynthSupported}
            safetyPaused={safetyPaused}
            onReplayMessage={handleReplayMessage}
          />

          <VoiceControls
            speechSupported={speechRecSupported}
            isListening={isListening}
            isBusy={isThinking || isLoadingFeedback}
            locked={safetyPaused}
            micError={micError}
            onToggleListening={handleToggleListening}
            onSendMessage={sendMessage}
          />
        </main>
      )}

      <footer className="app-footer">
        Fictional training simulation — no real student, resident, or health data is collected or stored.
      </footer>
    </div>
  );
}
