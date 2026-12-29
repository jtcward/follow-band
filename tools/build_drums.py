"""Builds drums.json (the real-drum kit the app loads) from the AVL Drumkits soundfonts.

Get the soundfonts:  apt-get download avldrums.lv2-soundfont && dpkg -x avldrums*.deb avl
Run:                 python3 tools/build_drums.py avl/usr/share/sounds/sf2 drums.json
Needs numpy and scipy. Samples (c) Glen MacArthur, CC BY-SA 3.0.
"""
import base64, io, json, struct, sys, wave
import numpy as np
from scipy.signal import butter, sosfilt

FILES = dict(pearl='Black_Pearl_4', zep='Red_Zeppelin_4', blonde='Blonde_Bop', rods='Blonde_Bop_HR', perc='Buskmans_Holiday')
# name in the app: (soundfont, MIDI key, which strengths to keep, longest length in seconds)
ALL = (0, 1, 2, 3, 4)
PIECES = {
    'kick_pearl': ('pearl', 36, ALL, .6), 'kick_zep': ('zep', 36, ALL, .8), 'kick_round': ('rods', 36, ALL, .7),
    'snare_pearl': ('pearl', 38, ALL, .5), 'snare_zep': ('zep', 38, ALL, .5), 'snare_blonde': ('blonde', 38, ALL, .6),
    'snare_rods': ('rods', 38, ALL, .5), 'rim': ('pearl', 37, ALL, .25),
    'hat': ('blonde', 42, ALL, .35), 'hat_hard': ('rods', 42, ALL, .35),
    'open': ('blonde', 46, (1, 2, 3, 4), .9), 'pedal': ('blonde', 44, (1, 2, 3, 4), .25),
    'ride': ('zep', 51, ALL, 1.6), 'crash': ('pearl', 49, (2, 3, 4), 2.6), 'crash_big': ('zep', 49, (2, 3, 4), 2.8),
    'tom': ('pearl', 45, (1, 2, 3, 4), .7), 'floor': ('pearl', 41, (1, 2, 3, 4), .9),
    'tom_big': ('zep', 45, (1, 2, 3, 4), .8), 'floor_big': ('zep', 41, (1, 2, 3, 4), 1.1),
    'conga': ('perc', 45, (3, 5, 6, 7, 8), .5), 'conga_low': ('perc', 41, (4, 6, 7, 8), .6), 'conga_slap': ('perc', 47, (3, 5, 6, 7), .35),
    'shaker': ('perc', 42, (2, 3, 4, 5, 6), .22), 'claves': ('perc', 48, (3, 4, 5, 8), .25),
    'tamb': ('perc', 46, (2, 3, 5, 7), .35), 'cowbell': ('pearl', 56, ALL, .4),
}

def chunks(b):
    found = {}
    def walk(o, end):
        while o + 8 <= end:
            name, n = b[o:o+4], struct.unpack('<I', b[o+4:o+8])[0]
            if name in (b'RIFF', b'LIST'): walk(o + 12, o + 8 + n)
            else: found.setdefault(name, (o + 8, n))
            o += 8 + n + (n & 1)
    walk(0, len(b))
    return found

def notes(path):
    """{midi key: [samples, softest first]} for the first preset of a soundfont"""
    b = open(path, 'rb').read(); ch = chunks(b)
    def recs(name, fmt):
        o, n = ch[name]; s = struct.calcsize(fmt)
        return [struct.unpack(fmt, b[o+k*s:o+k*s+s]) for k in range(n // s)]
    head, inst = recs(b'shdr', '<20sIIIIIBbHH'), recs(b'inst', '<20sH')
    pbag, pgen, ibag, igen = (recs(n, '<HH') for n in (b'pbag', b'pgen', b'ibag', b'igen'))
    phdr = recs(b'phdr', '<20sHHHIII'); base = ch[b'smpl'][0]; out = {}
    for z in range(phdr[0][3], phdr[1][3]):
        g = dict(pgen[pbag[z][0]:pbag[z+1][0]])
        if 41 not in g: continue
        for y in range(inst[g[41]][1], inst[g[41]+1][1]):
            h = dict(igen[ibag[y][0]:ibag[y+1][0]])
            if 53 not in h: continue
            s = head[h[53]]; assert s[5] == 44100
            key = h.get(43, g.get(43)) & 255; vel = h.get(44, g.get(44, 0)) & 255
            out.setdefault(key, []).append((vel, np.frombuffer(b[base+s[1]*2:base+s[2]*2], '<i2') / 32768))
    return {k: [x for _, x in sorted(v, key=lambda p: p[0])] for k, v in out.items()}

def clean(x, longest, kick):
    x = x - x.mean()
    on = max(0, int(np.argmax(np.abs(x) > .03 * np.abs(x).max())) - 44)  # every hit starts exactly 1 ms in
    x = x[on:on + int(longest * 44100)].copy()
    if kick:  # keep the beater audible on small speakers, drop rumble below hearing
        x = sosfilt(butter(2, 32, 'high', fs=44100, output='sos'), x)
        x = x + 1.2 * sosfilt(butter(1, 1800, 'high', fs=44100, output='sos'), x)
    x[:20] *= np.linspace(0, 1, 20)
    tail = int(len(x) * .35); x[-tail:] *= np.cos(np.linspace(0, np.pi / 2, tail)) ** 2
    return x * .89 / np.abs(x).max()

def wav(x):
    f = io.BytesIO()
    with wave.open(f, 'wb') as w:
        w.setparams((1, 2, 44100, 0, 'NONE', '')); w.writeframes((x * 32767).astype('<i2').tobytes())
    return base64.b64encode(f.getvalue()).decode()

if __name__ == '__main__':
    src, dest = sys.argv[1:3]; fonts = {k: notes(f'{src}/{f}_LV2.sf2') for k, f in FILES.items()}; drums = {}
    for name, (font, key, keep, longest) in PIECES.items():
        hits = [clean(fonts[font][key][i], longest, name.startswith('kick')) for i in keep]
        # rms of the first 100 ms, so the app can play every recording at an even loudness
        drums[name] = [{'rms': round(float(np.sqrt((x[:4410] ** 2).mean())), 4), 'wav': wav(x)} for x in hits]
    json.dump({'credit': 'AVL Drumkits by Glen MacArthur, CC BY-SA 3.0 (creativecommons.org/licenses/by-sa/3.0). Trimmed, levelled, kick EQ added.', 'drums': drums}, open(dest, 'w'))
