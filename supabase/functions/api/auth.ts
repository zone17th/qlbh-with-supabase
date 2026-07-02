import { createClient, type User } from "@supabase/supabase-js";
import { db, maybeOne } from "./db.ts";
import { HttpError } from "./http.ts";
import { normalizePermissions, type PermissionSet } from "./permissions.ts";

export type AppRole = "admin" | "manager" | "staff";

export type AuthContext = {
  userId: string;
  email: string | null;
  role: AppRole;
  permissions: PermissionSet;
};

type UserProfileRow = {
  id: string;
  email: string;
  role: AppRole;
  permissions: PermissionSet | null;
};

type AuthUser = Pick<User, "id" | "email">;

export type AuthDependencies = {
  getUser(token: string): Promise<{ user: AuthUser | null; error: unknown }>;
  getProfile(userId: string): Promise<UserProfileRow | null>;
};

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

if (!supabaseUrl || !anonKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_ANON_KEY for auth");
}

const authClient = createClient(supabaseUrl, anonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

export function getBearerToken(headers: Headers): string {
  const match = headers.get("authorization")?.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) throw new HttpError(401, "Missing authorization token");
  return match[1];
}

export async function authenticateRequest(
  request: Request,
): Promise<AuthContext> {
  return authenticateRequestWithDeps(request, {
    async getUser(token) {
      const { data, error } = await authClient.auth.getUser(token);
      return { user: data.user, error };
    },
    getProfile,
  });
}

export async function authenticateRequestWithDeps(
  request: Request,
  deps: AuthDependencies,
): Promise<AuthContext> {
  const token = getBearerToken(request.headers);
  const { user, error } = await deps.getUser(token);
  if (error || !user) {
    throw new HttpError(401, "Invalid or expired authorization token");
  }

  const profile = await deps.getProfile(user.id);
  if (!profile) {
    throw new HttpError(
      403,
      "User profile is missing; ask an admin to check this account",
    );
  }

  return authContext(user, profile);
}

async function getProfile(userId: string): Promise<UserProfileRow | null> {
  return await maybeOne<UserProfileRow>(
    db.from("user_profiles").select("id,email,role,permissions").eq("id", userId)
      .maybeSingle(),
  );
}

function authContext(user: AuthUser, profile: UserProfileRow): AuthContext {
  return {
    userId: profile.id,
    email: profile.email || user.email || null,
    role: profile.role,
    permissions: normalizePermissions(profile.role, profile.permissions ?? {}),
  };
}

export function requireRole(
  auth: AuthContext,
  roles: readonly AppRole[],
): void {
  if (!roles.includes(auth.role)) {
    throw new HttpError(403, "Insufficient permission");
  }
}
