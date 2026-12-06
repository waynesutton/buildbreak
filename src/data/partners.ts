import siteContent from "./site-content.json";

export interface PartnerEntry {
  id: string;
  name: string;
  href: string;
  kind: "convex" | "treg" | "photon" | "svg";
  logoPath?: string;
  logoHeight?: number;
}

// Add newly announced partners in src/data/site-content.json so both UI and agent/SEO feeds stay in sync.
export const PARTNERS: Array<PartnerEntry> = siteContent.partners as Array<PartnerEntry>;
export const TOTAL_PARTNER_SLOTS = siteContent.totalPartnerSlots;
