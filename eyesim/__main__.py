"""Command line:  python -m eyesim INPUT.png --height 0.5 --distance 6 --rx "-1.5 -0.5 180" -o out.png

Targets can also be built in: --spokes or --chart.
"""
import argparse

import numpy as np
from PIL import Image

from . import Eye, Glasses, simulate, targets, encircled_energy_diameter, matrix_to_rx


def rx(s):
    v = [float(x) for x in s.replace("x", " ").replace("×", " ").split()]
    return (v + [0.0, 180.0])[:3] if len(v) < 3 else v


def main():
    ap = argparse.ArgumentParser(prog="eyesim", description="See an image the way a given eye would.")
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("input", nargs="?", help="image file")
    src.add_argument("--spokes", action="store_true", help="use the built-in spoke target")
    src.add_argument("--chart", action="store_true", help="use the built-in eye chart (auto-sized)")
    ap.add_argument("--height", type=float, default=0.6, help="real height of the picture [m]")
    ap.add_argument("--distance", type=float, default=5.0, help="viewing distance [m]")
    ap.add_argument("--rx", type=rx, default=[0, 0, 180], help='eye prescription "S C axis", e.g. "-1.5 -0.5 180"')
    ap.add_argument("--axial", type=float, default=0.0, help="extra eyeball length [mm]")
    ap.add_argument("--pupil", type=float, default=3.0, help="pupil diameter [mm]")
    ap.add_argument("--squint", type=float, default=None, help="slit height [mm]")
    ap.add_argument("--accommodation", type=float, default=3.0, help="focusing range [D]")
    ap.add_argument("--glasses", type=rx, default=None, help='glasses "S C axis"')
    ap.add_argument("--vertex", type=float, default=12.0, help="glasses distance [mm], 0 = contacts")
    ap.add_argument("--chromatic", action="store_true", help="separate R/G/B wavelengths")
    ap.add_argument("-o", "--output", default="eyesim_out.png")
    a = ap.parse_args()

    if a.spokes:
        img = targets.spokes(800)
    elif a.chart:
        img, ang = targets.eye_chart()
        a.height = ang * a.distance
    else:
        img = np.array(Image.open(a.input).convert("RGB"))
    eye = Eye(rx_sphere=a.rx[0], rx_cyl=a.rx[1], rx_axis=a.rx[2], axial_extra_mm=a.axial, pupil_mm=a.pupil,
              slit_mm=a.squint, accommodation=a.accommodation)
    g = Glasses(*a.glasses, vertex_mm=a.vertex) if a.glasses else None
    out, psfs = simulate(img, a.height, a.distance, eye, g, chromatic=a.chromatic)
    Image.fromarray(out).save(a.output)
    p = psfs[1]
    s, c, ax = matrix_to_rx(-p.delta)  # as the Rx that would fix the remaining error
    print(f"still needs {s:+.2f} {c:+.2f} x {ax:.0f}, accommodation used {p.accommodation:.2f} D, "
          f"blur (50% energy) {encircled_energy_diameter(p.kernel, p.pixel_angle):.1f} arcmin -> {a.output}")


if __name__ == "__main__":
    main()
