# Disney+ · RTX 4090 SDR for Chrome

An experimental extension for Google Chrome on Windows. It asks Disney+ for adaptive playback up to 1920 × 1080 SDR for one title. The service can still serve HD or reject playback. The extension leaves license, content protection and display checks in place. It does not upscale video or affect Prime Video.

## Run one trial

1. Save open work. In Chrome, go to `chrome://extensions`. If you choose to enable Developer mode, use **Load unpacked** and select the **Disney-RTX-Chrome** directory containing `manifest.json`. Keep that directory in place.
2. Start a movie included with your Disney+ plan that offers HD. From the Extensions menu select **Disney+ · RTX 4090 SDR for Chrome**.
3. Choose **Check compatibility**. If it passes, choose **Reload and request 1080p SDR** within 30 seconds. Resume the film if needed.
4. Reopen the extension while the film plays. Watch **Player-reported size** for 60–90 seconds. Protected video can keep reporting its initial size even after a resolution switch. For the decoder result, open `chrome://media-internals` in another tab, select the active Disney+ player and check **kResolution**. Ignore entries marked **kWebMediaPlayerDestroyed**. The extension counts a Full HD run after five seconds of advancing frame callbacks at least 1920 pixels wide and 1080 high. A cropped widescreen stream can fall below that threshold.
5. Refresh the tab to return to standard playback. If playback stalls, close that tab and reopen the film. Remove the extension from `chrome://extensions` when finished.

## What the results mean

**Measured on an RTX 4090 with Disney+ player 26.17.3-quake.** Chrome started with SD and HD and omitted HEVC from its format list. Version 0.3.6 requests a Full HD ceiling and retains automatic DRM selection and the original SDR codec choices. The decoder reported 1280 × 720 with H.264 and Widevine. The final run paused repeatedly, so sustained full-screen playback remains unverified. The Edge build reached 1920 × 1080 on the same film.

**Compatibility check.** The popup checks for NVIDIA graphics, 1080p HEVC decoding, temporary hardware PlayReady and HDCP 2.2. It also queries persistent PlayReady support separately for HEVC and H.264 without creating persistent sessions. These are capability checks. Successful checks do not guarantee that a film will play at the requested resolution.

**Trial results.** The FHD option describes the player's local quality list. The player-reported size and the decoder's resolution show what played. On the test PC, Chrome accepted temporary PlayReady, but rejected the persistent PlayReady checks for both codecs. A separate HEVC experiment reached the hardware PlayReady renderer and then failed with Disney+ error 83. Chromium [identifies the Media Foundation error](https://chromium.googlesource.com/chromium/src/%2B/HEAD/tools/metrics/histograms/enums.xml) `0x8004B8C3` as `MSPR_E_CDM_PERSISTENT_LICENSE_NOT_ALLOWED`. Another test with HEVC and Widevine stalled waiting for a usable video key. The packaged build leaves key system requests and license handling untouched.

This experiment targets the 26.x Disney+ player. It uses SDR because the [original project’s NVIDIA test](https://github.com/ioridev/disney-plus-4khdr-enhanced/blob/main/docs/intel-4k.md) encountered protected output errors with HDR. That test used a different card. A driver or playback failure remains possible.

## Scope and source

The popup uses activeTab and scripting when opened. The startup script is restricted to Disney+ playback URLs and looks for a single-use trial flag. The flag contains a title path, timestamp and check result in the tab's session storage. The extension makes no external requests and collects no account credentials. It leaves the player’s normal network traffic in place.

Adapted from [ioridev’s Disney+ 4KHDR Enhanced](https://github.com/ioridev/disney-plus-4khdr-enhanced/tree/8a6287b), MIT. See LICENSE and UPSTREAM-NOTICE.md. This unofficial build is independent of Disney, Microsoft, Google and NVIDIA. To rerun the simulated checks from this folder, use `node tests/offline.mjs` with Node.js 24. The fixtures do not connect to Disney+.
