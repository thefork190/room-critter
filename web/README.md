# Room Critter Web Lab

A standalone browser prototype. The Android source and build are unchanged. Both browser paths use the original procedural mesh, texture and meter-scale patrol from the native project.

- Viewer: Three.js WebGPU where available, with a WebGL fallback and an explicit backend label.
- AR: Three.js WebGL + WebXR, with a generic hit test instead of a floor-plane-count gate. A supported anchor tracks the placement; a fixed pose is the fallback. The critter stays upright even when a hit normal is tilted.
- Occlusion: optional CPU-optimized WebXR depth, converted to meters and sampled in the critter material using the per-frame normalized view-to-depth transform. Placement hits beyond 4 m remain usable and show a larger amber ring. Missing or invalid depth and samples beyond 5 m do not mask the critter. This is a diagnostic implementation, not a claim that depth or anchor behavior is equivalent to the native APK.
- The camera and depth are used in the browser only. No recording, network upload, analytics or external runtime asset loading is implemented.

## Build and verify

From this directory: `npm ci`, `npm test`, `npm run build`. The static output is `dist/`. Publish over HTTPS. Open the top-level link, not an in-app iframe, for the AR trial.

## Phone test

In standalone Chrome on the OnePlus 15, hit **Start AR**, slowly scan a textured surface, then tap once the ring appears. Hold a textured box 0.5–1 m from the phone and between the phone and the critter. Move the phone sideways a little to build a stable depth estimate. Toggle **Occlusion** with the same geometry, and note whether the HUD reports live dimensions or unavailable depth. The At critter readout compares a single real-depth sample with the virtual point; it is not a whole-object measurement. Walk sideways and back to check apparent drift. **Anchor offset** only measures changes in the reported pose relative to placement, not ground-truth drift. Use **Re-place** to start over.

On Safari, check that the viewer loads, animates and identifies its renderer. Real camera, depth, tracking and WebGPU hardware behavior require a device test.
