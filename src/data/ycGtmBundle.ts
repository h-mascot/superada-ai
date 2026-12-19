// Public summaries for the password-gated YC Go-To-Market Skills Bundle.
// Summaries only. The skill files themselves live in a private repository and are
// served exclusively through /api/yc-gtm/* after a passphrase check.
export type YcGtmSkill = { slug: string; name: string; summary: string };

export const ycGtmSkills: YcGtmSkill[] = [
  { slug: 'yc-sales-advice', name: 'YC Sales Advice', summary: 'Selling to first customers, founder-led sales, building a repeatable sales process, enterprise deals, pilots, and common sales mistakes.' },
  { slug: 'yc-cold-emails', name: 'YC Cold Emails', summary: 'Drafting and reviewing cold outreach: cold emails, LinkedIn or X DMs, intro requests, and cold calls, using YC partner templates and rules.' },
  { slug: 'yc-pricing-advice', name: 'YC Pricing Advice', summary: 'Pricing a product from first customer to scaling: pricing models, raising prices, discounts, willingness to pay, and pricing mistakes.' },
  { slug: 'yc-talk-to-users', name: 'YC Talk to Users', summary: 'Planning and running customer discovery and user interviews: finding people, getting them on a call, running the conversation, and reading the signal.' },
  { slug: 'yc-find-sales-leads', name: 'YC Find Sales Leads', summary: 'Building a prospect list: confirm the ideal customer profile first, search public sources, exclude existing customers, and score fit with cited evidence.' },
  { slug: 'yc-conferences', name: 'YC Conferences', summary: 'Deciding whether to attend, sponsor, or speak at industry conferences and turning them into pipeline: booths, pre-booked meetings, dinners, and follow-up.' },
  { slug: 'yc-metrics-benchmarks', name: 'YC Metrics Benchmarks', summary: 'Judging what growth, revenue, margin, and fundraising targets to aim for, and how a company compares with YC partner benchmarks.' },
  { slug: 'yc-set-my-metrics', name: 'YC Set My Metrics', summary: 'Choosing which metrics to track, defining them honestly (ARR, MRR, active users, pilots), and reporting them to investors from pre-launch onward.' },
  { slug: 'yc-pivoting', name: 'YC Pivoting', summary: 'Deciding whether to pivot, finding a new idea, and choosing between ideas, with YC partner diagnosis steps and an AI-era lens.' },
  { slug: 'yc-launch-plan', name: 'YC Launch Plan', summary: 'Planning and executing a launch: launch strategy, launch post and video, Launch YC, Hacker News, Product Hunt, social timing, and launch traps.' },
  { slug: 'yc-ambition-raiser', name: 'YC Ambition Raiser', summary: 'For founders or teams thinking too small: push for bigger markets, bolder goals, and more ambitious ideas, based on YC partner office hours.' },
];
