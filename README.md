# Language Learning App — MVP

This is a single-page, offline-capable language learning app (MVP) built with plain HTML, CSS and JavaScript. It supports English and Chinese (Simplified), flashcards, quizzes, IPA and Pinyin charts, and local statistics. All data and user state are stored in Local Storage.

Features
- English and Chinese vocabulary (50 sample words each).
- Flashcards with flip animation, shuffle, random, favorites and learned filters.
- Multiple-choice Quiz (4 options) with scoring.
- IPA chart (click to listen) and Pinyin chart (click to listen).
- Speech pronunciation using the browser's SpeechSynthesis API (en-US, zh-CN).
- Light/Dark theme, remembered in Local Storage.
- Local Storage for favorites, learned words, quiz stats, daily streak and recent activity.
- Mobile-first, responsive design; deployable to GitHub Pages.

Project structure
- index.html
- css/
  - style.css
  - responsive.css
  - animation.css
- js/
  - app.js
  - storage.js
  - speech.js
  - quiz.js
  - statistics.js
- data/
  - english.json
  - chinese.json
- icons/
  - svg icons used in the UI
- README.md

How to run locally (recommended)
1. Clone or download the repository files to a folder.
2. Use Live Server or any local static server. Example using VS Code Live Server:
   - Install the Live Server extension.
   - Open the project folder in VS Code.
   - Right-click `index.html` and choose "Open with Live Server".
3. The site must be served over HTTP (not via file://) so that fetch() can load JSON files and SpeechSynthesis works reliably.

How to deploy to GitHub Pages
1. Commit all files to a GitHub repository.
2. In the repository settings, enable GitHub Pages and set source to the main branch.
3. The site will be available at `https://<your-user>.github.io/<repo>/`.

Notes & tips
- If voices do not play immediately, refresh or wait a moment; some browsers load voices asynchronously.
- You can edit `data/english.json` and `data/chinese.json` to add or change vocabulary.
- Local Storage keys are namespaced as `llapp_v1_*` — if you want to reset data, clear site storage or use the browser devtools.

Enjoy learning — if you want spaced repetition, import/export, or a more advanced scheduler, I can add it next.