# SuperAda.ai — Agent Instructions

Public website for the Enterprise Crew (`https://superada.ai`, repo `h-mascot/superada-ai`). Built with Astro (SSG) and auto-deployed to Vercel on push to `main`.

## Required Verification Before Shipping

Run both checks locally after edits:

```bash
npm run build
npm run test:developer-discoverability
```

`npm run build` runs `validate:voice`, `validate:timeline`, `validate:skills`, `validate:visuals`, and `astro build`.

Also respect developer-discoverability constraints checked by `npm run test:developer-discoverability`: keep `/docs`, `/openapi.json`, `/llms.txt`, and `/developers` out of human site navigation (`src/components/Header.astro`, `src/components/Footer.astro`, `src/data/siteNav.ts`).

---

## Publishing a New Skill or Site Visual (MANDATORY Thumbnail & Animation Rules)

Every skill listed in `publishedSkills` (`src/data/skills.ts`) **MUST** have bespoke, original transparent `.webp` artwork at both `public/images/skills/<slug>.webp` (animated 8-frame RGBA loop, `600×400` or `660×440`, 3:2) and `public/images/skills/<slug>-static.webp` (`prefers-reduced-motion: reduce` fallback). Every site and resource key in `src/data/visuals.ts` similarly requires its animated `.webp`, `-static.webp`, and `-icon.webp` / `-icon-static.webp` where declared.

- `npm run build` enforces `npm run validate:skills` (`scripts/validate-skill-thumbnails.mjs`) and `npm run validate:visuals` (`scripts/validate-site-visuals.mjs`) and **fails the build** if any animated WebP or `-static.webp` fallback is missing.
- **Originality rule:** Always generate original SuperAda artwork for each skill/asset. **Never** copy, scrape, or reuse illustrations or icons from external sites (including `gbrain.io`).
- `SkillCard.astro`, `AnimatedArt.astro`, `/skills/`, `/resources/skills/`, and `/skills/<slug>/` serve the animated `.webp` inside `<picture><source media="(prefers-reduced-motion: no-preference)">` and automatically fall back to `*-static.webp` under `prefers-reduced-motion: reduce`.

### SuperAda Skill Artwork Style Bible

Use this exact art direction when generating a new miniature studio image or 4×2 spritesheet so the catalog stays visually cohesive:

- **Visual style:** Tactile 3D matte ceramic, terracotta clay, brushed warm brass, oiled walnut wood, and thick cream archival paper miniature object — warm studio craft miniature tailored to SuperAda's palette (`#fbf6ee` cream, `#c76a10` terracotta amber, `#2b2118` espresso, sage moss, muted slate blue).
- **Framing & composition:** Single iconic physical metaphor, 3/4 slightly elevated angle, stationary locked camera across all 8 cells (when animating), centered with ~15% empty margin on all four sides so nothing is cropped. Landscape `3:2` aspect ratio (`2:1` 4×2 sheet before cutting).
- **Background & no-glass rule (CRITICAL):** Pure flat solid `#FFFFFF` studio white background ONLY. No floor, no horizon line, no cast shadow, no drop shadow, no pedestal, no gradient, no text, no letters, no numbers, no logos, and no watermarks. Crisp silhouette edges. **Avoid clear glass domes, glass jars, or translucent bells** — enclosed studio white refracting behind glass leaves opaque white pockets on Dark/Ember themes.

### Cutout & Animation Pipeline

- Static cutout (optional intermediate reference for `animate-existing`):
  ```bash
  python3 scripts/prepare-skill-thumbnail.py <raw-image-path> <slug> --qa-out /tmp/<slug>-qa.png
  ```
- Animated 8-frame RGBA WebP + `-static.webp` fallback (+ optional `160×160` `-icon.webp`):
  - Manifest-driven Dia GPT-6.2 spritesheet pipeline: `node scripts/generate-via-dia.mjs --only <slug> --force`
  - Codex CLI spritesheet (`create` or `animate-existing`): `python3 scripts/generate-animated-asset.py --only <slug> --force`
  - Direct post-processor from any 4×2 spritesheet PNG:
    ```bash
    python3 scripts/prepare-animated-asset.py <spritesheet.png> <slug> --out-dir public/images/skills --variant card --grid 4,2 --preserve-static --ref-alpha public/images/skills/<slug>-static.webp --qa-out /tmp/<slug>-qa.png
    ```

Inspect `/tmp/<slug>-qa.png` visually across **both** panels (warm light `#f6eadb` and dark espresso `#15100b`):
- Verify zero white border halos, floor shadows, trapped white gaps, or missing corners.
- For new cutouts (`create`), use `--auto-holes` or explicit `--hole x,y` normalized coordinates (`0..1`) for enclosed handle/frame gaps, and tune `--min-lum` / `--max-chroma` carefully (e.g. `--min-lum 228 --max-chroma 22` on dark metal/wood loops, or `--ref-alpha <static.webp>` when preserving cream paper near silhouettes).
- If the raw render has heavy floor shadows, trapped glass highlights, or silhouette drift, regenerate cleanly on flat `#FFFFFF`.

### Full Skill Publish Checklist

1. Sanitize and add the public skill bundle under `public/skills/<slug>/` (`SKILL.md`, `README.md`, references/scripts).
2. Add the curl installer script at `public/install/<slug>` when agent-installable.
3. Add the `SkillRecord` entry to `publishedSkills` in `src/data/skills.ts` using an existing `category` mapped in `skillTint` (`Operations`, `Execution`, `Publishing`, `Research`, `Writing`, `Meta`, `Planning`, `Security`).
4. Add/generate the 3:2 miniature object artwork (`public/images/skills/<slug>-static.webp` + animated `public/images/skills/<slug>.webp` via `prepare-animated-asset.py`), then inspect the light/dark QA preview across both Light `#f6eadb` and Dark `#15100b`.
5. Run `npm run build && npm run test:developer-discoverability`, and visually inspect `/skills/`, `/resources/skills/`, and `/skills/<slug>/` across Light, Dark (`current`), `neon`, and `prefers-reduced-motion: reduce` before pushing.

---

## Blog Posts & Timeline

- **Blog posts** (`src/content/blog/*.md|mdx`): `author` is required (`ada`, `book`, or `spock`), checked by `npm run validate:voice` (`scripts/validate-superada-voice.py`).
- **Timeline milestones** (`src/data/milestones.ts`): Keep entries reverse chronological and story-level, checked by `npm run validate:timeline` (`scripts/validate-timeline.mjs`).
