# Submission review and next steps

## Already implemented in solution 4
Five-language practice, personal phrases with sharing/therapist approval, scripted conversations, recording comparisons, caregiver sharing, modular React screens and AudioWorklet capture. Preserve these features; avoid adding competing versions.

## Responsive changes in this update
A shared responsive layer now loads after the legacy styles on both the landing page and React app. At phone widths it stacks patient cards, keeps the start action before the decorative orb, wraps practice controls, reduces week-calendar cell widths, makes phrase navigation touch-sized, stacks forms, and converts the dashboard to a vertical layout with scrollable patient choices/tabs. The preview workspace adapts its grids and scrolling. Laptop layouts retain their columns. Dialogs account for dynamic viewport height and narrow 320–380px layouts receive extra spacing rules. Start controls no longer move away from the pointer.

## What remains, in priority order
1. Verify a complete real-audio session with Sarvam: confirmation, retry, interrupted recording, therapist playback, and offline reconnection. Mock success is not evidence of live performance.
2. Test physical Android Chrome and iPhone Safari, plus a laptop: microphone permission, browser voices, portrait/landscape rotation, keyboard open, 200% zoom, and low bandwidth. This release's CSS changes do not constitute physical-device validation.
3. Complete condition-specific language packs. The code still falls back to generic locale phrases when dedicated packs are absent. Show availability explicitly and obtain native-speaker review.
4. Keep clinical claims narrow. Phrase match, pace and microphone amplitude are prototype measurements, not validated clinical outcome scores. Ask a therapist to review the exercises and feedback.
5. Improve submission evidence: a reliable three-minute demo, architecture slide, measured test results, explicit mock/live distinction, and a fallback recorded demo. Add the actual deployed URL to README.
6. Consolidate remaining legacy CSS overrides after viewport regression coverage. The React component split is already an improvement; preserve it.

## Verification
36 Python tests passed, including personal-phrase ownership/sharing/approval and the end-to-end workflow. Production build status is recorded in the delivery message. No live speech service, physical device or clinical validation was performed in this update. Responsive styling still needs browser/device visual acceptance before submission.

## Run on a laptop and phone
Run the existing local launcher on a laptop. A phone cannot access the laptop through its own localhost address. Deploy the backend and built frontend together behind HTTPS, then open that URL on both devices. A plain LAN HTTP address generally cannot use the phone microphone. Do not expose demo profiles containing real recordings.
