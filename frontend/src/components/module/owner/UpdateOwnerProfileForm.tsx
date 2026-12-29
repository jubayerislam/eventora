"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IOwner } from "@/types/account.types";
import { updateOwnerProfileAction } from "@/components/services/owner.actions";
import { maskAccountNumber } from "@/lib/format";
import { DOCUMENT_ACCEPT, IMAGE_ACCEPT, validateSingleFile } from "@/lib/fileValidation";
import {
  updateOwnerProfileSchema,
  UpdateOwnerProfileFormValues,
} from "@/zod/owner.validation";

type FieldErrors = Partial<Record<keyof UpdateOwnerProfileFormValues, string>>;

type UpdateOwnerProfileFormProps = {
  owner: IOwner;
  onCancel: () => void;
};

const UpdateOwnerProfileForm = ({ owner, onCancel }: UpdateOwnerProfileFormProps) => {
  const queryClient = useQueryClient();

  const [formValues, setFormValues] = useState<UpdateOwnerProfileFormValues>({
    name: owner.name ?? "",
    phone_number: owner.phone_number ?? "",
    address: owner.address ?? "",
    business_name: owner.business_name ?? "",
    description: owner.description ?? "",
    business_address: owner.business_address ?? "",
    // Not prefilled: leave blank to keep the current (masked) account number.
    bank_account: "",
  });

  const [profilePictureFile, setProfilePictureFile] = useState<File | null>(null);
  const [tradeLicenseFile, setTradeLicenseFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  const mutation = useMutation({
    mutationFn: (formData: FormData) => updateOwnerProfileAction(formData),
  });

  const getFieldError = (field: keyof UpdateOwnerProfileFormValues) =>
    errors[field] || "";

  const onChange = (
    field: keyof UpdateOwnerProfileFormValues,
    value: string,
  ) => {
    setFormValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    // Strip empty strings so server treats them as "not provided"
    const cleanedValues = Object.fromEntries(
      Object.entries(formValues).filter(([, v]) => typeof v === "string" && v.trim() !== ""),
    ) as UpdateOwnerProfileFormValues;

    const fileError =
      validateSingleFile(profilePictureFile) ?? validateSingleFile(tradeLicenseFile, true);
    if (fileError) {
      toast.error(fileError);
      return;
    }

    const parsed = updateOwnerProfileSchema.safeParse(cleanedValues);

    if (!parsed.success) {
      const mappedErrors: FieldErrors = {};
      parsed.error.issues.forEach((issue) => {
        const key = issue.path[0] as keyof UpdateOwnerProfileFormValues;
        if (!mappedErrors[key]) mappedErrors[key] = issue.message;
      });
      setErrors(mappedErrors);
      toast.error("Please fix the validation errors and try again.");
      return;
    }

    setErrors({});

    // Build multipart FormData — API expects `data` (JSON) + optional files
    const formData = new FormData();
    formData.append("data", JSON.stringify(parsed.data));
    if (profilePictureFile) formData.append("profile_picture", profilePictureFile);
    if (tradeLicenseFile) formData.append("trade_license", tradeLicenseFile);

    const toastId = toast.loading("Updating profile...");

    try {
      const response = await mutation.mutateAsync(formData);

      if (!response.success) {
        toast.error(response.message || "Failed to update profile.", { id: toastId });
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ["owner-my-profile"] });
      toast.success(response.message || "Profile updated successfully.", { id: toastId });
      onCancel();
    } catch {
      toast.error("Failed to update profile.", { id: toastId });
    }
  };

  const isPending = mutation.isPending;

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {/* Personal Information */}
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-4">
          Personal Information
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="owner-name" className="text-sm font-semibold">Full Name</label>
            <Input
              id="owner-name"
              aria-invalid={getFieldError("name") ? true : undefined}
              aria-describedby={getFieldError("name") ? "owner-name-error" : undefined}
              value={formValues.name ?? ""}
              onChange={(e) => onChange("name", e.target.value)}
              placeholder="Your full name"
              disabled={isPending}
            />
            {getFieldError("name") && (
              <p id="owner-name-error" role="alert" className="text-xs text-red-600">{getFieldError("name")}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="owner-phone-number" className="text-sm font-semibold">Phone Number</label>
            <Input
              id="owner-phone-number"
              aria-invalid={getFieldError("phone_number") ? true : undefined}
              aria-describedby={getFieldError("phone_number") ? "owner-phone-number-error" : undefined}
              value={formValues.phone_number ?? ""}
              onChange={(e) => onChange("phone_number", e.target.value)}
              placeholder="01XXXXXXXXX"
              disabled={isPending}
            />
            {getFieldError("phone_number") && (
              <p id="owner-phone-number-error" role="alert" className="text-xs text-red-600">{getFieldError("phone_number")}</p>
            )}
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label htmlFor="owner-address" className="text-sm font-semibold">Personal Address</label>
            <Input
              id="owner-address"
              aria-invalid={getFieldError("address") ? true : undefined}
              aria-describedby={getFieldError("address") ? "owner-address-error" : undefined}
              value={formValues.address ?? ""}
              onChange={(e) => onChange("address", e.target.value)}
              placeholder="Your home / personal address"
              disabled={isPending}
            />
            {getFieldError("address") && (
              <p id="owner-address-error" role="alert" className="text-xs text-red-600">{getFieldError("address")}</p>
            )}
          </div>
        </div>
      </div>

      {/* Business Information */}
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-4">
          Business Information
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="owner-business-name" className="text-sm font-semibold">Business Name</label>
            <Input
              id="owner-business-name"
              aria-invalid={getFieldError("business_name") ? true : undefined}
              aria-describedby={getFieldError("business_name") ? "owner-business-name-error" : undefined}
              value={formValues.business_name ?? ""}
              onChange={(e) => onChange("business_name", e.target.value)}
              placeholder="Your business name"
              disabled={isPending}
            />
            {getFieldError("business_name") && (
              <p id="owner-business-name-error" role="alert" className="text-xs text-red-600">{getFieldError("business_name")}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="owner-bank-account" className="text-sm font-semibold">Bank Account Number</label>
            <Input
              id="owner-bank-account"
              aria-invalid={getFieldError("bank_account") ? true : undefined}
              aria-describedby={getFieldError("bank_account") ? "owner-bank-account-error" : undefined}
              value={formValues.bank_account ?? ""}
              onChange={(e) => onChange("bank_account", e.target.value)}
              placeholder={owner.bank_account ? `Leave blank to keep ${maskAccountNumber(owner.bank_account)}` : "Numbers only"}
              inputMode="numeric"
              autoComplete="off"
              disabled={isPending}
            />
            {getFieldError("bank_account") && (
              <p id="owner-bank-account-error" role="alert" className="text-xs text-red-600">{getFieldError("bank_account")}</p>
            )}
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label htmlFor="owner-business-address" className="text-sm font-semibold">Business Address</label>
            <Input
              id="owner-business-address"
              aria-invalid={getFieldError("business_address") ? true : undefined}
              aria-describedby={getFieldError("business_address") ? "owner-business-address-error" : undefined}
              value={formValues.business_address ?? ""}
              onChange={(e) => onChange("business_address", e.target.value)}
              placeholder="Full business location"
              disabled={isPending}
            />
            {getFieldError("business_address") && (
              <p id="owner-business-address-error" role="alert" className="text-xs text-red-600">{getFieldError("business_address")}</p>
            )}
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label htmlFor="owner-description" className="text-sm font-semibold">
              Description{" "}
              <span className="text-xs font-normal text-muted-foreground">(max 500 chars)</span>
            </label>
            <textarea
              id="owner-description"
              maxLength={500}
              value={formValues.description ?? ""}
              onChange={(e) => onChange("description", e.target.value)}
              placeholder="Brief description of your business"
              rows={4}
              disabled={isPending}
              className="w-full min-h-24 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none disabled:opacity-50"
            />
            {getFieldError("description") && (
              <p className="text-xs text-red-500">{getFieldError("description")}</p>
            )}
          </div>
        </div>
      </div>

      {/* Documents */}
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-4">
          Documents &amp; Photos
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="owner-profile-picture" className="text-sm font-semibold">
              Profile Picture{" "}
              <span className="text-xs font-normal text-muted-foreground">(JPG/PNG/WEBP, max 4 MB)</span>
            </label>
            <Input
              id="owner-profile-picture"
              type="file"
              accept={IMAGE_ACCEPT}
              onChange={(e) => setProfilePictureFile(e.target.files?.[0] || null)}
              disabled={isPending}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="owner-trade-license" className="text-sm font-semibold">
              Trade License{" "}
              <span className="text-xs font-normal text-muted-foreground">(image or PDF, max 4 MB)</span>
            </label>
            <Input
              id="owner-trade-license"
              type="file"
              accept={DOCUMENT_ACCEPT}
              onChange={(e) => setTradeLicenseFile(e.target.files?.[0] || null)}
              disabled={isPending}
            />
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving..." : "Save Changes"}
        </Button>
        <Button type="button" variant="outline" disabled={isPending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
};

export default UpdateOwnerProfileForm;
