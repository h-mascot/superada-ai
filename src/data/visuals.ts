export type SiteArtKey =
  | 'home'
  | 'crew'
  | 'use-cases'
  | 'resources'
  | 'ship-log'
  | 'timeline'
  | 'benchy'
  | 'weekly-claw'
  | 'subscribe'
  | 'contact'
  | 'epic-chats'
  | 'search'
  | 'human-gate'
  | 'operator-docs'
  | 'public-channels'
  | 'more-drawer';

export type ResourceArtKey =
  | 'how-to-agent'
  | 'agent-workflow-atlas'
  | 'playground'
  | 'tools'
  | 'workflow-packs'
  | 'crons'
  | 'guides'
  | 'interesting'
  | 'archive'
  | 'plugins'
  | 'tool-entity'
  | 'tool-helm'
  | 'tool-shuttle'
  | 'tool-ctrl'
  | 'tool-heimdall'
  | 'cron-urgent-email'
  | 'cron-slack-triage'
  | 'cron-weekly-publisher'
  | 'cron-heartbeat'
  | 'cron-weekly-claw'
  | 'wf-entity-bootstrap'
  | 'wf-publishing-standard'
  | 'wf-model-orchestrator'
  | 'wf-canary-testing'
  | 'wf-recursive-improvement'
  | 'wf-weekly-community'
  | 'plugin-action-gate'
  | 'plugin-openclaw-gate'
  | 'plugin-entity-linker'
  | 'plugin-hermes-gate'
  | 'guide-getting-started'
  | 'guide-three-policies'
  | 'guide-68-crons'
  | 'guide-youtube-tracker'
  | 'bench-operator-index'
  | 'archive-changelog'
  | 'archive-software-factory'
  | 'archive-mascots'
  | 'interesting-humanity-3026'
  | 'interesting-spacex'
  | 'interesting-voiceclaw'
  | 'interesting-mobile-design'
  | 'interesting-research-deck'
  | 'interesting-institution';

export type AnyArtKey = SiteArtKey | ResourceArtKey | 'skills-hero';

export interface ResolvedArt {
  animated: string;
  staticSrc: string;
  width: number;
  height: number;
  tint: string;
}

const SITE_HERO_KEYS = new Set<SiteArtKey>([
  'crew',
  'use-cases',
  'resources',
  'ship-log',
  'timeline',
  'subscribe',
  'contact',
  'epic-chats',
]);

const SITE_TINTS: Record<SiteArtKey, string> = {
  home: '#c76a10',
  crew: '#7a9cbf',
  'use-cases': '#c76a10',
  resources: '#b8944a',
  'ship-log': '#c76a10',
  timeline: '#9b7aab',
  benchy: '#687a8c',
  'weekly-claw': '#c76a10',
  subscribe: '#7aab7a',
  contact: '#b8944a',
  'epic-chats': '#9b7aab',
  search: '#687a8c',
  'human-gate': '#7aab7a',
  'operator-docs': '#b8944a',
  'public-channels': '#687a8c',
  'more-drawer': '#c76a10',
};

const RESOURCE_TINTS: Record<ResourceArtKey, string> = {
  'how-to-agent': '#c76a10',
  'agent-workflow-atlas': '#b8944a',
  playground: '#7aab7a',
  tools: '#687a8c',
  'workflow-packs': '#c76a10',
  crons: '#9b7aab',
  guides: '#7aab7a',
  interesting: '#b8944a',
  archive: '#687a8c',
  plugins: '#c76a10',
  'tool-entity': '#c76a10',
  'tool-helm': '#b8944a',
  'tool-shuttle': '#7aab7a',
  'tool-ctrl': '#687a8c',
  'tool-heimdall': '#a65446',
  'cron-urgent-email': '#c76a10',
  'cron-slack-triage': '#687a8c',
  'cron-weekly-publisher': '#b8944a',
  'cron-heartbeat': '#7aab7a',
  'cron-weekly-claw': '#c76a10',
  'wf-entity-bootstrap': '#c76a10',
  'wf-publishing-standard': '#b8944a',
  'wf-model-orchestrator': '#687a8c',
  'wf-canary-testing': '#7aab7a',
  'wf-recursive-improvement': '#9b7aab',
  'wf-weekly-community': '#c76a10',
  'plugin-action-gate': '#a65446',
  'plugin-openclaw-gate': '#687a8c',
  'plugin-entity-linker': '#7aab7a',
  'plugin-hermes-gate': '#b8944a',
  'guide-getting-started': '#7aab7a',
  'guide-three-policies': '#b8944a',
  'guide-68-crons': '#9b7aab',
  'guide-youtube-tracker': '#c76a10',
  'bench-operator-index': '#687a8c',
  'archive-changelog': '#687a8c',
  'archive-software-factory': '#b8944a',
  'archive-mascots': '#7aab7a',
  'interesting-humanity-3026': '#9b7aab',
  'interesting-spacex': '#687a8c',
  'interesting-voiceclaw': '#c76a10',
  'interesting-mobile-design': '#7aab7a',
  'interesting-research-deck': '#b8944a',
  'interesting-institution': '#b8944a',
};

export const SITE_ART_KEYS = Object.keys(SITE_TINTS) as SiteArtKey[];
export const RESOURCE_ART_KEYS = Object.keys(RESOURCE_TINTS) as ResourceArtKey[];

export const RESOURCE_HUB_ICON_KEYS: ResourceArtKey[] = [
  'how-to-agent',
  'agent-workflow-atlas',
  'playground',
  'tools',
  'workflow-packs',
  'crons',
  'guides',
  'interesting',
  'archive',
  'plugins',
];

export function siteArt(key: SiteArtKey, size: 'full' | 'icon' = 'full'): ResolvedArt {
  if (size === 'icon') {
    return {
      animated: `/images/site/${key}-icon.webp`,
      staticSrc: `/images/site/${key}-icon-static.webp`,
      width: 160,
      height: 160,
      tint: SITE_TINTS[key],
    };
  }
  const isHero = SITE_HERO_KEYS.has(key);
  return {
    animated: `/images/site/${key}.webp`,
    staticSrc: `/images/site/${key}-static.webp`,
    width: isHero ? 960 : 600,
    height: isHero ? 640 : 400,
    tint: SITE_TINTS[key],
  };
}

export function resourceArt(key: ResourceArtKey, size: 'full' | 'icon' = 'full'): ResolvedArt {
  if (size === 'icon') {
    return {
      animated: `/images/resources/${key}-icon.webp`,
      staticSrc: `/images/resources/${key}-icon-static.webp`,
      width: 160,
      height: 160,
      tint: RESOURCE_TINTS[key],
    };
  }
  return {
    animated: `/images/resources/${key}.webp`,
    staticSrc: `/images/resources/${key}-static.webp`,
    width: 600,
    height: 400,
    tint: RESOURCE_TINTS[key],
  };
}

export function skillHeroArt(size: 'full' | 'icon' = 'full'): ResolvedArt {
  if (size === 'icon') {
    return {
      animated: '/images/skills/hero-skills-icon.webp',
      staticSrc: '/images/skills/hero-skills-icon-static.webp',
      width: 160,
      height: 160,
      tint: '#c76a10',
    };
  }
  return {
    animated: '/images/skills/hero-skills.webp',
    staticSrc: '/images/skills/hero-skills-static.webp',
    width: 960,
    height: 640,
    tint: '#c76a10',
  };
}

export function skillArt(slug: string, thumbnail?: string): ResolvedArt {
  const animated = thumbnail ?? `/images/skills/${slug}.webp`;
  const staticSrc = animated.endsWith('.webp')
    ? animated.replace(/\.webp$/, '-static.webp')
    : `/images/skills/${slug}-static.webp`;
  return {
    animated,
    staticSrc,
    width: 660,
    height: 440,
    tint: '#c76a10',
  };
}

export function resolveArt(key: AnyArtKey, size: 'full' | 'icon' = 'full'): ResolvedArt {
  if (key === 'skills-hero') return skillHeroArt(size);
  if (key in SITE_TINTS) return siteArt(key as SiteArtKey, size);
  return resourceArt(key as ResourceArtKey, size);
}

export const WORKFLOW_ART_BY_SLUG: Record<string, ResourceArtKey> = {
  'entity-mission-control-bootstrap': 'wf-entity-bootstrap',
  'installable-workflow-publishing-standard': 'wf-publishing-standard',
  'model-orchestrator-cron-bundle': 'wf-model-orchestrator',
  'openclaw-beta-canary-testing': 'wf-canary-testing',
  'recursive-self-improvement-pack': 'wf-recursive-improvement',
  'weekly-community-publisher': 'wf-weekly-community',
};

export function workflowArtFor(slug: string): ResolvedArt {
  return resourceArt(WORKFLOW_ART_BY_SLUG[slug] ?? 'workflow-packs');
}

export const PLUGIN_ART_BY_SLUG: Record<string, ResourceArtKey> = {
  'action-gate': 'plugin-action-gate',
  'openclaw-action-gate': 'plugin-openclaw-gate',
  'entity-linker': 'plugin-entity-linker',
  'hermes-action-gate': 'plugin-hermes-gate',
};

export function pluginArtFor(slug: string): ResolvedArt {
  return resourceArt(PLUGIN_ART_BY_SLUG[slug] ?? 'plugins');
}
