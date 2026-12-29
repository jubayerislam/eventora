"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight, Bot, MessageCircle, Send, X } from "lucide-react";
import { askAssistantAction } from "@/components/services/assistant.actions";
import type { IAssistantLink } from "@/types/assistant.types";

type Message = {
  role: "user" | "assistant";
  content: string;
  error?: boolean;
  links?: IAssistantLink[];
};

const HISTORY_LIMIT = 6;

/** B6: starter questions (Bangla + English); replaced by the assistant's own suggestions after the first answer. */
const STARTERS = [
  "এই সপ্তাহান্তে কী ইভেন্ট আছে?",
  "What's on this weekend?",
  "বাতিল করলে টাকা ফেরত পাব?",
  "Is the sea safe today?",
  "আমার বুকিং কবে?",
];

/** Only relative site paths become links (the API already filters, this is a second guard). */
const isSafeHref = (href: string) => href.startsWith("/") && !href.startsWith("//");

export default function ChatBot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>(STARTERS);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, isOpen]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    requestAnimationFrame(() => toggleRef.current?.focus());
  };

  const sendMessage = async (preset?: string) => {
    const text = (preset ?? input).trim();
    if (!text || loading) return;

    const history = messages
      .filter((m) => !m.error)
      .slice(-HISTORY_LIMIT)
      .map(({ role, content }) => ({ role, content }));

    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");
    setLoading(true);

    try {
      const result = await askAssistantAction(text, history);

      if (!result.success || !result.data?.reply) {
        const message =
          !result.success && result.statusCode === 429
            ? "You're sending messages too quickly. Please wait a moment and try again."
            : "Sorry, the assistant is unavailable right now. Please try again later.";
        setMessages((prev) => [...prev, { role: "assistant", content: message, error: true }]);
        return;
      }

      const { reply, links, suggestions: next } = result.data;
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: reply, links: (links ?? []).filter((l) => isSafeHref(l.href)) },
      ]);
      if (next?.length) setSuggestions(next);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Connection error. Please check your internet and try again.", error: true },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-30">
      {!isOpen && (
        <button
          ref={toggleRef}
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open AI assistant chat"
          aria-expanded={false}
          aria-controls="eventora-chat"
          className="bg-primary hover:bg-primary-dark text-primary-foreground p-4 rounded-full shadow-2xl transition-all hover:scale-110 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <MessageCircle className="h-7 w-7" aria-hidden="true" />
        </button>
      )}

      {isOpen && (
        <section
          id="eventora-chat"
          aria-label="Eventora AI Assistant"
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
          className="w-[calc(100vw-2.5rem)] max-w-sm md:w-96 bg-white shadow-2xl rounded-2xl flex flex-col border border-slate-200 overflow-hidden animate-in slide-in-from-bottom-5 duration-300"
        >
          {/* Header */}
          <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5" aria-hidden="true" />
              <div>
                <h2 className="font-semibold text-sm leading-tight">AI Assistant</h2>
                <p className="text-[11px] text-white/80 leading-tight">Live events, slots & policies · বাংলা / English</p>
              </div>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Close chat"
              className="hover:bg-primary-dark p-1 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Message Area */}
          <div
            ref={scrollRef}
            role="log"
            aria-live="polite"
            aria-busy={loading}
            className="h-[350px] max-h-[60vh] overflow-y-auto p-4 space-y-4 bg-slate-50"
          >
            {messages.length === 0 && (
              <div className="text-center mt-10">
                <p className="text-slate-600 font-medium text-sm">Hello! 👋</p>
                <p className="text-slate-500 text-xs">Ask about events, open slots, refunds, sea safety or your bookings.</p>
                <p className="text-slate-500 text-xs">ইভেন্ট, ফাঁকা স্লট, রিফান্ড বা আপনার বুকিং নিয়ে জিজ্ঞেস করুন।</p>
              </div>
            )}

            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] p-3 rounded-2xl text-sm shadow-sm whitespace-pre-wrap break-words ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-tr-none"
                      : msg.error
                        ? "bg-red-50 text-red-700 border border-red-100 rounded-tl-none"
                        : "bg-white text-slate-800 border border-slate-100 rounded-tl-none"
                  }`}
                >
                  <span className="sr-only">{msg.role === "user" ? "You: " : "Assistant: "}</span>
                  {msg.content}
                  {msg.links && msg.links.length > 0 && (
                    <div className="mt-2 flex flex-col gap-1.5">
                      {msg.links.map((link) => (
                        <Link
                          key={link.href}
                          href={link.href}
                          className="inline-flex items-center justify-between gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <span className="truncate">{link.label.replace(/\s*→$/, "")}</span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-slate-200 text-slate-600 px-4 py-2 rounded-2xl rounded-tl-none text-xs flex gap-1">
                  <span className="sr-only">Assistant is typing</span>
                  <span className="animate-bounce" aria-hidden="true">.</span>
                  <span className="animate-bounce [animation-delay:0.2s]" aria-hidden="true">.</span>
                  <span className="animate-bounce [animation-delay:0.4s]" aria-hidden="true">.</span>
                </div>
              </div>
            )}
          </div>

          {/* Suggested questions */}
          {!loading && suggestions.length > 0 && (
            <div className="flex gap-2 overflow-x-auto border-t bg-white px-3 pt-2 pb-1" aria-label="Suggested questions">
              {suggestions.slice(0, 4).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => sendMessage(s)}
                  className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] text-slate-600 transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Input Area */}
          <form
            className="p-3 bg-white border-t flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
          >
            <label htmlFor="eventora-chat-input" className="sr-only">
              Message
            </label>
            <input
              id="eventora-chat-input"
              ref={inputRef}
              className="flex-1 p-2 bg-slate-100 rounded-xl outline-none text-sm focus-visible:ring-2 focus-visible:ring-primary transition-all"
              value={input}
              maxLength={1000}
              autoComplete="off"
              onChange={(e) => setInput(e.target.value)}
              placeholder="Write a message..."
            />
            <button
              type="submit"
              aria-label="Send message"
              disabled={loading || !input.trim()}
              className="bg-primary hover:bg-primary-dark disabled:bg-slate-300 text-primary-foreground p-2 rounded-xl transition-all flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <Send className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
