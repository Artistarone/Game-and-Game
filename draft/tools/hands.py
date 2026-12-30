# hands.py <program> <out folder> <w> <h> : starts the program on its own screen, presses real keys, moves a real mouse, takes pictures of the screen
import os, subprocess, sys, time
prog, out, w, h = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); os.makedirs(out, exist_ok=True); D = os.environ.get('SCREEN', ':77')
x = subprocess.Popen(['Xvfb', D, '-screen', '0', f'{w}x{h}x24', '-nolisten', 'tcp'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.2)
env = dict(os.environ, DISPLAY=D, VK_ICD_FILENAMES='/usr/share/vulkan/icd.d/lvp_icd.json', HOME='/home/user/film/home', LOG='1')
for k in ('ROBOT', 'OUT', 'AT'): env.pop(k, None)
g = subprocess.Popen([prog, '--audio-driver', 'Dummy', '--resolution', f'{w}x{h}'] + sys.argv[5:], env=env, stdout=open(f'{out}/log.txt', 'w'), stderr=subprocess.STDOUT)
from Xlib import display, X, XK
from Xlib.ext import xtest
d = display.Display(D); code = lambda k: d.keysym_to_keycode(XK.string_to_keysym(k)); t0 = time.time()
def key(k, on): xtest.fake_input(d, X.KeyPress if on else X.KeyRelease, code(k)); d.sync()
def mouse(dx, dy): xtest.fake_input(d, X.MotionNotify, 1, X.CurrentTime, X.NONE, dx, dy); d.sync()
def shot(n): subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'x11grab', '-video_size', f'{w}x{h}', '-i', D, '-frames:v', '1', f'{out}/{n}.png']); print(n, round(time.time() - t0, 1), flush=True)
try: exec(open(os.environ['PLAN']).read())
finally:
    time.sleep(.3); g.terminate(); time.sleep(.8); g.poll() is None and g.kill(); x.terminate(); print(open(f'{out}/log.txt').read()[-1500:])
