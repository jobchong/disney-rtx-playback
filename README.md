# Disney+ playback experiments for the RTX 4090

Two unpacked extensions for Windows and a local HDCP display check. The best verified Disney+ result was **1920 × 1080 SDR in Edge**. Neither browser produced a verified 4K stream. Both extensions leave license and output-protection checks in place.

## Playback results

Tests used an RTX 4090 with a 4K display. Disney+ ran player version `26.17.3-quake` with *Revenge of the Sith*. Results are specific to the tested configuration and titles.

| Browser and service | Playback mode | Observed result |
| --- | --- | --- |
| Edge · Disney+ | Standard Widevine | 1280 × 720 |
| Edge · Disney+ | Hardware PlayReady, HEVC SDR | 1920 × 1080 |
| Edge · Disney+ | HDR10 experiment | Error 83 before playback. Media Foundation reported `0x8004C006`. |
| Chrome · Disney+ | Standard or automatic DRM, including the Full HD trial | 1280 × 720 |
| Chrome · Disney+ | HEVC with hardware PlayReady | Error 83 with `0x8004B8C3` in the temporary session test. Chrome rejected both persistent PlayReady capability checks. |
| Edge · Prime Video | Full screen, Best quality, *Mockingjay Part 2 (4K UHD)* | 1920 × 800 during the widescreen feature |

The extensions only affect Disney+ playback. The Prime Video result is a comparison using its standard player.

## Try one title

1. Clone this repository. In `edge://extensions` or `chrome://extensions`, enable Developer mode if you choose to load an unpacked extension.
2. Select **Load unpacked** and choose the matching folder, [Disney-RTX for Edge](Disney-RTX/) or [Disney-RTX-Chrome for Chrome](Disney-RTX-Chrome/). Keep the folder in place.
3. Start an included movie on Disney+. Open the extension and select **Check compatibility**, then **Reload and request 4K SDR** in Edge or **Reload and request 1080p SDR** in Chrome. Leave HDR10 off. The upstream project reports driver freezes on some HDR configurations.
4. Let playback adapt for 60–90 seconds. Check the popup's **Player-reported size**. Confirm the active player's `kResolution` in `edge://media-internals` or `chrome://media-internals`. Frame callbacks can stall during protected playback, and a quality option alone does not prove delivery.
5. Refresh the movie tab to return to ordinary playback. Remove the extension from the browser's Extensions page when finished.

## Display check and offline tests

The optional [display check](4K-display-check.py) serves one page on localhost using Python 3. It tests HDCP policy for two playback modes. A successful check does not guarantee a streaming license or a particular resolution.

```sh
python 4K-display-check.py
```

Run both fixture suites with Node.js 24. They use simulated player interfaces and require no packages or streaming account.

```sh
node Disney-RTX/tests/offline.mjs
node Disney-RTX-Chrome/tests/offline.mjs
```

## Credits

The extensions adapt [ioridev's Disney+ 4KHDR Enhanced](https://github.com/ioridev/disney-plus-4khdr-enhanced/tree/8a6287b). Each folder includes the original MIT license and third-party notice. This is an independent experiment.
