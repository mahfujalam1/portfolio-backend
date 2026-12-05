/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";

const errorMiddleware = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  let statusCode =
    Number(err.statusCode) >= 400 && Number(err.statusCode) < 600
      ? Number(err.statusCode)
      : 500;
  let message = err.message || "Internal Server Error";
  let errorMessages = [{ path: "", message }];

  if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Invalid JSON body";
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Validation Error";
    errorMessages = Object.values(err.errors).map((el: any) => ({
      path: el.path,
      message: el.message,
    }));
    message = errorMessages.map((e) => e.message).join(", ") || message;
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = "Invalid ID format";
    errorMessages = [{ path: err.path, message }];
  } else if (err.code === 11000) {
    statusCode = 400;
    const field = Object.keys(err.keyValue || {})[0] || "";
    message = field ? `${field} already exists` : "Duplicate entry";
    errorMessages = [{ path: field, message }];
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = "Validation Error";
    errorMessages = err.errors.map((error: any) => ({
      path: error.path.join("."),
      message: error.message,
    }));
  }

  if (statusCode >= 500) {
    // eslint-disable-next-line no-console
    console.error(err);
  }

  res.status(statusCode).json({
    success: false,
    statusCode,
    message,
    errorMessages,
    ...(process.env.NODE_ENV === "development" ? { stack: err.stack } : {}),
  });
};

export default errorMiddleware;
