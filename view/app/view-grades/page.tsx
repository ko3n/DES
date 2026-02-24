"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import supabase from "@/lib/supabase/client";
import { User } from "@supabase/supabase-js";

type Grade = {
  enrollmentId: string;
  grade: string | null;
  course: {
    courseId: string;
    courseCode: string | null;
    courseName: string | null;
  };
};


export default function ViewGradesPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchGrades = async () => {
      try {
        // Check authentication
        const { data: authData, error: authError } = await supabase.auth.getSession();
        if (authError || !authData.session) {
          console.log("No session found, redirecting to home");
          router.push("/");
          return;
        }

        const currentUser = authData.session.user;
        setUser(currentUser);

        // Get the access token
        const accessToken = authData.session.access_token;
        console.log("Access token obtained:", accessToken ? "Yes" : "No");

        // Fetch grades from the API
        const apiUrl = process.env.NEXT_PUBLIC_GRADES_API_URL || "http://localhost:4000/api";
        console.log("Fetching from:", `${apiUrl}/students/grades`);
        
        const response = await fetch(`${apiUrl}/students/grades`, { 
          method: "GET",
          headers: {
            "Authorization": `Bearer ${accessToken}`,
            "Content-Type": "application/json"
          }
        });

        console.log("Response status:", response.status);
        
        if (!response.ok) {
          const errorText = await response.text();
          console.log("Error response:", errorText);
          throw new Error(`Failed to fetch grades: ${response.status}`);
        }

        const data = await response.json();
        setGrades(data.grades || []);
      } catch (err) {
        console.error("Full error:", err);
        setError(err instanceof Error ? err.message : "Failed to load grades");
      } finally {
        setLoading(false);
      }
    };

    fetchGrades();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-[var(--color-surface)] to-[var(--color-muted)] text-[var(--color-ink)]">
        <div className="text-center">
          <div className="text-lg font-semibold mb-2">Loading your grades...</div>
          <div className="text-sm text-[var(--color-primary-70)]">Please wait</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[var(--color-surface)] to-[var(--color-muted)] text-[var(--color-ink)]">
      <div className="mx-auto max-w-4xl px-6 py-10">
        <header className="mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-semibold">My Grades</h1>
              <p className="text-sm text-[var(--color-primary-70)]">View your course grades</p>
            </div>
          </div>
        </header>

        <main className="rounded-2xl bg-white/95 p-6 shadow">
          {error && (
            <div className="mb-4 rounded-lg bg-red-100 p-4 text-red-800">
              <p className="font-semibold">Error</p>
              <p className="text-sm">{error}</p>
            </div>
          )}

          {grades.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-lg font-semibold text-[var(--color-ink)] mb-2">No grades yet</p>
              <p className="text-sm text-[var(--color-primary-70)]">
                You haven't been enrolled in any courses or grades haven't been assigned yet.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-[var(--color-primary-20)]">
                    <th className="text-left px-4 py-3 font-semibold text-[var(--color-primary)]">Course Code</th>
                    <th className="text-left px-4 py-3 font-semibold text-[var(--color-primary)]">Course Name</th>
                    <th className="text-center px-4 py-3 font-semibold text-[var(--color-primary)]">Grade</th>
                  </tr>
                </thead>
                  <tbody>
                    {grades.map((grade) => (
                      <tr
                        key={grade.enrollmentId}
                        className="border-b border-[var(--color-primary-10)] hover:bg-[var(--color-primary-05)] transition"
                      >
                        <td className="px-4 py-3 font-semibold text-[var(--color-primary)]">
                          {grade.course?.courseCode || "—"}
                        </td>

                        <td className="px-4 py-3 text-[var(--color-ink)]">
                          {grade.course?.courseName || "—"}
                        </td>

                        <td className="px-4 py-3 text-center">
                          <span className="inline-block rounded-full bg-[var(--color-primary-10)] px-3 py-1 font-bold text-[var(--color-primary)]">
                            {grade.grade || "—"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
              </table>
            </div>
          )}

          <div className="mt-6 border-t border-[var(--color-primary-20)] pt-4">
            <button
              onClick={() => router.back()}
              className="rounded-2xl bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--color-primary-dark)]"
            >
              Back to Dashboard
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}