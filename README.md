# Sightline V3 — consolidated playable source

**Start here.** [GitHub main](https://github.com/Nschess/SightlineV3/tree/main) is the accepted source. [Production roadmap](docs/PRODUCTION-ROADMAP.md) records scope, recovery refs, tests and pending gates. The consolidation milestone is `sightline/production-stage10`. Older package and resume notes are historical.

This build combines Adventure and the existing modes, Uptown, managed LAN lobbies, HUD51, the active ten-operator roster, Hollowed animations, Falcon’s articulated first-person presentation, Contour Relay, Tileworks Courtyard, Meridian and the Stage 10 lighting work. Chalk remains an offline art study. Device and release approval are separate.

## Project layout

- `AndroidProject/app/src/main/assets/www/`: Offline game and Android WebView assets.
- `AndroidProject/app/src/main/assets/phone-host/`: PC/LAN host, client and shared assets. These trees have intentional differences; do not blindly overwrite either.
- `AndroidProject/`: Android Studio project, Gradle wrapper, native WebView host and diagnostic build type.
- `SIGHTLINE.bat`, `START-HOST.bat` and `tools/`: Windows development launchers, servers and verification tools.
- `tests/`: focused source and simulation checks; `AGENTS.md` records the release and evidence rules.

## Run on Windows

Use Node.js 24 (tested with 24.20.0). From a clean checkout on `main`, run `PLAY-SIGHTLINE.bat`. It opens the game and manages local LAN rooms. Keep its window open during play. See [lobby instructions](docs/ONE-TAP-LAN-DISCOVERY.md).

For Offline only, run `SIGHTLINE.bat offline`, then `SIGHTLINE.bat open-offline` in another CMD window. Both launch paths use loopback port 8090, so choose one. For the standalone development host use `SIGHTLINE.bat host`, then `SIGHTLINE.bat open` on port 8080. Use trusted private networks only. Stop the server with Ctrl+C.

If starting fresh, run these commands in Windows CMD in a directory without an existing SightlineV3 folder.

```bat
git clone --branch main https://github.com/Nschess/SightlineV3.git
cd SightlineV3
PLAY-SIGHTLINE.bat
```

## Build Android debug

Open `AndroidProject` in Android Studio with JDK 17, SDK platform 36, build tools 35.0.0 and network access to the pinned Gradle 8.13 and AGP 8.13.2 dependencies. From `AndroidProject`, run `gradlew.bat :app:assembleDebug` for the normal debug build, or `gradlew.bat :app:assembleDiagnostic` for the side-by-side `com.sightline.v3.diagnostic` build. The diagnostic app has separate private storage and a different launcher label. Debug signing is not a production signing identity; an existing installation can only be updated by a build signed with its matching certificate.

The optional Android phone-host native runtime requires separately provisioned, verified Node native dependencies; see `AndroidProject/PHONE-HOST-RUNTIME-SETUP.md`. Do not add signing keys or SDK locations to the repository.

## Integrity and development

Run `powershell -NoProfile -File tools/package-candidate.ps1 -VerifyOnly` on Windows to verify this snapshot's full inventory. After intentional source changes, refresh the inventory with `tools/update-package-content-manifest.ps1` before private debug packaging. Production release remains blocked until the separate mandatory acceptance gate passes. Follow the integration rules in [AGENTS.md](AGENTS.md). Historical reports in this tree are context, not evidence that this snapshot passed device or release acceptance. Historical owner-specific paths have been redacted; older machine-specific browser tests may need explicit environment configuration.
