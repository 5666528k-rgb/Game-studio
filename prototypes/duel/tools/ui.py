# PROTOTYPE - NOT FOR PRODUCTION
# Cuts the interface sheets drawn by Nano Banana 3 into the pieces the game uses (assets/ui/*.webp).
# Usage: python3 tools/ui.py <folder with frames.png, buttons.png, nades.png> ; the sheets are kept in the project files, art/ui.
import sys, os
import numpy as np
from PIL import Image
SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'ui')
os.makedirs(OUT, exist_ok=True)
# piece: sheet, rough box in 1360x765 units, width of the result (0: half of the sheet's own size)
PIECES = {
    'bar': ('frames', (40, 30, 1320, 200), 0), 'panel': ('frames', (255, 210, 1105, 412), 0), 'card': ('frames', (275, 430, 525, 735), 0), 'tray': ('frames', (585, 480, 1090, 685), 0),
    'btn': ('buttons', (60, 95, 450, 285), 0), 'btn_on': ('buttons', (485, 95, 875, 285), 0), 'btn_off': ('buttons', (910, 95, 1300, 285), 0),
    'go': ('buttons', (60, 425, 450, 655), 0),
}
sheets = {}
for name, (sheet, box, w) in PIECES.items():
    im = sheets.setdefault(sheet, Image.open(os.path.join(SRC, sheet + '.png')).convert('RGBA'))
    im = im.crop([v * 2 for v in box]); a = np.array(im.getchannel('A'))
    hard = a > (200 if sheet == 'buttons' else 90)  # the glow round a lit button stays outside the piece: the page draws its own
    ys, xs = np.where(hard); im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    k = (w or im.width / 2) / im.width; im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    im.save(os.path.join(OUT, name + '.webp'), quality=88, method=6); print(name, im.size)
