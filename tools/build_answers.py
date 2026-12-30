"""Builds sideman/sounds/*.json: the recorded notes for the answer instruments and the strings.

Get the recordings:
  apt-get download musescore-general-soundfont-lossless && dpkg -x musescore-general-*.deb ms
  npm pack tonejs-instrument-violin tonejs-instrument-guitar-electric-wav, and unpack each in its own folder
  the Wurlitzer: https://github.com/sfzinstruments/GregSullivan.E-Pianos (download the zip and unpack it)
  the saxophone: https://github.com/sfzinstruments/MTG.SoloSax (the same way)
Run: python3 tools/build_answers.py ms/usr/share/sounds/sf2/MuseScore_General_Full.sf2 violin/package/wav guitar/package GregSullivan.E-Pianos-master MTG.SoloSax-master sideman/sounds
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

def pack(notes, kbps, path):
    out = []
    for note, soft, x in notes:
        x = x/abs(x).max()*0.9; loud = float(np.sort(level(x))[-int(SR*0.4):].mean())
        ch = 1 if x.ndim == 1 else 2
        mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', '-f', 'mp3', '-'],
                             input=x.astype('<f4').tobytes(), capture_output=True, check=True).stdout
        out.append(dict(m=round(note + cents(x, note)/100, 3), soft=soft, rms=round(loud, 4), mp3=base64.b64encode(mp3).decode()))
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
    """A tenor, soft and strong, a little rounder at the top the way a ribbon microphone hears it"""
    for k in (11, 14, 17, 20, 23, 26, 29, 32):
        for layer in 'pf':
            raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{folder}/MTG Solo Saxophones/Samples/ten_{layer}_{k:02d}.flac', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
            x = np.frombuffer(raw, '<f4').astype(float); x = sosfilt(butter(2, 90, 'highpass', fs=SR, output='sos'), x); x = x[start(x, 0.08):][:int(SR*3)]
            e = level(x, 200); x = x*np.minimum(2.5, (np.median(e)/e)**0.7)  # hold every note as steady as the next
            x += 0.3*sosfiltfilt(butter(1, [300, 900], 'bandpass', fs=SR, output='sos'), x); x = sosfilt(butter(1, 5200, 'lowpass', fs=SR, output='sos'), x)
            yield 43 + k, layer == 'p', fades(x, 0.006, 0.4)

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
    """Real electric guitar strings, treated the way a pedal steel player's rig does: bright pickup, clean amp, and a foot on the volume pedal"""
    for name in 'Fs3 A3 C4 Ds4 Fs4 A4 C5 Ds5 Fs5 A5 C6'.split():
        sr, x = wavfile.read(f'{folder}/{name}.wav'); assert sr == SR
        x = x.astype(float); x = x.mean(1) if x.ndim > 1 else x; x = x/abs(x).max(); x = x[start(x, 0.05):]
        x = sosfiltfilt(butter(2, 110, 'highpass', fs=SR, output='sos'), x)
        e = level(x, 50); x = x*np.minimum(9, (e.max()/e)**0.62); x /= abs(x).max()                # the volume pedal holds the note up as the string dies
        high = sosfiltfilt(butter(1, 1500, 'highpass', fs=SR, output='sos'), x)
        x = resample_poly(np.tanh(1.7*resample_poly(x + 1.6*high, 4, 1) + 0.25), 1, 4)[:len(x)]        # treble up, into a warm clean amp
        x = sosfiltfilt(butter(2, [120, 6000], 'bandpass', fs=SR, output='sos'), x)
        x += 0.5*sosfiltfilt(butter(1, [1900, 3800], 'bandpass', fs=SR, output='sos'), x)
        note = NAMES.index(name[:-1].replace('s', '#')) + 12*int(name[-1]) + 12; yield note, False, fades(x[:int(SR*3.6)], 0.004, 0.8)

if __name__ == '__main__':
    get, folder, guitar, keys, horn, out = soundfont(sys.argv[1]), *sys.argv[2:7]; os.makedirs(out, exist_ok=True)
    pack(piano(get), 112, f'{out}/piano.json'); pack(fiddle(folder), 96, f'{out}/fiddle.json')
    pack(strings(get), 112, f'{out}/strings.json'); pack(steel(guitar), 96, f'{out}/steel.json')
    pack(honky(get), 72, f'{out}/honky.json'); pack(wurli(keys), 72, f'{out}/wurli.json'); pack(bells(get), 72, f'{out}/bells.json'); pack(sax(horn), 72, f'{out}/sax.json')
