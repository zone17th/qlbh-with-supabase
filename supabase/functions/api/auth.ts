import { createClient, type User } from "@supabase/supabase-js";
import { db, maybeOne } from "./db.ts";
import { HttpError } from "./http.ts";

export type AppRole = "admin" | "staff";

export type AuthContext = {
  userId: string;
  email: string | null;
  role: AppRole;
};

type UserProfileRow = {
  id: string;
  email: string;
  role: AppRole;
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
  const token = getBearerToken(request.headers);
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) {
    throw new HttpError(401, "Invalid or expired authorization token");
  }

  const profile = await maybeOne<UserProfileRow>(
    db.from("user_profiles").select("id,email,role").eq("id", data.user.id)
      .maybeSingle(),
  );
  if (!profile) {
    throw new HttpError(
      403,
      "User profile is missing; ask an admin to check this account",
    );
  }

  return authContext(data.user, profile);
}

function authContext(user: User, profile: UserProfileRow): AuthContext {
  return {
    userId: profile.id,
    email: profile.email || user.email || null,
    role: profile.role,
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
