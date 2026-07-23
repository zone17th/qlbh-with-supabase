import { KeyRound, RefreshCw, Save, ShieldCheck, UserPlus, Users } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useMemo, useState } from "react";

import { AppModal } from "../components/AppModal";
import { CredentialShareModal, type CredentialShareData } from "../components/CredentialShareModal";
import { DatePicker } from "../components/DatePicker";
import { MobileCreateFab } from "../components/MobileCreateFab";
import { PasswordInput } from "../components/PasswordInput";
import { userService } from "../services/userService";
import { canManageUsers, DEFAULT_STAFF_PERMISSIONS, type AppRole, type PermissionAction, type PermissionModule, type PermissionSet, type UserProfile } from "../shared/auth/permissions";
import { useAuth } from "../shared/auth/useAuth";
import { todayIsoDate } from "../utils/date";

type AssignableRole = Extract<AppRole, "manager" | "staff">;
type Message = { tone: "success" | "error"; text: string };
type ModalMode = "create" | "edit" | "reset" | null;

type PermissionOption = {
  module: PermissionModule;
  action: PermissionAction;
  label: string;
};

type PermissionGroup = {
  module: PermissionModule;
  title: string;
  options: PermissionOption[];
};

type UserForm = {
  email: string;
  password: string;
  fullName: string;
  dateOfBirth: string;
  role: AssignableRole;
  permissions: PermissionSet;
};

export const BUSINESS_PERMISSION_OPTIONS: PermissionOption[] = [
  { module: "catalog", action: "read", label: "Xem sản phẩm" },
  { module: "catalog", action: "create", label: "Thêm mới sản phẩm" },
  { module: "catalog", action: "update", label: "Cập nhật sản phẩm" },
  { module: "catalog", action: "delete", label: "Xóa sản phẩm" },
  { module: "inventory", action: "read", label: "Xem kho" },
  { module: "inventory", action: "import", label: "Nhập kho" },
  { module: "inventory", action: "export", label: "Xuất kho" },
  { module: "inventory", action: "update", label: "Cập nhật kho" },
  { module: "inventory", action: "delete", label: "Xóa tồn kho" },
  { module: "orders", action: "read", label: "Xem đơn hàng" },
  { module: "orders", action: "create", label: "Thêm mới đơn hàng" },
  { module: "orders", action: "update", label: "Cập nhật đơn hàng" },
  { module: "orders", action: "delete", label: "Xóa đơn hàng" },
  { module: "orders", action: "update_status", label: "Cập nhật trạng thái đơn" },
  { module: "orders", action: "restore_stock", label: "Hoàn kho" },
  { module: "shipping", action: "read", label: "Xem đơn vị giao hàng" },
  { module: "shipping", action: "create", label: "Thêm mới đơn vị giao hàng" },
  { module: "shipping", action: "update", label: "Cập nhật đơn vị giao hàng" },
  { module: "shipping", action: "delete", label: "Xóa đơn vị giao hàng" },
  { module: "sales", action: "read", label: "Xem bán hàng" },
  { module: "sales", action: "create", label: "Thêm mới giao dịch bán hàng" },
  { module: "sales", action: "update", label: "Cập nhật giao dịch bán hàng" },
  { module: "sales", action: "delete", label: "Xóa giao dịch bán hàng" },
  { module: "statistics", action: "read", label: "Xem thống kê" },
];

const PERMISSION_GROUP_DEFS: Array<Pick<PermissionGroup, "module" | "title">> = [
  { module: "catalog", title: "Sản phẩm" },
  { module: "inventory", title: "Kho" },
  { module: "orders", title: "Đơn hàng" },
  { module: "shipping", title: "Đơn vị giao hàng" },
  { module: "sales", title: "Bán hàng" },
  { module: "statistics", title: "Thống kê" },
];

export const PERMISSION_GROUPS: PermissionGroup[] = PERMISSION_GROUP_DEFS.map((group) => ({
  ...group,
  options: BUSINESS_PERMISSION_OPTIONS.filter((option) => option.module === group.module),
}));

const assignableRoles: AssignableRole[] = ["manager", "staff"];
const roleLabels: Record<AppRole, string> = {
  admin: "Quản trị viên",
  manager: "Quản lý",
  staff: "Nhân viên",
};
const PASSWORD_LOWER = "abcdefghijklmnopqrstuvwxyz";
const PASSWORD_UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const PASSWORD_DIGITS = "0123456789";
const PASSWORD_SPECIAL = "!@#$%^&*_-+=?";
const PASSWORD_ALPHABET = PASSWORD_LOWER + PASSWORD_UPPER + PASSWORD_DIGITS + PASSWORD_SPECIAL;

export const DEFAULT_USER_FORM: UserForm = {
  email: "",
  password: "",
  fullName: "",
  dateOfBirth: "",
  role: "staff",
  permissions: permissionsForRole("staff"),
};

export function canSelectRole(actorRole: AppRole, targetRole: AppRole): boolean {
  return targetRole !== "admin" && (actorRole === "admin" || actorRole === "manager");
}

export function permissionsForRole(role: AssignableRole): PermissionSet {
  if (role === "manager") {
    return BUSINESS_PERMISSION_OPTIONS.reduce<PermissionSet>((permissions, option) => {
      permissions[option.module] = [...(permissions[option.module] ?? []), option.action];
      return permissions;
    }, {});
  }
  return clonePermissionSet(DEFAULT_STAFF_PERMISSIONS);
}

export function generateStrongPassword(): string {
  const password = [
    randomChar(PASSWORD_LOWER),
    randomChar(PASSWORD_UPPER),
    randomChar(PASSWORD_DIGITS),
    randomChar(PASSWORD_SPECIAL),
    ...Array.from({ length: 8 }, () => randomChar(PASSWORD_ALPHABET)),
  ];
  return shuffle(password).join("");
}

export function UsersPage() {
  const { profile } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [createForm, setCreateForm] = useState<UserForm>(DEFAULT_USER_FORM);
  const [editForm, setEditForm] = useState<UserForm>(DEFAULT_USER_FORM);
  const [resetPassword, setResetPassword] = useState("");
  const [credentialShare, setCredentialShare] = useState<CredentialShareData | null>(null);
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const allowed = canManageUsers(profile);
  const actorRole = profile?.role ?? "staff";
  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedUserId) ?? null,
    [selectedUserId, users],
  );

  useEffect(() => {
    if (allowed) void loadUsers();
  }, [allowed]);

  useEffect(() => {
    if (!selectedUser) {
      setEditForm(DEFAULT_USER_FORM);
      return;
    }
    setEditForm(toUserForm(selectedUser));
  }, [selectedUser]);

  async function loadUsers() {
    setIsLoading(true);
    setMessage(null);
    try {
      setUsers(await userService.list());
    } catch (caught) {
      setMessage({ tone: "error", text: errorText(caught, "Không thể tải danh sách người dùng.") });
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setMessage(null);
    try {
      const createdUser = await userService.create(toUserInput(createForm, true));
      const temporaryPassword = createForm.password;
      setCreateForm(DEFAULT_USER_FORM);
      await loadUsers();
      setModalMode(null);
      setCredentialShare(buildCredentialShare(createdUser.email ?? createForm.email, temporaryPassword, createdUser.password_setup_token));
      setMessage({ tone: "success", text: "Đã thêm mới người dùng." });
    } catch (caught) {
      setMessage({ tone: "error", text: errorText(caught, "Không thể thêm mới người dùng.") });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedUser) return;
    setIsSaving(true);
    setMessage(null);
    try {
      await userService.update(selectedUser.id, toUserInput(editForm, false));
      await loadUsers();
      setModalMode(null);
      setMessage({ tone: "success", text: "Đã lưu phân quyền." });
    } catch (caught) {
      setMessage({ tone: "error", text: errorText(caught, "Không thể lưu phân quyền.") });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedUser) return;
    setIsSaving(true);
    setMessage(null);
    try {
      const temporaryPassword = resetPassword;
      const result = await userService.resetPassword(selectedUser.id, resetPassword);
      setResetPassword("");
      await loadUsers();
      setModalMode(null);
      setCredentialShare(buildCredentialShare(selectedUser.email ?? "", temporaryPassword, result.password_setup_token));
      setMessage({ tone: "success", text: "Đã reset mật khẩu." });
    } catch (caught) {
      setMessage({ tone: "error", text: errorText(caught, "Không thể reset mật khẩu.") });
    } finally {
      setIsSaving(false);
    }
  }

  function openCreateModal() {
    setCreateForm(DEFAULT_USER_FORM);
    setModalMode("create");
  }

  function openEditModal(user: UserProfile) {
    setSelectedUserId(user.id);
    setEditForm(toUserForm(user));
    setModalMode("edit");
  }

  function openResetPasswordModal(user: UserProfile) {
    setSelectedUserId(user.id);
    setResetPassword("");
    setModalMode("reset");
  }

  if (!allowed) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
        Không có quyền truy cập
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-ink tracking-tight">
            Quản lý người dùng
          </h1>
          <p className="mt-1 text-xs md:text-sm text-muted">
            Thêm mới tài khoản, cập nhật vai trò và phân quyền nghiệp vụ.
          </p>
        </div>
        <button className="hidden h-11 items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 text-sm font-bold text-white shadow-md shadow-brand-500/20 transition hover:bg-brand-700 sm:inline-flex sm:w-56" onClick={openCreateModal} type="button">
          <UserPlus size={18} />
          Thêm mới người dùng
        </button>
      </div>

      <MobileCreateFab ariaLabel="Thêm mới người dùng trên mobile" label="Thêm người dùng" onClick={openCreateModal} />

      {message && <MessageBox tone={message.tone}>{message.text}</MessageBox>}

      <section className="bg-white rounded-2xl border border-divider shadow-soft-md p-5 md:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <SectionTitle icon={<Users size={18} />} title="Danh sách người dùng" />
          <button className="inline-flex h-9 w-12 items-center justify-center gap-2 rounded-lg bg-brand-100/40 px-3 text-xs font-bold text-ink/80 transition hover:bg-brand-100 disabled:opacity-60 sm:w-auto" disabled={isLoading} onClick={() => void loadUsers()} type="button">
            <RefreshCw size={15} />
            <span className="hidden sm:inline">Tải lại</span>
          </button>
        </div>
        <div className="overflow-auto rounded-xl border border-divider md:max-h-[calc(100vh-260px)] md:min-h-[260px]" data-testid="users-list">
          <div className="md:hidden divide-y divide-divider">
            {users.map((user) => {
              const canEditUser = canSelectRole(actorRole, user.role);
              return (
                <div className={selectedUserId === user.id ? "bg-brand-50/70 p-4" : "p-4"} key={user.id}>
                  <div className="space-y-3">
                    <div className="min-w-0">
                      <div className="font-bold text-ink break-words">{user.full_name || "Chưa có tên"}</div>
                      <div className="text-xs text-muted break-words">{user.email}</div>
                      <div className="mt-1 text-xs font-semibold text-brand-700">{roleLabels[user.role]}</div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-bold text-brand-600 ring-1 ring-divider transition hover:bg-brand-50 disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-white"
                        disabled={!canEditUser}
                        onClick={() => openEditModal(user)}
                        type="button"
                      >
                        <ShieldCheck size={15} />
                        Chỉnh sửa người dùng
                      </button>
                      <button
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-bold text-ink/80 ring-1 ring-divider transition hover:bg-canvas disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-white"
                        disabled={!canEditUser}
                        onClick={() => openResetPasswordModal(user)}
                        type="button"
                      >
                        <KeyRound size={15} />
                        Reset mật khẩu
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {!users.length && (
              <div className="px-4 py-6 text-center text-muted">
                {isLoading ? "Đang tải..." : "Chưa có người dùng."}
              </div>
            )}
          </div>
          <div className="hidden md:block">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-canvas border-b border-divider">
                <tr>
                  <th className="px-4 py-3 text-left font-bold text-ink/80">Người dùng</th>
                  <th className="px-4 py-3 text-left font-bold text-ink/80">Vai trò</th>
                  <th className="px-4 py-3 text-right font-bold text-ink/80">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {users.map((user) => {
                  const canEditUser = canSelectRole(actorRole, user.role);
                  return (
                    <tr className={selectedUserId === user.id ? "bg-brand-50/70" : "hover:bg-canvas"} key={user.id}>
                      <td className="px-4 py-3">
                        <div className="font-bold text-ink">{user.full_name || "Chưa có tên"}</div>
                        <div className="text-xs text-muted">{user.email}</div>
                      </td>
                      <td className="px-4 py-3 text-muted">{roleLabels[user.role]}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <button
                            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-white px-3 text-xs font-bold text-brand-600 ring-1 ring-divider transition hover:bg-brand-50 disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-white"
                            disabled={!canEditUser}
                            onClick={() => openEditModal(user)}
                            type="button"
                          >
                            <ShieldCheck size={15} />
                            Chỉnh sửa người dùng
                          </button>
                          <button
                            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-white px-3 text-xs font-bold text-ink/80 ring-1 ring-divider transition hover:bg-canvas disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-white"
                            disabled={!canEditUser}
                            onClick={() => openResetPasswordModal(user)}
                            type="button"
                          >
                            <KeyRound size={15} />
                            Reset mật khẩu
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!users.length && (
                  <tr>
                    <td className="px-4 py-6 text-center text-muted" colSpan={3}>
                      {isLoading ? "Đang tải..." : "Chưa có người dùng."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {modalMode === "create" && (
        <AppModal icon={<UserPlus size={18} />} onClose={() => setModalMode(null)} title="Thêm mới người dùng" size="lg">
          <form className="space-y-5" onSubmit={handleCreate}>
            <UserFields actorRole={actorRole} form={createForm} onChange={setCreateForm} requirePassword />
            <PermissionChecks form={createForm} onChange={setCreateForm} />
            <button className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 text-sm font-bold text-white shadow-md shadow-brand-500/20 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto" disabled={isSaving} type="submit">
              <UserPlus size={18} />
              Thêm mới người dùng
            </button>
          </form>
        </AppModal>
      )}

      {modalMode === "edit" && selectedUser && (
        <AppModal icon={<ShieldCheck size={18} />} onClose={() => setModalMode(null)} title="Chỉnh sửa người dùng" size="lg">
          <form className="space-y-5" onSubmit={handleUpdate}>
            <UserFields actorRole={actorRole} form={editForm} onChange={setEditForm} readonlyEmail />
            <PermissionChecks form={editForm} onChange={setEditForm} />
            <button className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 text-sm font-bold text-white shadow-md shadow-brand-500/20 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto" disabled={isSaving} type="submit">
              <Save size={18} />
              Lưu phân quyền
            </button>
          </form>
        </AppModal>
      )}

      {modalMode === "reset" && selectedUser && (
        <AppModal icon={<KeyRound size={18} />} onClose={() => setModalMode(null)} title="Reset mật khẩu" size="md">
          <form className="space-y-4" onSubmit={handleResetPassword}>
            <p className="text-sm text-muted">Người dùng: {selectedUser.email ?? "Chưa có email"}</p>
            <PasswordInputWithRandom
              label="Mật khẩu tạm thời"
              onChange={setResetPassword}
              value={resetPassword}
            />
            <button className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-ink px-5 text-sm font-bold text-white transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto" disabled={isSaving} type="submit">
              <KeyRound size={18} />
              Reset mật khẩu
            </button>
          </form>
        </AppModal>
      )}

      {credentialShare && (
        <CredentialShareModal
          credentials={credentialShare}
          onClose={() => setCredentialShare(null)}
        />
      )}
    </div>
  );
}

function buildCredentialShare(email: string, password: string, setupToken?: string): CredentialShareData {
  const changePasswordUrl = new URL("/change-password", window.location.origin);
  if (setupToken) changePasswordUrl.searchParams.set("token", setupToken);
  return {
    email,
    password,
    changePasswordUrl: changePasswordUrl.toString(),
  };
}

function toUserForm(user: UserProfile): UserForm {
  return {
    email: user.email ?? "",
    password: "",
    fullName: user.full_name ?? "",
    dateOfBirth: user.date_of_birth ?? "",
    role: user.role === "manager" ? "manager" : "staff",
    permissions: user.permissions ?? {},
  };
}

function UserFields({
  actorRole,
  form,
  onChange,
  readonlyEmail = false,
  requirePassword = false,
}: {
  actorRole: AppRole;
  form: UserForm;
  onChange: (next: UserForm) => void;
  readonlyEmail?: boolean;
  requirePassword?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Field label="Email">
        <input autoComplete="email" className={inputClass} disabled={readonlyEmail} onChange={(event) => onChange({ ...form, email: event.target.value })} required={!readonlyEmail} type="email" value={form.email} />
      </Field>
      {requirePassword && (
        <PasswordInputWithRandom
          label="Mật khẩu tạm thời"
          onChange={(password) => onChange({ ...form, password })}
          value={form.password}
        />
      )}
      <Field label="Họ và tên">
        <input autoComplete="name" className={inputClass} onChange={(event) => onChange({ ...form, fullName: event.target.value })} type="text" value={form.fullName} />
      </Field>
      <Field label="Ngày sinh">
        <DatePicker className="mt-1" max={todayIsoDate()} onChange={(dateOfBirth) => onChange({ ...form, dateOfBirth })} value={form.dateOfBirth} />
      </Field>
      <Field label="Vai trò">
        <select className={inputClass} onChange={(event) => { const role = event.target.value as AssignableRole; onChange({ ...form, role, permissions: permissionsForRole(role) }); }} value={form.role}>
          {assignableRoles.filter((role) => canSelectRole(actorRole, role)).map((role) => (
            <option key={role} value={role}>
              {roleLabels[role]}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

function PermissionChecks({ form, onChange }: { form: UserForm; onChange: (next: UserForm) => void }) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-bold text-ink">Phân quyền nghiệp vụ</legend>
      <div className="grid grid-cols-1 gap-3">
        {PERMISSION_GROUPS.map((group) => {
          const selectedCount = form.permissions[group.module]?.length ?? 0;
          return (
            <div className="rounded-xl border border-divider bg-canvas/40 p-3" key={group.module}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">{group.title}</h3>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-muted ring-1 ring-divider">
                  {selectedCount}/{group.options.length}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {group.options.map((option) => {
                  const checked = form.permissions[option.module]?.includes(option.action) ?? false;
                  return (
                    <label className="flex min-h-10 items-center gap-2 rounded-lg border border-divider bg-white px-3 py-2 text-sm text-ink/80" key={`${option.module}-${option.action}`}>
                      <input checked={checked} className="h-4 w-4 accent-brand-600" onChange={() => onChange({ ...form, permissions: togglePermission(form.permissions, option) })} type="checkbox" />
                      <span>{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

function togglePermission(permissions: PermissionSet, option: PermissionOption): PermissionSet {
  const current = permissions[option.module] ?? [];
  const nextActions = current.includes(option.action)
    ? current.filter((action) => action !== option.action)
    : [...current, option.action];
  const next = { ...permissions };
  if (nextActions.length) next[option.module] = nextActions;
  else delete next[option.module];
  return next;
}

function clonePermissionSet(permissions: PermissionSet): PermissionSet {
  return Object.fromEntries(
    Object.entries(permissions).map(([module, actions]) => [module, [...(actions ?? [])]]),
  ) as PermissionSet;
}

function toUserInput(form: UserForm, includeCredentials: boolean) {
  return {
    ...(includeCredentials ? { email: form.email.trim(), password: form.password } : {}),
    fullName: form.fullName.trim() || null,
    dateOfBirth: form.dateOfBirth || null,
    role: form.role,
    permissions: form.permissions,
  };
}

const inputClass = "mt-1 h-10 w-full rounded-lg border border-divider px-3 text-sm outline-none transition focus:ring-2 focus:ring-brand-400 disabled:bg-canvas disabled:text-muted";

function PasswordInputWithRandom({
  label,
  onChange,
  value,
}: {
  label: string;
  onChange: (password: string) => void;
  value: string;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
      <PasswordInput
        autoComplete="new-password"
        inputClassName="h-10 w-full rounded-lg border border-divider px-3 pr-10 text-sm outline-none transition focus:ring-2 focus:ring-brand-400 disabled:bg-canvas disabled:text-muted"
        label={label}
        minLength={6}
        onChange={(event) => onChange(event.target.value)}
        required
        value={value}
      />
      <button
        aria-label="Tạo mật khẩu ngẫu nhiên"
        className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-white px-3 text-xs font-bold text-brand-600 ring-1 ring-divider transition hover:bg-brand-50"
        onClick={() => onChange(generateStrongPassword())}
        title="Tạo mật khẩu ngẫu nhiên"
        type="button"
      >
        <RefreshCw size={14} />
        Random
      </button>
    </div>
  );
}

function randomChar(source: string): string {
  return source[randomIndex(source.length)];
}

function randomIndex(max: number): number {
  const value = new Uint32Array(1);
  globalThis.crypto.getRandomValues(value);
  return value[0] % max;
}

function shuffle(values: string[]): string[] {
  const next = [...values];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = randomIndex(index + 1);
    [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
  }
  return next;
}

function Field({ children, label }: { children: ReactNode; label: string }) {
  return (
    <label className="block text-sm font-medium text-ink/80">
      {label}
      {children}
    </label>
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

function MessageBox({ children, tone }: { children: ReactNode; tone: "success" | "error" }) {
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

function errorText(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback;
}
