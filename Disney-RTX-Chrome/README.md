# Disney+ · RTX 4090 SDR for Chrome

An experimental extension for Google Chrome on Windows. It asks Disney+ for adaptive playback up to 3840 × 2160 SDR for one title. The service can still serve HD or reject playback. The extension leaves license, content protection and display checks in place. It does not upscale video or affect Prime Video.

## Run one trial

1. Save open work. In Chrome, go to `chrome://extensions`. If you choose to enable Developer mode, use **Load unpacked** and select the **Disney-RTX-Chrome** directory containing `manifest.json`. Keep that directory in place.
2. Start a movie included with your Disney+ plan that lists 4K UHD. From the Extensions menu select **Disney+ · RTX 4090 SDR for Chrome**.
3. Choose **Check compatibility**. If it passes, choose **Reload and request 4K SDR** within 30 seconds. Resume the film if needed.
4. Reopen the extension while the film plays. Watch **Player-reported size** for 60–90 seconds. Protected video can keep reporting its initial size even after a resolution switch. For the decoder result, open `chrome://media-internals` in another tab, select the active Disney+ player and check **kResolution**. Ignore entries marked **kWebMediaPlayerDestroyed**. The extension only reports moving UHD-width frames after five seconds of advancing frame callbacks at least 3840 pixels wide and 1500 high, allowing for cropped widescreen films.
5. Refresh the tab to return to standard playback. If playback stalls, close that tab and reopen the film. Remove the extension from `chrome://extensions` when finished.

## What the results mean

**Tested on the RTX 4090 with Disney+ player 26.17.3-quake.** Chrome began with SD and HD options. Version 0.2.3 added Full HD and UHD to the local options but playback of *Revenge of the Sith* reached only 1280 × 720. Requesting PlayReady explicitly in a separate experiment stalled playback before a frame appeared. This build leaves DRM selection on automatic and supports SDR only. The Edge build reached 1920 × 1080 on the same film.

The compatibility test checks which graphics adapter Chrome reports, HEVC decoding, hardware PlayReady and HDCP 2.2. Passing is a prerequisite only. **Quality request** means the extension changed a player preference. **UHD option** means the player session included UHD as an adaptive choice. Neither establishes that Disney+ sent 4K. If the player layout changes or the check fails, the trial may have no effect.

This experiment targets the 26.x Disney+ player. It uses SDR because the [original project’s NVIDIA test](https://github.com/ioridev/disney-plus-4khdr-enhanced/blob/main/docs/intel-4k.md) encountered protected output errors with HDR. That test used a different card. A driver or playback failure remains possible.

## Scope and source

The popup uses activeTab and scripting when opened. The startup script is restricted to Disney+ playback URLs and looks for a single-use trial flag. The flag contains a title path, timestamp and check result in the tab's session storage. The extension makes no external requests and collects no account credentials. It leaves the player’s normal network traffic in place.

Adapted from [ioridev’s Disney+ 4KHDR Enhanced](https://github.com/ioridev/disney-plus-4khdr-enhanced/tree/8a6287b), MIT. See LICENSE and UPSTREAM-NOTICE.md. This unofficial build is independent of Disney, Microsoft, Google and NVIDIA. To rerun the simulated checks from this folder, use `node tests/offline.mjs` with Node.js 24. The fixtures do not connect to Disney+.
