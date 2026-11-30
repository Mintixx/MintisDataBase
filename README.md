# Mintis

Mintis is a standalone Minecraft launcher with isolated instances, Fabric / Quilt / Forge / NeoForge support, a Modrinth
library, multi-account Microsoft sign-in, and a companion in-game client mod. It started from the EML Template and no
longer needs any backend server.

> **Read [STATUS.md](STATUS.md) first** – it states exactly what is implemented, what was verified, and what was not.

## Projects

| Folder | What | Stack |
|---|---|---|
| `/` | Desktop launcher | Electron, TypeScript, Preact, Vite |
| `mintis-client/` | In-game Fabric mod (ClickGUI, HUD editor) | Java 21, Fabric Loom, Minecraft 1.21.4 |

They are separate projects. They talk through one read-only file: the launcher writes
`<instance>/config/mintis/launcher.json` before each launch and the mod reads it (accent colour, instance name).

## Develop

```bash
npm install
npm run dev          # launcher with hot reload
npm run typecheck    # tsc -b (renderer + main process)
npm test             # 100 unit tests (vitest)
npm run build        # production bundles in dist/ and dist-electron/
npm run release:win  # or release:mac / release:lin  (electron-builder)
```

### In-game mod

```bash
cd mintis-client
./scripts/run-core-tests.sh   # 27 tests of the Minecraft-independent core (needs only a JDK 21 + gson.jar)
gradle wrapper --gradle-version 8.12   # once
./gradlew build                        # needs network access to Fabric's Maven
cd .. && npm run build:client          # copies the jar to client-dist/ so Mintis can install it into instances
```

Check `mintis-client/gradle.properties` against https://fabricmc.net/develop before building – the version numbers
were written without network access.

## Before you publish

1. **Updates:** set `build.publish.owner` / `repo` in `package.json` to your GitHub repo (the auto-updater uses GitHub Releases).
2. **Microsoft sign-in:** the default client ID comes from eml-lib. For a public release register your own Azure app
   (public client, `https://login.live.com/oauth20_desktop.srf` redirect) and enter its ID under Settings → Advanced.
3. **Code signing:** sign the Windows/macOS builds or users will see security warnings.
4. **Name:** "Mintis" – run a trademark search .

## Data & uninstall safety

Everything the launcher installs lives under `<data folder>/.mintis` (`mintis` on macOS): shared `libraries/`,
`assets/`, `runtime/`, and one folder per instance. The installer is configured with `deleteAppDataOnUninstall: false`
and the data folder is outside the app's install directory, so **uninstalling never removes instances or worlds**.
Deleting an instance moves its folder to the system trash.

## Security

- Microsoft tokens are encrypted with the OS keychain (`safeStorage`) and never leave the main process – the UI only
  receives names and ids. If no real keychain is available (e.g. Linux without libsecret) accounts are kept in memory
  and nothing is written to disk.
- The renderer is sandboxed (`contextIsolation`, no Node, strict CSP, whitelisted IPC channels only).
- Downloads are streamed to `.part` files, SHA-verified, then atomically renamed; `.mrpack` imports reject
  path-traversal and non-allow-listed hosts.

## License

MIT (see LICENSE, CREDITS).

## Design (v2)

The UI follows a FastClient / Lunar / OneClient-style layout: slim title bar, left icon rail (Play · Versions · Browse · Wardrobe · Settings),
a hero with your 3D skin and one big **LAUNCH GAME** split button (progress shows inside the button), profile slots, news tiles and a right
column with quick actions and featured modpacks. All design lives in `src/styles/tokens.css` (colours – change `--accent` to rebrand) and
`src/styles/mintis.css` (shell + Home). Native `title=` tooltips are converted to glass tooltips by `src/lib/tooltips.ts`.
The UI font (Poppins) is bundled via `@fontsource/poppins` – run `npm install` once (this also refreshes package-lock.json after the font swap).
