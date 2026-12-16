# AnswerPass

Forms for one shared iPad or phone: quizzes, check-ins and feedback, passed from person to person in kiosk mode.

- `web/index.html` – the whole AnswerPass app (HTML, CSS and JavaScript, no server).
- `html.js` – the same page packed as a JavaScript string. Rebuild with `npm run build:html`.
- `App.js` – the native shell (Expo / React Native) that shows the page.
- `codemagic.yaml` – the Codemagic workflow that builds the iOS app and uploads it to App Store Connect.

- `store/` – App Store screenshots (iPhone 6.9", iPad 13"), icon, listing text and privacy policy.

See `HUONG-DAN-CODEMAGIC.md` for the step-by-step guide (Vietnamese).
