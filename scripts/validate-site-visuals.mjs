#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs';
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

console.log(
  `Site visual validation passed (${siteKeys.length} site sets + ${resourceKeys.length} resource items + ${hubIconKeys.length} hub icons).`,
);
