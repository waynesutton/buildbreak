// Pure rendering for every Build Break email. No database or network access here, so the
// admin preview and the real send always produce the same HTML.

import siteContent from "../src/data/site-content.json";

export const SITE_URL = "https://buildbreak.sh";

export type EmailPerk = {
  partner: string;
  offer: string;
  howToClaim: string;
  claimUrl?: string;
  code?: string;
};

export type EmailWinner = {
  label: string;
  title: string;
  summary: string;
  builder: string;
  builderProfileUrl?: string;
  galleryUrl: string;
  demoUrl: string;
  repoUrl: string;
};

export type EmailKind = "perks" | "prize" | "welcome" | "winner";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "Sunday, December 27 at 11:59 PM PT". Pacific is UTC-8 for the whole event. */
export function formatDeadlinePt(closesAt: number): string {
  let pt = new Date(closesAt - 8 * 3600000);
  // A week that closes at midnight reads better as 11:59 PM the day before.
  if (pt.getUTCHours() === 0 && pt.getUTCMinutes() === 0) pt = new Date(pt.getTime() - 60000);
  const hour = pt.getUTCHours();
  const time = `${hour % 12 || 12}:${String(pt.getUTCMinutes()).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
  return `${DAYS[pt.getUTCDay()]}, ${MONTHS[pt.getUTCMonth()]} ${pt.getUTCDate()} at ${time} PT`;
}

// Starting copy for each email. Wayne can edit all of it in Admin > Email before sending.
export const WELCOME_DEFAULT = {
  subject: "Welcome to Build Break",
  body: [
    "You're in. Build Break is a five-week virtual build event from Convex and our partners, running through January 15, 2027.",
    "How it works:",
    "- Build anything with Convex and at least one partner, solo or as a team of two.\n- Submit one app each week with a live URL and a public GitHub repo.\n- A new prize unlocks every Monday at 9:00 AM PT. Weeks 1 to 4 close Sunday at 11:59 PM PT. Week 5 closes Friday, January 15 at 5:00 PM PT.",
    `This week's prize is on the homepage: ${SITE_URL}`,
  ].join("\n\n"),
};

export const PERKS_DEFAULT = {
  subject: "Your Build Break participant perks",
  body: [
    "Thanks for building with us. Every Build Break participant gets the partner perks below. Use them on this week's app or any week after.",
    "These are for participants only, so please don't share the codes.",
  ].join("\n\n"),
};

export function prizeDefault(weekNumber: number, closesAt: number) {
  return {
    subject: `The Week ${weekNumber} prize is unlocked`,
    body: [
      `The Week ${weekNumber} prize is live. See it on the homepage: ${SITE_URL}`,
      `Build anything with Convex and at least one partner, then submit by ${formatDeadlinePt(closesAt)}.`,
    ].join("\n\n"),
  };
}

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );
}

const LINK = "color:#00e000;text-decoration:underline;";

// Body copy is plain text typed by an admin. Everything is escaped first, then only
// **bold**, [label](https://...) and bare https links are turned into markup.
function inline(raw: string): string {
  return esc(raw)
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, `<a href="$2" style="${LINK}">$1</a>`)
    .replace(/(^|[\s(])(https:\/\/[^\s<)]*[^\s<).,!?])/g, `$1<a href="$2" style="${LINK}">$2</a>`)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

const P = "margin:0 0 16px;color:#bcbccc;font:15px/1.6 -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;";

function bodyHtml(body: string): string {
  return body
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0)
    .map((block) => {
      const lines = block.split("\n").map((line) => line.trim());
      if (lines.every((line) => line.startsWith("- "))) {
        const items = lines.map((line) => `<li style="margin:0 0 6px;">${inline(line.slice(2))}</li>`);
        return `<ul style="${P}padding-left:20px;">${items.join("")}</ul>`;
      }
      return `<p style="${P}">${lines.map(inline).join("<br>")}</p>`;
    })
    .join("\n");
}

function perkHtml(perk: EmailPerk): string {
  const code = perk.code
    ? `<p style="margin:10px 0 0;font:13px/1.5 Menlo,Consolas,monospace;color:#8a8ab0;">Code: <span style="display:inline-block;padding:3px 9px;border:1px solid #3a3a5e;border-radius:4px;background-color:#0a0a1a;color:#f9f964;">${esc(perk.code)}</span></p>`
    : "";
  const link = perk.claimUrl
    ? `<p style="margin:12px 0 0;"><a href="${esc(perk.claimUrl)}" style="${LINK}font:700 13px Menlo,Consolas,monospace;">Claim at ${esc(perk.claimUrl.replace(/^https:\/\//, "").replace(/\/$/, ""))}</a></p>`
    : "";
  return `<tr><td style="padding:16px;border:1px solid #2c2c4d;border-radius:6px;background-color:#0f0f23;">
<p style="margin:0;font:700 15px Menlo,Consolas,monospace;color:#ececf4;">${esc(perk.partner)}</p>
<p style="margin:4px 0 0;font:700 14px/1.5 -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#00e000;">${esc(perk.offer)}</p>
<p style="margin:8px 0 0;font:14px/1.6 -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#bcbccc;">${inline(perk.howToClaim)}</p>
${code}${link}
</td></tr><tr><td style="height:10px;line-height:10px;font-size:10px;">&nbsp;</td></tr>`;
}

function perkText(perk: EmailPerk): string {
  return [
    `${perk.partner}: ${perk.offer}`,
    perk.howToClaim,
    perk.code ? `Code: ${perk.code}` : "",
    perk.claimUrl ? `Claim: ${perk.claimUrl}` : "",
  ].filter((line) => line.length > 0).join("\n");
}

function winnerHtml(winner: EmailWinner): string {
  const by = winner.builderProfileUrl
    ? `<a href="${esc(winner.builderProfileUrl)}" style="color:#bcbccc;text-decoration:underline;">${esc(winner.builder)}</a>`
    : esc(winner.builder);
  return `<tr><td style="padding:16px;border:1px solid #2c2c4d;border-radius:6px;background-color:#0f0f23;">
<p style="margin:0;font:700 12px Menlo,Consolas,monospace;color:#f9f964;letter-spacing:1px;">${esc(winner.label.toUpperCase())}</p>
<p style="margin:6px 0 0;font:700 16px Menlo,Consolas,monospace;color:#ececf4;">${esc(winner.title)}</p>
<p style="margin:4px 0 0;font:13px/1.5 -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#8a8ab0;">By ${by}</p>
<p style="margin:8px 0 0;font:14px/1.6 -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#bcbccc;">${esc(winner.summary)}</p>
<p style="margin:12px 0 0;font:700 13px Menlo,Consolas,monospace;">
<a href="${esc(winner.galleryUrl)}" style="${LINK}">View in gallery</a>
<span style="color:#55557a;"> &middot; </span>
<a href="${esc(winner.demoUrl)}" style="${LINK}">Live app</a>
<span style="color:#55557a;"> &middot; </span>
<a href="${esc(winner.repoUrl)}" style="${LINK}">GitHub</a>
</p>
</td></tr><tr><td style="height:10px;line-height:10px;font-size:10px;">&nbsp;</td></tr>`;
}

function winnerText(winner: EmailWinner): string {
  return [
    `${winner.label.toUpperCase()}: ${winner.title} (by ${winner.builder})`,
    winner.summary,
    `Gallery: ${winner.galleryUrl}`,
    `Live app: ${winner.demoUrl}`,
    `GitHub: ${winner.repoUrl}`,
  ].join("\n");
}

export type RenderArgs = {
  kind: EmailKind;
  subject: string;
  body: string;
  perks: Array<EmailPerk>;
  winners?: Array<EmailWinner>;
  unsubscribeUrl: string;
  footerAddress?: string;
};

const PARTNERS_HEADING = "Build Break is brought to you by";

// One linked logo tile per homepage partner. The PNG is the whole tile with its dark fill
// baked in (scripts/build-email-logos.mjs): Gmail and Outlook do not draw SVG, and a white
// logo on a transparent PNG disappears if a mail app swaps in a light background.
// Tiles are fixed-width inline blocks so they wrap four across on desktop and two on a
// phone without media queries, which Gmail strips in some views.
function partnersHtml(): string {
  const tiles = siteContent.partners
    .map(
      (p) =>
        `<a href="${esc(p.href)}" style="display:inline-block;margin:0 6px 6px 0;text-decoration:none;"><img src="${SITE_URL}/email/partners/${esc(p.id)}.png" width="132" height="46" alt="${esc(p.name)}" style="display:block;width:132px;height:46px;border:1px solid #2c2c4d;border-radius:4px;background-color:#14142e;color:#ececf4;font:700 13px/46px Menlo,Consolas,monospace;text-align:center;"></a>`,
    )
    .join("");
  return `<tr><td style="padding:26px 0 0 4px;">
<p style="margin:0 0 12px;font:700 13px Menlo,Consolas,monospace;color:#8a8ab0;letter-spacing:1px;">${PARTNERS_HEADING.toUpperCase()}</p>
<div style="font-size:0;line-height:0;">${tiles}</div>
</td></tr>`;
}

function partnersText(): string {
  return `${PARTNERS_HEADING}:\n` + siteContent.partners.map((p) => `- ${p.name}: ${p.href}`).join("\n");
}

/** Builds the HTML and plain-text versions. Prize and winner emails never carry the perks block. */
export function renderEmail(args: RenderArgs): { html: string; text: string } {
  const perks = args.kind === "prize" || args.kind === "winner" ? [] : args.perks;
  const winners = args.kind === "prize" ? (args.winners ?? []) : [];
  const perksBlock = perks.length
    ? `<p style="margin:8px 0 12px;font:700 13px Menlo,Consolas,monospace;color:#8a8ab0;letter-spacing:1px;">PARTICIPANT PERKS</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${perks.map(perkHtml).join("")}</table>`
    : "";
  const winnersHeading = winners.length === 1 ? "WINNER SPOTLIGHT" : "WINNERS";
  const winnersBlock = winners.length
    ? `<p style="margin:8px 0 12px;font:700 13px Menlo,Consolas,monospace;color:#8a8ab0;letter-spacing:1px;">${winnersHeading}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${winners.map(winnerHtml).join("")}</table>`
    : "";
  const ctaHtml = args.kind === "winner"
    ? ""
    : `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;"><tr><td bgcolor="#00e000" style="border-radius:4px;background-color:#00e000;"><a href="${SITE_URL}/submit" style="display:inline-block;padding:11px 20px;font:700 14px Menlo,Consolas,monospace;color:#09120a;text-decoration:none;">Submit your app</a></td></tr></table>`;
  const address = args.footerAddress ? `<br>${esc(args.footerAddress)}` : "";

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>${esc(args.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#0f0f23;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0f0f23" style="background-color:#0f0f23;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td style="padding:0 0 18px;font:700 20px Menlo,Consolas,monospace;letter-spacing:3px;"><a href="${SITE_URL}" style="color:#00e000;text-decoration:none;">BUILD BREAK</a></td></tr>
<tr><td style="padding:28px;border:1px solid #2c2c4d;border-radius:6px;background-color:#14142e;">
<h1 style="margin:0 0 18px;font:700 20px/1.35 Menlo,Consolas,monospace;color:#ececf4;">${esc(args.subject)}</h1>
${bodyHtml(args.body)}
${winnersBlock}
${perksBlock}
${ctaHtml}
</td></tr>
${partnersHtml()}
<tr><td style="padding:18px 4px 0;font:12px/1.6 Menlo,Consolas,monospace;color:#8a8ab0;">
You're getting this because you signed up for Build Break at <a href="${SITE_URL}" style="color:#8a8ab0;">buildbreak.sh</a>.${address}<br>
<a href="${esc(args.unsubscribeUrl)}" style="color:#8a8ab0;">Unsubscribe</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    "BUILD BREAK",
    args.subject,
    args.body.trim(),
    winners.length ? `${winnersHeading}\n\n` + winners.map(winnerText).join("\n\n") : "",
    perks.length ? "PARTICIPANT PERKS\n\n" + perks.map(perkText).join("\n\n") : "",
    args.kind === "winner" ? "" : `Submit your app: ${SITE_URL}/submit`,
    partnersText(),
    [
      `You're getting this because you signed up for Build Break at ${SITE_URL}.`,
      args.footerAddress ?? "",
      `Unsubscribe: ${args.unsubscribeUrl}`,
    ].filter((line) => line.length > 0).join("\n"),
  ].filter((part) => part.length > 0).join("\n\n");

  return { html, text };
}
