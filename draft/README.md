# The ten-minute draft: how people, animals and pictures are made

Everything here is made by code; nothing is painted by hand and nothing is taken from another game.

    make/human.py    the runner: body, face, hair, clothes, plates; nine heads tall     -> human.pkl, game/models/runner_skin.png
    make/knight.py   the protagonist: the knight of Artistar's own character sheet, written in the dots of that picture (1 dot = 1/210 m):
                     armour, swords, shield, belt, skeleton, postures                    -> knight.pkl
    make/tabard.py   his cloth: the red tabard with the lion (outline in lion.json), cape -> game/models/tabard_skin.png, cape_skin.png
    MAN=1 make/human.py   the man under the helmet, head and shoulders only              -> man.pkl, game/models/man_skin.png
    make/stand.py    standing still and a posed still                                   -> stand.glb
    make/run.py      the run: captured strides, averaged, planted, on the runner         -> game/models/runner.glb
    make/horse.py    the horse in the same style: clay, planes, paint, mane, saddle      -> horse.pkl, game/models/horse_skin.png
    make/mount.py    the runner in the saddle, reins in the fist or over the saddle      -> horse.glb, rider.glb; game/models/horse.glb is the one with loose reins
    make/gear.py     cut pieces with an edge of even width (plates, boots, belts)
    game/studio.gd   photographs models without the game (STUDIO=<json>, see its head)
    game/shaders/    cel (paint in few tones), ink (the pen, over the finished picture), floor (pencil shadow)

    sheets/knight.sh the knight's pictures: builds game/models/knight.glb (postures calm, hero, side) and one model for each view and piece of gear,
                     photographs them; sheet_knight.py lays them out in the order of Artistar's sheet
    sheets/          the two style sheets: lists of pictures (lists/*.json: v1-v3 person, m1-m3 horse), both.sh takes them, sheet_person.py and sheet_horse.py lay them out

The game (from 2026-12-30 evening; all three stages of the draft: deer, mammoth, walking mountain)

    make/beast.py    any four-legged animal: clay, planes, paint, hair, horns            (stag.py: the stag and the doe)
    make/gaits.py    how four legs go: hooves are planted first, joints follow           (stag_move.py -> game/models/stag.glb, doe.glb)
    make/knight_move.py  the knight's run (captured strides), leap, fall, seat, hold     -> game/models/knight.glb
    make/mammoth.py, mammoth_move.py, wolf.py, wolf_move.py   the giants and the sabre-toothed pack (mammoth.json: its skin, for climbing)
    make/plants.py, land.py, eye.py   trees, grass, the valley, the eyes of the mountain -> game/land/ (sleeper.py: an earlier mountain; land.py still takes the shape of its hollow from it)
    make/mountain.py the mountain that walks, as rigid pieces of rock, its heights, the skin of its legs, what grows on it  -> game/land/hill*, legs*
    make/title.py    the name over the sunrise                                           -> game/land/title.png
    sound/tones.py, game_sounds.py, wild_sounds.py, high_sounds.py, film_sound.py   all sounds and the music, calculated  -> game/sound/
    game/play.gd     the game: play.tscn is the main scene. hero.gd the one who is played, wild.gd what an animal wants, beast.gd how it goes,
                     things.gd what stands in the way, eye.gd the camera, hud.gd key hints and menu, ear.gd sound, world.gd land, sky, light, robot.gd plays by itself
                     hide.gd a skin so big that one climbs it, pack.gd and wolf.gd the pack, trail.gd the blade's light, bits.gd what flies when something breaks, birds.gd
                     giant.gd the mountain: asleep, waking, getting up, walking on planted feet, and being steered; day.gd the hour, which goes on with what happens;
                     clouds.gd the sea of clouds; night.gd fireflies and the other mountains
    game/film.gd     the film chase-1.mp4 (scene film.tscn, driven by tools/film.sh); game/view.gd photographs the mountain alone
    game/raw.gd      models, land and sounds are read as they are at run time, not through the engine's import (their folders hold .gdignore)
    build.sh <out> windows|linux   one program file; needs the engine's export templates in $HOME/godot/export_templates/4.7.2.stable
    tools/           play.sh the robot plays without pictures (LOG, TRACE for jerk.py), look.sh pictures at given moments, shots.sh the same with several beginnings at once,
                     listen.sh sound in real time, win.sh the Windows program through wine, hands.py the packed program with real keys. Paths in them are those of the container
                     they were made in (/home/user/film).

    tools/trailer.py the film journey-1.mp4: one play of the robot, twenty stretches of it cut to the bars of the music (trailer.json); pictures, sound and joining are three steps

    Two spaces: until he is on the mountain's back everything stands in the valley. Up there the mountain's own space is the world (World.aloft) and the valley is moved
    past below it, so that he, the deer and the trees up there stand still while it walks. World.high() answers for whichever of the two holds.

    The climb: Giant.cling lays him along the rock of a leg as its meshes are now (the table legs.f32 only says where to look), Hero.leaps carries him over gaps and over
    steps higher than Giant.LEDGE, and Eye.free_side looks ahead for the nearest direction from which nothing of the mountain hides him (Giant.sight).
    Over the edge: the tops of the thighs are ground as well (Giant.shoulder, a table of each made at the start and turned with the leg), Giant.wall_above finds holds up
    the last wall, Hero.vault springs from one to the next and out onto the shoulder. Until he has left it that foot stays down and the mountain waits (Giant.still).
    On the way through the clouds no heap may reach the line from the camera to him (view and seen in cloud.gdshader).
    On its back Hero.abyss keeps him from running over the brim (only a leap takes him down), Hero.ledge springs up a wall in his way, on steep rock he uses his hands, and
    Eye turns slowly along Giant.upwards while nobody moves the mouse: whoever only holds W comes to the old tree from all four legs.

    Environment of the game for checks: START=<z> wakes further down the valley (-190: before the mammoths), ON=mammoth begins on its back (PACK=over: no wolves any more),
    UP=back|oak|ride begins on the mountain (at the shoulders, at the tree on its head, accepted by it), UP=edge just below the edge of a leg (LEG=<0..3> LA=<radians from its outer side>), HOUR=<0..7> holds the hour, EASE=<1..3> draws less grass and shorter shadows as the game does by itself on a slow machine, SLOW=<ms> tells which steps take longer, SEED, AGAIN=<z> tries the menu's new beginning, ROBOT=1|clumsy|wild|falls|deer|still plays by itself, OUT=<folder> AT=3,5.5 takes pictures, TO=<seconds> ends it, LOG=1, TRACE=<csv>, RECORD=<wav>, FPS, SCALE; FILM=<s> keeps every picture from there on (EVERY=<n>: every so many), NOTES=<file> writes down every sound that is played, BARE=1 leaves the keys out of the picture,
    SPOT=<x>,<z>,<degrees> places the mountain for UP, AFAR=<m> how far back the camera stands on it, CAM=<s>,<x>,<height>,<z>,<to x>,<to y>,<to z>,<fov>;… a camera of its own in the valley, HEAR=1 and HOURS=1 log the layers of the music and the hour.
    wine 9.0 falls over VirtualProtect(.., NULL) in the engine's own start; for the test only, three bytes of a copy are changed (45 31 c9 -> 49 89 e1 at 0x1400059cb). Windows itself allows the call.

Style, as Artistar asked on 2026-12-30: drawn like a cartoon; see the project's art-style note. Later the same day: the protagonist is
the knight of their picture as he stands there, so his armour, colours and proportions are measured from it (about six helmets tall, though its
ruler counts nine). The runner of human.py is the earlier proposal. The picture itself is not in this repository.

Needs: Python 3.13 with bpy 5.3, numpy, scipy, scikit-image, h5py, pillow; Godot 4.7.2.
Paths to the two sources come from the environment: MPFB2 (MakeHuman data as carried by the PyPI package `anny` 0.6.2) and CMU (motion file).

Sources
- Body mesh, shape targets, skeleton, weights: MakeHuman, CC0 1.0, https://static.makehumancommunity.org/about/license.html
- Running: CMU Graphics Lab Motion Capture Database in the form published with dm_control. May be part of products that are sold, may not be resold as data. The raw file is not in this repository.
- Letters on the sheets and in the picture of the title: IBM Plex Sans KR (OFL 1.1, https://github.com/IBM/plex/blob/master/LICENSE.txt), the font itself is not in this repository.

A trap of the engine's language that has cost time: in `if a: x; if b: y` followed by a line with `else:`, the else belongs to the second `if`.
