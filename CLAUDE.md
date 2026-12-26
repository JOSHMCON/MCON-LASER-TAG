# MCON Laser Tag
Static site on GitHub Pages (`main`, repo root). See README.md for what each file does.
- Bump `VERSION` in `js/main.js` AND `version.txt` (same value) before every push; open pages use it to update themselves, and Josh uses it to tell which version is live.
- The player who is hit decides their own health (`takeHit`); everyone else only displays it.
- Tracking is stored as angles around the player, so gyro and zoom changes don't lose people (`vision.js`).
- MediaPipe runs on the CPU on purpose: its GPU mode is reported to crash Safari on iOS 27 (WebKit bug 321693).
- Camera, motion, sharing and clipboard need a real finger tap (`withTap`, `inTap`); a controller button does not count.
- Touch buttons only show while no controller is connected.
- Test with fake cameras in Playwright (Chrome and WebKit), then on real iPhones.
- `js/world.js` + `js/depth.js` map the room (Depth Anything V2 Small on the CPU; Safari gives web pages no LiDAR) and pin shots, smoke and scorch marks to it. Anything that leaves the gun belongs to `World`, never to the gun's own scene.
- Speed: a phone has about two fast cores. Tracking and mapping must rest between looks (`V.slow`, `X.slow`, `next`); `quality()` lowers the work when the frame rate drops.
- Lens numbers match the Camera app (0.5 = ultra wide). `cam.unit` converts for cameras that count differently.
