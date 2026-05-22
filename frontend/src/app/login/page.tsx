"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login, isAuthenticated, isLoading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.push("/");
    }
  }, [isAuthenticated, isLoading, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Login failed");
      }

      const { token, _id, username: apiUsername, role: apiRole } = data;
      login(token, { id: _id, username: apiUsername, role: apiRole });
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  if (isLoading || isAuthenticated) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[var(--color-parchment)] flex items-center justify-center px-6 relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-0 w-96 h-96 bg-[var(--color-leather)]/5 rounded-full -translate-x-1/2 -translate-y-1/2 blur-3xl" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-[var(--color-gold)]/8 rounded-full translate-x-1/2 translate-y-1/2 blur-3xl" />
        <div className="absolute inset-0 opacity-[0.03] bg-[radial-gradient(circle_at_30%_20%,_var(--color-leather)_0.5px,_transparent_0.5px)] bg-[length:24px_24px]" />
      </div>

      {/* Theme Toggle */}
      <div className="absolute top-6 right-6">
        <button
          onClick={toggleTheme}
          className="theme-toggle"
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
          title={`Switch to ${theme === "light" ? "Midnight Reading" : "Warm Parchment"} mode`}
        >
          <span className="text-sm font-medium text-[var(--color-ink-muted)]">
            {theme === "light" ? "☀️" : "🌙"}
          </span>
          <div className="theme-toggle-track">
            <div className="theme-toggle-thumb" />
          </div>
          <span className="text-xs text-[var(--color-ink-faint)] hidden sm:inline">
            {theme === "light" ? "Light" : "Dark"}
          </span>
        </button>
      </div>

      <div className="w-full max-w-md relative z-10">
        {/* Brand */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-[var(--color-leather)] shadow-lg shadow-[var(--color-leather)]/20 mb-6">
            <span className="text-4xl font-display text-[var(--primary-foreground)]">B</span>
          </div>
          <h1 className="text-4xl font-display font-bold text-[var(--color-ink)] mb-2 tracking-tight">
            Bindr
          </h1>
          <p className="text-[var(--color-ink-muted)] text-sm font-medium tracking-wide">
            Read together, apart.
          </p>
        </div>

        {/* Card */}
        <div className="surface-elevated rounded-3xl p-8 shadow-xl shadow-[var(--color-leather)]/5">
          <div className="flex flex-col gap-2 mb-8 text-center">
            <p className="text-xs uppercase tracking-[0.3em] text-[var(--color-ink-faint)] font-medium">
              Welcome back
            </p>
            <h2 className="text-2xl font-display font-semibold text-[var(--color-ink)]">
              Sign In
            </h2>
            <p className="text-sm text-[var(--color-ink-muted)]">
              Enter your credentials to continue reading
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-[var(--color-ink-muted)] uppercase tracking-wide">
                Username
              </label>
              <input
                className="input-field"
                type="text"
                placeholder="Your username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-[var(--color-ink-muted)] uppercase tracking-wide">
                Password
              </label>
              <input
                className="input-field"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="button-primary w-full py-3 mt-2 text-base"
              disabled={loading}
            >
              {loading ? "Signing in..." : "Enter Library"}
            </button>
          </form>
        </div>

        <p className="text-center mt-8 text-xs text-[var(--color-ink-faint)]">
          A warm, intimate space for shared reading.
        </p>
      </div>
    </div>
  );
}
