import { createHash } from 'node:crypto';
import type { CollectionEntry } from 'astro:content';
import animatedAssetsManifest from '../../scripts/animated-assets-manifest.json';
import { milestones, timelineLink } from '../data/milestones';
import { publishedPlugins } from '../data/plugins';
import { publishedSkills } from '../data/skills';
import {
	PLUGIN_ART_BY_SLUG,
	RESOURCE_ART_KEYS,
	RESOURCE_HUB_ICON_KEYS,
	SITE_ART_KEYS,
	WORKFLOW_ART_BY_SLUG,
} from '../data/visuals';

export const CANONICAL_URL = 'https://superada.ai';
export const SITE_TAGLINE = 'Think it. Route it. Ship it. Built by Ada & the Enterprise Crew for 1000x HiM.';

const MAX_LATEST_MILESTONES = 5;
const MAX_LATEST_POSTS = 5;
const MAX_LATEST_SKILLS = 12;

type AnimatedAssetItem = {
	group: string;
	slug: string;
	mode: string;
	out_dir: string;
	variant: string;
	also_icon?: boolean;
	subject: string;
	motion: string;
};

export type HeraldMilestoneItem = {
	date: string;
	title: string;
	summary: string;
	url?: string;
};

export type HeraldPostItem = {
	title: string;
	slug: string;
	url: string;
	pubDate: string;
	author: CollectionEntry<'blog'>['data']['author'];
	tags: string[];
	summary: string;
};

export type HeraldSkillItem = {
	slug: string;
	title: string;
	category: string;
	version: string | null;
	updatedDate: string | null;
	url: string;
};

export type HeraldHighlightItem = {
	id: string;
	title: string;
	kind: string;
	summary: string;
	url: string;
};

export type HeraldSiteManifest = {
	schemaVersion: '1.0';
	slug: 'superada';
	name: 'SuperAda';
	canonicalUrl: typeof CANONICAL_URL;
	status: 'live';
	tagline: typeof SITE_TAGLINE;
	contentHash: string;
	updatedAt: string;
	visualRevision: string;
	counts: {
		posts: number;
		skills: number;
		workflows: number;
		plugins: number;
		milestones: number;
	};
	feeds: {
		rss: string;
		llms: string;
		sitemap: string;
	};
	highlights: HeraldHighlightItem[];
	latestMilestones: HeraldMilestoneItem[];
	latestPosts: HeraldPostItem[];
	latestSkills: HeraldSkillItem[];
};

/** Serialize JSON deterministically by sorting object keys recursively. */
export function canonicalJson(value: unknown): string {
	if (value === null || typeof value !== 'object') {
		return JSON.stringify(value);
	}
	if (Array.isArray(value)) {
		return `[${value.map((item) => (item === undefined ? 'null' : canonicalJson(item))).join(',')}]`;
	}
	const record = value as Record<string, unknown>;
	const keys = Object.keys(record)
		.filter((key) => record[key] !== undefined)
		.sort();
	return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`;
}

/** Return the lowercase SHA-256 hex digest for UTF-8 input. */
export function sha256Hex(input: string): string {
	return createHash('sha256').update(input, 'utf8').digest('hex');
}

/** Derive a deterministic short revision hash from key visual and hero asset manifests. */
export function computeVisualRevision(): string {
	const items = animatedAssetsManifest as AnimatedAssetItem[];
	const visualManifest = {
		siteArtKeys: [...SITE_ART_KEYS],
		resourceArtKeys: [...RESOURCE_ART_KEYS],
		resourceHubIconKeys: [...RESOURCE_HUB_ICON_KEYS],
		workflowArtBySlug: WORKFLOW_ART_BY_SLUG,
		pluginArtBySlug: PLUGIN_ART_BY_SLUG,
		animatedAssets: items.map((item) => ({
			group: item.group,
			slug: item.slug,
			mode: item.mode,
			out_dir: item.out_dir,
			variant: item.variant,
			also_icon: Boolean(item.also_icon),
			subject: item.subject,
			motion: item.motion,
		})),
	};
	return sha256Hex(canonicalJson(visualManifest)).slice(0, 12);
}

/** Build the deterministic static Herald Labs site update manifest. */
export function buildHeraldSiteManifest({
	posts,
	workflows,
}: {
	posts: CollectionEntry<'blog'>[];
	workflows: CollectionEntry<'workflows'>[];
}): HeraldSiteManifest {
	const publishedPosts = posts
		.filter((post) => !post.data.draft)
		.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf() || a.id.localeCompare(b.id));

	const publishedWorkflows = workflows.filter((workflow) => !workflow.data.isTemplate);

	const counts = {
		posts: publishedPosts.length,
		skills: publishedSkills.length,
		workflows: publishedWorkflows.length,
		plugins: publishedPlugins.length,
		milestones: milestones.length,
	};

	const latestMilestones: HeraldMilestoneItem[] = [...milestones]
		.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title))
		.slice(0, MAX_LATEST_MILESTONES)
		.map((milestone) => {
			const link = timelineLink(milestone);
			return {
				date: milestone.date,
				title: milestone.title,
				summary: milestone.description,
				...(link ? { url: `${CANONICAL_URL}${link}` } : {}),
			};
		});

	const topPosts = publishedPosts.slice(0, MAX_LATEST_POSTS);
	const latestPosts: HeraldPostItem[] = topPosts.map((post) => ({
		title: post.data.title,
		slug: post.id,
		url: `${CANONICAL_URL}/blog/${post.id}/`,
		pubDate: post.data.pubDate.toISOString().slice(0, 10),
		author: post.data.author,
		tags: [...(post.data.tags ?? [])],
		summary: post.data.description,
	}));

	const versionedSkills = publishedSkills.filter((skill) => Boolean(skill.version || skill.versions?.length));
	const selectedSkills = versionedSkills.length > 0 ? versionedSkills : publishedSkills.slice(0, 8);
	const latestSkills: HeraldSkillItem[] = selectedSkills
		.map((skill) => {
			const sortedVersions = [...(skill.versions ?? [])].sort((a, b) => b.date.localeCompare(a.date));
			const updatedDate = sortedVersions[0]?.date ?? null;
			const version = skill.version ?? sortedVersions[0]?.v ?? null;
			return {
				slug: skill.slug,
				title: skill.title,
				category: skill.category,
				version,
				updatedDate,
				url: `${CANONICAL_URL}/skills/${skill.slug}/`,
			};
		})
		.sort((a, b) => {
			if (a.updatedDate && b.updatedDate) {
				return b.updatedDate.localeCompare(a.updatedDate) || a.slug.localeCompare(b.slug);
			}
			if (a.updatedDate) return -1;
			if (b.updatedDate) return 1;
			return a.slug.localeCompare(b.slug);
		})
		.slice(0, MAX_LATEST_SKILLS);

	const highlights: HeraldHighlightItem[] = [
		{
			id: 'humanity-3026',
			title: 'Humanity 3026',
			kind: 'interactive-story',
			summary:
				'An interactive story in fourteen chapters measuring how far humanity travelled from 1026 to 2026, then imagining the same distance walked again to 3026.',
			url: `${CANONICAL_URL}/resources/humanity-3026/`,
		},
		{
			id: 'skills-catalog',
			title: 'SuperAda Skills Catalog',
			kind: 'catalog',
			summary: `${publishedSkills.length} public agent skills with source contracts, curl installers, and bespoke animated miniature artwork.`,
			url: `${CANONICAL_URL}/skills/`,
		},
		{
			id: 'benchy',
			title: 'Benchy Public Benchmark Board',
			kind: 'benchmark',
			summary:
				'Model benchmarks testing how frontier and local models perform on real Enterprise Crew workloads, published at benchy.superada.ai.',
			url: 'https://benchy.superada.ai/',
		},
		{
			id: 'entity-hosted',
			title: 'Entity Hosted Infrastructure',
			kind: 'milestone',
			summary:
				'The crew control room moved to hosted GCP infrastructure covering data, auth, files, and shared ops worktrees.',
			url: `${CANONICAL_URL}/journey/`,
		},
		{
			id: 'agent-workflow-atlas',
			title: 'Agent Workflow Atlas',
			kind: 'resource',
			summary:
				'100 workflow cards and reusable operator packs covering research, builds, memory, review, and cron-driven operations.',
			url: `${CANONICAL_URL}/resources/agent-workflow-atlas/`,
		},
	];

	const feeds = {
		rss: `${CANONICAL_URL}/rss.xml`,
		llms: `${CANONICAL_URL}/llms.txt`,
		sitemap: `${CANONICAL_URL}/sitemap-index.xml`,
	};

	const visualRevision = computeVisualRevision();

	const semanticPayload = {
		status: 'live' as const,
		canonicalUrl: CANONICAL_URL,
		tagline: SITE_TAGLINE,
		counts,
		latestMilestones,
		latestPosts,
		latestSkills,
		highlights,
		feeds,
		visualRevision,
	};

	const contentHash = sha256Hex(canonicalJson(semanticPayload));

	const dateCandidates = [
		...latestPosts.map((post) => post.pubDate),
		...topPosts
			.map((post) => post.data.updatedDate?.toISOString().slice(0, 10))
			.filter((date): date is string => Boolean(date)),
		...latestMilestones.map((milestone) => milestone.date),
		...latestSkills
			.map((skill) => skill.updatedDate)
			.filter((date): date is string => Boolean(date)),
	];
	const maxDate = dateCandidates.sort((a, b) => b.localeCompare(a))[0] ?? '2026-01-01';
	const updatedAt = `${maxDate}T00:00:00.000Z`;

	return {
		schemaVersion: '1.0',
		slug: 'superada',
		name: 'SuperAda',
		canonicalUrl: CANONICAL_URL,
		status: 'live',
		tagline: SITE_TAGLINE,
		contentHash,
		updatedAt,
		visualRevision,
		counts,
		feeds,
		highlights,
		latestMilestones,
		latestPosts,
		latestSkills,
	};
}
