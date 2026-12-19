"""Checks the fast single-FFT PSF against the original "two-step" method.

Reference (the original two-step method):
  1. exact Rayleigh-Sommerfeld spherical wave from a point at distance Z,
  2. multiply by thin-lens phase and pupil,
  3. angular-spectrum propagation to the retina,
  4. intensity |E|^2.
Run:  python -m pytest tests   (or just: python tests/test_physics.py)
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from eyesim import Eye, Glasses, psf, power_matrix, matrix_to_rx, effective_power  # noqa: E402

LAM = 550e-9


def reference_psf(P_extra, d, Z, D, slit=None, N=2048, dx=None):
    """Brute-force two-step propagation in an air-filled eye (n = 1).

    The eye lens is an *aberration-free* lens that focuses a point at Z exactly
    onto the retina, times a small quadratic phase for the eye's error P_extra.
    (A purely quadratic 1/d lens, as in the original script, adds ~0.03 waves of spherical
    aberration of its own when combined with exact propagation.)
    """
    dx = dx or 0.5 * LAM * d / D
    c = (np.arange(N) - N // 2) * dx
    x, yi = np.meshgrid(c, c)
    y = -yi
    r = np.sqrt(Z ** 2 + x ** 2 + y ** 2)
    k = 2 * np.pi / LAM
    U = np.exp(1j * k * r) * Z / r ** 2 * (1 + 1j / (k * r)) / (1j * LAM)
    r2 = x ** 2 + y ** 2
    U *= np.exp(-1j * k * ((np.sqrt(r2 + Z ** 2) - Z) + (np.sqrt(r2 + d ** 2) - d)))
    U *= np.exp(-1j * k / 2 * (P_extra[0, 0] * x ** 2 + 2 * P_extra[0, 1] * x * y + P_extra[1, 1] * y ** 2))
    A = x ** 2 + y ** 2 <= (D / 2) ** 2
    if slit:
        A &= np.abs(y) <= slit / 2
    U *= A
    fx = np.fft.fftfreq(N, dx)
    FX, FY = np.meshgrid(fx, fx)
    kz = np.sqrt(k ** 2 - (2 * np.pi * FX) ** 2 - (2 * np.pi * FY) ** 2 + 0j)
    E = np.fft.ifft2(np.fft.fft2(np.fft.ifftshift(U)) * np.exp(1j * kz * d))
    I = np.abs(np.fft.fftshift(E)) ** 2
    # retina is inverted relative to the object; flip back to object orientation
    return np.roll(I[::-1, ::-1], 1, axis=(0, 1)), dx / d   # samples, angle per sample


def compare(P_extra, slit=None, d=0.020, Z=5.0, D=2e-3):
    ref, ang = reference_psf(P_extra, d, Z, D, slit)
    eye = Eye(rx_vertex_mm=0, n_vitreous=1.0, axial_length_m=d, pupil_mm=D * 1e3,
              slit_mm=slit * 1e3 if slit else None)
    # the reference lens is focused for distance Z, so the eye is "accommodated" by 1/Z
    s, cyl, ax = matrix_to_rx(-(P_extra + np.eye(2) / Z))
    eye.rx_sphere, eye.rx_cyl, eye.rx_axis = s, cyl, ax
    fast = psf(eye, Z, ang, wavelength=LAM, oversample=1).kernel
    n = fast.shape[0]
    c = ref.shape[0] // 2
    ref_c = ref[c - n // 2:c + n // 2 + 1, c - n // 2:c + n // 2 + 1]
    ref_c = ref_c / ref_c.sum()
    err = np.abs(ref_c - fast).sum()  # L1 distance between two distributions (0..2)
    return err, fast, ref_c


def test_matches_two_step_propagation():
    cases = {
        "perfect focus": (np.zeros((2, 2)), None),
        "1 D myopia": (1.0 * np.eye(2), None),
        "3 D myopia": (3.0 * np.eye(2), None),
        "astigmatism 0.75 D x 30": (-power_matrix(0, -0.75, 30), None),
        "2 D myopia, squinting": (2.0 * np.eye(2), 0.8e-3),
    }
    for name, (P, slit) in cases.items():
        err, _, _ = compare(P, slit)
        print(f"{name:28s} L1 difference = {err:.4f}")
        assert err < 0.03, name


def test_rx_roundtrip_and_vertex():
    for s, c, a in [(-8.25, -1.25, 10), (1.5, -0.75, 90), (-2, -2, 162)]:
        s2, c2, a2 = matrix_to_rx(power_matrix(s, c, a))
        assert np.allclose([s, c, a], [s2, c2, a2], atol=1e-6)
    eff = effective_power(power_matrix(-8.25), 0.012)[0, 0]
    assert abs(eff - (-7.5068)) < 1e-3


def test_glasses_fix_the_eye():
    eye = Eye(rx_sphere=-3.0, rx_cyl=-1.5, rx_axis=20, pupil_mm=4)
    blurry = psf(eye, 1e6, 1e-4)
    sharp = psf(eye, 1e6, 1e-4, glasses=Glasses(-3.0, -1.5, 20))
    assert np.allclose(sharp.delta, 0, atol=1e-5)
    assert sharp.kernel.max() > 10 * blurry.kernel.max()


def test_long_eye_is_myopic():
    # 1 mm longer eye in the reduced-eye model ~ 2.6 D of myopia
    eye = Eye(axial_extra_mm=1.0)
    assert 2.4 < eye.excess_power()[0, 0] < 2.8


if __name__ == "__main__":
    test_matches_two_step_propagation()
    test_rx_roundtrip_and_vertex()
    test_glasses_fix_the_eye()
    test_long_eye_is_myopic()
    print("all tests passed")
