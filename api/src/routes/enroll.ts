import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';

const router = Router();
const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_ANON_KEY!
);

// POST enroll student
router.post('/', async (req, res) => {
  try {
    // Check if user is authenticated
    if (!(req.session as any).user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const { course_id } = req.body;
    const student_id = (req.session as any).user.id;

    if (!course_id) {
      return res.status(400).json({ error: 'Missing course_id' });
    }

    const { data, error } = await supabase
      .from('enrollments')
      .insert([{ student_id, course_id }])
      .select('*');

    if (error) throw error;

    res.json({ success: true, enrollment: data[0] });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;