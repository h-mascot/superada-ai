#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const visualsFile = join(root, 'src/data/visuals.ts');
const content = readFileSync(visualsFile, 'utf8');

function extractKeysFromBlock(startMarker, endMarker) {
  const start = content.indexOf(startMarker);
  const end = content.indexOf(endMarker, start);
  if (start === -1 || end === -1) {
    throw new Error(`Could not find block between ${startMarker} and ${endMarker} in src/data/visuals.ts`);
  }
  const block = content.slice(start, end);
  return [...block.matchAll(/(?:['"]([a-z0-9-]+)['"]|^\s*([a-z0-9-]+))\s*:/gm)].map((m) => m[1] || m[2]);
}

function extractArrayStrings(startMarker, endMarker) {
  const start = content.indexOf(startMarker);
  const end = content.indexOf(endMarker, start);
  if (start === -1 || end === -1) {
    throw new Error(`Could not find array between ${startMarker} and ${endMarker} in src/data/visuals.ts`);
  }
  const block = content.slice(start, end);
  return [...block.matchAll(/['"]([a-z0-9-]+)['"]/g)].map((m) => m[1]);
}

const siteKeys = extractKeysFromBlock('const SITE_TINTS', 'const RESOURCE_TINTS');
const resourceKeys = extractKeysFromBlock('const RESOURCE_TINTS', 'export const SITE_ART_KEYS');
const hubIconKeys = extractArrayStrings('export const RESOURCE_HUB_ICON_KEYS', '];');

if (siteKeys.length === 0 || resourceKeys.length === 0 || hubIconKeys.length === 0) {
  console.error('Failed to parse artwork keys from src/data/visuals.ts');
  process.exit(1);
}

const missing = [];
const checkAsset = (label, relPublicPath) => {
  const rel = relPublicPath.replace(/^\/+/, '');
  const diskPath = join(root, 'public', rel);
  try {
    const st = statSync(diskPath);
    if (!st.isFile() || st.size < 1000) {
      missing.push(`${label}: too small or non-file at public/${rel} (${st.size} bytes)`);
    }
  } catch {
    missing.push(`${label}: missing public/${rel}`);
  }
};

for (const key of siteKeys) {
  checkAsset(`site/${key}`, `/images/site/${key}.webp`);
  checkAsset(`site/${key}-static`, `/images/site/${key}-static.webp`);
  checkAsset(`site/${key}-icon`, `/images/site/${key}-icon.webp`);
  checkAsset(`site/${key}-icon-static`, `/images/site/${key}-icon-static.webp`);
}

for (const key of resourceKeys) {
  checkAsset(`resources/${key}`, `/images/resources/${key}.webp`);
  checkAsset(`resources/${key}-static`, `/images/resources/${key}-static.webp`);
}

for (const key of hubIconKeys) {
  checkAsset(`resources/${key}-icon`, `/images/resources/${key}-icon.webp`);
  checkAsset(`resources/${key}-icon-static`, `/images/resources/${key}-icon-static.webp`);
}

if (missing.length > 0) {
  console.error('Site visual validation failed:');
  for (const item of missing) {
    console.error(`- ${item}`);
  }
  process.exit(1);
}


const blogDir = join(root, 'src/content/blog');
const diagramFenceRe = /^```\s*(mermaid|graphviz|dot|plantuml|d2)\b/i;
const rawMermaidBodyRe = /^\s*(flowchart|graph\s+(?:TD|LR|TB|RL|BT)|sequenceDiagram|stateDiagram(?:-v2)?|classDiagram|erDiagram|gantt|journey|mindmap)\b/;

function listBlogFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listBlogFiles(full));
    } else if (/\.mdx?$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const blogFiles = listBlogFiles(blogDir);
const rawDiagrams = [];

for (const file of blogFiles) {
  const rel = file.slice(root.length + 1);
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  let inFence = false;
  let fenceStartLine = 0;
  let checkedFirstBodyLine = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!inFence && line.trimStart().startsWith('```')) {
      inFence = true;
      fenceStartLine = i + 1;
      checkedFirstBodyLine = false;
      const m = line.trimStart().match(diagramFenceRe);
      if (m) {
        rawDiagrams.push(`${rel}:${fenceStartLine}: raw \`\`\`${m[1]} code fence (Astro renders this as raw text; render to PNG/SVG in public/images/blog/ instead)`);
        checkedFirstBodyLine = true;
      }
      continue;
    }
    if (inFence) {
      if (line.trimStart().startsWith('```')) {
        inFence = false;
        continue;
      }
      if (!checkedFirstBodyLine && line.trim().length > 0) {
        checkedFirstBodyLine = true;
        if (rawMermaidBodyRe.test(line)) {
          rawDiagrams.push(`${rel}:${fenceStartLine}: untagged code fence contains raw Mermaid syntax ("${line.trim().slice(0, 60)}")`);
        }
      }
    }
  }
}

if (rawDiagrams.length > 0) {
  console.error('Raw diagram fence validation failed:');
  for (const item of rawDiagrams) {
    console.error(`- ${item}`);
  }
  process.exit(1);
}

console.log(
  `Site visual validation passed (${siteKeys.length} site sets + ${resourceKeys.length} resource items + ${hubIconKeys.length} hub icons + ${blogFiles.length} blog posts checked for raw diagram fences).`,
);
