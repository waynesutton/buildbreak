import siteContent from "./site-content.json";

export interface PartnerEntry {
  id: string;
  name: string;
  href: string;
  xHandle?: string;
  kind: "treg" | "photon" | "revyl" | "svg";
  logoPath?: string;
  logoHeight?: number;
  // Every partner ships two links: docs for people, a prompt or skill file for coding agents.
  docsUrl: string;
  agentUrl: string;
}

// Add newly announced partners in src/data/site-content.json so both UI and agent/SEO feeds stay in sync.
export const PARTNERS: Array<PartnerEntry> = siteContent.partners as Array<PartnerEntry>;
export const TOTAL_PARTNER_SLOTS = siteContent.totalPartnerSlots;
