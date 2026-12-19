# PhysicsOfSight

**See the world through the eyes of others**: blurry vision computed from the physics of light, using FFT.

Many vision problems, like colour blindness, live in how the eye and brain *perceive*, which makes them hard to show to someone else.
Near-sightedness, far-sightedness and astigmatism are different: they are pure optics. The image that lands on the retina
is physically blurry, so physics can compute exactly what it looks like.

A physically based simulation of blurry vision. Pick a picture, tell it about an
eye (near-sighted, astigmatic, long eyeball, small or large pupil, squinting,
with or without glasses), and it shows you what lands on that person's retina.
No artistic blur filters: light is propagated as a wave from the target,
through the pupil, to the back of the eye.

Things you can see with it:

* **How badly people see without their glasses.** Type in the prescription from your optician (both eyes, glasses or contact lens values, plus-cylinder notation, ADD) and press *Show*.
* **Why squinting helps.** The eyelids turn the pupil into a slit, which shrinks the blur in one direction.
* **Why near-sighted people see worse in the dark.** The pupil grows, and the blur grows with it.
* **Astigmatism on a spoke target.** Spokes along one direction stay sharp and the others wash out, and you can read off the axis.
* **Contrast reversal.** With the right amount of blur, black spokes turn white.
* **Glasses vs. contact lenses.** Contacts need a weaker prescription for near-sighted eyes (F_contact = F_glasses / (1 − d·F_glasses)), and glasses make the world look smaller or bigger (M = 1 / (1 − d·F)). Both effects are simulated.
* **Everyday scenes at realistic sizes and distances:** a Snellen eye chart at 6 m, a road sign at 60 m, a book page at 40 cm, a price tag in a shop, a face across the room and a lecture-hall whiteboard. All are drawn in code. You can zoom into the picture by clicking it.
* **Whether a sign is readable from a distance.** Type the text, set the letter height and the distance.
* **Most myopia comes from a long eyeball.** One extra millimetre is about −2.7 D.

![screenshot](docs/screenshot.png)

## The story

This was originally a homework assignment in the optics course FFY091 (Optik), which I took at Chalmers University of Technology
in the spring of 2015. The course was taught by Jörgen Bengtsson, a great teacher. It was a really lovely course that I still remember fondly. One of the things I remember best is that you could actually
simulate the light going through your eye and projecting onto your retina. This means it is possible to simulate how
someone who is near-sighted sees the world.

Many years later, I remembered the project, and as I was much more used to FFTs by then, I tried recoding it from scratch.
At the time I did not have the old homework instructions, nor my old homework solution, so the code was simply my
reimagining of the homework assignment.

To be able to share this project, I've prompted Claude to make it into an interactive website. Claude has also added
lots of performance improvements and features that were not in my original code. But the idea is essentially the same
as in the old homework assignment: to see the world through the eyes of others.

> **Disclaimer:** the website, the Python package and the theory write-up in this repository were written by Claude
> (an AI model made by Anthropic), based on my prompts and my original Python script.

## Try it

Open `docs/index.html` in a browser (no install, no server needed).
If you push the repository to GitHub and enable **Pages → Deploy from branch → /docs**,
friends can use it at `https://<you>.github.io/<repo>/`.

"Copy link to this view" puts every setting into the URL, so you can send someone
exactly how your eyes see.

The page has three explanation pictures that update as you move the sliders:

* **What happens in the eye.** A side view, not to scale. You see where the light focuses compared with the retina, the cone of light through the pupil, glasses if worn, and a stretched eyeball. With astigmatism there are two coloured beams, one per direction, each with its own focus.
* **Blur of a single point (PSF).** It has a scale bar in real units on the target and a 20/20 letter for comparison. "As in picture" shows it at the same zoom as the main image.
* **The pupil seen from the front.** It shows the eyelids when squinting and the two astigmatism directions.

### Code layout (`docs/`)

| File | What it does |
|---|---|
| `index.html`, `style.css` | Page structure and look |
| `js/physics.js` | Prescriptions, focus error, PSF (one FFT), FFT. Used by both the page and the worker. |
| `js/worker.js` | Blurs the picture in the background: cached spectra, packed colour channels, preview mode |
| `js/targets.js` | Eye chart, spoke target, text sign, your own picture |
| `js/diagram.js` | The three explanation pictures |
| `js/app.js` | Controls, defaults, shareable links, render scheduling |

## The physics

A longer write-up with derivations, the sampling rules and an FFT count is in [`theory/theory.pdf`](theory/theory.pdf) (source: `theory/theory.tex`).


A point on the target at distance $Z$ sends a spherical wave to the eye. The lens
adds a phase, the pupil cuts the wave off, and the wave travels a distance $d$ to the
retina. In the paraxial (Fresnel) approximation all these phases are quadratic.
The spherical wave ($+1/Z$), the lens ($-P$) and the propagation to the retina ($+n/d$)
then add up to a single **focus error** $\Delta = P - 1/Z - n/d$ (a 2×2 matrix in
diopters when there is astigmatism). The two propagation steps collapse into
**one Fourier transform** of the *generalized pupil function*:

$$
\mathrm{PSF}(\boldsymbol\theta) \;=\; \Bigl|\,\mathcal F\bigl\{A(\mathbf x)\,e^{-ik\,W(\mathbf x)}\bigr\}\bigl(\boldsymbol\theta/\lambda\bigr)\Bigr|^2,
\qquad W(\mathbf x) = \tfrac12\,\mathbf x^{\mathsf T}\Delta\,\mathbf x + a\,r^4
$$

* $A$ is the pupil: a disc of diameter $D$, optionally cut by a squint slit.
* $W$ is the wavefront error: defocus and astigmatism through $\Delta$, plus spherical aberration $a\,r^4$.
* $\boldsymbol\theta$ is the viewing angle. One image pixel spans an angle of (pixel size)/$Z$.

The picture on the retina is the target convolved with the PSF. Light from
different points of the target is incoherent, so intensities add. The
convolution is done in **linear light** (sRGB is decoded first), per colour channel.

### Why this is fast

The original approach (my first Python script, and the homework's MATLAB code before it) builds the full field at the
lens, multiplies by the ~60 D lens phase, and propagates 2 cm with the angular
spectrum method. That lens phase is extremely steep, so the grid must be huge (thousands
of points across the pupil), and the result then has to be resampled to image pixels.

In the formula above the steep phases cancel analytically. Only the *residual* error $W$
has to be sampled, and the output is already in viewing angle:

| | original script | now |
|---|---|---|
| FFTs per PSF | 1 large (+ resampling loop in pure Python) | 1 small, sized to the blur |
| Grid for a sharp eye | ≈ 1024² – 4096² | 64² – 128² |
| PSF time (Python) | seconds | 1 – 30 ms |
| Resampling to pixels | slow per-pixel loop | none: the grid is chosen so samples fall on pixels |

On top of that, the browser app:

* caches the image's Fourier transform, since it only changes when the picture changes;
* packs two colour channels into one complex FFT (R + iG);
* does one FFT less for grayscale targets;
* renders a half-resolution preview while you drag and refines when you let go;
* runs everything in a Web Worker, so the sliders never freeze.

### Choosing the resolution automatically

* **Field of view**: big enough for the geometric blur ($|\Delta|\cdot D/2$), plus a margin for diffraction rings.
* **Sub-pixels**: each image pixel is integrated over $q\times q$ samples, with $q$
  chosen so the pupil plane window is at least $2D$. That is Nyquist for an intensity,
  which is $|\cdot|^2$ and so has twice the bandwidth of the field.
* The pupil edge is anti-aliased, which keeps even tiny grids accurate.

### Validation

`tests/test_physics.py` brute-forces the PSF the old way: exact Rayleigh–Sommerfeld
spherical wave, lens, angular-spectrum propagation on a 2048² grid. It compares the
result with the fast method for:

* perfect focus,
* 1 D and 3 D of myopia,
* 0.75 D of oblique astigmatism,
* squinting.

The two agree to 1–2 % (L1 distance between the normalized PSFs), using the *smallest*
grid the fast method would ever pick. The JavaScript version reproduces the Python
version to 1e-15.

## The eye model

| Parameter | Meaning |
|---|---|
| Sphere / cylinder / axis | The glasses prescription that would fully correct this eye (worn 12 mm in front of it), in the usual minus-cylinder TABO notation. |
| Eyeball longer by | Extra axial length. In the reduced eye (60 D, vitreous n = 1.336, 22.3 mm) +1 mm ≈ −2.6 D. |
| Accommodation | How much the eye can add to focus close. It focuses as well as it can automatically: ≈ 10 D at age 20, ≈ 1 D at 55. Young far-sighted people can see far away fine; at 60 they can't. |
| Pupil | 2 mm in sunlight, 7–8 mm at night. Squint adds a slit of a given height and angle. |
| Glasses | Sphere / cylinder / axis plus lens distance (vertex). A −8.25 D lens at 12 mm acts like −7.51 D at the eye, which is why contact lens prescriptions differ. |
| Spherical aberration | Z(4,0) for a 6 mm pupil, typically ≈ 0.1 µm. It makes large pupils even worse ("night myopia"). |
| Colour | Optional: R, G and B use 610 / 550 / 465 nm, plus the eye's longitudinal chromatic aberration (Thibos 1992). Blue is focused ≈ 0.7 D too strongly. |
| Eye model | "Real eye" (above) or the simpler air-filled eye from the homework (n = 1, retina at 20 mm). |

### Using a real face

The "face across the room" picture is illustrated by default. To use a real photo (your own, or one that is free to use):

```bash
python tools/embed_face.py photo.jpg      # writes docs/js/face_photo.js
python tools/embed_face.py --remove       # back to the illustration
```

The photo is stored as text inside `face_photo.js`, so it also works when `index.html` is opened straight from disk.

## Python package

```bash
pip install -r requirements.txt
python -m eyesim --spokes --distance 5 --rx "-1.5 -0.75 30" --pupil 4 -o out.png
python -m eyesim photo.jpg --height 1.8 --distance 10 --rx "-3" --squint 1.0 -o squint.png
python -m eyesim --chart --distance 6 --rx "-8.25 -1.25 10" --glasses "-8.25 -1.25 10" -o fixed.png
python -m pytest tests
python examples/make_gallery.py
```

```python
from eyesim import Eye, Glasses, simulate, psf, targets
eye = Eye(rx_sphere=-2.0, rx_cyl=-1.0, rx_axis=20, pupil_mm=5, slit_mm=1.0)
blurred, psfs = simulate(image_uint8, image_height_m=0.5, distance_m=6.0, eye=eye)
```

## Gallery

The setup from the original homework: 60 cm spoke target at 5 m, 2 mm pupil. Shown are a perfect eye,
a retina 0.6 mm too far back (note the grey ring of contrast reversal), and 0.75 D of astigmatism.

![spoke target](examples/gallery/hupp3_spokes.png)

Why squinting works, and why a −1.5 D eye struggles at dusk:

![pupil and squint](examples/gallery/myopia_pupil_squint.png)

![eye chart](examples/gallery/eye_chart.png)

## Changes compared with the original script

* **Intensity is now $|E|^2$.** The original used $|E|$, which makes faint halos look far too strong.
* **Convolution happens in linear light,** not on sRGB values. Blurring sRGB numbers darkens edges and exaggerates contrast.
* **Glasses include the vertex distance,** and astigmatism uses a proper power-matrix (M, J0, J45 style) representation.
* **The eye accommodates,** so far-sightedness and presbyopia behave correctly.

## Limitations

* The PSF is the same across the whole field of view (isoplanatic). That is a fine assumption for the central few degrees you look at.
* No neural processing: the brain adapts to blur and to chromatic fringes, so real vision is a bit better than the retinal image.
* The image on your screen is seen through *your* eyes, at whatever size your screen shows it.
* There are no higher-order aberrations besides spherical aberration (no coma or trefoil), and no scattering from cataracts.
