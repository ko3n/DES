import { Router } from 'express';
import grpc from '@grpc/grpc-js';
import protoLoader from '@grpc/proto-loader';
import path from 'path';
import { fileURLToPath } from 'url';
const router = Router();
// Resolve proto path
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENROLL_PROTO = path.resolve(__dirname, '../../protos/enroll.proto');
const packageDef = protoLoader.loadSync(ENROLL_PROTO);
const grpcObj = grpc.loadPackageDefinition(packageDef).enroll;
// gRPC client pointing to your enroll-server
const enrollClient = new grpcObj.EnrollService(process.env.ENROLL_GRPC_ADDR || 'localhost:50052', grpc.credentials.createInsecure());
// POST enroll student via gRPC
router.post('/', async (req, res) => {
    try {
        // Check if user is authenticated
        if (!req.session.user) {
            return res.status(401).json({ error: 'Not authenticated' });
        }
        const { course_id } = req.body;
        const student_id = req.session.user.id;
        if (!course_id) {
            return res.status(400).json({ error: 'Missing course_id' });
        }
        // Call gRPC EnrollService
        enrollClient.EnrollStudent({ student_id, course_id }, (err, response) => {
            if (err) {
                console.error('[gRPC] Enrollment error:', err);
                return res.status(500).json({ error: 'Failed to enroll student' });
            }
            res.json({ success: true, enrollment: response.enrollment });
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
export default router;
