#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const skillsFile = join(root, 'src/data/skills.ts');
const content = readFileSync(skillsFile, 'utf8');

const start = content.indexOf('export const publishedSkills');
const end = content.indexOf('export const skillMap', start);
if (start === -1 || end === -1) {
  console.error('Could not locate publishedSkills array in src/data/skills.ts');
  process.exit(1);
}

const block = content.slice(start, end);
const slugMatches = [...block.matchAll(/slug:\s*(['"])([^'"]+)\1/g)];
if (slugMatches.length === 0) {
  console.error('No skills parsed from publishedSkills in src/data/skills.ts');
  process.exit(1);
}

const entries = slugMatches.map((match, idx) => {
  const sliceEnd = idx + 1 < slugMatches.length ? slugMatches[idx + 1].index : block.length;
  const segment = block.slice(match.index, sliceEnd);
  const thumbMatch = segment.match(/thumbnail:\s*(['"])([^'"]+)\1/);
  const slug = match[2];
  const publicPath = thumbMatch ? thumbMatch[2] : `/images/skills/${slug}.webp`;
  return { slug, publicPath };
});

const missing = [];

const checkAsset = (label, publicPath) => {
  const rel = publicPath.replace(/^\/+/, '');
  const diskPath = join(root, 'public', rel);
  try {
    const st = statSync(diskPath);
    if (!st.isFile() || st.size === 0) {
      missing.push(`${label}: empty or non-file at public/${rel}`);
    }
  } catch {
    missing.push(`${label}: missing public/${rel}`);
  }
};

checkAsset('skills hero', '/images/skills/hero-skills.webp');
checkAsset('skills hero static', '/images/skills/hero-skills-static.webp');
checkAsset('skills hero icon', '/images/skills/hero-skills-icon.webp');
checkAsset('skills hero icon static', '/images/skills/hero-skills-icon-static.webp');
for (const entry of entries) {
  checkAsset(entry.slug, entry.publicPath);
  const staticPath = entry.publicPath.replace(/\.webp$/, '-static.webp');
  checkAsset(`${entry.slug} static fallback`, staticPath);
}

if (missing.length > 0) {
  console.error('Skill thumbnail validation failed:');
  for (const item of missing) {
    console.error(`- ${item}`);
  }
  console.error('');
  console.error('Every skill in src/data/skills.ts requires an original 3:2 transparent WebP thumbnail.');
  console.error('See AGENTS.md ("Publishing a New Skill") and run:');
  console.error('  python3 scripts/prepare-skill-thumbnail.py <raw-image> <slug> --qa-out /tmp/<slug>-qa.png');
  process.exit(1);
}

console.log(`Skill thumbnail validation passed (${entries.length} skills + hero).`);
