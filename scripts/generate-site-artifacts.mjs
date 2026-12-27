import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const contentPath = path.join(rootDir, "src", "data", "site-content.json");
const publicDir = path.join(rootDir, "public");
const indexHtmlPath = path.join(rootDir, "index.html");

const site = JSON.parse(fs.readFileSync(contentPath, "utf8"));
// heroCopy keeps line breaks for the homepage; every meta tag and feed gets one line.
site.heroCopy = site.heroCopy.replace(/\s*\n\s*/g, " ");
const nowIso = new Date().toISOString();
const lastmodDate = nowIso.slice(0, 10);
const baseUrl = site.canonicalUrl.replace(/\/+$/, "");

// Only the approved roster belongs in the public feeds.
const docsSection = [
  "## Partner docs",
  "",
  ...site.partners.map((p) => `- ${p.name}: [Docs](${p.docsUrl}) · [Agent prompt](${p.agentUrl})`),
  "",
];

const judgeSection = site.judges.length
  ? [
      "## Judges",
      "",
      ...site.judges.map(({ name, company, xHandle }) => {
        const profile = name && xHandle ? ` [@${xHandle}](https://x.com/${xHandle})` : "";
        return `- ${name ?? "To be announced"}${profile}${company ? ` (${company})` : ""}`;
      }),
      "",
    ]
  : [];

fs.mkdirSync(publicDir, { recursive: true });

// The Build Break skill: hand-written files live in skills/buildbreak, the partner list is
// generated here so a partner added to site-content.json reaches the skill on the next deploy.
const skillDir = path.join(rootDir, "skills", "buildbreak");
const skillRepoUrl = "https://github.com/waynesutton/buildbreak/tree/main/skills/buildbreak";
const skillRawUrl = "https://raw.githubusercontent.com/waynesutton/buildbreak/main/skills/buildbreak";
const signals = JSON.parse(
  fs.readFileSync(path.join(rootDir, "src", "data", "partner-signals.json"), "utf8"),
);
const code = (items) => (items ?? []).map((item) => `\`${item}\``).join(", ");
const partnersMd = [
  "# Build Break partner stack",
  "",
  `Generated from ${baseUrl}/. Reinstall the skill or download this file again to pick up new partners:`,
  `${skillRawUrl}/references/partners.md`,
  "",
  "Use the id in the `Partner stack` field of `hackathon.md` and the name in the",
  "`Partner evidence` section. The ids match the choices on the Build Break submit form.",
  "",
  "| id | Partner | Site | Docs | Agent docs |",
  "|---|---|---|---|---|",
  ...site.partners.map((p) => `| ${p.id} | ${p.name} | ${p.href} | ${p.docsUrl} | ${p.agentUrl} |`),
  "",
  "## Known signals",
  "",
  "These are starting points, not the full list. A package or variable name shows",
  "where to look. Source or config that uses it is the proof.",
  "",
  ...site.partners.flatMap((p) => {
    const s = signals[p.id];
    if (!s) return [];
    return [
      `### ${p.name}`,
      "",
      ...(s.packages ? [`- Packages: ${code(s.packages)}`] : []),
      ...(s.env ? [`- Environment variable names: ${code(s.env)}`] : []),
      ...(s.files ? [`- Files: ${code(s.files)}`] : []),
      ...(s.hosts ? [`- API or MCP hosts: ${code(s.hosts)}`] : []),
      "",
    ];
  }),
  "## Partners without known signals",
  "",
  "A partner with no entry above still counts. Look for its site's domain, or its",
  "name as a whole word, in dependencies, imports, checked-in config files, CI",
  "workflows, MCP server entries, and API hosts called from source. Search source",
  "and config only. Docs and blog posts that mention a partner are not proof.",
  "",
].join("\n");

const starterSection = [
  "## Get started",
  "",
  "Paste this prompt into a coding agent inside your project. It installs the Build Break skill, three Markdown files with no scripts, which keeps a public hackathon.md build log and records which partners the app uses.",
  "",
  "```text",
  site.starterPrompt,
  "```",
  "",
  `Skill repo: ${skillRepoUrl}`,
  `Raw files: ${skillRawUrl}/SKILL.md, ${skillRawUrl}/references/log-format.md, ${skillRawUrl}/references/partners.md`,
  "",
];

// 1. /llms.txt (concise discovery file per llms.txt convention)
const llmsTxt = [
  `# ${site.siteName}`,
  "",
  `> ${site.heroCopy}`,
  "",
  `Event window: ${site.dateRangeLabel} (${site.launchLabel})`,
  `Canonical URL: ${baseUrl}/`,
  `Organizer: ${site.organizer.name} (${site.organizer.url})`,
  `Community: ${site.community.name}, ${site.community.channel} channel (${site.community.url})`,
  "",
  "## Machine readable versions",
  "",
  `- [Full event context](${baseUrl}/llms-full.txt): Complete schedule, partners, signup schema, and FAQ`,
  `- [Markdown mirror](${baseUrl}/index.md): Clean markdown rendering of the landing page`,
  `- [Gallery Markdown](${baseUrl}/api/gallery.md): Every approved project and published winner, updated live as projects are approved. One week at ${baseUrl}/api/gallery/week-1.md through week-5.md`,
  `- [JSON agent feed](${baseUrl}/agent.json): Structured JSON payload for autonomous agents and answer engines`,
  `- [Build Break skill](${skillRawUrl}/SKILL.md): Agent skill (${skillRepoUrl}) that keeps a hackathon.md build log and records partner stack evidence`,
  "",
  "## Weekly schedule",
  "",
  ...site.weeks.map(
    (w) => `- ${w.label} (${w.dates}): ${w.subtitle} [${w.startDate} to ${w.endDate}]`,
  ),
  "",
  "## Partners",
  "",
  ...site.partners.map((p) => `- [${p.name}](${p.href})`),
  `- Partner inquiries: [${site.contact.handle}](${site.contact.url})`,
  "",
  ...judgeSection,
  ...docsSection,
].join("\n");

// 2. /llms-full.txt (complete AEO / GEO / LLM reference document)
const llmsFullTxt = [
  `# ${site.siteName}: Complete Event Reference`,
  "",
  `Updated: ${lastmodDate}`,
  `Canonical URL: ${baseUrl}/`,
  `Launch timestamp: ${site.launchIso}`,
  `End timestamp: ${site.endIso}`,
  `Community: ${site.community.name}, ${site.community.channel} channel (${site.community.url})`,
  "",
  "## Overview",
  "",
  site.heroCopy,
  "",
  "## Five week schedule",
  "",
  "| Week | Dates | Start ISO | End ISO | Theme |",
  "| --- | --- | --- | --- | --- |",
  ...site.weeks.map(
    (w) => `| ${w.label} | ${w.dates} | ${w.startDate} | ${w.endDate} | ${w.subtitle} |`,
  ),
  "",
  "## Partners",
  "",
  ...site.partners.map((p) => `- ${p.name}: ${p.href}`),
  `- Interested in partnering? Ping ${site.contact.handle} (${site.contact.url}).`,
  "",
  ...starterSection,
  ...judgeSection,
  ...docsSection,
  "## Sign up for updates",
  "",
  `Builders can register for launch and weekly prize notifications at ${baseUrl}/ using name, email, and X handle.`,
  "",
  `Fields collected: ${site.signup.fields.map((f) => `${f.name} (${f.type}${f.required ? ", required" : ", optional"})`).join(", ")}.`,
  "",
  "## Frequently asked questions",
  "",
  ...site.faq.flatMap((item) => [`### ${item.question}`, "", item.answer, ""]),
].join("\n");

// 3. /index.md (clean markdown mirror of the landing page)
const indexMd = [
  "---",
  `title: "${site.title}"`,
  `description: "${site.heroCopy}"`,
  `canonical: "${baseUrl}/"`,
  `launch: "${site.launchIso}"`,
  `updated: "${lastmodDate}"`,
  "---",
  "",
  `# ${site.siteName}`,
  "",
  `**${site.dateRangeLabel}** (${site.launchLabel})`,
  "",
  site.heroCopy,
  "",
  `Community: [${site.community.name}](${site.community.url}) (${site.community.channel} channel)`,
  "",
  "## Schedule",
  "",
  ...site.weeks.map((w) => `- **${w.label}** (${w.dates}): ${w.subtitle}`),
  "",
  "## Sign up for updates",
  "",
  `Register at [${baseUrl}/](${baseUrl}/) with your name, email, and X handle to receive launch and weekly prize alerts.`,
  "",
  "## Partners",
  "",
  ...site.partners.map((p) => `- [${p.name}](${p.href})`),
  "",
  `${site.contact.label} (${site.contact.url})`,
  "",
  ...starterSection,
  ...judgeSection,
  ...docsSection,
  "## Agent endpoints",
  "",
  `- JSON feed: ${baseUrl}/agent.json`,
  `- LLM summary: ${baseUrl}/llms.txt`,
  `- Full LLM guide: ${baseUrl}/llms-full.txt`,
  "",
].join("\n");

// 4. /agent.json (structured JSON agent representation)
const agentJson = {
  schemaVersion: "1.0.0",
  generatedAt: nowIso,
  site: {
    name: site.siteName,
    title: site.title,
    description: site.heroCopy,
    canonicalUrl: `${baseUrl}/`,
    themeColor: site.themeColor,
    ogImageUrl: `${baseUrl}${site.ogImage.path}`,
    organizer: site.organizer,
    community: site.community,
    contact: site.contact,
  },
  event: {
    name: site.siteName,
    dateRangeLabel: site.dateRangeLabel,
    launchLabel: site.launchLabel,
    startIso: site.launchIso,
    endIso: site.endIso,
    timezone: site.timezone,
    attendanceMode: "online",
    weeks: site.weeks,
  },
  partners: site.partners,
  judges: site.judges,
  signup: {
    url: `${baseUrl}/`,
    backend: "convex",
    mutation: site.signup.convexMutation,
    confirmationMessage: site.signup.confirmationMessage,
    fields: site.signup.fields,
  },
  faq: site.faq,
  alternates: {
    html: `${baseUrl}/`,
    markdown: `${baseUrl}/index.md`,
    json: `${baseUrl}/agent.json`,
    llms: `${baseUrl}/llms.txt`,
    llmsFull: `${baseUrl}/llms-full.txt`,
    sitemap: `${baseUrl}/sitemap.xml`,
  },
};

// 5. /robots.txt (SEO + AEO + GEO crawler directives)
const robotsTxt = [
  "User-agent: *",
  "Allow: /",
  "Disallow: /profile",
  "Disallow: /submit",
  "Disallow: /admin",
  "",
  "# AI search and answer engines",
  "User-agent: OAI-SearchBot",
  "Allow: /",
  "",
  "User-agent: GPTBot",
  "Allow: /",
  "",
  "User-agent: ClaudeBot",
  "Allow: /",
  "",
  "User-agent: PerplexityBot",
  "Allow: /",
  "",
  "User-agent: Google-Extended",
  "Allow: /",
  "",
  "User-agent: Applebot-Extended",
  "Allow: /",
  "",
  `Sitemap: ${baseUrl}/sitemap.xml`,
  `# LLM index: ${baseUrl}/llms.txt`,
  "",
].join("\n");

// 6. /sitemap.xml
const sitemapUrls = [
  { loc: `${baseUrl}/`, priority: "1.0", changefreq: "daily" },
  { loc: `${baseUrl}/gallery`, priority: "0.8", changefreq: "daily" },
  { loc: `${baseUrl}/llms.txt`, priority: "0.7", changefreq: "daily" },
  { loc: `${baseUrl}/llms-full.txt`, priority: "0.7", changefreq: "daily" },
  { loc: `${baseUrl}/index.md`, priority: "0.7", changefreq: "daily" },
  { loc: `${baseUrl}/agent.json`, priority: "0.7", changefreq: "daily" },
];

const sitemapXml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...sitemapUrls.map(
    (u) =>
      `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${lastmodDate}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
  ),
  "</urlset>",
  "",
].join("\n");

// 7. JSON-LD structured data graph (WebSite + Event) synced into index.html
// Only emit types that map directly to visibly rendered page content (no hidden FAQPage).
const eventSponsors = site.partners.filter((p) => p.name !== site.organizer.name);
const jsonLdGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${baseUrl}/#website`,
      url: `${baseUrl}/`,
      name: site.siteName,
      description: site.heroCopy,
      publisher: {
        "@type": "Organization",
        name: site.organizer.name,
        url: site.organizer.url,
      },
    },
    {
      "@type": "Event",
      "@id": `${baseUrl}/#event`,
      name: site.siteName,
      description: site.heroCopy,
      startDate: site.launchIso,
      endDate: site.endIso,
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
      location: {
        "@type": "VirtualLocation",
        url: `${baseUrl}/`,
      },
      image: [`${baseUrl}${site.ogImage.path}`],
      organizer: {
        "@type": "Organization",
        name: site.organizer.name,
        url: site.organizer.url,
      },
      sponsor: eventSponsors.map((p) => ({
        "@type": "Organization",
        name: p.name,
        url: p.href,
      })),
      url: `${baseUrl}/`,
    },
  ],
};

function escapeHtmlAttr(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

const escapedTitle = escapeHtmlAttr(site.title);
const escapedDesc = escapeHtmlAttr(site.heroCopy);
const escapedOgAlt = escapeHtmlAttr(site.ogImage.alt);
const ogImageUrl = `${baseUrl}${site.ogImage.path}`;
const safeJsonLd = JSON.stringify(jsonLdGraph, null, 2).replaceAll("<", "\\u003c");

const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapedTitle}</title>
    <meta name="description" content="${escapedDesc}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
    <link rel="canonical" href="${baseUrl}/" />

    <!-- Favicons and app manifest -->
    <link rel="icon" href="/favicon.ico" sizes="any" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/site.webmanifest" />
    <meta name="theme-color" content="${site.themeColor}" />

    <!-- Open Graph -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${escapeHtmlAttr(site.siteName)}" />
    <meta property="og:locale" content="en_US" />
    <meta property="og:title" content="${escapedTitle}" />
    <meta property="og:description" content="${escapedDesc}" />
    <meta property="og:url" content="${baseUrl}/" />
    <meta property="og:image" content="${ogImageUrl}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="${site.ogImage.width}" />
    <meta property="og:image:height" content="${site.ogImage.height}" />
    <meta property="og:image:alt" content="${escapedOgAlt}" />

    <!-- Twitter / X card -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:creator" content="${escapeHtmlAttr(site.contact.handle)}" />
    <meta name="twitter:title" content="${escapedTitle}" />
    <meta name="twitter:description" content="${escapedDesc}" />
    <meta name="twitter:image" content="${ogImageUrl}" />
    <meta name="twitter:image:alt" content="${escapedOgAlt}" />

    <!-- Agent, AEO, and GEO discovery alternates -->
    <link rel="alternate" type="text/markdown" href="${baseUrl}/index.md" title="Markdown version" />
    <link rel="alternate" type="application/json" href="${baseUrl}/agent.json" title="JSON agent feed" />
    <link rel="alternate" type="text/plain" href="${baseUrl}/llms.txt" title="LLM context index" />

    <!-- Fonts -->
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600;700&display=swap"
      rel="stylesheet"
    />

    <!-- Structured data (SEO, AEO, GEO) -->
    <script type="application/ld+json">
${safeJsonLd}
    </script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

// Write all generated files cleanly
fs.writeFileSync(path.join(publicDir, "llms.txt"), llmsTxt);
fs.writeFileSync(path.join(publicDir, "llms-full.txt"), llmsFullTxt);
fs.writeFileSync(path.join(publicDir, "index.md"), indexMd);
fs.writeFileSync(path.join(publicDir, "agent.json"), JSON.stringify(agentJson, null, 2) + "\n");
fs.writeFileSync(path.join(publicDir, "robots.txt"), robotsTxt);
fs.writeFileSync(path.join(publicDir, "sitemap.xml"), sitemapXml);
fs.writeFileSync(indexHtmlPath, indexHtml);

// Sync generated partner list into skills/buildbreak and keep a static mirror in public/skills/buildbreak.
fs.writeFileSync(path.join(skillDir, "references", "partners.md"), partnersMd);
fs.cpSync(skillDir, path.join(publicDir, "skills", "buildbreak"), { recursive: true });

console.log(
  `Generated SEO/AEO/GEO/agent artifacts from src/data/site-content.json (${lastmodDate}): index.html, llms.txt, llms-full.txt, index.md, agent.json, robots.txt, sitemap.xml`,
);
