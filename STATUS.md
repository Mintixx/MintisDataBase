# Status & verification

Last verified in a sandbox **without access to Mojang, Modrinth, Fabric, Maven or Microsoft servers**, and without the
ability to run Minecraft. "Verified" below therefore means: type-checked, unit-tested against fixtures/fakes, and (for the
UI) run inside real Electron under a virtual display and inspected via screenshots.

## Verified here
| Area | How |
|---|---|
| Launcher type safety | `tsc -b` clean (renderer + main) |
| Launcher logic | 100 vitest tests: settings, instances (isolation, no overwrite, safe delete), accounts (multi-account, encrypted vault, refresh), launch pipeline + event mapping, download registry, version parsers + offline cache, Modrinth mappers/client, verified downloader, mod install/dependencies/rollback/updates, `.mrpack` import/export incl. zip-slip, client-mod install |
| `eml-lib` coupling | A test asserts the installed eml-lib honours the redirected data folder and `<root>/<slug>` layout – it fails loudly if an upgrade breaks this |
| Production build | `vite build` OK; no CDN references; fonts/icons bundled |
| UI | Real Electron under Xvfb: wizard, home, library, create dialog, instance settings, discover, content tab, downloads, skins, settings – offline/loading/error states exercised |
| Mod core | 27 tests (`mintis-client/scripts/run-core-tests.sh`): settings, config round-trip + corruption, HUD layout/snap, CPS, ClickGUI interaction through a fake renderer |

## NOT verified – please test on your machine
- **Real launches** (vanilla, Fabric, Quilt, Forge, NeoForge): needs network + Minecraft. Launching is delegated to eml-lib running in a worker process.
- **Microsoft sign-in, skins/capes upload**: need a real account.
- **Live Modrinth / Mojang responses**: parsers follow the documented schemas but were never run against live data. The Minecraft patch-notes feed (`launchercontent.mojang.com`) is an undocumented launcher endpoint; if its shape differs, the Home "Minecraft updates" section shows an error state instead of crashing.
- **The Fabric mod's `mc/` adapter and mixins** (`mintis-client/src/main/java/dev/mintis/client/mc`): written against Minecraft 1.21.4 Mojang mappings from memory and **never compiled**. Expect to fix a few names (notably `Minecraft.fps` accessor, `Gui.renderCrosshair`, `GameRenderer.getFov`, `MouseHandler.onPress/onScroll`). Gradle/Loom/Fabric API versions in `gradle.properties` are unverified.
- Auto-updater (needs a published GitHub release), installers, macOS/Linux behaviour.

## Not implemented (deliberately not faked)
- Discord Rich Presence, backup/restore manager, global search, notification centre, pause/resume of downloads, download queue limits & retry button, custom backgrounds, multiple languages, friends/community, scoreboard customisation in the mod, per-instance custom game directory (only the global data folder is configurable – eml-lib limitation), automatic Java for custom-Java instances (auto mode downloads Java via eml-lib).
- Datapacks (they live inside worlds).
- Mod-conflict detection is limited to Modrinth's declared "incompatible" dependencies and game-version/loader mismatches.
- Only one game can run at a time.

## Behaviour changes from the template
- The EML AdminTool server dependency and its updater were removed; updates now use GitHub Releases via electron-updater.
- Sessions moved from plaintext `session.json` to an encrypted vault; the renderer no longer receives tokens.
- Skins/cache are per account (the template shared one cache and one `Skin` object across accounts).
- Template images (including a CC BY-ND background) were removed.

## Play-screen redesign (reference-matched)
Not run in this sandbox (no npm/network, so no `tsc -b`, vitest or Electron): the renderer was syntax-checked and the new
main-process logic (wardrobe validation, server status parsing) was run directly in Node. Please run `npm install && npm run typecheck && npm test && npm run dev`.
Known gaps: icons are hand-drawn (reicon.dev unreachable), only one hero background is bundled (needs more real screenshots),
server favicons/player counts load at runtime, 3D model framing (`VIEW` in PlayerModel.tsx) needs a visual tune.

## Mintis design pass (inverted-L chrome)
- Header (68 px) + sidebar (84 px) are one black piece; pages sit in the rounded corner with the blurred dark scene (`backgrounds/cave.webp`) at 60 % opacity behind them.
- Flat black + one orange accent (`#FF8A1F`), no gradients. Canvas is now 1280 x 800 (`App.tsx`), zoomed to the window.
- Play: boxed hero, name tag drawn with a Minecraft-style bitmap font (`lib/mcfont.ts`), skin is a fixed-pose CSS-3D bust cut at the waist (`PlayerModel.tsx`, no WebGL).
- Partner servers = `shared/partners.ts` (Hypixel, CubeCraft, Wynncraft, The Hive, Minemen Club, 2b2t). Live favicon, MOTD (`motd` on `ServerStatus`) and player count come from the status APIs; **Join** / Quick play call `playOnServer(host)` -> `game:launch(instanceId, joinServer)` -> `--quickPlayMultiplayer host` (MC >= 1.20) or `--server/--port` (older).
- Version art: `static/art/<mcVersion>.jpg` (26.2, 26.1.2, 1.21.11, 1.21.10, 1.21.1, 1.8.9) – low-res crops, replace with the official release banners when you have them.
- Not done: bell/notifications button, friends system (panel shows the empty state), Store page (button opens mintis.net/store).
