# The ten-minute draft: how people, animals and pictures are made

Everything here is made by code; nothing is painted by hand and nothing is taken from another game.

    make/human.py    the runner: body, face, hair, clothes, plates; nine heads tall     -> human.pkl, game/models/runner_skin.png
    make/stand.py    standing still and a posed still                                   -> stand.glb
    make/run.py      the run: captured strides, averaged, planted, on the runner         -> game/models/runner.glb
    make/horse.py    the horse in the same style: clay, planes, paint, mane, saddle      -> horse.pkl, game/models/horse_skin.png
    make/mount.py    the runner in the saddle, reins in the fist or over the saddle      -> horse.glb, rider.glb; game/models/horse.glb is the one with loose reins
    make/gear.py     cut pieces with an edge of even width (plates, boots, belts)
    game/studio.gd   photographs models without the game (STUDIO=<json>, see its head)
    game/shaders/    cel (paint in few tones), ink (the pen, over the finished picture), floor (pencil shadow)

    sheets/          the two style sheets: lists of pictures (shots/*.json: v1-v3 person, m1-m3 horse), both.sh takes them, sheet_person.py and sheet_horse.py lay them out

Style, as Artistar asked on 2026-12-30: nine heads tall, drawn like a cartoon; see the project's art-style note.

Needs: Python 3.13 with bpy 5.3, numpy, scipy, scikit-image, h5py, pillow; Godot 4.7.2.
Paths to the two sources come from the environment: MPFB2 (MakeHuman data as carried by the PyPI package `anny` 0.6.2) and CMU (motion file).

Sources
- Body mesh, shape targets, skeleton, weights: MakeHuman, CC0 1.0, https://static.makehumancommunity.org/about/license.html
- Running: CMU Graphics Lab Motion Capture Database in the form published with dm_control. May be part of products that are sold, may not be resold as data. The raw file is not in this repository.
- Letters on the sheets: IBM Plex Sans KR (OFL 1.1), not in this repository.
