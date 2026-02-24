import { Router } from 'express';
import supabase from '../lib/supabaseClient.js';

const router = Router();

interface FormattedStudent {
  enrollment_id: string;
  student_id: string;
  name: string;
  student_number: string;
  grade: string | null;
}

router.get('/', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('courses')
      .select('*'); // Select all columns from the courses table

    if (error) throw error;

    res.json(data); // Send the array of courses back
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});


router.get('/:courseId/students', async (req, res) => {
  try {
    const { courseId } = req.params;

    const { data: enrollments, error: enrollmentsError } = await supabase
      .from('enrollments')
      .select('id, student_id, grade')
      .eq('course_id', courseId);

    if (enrollmentsError) throw enrollmentsError;
    if (!enrollments || enrollments.length === 0) {
      return res.json([]); // No enrollments, return empty array.
    }

    const studentIds = enrollments.map(e => e.student_id);
    const { data: students, error: studentsError } = await supabase
      .from('students')
      .select('id, user_id, student_number')
      .in('id', studentIds);

    if (studentsError) throw studentsError;

    const userIds = students.map(s => s.user_id);
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('id, name')
      .in('id', userIds);

    if (usersError) throw usersError;

    const studentMap = new Map(students.map(s => [s.id, s]));
    const userMap = new Map(users.map(u => [u.id, u]));

    const formattedStudents: FormattedStudent[] = enrollments.map(enrollment => {
      const student = studentMap.get(enrollment.student_id);
      const user = student ? userMap.get(student.user_id) : undefined;

      return {
        enrollment_id: enrollment.id,
        student_id: enrollment.student_id,
        grade: enrollment.grade,
        student_number: student?.student_number ?? 'N/A',
        name: user?.name ?? 'Unknown User'
      };
    });

    console.log('Successfully sending manually joined students:', formattedStudents);
    res.json(formattedStudents);

  } catch (error: any) {
    console.error('Final manual-join route error:', error);
    res.status(500).json({ error: 'Failed to fetch students', details: error.message });
  }
});

export default router;