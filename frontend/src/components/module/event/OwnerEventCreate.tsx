"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "@tanstack/react-form";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, MapPin, Users, Wallet, Type, AlignLeft, ArrowLeft, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createEventAction } from "@/components/services/event.actions";
import EventImagePicker from "./EventImagePicker";
import { createEventValidationSchema } from "@/zod/event.validation";
import { cn } from "@/lib/utils";
import { getFirstError } from "@/lib/getFirstError";
import CancellationPolicySelect, { type PolicyChoice } from "./CancellationPolicySelect";
import EventCategoryTagsFields, { parseTagsInput } from "./EventCategoryTagsFields";
import EventLocationPicker, { type LatLng } from "./EventLocationPicker";



export function OwnerEventCreate() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [policy, setPolicy] = useState<PolicyChoice>("");
  const [categoryId, setCategoryId] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [pin, setPin] = useState<LatLng | null>(null);
  const queryClient = useQueryClient();

  const form = useForm({
    defaultValues: {
      title: "",
      description: "",
      location: "",
      capacity: undefined as number | undefined,
      per_person_price: undefined as number | undefined,
    },
    onSubmit: async ({ value }) => {
      const parsed = createEventValidationSchema.safeParse(value);

      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message || "Please fix the form errors.");
        return;
      }

      try {
        setIsLoading(true);
        const formData = new FormData();
        formData.append("title", parsed.data.title);
        if (parsed.data.description?.trim()) formData.append("description", parsed.data.description.trim());
        if (parsed.data.location?.trim()) formData.append("location", parsed.data.location.trim());
        formData.append("capacity", String(parsed.data.capacity));
        formData.append("per_person_price", String(parsed.data.per_person_price));
        if (policy) formData.append("cancellation_policy", policy);
        if (categoryId) formData.append("category_id", categoryId);
        const tags = parseTagsInput(tagsText);
        if (tags.length) formData.append("tags", tags.join(","));
        if (pin) {
          formData.append("latitude", String(pin.lat));
          formData.append("longitude", String(pin.lng));
        }

        selectedFiles.forEach((file) => formData.append("images", file));

        const response = await createEventAction(formData);

        if (!response.success) {
          toast.error(response.message || "Failed to create event");
          return;
        }

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["owner-events"] }),
          queryClient.invalidateQueries({ queryKey: ["events"] }),
        ]);
        toast.success("Event created! Now add the dates customers can book. It goes live once an admin approves it.");
        // Next step: add dates / recurring slots (the slot dialog opens automatically)
        router.push(response.data?.id ? `/owner-dashboard/event/${response.data.id}?slots=new` : "/owner-dashboard/event");
      } catch {
        toast.error("Failed to create event. Please try again.");
      } finally {
        setIsLoading(false);
      }
    },
  });

  return (
    <div className="w-full  mx-auto py-8 px-4 md:px-6">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary font-medium text-xs uppercase tracking-widest mb-1">
            <Plus size={14} aria-hidden="true" /> New Listing
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Create Event</h1>
        </div>
        <Button variant="outline" onClick={() => router.back()} className="rounded-xl h-10 border-slate-200">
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
          {/* Main Details */}
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-white rounded-[2rem] border border-slate-100 p-6 md:p-8 shadow-sm space-y-6">
              <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-2">General Information</h3>
              
              <form.Field
                name="title"
                validators={{ onChange: createEventValidationSchema.shape.title }}
              >
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor="title" className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                      <Type size={14} className="text-slate-400" aria-hidden="true" /> Event Title *
                    </Label>
                    <Input
                      id="title"
                      name={field.name}
                      onBlur={field.handleBlur}
                      placeholder="e.g. Summer Beach Party 2026"
                      className={cn("h-12 bg-slate-50/50 rounded-xl", field.state.meta.errors.length > 0 && "border-rose-500")}
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      disabled={isLoading}
                    />
                    {field.state.meta.errors.length > 0 && (
                      <p className="text-xs font-medium text-rose-500">{getFirstError(field.state.meta.errors[0])}</p>
                    )}
                  </div>
                )}
              </form.Field>

              <form.Field
                name="description"
                validators={{
                  onChange: ({ value }) => {
                    const result = createEventValidationSchema.shape.description.safeParse(value);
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
                      onBlur={field.handleBlur}
                      placeholder="Describe the experience..."
                      className={cn("min-h-[160px] bg-slate-50/50 rounded-2xl p-4", field.state.meta.errors.length > 0 && "border-rose-500")}
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      disabled={isLoading}
                    />
                    {field.state.meta.errors.length > 0 && (
                      <p className="text-xs font-medium text-rose-500">{getFirstError(field.state.meta.errors[0])}</p>
                    )}
                  </div>
                )}
              </form.Field>
            </div>

            {/* Media Upload Section */}
            <div className="bg-white rounded-[2rem] border border-slate-100 p-6 md:p-8 shadow-sm space-y-6">
              <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider">Event Media</h3>
              <EventImagePicker files={selectedFiles} onChange={setSelectedFiles} disabled={isLoading} />
            </div>

            {/* C10: map pin */}
            <div className="bg-white rounded-[2rem] border border-slate-100 p-6 md:p-8 shadow-sm">
              <EventLocationPicker value={pin} onChange={setPin} disabled={isLoading} />
            </div>
          </div>

          {/* Logistics Sidebar */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-slate-900 rounded-[2rem] p-6 md:p-8 text-white space-y-6 shadow-xl">
              <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Logistics & Pricing</h3>

              {/* Location Error Fixed */}
              <form.Field
                name="location"
                validators={{
                  onChange: ({ value }) => {
                    const result = createEventValidationSchema.shape.location.safeParse(value);
                    return result.success ? undefined : result.error.issues[0]?.message;
                  },
                }}
              >
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor="event-location" className="text-xs font-bold text-slate-300 uppercase flex items-center gap-2">
                      <MapPin size={12} aria-hidden="true" /> Venue Location
                    </Label>
                    <Input
                      id="event-location"
                      name={field.name}
                      onBlur={field.handleBlur}
                      disabled={isLoading}
                      placeholder="City, Area or Link"
                      className={cn("bg-white/10 border-white/10 text-white rounded-xl h-11", field.state.meta.errors.length > 0 && "border-rose-500")}
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                    />
                    {field.state.meta.errors.length > 0 && (
                      <p className="text-xs font-medium text-rose-400">{getFirstError(field.state.meta.errors[0])}</p>
                    )}
                  </div>
                )}
              </form.Field>

              {/* Capacity Error Fixed */}
              <form.Field
                name="capacity"
                validators={{ onChange: createEventValidationSchema.shape.capacity }}
              >
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor="event-capacity" className="text-xs font-bold text-slate-300 uppercase flex items-center gap-2">
                      <Users size={12} aria-hidden="true" /> Seats per slot *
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
                      placeholder="0"
                      className={cn("bg-white/10 border-white/10 text-white rounded-xl h-11", field.state.meta.errors.length > 0 && "border-rose-500")}
                      value={field.state.value ?? ""}
                      onChange={(e) => field.handleChange(e.target.value === "" ? undefined : Number(e.target.value))}
                    />
                    {field.state.meta.errors.length > 0 && (
                      <p className="text-xs font-medium text-rose-400">{getFirstError(field.state.meta.errors[0])}</p>
                    )}
                  </div>
                )}
              </form.Field>

              {/* Price Error Fixed */}
              <form.Field
                name="per_person_price"
                validators={{ onChange: createEventValidationSchema.shape.per_person_price }}
              >
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor="event-price" className="text-xs font-bold text-slate-300 uppercase flex items-center gap-2">
                      <Wallet size={12} aria-hidden="true" /> Price / Person (BDT) *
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
                        placeholder="0.00"
                        className={cn("bg-white/10 border-white/10 text-white rounded-xl h-11 pl-7", field.state.meta.errors.length > 0 && "border-rose-500")}
                        value={field.state.value ?? ""}
                        onChange={(e) => field.handleChange(e.target.value === "" ? undefined : Number(e.target.value))}
                      />
                    </div>
                    {field.state.meta.errors.length > 0 && (
                      <p className="text-xs font-medium text-rose-400">{getFirstError(field.state.meta.errors[0])}</p>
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
              />

              <CancellationPolicySelect value={policy} onChange={setPolicy} disabled={isLoading} />

              <Button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 rounded-2xl bg-white text-slate-900 font-bold hover:bg-slate-100 transition-all shadow-lg"
              >
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Publishing" /> : "Publish Event"}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}