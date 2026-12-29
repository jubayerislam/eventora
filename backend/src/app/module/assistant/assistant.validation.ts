import { z } from "zod";

/** POST /assistant/chat — the widget sends the message and the last 6 messages (FEATURE_SPEC B6). */
export const assistantChatSchema = z
    .object({
        message: z.string().trim().min(1, "Message is required").max(1000, "Message is too long"),
        history: z
            .array(
                z.object({
                    role: z.enum(["user", "assistant"]),
                    content: z.string().trim().min(1).max(2000),
                }),
            )
            .max(6, "Send at most 6 previous messages")
            .optional(),
    })
    .strict();

export type TAssistantChatInput = z.infer<typeof assistantChatSchema>;
