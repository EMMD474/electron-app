# How React Gets Turned Into an Electron Desktop App

There are two separate processes involved — Electron's **main process** and the **renderer process** (your React app). Here's how they connect:

---

## 1. Vite builds two things, not one

When you run `pnpm dev`, `vite-plugin-electron` intercepts the normal Vite startup and does two builds in parallel:

- **Renderer** → compiles `src/App.tsx` into a standard web bundle, served at `http://localhost:5173` (same as any React app)
- **Main process** → compiles `electron/main.ts` into `dist-electron/main.js` using esbuild (CommonJS, not a web bundle)

After both are built, the plugin runs `electron .` automatically, which boots Electron itself.

---

## 2. `package.json "main"` is the entry point

```json
"main": "dist-electron/main.js"
```

When `electron .` runs, it looks at this field to find what JavaScript to execute first. That's your `electron/main.ts` — the **main process**.

---

## 3. The main process creates a browser window

```ts
// electron/main.ts
win = new BrowserWindow({ width: 1100, height: 700, ... })
win.loadURL(VITE_DEV_SERVER_URL)  // in dev: http://localhost:5173
```

The main process is just Node.js — it has access to the filesystem, OS, and the full Electron API. Its only job here is to create a native OS window (`BrowserWindow`) and point it at a URL.

In dev that URL is the Vite dev server. In a production build it would be `win.loadFile('dist/index.html')` — a local file instead.

---

## 4. The window IS a browser

`BrowserWindow` is literally a Chromium browser window. When it loads `http://localhost:5173`, it runs your React app exactly like a browser would — the same HTML, JS, and CSS.

So React has **no idea** it's inside Electron. It's just a webpage.

---

## 5. The preload script is the bridge

```ts
// electron/preload.ts
contextBridge.exposeInMainWorld('versions', {
  node: () => process.versions.node,
  electron: () => process.versions.electron,
})
```

The renderer (React) runs in a sandboxed browser context with no Node.js access. The **preload script** runs in between — it has access to Node/Electron APIs and can selectively expose things to the renderer via `contextBridge`. This is how you'd expose things like file system access or IPC calls to your React code safely.

---

## The full picture

```
pnpm dev
  │
  ├── Vite dev server  ──────────────────────► http://localhost:5173
  │     (builds React/TS normally)                  (renderer)
  │
  ├── esbuild  ──────► dist-electron/main.js
  │     (builds main process)
  │
  └── electron .
        │
        └── BrowserWindow.loadURL("http://localhost:5173")
              │
              └── Runs your React app inside a Chromium window
```

The "magic" is simply that Electron ships its own Chromium engine — so instead of running in the user's browser, your React app runs in a browser that's bundled into your app, wrapped in a native OS window with a Node.js process managing it.

---

# Turning Any React or Next.js App Into a Desktop App

The core idea is always the same: get your web app running on a local URL, then point an Electron `BrowserWindow` at it. The steps differ slightly depending on your stack.

---

## React (Vite or CRA)

This is the simplest case — exactly what this project does.

**1. Install dependencies**
```bash
pnpm add -D electron vite-plugin-electron
```

**2. Add `"main"` to `package.json`**
```json
"main": "dist-electron/main.js"
```

**3. Create `electron/main.ts`**
```ts
import { app, BrowserWindow } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1100,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
    },
  })

  VITE_DEV_SERVER_URL
    ? win.loadURL(VITE_DEV_SERVER_URL)
    : win.loadFile(path.join(__dirname, '../dist/index.html'))
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
```

**4. Update `vite.config.ts`**
```ts
import electron from 'vite-plugin-electron/simple'

export default defineConfig({
  plugins: [
    react(),
    electron({
      main: { entry: 'electron/main.ts' },
      preload: { input: 'electron/preload.ts' },
    }),
  ],
})
```

**5. Run it**
```bash
pnpm dev       # dev mode — Vite + Electron together
pnpm build     # production build
```

---

## Next.js

Next.js is trickier because it has a server (`next start`) and features like SSR and API routes that don't work in a static file context. You have two options:

### Option A — Static export (simplest, most compatible)

If your app doesn't rely on SSR or API routes, export it as static HTML and load it as a file.

**1. Add to `next.config.js`**
```js
const nextConfig = {
  output: 'export',   // produces an `out/` folder of static files
}
```

**2. Install Electron**
```bash
npm install --save-dev electron
```

**3. Create `electron/main.js`**
```js
const { app, BrowserWindow } = require('electron')
const path = require('path')

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1200, height: 800 })

  // In dev, point at the Next.js dev server
  if (process.env.NODE_ENV === 'development') {
    win.loadURL('http://localhost:3000')
  } else {
    // In prod, load the exported static files
    win.loadFile(path.join(__dirname, '../out/index.html'))
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
```

**4. Add scripts to `package.json`**
```json
"scripts": {
  "dev:next": "next dev",
  "dev:electron": "electron .",
  "build": "next build && electron-builder"
}
```

Run `dev:next` and `dev:electron` in two separate terminals during development.

**Limitations of static export:** no `getServerSideProps`, no Next.js API routes (`/api/*`), no Image Optimization. Anything that needs a running server won't work.

### Option B — Embed the Next.js server (full features)

If you need SSR or API routes, run the Next.js server as a child process inside Electron and load it via `localhost`.

**`electron/main.js`**
```js
const { app, BrowserWindow } = require('electron')
const { spawn } = require('child_process')
const path = require('path')

let nextProcess

function startNextServer() {
  return new Promise((resolve) => {
    nextProcess = spawn('node', [path.join(__dirname, '../node_modules/.bin/next'), 'start'], {
      env: { ...process.env, PORT: '3000' },
    })
    nextProcess.stdout.on('data', (data) => {
      if (data.toString().includes('ready')) resolve()
    })
  })
}

app.whenReady().then(async () => {
  await startNextServer()

  const win = new BrowserWindow({ width: 1200, height: 800 })
  win.loadURL('http://localhost:3000')
})

app.on('before-quit', () => {
  nextProcess?.kill()
})
```

You'd need to run `next build` before launching, and ship the `.next` folder with the app.

**Tradeoffs:** more complex packaging, slower startup (server has to boot), but full Next.js feature support.

---

## General rules that apply to both

| Thing to watch out for | Why |
|---|---|
| `output: 'export'` for Next.js static | Electron loads files, not a server |
| Absolute URLs (`/api/...`) in fetch calls | Won't resolve in a file context — use relative or dynamic base URLs |
| `target: 'electron-renderer'` in bundler config | Unlocks Node.js APIs in the renderer if you need them |
| `nodeIntegration: false` + `contextBridge` | The secure way to expose Node/Electron APIs to your React code |
| `electron-builder` for packaging | Produces `.exe`, `.dmg`, `.AppImage` etc. for distribution |

---

## Recommended tool per stack

| Stack | Recommended setup |
|---|---|
| Vite + React | `vite-plugin-electron` (what this project uses) |
| Next.js static | `next export` + plain `electron` |
| Next.js full | `electron` + child process running `next start` |
| Any framework | `electron-vite` (opinionated all-in-one alternative) |
