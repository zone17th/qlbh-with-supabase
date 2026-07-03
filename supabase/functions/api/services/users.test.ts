import {
  assertEquals,
  assertThrows,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-key");

const {
  buildCreateUserInput,
  buildPasswordChangeInput,
  buildPasswordSetupInput,
  hashPasswordSetupToken,
  buildProfileUpdate,
  requirePlainBody,
  resolveManagedRole,
  validateRequestPermissions,
  validateDateOfBirth,
  validateFullName,
} = await import("./users.ts");

Deno.test("validateFullName trims blanks to null and rejects long names", () => {
  assertEquals(validateFullName("  Nguyễn Văn A  "), "Nguyễn Văn A");
  assertEquals(validateFullName("   "), null);
  assertThrows(
    () => validateFullName("a".repeat(121)),
    Error,
    "Họ tên không được vượt quá 120 ký tự",
  );
});

Deno.test("validateDateOfBirth accepts nullish values and rejects invalid dates", () => {
  assertEquals(validateDateOfBirth(""), null);
  assertEquals(validateDateOfBirth(null), null);
  assertEquals(validateDateOfBirth("2000-02-29"), "2000-02-29");
  assertThrows(
    () => validateDateOfBirth("2024-02-31"),
    Error,
    "Ngày sinh không hợp lệ",
  );
  assertThrows(
    () => validateDateOfBirth("9999-01-01"),
    Error,
    "Ngày sinh không được ở tương lai",
  );
});

Deno.test("resolveManagedRole keeps current role when role is omitted", () => {
  assertEquals(resolveManagedRole("manager", {}), "manager");
  assertEquals(resolveManagedRole("staff", { role: "manager" }), "manager");
  assertThrows(
    () => resolveManagedRole("staff", { role: "admin" }),
    Error,
    "Vai trò chỉ được là manager hoặc staff",
  );
});

Deno.test("requirePlainBody rejects null, arrays, and primitives", () => {
  assertEquals(requirePlainBody({ fullName: "A" }), { fullName: "A" });
  assertThrows(
    () => requirePlainBody(null),
    Error,
    "Thiếu dữ liệu request",
  );
  assertThrows(
    () => requirePlainBody([]),
    Error,
    "Dữ liệu request không hợp lệ",
  );
  assertThrows(
    () => requirePlainBody("nope"),
    Error,
    "Dữ liệu request không hợp lệ",
  );
});

Deno.test("buildCreateUserInput normalizes local fields before auth creation", () => {
  assertEquals(
    buildCreateUserInput({
      email: "  staff@example.com  ",
      password: "secret1",
      role: "staff",
      fullName: "  Nguyễn Văn A  ",
      dateOfBirth: "2000-02-29",
      permissions: {
        users: ["read"],
        orders: ["read", "delete", "delete"],
      },
    }),
    {
      email: "staff@example.com",
      password: "secret1",
      role: "staff",
      fullName: "Nguyễn Văn A",
      dateOfBirth: "2000-02-29",
      permissions: { orders: ["read", "delete"] },
    },
  );
});

Deno.test("buildPasswordChangeInput accepts a new password only", () => {
  assertEquals(buildPasswordChangeInput({ password: "secret1" }), "secret1");
  assertThrows(
    () => buildPasswordChangeInput({ oldPassword: "old", password: "123" }),
    Error,
    "Mật khẩu phải có ít nhất 6 ký tự",
  );
});

Deno.test("buildPasswordSetupInput requires token and password", () => {
  assertEquals(buildPasswordSetupInput({ token: " setup-token ", password: "secret1" }), {
    token: "setup-token",
    password: "secret1",
  });
  assertThrows(
    () => buildPasswordSetupInput({ token: "", password: "secret1" }),
    Error,
  );
});

Deno.test("hashPasswordSetupToken is stable and does not expose the raw token", async () => {
  const hash = await hashPasswordSetupToken("setup-token");

  assertEquals(hash, await hashPasswordSetupToken("setup-token"));
  assertEquals(hash.length, 64);
  assertEquals(hash.includes("setup-token"), false);
});

Deno.test("validateRequestPermissions rejects malformed or unknown-only payloads", () => {
  assertEquals(validateRequestPermissions("staff", undefined), {});
  assertEquals(validateRequestPermissions("staff", {}), {});
  assertEquals(
    validateRequestPermissions("staff", { orders: ["read", "read"] }),
    { orders: ["read"] },
  );
  assertThrows(
    () => validateRequestPermissions("staff", []),
    Error,
    "Quyền không hợp lệ",
  );
  assertThrows(
    () => validateRequestPermissions("staff", undefined, false),
    Error,
    "Quyền không hợp lệ",
  );
  assertThrows(
    () => validateRequestPermissions("staff", { typo: ["read"] }),
    Error,
    "Quyền không hợp lệ",
  );
  assertThrows(
    () => validateRequestPermissions("staff", { orders: ["nope"] }),
    Error,
    "Quyền không hợp lệ",
  );
  assertThrows(
    () => validateRequestPermissions("staff", { users: ["read"] }),
    Error,
    "Quyền không hợp lệ",
  );
});

Deno.test("buildProfileUpdate preserves omitted editable fields", () => {
  assertEquals(
    buildProfileUpdate({ fullName: "  A  " }, "staff"),
    { full_name: "A" },
  );
  assertEquals(
    buildProfileUpdate({ dateOfBirth: "" }, "staff"),
    { date_of_birth: null },
  );
  assertEquals(
    buildProfileUpdate(
      { role: "manager", permissions: { users: ["read"] } },
      "staff",
    ),
    {
      role: "manager",
      permissions: { users: ["read"] },
    },
  );
  assertEquals(
    buildProfileUpdate({ permissions: {} }, "staff"),
    { permissions: {} },
  );
  assertThrows(
    () => buildProfileUpdate({ permissions: { typo: ["read"] } }, "staff"),
    Error,
    "Quyền không hợp lệ",
  );
  assertThrows(
    () => buildProfileUpdate({ email: "new@example.com" }, "staff"),
    Error,
    "Không có trường hợp lệ để cập nhật",
  );
});
