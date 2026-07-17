import type { Session, User } from "@supabase/supabase-js";
import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { userService } from "../../services/userService";
import type { UserProfile } from "./permissions";
import { supabase } from "./supabase";

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  isLoading: boolean;
  refreshProfile(): Promise<void>;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

function throwIfAuthError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const loadId = useRef(0);
  const sessionRef = useRef<Session | null>(null);

  const setCurrentSession = useCallback((nextSession: Session | null) => {
    sessionRef.current = nextSession;
    setSession(nextSession);
  }, []);

  const applySession = useCallback(async (nextSession: Session | null) => {
    const currentLoad = ++loadId.current;
    const currentSession = sessionRef.current;
    const shouldPreserveCurrentSession = Boolean(
      nextSession && currentSession?.user.id === nextSession.user.id,
    );

    if (shouldPreserveCurrentSession) {
      setCurrentSession(nextSession);
    } else {
      setIsLoading(true);
      setCurrentSession(null);
      setProfile(null);
    }

    if (!nextSession) {
      setIsLoading(false);
      return;
    }

    try {
      const nextProfile = await userService.me();
      if (currentLoad !== loadId.current) return;
      setProfile(nextProfile);
      setCurrentSession(nextSession);
    } catch (error) {
      if (currentLoad !== loadId.current) return;
      setCurrentSession(null);
      setProfile(null);
      await supabase.auth.signOut().catch(() => undefined);
    } finally {
      if (currentLoad === loadId.current) setIsLoading(false);
    }
  }, [setCurrentSession]);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      void applySession(data.session);
    });

    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (
        event === "USER_UPDATED" &&
        nextSession &&
        sessionRef.current?.user.id === nextSession.user.id
      ) {
        setCurrentSession(nextSession);
        return;
      }
      void applySession(nextSession);
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, [applySession, setCurrentSession]);

  const refreshProfile = useCallback(async () => {
    if (!session) {
      setProfile(null);
      return;
    }
    const currentLoad = ++loadId.current;
    const userId = session.user.id;
    try {
      const nextProfile = await userService.me();
      if (currentLoad === loadId.current && sessionRef.current?.user.id === userId) {
        setProfile(nextProfile);
      }
    } catch (error) {
      if (currentLoad !== loadId.current || sessionRef.current?.user.id !== userId) return;
      setCurrentSession(null);
      setProfile(null);
      await supabase.auth.signOut().catch(() => undefined);
    }
  }, [session, setCurrentSession]);

  const login = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    throwIfAuthError(error);
    await applySession(data.session);
  }, [applySession]);

  const logout = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    throwIfAuthError(error);
    await applySession(null);
  }, [applySession]);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      isLoading,
      refreshProfile,
      login,
      logout,
    }),
    [isLoading, login, logout, profile, refreshProfile, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
