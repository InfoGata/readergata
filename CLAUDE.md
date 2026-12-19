# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Common Commands

### Development

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# CORS proxy the dev server falls back to (run alongside `npm run dev`)
npm run dev:proxy

# Build for production
npm run build

# Run tests
npm test

# Lint the codebase
npm run lint
```

Plugins take a different path depending on whether the InfoGata extension is
present: with it they fetch directly, without it they go through whatever proxy
the plugin falls back to. Load any page with `?noextension` to take the second
path in a browser that has the extension installed -- `hasExtension` comes from
`@infogata/extension-components` and reports the extension as absent for that
tab until `?noextension=0`. Removing the origin from the extension's own list is
the only other way, and it affects every app.

Ports are unique per app in `~/projects/webapps` and `strictPort` is on, so a
collision fails instead of drifting: dev 3004, preview 4004, electron renderer 5004.

The app's own requests to other sites (opening a book by url, the viewers'
downloads, the assistant's web tools) go through `corsFetch` in
`src/utils.ts`: directly first, then through the extension's
`networkRequest` if it's installed, then through the CORS proxy (`toProxyUrl`).
Extension 1.6.0+ streams the response, so that route reports progress and
honours `signal`; `src/lib/extension-request.ts` checks the version and only
then passes them, since an older extension fails any request whose options
carry a function. Before 1.6.0 it answered in one message: no progress, no
cancel, and nothing past chrome's 64 MiB message limit, which is why the
proxy still backs it. A PDF reached only through the extension is handed to react-pdf as
a whole Blob (`getPdfFile`), since pdf.js can't fetch through it. The proxy is
the Cloudflare worker in production, and
`http://localhost:36325/<host>/<path>` in development, which is
`npm run dev:proxy` (`scripts/dev-proxy.js`). With neither the extension nor
the proxy, opening a book by url from a site that sends no CORS headers
(Project Gutenberg, most of them) fails in a plain browser. Electron and the
native apps need neither. The dev proxy listens on 127.0.0.1 only, since it
fetches any url it's given.

### Electron Commands

```bash
# Run Electron app in development mode
npm run electron:dev

# Build Electron app
npm run electron:build

# Preview Electron app
npm run electron:start
```

Since Electron 42 the `electron` package no longer downloads its binary from a
postinstall script — that was dropped to keep an install from executing one.
A fresh `npm install` therefore leaves `node_modules/electron` with no `dist/`
and no `path.txt`, and the ~300MB binary is fetched on first run instead. That
first run is just slow, not broken, but somewhere offline or in CI it fails; run
`npx install-electron` to fetch it up front.

### iOS

```bash
# Build and run on a simulator/device (macOS only)
npm run ios
```

iOS needs Xcode, so it is built on the Mac mini (`ssh mac`; its node comes from
nvm, so use a login shell: `zsh -lc`). Its checkout is
`~/projects/webapps/readergata`. The project uses Swift Package Manager, not
CocoaPods: `cap sync` writes `ios/App/CapApp-SPM/Package.swift`, and the
resolved versions are pinned in `Package.resolved`. The iOS WebView's origin is
`capacitor://localhost`, which `vercel.json`'s `frame-ancestors` has to allow or
every plugin frame is refused. `viewport-fit=cover` lets the page run under the
status bar and home indicator, so anything fixed to an edge pads by
`env(safe-area-inset-*)`, which is 0 everywhere else.

## Project Architecture

ReaderGata is a plugin-based reading application for ebooks and PDFs, built with React, Redux, and TypeScript.

### Core Architecture Components

1. **Plugin System**
   - Uses `plugin-frame` library for sandboxed iframes
   - Plugins run in isolated environments on their own subdomains
   - Managed through the `PluginsProvider` and `PluginsContext`

   **Dev Plugin Auto-Reload**:
   - Plugins installed from `localhost` URLs are auto-polled every 3 seconds for changes
   - To develop a plugin locally: serve its folder (`npx serve . -p 8080 --cors`), install via URL (`http://localhost:8080/manifest.json`), then run the plugin build in watch mode
   - Changes are detected by comparing script content and auto-applied (logged to console as `[dev] Auto-updating plugin: ...`)

2. **Data Storage**
   - Uses Dexie.js (IndexedDB wrapper) for local storage
   - Redux for state management with redux-persist for persistence
   - Three main slices: document, settings, and UI

   **Boot**: `src/main.tsx` is only a bootstrap; the app root is `src/app.tsx`.
   The split exists for "Reset app data" in `AppErrorBoundary`: the reset runs
   on the next boot, and `deleteDatabase` blocks while any connection is open.
   redux-persist uses IndexedDB (`keyval-store`) and opens it as soon as
   `store/store.ts` is *imported*, and static imports all run before a
   top-level await — so the reset must finish before `app.tsx` is dynamically
   imported. Don't statically import the store or database into `main.tsx`, and
   keep `APP_DATABASES` in `src/lib/reset-app-data.ts` in step with any new
   database.

3. **Routing**
   - Uses Tanstack Router (formerly React Router)
   - Route tree generated in `routeTree.gen.ts`
   - `autoCodeSplitting` gives each route its own chunk; `tanstackRouter()` must
     stay before `react()` in `vite.config.ts`. **Don't export a route's
     component** — the splitter leaves an exported component in the shell, which
     is how pdfjs ended up loading on every page. Tests reach one through
     `Route.options.component`.

   **Plugin URL aliases**:
   - Plugin content lives at `/s/<alias>/feed`; `/plugins` is management only
     (plugin list, details, options). Old `/plugins/<id>/feed...` urls redirect.
   - An alias is a short readable name assigned *locally* at install from
     `manifest.alias`, falling back to the plugin name and deduped to `opds-2`
     on collision. It is renameable from the plugin details page. Plugin **ids
     stay the identity everywhere**; the alias only ever exists in the url.
   - `src/lib/plugin-route.ts` holds the one `params.parse`/`stringify` pair
     every plugin route shares, so route bodies and `<Link params={{pluginId}}>`
     keep passing ids. Never build an alias url by hand.
   - The redirect-only mirrors under `/plugins/<alias>/...` exist solely to
     forward urls that predate the move to `/s`. **New routes get no mirror** —
     a redirect that can never fire is dead code, and it would advertise a
     second canonical url. `/s/<alias>/publication/<apiId>` is the example.
   - The alias registry in `src/lib/plugin-alias.ts` is module-level state, read
     by the router outside React. `src/router.tsx` withholds `RouterProvider`
     until `pluginsLoaded` because TanStack parses a given url only once — an
     empty registry at first match mis-parses an alias deep link permanently.

4. **Viewers**
   - EBook Viewer: Uses foliate-js to render EPUB, MOBI, AZW3, FB2 and CBZ
   - PDF Viewer: Uses react-pdf to render PDFs

   There is no shared viewer abstraction — the two are independent components
   selected by `src/routes/viewer.tsx`, and redux *is* the interface between
   them and the rest of the app: both dispatch the same actions
   (`setCurrentLocation`, `setToc`, `setCurrentChapter`, `setSearchResults`, …)
   and read the same slices. Note `document.currentLocation` is a single
   untyped string that means an EPUB CFI for ebooks and a page number for PDFs.

   **foliate-js is vendored**, not an npm dependency: the package on npm is
   published by a third party rather than the author, and upstream has no
   release and warns the API may change. `src/vendor/foliate-js` is generated
   by `npm run vendor:foliate` from a commit pinned in
   `scripts/vendor-foliate.js` — never edit it by hand, and use
   `npm run vendor:foliate -- --check` to verify it still matches. The copy
   excludes foliate's experimental PDF adapter (and its ~10MB vendored pdfjs),
   so `view.js` carries a patch making the PDF branch throw; `paginator.js`
   carries a second one guarding `View.render()` against a resize that lands
   before the section's iframe has a document body. It is imported
   through the bare `foliate-js/...` specifier, aliased in both `vite.config.ts`
   and `electron.vite.config.ts`, with hand-written types in
   `src/foliate-js.d.ts` — a relative import would fail `tsc`, since `allowJs`
   is off.

5. **Internationalization**
   - Uses i18next for translations

6. **PWA and build identity**
   - `vite-plugin-pwa` (web build only) precaches every chunk plus
     `public/pdf.worker.mjs` — `.mjs` isn't in workbox's default patterns, and
     `maximumFileSizeToCacheInBytes` sits above the ~1.9MB worker because
     workbox drops an oversized file with only a warning. `navigateFallback`
     must be `/index.html` (the precache key), not `/`, or every offline deep
     link fails. The `.html` denylist keeps `pluginframe.html` and `ui.html`
     from being answered with the app shell.
   - The worker is registered by `src/hooks/useUpdateServiceWorker.tsx`
     (`virtual:pwa-register`; importing it is why the plugin injects no
     `registerSW` script). On native it registers nothing and instead removes
     any worker plus its `workbox-*` caches (`src/lib/service-worker.ts`),
     since a worker would keep serving the old bundle after an OTA update.
   - `package.json` is the only place the version lives. `build-info.ts` stamps
     it and `git describe` into both vite configs, `android/app/build.gradle`
     derives `versionCode` from it, the iOS target's "Version from package.json"
     build phase sets `CFBundleShortVersionString` and `CFBundleVersion` with
     the same formula, and the About page shows it.
   - Analytics is opt-in: `Analytics` initialises PostHog only when
     `VITE_PUBLIC_POSTHOG_KEY` is set and `settings.shareAnalytics` is true,
     with Do Not Track as a veto. `AnalyticsPrompt` asks once. Don't use
     PostHog's own opt-out or `respect_dnt`: both are ignored in cookieless
     "always" mode.

7. **OTA updates (native app)**
   - `@capawesome/capacitor-live-update`, self-hosted: no `appId` and
     `autoUpdateStrategy: "none"`, so nothing goes to Capawesome Cloud. `npm
     run ota:publish` (`scripts/ota-publish.ts`) builds, zips `dist`, and
     attaches the zip plus `ota.json` to GitHub release `v<version>`.
     `src/lib/ota-update.ts` reads `releases/latest/download/ota.json`.
     `server.androidScheme` must stay `https`: the origin is where every book
     and setting is stored.
   - **Opt-in** (`otaUpdates` in the persisted store, off by default): F-Droid
     requires it for updates that bypass its checks. While it is off the app
     never contacts GitHub for an update, and goes back to the binary's own
     bundle at the next start. So an OTA is not a way to reach every user; a
     fix for everyone needs a new binary.
   - The Android build has to stay free of Google Play Services, Play Core and
     the google-services Gradle plugin, which F-Droid rejects. Check the
     dependencies of any native plugin before adding or upgrading it. (Capgo's
     updater was replaced for this reason.)
   - A bundle is only installed on a binary with the same **native
     fingerprint** (`native-fingerprint.ts`): a hash of the Java/Swift, the
     gradle files, `capacitor.config.ts`, `ota-public-key.pem` and installed
     native plugin versions. The binary gets it through LiveUpdate's
     `defaultChannel` (`native-<hash>`, read with `getChannel()`), the bundle
     through `__NATIVE_FINGERPRINT__`. Changing any hashed file means the next
     release needs a new binary. Don't add `cap sync`-generated files to the
     hash: sync writes them after it reads the config, so the binary would get
     a stale fingerprint. `capacitor.config.ts` is transpiled to CommonJS by
     the Capacitor CLI, so no `import.meta` in it or anything it imports; paths
     come from `process.cwd()`.
   - `ready()` runs from `components/OtaUpdates.tsx` (inside `PersistGate` in
     `app.tsx`) after the first commit, whatever the setting says. A downloaded
     bundle that doesn't reach it within 10s is rolled back to the binary's own
     bundle and blocked (`autoBlockRolledBackBundles`), so it is never
     downloaded again. A downloaded bundle starts at the next app start;
     Capacitor itself goes back to the binary's bundle when the app's version
     changes.
   - One OTA per version: the app only installs versions newer than the one it
     is running.
   - **Signed**: `capacitor.config.ts` embeds `ota-public-key.pem` as the
     plugin's `publicKey`, and the plugin refuses any zip without a
     SHA256withRSA signature by the private key (`scripts/ota-crypto.ts`). The
     file has to be SPKI (`BEGIN PUBLIC KEY`), the only form the plugin parses.
     The private key is outside the repo (`scripts/ota-paths.ts`,
     `OTA_PRIVATE_KEY_PATH`). The signature doesn't cover the version label in
     `ota.json`, so a bundle's id is `<version>-<fingerprint>` and a running
     bundle whose id doesn't match its own `__APP_VERSION__` and the binary's
     fingerprint rejects itself and resets.

### Key Subsystems

1. **Plugin Communication**
   - Plugins communicate with the main app through a well-defined interface (PluginMethodInterface)
   - Supports methods like onGetPublication, onGetFeed, onSearch, etc.

2. **Authentication**
   - Supports plugin authentication via headers or domain-specific headers
   - Handles login redirections for plugins requiring authentication
   - A plugin's manifest `authentication` says how to tell a login is done.
     In a browser the extension opens the window and watches it; on Android
     and iOS the app does (`src/lib/native-login.ts`), in InfoGata's fork of
     `cordova-plugin-inappbrowser`, with the matching in
     `src/lib/login-tracker.ts`. Only the fork's Android side reports request
     headers, so iOS sees navigations alone and a login there needs a
     `completionUrl`; the Login button is hidden where a login couldn't
     finish (`canLogInNatively`). Cookies are never read: the in-app browser
     shares its cookie store with CapacitorHttp, so native plugin requests
     carry the session by themselves. Electron has no login.
   - The fork is a git dependency, so `native-fingerprint.ts` hashes its
     commit from the lockfile -- its package.json version never changes.
     Updating it means a store build.

3. **Document Management**
   - Tracks document metadata, bookmarks, and reading locations
   - Provides seamless reading experience with synchronized table of contents

4. **UI Components**
   - Uses a combination of custom components and Radix UI primitives styled with Tailwind
   - Responsive design with support for different viewing modes

5. **Network Handling**
   - Extension integration for network requests to bypass CORS restrictions

6. **Assistant chat** (`src/lib/chat/`, `ChatContext`, `ChatMenu`)
   - An LLM with tools finds a book and opens it: `search_plugins` /
     `get_publication` call plugins' `onSearch` / `onGetPublicationDetails`;
     `open_publication` / `open_url` navigate to `/viewer` exactly as
     `PublicationSourceButton` does. Plugin sources are opaque, so the model
     only sees short refs (`refs.ts`) that resolve to them.
   - Provider-agnostic through the Vercel AI SDK, with the user's own key
     (`settings.chat`): Anthropic, OpenAI, Gemini, or any OpenAI-compatible
     endpoint. The browser calls the provider directly; there is no backend.
   - Web search is the provider's own where it has one (`config.ts`
     `getChatCapabilities`). Otherwise the app-side `web_search` (Tavily/Brave
     key) and `fetch_page` tools stand in. Gemini only gets native search
     from 3.0, which is the first version that mixes it with function tools,
     and it is off by default there (`searchByDefault`): the free tier has no
     search quota for Gemini 3 and refuses any request that includes the tool.
     The switch is kept per provider (`chat.nativeSearch`).
   - `engine.ts` is the only module that imports `ai` / `@ai-sdk/*`, and
     `ChatContext` loads it with a dynamic import. Importing the SDK anywhere
     else statically puts ~900KB back into the app shell; `config.ts` and
     `refs.ts` exist so the UI can avoid it.
   - Providers get `window.CapacitorWebFetch` rather than the CapacitorHttp-
     patched `fetch`, which buffers whole responses and would kill streaming.

## Data Flow

1. Plugins provide content sources and feed data
2. User selects content which is then rendered in the appropriate viewer
3. Document state (location, bookmarks) is persisted between sessions
4. UI state manages current view settings and interactive elements

## Project Structure

- `src/components/`: UI components including viewers
- `src/hooks/`: React hooks for various functionalities
- `src/layouts/`: Layout components for different parts of the app
- `src/providers/`: Context providers for themes and plugins
- `src/routes/`: Route definitions and page components
- `src/store/`: Redux store configuration and reducers
- `src/types.ts` and `src/plugintypes.ts`: Core type definitions
- `src/database.ts`: Dexie database configuration

## Plugin Development Resources

- Plugin documentation: https://infogata.github.io/readergata-plugin-typings/plugins/plugin-manifest
- Plugin types: https://github.com/InfoGata/readergata-plugin-typings
- Default plugins provide good examples for plugin development