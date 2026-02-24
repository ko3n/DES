"use server";
import { jwtVerify, type JWTPayload } from "jose";
import { createClient } from "@/lib/supabase/server";

type SupabaseJwtPayload = JWTPayload & {
  app_metadata?: {
    role?: string;
  };
};

export async function getUserRole() {
  const supabase = createClient();

  const {
    data: { session },
  } = await supabase.auth.getSession();

  let role: string | undefined;

  if (session) {
    const token = session.access_token;
    try {
      const secret = new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET);
      const { payload } = await jwtVerify<SupabaseJwtPayload>(token, secret);
      role = payload.app_metadata?.role;
    } catch (error) {
      console.error("Failed to verify token:", error);
    }
  }

  return role;
}
