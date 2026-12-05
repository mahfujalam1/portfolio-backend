import { Router } from "express";
import auth from "../../middleware/auth";
import rateLimit from "../../utils/rateLimit";
import { AuthControllers } from "./auth.controller";

const router = Router();

router.post("/login", rateLimit(10, 15 * 60_000, "login"), AuthControllers.login);
router.get("/me", auth, AuthControllers.me);
router.patch("/change-password", auth, AuthControllers.changePassword);
router.patch("/account", auth, AuthControllers.updateAccount);

export const AuthRoutes = router;
