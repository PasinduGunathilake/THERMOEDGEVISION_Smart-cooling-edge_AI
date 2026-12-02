"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  fetchCurrentUser,
  logoutUser,
  type AuthUser,
} from "@/lib/api";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  setUser: (user: AuthUser | null) => void;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoading: true,
  setUser: () => undefined,
  refreshAuth: async () => undefined,
  logout: async () => undefined,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshAuth = useCallback(async () => {
    setIsLoading(true);
    const current = await fetchCurrentUser();
    setUser(current);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const isLoginPage = pathname.startsWith("/login");
  const shouldBlockProtectedView = !isLoginPage && (isLoading || !user);

  useEffect(() => {
    if (isLoading) return;
    if (!user && !isLoginPage) {
      router.replace("/login");
    } else if (user && isLoginPage) {
      router.replace("/");
    }
  }, [isLoading, user, isLoginPage, router]);

  const logout = useCallback(async () => {
    await logoutUser();
    setUser(null);
    router.replace("/login");
  }, [router]);

  return (
    <AuthContext.Provider
      value={{ user, isLoading, setUser, refreshAuth, logout }}
    >
      {shouldBlockProtectedView ? (
        <div className="min-h-screen w-full flex flex-col items-center justify-center gap-3 bg-background text-foreground">
          <div className="size-10 rounded-xl bg-white p-1.5 shadow-sm border border-border flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="THERMOEDGEVISION"
              className="size-full object-contain"
            />
          </div>
          <p className="text-xs text-muted-foreground tracking-wide">
            Checking session...
          </p>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
