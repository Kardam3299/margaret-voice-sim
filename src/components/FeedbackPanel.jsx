import { useState } from 'react';
import { buildReportJson, buildSummaryText, formatMoodLabel, triggerFileDownload } from '../utils/report.js';

const DOMAIN_META = [
  { key: 'communication', title: 'Communication', subtitle: 'Pace, warmth, clarity & memory support' },
  { key: 'consent', title: 'Consent', subtitle: 'Choices, permission & respecting refusal' },
  { key: 'dignity', title: 'Dignity', subtitle: 'Privacy, comfort, autonomy & respect' },
];

export default function FeedbackPanel({ feedback, messages, mood, trust, onReset, onBackToChat, safetyPaused }) {
  const [copied, setCopied] = useState(false);
  const generatedAt = new Date().toLocaleString();

  const handleCopy = async () => {
    const summary = buildSummaryText({ feedback, messages, mood, trust, generatedAt });
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = summary;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'absolute';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleDownloadText = () => {
    const summary = buildSummaryText({ feedback, messages, mood, trust, generatedAt });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`margaret-roleplay-report-${stamp}.txt`, summary, 'text/plain;charset=utf-8');
  };

  const handleDownloadJson = () => {
    const payload = buildReportJson({ feedback, messages, mood, trust, generatedAt });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      `margaret-roleplay-report-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const averageScore = (
    (feedback.categories.communication.score +
      feedback.categories.consent.score +
      feedback.categories.dignity.score) /
    3
  ).toFixed(1);

  return (
    <section className="feedback-panel" aria-label="End-of-session feedback scorecard">
      <div className="feedback-header">
        <div>
          <p className="feedback-kicker">End-of-Session Coaching Scorecard</p>
          <h2 className="feedback-title">Reflection on speaking with Margaret</h2>
          <p className="feedback-subtitle">
            Final state: <strong>{formatMoodLabel(mood)}</strong> · Trust{' '}
            <strong>{trust}/5</strong> · Average score <strong>{averageScore}/5</strong>
            {feedback.endedInSafetyPause ? ' · Safety pause triggered' : ''}
          </p>
        </div>

        <div className="feedback-export-actions">
          <button type="button" className="btn btn-secondary" onClick={handleCopy}>
            {copied ? 'Copied Summary!' : 'Copy Summary'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleDownloadText}>
            Download Text
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleDownloadJson}>
            Download JSON
          </button>
        </div>
      </div>

      <div className="feedback-summary-card">
        <p>{feedback.overallSummary}</p>
      </div>

      <div className="scorecard-grid">
        {DOMAIN_META.map(({ key, title, subtitle }) => {
          const item = feedback.categories[key];
          const pct = Math.max(0, Math.min(100, (item.score / 5) * 100));
          return (
            <article key={key} className="score-card">
              <div className="score-card-top">
                <div>
                  <h3 className="score-title">{title}</h3>
                  <p className="score-subtitle">{subtitle}</p>
                </div>
                <span className="score-pill">{item.score}/5</span>
              </div>

              <div className="score-bar-track" aria-hidden="true">
                <div className="score-bar-fill" style={{ width: `${pct}%` }} />
              </div>

              <p className="score-label-tag">{item.label}</p>
              <p className="score-feedback">{item.feedback}</p>
              <p className="score-tip">
                <strong>Try next:</strong> {item.tip}
              </p>
            </article>
          );
        })}
      </div>

      <div className="feedback-columns">
        <div className="feedback-list-card">
          <h3>What went well</h3>
          <ul>
            {feedback.strengths.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="feedback-list-card">
          <h3>Focus for next practice</h3>
          <ul>
            {feedback.nextSteps.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="feedback-footer-actions">
        {!safetyPaused && (
          <button type="button" className="btn btn-secondary" onClick={onBackToChat}>
            Back to Transcript
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={onReset}>
          Start New Session
        </button>
      </div>
    </section>
  );
}
