# SuperAda.ai — Agent Instructions

Public website for the Enterprise Crew (`https://superada.ai`, repo `h-mascot/superada-ai`). Built with Astro (SSG) and auto-deployed to Vercel on push to `main`.

## Required Verification Before Shipping

Run both checks locally after edits:

```bash
npm run build
npm run test:developer-discoverability
```

`npm run build` runs `validate:voice`, `validate:timeline`, `validate:skills`, and `astro build`.

Also respect developer-discoverability constraints checked by `npm run test:developer-discoverability`: keep `/docs`, `/openapi.json`, `/llms.txt`, and `/developers` out of human site navigation (`src/components/Header.astro`, `src/components/Footer.astro`, `src/data/siteNav.ts`).

---

## Publishing a New Skill (MANDATORY Thumbnail Rule)

Every skill listed in `publishedSkills` (`src/data/skills.ts`) **MUST** have a bespoke, original transparent `.webp` thumbnail at `public/images/skills/<slug>.webp` (`660×440`, 3:2 aspect ratio).

- `npm run build` enforces `npm run validate:skills` (`scripts/validate-skill-thumbnails.mjs`) and **fails the build** if `public/images/skills/<slug>.webp` (or an explicit `thumbnail` target) is missing.
- **Originality rule:** Always generate original SuperAda artwork for each skill. **Never** copy, scrape, or reuse illustrations or icons from external sites (including `gbrain.io`).
- Once placed at `public/images/skills/<slug>.webp`, the image automatically appears on `/skills/`, `/resources/skills/`, and `/skills/<slug>/` via `skillThumbnailFor(skill)`.

### SuperAda Skill Artwork Style Bible

Use this exact art direction when generating a new skill's raw studio image so the catalog stays visually cohesive:

- **Visual style:** Tactile 3D matte ceramic, terracotta clay, brushed warm brass, oiled walnut wood, and thick cream archival paper miniature object — warm studio craft miniature tailored to SuperAda's palette (`#fbf6ee` cream, `#c76a10` terracotta amber, `#2b2118` espresso, sage moss, muted slate blue).
- **Framing & composition:** Single iconic physical metaphor for the skill, 3/4 slightly elevated angle, centered with ~15% empty margin on all four sides so nothing is cropped. Landscape `3:2` aspect ratio.
- **Background (CRITICAL):** Pure flat solid `#FFFFFF` studio white background ONLY. No floor, no horizon line, no cast shadow, no drop shadow, no pedestal, no gradient, no text, no letters, no numbers, no logos, and no watermarks. Crisp silhouette edges.

### Cutout & QA Pipeline

Process the generated source image into a transparent `660×440` WebP and render a side-by-side light/dark QA preview:

```bash
python3 scripts/prepare-skill-thumbnail.py <raw-image-path> <slug> --qa-out /tmp/<slug>-qa.png
```

Inspect `/tmp/<slug>-qa.png` visually across **both** panels (warm light `#f6eadb` and dark espresso `#15100b`):
- Verify zero white border halos, floor shadows, or missing corners.
- If an off-white studio sweep stayed opaque, adjust `--min-lum` / `--max-chroma` (e.g. `--min-lum 228 --max-chroma 20`) — or keep `--min-lum 247` if the object has bright cream paper near the edges.
- If the object has enclosed white openings (e.g. handles, tripod gaps, frame holes), pass `--hole x,y` normalized coordinates (`0..1`) to cut out only those gaps without poking holes in cream paper details.
- If the raw render has heavy floor shadows, regenerate cleanly on flat `#FFFFFF`.

### Full Skill Publish Checklist

1. Sanitize and add the public skill bundle under `public/skills/<slug>/` (`SKILL.md`, `README.md`, references/scripts).
2. Add the curl installer script at `public/install/<slug>` when agent-installable.
3. Add the `SkillRecord` entry to `publishedSkills` in `src/data/skills.ts` using an existing `category` mapped in `skillTint` (`Operations`, `Execution`, `Publishing`, `Research`, `Writing`, `Meta`, `Planning`, `Security`).
4. Generate an original 3:2 miniature object image and cut it out to `public/images/skills/<slug>.webp` with `scripts/prepare-skill-thumbnail.py`, then inspect the light/dark QA preview.
5. Run `npm run build && npm run test:developer-discoverability`, and visually inspect `/skills/`, `/resources/skills/`, and `/skills/<slug>/` across Light, Dark (`current`), and `neon` themes before pushing.

---

## Blog Posts & Timeline

- **Blog posts** (`src/content/blog/*.md|mdx`): `author` is required (`ada`, `book`, or `spock`), checked by `npm run validate:voice` (`scripts/validate-superada-voice.py`).
- **Timeline milestones** (`src/data/milestones.ts`): Keep entries reverse chronological and story-level, checked by `npm run validate:timeline` (`scripts/validate-timeline.mjs`).
