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

export const userService = {
  me() {
    return api.get<UserProfile>("/me");
  },
  updateMe(input: UpdateMeInput) {
    return api.put<UserProfile>("/me", input);
  },
  list() {
    return api.get<UserProfile[]>("/users");
  },
  create(input: UserInput) {
    return api.post<UserProfile>("/users", input);
  },
  update(id: string, input: UserInput) {
    return api.put<UserProfile>(`/users/${id}`, input);
  },
  resetPassword(id: string, password: string) {
    return api.post<{ id: string }>(`/users/${id}/reset-password`, { password });
  },
};
