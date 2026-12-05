import { Router } from "express";
import { crudRouter } from "../utils/crud";
import { AuthRoutes } from "../modules/auth/auth.route";
import { BlogRoutes } from "../modules/blog/blog.route";
import { BlogCommentRoutes } from "../modules/blogComment/blogComment.route";
import { ProfileRoutes } from "../modules/profile/profile.route";
import { MessageRoutes } from "../modules/message/message.route";
import { AnalyticsRoutes } from "../modules/analytics/analytics.route";
import { SiteRoutes } from "../modules/site/site.route";
import { AdminRoutes } from "../modules/admin/admin.route";
import { Project } from "../modules/project/project.model";
import Experience from "../modules/experience/experience.model";
import Education from "../modules/education/education.model";
import { Skill } from "../modules/skill/skill.model";
import { Extracurricular } from "../modules/extracurricular/extracurricular.model";

const router = Router();

const moduleRoutes = [
  { path: "/auth", route: AuthRoutes },
  { path: "/site", route: SiteRoutes },
  { path: "/profile", route: ProfileRoutes },
  { path: "/blog", route: BlogRoutes },
  { path: "/comments", route: BlogCommentRoutes },
  { path: "/project", route: crudRouter(Project, "Project") },
  { path: "/experience", route: crudRouter(Experience, "Experience") },
  { path: "/education", route: crudRouter(Education, "Education") },
  { path: "/skills", route: crudRouter(Skill, "Skill", { row: 1, order: 1, createdAt: 1 }) },
  { path: "/extracurricular", route: crudRouter(Extracurricular, "Activity") },
  { path: "/messages", route: MessageRoutes },
  { path: "/analytics", route: AnalyticsRoutes },
  { path: "/admin", route: AdminRoutes },
];

moduleRoutes.forEach((route) => router.use(route.path, route.route));

export default router;
