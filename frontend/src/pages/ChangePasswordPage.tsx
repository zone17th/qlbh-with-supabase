import { KeyRound } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";

import { PasswordInput } from "../components/PasswordInput";
import { userService } from "../services/userService";
import { useAuth } from "../shared/auth/useAuth";

type Message = {
  tone: "success" | "error";
  text: string;
};

export function ChangePasswordPage() {
  const { profile, refreshProfile } = useAuth();
  const [searchParams] = useSearchParams();
  const setupToken = searchParams.get("token")?.trim() ?? "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState<Message | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  if (!setupToken && profile && !profile.must_change_password) {
    return <Navigate replace to="/" />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    if (password.length < 6) {
      setMessage({ tone: "error", text: "Mật khẩu mới phải có ít nhất 6 ký tự." });
      return;
    }
    if (password !== confirmPassword) {
      setMessage({ tone: "error", text: "Xác nhận mật khẩu không khớp." });
      return;
    }

    setIsSaving(true);
    try {
      if (setupToken) {
        await userService.completePasswordSetup(setupToken, password);
      } else {
        await userService.changeMyPassword(password);
        await refreshProfile();
      }
      setPassword("");
      setConfirmPassword("");
      setMessage({ tone: "success", text: "Đã đổi mật khẩu." });
    } catch (caught) {
      setMessage({
        tone: "error",
        text: caught instanceof Error ? caught.message : "Không thể đổi mật khẩu.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6 animate-in">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-ink tracking-tight">
          Đổi mật khẩu
        </h1>
        <p className="mt-1 text-xs md:text-sm text-muted">
          Tài khoản đang dùng mật khẩu tạm thời. Vui lòng đặt mật khẩu mới để tiếp tục.
        </p>
      </div>

      <form
        className="bg-white rounded-2xl border border-divider shadow-soft-md p-5 md:p-6 space-y-5"
        onSubmit={handleSubmit}
      >
        <div className="flex items-center gap-2">
          <span className="text-brand-500"><KeyRound size={18} /></span>
          <h2 className="font-bold text-ink">Mật khẩu mới</h2>
        </div>

        {message && <MessageBox tone={message.tone}>{message.text}</MessageBox>}

        <PasswordInput
          autoComplete="new-password"
          label="Mật khẩu mới"
          minLength={6}
          onChange={(event) => setPassword(event.target.value)}
          required
          value={password}
        />

        <PasswordInput
          autoComplete="new-password"
          label="Xác nhận mật khẩu mới"
          minLength={6}
          onChange={(event) => setConfirmPassword(event.target.value)}
          required
          value={confirmPassword}
        />

        <button
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 text-sm font-bold text-white shadow-md shadow-brand-500/20 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isSaving}
          type="submit"
        >
          <KeyRound size={18} />
          {isSaving ? "Đang đổi..." : "Đổi mật khẩu"}
        </button>
      </form>
    </div>
  );
}

function MessageBox({
  children,
  tone,
}: {
  children: ReactNode;
  tone: "success" | "error";
}) {
  const classes =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-red-200 bg-red-50 text-red-700";

  return (
    <p className={`rounded-lg border px-3 py-2 text-sm ${classes}`} role={tone === "success" ? "status" : "alert"}>
      {children}
    </p>
  );
}
