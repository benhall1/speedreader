# RSVP Speed Reader

A minimal speed reading app using Rapid Serial Visual Presentation (RSVP). Upload a PDF or paste text, then read word-by-word at your chosen speed with the optimal viewing position (OVP) highlighted.

## Features

- **PDF & Text Support** - Upload PDFs or paste plain text
- **OVP Highlighting** - Each word's optimal viewing position is highlighted in orange
- **Adjustable Speed** - 50-1000 WPM with slider or keyboard
- **Keyboard Controls** - Space (play/pause), arrows (navigate/speed), Esc (back)
- **Progress Tracking** - See your position and percentage complete

## Getting Started

```bash
npm install
npm run dev
```

## Deploy to Vercel

1. Push to GitHub
2. Import in Vercel
3. Deploy (zero config needed)

Or use the Vercel CLI:

```bash
npm i -g vercel
vercel
```

## Keyboard Shortcuts (Reader Mode)

| Key | Action |
|-----|--------|
| `Space` | Play / Pause |
| `←` `→` | Previous / Next word |
| `↑` `↓` | Increase / Decrease speed |
| `Esc` | Back to input |

## Tech Stack

- React + Vite
- PDF.js for PDF parsing
- Pure CSS (no frameworks)
