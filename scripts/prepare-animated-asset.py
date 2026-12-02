#!/usr/bin/env python3
"""
Convert a studio-white animated GIF or COLSxROWS spritesheet PNG/WEBP into a
transparent animated WebP (plus static fallback and optional 160x160 icon) for
SuperAda, with a multi-frame Light/Dark QA contact sheet.

Uses /opt/homebrew/bin/img2webp for animated WebP encoding because Pillow's native
animated WebP saver drops the alpha channel to opaque RGB.

Usage:
  python3 scripts/prepare-animated-asset.py <input.{gif,png,webp}> <slug> \
    --out-dir public/images/site \
    --variant hero|card|icon \
    [--grid 4,2] [--align auto|union|bottom|center] \
    [--also-icon] [--auto-holes] [--ref-alpha path/to/static.webp] \
    [--min-lum 244] [--max-chroma 8] [--hole 0.5,0.5] \
    [--duration-ms 220] [--quality 80] [--max-kb 240] \
    [--preserve-static] \
    [--qa-out /tmp/superada-anim-qa/<slug>-qa.png]
"""
from __future__ import annotations

import argparse
from collections import deque
import importlib.util
from statistics import median
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageSequence

REPO_ROOT = Path(__file__).resolve().parents[1]
IMG2WEBP_BIN = "/opt/homebrew/bin/img2webp"
WEBMUX_BIN = "/opt/homebrew/bin/webpmux"

VARIANT_SPECS = {
    "hero": {"canvas": (960, 640), "max": (880, 580), "bottom_pad": None, "default_max_kb": 480},
    "card": {"canvas": (600, 400), "max": (520, 348), "bottom_pad": 18, "default_max_kb": 240},
    "icon": {"canvas": (160, 160), "max": (140, 140), "bottom_pad": None, "default_max_kb": 60},
}


def _load_static_prep():
    script_path = Path(__file__).resolve().with_name("prepare-skill-thumbnail.py")
    spec = importlib.util.spec_from_file_location("prepare_skill_thumbnail", script_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Could not load {script_path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


_STATIC_PREP = _load_static_prep()


def _parse_grid(spec: str) -> tuple[int, int]:
    parts = spec.lower().replace("x", ",").split(",")
    if len(parts) != 2:
        raise argparse.ArgumentTypeError(f"Expected COLS,ROWS grid spec, got {spec!r}")
    cols, rows = int(parts[0]), int(parts[1])
    if cols < 1 or rows < 1:
        raise argparse.ArgumentTypeError(f"Grid dimensions must be >= 1, got {spec!r}")
    return cols, rows


def _corners_are_transparent(rgba: Image.Image) -> bool:
    w, h = rgba.size
    pix = rgba.load()
    corners = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    return all(pix[x, y][3] < 20 for x, y in corners)


def _defringe_rgba(rgba: Image.Image) -> Image.Image:
    """Clean stray semi-transparent white fringe on natively transparent frames."""
    w, h = rgba.size
    pix = rgba.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = pix[x, y]
            if a <= 12:
                pix[x, y] = (0, 0, 0, 0)
            elif a < 245:
                af = a / 255.0
                if min(r, g, b) > 210:
                    denom = max(af, 0.15)
                    nr = int(max(0, min(255, (r - (1.0 - af) * 255.0) / denom)))
                    ng = int(max(0, min(255, (g - (1.0 - af) * 255.0) / denom)))
                    nb = int(max(0, min(255, (b - (1.0 - af) * 255.0) / denom)))
                    pix[x, y] = (nr, ng, nb, a)
    return rgba


def _find_auto_hole_seeds(rgba: Image.Image) -> list[tuple[float, float]]:
    """Detect enclosed pure neutral white studio gaps bounded by non-cream edges."""
    w, h = rgba.size
    pix = rgba.load()
    visited = bytearray(w * h)
    seeds: list[tuple[float, float]] = []

    def is_neutral_white(x: int, y: int) -> bool:
        r, g, b, a = pix[x, y]
        if a < 200:
            return False
        mn, mx = min(r, g, b), max(r, g, b)
        return mn >= 246 and (mx - mn) <= 6

    for y0 in range(1, h - 1):
        row = y0 * w
        for x0 in range(1, w - 1):
            idx = row + x0
            if visited[idx] or not is_neutral_white(x0, y0):
                continue
            q = deque([(x0, y0)])
            visited[idx] = 1
            comp: list[tuple[int, int]] = []
            border_mins: list[int] = []
            touches_transparent = False
            while q:
                x, y = q.popleft()
                comp.append((x, y))
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    xx, yy = x + dx, y + dy
                    if not (0 <= xx < w and 0 <= yy < h):
                        touches_transparent = True
                        continue
                    r, g, b, a = pix[xx, yy]
                    if a < 20:
                        touches_transparent = True
                        continue
                    nidx = yy * w + xx
                    if not visited[nidx]:
                        if is_neutral_white(xx, yy):
                            visited[nidx] = 1
                            q.append((xx, yy))
                        else:
                            border_mins.append(min(r, g, b))
            if not touches_transparent and len(comp) >= 25 and border_mins:
                mean_border = sum(border_mins) / len(border_mins)
                if mean_border < 225:
                    sx, sy = comp[len(comp) // 2]
                    seeds.append((sx / w, sy / h))
    return seeds


def _find_ref_alpha_hole_seeds(
    outer_cleaned: Image.Image,
    ref_rgba: Image.Image,
    min_lum: int,
    max_chroma: int,
) -> list[tuple[float, float]]:
    """Map interior transparent regions from an existing static cutout into normalized hole seeds."""
    ref_alpha_full = ref_rgba.getchannel("A")
    ref_bbox = ref_alpha_full.point(lambda p: 255 if p > 12 else 0).getbbox()
    cell_bbox = _alpha_bbox(outer_cleaned)
    if ref_bbox is None or cell_bbox is None:
        return []

    ref_crop = ref_alpha_full.crop(ref_bbox)
    cb_w = max(1, cell_bbox[2] - cell_bbox[0])
    cb_h = max(1, cell_bbox[3] - cell_bbox[1])
    # Expand opaque silhouette slightly before finding interior alpha==0 holes for safety margin
    dilated_ref = ref_crop.resize((cb_w, cb_h), Image.Resampling.BILINEAR).filter(ImageFilter.MaxFilter(5))
    mask_pix = dilated_ref.load()
    cell_pix = outer_cleaned.load()
    w, h = outer_cleaned.size

    visited = bytearray(cb_w * cb_h)
    seeds: list[tuple[float, float]] = []
    for y in range(1, cb_h - 1):
        for x in range(1, cb_w - 1):
            idx = y * cb_w + x
            if visited[idx] or mask_pix[x, y] >= 20:
                continue
            cx, cy = cell_bbox[0] + x, cell_bbox[1] + y
            r, g, b, a = cell_pix[cx, cy]
            if a < 200 or not _STATIC_PREP.is_bg_candidate(r, g, b, min_lum, max_chroma):
                continue
            q = deque([(x, y)])
            visited[idx] = 1
            comp: list[tuple[int, int]] = []
            while q:
                qx, qy = q.popleft()
                comp.append((qx, qy))
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = qx + dx, qy + dy
                    if 0 <= nx < cb_w and 0 <= ny < cb_h:
                        nidx = ny * cb_w + nx
                        if not visited[nidx] and mask_pix[nx, ny] < 20:
                            ccx, ccy = cell_bbox[0] + nx, cell_bbox[1] + ny
                            rr, gg, bb, aa = cell_pix[ccx, ccy]
                            if aa >= 200 and _STATIC_PREP.is_bg_candidate(rr, gg, bb, min_lum, max_chroma):
                                visited[nidx] = 1
                                q.append((nx, ny))
            if len(comp) >= 12:
                sx, sy = comp[len(comp) // 2]
                seeds.append(((cell_bbox[0] + sx) / w, (cell_bbox[1] + sy) / h))
    return seeds


def _clean_frame(
    rgba: Image.Image,
    min_lum: int,
    max_chroma: int,
    holes: list[tuple[float, float]],
    auto_holes: bool,
    ref_rgba: Image.Image | None,
) -> Image.Image:
    if _corners_are_transparent(rgba):
        return _defringe_rgba(rgba)

    out = _STATIC_PREP.flood_fill_background(
        rgba, min_lum=min_lum, max_chroma=max_chroma, holes=holes
    )
    extra_holes: list[tuple[float, float]] = []
    if ref_rgba is not None:
        extra_holes.extend(_find_ref_alpha_hole_seeds(out, ref_rgba, min_lum=min_lum, max_chroma=max_chroma))
    if auto_holes:
        extra_holes.extend(_find_auto_hole_seeds(out))

    if extra_holes:
        out = _STATIC_PREP.flood_fill_background(
            rgba, min_lum=min_lum, max_chroma=max_chroma, holes=[*holes, *extra_holes]
        )
    return out


def _alpha_bbox(frame: Image.Image) -> tuple[int, int, int, int] | None:
    return frame.getchannel("A").point(lambda p: 255 if p > 12 else 0).getbbox()


def _stabilize_frames(
    frames: list[Image.Image],
    align: str,
) -> list[Image.Image]:
    """Align frames onto a uniform canvas when grid cells drift or sizes differ slightly."""
    max_w = max(f.width for f in frames)
    max_h = max(f.height for f in frames)
    padded: list[Image.Image] = []
    for f in frames:
        if f.width == max_w and f.height == max_h:
            padded.append(f)
        else:
            c = Image.new("RGBA", (max_w, max_h), (0, 0, 0, 0))
            c.paste(f, (0, 0), f)
            padded.append(c)

    bboxes = [_alpha_bbox(f) for f in padded]
    valid = [b for b in bboxes if b is not None]
    if not valid:
        return padded

    cxs = [(b[0] + b[2]) / 2.0 for b in valid]
    y1s = [b[3] for b in valid]
    cys = [(b[1] + b[3]) / 2.0 for b in valid]
    cx_drift = max(cxs) - min(cxs)
    y1_drift = max(y1s) - min(y1s)

    mode = align
    if mode == "auto":
        drift_limit = max(8.0, max_w * 0.025)
        mode = "union" if (cx_drift <= drift_limit and y1_drift <= drift_limit) else "bottom"

    if mode == "union":
        return padded

    med_y1 = median(y1s)
    med_cy = median(cys)
    med_w = median([b[2] - b[0] for b in valid])
    med_h = median([b[3] - b[1] for b in valid])
    anchor_x = max_w // 2
    anchor_y1 = int(round(med_y1))
    anchor_cy = int(round(med_cy))

    out: list[Image.Image] = []
    for frame, b in zip(padded, bboxes):
        if b is None:
            out.append(Image.new("RGBA", (max_w, max_h), (0, 0, 0, 0)))
            continue
        bw = max(1, b[2] - b[0])
        bh = max(1, b[3] - b[1])
        cropped = frame.crop(b)
        scale_x = med_w / bw
        scale_y = med_h / bh
        scale = max(0.92, min(1.08, (scale_x + scale_y) * 0.5))
        if abs(scale - 1.0) > 0.015:
            nw = max(1, int(round(bw * scale)))
            nh = max(1, int(round(bh * scale)))
            cropped = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
        else:
            nw, nh = bw, bh
        dx = int(round(anchor_x - nw / 2.0))
        dy = int(round(anchor_cy - nh / 2.0)) if mode == "center" else int(round(anchor_y1 - nh))
        canvas = Image.new("RGBA", (max_w, max_h), (0, 0, 0, 0))
        canvas.paste(cropped, (max(0, min(max_w - nw, dx)), max(0, min(max_h - nh, dy))), cropped)
        out.append(canvas)
    return out


def extract_cleaned_frames(
    input_path: Path,
    grid: tuple[int, int] | None,
    align: str,
    min_lum: int,
    max_chroma: int,
    holes: list[tuple[float, float]],
    auto_holes: bool,
    ref_alpha_path: Path | None,
    fallback_duration_ms: int,
) -> tuple[list[Image.Image], list[int]]:
    ref_rgba: Image.Image | None = None
    if ref_alpha_path is not None:
        rp = ref_alpha_path if ref_alpha_path.is_absolute() else REPO_ROOT / ref_alpha_path
        with Image.open(rp) as rim:
            ref_rgba = rim.convert("RGBA")

    cleaned: list[Image.Image] = []
    durations: list[int] = []

    with Image.open(input_path) as im:
        if grid is not None:
            cols, rows = grid
            sheet = im.convert("RGBA")
            cw = sheet.width / cols
            ch = sheet.height / rows
            for r in range(rows):
                for c in range(cols):
                    x0 = int(round(c * cw))
                    y0 = int(round(r * ch))
                    x1 = int(round((c + 1) * cw))
                    y1 = int(round((r + 1) * ch))
                    cell = sheet.crop((x0, y0, x1, y1))
                    cleaned.append(
                        _clean_frame(cell, min_lum, max_chroma, holes, auto_holes, ref_rgba)
                    )
                    durations.append(fallback_duration_ms)
        else:
            for frame in ImageSequence.Iterator(im):
                raw_dur = frame.info.get("duration") or im.info.get("duration") or fallback_duration_ms
                dur = max(160, min(320, int(raw_dur) if raw_dur else fallback_duration_ms))
                rgba = frame.convert("RGBA")
                cleaned.append(
                    _clean_frame(rgba, min_lum, max_chroma, holes, auto_holes, ref_rgba)
                )
                durations.append(dur)

    if len(cleaned) < 2:
        raise RuntimeError(f"Expected >= 2 animation frames in {input_path}, got {len(cleaned)}")

    cleaned = _stabilize_frames(cleaned, align=align)
    return cleaned, durations


def compute_union_bbox(frames: list[Image.Image]) -> tuple[int, int, int, int] | None:
    union_bbox: tuple[int, int, int, int] | None = None
    for frame in frames:
        b = _alpha_bbox(frame)
        if b is None:
            continue
        if union_bbox is None:
            union_bbox = b
        else:
            union_bbox = (
                min(union_bbox[0], b[0]),
                min(union_bbox[1], b[1]),
                max(union_bbox[2], b[2]),
                max(union_bbox[3], b[3]),
            )
    return union_bbox


def fit_frames_to_variant(
    frames: list[Image.Image],
    union_bbox: tuple[int, int, int, int] | None,
    variant: str,
) -> list[Image.Image]:
    spec = VARIANT_SPECS[variant]
    canvas_w, canvas_h = spec["canvas"]
    max_w, max_h = spec["max"]
    bottom_pad = spec["bottom_pad"]

    bbox = union_bbox or (0, 0, frames[0].width, frames[0].height)
    uw = max(1, bbox[2] - bbox[0])
    uh = max(1, bbox[3] - bbox[1])
    scale = min(max_w / uw, max_h / uh)
    nw = max(1, int(round(uw * scale)))
    nh = max(1, int(round(uh * scale)))

    px = (canvas_w - nw) // 2
    py = (canvas_h - nh) // 2 if bottom_pad is None else max(10, canvas_h - bottom_pad - nh)

    fitted: list[Image.Image] = []
    for frame in frames:
        cropped = frame.crop(bbox)
        resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
        canvas.paste(resized, (px, py), resized)
        fitted.append(canvas)
    return fitted


def encode_animated_webp(
    frames: list[Image.Image],
    durations: list[int],
    out_path: Path,
    quality: int,
    max_kb: int,
) -> int:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    quality_steps = []
    for q in (quality, 72, 64, 56):
        if q not in quality_steps and q <= quality:
            quality_steps.append(q)

    with tempfile.TemporaryDirectory() as td_str:
        td = Path(td_str)
        frame_paths: list[Path] = []
        for idx, frame in enumerate(frames):
            fp = td / f"frame_{idx:02d}.png"
            frame.save(fp, "PNG")
            frame_paths.append(fp)

        raw_out = td / "anim_raw.webp"
        mux_out = td / "anim_mux.webp"
        for q_try in quality_steps:
            cmd = [IMG2WEBP_BIN, "-loop", "0", "-min_size", "-m", "4"]
            for fp, dur in zip(frame_paths, durations):
                cmd.extend(["-d", str(dur), "-lossy", "-q", str(q_try), str(fp)])
            cmd.extend(["-o", str(raw_out)])
            subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

            if Path(WEBMUX_BIN).exists():
                subprocess.run(
                    [WEBMUX_BIN, "-set", "bgcolor", "0,0,0,0", str(raw_out), "-o", str(mux_out)],
                    check=True,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.PIPE,
                )
                candidate = mux_out
            else:
                candidate = raw_out

            size_bytes = candidate.stat().st_size
            out_path.write_bytes(candidate.read_bytes())
            if size_bytes <= max_kb * 1024 or q_try == quality_steps[-1]:
                if size_bytes > max_kb * 1024:
                    print(
                        f"Warning: {out_path.name} is {size_bytes // 1024} KiB > {max_kb} KiB target even at q={q_try}",
                        file=sys.stderr,
                    )
                return q_try
    return quality


def save_static_fallback(frame0: Image.Image, out_path: Path, preserve_existing: bool) -> None:
    if preserve_existing and out_path.exists() and out_path.stat().st_size > 0:
        return
    out_path.parent.mkdir(parents=True, exist_ok=True)
    frame0.save(out_path, "WEBP", quality=88, method=6)


def render_qa_sheet(
    frames: list[Image.Image],
    durations: list[int],
    webp_path: Path,
    icon_path: Path | None,
    qa_path: Path,
) -> None:
    qa_path.parent.mkdir(parents=True, exist_ok=True)
    n = len(frames)
    if n >= 7:
        sample_indices = [0, 2, 4, 6]
    elif n >= 4:
        sample_indices = sorted({0, n // 3, (2 * n) // 3, n - 1})[:4]
    else:
        sample_indices = list(range(n))

    cols = len(sample_indices)
    tile_w, tile_h = 260, 190
    gap = 14
    header_h = 46
    width = gap + cols * (tile_w + gap)
    height = header_h + gap + 2 * (tile_h + gap)

    sheet = Image.new("RGB", (width, height), "#6f5d49")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()

    kb = webp_path.stat().st_size / 1024.0
    fw, fh = frames[0].size
    title = f"{webp_path.name} | {n} frames ({fw}x{fh}) | {durations[0]}ms | {kb:.1f} KiB"
    if icon_path and icon_path.exists():
        title += f" | icon: {icon_path.stat().st_size / 1024.0:.1f} KiB"
    draw.text((gap, 14), title, fill="#fff6eb", font=font)

    rows = [
        ("Light #f6eadb", "#f6eadb", "#2b2118", "#d8bea0"),
        ("Dark #15100b", "#15100b", "#efe3ce", "#3a2b1f"),
    ]
    for r_idx, (row_label, bg_hex, fg_hex, border_hex) in enumerate(rows):
        y0 = header_h + gap + r_idx * (tile_h + gap)
        for c_idx, f_idx in enumerate(sample_indices):
            x0 = gap + c_idx * (tile_w + gap)
            draw.rounded_rectangle(
                [x0, y0, x0 + tile_w, y0 + tile_h],
                radius=12,
                fill=bg_hex,
                outline=border_hex,
                width=2,
            )
            sample = frames[f_idx].copy()
            sample.thumbnail((tile_w - 22, tile_h - 36), Image.Resampling.LANCZOS)
            tx = x0 + (tile_w - sample.width) // 2
            ty = y0 + (tile_h - 22 - sample.height) // 2
            sheet.paste(sample, (tx, ty), sample)
            draw.text((x0 + 10, y0 + tile_h - 20), f"f{f_idx} · {row_label}", fill=fg_hex, font=font)

    sheet.save(qa_path, "PNG")


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare transparent animated WebP asset for SuperAda.")
    parser.add_argument("input", type=Path, help="Input animated GIF or spritesheet image path")
    parser.add_argument("slug", help="Asset slug (writes <slug>.webp and <slug>-static.webp)")
    parser.add_argument("--out-dir", type=Path, default=Path("public/images/site"), help="Destination directory")
    parser.add_argument("--variant", choices=sorted(VARIANT_SPECS), default="card", help="Target canvas spec")
    parser.add_argument("--grid", type=_parse_grid, default=None, help="Spritesheet grid COLS,ROWS (e.g. 4,2)")
    parser.add_argument("--align", choices=("auto", "union", "bottom", "center"), default="auto", help="Cross-frame alignment strategy")
    parser.add_argument("--also-icon", action="store_true", help="Also emit 160x160 <slug>-icon.webp (+ static)")
    parser.add_argument("--min-lum", type=int, default=244, help="Minimum RGB luminance for white background")
    parser.add_argument("--max-chroma", type=int, default=8, help="Maximum RGB channel spread for white background")
    parser.add_argument("--hole", type=_STATIC_PREP.parse_hole, action="append", default=[], help="Normalized x,y hole coord")
    parser.add_argument("--auto-holes", action="store_true", help="Detect interior pure-white gaps bounded by dark/non-cream rims")
    parser.add_argument("--ref-alpha", type=Path, default=None, help="Existing static WebP cutout to transfer interior hole seeds")
    parser.add_argument("--duration-ms", type=int, default=220, help="Fallback frame duration in ms")
    parser.add_argument("--quality", type=int, default=80, help="Initial lossy WebP quality")
    parser.add_argument("--max-kb", type=int, default=None, help="Target size ceiling in KiB")
    parser.add_argument("--preserve-static", action="store_true", help="Keep existing <slug>-static.webp if non-empty")
    parser.add_argument("--qa-out", type=Path, default=None, help="Optional multi-frame Light/Dark QA PNG path")
    args = parser.parse_args()

    out_dir = args.out_dir if args.out_dir.is_absolute() else REPO_ROOT / args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    max_kb = args.max_kb if args.max_kb is not None else VARIANT_SPECS[args.variant]["default_max_kb"]

    cleaned_frames, durations = extract_cleaned_frames(
        args.input,
        grid=args.grid,
        align=args.align,
        min_lum=args.min_lum,
        max_chroma=args.max_chroma,
        holes=args.hole,
        auto_holes=args.auto_holes,
        ref_alpha_path=args.ref_alpha,
        fallback_duration_ms=args.duration_ms,
    )
    union_bbox = compute_union_bbox(cleaned_frames)
    fitted = fit_frames_to_variant(cleaned_frames, union_bbox, args.variant)

    webp_path = out_dir / f"{args.slug}.webp"
    static_path = out_dir / f"{args.slug}-static.webp"
    q_used = encode_animated_webp(fitted, durations, webp_path, quality=args.quality, max_kb=max_kb)
    save_static_fallback(fitted[0], static_path, preserve_existing=args.preserve_static)

    icon_path: Path | None = None
    if args.also_icon and args.variant != "icon":
        icon_frames = fit_frames_to_variant(cleaned_frames, union_bbox, "icon")
        icon_path = out_dir / f"{args.slug}-icon.webp"
        icon_static_path = out_dir / f"{args.slug}-icon-static.webp"
        encode_animated_webp(
            icon_frames,
            durations,
            icon_path,
            quality=args.quality,
            max_kb=VARIANT_SPECS["icon"]["default_max_kb"],
        )
        save_static_fallback(icon_frames[0], icon_static_path, preserve_existing=args.preserve_static)

    if args.qa_out:
        render_qa_sheet(fitted, durations, webp_path, icon_path, args.qa_out)

    msg = f"Wrote {webp_path} ({len(fitted)} frames, {fitted[0].width}x{fitted[0].height}, q={q_used}, {webp_path.stat().st_size / 1024:.1f} KiB)"
    if icon_path:
        msg += f" + {icon_path.name} ({icon_path.stat().st_size / 1024:.1f} KiB)"
    print(msg)


if __name__ == "__main__":
    main()
