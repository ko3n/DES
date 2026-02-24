"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import supabase from "@/lib/supabase/client";
import { User } from "@supabase/supabase-js";
import FacultyDashboard from "@/components/FacultyDashboard";
import { fetchCourses, enrollCourse, getCurrentUser } from '@/lib/api';

type UserProfile = { role: string | null };

interface Course {
  id: string;
  course_code: string;
  course_name: string;
  slots?: string;
  faculty_id?: string;
}

const StudentDashboard = ({ user }: { user: User }) => {
  const router = useRouter();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userr, setUserr] = useState<any>(null);
  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [enrolledCourses, setEnrolledCourses] = useState<string[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        setUserr(session?.user || null);
        console.log('Auth state changed:', session?.user ? 'Signed in' : 'Signed out');
        if (session?.user) await loadEnrollments(session.user.id);
      }
    );

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      console.log('Fetching courses and user...');
      const [coursesData, userData] = await Promise.all([fetchCourses(), getCurrentUser()]);

      if (coursesData.error) {
        setError(coursesData.error);
      } else if (coursesData.courses) {
        setCourses(coursesData.courses);
      }

      setUserr(userData);

      if (userData) {
        await loadEnrollments(userData.id);
      } else {
        setEnrolledCourses([]);
      }

    } catch (err) {
      console.error('Error loading data:', err);
      setError('Failed to load data');
    } finally {
      setLoading(false);
    }
  }

  async function loadEnrollments(userId: string) {
    try {
      // Get student's row in 'students' table
      const { data: studentRow, error: studentError } = await supabase
        .from('students')
        .select('id')
        .eq('user_id', userId)
        .single();

      if (studentError || !studentRow) {
        console.warn('Student record not found. You must have a row in students first.');
        setEnrolledCourses([]);
        return;
      }

      const student_id = studentRow.id;

      // Fetch enrolled courses
      const { data: enrollments, error: enrollError } = await supabase
        .from('enrollments')
        .select('course_id')
        .eq('student_id', student_id);

      if (!enrollError && enrollments) {
        setEnrolledCourses(enrollments.map(e => e.course_id));
      }

    } catch (err) {
      console.error('Error fetching enrollments:', err);
      setEnrolledCourses([]);
    }
  }

  async function handleEnroll(courseId: string) {
    if (!user) {
      alert('Please sign in to enroll');
      return;
    }

    // Prevent duplicate enrollment
    if (enrolledCourses.includes(courseId)) {
      alert('You are already enrolled in this course.');
      return;
    }

    setEnrolling(courseId);
    try {
      console.log('Attempting to enroll in course:', courseId);
      const result = await enrollCourse(courseId);
      console.log('Enrollment result:', result);
      alert('Successfully enrolled!');
      await loadData(); // refresh data and enrolled courses
    } catch (error: any) {
      console.error('Enrollment error:', error);
      alert(error.message || 'Failed to enroll');
    } finally {
      setEnrolling(null);
    }
  }

  return (
    <section>
      <h2 className="text-lg font-semibold">View Available Courses</h2>
      <div className="flex flex-row justify-between mb-3">
        <p className="mt-1 text-sm text-[var(--color-primary-70)]">Currently accepting enrollment</p>
        <button
          onClick={loadData}
          className="ml-auto rounded-full border border-[var(--color-primary-15)] px-4 py-1.5 text-xs font-semibold text-[var(--color-primary)] transition hover:border-[var(--color-primary-40)]"
        >
          Refresh
        </button>
      </div>

      <div className="mt-5 space-y-3">
        {loading ? (
          <div className="text-center py-8">
            <p className="text-sm text-[var(--color-primary-70)]">
              Loading courses...
            </p>
          </div>
        ) : error ? (
          <div className="text-center py-8">
            <p className="text-xs text-[var(--color-primary-60)]">
              API is currently offline. Please try again later.
            </p>
          </div>
        ) : courses.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-sm text-[var(--color-primary-70)]">
              No courses available at this time.
            </p>
          </div>
        ) : (
          courses.map((course) => (
            <article
              key={course.id}
              className="flex items-center gap-4 rounded-2xl border border-transparent bg-white/90 px-4 py-3 text-[var(--color-primary)] shadow-sm shadow-[0_10px_25px_var(--color-ink-05)] transition hover:border-[var(--color-muted-60)]"
            >
              <div className="mr-2 min-w-[60px] rounded-2xl bg-[var(--color-surface)] px-3 py-2 text-center text-xs font-semibold text-[var(--color-accent)]">
                {course.course_code}
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                  {course.course_name}
                </h3>
                <div className='flex flex-row items-center mt-1'>
                  <p className="text-xs text-[var(--color-primary-70)]">
                    Open
                  </p>
                </div>
              </div>

              <button
                onClick={() => handleEnroll(course.id)}
                disabled={enrolling === course.id || !user || enrolledCourses.includes(course.id)}
                className="rounded-full border border-[var(--color-primary-30)] px-3 py-1 text-[11px] font-semibold text-[var(--color-primary)] transition hover:border-[var(--color-primary-60)] disabled:opacity-50 disabled:cursor-not-allowed"
                title={!user ? 'Please sign in to enroll' : enrolledCourses.includes(course.id) ? 'Already enrolled' : ''}
              >
                {enrolling === course.id ? 'Enrolling...' : enrolledCourses.includes(course.id) ? 'Enrolled' : 'Enroll'}
              </button>
            </article>
          ))
        )}
      </div>

      <div className="mt-4">
        <button
          onClick={() => router.push("/view-grades")}
          className="rounded-2xl bg-[var(--color-primary)] px-6 py-2 text-sm font-semibold text-white transition hover:bg-[var(--color-primary-dark)]"
        >
          View My Grades
        </button>
      </div>
    </section>
  );
};

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkUserRole = async () => {
      const { data: authData, error: authError } = await supabase.auth.getSession();
      if (authError || !authData.session) { router.push("/"); return; }
      const currentUser = authData.session.user;
      const { data: userProfile, error: profileError } = await supabase
        .from("users")
        .select("role")
        .eq("id", currentUser.id)
        .single();
      if (profileError || !userProfile) {
        router.push("/onboarding");
        return;
      }
      if (!userProfile.role) {
        router.push("/onboarding");

      } else {
        setUser(currentUser);
        setProfile(userProfile);
        setLoading(false);
      }
    };
    checkUserRole();
  }, [router]);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }
  if (!user || !profile?.role) { return null; }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[var(--color-surface)] to-[var(--color-muted)] text-[var(--color-ink)]">
      <div className="mx-auto max-w-4xl px-6 py-10">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-[var(--color-primary-70)]">Signed in as {user.email}</p>
        </header>
        <main className="rounded-2xl bg-white/95 p-6 shadow">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Welcome, {user.user_metadata?.name ?? user.email}</h2>
            <span className="rounded-full bg-[var(--color-primary-10)] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[var(--color-primary)]">
              {profile.role}
            </span>
          </div>

          {profile.role === 'faculty' && <FacultyDashboard user={user} />}
          {profile.role === 'student' && <StudentDashboard user={user} />}

          <div className="mt-6 border-t pt-4">
            <button
              onClick={async () => { await supabase.auth.signOut(); window.location.href = "/"; }}
              className="rounded-2xl bg-gray-200 px-4 py-2 text-sm font-semibold transition hover:bg-gray-300">
              Sign out
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}