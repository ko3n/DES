import { Router } from 'express';
import supabase from '../lib/supabaseClient.js';

const router = Router();

router.get('/grades', async (req, res) => {
  try {
    const user = (req as any).user;

    const { data: student, error: studentError } = await supabase
      .from('students')
      .select('id')
      .eq('user_id', user.id)
      .single();

    if (studentError) throw studentError;
    if (!student) {
      return res.status(404).json({ error: "Student profile not found for the authenticated user." });
    }

    const { data: enrollments, error: enrollError } = await supabase
      .from('enrollments')
      .select(`
        id,
        course_id,
        grade,
        courses (
          course_code,
          course_name
        )
      `)
      .eq('student_id', student.id);

    if (enrollError) throw enrollError;

    const grades = enrollments.map(e => ({
      enrollment_id: e.id,
      course_id: e.course_id,
      course_code: (e.courses as any)?.course_code ?? null,
      course_name: (e.courses as any)?.course_name ?? null,
      grade: e.grade
    }));

    res.json({ grades });

  } catch (error: any) {
    console.error('Error in GET /students/grades:', error);
    res.status(500).json({ error: 'Failed to retrieve grades', details: error.message });
  }
});

router.get('/enrollments', async (req, res) => {
  try {
    const user = (req as any).user;


    const { data, error } = await supabase
      .from('enrollments')
      .select('course_id')
      .eq('student_id', user.id);

    if (error) throw error;

    res.json(data.map(row => row.course_id));

  } catch (error: any) {
    console.error('Error fetching user enrollments:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;