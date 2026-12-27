import { httpRouter } from "convex/server";
import { api, internal } from "./_generated/api";
import { env, httpAction, type ActionCtx } from "./_generated/server";
import { resend } from "./email";
import {
  renderGalleryMarkdown,
  renderWeekMarkdown,
  weekLabel,
  type MarkdownProject,
  type MarkdownWeek,
} from "./galleryMarkdown";
import { WEEK_WINDOWS } from "./submissions";

const http = httpRouter();

function roundHalfDegree(raw: string | null): number | null {
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 2) / 2;
}

// Public non-PII coarse location lookup mounted at /api/geo. Never logs or stores IP addresses.
http.route({
  path: "/geo",
  method: "GET",
  handler: httpAction(async (_ctx, req) => {
    const country =
      req.headers.get("cf-ipcountry") ??
      req.headers.get("x-vercel-ip-country") ??
      null;
    const city =
      req.headers.get("cf-ipcity") ??
      req.headers.get("x-vercel-ip-city") ??
      null;
    const lat = roundHalfDegree(
      req.headers.get("cf-iplatitude") ?? req.headers.get("x-vercel-ip-latitude"),
    );
    const lon = roundHalfDegree(
      req.headers.get("cf-iplongitude") ?? req.headers.get("x-vercel-ip-longitude"),
    );

    return new Response(
      JSON.stringify({
        country: country && /^[A-Za-z]{2}$/.test(country) ? country.toUpperCase() : null,
        city: city ? decodeURIComponent(city).slice(0, 48) : null,
        lat,
        lon,
      }),
      {
        status: 200,
        headers: {
          "content-type": "application/json",
          "cache-control": "no-store",
        },
      },
    );
  }),
});

// Resend delivery events. The component verifies the signature and drops events for
// emails this app didn't send, which matters because the sending domain is shared.
http.route({
  path: "/resend-webhook",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    if (!env.RESEND_WEBHOOK_SECRET) return new Response("Webhook not configured", { status: 503 });
    try {
      return await resend.handleResendEventWebhook(ctx, req);
    } catch (cause) {
      console.error("Resend webhook rejected:", cause);
      return new Response("Invalid webhook", { status: 400 });
    }
  }),
});

// Built from the public gallery queries on every request, so a newly approved project
// shows up here as soon as it shows up on /gallery.
async function loadWeek(
  ctx: ActionCtx,
  window: (typeof WEEK_WINDOWS)[number],
): Promise<MarkdownWeek> {
  const cards = await ctx.runQuery(api.submissions.listByWeek, { weekId: window.weekId });
  return {
    weekId: window.weekId,
    opensAt: window.opensAt,
    projects: cards.map((card) => ({
      ...card,
      badge: card.isGrandWinner
        ? "Grand Prize Winner"
        : card.isWeeklyWinner
          ? `${weekLabel(window.weekId)} Winner`
          : undefined,
    })),
  };
}

function markdownResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "cache-control": "public, max-age=60",
      "access-control-allow-origin": "*",
    },
  });
}

// Whole gallery at /api/gallery.md.
http.route({
  path: "/gallery.md",
  method: "GET",
  handler: httpAction(async (ctx) => {
    const [weeks, winnerRows] = await Promise.all([
      Promise.all(WEEK_WINDOWS.map((window) => loadWeek(ctx, window))),
      ctx.runQuery(api.submissions.listPublishedWinners, {}),
    ]);
    const winners: Array<MarkdownProject> = winnerRows.map((row) => ({
      ...row,
      badge: row.kind === "grand" ? "Grand Prize Winner" : `${weekLabel(row.weekId)} Winner`,
    }));
    return markdownResponse(renderGalleryMarkdown(weeks, winners, Date.now()));
  }),
});

// One week at /api/gallery/week-1.md through /api/gallery/week-5.md.
http.route({
  pathPrefix: "/gallery/",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const slug = new URL(req.url).pathname.split("/").pop() ?? "";
    const window = WEEK_WINDOWS.find((w) => slug === `${w.weekId}.md`);
    if (!window) return markdownResponse("# Not found\n\nTry /api/gallery.md for every week.\n", 404);
    return markdownResponse(renderWeekMarkdown(await loadWeek(ctx, window), Date.now()));
  }),
});

function unsubscribePage(title: string, body: string): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${title} | Build Break</title></head>
<body style="margin:0;background-color:#0f0f23;color:#ececf4;font:15px/1.6 Menlo,Consolas,monospace;">
<main style="max-width:520px;margin:0 auto;padding:64px 20px;">
<p style="margin:0 0 24px;font-weight:700;letter-spacing:3px;"><a href="https://buildbreak.sh" style="color:#00e000;text-decoration:none;">BUILD BREAK</a></p>
<h1 style="margin:0 0 16px;font-size:20px;">${title}</h1>
${body}
</main></body></html>`;
  return new Response(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

const UNSUBSCRIBE_MISSING = `<p style="color:#bcbccc;">This unsubscribe link isn't valid. Reply to any Build Break email and we'll remove you by hand.</p>`;

// GET only shows a button. Mail scanners open every link in an email, so a GET that
// unsubscribed on its own would remove people who never asked.
http.route({
  path: "/unsubscribe",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const token = new URL(req.url).searchParams.get("t") ?? "";
    const masked = token ? await ctx.runQuery(internal.email.unsubscribeTarget, { token }) : null;
    if (masked === null) return unsubscribePage("Link not found", UNSUBSCRIBE_MISSING);
    return unsubscribePage(
      "Unsubscribe",
      `<p style="color:#bcbccc;">Stop all Build Break email to ${masked.replace(/[<>&"]/g, "")}?</p>
<form method="post" action="?t=${encodeURIComponent(token)}"><button type="submit" style="padding:10px 18px;border:0;border-radius:4px;background-color:#00e000;color:#09120a;font:700 14px Menlo,Consolas,monospace;cursor:pointer;">Unsubscribe</button></form>`,
    );
  }),
});

// POST does the work: from the button above, or straight from a mail app's own
// unsubscribe button (the List-Unsubscribe-Post header).
http.route({
  path: "/unsubscribe",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const token = new URL(req.url).searchParams.get("t") ?? "";
    const done = token ? await ctx.runMutation(internal.email.unsubscribe, { token }) : false;
    if (!done) return unsubscribePage("Link not found", UNSUBSCRIBE_MISSING);
    return unsubscribePage(
      "You're unsubscribed",
      `<p style="color:#bcbccc;">You won't get any more Build Break email. You can still build and submit at <a href="https://buildbreak.sh" style="color:#00e000;">buildbreak.sh</a>.</p>`,
    );
  }),
});

export default http;
