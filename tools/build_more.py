"""Builds sideman/sounds/rhodes.json, tamb.json and guiro.json.

Get the recordings:
  the Rhodes: https://github.com/sfzinstruments/jlearman.jRhodes3d (CC BY 4.0)
  the percussion: https://github.com/sgossner/VCSL (CC0), Idiophones/Struck Idiophones: "Tambourine 3 - Legacy" and "Guiro", the wav files named below
Run: python3 tools/build_more.py jlearman.jRhodes3d-master/jRhodes3d-mono percussion-wavs sideman/sounds
Needs numpy and ffmpeg.
"""
import base64, glob, json, os, subprocess, sys
import numpy as np

SR = 44100

def read(f):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').astype(float)

def mp3(x, kbps):
    return base64.b64encode(subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', '-f', 'mp3', '-'],
                            input=x.astype('<f4').tobytes(), capture_output=True, check=True).stdout).decode()

def trim(x, secs, fade):
    s = max(0, int(np.argmax(abs(x) > 0.03*abs(x).max())) - 60); x = x[s:s + int(SR*secs)].copy(); n = min(len(x), int(SR*fade)); x[-n:] *= np.linspace(1, 0, n)**2
    return x*0.9/abs(x).max()

def save(notes, path):
    json.dump(dict(notes=notes), open(path, 'w'), separators=(',', ':')); print(path, len(notes), os.path.getsize(path)//1024, 'KB')

def rhodes(folder):
    for m in (45, 50, 55, 59, 62, 65, 71, 76, 81, 86):
        files = {int(f[-6]): f for f in glob.glob(f'{folder}/A_{m:03d}__*.flac')}  # 1 is the hardest touch, 5 the softest
        for take, want in (('hard', (1, 2)), ('mid', (3, 4)), ('soft', (5,))):
            x = trim(read(next(files[k] for k in want if k in files)), 4.5, 0.5)
            y = x[int(SR*0.3):int(SR*2)]; S = abs(np.fft.rfft(y*np.hanning(len(y)), 2**20)); f = np.fft.rfftfreq(2**20, 1/SR); g = 440*2**((m - 69)/12); b = (f > g*0.97) & (f < g*1.03)
            cents = 1200*np.log2((f[b]*S[b]**2).sum()/(S[b]**2).sum()/g)
            yield dict(m=round(m + cents/100, 3), take=take, rms=round(float(np.sqrt((x[:int(SR*0.4)]**2).mean())), 4), mp3=mp3(x, 72))

def hits(folder, takes):
    return [dict(m=60, take=take, rms=1, mp3=mp3(trim(read(f'{folder}/{name}.wav'), 1.2, 0.1), 96)) for take, names in takes.items() for name in names]

if __name__ == '__main__':
    keys, perc, out = sys.argv[1:4]
    save(list(rhodes(keys)), f'{out}/rhodes.json')
    save(hits(perc, dict(down=['tambourine_down_rr1', 'tambourine_down_rr2'], up=['tambourine_up_rr1', 'tambourine_up_rr2'])), f'{out}/tamb.json')
    save(hits(perc, dict(scrape=['Guiro_Fast_rr1_Mid', 'Guiro_Med_rr1_Mid'], tick=['Guiro_Hit_rr1_Mid', 'Guiro_Hit_rr2_Mid'])), f'{out}/guiro.json')
