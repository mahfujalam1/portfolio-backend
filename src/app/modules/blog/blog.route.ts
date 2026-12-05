/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response, Router } from "express";
import httpStatus from "http-status";
import { Types } from "mongoose";
import auth, { isAdmin, optionalAuth } from "../../middleware/auth";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import rateLimit from "../../utils/rateLimit";
import { cleanBody } from "../../utils/crud";
import { Blog } from "./blog.model";
import { BlogComment, BlogLike } from "../blogComment/blogComment.model";
import { Event } from "../analytics/analytics.model";
import { cleanVisitorId, isBot, recordEvent } from "../analytics/analytics.service";
import parseBody from "../../utils/parseBody";

const router = Router();

const COUNTER_FIELDS = [
  "viewCount",
  "uniqueViewCount",
  "likeCount",
  "shareCount",
  "commentCount",
];

const editableBody = (body: any) => {
  const data = cleanBody(body);
  COUNTER_FIELDS.forEach((f) => delete data[f]);
  return data;
};

const findBlog = (idOrSlug: string, res: Response) => {
  const or: any[] = [{ slug: idOrSlug }];
  if (Types.ObjectId.isValid(idOrSlug)) or.push({ _id: idOrSlug });
  const filter: any = { $or: or };
  if (!isAdmin(res)) filter.published = { $ne: false };
  return Blog.findOne(filter);
};

const notFound = (res: Response) =>
  sendResponse(res, {
    statusCode: httpStatus.NOT_FOUND,
    success: false,
    message: "Blog not found",
    data: null,
  });

const ok = (res: Response, message: string, data: any, statusCode = 200) =>
  sendResponse(res, { statusCode, success: true, message, data });

// ---------- public reads ----------
router.get(
  "/",
  optionalAuth,
  catchAsync(async (req, res) => {
    const filter: any = isAdmin(res) ? {} : { published: { $ne: false } };
    const query = Blog.find(filter).sort({ featured: -1, publishedAt: -1, createdAt: -1 });
    if (!isAdmin(res) && req.query.content !== "true") query.select("-content");
    ok(res, "Blogs retrieved successfully", await query);
  })
);

router.get(
  "/:idOrSlug",
  optionalAuth,
  catchAsync(async (req, res) => {
    const blog = await findBlog(req.params.idOrSlug, res);
    if (!blog) return notFound(res);
    ok(res, "Blog retrieved successfully", blog);
  })
);

// ---------- admin writes ----------
const createBlog = catchAsync(async (req: Request, res: Response) => {
  const blog = await Blog.create(editableBody(req.body));
  ok(res, "Blog created successfully", blog, httpStatus.CREATED);
});
router.post("/", auth, createBlog);
router.post("/create-blog", auth, createBlog); // legacy path

router.patch(
  "/:id",
  auth,
  catchAsync(async (req, res) => {
    const blog = await Blog.findById(req.params.id);
    if (!blog) return notFound(res);
    blog.set(editableBody(req.body));
    await blog.save(); // runs slug / readTime hooks
    ok(res, "Blog updated successfully", blog);
  })
);

router.delete(
  "/:id",
  auth,
  catchAsync(async (req, res) => {
    const blog = await Blog.findByIdAndDelete(req.params.id);
    if (!blog) return notFound(res);
    await Promise.all([
      BlogComment.deleteMany({ blog: blog._id }),
      BlogLike.deleteMany({ blog: blog._id }),
    ]);
    ok(res, "Blog deleted successfully", blog);
  })
);

// ---------- public interactions ----------
const interactionLimit = rateLimit(60, 60_000, "blog-interaction");

router.post(
  "/:id/view",
  interactionLimit,
  catchAsync(async (req, res) => {
    const body = parseBody(req.body);
    const blog = await findBlog(req.params.id, res);
    if (!blog) return notFound(res);

    const visitorId = cleanVisitorId(body.visitorId);
    if (!isBot(req) && !body.skip) {
      let countView = true;
      let isUnique = !visitorId;
      if (visitorId) {
        const [everViewed, recentlyViewed] = await Promise.all([
          Event.exists({ type: "blog_view", blog: blog._id, visitorId }),
          Event.exists({
            type: "blog_view",
            blog: blog._id,
            visitorId,
            createdAt: { $gte: new Date(Date.now() - 30 * 60_000) },
          }),
        ]);
        isUnique = !everViewed;
        countView = !recentlyViewed; // ignore refresh spam within 30 min
      }
      if (countView) {
        await recordEvent(req, {
          type: "blog_view",
          visitorId,
          blog: blog._id,
          path: `/blog/${blog.slug}`,
          ref: body.ref,
          referrer: body.referrer,
        });
        await Blog.updateOne(
          { _id: blog._id },
          { $inc: { viewCount: 1, ...(isUnique ? { uniqueViewCount: 1 } : {}) } }
        );
      }
    }

    const fresh = await Blog.findById(blog._id).select(
      "viewCount uniqueViewCount likeCount shareCount commentCount"
    );
    const liked = visitorId
      ? Boolean(await BlogLike.exists({ blog: blog._id, visitorId }))
      : false;
    ok(res, "View recorded", {
      views: fresh?.viewCount || 0,
      uniqueViews: fresh?.uniqueViewCount || 0,
      likes: fresh?.likeCount || 0,
      shares: fresh?.shareCount || 0,
      comments: fresh?.commentCount || 0,
      liked,
    });
  })
);

router.post(
  "/:id/like",
  interactionLimit,
  catchAsync(async (req, res) => {
    const body = parseBody(req.body);
    const visitorId = cleanVisitorId(body.visitorId);
    if (!visitorId) {
      return res
        .status(httpStatus.BAD_REQUEST)
        .json({ success: false, message: "visitorId required" });
    }
    const blog = await findBlog(req.params.id, res);
    if (!blog) return notFound(res);

    const removed = await BlogLike.findOneAndDelete({ blog: blog._id, visitorId });
    let liked = false;
    if (removed) {
      await Blog.updateOne({ _id: blog._id, likeCount: { $gt: 0 } }, { $inc: { likeCount: -1 } });
    } else {
      try {
        await BlogLike.create({ blog: blog._id, visitorId });
        await Blog.updateOne({ _id: blog._id }, { $inc: { likeCount: 1 } });
        await recordEvent(req, { type: "blog_like", visitorId, blog: blog._id });
      } catch {
        // duplicate (double click) — already liked
      }
      liked = true;
    }
    const fresh = await Blog.findById(blog._id).select("likeCount");
    ok(res, liked ? "Liked" : "Unliked", { liked, likes: fresh?.likeCount || 0 });
  })
);

router.post(
  "/:id/share",
  interactionLimit,
  catchAsync(async (req, res) => {
    const body = parseBody(req.body);
    const blog = await findBlog(req.params.id, res);
    if (!blog) return notFound(res);
    await Blog.updateOne({ _id: blog._id }, { $inc: { shareCount: 1 } });
    await recordEvent(req, {
      type: "blog_share",
      visitorId: body.visitorId,
      blog: blog._id,
      label: String(body.channel || "copy"),
    });
    const fresh = await Blog.findById(blog._id).select("shareCount");
    ok(res, "Share recorded", { shares: fresh?.shareCount || 0 });
  })
);

router.get(
  "/:id/comments",
  catchAsync(async (req, res) => {
    const blog = await findBlog(req.params.id, res);
    if (!blog) return notFound(res);
    const comments = await BlogComment.find({ blog: blog._id, approved: true })
      .sort({ createdAt: -1 })
      .limit(200);
    ok(res, "Comments retrieved", comments);
  })
);

router.post(
  "/:id/comments",
  rateLimit(5, 10 * 60_000, "comment"),
  catchAsync(async (req, res) => {
    const body = parseBody(req.body);
    const text = String(body.text || "").trim();
    const name = String(body.name || "").trim().slice(0, 60) || "Anonymous";
    if (text.length < 2 || text.length > 2000) {
      return res.status(httpStatus.BAD_REQUEST).json({
        success: false,
        message: "Comment must be between 2 and 2000 characters",
      });
    }
    const blog = await findBlog(req.params.id, res);
    if (!blog) return notFound(res);

    const visitorId = cleanVisitorId(body.visitorId);
    const comment = await BlogComment.create({ blog: blog._id, name, text, visitorId });
    await Blog.updateOne({ _id: blog._id }, { $inc: { commentCount: 1 } });
    await recordEvent(req, { type: "blog_comment", visitorId, blog: blog._id });
    ok(res, "Comment posted", comment, httpStatus.CREATED);
  })
);

export const BlogRoutes = router;
