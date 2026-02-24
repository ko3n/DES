'use client';

import { useEffect, useState } from 'react';
import AuthenticatedArea from "../components/AuthenticatedArea";
import { fetchCourses, enrollCourse, getCurrentUser } from '@/lib/api';
import supabase from '@/lib/supabase/client';

interface Course {
  id: string;
  code: string;
  title: string;
  slots?: string;
  faculty_id?: string;
}

export default function Home() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [enrolledCourses, setEnrolledCourses] = useState<string[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        setUser(session?.user || null);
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

      setUser(userData);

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
            <div className="ml-auto text-sm font-medium text-[var(--color-primary-80)]">
              Official Enrollment Portal
            </div>
          </div>
        </header>

        <main className="flex flex-col gap-8">
          <section className="flex justify-center">
            <div className="w-full max-w-lg rounded-[32px] border border-[var(--color-primary-20)] bg-white/95 px-8 py-10 text-left shadow-2xl shadow-[0_25px_60px_var(--color-primary-20)]">
              <h1 className="mt-2 text-3xl font-semibold text-[var(--color-ink)] sm:text-4xl">
                Sign in to continue.
              </h1>
              <p className="mt-3 text-sm text-[var(--color-primary-80)]">
                Use your university credentials. Switch to faculty mode if
                you're submitting grades.
              </p>

              <AuthenticatedArea />
              
              {user ? (
                <div className="mt-4 rounded-lg bg-green-50 border border-green-200 px-3 py-2">
                  <p className="text-sm text-green-700">
                    ✓ Signed in as {user.email}
                  </p>
                </div>
              ) : (
                <div className="mt-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
                  <p className="text-sm text-amber-700">
                    ⚠ Sign in to enroll in courses
                  </p>
                </div>
              )}

              <p className="mt-6 text-xs text-[var(--color-primary-60)]">
                Need assistance? registrar.support@university.edu
              </p>
            </div>
          </section>
            
          {/* 
          <section className="rounded-[28px] border border-[var(--color-muted-40)] bg-white/65 p-6 shadow-lg shadow-[0_20px_45px_var(--color-primary-10)]">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <p className="text-xs uppercase text-[var(--color-primary-60)]">
                  View available courses
                </p>
                <h2 className="text-lg font-semibold text-[var(--color-primary)]">
                  Currently accepting enrollment
                </h2>
              </div>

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
                      {course.code}
                    </div>
                    <div className="flex-1">
                      <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                        {course.title}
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
          </section>
          */}
        </main>
      </div>
    </div>
  );
}
