"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, Mail, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import VerifyOtpModal from "@/components/Authentication/VerifyOtpModal";
import { Button } from "@/components/ui/button";
import { loginAction } from "@/app/login/_actions";
import { useCurrentUserCache } from "@/hooks/useCurrentUser";
import { getFirstError } from "@/lib/getFirstError";
import { getPostLoginRedirect } from "@/lib/safeRedirect";
import { ILoginPayload, loginZodSchema } from "@/zod/auth.validation";
import AuthField from "./AuthField";
import AuthShell from "./AuthShell";
import { useT } from "@/i18n/I18nProvider";

const isEmailNotVerified = (message?: string) => /not\s+verified/i.test(message ?? "");

const LoginForm = () => {
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const router = useRouter();
  const { setUser } = useCurrentUserCache();
  const t = useT();

  const { mutateAsync, isPending } = useMutation({
    mutationFn: (payload: ILoginPayload) => loginAction(payload),
  });

  const form = useForm({
    defaultValues: { email: "", password: "" },
    onSubmit: async ({ value }) => {
      setServerError(null);
      const toastId = toast.loading(t("auth.verifying"));

      try {
        const res = await mutateAsync(value);

        if (!res.success) {
          if (res.statusCode === 403 || isEmailNotVerified(res.message)) {
            toast.info(t("auth.verifyEmail"), { id: toastId });
            setVerifyEmail(value.email);
            return;
          }
          setServerError(res.message || t("auth.loginFailed"));
          toast.error(res.message || t("auth.loginFailed"), { id: toastId });
          return;
        }

        const { user } = res.data;
        setUser(user);
        toast.success(t("auth.welcomeBack", { name: user.name }), { id: toastId });

        // Read the redirect param at submit time (no useSearchParams → page stays fully prerendered).
        const redirectParam = new URLSearchParams(window.location.search).get("redirect");
        router.replace(getPostLoginRedirect(redirectParam, user.role));
        router.refresh();
      } catch {
        setServerError(t("auth.unexpected"));
        toast.error(t("auth.unexpectedShort"), { id: toastId });
      }
    },
  });

  return (
    <AuthShell
      title={t("auth.signIn")}
      subtitle={t("auth.signInSubtitle")}
      aside={{
        icon: ShieldCheck,
        heading: (
          <>
            {t("auth.loginHeading1")} <br /> <span className="text-primary-light">{t("auth.loginHeading2")}</span>
          </>
        ),
        text: t("auth.loginAsideText"),
        ctaHint: t("auth.newHere"),
        ctaLabel: t("auth.createAccount"),
        ctaHref: "/register",
      }}
      footer={
        <p className="text-center text-sm font-medium text-neutral-300 md:hidden">
          {t("auth.noAccount")}{" "}
          <Link href="/register" className="font-bold text-primary-light underline-offset-2 hover:underline">
            {t("auth.signUp")}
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
            const redirectParam = new URLSearchParams(window.location.search).get("redirect");
            router.replace(getPostLoginRedirect(redirectParam, result.user.role));
            router.refresh();
            return;
          }
          toast.success(t("auth.emailVerified"));
        }}
      />

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
        className="space-y-5"
      >
        <form.Field
          name="email"
          validators={{
            onChange: ({ value }) => {
              const result = loginZodSchema.shape.email.safeParse(value);
              return result.success ? undefined : result.error.issues[0].message;
            },
          }}
        >
          {(field) => (
            <AuthField
              id="login-email"
              name={field.name}
              label={t("auth.email")}
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="name@company.com"
              icon={Mail}
              value={field.state.value}
              onChange={field.handleChange}
              onBlur={field.handleBlur}
              error={
                field.state.meta.isTouched && field.state.meta.errors.length > 0
                  ? getFirstError(field.state.meta.errors[0])
                  : undefined
              }
            />
          )}
        </form.Field>

        <form.Field
          name="password"
          validators={{
            onChange: ({ value }) => {
              const result = loginZodSchema.shape.password.safeParse(value);
              return result.success ? undefined : result.error.issues[0].message;
            },
          }}
        >
          {(field) => (
            <AuthField
              id="login-password"
              name={field.name}
              label={t("auth.password")}
              isPassword
              autoComplete="current-password"
              placeholder="••••••••"
              icon={Lock}
              value={field.state.value}
              onChange={field.handleChange}
              onBlur={field.handleBlur}
              labelAction={
                <Link
                  href="/forgot-password"
                  className="rounded text-xs font-bold text-primary-light hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  {t("auth.forgot")}
                </Link>
              }
              error={
                field.state.meta.isTouched && field.state.meta.errors.length > 0
                  ? getFirstError(field.state.meta.errors[0])
                  : undefined
              }
            />
          )}
        </form.Field>

        <form.Subscribe selector={(state) => state.canSubmit}>
          {(canSubmit) => (
            <Button
              type="submit"
              disabled={isPending || !canSubmit}
              className="h-14 w-full rounded-2xl bg-primary text-xs font-black uppercase tracking-[0.2em] text-white shadow-xl shadow-primary/20 transition-all hover:bg-primary/90 active:scale-[0.98] disabled:opacity-50"
            >
              {isPending ? t("auth.verifyingShort") : t("auth.signIn")}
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

export default LoginForm;
