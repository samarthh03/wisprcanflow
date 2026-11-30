# Privacy & Data Handling

Our solution is a speech-practice aid between therapy sessions. It does not diagnose medical conditions.

## What Is Stored and Where

- **Account & Profile Data (`DATA_DIR/app.sqlite3`)**: Name, login, salted PBKDF2-SHA256 password hash, practice language, condition pack, therapist-configured targets, consent flags, and (when applicable for minors or apraxia plans) parent/legal guardian name and consent.
- **Practice Sessions & Attempts (`DATA_DIR/app.sqlite3` + `DATA_DIR/*.wav`)**: Recorded WAV audio clips, timestamps, relative loudness/pace metrics, transcripts, and therapist review status.
- **Therapist Notes (`DATA_DIR/app.sqlite3` + `DATA_DIR/*.wav`)**: Text or voice notes sent by a patient's linked therapist.
- **Contact Form Messages (`DATA_DIR/app.sqlite3`)**: Name, email, topic, message, and a **salted SHA-256 hash** of the sender's IP address (raw IP addresses are not stored).
- **Third-Party Processing**: When `SARVAM_API_KEY` is configured on the server, attempt audio is sent to Sarvam for transcription. Otherwise, optional browser speech recognition (`client_transcript`) or demo-only simulation is used.

## Retention & Automatic Cleanup

- **Demo Profiles**: Each visitor to `/api/demo` receives an isolated `demo-<token>` profile. Demo profiles and their audio files are automatically deleted after **24 hours** on server startup.
- **Contact Form Messages**: Automatically deleted after **90 days** on server startup.
- **Patient Accounts**: Retained while active so linked therapists can review progress.

## Deletion Rights (`/api/my-data`)

Patients can delete all of their data at any time from **Profile → Delete my recordings and practice history** (`DELETE /api/my-data`). This immediately:
1. Deletes all attempt and note `.wav` files from disk.
2. Deletes all `attempts`, `notes`, and `sessions` rows for the patient.
3. Deletes all `auth` session tokens and clears the session cookie.
4. Deletes the patient's `patients` and `users` rows.

## Security & Encryption Roadmap

- **Current**: HttpOnly, SameSite=Strict cookies (`COOKIE_SECURE` defaults to `true` outside localhost), PBKDF2-SHA256 password hashing, per-IP rate limiting on login, `/score`, and contact forms, and strict therapist-to-patient ownership checks.
- **Roadmap**: Encrypting stored `.wav` recordings at rest (per-deployment or envelope encryption key) is planned for future clinical deployments.
