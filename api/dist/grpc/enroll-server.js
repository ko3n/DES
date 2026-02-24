import path from 'path';
import { fileURLToPath } from 'url';
import grpc from '@grpc/grpc-js';
import protoLoader from '@grpc/proto-loader';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROTO_PATH = path.resolve(__dirname, '../../protos/enroll.proto');
const packageDef = protoLoader.loadSync(PROTO_PATH, {});
const grpcObject = grpc.loadPackageDefinition(packageDef);
const enrollPackage = grpcObject.enroll;
// Supabase client using service role
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
// ----- RPC Implementations -----
// Get all enrollments for a student
async function getEnrollments(call, callback) {
    const student_id = call.request.student_id;
    try {
        const { data, error } = await supabase
            .from('enrollments')
            .select(`
        course_id,
        courses (
          id,
          course_code,
          course_name,
          faculty_id
        )
      `)
            .eq('student_id', student_id);
        if (error) {
            console.error('[gRPC] getEnrollments error:', error);
            return callback({ code: grpc.status.INTERNAL, message: 'Failed to fetch enrollments' }, null);
        }
        const courses = (data ?? []).map((e) => ({
            id: e.courses.id,
            code: e.courses.course_code,
            title: e.courses.course_name,
            faculty_id: e.courses.faculty_id ?? ''
        }));
        callback(null, { courses });
    }
    catch (err) {
        console.error('[gRPC] getEnrollments unexpected error:', err);
        callback({ code: grpc.status.INTERNAL, message: 'Unexpected server error' }, null);
    }
}
// Enroll a student in a course
async function enrollStudent(call, callback) {
    const { student_id, course_id } = call.request;
    try {
        const { data, error } = await supabase
            .from('enrollments')
            .insert([{ student_id, course_id }])
            .select(`id, course_id, grade, courses(id, course_code, course_name, faculty_id)`);
        if (error) {
            console.error('[gRPC] enrollStudent error:', error);
            return callback({ code: grpc.status.INTERNAL, message: 'Failed to enroll student' }, null);
        }
        const enrollment = data[0];
        callback(null, { success: true, enrollment });
    }
    catch (err) {
        console.error('[gRPC] enrollStudent unexpected error:', err);
        callback({ code: grpc.status.INTERNAL, message: 'Unexpected server error' }, null);
    }
}
// Get grades for a student
async function getGrades(call, callback) {
    const student_id = call.request.student_id;
    try {
        const { data, error } = await supabase
            .from('enrollments')
            .select(`
        id,
        course_id,
        grade,
        courses (
          id,
          course_code,
          course_name,
          faculty_id
        )
      `)
            .eq('student_id', student_id);
        if (error) {
            console.error('[gRPC] getGrades error:', error);
            return callback({ code: grpc.status.INTERNAL, message: 'Failed to fetch grades' }, null);
        }
        const grades = (data ?? []).map((e) => ({
            enrollment_id: e.id,
            course_id: e.course_id,
            grade: e.grade,
            course: e.courses
        }));
        callback(null, { grades });
    }
    catch (err) {
        console.error('[gRPC] getGrades unexpected error:', err);
        callback({ code: grpc.status.INTERNAL, message: 'Unexpected server error' }, null);
    }
}
// ----- Start gRPC Server -----
export function startEnrollGrpcServer(port = 50052) {
    const server = new grpc.Server();
    server.addService(enrollPackage.EnrollService.service, {
        GetEnrollments: getEnrollments,
        EnrollStudent: enrollStudent,
        GetGrades: getGrades
    });
    const bindAddress = `0.0.0.0:${port}`;
    server.bindAsync(bindAddress, grpc.ServerCredentials.createInsecure(), (err, boundPort) => {
        if (err) {
            console.error('[gRPC] Failed to start EnrollService:', err);
            return;
        }
        console.log(`[gRPC] EnrollService running on ${bindAddress} (bound: ${boundPort})`);
        server.start();
    });
    return server;
}
// Start server if run directly
if (process.argv[1] === fileURLToPath(import.meta.url)) {
    startEnrollGrpcServer(process.env.ENROLL_GRPC_PORT || 50052);
}
