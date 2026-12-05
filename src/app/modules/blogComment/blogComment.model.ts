import { model, Schema } from "mongoose";
import { jsonOptions } from "../../utils/crud";

const blogCommentSchema = new Schema(
  {
    blog: { type: Schema.Types.ObjectId, ref: "Blog", required: true, index: true },
    name: { type: String, default: "Anonymous", trim: true, maxlength: 60 },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    visitorId: { type: String, default: "" },
    approved: { type: Boolean, default: true },
  },
  { timestamps: true }
);

blogCommentSchema.set(
  "toJSON",
  jsonOptions((ret) => {
    delete ret.visitorId;
  })
);

export const BlogComment = model("BlogComment", blogCommentSchema);

const blogLikeSchema = new Schema(
  {
    blog: { type: Schema.Types.ObjectId, ref: "Blog", required: true },
    visitorId: { type: String, required: true },
  },
  { timestamps: true }
);
blogLikeSchema.index({ blog: 1, visitorId: 1 }, { unique: true });

export const BlogLike = model("BlogLike", blogLikeSchema);
