import siteContent from "./site-content.json";

export const LAUNCH_ISO = siteContent.launchIso;
export const LAUNCH_TIMESTAMP_MS = Date.parse(LAUNCH_ISO);
export const DATE_RANGE_LABEL = siteContent.dateRangeLabel;
export const LAUNCH_LABEL = siteContent.launchLabel;
export const HERO_COPY = siteContent.heroCopy.replace(/\s*\n\s*/g, " ");
// The homepage shows each sentence of the hero on its own line.
export const HERO_LINES = siteContent.heroCopy.split("\n");

export interface WeekItem {
  id: string;
  stars: string;
  label: string;
  dates: string;
  startDate: string;
  endDate: string;
  subtitle: string;
  highlight?: boolean;
}

export const SCHEDULE_WEEKS: Array<WeekItem> = siteContent.weeks;
