#!/usr/bin/env python3
"""
Generate or animate SuperAda tactile craft miniature 4x2 spritesheets via
Codex CLI (`--enable image_generation`) and post-process them into transparent
animated WebP + static fallback + optional 160x160 icon + Light/Dark QA sheet.

Usage:
  python3 scripts/generate-animated-asset.py \
    --manifest scripts/animated-assets-manifest.json \
    [--group site|resources_hubs|resources_items|skills] \
    [--only slug1,slug2] \
    [--concurrency 4] \
    [--force] \
    [--skip-prepare]
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[1]
PREPARE_SCRIPT = REPO_ROOT / "scripts" / "prepare-animated-asset.py"
CODEX_HOME = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex"))
GENERATED_IMAGES_DIR = CODEX_HOME / "generated_images"
CODEX_WORKDIR = Path("/tmp/superada-anim-workdir")
INPUT_COMPOSITE_DIR = Path("/tmp/superada-anim-in")
RAW_IMG_DIR = Path("/tmp/superada-anim-raw")
QA_DIR = Path("/tmp/superada-anim-qa")
LOG_DIR = Path("/tmp/superada-anim-logs")

STYLE_BIBLE = (
    "Tactile 3D studio craft miniature made of matte terracotta clay, glazed cream ceramic, "
    "brushed warm brass, oiled walnut wood, and thick cream archival paper. Warm cohesive palette: "
    "#fbf6ee cream, #c76a10 terracotta amber, #2b2118 espresso, sage moss, and muted slate blue. "
    "Single iconic physical object photographed from a slightly elevated 3/4 isometric studio angle, "
    "completely locked stationary camera and base position across all cells, centered with generous ~15% pure white margin inside each cell. "
    "Soft diffused daylight studio softbox lighting, crisp clean silhouette edges. "
    "Pure flat solid #FFFFFF studio white background ONLY — NO dividing grid lines, NO cell borders, NO floor, "
    "NO horizon line, NO cast shadow, NO drop shadow, NO pedestal, NO backdrop sweep, NO gradient, NO text, NO letters, "
    "NO numbers, NO logos, NO watermarks."
)


def _prepare_reference_png(source_webp: Path, slug: str) -> Path:
    INPUT_COMPOSITE_DIR.mkdir(parents=True, exist_ok=True)
    src = source_webp if source_webp.is_absolute() else REPO_ROOT / source_webp
    out_png = INPUT_COMPOSITE_DIR / f"{slug}.png"
    with Image.open(src) as im:
        rgba = im.convert("RGBA")
        alpha = rgba.getchannel("A")
        bbox = alpha.point(lambda p: 255 if p > 12 else 0).getbbox()
        if bbox:
            rgba = rgba.crop(bbox)
        canvas = Image.new("RGBA", (1024, 680), (255, 255, 255, 255))
        scale = min(760 / max(1, rgba.width), 500 / max(1, rgba.height))
        nw = max(1, int(round(rgba.width * scale)))
        nh = max(1, int(round(rgba.height * scale)))
        resized = rgba.resize((nw, nh), Image.Resampling.LANCZOS)
        px = (1024 - nw) // 2
        py = (680 - nh) // 2
        canvas.paste(resized, (px, py), resized)
        canvas.convert("RGB").save(out_png, "PNG")
    return out_png


def _build_codex_prompt(entry: dict, ref_png: Path | None) -> str:
    mode = entry.get("mode", "create")
    subject = entry["subject"]
    motion = entry["motion"]
    extra = entry.get("extra", "")

    if mode == "animate-existing":
        assert ref_png is not None
        return (
            f"First inspect `{ref_png}` with `view_image` so it is loaded in context.\n"
            f"Do NOT modify any repository files. Do NOT read skills or run shell commands. Call `tools.image_gen__imagegen` ONCE using:\n"
            f'- `referenced_image_paths`: ["{ref_png}"]\n'
            f'- `transparent_background`: false\n\n'
            f"Prompt for `imagegen`:\n"
            f"Wide horizontal 2:1 landscape sprite sheet containing exactly 8 equal rectangular cells arranged in 4 columns by 2 rows "
            f"(left-to-right, top-to-bottom), animating the exact miniature object shown in the reference image across 8 seamless calm "
            f"stop-motion frames (frame 8 looping smoothly back into frame 1). Keep the exact shape, proportions, 3/4 camera angle, "
            f"camera lock, base position, materials (matte ceramic, terracotta, warm brass, oiled walnut, cream paper), colors, and lighting unchanged. "
            f"Animate subtly frame-by-frame: {motion} "
            f"Pure flat solid #FFFFFF studio white background ONLY with generous margins inside every cell — NO dividing grid lines, "
            f"NO borders, NO floor, NO cast shadow, NO drop shadow, NO text, NO numbers, NO watermarks. {extra}\n\n"
            f"In your final reply, print ONLY the local filesystem `.png` path returned/saved."
        )

    return (
        f"Do NOT modify any repository files. Do NOT read skills or run shell commands. Call `tools.image_gen__imagegen` ONCE using:\n"
        f'- `transparent_background`: false\n'
        f"- Omit `referenced_image_paths` and `num_last_images_to_include`.\n\n"
        f"Prompt for `imagegen`:\n"
        f"Wide horizontal 2:1 landscape sprite sheet containing exactly 8 equal rectangular cells arranged in 4 columns by 2 rows "
        f"(left-to-right, top-to-bottom) showing a calm seamless 8-frame looping animation where frame 8 returns cleanly into frame 1.\n"
        f"{STYLE_BIBLE}\n"
        f"Subject: {subject}\n"
        f"Looping motion across the 8 frames: {motion}\n"
        f"{extra}\n\n"
        f"In your final reply, print ONLY the local filesystem `.png` path returned/saved."
    )


def _find_generated_png(
    thread_id: str | None,
    last_message: str,
    stdout_text: str,
    started_at: float,
) -> Path | None:
    if thread_id:
        sdir = GENERATED_IMAGES_DIR / thread_id
        if sdir.exists():
            pngs = sorted(sdir.glob("*.png"), key=lambda p: p.stat().st_mtime, reverse=True)
            if pngs:
                return pngs[0]

    for blob in (last_message, stdout_text):
        for match in re.findall(r"(?:/|~|\$CODEX_HOME)[^\s\"'`<>]+\.png", blob):
            resolved = match.replace("$CODEX_HOME", str(CODEX_HOME))
            p = Path(resolved).expanduser()
            if p.exists() and p.stat().st_size > 0:
                return p

    if GENERATED_IMAGES_DIR.exists():
        candidates = [
            p
            for p in GENERATED_IMAGES_DIR.rglob("*.png")
            if p.is_file() and p.stat().st_mtime >= started_at - 1.0 and p.stat().st_size > 0
        ]
        if len(candidates) == 1:
            return candidates[0]
        if candidates and thread_id:
            for p in candidates:
                if thread_id in str(p):
                    return p
    return None


def _output_exists(entry: dict) -> bool:
    out_dir = REPO_ROOT / entry["out_dir"]
    slug = entry.get("output_slug", entry["slug"])
    anim = out_dir / f"{slug}.webp"
    static = out_dir / f"{slug}-static.webp"
    if not (anim.exists() and anim.stat().st_size > 0 and static.exists() and static.stat().st_size > 0):
        return False
    if entry.get("also_icon"):
        icon = out_dir / f"{slug}-icon.webp"
        icon_s = out_dir / f"{slug}-icon-static.webp"
        if not (icon.exists() and icon.stat().st_size > 0 and icon_s.exists() and icon_s.stat().st_size > 0):
            return False
    try:
        with Image.open(anim) as im:
            if not getattr(im, "is_animated", False) or getattr(im, "n_frames", 1) < 2:
                return False
    except Exception:
        return False
    return True


def process_entry(entry: dict, force: bool, skip_prepare: bool, raw_only: bool) -> dict:
    group = entry["group"]
    slug = entry["slug"]
    out_slug = entry.get("output_slug", slug)
    mode = entry.get("mode", "create")

    if not force and not raw_only and _output_exists(entry):
        return {"slug": slug, "group": group, "status": "skipped_existing"}

    raw_png = RAW_IMG_DIR / group / f"{slug}.png"
    raw_png.parent.mkdir(parents=True, exist_ok=True)
    qa_out = QA_DIR / group / f"{out_slug}-qa.png"
    log_path = LOG_DIR / group / f"{slug}.log"
    log_path.parent.mkdir(parents=True, exist_ok=True)

    if force or not raw_png.exists() or raw_png.stat().st_size == 0:
        CODEX_WORKDIR.mkdir(parents=True, exist_ok=True)
        ref_png = _prepare_reference_png(Path(entry["source_webp"]), slug) if mode == "animate-existing" else None
        prompt = _build_codex_prompt(entry, ref_png)
        last_msg_file = LOG_DIR / group / f"{slug}.last.txt"

        cmd = [
            "codex",
            "exec",
            "--skip-git-repo-check",
            "--ignore-user-config",
            "--json",
            "-s",
            "read-only",
            "-C",
            str(CODEX_WORKDIR),
            "-c",
            'model="gpt-6.2-astra"',
            "--enable",
            "image_generation",
            "-o",
            str(last_msg_file),
            prompt,
        ]
        started_at = time.time()
        combined = ""
        res = None
        timeout_s = 115
        max_attempts = 3
        for attempt in range(max_attempts):
            try:
                res = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_s)
                combined = (res.stdout or "") + "\n" + (res.stderr or "")
                log_path.write_text(combined, encoding="utf-8")
                if res.returncode == 0:
                    break
            except subprocess.TimeoutExpired as exc:
                out_s = exc.stdout.decode("utf-8", "ignore") if isinstance(exc.stdout, bytes) else (exc.stdout or "")
                err_s = exc.stderr.decode("utf-8", "ignore") if isinstance(exc.stderr, bytes) else (exc.stderr or "")
                combined = out_s + "\n" + err_s + f"\nTIMEOUT attempt {attempt + 1} after {timeout_s}s\n"
                log_path.write_text(combined, encoding="utf-8")
                if attempt + 1 < max_attempts:
                    continue
                raise RuntimeError(f"[{group}/{slug}] codex exec timed out after {timeout_s}s ({max_attempts} attempts)")

        assert res is not None
        if res.returncode != 0:
            raise RuntimeError(f"[{group}/{slug}] codex exec failed ({res.returncode}): {combined[-600:]}")

        m_tid = re.search(r'"thread_id"\s*:\s*"([0-9a-f-]{16,})"', combined)
        thread_id = m_tid.group(1) if m_tid else None
        last_msg = last_msg_file.read_text(encoding="utf-8", errors="ignore") if last_msg_file.exists() else ""

        png_src = _find_generated_png(thread_id, last_msg, combined, started_at)
        if png_src is None:
            raise RuntimeError(f"[{group}/{slug}] could not locate generated .png (thread_id={thread_id}). Last msg: {last_msg[:300]}")

        shutil.copy2(png_src, raw_png)

    if skip_prepare or raw_only:
        return {"slug": slug, "group": group, "status": "generated_raw", "raw_png": str(raw_png)}

    prep_cmd = [
        sys.executable,
        str(PREPARE_SCRIPT),
        str(raw_png),
        out_slug,
        "--out-dir",
        entry["out_dir"],
        "--variant",
        entry.get("variant", "card"),
        "--grid",
        entry.get("grid", "4,2"),
        "--align",
        entry.get("align", "auto"),
        "--min-lum",
        str(entry.get("min_lum", 244)),
        "--max-chroma",
        str(entry.get("max_chroma", 8)),
        "--duration-ms",
        str(entry.get("duration_ms", 220)),
        "--quality",
        str(entry.get("quality", 80)),
        "--qa-out",
        str(qa_out),
    ]
    if entry.get("also_icon"):
        prep_cmd.append("--also-icon")
    if entry.get("preserve_static"):
        prep_cmd.append("--preserve-static")
    if entry.get("max_kb"):
        prep_cmd.extend(["--max-kb", str(entry["max_kb"])])
    if mode == "animate-existing" and entry.get("source_webp"):
        prep_cmd.extend(["--ref-alpha", entry["source_webp"]])
    if entry.get("auto_holes", True):
        prep_cmd.append("--auto-holes")
    for hx, hy in entry.get("holes", []):
        prep_cmd.extend(["--hole", f"{hx},{hy}"])

    prep = subprocess.run(prep_cmd, capture_output=True, text=True)
    if prep.returncode != 0:
        raise RuntimeError(f"[{group}/{slug}] prepare-animated-asset failed:\n{prep.stderr}\n{prep.stdout}")

    return {
        "slug": slug,
        "group": group,
        "status": "ok",
        "detail": prep.stdout.strip(),
        "qa": str(qa_out),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Batch-generate SuperAda animated WebP 4x2 spritesheets via Codex.")
    parser.add_argument("--manifest", type=Path, default=Path("scripts/animated-assets-manifest.json"))
    parser.add_argument("--group", type=str, default=None, help="Filter manifest group")
    parser.add_argument("--only", type=str, default=None, help="Comma-separated slugs to process")
    parser.add_argument("--concurrency", type=int, default=4, help="Parallel codex exec workers")
    parser.add_argument("--force", action="store_true", help="Regenerate even if output exists")
    parser.add_argument("--skip-prepare", action="store_true", help="Skip WebP post-processing")
    parser.add_argument("--raw-only", action="store_true", help="Alias for --skip-prepare")
    args = parser.parse_args()

    manifest_path = args.manifest if args.manifest.is_absolute() else REPO_ROOT / args.manifest
    entries = json.loads(manifest_path.read_text(encoding="utf-8"))

    only_set = {s.strip() for s in args.only.split(",") if s.strip()} if args.only else None
    selected = [
        e for e in entries
        if (args.group is None or e.get("group") == args.group)
        and (only_set is None or e.get("slug") in only_set or e.get("output_slug") in only_set)
    ]
    if not selected:
        raise SystemExit("No manifest entries matched filters.")

    print(f"Processing {len(selected)} Codex entries (concurrency={args.concurrency}, force={args.force})...")
    failures: list[tuple[str, str]] = []
    with ThreadPoolExecutor(max_workers=max(1, args.concurrency)) as pool:
        futs = {pool.submit(process_entry, e, args.force, args.skip_prepare, args.raw_only): e for e in selected}
        for fut in as_completed(futs):
            e = futs[fut]
            key = f"{e['group']}/{e['slug']}"
            try:
                res = fut.result()
                print(f"PASS {key}: {res['status']} {res.get('detail', '')}")
            except Exception as exc:
                failures.append((key, str(exc)))
                print(f"FAIL {key}: {exc}", file=sys.stderr)

    if failures:
        print(f"\n{len(failures)} failures out of {len(selected)}. Re-run with --only to retry.", file=sys.stderr)
        sys.exit(1)
    print(f"\nCompleted {len(selected)}/{len(selected)} entries successfully.")


if __name__ == "__main__":
    main()
