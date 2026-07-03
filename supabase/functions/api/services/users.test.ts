import {
  assertEquals,
  assertThrows,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-key");

const { resolveManagedRole, validateDateOfBirth, validateFullName } =
  await import("./users.ts");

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
