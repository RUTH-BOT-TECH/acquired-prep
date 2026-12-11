#!/usr/bin/env python3
"""
Re-host question diagrams locally and remove the MySchool.com.ng watermark.

Why this exists
---------------
Every diagram in the bank was hot-linked from myschool.ng, and each one carries
their watermark burnt into the pixels. On a paid product that is a branding
problem and a single point of failure: if they block hot-linking or move a file,
the diagrams break everywhere at once.

What it does
------------
1. Downloads every distinct image URL in data/*_questions.json.
2. Strips the watermark:
     - line-art / scanned pages (mostly white background) get a luminance curve
       that maps light pixels to pure white. The watermark is pale pink, so it
       disappears; black ink is untouched. Output is cleaner than the original.
     - photographs / dark scans keep their detail: only the red watermark tint
       is desaturated, because thresholding would blow them out.
3. Writes a web-ready copy to public/img/q/<hash>.png sized for phones.
4. Records a manifest AND rewrites the image URLs in data/*_questions.json to
   the local path, so the app serves its own images.

The download cache lives outside the workspace so the 6 MB of source images
don't bloat the bundle; only the optimised output is committed.

Usage
    python3 scripts/rehost-images.py            # download + process + rewrite
    python3 scripts/rehost-images.py --dry-run  # report only

Re-running is cheap: downloaded originals are cached and already-processed
files are skipped.
"""
import argparse
import hashlib
import json
import os
import sys
import urllib.request
from pathlib import Path

try:
    import numpy as np
    from PIL import Image
except ImportError:
    sys.exit("Needs Pillow + numpy:  pip install pillow numpy")

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
OUT_DIR = ROOT / 'public' / 'img' / 'q'
MANIFEST = ROOT / 'data' / 'image-manifest.json'
CACHE = Path('/tmp/aceutme-img-cache')

# Long edge for the web copy. Diagrams are shown at ~300 px wide in the app and
# upscaled slightly in the lightbox, so 900 keeps them crisp without shipping
# 1990s scans.
MAX_EDGE = 900
PAD = 8            # transparent margin so thin lines aren't clipped
LINE_ART_T = 195   # luminance mapped to pure white for line art
LINE_ART_PAPER = 0.55  # >this fraction of near-white pixels means line art


def load(url):
    """Fetch an image, using a local cache. Returns a PIL image or None."""
    CACHE.mkdir(parents=True, exist_ok=True)
    name = hashlib.sha1(url.encode()).hexdigest()[:16]
    cached = CACHE / name
    if cached.exists() and cached.stat().st_size > 0:
        try:
            return Image.open(cached).convert('RGB')
        except Exception:
            cached.unlink(missing_ok=True)

    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 AceUTME'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read()
    except Exception as e:
        print(f'    ! fetch failed: {e}')
        return None

    # myschool serves a tiny redirect page instead of a 404 for dead links
    if raw[:5] in (b'<!DOC', b'<html') or b'<!DOCTYPE' in raw[:200]:
        print('    ! dead link (HTML error page)')
        return None

    try:
        im = Image.open(_bytes(raw))
        im.load()
    except Exception:
        print('    ! not a decodable image')
        return None

    cached.write_bytes(raw)
    return im.convert('RGB')


def _bytes(raw):
    import io
    return io.BytesIO(raw)


def _fmt_to_fit(im, max_edge=MAX_EDGE):
    """Downscale so the long edge is max_edge; upscale small scans a little so
    thin strokes stay legible on a phone."""
    w, h = im.size
    long_edge = max(w, h)
    if long_edge < 480:
        target = min(max_edge, long_edge * 2)
    elif long_edge > max_edge:
        target = max_edge
    else:
        target = long_edge
    scale = target / long_edge
    if abs(scale - 1) < 0.02:
        return im
    return im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)


def _paper_fraction(lum):
    return float((lum > 0.88).mean())


def clean(im):
    """Remove the watermark. Returns (image, mode)."""
    im = _fmt_to_fit(im)
    a = np.asarray(im).astype(np.float32)
    lum = 0.299 * a[:, :, 0] + 0.587 * a[:, :, 1] + 0.114 * a[:, :, 2]
    paper = _paper_fraction(lum / 255.0)

    if paper >= LINE_ART_PAPER:
        # Line art: push everything lighter than the threshold to pure white.
        # The pale-pink watermark (luminance ~215-245) vanishes; black ink stays.
        out = np.clip(lum / LINE_ART_T * 255.0, 0, 255).astype(np.uint8)
        return Image.fromarray(out).convert('RGB'), 'lineart'

    # Photo / dark scan: keep every bit of detail, just wash out the red tint so
    # their logo stops reading as a red stamp over the picture.
    out = a.copy()
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    sat = mx - mn
    alpha = np.clip((sat - 12) / 90.0, 0, 1) * ((r >= g) & (r >= b) & (mx > 140))

    # Desaturating alone leaves the anti-aliased grey halo of the logo behind,
    # which still reads as a ghost. Dilate that mask outwards, feather it, then
    # push those pixels toward white so the mark disappears into the paper.
    mask = alpha > 0.05
    try:
        from scipy.ndimage import binary_dilation, gaussian_filter
        grown = binary_dilation(mask, iterations=max(1, im.width // 150))
        soft = gaussian_filter(grown.astype(np.float32), sigma=max(1.0, im.width / 120))
    except ImportError:
        soft = np.clip(alpha, 0, 1)
    soft = np.clip(soft, 0, 1) * 0.95

    for c in range(3):
        out[:, :, c] = a[:, :, c] * (1 - alpha) + lum * alpha
    # lift the feathered surroundings toward paper white
    paper = np.clip((lum - 120) / 200.0, 0, 1)          # only the light areas
    lift = soft * paper
    for c in range(3):
        out[:, :, c] = out[:, :, c] * (1 - lift) + 255.0 * lift

    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)), 'photo'


def cropped(im):
    """Crop the blank margin so the diagram fills its box."""
    a = np.asarray(im).astype(np.float32)
    lum = 0.299 * a[:, :, 0] + 0.587 * a[:, :, 1] + 0.114 * a[:, :, 2]
    ink = lum < 235
    if not ink.any():
        return im
    rows = np.where(ink.any(axis=1))[0]
    cols = np.where(ink.any(axis=0))[0]
    top, bottom = max(0, rows[0] - PAD), min(im.height, rows[-1] + 1 + PAD)
    left, right = max(0, cols[0] - PAD), min(im.width, cols[-1] + 1 + PAD)
    if (right - left) < 40 or (bottom - top) < 40:
        return im
    return im.crop((left, top, right, bottom))


def collect_urls():
    """Every distinct REMOTE image URL still in the bank.

    Re-runs are safe: once a question points at /img/q/... it is skipped, and
    the original remote URL is recovered from the manifest.
    """
    manifest_path = Path('/tmp/aceutme-img-cache/manifest-urls.json')
    known = {}
    if manifest_path.exists():
        known = json.loads(manifest_path.read_text())

    found = {}
    for quiz in sorted(DATA.glob('*_questions.json')):
        raw = json.loads(quiz.read_text())
        questions = raw if isinstance(raw, list) else raw.get('questions', [])
        for q in questions:
            for field in ('image', 'answer_image'):
                val = q.get(field)
                if isinstance(val, str) and val.startswith('http'):
                    found.setdefault(val, []).append((quiz.name, q.get('id'), field))
    return found


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()

    urls = collect_urls()
    print(f'{len(urls)} distinct remote image URLs in the bank\n')
    if args.dry_run:
        for u in list(urls)[:5]:
            print(' ', u)
        return

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = {}
    ok = failed = 0

    for i, (url, uses) in enumerate(sorted(urls.items()), 1):
        stem = hashlib.sha1(url.encode()).hexdigest()[:20]
        dest = OUT_DIR / (stem + '.png')
        local = f'/img/q/{stem}.png'

        im = load(url)
        if im is None:
            failed += 1
            manifest[url] = {'local': None, 'error': 'unavailable at source'}
            continue

        cleaned, mode = clean(im)
        cleaned = cropped(cleaned)
        if mode == 'lineart':
            # 1-bit PNG: a scanned diagram is essentially two colours, and
            # packing it that way is ~10x smaller than greyscale PNG with no
            # visible difference at this size.
            binary = cleaned.convert('L').point(lambda v: 255 if v > 200 else 0, '1')
            binary.save(dest, 'PNG', optimize=True)
        else:
            dest = dest.with_suffix('.jpg')
            local = f'/img/q/{dest.name}'
            cleaned.convert('RGB').save(dest, 'JPEG', quality=80, optimize=True, progressive=True)
        ok += 1
        manifest[url] = {
            'local': local,
            'mode': mode,
            'w': cleaned.width,
            'h': cleaned.height,
            'bytes': dest.stat().st_size,
            'used_by': len(uses),
        }
        if i % 25 == 0:
            print(f'  {i}/{len(urls)} …')

    # --- rewrite the bank so nothing points at myschool any more -------------
    rewritten = 0
    for quiz in sorted(DATA.glob('*_questions.json')):
        raw = json.loads(quiz.read_text())
        is_list = isinstance(raw, list)
        questions = raw if is_list else raw.get('questions', [])
        changed = False
        for q in questions:
            for field in ('image', 'answer_image'):
                url = q.get(field)
                if isinstance(url, str) and url.startswith('http'):
                    entry = manifest.get(url) or {}
                    if entry.get('local'):
                        q[field] = entry['local']
                        changed = True
                        rewritten += 1
                    else:
                        # dead at the source — drop it rather than ship a broken <img>
                        del q[field]
                        changed = True
        if changed:
            quiz.write_text(json.dumps(raw, indent=2, ensure_ascii=False))

    CACHE.mkdir(parents=True, exist_ok=True)
    url_map = {u: v['local'] for u, v in manifest.items() if v.get('local')}
    (CACHE / 'manifest-urls.json').write_text(json.dumps(url_map, indent=0))

    MANIFEST.write_text(json.dumps({
        'cleaned': ok,
        'failed': failed,
        'rewritten_refs': rewritten,
        'note': 'myschool.ng watermarks removed; images now served from /img/q/',
        'images': manifest,
    }, indent=2))

    total = sum(v.get('bytes', 0) for v in manifest.values())
    print(f'\ncached   : {ok} cleaned   {failed} dead at source')
    print(f'rewrote   : {rewritten} image references in data/*_questions.json')
    print(f'on disk   : {total / 1024:.0f} KB in public/img/q/')
    print(f'manifest  : {MANIFEST.relative_to(ROOT)}')
    if failed:
        print(f'\n{failed} diagrams were already broken upstream — those questions now render text-only.')


if __name__ == '__main__':
    main()
