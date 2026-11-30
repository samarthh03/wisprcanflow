# Landing-page follow-up

- Reproduced the Marathi selection in the browser: heading, navigation, buttons, description and lower-page statement all switched to Marathi. Also checked switching to Telugu and back to English.
- Removed per-path contour transforms, pointer-driven orb tilt, magnetic language buttons and text-hiding effects. Background motion uses one CSS group transform.
- Embedded translations into the delivered landing HTML, added content-versioned asset URLs, and disabled stale caching for mutable assets.
- Added regression checks for bundled translations, matching asset versions, and cache headers.
- Backend suite: 38 tests passed. Production build passed. Physical-device microphone testing remains outside this UI fix.

# UI polish verification

- Next.js production build passed; static landing and preview assets regenerated.
- Existing backend suite: 36 tests passed.
- Browser checked language switching in English, Hindi, Bengali, Marathi and Telugu, including returning to English.
- Browser checked translated Bengali patient/profile screens and the Hindi therapist workspace preview.
- Browser checked the motion toggle's visible state, persisted preference, and background animation stopping and resuming.
- Verified the computed font stack uses Host Grotesk with Noto Sans fallbacks. Font files and licenses are included locally.
- Preserved the responsive CSS from the previous version. Physical phone, microphone hardware and live Sarvam scoring were not retested in this UI pass.

## Editing translations

Edit `scripts/i18n/interface.tsv`: English source, Hindi, Bengali, Marathi, Telugu (tab-separated). Run `npm run build` in `frontend` to regenerate the catalogue and both interfaces. React translates at render time. The standalone landing page translates only its own DOM; it does not mutate the React application.

Language names, user names, authored notes and practice targets are kept in their original form. Roman reading aids remain transliterated intentionally. Native-speaker review is still needed before patient deployment.

## Motion behaviour

“Calm motion” is now **Reduce motion** / **Motion reduced**. It pauses decorative animation, keeps primary buttons stationary, and preserves speech/drill timing. OS reduced-motion preferences take precedence. Turning off the app preference resumes the decorative waveform loops.
