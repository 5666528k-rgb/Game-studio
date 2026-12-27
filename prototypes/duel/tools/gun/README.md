# Weapons built in Blender by code (first: the AK-47, 2026-12-27)

`pip install bpy` (5.3), then with OUT set to a folder:

1. `python shot.py hero 2560 1440 64 --save` draws the close-up model (names: hero, rec, left, side, front, explode; `-clay` for plain grey) and saves `ak.blend`.
2. `python bake.py 1024` builds the medium model and bakes colour, roughness, metal and normals into `ak_mid.glb`. It prints the grip and forend points for `ARMORY.hold`; the final ones in config.js were set by eye.
3. `node pack.mjs ak_mid.glb new.glb.js rifle_a 14000 3400`, then `node --stack-size=8000 ../ktx.mjs <libs> new.glb.js new.ktx.js`, and put the two strings into `assets/guns.glb.js`.

`model.py` holds the shapes in millimetres, `mats.py` the materials.
