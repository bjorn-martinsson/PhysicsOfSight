"""Put a face photo into the web app (the "A face across the room" picture).

    python tools/embed_face.py photo.jpg

The photo is cropped to head and shoulders proportions (4:5), scaled to at most
1000 px tall and stored in docs/js/face_photo.js as text, so it works both on
GitHub Pages and when index.html is opened straight from disk.
Run with --remove to go back to the illustrated face.
Only use a photo you have the right to share (your own, or one that is free to use).
"""
import base64
import io
import pathlib
import sys

from PIL import Image, ImageOps

OUT = pathlib.Path(__file__).resolve().parent.parent / "docs" / "js" / "face_photo.js"
HEADER = "// Photo used for the \"A face across the room\" picture (made by tools/embed_face.py).\n"


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    if sys.argv[1] == "--remove":
        OUT.write_text(HEADER + "window.FACE_PHOTO = null;\n")
        print("Removed the photo; the illustrated face is used again.")
        return
    img = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert("RGB")
    w, h = img.size
    if w / h > 0.8:                      # too wide: crop the sides
        nw = int(h * 0.8); img = img.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:                                # too tall: keep the top part (the head)
        nh = int(w / 0.8); img = img.crop((0, 0, w, nh))
    img.thumbnail((800, 1000), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=88)
    data = base64.b64encode(buf.getvalue()).decode()
    OUT.write_text(HEADER + f'window.FACE_PHOTO = "data:image/jpeg;base64,{data}";\n')
    print(f"Wrote {OUT} ({len(data) // 1024} kB). For a head-and-shoulders photo, 'Real height' should be about 35-45 cm.")


if __name__ == "__main__":
    main()
