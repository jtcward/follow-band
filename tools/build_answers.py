"""Builds sideman/sounds/*.json: the recorded notes for the answer instruments and the strings.

Get the recordings:
  apt-get download musescore-general-soundfont-lossless && dpkg -x musescore-general-*.deb ms
  npm pack tonejs-instrument-violin tonejs-instrument-guitar-electric-wav, and unpack each in its own folder
Run: python3 tools/build_answers.py ms/usr/share/sounds/sf2/MuseScore_General_Full.sf2 violin/package/wav guitar/package sideman/sounds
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
        out[s[0].split(b'\0')[0].decode('latin1')] = (ch[b'smpl'][0] + s[1]*2, s[2] - s[1], s[6])
    return lambda name: (np.frombuffer(raw(out[name][0], out[name][1]*2), '<i2') / 32768, out[name][2])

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
    get, folder, guitar, out = soundfont(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]; os.makedirs(out, exist_ok=True)
    pack(piano(get), 112, f'{out}/piano.json'); pack(fiddle(folder), 96, f'{out}/fiddle.json')
    pack(strings(get), 112, f'{out}/strings.json'); pack(steel(guitar), 96, f'{out}/steel.json')
