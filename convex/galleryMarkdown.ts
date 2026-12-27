import siteContent from "../src/data/site-content.json";

// Pure renderers for the live gallery Markdown served at /api/gallery.md and
// /api/gallery/<week>.md. Inputs come from the public gallery queries, so only
// approved projects and public fields can ever appear here.

const SITE_URL = siteContent.canonicalUrl.replace(/\/+$/, "");
const PARTNER_NAMES = new Map(siteContent.partners.map((p) => [p.id, p.name]));
const WEEKS = siteContent.weeks;

export interface MarkdownProject {
  title: string;
  summary: string;
  demoUrl: string;
  repoUrl: string;
  videoUrl: string | null;
  xHandle: string | null;
  teammateName: string | null;
  teammate: string | null;
  stack: Array<string>;
  builderName: string;
  builderUsername: string | null;
  // Published winner label, such as "Week 1 Winner".
  badge?: string;
}

export interface MarkdownWeek {
  weekId: string;
  opensAt: number;
  projects: Array<MarkdownProject>;
}

export function weekLabel(weekId: string): string {
  return WEEKS.find((w) => w.id === weekId)?.label ?? weekId;
}

function weekDates(weekId: string): string {
  return WEEKS.find((w) => w.id === weekId)?.dates ?? "";
}

// User text goes into headings and list items, so neutralize Markdown and HTML syntax.
function text(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .trim()
    .replace(/([\\`*_[\]<>#|])/g, "\\$1");
}

// Submission URLs are validated https links; encode the characters that end a Markdown link.
function link(label: string, url: string): string {
  const safe = url.replace(/[()\s]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
  return `[${label}](${safe})`;
}

function formatOpens(ms: number): string {
  return (
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      weekday: "long",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(ms)) + " PT"
  );
}

function builderLine(p: MarkdownProject): string {
  const lead = p.builderUsername
    ? link(text(p.builderName), `${SITE_URL}/profile/${encodeURIComponent(p.builderUsername)}`)
    : text(p.builderName);
  let line = lead + (p.xHandle ? ` (${link("@" + p.xHandle, "https://x.com/" + p.xHandle)})` : "");
  if (p.teammateName) {
    line += " + " + text(p.teammateName);
    if (p.teammate) line += ` (${link("@" + p.teammate, "https://x.com/" + p.teammate)})`;
  }
  return line;
}

function projectBlock(p: MarkdownProject, level: "##" | "###"): string {
  const stack = p.stack
    .map((id) => PARTNER_NAMES.get(id))
    .filter((name): name is string => name !== undefined);
  const links = [link("Live app", p.demoUrl), link("GitHub repo", p.repoUrl)];
  if (p.videoUrl) links.push(link("Video", p.videoUrl));
  const lines = [`${level} ${text(p.title)}`, ""];
  if (p.badge) lines.push(`**${p.badge}**`, "");
  lines.push(text(p.summary), "", `- Built by ${builderLine(p)}`);
  if (stack.length > 0) lines.push(`- Built with ${stack.join(", ")}`);
  lines.push(`- ${links.join(" · ")}`, "");
  return lines.join("\n");
}

function countLine(n: number): string {
  return `${n} approved ${n === 1 ? "project" : "projects"}`;
}

function weekBody(week: MarkdownWeek, now: number, level: "##" | "###"): string {
  if (now < week.opensAt) return `${weekLabel(week.weekId)} opens ${formatOpens(week.opensAt)}.\n`;
  if (week.projects.length === 0) return "No approved projects yet. Check back soon.\n";
  return week.projects.map((p) => projectBlock(p, level)).join("\n");
}

const FOOTER = [
  "---",
  "",
  `Build Break is a five week virtual build event from Convex. Build with Convex and the partner stack: ${SITE_URL}`,
  "",
].join("\n");

/** One week of the gallery, the same projects as /gallery?week=<id>. */
export function renderWeekMarkdown(week: MarkdownWeek, now: number): string {
  const label = weekLabel(week.weekId);
  return [
    `# Build Break gallery ${label}`,
    "",
    `> ${countLine(week.projects.length)} for ${label} (${weekDates(week.weekId)}). This file updates as projects are approved.`,
    "",
    `Gallery page: ${SITE_URL}/gallery?week=${week.weekId}`,
    `All weeks: ${SITE_URL}/api/gallery.md`,
    "",
    weekBody(week, now, "##"),
    FOOTER,
  ].join("\n");
}

/** Every week plus published winners, the whole gallery in one file. */
export function renderGalleryMarkdown(
  weeks: Array<MarkdownWeek>,
  winners: Array<MarkdownProject>,
  now: number,
): string {
  const total = weeks.reduce((sum, w) => sum + w.projects.length, 0);
  const index = weeks.map(
    (w) => `- ${link(weekLabel(w.weekId), `${SITE_URL}/api/gallery/${w.weekId}.md`)} (${weekDates(w.weekId)}): ${countLine(w.projects.length)}`,
  );
  const sections = [
    `# Build Break gallery`,
    "",
    `> ${countLine(total)} across every week of Build Break. This file updates as projects are approved.`,
    "",
    `Gallery page: ${SITE_URL}/gallery`,
    "",
    "## Weeks",
    "",
    ...index,
    "",
  ];
  if (winners.length > 0) {
    sections.push("## Winners", "", ...winners.map((p) => projectBlock(p, "###")));
  }
  for (const week of weeks) {
    sections.push(`## ${weekLabel(week.weekId)}`, "", weekBody(week, now, "###"));
  }
  sections.push(FOOTER);
  return sections.join("\n");
}
