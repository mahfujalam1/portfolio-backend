import { Router } from "express";
import httpStatus from "http-status";
import parseBody from "../../utils/parseBody";
import auth from "../../middleware/auth";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import rateLimit from "../../utils/rateLimit";
import {
  cleanRef,
  getSummary,
  listVisitors,
  purgeOldIps,
  recordEvent,
  trackingLinkStats,
  visitorTimeline,
} from "./analytics.service";
import { Event, IpInfo, TrackingLink, Visitor } from "./analytics.model";

const router = Router();

const PUBLIC_TYPES = ["pageview", "cv_download", "project_click", "social_click"];

router.post(
  "/track",
  rateLimit(120, 60_000, "track"),
  catchAsync(async (req, res) => {
    const body = parseBody(req.body);
    if (!PUBLIC_TYPES.includes(body.type)) {
      return res
        .status(httpStatus.BAD_REQUEST)
        .json({ success: false, message: "Invalid event type" });
    }
    await recordEvent(req, {
      type: body.type,
      visitorId: body.visitorId,
      path: body.path,
      label: body.label,
      referrer: body.referrer,
      ref: body.ref,
      newSession: Boolean(body.newSession),
    });
    res.status(204).end();
  })
);

router.get(
  "/summary",
  auth,
  catchAsync(async (req, res) => {
    await purgeOldIps();
    const data = await getSummary(req.query.days, req.query.tz);
    sendResponse(res, { statusCode: httpStatus.OK, success: true, message: "Analytics summary", data });
  })
);

// ---- visitors ----
router.get(
  "/visitors",
  auth,
  catchAsync(async (req, res) => {
    const data = await listVisitors(req.query as Record<string, unknown>);
    sendResponse(res, { statusCode: httpStatus.OK, success: true, message: "Visitors", data });
  })
);

router.get(
  "/visitors/:visitorId",
  auth,
  catchAsync(async (req, res) => {
    const data = await visitorTimeline(req.params.visitorId);
    sendResponse(res, { statusCode: httpStatus.OK, success: true, message: "Visitor timeline", data });
  })
);

router.patch(
  "/visitors/:visitorId",
  auth,
  catchAsync(async (req, res) => {
    const note = String(req.body?.note ?? "").slice(0, 300);
    await Visitor.updateOne({ visitorId: req.params.visitorId }, { $set: { note } });
    sendResponse(res, { statusCode: httpStatus.OK, success: true, message: "Note saved", data: { note } });
  })
);

// ---- tracking links ----
router.get(
  "/links",
  auth,
  catchAsync(async (req, res) => {
    const [links, stats] = await Promise.all([
      TrackingLink.find().sort({ createdAt: -1 }),
      trackingLinkStats(),
    ]);
    const map = new Map(stats.map((s) => [s.ref, s]));
    const known = new Set(links.map((l) => l.slug));
    const empty = { visitors: 0, cvDownloads: 0, pageViews: 0, blogViews: 0, lastSeen: null, orgs: [], cities: [] };
    const data = [
      ...links.map((l) => ({ ...l.toJSON(), ...(map.get(l.slug) || empty) })),
      // refs used in URLs that were never created in the dashboard
      ...stats
        .filter((s) => !known.has(s.ref))
        .map((s) => ({ id: "", name: s.ref, slug: s.ref, note: "", untracked: true, ...s })),
    ];
    sendResponse(res, { statusCode: httpStatus.OK, success: true, message: "Tracking links", data });
  })
);

router.post(
  "/links",
  auth,
  catchAsync(async (req, res) => {
    const name = String(req.body?.name || "").trim();
    const slug = cleanRef(req.body?.slug || name);
    if (!name || !slug) {
      return res.status(httpStatus.BAD_REQUEST).json({ success: false, message: "Company / link name is required" });
    }
    const data = await TrackingLink.create({ name, slug, note: String(req.body?.note || "") });
    sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: "Tracking link created", data });
  })
);

router.patch(
  "/links/:id",
  auth,
  catchAsync(async (req, res) => {
    const update: Record<string, string> = {};
    if (typeof req.body?.name === "string") update.name = req.body.name.trim();
    if (typeof req.body?.note === "string") update.note = req.body.note;
    const data = await TrackingLink.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    sendResponse(res, {
      statusCode: data ? httpStatus.OK : httpStatus.NOT_FOUND,
      success: Boolean(data),
      message: data ? "Tracking link updated" : "Not found",
      data,
    });
  })
);

router.delete(
  "/links/:id",
  auth,
  catchAsync(async (req, res) => {
    const data = await TrackingLink.findByIdAndDelete(req.params.id);
    sendResponse(res, {
      statusCode: data ? httpStatus.OK : httpStatus.NOT_FOUND,
      success: Boolean(data),
      message: data ? "Tracking link deleted (visit history is kept)" : "Not found",
      data,
    });
  })
);

router.delete(
  "/reset",
  auth,
  catchAsync(async (req, res) => {
    await Promise.all([Event.deleteMany({}), Visitor.deleteMany({}), IpInfo.deleteMany({})]);
    sendResponse(res, { statusCode: httpStatus.OK, success: true, message: "Visitor analytics cleared", data: null });
  })
);

export const AnalyticsRoutes = router;
