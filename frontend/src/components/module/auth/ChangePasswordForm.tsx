"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";

import { changePasswordAction } from "@/components/services/auth.actions";
import { useCurrentUserCache } from "@/hooks/useCurrentUser";
import { useLogout } from "@/hooks/useLogout";
import { getFirstError } from "@/lib/getFirstError";
import { cn } from "@/lib/utils";
import {
  changePasswordZodSchema,
  IChangePasswordPayload,
  PASSWORD_MAX,
  PASSWORD_MIN,
} from "@/zod/auth.validation";

interface PasswordInputProps {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  autoComplete: string;
  placeholder: string;
  error?: string;
  hint?: string;
}

const PasswordInput = ({
  id,
  name,
  label,
  value,
  onChange,
  onBlur,
  autoComplete,
  placeholder,
  error,
  hint,
}: PasswordInputProps) => {
  const [visible, setVisible] = useState(false);
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium text-gray-700">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          value={value}
          onBlur={onBlur}
          onChange={(e) => onChange(e.target.value)}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          maxLength={PASSWORD_MAX}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "w-full rounded-md border border-gray-300 px-4 py-2 pr-11 text-gray-900 focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
            error && "border-red-500",
          )}
          placeholder={placeholder}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          aria-controls={id}
          className="absolute inset-y-0 right-2 my-auto flex h-8 w-8 items-center justify-center rounded text-gray-500 hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-gray-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
};

const ChangePasswordForm = () => {
  const [serverError, setServerError] = useState<string | null>(null);
  const { invalidate } = useCurrentUserCache();
  const { logout } = useLogout();

  const { mutateAsync, isPending } = useMutation({
    mutationFn: (payload: IChangePasswordPayload) => changePasswordAction(payload),
  });

  const form = useForm({
    defaultValues: { currentPassword: "", newPassword: "" },
    onSubmit: async ({ value }) => {
      setServerError(null);
      const toastId = toast.loading("Changing password...");

      try {
        const res = await mutateAsync(value);

        if (!res.success) {
          setServerError(res.message || "Failed to change password");
          toast.error(res.message || "Failed to change password", { id: toastId });
          return;
        }

        form.reset();

        if (res.data?.reauthRequired) {
          toast.success("Password changed. Please sign in with your new password.", { id: toastId });
          await logout({ redirectTo: "/login", silent: true });
          return;
        }

        toast.success(res.message || "Password changed successfully", { id: toastId });
        await invalidate();
      } catch {
        setServerError("Failed to change password. Please try again.");
        toast.error("Failed to change password", { id: toastId });
      }
    },
  });

  const fieldError = (meta: { isTouched: boolean; errors: unknown[] }) =>
    meta.isTouched && meta.errors.length > 0 ? getFirstError(meta.errors[0]) : undefined;

  return (
    <section className="mx-auto w-full max-w-lg rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-gray-900">Change password</h2>
      <p className="mt-1 text-sm text-gray-600">Update your password to keep your account secure.</p>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
        className="mt-6 space-y-4"
      >
        <form.Field
          name="currentPassword"
          validators={{
            onChange: ({ value }) =>
              value ? undefined : "Current password is required",
          }}
        >
          {(field) => (
            <PasswordInput
              id="current-password"
              name={field.name}
              label="Current password"
              autoComplete="current-password"
              placeholder="Enter current password"
              value={field.state.value}
              onChange={field.handleChange}
              onBlur={field.handleBlur}
              error={fieldError(field.state.meta)}
            />
          )}
        </form.Field>

        <form.Field
          name="newPassword"
          validators={{
            onChangeListenTo: ["currentPassword"],
            onChange: ({ value, fieldApi }) => {
              const result = changePasswordZodSchema.safeParse({
                currentPassword: fieldApi.form.getFieldValue("currentPassword") || "",
                newPassword: value,
              });
              if (result.success) return undefined;
              return result.error.issues.find((issue) => issue.path[0] === "newPassword")?.message;
            },
          }}
        >
          {(field) => (
            <PasswordInput
              id="new-password"
              name={field.name}
              label="New password"
              autoComplete="new-password"
              placeholder="Enter new password"
              hint={`${PASSWORD_MIN}–${PASSWORD_MAX} characters, different from your current password.`}
              value={field.state.value}
              onChange={field.handleChange}
              onBlur={field.handleBlur}
              error={fieldError(field.state.meta)}
            />
          )}
        </form.Field>

        <form.Subscribe selector={(state) => state.canSubmit}>
          {(canSubmit) => (
            <button
              type="submit"
              disabled={isPending || !canSubmit}
              className="w-full rounded-md bg-primary px-4 py-2 font-medium text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {isPending ? "Updating..." : "Update password"}
            </button>
          )}
        </form.Subscribe>

        {serverError && (
          <p role="alert" className="text-sm font-medium text-red-600">
            {serverError}
          </p>
        )}
      </form>
    </section>
  );
};

export default ChangePasswordForm;
