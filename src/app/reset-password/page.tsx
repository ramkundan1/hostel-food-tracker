"use client";

import Brand from "@/components/Brand";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import PasswordInput from "@/components/PasswordInput";
import { checkPasswordStrength, PASSWORD_HINT } from "@/lib/passwordRules";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!token) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
        This link is missing its reset token. Go back to the login page and
        request a new password reset link.
      </div>
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");

    const strength = checkPasswordStrength(password);

    if (!strength.ok) {
      setError(strength.error);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }

    setLoading(true);

    const response = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ token, password }),
    });

    const data = await response.json();

    setLoading(false);

    if (!response.ok) {
      setError(data.error ?? "Something went wrong.");
      return;
    }

    setSuccess(true);

    setTimeout(() => {
      router.push("/login");
    }, 2500);
  }

  if (success) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
        Password updated. Taking you to the login page...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <PasswordInput
          value={password}
          onChange={setPassword}
          placeholder="New password"
          autoComplete="new-password"
          minLength={8}
        />
        <p className="mt-1.5 text-xs text-slate-400">{PASSWORD_HINT}</p>
      </div>

      <PasswordInput
        value={confirmPassword}
        onChange={setConfirmPassword}
        placeholder="Confirm new password"
        autoComplete="new-password"
        minLength={8}
      />

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}

          {error.toLowerCase().includes("expired") ||
          error.toLowerCase().includes("invalid") ? (
            <Link
              href="/login"
              className="mt-2 block font-medium text-blue-600 underline"
            >
              Back to login to request a new link
            </Link>
          ) : null}
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-full bg-blue-600 px-5 py-3 font-semibold text-white transition-all hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50"
      >
        {loading ? "Please wait..." : "Update Password"}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-6 text-slate-900">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_6px_16px_-4px_rgba(37,99,235,0.08)]">
        <Brand />

        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight">
          Choose a new password
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Pick something you'll remember this time.
        </p>

        <div className="mt-8">
          <Suspense fallback={null}>
            <ResetPasswordForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
