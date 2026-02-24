import { Router } from 'express';
import supabase from '../lib/supabaseClient.js';

const router = Router();

interface GradeUpdate {
  enrollment_id: string;
  grade: string;
}

router.post('/', async (req, res) => {
  try {
    const user = (req as any).user;
    const { course_id } = req.body;

    if (!course_id) {
      return res.status(400).json({ error: 'Missing course_id in request body.' });
    }

    const { data: student, error: studentError } = await supabase
      .from('students')
      .select('id')
      .eq('user_id', user.id)
      .single();

    if (studentError) throw studentError;
    if (!student) {
      return res.status(404).json({ error: "Student profile not found for the authenticated user." });
    }

    const { data, error } = await supabase
      .from('enrollments')
      .insert({
        student_id: student.id,
        course_id: course_id
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({ error: 'You are already enrolled in this course.' });
      }
      throw error;
    }

    res.status(201).json({ success: true, enrollment: data });
  } catch (error: any) {
    console.error('Error in POST /enrollments:', error);
    res.status(500).json({ error: 'Failed to enroll in course.', details: error.message });
  }
});


router.patch('/grades', async (req, res) => {
  try {
    const { updates } = req.body as { updates: GradeUpdate[] };

    if (!updates || !Array.isArray(updates) || updates.length === 0) {
      return res.status(400).json({ error: 'Invalid request body. "updates" array is required.' });
    }

    const updatePromises = updates.map(update =>
      supabase
        .from('enrollments')
        .update({ grade: update.grade })
        .eq('id', update.enrollment_id)
    );

    const results = await Promise.all(updatePromises);

    const errors = results.filter(result => result.error);
    if (errors.length > 0) {
      console.error('One or more grade updates failed:', errors);
      return res.status(500).json({
        error: 'Could not save all grades.',
        details: errors.map(e => e.error?.message)
      });
    }

    res.status(200).json({ message: 'Grades updated successfully.' });
  } catch (error: any) {
    console.error('Fatal error in /grades PATCH route:', error);
    res.status(500).json({ error: 'A critical server error occurred.', details: error.message });
  }
});

export default router;