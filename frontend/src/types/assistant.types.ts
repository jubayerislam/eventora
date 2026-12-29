/** B6 customer assistant (POST /assistant/chat on the API). */
export interface IAssistantLink {
  label: string;
  /** Always a relative site path (the API filters everything else) */
  href: string;
}

export interface IAssistantReply {
  reply: string;
  lang: "bn" | "en";
  intents: string[];
  links: IAssistantLink[];
  suggestions: string[];
  tools: string[];
  provider: string;
}

export interface IAssistantHistoryItem {
  role: "user" | "assistant";
  content: string;
}
