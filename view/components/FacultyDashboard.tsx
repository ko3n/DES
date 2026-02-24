"use client";
import React, { useState, useEffect } from "react";
import supabase from "@/lib/supabase/client";
import { User } from "@supabase/supabase-js";

type Course = {
  id: string;
  course_code: string;
  course_name: string;
};

type ApiStudent = {
  enrollmentId: string;
  studentId: string;
  grade: string | null;
  name: string;
  studentNumber: string;
};

type StudentMap = { [enrollmentId: string]: ApiStudent };


export default function FacultyDashboard({ user }: { user: User }) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);

  const [initialStudents, setInitialStudents] = useState<StudentMap>({});

  const [students, setStudents] = useState<StudentMap>({});

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [activeTab, setActiveTab] = useState<'manage' | 'add'>('manage');
  const [newCourseCode, setNewCourseCode] = useState("");
  const [newCourseName, setNewCourseName] = useState("");

  // --- Data Fetching ---
  const fetchCourses = async () => {
    const { data: faculty } = await supabase.from("faculties").select("id").eq("user_id", user.id).single();
    if (faculty) {
      const { data } = await supabase.from("courses").select("id, course_code, course_name").eq("faculty_id", faculty.id);
      if (data) setCourses(data);
    }
  };

  useEffect(() => {
    fetchCourses();
  }, [user.id]);

  const fetchStudentsForCourse = async (course: Course) => {
    setSelectedCourse(course);
    setIsLoading(true);
    setStudents({});
    setInitialStudents({});

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated.");

      const backendApiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
      const response = await fetch(`${backendApiUrl}/api/courses/${course.id}/students`, {
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });

      if (!response.ok) throw new Error('Failed to fetch students from the server.');

      const data: { students: ApiStudent[] } = await response.json();

      const studentMap = (data.students || []).reduce((acc, student) => {
        acc[student.enrollmentId] = student;
        return acc;
      }, {} as StudentMap);

      setInitialStudents(studentMap);
      setStudents(studentMap);

    } catch (error) {
      console.error("Fetch students error:", error);
      alert("Could not load student data.");
    } finally {
      setIsLoading(false);
    }
  };


  const handleGradeChange = (enrollmentId: string, newGrade: string) => {
    console.log(`Updating grade for enrollmentId: ${enrollmentId} to: ${newGrade}`); // DEBUG LOG
    setStudents(currentStudents => ({
      ...currentStudents,
      [enrollmentId]: {
        ...currentStudents[enrollmentId],
        grade: newGrade,
      }
    }));
  };



  const handleBulkGradeUpdate = async () => {
    const updates: { enrollment_id: string, grade: string }[] = [];

    for (const enrollmentId in students) {
      if (students[enrollmentId].grade !== initialStudents[enrollmentId]?.grade) {
        updates.push({
          enrollment_id: enrollmentId,
          grade: students[enrollmentId].grade || "",
        });
      }
    }

    if (updates.length === 0) {
      alert("No changes to save.");
      return;
    }

    setIsSaving(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated.");

      const backendApiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
      const response = await fetch(`${backendApiUrl}/api/enrollments/grades`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ updates }), // Now 'updates' contains the correct data
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Server responded with an error.');
      }

      alert("Grades saved successfully!");
      setInitialStudents(students);

    } catch (error) {
      console.error("Error saving grades:", error);
      const errorMessage = error instanceof Error ? error.message : "An unknown error occurred.";
      alert(`Error saving grades: ${errorMessage}`);
    } finally {
      setIsSaving(false);
    }
  };


  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data: faculty } = await supabase.from("faculties").select("id").eq("user_id", user.id).single();
    if (!faculty) {
      alert("Error: Could not find your faculty profile.");
      return;
    }
    const { error } = await supabase.from("courses").insert({
      course_code: newCourseCode.toUpperCase().trim(),
      course_name: newCourseName.trim(),
      faculty_id: faculty.id,
    });
    if (error) {
      alert("Error adding course: " + error.message);
    } else {
      alert("Course added successfully!");
      setNewCourseCode("");
      setNewCourseName("");
      await fetchCourses();
      setActiveTab('manage');
    }
  };

  const studentList = Object.values(students);

  return (
    <section className="flex flex-col lg:flex-row gap-8">
      <aside className="w-full lg:w-1/3">
        <div className="space-y-4">
          <h2 className="text-xl font-bold">My Courses</h2>
          <p className="text-sm text-gray-600">Select a course to manage its students.</p>
          <div className="max-h-[60vh] overflow-y-auto space-y-3 pr-2">
            {courses.map(course => (
              <button key={course.id} onClick={() => fetchStudentsForCourse(course)}
                className={`w-full p-4 rounded-lg border text-left transition ${selectedCourse?.id === course.id ? 'bg-blue-50 border-blue-500 shadow-md' : 'hover:bg-gray-100 bg-white'}`}>
                <p className="font-semibold text-[var(--color-primary)]">{course.course_code}</p>
                <p className="text-sm text-gray-800">{course.course_name}</p>
              </button>
            ))}
          </div>
        </div>
      </aside>

      <main className="flex-1 bg-white p-6 lg:p-8 rounded-xl shadow-sm">
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex gap-6" aria-label="Tabs">
            <button
              onClick={() => setActiveTab('manage')}
              className={`shrink-0 border-b-2 px-1 pb-4 text-sm font-medium ${activeTab === 'manage'
                  ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                  : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                }`}
            >
              Manage Grades
            </button>
            <button
              onClick={() => setActiveTab('add')}
              className={`shrink-0 border-b-2 px-1 pb-4 text-sm font-medium ${activeTab === 'add'
                  ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                  : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                }`}
            >
              Add New Course
            </button>
          </nav>
        </div>

        <div className="mt-6">
          {activeTab === 'manage' && (
            <div>
              {selectedCourse ? (
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold">Enrolled Students in {selectedCourse.course_code}</h2>
                  {isLoading && <p>Loading students...</p>}
                  {!isLoading && studentList.length === 0 && <div className="rounded-lg bg-gray-50 p-4 border text-center text-sm text-gray-500">No students are enrolled in this course.</div>}
                  {studentList.length > 0 && (
                    <>
                      <div className="space-y-3">
                        {studentList.map(student => (
                          <div key={student.enrollmentId} className="flex items-center gap-4 rounded-lg bg-white p-3 border">
                            <p className="flex-1 font-medium">{student.name}</p>
                            <input
                              type="text"
                              placeholder="N/A"
                              value={student.grade || ''}
                              onChange={(e) => handleGradeChange(student.enrollmentId, e.target.value)}
                              className="w-24 rounded-md border-gray-300 shadow-sm" />
                          </div>
                        ))}
                      </div>
                      <div className="mt-6 flex justify-end">
                        <button onClick={handleBulkGradeUpdate} disabled={isSaving}
                          className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed">
                          {isSaving ? "Saving..." : "Save All Changes"}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex h-full items-center justify-center rounded-lg border-2 border-dashed bg-gray-50 p-12"><div className="text-center"><h3 className="text-lg font-semibold text-gray-900">Select a course</h3><p className="mt-1 text-sm text-gray-500">Choose a course from the list to see its students.</p></div></div>
              )}
            </div>
          )}

          {activeTab === 'add' && (
            <div>
              <h2 className="text-lg font-semibold">Add a New Course</h2>
              <form onSubmit={handleAddCourse} className="mt-4 p-4 border rounded-lg bg-white space-y-3">
                <div>
                  <label htmlFor="courseCode" className="block text-sm font-medium text-gray-700">Course Code</label>
                  <input id="courseCode" type="text" placeholder="e.g., STDISCM" value={newCourseCode}
                    onChange={(e) => setNewCourseCode(e.target.value)} required
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm" />
                </div>
                <div>
                  <label htmlFor="courseName" className="block text-sm font-medium text-gray-700">Course Name</label>
                  <input id="courseName" type="text" placeholder="e.g., Distributed Systems" value={newCourseName}
                    onChange={(e) => setNewCourseName(e.target.value)} required
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm" />
                </div>
                <button type="submit" className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-opacity-90 disabled:bg-gray-400">
                  Add Course
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
    </section>
  );
}