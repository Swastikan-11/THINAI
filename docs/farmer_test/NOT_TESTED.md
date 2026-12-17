# THINAI Farmer Role-Play Test — Not Tested

- **Tested Commit SHA**: `c94ef04b691dbe5d506cc510bb95e4eac00ca712` (`2026-12-13 10:39:18 +0530`)

The following items could not be tested in this session and are marked `NOT TESTED`:

1. **Real farmers (Murugan, Lakshmi, Selvi, first-time rural user)**: `NOT TESTED: No human farmer participants were present; all personas were role-played and usability opinions are labeled HYPOTHESIS.`
2. **Real physical Android phones (low-end 2 GB RAM devices)**: `NOT TESTED: No physical Android device was connected via ADB; APK metrics were measured only on the THINAI_API_36 Android emulator.`
3. **2 GB RAM low-end emulator profile**: `NOT TESTED: Only the THINAI_API_36 AVD was configured on this machine; no 2 GB RAM AVD profile was present.`
4. **Real outdoor sunlight readability & wet-hands touch behavior**: `NOT TESTED: Tested on desktop monitor / headless Chromium and emulator; physical glare, screen brightness, and wet-finger capacitance cannot be reproduced.`
5. **Real rural 2G/3G cellular networks**: `NOT TESTED: Network throttling was simulated via Chromium CDP (400 kbps, 400 ms RTT), not measured on a live rural carrier.`
6. **Leaf scan UI flows (good, blurry, dark, wrong crop, non-leaf, Status C) on production web build**: `NOT TESTED: Blocked by F-01 (Crop Doctor crashed with ReferenceError: Cannot access '$e' before initialization and rendered a blank white screen on http://localhost:4173/).`
7. **Farm Records Spray/Expense add/edit/delete & Logout/Delete Account full verification**: `NOT TESTED: Automated Add Plot modal backdrop intercepted Sprays tab click, and unauthenticated ?screen=profile redirected to Login before Sign Out / Delete Account could complete.`
8. **Android APK in-app screen-by-screen UI traversal & TTS audio output**: `NOT TESTED: Emulator testing covered APK install, cold launch (1,885 ms), memory (106,069 kB PSS), background/hot resume (119 ms), and kill/restart (1,873 ms), but did not automate in-WebView taps or hardware speaker output.`
