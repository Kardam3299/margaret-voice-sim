import { useEffect, useRef } from 'react';

export default function TranscriptFeed({
  messages,
  isThinking,
  isListening,
  interimTranscript,
  voiceSupported,
  safetyPaused,
  onReplayMessage,
}) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isThinking, interimTranscript]);

  return (
    <div className="transcript-feed" role="log" aria-live="polite" aria-label="Conversation transcript">
      {messages.map((msg) => {
        if (msg.role === 'system' || msg.role === 'safety') {
          return (
            <div
              key={msg.id}
              className={`msg-row msg-row-system ${msg.role === 'safety' ? 'is-safety' : ''}`}
            >
              <div className="system-pill">
                <span className="system-tag">
                  {msg.role === 'safety' ? 'Safety Notice' : 'Scenario Note'}
                </span>
                <p className="system-text">{msg.text}</p>
                <span className="msg-time">{msg.timeLabel}</span>
              </div>
            </div>
          );
        }

        const isMargaret = msg.role === 'margaret';
        return (
          <article
            key={msg.id}
            className={`msg-row ${isMargaret ? 'msg-row-margaret' : 'msg-row-student'}`}
          >
            <div className={`msg-bubble ${isMargaret ? 'bubble-margaret' : 'bubble-student'}`}>
              <div className="msg-meta">
                <span className="msg-speaker">{isMargaret ? 'Margaret' : 'You (Student)'}</span>
                <span className="msg-time">{msg.timeLabel}</span>
              </div>

              <p className="msg-text">{msg.text}</p>

              {(isMargaret && (msg.memoryCue || (voiceSupported && !safetyPaused))) && (
                <div className="msg-footer">
                  {msg.memoryCue ? (
                    <span className="memory-cue" title="Detail Margaret remembered from earlier in the conversation">
                      Recalled: {msg.memoryCue}
                    </span>
                  ) : (
                    <span />
                  )}
                  {voiceSupported && !safetyPaused && (
                    <button
                      type="button"
                      className="msg-replay-btn"
                      onClick={() => onReplayMessage(msg.text)}
                      aria-label="Replay this message from Margaret"
                    >
                      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                      </svg>
                      Listen
                    </button>
                  )}
                </div>
              )}
            </div>
          </article>
        );
      })}

      {isListening && (
        <div className="msg-row msg-row-student">
          <div className="msg-bubble bubble-student bubble-interim">
            <div className="msg-meta">
              <span className="msg-speaker listening-label">
                <span className="pulse-dot" aria-hidden="true" /> Listening...
              </span>
            </div>
            <p className="msg-text">
              {interimTranscript || 'Speak gently to Margaret when you are ready.'}
            </p>
          </div>
        </div>
      )}

      {isThinking && (
        <div className="msg-row msg-row-margaret">
          <div className="msg-bubble bubble-margaret bubble-thinking" aria-label="Margaret is thinking">
            <span className="msg-speaker">Margaret</span>
            <span className="typing-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
