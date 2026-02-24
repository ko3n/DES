import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
const router = Router();
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
// GET all courses
router.get('/', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('courses')
            .select('*');
        if (error)
            throw error;
        res.json({ courses: data });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
export default router;
