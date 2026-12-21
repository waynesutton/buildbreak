import { defineApp } from "convex/server";
import { v } from "convex/values";
import staticHosting from "@convex-dev/static-hosting/convex.config";
import auth from "@convex-dev/auth/convex.config.js";
import authGithub from "@convex-dev/auth/components/github/convex.config.js";
import authGoogle from "@convex-dev/auth/components/google/convex.config.js";
import resend from "@convex-dev/resend/convex.config.js";
import workpool from "@convex-dev/workpool/convex.config.js";

// Serve app HTTP endpoints under /api so @convex-dev/static-hosting owns root "/".
// The OAuth variables are required on purpose: a deployment without them can't be pushed
// half-configured.
const app = defineApp({
  httpPrefix: "/api",
  env: {
    AUTH_GITHUB_CLIENT_ID: v.string(),
    AUTH_GITHUB_CLIENT_SECRET: v.string(),
    AUTH_GOOGLE_CLIENT_ID: v.string(),
    AUTH_GOOGLE_CLIENT_SECRET: v.string(),
    // Origin of the frontend the sign-in flow returns to. Defaults in auth.ts.
    GITHUB_TOKEN: v.optional(v.string()),
    // Optional Convex AI Gateway model id (for example "anthropic/claude-sonnet-4-5").
    AI_JUDGE_MODEL: v.optional(v.string()),
    SITE_URL: v.optional(v.string()),
    // Comma-separated emails that become admins when they sign in with a verified
    // address. Kept in an env var so no address lands in this public repo.
    ADMIN_EMAILS: v.optional(v.string()),
    // Dev only: a week id ("week-1") to treat as open before the event starts.
    // Never set this on production.
    TEST_OPEN_WEEK: v.optional(v.string()),
    // Comma-separated verified emails that can open Admin > Email, edit perks, send
    // email and change admins. Kept in an env var so no address lands in this repo.
    SUPER_ADMIN_EMAILS: v.optional(v.string()),
    RESEND_API_KEY: v.optional(v.string()),
    RESEND_WEBHOOK_SECRET: v.optional(v.string()),
    // Only the exact value "live" sends real email. Anything else is a dry run that
    // counts recipients and logs tests, so a deploy can never send by accident.
    EMAIL_SENDING: v.optional(v.string()),
    // Reply-To and the postal address in the footer. Optional, and kept out of source.
    EMAIL_REPLY_TO: v.optional(v.string()),
    EMAIL_FOOTER_ADDRESS: v.optional(v.string()),
  },
});
app.use(staticHosting, { httpPrefix: "/" });
app.use(auth);
app.use(resend);
app.use(workpool);

// Each httpPrefix plus CONVEX_SITE_URL is the callback URL registered with the provider,
// for example https://<deployment>.convex.site/oauth/github/callback.
app.use(authGithub, {
  httpPrefix: "/oauth/github",
  env: {
    CLIENT_ID: app.env.AUTH_GITHUB_CLIENT_ID,
    CLIENT_SECRET: app.env.AUTH_GITHUB_CLIENT_SECRET,
  },
});
app.use(authGoogle, {
  httpPrefix: "/oauth/google",
  env: {
    CLIENT_ID: app.env.AUTH_GOOGLE_CLIENT_ID,
    CLIENT_SECRET: app.env.AUTH_GOOGLE_CLIENT_SECRET,
  },
});

export default app;
