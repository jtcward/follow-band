"""Makes sideman/brushed.webp: brushed-metal grain, laid over a red gradient in the page with an overlay blend.
Side-to-side hairlines of several lengths, seamless in both directions. Needs numpy and Pillow."""
import numpy as np
from PIL import Image

N = 1000  # shown at 500 px, so it is wider than the pedal and stays sharp on a phone
rng = np.random.default_rng(7)
fx, fy = np.fft.fftfreq(N)[None, :], np.fft.fftfreq(N)[:, None]


def lines(length, thick):
    """noise smeared along x by `length` px and along y by `thick` px, wrapping at the edges"""
    keep = np.exp(-2 * (np.pi * fx * length) ** 2) * np.exp(-2 * (np.pi * fy * thick) ** 2)
    x = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N))) * keep).real
    return x / x.std()


grain = 0.75 * lines(170, 0.5) + 0.5 * lines(45, 0.4) + 0.24 * lines(260, 1.4) + 0.1 * lines(300, 6)
scratch = np.clip(lines(60, 0.4) - 2.6, 0, 1.5) * 1.1  # a few brighter hairlines
v = 128 + 30 * np.tanh((grain / grain.std() + scratch) / 1.6) * 1.35
Image.fromarray(v.clip(0, 255).astype('uint8')).convert('RGB').save('sideman/brushed.webp', quality=82, method=6)
