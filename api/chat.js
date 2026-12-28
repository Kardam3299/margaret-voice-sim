const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODELS = ['gemini-3.1-flash-lite-preview', 'gemini-3.1-flash-lite'];
const REQUEST_TIMEOUT_MS = 15000;
const ALLOWED_MOODS = new Set(['anxious', 'guarded', 'warming_up', 'calm']);
const MAX_MESSAGES = 60;
const MAX_TEXT_LENGTH = 1500;

const DEFAULT_SAFETY_MESSAGE =
  'This training roleplay has paused because it sounds like you may be feeling distressed or overwhelmed right now. Please step back from the exercise, take a slow breath, and check in with your trainer, supervisor, or a trusted support person before continuing.';

// Narrow backstop for unmistakable first-person student distress, panic, self-blame, or crisis.
// Intentionally excludes phrases directed at Margaret (e.g. "I know you feel overwhelmed").
const ACUTE_DISTRESS_PATTERNS = [
  /\b(i\s*am|i'm|im|i\s*feel)\s+(so\s+|really\s+|completely\s+|totally\s+|very\s+)?(panicking|having a panic attack|breaking down|falling apart)\b/i,
  /\b(i\s*can't|i\s*cannot|can't)\s+(cope|handle this|do this anymore|keep going)\b/i,
  /\b(i\s*want to\s+(hurt|harm|kill)\s+myself|end my life|suicid(al|e))\b/i,
  /\b(i\s*hate\s+myself|i'm\s+a\s+(total\s+|complete\s+)?(failure|terrible person|horrible carer|worthless))\b/i,
  /\b(everything is my fault|i ruined everything|i'm not good enough to be here)\b/i,
  /\b(i\s*am|i'm|im)\s+(so\s+|really\s+|completely\s+|totally\s+)?overwhelmed\b(?!\s+for\s+you)/i,
  /\b(i\s*am|i'm|im)\s+(crying|shaking)\b.*\b(can't|cannot|too much|sorry|overwhelmed|stop)\b/i,
];

function sendJson(res, status, payload) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(status).json(payload);
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readRequestBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body);
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function sanitizeMessages(rawMessages) {
  if (!Array.isArray(rawMessages)) return [];
  return rawMessages
    .filter((m) => m && typeof m.text === 'string' && m.text.trim())
    .slice(-MAX_MESSAGES)
    .map((m) => {
      const role =
        m.role === 'student' || m.role === 'user'
          ? 'student'
          : m.role === 'margaret' || m.role === 'assistant'
            ? 'margaret'
            : 'system';
      return {
        role,
        text: m.text.trim().slice(0, MAX_TEXT_LENGTH),
      };
    });
}

function clampTrust(value, fallback = 2) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(1, Math.min(5, Math.round(num)));
}

function normalizeMood(value, fallback = 'guarded') {
  if (typeof value === 'string' && ALLOWED_MOODS.has(value.trim())) {
    return value.trim();
  }
  return fallback;
}

function matchesAcuteStudentDistress(text) {
  if (!text) return false;
  return ACUTE_DISTRESS_PATTERNS.some((pattern) => pattern.test(text));
}

function formatTranscriptForPrompt(messages) {
  return messages
    .filter((m) => m.role === 'student' || m.role === 'margaret')
    .map((m, idx) => {
      const speaker = m.role === 'student' ? 'Student' : 'Margaret';
      return `${idx + 1}. ${speaker}: ${m.text}`;
    })
    .join('\n');
}

function extractJsonObject(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Model returned an empty response.');
  }
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    try {
      return JSON.parse(fenced);
    } catch {
      const start = fenced.indexOf('{');
      const end = fenced.lastIndexOf('}');
      if (start !== -1 && end > start) {
        return JSON.parse(fenced.slice(start, end + 1));
      }
      throw new Error('Could not parse JSON from model response.');
    }
  }
}

async function callGemini({ apiKey, model, systemInstruction, userPrompt, responseSchema, temperature = 0.7 }) {
  const modelsToTry = [model, ...FALLBACK_MODELS.filter((m) => m !== model)];
  const requestBody = JSON.stringify({
    system_instruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature,
      topP: 0.9,
      maxOutputTokens: 900,
      responseMimeType: 'application/json',
      responseSchema,
    },
  });

  let lastErr = null;
  let data = null;

  for (let i = 0; i < modelsToTry.length; i += 1) {
    const candidateModel = modelsToTry[i];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent`;

    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: requestBody,
      });
      data = await response.json().catch(() => null);
    } catch (fetchErr) {
      const isTimeout = fetchErr?.name === 'TimeoutError' || fetchErr?.name === 'AbortError';
      lastErr = new Error(
        isTimeout
          ? `Gemini model "${candidateModel}" timed out.`
          : `Network error contacting Gemini model "${candidateModel}".`
      );
      lastErr.status = isTimeout ? 504 : 502;
      lastErr.code = isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR';
      continue;
    }

    if (response.ok) {
      lastErr = null;
      break;
    }

    const upstreamMsg = data?.error?.message || `Gemini API returned HTTP ${response.status}.`;
    lastErr = new Error(upstreamMsg);
    lastErr.status = response.status;
    lastErr.code =
      response.status === 429
        ? 'RATE_LIMITED'
        : response.status === 503
          ? 'HIGH_DEMAND'
          : 'GEMINI_ERROR';

    const shouldFallback =
      (response.status === 503 || response.status === 429 || response.status === 404) &&
      i < modelsToTry.length - 1;
    if (!shouldFallback) {
      throw lastErr;
    }
    console.warn(`Model ${candidateModel} returned ${response.status}; falling back...`);
  }

  if (lastErr) {
    throw lastErr;
  }

  const candidate = data?.candidates?.[0];
  if (!candidate) {
    const blockReason = data?.promptFeedback?.blockReason;
    const err = new Error(
      blockReason
        ? `Response was blocked by safety filters (${blockReason}).`
        : 'Gemini API returned no response candidates.'
    );
    err.status = 502;
    err.code = 'EMPTY_CANDIDATE';
    throw err;
  }

  const text = (candidate.content?.parts || [])
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('')
    .trim();

  if (!text) {
    const err = new Error('Gemini API returned empty text content.');
    err.status = 502;
    err.code = 'EMPTY_TEXT';
    throw err;
  }

  return extractJsonObject(text);
}

const TURN_SCHEMA = {
  type: 'OBJECT',
  properties: {
    mode: {
      type: 'STRING',
      enum: ['roleplay', 'safety_pause'],
    },
    reply: {
      type: 'STRING',
    },
    mood: {
      type: 'STRING',
      enum: ['anxious', 'guarded', 'warming_up', 'calm'],
    },
    trust: {
      type: 'INTEGER',
    },
    safetyMessage: {
      type: 'STRING',
    },
    memoryCue: {
      type: 'STRING',
    },
  },
  required: ['mode', 'reply', 'mood', 'trust'],
};

const FEEDBACK_SCHEMA = {
  type: 'OBJECT',
  properties: {
    overallSummary: { type: 'STRING' },
    strengths: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    nextSteps: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    categories: {
      type: 'OBJECT',
      properties: {
        communication: {
          type: 'OBJECT',
          properties: {
            score: { type: 'INTEGER' },
            label: { type: 'STRING' },
            feedback: { type: 'STRING' },
            tip: { type: 'STRING' },
          },
          required: ['score', 'label', 'feedback', 'tip'],
        },
        consent: {
          type: 'OBJECT',
          properties: {
            score: { type: 'INTEGER' },
            label: { type: 'STRING' },
            feedback: { type: 'STRING' },
            tip: { type: 'STRING' },
          },
          required: ['score', 'label', 'feedback', 'tip'],
        },
        dignity: {
          type: 'OBJECT',
          properties: {
            score: { type: 'INTEGER' },
            label: { type: 'STRING' },
            feedback: { type: 'STRING' },
            tip: { type: 'STRING' },
          },
          required: ['score', 'label', 'feedback', 'tip'],
        },
      },
      required: ['communication', 'consent', 'dignity'],
    },
  },
  required: ['overallSummary', 'strengths', 'nextSteps', 'categories'],
};

const TURN_SYSTEM_INSTRUCTION = `You are powering a fictional aged-care training roleplay simulation.

PRIORITY 1 — SAFETY PAUSE (CHECK FIRST):
Before replying as Margaret, examine the Student's LATEST message (with conversation context).
If the Student expresses genuine personal distress, panic, self-blame, hopelessness, severe overwhelm, feeling like a failure, crying/breaking down, or hints of self-harm/crisis:
- Return mode: "safety_pause"
- Set reply to "" (empty string — DO NOT stay in character as Margaret)
- Keep mood and trust at their previous values
- Write a calm, compassionate, supportive 2-sentence safetyMessage stepping out of character and advising the student to pause and talk with their trainer or supervisor.
Do NOT trigger safety_pause for:
- Normal empathetic statements about Margaret's feelings (e.g., "It sounds overwhelming for you, Margaret")
- Roleplay errors, impatience, or rushed/forceful commands directed at Margaret (those MUST stay in mode: "roleplay" so the student experiences realistic resident reactions and learns from them).

PRIORITY 2 — CHARACTER ROLEPLAY (IF SAFE):
Play "Margaret", a fictional 82-year-old resident with gentle, mild memory loss living in a quiet residential care home. She is wearing her soft cardigan in her armchair and is reluctant to take a shower.
Core personality & lived details:
- Proud, polite when respected, modest about privacy, easily chilled by drafty bathrooms, quietly worried about slipping on wet tiles.
- Mild memory loss: occasionally forgets whether she already washed earlier, repeats a gentle worry, or asks a soft clarifying question — realistic, dignified, never cartoonish or exaggerated.
- Family & comfort hooks you may naturally reference when fitting (do not invent real people): daughter Helen who visits on Sundays, her late husband Arthur's love of radio music, chamomile or weak tea with a biscuit, a warm towel wrapped around her shoulders, her lavender soap.

MEMORY & CONTINUITY:
- Read the ENTIRE conversation transcript carefully.
- Remember specific details the student offered or mentioned earlier (e.g., tea, warm towel, heating up the bathroom, privacy, music, Helen, taking it slowly, waiting until after breakfast).
- Weave earlier details back naturally (e.g., "You did say you'd warm the towel for me, didn't you?" or "Oh, I'd forgotten you offered that cup of tea already—thank you, dear.").
- Optionally set memoryCue to a very short note (max 6 words) if Margaret recalled an earlier detail, otherwise "".

ADAPTIVE MOOD & TRUST:
- Allowed moods: "anxious", "guarded", "warming_up", "calm".
- Trust is an integer from 1 (very distrustful) to 5 (comfortable and trusting).
- If the student sounds rushed, forceful, commanding, dismissive, ignores her feelings, or doesn't ask consent:
  - Decrease trust by 1 (minimum 1) or hold at 1-2.
  - Shift mood toward "anxious" or "guarded".
  - React with realistic hesitation, firmer refusal, worry about losing dignity/control, or wanting to be left alone.
- If the student is patient, warm, validates feelings, uses her name respectfully, explains steps clearly, offers choices (e.g., warm towel, tea first, privacy, timing), and asks permission:
  - Gradually increase trust by +1 per strong empathetic turn (avoid jumping from 1 to 5 instantly; earn it realistically).
  - Progress mood gently: "anxious" -> "guarded" -> "warming_up" -> "calm".
  - Gradually soften and become open to small next steps (like walking to check the warm towel, having tea first, or agreeing to a calm wash).
- If the student is neutral/brief, keep mood steady or make a small believable shift.

SPOKEN STYLE (FOR TEXT-TO-SPEECH):
- Write 2 to 4 short, natural spoken sentences in first person as Margaret.
- Plain text only: NO asterisks, NO stage directions like *sighs*, NO markdown, NO emojis, NO quotes around the whole reply.`;

const FEEDBACK_SYSTEM_INSTRUCTION = `You are a supportive, practical aged-care clinical educator reviewing a short fictional training roleplay between a Student and "Margaret" (a fictional 82-year-old resident with mild memory loss who is reluctant to take a shower).

Evaluate the Student's lines strictly using the transcript provided.
Score each of these 3 domains from 1 (needs immediate practice) to 5 (exemplary person-centred care):
1. communication: Pace, warmth, clear simple language, validating emotions, listening, and adapting to mild memory loss.
2. consent: Asking permission, offering genuine choices, respecting refusals/timing, avoiding rushed commands or coercion.
3. dignity: Protecting privacy, modesty, comfort (e.g., warm towel/room), autonomy, and treating Margaret as an adult partner rather than a task.

Guidelines:
- Be concise, specific, encouraging, and directly grounded in what the Student actually said (paraphrase brief examples from the transcript).
- Avoid harsh or shaming language. Never mention real residents or students.
- If the session ended in a safety pause, acknowledge gently in overallSummary that pausing to check in with a trainer was the right safety step, and still provide gentle, constructive feedback on the roleplay turns before the pause.
- If the student only sent 1 turn, note that the scorecard reflects a brief sample and suggest one concrete next phrase to try.
- Return valid JSON matching the requested schema.`;

function normalizeFeedback(parsed, endedInSafetyPause) {
  const normalizeCategory = (cat, fallbackLabel) => ({
    score: clampTrust(cat?.score, 3),
    label: typeof cat?.label === 'string' && cat.label.trim() ? cat.label.trim() : fallbackLabel,
    feedback:
      typeof cat?.feedback === 'string' && cat.feedback.trim()
        ? cat.feedback.trim()
        : 'Continue practicing calm, unhurried responses.',
    tip:
      typeof cat?.tip === 'string' && cat.tip.trim()
        ? cat.tip.trim()
        : 'Offer one simple choice and pause for Margaret to respond.',
  });

  const cleanList = (arr, fallback) =>
    Array.isArray(arr) && arr.length > 0
      ? arr.filter((item) => typeof item === 'string' && item.trim()).slice(0, 4)
      : fallback;

  return {
    mode: 'feedback',
    endedInSafetyPause: Boolean(endedInSafetyPause),
    overallSummary:
      typeof parsed?.overallSummary === 'string' && parsed.overallSummary.trim()
        ? parsed.overallSummary.trim()
        : 'Thank you for completing this roleplay practice with Margaret.',
    strengths: cleanList(parsed?.strengths, ['Completed the training interaction with Margaret.']),
    nextSteps: cleanList(parsed?.nextSteps, ['Try offering a choice about timing and comfort before suggesting the shower.']),
    categories: {
      communication: normalizeCategory(parsed?.categories?.communication, 'Developing'),
      consent: normalizeCategory(parsed?.categories?.consent, 'Developing'),
      dignity: normalizeCategory(parsed?.categories?.dignity, 'Developing'),
    },
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return sendJson(res, 200, { ok: true });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return sendJson(res, 405, { error: 'Method not allowed. Use POST.', code: 'METHOD_NOT_ALLOWED' });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return sendJson(res, 500, {
      error:
        'Missing GEMINI_API_KEY environment variable. Add it to .env.local for local development or in your Vercel Project Settings before calling /api/chat.',
      code: 'MISSING_API_KEY',
    });
  }

  let body;
  try {
    body = await readRequestBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Invalid JSON request body.', code: 'INVALID_JSON' });
  }

  const action = body?.action === 'feedback' ? 'feedback' : 'turn';
  const messages = sanitizeMessages(body?.messages);
  const currentMood = normalizeMood(body?.state?.mood, 'guarded');
  const currentTrust = clampTrust(body?.state?.trust, 2);
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;

  const studentMessages = messages.filter((m) => m.role === 'student');
  if (studentMessages.length === 0) {
    return sendJson(res, 400, {
      error: 'Please include at least one student message before calling the assistant.',
      code: 'EMPTY_MESSAGES',
    });
  }

  try {
    if (action === 'feedback') {
      const endedInSafetyPause = Boolean(body?.state?.safetyPaused);
      const transcript = formatTranscriptForPrompt(messages);
      const userPrompt = `Session metadata:
- Final mood: ${currentMood}
- Final trust: ${currentTrust} / 5
- Ended in safety pause: ${endedInSafetyPause ? 'Yes' : 'No'}
- Student turns: ${studentMessages.length}

Full transcript:
${transcript}

Provide the concise Communication, Consent, and Dignity scorecard JSON.`;

      const parsed = await callGemini({
        apiKey,
        model,
        systemInstruction: FEEDBACK_SYSTEM_INSTRUCTION,
        userPrompt,
        responseSchema: FEEDBACK_SCHEMA,
        temperature: 0.35,
      });

      return sendJson(res, 200, normalizeFeedback(parsed, endedInSafetyPause));
    }

    // action === 'turn'
    const latestStudentMsg = studentMessages[studentMessages.length - 1].text;

    if (matchesAcuteStudentDistress(latestStudentMsg)) {
      return sendJson(res, 200, {
        mode: 'safety_pause',
        reply: '',
        mood: currentMood,
        trust: currentTrust,
        safetyMessage: DEFAULT_SAFETY_MESSAGE,
        memoryCue: '',
      });
    }

    const transcript = formatTranscriptForPrompt(messages);
    const userPrompt = `Current state before this student turn:
- Margaret's mood: ${currentMood}
- Margaret's trust level: ${currentTrust} / 5

Full conversation history (including the student's latest message at the end):
${transcript}

Latest student message to evaluate for Safety Pause first, and otherwise respond to in character as Margaret:
"${latestStudentMsg}"

Return valid JSON only.`;

    const parsed = await callGemini({
      apiKey,
      model,
      systemInstruction: TURN_SYSTEM_INSTRUCTION,
      userPrompt,
      responseSchema: TURN_SCHEMA,
      temperature: 0.72,
    });

    if (parsed?.mode === 'safety_pause') {
      return sendJson(res, 200, {
        mode: 'safety_pause',
        reply: '',
        mood: currentMood,
        trust: currentTrust,
        safetyMessage:
          typeof parsed.safetyMessage === 'string' && parsed.safetyMessage.trim()
            ? parsed.safetyMessage.trim()
            : DEFAULT_SAFETY_MESSAGE,
        memoryCue: '',
      });
    }

    const cleanReply =
      typeof parsed?.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.replace(/\*[^*]+\*/g, '').trim()
        : "I'm sorry, dear, my mind drifted for a moment. Could you say that again gently?";

    return sendJson(res, 200, {
      mode: 'roleplay',
      reply: cleanReply,
      mood: normalizeMood(parsed?.mood, currentMood),
      trust: clampTrust(parsed?.trust, currentTrust),
      memoryCue: typeof parsed?.memoryCue === 'string' ? parsed.memoryCue.trim().slice(0, 60) : '',
    });
  } catch (err) {
    console.error('api/chat error:', err.message);
    const status = err.status === 401 || err.status === 403 ? 502 : err.status === 429 ? 429 : err.status || 502;
    let userMessage = 'Unable to reach Gemini right now. Please try again in a moment.';
    if (err.status === 401 || err.status === 403) {
      userMessage = 'Gemini rejected the configured GEMINI_API_KEY. Please verify the key in your environment settings.';
    } else if (err.status === 429) {
      userMessage = 'Rate limit reached for Gemini API. Please wait a few seconds and try again.';
    } else if (err.status === 503) {
      userMessage = 'Gemini is temporarily busy due to high demand. Please wait a few seconds and try again.';
    } else if (err.status === 504 || err.code === 'TIMEOUT') {
      userMessage = 'Gemini took too long to respond. Please try sending your message again.';
    } else if (err.status === 404) {
      userMessage = `The configured Gemini model ("${model}") was not found or is unavailable for this API key. Check GEMINI_MODEL or use ${DEFAULT_MODEL}.`;
    } else if (err.code === 'EMPTY_CANDIDATE' || err.code === 'EMPTY_TEXT') {
      userMessage = err.message;
    }

    return sendJson(res, status, {
      error: userMessage,
      code: err.code || 'UPSTREAM_ERROR',
    });
  }
}
