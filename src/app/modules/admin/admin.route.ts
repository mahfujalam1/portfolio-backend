/* eslint-disable @typescript-eslint/no-explicit-any */
import { Router } from "express";
import httpStatus from "http-status";
import { Model } from "mongoose";
import auth from "../../middleware/auth";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import seedData from "./seed.data";
import { Profile } from "../profile/profile.model";
import { Skill } from "../skill/skill.model";
import Experience from "../experience/experience.model";
import Education from "../education/education.model";
import { Project } from "../project/project.model";
import { Extracurricular } from "../extracurricular/extracurricular.model";
import { Blog } from "../blog/blog.model";

const router = Router();

const collections: Record<string, { model: Model<any>; data: any[] }> = {
  skills: { model: Skill, data: seedData.skills },
  experience: { model: Experience, data: seedData.experience },
  education: { model: Education, data: seedData.education },
  projects: { model: Project, data: seedData.projects },
  extracurricular: { model: Extracurricular, data: seedData.extracurricular },
};

/**
 * Imports the default website content.
 * body: { overwrite?: boolean, sections?: string[] }
 *  - overwrite=false (default): only fills sections that are empty
 *  - overwrite=true: replaces the chosen sections with the defaults
 */
router.post(
  "/seed",
  auth,
  catchAsync(async (req, res) => {
    const overwrite = Boolean(req.body?.overwrite);
    const all = ["profile", "blogs", ...Object.keys(collections)];
    const sections: string[] = Array.isArray(req.body?.sections)
      ? req.body.sections.filter((s: string) => all.includes(s))
      : all;
    const result: Record<string, string> = {};

    if (sections.includes("profile")) {
      const exists = await Profile.exists({ key: "main" });
      if (!exists || overwrite) {
        await Profile.findOneAndUpdate(
          { key: "main" },
          { $set: { ...seedData.profile, key: "main" } },
          { upsert: true }
        );
        result.profile = "imported";
      } else result.profile = "skipped (already has data)";
    }

    for (const [name, { model, data }] of Object.entries(collections)) {
      if (!sections.includes(name)) continue;
      const count = await model.countDocuments();
      if (count === 0 || overwrite) {
        if (overwrite) await model.deleteMany({});
        await model.insertMany(data);
        result[name] = `imported ${data.length}`;
      } else result[name] = `skipped (${count} existing)`;
    }

    if (sections.includes("blogs")) {
      let added = 0;
      for (const b of seedData.blogs) {
        const exists = await Blog.exists({ slug: b.slug });
        if (!exists) {
          await Blog.create(b);
          added++;
        }
      }
      result.blogs = `imported ${added} (existing blogs are never deleted)`;
    }

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: "Default content import finished",
      data: result,
    });
  })
);

export const AdminRoutes = router;
