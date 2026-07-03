import { api } from "./api";
import type { AppRole, PermissionSet, UserProfile } from "../shared/auth/permissions";

export type UpdateMeInput = {
  fullName?: string | null;
  dateOfBirth?: string | null;
};

export type UserInput = UpdateMeInput & {
  email?: string;
  password?: string;
  role?: AppRole;
  permissions?: PermissionSet;
};

export type PasswordSetupTokenResponse = {
  password_setup_token?: string;
};

export type CreatedUserProfile = UserProfile & PasswordSetupTokenResponse;

export const userService = {
  me() {
    return api.get<UserProfile>("/me");
  },
  updateMe(input: UpdateMeInput) {
    return api.put<UserProfile>("/me", input);
  },
  changeMyPassword(password: string) {
    return api.post<UserProfile>("/me/change-password", { password });
  },
  list() {
    return api.get<UserProfile[]>("/users");
  },
  create(input: UserInput) {
    return api.post<CreatedUserProfile>("/users", input);
  },
  update(id: string, input: UserInput) {
    return api.put<UserProfile>(`/users/${id}`, input);
  },
  resetPassword(id: string, password: string) {
    return api.post<{ id: string } & PasswordSetupTokenResponse>(`/users/${id}/reset-password`, { password });
  },
  completePasswordSetup(token: string, password: string) {
    return api.post<{ ok: true }>("/password-setup/complete", { token, password });
  },
};
