#!/usr/bin/env python3
"""
Convert a studio-white raw illustration into a transparent 3:2 WebP thumbnail
for SuperAda's skill catalog, with optional light/dark QA preview output.

Usage:
  python3 scripts/prepare-skill-thumbnail.py <input-image> <slug> \
    [--out-dir public/images/skills] [--hero] \
    [--min-lum 244] [--max-chroma 8] [--hole 0.5,0.5] \
    [--qa-out /tmp/<slug>-qa.png]
"""
from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path(__file__).resolve().parents[1]


def parse_hole(spec: str) -> tuple[float, float]:
    parts = spec.split(",")
    if len(parts) != 2:
        raise argparse.ArgumentTypeError(f"Expected 'x,y' normalized coordinates, got {spec!r}")
    return float(parts[0]), float(parts[1])


def is_bg_candidate(r: int, g: int, b: int, min_lum: int, max_chroma: int) -> bool:
    mn = min(r, g, b)
    mx = max(r, g, b)
    return mn >= min_lum and (mx - mn) <= max_chroma


def flood_fill_background(
    img: Image.Image,
    min_lum: int,
    max_chroma: int,
    holes: list[tuple[float, float]],
) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    pix = rgba.load()

    bg = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def try_seed(x: int, y: int, lum: int = min_lum, chroma: int = max_chroma) -> None:
        idx = y * w + x
        if bg[idx]:
            return
        r, g, b, _ = pix[x, y]
        if is_bg_candidate(r, g, b, lum, chroma):
            bg[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    for nx, ny in holes:
        sx = max(0, min(w - 1, int(nx * w)))
        sy = max(0, min(h - 1, int(ny * h)))
        try_seed(sx, sy, lum=min(min_lum, 244), chroma=max(max_chroma, 10))

    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            xx, yy = x + dx, y + dy
            if 0 <= xx < w and 0 <= yy < h:
                idx = yy * w + xx
                if not bg[idx]:
                    r, g, b, _ = pix[xx, yy]
                    if is_bg_candidate(r, g, b, min_lum, max_chroma):
                        bg[idx] = 1
                        q.append((xx, yy))

    # Build 2-ring boundary distance map for anti-aliased edges + white-matte decontamination
    ring = bytearray(w * h)
    for y in range(h):
        row = y * w
        for x in range(w):
            if bg[row + x]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                xx, yy = x + dx, y + dy
                if 0 <= xx < w and 0 <= yy < h and bg[yy * w + xx]:
                    ring[row + x] = 1
                    break

    for y in range(h):
        row = y * w
        for x in range(w):
            if bg[row + x] or ring[row + x]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                xx, yy = x + dx, y + dy
                if 0 <= xx < w and 0 <= yy < h and ring[yy * w + xx] == 1:
                    ring[row + x] = 2
                    break

    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if bg[idx]:
                pix[x, y] = (0, 0, 0, 0)
                continue
            r, g, b, _ = pix[x, y]
            r_val = ring[idx]
            if r_val == 1:
                mn = min(r, g, b)
                mx = max(r, g, b)
                dist = ((255 - r) ** 2 + (255 - g) ** 2 + (255 - b) ** 2) ** 0.5 / 441.673
                if mn >= 205 and (mx - mn) <= 32:
                    alpha_f = max(0.0, min(1.0, (dist - 0.045) / 0.20))
                else:
                    alpha_f = max(0.35, min(1.0, dist / 0.16))
                if alpha_f <= 0.02:
                    pix[x, y] = (0, 0, 0, 0)
                else:
                    denom = max(alpha_f, 0.12)
                    nr = int(max(0, min(255, (r - (1.0 - alpha_f) * 255.0) / denom)))
                    ng = int(max(0, min(255, (g - (1.0 - alpha_f) * 255.0) / denom)))
                    nb = int(max(0, min(255, (b - (1.0 - alpha_f) * 255.0) / denom)))
                    pix[x, y] = (nr, ng, nb, int(round(alpha_f * 255)))
            elif r_val == 2:
                mn = min(r, g, b)
                mx = max(r, g, b)
                if mn >= 225 and (mx - mn) <= 22:
                    dist = ((255 - r) ** 2 + (255 - g) ** 2 + (255 - b) ** 2) ** 0.5 / 441.673
                    alpha_f = max(0.25, min(1.0, (dist - 0.02) / 0.15))
                    denom = max(alpha_f, 0.25)
                    nr = int(max(0, min(255, (r - (1.0 - alpha_f) * 255.0) / denom)))
                    ng = int(max(0, min(255, (g - (1.0 - alpha_f) * 255.0) / denom)))
                    nb = int(max(0, min(255, (b - (1.0 - alpha_f) * 255.0) / denom)))
                    pix[x, y] = (nr, ng, nb, int(round(alpha_f * 255)))

    return rgba


def fit_to_canvas(rgba: Image.Image, is_hero: bool) -> Image.Image:
    alpha = rgba.getchannel("A")
    mask = alpha.point(lambda p: 255 if p > 12 else 0)
    bbox = mask.getbbox() or rgba.getbbox()
    if bbox:
        rgba = rgba.crop(bbox)

    if is_hero:
        canvas_w, canvas_h = 1200, 800
        max_w, max_h = 1100, 720
    else:
        canvas_w, canvas_h = 660, 440
        max_w, max_h = 560, 380

    ow, oh = rgba.size
    scale = min(max_w / max(ow, 1), max_h / max(oh, 1))
    nw = max(1, int(round(ow * scale)))
    nh = max(1, int(round(oh * scale)))
    resized = rgba.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    px = (canvas_w - nw) // 2
    if is_hero:
        py = (canvas_h - nh) // 2
    else:
        py = max(12, canvas_h - 20 - nh)
    canvas.paste(resized, (px, py), resized)
    return canvas


def render_qa_preview(webp_path: Path, qa_path: Path, slug: str) -> None:
    qa_path.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(webp_path) as im:
        thumb = im.convert("RGBA")
    pad = 24
    panel_w, panel_h = 480, 360
    sheet = Image.new("RGB", (panel_w * 2 + pad * 3, panel_h + pad * 2), "#8a745b")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()

    panels = [
        ("Light (#f6eadb)", "#f6eadb", "#1f1a16", "#d8bea0"),
        ("Dark (#15100b)", "#15100b", "#efe3ce", "#3a2b1f"),
    ]
    for i, (label, bg_hex, fg_hex, border_hex) in enumerate(panels):
        x0 = pad + i * (panel_w + pad)
        y0 = pad
        draw.rounded_rectangle([x0, y0, x0 + panel_w, y0 + panel_h], radius=16, fill=bg_hex, outline=border_hex, width=2)
        scaled = thumb.copy()
        scaled.thumbnail((panel_w - 40, panel_h - 60), Image.Resampling.LANCZOS)
        tx = x0 + (panel_w - scaled.width) // 2
        ty = y0 + (panel_h - 32 - scaled.height) // 2
        sheet.paste(scaled, (tx, ty), scaled)
        draw.text((x0 + 16, y0 + panel_h - 26), f"{slug}.webp - {label}", fill=fg_hex, font=font)

    sheet.save(qa_path, "PNG")


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare transparent 3:2 WebP skill thumbnail for SuperAda.")
    parser.add_argument("input", type=Path, help="Path to raw studio-white PNG/JPG source image")
    parser.add_argument("slug", help="Skill slug (output filename <slug>.webp)")
    parser.add_argument("--out-dir", type=Path, default=Path("public/images/skills"), help="Destination directory")
    parser.add_argument("--hero", action="store_true", help="Use hero dimensions (1200x800 centered)")
    parser.add_argument("--min-lum", type=int, default=244, help="Minimum RGB channel value for background pixels")
    parser.add_argument("--max-chroma", type=int, default=8, help="Maximum RGB channel spread for background pixels")
    parser.add_argument("--hole", type=parse_hole, action="append", default=[], help="Normalized x,y coordinate of an enclosed hole to cut out")
    parser.add_argument("--qa-out", type=Path, default=None, help="Optional side-by-side light/dark QA PNG output path")
    args = parser.parse_args()

    out_dir = args.out_dir if args.out_dir.is_absolute() else REPO_ROOT / args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"{args.slug}.webp"

    with Image.open(args.input) as im:
        cutout = flood_fill_background(im, min_lum=args.min_lum, max_chroma=args.max_chroma, holes=args.hole)
        final = fit_to_canvas(cutout, is_hero=args.hero)
        final.save(out_path, "WEBP", quality=88, method=6)

    print(f"Wrote {out_path} ({final.width}x{final.height}, {out_path.stat().st_size // 1024} KiB)")

    if args.qa_out:
        render_qa_preview(out_path, args.qa_out, args.slug)
        print(f"Wrote QA preview {args.qa_out}")


if __name__ == "__main__":
    main()
