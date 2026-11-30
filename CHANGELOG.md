# UI polish — 30 November 2026

Replaced competing font styles with a consistent local font stack; stabilised orb tilt and ring movement; added a subtle blue/teal ambient background; repaired reduced-motion stop/resume and preserved timed drills; added a shared five-language interface catalogue and localised landing, onboarding, FAQs, profile, caregiver and therapist labels. Rebuilds now regenerate both React and standalone landing assets.

# Changelog

## Current Release (Phases 1–7)

### Phase 1 — Scoring and Clinical Logic
- Added optional `client_transcript` fallback in `/score` (`sarvam` → `device` → `simulated`), returning `source` (`"sarvam" | "device" | "simulated"`). Simulated attempts no longer return 100% or feed clinical progress charts.
- Added per-IP `/score` rate limit (30/hour, configurable via `SCORE_RATE_LIMIT`) with `TRUST_PROXY=true` `X-Forwarded-For` first-hop support.
- Computed stuttering pace over the voiced span (`first` to `last` / `spoken` seconds) in `frontend/src/audio.js` and `backend/app.py`.
- Added NFC character/grapheme-level similarity (`char_similarity`) in `backend/scoring.py` for `syllable` and `naming` kinds.
- Updated `scoring.classify` (clear speech below target returns `amber` with `"louder"` hint) and `conditions.classify_for` (tightened stuttering amber/red rules, Sarvam `verbatim` mode for stuttering, and `repetitions` count).
- Added therapist-configurable thresholds (`pace_min`, `pace_max`, `green_cutoff`, `amber_cutoff`) via additive DB migration, `Settings` validation, and the therapist `Plan` UI.
- Added the translated recognition-accuracy disclaimer across `locales.json` (draft Indian-language translations flagged for native-speaker review), patient app, therapist plan, and landing FAQ.

### Phase 2 — Security, Privacy, Consent
- Isolated `/api/demo` per visitor (`demo-<token>`) with 24-hour startup cleanup (`cleanup_expired`).
- Scoped `/api/demo/therapist` to `demo-*` patients only, never real invited patients.
- Defaulted `COOKIE_SECURE` to `true` outside localhost; documented in `compose.yaml` and `.env.example`. Stopped seeding `VOICE2026` when `DEMO_MODE=false`.
- Extended `DELETE /api/my-data` to delete recordings, sessions, attempts, notes, personal phrases, auth tokens, patient row, and user row, clearing the session cookie.
- Added 90-day startup cleanup for contact messages and stored salted SHA-256 hashes of sender IPs.
- Added `under_18`, `guardian_name`, and `guardian_consent` fields in `patients`, `/api/join`, and the landing join form (required for `apraxia` or under-18 patients).
- Added `docs/PRIVACY.md`.

### Phase 3 — Audio Capture
- Replaced `ScriptProcessor` with an inline Blob-URL `AudioWorklet` in `frontend/src/audio.js`, keeping `ScriptProcessor` as a fallback.
- Downsampled captured audio to 16 kHz mono 16-bit PCM WAV while computing dBFS metrics pre-downsample.
- Added a translated microphone permission / HTTPS recovery screen with steps and a Retry button.

### Phase 4 — Patient App UI & Code Splitting
- Split `App.jsx` into `shared.jsx`, `Patient.jsx`, `Dashboard.jsx`, `Plan.jsx`, `Notes.jsx`, `Caregiver.jsx`, and `Profile.jsx`, lazy-loading `Dashboard`, `Caregiver`, and `Profile` with `React.lazy`.
- Implemented focused in-session practice screen (one prompt, voice orb, progress dots, large Stop button, 48px+ targets), clean home screen order, per-attempt offline badges (`Saved on this phone` / `Waiting to upload` / `Sent to therapist`), kind `"No, try again"` recovery, `"Listen to my recording"` vs `"Listen to the example"`, `"Earlier vs Today"` playback, 3 scripted conversation scenarios per language (`conditions.SCENARIOS`), private-by-default `"My phrases"` (`/api/my-phrases`) with therapist sharing/approval, skippable guided first-run setup, child-friendly apraxia stars mode, and removed `ta-IN` consistently.

### Phase 5 — Therapist & Caregiver
- Seeded varied demo patients: Ramesh (`hi-IN`, Parkinson's), Meena (`bn-IN`, stuttering), Suresh (`te-IN`, aphasia).
- Added CSV and printable HTML progress reports (`GET /api/patients/{pid}/report`) excluding simulated results.
- Added `"Share on WhatsApp"` and `"Caregiver help & reminders"` view in `Caregiver.jsx`, and `"Practise this phrase"` selector in `Notes.jsx`.

### Phase 6 — Landing Page
- Disabled cursor-following glow, magnetic tilt, and hover effects on touch / `pointer:coarse` devices; kept `Calm motion` accessible on all screen sizes; enforced 48px minimum touch targets; removed redundant `Preview.html`; added `"Try the demo"` and live-demo placeholder in `#session`.

### Phase 7 — Performance & Hygiene
- Removed `FunnelDisplay` and `HostGrotesk` fonts/licences and standardized on `Poppins` (`THIRD_PARTY_NOTICES.md` updated).
- Added `Dockerfile` `HEALTHCHECK`, split `pytest` into `backend/requirements-dev.txt`, dropped `httpx[socks]`, unified `package.json` `"test"` script, deleted `START-HERE.md`, added `tests/test_e2e.py`, and rewrote `README.md`.
