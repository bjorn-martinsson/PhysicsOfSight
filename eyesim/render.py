"""Blur an image with the eye's PSF (in linear light, per colour channel)."""
from __future__ import annotations

from typing import Optional

import numpy as np

from .optics import Eye, Glasses, psf, PSFResult

# Representative wavelengths for the R, G, B channels of a screen.
RGB_WAVELENGTHS = (610e-9, 550e-9, 465e-9)


def srgb_to_linear(img_u8: np.ndarray) -> np.ndarray:
    c = img_u8.astype(np.float64) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(lin: np.ndarray) -> np.ndarray:
    lin = np.clip(lin, 0.0, 1.0)
    c = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)
    return np.round(c * 255).astype(np.uint8)


def convolve_same(channel: np.ndarray, kernel: np.ndarray) -> np.ndarray:
    """FFT convolution, output same size as input, edges extended."""
    h, w = channel.shape
    k = kernel.shape[0] // 2
    padded = np.pad(channel, k, mode="edge")
    H, W = padded.shape[0] + 2 * k, padded.shape[1] + 2 * k
    out = np.fft.irfft2(np.fft.rfft2(padded, (H, W)) * np.fft.rfft2(kernel, (H, W)), (H, W))
    return out[2 * k:2 * k + h, 2 * k:2 * k + w]


def simulate(image_u8: np.ndarray, image_height_m: float, distance_m: float, eye: Eye,
             glasses: Optional[Glasses] = None, chromatic: bool = False, max_fft: int = 2048):
    """Return (blurred uint8 image, list of PSFResults per channel).

    image_height_m is the physical height of the whole picture.
    """
    if image_u8.ndim == 2:
        image_u8 = np.stack([image_u8] * 3, axis=-1)
    image_u8 = image_u8[..., :3]
    pixel_angle = image_height_m / image_u8.shape[0] / distance_m
    lin = srgb_to_linear(image_u8)
    out = np.empty_like(lin)
    psfs: list[PSFResult] = []
    if chromatic:
        for ch, lam in enumerate(RGB_WAVELENGTHS):
            p = psf(eye, distance_m, pixel_angle, glasses, wavelength=lam, chromatic=True, max_fft=max_fft)
            psfs.append(p)
            out[..., ch] = convolve_same(lin[..., ch], p.kernel)
    else:
        p = psf(eye, distance_m, pixel_angle, glasses, max_fft=max_fft)
        psfs = [p] * 3
        for ch in range(3):
            out[..., ch] = convolve_same(lin[..., ch], p.kernel)
    return linear_to_srgb(out), psfs
