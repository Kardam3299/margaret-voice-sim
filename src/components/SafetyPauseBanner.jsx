export default function SafetyPauseBanner({ message, onReset, onGetFeedback, canGetFeedback, isLoadingFeedback }) {
  return (
    <div className="safety-banner" role="alert" aria-live="assertive">
      <div className="safety-banner-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      </div>

      <div className="safety-banner-body">
        <p className="safety-kicker">Safety Pause — Out of Character</p>
        <h2 className="safety-title">Let&apos;s pause right here and check in.</h2>
        <p className="safety-text">
          {message ||
            'It sounds like you may be feeling distressed or overwhelmed right now. Please take a slow breath, step away from the roleplay, and speak with your trainer, supervisor, or a trusted support person.'}
        </p>
        <p className="safety-note">
          Roleplay inputs are locked and audio has been stopped. Remember: this is a fictional
          training exercise with no real resident involved.
        </p>

        <div className="safety-actions">
          <button type="button" className="btn btn-primary" onClick={onReset}>
            Reset Demo
          </button>
          {canGetFeedback && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onGetFeedback}
              disabled={isLoadingFeedback}
            >
              {isLoadingFeedback ? 'Preparing summary...' : 'View Session Summary'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
