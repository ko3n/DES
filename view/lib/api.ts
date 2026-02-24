
import supabase from "./supabase/client";

const API_URL = 'http://localhost:4000/api';

async function getAuthToken() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) {
    throw new Error("User is not authenticated. Please log in.");
  }
  return session.access_token;
}

export async function fetchCourses() {
  try {
    const token = await getAuthToken();
        console.log(`[DEBUG] Attempting to fetch from this exact URL: ${API_URL}/courses`);

    const res = await fetch(`${API_URL}/courses`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || `Failed to fetch courses: ${res.status}`);
    }
    
    const data = await res.json();
    return { courses: data }; 

  } catch (error: any) {
    console.error('Fetch Courses Error:', error);
    return { courses: [], error: error.message };
  }
}

export async function enrollCourse(courseId: string) {
  try {
    const token = await getAuthToken();

    const res = await fetch(`${API_URL}/enrollments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ course_id: courseId }),
    });

    if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to enroll');
    }

    return await res.json();

  } catch (error: any) {
    console.error('Enroll Course Error:', error);
    throw error;
  }
}

export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data.user;
}