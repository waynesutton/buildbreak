import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";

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

export default http;
