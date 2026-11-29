# Tex AI — Generate IEEE-Format Research Papers & LaTeX from a Topic

Autonomous LaTeX synthesis powered by Google Gemini. Generate comprehensive, IEEE-format research papers or convert plain text to professional LaTeX — all from your browser.

## Features

- **Generate Paper** — Full research paper generation in IEEEtran format (Title, Abstract, Lit Survey, Methodology, Results, Discussion, Conclusion, References) using parallel API calls across multiple sections
- **Text to LaTeX** — Convert any plain text into clean, well-structured LaTeX code
- **Multi-Key Support** — Add multiple Gemini API keys for parallel processing and higher throughput
- **Reference Upload** — Upload PDF or DOCX reference papers to ground the generation
- **Copy & Download** — One-click copy to clipboard or download as `.tex` file

## Run Locally

**Prerequisites:** Node.js

1. Install dependencies:
   `npm install`
2. Set your Gemini API key:
   `cp .env.example .env`
   Edit `.env` and add your `GEMINI_API_KEY`
3. Run the app:
   `npm run dev`
4. Open http://localhost:3000

## Deploy

Build for production:
`npm run build`

Deploy the `dist/` folder to any static host (Cloudflare Pages, Vercel, Netlify, etc.).
