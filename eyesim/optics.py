"""
Physics core: point-spread function (PSF) of a human eye.

Model
-----
A point at distance Z sends a spherical wave to the eye. The eye lens adds a
quadratic phase, and the wave travels a distance d (in vitreous, index n) to
the retina. In the paraxial (Fresnel) approximation all quadratic phases add
up, and the whole two-step propagation reduces to *one* Fourier transform of
the "generalized pupil function":

    PSF(theta) = | FT{ A(x, y) * exp(-i k W(x, y)) } (theta / lambda) |^2

    A      : pupil aperture (circle, optionally cut by a squint slit)
    W      : wavefront error = 1/2 x^T Delta x  +  spherical aberration
    Delta  : 2x2 dioptric error matrix (defocus + astigmatism), in diopters
    theta  : angle in object space (radians)

Delta = (eye excess power) + (glasses) - (object vergence 1/Z) + accommodation.

Two consequences make this fast:

  * The steep lens phase (~60 D) cancels against the propagation phase, so we
    only have to sample the *residual* error. A sharp eye needs a tiny grid.
  * The PSF comes out directly as a function of viewing angle, which is what
    an image pixel is (pixel size / Z). No resampling step is needed.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

import numpy as np

N_VITREOUS = 1.336
# Reduced-eye model: a 60 D eye focuses at n/60 = 22.3 mm behind the lens.
AXIAL_LENGTH_M = N_VITREOUS / 60.0
REFERENCE_WAVELENGTH = 555e-9


# ---------------------------------------------------------------------------
# Prescriptions (sphere / cylinder / axis) <-> 2x2 power matrices
# ---------------------------------------------------------------------------
def power_matrix(sphere: float, cyl: float = 0.0, axis_deg: float = 0.0) -> np.ndarray:
    """Optometrist notation -> symmetric 2x2 power matrix [D].

    Coordinates: x to the right, y up, as seen by the person.
    A cylinder with axis at angle a has no power along the axis and power
    `cyl` along the perpendicular meridian (standard TABO convention).
    """
    a = np.deg2rad(axis_deg)
    nx, ny = -np.sin(a), np.cos(a)  # unit vector perpendicular to the axis
    return sphere * np.eye(2) + cyl * np.array([[nx * nx, nx * ny], [nx * ny, ny * ny]])


def matrix_to_rx(P: np.ndarray) -> tuple[float, float, float]:
    """2x2 power matrix -> (sphere, cyl, axis) in minus-cylinder form."""
    w, v = np.linalg.eigh(P)  # ascending
    s, c = w[1], w[0] - w[1]
    ax = np.rad2deg(np.arctan2(v[1, 1], v[0, 1])) % 180.0
    if abs(c) < 1e-9:
        ax = 180.0
    return float(s), float(c), float(ax if ax > 0.5 else 180.0)


def effective_power(P: np.ndarray, vertex_m: float) -> np.ndarray:
    """Power of a lens at `vertex_m` in front of the eye, referred to the eye.

    p_eff = p / (1 - v p), applied to each principal meridian. A -8.25 D
    spectacle lens at 12 mm acts like a -7.51 D contact lens.
    """
    if vertex_m == 0:
        return P.copy()
    w, v = np.linalg.eigh(P)
    w = w / (1.0 - vertex_m * w)
    return (v * w) @ v.T


def chromatic_defocus(wavelength: float) -> float:
    """Extra eye power at `wavelength` relative to 555 nm [D].

    Longitudinal chromatic aberration of the human eye (Thibos et al. 1992,
    "chromatic eye"). Blue light is focused ~0.7 D too strongly, red ~0.25 D
    too weakly.
    """
    def rx(lam):
        return 1.68524 - 633.46 / (lam * 1e9 - 214.102)
    return -(rx(wavelength) - rx(REFERENCE_WAVELENGTH))


# ---------------------------------------------------------------------------
# Eye + glasses description
# ---------------------------------------------------------------------------
@dataclass
class Glasses:
    sphere: float = 0.0
    cyl: float = 0.0
    axis: float = 180.0
    vertex_mm: float = 12.0  # 0 = contact lens

    def matrix(self) -> np.ndarray:
        return effective_power(power_matrix(self.sphere, self.cyl, self.axis), self.vertex_mm * 1e-3)


@dataclass
class Eye:
    """An eye, described the way an optometrist would.

    rx_*            The spectacle prescription that would fully correct this
                    eye (worn at rx_vertex_mm). 0/0/180 = perfect eye.
    axial_extra_mm  Extra eyeball length on top of that. Most myopia is the
                    eye being too long: +1 mm is roughly -2.7 D.
    pupil_mm        Pupil diameter. Bright day ~2-3 mm, dark ~6-8 mm.
    slit_mm         Squinting: eyelids cut the pupil to a slit of this height
                    (None = no squint). slit_angle_deg rotates the slit.
    accommodation   How many diopters the eye can add to focus close
                    (~10 D at 20 years, ~1 D at 55).
    spherical_aberration_um
                    Z(4,0) Zernike coefficient for a 6 mm pupil. Typical
                    human value ~0.1 um. Makes large pupils extra blurry.
    """
    rx_sphere: float = 0.0
    rx_cyl: float = 0.0
    rx_axis: float = 180.0
    rx_vertex_mm: float = 12.0
    axial_extra_mm: float = 0.0
    pupil_mm: float = 3.0
    slit_mm: Optional[float] = None
    slit_angle_deg: float = 0.0
    accommodation: float = 3.0
    spherical_aberration_um: float = 0.0
    axial_length_m: float = AXIAL_LENGTH_M
    n_vitreous: float = N_VITREOUS

    def excess_power(self) -> np.ndarray:
        """How much too strong the eye is [D matrix], before glasses."""
        rx = effective_power(power_matrix(self.rx_sphere, self.rx_cyl, self.rx_axis), self.rx_vertex_mm * 1e-3)
        d0 = self.axial_length_m
        d1 = d0 + self.axial_extra_mm * 1e-3
        axial = self.n_vitreous * (1.0 / d0 - 1.0 / d1)
        return -rx + axial * np.eye(2)


def residual_error(eye: Eye, distance_m: float, glasses: Optional[Glasses] = None,
                   wavelength: float = REFERENCE_WAVELENGTH, chromatic: bool = False):
    """Dioptric error matrix at the retina, plus the accommodation used.

    Positive = light focuses in front of the retina (myopic blur).
    The eye accommodates (up to its amplitude) to best focus at 555 nm.
    """
    delta = eye.excess_power() - (1.0 / distance_m) * np.eye(2)
    if glasses is not None:
        delta = delta + glasses.matrix()
    mean = 0.5 * np.trace(delta)
    acc = float(np.clip(-mean, 0.0, eye.accommodation))
    delta = delta + acc * np.eye(2)
    if chromatic:
        delta = delta + chromatic_defocus(wavelength) * np.eye(2)
    return delta, acc


# ---------------------------------------------------------------------------
# PSF
# ---------------------------------------------------------------------------
def _next_pow2(n: int) -> int:
    return 1 << max(0, int(np.ceil(np.log2(max(n, 1)))))


@dataclass
class PSFResult:
    kernel: np.ndarray        # (2K+1)^2, sums to 1, one sample per image pixel
    pixel_angle: float        # radians per kernel pixel
    oversample: int           # sub-samples per pixel that were integrated
    fft_size: int
    delta: np.ndarray = field(repr=False)
    accommodation: float = 3.0


def psf(eye: Eye, distance_m: float, pixel_angle: float, glasses: Optional[Glasses] = None,
        wavelength: float = REFERENCE_WAVELENGTH, chromatic: bool = False,
        max_fft: int = 2048, oversample: Optional[int] = None) -> PSFResult:
    """PSF of `eye` looking at something `distance_m` away, binned to pixels of
    angular size `pixel_angle` (= physical pixel size / distance).

    Sampling is chosen automatically:
      * field of view covers the geometric blur + diffraction rings,
      * each image pixel is integrated over `oversample` x `oversample`
        sub-samples, chosen so the pupil window is >= 2 x pupil (Nyquist for
        intensity). Under a tight FFT budget it may drop to >= 1.1 x pupil.
    """
    delta, acc = residual_error(eye, distance_m, glasses, wavelength, chromatic)
    D = eye.pupil_mm * 1e-3
    R = D / 2
    # r^4 coefficient of Z(4,0) defined over a 6 mm pupil: c * 6*sqrt(5) * (r/3mm)^4
    sa = eye.spherical_aberration_um * 1e-6 * 6 * np.sqrt(5) / (3e-3) ** 4

    # --- how big will the blur be? (geometric optics + diffraction margin)
    lam_max = np.max(np.abs(np.linalg.eigvalsh(delta)))
    geom = lam_max * R + 4 * abs(sa) * R ** 3
    d_small = min(D, eye.slit_mm * 1e-3) if eye.slit_mm else D
    half = 1.25 * geom + 8 * wavelength / d_small
    K = int(np.ceil(half / pixel_angle)) + 1
    npix = 2 * K + 1

    # --- sub-sampling (odd, so the centre sub-sample sits at the pixel centre)
    def odd(q):
        q = max(1, int(np.ceil(q)))
        return q if q % 2 else q + 1
    if oversample is None:
        q_ideal = odd(2.0 * D * pixel_angle / wavelength)
        q_min = odd(1.1 * D * pixel_angle / wavelength)
        q = q_ideal
        while q > q_min and _next_pow2(q * npix) > max_fft:
            q -= 2
    else:
        q = oversample
    N = _next_pow2(q * npix)

    dtheta = pixel_angle / q
    L = wavelength / dtheta          # pupil-plane window
    dx = L / N
    c = (np.arange(N) - N // 2) * dx
    x, y_img = np.meshgrid(c, c, indexing="xy")
    y = -y_img                        # y up

    # --- aperture: circular pupil, optionally a squint slit
    # (anti-aliased edges: a pixel on the rim transmits the fraction it covers,
    #  which keeps small grids accurate)
    A = np.clip((R - np.sqrt(x ** 2 + y ** 2)) / dx + 0.5, 0.0, 1.0)
    if eye.slit_mm:
        t = np.deg2rad(eye.slit_angle_deg)
        dist = np.abs(-np.sin(t) * x + np.cos(t) * y)
        A *= np.clip((eye.slit_mm * 1e-3 / 2 - dist) / dx + 0.5, 0.0, 1.0)

    k = 2 * np.pi / wavelength
    r2 = x ** 2 + y ** 2
    W = 0.5 * (delta[0, 0] * x ** 2 + 2 * delta[0, 1] * x * y + delta[1, 1] * y ** 2) + sa * r2 ** 2
    field_ = A * np.exp(-1j * k * W)

    F = np.fft.fftshift(np.fft.fft2(np.fft.ifftshift(field_)))
    I = (F.real ** 2 + F.imag ** 2)

    # --- crop (2K+1)q sub-samples around the centre and bin q x q
    h = npix * q // 2
    ctr = N // 2
    lo, hi = ctr - h, ctr - h + npix * q
    if lo < 0:  # blur too wide for the budget: keep what fits
        pad = -lo
        I = np.pad(I, pad)
        lo += pad; hi += pad
    sub = I[lo:hi, lo:hi]
    kern = sub.reshape(npix, q, npix, q).sum(axis=(1, 3))
    kern /= kern.sum()
    return PSFResult(kern, pixel_angle, q, N, delta, acc)


def encircled_energy_diameter(kernel: np.ndarray, pixel_angle: float, fraction: float = 0.5) -> float:
    """Diameter [arcmin] of the circle holding `fraction` of the light."""
    n = kernel.shape[0]
    c = (np.arange(n) - n // 2) * pixel_angle
    x, y = np.meshgrid(c, c)
    r = np.hypot(x, y).ravel()
    order = np.argsort(r)
    cum = np.cumsum(kernel.ravel()[order])
    i = np.searchsorted(cum, fraction * cum[-1])
    return float(2 * r[order][min(i, len(r) - 1)] * 180 / np.pi * 60)
