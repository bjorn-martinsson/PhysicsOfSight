"""Generate the example figures used in the README.

    python examples/make_gallery.py
"""
import os
import sys

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from eyesim import Eye, Glasses, simulate, targets, encircled_energy_diameter  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), "gallery")
os.makedirs(OUT, exist_ok=True)


def panel(rows, fname, target, height_m, distance_m, title):
    fig, axes = plt.subplots(2, len(rows), figsize=(3.2 * len(rows), 6.6))
    for col, (label, eye, glasses) in enumerate(rows):
        out, psfs = simulate(target, height_m, distance_m, eye, glasses)
        p = psfs[1]
        axes[0, col].imshow(out, interpolation="lanczos")
        axes[0, col].set_title(label, fontsize=10)
        k = p.kernel
        n = k.shape[0]
        ext = n / 2 * p.pixel_angle * 180 / np.pi * 60
        axes[1, col].imshow(k, cmap="inferno", extent=[-ext, ext, -ext, ext])
        ee = encircled_energy_diameter(k, p.pixel_angle)
        axes[1, col].set_xlabel(f"PSF (arcmin), 50% within {ee:.1f}'", fontsize=8)
        for a in axes[:, col]:
            a.tick_params(labelsize=7)
        axes[0, col].axis("off")
    fig.suptitle(title)
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, fname), dpi=110)
    plt.close(fig)
    print("wrote", fname)


spokes = targets.spokes(700)
# The original homework setup: 60 cm spoke target at 5 m, 2 mm pupil, air-filled 20 mm eye
hupp = dict(n_vitreous=1.0, axial_length_m=0.020, pupil_mm=2.0)
panel([
    ("perfect eye", Eye(**hupp), None),
    ("retina 0.6 mm too far", Eye(**hupp, axial_extra_mm=0.6), None),
    ("astigmatism 0.75 D", Eye(**hupp, rx_cyl=-0.75, rx_axis=90), None),
], "hupp3_spokes.png", spokes, 0.60, 5.0, "Original homework: spoke target at 5 m, 2 mm pupil")

# Contrast reversal and squinting, realistic eye
rows = [
    ("-1.5 D, 5 mm pupil (dusk)", Eye(rx_sphere=-1.5, pupil_mm=5), None),
    ("-1.5 D, 2 mm pupil (sunny)", Eye(rx_sphere=-1.5, pupil_mm=2), None),
    ("-1.5 D, squinting (1 mm slit)", Eye(rx_sphere=-1.5, pupil_mm=5, slit_mm=1.0), None),
    ("-1.5 D with glasses", Eye(rx_sphere=-1.5, pupil_mm=5), Glasses(-1.5)),
]
panel(rows, "myopia_pupil_squint.png", spokes, 0.5, 6.0, "Why squinting works: 50 cm spoke target at 6 m")

chart, ang = targets.eye_chart()
panel([
    ("perfect eye", Eye(pupil_mm=4), None),
    ("-0.75 D", Eye(rx_sphere=-0.75, pupil_mm=4), None),
    ("astigmatism -1.0 x 180", Eye(rx_cyl=-1.0, rx_axis=180, pupil_mm=4), None),
    ("-8.25 -1.25 x 10, no glasses", Eye(rx_sphere=-8.25, rx_cyl=-1.25, rx_axis=10, pupil_mm=4), None),
], "eye_chart.png", chart, ang * 6.0, 6.0, "Eye chart at 6 m")
