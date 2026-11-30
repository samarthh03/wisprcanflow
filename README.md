# Our solution

**Daily speech practice at home, between therapy sessions — in the language you think in.**

Live demo: `<URL to be added>`

## The Problem & Solution

People recovering from or living with **Parkinson's**, **stuttering**, **childhood apraxia**, and **aphasia** often lose momentum between clinic visits, especially when tools are only in English. **Our solution** provides a calm, voice-first daily practice companion in **English, Hindi, Bengali, Marathi, and Telugu**, linked directly to a speech therapist's care workspace.

- **Patient app**: One giant start button, guided warm-ups, everyday phrases, scripted conversation scenarios, personal phrases, offline queuing, and kind, non-diagnostic feedback.
- **Therapist workspace**: 14-day loudness/clarity/pace trends, flagged-attempt audio playback, customizable phrase packs and thresholds, text/voice notes, and CSV/printable progress reports.
- **Caregiver summary**: Weekly plain-language summary in the patient's language with WhatsApp sharing and home-support tips.

## Architecture

```mermaid
flowchart LR
  Patient["Patient Browser (Next.js Static Export)"] -->|AudioWorklet 16kHz WAV + metrics| API["FastAPI Backend (:8000 / :8130)"]
  Landing["Landing Page (studio.html)"] --> API
  API --> DB["SQLite (DATA_DIR/app.sqlite3) + .wav files"]
  API -->|Optional SARVAM_API_KEY| Sarvam["Sarvam Speech-to-Text"]
  Therapist["Therapist Dashboard"] --> API
```

## Tech Stack

- **Backend**: Python 3.11+, FastAPI, Uvicorn, SQLite, HTTPX
- **Frontend**: Next.js (static export to `frontend/out`), React 19 (`React.lazy` code-splitting), Motion, Lucide Icons, Web Audio `AudioWorklet`
- **Landing**: Vanilla HTML/CSS/JS (`frontend/public/studio.html`) with self-hosted Host Grotesk and Noto Sans fonts

## UI polish update

- Keeps the existing blue/teal colours and responsive phone/laptop layouts.
- Uses Host Grotesk with self-hosted Noto Sans for Devanagari, Bengali and Telugu.
- Stabilises the orb: smaller pointer tilt, continuous ring angle, no competing float/translation effects or moving primary button.
- Adds a subtle animated background. **Reduce motion** stops decorative movement, persists across screens, and resumes animation when disabled. System reduced-motion preferences are respected. Reading-drill timing is preserved.
- Shares an explicit interface catalogue across English, Hindi, Bengali, Marathi and Telugu. Language selection updates landing navigation, instructions, examples, forms, FAQs and practice/profile/caregiver/dashboard labels. Names, authored notes and original practice phrases are preserved.
- `scripts/i18n/interface.tsv` is the editable translation source; builds generate `frontend/src/interface.json` and the plain-HTML translation adapter. No translation API or online font request is required. Translations need native-speaker review before a patient pilot.

## Installing the landing-page fix

Stop the previous server with Ctrl+C. Extract this ZIP into a **new folder** and run the commands below from its `Our-solution` folder. The launcher prints the exact folder it serves. This avoids accidentally continuing to run an older extracted copy. If an old page remains open, use Cmd+Shift+R on Mac (Ctrl+Shift+R on Windows/Linux).

This release embeds the landing translation catalogue and versions the landing CSS/JS by their content. Mutable assets are served with `Cache-Control: no-store`. Language selection translates the landing page independently of the microphone and decoration code. The blurred scroll-text reveal and cursor-driven contour distortion have been removed; a slow whole-background animation remains.

## Quick Start

### Windows
Double-click **`start-windows.bat`**. It creates `.venv`, installs backend dependencies, builds or serves the prebuilt `frontend/out`, and opens the app on an available local port starting at **8130**.

### macOS / Linux
```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.txt
python run_local.py
```

### Docker (Port 8000)
```sh
docker compose up --build
```
Docker and `start.sh` serve on port **8000**; `run_local.py` auto-selects an available local port starting at **8130**.

### Rebuilding the Frontend
`frontend/out` is prebuilt in the repository. To rebuild after editing `frontend/src`:
```sh
cd frontend
npm ci
npm run build
```

## Demo Mode vs. Real Mode & Scoring Sources

- **Demo Mode (`DEMO_MODE=true`)**: `/api/demo` issues an isolated per-visitor `demo-<token>` profile (auto-cleaned after 24 hours). `/api/demo/therapist` only accesses `demo-*` profiles.
- **Real Mode (`DEMO_MODE=false`)**: Set `THERAPIST_PASSWORD`, use a fresh `DATA_DIR`, enable `COOKIE_SECURE=true` over HTTPS, and issue single-use patient invite codes from the therapist dashboard.
- **Scoring sources (`source`)**:
  1. `sarvam` — live transcription via `SARVAM_API_KEY` (uses `verbatim` mode for stuttering).
  2. `device` — fallback to browser speech recognition (`client_transcript`).
  3. `simulated` — demo-only fallback when no key or transcript is available; never returns 100% and is excluded from clinical charts and reports.

## Privacy, Limitations & Clinical Review

- See [docs/PRIVACY.md](docs/PRIVACY.md) for storage, retention (24h demo, 90d contact messages), hashed contact IPs, guardian consent (`apraxia` / under-18), `/api/my-data` deletion, and the at-rest encryption roadmap.
- **Clinical & native-speaker review**: Speech recognition can be less accurate for disordered speech. Scores are a practice aid, never a diagnosis. All phrase packs, scenarios, and Indian-language translations are drafts requiring evaluation by a qualified speech therapist and native speakers before clinical use.
- **Phone testing**: Microphone access on a separate mobile device requires **HTTPS**.

## Roadmap

- At-rest encryption for stored `.wav` recordings.
- Native-speaker clinical validation across all five languages.
- Automated Playwright + axe accessibility CI in the release pipeline.
