# Mintis

Mintis is a standalone Minecraft launcher with isolated instances, Fabric / Quilt / Forge / NeoForge support, a Modrinth
library, multi-account Microsoft sign-in, and support for a companion in-game client mod. It started from the EML Template
and needs no backend server.

> **Read [STATUS.md](STATUS.md) first.** It states exactly what is implemented, what was verified, and what was not.

Stack: Electron, TypeScript, Preact, Vite. The in-game mod (`mintis-client/`) is a separate project and is not in this repository.

## How the pieces connect

```
 You edit JSON files                                   You push a tag like v2.1.0
        |                                                          |
        v                                                          v
 MintisClientMessageMailHeader  (content repo)          MintisDataBase  (this repo)
   MintisNews.json                                        GitHub Actions builds installers
   MintisMail.json                                        and publishes a GitHub Release
   Patneredserver.json                                    (installers + latest.yml + SHA256SUMS)
        |                                                          |
        |  raw.githubusercontent.com                               |  GitHub Releases
        v                                                          v
        +---------------------->   Mintis launcher   <-------------+
                                   news, mail, partner servers   auto-update
```

- **News, mail and partner servers** are read live from the content repo. Change a file there and every launcher shows it
  the next time it loads. No launcher rebuild. See that repo's README for the exact fields.
- **Updates** come from the GitHub Releases of this repo. The launcher checks when it starts (silently) and in
  Settings, shows a notice when a newer version exists, and installs only when the user clicks.
- The launcher contains **no GitHub token**. Both repos must stay public.

All remote addresses live in one file: [`shared/config.ts`](shared/config.ts).

## Develop

```bash
npm install
npm run dev          # launcher with hot reload
npm run typecheck    # tsc -b (renderer + main process)
npm test             # unit tests (vitest)
npm run build        # production bundles in dist/ and dist-electron/
npm run release:win  # or release:mac / release:lin  (electron-builder, output in release/)
```

Updates only work in an installed build, never in `npm run dev`.

## Ship a new version

1. Edit `version` in `package.json` (for example `2.0.0` to `2.1.0`) and commit it.
2. Create and push a tag that starts with `v` and equals that version:
   ```bash
   git tag v2.1.0
   git push origin v2.1.0
   ```
3. The **Release** workflow (`.github/workflows/release.yml`) runs. It checks the tag matches `package.json`, runs the tests,
   builds the installers for Windows, Linux and macOS, writes `SHA256SUMS-*.txt`, and creates a GitHub Release.
   Watch it under the repo's **Actions** tab.
4. Confirm it worked: the Release page lists the installers plus `latest.yml` (and `latest-linux.yml`, `latest-mac.yml`).
   Then open an older installed Mintis. It shows "Mintis 2.1.0 is available" and Settings offers **Download**.

How the download is checked: `latest.yml` contains the SHA-512 of each installer. The updater refuses to install a file
whose hash is missing or different. `SHA256SUMS-*.txt` is for people who want to verify an installer by hand.

> The workflow was written without being able to run it. Test it once with a throw-away tag (for example `v0.0.1-test`),
> then delete that release and tag. macOS builds are unsigned, so macOS auto-update will not work until you sign them.

## Roll back a bad release

The updater always offers the newest non-draft, non-prerelease release. To pull a bad one:

1. On GitHub open the bad release and click **Delete** (or edit it and tick **Set as a pre-release**). Also delete the tag:
   `git push --delete origin v2.1.0`.
2. Launchers that have not updated yet will see the previous release again.
3. Launchers that already installed the bad version will **not** go back by themselves. Fix the problem, bump to a higher
   version (for example `2.1.1`), and ship it with the steps above.

## Test updates without publishing

Updates need an installed build, so use two local builds and a local web server:

1. Build version A as a generic-feed build and install it:
   ```bash
   npm run build
   npx electron-builder --win --publish never --config.publish.provider=generic --config.publish.url=http://localhost:8080
   ```
   Install the installer from `release/`.
2. Bump `version` in `package.json` to a higher number and run the same build command again.
3. Serve the new `release/` folder: `python3 -m http.server 8080 --directory release`.
4. Start the installed (older) Mintis. It should report the newer version. Undo the version bump when you are done.

This procedure has not been run by the author of this README.

## Troubleshooting

- **The launcher shows no news.** Open the raw file in a browser:
  `https://raw.githubusercontent.com/Mintixx/MintisClientMessageMailHeader/refs/heads/main/MintisNews.json`.
  If it 404s, the repo is private or the file was renamed. If it loads, the JSON may be invalid; the content repo's
  **Validate content** workflow tells you which field is wrong. After one successful load the launcher keeps a copy and
  shows it offline.
- **An update is not detected.** The new release must be public, not a draft or pre-release, and its version must be higher than
  the installed one. `latest.yml` must be attached to the release. The installed app must come from an installer
  (not `npm run dev`). Look for lines starting `Update error:` in `<your user data folder>/logs/launcher.log`.
- **Checksum mismatch.** The installer and `latest.yml` on the release do not match, usually because a file was replaced
  by hand after the build. Delete the release and tag and run the workflow again. Never upload installers manually.

## Data and uninstall safety

Everything the launcher installs lives under `<data folder>/.mintis` (`mintis` on macOS): shared `libraries/`, `assets/`,
`runtime/`, and one folder per instance. The installer is configured with `deleteAppDataOnUninstall: false` and the data
folder is outside the install directory, so **neither uninstalling nor updating removes instances, saves, accounts or settings**.
Deleting an instance moves its folder to the system trash.

## Before you publish publicly

1. **Microsoft sign-in:** the default client ID comes from eml-lib. For a public release register your own Azure app
   (public client, `https://login.live.com/oauth20_desktop.srf` redirect) and enter its ID under Settings → Advanced.
2. **Code signing:** sign the Windows and macOS builds or users will see security warnings.
3. **Name:** "Mintis". Run a trademark search.

## Security

- Microsoft tokens are encrypted with the OS keychain (`safeStorage`) and never leave the main process. The UI only
  receives names and ids. If no real keychain is available (for example Linux without libsecret) accounts are kept in
  memory and nothing is written to disk.
- The renderer is sandboxed (`contextIsolation`, no Node, strict CSP, whitelisted IPC channels only).
- Downloads are streamed to `.part` files, hash-verified, then atomically renamed. `.mrpack` imports reject path
  traversal and hosts that are not allow-listed.

## Design

Slim title bar, left icon rail, a hero with your 3D skin and one big launch button, news tiles and a right column of quick
actions. Colours live in `src/styles/tokens.css` (change `--accent` to rebrand). The UI font (Poppins) is bundled via
`@fontsource/poppins`. Native `title=` tooltips are turned into glass tooltips by `src/lib/tooltips.ts`.

More notes: [docs/NEWS_FEED.md](docs/NEWS_FEED.md), [docs/MAIL_FEED.md](docs/MAIL_FEED.md), [docs/FRIENDS.md](docs/FRIENDS.md).

## License

MIT (see LICENSE, CREDITS).
