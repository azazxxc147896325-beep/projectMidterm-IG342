# Pet model repairs

Clock Tower Clerk's converted GLB stores facial morph positions in centimetres while the base mesh is in metres. `repairClockModel` reconstructs metre-based deltas only for the identified source asset and the known 50x-or-larger mismatch. It leaves other models and already-repaired files unchanged. Downloads are repaired locally before creating the display URL; existing cloud files are retained. All four original clips remain available. A repaired standalone copy is in `artifacts/clock-repaired/clock_tower_clerk_fixed.glb`.

Camera fitting measures posed geometry with Three.js without decoding textures again. It accounts for skinning and morph targets, and interpolates nine camera samples during playback. It avoids synthetic scale updates, which enter model-viewer's AR update path outside an AR session. Models requiring unavailable geometry decoders fall back to static bounds.

Run `node scripts/split-quirky-original.mjs` to regenerate `artifacts/quirky-original/`. The 47 files isolate original showcase instances from eight species: 27 skeletal examples and 20 morph examples. Original animation channels and keyframes are preserved exactly. 46 files have the original `Scene` animation; `herring_07.glb` has no source animation. Numbered files represent distinct original examples, not invented semantic animation names. Each file contains one mesh, embedded textures, original credits, and a centering transform calculated from skinned geometry. The original pack and previous procedural Idle exports are retained.

Upload an individual GLB from that directory in Settings > My pet. The archive and preview are local artifacts and are not bundled into the deployed app.
