import { Schema, model } from "mongoose";
import { jsonOptions } from "../../utils/crud";

export const slugify = (text: string) =>
  String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90) || "post";

const BlogSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, sparse: true, index: true },
    description: { type: String, default: "" }, // short excerpt
    content: { type: String, default: "" }, // markdown
    tags: { type: [String], default: [] },
    coverImage: { type: String, default: "" },
    coverGradient: {
      type: String,
      default: "from-cyan-900 via-blue-900 to-indigo-900",
    },
    coverPattern: {
      type: String,
      enum: ["grid", "dots", "lines", "none"],
      default: "grid",
    },
    accentColor: { type: String, default: "#00d4ff" },
    author: { type: String, default: "" },
    readTime: { type: String, default: "" },
    featured: { type: Boolean, default: false },
    published: { type: Boolean, default: true },
    publishedAt: { type: Date, default: Date.now },

    // counters (kept on the document so they are fast to read)
    viewCount: { type: Number, default: 0 },
    uniqueViewCount: { type: Number, default: 0 },
    likeCount: { type: Number, default: 0 },
    shareCount: { type: Number, default: 0 },
    commentCount: { type: Number, default: 0 },

    // legacy
    image: String,
    category: String,
  },
  { timestamps: true }
);

const estimateReadTime = (content: string) => {
  const words = String(content || "")
    .split(/\s+/)
    .filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min read`;
};

BlogSchema.pre("validate", async function (next) {
  if (!this.slug || this.isModified("slug")) {
    const base = slugify(this.slug || this.title);
    let candidate = base;
    let i = 2;
    while (
      await model("Blog").exists({ slug: candidate, _id: { $ne: this._id } })
    ) {
      candidate = `${base}-${i++}`;
    }
    this.slug = candidate;
  }
  if (!this.readTime) this.readTime = estimateReadTime(this.content);
  next();
});

BlogSchema.set(
  "toJSON",
  jsonOptions((ret) => {
    ret.slug = ret.slug || String(ret._id);
    ret.coverImage = ret.coverImage || ret.image || "";
    if (!ret.tags?.length && ret.category) ret.tags = [ret.category];
    if (!ret.content && ret.description) ret.content = ret.description;
    if (!ret.readTime) ret.readTime = estimateReadTime(ret.content);
    ret.publishedAt = ret.publishedAt || ret.createdAt;
    ret.published = ret.published !== false;
    // old schema stored arrays of ObjectIds here
    delete ret.likes;
    delete ret.comments;
    delete ret.views;
  })
);

export const Blog = model("Blog", BlogSchema);
