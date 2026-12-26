# MCON Laser Tag

Live laser tag with your phone camera and an MCON controller. 2 to 10 players, no app and no accounts.

**Play:** https://joshmcon.github.io/MCON-LASER-TAG/

1. Open the link, tap **New game**, scan your face with the front camera.
2. **Invite friends** sends the game link (iMessage or anything else), or they scan the QR code.
3. **Start match.** Last player with lives left wins.

| MCON | Without a controller | |
|---|---|---|
| Right trigger | FIRE | Shoot |
| Left trigger | ZOOM | Zoom with the phone's real lenses |
| L1 / R1 | < and > | Change gun |
| Hold B | SHIELD | Riot shield: blocks one hit, then needs 3 seconds |
| X | RELOAD | Reload |
| D-pad up/down | 5X | Sniper zoom level |
| Menu | menu icon | Pause and settings |

Play somewhere safe, away from traffic, and only with people who said yes to being scanned.

## How it works
- `js/main.js` game, menus, HUD. `js/cam.js` cameras, lens zoom, gyro. `js/vision.js` + `js/worker.js` find people and work out who is who. `js/net.js` live link between phones.
- `js/guns.js` and `js/pixel.js` come from [MCON-AIM-TESTER](https://github.com/JOSHMCON/MCON-AIM-TESTER): same guns, sounds, pixel font and menu.
- **Privacy:** camera pictures never leave the phone. Each face becomes a short list of numbers, shared only with players in the room, encrypted with a key that is only in the invite link. It is kept for that browser tab and gone when the tab closes.
- Messages travel over free public MQTT relays (EMQX and HiveMQ). They can be slow or down sometimes.
- Add `?debug` before the `#` in the link for speed and tracking numbers.

## Third-party parts (in `vendor/`)
three.js (MIT), MQTT.js (MIT), qrcode-generator (MIT), MediaPipe Tasks Vision and EfficientDet-Lite0 (Apache 2.0), @vladmandic/face-api and its models (MIT).

`js/track.js` follows details in the picture to know where the phone is in the room. `js/world.js` and `js/depth.js` build a rough 3D map of the room from the camera, so shots stick to real things. Depth model: Depth Anything V2 Small (Apache 2.0), run with ONNX Runtime Web (MIT).
