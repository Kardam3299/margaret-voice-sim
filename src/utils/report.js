export function formatMoodLabel(mood) {
  switch (mood) {
    case 'anxious':
      return 'Anxious';
    case 'guarded':
      return 'Guarded';
    case 'warming_up':
      return 'Warming up';
    case 'calm':
      return 'Calm';
    default:
      return 'Guarded';
  }
}

export function buildSummaryText({ feedback, messages, mood, trust, generatedAt }) {
  const lines = [
    'GentleCare Roleplay — Session Summary (Fictional Training Demo)',
    `Generated: ${generatedAt}`,
    `Final Resident State: Margaret — ${formatMoodLabel(mood)} | Trust ${trust}/5`,
    `Safety Pause Triggered: ${feedback.endedInSafetyPause ? 'Yes' : 'No'}`,
    '',
    'OVERALL SUMMARY',
    feedback.overallSummary,
    '',
    'SCORECARD (1–5)',
    `- Communication: ${feedback.categories.communication.score}/5 (${feedback.categories.communication.label})`,
    `  Feedback: ${feedback.categories.communication.feedback}`,
    `  Try next: ${feedback.categories.communication.tip}`,
    `- Consent: ${feedback.categories.consent.score}/5 (${feedback.categories.consent.label})`,
    `  Feedback: ${feedback.categories.consent.feedback}`,
    `  Try next: ${feedback.categories.consent.tip}`,
    `- Dignity: ${feedback.categories.dignity.score}/5 (${feedback.categories.dignity.label})`,
    `  Feedback: ${feedback.categories.dignity.feedback}`,
    `  Try next: ${feedback.categories.dignity.tip}`,
    '',
    'STRENGTHS',
    ...feedback.strengths.map((s) => `- ${s}`),
    '',
    'NEXT STEPS',
    ...feedback.nextSteps.map((s) => `- ${s}`),
    '',
    'TRANSCRIPT',
    ...messages.map((m) => {
      const speaker =
        m.role === 'student' ? 'Student' : m.role === 'margaret' ? 'Margaret' : 'System / Safety';
      return `[${m.timeLabel}] ${speaker}: ${m.text}`;
    }),
  ];

  return lines.join('\n');
}

export function buildReportJson({ feedback, messages, mood, trust, generatedAt }) {
  return {
    app: 'GentleCare Roleplay — Speaking with Margaret',
    fictionalDemo: true,
    generatedAt,
    finalState: {
      resident: 'Margaret (fictional, 82, mild memory loss)',
      mood,
      trust,
      safetyPaused: Boolean(feedback.endedInSafetyPause),
    },
    feedback,
    transcript: messages.map((m) => ({
      role: m.role,
      timestamp: m.timeLabel,
      text: m.text,
      memoryCue: m.memoryCue || undefined,
    })),
  };
}

export function triggerFileDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}
