# Stairbound: the Godot trial
Plan: `../GODOT_TRIAL.md`. Godot 4.7.2, Mobile renderer, GDScript.
- `scripts/main.gd` board, rules (attack and numbers only), HUD, ten-run button · `unit.gd` minion / Hero · `flambe.gd` the big move · `pan.gd` the 3D pan · `meter.gd` p95 and longest frame.
- `shaders/flambe_core.gdshaderinc` is the fire and the pan's metal, used by BOTH engines: the web imports it as text in `apps/web-client/src/classic/fx/flambe.js` (Three.js + WebGL 2). Change a time in one engine's script and change it in the other.
- Web half: open the client with `?demo=flambe`. Pan mesh: `python3 tools/make_pan.py`.
- Checks: `godot --path godot-trial -- --test`. APK: `godot --headless --export-release Android build/stairbound-trial.apk` (keystore from the GODOT_ANDROID_KEYSTORE_RELEASE_* variables).
