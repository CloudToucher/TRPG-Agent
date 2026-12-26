#!/usr/bin/env python3
"""Text-based inspection of screenshots for an assistant that cannot view pixels.

Usage:
  python3 scripts/inspect.py <image> [more images...] [--ref idle.png] [--grid 48x24]
         [--sheet out.jpg] [--region x,y,w,h]

Per image it prints:
  * size, mean brightness, saturation share, dominant colour buckets (hex, %)
  * if --ref given: diff bbox vs the reference frame + % changed pixels
  * a coarse ASCII colour map (one char per cell; legend printed once)
With --sheet, all inputs are tiled into one labelled contact sheet for the human.
"""
import sys, os, math
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat

def parse():
    files, opts = [], {'ref': None, 'grid': '48x24', 'sheet': None, 'region': None}
    a = sys.argv[1:]; i = 0
    while i < len(a):
        if a[i].startswith('--'):
            opts[a[i][2:]] = a[i + 1]; i += 2
        else:
            files.append(a[i]); i += 1
    return files, opts

# Character legend for the ASCII map — chosen so a text reader can infer palette.
def classify(r, g, b):
    mx, mn = max(r, g, b), min(r, g, b)
    l = (mx + mn) / 2 / 255
    s = (mx - mn) / 255  # chroma: pale paper tones (#f8f4e5) stay "neutral"
    if s < 0.22:
        return ' ' if l > 0.93 else '.' if l > 0.78 else ':' if l > 0.6 else '-' if l > 0.4 else '=' if l > 0.22 else '#'
    h = 0
    if mx == r: h = (60 * ((g - b) / (mx - mn)) + 360) % 360
    elif mx == g: h = 60 * ((b - r) / (mx - mn)) + 120
    else: h = 60 * ((r - g) / (mx - mn)) + 240
    if h < 20 or h >= 340: return 'R'
    if h < 48: return 'O'
    if h < 70: return 'Y'
    if h < 160: return 'G'
    if h < 200: return 'C'
    if h < 260: return 'B'
    if h < 300: return 'V'
    return 'M'

LEGEND = "legend: ' '=white .=light :=mid-light -=mid ==dark #=black  R=red O=orange Y=yellow G=green C=cyan B=blue V=violet M=magenta"

def buckets(im, n=6):
    small = im.convert('RGB').resize((160, 100))
    q = small.quantize(colors=n, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()[:n * 3]
    counts = sorted(q.getcolors(), reverse=True)
    total = sum(c for c, _ in counts)
    return [('#%02x%02x%02x' % tuple(pal[i * 3:i * 3 + 3]), round(100 * c / total, 1)) for c, i in counts]

def saturation_share(im, thresh=0.22):
    px = list(im.convert('RGB').resize((200, 120)).getdata())
    sat = sum(1 for r, g, b in px if (max(r, g, b) - min(r, g, b)) / 255 > thresh)
    return round(100 * sat / len(px), 1)

def ascii_map(im, cols, rows):
    small = im.convert('RGB').resize((cols, rows), Image.Resampling.BOX)
    px = small.load()
    return '\n'.join(''.join(classify(*px[x, y]) for x in range(cols)) for y in range(rows))

def diff(im, ref):
    d = ImageChops.difference(im.convert('RGB'), ref.convert('RGB')).convert('L').point(lambda v: 255 if v > 18 else 0)
    bbox = d.getbbox(); changed = round(100 * sum(1 for v in list(d.getdata()) if v) / (d.width * d.height), 2)
    return bbox, changed

def main():
    files, o = parse()
    if not files: print(__doc__); return
    cols, rows = map(int, o['grid'].split('x'))
    ref = Image.open(o['ref']) if o['ref'] else None
    region = tuple(map(int, o['region'].split(','))) if o['region'] else None
    print(LEGEND)
    imgs = []
    for f in files:
        im = Image.open(f)
        if region: im = im.crop((region[0], region[1], region[0] + region[2], region[1] + region[3]))
        imgs.append((f, im))
        stat = ImageStat.Stat(im.convert('L'))
        print(f"\n=== {os.path.basename(f)}  {im.width}x{im.height}  brightness={stat.mean[0]:.0f}/255  saturated={saturation_share(im)}%")
        print('dominant:', ' '.join(f'{h}({p}%)' for h, p in buckets(im)))
        if ref is not None and f != o['ref']:
            r = ref.crop((region[0], region[1], region[0] + region[2], region[1] + region[3])) if region else ref
            bbox, changed = diff(im, r)
            print(f'diff vs ref: changed={changed}%  bbox={bbox}')
            if bbox:
                crop = im.crop(bbox)
                print('diff-region dominant:', ' '.join(f'{h}({p}%)' for h, p in buckets(crop, 5)), f' saturated={saturation_share(crop)}%')
        print(ascii_map(im, cols, rows))
    if o['sheet']:
        thumbs = [(os.path.basename(f), im.convert('RGB').resize((500, int(500 * im.height / im.width)))) for f, im in imgs]
        per_row = min(3, len(thumbs)); th = thumbs[0][1].height + 22
        sheet = Image.new('RGB', (500 * per_row, th * math.ceil(len(thumbs) / per_row)), '#222')
        dr = ImageDraw.Draw(sheet)
        for i, (name, t) in enumerate(thumbs):
            x, y = (i % per_row) * 500, (i // per_row) * th
            sheet.paste(t, (x, y + 22)); dr.text((x + 6, y + 4), name, fill='#fff')
        sheet.save(o['sheet'], quality=85); print('\ncontact sheet:', o['sheet'])

if __name__ == '__main__':
    main()
