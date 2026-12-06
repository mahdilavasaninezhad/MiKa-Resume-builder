import { create } from "zustand";
import { supabase } from "../../../shared/lib/supabase";
import {
  changeUserPassword,
  getSession,
  loginUser,
  mapUser,
  logoutUser,
  registerUser,
  updateUserProfile,
} from "../services/auth.service";
import type { AuthUser, UpdateProfileData } from "../types/auth.types";

interface AuthState {
  user: AuthUser | null;
  initialized: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<boolean>;
  updateProfile: (data: UpdateProfileData) => Promise<void>;
  changePassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  initialized: false,

  login: async (email, password) => {
    const user = await loginUser(email, password);
    set({ user, initialized: true });
  },

  register: async (email, password) => {
    const user = await registerUser(email, password);
    set({ user, initialized: true });
    return Boolean(user);
  },

  updateProfile: async (data) => {
    if (!get().user) throw new Error("You are not logged in.");
    const user = await updateUserProfile(data);
    set({ user });
  },

  changePassword: async (currentPassword, newPassword) => {
    const user = get().user;
    if (!user) throw new Error("You are not logged in.");
    await changeUserPassword(user.id, currentPassword, newPassword);
  },

  logout: async () => {
    await logoutUser();
    set({ user: null });
  },
}));

void getSession()
  .then((user) => useAuthStore.setState({ user, initialized: true }))
  .catch(() => useAuthStore.setState({ user: null, initialized: true }));

supabase.auth.onAuthStateChange((_event, session) => {
  useAuthStore.setState({
    user: session ? mapUser(session.user) : null,
    initialized: true,
  });
});
