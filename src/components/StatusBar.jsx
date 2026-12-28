import { formatMoodLabel } from '../utils/report.js';

const MOOD_META = {
  anxious: {
    description: 'Feeling uneasy or rushed',
    dot: 'mood-dot-anxious',
    badge: 'mood-badge-anxious',
  },
  guarded: {
    description: 'Hesitant, keeping her guard up',
    dot: 'mood-dot-guarded',
    badge: 'mood-badge-guarded',
  },
  warming_up: {
    description: 'Starting to feel heard',
    dot: 'mood-dot-warming',
    badge: 'mood-badge-warming',
  },
  calm: {
    description: 'Relaxed and open to talking',
    dot: 'mood-dot-calm',
    badge: 'mood-badge-calm',
  },
};

export default function StatusBar({
  mood,
  trust,
  isMuted,
  isSpeaking,
  canReplay,
  voiceSupported,
  safetyPaused,
  activeVoiceName,
  onToggleMute,
  onReplayLast,
}) {
  const meta = MOOD_META[mood] || MOOD_META.guarded;
  const moodLabel = formatMoodLabel(mood);

  return (
    <section className="status-bar" aria-label="Margaret status and audio controls">
      <div className="resident-summary">
        <div className="resident-avatar" aria-hidden="true">
          M
        </div>
        <div>
          <div className="resident-name-row">
            <h2 className="resident-name">Margaret</h2>
            <span className="resident-age">82 · Fictional resident</span>
          </div>
          <p className="resident-subtitle">
            {safetyPaused ? 'Roleplay paused for student safety' : meta.description}
          </p>
        </div>
      </div>

      <div className="status-metrics" aria-live="polite">
        <div className="metric-block">
          <span className="metric-label">Mood</span>
          <span className={`mood-badge ${safetyPaused ? 'mood-badge-paused' : meta.badge}`}>
            <span
              className={`mood-dot ${safetyPaused ? 'mood-dot-paused' : meta.dot}`}
              aria-hidden="true"
            />
            {safetyPaused ? 'Paused' : moodLabel}
          </span>
        </div>

        <div className="metric-block">
          <span className="metric-label">
            Trust <strong className="trust-value">{trust}/5</strong>
          </span>
          <div
            className="trust-meter"
            role="meter"
            aria-label="Margaret trust level"
            aria-valuemin={1}
            aria-valuemax={5}
            aria-valuenow={trust}
          >
            {[1, 2, 3, 4, 5].map((step) => (
              <span
                key={step}
                className={`trust-segment ${step <= trust ? 'trust-segment-filled' : ''}`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="audio-controls">
        <button
          type="button"
          className={`icon-button ${isMuted ? 'is-muted' : ''}`}
          onClick={onToggleMute}
          disabled={!voiceSupported}
          aria-pressed={isMuted}
          title={
            !voiceSupported
              ? 'Spoken audio is not supported in this browser'
              : isMuted
                ? 'Unmute Margaret voice replies'
                : `Mute Margaret voice replies${activeVoiceName ? ` (${activeVoiceName})` : ''}`
          }
        >
          {isMuted ? (
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 5 6 9H2v6h4l5 4V5z" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 5 6 9H2v6h4l5 4V5z" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
          <span>{isMuted ? 'Muted' : isSpeaking ? 'Speaking' : 'Voice on'}</span>
        </button>

        <button
          type="button"
          className="icon-button"
          onClick={onReplayLast}
          disabled={!voiceSupported || !canReplay || safetyPaused}
          title="Replay Margaret's latest spoken reply"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="1 4 1 10 7 10" />
            <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
          </svg>
          <span>Replay</span>
        </button>
      </div>
    </section>
  );
}
