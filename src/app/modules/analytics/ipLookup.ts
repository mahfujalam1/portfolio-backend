/* eslint-disable no-console */
import config from "../../config";
import { IpInfo, ORG_TYPES } from "./analytics.model";

type OrgType = (typeof ORG_TYPES)[number];

export interface IpDetails {
  org: string;
  orgType: OrgType;
  hostname: string;
  city: string;
  region: string;
  country: string;
}

const PRIVATE_RE =
  /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|::1$|fc|fd|fe80:|::ffff:(10|127|192\.168)\.)/i;

export const isPublicIp = (ip: string) =>
  Boolean(ip) && ip !== "unknown" && !PRIVATE_RE.test(ip);

// Home / mobile internet providers — the visitor's company cannot be known from these.
const ISP_RE =
  /grameen|robi|axiata|banglalink|teletalk|airtel|link3|amber ?it|carnival|bdcom|dot internet|aamra|summit|fiber ?@? ?home|mazeda|earth telecom|kloud|bangladesh telecommunication|btcl|race online|delta infocom|level3|\bisp\b|internet service|broadband|telecom|telekom|communications|mobile|wireless|cable|jio|reliance|bharti|vodafone|comcast|verizon|at&t|t-mobile|charter|spectrum|cox |orange|telstra|optus|rogers|bell canada|etisalat|\bdu\b|stc|ooredoo|zain|telenor|ptcl|nayatel|starlink|net ltd|online ltd|\bonline\b|\bnet\b/i;

// Cloud / VPN / data-centre networks — usually bots or VPN users.
const HOSTING_RE =
  /amazon|aws|google cloud|google llc|microsoft|azure|digitalocean|linode|akamai|ovh|hetzner|contabo|vultr|oracle|alibaba|tencent|cloudflare|fastly|vercel|netlify|leaseweb|m247|datacamp|choopa|hosting|server|vpn|proxy|data ?cent/i;

const EDU_RE = /universit|college|institute of|school|academy|\.edu|\bbuet\b|\bbdren\b/i;

export const classifyOrg = (org: string, hostname = ""): OrgType => {
  const text = `${org} ${hostname}`;
  if (!org) return "unknown";
  if (HOSTING_RE.test(text)) return "hosting";
  if (EDU_RE.test(text)) return "education";
  if (ISP_RE.test(text)) return "isp";
  return "company";
};

/**
 * Looks up who owns an IP (network / company name + location) using ipinfo.io.
 * Results are cached in MongoDB for 30 days. Works without a token
 * (limited free quota); set IPINFO_TOKEN for 50k lookups / month.
 */
export const lookupIp = async (ip: string): Promise<IpDetails | null> => {
  if (!isPublicIp(ip) || config.ip_lookup === "off") return null;

  const cached = await IpInfo.findOne({ ip }).lean();
  if (cached) {
    return {
      org: cached.org || "",
      orgType: (cached.orgType as OrgType) || "unknown",
      hostname: cached.hostname || "",
      city: cached.city || "",
      region: cached.region || "",
      country: cached.country || "",
    };
  }

  try {
    const url = `https://ipinfo.io/${encodeURIComponent(ip)}/json${
      config.ipinfo_token ? `?token=${config.ipinfo_token}` : ""
    }`;
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const j = (await res.json()) as Record<string, string>;
    if (j.bogon) return null;

    // free plan: org = "AS24389 Grameenphone Ltd." ; paid plans may have company.name
    const company = (j as unknown as { company?: { name?: string } }).company?.name;
    const org = (company || j.org || "").replace(/^AS\d+\s+/i, "").trim();
    const details: IpDetails = {
      org,
      orgType: classifyOrg(org, j.hostname || ""),
      hostname: j.hostname || "",
      city: j.city || "",
      region: j.region || "",
      country: j.country || "",
    };
    await IpInfo.updateOne({ ip }, { $set: { ip, ...details, createdAt: new Date() } }, { upsert: true });
    return details;
  } catch (e) {
    console.warn("[ip-lookup] failed:", (e as Error).message);
    return null;
  }
};
