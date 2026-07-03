import { db, maybeOne, unwrap } from "../db.ts";
import type { AppRole, AuthContext } from "../auth.ts";
import {
  badRequest,
  HttpError,
  isIsoDate,
  notFound,
  todayIsoDate,
  trimOrNull,
} from "../http.ts";
import {
  canManageTargetRole,
  DEFAULT_STAFF_PERMISSIONS,
  hasPermission,
  normalizePermissions,
  type PermissionAction,
  type PermissionSet,
} from "../permissions.ts";

type UserProfileRow = {
  id: string;
  email: string | null;
  role: AppRole;
  full_name: string | null;
  date_of_birth: string | null;
  permissions: PermissionSet | null;
  created_at?: string | null;
  updated_at?: string | null;
};

type PlainBody = Record<string, unknown>;

type CreateUserInput = {
  email: string;
  password: string;
  role: AppRole;
  fullName: string | null;
  dateOfBirth: string | null;
  permissions: PermissionSet;
};

function userDto(row: UserProfileRow) {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    full_name: row.full_name,
    date_of_birth: row.date_of_birth,
    permissions: normalizePermissions(row.role, row.permissions ?? {}),
  };
}

function listUserDto(row: UserProfileRow) {
  return {
    ...userDto(row),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function requireAuth(auth: AuthContext | null): AuthContext {
  if (!auth) throw new HttpError(401, "Missing authorization token");
  return auth;
}

function requireUserPermission(
  auth: AuthContext | null,
  action: PermissionAction,
): AuthContext {
  const actor = requireAuth(auth);
  if (actor.role !== "admin" && actor.role !== "manager") {
    throw new HttpError(403, "Insufficient permission");
  }
  if (!hasPermission(actor, "users", action)) {
    throw new HttpError(403, "Insufficient permission");
  }
  return actor;
}

function validateManagedRole(value: unknown): AppRole {
  if (value === "manager" || value === "staff") return value;
  badRequest("Vai trò chỉ được là manager hoặc staff");
}

function hasOwn(body: PlainBody, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key);
}

export function requirePlainBody(body: unknown): PlainBody {
  if (body === null || body === undefined) {
    badRequest("Thiếu dữ liệu request");
  }
  if (
    typeof body !== "object" || Array.isArray(body) ||
    Object.getPrototypeOf(body) !== Object.prototype
  ) {
    badRequest("Dữ liệu request không hợp lệ");
  }
  return body as PlainBody;
}

export function resolveManagedRole(
  existingRole: AppRole,
  body: PlainBody,
): AppRole {
  return hasOwn(body, "role")
    ? validateManagedRole(body.role)
    : existingRole;
}

function validateEmail(value: unknown): string {
  const email = trimOrNull(value);
  if (!email) badRequest("Email là bắt buộc");
  return email;
}

function validatePassword(value: unknown): string {
  if (typeof value !== "string" || value.length < 6) {
    badRequest("Mật khẩu phải có ít nhất 6 ký tự");
  }
  return value;
}

export function validateFullName(value: unknown): string | null {
  const fullName = trimOrNull(value);
  if (fullName && fullName.length > 120) {
    badRequest("Họ tên không được vượt quá 120 ký tự");
  }
  return fullName;
}

export function validateDateOfBirth(value: unknown): string | null {
  const dateOfBirth = trimOrNull(value);
  if (!dateOfBirth) return null;
  if (!isIsoDate(dateOfBirth)) badRequest("Ngày sinh không hợp lệ");

  const parsed = new Date(`${dateOfBirth}T00:00:00Z`);
  if (parsed.toISOString().slice(0, 10) !== dateOfBirth) {
    badRequest("Ngày sinh không hợp lệ");
  }
  if (dateOfBirth > todayIsoDate()) {
    badRequest("Ngày sinh không được ở tương lai");
  }
  return dateOfBirth;
}

export function validateRequestPermissions(
  role: AppRole,
  value: unknown,
  allowOmitted = true,
): PermissionSet {
  if (value === undefined && allowOmitted) return {};
  if (
    value === undefined || value === null || typeof value !== "object" ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    badRequest("Quyền không hợp lệ");
  }

  const normalized = normalizePermissions(role, value);
  if (
    Object.keys(value as Record<string, unknown>).length > 0 &&
    Object.keys(normalized).length === 0
  ) {
    badRequest("Quyền không hợp lệ");
  }
  return normalized;
}

export function buildCreateUserInput(body: PlainBody): CreateUserInput {
  const email = validateEmail(body.email);
  const password = validatePassword(body.password);
  const role = validateManagedRole(body.role);
  const permissions = hasOwn(body, "permissions")
    ? validateRequestPermissions(role, body.permissions, false)
    : role === "staff"
    ? DEFAULT_STAFF_PERMISSIONS
    : {};
  return {
    email,
    password,
    role,
    fullName: validateFullName(body.fullName),
    dateOfBirth: validateDateOfBirth(body.dateOfBirth),
    permissions,
  };
}

export function buildProfileUpdate(
  body: PlainBody,
  existingRole: AppRole,
  options: { allowRole?: boolean; allowPermissions?: boolean } = {
    allowRole: true,
    allowPermissions: true,
  },
): Partial<UserProfileRow> {
  const update: Partial<UserProfileRow> = {};
  const role = options.allowRole
    ? resolveManagedRole(existingRole, body)
    : existingRole;

  if (options.allowRole && hasOwn(body, "role")) update.role = role;
  if (hasOwn(body, "fullName")) {
    update.full_name = validateFullName(body.fullName);
  }
  if (hasOwn(body, "dateOfBirth")) {
    update.date_of_birth = validateDateOfBirth(body.dateOfBirth);
  }
  if (options.allowPermissions && hasOwn(body, "permissions")) {
    update.permissions = validateRequestPermissions(
      role,
      body.permissions,
      false,
    );
  }
  if (Object.keys(update).length === 0) {
    badRequest("Không có trường hợp lệ để cập nhật");
  }
  return update;
}

async function loadProfile(id: string): Promise<UserProfileRow | null> {
  return await maybeOne<UserProfileRow>(
    db
      .from("user_profiles")
      .select("id,email,role,full_name,date_of_birth,permissions")
      .eq("id", id)
      .maybeSingle(),
  );
}

function assertCanManage(actor: AuthContext, targetRole: AppRole): void {
  if (!canManageTargetRole(actor.role, targetRole)) {
    throw new HttpError(403, "Không thể quản lý tài khoản admin");
  }
}

export async function getMe(auth: AuthContext | null) {
  const actor = requireAuth(auth);
  const profile = await loadProfile(actor.userId);
  if (!profile) notFound("Không tìm thấy hồ sơ người dùng");
  return userDto(profile);
}

export async function updateMe(auth: AuthContext | null, body: any) {
  const actor = requireAuth(auth);
  const input = requirePlainBody(body);
  const update = buildProfileUpdate(input, actor.role, {
    allowRole: false,
    allowPermissions: false,
  });

  const row = await unwrap<UserProfileRow>(
    db
      .from("user_profiles")
      .update(update)
      .eq("id", actor.userId)
      .select("id,email,role,full_name,date_of_birth,permissions")
      .single(),
  );
  return userDto(row);
}

export async function listUsers(auth: AuthContext | null) {
  const actor = requireUserPermission(auth, "read");
  let query = db
    .from("user_profiles")
    .select(
      "id,email,role,full_name,date_of_birth,permissions,created_at,updated_at",
    )
    .order("created_at", { ascending: false });
  if (actor.role === "manager") query = query.neq("role", "admin");

  const rows = await unwrap<UserProfileRow[]>(query);
  return rows.map(listUserDto);
}

export async function createUser(auth: AuthContext | null, body: any) {
  const actor = requireUserPermission(auth, "create");
  const input = buildCreateUserInput(requirePlainBody(body));
  const { email, password, role, fullName, dateOfBirth, permissions } = input;
  assertCanManage(actor, role);

  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) {
    badRequest(error?.message ?? "Không thể tạo tài khoản");
  }

  try {
    const row = await unwrap<UserProfileRow>(
      db
        .from("user_profiles")
        .upsert({
          id: data.user.id,
          email,
          role,
          full_name: fullName,
          date_of_birth: dateOfBirth,
          permissions,
        })
        .select("id,email,role,full_name,date_of_birth,permissions")
        .single(),
    );
    return userDto(row);
  } catch (error) {
    try {
      await db.auth.admin.deleteUser(data.user.id);
    } catch {
      // Keep the original profile write error visible.
    }
    throw error;
  }
}

export async function updateUser(
  auth: AuthContext | null,
  id: string,
  body: any,
) {
  const actor = requireUserPermission(auth, "update");
  const input = requirePlainBody(body);

  const existing = await loadProfile(id);
  if (!existing) notFound("Không tìm thấy người dùng");
  assertCanManage(actor, existing.role);

  const role = resolveManagedRole(existing.role, input);
  assertCanManage(actor, role);
  const update = buildProfileUpdate(input, existing.role);

  const row = await unwrap<UserProfileRow>(
    db
      .from("user_profiles")
      .update(update)
      .eq("id", id)
      .select("id,email,role,full_name,date_of_birth,permissions")
      .single(),
  );
  return userDto(row);
}

export async function resetUserPassword(
  auth: AuthContext | null,
  id: string,
  body: any,
) {
  const actor = requireUserPermission(auth, "reset_password");
  const input = requirePlainBody(body);

  const existing = await loadProfile(id);
  if (!existing) notFound("Không tìm thấy người dùng");
  assertCanManage(actor, existing.role);

  const password = validatePassword(input.password);
  const { error } = await db.auth.admin.updateUserById(id, { password });
  if (error) badRequest(error.message);
  return { id };
}
