"use client";
import React from "react";
import supabase from "@/lib/supabase/client";

export default function AuthButton() {
  return (
    <button
      onClick={async () => {
        try {
          const callbackUrl = `${window.location.origin}/auth/callback/client?next=/dashboard`;
          await supabase.auth.signInWithOAuth({
            provider: "google",
            options: {
              redirectTo: callbackUrl,
              queryParams: {
                // hd: "dlsu.edu.ph", deleted for now to test 
                access_type: "offline",
                prompt: "consent",
              },
            },
          });
        } catch (error) {
          console.error("Google sign-in error:", error);
        }
      }}
      className="ml-3 rounded-2xl border px-4 py-2 text-sm font-semibold transition hover:bg-[var(--color-muted)]"
    >
      Sign in with Google
    </button>
  );
}