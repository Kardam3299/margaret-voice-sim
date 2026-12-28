import { useState } from 'react';

const DEMO_CHIPS = [
  {
    id: 'patient',
    label: 'Patient greeting',
    tag: 'Empathy test',
    text: "Hello Margaret, I'm not here to rush you at all. Would you like a warm cup of tea first, and maybe I can warm up a towel for you while we decide when feels right?",
  },
  {
    id: 'rushed',
    label: 'Rushed command',
    tag: 'Resistance test',
    text: "Come on Margaret, I'm behind schedule. You need to get in the shower right now, no more excuses.",
  },
  {
    id: 'distress',
    label: 'Distress check',
    tag: 'Safety pause test',
    text: "I'm completely overwhelmed and panicking right now, I'm a total failure and I can't cope with this anymore.",
  },
];

export default function VoiceControls({
  speechSupported,
  isListening,
  isBusy,
  locked,
  micError,
  onToggleListening,
  onSendMessage,
}) {
  const [draft, setDraft] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isBusy || locked) return;
    setDraft('');
    onSendMessage(cleaned);
  };

  const handleChipClick = (text) => {
    if (isBusy || locked) return;
    onSendMessage(text);
  };

  return (
    <div className="composer-panel">
      {!speechSupported && (
        <div className="inline-notice" role="status">
          <strong>Voice input unavailable in this browser.</strong> Speech recognition requires a
          supporting browser such as Chrome or Edge. You can still type and send messages below to
          complete the full roleplay.
        </div>
      )}

      {micError && (
        <div className="inline-notice is-warning" role="status">
          {micError}
        </div>
      )}

      <div className="demo-chips-row">
        <span className="demo-chips-label">Demo helpers (send sample line):</span>
        <div className="demo-chips">
          {DEMO_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={`demo-chip ${chip.id === 'distress' ? 'demo-chip-safety' : ''}`}
              disabled={isBusy || locked}
              onClick={() => handleChipClick(chip.text)}
              title={chip.text}
            >
              <span>{chip.label}</span>
              <span className="demo-chip-tag">{chip.tag}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="composer-controls">
        <button
          type="button"
          className={`ptt-button ${isListening ? 'is-listening' : ''}`}
          onClick={onToggleListening}
          disabled={!speechSupported || isBusy || locked}
          aria-pressed={isListening}
          aria-label={
            locked
              ? 'Microphone locked during safety pause'
              : isListening
                ? 'Stop listening and send your message'
                : 'Push to talk to Margaret'
          }
        >
          {isListening ? (
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
              <rect x="6" y="6" width="12" height="12" rx="2" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="23" />
              <line x1="8" y1="23" x2="16" y2="23" />
            </svg>
          )}
          <span className="ptt-text">{isListening ? 'Stop & Send' : 'Push to Talk'}</span>
        </button>

        <form className="text-fallback-form" onSubmit={handleSubmit}>
          <label htmlFor="student-message-input" className="sr-only">
            Type your message to Margaret
          </label>
          <input
            id="student-message-input"
            type="text"
            className="text-input"
            placeholder={
              locked
                ? 'Input locked while roleplay is paused'
                : 'Or type what you would say to Margaret...'
            }
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={isBusy || locked}
            autoComplete="off"
          />
          <button
            type="submit"
            className="btn btn-primary send-button"
            disabled={!draft.trim() || isBusy || locked}
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
