"use client";
import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import supabase from "@/lib/supabase/client";
import { User } from "@supabase/supabase-js";

export default function OnboardingPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  useEffect(() => {
    const checkSession = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) {
        router.push("/"); // Not logged in, redirect home
      } else {
        setUser(data.session.user);
      }
      setIsCheckingSession(false);
    };
    checkSession();
  }, [router]);

  const handleRoleSelection = async (role: "student" | "faculty") => {
    if (!user) return;
    setLoading(true);

    try {
      const { error: roleError } = await supabase
        .from("users")
        .update({ role: role })
        .eq("id", user.id);

      if (roleError) throw roleError;

      if (role === "student") {
        const { error: studentError } = await supabase
          .from("students")
          .insert({ user_id: user.id, student_number: user.id });
        if (studentError) throw studentError;

      } else if (role === "faculty") {
        const { error: facultyError } = await supabase
          .from("faculties")
          .insert({ user_id: user.id, employee_id: user.id });
        if (facultyError) throw facultyError;
      }
      
      router.push("/dashboard"); 
    } catch (error) {
      console.error("Error during onboarding:", error);
      alert("There was an error completing your profile. Please try again.");
      setLoading(false);
    }
  };

  if (isCheckingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[var(--color-surface)] to-[var(--color-muted)] text-[var(--color-ink)]">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-10 px-6 py-10 sm:px-10">
        <header className="rounded-3xl bg-white/90 px-6 py-5 shadow-xl shadow-[0_25px_60px_var(--color-primary-15)]">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 text-lg font-semibold text-[var(--color-primary)]">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--color-primary)] text-white">
                ES
              </span>
              <div>
                <p>Enrollment System</p>
                <p className="text-xs font-normal text-[var(--color-primary-70)]">
                  University Registrar · Problem Set 4
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex flex-col gap-8">
          <section className="flex justify-center">
            {/* The same styled box from your main page */}
            <div className="w-full max-w-lg rounded-[32px] border border-[var(--color-primary-20)] bg-white/95 px-8 py-10 text-left shadow-2xl shadow-[0_25px_60px_var(--color-primary-20)]">
              <h1 className="mt-2 text-3xl font-semibold text-[var(--color-ink)] sm:text-4xl">
                One last step.
              </h1>
              <p className="mt-3 text-sm text-[var(--color-primary-80)]">
                To personalize your experience, please select your role in the university.
              </p>

              {/* Role selection buttons */}
              <div className="mt-6 flex flex-col gap-3">
                <button
                  onClick={() => handleRoleSelection("student")}
                  disabled={loading}
                  className="rounded-2xl bg-[var(--color-primary)] px-4 py-3 font-semibold text-white transition hover:-translate-y-0.5 disabled:opacity-70"
                >
                  I am a Student
                </button>
                <button
                  onClick={() => handleRoleSelection("faculty")}
                  disabled={loading}
                  className="rounded-2xl border px-4 py-3 font-semibold transition hover:bg-[var(--color-muted)] disabled:opacity-70"
                >
                  I am a Faculty Member
                </button>
              </div>
            </div>
          </section>
        </main>

        <footer className="mt-auto rounded-3xl bg-[var(--color-ink)] px-6 py-5 text-sm text-[var(--color-surface)] shadow-xl shadow-black/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>© {new Date().getFullYear()} Enrollment System</p>
            <p className="text-[var(--color-accent)]">
              Office of the University Registrar
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}