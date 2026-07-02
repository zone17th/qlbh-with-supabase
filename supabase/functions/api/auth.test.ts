import {
  assertEquals,
  assertRejects,
  assertThrows,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_ANON_KEY", "anon-key");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-key");

const { authenticateRequestWithDeps, getBearerToken, requireRole } =
  await import("./auth.ts");
const { HttpError } = await import("./http.ts");

Deno.test("getBearerToken rejects missing authorization", () => {
  const error = assertThrows(
    () => getBearerToken(new Headers()),
    HttpError,
    "Missing authorization token",
  );
  assertEquals(error.status, 401);
});

Deno.test("getBearerToken rejects malformed authorization", () => {
  const error = assertThrows(
    () => getBearerToken(new Headers({ authorization: "Token abc" })),
    HttpError,
    "Missing authorization token",
  );
  assertEquals(error.status, 401);
});

Deno.test("getBearerToken returns token for Bearer header", () => {
  const token = getBearerToken(new Headers({ authorization: "Bearer abc.def" }));

  assertEquals(token, "abc.def");
});

Deno.test("requireRole allows matching role", () => {
  requireRole({ userId: "u1", email: "a@example.com", role: "admin" }, [
    "admin",
  ]);
});

Deno.test("requireRole rejects insufficient role", () => {
  const error = assertThrows(
    () =>
      requireRole({ userId: "u1", email: "a@example.com", role: "staff" }, [
        "admin",
      ]),
    HttpError,
    "Insufficient permission",
  );
  assertEquals(error.status, 403);
});

Deno.test("authenticateRequestWithDeps accepts valid user and profile", async () => {
  const auth = await authenticateRequestWithDeps(
    new Request("http://localhost/api/v1/products", {
      headers: { authorization: "Bearer valid-token" },
    }),
    {
      getUser(token: string) {
        assertEquals(token, "valid-token");
        return Promise.resolve({
          user: { id: "user-1", email: "admin@example.com" },
          error: null,
        });
      },
      getProfile(userId: string) {
        assertEquals(userId, "user-1");
        return Promise.resolve({
          id: "user-1",
          email: "profile@example.com",
          role: "admin",
        });
      },
    },
  );

  assertEquals(auth, {
    userId: "user-1",
    email: "profile@example.com",
    role: "admin",
  });
});

Deno.test("authenticateRequestWithDeps rejects missing profile", async () => {
  const error = await assertRejects(
    () =>
      authenticateRequestWithDeps(
        new Request("http://localhost/api/v1/products", {
          headers: { authorization: "Bearer valid-token" },
        }),
        {
          getUser() {
            return Promise.resolve({
              user: { id: "user-1", email: "admin@example.com" },
              error: null,
            });
          },
          getProfile() {
            return Promise.resolve(null);
          },
        },
      ),
    HttpError,
    "User profile is missing",
  );
  assertEquals(error.status, 403);
});
