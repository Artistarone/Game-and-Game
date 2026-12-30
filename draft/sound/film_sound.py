"""The sound of film.tscn: every footfall the scene has noted (EVENTS=<json>), wind, the leap, and music that follows the picture.
python film_sound.py events.json out.wav"""
import json, sys
from tones import *

EV, OUT = sys.argv[1:3]
LEAP, CATCH, WEIGHT, JUMP, LAND, END = 5.35, 6.86, 7.34, 9.70, 10.34, 14.42
fx, mu = Mix(END), Mix(END)

# ---- what is heard in the meadow
hooves = [hoof(1, rng.uniform(.86, 1.12)) for _ in range(14)]; slow = [hoof(1, rng.uniform(.50, .60)) for _ in range(5)]; feet = [step_(1, rng.uniform(.88, 1.1)) for _ in range(9)]
for t, who, foot, x, d, r in json.load(open(EV)):
    if t < 0 or t > END: continue
    pan = float(np.clip(x / max(d, 2.) * 1.1, -.9, .9)); far = 1 / (1 + (d / 4.2) ** 1.5)
    if who == 'man': fx.put(feet[rng.integers(9)], t, .95 * far * rng.uniform(.8, 1.05), pan)
    else: fx.put(hooves[rng.integers(14)] if r > .6 else slow[rng.integers(5)], t, (1.25 if who == 'stag' else .62) * far * rng.uniform(.75, 1.1) * (1.15 if t > 7.4 and who == 'stag' else 1), pan)
fx.put(wind(END + 1.5), 0, .085, -.35, 0); fx.put(wind(END + 1.5), 0, .085, .35, 0)
fx.put(whoosh(1.75, 180, 900), LEAP - .10, .36, .15, .4); fx.put(whoosh(.55, 500, 2600), LEAP + .02, .20, .3); fx.put(clink(.7, 1., 1300, 14), LEAP + .06, .32, .2)
fx.put(clink(.8, 1., 1100, 16), CATCH, .42, .1); fx.put(drum(1, 46, 1.1, .8), CATCH + .02, .55, 0, .3)                     # hands close, armour strikes hide
fx.put(drum(1, 40, 1.3, .9), WEIGHT, 1.05, 0, .35); fx.put(clink(.9, 1., 900, 18), WEIGHT, .50, 0); fx.put(grunt(.75, 104), WEIGHT + .10, .42, -.15, .35); fx.put(grunt(.40, 128), WEIGHT + .98, .20, -.15, .35)
fx.put(whoosh(.95, 200, 1000), JUMP - .08, .42, 0, .3); fx.put(drum(1, 44, .8, .9), LAND, .75, 0, .25); fx.put(clink(.6, 1., 1200, 14), LAND + .01, .34, 0); fx.put(grunt(.28, 112), LAND + .03, .16, -.1, .3)
for k in range(9): fx.put(clink(.3, 1., 1500, 7), 7.9 + k * .43 + rng.uniform(-.05, .05), .07 * rng.uniform(.6, 1.2), .05)

# ---- music: twelve beats of chase, five held in the air, twelve of riding, the last chord
B = LEAP / 12; N = lambda name: 440 * 2 ** ((dict(C=-9, D=-7, E=-5, F=-4, G=-2, A=0, B=2)[name[0]] + (name[1] == '#') - (name[1] == 'b')) / 12 + int(name[-1]) - 4)
at = lambda beat: beat * B if beat <= 12 else 7.58 + (beat - 17) * B
def strings(beat, names, k=.20, hard=.6, step=.5, pan=-.25):
    for i, n in enumerate(names):
        if n != '.': mu.put(bow(N(n), B * step * .72, 1, hard + (.18 if i % 4 == 0 else 0)), at(beat) + i * B * step + rng.uniform(-.006, .006), k * (1.25 if i % 4 == 0 else .9), pan, .22)
grow = lambda b: .40 + .60 * min(b / 11, 1) ** 1.2
for bar, (low, run_) in enumerate((('D2', 'D3 D3 A3 D3 F3 D3 A3 D3'), ('Bb1', 'D3 D3 Bb3 D3 F3 D3 Bb3 D3'), ('A1', 'E3 E3 A3 E3 C#4 E3 A3 C#4'))):
    b = bar * 4; strings(b, run_.split(), .17 * grow(b + 2)); strings(b, [n[:-1] + str(int(n[-1]) + 1) for n in run_.split()], .085 * grow(b), .8, .5, .35)
    mu.put(bow(N(low), B * 3.8, 1, .3), at(b), .34 * grow(b), 0, .2); mu.put(bow(N(low) * 2, B * 3.8, 1, .3), at(b), .18 * grow(b), .1, .2)
    for q, k in ((0, 1.), (1.5, .55), (2, .8), (3, .7), (3.5, .6)): mu.put(drum(1, 62, .7, .35), at(b + q), .44 * k * grow(b + q), 0, .25)
for i, n in enumerate('A3 B3 C#4 D4 E4 F4 G4 A4'.split()): mu.put(bow(N(n), B * .2, 1, .9), at(10 + i * .25), .13 + .012 * i, .2, .25)        # up to the leap
mu.put(drum(1, 48, 1.6, .6), LEAP, .95, 0, .5); mu.put(horn(N('D3'), .8), LEAP, .22, -.2, .5); mu.put(horn(N('A3'), .7), LEAP, .16, -.1, .5)
mu.put(pad([N(x) for x in ('D4', 'A4', 'E5', 'A5')], 2.5, 1, .45), LEAP + .12, .15, .2, .7); mu.put(pad([N('D2'), N('A2')], 2.3, 1, .5), LEAP + .1, .17, 0, .3)
for t in (5.86, 6.04, 6.60, 6.78): mu.put(drum(1, 44, .5, .05), t, .50 if t in (5.86, 6.60) else .34, 0, .1)                    # a heart
for bar, (low, chord, run_, tune) in enumerate((('Bb1', 'F3 Bb3 D4', 'Bb3 D4 F4 D4 Bb3 D4 F4 D4', (('F4', 0, 1.9), ('D4', 2, .9), ('F4', 3, .95))), ('C2 G3 C4 E4'.split()[0:1] + ['G3 C4 E4', 'C4 E4 G4 E4 C4 E4 G4 E4', (('G4', 0, 1.9), ('E4', 2, .9), ('G4', 3, .95))]),
                                                 ('D2', 'F#3 A3 D4', 'D4 F#4 A4 F#4 D4 F#4 A4 F#4', (('A4', 0, 1.9), ('F#4', 2, .9), ('A4', 3, .95))))):
    b = 17 + bar * 4; strings(b, run_.split(), .12, .7); mu.put(bow(N(low), B * 3.9, 1, .35), at(b), .36, 0, .2); mu.put(bow(N(low) * 2, B * 3.9, 1, .35), at(b), .22, .1, .2)
    for n in chord.split(): mu.put(horn(N(n), B * 3.7), at(b), .085, .25, .4)
    for n, q, L in tune: mu.put(horn(N(n), B * L), at(b + q), .30, -.15, .45); mu.put(horn(N(n) / 2, B * L), at(b + q), .13, -.3, .4)
    for q in range(4):
        for o, k in ((0, 1.), (.5, .42), (.75, .55)): mu.put(drum(1, 60 if q % 2 == 0 else 74, .6, .4), at(b + q + o), .38 * k * (1.2 if q == 0 else .85), 0, .22)       # the beat of a gallop
e = at(29)
for n, k in (('D2', .30), ('D3', .16), ('A3', .10), ('F#4', .09)): mu.put(bow(N(n), 1.9, 1, .4), e, k, 0, .4)
for n, k in (('D3', .12), ('A3', .11), ('D4', .13), ('F#4', .12), ('D5', .28)): mu.put(horn(N(n), 1.25), e, k, -.1, .55)
mu.put(drum(1, 46, 1.8, .7), e, .95, 0, .5); mu.put(drum(1, 60, 1.2, .5), e + B * 2, .30, 0, .5)

a, b = shelf(fx.done(1.0, 1.), 120, .6, 1500, .6), shelf(mu.done(2.4, 1.), 105, .5, 1500, .9); y = a[:int(END * SR)] * .52 + b[:int(END * SR)] * .58
y = np.tanh(y * .95); f = np.ones(len(y)); m = int(.75 * SR); f[-m:] = np.cos(np.linspace(0, np.pi / 2, m)) ** 1.3; f[:480] = np.linspace(0, 1, 480); y *= f[:, None]
save(OUT, y / np.abs(y).max() * .80); print('length', len(y) / SR, 'rms', np.sqrt((y ** 2).mean()).round(3))
for s in range(0, 14): print(s, 'meadow', np.sqrt((a[s * SR:(s + 1) * SR] ** 2).mean()).round(3), 'music', np.sqrt((b[s * SR:(s + 1) * SR] ** 2).mean()).round(3))
