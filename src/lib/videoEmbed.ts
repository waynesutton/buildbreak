export type VideoEmbed = { kind: "iframe" | "file"; src: string };

/**
 * Turns a demo video link into something the admin can play in place. Matches on the real
 * hostname, so only these four players ever load in a frame. Null means link out instead.
 */
export function videoEmbed(value: string): VideoEmbed | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  const frame = (src: string): VideoEmbed => ({ kind: "iframe", src });

  if (host === "youtube.com" || host === "youtu.be") {
    const id =
      host === "youtu.be"
        ? parts[0]
        : ["shorts", "embed", "live", "v"].includes(parts[0])
          ? parts[1]
          : url.searchParams.get("v");
    return id && /^[\w-]{11}$/.test(id) ? frame("https://www.youtube-nocookie.com/embed/" + id) : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const at = parts.findIndex((part) => /^\d+$/.test(part));
    if (at === -1) return null;
    // Unlisted videos carry a hash the player needs: vimeo.com/<id>/<hash>.
    const hash = url.searchParams.get("h") ?? parts[at + 1] ?? "";
    return frame(
      "https://player.vimeo.com/video/" + parts[at] + (/^[a-f0-9]+$/i.test(hash) ? "?h=" + hash : ""),
    );
  }
  if (host === "loom.com") {
    const id = parts[0] === "share" || parts[0] === "embed" ? parts[1] : undefined;
    // Share links can put the title in front of the 32 character id.
    const match = id?.match(/[a-f0-9]{32}$/);
    return match ? frame("https://www.loom.com/embed/" + match[0]) : null;
  }
  if (host === "drive.google.com") {
    const id = parts[0] === "file" && parts[1] === "d" ? parts[2] : url.searchParams.get("id");
    return id && /^[\w-]+$/.test(id) ? frame("https://drive.google.com/file/d/" + id + "/preview") : null;
  }
  return /\.(mp4|webm|ogg|mov|m4v)$/i.test(url.pathname) ? { kind: "file", src: url.href } : null;
}
