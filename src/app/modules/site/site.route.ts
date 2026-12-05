import { Router } from "express";
import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { Profile } from "../profile/profile.model";
import { Skill } from "../skill/skill.model";
import Experience from "../experience/experience.model";
import Education from "../education/education.model";
import { Project } from "../project/project.model";
import { Extracurricular } from "../extracurricular/extracurricular.model";
import { Blog } from "../blog/blog.model";

const router = Router();

const visible = { visible: { $ne: false } };
const byOrder = { order: 1 as const, createdAt: 1 as const };

/** Everything the public website needs, in one request. */
router.get(
  "/",
  catchAsync(async (req, res) => {
    const [profile, skills, experience, education, projects, extracurricular, blogs] =
      await Promise.all([
        Profile.findOne({ key: "main" }),
        Skill.find(visible).sort(byOrder),
        Experience.find(visible).sort(byOrder),
        Education.find(visible).sort(byOrder),
        Project.find(visible).sort(byOrder),
        Extracurricular.find(visible).sort(byOrder),
        Blog.find({ published: { $ne: false } })
          .sort({ featured: -1, publishedAt: -1, createdAt: -1 })
          .select("-content"),
      ]);

    res.set("Cache-Control", "public, s-maxage=30, stale-while-revalidate=300");
    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: "Site data",
      data: { profile, skills, experience, education, projects, extracurricular, blogs },
    });
  })
);

export const SiteRoutes = router;
