import { Check, ClipboardCopy, KeyRound } from "lucide-react";
import { useMemo, useState } from "react";

import { AppModal } from "./AppModal";

export type CredentialShareData = {
  email: string;
  password: string;
  changePasswordUrl: string;
};

export function CredentialShareModal({
  credentials,
  onClose,
}: {
  credentials: CredentialShareData;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const copyText = useMemo(
    () => [
      `Email: ${credentials.email}`,
      `Mật khẩu tạm thời: ${credentials.password}`,
      `Link đổi mật khẩu: ${credentials.changePasswordUrl}`,
    ].join("\n"),
    [credentials],
  );

  async function copyCredentials() {
    await navigator.clipboard?.writeText(copyText);
    setCopied(true);
  }

  return (
    <AppModal
      icon={<KeyRound size={18} />}
      onClose={onClose}
      size="md"
      subtitle="Gửi thông tin này cho người dùng. Sau khi đăng nhập, họ sẽ được yêu cầu đổi mật khẩu."
      title="Thông tin đăng nhập tạm thời"
    >
      <div className="space-y-4">
        <ReadonlyCredential label="Email" value={credentials.email} />
        <ReadonlyCredential label="Mật khẩu tạm thời" value={credentials.password} />
        <ReadonlyCredential label="Link đổi mật khẩu" value={credentials.changePasswordUrl} />

        <button
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 text-sm font-bold text-white shadow-md shadow-brand-500/20 transition hover:bg-brand-700"
          onClick={() => void copyCredentials()}
          type="button"
        >
          {copied ? <Check size={18} /> : <ClipboardCopy size={18} />}
          {copied ? "Đã copy" : "Copy thông tin đăng nhập"}
        </button>
      </div>
    </AppModal>
  );
}

function ReadonlyCredential({ label, value }: { label: string; value: string }) {
  return (
    <label className="block text-sm font-medium text-ink/80">
      {label}
      <input
        className="mt-1 h-10 w-full rounded-lg border border-divider bg-canvas px-3 text-sm text-ink outline-none"
        readOnly
        value={value}
      />
    </label>
  );
}
