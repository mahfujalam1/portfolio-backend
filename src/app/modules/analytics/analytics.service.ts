/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request } from "express";
import { Types } from "mongoose";
import { Event, EventType, TrackingLink, Visitor } from "./analytics.model";
import { Blog } from "../blog/blog.model";
import { Message } from "../message/message.model";
import { getIp } from "../../utils/rateLimit";
import config from "../../config";
import { isPublicIp, lookupIp } from "./ipLookup";

const BOT_RE =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|quora|pinterest|vercel|lighthouse|headless|curl|wget|python|axios|node-fetch/i;

export const isBot = (req: Request) =>
  BOT_RE.test(String(req.headers["user-agent"] || ""));

export const parseUserAgent = (ua = "") => {
  const device = /ipad|tablet/i.test(ua)
    ? "tablet"
    : /mobi|android|iphone/i.test(ua)
      ? "mobile"
      : "desktop";
  const browser = /edg\//i.test(ua)
    ? "Edge"
    : /opr\/|opera/i.test(ua)
      ? "Opera"
      : /samsungbrowser/i.test(ua)
        ? "Samsung"
        : /chrome|crios/i.test(ua)
          ? "Chrome"
          : /firefox|fxios/i.test(ua)
            ? "Firefox"
            : /safari/i.test(ua)
              ? "Safari"
              : "Other";
  const os = /windows/i.test(ua)
    ? "Windows"
    : /android/i.test(ua)
      ? "Android"
      : /iphone|ipad|ios/i.test(ua)
        ? "iOS"
        : /mac os/i.test(ua)
          ? "macOS"
          : /linux/i.test(ua)
            ? "Linux"
            : "Other";
  return { device, browser, os };
};

const referrerHost = (referrer: string, req: Request) => {
  try {
    if (!referrer) return "";
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    const own = [req.headers.origin, req.headers.referer]
      .filter(Boolean)
      .map((u) => {
        try {
          return new URL(String(u)).hostname.replace(/^www\./, "");
        } catch {
          return "";
        }
      });
    return own.includes(host) ? "" : host;
  } catch {
    return "";
  }
};

export const cleanVisitorId = (v: unknown) => {
  const s = String(v || "").trim();
  return /^[a-zA-Z0-9_-]{8,64}$/.test(s) ? s : "";
};

export interface TrackInput {
  type: EventType;
  visitorId?: string;
  path?: string;
  blog?: string | Types.ObjectId;
  label?: string;
  referrer?: string;
  ref?: string;
  newSession?: boolean;
}

export const cleanRef = (v: unknown) =>
  String(v || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

const header = (req: Request, name: string) => {
  const v = req.headers[name];
  const s = Array.isArray(v) ? v[0] : v || "";
  try {
    return decodeURIComponent(String(s)); // Vercel URL-encodes city names
  } catch {
    return String(s);
  }
};

/** Stores one analytics event and keeps the visitor record up to date. */
export const recordEvent = async (req: Request, input: TrackInput) => {
  if (isBot(req)) return null;

  const visitorId = cleanVisitorId(input.visitorId);
  const ref = cleanRef(input.ref);
  const ip = getIp(req);
  const ua = parseUserAgent(String(req.headers["user-agent"] || ""));
  const referrer = referrerHost(String(input.referrer || ""), req);

  // location from the hosting platform (free, no lookup needed)
  let country = (header(req, "x-vercel-ip-country") || header(req, "cf-ipcountry")).slice(0, 4);
  let city = header(req, "x-vercel-ip-city").slice(0, 80);
  let region = header(req, "x-vercel-ip-country-region").slice(0, 80);

  // company / network lookup — only for new visitors or when their IP changed
  let net: Awaited<ReturnType<typeof lookupIp>> = null;
  const existing = visitorId ? await Visitor.findOne({ visitorId }).select("ip org").lean() : null;
  if (visitorId && (!existing || existing.ip !== ip || !existing.org)) {
    net = await lookupIp(ip);
    if (net) {
      country = country || net.country;
      city = city || net.city;
      region = region || net.region;
    }
  }

  const event = await Event.create({
    type: input.type,
    visitorId,
    path: String(input.path || "").slice(0, 300),
    blog:
      input.blog && Types.ObjectId.isValid(String(input.blog))
        ? input.blog
        : undefined,
    label: String(input.label || "").slice(0, 120),
    referrer,
    ref,
    country,
    city,
    org: net?.org || existing?.org || "",
    ...ua,
  });

  if (visitorId) {
    const inc: Record<string, number> = {};
    if (input.type === "pageview") inc.pageViews = 1;
    if (input.type === "blog_view") inc.blogViews = 1;
    if (input.type === "cv_download") inc.cvDownloads = 1;
    if (input.newSession && existing) inc.sessions = 1;

    const set: Record<string, unknown> = { lastSeen: new Date(), ...ua };
    if (country) set.country = country;
    if (city) set.city = city;
    if (region) set.region = region;
    if (isPublicIp(ip)) set.ip = ip;
    if (net) {
      set.org = net.org;
      set.orgType = net.orgType;
      set.hostname = net.hostname;
    }

    if (existing) {
      await Visitor.updateOne(
        { visitorId },
        {
          $set: set,
          ...(Object.keys(inc).length ? { $inc: inc } : {}),
          ...(ref ? { $addToSet: { refs: ref } } : {}),
        }
      );
      if (ref) await Visitor.updateOne({ visitorId, ref: { $in: [null, ""] } }, { $set: { ref } });
    } else {
      try {
        await Visitor.create({
          visitorId,
          referrer,
          ref: ref || undefined,
          refs: ref ? [ref] : [],
          sessions: 1,
          pageViews: inc.pageViews || 0,
          blogViews: inc.blogViews || 0,
          cvDownloads: inc.cvDownloads || 0,
          ...set,
        });
      } catch {
        // duplicate from a race — ignore
      }
    }
  }
  return event;
};

/** Forget raw IP addresses after the retention period. */
export const purgeOldIps = async () => {
  const before = new Date(Date.now() - config.ip_retention_days * 86400000);
  await Visitor.updateMany({ lastSeen: { $lt: before }, ip: { $exists: true } }, { $unset: { ip: 1 } });
};

const maskIp = (ip?: string) => {
  if (!ip) return "";
  if (ip.includes(".")) return ip.split(".").slice(0, 2).join(".") + ".x.x";
  return ip.split(":").slice(0, 3).join(":") + ":…";
};

export const VISITOR_FILTERS: Record<string, Record<string, unknown>> = {
  all: {},
  companies: { orgType: { $in: ["company", "education"] } },
  links: { "refs.0": { $exists: true } },
  cv: { cvDownloads: { $gt: 0 } },
  returning: { sessions: { $gt: 1 } },
};

/** Paginated visitor list with what each one did. */
export const listVisitors = async (query: Record<string, unknown>) => {
  await purgeOldIps();
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(5, Number(query.limit) || 25));
  const filter: Record<string, unknown> = { ...(VISITOR_FILTERS[String(query.filter)] || {}) };
  if (query.ref) filter.refs = cleanRef(query.ref);
  const q = String(query.q || "").trim();
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ org: rx }, { city: rx }, { country: rx }, { refs: rx }, { note: rx }];
  }

  const [total, visitors] = await Promise.all([
    Visitor.countDocuments(filter),
    Visitor.find(filter).sort({ lastSeen: -1 }).skip((page - 1) * limit).limit(limit).lean(),
  ]);

  const ids = visitors.map((v) => v.visitorId);
  const blogsRead = await Event.aggregate([
    { $match: { visitorId: { $in: ids }, type: "blog_view" } },
    { $group: { _id: { v: "$visitorId", b: "$blog" } } },
    { $lookup: { from: "blogs", localField: "_id.b", foreignField: "_id", as: "blog" } },
    { $group: { _id: "$_id.v", titles: { $push: { $arrayElemAt: ["$blog.title", 0] } } } },
  ]);
  const blogMap = new Map(blogsRead.map((r) => [r._id, r.titles.filter(Boolean)]));

  return {
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
    items: visitors.map((v) => ({
      id: v.visitorId,
      short: v.visitorId.slice(0, 8),
      org: v.org || "",
      orgType: v.orgType || "unknown",
      city: v.city || "",
      region: v.region || "",
      country: v.country || "",
      ip: maskIp(v.ip || ""),
      ref: v.ref || "",
      refs: v.refs || [],
      referrer: v.referrer || "",
      device: v.device || "",
      browser: v.browser || "",
      os: v.os || "",
      sessions: v.sessions || 1,
      pageViews: v.pageViews || 0,
      blogViews: v.blogViews || 0,
      cvDownloads: v.cvDownloads || 0,
      blogsRead: blogMap.get(v.visitorId) || [],
      note: v.note || "",
      firstSeen: v.firstSeen,
      lastSeen: v.lastSeen,
    })),
  };
};

/** Full timeline for one visitor. */
export const visitorTimeline = async (visitorId: string) => {
  const events = await Event.find({ visitorId })
    .sort({ createdAt: -1 })
    .limit(300)
    .populate("blog", "title slug")
    .lean();
  return events.map((e: any) => ({
    id: String(e._id),
    type: e.type,
    path: e.path,
    label: e.label,
    ref: e.ref,
    referrer: e.referrer,
    blog: e.blog ? { title: e.blog.title, slug: e.blog.slug } : null,
    city: e.city,
    country: e.country,
    device: e.device,
    createdAt: e.createdAt,
  }));
};

/** Stats for every tracking link (visitors, CV downloads, last visit). */
export const trackingLinkStats = async () => {
  const rows = await Visitor.aggregate([
    { $match: { "refs.0": { $exists: true } } },
    { $unwind: "$refs" },
    {
      $group: {
        _id: "$refs",
        visitors: { $sum: 1 },
        cvDownloads: { $sum: { $cond: [{ $gt: ["$cvDownloads", 0] }, 1, 0] } },
        pageViews: { $sum: "$pageViews" },
        blogViews: { $sum: "$blogViews" },
        lastSeen: { $max: "$lastSeen" },
        orgs: { $addToSet: "$org" },
        cities: { $addToSet: "$city" },
      },
    },
  ]);
  return rows.map((r) => ({
    ref: r._id,
    visitors: r.visitors,
    cvDownloads: r.cvDownloads,
    pageViews: r.pageViews,
    blogViews: r.blogViews,
    lastSeen: r.lastSeen,
    orgs: r.orgs.filter(Boolean).slice(0, 5),
    cities: r.cities.filter(Boolean).slice(0, 5),
  }));
};

const safeTz = (tz: unknown) => {
  const s = String(tz || "Asia/Dhaka");
  try {
    Intl.DateTimeFormat("en-US", { timeZone: s });
    return s;
  } catch {
    return "Asia/Dhaka";
  }
};

const startOfTodayIn = (tz: string) => {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const h = get("hour") % 24;
  const elapsed = ((h * 60 + get("minute")) * 60 + get("second")) * 1000;
  return new Date(now.getTime() - elapsed - now.getMilliseconds());
};

const countDistinct = async (match: Record<string, any>) => {
  const r = await Event.aggregate([
    { $match: { ...match, visitorId: { $nin: ["", null] } } },
    { $group: { _id: "$visitorId" } },
    { $count: "n" },
  ]);
  return r[0]?.n || 0;
};

const groupBy = async (
  match: Record<string, any>,
  field: string,
  distinctVisitors = false,
  limit = 10
) => {
  const pipeline: any[] = [
    { $match: { ...match, [field]: { $nin: ["", null] } } },
  ];
  if (distinctVisitors) {
    pipeline[0].$match.visitorId = { $nin: ["", null] };
    pipeline.push(
      { $group: { _id: { k: `$${field}`, v: "$visitorId" } } },
      { $group: { _id: "$_id.k", count: { $sum: 1 } } }
    );
  } else {
    pipeline.push({ $group: { _id: `$${field}`, count: { $sum: 1 } } });
  }
  pipeline.push({ $sort: { count: -1 } }, { $limit: limit });
  const rows = await Event.aggregate(pipeline);
  return rows.map((r) => ({ name: String(r._id), count: r.count }));
};

export const getSummary = async (daysParam: unknown, tzParam: unknown) => {
  const days = Math.min(365, Math.max(1, Number(daysParam) || 30));
  const tz = safeTz(tzParam);
  const todayStart = startOfTodayIn(tz);
  const since = new Date(todayStart.getTime() - (days - 1) * 86400000);
  const inRange = { createdAt: { $gte: since } };
  const today = { createdAt: { $gte: todayStart } };

  const [
    totalVisitors,
    totalPageViews,
    totalCv,
    rangeVisitors,
    rangePageViews,
    rangeCv,
    rangeBlogViews,
    rangeProjectClicks,
    todayVisitors,
    todayPageViews,
    todayCv,
    newVisitors,
    blogTotals,
    messages,
    unreadMessages,
  ] = await Promise.all([
    Visitor.countDocuments(),
    Event.countDocuments({ type: "pageview" }),
    Event.countDocuments({ type: "cv_download" }),
    countDistinct({ ...inRange }),
    Event.countDocuments({ type: "pageview", ...inRange }),
    Event.countDocuments({ type: "cv_download", ...inRange }),
    Event.countDocuments({ type: "blog_view", ...inRange }),
    Event.countDocuments({ type: "project_click", ...inRange }),
    countDistinct({ ...today }),
    Event.countDocuments({ type: "pageview", ...today }),
    Event.countDocuments({ type: "cv_download", ...today }),
    Visitor.countDocuments({ firstSeen: { $gte: since } }),
    Blog.aggregate([
      {
        $group: {
          _id: null,
          views: { $sum: "$viewCount" },
          uniqueViews: { $sum: "$uniqueViewCount" },
          likes: { $sum: "$likeCount" },
          shares: { $sum: "$shareCount" },
          comments: { $sum: "$commentCount" },
          posts: { $sum: 1 },
        },
      },
    ]),
    Message.countDocuments(),
    Message.countDocuments({ read: false }),
  ]);

  // Daily series
  const dailyRaw = await Event.aggregate([
    { $match: inRange },
    {
      $group: {
        _id: {
          day: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: tz },
          },
          type: "$type",
        },
        count: { $sum: 1 },
        visitors: { $addToSet: "$visitorId" },
      },
    },
  ]);
  const visitorsPerDay = await Event.aggregate([
    { $match: { ...inRange, visitorId: { $nin: ["", null] } } },
    {
      $group: {
        _id: {
          $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: tz },
        },
        v: { $addToSet: "$visitorId" },
      },
    },
    { $project: { n: { $size: "$v" } } },
  ]);

  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const daily: Record<string, any>[] = [];
  for (let i = 0; i < days; i++) {
    const d = fmt.format(new Date(since.getTime() + i * 86400000 + 3600000));
    daily.push({
      date: d,
      visitors: 0,
      pageViews: 0,
      blogViews: 0,
      cvDownloads: 0,
      projectClicks: 0,
    });
  }
  const byDay = new Map(daily.map((d) => [d.date, d]));
  const typeKey: Record<string, string> = {
    pageview: "pageViews",
    blog_view: "blogViews",
    cv_download: "cvDownloads",
    project_click: "projectClicks",
  };
  dailyRaw.forEach((r) => {
    const row = byDay.get(r._id.day);
    const key = typeKey[r._id.type];
    if (row && key) row[key] = r.count;
  });
  visitorsPerDay.forEach((r) => {
    const row = byDay.get(r._id);
    if (row) row.visitors = r.n;
  });

  const [
    topBlogs,
    rangeBlogViewsByBlog,
    topPages,
    referrers,
    devices,
    browsers,
    countries,
    projectClicks,
    socialClicks,
    recent,
  ] = await Promise.all([
    Blog.find()
      .sort({ viewCount: -1 })
      .limit(20)
      .select(
        "title slug viewCount uniqueViewCount likeCount shareCount commentCount published"
      ),
    Event.aggregate([
      { $match: { type: "blog_view", ...inRange } },
      { $group: { _id: "$blog", count: { $sum: 1 } } },
    ]),
    groupBy({ type: "pageview", ...inRange }, "path"),
    groupBy({ type: "pageview", ...inRange }, "referrer", true),
    groupBy({ ...inRange }, "device", true, 5),
    groupBy({ ...inRange }, "browser", true, 8),
    groupBy({ ...inRange }, "country", true, 10),
    groupBy({ type: "project_click", ...inRange }, "label"),
    groupBy({ type: "social_click", ...inRange }, "label"),
    Event.find()
      .sort({ createdAt: -1 })
      .limit(30)
      .populate("blog", "title slug")
      .lean(),
  ]);

  const rangeViewsMap = new Map(
    rangeBlogViewsByBlog.map((r) => [String(r._id), r.count])
  );

  // companies & tracking links active in the range
  const [companies, cities, refRows] = await Promise.all([
    Visitor.aggregate([
      { $match: { lastSeen: { $gte: since }, orgType: { $in: ["company", "education"] }, org: { $nin: ["", null] } } },
      {
        $group: {
          _id: "$org",
          visitors: { $sum: 1 },
          cvDownloads: { $sum: { $cond: [{ $gt: ["$cvDownloads", 0] }, 1, 0] } },
          city: { $first: "$city" },
          country: { $first: "$country" },
          orgType: { $first: "$orgType" },
          lastSeen: { $max: "$lastSeen" },
        },
      },
      { $sort: { lastSeen: -1 } },
      { $limit: 12 },
    ]),
    Visitor.aggregate([
      { $match: { lastSeen: { $gte: since }, city: { $nin: ["", null] } } },
      { $group: { _id: { $concat: ["$city", ", ", { $ifNull: ["$country", ""] }] }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    Visitor.aggregate([
      { $match: { lastSeen: { $gte: since }, "refs.0": { $exists: true } } },
      { $unwind: "$refs" },
      {
        $group: {
          _id: "$refs",
          visitors: { $sum: 1 },
          cvDownloads: { $sum: { $cond: [{ $gt: ["$cvDownloads", 0] }, 1, 0] } },
          lastSeen: { $max: "$lastSeen" },
        },
      },
      { $sort: { lastSeen: -1 } },
      { $limit: 10 },
    ]),
  ]);
  const linkNames = new Map(
    (await TrackingLink.find({ slug: { $in: refRows.map((r) => r._id) } }).lean()).map((l) => [l.slug, l.name])
  );

  const totals = blogTotals[0] || {
    views: 0,
    uniqueViews: 0,
    likes: 0,
    shares: 0,
    comments: 0,
    posts: 0,
  };

  return {
    days,
    timezone: tz,
    totals: {
      visitors: totalVisitors,
      pageViews: totalPageViews,
      cvDownloads: totalCv,
      blogViews: totals.views,
      blogUniqueViews: totals.uniqueViews,
      blogLikes: totals.likes,
      blogShares: totals.shares,
      blogComments: totals.comments,
      blogPosts: totals.posts,
      messages,
      unreadMessages,
    },
    range: {
      visitors: rangeVisitors,
      newVisitors,
      pageViews: rangePageViews,
      cvDownloads: rangeCv,
      blogViews: rangeBlogViews,
      projectClicks: rangeProjectClicks,
    },
    today: {
      visitors: todayVisitors,
      pageViews: todayPageViews,
      cvDownloads: todayCv,
    },
    daily,
    topBlogs: topBlogs.map((b: any) => ({
      id: String(b._id),
      title: b.title,
      slug: b.slug || String(b._id),
      published: b.published !== false,
      views: b.viewCount || 0,
      uniqueViews: b.uniqueViewCount || 0,
      likes: b.likeCount || 0,
      shares: b.shareCount || 0,
      comments: b.commentCount || 0,
      viewsInRange: rangeViewsMap.get(String(b._id)) || 0,
    })),
    topPages,
    referrers,
    devices,
    browsers,
    countries,
    projectClicks,
    socialClicks,
    companies: companies.map((c) => ({
      org: c._id,
      orgType: c.orgType,
      visitors: c.visitors,
      cvDownloads: c.cvDownloads,
      city: c.city || "",
      country: c.country || "",
      lastSeen: c.lastSeen,
    })),
    cities: cities.map((c) => ({ name: String(c._id).replace(/, $/, ""), count: c.count })),
    trackingLinks: refRows.map((r) => ({
      ref: r._id,
      name: linkNames.get(r._id) || r._id,
      visitors: r.visitors,
      cvDownloads: r.cvDownloads,
      lastSeen: r.lastSeen,
    })),
    recent: recent.map((e: any) => ({
      id: String(e._id),
      type: e.type,
      path: e.path,
      label: e.label,
      blog: e.blog ? { title: e.blog.title, slug: e.blog.slug } : null,
      device: e.device,
      browser: e.browser,
      country: e.country,
      city: e.city || "",
      org: e.org || "",
      ref: e.ref || "",
      visitorId: e.visitorId || "",
      referrer: e.referrer,
      visitor: e.visitorId ? String(e.visitorId).slice(0, 8) : "",
      createdAt: e.createdAt,
    })),
  };
};
