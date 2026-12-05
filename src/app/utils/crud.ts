/* eslint-disable @typescript-eslint/no-explicit-any */
import { Router } from "express";
import { Model, SortOrder } from "mongoose";
import httpStatus from "http-status";
import auth from "../middleware/auth";
import catchAsync from "./catchAsync";
import sendResponse from "./sendResponse";

const PROTECTED_FIELDS = ["_id", "id", "createdAt", "updatedAt", "__v"];

export const cleanBody = (body: Record<string, any> = {}) => {
  const copy = { ...body };
  PROTECTED_FIELDS.forEach((f) => delete copy[f]);
  return copy;
};

/**
 * Generic REST router: public reads, admin-only writes.
 *   GET    /           list (sorted)
 *   GET    /:id        single
 *   POST   /           create         (admin)
 *   PATCH  /reorder    { ids: [] }    (admin)
 *   PATCH  /:id        update         (admin)
 *   DELETE /:id        delete         (admin)
 */
export const crudRouter = (
  model: Model<any>,
  label: string,
  sort: Record<string, SortOrder> = { order: 1, createdAt: 1 }
) => {
  const router = Router();

  router.get(
    "/",
    catchAsync(async (req, res) => {
      const data = await model.find().sort(sort);
      sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: `${label} retrieved successfully`,
        data,
      });
    })
  );

  router.get(
    "/:id",
    catchAsync(async (req, res) => {
      const data = await model.findById(req.params.id);
      if (!data) {
        return sendResponse(res, {
          statusCode: httpStatus.NOT_FOUND,
          success: false,
          message: `${label} not found`,
          data: null,
        });
      }
      sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: `${label} retrieved successfully`,
        data,
      });
    })
  );

  router.post(
    "/",
    auth,
    catchAsync(async (req, res) => {
      const body = cleanBody(req.body);
      if (body.order === undefined) {
        body.order = await model.countDocuments();
      }
      const data = await model.create(body);
      sendResponse(res, {
        statusCode: httpStatus.CREATED,
        success: true,
        message: `${label} created successfully`,
        data,
      });
    })
  );

  router.patch(
    "/reorder",
    auth,
    catchAsync(async (req, res) => {
      const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
      await Promise.all(
        ids.map((id, index) => model.findByIdAndUpdate(id, { order: index }))
      );
      sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: `${label} reordered`,
        data: null,
      });
    })
  );

  router.patch(
    "/:id",
    auth,
    catchAsync(async (req, res) => {
      const data = await model.findByIdAndUpdate(
        req.params.id,
        cleanBody(req.body),
        { new: true, runValidators: true }
      );
      if (!data) {
        return sendResponse(res, {
          statusCode: httpStatus.NOT_FOUND,
          success: false,
          message: `${label} not found`,
          data: null,
        });
      }
      sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: `${label} updated successfully`,
        data,
      });
    })
  );

  router.delete(
    "/:id",
    auth,
    catchAsync(async (req, res) => {
      const data = await model.findByIdAndDelete(req.params.id);
      if (!data) {
        return sendResponse(res, {
          statusCode: httpStatus.NOT_FOUND,
          success: false,
          message: `${label} not found`,
          data: null,
        });
      }
      sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: `${label} deleted successfully`,
        data,
      });
    })
  );

  return router;
};

/** Shared toJSON settings: expose `id`, hide `__v`. */
export const jsonOptions = (
  transform?: (ret: Record<string, any>) => void
) => ({
  virtuals: true,
  versionKey: false,
  transform: (_doc: unknown, ret: Record<string, any>) => {
    ret.id = String(ret._id);
    if (transform) transform(ret);
    return ret;
  },
});
