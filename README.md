# Flow Lyrics — phase 1

A standalone lyrics screen for your spare Android phone. It shows live, time-synced, album-coloured lyrics for
whatever your Spotify account is playing **on any other device**, and doubles as a remote (play/pause/next/prev,
seek, pick a device, volume).

Your normal Spotify use is untouched: this is a separate page you only open on the spare phone.

```
index.html          the whole app (no build step, no backend)
manifest.webmanifest, sw.js, icon-*.png     make it installable + work offline
```

## 1. One-time Spotify setup (5 minutes, on any computer)

1. Go to <https://developer.spotify.com/dashboard> → **Create app**. Tick **Web API**. Any name.
2. Under **Redirect URIs** add the address your phone will load the page from (see step 2 — it's shown on the app's
   first screen, copy it from there). Spotify only accepts:
   - `https://…` addresses, or
   - `http://127.0.0.1:PORT/` (a numeric loopback address with a port).
   `localhost` and plain `http://192.168.x.x` addresses are **rejected**.
3. Copy the app's **Client ID**. (No client secret is needed — the app uses PKCE.)
4. If login later says "user not registered", add your own Spotify email under the app's **User Management**.

## 2. Get the page onto the phone (pick one)

### A. HTTPS static hosting — recommended
Upload this folder to any free static host (GitHub Pages, Cloudflare Pages, Netlify Drop). You get an
`https://…` address. Benefits: works on Wi-Fi *and* mobile data, installable as an app, one URL for every future
screen. Nothing sensitive is on the host: the Client ID and tokens live only in the phone's browser storage.
Redirect URI to register = that URL, e.g. `https://yourname.github.io/flow-lyrics/`.

### B. Run it on the phone itself (Termux) — fully local
```
pkg install python
cd flow-lyrics            # the folder with index.html
python -m http.server 8080 --bind 127.0.0.1
```
Open `http://127.0.0.1:8080/` in Chrome on the phone. Redirect URI to register = `http://127.0.0.1:8080/`.
Works with no internet except Spotify + the lyrics server.

## 3. Make the phone a proper lyrics screen
1. Open the page in Chrome → ⋮ → **Install app** (or *Add to Home screen*). It launches fullscreen without the address bar.
2. Tap **Connect Spotify**, approve, done. You stay logged in (tokens refresh themselves).
3. Keep it alive: the app requests a screen wake-lock itself. For an always-on display also set
   *Developer options → Stay awake* (while charging), and keep the phone on a charger.
   **Battery care:** a phone that is plugged in 24/7 can swell its battery. Use a smart plug on a schedule, or an
   app/charger that limits charge to ~80%.
4. Optional: **Fully Kiosk Browser** pins the page, restarts it on boot, schedules brightness, and exposes a REST API
   you can use later for automation.

## 4. Using it
- Play anything on any device. Within ~4 s the phone shows the track, album colours and lyrics.
- Tap the screen to show/hide controls. With controls visible, **tap a lyric line to seek to it**.
- `−` / `+` next to the transport = lyrics timing in 50 ms steps. Bluetooth speakers usually need about **+150…+300 ms**.
- Header buttons: device picker (transfer playback, volume) and settings.
- Controls need Spotify **Premium** (you have it). Lyrics themselves don't.

## 5. How it stays fast and cheap

**Timing.** The phone polls Spotify every ~4 s, but lyrics are driven by a local clock (`progress_ms` + elapsed time,
corrected for the request's round-trip). Small jitter is blended in rather than snapped, and anything over ~1.2 s
(a seek, skip, pause) re-syncs instantly. The renderer is event-driven: it wakes only when a line changes and lets the
browser's compositor do the gliding, so it is light on old phones.

**Lyrics lookups (LRCLIB).** The free server allows a burst of ~20 requests, then ~1.7/s, then answers HTTP 429 with
`Retry-After: 1` (measured while building this). So every request goes through one gate:
the song you're listening to waits ≥ 300 ms after the previous request, background work waits ≥ 1.2 s and always yields
to you, and a 429 is retried automatically. A cached song costs **zero** requests, forever; "not found" is cached for
3 days.

**Prefetch — what if there's no queue, or I change my mind?**
| Situation | What happens |
|---|---|
| Normal listening | After the song has played 3 s: look at your queue once, fetch **1** song ahead. Past 50 %: look again, fetch up to **4** ahead. |
| No queue / empty queue | Nothing is guessed. Only the current song is fetched, on demand. |
| You skip around (2 quick skips) | Prefetch **stops** until a song gets past halfway. Only the current song is fetched. |
| Queue/playlist changes | The wanted list is replaced, not appended — anything no longer queued is simply never fetched. At most one in-flight lookup is "wasted", and even that lands in the cache for later. |
| Safety rails | ≤ 40 background lookups per hour; paused while the current song is loading; stops on rate limits or being offline. |

The worst case is ~2 wasted requests after a sudden change. Settings → Cache shows prefetched vs. actually-played counts.

## 6. Languages and coverage
Lookup chain: exact match (title+artist+album+duration) → search with a cleaned title (`- From "Film"`, `(feat. …)`,
`- Remastered` stripped) → looser searches (current song only). In my spot-check of 12 popular Hindi, Tamil, Telugu,
Punjabi and English songs: 10 synced, 1 unsynced, 1 missing. Real coverage of newer or niche regional songs will be lower.

| Case | Behaviour |
|---|---|
| Synced lyrics found | Flow mode, word-by-word fill |
| Only plain lyrics | Auto-scrolls at an estimated pace (badge: "Unsynced · approximate") |
| Instrumental | Shown as such |
| Not found | **Paste lyrics** (LRC with timestamps or plain text) — saved permanently on the phone |
| Script you can't read | Settings → Hindi & regional scripts → **Roman** or **Both**. Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam → Latin (approximate "Hinglish"-style, rule-based, no network). |

## 7. Performance modes
Auto-detected (Settings → Performance mode to force one):
- **Lite** — no animated background, blur, mask or word-fill; opacity-only. For slow phones / future cheap screens.
- **Standard** — animated gradient blobs, word-fill.
- **Rich** — adds glow on the active line.
A one-off frame-rate check can downgrade you automatically; that expires after 3 days so one bad moment never sticks.

## 8. Away from home (plan, not built yet)
Because the app only talks to Spotify and LRCLIB, **option A (HTTPS hosting) already works on any network** —
including mobile data or a different Wi-Fi. What changes away from home:
1. Phase 2 "brain" (Termux/Node on the phone, or a Pi): adds extra lyric sources the browser can't reach directly
   (no CORS) — plug it in at Settings → *Extra lyrics source* (`GET /lyrics?title=&artist=&album=&duration=` →
   `{synced?, plain?, source?}`; the hook already exists).
2. To reach the brain from outside: **Tailscale** (private, free for personal use) or a Cloudflare Tunnel.
3. Display boards then subscribe to the brain's WebSocket instead of each polling Spotify.

## 9. Troubleshooting
| Symptom | Fix |
|---|---|
| `INVALID_CLIENT: Invalid redirect URI` | The redirect URI in the dashboard must match the page address exactly (trailing `/` included). Not `localhost`; use `127.0.0.1` or https. |
| Login loops / "not registered" | Add your Spotify email in the dashboard → User Management. |
| "No active device" on a control | Start playback once on any Spotify device (or use the device picker). |
| Lyrics a bit early/late | Use the `−`/`+` buttons; it's remembered per phone. |
| Wrong or missing lyrics for one song | Settings → *Forget "not found"*, or **Paste lyrics**. |
| Stutters on an old phone | Settings → Performance mode → Lite. |

Privacy: no analytics, no server of mine. The only outside requests are Spotify (login, playback state, controls,
album art) and LRCLIB (song title, artist, album and duration, to find lyrics).
