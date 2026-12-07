export interface CoarseGeo {
  country: string;
  city: string;
  lat: number;
  lon: number;
}

const GEO_CACHE_KEY = "bb_coarse_geo_v1";

// Coarse IANA timezone to region mapping so globe dots work privately with zero external geo APIs.
const TIMEZONE_MAP: Record<string, CoarseGeo> = {
  "America/Los_Angeles": { country: "US", city: "San Francisco", lat: 37.5, lon: -122.5 },
  "America/Vancouver": { country: "CA", city: "Vancouver", lat: 49.5, lon: -123.0 },
  "America/Denver": { country: "US", city: "Denver", lat: 39.5, lon: -105.0 },
  "America/Phoenix": { country: "US", city: "Phoenix", lat: 33.5, lon: -112.0 },
  "America/Chicago": { country: "US", city: "Austin", lat: 30.5, lon: -97.5 },
  "America/Mexico_City": { country: "MX", city: "Mexico City", lat: 19.5, lon: -99.0 },
  "America/New_York": { country: "US", city: "New York", lat: 40.5, lon: -74.0 },
  "America/Detroit": { country: "US", city: "Detroit", lat: 42.5, lon: -83.0 },
  "America/Toronto": { country: "CA", city: "Toronto", lat: 43.5, lon: -79.5 },
  "America/Montreal": { country: "CA", city: "Montreal", lat: 45.5, lon: -73.5 },
  "America/Bogota": { country: "CO", city: "Bogota", lat: 4.5, lon: -74.0 },
  "America/Lima": { country: "PE", city: "Lima", lat: -12.0, lon: -77.0 },
  "America/Santiago": { country: "CL", city: "Santiago", lat: -33.5, lon: -70.5 },
  "America/Sao_Paulo": { country: "BR", city: "Sao Paulo", lat: -23.5, lon: -46.5 },
  "America/Argentina/Buenos_Aires": { country: "AR", city: "Buenos Aires", lat: -34.5, lon: -58.5 },
  "Europe/London": { country: "GB", city: "London", lat: 51.5, lon: 0.0 },
  "Europe/Dublin": { country: "IE", city: "Dublin", lat: 53.5, lon: -6.5 },
  "Europe/Lisbon": { country: "PT", city: "Lisbon", lat: 38.5, lon: -9.0 },
  "Europe/Madrid": { country: "ES", city: "Madrid", lat: 40.5, lon: -3.5 },
  "Europe/Paris": { country: "FR", city: "Paris", lat: 49.0, lon: 2.5 },
  "Europe/Amsterdam": { country: "NL", city: "Amsterdam", lat: 52.5, lon: 5.0 },
  "Europe/Brussels": { country: "BE", city: "Brussels", lat: 51.0, lon: 4.5 },
  "Europe/Zurich": { country: "CH", city: "Zurich", lat: 47.5, lon: 8.5 },
  "Europe/Berlin": { country: "DE", city: "Berlin", lat: 52.5, lon: 13.5 },
  "Europe/Rome": { country: "IT", city: "Rome", lat: 42.0, lon: 12.5 },
  "Europe/Vienna": { country: "AT", city: "Vienna", lat: 48.0, lon: 16.5 },
  "Europe/Prague": { country: "CZ", city: "Prague", lat: 50.0, lon: 14.5 },
  "Europe/Warsaw": { country: "PL", city: "Warsaw", lat: 52.0, lon: 21.0 },
  "Europe/Stockholm": { country: "SE", city: "Stockholm", lat: 59.5, lon: 18.0 },
  "Europe/Oslo": { country: "NO", city: "Oslo", lat: 60.0, lon: 10.5 },
  "Europe/Copenhagen": { country: "DK", city: "Copenhagen", lat: 55.5, lon: 12.5 },
  "Europe/Helsinki": { country: "FI", city: "Helsinki", lat: 60.0, lon: 25.0 },
  "Europe/Athens": { country: "GR", city: "Athens", lat: 38.0, lon: 23.5 },
  "Europe/Istanbul": { country: "TR", city: "Istanbul", lat: 41.0, lon: 29.0 },
  "Europe/Bucharest": { country: "RO", city: "Bucharest", lat: 44.5, lon: 26.0 },
  "Europe/Kyiv": { country: "UA", city: "Kyiv", lat: 50.5, lon: 30.5 },
  "Africa/Lagos": { country: "NG", city: "Lagos", lat: 6.5, lon: 3.5 },
  "Africa/Cairo": { country: "EG", city: "Cairo", lat: 30.0, lon: 31.0 },
  "Africa/Johannesburg": { country: "ZA", city: "Johannesburg", lat: -26.0, lon: 28.0 },
  "Africa/Nairobi": { country: "KE", city: "Nairobi", lat: -1.5, lon: 37.0 },
  "Asia/Jerusalem": { country: "IL", city: "Tel Aviv", lat: 32.0, lon: 35.0 },
  "Asia/Dubai": { country: "AE", city: "Dubai", lat: 25.0, lon: 55.5 },
  "Asia/Riyadh": { country: "SA", city: "Riyadh", lat: 24.5, lon: 46.5 },
  "Asia/Kolkata": { country: "IN", city: "Bengaluru", lat: 13.0, lon: 77.5 },
  "Asia/Calcutta": { country: "IN", city: "Bengaluru", lat: 13.0, lon: 77.5 },
  "Asia/Karachi": { country: "PK", city: "Karachi", lat: 25.0, lon: 67.0 },
  "Asia/Bangkok": { country: "TH", city: "Bangkok", lat: 13.5, lon: 100.5 },
  "Asia/Ho_Chi_Minh": { country: "VN", city: "Ho Chi Minh City", lat: 10.5, lon: 106.5 },
  "Asia/Jakarta": { country: "ID", city: "Jakarta", lat: -6.0, lon: 107.0 },
  "Asia/Singapore": { country: "SG", city: "Singapore", lat: 1.5, lon: 104.0 },
  "Asia/Kuala_Lumpur": { country: "MY", city: "Kuala Lumpur", lat: 3.0, lon: 101.5 },
  "Asia/Manila": { country: "PH", city: "Manila", lat: 14.5, lon: 121.0 },
  "Asia/Hong_Kong": { country: "HK", city: "Hong Kong", lat: 22.5, lon: 114.0 },
  "Asia/Taipei": { country: "TW", city: "Taipei", lat: 25.0, lon: 121.5 },
  "Asia/Shanghai": { country: "CN", city: "Shanghai", lat: 31.0, lon: 121.5 },
  "Asia/Seoul": { country: "KR", city: "Seoul", lat: 37.5, lon: 127.0 },
  "Asia/Tokyo": { country: "JP", city: "Tokyo", lat: 35.5, lon: 139.5 },
  "Australia/Perth": { country: "AU", city: "Perth", lat: -32.0, lon: 116.0 },
  "Australia/Melbourne": { country: "AU", city: "Melbourne", lat: -38.0, lon: 145.0 },
  "Australia/Sydney": { country: "AU", city: "Sydney", lat: -34.0, lon: 151.0 },
  "Australia/Brisbane": { country: "AU", city: "Brisbane", lat: -27.5, lon: 153.0 },
  "Pacific/Auckland": { country: "NZ", city: "Auckland", lat: -37.0, lon: 175.0 },
};

const COUNTRY_NAMES: Record<string, string> = {
  US: "United States",
  CA: "Canada",
  MX: "Mexico",
  BR: "Brazil",
  AR: "Argentina",
  CO: "Colombia",
  CL: "Chile",
  PE: "Peru",
  GB: "United Kingdom",
  IE: "Ireland",
  DE: "Germany",
  FR: "France",
  NL: "Netherlands",
  BE: "Belgium",
  CH: "Switzerland",
  ES: "Spain",
  PT: "Portugal",
  IT: "Italy",
  AT: "Austria",
  CZ: "Czechia",
  PL: "Poland",
  SE: "Sweden",
  NO: "Norway",
  DK: "Denmark",
  FI: "Finland",
  GR: "Greece",
  TR: "Turkey",
  RO: "Romania",
  UA: "Ukraine",
  NG: "Nigeria",
  EG: "Egypt",
  ZA: "South Africa",
  KE: "Kenya",
  IL: "Israel",
  AE: "UAE",
  SA: "Saudi Arabia",
  IN: "India",
  PK: "Pakistan",
  TH: "Thailand",
  VN: "Vietnam",
  ID: "Indonesia",
  SG: "Singapore",
  MY: "Malaysia",
  PH: "Philippines",
  HK: "Hong Kong",
  TW: "Taiwan",
  CN: "China",
  KR: "South Korea",
  JP: "Japan",
  AU: "Australia",
  NZ: "New Zealand",
  UN: "Global",
};

export function countryLabel(code: string): string {
  const upper = code.toUpperCase();
  return COUNTRY_NAMES[upper] ? `${upper} · ${COUNTRY_NAMES[upper]}` : upper;
}

function geoFromTimezone(): CoarseGeo {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_MAP[tz]) {
      return TIMEZONE_MAP[tz];
    }
    // Prefix heuristic when exact IANA city is absent.
    if (tz?.startsWith("America/")) {
      return { country: "US", city: tz.split("/").pop()?.replace(/_/g, " ") || "Americas", lat: 38.0, lon: -96.0 };
    }
    if (tz?.startsWith("Europe/")) {
      return { country: "DE", city: tz.split("/").pop()?.replace(/_/g, " ") || "Europe", lat: 50.0, lon: 10.0 };
    }
    if (tz?.startsWith("Asia/")) {
      return { country: "SG", city: tz.split("/").pop()?.replace(/_/g, " ") || "Asia", lat: 24.0, lon: 104.0 };
    }
    if (tz?.startsWith("Australia/") || tz?.startsWith("Pacific/")) {
      return { country: "AU", city: tz.split("/").pop()?.replace(/_/g, " ") || "Oceania", lat: -33.5, lon: 151.0 };
    }
  } catch {
    // Ignore Intl errors in restricted runtimes.
  }
  return { country: "US", city: "San Francisco", lat: 37.5, lon: -122.5 };
}

/**
 * Resolve coarse non-PII location once per tab via same-origin /api/geo edge headers,
 * falling back cleanly to the browser timezone table.
 */
export async function resolveCoarseGeo(): Promise<CoarseGeo> {
  try {
    const cached = sessionStorage.getItem(GEO_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as CoarseGeo;
      if (typeof parsed.lat === "number" && typeof parsed.lon === "number" && parsed.country) {
        return parsed;
      }
    }
  } catch {
    // Ignore sessionStorage restrictions.
  }

  const fallback = geoFromTimezone();
  let resolved = fallback;

  try {
    const res = await fetch("/api/geo", { method: "GET", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as {
        country?: string | null;
        city?: string | null;
        lat?: number | null;
        lon?: number | null;
      };
      if (
        typeof data.country === "string" &&
        typeof data.lat === "number" &&
        typeof data.lon === "number"
      ) {
        resolved = {
          country: data.country,
          city: data.city || fallback.city,
          lat: data.lat,
          lon: data.lon,
        };
      }
    }
  } catch {
    // Local dev or offline runtime falls back to timezone region.
  }

  try {
    sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify(resolved));
  } catch {
    // Ignore storage quota errors.
  }
  return resolved;
}
