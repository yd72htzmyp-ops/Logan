# Instant — iPhone app

A small native wrapper around `../index.html`. The app bundles the page and its fonts, so it runs offline, full screen, with live camera preview and a **Save to phone** button that saves straight to Photos.

Edit `index.html` at the repo root as usual — the app picks up the change the next time you press Run.

## Put it on your iPhone

1. Install **Xcode** from the Mac App Store and open it once.
2. Clone this repo and open `ios/FilmCamera.xcodeproj`.
3. **Xcode → Settings → Accounts** → `+` → sign in with your Apple ID.
4. Click the blue **FilmCamera** project in the left sidebar → target **FilmCamera** → **Signing & Capabilities** → set **Team** to your name (Personal Team).
   - If Xcode says the bundle identifier isn't available, change it to anything unique, e.g. `com.yourname.filmcamera`.
5. Plug in your iPhone, unlock it, tap **Trust**. Pick your iPhone from the device menu at the top of Xcode.
6. On the phone: **Settings → Privacy & Security → Developer Mode → On** (it restarts).
7. Press **Run** (▶). The first time, the phone will block it: **Settings → General → VPN & Device Management** → your Apple ID → **Trust**. Then press Run again.

With a free Apple ID the app stops opening after 7 days — just plug in and press Run again. A paid Apple Developer account makes it last a year.

## How it works

- `FilmCamera/WebView.swift` serves the bundled files from a private `filmcam://app/` address, grants the page camera access (after the iOS camera prompt), and handles the page's `savePhoto` message by writing the JPEG to Photos.
- The page detects the app via `window.webkit.messageHandlers.savePhoto`; in a normal browser nothing changes.
