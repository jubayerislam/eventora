"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, MessageSquare, Plus, Send, Star, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createReviewAction } from "@/components/services/review.actions";
import { Roles } from "@/constants/role.type";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { getFirstError } from "@/lib/getFirstError";
import { cn } from "@/lib/utils";
import type { ICreateReview } from "@/types/review.types";

const COMMENT_MIN = 10;
const COMMENT_MAX = 1000;

const reviewSchema = z.object({
  rating: z.number().int().min(1, "Please select at least 1 star").max(5),
  comment: z
    .string()
    .trim()
    .min(COMMENT_MIN, `Comment must be at least ${COMMENT_MIN} characters long`)
    .max(COMMENT_MAX, `Comment must be at most ${COMMENT_MAX} characters long`),
});

const RATING_LABELS = ["Terrible", "Poor", "Okay", "Good", "Excellent"];

interface ICreateReviewProps {
  eventId?: string;
  title?: string;
}

const CreateReview: React.FC<ICreateReviewProps> = ({ eventId, title }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [hoverRating, setHoverRating] = useState(0);
  const { user } = useCurrentUser();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (payload: ICreateReview) => createReviewAction(payload),
  });

  const form = useForm({
    defaultValues: { rating: 0, comment: "" },
    onSubmit: async ({ value }) => {
      if (!eventId) {
        toast.error("Event information is missing.");
        return;
      }

      const response = await mutation.mutateAsync({
        event_id: eventId,
        rating: value.rating,
        comment: value.comment.trim(),
      });

      if (!response.success) {
        toast.error(response.message || "Failed to post review.");
        return;
      }

      toast.success("Thanks! Your review was submitted and will appear once approved.");
      form.reset();
      setIsExpanded(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["event", eventId] }),
        queryClient.invalidateQueries({ queryKey: ["admin-reviews"] }),
      ]);
    },
  });

  // Only customers can review.
  if (!user || user.role !== Roles.customer) return null;

  const formId = `review-${eventId ?? "event"}`;

  return (
    <div className="mx-auto my-6 w-full px-1">
      {!isExpanded ? (
        <Button
          onClick={() => setIsExpanded(true)}
          aria-expanded={false}
          aria-controls={formId}
          className="group flex h-10 w-full items-center gap-3 rounded-2xl bg-primary px-4 text-white shadow-lg shadow-slate-200 transition-all hover:bg-primary/90 md:w-auto"
        >
          <Plus size={18} aria-hidden="true" className="transition-transform duration-300 group-hover:rotate-90" />
          <span className="font-bold tracking-tight">Write a Review</span>
        </Button>
      ) : (
        <div
          id={formId}
          className="rounded-[2rem] border border-slate-100 bg-white p-6 shadow-xl shadow-slate-100 animate-in fade-in zoom-in-95 duration-300 motion-reduce:animate-none md:p-8"
        >
          <div className="mb-6 flex items-center justify-between">
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900">Review this event</h3>
              <p className="max-w-[200px] truncate text-xs font-medium text-slate-500 md:max-w-md">{title}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsExpanded(false)}
              aria-label="Close review form"
              className="rounded-full text-slate-500 hover:bg-slate-50"
            >
              <X size={20} aria-hidden="true" />
            </Button>
          </div>

          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              form.handleSubmit();
            }}
            className="space-y-6"
          >
            <form.Field name="rating" validators={{ onChange: reviewSchema.shape.rating }}>
              {(field) => {
                const shown = hoverRating || field.state.value;
                return (
                  <fieldset className="space-y-3 text-center md:text-left">
                    <legend className="px-1 text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
                      Your rating
                    </legend>
                    <div
                      className="flex items-center justify-center gap-2 md:justify-start"
                      onMouseLeave={() => setHoverRating(0)}
                    >
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => field.handleChange(star)}
                          onMouseEnter={() => setHoverRating(star)}
                          aria-label={`${star} star${star > 1 ? "s" : ""} – ${RATING_LABELS[star - 1]}`}
                          aria-pressed={field.state.value === star}
                          className="rounded-md transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-90"
                        >
                          <Star
                            size={32}
                            aria-hidden="true"
                            className={cn(
                              "transition-colors duration-200",
                              shown >= star ? "fill-amber-400 text-amber-400" : "fill-slate-50 text-slate-300",
                            )}
                          />
                        </button>
                      ))}
                      <span className="ml-2 min-w-[5rem] text-sm font-medium text-slate-600" aria-live="polite">
                        {shown ? RATING_LABELS[shown - 1] : ""}
                      </span>
                    </div>
                    {field.state.meta.errors.length > 0 && (
                      <p role="alert" className="px-1 text-xs font-medium text-rose-600">
                        {getFirstError(field.state.meta.errors[0])}
                      </p>
                    )}
                  </fieldset>
                );
              }}
            </form.Field>

            <form.Field name="comment" validators={{ onChange: reviewSchema.shape.comment }}>
              {(field) => {
                const error = field.state.meta.errors.length > 0 ? getFirstError(field.state.meta.errors[0]) : "";
                return (
                  <div className="space-y-3">
                    <Label
                      htmlFor={`${formId}-comment`}
                      className="flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-[0.2em] text-slate-500"
                    >
                      <MessageSquare size={12} aria-hidden="true" /> Your experience
                    </Label>
                    <Textarea
                      id={`${formId}-comment`}
                      name={field.name}
                      placeholder="Tell others what you thought about the experience..."
                      value={field.state.value}
                      maxLength={COMMENT_MAX}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={`${formId}-comment-meta`}
                      className={cn(
                        "min-h-[120px] resize-none rounded-2xl border-slate-200 bg-slate-50/50 p-4 text-sm focus-visible:ring-primary",
                        error && "border-rose-500",
                      )}
                    />
                    <div id={`${formId}-comment-meta`} className="flex items-center justify-between px-1">
                      {error ? (
                        <p role="alert" className="text-xs font-medium text-rose-600">
                          {error}
                        </p>
                      ) : (
                        <span />
                      )}
                      <span className="text-xs font-medium text-slate-500">
                        {field.state.value.length}/{COMMENT_MAX}
                      </span>
                    </div>
                  </div>
                );
              }}
            </form.Field>

            <div className="flex flex-col gap-3 pt-2 md:flex-row">
              <form.Subscribe selector={(state) => state.canSubmit}>
                {(canSubmit) => (
                  <Button
                    type="submit"
                    disabled={mutation.isPending || !canSubmit}
                    className="h-12 flex-1 gap-2 rounded-2xl bg-primary font-bold text-white shadow-lg shadow-slate-100 transition-all hover:bg-primary/90"
                  >
                    {mutation.isPending ? (
                      <Loader2 className="h-5 w-5 animate-spin" aria-label="Submitting" />
                    ) : (
                      <>
                        <Send size={18} aria-hidden="true" /> Publish review
                      </>
                    )}
                  </Button>
                )}
              </form.Subscribe>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsExpanded(false)}
                className="h-12 rounded-2xl border-slate-200 px-8 font-bold text-slate-600"
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default CreateReview;
