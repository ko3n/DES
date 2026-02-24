import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import path from 'path';
import { fileURLToPath } from 'url';
import grpc from '@grpc/grpc-js';
import protoLoader from '@grpc/proto-loader';
dotenv.config();
const app = express();
const PORT = process.env.PORT || 4000;
const COURSE_GRPC_ADDR = process.env.COURSE_GRPC_ADDR || 'localhost:50051';
const AUTH_GRPC_ADDR = process.env.AUTH_GRPC_ADDR || 'localhost:50054';
const GRADES_GRPC_ADDR = process.env.GRADES_GRPC_ADDR || 'localhost:50053';
// Initialize Supabase with service role key to bypass RLS
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false }
});
// Middleware
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true
}));
app.use(express.json());
// gRPC clients setup
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// CourseService client
const COURSE_PROTO_PATH = path.resolve(__dirname, '../protos/course.proto');
const coursePackageDef = protoLoader.loadSync(COURSE_PROTO_PATH);
const courseGrpcObj = grpc.loadPackageDefinition(coursePackageDef)
    .courses;
const courseClient = new courseGrpcObj.CourseService(COURSE_GRPC_ADDR, grpc.credentials.createInsecure());
// AuthService client
const AUTH_PROTO_PATH = path.resolve(__dirname, '../protos/auth.proto');
const authPackageDef = protoLoader.loadSync(AUTH_PROTO_PATH);
const authGrpcObj = grpc.loadPackageDefinition(authPackageDef).auth;
const authClient = new authGrpcObj.AuthService(AUTH_GRPC_ADDR, grpc.credentials.createInsecure());
// Auth middleware - Validates Supabase JWT via gRPC AuthService
async function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res
            .status(401)
            .json({ error: 'Missing or invalid Authorization header' });
    }
    const token = authHeader.replace('Bearer ', '');
    authClient.ValidateToken({ token }, (err, response) => {
        if (err) {
            console.error('[REST Auth] gRPC error from AuthService:', err);
            return res.status(401).json({ error: 'Authentication failed' });
        }
        if (!response.valid || !response.user) {
            console.warn('[REST Auth] Invalid token from AuthService:', response.error);
            return res
                .status(401)
                .json({ error: response.error || 'Invalid or expired token' });
        }
        // Attach user info to request for downstream handlers
        req.user = response.user;
        console.log('[Auth Debug] Attached User:', req.user);
        next();
    });
}
// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'enrollment-api' });
});
// Get current user
app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
});
// gRPC client for EnrollService
const ENROLL_PROTO = path.resolve(__dirname, '../protos/enroll.proto');
const enrollPackageDef = protoLoader.loadSync(ENROLL_PROTO);
const enrollGrpcObj = grpc.loadPackageDefinition(enrollPackageDef).enroll;
const enrollClient = new enrollGrpcObj.EnrollService(process.env.ENROLL_GRPC_ADDR || 'localhost:50052', grpc.credentials.createInsecure());
// COURSES ROUTE - delegates to gRPC CourseService node
app.get('/api/courses', async (req, res) => {
    courseClient.GetCourses({}, (err, response) => {
        if (err) {
            console.error('[REST] Error calling CourseService via gRPC:', err);
            return res.status(500).json({ error: 'Failed to load courses' });
        }
        // Keep response shape same as before for frontend compatibility
        const transformedData = response.courses?.map((course) => ({
            id: course.id,
            code: course.code,
            title: course.title,
            slots: 'Open',
            faculty_id: course.faculty_id
        })) ?? [];
        res.json({ courses: transformedData });
    });
});
// ENROLLMENT ROUTE via gRPC
app.post('/api/enroll', requireAuth, (req, res) => {
    const { course_id } = req.body;
    const student_id = req.user.sub;
    if (!course_id) {
        return res.status(400).json({ error: 'Missing course_id' });
    }
    enrollClient.EnrollStudent({ student_id, course_id }, (err, response) => {
        if (err) {
            console.error('[gRPC] Enrollment error:', err);
            return res.status(500).json({ error: 'Failed to enroll student' });
        }
        res.json({ success: true, enrollment: response.enrollment });
    });
});
// Get enrolled courses via gRPC
app.get('/api/enrollments', requireAuth, (req, res) => {
    const student_id = req.user.sub;
    enrollClient.GetEnrollments({ student_id }, (err, response) => {
        if (err) {
            console.error('[gRPC] GetEnrollments error:', err);
            return res.status(500).json({ error: 'Failed to fetch enrollments' });
        }
        res.json(response.courses.map((c) => c.id)); // keep same response shape
    });
});
// GradesService client
const GRADES_PROTO = path.resolve(__dirname, '../protos/grades.proto');
const gradesPackageDef = protoLoader.loadSync(GRADES_PROTO);
const gradesGrpcObj = grpc.loadPackageDefinition(gradesPackageDef).grades;
const gradesClient = new gradesGrpcObj.GradesService(GRADES_GRPC_ADDR, grpc.credentials.createInsecure());
// VIEW GRADES
app.get('/api/grades', requireAuth, (req, res) => {
    const user = req.user;
    console.log('[Auth Debug] Grades request user:', user);
    const student_id = user?.id ?? user?.sub;
    if (!student_id) {
        return res.status(400).json({ error: 'Missing student id in token' });
    }
    // send as camelCase to align with JS-side proto conversion, but keep snake_case compatibility on server
    gradesClient.GetGrades({ studentId: student_id, student_id }, (err, response) => {
        if (err) {
            console.error('[gRPC] GetGrades error:', err);
            return res.status(500).json({ error: 'Failed to fetch grades' });
        }
        const flattened = (response?.grades || []).map((g, i) => {
            const enrollmentId = g.enrollment_id ?? g.enrollmentId ?? `${g.course_id ?? 'unknown'}-${i}`;
            const courseCode = (g.course && (g.course.course_code ?? g.course.courseCode)) ?? '';
            const courseName = (g.course && (g.course.course_name ?? g.course.courseName)) ?? '';
            if (!courseCode || !courseName) {
                console.warn(`[Grades Flatten] Missing course info for enrollment ${enrollmentId}:`, {
                    courseCode,
                    courseName,
                    raw: g
                });
            }
            return {
                enrollment_id: enrollmentId,
                course_id: g.course_id ?? g.courseId ?? '',
                grade: g.grade ?? '',
                course_code: courseCode,
                course_name: courseName
            };
        });
        res.json({ grades: flattened });
    });
});
// server.ts
app.get('/api/enrollments', requireAuth, async (req, res) => {
    try {
        const student_id = req.user.sub;
        const { data, error } = await supabase
            .from('enrollments')
            .select('course_id')
            .eq('student_id', student_id);
        if (error)
            throw error;
        res.json(data.map((row) => row.course_id)); // array of course IDs
    }
    catch (error) {
        console.error('Error fetching user enrollments:', error);
        res.status(500).json({ error: error.message });
    }
});
// Start server
app.listen(PORT, () => {
    console.log(`API server running on http://localhost:${PORT}`);
    console.log(`Supabase URL: ${process.env.SUPABASE_URL ? 'Configured' : 'NOT CONFIGURED'}`);
    console.log(`Supabase Key: ${process.env.SUPABASE_ANON_KEY ? 'Configured' : 'NOT CONFIGURED'}`);
    console.log(`Course gRPC client target: ${COURSE_GRPC_ADDR}`);
});
export default app;
