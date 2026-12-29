"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createOwnerSchema } from "@/zod/owner.validation";
import { ICreateOwner } from "@/types/account.types";
import { createOwnerAction } from "@/components/services/owner.actions";
import { DOCUMENT_ACCEPT, IMAGE_ACCEPT, validateSingleFile } from "@/lib/fileValidation";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/zod/auth.validation";

type FieldErrors = Record<string, string>;

const initialFormValues: ICreateOwner = {
  password: "",
  owner: {
    name: "",
    email: "",
    phone_number: "",
    address: "",
    business_name: "",
    description: "",
    business_address: "",
    bank_account: "",
  },
};

const CreateOwnerForm = () => {
  const router = useRouter();
  const [formValues, setFormValues] = useState<ICreateOwner>(initialFormValues);
  const [profilePictureFile, setProfilePictureFile] = useState<File | null>(null);
  const [tradeLicenseFile, setTradeLicenseFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (formData: FormData) => createOwnerAction(formData),
  });

  const getFieldError = (field: string) => errors[field] || "";

  const onChange = (
    field: keyof ICreateOwner["owner"],
    value: string,
  ) => {
    setFormValues((prev) => ({
      ...prev,
      owner: {
        ...prev.owner,
        [field]: value,
      },
    }));

    setErrors((prev) => {
      const next = { ...prev };
      delete next[`owner.${field}`];
      return next;
    });
  };

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    // Empty optional strings → undefined so optional rules don't fail.
    const ownerValues = Object.fromEntries(
      Object.entries(formValues.owner).map(([key, value]) => [
        key,
        typeof value === "string" && value.trim() === "" ? undefined : value,
      ]),
    );
    const payloadForValidation = {
      ...formValues,
      owner: { ...ownerValues, profile_picture: undefined },
    };

    const fileError =
      validateSingleFile(profilePictureFile) ?? validateSingleFile(tradeLicenseFile, true);
    if (fileError) {
      toast.error(fileError);
      return;
    }

    const parsed = createOwnerSchema.safeParse(payloadForValidation);

    if (!parsed.success) {
      const mappedErrors: FieldErrors = {};
      parsed.error.issues.forEach((issue) => {
        const path = issue.path.join(".");
        if (!mappedErrors[path]) {
          mappedErrors[path] = issue.message;
        }
      });
      setErrors(mappedErrors);
      toast.error("Please fix validation errors and try again.");
      return;
    }

    setErrors({});

    const formData = new FormData();
    formData.append("data", JSON.stringify(parsed.data));

    if (profilePictureFile) {
      formData.append("profile_picture", profilePictureFile);
    }

    if (tradeLicenseFile) {
      formData.append("trade_license", tradeLicenseFile);
    }

    const toastId = toast.loading("Creating owner...");

    try {
      const response = await mutation.mutateAsync(formData);
      if (!response.success) {
        toast.error(response.message || "Failed to create owner.", { id: toastId });
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ["owners"] });
      toast.success(response.message || "Owner created successfully.", { id: toastId });
      router.push("/admin-dashboard/owner");
      router.refresh();
    } catch {
      toast.error("Failed to create owner.", { id: toastId });
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="owner-password" className="text-sm font-semibold">Password</label>
          <Input
            id="owner-password"
            aria-invalid={getFieldError("password") ? true : undefined}
            aria-describedby={getFieldError("password") ? "owner-password-error" : undefined}
            type="password"
            value={formValues.password}
            onChange={(e) => {
              setFormValues((prev) => ({ ...prev, password: e.target.value }));
              setErrors((prev) => {
                const next = { ...prev };
                delete next.password;
                return next;
              });
            }}
            placeholder="Enter account password"
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
            disabled={mutation.isPending}
          />
          {!getFieldError("password") && (
            <p className="text-xs text-muted-foreground">{PASSWORD_MIN}–{PASSWORD_MAX} characters.</p>
          )}
          {getFieldError("password") && (
            <p id="owner-password-error" role="alert" className="text-xs text-red-600">{getFieldError("password")}</p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="owner-name" className="text-sm font-semibold">Owner Name</label>
          <Input
            id="owner-name"
            aria-invalid={getFieldError("owner.name") ? true : undefined}
            aria-describedby={getFieldError("owner.name") ? "owner-name-error" : undefined}
            value={formValues.owner.name}
            onChange={(e) => onChange("name", e.target.value)}
            placeholder="Enter owner full name"
            disabled={mutation.isPending}
          />
          {getFieldError("owner.name") && (
            <p id="owner-name-error" role="alert" className="text-xs text-red-600">{getFieldError("owner.name")}</p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="owner-email" className="text-sm font-semibold">Email</label>
          <Input
            id="owner-email"
            aria-invalid={getFieldError("owner.email") ? true : undefined}
            aria-describedby={getFieldError("owner.email") ? "owner-email-error" : undefined}
            type="email"
            value={formValues.owner.email}
            onChange={(e) => onChange("email", e.target.value)}
            placeholder="owner@example.com"
            disabled={mutation.isPending}
          />
          {getFieldError("owner.email") && (
            <p id="owner-email-error" role="alert" className="text-xs text-red-600">{getFieldError("owner.email")}</p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="owner-phone" className="text-sm font-semibold">Phone Number</label>
          <Input
            id="owner-phone"
            aria-invalid={getFieldError("owner.phone_number") ? true : undefined}
            aria-describedby={getFieldError("owner.phone_number") ? "owner-phone-error" : undefined}
            value={formValues.owner.phone_number || ""}
            onChange={(e) => onChange("phone_number", e.target.value)}
            placeholder="01712345678"
            disabled={mutation.isPending}
          />
          {getFieldError("owner.phone_number") && (
            <p id="owner-phone-error" role="alert" className="text-xs text-red-600">{getFieldError("owner.phone_number")}</p>
          )}
        </div>

        <div className="space-y-2 md:col-span-2">
          <label htmlFor="owner-address" className="text-sm font-semibold">Address</label>
          <Input
            id="owner-address"
            aria-invalid={getFieldError("owner.address") ? true : undefined}
            aria-describedby={getFieldError("owner.address") ? "owner-address-error" : undefined}
            value={formValues.owner.address || ""}
            onChange={(e) => onChange("address", e.target.value)}
            placeholder="Owner personal address"
            disabled={mutation.isPending}
          />
          {getFieldError("owner.address") && (
            <p id="owner-address-error" role="alert" className="text-xs text-red-600">{getFieldError("owner.address")}</p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="owner-business-name" className="text-sm font-semibold">Business Name</label>
          <Input
            id="owner-business-name"
            aria-invalid={getFieldError("owner.business_name") ? true : undefined}
            aria-describedby={getFieldError("owner.business_name") ? "owner-business-name-error" : undefined}
            value={formValues.owner.business_name}
            onChange={(e) => onChange("business_name", e.target.value)}
            placeholder="Business name"
            disabled={mutation.isPending}
          />
          {getFieldError("owner.business_name") && (
            <p id="owner-business-name-error" role="alert" className="text-xs text-red-600">{getFieldError("owner.business_name")}</p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="owner-bank-account" className="text-sm font-semibold">Bank Account</label>
          <Input
            id="owner-bank-account"
            aria-invalid={getFieldError("owner.bank_account") ? true : undefined}
            aria-describedby={getFieldError("owner.bank_account") ? "owner-bank-account-error" : undefined}
            value={formValues.owner.bank_account}
            onChange={(e) => onChange("bank_account", e.target.value)}
            placeholder="Bank account number"
            disabled={mutation.isPending}
          />
          {getFieldError("owner.bank_account") && (
            <p id="owner-bank-account-error" role="alert" className="text-xs text-red-600">{getFieldError("owner.bank_account")}</p>
          )}
        </div>

        <div className="space-y-2 md:col-span-2">
          <label htmlFor="owner-business-address" className="text-sm font-semibold">Business Address</label>
          <Input
            id="owner-business-address"
            aria-invalid={getFieldError("owner.business_address") ? true : undefined}
            aria-describedby={getFieldError("owner.business_address") ? "owner-business-address-error" : undefined}
            value={formValues.owner.business_address || ""}
            onChange={(e) => onChange("business_address", e.target.value)}
            placeholder="Business address"
            disabled={mutation.isPending}
          />
          {getFieldError("owner.business_address") && (
            <p id="owner-business-address-error" role="alert" className="text-xs text-red-600">{getFieldError("owner.business_address")}</p>
          )}
        </div>

        <div className="space-y-2 md:col-span-2">
          <label htmlFor="owner-description" className="text-sm font-semibold">Business Description</label>
          <textarea
            id="owner-description"
            aria-invalid={getFieldError("owner.description") ? true : undefined}
            aria-describedby={getFieldError("owner.description") ? "owner-description-error" : undefined}
            value={formValues.owner.description || ""}
            onChange={(e) => onChange("description", e.target.value)}
            placeholder="Business description"
            className="min-h-24 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            disabled={mutation.isPending}
          />
          {getFieldError("owner.description") && (
            <p id="owner-description-error" role="alert" className="text-xs text-red-600">{getFieldError("owner.description")}</p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="owner-profile-picture" className="text-sm font-semibold">Profile Picture (File)</label>
          <Input
            id="owner-profile-picture"
            type="file"
            accept={IMAGE_ACCEPT}
            onChange={(e) => setProfilePictureFile(e.target.files?.[0] || null)}
            disabled={mutation.isPending}
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="owner-trade-license" className="text-sm font-semibold">Trade License (File)</label>
          <Input
            id="owner-trade-license"
            type="file"
            accept={DOCUMENT_ACCEPT}
            onChange={(e) => setTradeLicenseFile(e.target.files?.[0] || null)}
            disabled={mutation.isPending}
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Creating..." : "Create Owner"}
        </Button>
        <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => router.push("/admin-dashboard/owner")}>
          Cancel
        </Button>
      </div>
    </form>
  );
};

export default CreateOwnerForm;
