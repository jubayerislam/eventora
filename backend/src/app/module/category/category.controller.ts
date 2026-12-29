import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { categoryService } from "./category.service.js";

const listPublic = catchAsync(async (_req: Request, res: Response) => {
    const result = await categoryService.listPublic();
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Categories retrieved successfully", data: result });
});

const listAll = catchAsync(async (_req: Request, res: Response) => {
    const result = await categoryService.listAll();
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Categories retrieved successfully", data: result });
});

const popularTags = catchAsync(async (_req: Request, res: Response) => {
    const result = await categoryService.popularTags();
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Tags retrieved successfully", data: result });
});

const create = catchAsync(async (req: Request, res: Response) => {
    const result = await categoryService.create(req.body);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Category created successfully", data: result });
});

const update = catchAsync(async (req: Request, res: Response) => {
    const result = await categoryService.update(req.params.id as string, req.body);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Category updated successfully", data: result });
});

const remove = catchAsync(async (req: Request, res: Response) => {
    await categoryService.remove(req.params.id as string);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Category deleted successfully", data: null });
});

export const categoryController = { listPublic, listAll, popularTags, create, update, remove };
