import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { assistantService } from "./assistant.service.js";
import type { TAssistantChatInput } from "./assistant.validation.js";

const chat = catchAsync(async (req, res) => {
    const result = await assistantService.chat(req.body as TAssistantChatInput, req.user?.id ?? null);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Assistant reply", data: result });
});

export const assistantController = { chat };
