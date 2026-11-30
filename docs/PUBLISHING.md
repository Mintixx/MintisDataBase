# How to push updates to Mintis

There are two kinds of updates. Pick the one you need.

| I want to change... | Where | Takes | Do I need a release? |
|---|---|---|---|
| News, mail, partner servers | `MintisClientMessageMailHeader` repo | seconds | No |
| The launcher itself (a new .exe) | `MintisDataBase` repo | about 15 minutes | Yes |

```
 Edit a JSON file ──────────────▶ content repo ───────────────▶ launchers show it on next load

 Raise version + publish tag ───▶ MintisDataBase ──▶ GitHub builds the .exe ──▶ launchers offer the update
```

---

## A. Change news, mail or partner servers

1. Open https://github.com/Mintixx/MintisClientMessageMailHeader
2. Click the file: `MintisNews.json`, `MintisMail.json` or `Patneredserver.json`.
3. Click the pencil icon, edit, click **Commit changes**.
4. Open the **Actions** tab. A green tick on "Validate content" means the file is correct. A red cross means a field is
   wrong; click it to see which.

Copy-paste examples for every field are in that repo's README.

---

## B. Ship a new launcher version

### One-time setup (already done if you merged the pull requests)
Merge the pull request in both repos so the release workflow is on `main`.

### Every release
**Step 1. Raise the version.**
In `MintisDataBase`, open `package.json`, click the pencil, change `"version": "2.0.0"` to the new number
(for example `"2.1.0"`), and commit.

**Step 2. Publish a release.**
Go to https://github.com/Mintixx/MintisDataBase/releases/new

| Field | What to put | Example |
|---|---|---|
| Choose a tag | `v` + the exact version, **Create new tag** | `v2.1.0` |
| Release title | `Mintis` + the version | `Mintis 2.1.0` |
| Description | anything | `First release` |
| Pre-release / draft | leave **off** | |

Click **Publish release**.

**Step 3. Wait (about 15 minutes).**
Open the **Actions** tab. The "Release" run builds the installers and attaches them to your release. You upload nothing.

**Step 4. Check.**
The release page must show `Mintis-Setup-2.1.0.exe` and `latest.yml`. If the run is red, click it and read the error.

**Step 5. What your users see.**
They open Mintis, see "Mintis 2.1.0 is available", go to Settings, click **Download**, then **Restart & install**.
Their instances, saves, accounts and settings are never touched.

### Rules that must always be true
- The tag is always `v` + the version in `package.json`, spelled the same. The workflow stops if they differ.
- The new version number must be **higher** than the old one.
- Never upload an .exe by hand and never rename one. The updater checks it against `latest.yml`.
- Both repos must stay **public**.

---

## C. Go back after a bad release

1. Open the bad release on GitHub and click **Delete**. Also delete its tag (Releases → Tags → delete).
2. People who haven't updated yet will be offered the previous version again.
3. People who already installed the bad one stay on it. Fix the problem, raise the version again (`2.1.1`), and publish.

For bad news/mail content: open **Commits**, click the bad commit, click **Revert**.

---

## D. First-time test (do this once)

1. Publish `v2.1.0` and install `Mintis-Setup-2.1.0.exe` yourself.
2. Publish `v2.1.1` the same way.
3. Open the installed Mintis. It should offer 2.1.1. If it does, updates work.

Anyone who installed a build made before this setup has no working updater and must reinstall once.

---

## Troubleshooting

- **No news shows:** open `https://raw.githubusercontent.com/Mintixx/MintisClientMessageMailHeader/refs/heads/main/MintisNews.json`
  in a browser. 404 means the repo is private or the file was renamed. Otherwise check the Validate content run.
- **Update not offered:** the release must be public (not draft/pre-release), the version higher, `latest.yml` attached,
  and Mintis must be an installed copy, not `npm run dev`. Errors are in `logs/launcher.log` in the app's user data folder.
- **Run is red / "tag does not match":** the tag and `package.json` version differ. Fix the version, delete the release and tag, publish again.
- **Windows warns "unknown publisher":** the installer is not code-signed. Updates still work.
