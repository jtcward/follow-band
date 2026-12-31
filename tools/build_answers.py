"""Builds sideman/sounds/*.json: the recorded notes for the answer instruments and the strings.

Get the recordings:
  apt-get download musescore-general-soundfont-lossless && dpkg -x musescore-general-*.deb ms
  npm pack tonejs-instrument-violin tonejs-instrument-guitar-electric-wav, and unpack each in its own folder
  the Wurlitzer: https://github.com/sfzinstruments/GregSullivan.E-Pianos (download the zip and unpack it)
  the saxophone: https://github.com/GeoffreyPlitt/sunset-sax (the same way)
  the "oo" singers: https://github.com/mblackman/vocalset-vowel-voicebanks, folder source/vocalset
  the accordion: https://github.com/freepats/button-accordion-HN
  the trumpets: https://github.com/sgossner/VSCO-2-CE, folder Brass/Trumpet
  the mandolin's strings: https://github.com/sgossner/VCSL, folder Chordophones/Composite Chordophones/Strumstick/Finger
Run: python3 tools/build_answers.py ms/usr/share/sounds/sf2/MuseScore_General_Full.sf2 violin/package/wav guitar/package GregSullivan.E-Pianos-master sunset-sax-main sideman/sounds
Then: python3 tools/build_answers.py more vocalset-vowel-voicebanks/source/vocalset button-accordion-HN VSCO-2-CE/Brass/Trumpet Strumstick/Finger sideman/sounds
Needs numpy, scipy and ffmpeg. The pedal steel is made from the electric guitar's strings; the app adds the bends, slides and shake.
"""
import base64, json, os, struct, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, resample_poly, sosfilt, sosfiltfilt

SR = 44100
NAMES = 'C C# D D# E F F# G G# A A# B'.split()

def soundfont(path):
    """{sample name: (samples, midi note)}"""
    b = np.memmap(path, mode='r'); raw = lambda a, n: bytes(b[a:a+n]); ch = {}
    def walk(o, end):
        while o + 8 <= end:
            name, n = raw(o, 4), struct.unpack('<I', raw(o + 4, 4))[0]
            if name in (b'RIFF', b'LIST'): walk(o + 12, o + 8 + n)
            else: ch.setdefault(name, (o + 8, n))
            o += 8 + n + (n & 1)
    walk(0, len(b)); at, n = ch[b'shdr']; out = {}
    for k in range(n // 46):
        s = struct.unpack('<20sIIIIIBbHH', raw(at + k*46, 46))
        out[s[0].split(b'\0')[0].decode('latin1')] = (ch[b'smpl'][0] + s[1]*2, s[2] - s[1], s[6], s[3] - s[1], s[4] - s[1], s[5])
    def get(name): return np.frombuffer(raw(out[name][0], out[name][1]*2), '<i2') / 32768, out[name][2]
    get.loop = lambda name: out[name][3:]  # where its sustain loop starts and ends, and its sample rate
    return get

def level(x, ms=60):
    n = int(SR*ms/1000); return np.sqrt(np.convolve((x*x if x.ndim == 1 else (x*x).mean(1)), np.ones(n)/n, 'same')) + 1e-9

def start(x, share=0.03):
    y = abs(x) if x.ndim == 1 else abs(x).max(1); return max(0, int(np.argmax(y > share*y.max())) - int(SR*0.002))

def fades(x, a, z):
    e = np.ones(len(x)); a, z = int(a*SR), int(z*SR); e[:a] *= np.sin(np.linspace(0, np.pi/2, a))**2; e[-z:] *= np.cos(np.linspace(0, np.pi/2, z))**2
    return x*(e if x.ndim == 1 else e[:, None])

def cents(x, note):
    """how far off pitch a recording is, from the strongest of its first three harmonics"""
    x = x if x.ndim == 1 else x.mean(1); x = x[int(SR*0.3):int(SR*2.3)]; S = abs(np.fft.rfft(x*np.hanning(len(x)), 2**20)); f = np.fft.rfftfreq(2**20, 1/SR); g = 440*2**((note-69)/12); got = []
    for h in (1, 2, 3):
        b = (f > g*h*0.97) & (f < g*h*1.03); got.append((S[b].max(), 1200*np.log2((f[b]*S[b]**2).sum()/(S[b]**2).sum()/(g*h))))
    return max(got)[1]

def sticks(get, path):
    """two drumsticks knocked together for the count in: plain 16 bit samples, small enough and free of the silence an mp3 starts with"""
    out = []
    for side in 'LR':
        x = get(f'Sticks({side})')[0]; x = fades(x[start(x, 0.05):][:int(SR*0.11)].copy(), 0.0002, 0.05); x = x/abs(x).max()*0.9
        out.append(base64.b64encode((x*32767).astype('<i2').tobytes()).decode())
    json.dump(dict(rate=SR, hits=out), open(path, 'w'))

def pack(notes, kbps, path):
    out = []
    for note, soft, x, *take in notes:
        ends = take.pop() if len(take) > 1 else None
        x = x/abs(x).max()*0.9; loud = float(np.sort(level(x))[-int(SR*0.4):].mean())
        ch = 1 if x.ndim == 1 else 2
        mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', '-f', 'mp3', '-'],
                             input=x.astype('<f4').tobytes(), capture_output=True, check=True).stdout
        out.append(dict(m=round(note + cents(x, note)/100, 3), soft=soft, rms=round(loud, 4), mp3=base64.b64encode(mp3).decode(), **(dict(take=take[0]) if take and take[0] else {}), **(dict(loop=ends) if ends else {})))
    json.dump(dict(notes=out), open(path, 'w'), separators=(',', ':')); print(path, len(out), 'notes', os.path.getsize(path)//1024, 'KB')

def piano(get):
    for name in 'E2 A2 C3 E3 G3 B3 E4 G4 B4 C#5'.split():
        for layer in ('MF', 'FF'):
            l, note = get(f'Piano {layer} {name}(L)'); r, _ = get(f'Piano {layer} {name}(R)'); n = min(len(l), len(r)); x = np.stack([l[:n], r[:n]], 1)
            x = x[start(x):][:int(SR*3)]; yield note, layer == 'MF', fades(x, 0.001, 0.5)

def shift(x, by):
    """play it back a few cents (hundredths of a half step) higher"""
    n = int(len(x)/2**(by/1200)); return np.interp(np.arange(n)*2**(by/1200), np.arange(len(x)), x)

def honky(get):
    """The same grand with tacks in the hammers and its strings drifted apart: three copies a few cents off each other, brighter"""
    names = {k: n for n, k in dict(C2=48, E2=52, G2=55, B2=59, D3=62, G3=67, B3=71, E4=76, G4=79, B4=83, F5=89).items()}
    for k, (note, name) in enumerate(sorted(names.items())):
        for layer in ('MF', 'FF'):
            l, got = get(f'Piano {layer} {name}(L)'); r, _ = get(f'Piano {layer} {name}(R)'); assert got == note, (name, got)
            x = resample_poly(l[:min(len(l), len(r))] + r[:min(len(l), len(r))], 2, 1)[start(l)*2:][:int(SR*6.4)]  # doubled, so the shift stays clean
            wide = 6 + 2*((k*5) % 4)/3; a, b, c = x, shift(x, wide), shift(x, -wide*0.8); n = min(map(len, (a, b, c)))
            x = resample_poly(a[:n]*0.8 + b[:n] + c[:n]*0.7, 1, 2)
            x = sosfilt(butter(2, 130, 'highpass', fs=SR, output='sos'), x); x += 1.1*sosfiltfilt(butter(1, [1800, 6500], 'bandpass', fs=SR, output='sos'), x)
            x += 0.75*sosfiltfilt(butter(1, 3500, 'highpass', fs=SR, output='sos'), x)*np.exp(-np.arange(len(x))/(SR*0.03))  # the tack
            yield note, layer == 'MF', fades(x[:int(SR*2.6)], 0.001, 0.6)

def wurli(folder):
    """Struck hard, where a Wurlitzer barks, through a little warm amp"""
    soft = dict(b2f=47, e3f=52, ab3f=56, db4f=61, ab4f=68, db5f=73, g5f=79); hard = dict(b2ff=47, e3ff=52, ab3ff=56, db4ff=61, e4ff=64, g4ff=67, db5ff=73, g5ff=79)
    for name, note in [*soft.items(), *hard.items()]:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{folder}/Wurlitzer EP200/Samples/{name}.flac', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, '<f4').astype(float); x = x[start(x):][:int(SR*3)]; x = x/abs(x).max()
        x = resample_poly(np.tanh(1.4*resample_poly(x, 4, 1) + 0.12), 1, 4)[:len(x)]; x = sosfilt(butter(1, 60, 'highpass', fs=SR, output='sos'), x)
        yield note, name in soft, fades(x, 0.001, min(0.5, len(x)/SR*0.4))

def bells(get):
    """Soft bell keys: a tine electric piano with the wooden knock of a marimba mallet at the front"""
    def ring(name, fall):  # these recordings are cut short and meant to be looped while they fade
        x, note = get(name); a, b, sr = get.loop(name); n = int(sr*4); one = x[a:b]
        if fall and len(x) < n: x = np.concatenate([x[:b], np.tile(one, n//len(one) + 1)[:n - b]*np.exp(-np.arange(n - b)/(sr*fall))])
        return resample_poly(x, SR//sr, 1), note
    knocks = [('Marimba C5', 60), ('Marimba F#5', 66), ('Marimba C6', 72), ('Marimba F#6', 78), ('Marimba C7', 84)]
    for name in ('Rhodes C5', 'Rhodes G5', 'Rhodes C6', 'Rhodes G6', 'Rhodes C7', 'Rhodes G7'):
        x, note = ring(name, 0.9); x = x[start(x):][:int(SR*3)]; x = x/abs(x).max()
        who, base = min(knocks, key=lambda k: abs(k[1] - note)); y, _ = get(who); y = y[start(y):]; y = shift(y, 100*(note - base)); y = y/abs(y).max()
        n = min(len(x), len(y)); x[:n] += 0.55*y[:n]; x = x*np.exp(-np.arange(len(x))/(SR*1.5))
        x = sosfilt(butter(1, 5500, 'lowpass', fs=SR, output='sos'), x); yield note, False, fades(x, 0.0015, 0.8)

def sax(folder):
    """An alto, every other key: a soft take, a strong one, and a second strong one with a growl at the front. Left as uneven as it was played"""
    for m in range(57, 81, 2):
        name = NAMES[m % 12].replace('#', 's') + str(m//12 - 1)
        def read(path): return wavfile.read(f'{folder}/samples/{path}.wav')[1].astype(float)/32768
        for take, x, long in (('soft', read(name + '_soft_1'), 1.7), ('plain', read(name + '_plain_1'), 2.9), ('grit', None, 1.4)):
            if x is None:
                x, g = read(name + '_plain_2'), read('grit/' + name + '_plain_2'); n = min(len(x), len(g)); e = g[:n]; x = x[:n] + e*0.45*abs(x).max()/abs(e).max()
            x = x[start(x, 0.04):][:int(SR*long)]; yield m, take == 'soft', fades(x, 0.001, 0.25), take

def fiddle(folder):
    for name in 'G3 A3 C4 E4 G4 A4 C5 E5 G5 A5 C6'.split():
        sr, x = wavfile.read(f'{folder}/{name}.wav'); assert sr == SR
        x = x.astype(float); x = x.mean(1) if x.ndim > 1 else x; x = x/abs(x).max()
        x = sosfilt(butter(2, 150, 'highpass', fs=SR, output='sos'), x); x = x[start(x, 0.1):][:int(SR*3.2)]
        e = level(x, 160); x = x*np.minimum(4, (np.median(e)/e)**0.9)  # some of these players swell slowly: bring every note in promptly
        x += 0.45*sosfiltfilt(butter(1, [2200, 4800], 'bandpass', fs=SR, output='sos'), x) - 0.25*sosfiltfilt(butter(1, [350, 700], 'bandpass', fs=SR, output='sos'), x)
        note = NAMES.index(name[:-1]) + 12*int(name[-1]) + 12; yield note, False, fades(x, 0.012, 0.4)

def strings(get):
    for part, name, v in [('Violas', 'E2', 'v1'), ('Violas', 'G2', 'v1'), ('Violas', 'B2', 'v1'), ('Violins', 'D3', 'v1'), ('Violins', 'F#3', 'v1'), ('Violins', 'A3', 'v1'), ('Violins', 'C4', 'v1'), ('Violins', 'E4', 'v1')]:
        l, note = get(f'{part}_{name}_{v}L'); r, _ = get(f'{part}_{name}_{v}R'); n = min(len(l), len(r)); x = np.stack([l[:n], r[:n]], 1)
        x = x[start(x, 0.1):][:int(SR*5)]; e = level(x, 300); x = x*np.minimum(3, (np.median(e)/e)**0.7)[:, None]
        yield note, False, fades(x, 0.12, 0.5)

def steel(folder):
    """Real electric guitar strings without the pick: only the ringing part of each, held up by a volume pedal and rounded off at the top"""
    for name in 'Fs3 A3 C4 Ds4 Fs4 A4 C5 Ds5 Fs5 A5 C6'.split():
        sr, x = wavfile.read(f'{folder}/{name}.wav'); assert sr == SR
        x = x.astype(float); x = x.mean(1) if x.ndim > 1 else x; x = x/abs(x).max(); x = x[start(x, 0.05):][int(SR*0.16):]
        x = sosfiltfilt(butter(2, 110, 'highpass', fs=SR, output='sos'), x)
        x = sosfiltfilt(butter(1, 2600, 'lowpass', fs=SR, output='sos'), x)      # twice through: a soft slope, no edge
        e = level(x, 90); x = x*np.minimum(12, (e.max()/e)**0.85); x /= abs(x).max()
        note = NAMES.index(name[:-1].replace('s', '#')) + 12*int(name[-1]) + 12; yield note, False, fades(x[:int(SR*4)], 0.03, 0.8)

def read(path, ch=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<f4').astype(float); return x if ch == 1 else x.reshape(-1, ch)

def around(x, a, b, fade):
    """Make a held note go round without a seam: b is moved to where the wave lines up best with a, and the last stretch before b melts into
    the stretch before a. Returns the note, a little past b, and where the loop starts and ends in seconds"""
    a, b, f = int(a*SR), int(b*SR), int(fade*SR); one = x if x.ndim == 1 else x.mean(1); head = one[a-f:a]; best = (-2, b)
    for e in range(b - int(SR*0.12), b + 1):
        y = one[e-f:e:4]; r = (y*head[::4]).sum()/np.sqrt((y*y).sum()*(head[::4]**2).sum()); best = max(best, (r, e))
    r, b = best; u = np.linspace(0, 1, f); w = 1/np.sqrt(u*u + (1-u)**2 + 2*u*(1-u)*max(r, 0)); u, w = (u, w) if x.ndim == 1 else (u[:, None], w[:, None])
    y = x[:b].copy(); y[b-f:b] = (x[b-f:b]*(1-u) + x[a-f:a]*u)*w
    return np.concatenate([y, x[a:a+int(SR*0.08)]]), [round(a/SR, 5), round(b/SR, 5)], r

def track(x, lo, hi):
    """the pitch every 5 thousandths of a second, as the length of one wave in samples (0 where unsure)"""
    out = []; w = int(3.2*SR/lo)
    for k in range(0, len(x) - 2*w, SR//200):
        y = x[k:k+2*w]; y = y - y.mean(); n = 2**int(np.ceil(np.log2(4*w))); a = np.fft.irfft(abs(np.fft.rfft(y*np.hanning(len(y)), n))**2); b = np.fft.irfft(abs(np.fft.rfft(np.hanning(len(y)), n))**2)
        r = a[:w]/(b[:w] + 1e-9)/(a[0]/b[0] + 1e-12); s, e = int(SR/hi), int(SR/lo); q = s + int(np.argmax(r[s:e])); d = r[q-1] - 2*r[q] + r[q+1]
        out.append(q + (r[q-1] - r[q+1])/(2*d) if r[q] > 0.85 and d < 0 else 0)
    return np.array(out)

def resing(x, base, note, seed):
    """Moves one held voice to another note and keeps the shape of the mouth: every wave is lifted out whole and laid down again closer together
    or further apart. The pitch is steadied to what a studio singer holds, with a slow drift left in"""
    f = 440*2**((base - 69)/12); t = track(x, f*0.84, f*1.19); good = t[t > 0]; t = np.interp(np.arange(len(x)), np.nonzero(t)[0]*(SR//200) + int(3.2*SR/(f*0.84)), good)
    low = sosfiltfilt(butter(2, f*1.4, 'lowpass', fs=SR, output='sos'), x); marks = [int(t[0]) + int(np.argmax(low[int(t[0]):int(2*t[0])]))]
    while marks[-1] + 2.5*t[marks[-1]] < len(x):
        p = t[marks[-1]]; a = marks[-1] + int(p*0.85); marks.append(a + int(np.argmax(low[a:marks[-1] + int(p*1.15) + 1])))
    marks = np.array(marks); rnd = np.random.default_rng(seed); drift = np.interp(np.arange(len(x)), np.linspace(0, len(x), 14), rnd.normal(0, 4, 14))
    out = np.zeros(len(x) + SR//10); at = float(marks[1]); gap = SR/(440*2**((note - 69)/12))
    while at < marks[-2]:
        m = marks[np.argmin(abs(marks - at))]; h = int(t[m]); own = 1200*np.log2(np.median(t)/t[m]); at += gap*2**(-(drift[int(at)] + 0.25*np.clip(own, -40, 40))/1200)
        if m - h < 0 or m + h > len(x): continue
        c = int(at); q = max(0, h - c); out[c-h+q:c+h] += (x[m-h:m+h]*np.hanning(2*h))[q:]
    return out[int(marks[1]) + int(gap*2):int(marks[-2]) - int(gap*2)]

def oohs(folder):
    """Two close-up voices for every note, as on a record where the singers double each part: no hall, no choir. Straight tones sung on "oo"
    by the tenors and the countertenor of VocalSet, with a woman's voice doubling the top"""
    m2, m7, m9, f8 = ('m2', 64.79), ('m7', 64.84), ('m9', 71.34), ('f8', 72.31)
    plan = {57: (m7, m2), 60: (m7, m2), 63: (m7, m2), 66: (m9, m2), 69: (m9, m7), 72: (m9, f8), 75: (m9, f8)}
    for note, pair in plan.items():
        for take, (who, base) in zip('ab', pair):
            x = read(f'{folder}/{who}_long_straight_u.wav'); x = x/abs(x).max(); e = level(x, 200); best = (0, 0)
            for k in range(int(SR*0.8), max(int(SR*0.8) + 1, len(x) - int(SR*4.4)), SR//10):  # the stretch that is on the note, and steadiest
                t = track(x[k:k+int(SR*4.2):], 440*2**((base - 69)/12)*0.84, 440*2**((base - 69)/12)*1.19); best = max(best, ((t > 0).mean() - 0.004*np.std(1200*np.log2(t[t > 0]/np.median(t[t > 0]))) if (t > 0).any() else 0, k))
            y = resing(x[best[1]:best[1]+int(SR*4.2)], base, note, note*2 + (take == 'b'))
            e = level(y, 120); y = y*np.minimum(4, np.median(e)/e)**0.85
            y = sosfilt(butter(2, 170, 'highpass', fs=SR, output='sos'), y); y = y - 0.35*sosfiltfilt(butter(1, [230, 420], 'bandpass', fs=SR, output='sos'), y) + 0.9*sosfiltfilt(butter(1, [2200, 9000], 'bandpass', fs=SR, output='sos'), y)
            y = y[:int(SR*3.7)]; z = len(y)/SR; y, ends, r = around(y, 0.75, z - 0.12, 0.1); print(' ', note, who, 'from', round(best[1]/SR, 1), 'loop', ends, round(r, 2))
            yield note, False, y*np.minimum(1, np.arange(len(y))/(SR*0.004)), take, ends

def accordion(folder):
    for name, note in [('B3', 47), ('D4', 50), ('F#4', 54), ('A4', 57), ('C5', 60), ('E5', 64), ('G5', 67), ('B5', 71), ('D6', 74), ('G6', 79)]:
        x = read(f'{folder}/Button Accordion HN {name}.flac'); x = x/abs(x).max(); x = x[start(x, 0.1):]; z = len(x)/SR
        e = level(x, 120); x = x*np.minimum(2, (np.median(e)/e)**0.8); x, ends, r = around(x, 0.5, min(z - 0.12, 1.75), 0.22); print(' ', name, 'loop', ends, round(r, 2))
        yield note, False, x*np.minimum(1, np.arange(len(x))/(SR*0.01)), None, ends

def trumpet(folder):
    """One player holding each note straight, at an even strength, so that one note can melt into the next. The app draws the tongue, slurs and shake"""
    for name, note in [('F2', 53), ('A2', 57), ('C3', 60), ('D#3', 63), ('G3', 67), ('A#3', 70), ('D4', 74), ('F4', 77), ('A4', 81)]:
        x = read(f'{folder}/sus/Sum_SHTrumpet_sus_{name}_v3_rr1.wav'); x = x/abs(x).max(); x = x[start(x, 0.06):][:int(SR*3.4)]
        e = level(x, 90); x = x*np.minimum(2.5, (np.median(e)/e)**0.8); x = sosfilt(butter(2, 140, 'highpass', fs=SR, output='sos'), x); yield note, False, fades(x, 0.001, 0.3)

def mandolin(folder):
    """No free recording of a mandolin was found, so it is built the way one is strung: every note is two real steel strings side by side, a
    few cents and a few thousandths of a second apart, from a small three-string strumstick. They are played back a fourth higher, which also
    shrinks the body, with the click of a pick and a mandolin's quick fade"""
    src = {55: 'Str1_Main_G2', 57: 'Str2_Main_A2', 59: 'Str2_Main_B2', 62: 'Str2_Main_D3', 64: 'Str3_Main_E3', 67: 'Str3_Main_G3', 69: 'Str3_Main_A3', 71: 'Str3_Main_B3', 74: 'Str3_Main_D4', 76: 'Str3_Main_E4', 78: 'Str3_Main_F#4', 81: 'Str3_Main_A4'}
    for k, (base, name) in enumerate(src.items()):
        a, b = [read(f'{folder}/Strumstick_Finger_{name}_{v}_rr1.wav') for v in ('vl3', 'vl2')]; a, b = [x[start(x, 0.1):][:int(SR*3.5)] for x in (a, b)]; a, b = a/abs(a).max(), b/abs(b).max()
        for soft in (False, True):
            wide = 5 + (k*3) % 4; x, y = shift(b if soft else a, 500), shift(a, 500 + wide); y = np.concatenate([np.zeros(int(SR*(0.004 + 0.002*(k % 3)))), y])*(0.55 if soft else 0.8)
            n = min(len(x), len(y), int(SR*2)); x = x[:n] + y[:n]; s = np.arange(n)/SR
            x = sosfilt(butter(2, 190, 'highpass', fs=SR, output='sos'), x); band = lambda lo, hi: sosfilt(butter(1, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
            x = x + 0.5*band(420, 650) + (0.5 if soft else 0.8)*band(1800, 4500) + 0.6*band(3500, 9000)*np.exp(-s/0.02)
            x = np.tanh(2.6*x/abs(x).max())  # rounds off the sharpest picks
            x = x*np.exp(-s/(0.95 if base < 70 else 0.6)); yield base + 5, soft, fades(x, 0.0008, 0.5)

def more(choir, squeeze, brass, strings, out):
    pack(oohs(choir), 72, f'{out}/oohs.json'); pack(accordion(squeeze), 80, f'{out}/accordion.json')
    pack(trumpet(brass), 72, f'{out}/trumpet.json'); pack(mandolin(strings), 72, f'{out}/mandolin.json')

if __name__ == '__main__' and sys.argv[1] == 'more': more(*sys.argv[2:7])
elif __name__ == '__main__':
    get, folder, guitar, keys, horn, out = soundfont(sys.argv[1]), *sys.argv[2:7]; os.makedirs(out, exist_ok=True)
    pack(piano(get), 112, f'{out}/piano.json'); pack(fiddle(folder), 96, f'{out}/fiddle.json')
    pack(strings(get), 112, f'{out}/strings.json'); pack(steel(guitar), 72, f'{out}/steel.json')
    sticks(get, f'{out}/sticks.json'); pack(honky(get), 72, f'{out}/honky.json'); pack(wurli(keys), 72, f'{out}/wurli.json'); pack(bells(get), 72, f'{out}/bells.json'); pack(sax(horn), 64, f'{out}/sax.json')
