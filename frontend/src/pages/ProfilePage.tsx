import { KeyRound, Mail, Save, ShieldCheck, UserRound } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";

import { userService } from "../services/userService";
import { useAuth } from "../shared/auth/useAuth";
import { supabase } from "../shared/auth/supabase";

type Message = {
  tone: "success" | "error";
  text: string;
};

const roleLabels = {
  admin: "Quản trị viên",
  manager: "Quản lý",
  staff: "Nhân viên",
};

function localDateInputValue(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function calculateAge(dateOfBirth: string | null, today = new Date()): number | null {
  if (!dateOfBirth) return null;

  const [yearText, monthText, dayText] = dateOfBirth.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (!year || !month || !day) return null;

  let age = today.getFullYear() - year;
  const birthdayThisYear = new Date(today.getFullYear(), month - 1, day);
  if (today < birthdayThisYear) age -= 1;
  return age;
}

export function ProfilePage() {
  const { profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [profileMessage, setProfileMessage] = useState<Message | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<Message | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const age = calculateAge(dateOfBirth);

  useEffect(() => {
    setFullName(profile?.full_name ?? "");
    setDateOfBirth(profile?.date_of_birth ?? "");
  }, [profile]);

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileMessage(null);
    setIsSavingProfile(true);

    try {
      await userService.updateMe({
        fullName: fullName.trim() || null,
        dateOfBirth: dateOfBirth || null,
      });
      await refreshProfile();
      setProfileMessage({ tone: "success", text: "Đã cập nhật hồ sơ cá nhân." });
    } catch (caught) {
      setProfileMessage({
        tone: "error",
        text: caught instanceof Error ? caught.message : "Không thể cập nhật hồ sơ.",
      });
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordMessage(null);

    if (password.length < 6) {
      setPasswordMessage({ tone: "error", text: "Mật khẩu mới phải có ít nhất 6 ký tự." });
      return;
    }
    if (password !== confirmPassword) {
      setPasswordMessage({ tone: "error", text: "Xác nhận mật khẩu không khớp." });
      return;
    }

    setIsSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw new Error(error.message);
      setPassword("");
      setConfirmPassword("");
      setPasswordMessage({ tone: "success", text: "Đã đổi mật khẩu." });
    } catch (caught) {
      setPasswordMessage({
        tone: "error",
        text: caught instanceof Error ? caught.message : "Không thể đổi mật khẩu.",
      });
    } finally {
      setIsSavingPassword(false);
    }
  }

  return (
    <div className="space-y-6 animate-in">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-ink tracking-tight">
          Hồ sơ cá nhân
        </h1>
        <p className="mt-1 text-xs md:text-sm text-muted">
          Cập nhật thông tin cá nhân và bảo mật tài khoản của bạn.
        </p>
      </div>

      {!profile ? (
        <MessageBox tone="error">Không tìm thấy thông tin hồ sơ.</MessageBox>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <form
            className="xl:col-span-2 bg-white rounded-2xl border border-divider shadow-soft-md p-5 md:p-6 space-y-5"
            onSubmit={handleProfileSubmit}
          >
            <SectionTitle icon={<UserRound size={18} />} title="Thông tin tài khoản" />

            {profileMessage && (
              <MessageBox tone={profileMessage.tone}>{profileMessage.text}</MessageBox>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ReadonlyField icon={<Mail size={16} />} label="Email" value={profile.email ?? ""} />
              <ReadonlyField
                icon={<ShieldCheck size={16} />}
                label="Vai trò"
                value={roleLabels[profile.role]}
              />
            </div>

            <label className="block text-sm font-medium text-ink/80">
              Họ và tên
              <input
                autoComplete="name"
                className="mt-1 h-10 w-full rounded-lg border border-divider px-3 text-sm outline-none transition focus:ring-2 focus:ring-brand-400"
                onChange={(event) => setFullName(event.target.value)}
                type="text"
                value={fullName}
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 md:items-end">
              <label className="block text-sm font-medium text-ink/80">
                Ngày sinh
                <input
                  className="mt-1 h-10 w-full rounded-lg border border-divider px-3 text-sm outline-none transition focus:ring-2 focus:ring-brand-400"
                  max={localDateInputValue(new Date())}
                  onChange={(event) => setDateOfBirth(event.target.value)}
                  type="date"
                  value={dateOfBirth}
                />
              </label>
              <div className="rounded-lg border border-divider bg-canvas px-4 py-2.5 text-sm text-muted">
                <span className="font-semibold text-ink">Tuổi:</span>{" "}
                {age === null ? "Chưa có" : `${age} tuổi`}
              </div>
            </div>

            <button
              className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 text-sm font-bold text-white shadow-md shadow-brand-500/20 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isSavingProfile}
              type="submit"
            >
              <Save size={18} />
              {isSavingProfile ? "Đang lưu..." : "Lưu hồ sơ"}
            </button>
          </form>

          <form
            className="bg-white rounded-2xl border border-divider shadow-soft-md p-5 md:p-6 space-y-5"
            onSubmit={handlePasswordSubmit}
          >
            <SectionTitle icon={<KeyRound size={18} />} title="Đổi mật khẩu" />

            {passwordMessage && (
              <MessageBox tone={passwordMessage.tone}>{passwordMessage.text}</MessageBox>
            )}

            <label className="block text-sm font-medium text-ink/80">
              Mật khẩu mới
              <input
                autoComplete="new-password"
                className="mt-1 h-10 w-full rounded-lg border border-divider px-3 text-sm outline-none transition focus:ring-2 focus:ring-brand-400"
                minLength={6}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                value={password}
              />
            </label>

            <label className="block text-sm font-medium text-ink/80">
              Xác nhận mật khẩu mới
              <input
                autoComplete="new-password"
                className="mt-1 h-10 w-full rounded-lg border border-divider px-3 text-sm outline-none transition focus:ring-2 focus:ring-brand-400"
                minLength={6}
                onChange={(event) => setConfirmPassword(event.target.value)}
                type="password"
                value={confirmPassword}
              />
            </label>

            <button
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 text-sm font-bold text-white transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isSavingPassword}
              type="submit"
            >
              <KeyRound size={18} />
              {isSavingPassword ? "Đang đổi..." : "Đổi mật khẩu"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function SectionTitle({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-brand-500">{icon}</span>
      <h2 className="font-bold text-ink">{title}</h2>
    </div>
  );
}

function ReadonlyField({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="text-sm">
      <p className="mb-1 font-medium text-ink/80">{label}</p>
      <div className="flex h-10 items-center gap-2 rounded-lg border border-divider bg-canvas px-3 text-muted">
        <span className="text-disabled">{icon}</span>
        <span className="truncate">{value || "Chưa có"}</span>
      </div>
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
    <p
      className={`rounded-lg border px-3 py-2 text-sm ${classes}`}
      role={tone === "success" ? "status" : "alert"}
    >
      {children}
    </p>
  );
}
