"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "@tanstack/react-form";
import { toast } from "sonner";
import { 
  X, 
  MapPin, 
  Users, 
  Wallet, 
  Type, 
  AlignLeft, 
  ArrowLeft,
  Loader2,
  Save,
  Trash2,
  RefreshCcw,
  CheckCircle2,
  AlertCircle
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateEventAction } from "@/components/services/event.actions";
import { MAX_IMAGE_COUNT } from "@/lib/fileValidation";
import EventImagePicker from "./EventImagePicker";
import {
  updateEventValidationSchema,
  type UpdateEventFormData,
} from "@/zod/event.validation";
import { IEvent } from "@/types/event.types";
import CancellationPolicySelect, { type PolicyChoice } from "./CancellationPolicySelect";
import EventCategoryTagsFields, { parseTagsInput } from "./EventCategoryTagsFields";
import EventLocationPicker, { type LatLng } from "./EventLocationPicker";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

type OwnerEventUpdateProps = {
  event: IEvent;
};

const getFieldMessage = (message: unknown) => {
  if (!message) return "";
  if (typeof message === "string") return message;
  if (message instanceof Error) return message.message;

  if (typeof message === "object") {
    const maybeMessage = (message as { message?: unknown }).message;
    if (typeof maybeMessage === "string") return maybeMessage;
  }

  return "Invalid input";
};

export function OwnerEventUpdate({ event }: OwnerEventUpdateProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [imagesToDelete, setImagesToDelete] = useState<string[]>([]);
  const [policy, setPolicy] = useState<PolicyChoice>(event.cancellation_policy ?? "");
  const [categoryId, setCategoryId] = useState(event.category_id ?? "");
  const [tagsText, setTagsText] = useState((event.tags ?? []).join(", "));
  const initialPin: LatLng | null =
    event.latitude != null && event.longitude != null ? { lat: event.latitude, lng: event.longitude } : null;
  const [pin, setPin] = useState<LatLng | null>(initialPin);
  const queryClient = useQueryClient();

  const form = useForm({
    defaultValues: {
      title: event.title ?? "",
      description: event.description ?? "",
      location: event.location ?? "",
      capacity: (event.capacity ?? undefined) as number | undefined,
      per_person_price: (event.per_person_price ?? undefined) as number | undefined,
    },
    onSubmit: async ({ value }) => {
      const parsed = updateEventValidationSchema.safeParse(value as UpdateEventFormData);

      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message || "Please fix the form errors.");
        return;
      }

      try {
        setIsLoading(true);
        const formData = new FormData();

        if (parsed.data.title?.trim()) formData.append("title", parsed.data.title.trim());
        if (parsed.data.description?.trim()) formData.append("description", parsed.data.description.trim());
        if (parsed.data.location?.trim()) formData.append("location", parsed.data.location.trim());
        if (parsed.data.capacity !== undefined) formData.append("capacity", String(parsed.data.capacity));
        if (parsed.data.per_person_price !== undefined) formData.append("per_person_price", String(parsed.data.per_person_price));
        // "" clears the override (the server maps "" to the platform default)
        if (policy !== (event.cancellation_policy ?? "")) formData.append("cancellation_policy", policy);
        // A4: "" clears the category; tags are always sent (an empty value clears them)
        if (categoryId !== (event.category_id ?? "")) formData.append("category_id", categoryId);
        const tags = parseTagsInput(tagsText);
        if (tags.join(",") !== (event.tags ?? []).join(",")) formData.append("tags", tags.join(","));
        // C10: "" + "" removes the pin
        if (pin?.lat !== initialPin?.lat || pin?.lng !== initialPin?.lng) {
          formData.append("latitude", pin ? String(pin.lat) : "");
          formData.append("longitude", pin ? String(pin.lng) : "");
        }

        // Consistently handle single vs multiple deletions for backend parsers
        if (imagesToDelete.length === 1) {
          formData.append("imagesToDelete", imagesToDelete[0]);
          formData.append("imagesToDelete", imagesToDelete[0]);
        } else {
          imagesToDelete.forEach((imageUrl) => formData.append("imagesToDelete", imageUrl));
        }

        selectedFiles.forEach((file) => formData.append("images", file));

        const response = await updateEventAction(event.id, formData);

        if (!response.success) {
          toast.error(response.message || "Failed to update event");
          return;
        }

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["events"] }),
          queryClient.invalidateQueries({ queryKey: ["event", event.id] }),
          queryClient.invalidateQueries({ queryKey: ["owner-events"] }),
          queryClient.invalidateQueries({ queryKey: ["owner-event", event.id] }),
        ]);
        toast.success("Event updated successfully!");
        router.push("/owner-dashboard/event");
        router.refresh();
      } catch {
        toast.error("Failed to update event. Please try again.");
      } finally {
        setIsLoading(false);
      }
    },
  });

  const keptExistingCount = (event.images?.length ?? 0) - imagesToDelete.length;

  const toggleImageDelete = (imageUrl: string) => {
    setImagesToDelete((prev) =>
      prev.includes(imageUrl) ? prev.filter((url) => url !== imageUrl) : [...prev, imageUrl]
    );
  };

  return (
    <div className="w-full  mx-auto py-8 px-4 md:px-6">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary font-medium text-xs uppercase tracking-widest mb-1">
            <RefreshCcw size={14} aria-hidden="true" />
            Edit Listing
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Update Event</h1>
          <p className="text-slate-500 text-sm">Managing: <span className="font-medium text-slate-700">{event.title}</span></p>
        </div>
        <Button 
          variant="outline" 
          onClick={() => router.back()} 
          className="rounded-xl h-10 border-slate-200 text-slate-600 hover:bg-slate-50 shadow-sm"
        >
          <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" /> Back
        </Button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
        className="space-y-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Main Content Area */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* General Info Card */}
            <div className="bg-white rounded-[2rem] border border-slate-100 p-6 md:p-8 shadow-sm space-y-6">
              <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-2">Content Details</h3>
              
              <form.Field
                name="title"
                validators={{
                  onChange: ({ value }) => {
                    const result = updateEventValidationSchema.shape.title.safeParse(value);
                    return result.success ? undefined : result.error.issues[0]?.message;
                  },
                }}
              >
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor="title" className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                      <Type size={14} className="text-slate-400" aria-hidden="true" /> Title
                    </Label>
                    <Input
                      id="title"
                      name={field.name}
                      className={cn("h-12 bg-slate-50/50 border-slate-200 rounded-xl", field.state.meta.errors.length > 0 && "border-rose-500")}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      disabled={isLoading}
                    />
                    {field.state.meta.errors.length > 0 && (
                      <p className="text-xs font-medium text-rose-500">{getFieldMessage(field.state.meta.errors[0])}</p>
                    )}
                  </div>
                )}
              </form.Field>

              <form.Field
                name="description"
                validators={{
                  onChange: ({ value }) => {
                    const result = updateEventValidationSchema.shape.description.safeParse(value);
                    return result.success ? undefined : result.error.issues[0]?.message;
                  },
                }}
              >
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor="description" className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                      <AlignLeft size={14} className="text-slate-400" aria-hidden="true" /> Description
                    </Label>
                    <Textarea
                      id="description"
                      name={field.name}
                      className={cn("min-h-[160px] bg-slate-50/50 border-slate-200 rounded-2xl resize-none p-4", field.state.meta.errors.length > 0 && "border-rose-500")}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      disabled={isLoading}
                    />
                    {field.state.meta.errors.length > 0 && (
                      <p className="text-xs font-medium text-rose-500">{getFieldMessage(field.state.meta.errors[0])}</p>
                    )}
                  </div>
                )}
              </form.Field>
            </div>

            {/* Media Management Card */}
            <div className="bg-white rounded-[2rem] border border-slate-100 p-6 md:p-8 shadow-sm space-y-6">
              <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider">Image Gallery</h3>
              
              {/* Existing Images */}
              {event.images && event.images.length > 0 && (
                <div className="space-y-4">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-tight">Current photos (select to remove)</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {event.images.map((image, index) => {
                      const isMarked = imagesToDelete.includes(image);
                      return (
                        <button
                          type="button"
                          key={image}
                          onClick={() => toggleImageDelete(image)}
                          aria-pressed={isMarked}
                          aria-label={isMarked ? `Keep photo ${index + 1}` : `Remove photo ${index + 1}`}
                          disabled={isLoading}
                          className={cn(
                            "group relative aspect-square rounded-2xl overflow-hidden border-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            isMarked ? "border-rose-500" : "border-slate-100 hover:border-primary/50"
                          )}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary URL */}
                          <img src={image} alt="" loading="lazy" className={cn("w-full h-full object-cover", isMarked && "opacity-50")} />
                          <span
                            aria-hidden="true"
                            className={cn(
                              "absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full shadow-md",
                              isMarked ? "bg-rose-600 text-white" : "bg-white/90 text-slate-900"
                            )}
                          >
                            {isMarked ? <Trash2 size={14} /> : <X size={14} />}
                          </span>
                          {isMarked && (
                            <span className="absolute inset-x-0 bottom-0 bg-rose-600 py-1 text-[11px] font-semibold text-white">
                              Will be removed
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Upload New */}
              <div className="space-y-4">
                <p className="text-xs font-bold text-slate-500 uppercase tracking-tight">Add new photos</p>
                <EventImagePicker
                  files={selectedFiles}
                  onChange={setSelectedFiles}
                  existingCount={keptExistingCount}
                  disabled={isLoading}
                  label={`Upload more photos (max ${MAX_IMAGE_COUNT} in total)`}
                />
              </div>
            </div>

            {/* C10: map pin */}
            <div className="bg-white rounded-[2rem] border border-slate-100 p-6 md:p-8 shadow-sm">
              <EventLocationPicker value={pin} onChange={setPin} disabled={isLoading} />
            </div>
          </div>

          {/* Logistics Sidebar */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-slate-900 rounded-[2rem] p-6 md:p-8 text-white space-y-6 shadow-xl shadow-slate-200">
              <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Listing Settings</h3>

              <form.Field
                name="location"
                validators={{
                  onChange: ({ value }) => {
                    const result = updateEventValidationSchema.shape.location.safeParse(value);
                    return result.success ? undefined : result.error.issues[0]?.message;
                  },
                }}
              >
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor="event-location" className="text-xs font-bold text-slate-300 uppercase flex items-center gap-2">
                      <MapPin size={12} aria-hidden="true" /> Location
                    </Label>
                    <Input
                      id="event-location"
                      name={field.name}
                      onBlur={field.handleBlur}
                      disabled={isLoading}
                      className={cn("bg-white/10 border-white/10 text-white placeholder:text-white/30 rounded-xl h-11", field.state.meta.errors.length > 0 && "border-rose-500")}
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                    />
                    {field.state.meta.errors.length > 0 && (
                      <p className="text-xs font-medium text-rose-400">{getFieldMessage(field.state.meta.errors[0])}</p>
                    )}
                  </div>
                )}
              </form.Field>

              <div className="grid grid-cols-1 gap-6 pt-2">
                <form.Field
                  name="capacity"
                  validators={{
                    onChange: ({ value }) => {
                      const result = updateEventValidationSchema.shape.capacity.safeParse(value);
                      return result.success ? undefined : result.error.issues[0]?.message;
                    },
                  }}
                >
                  {(field) => (
                    <div className="space-y-2">
                      <Label htmlFor="event-capacity" className="text-xs font-bold text-slate-300 uppercase flex items-center gap-2">
                        <Users size={12} aria-hidden="true" /> Default seats per slot
                      </Label>
                      <Input
                        id="event-capacity"
                        name={field.name}
                        onBlur={field.handleBlur}
                        disabled={isLoading}
                        inputMode="numeric"
                        min={1}
                        step={1}
                        type="number"
                        className={cn("bg-white/10 border-white/10 text-white rounded-xl h-11", field.state.meta.errors.length > 0 && "border-rose-500")}
                        value={field.state.value ?? ""}
                        onChange={(e) => field.handleChange(e.target.value === "" ? undefined : Number(e.target.value))}
                      />
                      {field.state.meta.errors.length > 0 && (
                        <p className="text-xs font-medium text-rose-400">{getFieldMessage(field.state.meta.errors[0])}</p>
                      )}
                    </div>
                  )}
                </form.Field>

                <form.Field
                  name="per_person_price"
                  validators={{
                    onChange: ({ value }) => {
                      const result = updateEventValidationSchema.shape.per_person_price.safeParse(value);
                      return result.success ? undefined : result.error.issues[0]?.message;
                    },
                  }}
                >
                  {(field) => (
                    <div className="space-y-2">
                      <Label htmlFor="event-price" className="text-xs font-bold text-slate-300 uppercase flex items-center gap-2">
                        <Wallet size={12} aria-hidden="true" /> Price / Person (BDT)
                      </Label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/60 text-sm" aria-hidden="true">৳</span>
                        <Input
                          id="event-price"
                          name={field.name}
                          onBlur={field.handleBlur}
                          disabled={isLoading}
                          inputMode="decimal"
                          min={0}
                          type="number"
                          step="0.01"
                          className={cn("bg-white/10 border-white/10 text-white rounded-xl h-11 pl-7", field.state.meta.errors.length > 0 && "border-rose-500")}
                          value={field.state.value ?? ""}
                          onChange={(e) => field.handleChange(e.target.value === "" ? undefined : Number(e.target.value))}
                        />
                      </div>
                      {field.state.meta.errors.length > 0 && (
                        <p className="text-xs font-medium text-rose-400">{getFieldMessage(field.state.meta.errors[0])}</p>
                      )}
                    </div>
                  )}
                </form.Field>

                <EventCategoryTagsFields
                  categoryId={categoryId}
                  onCategoryChange={setCategoryId}
                  tagsText={tagsText}
                  onTagsTextChange={setTagsText}
                  disabled={isLoading}
                  currentCategory={event.category ?? null}
                />

                <CancellationPolicySelect value={policy} onChange={setPolicy} disabled={isLoading} />
              </div>

              <div className="pt-4 flex flex-col gap-3">
                <Button
                  type="submit"
                  disabled={isLoading || !form.state.canSubmit}
                  className="w-full h-12 rounded-2xl bg-white text-slate-900 font-bold hover:bg-slate-100 transition-all shadow-lg"
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-label="Saving" />
                  ) : (
                    <span className="flex items-center gap-2"><Save size={16} aria-hidden="true" /> Save Changes</span>
                  )}
                </Button>
              </div>
            </div>

            {/* Status Indicator */}
            <div className={cn(
              "rounded-2xl p-4 flex items-start gap-3 border",
              event.isActive ? "bg-emerald-50 border-emerald-100" : "bg-amber-50 border-amber-100"
            )}>
              {event.isActive ? (
                <CheckCircle2 size={18} className="text-emerald-600 mt-0.5" />
              ) : (
                <AlertCircle size={18} className="text-amber-600 mt-0.5" />
              )}
              <div className="space-y-1">
                <p className={cn("text-xs font-bold uppercase", event.isActive ? "text-emerald-700" : "text-amber-700")}>
                  {event.isActive ? "Live Listing" : "Paused Listing"}
                </p>
                <p className="text-[10px] leading-relaxed text-slate-600">
                  {event.isActive 
                    ? "Customers can see and book this event immediately." 
                    : "This event is currently hidden from the public marketplace."}
                  {" "}Change visibility from the event details page.
                </p>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}