import { Router } from "express";
import httpStatus from "http-status";
import { Types } from "mongoose";
import auth from "../../middleware/auth";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { BlogComment } from "./blogComment.model";
import { Blog } from "../blog/blog.model";

const router = Router();

const syncCount = async (blogId: Types.ObjectId | string) => {
  const commentCount = await BlogComment.countDocuments({
    blog: blogId,
    approved: true,
  });
  await Blog.updateOne({ _id: blogId }, { commentCount });
};

// Admin: all comments (optionally ?blog=<id>)
router.get(
  "/",
  auth,
  catchAsync(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.query.blog && Types.ObjectId.isValid(String(req.query.blog))) {
      filter.blog = req.query.blog;
    }
    const data = await BlogComment.find(filter)
      .sort({ createdAt: -1 })
      .limit(500)
      .populate("blog", "title slug");
    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: "Comments retrieved",
      data,
    });
  })
);

router.patch(
  "/:id",
  auth,
  catchAsync(async (req, res) => {
    const update: Record<string, unknown> = {};
    if (typeof req.body.approved === "boolean") update.approved = req.body.approved;
    if (typeof req.body.text === "string") update.text = req.body.text;
    if (typeof req.body.name === "string") update.name = req.body.name;
    const data = await BlogComment.findByIdAndUpdate(req.params.id, update, {
      new: true,
      runValidators: true,
    });
    if (data) await syncCount(data.blog);
    sendResponse(res, {
      statusCode: data ? httpStatus.OK : httpStatus.NOT_FOUND,
      success: Boolean(data),
      message: data ? "Comment updated" : "Comment not found",
      data,
    });
  })
);

router.delete(
  "/:id",
  auth,
  catchAsync(async (req, res) => {
    const data = await BlogComment.findByIdAndDelete(req.params.id);
    if (data) await syncCount(data.blog);
    sendResponse(res, {
      statusCode: data ? httpStatus.OK : httpStatus.NOT_FOUND,
      success: Boolean(data),
      message: data ? "Comment deleted" : "Comment not found",
      data,
    });
  })
);

export const BlogCommentRoutes = router;
