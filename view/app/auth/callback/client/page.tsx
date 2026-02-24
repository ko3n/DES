"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import supabase from "@/lib/supabase/client";

function parseHash(hash: string) {
  if (!hash) return {} as Record<string, string>;
  const h = hash.startsWith("#") ? hash.slice(1) : hash;
  return Object.fromEntries(
    h.split("&").map((p) => p.split("=").map(decodeURIComponent))
  );
}

export default function OAuthClientCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    (async () => {
      try {
        console.log("OAuth client callback: starting processing", {
          href: window.location.href,
        });
        const url = new URL(window.location.href);
        const searchParams = url.searchParams;
        const next = (searchParams.get("next") ?? "/") as string;

        // If provider returned a code in query, forward to server-side exchange
        const code = searchParams.get("code");
        if (code) {
          // navigate to server route to perform code exchange and domain validation
          window.location.href = `/auth/callback?code=${encodeURIComponent(
            code
          )}&next=${encodeURIComponent(next)}`;
          return;
        }

        // Otherwise, handle implicit/fragment tokens
        const hash = parseHash(window.location.hash);
        const access_token = hash["access_token"];
        const refresh_token = hash["refresh_token"];

        if (access_token) {
          console.log("OAuth client callback: found access_token in hash");
          // set the session in the client
          const setResult = await supabase.auth.setSession({
            access_token,
            refresh_token,
          });
          console.log("supabase.auth.setSession result:", setResult);

          // verify session
          const sessionResult = await supabase.auth.getSession();
          console.log(
            "supabase.auth.getSession after setSession:",
            sessionResult
          );

          // validate domain
          const { data: userData, error: userError } =
            await supabase.auth.getUser();
          if (userError) {
            console.error(
              "Failed to get user after setting session:",
              userError
            );
            router.replace("/auth/auth-code-error");
            return;
          }

          const email = userData?.user?.email ?? "";
          console.log("OAuth client callback: user email:", email);
          // if (!email.endsWith("@dlsu.edu.ph")) {
          //   // not allowed, sign out and redirect
          //   await supabase.auth.signOut();
          //   router.replace("/auth/unauthorized");
          //   return;
          // }

          // success
          router.replace(next);
          return;
        }

        // No code or token found
        router.replace("/auth/auth-code-error");
      } catch (err) {
        console.error("Error in OAuth client callback:", err);
        router.replace("/auth/auth-code-error");
      }
    })();
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div>Processing sign-in...</div>
    </div>
  );
}
