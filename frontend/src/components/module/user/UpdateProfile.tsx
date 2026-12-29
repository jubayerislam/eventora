"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, Loader2, MapPin, Phone, Save, User, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  updateAdminProfileAction,
  updateCustomerProfileAction,
} from "@/components/services/user.actions";
import { CURRENT_USER_QUERY_KEY } from "@/hooks/useCurrentUser";
import { IMAGE_ACCEPT, MAX_IMAGE_SIZE_MB, validateSingleFile } from "@/lib/fileValidation";
import { getFirstError } from "@/lib/getFirstError";
import { removeEmptyFields } from "@/lib/removeEmptyFields";
import { cn } from "@/lib/utils";
import type { IUserProfile } from "@/types/account.types";
import { updateProfileSchema } from "@/zod/user.validation";

type ProfileRole = "ADMIN" | "CUSTOMER";

const ACCOUNT_PATH: Record<ProfileRole, string> = {
  ADMIN: "/admin-dashboard/account",
  CUSTOMER: "/customer-dashboard/account",
};

type FieldName = "name" | "phone_number" | "address";

const FIELDS: {
  name: FieldName;
  id: string;
  label: string;
  icon: typeof User;
  placeholder: string;
  type?: string;
  autoComplete: string;
  inputMode?: "tel";
}[] = [
  { name: "name", id: "profile-name", label: "Full name", icon: User, placeholder: "Your full name", autoComplete: "name" },
  {
    name: "phone_number",
    id: "profile-phone",
    label: "Phone number",
    icon: Phone,
    placeholder: "01XXXXXXXXX",
    type: "tel",
    autoComplete: "tel",
    inputMode: "tel",
  },
  { name: "address", id: "profile-address", label: "Address", icon: MapPin, placeholder: "Cox's Bazar, Bangladesh", autoComplete: "street-address" },
];

const UpdateCommonProfile = ({ user, role }: { user: IUserProfile; role: ProfileRole }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [profilePictureFile, setProfilePictureFile] = useState<File | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const queryClient = useQueryClient();

  // Revoke blob URLs when replaced / on unmount (avoid memory leaks).
  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  const previewUrl = objectUrl ?? user?.profile_picture ?? null;

  const form = useForm({
    defaultValues: {
      name: user.name || "",
      phone_number: user.phone_number || "",
      address: user.address || "",
    },
    onSubmit: async ({ value }) => {
      const cleaned = removeEmptyFields({
        name: value.name.trim(),
        phone_number: value.phone_number.trim(),
        address: value.address.trim(),
      });

      const parsed = updateProfileSchema.safeParse(cleaned);
      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message || "Please fix the form errors.");
        return;
      }

      setIsLoading(true);
      try {
        const formData = new FormData();
        formData.append("data", JSON.stringify(parsed.data));
        if (profilePictureFile) formData.append("profile_picture", profilePictureFile);

        const response =
          role === "ADMIN"
            ? await updateAdminProfileAction(formData)
            : await updateCustomerProfileAction(formData);

        if (!response.success) {
          toast.error(response.message || "Failed to update profile");
          return;
        }

        toast.success(response.message || "Profile updated successfully");
        await queryClient.invalidateQueries({ queryKey: CURRENT_USER_QUERY_KEY });
        router.push(ACCOUNT_PATH[role]);
        router.refresh();
      } catch {
        toast.error("Failed to update profile");
      } finally {
        setIsLoading(false);
      }
    },
  });

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;

    const error = validateSingleFile(file);
    if (error) {
      toast.error(error);
      e.target.value = "";
      return;
    }

    setProfilePictureFile(file);
    setObjectUrl(URL.createObjectURL(file));
  };

  const removeSelectedImage = () => {
    setProfilePictureFile(null);
    setObjectUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <div className="mb-8 space-y-1">
        <h1 className="text-2xl font-bold text-slate-900">Edit profile</h1>
        <p className="text-sm text-slate-500">Update your personal information and profile picture.</p>
      </div>

      <div className="mb-8 flex flex-col items-center sm:flex-row sm:gap-6">
        <div className="relative">
          <div className="h-32 w-32 overflow-hidden rounded-[2.5rem] border-4 border-white bg-slate-100 shadow-lg">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- blob preview / Cloudinary URL
              <img src={previewUrl} alt="Profile preview" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-400">
                <User size={48} aria-hidden="true" />
              </div>
            )}
          </div>

          <label
            htmlFor="profile-picture-input"
            className="absolute bottom-1 right-1 cursor-pointer rounded-2xl border-4 border-white bg-primary p-2.5 text-white shadow-lg transition-all hover:bg-primary/90 focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2"
          >
            <Camera size={18} aria-hidden="true" />
            <span className="sr-only">Choose a new profile photo</span>
            <input
              id="profile-picture-input"
              type="file"
              ref={fileInputRef}
              onChange={handleImageChange}
              accept={IMAGE_ACCEPT}
              className="sr-only"
              disabled={isLoading}
            />
          </label>

          {profilePictureFile && (
            <button
              type="button"
              onClick={removeSelectedImage}
              aria-label="Remove selected photo"
              className="absolute -right-2 -top-2 rounded-full border-2 border-white bg-rose-500 p-1.5 text-white shadow-md transition-all hover:bg-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="mt-4 text-center sm:mt-0 sm:text-left">
          <p className="text-sm font-semibold text-slate-700">Profile photo</p>
          <p className="mt-1 text-xs text-slate-500">JPG, PNG or WEBP. Max size {MAX_IMAGE_SIZE_MB} MB.</p>
        </div>
      </div>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
        className="space-y-5"
      >
        {FIELDS.map((config) => (
          <form.Field
            key={config.name}
            name={config.name}
            validators={{
              onChange: ({ value }) => {
                const result = updateProfileSchema.shape[config.name].safeParse(value.trim() || undefined);
                return result.success ? undefined : result.error.issues[0]?.message;
              },
            }}
          >
            {(field) => {
              const error = field.state.meta.errors.length > 0 ? getFirstError(field.state.meta.errors[0]) : "";
              const Icon = config.icon;
              return (
                <div className="space-y-2">
                  <Label
                    htmlFor={config.id}
                    className="flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-widest text-slate-500"
                  >
                    <Icon size={12} aria-hidden="true" /> {config.label}
                  </Label>
                  <Input
                    id={config.id}
                    name={field.name}
                    type={config.type ?? "text"}
                    autoComplete={config.autoComplete}
                    inputMode={config.inputMode}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    placeholder={config.placeholder}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${config.id}-error` : undefined}
                    className={cn("h-12 rounded-xl border-slate-200 bg-slate-50/50 px-4", error && "border-rose-500")}
                  />
                  {error && (
                    <p id={`${config.id}-error`} role="alert" className="px-1 text-xs font-medium text-rose-600">
                      {error}
                    </p>
                  )}
                </div>
              );
            }}
          </form.Field>
        ))}

        <div className="flex gap-3 pt-4">
          <form.Subscribe selector={(state) => state.canSubmit}>
            {(canSubmit) => (
              <Button
                type="submit"
                disabled={isLoading || !canSubmit}
                className="h-12 flex-1 gap-2 rounded-2xl bg-primary font-bold text-white transition-all hover:bg-primary/90"
              >
                {isLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-label="Saving" />
                ) : (
                  <>
                    <Save size={18} aria-hidden="true" /> Update profile
                  </>
                )}
              </Button>
            )}
          </form.Subscribe>

          <Button
            type="button"
            variant="outline"
            className="h-12 rounded-2xl border-slate-200 px-6"
            disabled={isLoading}
            onClick={() => {
              form.reset();
              removeSelectedImage();
            }}
          >
            Reset
          </Button>
        </div>
      </form>
    </div>
  );
};

export default UpdateCommonProfile;
