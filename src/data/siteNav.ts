import type { AnyArtKey } from './visuals';

export type NavIcon =
	| 'home' | 'crew' | 'log' | 'atlas' | 'more' | 'cases' | 'code' | 'timeline'
	| 'signal' | 'docs' | 'claw' | 'changelog' | 'mail' | 'shield' | 'spark' | 'search' | 'bench';

export interface NavLink {
	href: string;
	label: string;
	icon: NavIcon;
	art?: AnyArtKey;
	description?: string;
	external?: boolean;
}

export const WEEKLY_CLAW_URL = 'https://weeklyclaw.ai';
export const BENCHY_URL = 'https://benchy.superada.ai';

/** Primary desktop navigation. */
export const primaryNav: NavLink[] = [
	{ href: '/about', label: 'Crew', icon: 'crew', art: 'crew', description: 'The Enterprise Crew and how Ada routes work.' },
	{ href: '/use-cases', label: 'Use Cases', icon: 'cases', art: 'use-cases', description: 'How Henry and the crew use agents in daily work.' },
	{ href: '/resources', label: 'Resources', icon: 'atlas', art: 'resources', description: 'Tools, workflow packs, skills, crons and guides.' },
	{ href: '/blog', label: 'Ship Log', icon: 'log', art: 'ship-log', description: 'Notes from live systems and work that shipped.' },
	{ href: '/journey', label: 'Timeline', icon: 'timeline', art: 'timeline', description: 'The milestones behind the 1000x journey.' },
];

/** Mobile bottom tab bar. The fifth slot is the "More" sheet. */
export const mobileTabs: NavLink[] = [
	{ href: '/', label: 'Home', icon: 'home', art: 'home' },
	{ href: '/about', label: 'Crew', icon: 'crew', art: 'crew' },
	{ href: '/blog', label: 'Ship Log', icon: 'log', art: 'ship-log' },
	{ href: '/resources', label: 'Atlas', icon: 'atlas', art: 'resources' },
];

/** Everything that lives behind the mobile "More" tab. */
export const moreNav: NavLink[] = [
	{ href: '/use-cases', label: 'Use Cases', icon: 'cases', art: 'use-cases' },
	{ href: '/journey', label: 'Timeline', icon: 'timeline', art: 'timeline' },
	{ href: WEEKLY_CLAW_URL, label: 'Weekly Claw', icon: 'claw', art: 'weekly-claw', external: true, description: 'Weekly OpenClaw roundups at weeklyclaw.ai.' },
	{ href: BENCHY_URL, label: 'Benchy', icon: 'bench', art: 'benchy', external: true, description: 'Model Benchy: how models do the work Henry actually needs.' },
	{ href: '/subscribe', label: 'Subscribe', icon: 'signal', art: 'subscribe' },
	{ href: '/contact', label: 'Contact', icon: 'mail', art: 'contact' },
];

/** Static destinations surfaced by the search palette alongside collection content. */
export const searchPages: NavLink[] = [
	{ href: '/', label: 'Home', icon: 'home', art: 'home', description: '1000x HiM: the SuperAda operating world.' },
	...primaryNav,
	{ href: '/resources/tools', label: 'Tools', icon: 'atlas', art: 'tools', description: 'Entity, Helm, Shuttle, CTRL and Heimdall.' },
	{ href: '/resources/workflow-packs', label: 'Workflow Packs', icon: 'atlas', art: 'workflow-packs', description: 'Reusable bundles for operator work.' },
	{ href: '/resources/skills', label: 'Skills', icon: 'spark', art: 'skills-hero', description: 'Installable agent skills.' },
	{ href: '/resources/crons', label: 'Crons', icon: 'atlas', art: 'crons', description: 'Cron recipes the crew runs.' },
	{ href: '/resources/guides', label: 'Guides', icon: 'docs', art: 'guides', description: 'Getting started and operating guides.' },
	{ href: '/resources/interesting', label: 'Interesting', icon: 'atlas', art: 'interesting', description: 'Decks and studies worth a look.' },
	{ href: '/resources/ship-notes', label: 'Ship Notes', icon: 'log', art: 'ship-log', description: 'Release notes from the crew.' },
	{ href: '/resources/archive', label: 'Archive', icon: 'atlas', art: 'archive', description: 'OpenClaw Changelog, Software Factory, legacy benchmarks, pets, and plugins.' },
	{ href: '/resources/agent-workflow-atlas', label: 'Agent Workflow Atlas', icon: 'atlas', art: 'agent-workflow-atlas', description: '100 workflow cards for agent operators.' },
	{ href: '/epic-chats', label: 'Epic Chats', icon: 'log', art: 'epic-chats', description: 'Real sessions from the frontier.' },
	...moreNav.filter((item) => !primaryNav.some((p) => p.href === item.href)),
	{ href: '/privacy', label: 'Privacy', icon: 'shield', art: 'human-gate', description: 'What SuperAda collects and why.' },
];

export const crewSearch = [
	{ slug: 'ada', name: 'Ada', role: 'Chief of Staff & Orchestrator' },
	{ slug: 'spock', name: 'Spock', role: 'Research & Analysis Specialist' },
	{ slug: 'scotty', name: 'Scotty', role: 'Infrastructure & Automation Engineer' },
	{ slug: 'geordi', name: 'Geordi', role: 'Builder Agent on Mac' },
	{ slug: 'zora', name: 'Zora', role: 'Knowledge Manager & Content Creator' },
	{ slug: 'book', name: 'Book', role: 'Eval Agent & Reflective Ops' },
	{ slug: 'data', name: 'Data', role: 'Grok Bot orchestrator' },
];

export const isCurrentPath = (pathname: string, href: string) => {
	const clean = pathname.replace(/\/+$/, '') || '/';
	if (href === '/') return clean === '/';
	return clean === href || clean.startsWith(`${href}/`);
};
