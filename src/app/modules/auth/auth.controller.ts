import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { AuthServices } from "./auth.service";

const login = catchAsync(async (req, res) => {
  const { email, password } = req.body || {};
  const data = await AuthServices.login(email, password);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Login successful",
    token: data.token,
    data,
  });
});

const me = catchAsync(async (req, res) => {
  const data = await AuthServices.me(res.locals.user.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Current user",
    data,
  });
});

const changePassword = catchAsync(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  await AuthServices.changePassword(
    res.locals.user.id,
    currentPassword,
    newPassword
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Password changed successfully",
    data: null,
  });
});

const updateAccount = catchAsync(async (req, res) => {
  const data = await AuthServices.updateAccount(res.locals.user.id, req.body || {});
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Account updated",
    data,
  });
});

export const AuthControllers = { login, me, changePassword, updateAccount };
