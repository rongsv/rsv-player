# RSV Player updater verification — 0.1.47

Verification marker: **RSV-UPDATER-TEST-0147**

This release adds only this marker and the version bump. Playback and updater
behavior are unchanged from 0.1.46. Use it to test the corrected 0.1.46 updater.

On the receiving Mac:

1. Start the installed 0.1.46 app and install 0.1.47 using Check for updates.
2. Verify automatic relaunch without manually opening the application.
3. Confirm `/api/app/health` on the configured local server reports version 0.1.47
   and the newly launched PID.
4. Confirm this file exists inside the installed app at:
   `Contents/Resources/app/docs/UPDATE-VERIFIED-0.1.47.md`.
5. Check `~/Library/Application Support/html-player/update.log` for:
   `Relaunch verified: version 0.1.47 pid ...`.
6. Confirm the existing project, media, output and audio monitoring settings remain.

The marker proves package contents. The health response and update log verify that
the updated application actually relaunched. Startup errors, if any, are recorded
in `update-relaunch.log` beside `update.log`.
