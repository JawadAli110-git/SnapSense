# SnapSense

**SnapSense** is an AI-powered visual dictionary and interactive reading companion. Highlight any word or phrase while reading to instantly view a context-aware definition, part of speech, synonyms, and a matching contextual image in a floating tooltip.

It includes both an interactive web reader and a downloadable **Chrome Extension (Manifest V3)** so you can use SnapSense across everyday websites.

---

## Features

- **Instant Highlight Definitions**: Select any word or phrase to reveal a floating **Copy / Meaning** action bar, followed by a visual card with its definition, part of speech, synonyms, and a contextual image.
- **Interactive Reading Playground**: Search any topic in the web app to generate multi-paragraph articles on demand and test highlighting directly in the reader.
- **Chrome Extension (Manifest V3)**: Use SnapSense on external websites (news, Wikipedia, blogs, documentation) with automatic conflict detection so it does not double-trigger inside the native web app.
- **In-App Extension Packager**: Download the ready-to-load Chrome extension as a `.zip` directly from the **Get Chrome Extension** modal in the web interface.
- **Extension Popup Settings**: Toggle SnapSense on or off and configure a custom backend API endpoint from the extension popup.
- **Resilient Tiered Fallbacks**:
  - **Text & Definitions**: Gemini (`gemini-3.1-flash-lite`) with automatic retries, falling back to the Free Dictionary API and local contextual definitions if unavailable.
  - **Images**: Wikimedia Commons search, DuckDuckGo image search, and Loremflickr fallback.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Motion, Lucide React, JSZip
- **Backend**: Express, Node.js, `@google/genai` (Google Gemini API)
- **Browser Extension**: Chrome Manifest V3 (`content.js`, `background.js`, `popup.html`, `popup.js`, `styles.css`)

---

## Project Structure

```text
├── public/
│   └── extension/          # Chrome Extension (Manifest V3) source files
│       ├── manifest.json
│       ├── background.js   # Service worker with backend + dictionary fallback
│       ├── content.js      # Floating tooltip & selection handler
│       ├── popup.html      # Extension settings UI
│       ├── popup.js
│       └── styles.css
├── src/
│   ├── App.tsx             # Interactive web reader, tooltip UI, and extension modal
│   └── main.tsx            # React entry point
├── server.ts               # Express + Vite server and API routes
├── index.html
├── metadata.json
├── package.json
└── .env.example
```

---

## Getting Started

### Prerequisites

- Node.js (v18+ recommended)
- A Google Gemini API key

### Installation

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and set your Gemini API key:
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   APP_URL="http://localhost:3000"
   ```

3. **Run in development mode**
   ```bash
   npm run dev
   ```
   The app and API server will start on `http://localhost:3000`.

4. **Build and run for production**
   ```bash
   npm run build
   npm start
   ```

---

## Installing the Chrome Extension

1. Open the SnapSense web app and click **Get Chrome Extension** -> **Download Extension (.zip)**, then extract the archive (or use the `public/extension` folder directly).
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the extracted `snapsense-extension` folder (or `public/extension`).
5. Highlight any word or short phrase on any website and click **Meaning** in the floating tooltip.

---

## API Endpoints

- `POST /api/generate-image` — Accepts `{ prompt, context }` and returns `{ imageUrl, explanation, synonyms, partOfSpeech }`.
- `POST /api/generate-content` — Accepts `{ query }` and returns `{ title, paragraphs }` for the interactive web reader.
