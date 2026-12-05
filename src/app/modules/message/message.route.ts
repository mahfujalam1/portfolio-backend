import { Router } from "express";
import httpStatus from "http-status";
import auth from "../../middleware/auth";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import rateLimit from "../../utils/rateLimit";
import { Message } from "./message.model";
import { recordEvent } from "../analytics/analytics.service";
import parseBody from "../../utils/parseBody";

const router = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Public: contact form
router.post(
  "/",
  rateLimit(5, 10 * 60_000, "contact"),
  catchAsync(async (req, res) => {
    const body = parseBody(req.body);
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim();
    const subject = String(body.subject || "").trim();
    const message = String(body.message || "").trim();

    if (!name || !EMAIL_RE.test(email) || message.length < 2) {
      return res.status(httpStatus.BAD_REQUEST).json({
        success: false,
        message: "Please provide your name, a valid email and a message.",
      });
    }
    const data = await Message.create({ name, email, subject, message });
    await recordEvent(req, { type: "contact", visitorId: body.visitorId });
    sendResponse(res, {
      statusCode: httpStatus.CREATED,
      success: true,
      message: "Message sent successfully",
      data: { id: data.id },
    });
  })
);

router.get(
  "/",
  auth,
  catchAsync(async (req, res) => {
    const data = await Message.find().sort({ createdAt: -1 }).limit(500);
    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: "Messages retrieved",
      data,
    });
  })
);

router.patch(
  "/:id",
  auth,
  catchAsync(async (req, res) => {
    const data = await Message.findByIdAndUpdate(
      req.params.id,
      { read: Boolean(req.body.read) },
      { new: true }
    );
    sendResponse(res, {
      statusCode: data ? httpStatus.OK : httpStatus.NOT_FOUND,
      success: Boolean(data),
      message: data ? "Message updated" : "Message not found",
      data,
    });
  })
);

router.delete(
  "/:id",
  auth,
  catchAsync(async (req, res) => {
    const data = await Message.findByIdAndDelete(req.params.id);
    sendResponse(res, {
      statusCode: data ? httpStatus.OK : httpStatus.NOT_FOUND,
      success: Boolean(data),
      message: data ? "Message deleted" : "Message not found",
      data,
    });
  })
);

export const MessageRoutes = router;
