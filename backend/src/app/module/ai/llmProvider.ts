/**
 * AI architecture (FEATURE_SPEC §3): the agents talk to an LLM only through this interface, so the provider
 * (Groq / Claude / OpenAI) can be swapped. No provider is configured yet: every agent then uses its
 * rule/template fallback and the site works exactly the same ("AI off → rule-based fallback").
 *
 * To plug one in later: implement LLMProvider and call registerLlmProvider() at start-up (e.g. based on
 * AI_PROVIDER in .env). Output must be validated with zod by the caller; numbers always come from the database.
 */
export interface ILlmRequest {
    system: string;
    prompt: string;
    maxTokens?: number;
    /** Ask for a JSON object as the answer */
    json?: boolean;
}

export interface ILlmResponse {
    text: string;
    tokensIn?: number;
    tokensOut?: number;
    costUsd?: number;
}

export interface LLMProvider {
    readonly name: string;
    readonly model: string;
    complete(request: ILlmRequest): Promise<ILlmResponse>;
}

let provider: LLMProvider | null = null;

export const registerLlmProvider = (next: LLMProvider | null) => {
    provider = next;
};

/** The configured provider, or null (template fallback). */
export const getLlmProvider = (): LLMProvider | null => provider;
