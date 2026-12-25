# MCON Laser Tag
Static site on GitHub Pages (`main`, repo root). See README.md for what each file does.
- Bump `VERSION` in `js/main.js` AND `version.txt` (same value) before every push; open pages use it to update themselves, and Josh uses it to tell which version is live.
- The player who is hit decides their own health (`takeHit`); everyone else only displays it.
- Tracking is stored as angles around the player, so gyro and zoom changes don't lose people (`vision.js`).
- MediaPipe runs on the CPU on purpose: its GPU mode is reported to crash Safari on iOS 27 (WebKit bug 321693).
- Camera, motion, sharing and clipboard need a real finger tap (`withTap`, `inTap`); a controller button does not count.
- Touch buttons only show while no controller is connected.
- Test with fake cameras in Playwright (Chrome and WebKit), then on real iPhones.
