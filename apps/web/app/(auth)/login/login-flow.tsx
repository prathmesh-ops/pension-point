"use client";

import type {
  LoginResponse,
  LoginStatus,
  MfaEnrolmentDone,
  MfaEnrolmentStart,
  TenantStatus,
} from "@pp/shared";
import { Button, ErrorSummary, Field, Input, cn } from "@pp/ui";
import { ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { LanguageToggle } from "../../../components/language-toggle";
import { PasswordInput } from "../../../components/password-input";
import { api } from "../../../lib/api-client";

type Step =
  | { kind: "checking" }
  | { kind: "credentials" }
  | { kind: "mfa"; recovery: boolean }
  | { kind: "enrol"; setup: MfaEnrolmentStart | null }
  | { kind: "recovery-codes"; codes: string[]; then: LoginStatus }
  | { kind: "password" }
  | { kind: "step-up" }
  | { kind: "invite" };

export interface LoginTenantInfo {
  code: string;
  productName: string;
  logoSrc?: string | undefined;
  status: TenantStatus;
}

export interface LoginFlowProps {
  tenant: LoginTenantInfo;
  next: string;
  /** Set by the staff layout when the session owes a password change or MFA step-up. */
  initial?: "password" | "step-up" | "expired" | "invite";
}

interface DemoRoleCard {
  key: "admin" | "sanction" | "clerk" | "hod";
  initials: string;
  toneClass: string;
  username: string;
  personName: string;
  titleKey: "adminTitle" | "sanctionTitle" | "clerkTitle" | "hodTitle";
  descKey: "adminDesc" | "sanctionDesc" | "clerkDesc" | "hodDesc";
}

function demoRolesForTenant(code: string): DemoRoleCard[] {
  const upper = code.toUpperCase();
  const lower = (code || "tmc").toLowerCase();
  if (upper === "KMC") {
    return [
      {
        key: "admin",
        initials: "OA",
        toneClass: "bg-violet-500 text-white",
        username: "kmc.admin",
        personName: "onPoint Admin",
        titleKey: "adminTitle",
        descKey: "adminDesc",
      },
      {
        key: "sanction",
        initials: "AJ",
        toneClass: "bg-amber-400 text-ink",
        username: "kmc.cao",
        personName: "A. Jadhav",
        titleKey: "sanctionTitle",
        descKey: "sanctionDesc",
      },
      {
        key: "clerk",
        initials: "RK",
        toneClass: "bg-sky-400 text-ink",
        username: "kmc.clerk",
        personName: "R. Kamble",
        titleKey: "clerkTitle",
        descKey: "clerkDesc",
      },
      {
        key: "hod",
        initials: "NP",
        toneClass: "bg-emerald-500 text-white",
        username: "kmc.depthead.health",
        personName: "N. Pawar",
        titleKey: "hodTitle",
        descKey: "hodDesc",
      },
    ];
  }
  return [
    {
      key: "admin",
      initials: "OA",
      toneClass: "bg-violet-500 text-white",
      username: `${lower}.admin`,
      personName: "onPoint Admin",
      titleKey: "adminTitle",
      descKey: "adminDesc",
    },
    {
      key: "sanction",
      initials: "MK",
      toneClass: "bg-amber-400 text-ink",
      username: `${lower}.cafo`,
      personName: "M. Kulkarni",
      titleKey: "sanctionTitle",
      descKey: "sanctionDesc",
    },
    {
      key: "clerk",
      initials: "SG",
      toneClass: "bg-sky-400 text-ink",
      username: upper === "TMC" ? "tmc.clerk.health" : `${lower}.clerk`,
      personName: "Snehal Gaikwad",
      titleKey: "clerkTitle",
      descKey: "clerkDesc",
    },
    {
      key: "hod",
      initials: "AD",
      toneClass: "bg-emerald-500 text-white",
      username: upper === "TMC" ? "tmc.hod.health" : `${lower}.hod`,
      personName: "Anil Deshpande",
      titleKey: "hodTitle",
      descKey: "hodDesc",
    },
  ];
}

/**
 * Staff sign-in (PP-0-2): split-screen tenant portal with non-LIVE demo role cards (username
 * pre-fill only; passwords are never bundled), password → (6-digit TOTP MFA / enrolment /
 * recovery) → optional forced password change → destination.
 */
export function LoginFlow({ tenant, next, initial }: LoginFlowProps) {
  const t = useTranslations();
  const router = useRouter();
  const tenantCode = tenant.code;
  const isLive = tenant.status === "LIVE";
  const demoRoles = !isLive ? demoRolesForTenant(tenantCode) : [];

  const [step, setStep] = useState<Step>(
    initial === "password"
      ? { kind: "password" }
      : initial === "step-up"
        ? { kind: "step-up" }
        : initial === "invite"
          ? { kind: "invite" }
          : { kind: "checking" },
  );
  const [username, setUsername] = useState("");
  const [selectedRoleKey, setSelectedRoleKey] = useState<DemoRoleCard["key"] | null>(null);
  const [error, setError] = useState<string | null>(
    initial === "expired" ? t("login.sessionEnded") : null,
  );
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const selectedRole = demoRoles.find((r) => r.key === selectedRoleKey) ?? null;

  const done = () => {
    router.replace(next);
    router.refresh();
  };

  // A still-valid refresh cookie means the access token simply expired: go straight back.
  useEffect(() => {
    if (step.kind !== "checking") return;
    let cancelled = false;
    void api(tenantCode, "/auth/refresh", { method: "POST" })
      .then((r) => {
        if (cancelled) return;
        const code = (r.body as { code?: string } | null)?.code;
        if (r.ok || r.status === 204 || code === "auth.refreshRace") done();
        else setStep({ kind: "credentials" });
      })
      .catch(() => !cancelled && setStep({ kind: "credentials" }));
    return () => {
      cancelled = true;
    };
  }, []);

  // Move focus to each new step's heading for keyboard and screen-reader users.
  useEffect(() => {
    if (step.kind !== "checking") heading.current?.focus();
  }, [step.kind]);

  function messageOf(body: unknown): string {
    const key = (body as { message?: string } | null)?.message;
    return key && t.has(key) ? t(key) : t("errors.generic");
  }

  async function run<T>(fn: () => Promise<{ ok: boolean; status: number; body: T }>) {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (!r.ok) setError(messageOf(r.body));
      return r;
    } catch {
      setError(t("login.unavailable"));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function follow(status: LoginStatus) {
    switch (status) {
      case "OK":
        return done();
      case "MFA_REQUIRED":
        return setStep({ kind: "mfa", recovery: false });
      case "PASSWORD_CHANGE_REQUIRED":
        return setStep({ kind: "password" });
      case "MFA_ENROLMENT_REQUIRED": {
        setStep({ kind: "enrol", setup: null });
        const r = await run(() =>
          api<MfaEnrolmentStart>(tenantCode, "/auth/mfa/enrol/start", { method: "POST" }),
        );
        if (r?.ok) setStep({ kind: "enrol", setup: r.body });
        return;
      }
    }
  }

  async function onCredentials(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await run(() =>
      api<LoginResponse>(tenantCode, "/auth/login", {
        method: "POST",
        body: {
          username: String(f.get("username") ?? ""),
          password: String(f.get("password") ?? ""),
        },
      }),
    );
    if (r?.ok) await follow(r.body.status);
  }

  async function onMfa(e: FormEvent<HTMLFormElement>, recovery: boolean) {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get("code") ?? "").trim();
    const r = await run(() =>
      api<LoginResponse>(tenantCode, "/auth/mfa/verify", {
        method: "POST",
        body: recovery ? { recoveryCode: value } : { code: value },
      }),
    );
    if (r?.ok) await follow(r.body.status);
  }

  async function onEnrol(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") ?? "").trim();
    const r = await run(() =>
      api<MfaEnrolmentDone>(tenantCode, "/auth/mfa/enrol/confirm", {
        method: "POST",
        body: { code },
      }),
    );
    if (r?.ok)
      setStep({ kind: "recovery-codes", codes: r.body.recoveryCodes, then: r.body.status });
  }

  async function onPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const newPassword = String(f.get("newPassword") ?? "");
    if (newPassword !== String(f.get("confirmPassword") ?? "")) {
      setError(t("login.passwordMismatch"));
      return;
    }
    const r = await run(() =>
      api(tenantCode, "/auth/password", {
        method: "POST",
        body: { currentPassword: String(f.get("currentPassword") ?? ""), newPassword },
      }),
    );
    if (r?.ok) done();
  }

  async function onInvite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const token = window.location.hash.slice(1);
    if (!token) {
      setError(t("login.inviteMissing"));
      return;
    }
    const f = new FormData(e.currentTarget);
    const password = String(f.get("newPassword") ?? "");
    if (password !== String(f.get("confirmPassword") ?? "")) {
      setError(t("login.passwordMismatch"));
      return;
    }
    const r = await run(() =>
      api<LoginResponse>(tenantCode, "/auth/invites/accept", {
        method: "POST",
        body: { token, password },
      }),
    );
    if (r?.ok) {
      // The link is spent: drop the token from the address bar and history.
      window.history.replaceState(null, "", window.location.pathname);
      await follow(r.body.status);
    }
  }

  async function onStepUp() {
    await run(() => api(tenantCode, "/auth/logout", { method: "POST" }));
    setError(null);
    setStep({ kind: "credentials" });
  }

  const errorBox = error ? (
    <ErrorSummary
      title={t("login.errorTitle")}
      errors={[{ fieldId: "login-step", message: error }]}
    />
  ) : null;

  const frame = (title: string, intro: ReactNode, body: ReactNode) => (
    <section id="login-step" className="flex flex-col gap-5" aria-busy={busy || undefined}>
      <div className="flex flex-col gap-1.5">
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-2xl font-bold tracking-tight text-ink outline-none"
        >
          {title}
        </h1>
        {intro ? <p className="text-sm text-ink-muted sm:text-base">{intro}</p> : null}
      </div>
      {errorBox}
      {body}
    </section>
  );

  const renderStep = () => {
    switch (step.kind) {
      case "checking":
        return (
          <p role="status" className="text-base text-ink-muted">
            {t("login.working")}
          </p>
        );

      case "credentials":
        return frame(
          t("login.title"),
          selectedRole
            ? t("login.signingInAs", {
                role: t(`login.demoRole.${selectedRole.titleKey}`),
                name: selectedRole.personName,
              })
            : t("login.subtitle", { tenant: tenant.productName }),
          <form className="flex flex-col gap-4" onSubmit={onCredentials} noValidate>
            <Field label={t("login.username")} required>
              <Input
                name="username"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setSelectedRoleKey(null);
                }}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
              />
            </Field>
            <Field label={t("login.password")} required>
              <PasswordInput name="password" autoComplete="current-password" required />
            </Field>
            <Button type="submit" disabled={busy} className="mt-1 h-11 w-full">
              {busy ? t("login.working") : t("login.submit")}
            </Button>
          </form>,
        );

      case "mfa":
        return frame(
          step.recovery ? t("login.mfaTitle") : t("login.mfaVerifyTitle"),
          step.recovery ? t("login.recoveryHint") : t("login.mfaHint"),
          <form
            key={String(step.recovery)}
            className="flex flex-col gap-4"
            onSubmit={(e) => onMfa(e, step.recovery)}
            noValidate
          >
            {step.recovery ? (
              <Field label={t("login.recoveryCode")} required>
                <Input
                  name="code"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                />
              </Field>
            ) : (
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-ink">{t("login.code")}</span>
                <OtpInput name="code" digitLabel={(i) => t("login.otpDigit", { index: i })} />
              </div>
            )}
            <Button type="submit" disabled={busy} className="mt-1 h-11 w-full">
              {busy
                ? t("login.working")
                : step.recovery
                  ? t("login.verify")
                  : t("login.verifyContinue")}
            </Button>
            {!step.recovery ? (
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full"
                onClick={() => {
                  setError(null);
                  setStep({ kind: "credentials" });
                }}
              >
                <ChevronLeft aria-hidden className="size-4" />
                {t("login.useDifferentRole")}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="link"
              onClick={() => setStep({ kind: "mfa", recovery: !step.recovery })}
            >
              {step.recovery ? t("login.useCode") : t("login.useRecovery")}
            </Button>
          </form>,
        );

      case "enrol":
        return frame(
          t("login.enrolTitle"),
          t("login.enrolIntro"),
          step.setup ? (
            <form className="flex flex-col gap-4" onSubmit={onEnrol} noValidate>
              <p className="text-base text-ink">{t("login.enrolScan")}</p>
              <img
                src={step.setup.qrDataUrl}
                alt=""
                width={200}
                height={200}
                className="self-center rounded-md border border-line bg-white p-2"
              />
              <p className="text-sm text-ink-muted">
                {t("login.enrolManual")}{" "}
                <code className="break-all font-mono text-ink">{step.setup.secret}</code>
              </p>
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-ink">{t("login.enrolConfirm")}</span>
                <OtpInput name="code" digitLabel={(i) => t("login.otpDigit", { index: i })} />
              </div>
              <Button type="submit" disabled={busy} className="h-11 w-full">
                {busy ? t("login.working") : t("login.enrolSubmit")}
              </Button>
            </form>
          ) : (
            <p role="status" className="text-base text-ink-muted">
              {t("login.working")}
            </p>
          ),
        );

      case "recovery-codes":
        return (
          <RecoveryCodes
            codes={step.codes}
            onContinue={() => follow(step.then)}
            headingRef={heading}
          />
        );

      case "password":
        return frame(
          t("login.passwordTitle"),
          t("login.passwordIntro"),
          <form className="flex flex-col gap-4" onSubmit={onPassword} noValidate>
            <Field label={t("login.currentPassword")} required>
              <PasswordInput name="currentPassword" autoComplete="current-password" required />
            </Field>
            <Field label={t("login.newPassword")} hint={t("login.passwordRules")} required>
              <PasswordInput name="newPassword" autoComplete="new-password" required />
            </Field>
            <Field label={t("login.confirmPassword")} required>
              <PasswordInput name="confirmPassword" autoComplete="new-password" required />
            </Field>
            <Button type="submit" disabled={busy} className="h-11 w-full">
              {busy ? t("login.working") : t("login.passwordSubmit")}
            </Button>
          </form>,
        );

      case "invite":
        return frame(
          t("login.inviteTitle"),
          t("login.inviteIntro"),
          <form className="flex flex-col gap-4" onSubmit={onInvite} noValidate>
            <Field label={t("login.newPassword")} hint={t("login.passwordRules")} required>
              <PasswordInput name="newPassword" autoComplete="new-password" required />
            </Field>
            <Field label={t("login.confirmPassword")} required>
              <PasswordInput name="confirmPassword" autoComplete="new-password" required />
            </Field>
            <Button type="submit" disabled={busy} className="h-11 w-full">
              {busy ? t("login.working") : t("login.inviteSubmit")}
            </Button>
          </form>,
        );

      case "step-up":
        return frame(
          t("login.stepUpTitle"),
          t("login.stepUpIntro"),
          <Button type="button" onClick={onStepUp} disabled={busy} className="h-11 w-full">
            {t("login.stepUpSubmit")}
          </Button>,
        );
    }
  };

  const showRoleCards = !isLive && step.kind === "credentials";

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative flex flex-col justify-between gap-8 bg-brand bg-gradient-to-br from-brand via-brand to-brand-2 px-6 py-8 text-on-brand sm:px-10 lg:px-12 lg:py-10">
        <div className="flex items-center gap-3">
          {tenant.logoSrc ? (
            <img
              src={tenant.logoSrc}
              alt=""
              width={44}
              height={44}
              className="size-11 shrink-0 rounded-xl bg-white object-contain p-1 shadow-sm"
            />
          ) : null}
          <div className="min-w-0">
            <p className="truncate text-base font-bold leading-tight text-on-brand sm:text-lg">
              {tenant.productName}
            </p>
            <p className="truncate text-xs text-on-brand/75">{t("login.staffPortal")}</p>
          </div>
        </div>

        <div className="my-auto flex flex-col gap-5 py-2">
          {showRoleCards ? (
            <>
              <div className="flex flex-col gap-1.5">
                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  {t("login.demoRolesTitle")}
                </h2>
                <p className="max-w-lg text-sm text-on-brand/80">{t("login.demoRolesIntro")}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {demoRoles.map((role) => {
                  const selected = selectedRoleKey === role.key;
                  return (
                    <button
                      key={role.key}
                      type="button"
                      onClick={() => {
                        setSelectedRoleKey(role.key);
                        setUsername(role.username);
                        setError(null);
                      }}
                      className={cn(
                        "flex flex-col gap-2 rounded-xl border p-4 text-left transition",
                        selected
                          ? "border-accent bg-white/15 shadow-md ring-1 ring-accent"
                          : "border-white/20 bg-white/8 hover:border-white/40 hover:bg-white/12",
                      )}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          aria-hidden
                          className={cn(
                            "grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold",
                            role.toneClass,
                          )}
                        >
                          {role.initials}
                        </span>
                        <span className="text-base font-bold text-on-brand">
                          {t(`login.demoRole.${role.titleKey}`)}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-on-brand/95">
                        {role.personName} ·{" "}
                        <span className="font-mono opacity-85">{role.username}</span>
                      </p>
                      <p className="text-xs leading-relaxed text-on-brand/75">
                        {t(`login.demoRole.${role.descKey}`)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex max-w-md flex-col gap-2">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {t("login.portalSummaryTitle")}
              </h2>
              <p className="text-sm leading-relaxed text-on-brand/80">{t("login.portalSummary")}</p>
            </div>
          )}
        </div>

        <p className="text-xs text-on-brand/70">{t("login.securityFooter")}</p>
      </aside>

      <main className="flex flex-col bg-canvas px-6 py-6 sm:px-10">
        <div className="flex items-center justify-end gap-3">
          {!isLive ? (
            <span
              role="status"
              className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold tracking-wide text-on-accent"
            >
              {t("common.draftSample")}
            </span>
          ) : null}
          <LanguageToggle />
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
            {renderStep()}
          </div>
        </div>
      </main>
    </div>
  );
}

const OTP_LENGTH = 6;

/** Six-box numeric OTP input that submits a combined value under `name`. */
function OtpInput({ name, digitLabel }: { name: string; digitLabel: (index: number) => string }) {
  const [digits, setDigits] = useState<string[]>(Array<string>(OTP_LENGTH).fill(""));
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    refs.current[0]?.focus();
  }, []);

  const setAt = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      setDigits((prev) => prev.map((d, i) => (i === index ? "" : d)));
      return;
    }
    if (clean.length > 1) {
      const next = [...digits];
      for (let k = 0; k < clean.length && index + k < OTP_LENGTH; k++) {
        next[index + k] = clean[k]!;
      }
      setDigits(next);
      refs.current[Math.min(OTP_LENGTH - 1, index + clean.length)]?.focus();
      return;
    }
    setDigits((prev) => prev.map((d, i) => (i === index ? clean : d)));
    if (index < OTP_LENGTH - 1) refs.current[index + 1]?.focus();
  };

  const onKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      refs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      refs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      e.preventDefault();
      refs.current[index + 1]?.focus();
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!text) return;
    e.preventDefault();
    const next = Array<string>(OTP_LENGTH).fill("");
    for (let i = 0; i < text.length; i++) next[i] = text[i]!;
    setDigits(next);
    refs.current[Math.min(OTP_LENGTH - 1, text.length)]?.focus();
  };

  return (
    <div className="flex items-center gap-2 sm:gap-2.5">
      <input type="hidden" name={name} value={digits.join("")} />
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          value={digit}
          aria-label={digitLabel(i + 1)}
          onChange={(e) => setAt(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={onPaste}
          className="tabular h-12 w-11 rounded-xl border border-line-strong bg-surface text-center text-xl font-bold text-ink shadow-xs transition focus:border-brand focus:outline-none sm:w-12"
        />
      ))}
    </div>
  );
}

function RecoveryCodes({
  codes,
  onContinue,
  headingRef,
}: {
  codes: string[];
  onContinue: () => void;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const t = useTranslations("login");
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-ink outline-none">
          {t("recoveryTitle")}
        </h1>
        <p className="text-base text-ink-muted">{t("recoveryIntro")}</p>
      </div>
      <ul className="grid grid-cols-2 gap-2 rounded-md border border-line bg-sunken p-4 font-mono text-base">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        onClick={() =>
          void navigator.clipboard.writeText(codes.join("\n")).then(() => setCopied(true))
        }
      >
        {copied ? t("copied") : t("copy")}
      </Button>
      <label className="flex min-h-11 items-center gap-3 text-base text-ink">
        <input
          type="checkbox"
          className="size-5"
          checked={saved}
          onChange={(e) => setSaved(e.target.checked)}
        />
        {t("recoverySaved")}
      </label>
      <Button type="button" disabled={!saved} onClick={onContinue}>
        {t("continue")}
      </Button>
    </section>
  );
}
