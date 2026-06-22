# Pokopia Community Builder

A local React/Vite app for planning Pokemon homes in Pokemon Pokopia. It loads the Pokemon data from CSV, lets you create homes inside areas, assign Pokemon to those homes, and track compatibility details while planning a community.

## Features

- Create homes in the five Pokopia areas.
- Assign Pokemon from the unassigned pool by clicking, tapping empty slots, or dragging cards.
- Choose home sizes of 1, 2, or 4 Pokemon.
- Use the first Pokemon in a home as the anchor for habitat and favorite matching.
- Filter available Pokemon by habitat, favorite, specialty, or name search.
- Highlight shared favorites and warn when a resident does not match the anchor habitat.
- Mark assigned Pokemon as `Awesome`; when every assigned Pokemon in a home is awesome, the home gets a gold highlight.
- Display Pokemon type chips and type-based card colors, including two-color gradients for dual-type Pokemon.
- Print the current community plan.
- Run as a web app or sync/build the Capacitor Android app.

## Data

Pokemon are loaded from:

- `data/Pokopia_cleaned.csv`
- `src/typeData.ts`

Your current plan is saved in browser or WebView local storage under `pokopia-community-builder:v1`. It is not written to a project file and should not be included in commits unless you manually export it somewhere.

## Run Locally

Install dependencies:

```sh
npm install
```

Start the development server:

```sh
npm run dev
```

Then open:

```text
http://127.0.0.1:5173/
```

On Windows, you can also run:

```text
Start Pokopia Community Builder.bat
```

## Build And Check

Type-check without producing a production bundle:

```sh
npm run lint
```

Build the web app:

```sh
npm run build
```

## Android

This project uses Capacitor for Android.

Sync the latest web build into the Android project:

```sh
npm run android:sync
```

Open the Android project after syncing:

```sh
npm run android:open
```

Build a debug APK:

```sh
npm run android:build
```

After web UI changes, run `npm run android:sync` before rebuilding or reinstalling the Android app so the native project includes the latest assets.

## Project Structure

- `src/App.tsx` - main app UI and assignment logic.
- `src/data.ts` - CSV parsing, saved assignment loading, and compatibility helpers.
- `src/typeData.ts` - Pokemon type mapping used for chips and card gradients.
- `src/styles.css` - app layout, card styling, mobile workflow, and awesome home styling.
- `data/` - source CSV data.
- `android/` - Capacitor Android project.
