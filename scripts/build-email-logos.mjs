// Makes the partner logo tiles used in emails: public/email/partners/<id>.png.
//
// Gmail and Outlook do not draw SVG, so emails need PNG copies of the homepage logos.
// Each PNG is the whole tile with the dark fill baked in. The logos are white, so a
// transparent PNG would vanish in any mail app that swaps in a light background.
//
// Run after adding or changing a partner logo: node scripts/build-email-logos.mjs
// Needs Google Chrome and ImageMagick (magick) on this machine. Nothing is installed.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
// Tile size in email pixels. PNGs are drawn at 2x so they stay sharp on phones.
const W = 132;
const H = 46;
// Every logo is fitted into the same box so wide wordmarks and tall marks read as one size.
const LOGO_W = 96;
const LOGO_H = 20;

if (!existsSync(CHROME)) throw new Error("Google Chrome not found at " + CHROME);

const { partners } = JSON.parse(readFileSync(join(root, "src/data/site-content.json"), "utf8"));
const outDir = join(root, "public/email/partners");
mkdirSync(outDir, { recursive: true });
const work = mkdtempSync(join(tmpdir(), "bb-email-logos-"));

for (const partner of partners) {
  const svg = readFileSync(join(root, "public", partner.logoPath));
  const src = "data:image/svg+xml;base64," + svg.toString("base64");
  const page = join(work, partner.id + ".html");
  const shot = join(work, partner.id + ".png");
  writeFileSync(
    page,
    `<!doctype html><html><body style="margin:0;background:#14142e">
<div style="width:${W}px;height:${H}px;display:flex;align-items:center;justify-content:center;background:#14142e">
<img src="${src}" style="max-width:${LOGO_W}px;max-height:${LOGO_H}px;width:auto;height:auto">
</div></body></html>`,
  );
  execFileSync(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-device-scale-factor=2",
      "--window-size=600,200",
      "--screenshot=" + shot,
      "file://" + page,
    ],
    { stdio: "ignore" },
  );
  // Chrome will not open a window as small as one tile, so crop the tile out of a larger shot.
  execFileSync("magick", [
    shot,
    "-crop",
    `${W * 2}x${H * 2}+0+0`,
    "+repage",
    "-strip",
    "-colors",
    "64",
    join(outDir, partner.id + ".png"),
  ]);
  console.log("wrote public/email/partners/" + partner.id + ".png");
}
