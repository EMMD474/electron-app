# Electron Notes App

A minimal desktop notes app built with Electron, React, TypeScript, and Vite. Created as a sandbox for testing Electron + React integration.

## Stack

- **Electron** — native desktop window and OS integration
- **React 19** — UI
- **TypeScript** — type safety across renderer and main process
- **Vite** + **vite-plugin-electron** — dev server and bundler for both the renderer and main process

## Features

- Create, edit, and delete notes
- Notes persist between sessions via `localStorage`
- Auto-saves as you type
- Light and dark mode (follows system preference)

## Project structure

```
electron/
  main.ts        # Electron main process — creates the BrowserWindow
  preload.ts     # Context bridge between main and renderer
src/
  App.tsx        # Notes app UI
  App.css        # Component styles
  index.css      # Global styles and CSS variables
```

## Getting started

```bash
pnpm install
pnpm dev         # starts Vite dev server + Electron window
```

## How it works

See [HOW_IT_WORKS.md](./HOW_IT_WORKS.md) for a full explanation of how the React app is turned into a desktop app, and how to apply the same pattern to any React or Next.js project.
