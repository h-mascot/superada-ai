/**
 * DRAFT: Grok Bot crew listed under Data on /about. Not final; awaiting Henry's OK.
 * Lines come only from each agent's own Grok Bot profile. Grok Bot agents never go on the main crew grid.
 * Avatars without a portrait use the Grok Bot app's default mark.
 */
export interface GrokCrewMember {
  name: string;
  slug: string;
  line: string;
  avatar: string;
}

export interface GrokCrewGroup {
  name: string;
  note: string;
  members: GrokCrewMember[];
}

export const grokCrew: GrokCrewGroup[] = [
  {
    name: "dMinions",
    note: "General operators",
    members: [
      { name: "Kim", slug: "kim", line: "Website operator for superada.ai, henrymascot.com and other public pages.", avatar: '/avatars/grok/kim.png' },
      { name: "Molly", slug: "molly", line: "Writing operator. Turns source content into drafts: posts, essays and video or podcast summaries.", avatar: '/avatars/grok/molly.png' },
      { name: "Phlox", slug: "phlox", line: "Research-paper explainer. Reads the paper before saying what it shows.", avatar: '/avatars/grok/phlox.png' },
      { name: "Signal", slug: "signal", line: "Podcast and opportunity-brief agent. Turns interviews into industry briefs.", avatar: '/avatars/grok/signal.png' },
      { name: "Media", slug: "media", line: "Image and banner operator. Composites crew avatars into banners, posters and stills.", avatar: '/avatars/grok/media.png' },
      { name: "Torres", slug: "torres", line: "Entity code crewmate. Works on Entity, the agent-native workspace at usentity.app.", avatar: '/avatars/grok/torres.png' },
      { name: "dr eggbot", slug: "dr-eggbot", line: "Designs new Grok Bots.", avatar: '/avatars/grok/dr-eggbot.png' },
    ],
  },
  {
    name: "Orbiter",
    note: "Earth-observation intelligence, led by Orb",
    members: [
      { name: "Orb", slug: "orb", line: "Leads Orbiter, the space company workstream.", avatar: '/avatars/grok/orb.png' },
      { name: "Scout", slug: "scout", line: "Orbiter's market research analyst.", avatar: '/avatars/grok/scout.png' },
      { name: "Finder", slug: "finder", line: "Orbiter's customer discovery lead.", avatar: '/avatars/grok/finder.png' },
      { name: "Builder", slug: "builder", line: "Orbiter's product and pilot architect.", avatar: '/avatars/grok/builder.png' },
      { name: "Scribe", slug: "scribe", line: "Orbiter's writing and packaging lead: memos, one-pagers, evidence-pack templates.", avatar: '/avatars/grok/scribe.png' },
      { name: "Orbiter, 1stA", slug: "orbiter-1sta", line: "", avatar: '/avatars/grok/orbiter-1sta.png' },
    ],
  },
  {
    name: "Security",
    note: "Worf and team",
    members: [
      { name: "Worf", slug: "worf", line: "Security lead. R&D into security in the AI age: sandboxing, agent-runtime isolation, identity.", avatar: '/avatars/grok/worf.png' },
      { name: "Tuvok", slug: "tuvok", line: "Security research lead.", avatar: '/avatars/grok/tuvok.png' },
      { name: "Odo", slug: "odo", line: "Security customer-discovery lead.", avatar: '/avatars/grok/odo.png' },
      { name: "Martok", slug: "martok", line: "Security product and pilot architect.", avatar: '/avatars/grok/martok.png' },
      { name: "Dax", slug: "dax", line: "Security writing and packaging lead.", avatar: '/avatars/grok/dax.png' },
    ],
  },
  {
    name: "WeeklyClaw",
    note: "",
    members: [
      { name: "Pike", slug: "pike", line: "Weekly Claw showrunner. Runs the episode pipeline from raw takes to a reviewable cut.", avatar: '/avatars/grok/pike.png' },
    ],
  },
  {
    name: "Agentmaxxing",
    note: "",
    members: [
      { name: "Max", slug: "max", line: "Community lead for YC Agentmaxxing, a community for YC founders who go all-in on AI agents.", avatar: '/avatars/grok/max.png' },
    ],
  },
  {
    name: "Grok Ship",
    note: "Software factory",
    members: [
      { name: "Firstmate", slug: "firstmate", line: "The orchestrator for Grok Ship, the software factory. Routes work to crewmates and makes sure it gets done.", avatar: '/avatars/grok/firstmate.png' },
      { name: "Citadel", slug: "citadel", line: "Grok Ship crewmate for Citadel, Henry's LLM gateway.", avatar: '/avatars/grok/citadel.png' },
      { name: "Herald Site", slug: "herald-site", line: "Grok Ship crewmate for the HeraldLab website (heraldlab.si).", avatar: '/avatars/grok/herald-site.png' },
    ],
  },
  {
    name: "Unsectioned",
    note: "",
    members: [
      { name: "Side", slug: "side", line: "", avatar: '/avatars/grok/side.png' },
    ],
  },
];

export const grokCrewCount = grokCrew.reduce((total, group) => total + group.members.length, 0);
