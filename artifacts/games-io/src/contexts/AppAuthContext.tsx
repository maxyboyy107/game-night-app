import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth, useClerk, useUser } from "@clerk/react";
import { setStaticAccountId } from "../lib/static-api";
import {
  createClerkSupabaseClient,
  isSupabaseConfigured,
  setActiveSupabaseClient,
  supabase,
} from "../lib/supabase";

export type AppUser = {
  id: string;
  username: string | null;
  primaryEmailAddress?: { emailAddress: string };
};

type AuthValue = {
  user: AppUser | null;
  isLoaded: boolean;
  authMode: "clerk" | "supabase" | "local";
  signOut: () => void;
  signInLocally: (username: string) => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (
    email: string,
    password: string,
  ) => Promise<{ requiresEmailConfirmation: boolean }>;
};

const AuthContext = createContext<AuthValue | null>(null);
const LOCAL_USER_KEY = "game-night-local-user-v1";

export function LocalAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(() => {
    try {
      const saved = window.localStorage.getItem(LOCAL_USER_KEY);
      return saved ? (JSON.parse(saved) as AppUser) : null;
    } catch (error) {
      console.error("Local sign-in state could not be read.", error);
      return null;
    }
  });
  useEffect(() => {
    setStaticAccountId(user?.id || "anonymous");
  }, [user?.id]);
  const value = useMemo<AuthValue>(
    () => ({
      user,
      isLoaded: true,
      authMode: "local",
      signOut: () => {
        window.localStorage.removeItem(LOCAL_USER_KEY);
        setUser(null);
      },
      signInLocally: (username) => {
        const normalized = username.trim().slice(0, 20) || "Host";
        const next = {
          id: `local-${normalized.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          username: normalized,
        };
        window.localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(next));
        setUser(next);
      },
      signInWithEmail: async () => {
        throw new Error("Email sign-in is unavailable in local mode.");
      },
      signUpWithEmail: async () => {
        throw new Error("Email sign-up is unavailable in local mode.");
      },
    }),
    [user],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function SupabaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setIsLoaded(true);
      return;
    }

    let active = true;
    const subscription = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const current = session?.user;
      setUser(
        current
          ? {
              id: current.id,
              username:
                current.user_metadata?.username ||
                current.email?.split("@")[0] ||
                null,
              primaryEmailAddress: current.email
                ? { emailAddress: current.email }
                : undefined,
            }
          : null,
      );
      setIsLoaded(true);
    }).data.subscription;

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error("Supabase session could not be restored.", error);
      } else {
        const current = data.session?.user;
        setUser(
          current
            ? {
                id: current.id,
                username:
                  current.user_metadata?.username ||
                  current.email?.split("@")[0] ||
                  null,
                primaryEmailAddress: current.email
                  ? { emailAddress: current.email }
                  : undefined,
              }
            : null,
        );
      }
      setIsLoaded(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    setStaticAccountId(user?.id || "anonymous");
  }, [user?.id]);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      isLoaded,
      authMode: "supabase",
      signOut: () => {
        if (!supabase) return;
        void supabase.auth.signOut().then(({ error }) => {
          if (error) console.error("Supabase sign-out failed.", error);
        });
      },
      signInLocally: () => undefined,
      signInWithEmail: async (email, password) => {
        if (!supabase) throw new Error("Supabase is not configured.");
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      },
      signUpWithEmail: async (email, password) => {
        if (!supabase) throw new Error("Supabase is not configured.");
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}`,
          },
        });
        if (error) throw error;
        return { requiresEmailConfirmation: !data.session };
      },
    }),
    [isLoaded, user],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function ClerkAuthBridge({ children }: { children: ReactNode }) {
  const { user, isLoaded } = useUser();
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    try {
      const client = createClerkSupabaseClient(() =>
        getToken({
          template: import.meta.env.VITE_CLERK_SUPABASE_JWT_TEMPLATE || "supabase",
        }),
      );
      setActiveSupabaseClient(client);
    } catch (error) {
      console.error("Clerk-to-Supabase data access could not be initialized.", error);
    }
    return () => setActiveSupabaseClient(supabase);
  }, [getToken]);
  useEffect(() => {
    setStaticAccountId(user?.id || "anonymous");
  }, [user?.id]);
  const value = useMemo<AuthValue>(
    () => ({
      user: user
        ? {
            id: user.id,
            username: user.username,
            primaryEmailAddress: user.primaryEmailAddress
              ? { emailAddress: user.primaryEmailAddress.emailAddress }
              : undefined,
          }
        : null,
      isLoaded,
      authMode: "clerk",
      signOut: () => {
        void signOut({ redirectUrl: import.meta.env.BASE_URL || "/" });
      },
      signInLocally: () => undefined,
      signInWithEmail: async () => {
        throw new Error("Use Clerk to sign in.");
      },
      signUpWithEmail: async () => {
        throw new Error("Use Clerk to sign up.");
      },
    }),
    [isLoaded, signOut, user],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAppAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AppAuthProvider is missing.");
  return value;
}
