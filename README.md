# Chroma Press

A tactile risograph overprint and color-mixing puzzle game for mobile (iOS & Android via Capacitor).

## Core Concept
Match bold, minimalist geometric poster targets using limited stamps of translucent risograph inks (Cyan, Magenta, Yellow, Fluorescent Coral). Rotate, align, mask, and press stamps onto textured cotton paper so overlapping colors multiply into exact target palettes.

## Planned Haptic Map
| Event | Haptic Cue | Audio Pairing |
|---|---|---|
| Rotating a stamp block | Crisp selection tick per 15°/45° detent | Wooden block click |
| Rolling ink onto stamp | Soft rhythmic low rumble | Rubber brayer roll |
| Pressing stamp onto paper | Weighted heavy hydraulic *thump* | Deep matte stamp thud |
| Lifting stencil / mask | Quick light crisp release | Dry paper peel rustle |
| Poster match complete | Success notification | Warm analog synth chord |

## Stack & Commands
- **Frontend:** Vite + TypeScript + HTML5 Canvas (`multiply` overprint blending + paper grain)
- **Mobile Wrapper:** Capacitor (`@capacitor/haptics`, `@capacitor-community/admob`)
- **Dev server:** `npm install && npm run dev`
- **Native mobile setup (when ready):**
  - `npm install @capacitor/android && npx cap add android`
  - `npm install @capacitor/ios && npx cap add ios`
  - `npm run cap:sync`
