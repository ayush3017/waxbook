# Waxbook

A hand-drawn spiral notebook & wax crayon color-mixing puzzle game for mobile (iOS & Android via Capacitor).

## Core Concept
Match taped crayon sketchbook goals by stamping and overlapping translucent wax crayons (Sky Blue, Berry Pink, Dandelion Yellow) on ruled spiral notebook paper. Overlap crayons to blend Crayon Green, Tangerine, Grape, and Charcoal; shield areas with masking tape & stencils; carve cutouts with the pink rubber eraser; and double-stamp across notebook fold mirrors — complete with a physical page-turn animation between puzzles.

## Features
- **30 Handcrafted Pages + Infinite Chapters** across 4 modes (**Pages**, **⚡ Rush**, **Daily**, **✎ Doodle**)
- **Realistic Page-Turn Flip Animation & Audio** when turning to the next puzzle
- **5 Crayon Box Palettes** + handwritten notebook UI
- **Tactile Haptics & Procedural Audio** (`@capacitor/haptics` + WebAudio synth)
- **Offline-Friendly AdMob** (`@capacitor-community/admob` — core pages & Doodle work offline; Hints, Daily, and Rush require internet unless Ad-Free)

## Stack & Commands
- **Frontend:** Vite + TypeScript + HTML5 Canvas
- **Dev server:** `npm install && npm run dev`
- **Build & Sync Native:** `npm run cap:sync`
- **Open Xcode / Android Studio:** `npm run cap:ios` / `npm run cap:android`
