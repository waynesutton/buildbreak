# Email, participant perks and weekly prize emails

## Goal

Send three kinds of email from Build Break through Resend, with no way for a deploy to send one by accident.

- Participant perks: one email with every approved partner perk, to people already signed up.
- Welcome: for people who join after this ships, with the same perks block.
- Weekly prize: one per week, written in the admin so an unannounced prize never sits in git.

## Rules

- Only super admins (`SUPER_ADMIN_EMAILS`, matched against the verified sign-in email) can open Admin > Email, edit perks, send email, or add and remove admins. Other admins keep submission review and winner picks.
- `EMAIL_SENDING` must be exactly `live` to send. Anything else is a dry run: tests are logged, sends are counted, nothing reaches Resend.
- Every email goes send test, approve, then send now or pick a day and time. Editing the copy or any perk resets the test and approval, cancels a scheduled perks email, and turns welcome auto-send off.
- Welcome auto-send starts off. The welcome queue only gets rows from a first sign-in or a new signup, so people who were already here can't get a late welcome.
- One email per address per campaign. Accounts need a verified email. Signups need `notifyUpdates`. Unsubscribed, hard-bounced and spam-complaint addresses are skipped.
- Perk codes live in the `perks` table. Signed-in builders see approved perks on `/profile`.

## Pieces

- `convex/superAdmin.ts`, `convex/perks.ts`, `convex/email.ts`, `convex/emailTemplates.ts`
- `convex/http.ts`: `/api/resend-webhook`, `/api/unsubscribe` (GET shows a button, POST unsubscribes)
- `convex/schema.ts`: `perks`, `emailSettings`, `emailCampaigns`, `welcomeQueue`, `emailLog`, `unsubscribes`
- `src/components/AdminEmail.tsx`, the Email tab in `AdminPage.tsx`, perks on `ProfilePage`

## Deployment variables

`SUPER_ADMIN_EMAILS`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `EMAIL_SENDING`, `EMAIL_REPLY_TO`, `EMAIL_FOOTER_ADDRESS`. All optional, so a deploy without them works and sends nothing. Set `SUPER_ADMIN_EMAILS` before deploying, or nobody can change admins.

## Not built

Per-person code lists. A perk has one shared code, a claim link, or both.

## Verify

Type checks, a Vite build, access checks as a signed-out caller and a plain admin, the welcome queue, the unsubscribe and webhook routes, and a dry-run send as a super admin.
