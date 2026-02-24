import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  // if "next" is in param, use it as the redirect URL
  let next = searchParams.get("next") ?? "/";
  if (!next.startsWith("/")) {
    next = "/";
  }

  if (code) {
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const user = data?.session?.user;
        const forwardedHost = request.headers.get("x-forwarded-host");
        // enforce domain allowlist: only @dlsu.edu.ph
        // if (user?.email && !user.email.endsWith("@dlsu.edu.ph")) {
        //   try {
        //     // remove unauthorized user
        //     await supabase.auth.admin.deleteUser(user.id);
        //   } catch (e) {
        //     console.error("Failed to delete unauthorized user:", e);
        //   }
        //   return NextResponse.redirect(`${origin}/auth/unauthorized`);
        // }

        const isLocalEnv = process.env.NODE_ENV === "development";
        if (isLocalEnv) {
          return NextResponse.redirect(`${origin}${next}`);
        } else if (forwardedHost) {
          return NextResponse.redirect(`https://${forwardedHost}${next}`);
        } else {
          return NextResponse.redirect(`${origin}${next}`);
        }
      } else {
        console.error("exchangeCodeForSession error:", error);
      }
    } catch (err) {
      console.error("Error handling OAuth callback:", err);
    }
  }

  return NextResponse.redirect(`${origin}/auth/auth-code-error`);
}