# GentleCare Roleplay — Speaking with Margaret

A clean, Vercel-ready voice-first care-training roleplay prototype built with **React + Vite** and a **Node serverless function** (`api/chat.js`) powered by the **Gemini API** (`gemini-3.5-flash-lite` by default).

Students practice speaking with **Margaret**, a fictional 82-year-old resident with mild memory loss who is reluctant to take a shower. No real student, resident, or clinical data is used.

## Features

- **Voice input & output**
  - Push-to-talk microphone using `SpeechRecognition` / `webkitSpeechRecognition` with a clear unsupported-browser fallback notice.
  - Spoken replies using `window.speechSynthesis` (prefers a calm female English voice at rate `0.9`, with mute and replay controls).
  - Full text input fallback + **Send** button for environments without mic permissions.
- **Character memory & adaptive tone**
  - Sends full conversation history on every turn so Margaret recalls earlier details (tea, warm towel, family mentions, privacy) with realistic, gentle mild memory loss.
  - Compact live status bar showing Margaret's mood (`anxious`, `guarded`, `warming_up`, `calm`) and trust meter (`1–5`).
  - Rushed/forceful responses trigger firmer hesitation or refusal; patient, respectful care gradually builds trust.
- **Safety Pause (highest priority)**
  - If the student expresses genuine distress, panic, self-blame, or feeling overwhelmed, `api/chat.js` returns `mode: "safety_pause"`.
  - The app immediately stops speaking as Margaret, locks roleplay input, and displays a calm banner advising the student to pause and talk with their trainer/supervisor (with a **Reset Demo** button).
- **End-of-session feedback**
  - **End Session & Get Feedback** sends the transcript to `api/chat.js` (`action: "feedback"`) and renders a concise scorecard covering **Communication**, **Consent**, and **Dignity**.
  - Export helpers: **Copy Summary**, **Download Text**, and **Download JSON**.
- **Demo helper chips**
  - Quick test buttons (`Patient greeting`, `Rushed command`, `Distress check`) clearly labeled as demo helpers.

## Project Structure

```text
├── api/
│   └── chat.js                    # Vercel Node serverless function (Gemini API)
├── src/
│   ├── components/
│   │   ├── FeedbackPanel.jsx      # Communication / Consent / Dignity scorecard & exports
│   │   ├── SafetyPauseBanner.jsx  # Calm out-of-character pause banner
│   │   ├── StatusBar.jsx          # Mood badge, trust meter (1-5), mute/replay controls
│   │   ├── TranscriptFeed.jsx     # Student, Margaret, and System/Safety transcript
│   │   └── VoiceControls.jsx      # Push-to-talk, text fallback, demo helper chips
│   ├── utils/
│   │   ├── report.js              # Summary formatting and file download helpers
│   │   └── speech.js              # SpeechRecognition & SpeechSynthesis helpers
│   ├── App.jsx
│   ├── main.jsx
│   └── styles.css
├── .env.example
├── index.html
├── package.json
├── vercel.json
└── vite.config.js                 # Includes local /api/chat dev middleware
```

## Local Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure your Gemini API key**

   Copy `.env.example` to `.env.local` and paste your key (never commit `.env.local`):

   ```bash
   cp .env.example .env.local
   ```

   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

3. **Run locally**

   Option A — Vite dev server (includes built-in `/api/chat` middleware):
   ```bash
   npm run dev
   ```

   Option B — Vercel CLI (exact production serverless parity):
   ```bash
   npx vercel dev
   ```

   Open `http://localhost:5173` (Vite) or the URL printed by `vercel dev`.

## Production Build Check

```bash
npm run check:api
npm run build
npm run preview
```

## Deploy to Vercel

1. Push this repository to GitHub, GitLab, or Bitbucket (confirm `.env.local` is ignored by `.gitignore`).
2. In the [Vercel Dashboard](https://vercel.com/new), import the repository.
3. Keep the detected **Vite** framework preset (`npm run build`, output directory `dist`).
4. Under **Settings → Environment Variables**, add:
   - `GEMINI_API_KEY` — your Gemini API key
   - `GEMINI_MODEL` *(optional)* — defaults to `gemini-3.5-flash-lite`
5. Click **Deploy**. Your serverless endpoint will be live at `/api/chat`.

Or deploy directly via CLI:

```bash
npx vercel
npx vercel env add GEMINI_API_KEY
npx vercel --prod
```

## API Contract (`POST /api/chat`)

### Roleplay turn (`action: "turn"`)

```json
{
  "action": "turn",
  "messages": [
    { "role": "margaret", "text": "Oh, hello there..." },
    { "role": "student", "text": "Would you like a warm cup of tea first?" }
  ],
  "state": { "mood": "guarded", "trust": 2 }
}
```

Response (`roleplay` or `safety_pause`):

```json
{
  "mode": "roleplay",
  "reply": "Oh, a cup of tea does sound lovely, thank you dear.",
  "mood": "warming_up",
  "trust": 3,
  "memoryCue": "offered tea"
}
```

```json
{
  "mode": "safety_pause",
  "reply": "",
  "mood": "guarded",
  "trust": 2,
  "safetyMessage": "This training roleplay has paused..."
}
```

### Feedback scorecard (`action: "feedback"`)

```json
{
  "action": "feedback",
  "messages": [...],
  "state": { "mood": "warming_up", "trust": 3, "safetyPaused": false }
}
```

If `GEMINI_API_KEY` is missing, `/api/chat` returns HTTP `500` with:

```json
{
  "error": "Missing GEMINI_API_KEY environment variable...",
  "code": "MISSING_API_KEY"
}
```
