# Setup prompt for Codex on an Apple Silicon show Mac

Paste the following into Codex, then supply the location of your local Google Drive
sync folder and the desired project name. The app is self-contained; Node, npm,
Homebrew, Xcode and the DeckLink SDK are unnecessary on the show Mac.

```text
Set up RSV Player on this Apple Silicon Mac from the public GitHub repository
https://github.com/rongsv/rsv-player. Download the latest released mac-arm64 app ZIP
and its .sha256 file, verify SHA-256, and install RSV Player.app in ~/Applications
(or retain an existing installation in /Applications). Preserve all existing app data
and keep a backup of any app being replaced. Do not clone/build the source or install
npm dependencies. Open exactly one instance. If macOS requires first-open approval,
ask me to approve it in the normal macOS UI; do not bypass Gatekeeper.

I will provide the Google Drive project sync folder. Resolve its local filesystem
path under ~/Library/CloudStorage (do not assume the original Mac's username/path).
Keep Google Drive running and connected. Pull downloads online-only files on demand;
Available offline is optional. Use Projects → Project sync → Read folder → select my project → Pull from
Drive, or the local HTTP API described below. Do not import/export ZIPs or overwrite
another local project's edits without checking. Configure hardware and monitoring
locally afterward; those settings intentionally do not travel with the project.

Verify the imported show's groups/cues, templates/fonts, sponsor playlist and local
media are available. Blackmagic Desktop Video must be installed separately if it is
not already present; use the official installer and normal macOS approvals. Do not
claim SDI/audio/key-fill verification without the connected hardware test. Show me
where Help → Check for updates is and how to manually Publish/Pull project changes.
```

The local API defaults to `http://127.0.0.1:3100`. All sync operations are POSTs with
JSON to `/api/project-sync`:

- `{"action":"status","folder":"/local/Drive/RSV Player Sync"}` lists published projects.
- `{"action":"pull","folder":"/local/Drive/RSV Player Sync","projectId":"ID from status"}`
  installs/updates the project. A local conflict needs explicit `replaceLocal:true`.
- `{"action":"publish","folder":"/local/Drive/RSV Player Sync","projectId":"LOCAL ID"}`
  uploads a project snapshot. Clear GFX and VB/STK before sync.

Application code updates arrive through GitHub releases and the in-app updater.
Projects stay in the Drive folder and are never uploaded to GitHub.
