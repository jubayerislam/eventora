"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, Mail, Sparkles, User } from "lucide-react";
import { toast } from "sonner";

import VerifyOtpModal from "@/components/Authentication/VerifyOtpModal";
import { Button } from "@/components/ui/button";
import { registerAction } from "@/app/register/_actions";
import { useCurrentUserCache } from "@/hooks/useCurrentUser";
import { getFirstError } from "@/lib/getFirstError";
import { getPostLoginRedirect } from "@/lib/safeRedirect";
import { IRegisterPayload, PASSWORD_MAX, PASSWORD_MIN, registerZodSchema } from "@/zod/auth.validation";
import AuthField from "./AuthField";
import AuthShell from "./AuthShell";
import { useT } from "@/i18n/I18nProvider";

const RegisterForm = () => {
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const router = useRouter();
  const { setUser } = useCurrentUserCache();
  const t = useT();

  const { mutateAsync, isPending } = useMutation({
    mutationFn: (payload: IRegisterPayload) => registerAction(payload),
  });

  const form = useForm({
    defaultValues: { name: "", email: "", password: "" },
    onSubmit: async ({ value }) => {
      setServerError(null);
      const toastId = toast.loading(t("auth.creatingAccount"));

      try {
        const res = await mutateAsync(value);

        if (!res.success) {
          setServerError(res.message || t("auth.regFailed"));
          toast.error(res.message || t("auth.regFailed"), { id: toastId });
          return;
        }

        if (res.data?.requiresEmailVerification || res.data?.user?.emailVerified === false) {
          toast.success(t("auth.accountCreated"), { id: toastId });
          setVerifyEmail(value.email);
          return;
        }

        toast.success(res.message || t("auth.regSuccess"), { id: toastId });
        router.push("/login");
      } catch {
        setServerError(t("auth.unexpected"));
        toast.error(t("auth.unexpectedShort"), { id: toastId });
      }
    },
  });

  const fieldError = (meta: { isTouched: boolean; errors: unknown[] }) =>
    meta.isTouched && meta.errors.length > 0 ? getFirstError(meta.errors[0]) : undefined;

  return (
    <AuthShell
      title={t("auth.createAccount")}
      subtitle={t("auth.registerSubtitle")}
      asideSide="right"
      aside={{
        icon: Sparkles,
        heading: (
          <>
            {t("auth.regHeading1")} <br /> <span className="text-primary-light">{t("auth.regHeading2")}</span>
          </>
        ),
        text: t("auth.regAsideText"),
        ctaHint: t("auth.alreadyMember"),
        ctaLabel: t("auth.signInNow"),
        ctaHref: "/login",
      }}
      footer={
        <p className="text-center text-sm font-medium text-neutral-300 md:hidden">
          {t("auth.haveAccount")}{" "}
          <Link href="/login" className="font-bold text-primary-light underline-offset-2 hover:underline">
            {t("auth.signIn")}
          </Link>
        </p>
      }
    >
      <VerifyOtpModal
        // Remount per email so code/cooldown state starts fresh each time.
        key={verifyEmail ?? "closed"}
        isOpen={!!verifyEmail}
        email={verifyEmail}
        onClose={() => setVerifyEmail(null)}
        onVerified={(result) => {
          setVerifyEmail(null);
          if (result.signedIn && result.user) {
            setUser(result.user);
            router.replace(getPostLoginRedirect(null, result.user.role));
            router.refresh();
            return;
          }
          toast.success(t("auth.emailVerifiedCanSignIn"));
          router.push("/login");
        }}
      />

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
        className="space-y-4"
      >
        <form.Field
          name="name"
          validators={{
            onChange: ({ value }) => {
              const result = registerZodSchema.shape.name.safeParse(value);
              return result.success ? undefined : result.error.issues[0].message;
            },
          }}
        >
          {(field) => (
            <AuthField
              id="register-name"
              name={field.name}
              label={t("auth.fullName")}
              autoComplete="name"
              placeholder={t("auth.fullNamePlaceholder")}
              icon={User}
              value={field.state.value}
              onChange={field.handleChange}
              onBlur={field.handleBlur}
              error={fieldError(field.state.meta)}
            />
          )}
        </form.Field>

        <form.Field
          name="email"
          validators={{
            onChange: ({ value }) => {
              const result = registerZodSchema.shape.email.safeParse(value);
              return result.success ? undefined : result.error.issues[0].message;
            },
          }}
        >
          {(field) => (
            <AuthField
              id="register-email"
              name={field.name}
              label={t("auth.email")}
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="name@example.com"
              icon={Mail}
              value={field.state.value}
              onChange={field.handleChange}
              onBlur={field.handleBlur}
              error={fieldError(field.state.meta)}
            />
          )}
        </form.Field>

        <form.Field
          name="password"
          validators={{
            onChange: ({ value }) => {
              const result = registerZodSchema.shape.password.safeParse(value);
              return result.success ? undefined : result.error.issues[0].message;
            },
          }}
        >
          {(field) => (
            <div className="space-y-1">
              <AuthField
                id="register-password"
                name={field.name}
                label={t("auth.password")}
                isPassword
                autoComplete="new-password"
                placeholder="••••••••"
                icon={Lock}
                maxLength={PASSWORD_MAX}
                value={field.state.value}
                onChange={field.handleChange}
                onBlur={field.handleBlur}
                error={fieldError(field.state.meta)}
              />
              {!fieldError(field.state.meta) && (
                <p className="ml-1 text-xs text-neutral-400">
                  {PASSWORD_MIN}–{PASSWORD_MAX} characters.
                </p>
              )}
            </div>
          )}
        </form.Field>

        <form.Subscribe selector={(state) => state.canSubmit}>
          {(canSubmit) => (
            <Button
              type="submit"
              disabled={isPending || !canSubmit}
              className="mt-2 h-14 w-full rounded-2xl bg-primary text-xs font-black uppercase tracking-[0.2em] text-white shadow-xl shadow-primary/20 transition-all hover:bg-primary/90 active:scale-[0.98] disabled:opacity-50"
            >
              {isPending ? t("auth.creatingShort") : t("auth.signUp")}
            </Button>
          )}
        </form.Subscribe>

        <AnimatePresence>
          {serverError && (
            <motion.div
              role="alert"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-center"
            >
              <p className="text-sm font-semibold text-red-300">{serverError}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </form>
    </AuthShell>
  );
};

export default RegisterForm;
