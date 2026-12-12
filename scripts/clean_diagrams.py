"""Clean up the phone photos used as question diagrams.

The diagrams were captured by photographing a textbook: grey paper, uneven
lighting, a slight tilt, and a lot of empty margin. On a phone screen at
question size they read as a smudge, which defeats the point — a diagram
question cannot be answered if the diagram cannot be read.

What this does, per image:
  * crop away the blank paper border (the diagram itself is darker than paper)
  * normalise contrast so faint pencil lines survive
  * whiten the paper so the drawing sits on white, not grey
  * sharp the remaining line work

Writes in place. Run with --dry to report only.
"""

import glob
import os
import sys

from PIL import Image, ImageEnhance, ImageOps


def content_box(im, threshold=228):
    """Bounding box of everything meaningfully darker than the paper."""
    grey = ImageOps.grayscale(im)
    # anything darker than the threshold is "ink or shadow"
    mask = grey.point(lambda v: 255 if v < threshold else 0)
    box = mask.getbbox()
    if not box:
        return None
    # pad a little so arrows/labels are not clipped
    pad = 6
    l, t, r, b = box
    return (max(0, l - pad), max(0, t - pad), min(im.width, r + pad), min(im.height, b + pad))


def clean(path, dry=False):
    im = Image.open(path).convert("RGB")
    orig = im.size

    box = content_box(im)
    if box:
        w = box[2] - box[0]
        h = box[3] - box[1]
        # only crop when the diagram already fills enough of the frame;
        # an aggressive crop of a tiny mark would blow it up into mush
        if w > 40 and h > 30 and (w * h) > 0.18 * orig[0] * orig[1]:
            im = im.crop(box)

    # 1. work in greyscale — these are line drawings, and keeping colour
    #    only preserves the yellow/blue cast of the room they were shot in.
    g = ImageOps.grayscale(im)

    # 2. find the paper tone and the ink tone from the histogram rather than
    #    from single extreme pixels (one specular highlight would skew a
    #    straight autocontrast and leave the page grey).
    hist = g.histogram()
    total = max(1, sum(hist))
    def percentile(pct):
        target = total * pct / 100.0
        run = 0
        for v, n in enumerate(hist):
            run += n
            if run >= target:
                return v
        return 255
    ink = max(0, percentile(1))
    paper = min(255, percentile(92))

    # 3. remap so paper clips to pure white and ink stays black. Everything
    #    above `paper` is NOT amplified — that is what turned paper texture
    #    into speckle on the previous attempt.
    if paper - ink < 30:
        paper, ink = 255, 0
    span = max(1, paper - ink)
    g = g.point(lambda v: 255 if v >= paper else (0 if v <= ink else int((v - ink) * 255 / span)))

    # 4. a touch of contrast so thin lines survive being scaled down
    g = ImageEnhance.Contrast(g).enhance(1.12)
    im = g.convert("RGB")
    # 3. a little sharpening so thin lines survive being scaled down
    im = ImageEnhance.Sharpness(im).enhance(1.3)

    # 4. minimum legible size on a phone
    if im.width < 380:
        scale = 380 / im.width
        im = im.resize((380, int(im.height * scale)), Image.LANCZOS)

    if dry:
        return orig, im.size, None

    im.save(path, "JPEG", quality=88, optimize=True)
    return orig, im.size, os.path.getsize(path)


def main():
    dry = "--dry" in sys.argv
    files = sorted(glob.glob("public/img/q/*"))
    files = [f for f in files if f.lower().endswith((".jpg", ".jpeg", ".png"))]
    changed = 0
    for f in files:
        try:
            orig, new, size = clean(f, dry)
            if orig != new:
                changed += 1
                if changed <= 8:
                    print(f"  {os.path.basename(f):26} {orig} -> {new}")
        except Exception as e:
            print(f"  SKIP {os.path.basename(f)}: {type(e).__name__} {e}")
    print(f"{'would change' if dry else 'cleaned'} {changed} of {len(files)} images")


if __name__ == "__main__":
    main()
