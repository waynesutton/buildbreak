// Local previews can start the clock at another moment with ?now=<ISO>. It keeps ticking
// from there, so a week can be watched opening or closing. Production always uses real time.
const preview = import.meta.env?.DEV && typeof window !== "undefined"
  ? Date.parse(new URLSearchParams(window.location.search).get("now") ?? "")
  : NaN;
const offset = Number.isFinite(preview) ? preview - Date.now() : 0;

export function clockNow(): number {
  return Date.now() + offset;
}
