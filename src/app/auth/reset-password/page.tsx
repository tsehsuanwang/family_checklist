"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";

// Forgot password, step 2: the email link opens this page and signs the
// parent in for a moment, so they can save a new password.
export default function ResetPasswordPage() {
  const router = useRouter();
  const [status, setStatus] = useState<"checking" | "ready" | "expired">("checking");
  const [password, setPassword] = useState("");
  const [passwordAgain, setPasswordAgain] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Supabase reads the link when it starts up; getSession waits for that.
    const checkLink = async () => {
      const { data } = await supabase.auth.getSession();
      setStatus(data.session ? "ready" : "expired");
    };
    checkLink();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Choose a longer password (at least 8 characters).");
      return;
    }
    if (password !== passwordAgain) {
      setError("The two passwords don't match.");
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      setError(
        error.code === "same_password"
          ? "That's your old password. Choose a new one."
          : /weak|short|least/i.test(error.message)
            ? "Choose a longer password (at least 8 characters)."
            : "Couldn't save the new password. Try the reset link again."
      );
      return;
    }
    router.push("/dashboard");
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-5 py-6 text-slate-900 sm:px-8">
      <div className="w-full max-w-md">
        <header className="mb-12 text-center">
          <div className="flex items-center justify-center gap-2.5 mb-4">
            <span className="brand-mark" aria-hidden="true">✓</span>
          </div>
          <h1 className="text-3xl font-black leading-tight text-slate-950">
            Kusuma App
          </h1>
          <p className="mt-2 text-sm text-slate-600">Choose a new password</p>
        </header>

        {status === "checking" && <p className="text-center text-slate-600">Loading...</p>}

        {status === "expired" && (
          <div className="space-y-6 text-center">
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              That reset link has expired or was already used. Ask for a new one.
            </div>
            <button
              type="button"
              onClick={() => router.push("/auth/login")}
              className="text-sm text-blue-600 hover:underline font-medium"
            >
              Back to log in
            </button>
          </div>
        )}

        {status === "ready" && (
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label htmlFor="new-password" className="block text-sm font-semibold mb-2 text-slate-700">
                New password
              </label>
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-4 py-3 border-2 border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 text-slate-900"
                placeholder="At least 8 characters"
              />
            </div>

            <div>
              <label htmlFor="new-password-again" className="block text-sm font-semibold mb-2 text-slate-700">
                New password again
              </label>
              <input
                id="new-password-again"
                type="password"
                autoComplete="new-password"
                value={passwordAgain}
                onChange={(e) => setPasswordAgain(e.target.value)}
                required
                className="w-full px-4 py-3 border-2 border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 text-slate-900"
                placeholder="••••••••"
              />
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {loading ? "Saving..." : "Save New Password"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
