import { model, Schema } from "mongoose";
import { jsonOptions } from "../../utils/crud";

export const EVENT_TYPES = [
  "pageview",
  "blog_view",
  "cv_download",
  "project_click",
  "blog_like",
  "blog_share",
  "blog_comment",
  "contact",
  "social_click",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

const eventSchema = new Schema(
  {
    type: { type: String, enum: EVENT_TYPES, required: true, index: true },
    visitorId: { type: String, index: true },
    path: { type: String, default: "" },
    blog: { type: Schema.Types.ObjectId, ref: "Blog", index: true },
    label: { type: String, default: "" }, // e.g. project name / social network
    referrer: { type: String, default: "" },
    ref: { type: String, default: "" }, // tracking link (?ref=...)
    device: { type: String, default: "" }, // mobile | tablet | desktop
    browser: { type: String, default: "" },
    os: { type: String, default: "" },
    country: { type: String, default: "" },
    city: { type: String, default: "" },
    org: { type: String, default: "" }, // network / company name
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
eventSchema.index({ createdAt: -1 });
eventSchema.index({ type: 1, createdAt: -1 });

export const Event = model("AnalyticsEvent", eventSchema);

export const ORG_TYPES = ["company", "isp", "hosting", "education", "unknown"] as const;

const visitorSchema = new Schema(
  {
    visitorId: { type: String, required: true, unique: true },
    firstSeen: { type: Date, default: Date.now },
    lastSeen: { type: Date, default: Date.now, index: true },
    sessions: { type: Number, default: 1 },
    pageViews: { type: Number, default: 0 },
    blogViews: { type: Number, default: 0 },
    cvDownloads: { type: Number, default: 0 },
    device: String,
    browser: String,
    os: String,
    country: String,
    region: String,
    city: String,
    referrer: String, // first referrer host
    ref: { type: String, index: true }, // first tracking link
    refs: { type: [String], default: [] }, // every tracking link used
    ip: String, // removed after IP_RETENTION_DAYS
    org: String, // e.g. "BRAC Bank Limited" / "Grameenphone Ltd."
    orgType: { type: String, enum: ORG_TYPES, default: "unknown", index: true },
    hostname: String,
    note: String, // admin note, e.g. "HR at Pathao"
  },
  { timestamps: false }
);

visitorSchema.set("toJSON", jsonOptions());

export const Visitor = model("Visitor", visitorSchema);

/** Cache of IP → network/company lookups (auto-expires). */
const ipInfoSchema = new Schema({
  ip: { type: String, required: true, unique: true },
  org: String,
  orgType: { type: String, enum: ORG_TYPES, default: "unknown" },
  hostname: String,
  city: String,
  region: String,
  country: String,
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 },
});

export const IpInfo = model("IpInfo", ipInfoSchema);

/** Personal links like https://site.com/?ref=brac-bank */
const trackingLinkSchema = new Schema(
  {
    name: { type: String, required: true, trim: true }, // "BRAC Bank"
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    note: { type: String, default: "" }, // "Applied for Frontend role, 12 Nov"
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

trackingLinkSchema.set("toJSON", jsonOptions());

export const TrackingLink = model("TrackingLink", trackingLinkSchema);
