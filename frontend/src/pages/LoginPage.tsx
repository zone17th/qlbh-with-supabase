import { LogIn } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";

import { LogoIcon } from "../components/LogoIcon";
import { getFirstAllowedPath } from "../routes/routes";
import { useAuth } from "../shared/auth/useAuth";

type LoginLocationState = {
  from?: {
    pathname?: string;
  };
};

export function LoginPage() {
  const { login, profile, user } = useAuth();
  const location = useLocation();
  const from = (location.state as LoginLocationState | null)?.from?.pathname;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await login(email, password);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Dang nhap that bai");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (user) {
    return <Navigate replace to={from ?? getFirstAllowedPath(profile)} />;
  }

  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center px-4 py-10 text-ink">
      <form
        className="w-full max-w-sm space-y-5 rounded-lg border border-divider bg-white p-6 shadow-sm"
        onSubmit={handleSubmit}
      >
        <div className="flex items-center gap-3">
          <LogoIcon className="shrink-0 drop-shadow-md" size={40} />
          <div>
            <h1 className="text-xl font-bold leading-tight">Dang nhap</h1>
            <p className="text-sm text-muted">MiniSello</p>
          </div>
        </div>

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <label className="block text-sm font-medium text-ink/80">
          Email
          <input
            autoComplete="email"
            className="mt-1 h-10 w-full rounded-lg border border-divider px-3 text-sm outline-none transition focus:ring-2 focus:ring-brand-400"
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
        </label>

        <label className="block text-sm font-medium text-ink/80">
          Mat khau
          <input
            autoComplete="current-password"
            className="mt-1 h-10 w-full rounded-lg border border-divider px-3 text-sm outline-none transition focus:ring-2 focus:ring-brand-400"
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
        </label>

        <button
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-bold text-white shadow-md shadow-brand-500/20 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isSubmitting}
          type="submit"
        >
          <LogIn size={18} />
          Dang nhap
        </button>

        <p className="text-center text-sm text-muted">
          Chua co tai khoan?{" "}
          <Link className="font-bold text-brand-700 hover:text-brand-600" to="/register">
            Dang ky
          </Link>
        </p>
      </form>
    </main>
  );
}
