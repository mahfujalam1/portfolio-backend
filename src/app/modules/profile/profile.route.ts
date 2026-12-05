import { Router } from "express";
import httpStatus from "http-status";
import auth from "../../middleware/auth";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { cleanBody } from "../../utils/crud";
import { Profile } from "./profile.model";

const router = Router();

router.get(
  "/",
  catchAsync(async (req, res) => {
    const data = await Profile.findOne({ key: "main" });
    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: "Profile retrieved",
      data,
    });
  })
);

const save = catchAsync(async (req, res) => {
  const body = cleanBody(req.body);
  delete body.key;
  const data = await Profile.findOneAndUpdate(
    { key: "main" },
    { $set: body },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Profile saved",
    data,
  });
});

router.put("/", auth, save);
router.patch("/", auth, save);

export const ProfileRoutes = router;
