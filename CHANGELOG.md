# Changelog

All notable landing-site and public desktop-release changes are documented here.

## [Unreleased]

### Changed

- **Site redesign.** Light pages with dark inset panels, medium-weight type and
  one accent: orange, for work in progress. Instrument Sans and JetBrains Mono
  are served from `assets/fonts`, so pages no longer call Google Fonts and the
  content security policy no longer allows it. The logo is unchanged.
- **Home page rewritten** around working product views: a rental request, a
  chat billed by the token, a job that is checked before it is paid, an
  earnings estimate and an FAQ.
- `js/scene.js` renders lit 3D scenes (WebGL2, no dependencies) as a live dot
  matrix that reacts to the pointer, clicks and scrolling. It shows a still
  frame for reduced motion and a plain dark panel where WebGL2 is missing.
- Payment copy follows the code: the balance is topped up with USDC on Solana,
  not by card.
- The marketplace no longer promises October 31 when the API is unavailable.

## [desktop 0.74.0] — Windows x64 desktop beta

### Deploy order

Publish the `desktop-v0.74.0` release on the public `anilyagiz/tdcc-landing`
repository, with `TDCC_0.74.0_x64-setup.exe` and its `.sha256`, before
deploying: the App page links to both. `tdcc-mesh` is private, so the site no
longer links to its releases or install script.

### Added

- **Marketplace screen** in the desktop app: link this machine to a GPU
  listing.
- **Midnight theme.**
- `app.html` downloads: the Windows x64 installer (per-user, no admin), which
  bundles the tdcc 0.74.0 runtime and CLI (`tdcc.exe`), with its SHA-256 and
  the SmartScreen note (not code-signed yet: More info, then Run anyway).
  Linux and macOS are shown as coming soon, without links.

### Fixed

- Opening an external link no longer freezes the desktop app.
- Idle plugin fix.
- Release statements on `app.html`, `index.html`, `facts.html`, and the llms
  files no longer point to private `tdcc-mesh` releases or claim public Linux
  x64 / ARM64 CLI builds.

## [0.74.0] — 2026-10-18

### Deploy order

Publish the `v0.74.0` GitHub release before deploying: the App page links to
its install script and checksums. Set `MARKET_SIGNING_KEY` before the first
host links a machine (hosts pin the key at link time), and apply migrations
0004–0008.

### Added

- **tdcc API rentals:** listings whose node offers it (`tdcc market
  api-rentals on`, tdcc 0.74.0+) can be rented with a tdcc owner ID; the
  renter gets a `tdcc client --join …` command and access closes by itself
  when the rented hours end. Grants are Ed25519-signed when
  `MARKET_SIGNING_KEY` is set (`npm run keygen`; public key at
  `/api/market/key`).
- **Card payments with escrow (Stripe Connect, optional):** host payout
  onboarding, card authorized on request, captured on accept, released on
  decline/expiry, refunds on cancellation, payouts 24 h after the end, and
  chargebacks or disputes holding the payout.
- **Messages** between host and renter on each request, **reviews** after a
  rental (host rating on listings, renter rating for hosts), **problem
  reports** settled by admins (`admin.html` disputes table).
- **Scheduled starts** with overlap-aware capacity; requests expire after six
  days without an answer; accepted rentals complete when their hours end.
- **Listing signals:** 7-day node uptime and "hardware checked" when tdcc's
  reported GPUs match the listing.
- **Server-side search and paging** for listings (`q`, `region`,
  `min_vram`, `max_vram`, `online`, `api`, `sort`, `limit`, `offset`).
- **Account security:** two-factor sign-in (TOTP + recovery codes), device
  list and sign-out, email change via confirmation link, activity log, data
  export, optional Cloudflare Turnstile on sign-up and reset.
- **Instant machines:** listings whose node runs machine rentals are marked
  "instant machine"; accepted SSH/Jupyter rentals get a signed container grant,
  and the renter sees the SSH command or Jupyter link once the node reports the
  container running. Jupyter links from tdcc 0.74+ use HTTPS and come with the
  certificate's SHA-256 fingerprint for the renter to check.
- **API usage:** tdcc 0.74+ nodes report each renter's tunneled connections,
  fair-use refusals, and active time; both sides see it on the rental.
- **Operations:** cron trigger for expiry, cleanup, and payouts; optional
  Sentry error reports; `npm run db:backup`.

### Fixed

- The sign-in dialog no longer moves the cursor to the email field 30 ms after
  opening when the person has already started typing elsewhere (fast typing
  could land the password in the email box).

### Changed

- Privacy policy and terms describe payments, messages, reviews, security
  logs, and the robot check.
- Content-Security-Policy allows the Turnstile script and frame.

## [0.73.0] — 2026-10-17

### Added

- **GPU marketplace backend** (`src/api.js`, Cloudflare Worker + D1): accounts,
  GPU listings, rental requests with host accept/decline, contact details
  revealed only after acceptance, and `tdcc market link` node heartbeats.
- `account.html` (rentals, requests, listings, settings), `confirm.html`
  (email confirmation and password reset links), and `admin.html`
  (moderation: reports, hide/restore listings, suspend accounts).
- Email (via Resend, optional): confirmation on sign-up, password reset, and
  notifications when a request is sent, accepted, declined, or cancelled.
  Confirmed email is required to list or rent once email is configured.
- Report a listing from the rental drawer.
- `app.html` downloads: the stable tdcc 0.73.0 CLI for Linux x64 with its
  install command; the Windows desktop beta now links to 0.73.0-rc.2.

### Deploy order

Deploy the site only after the `v0.73.0` GitHub release exists, because the
App page links to its install script and checksum.

## [0.73.0-rc.1] — 2026-08-26

### Added

- Added a **Downloads** section to `app.html` with Windows x64 MSI and NSIS links.
- Added release checksum links and a clear unsigned-preview warning.
- Added a public **Changelog** section covering the desktop beta, fixes, and known limitations.
- Added versioned release metadata and GitHub Release links to the App JSON-LD.

### Release assets

The Windows release assets are published at the [`v0.73.0-rc.1` GitHub Release](https://github.com/anilyagiz/tdcc-mesh/releases/tag/v0.73.0-rc.1):

- `tdcc-desktop-0.73.0-rc.1-x86_64-pc-windows-msvc.msi`
- `tdcc-desktop-0.73.0-rc.1-x86_64-pc-windows-msvc.msi.sha256`
- `tdcc-desktop-0.73.0-rc.1-x86_64-pc-windows-msvc-setup.exe`
- `tdcc-desktop-0.73.0-rc.1-x86_64-pc-windows-msvc-setup.exe.sha256`

Linux AppImage and `.deb` links remain disabled on the landing page until those artifacts pass the Linux smoke gate. The Tauri updater is not enabled for this release candidate.
