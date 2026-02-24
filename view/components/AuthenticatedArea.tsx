"use client";
import React from "react";
import { useRouter } from "next/navigation";
import AuthButton from "./AuthButton";
import supabase from "@/lib/supabase/client";
import { User } from "@supabase/supabase-js";

export default function AuthenticatedArea() {
  const [user, setUser] = React.useState<User | null>(null);
  const [loading, setLoading] = React.useState(true);
  const router = useRouter();

  React.useEffect(() => {
    const checkSession = async () => {
      const { data } = await supabase.auth.getSession();
      setUser(data.session?.user ?? null);
      setLoading(false);
    };

    checkSession();
  }, []);

  if (loading) {
    return <div className="mt-6 text-sm">Loading...</div>;
  }

  if (!user) {
    return (
      <div className="mt-6">
        <AuthButton />
        <p className="mt-4 text-sm text-[var(--color-primary-70)]">
          Sign in with Google to continue into the Enrollment System.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-6 rounded-2xl border border-[var(--color-primary-20)] bg-white/95 px-6 py-6">
      <h2 className="text-xl font-semibold">
        Welcome, {user.user_metadata?.name ?? user.email}!
      </h2>
      <p className="mt-2 text-sm text-[var(--color-primary-70)]">
        You are signed in to the Enrollment System.
      </p>
      <div className="mt-4 flex gap-3">
        <button
          onClick={() => router.push("/dashboard")}
          className="rounded-2xl bg-[var(--color-primary)] px-4 py-2 text-white"
        >
          Go to Dashboard
        </button>
        <button
          onClick={async () => {
            await supabase.auth.signOut();
            window.location.reload(); // Refresh to clear state
          }}
          className="rounded-2xl border px-4 py-2"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}