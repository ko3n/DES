import path from 'path';
import { fileURLToPath } from 'url';
import grpc from '@grpc/grpc-js';
import protoLoader from '@grpc/proto-loader';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROTO_PATH = path.resolve(__dirname, '../../protos/grades.proto');
const packageDef = protoLoader.loadSync(PROTO_PATH, {});
const grpcObject = grpc.loadPackageDefinition(packageDef);
const gradesPackage = grpcObject.grades;
// Supabase client using service role
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
// ----- RPC Implementations -----
async function getGrades(call, callback) {
    // protobuf-js / grpc-js converts snake_case fields to camelCase on the JS side
    // so accept both `studentId` (camelCase) and `student_id` (snake_case) for safety
    const auth_user_id = call.request.studentId ?? call.request.student_id;
    console.log(`[Grades gRPC] Attempting to map user_id: ${auth_user_id}`);
    if (!auth_user_id) {
        console.warn('[Grades gRPC] Missing student id on request');
        return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'Missing student_id in request' }, null);
    }
    try {
        const { data: studentRow, error: studentError } = await supabase
            .from('students')
            .select('id')
            .eq('user_id', auth_user_id)
            .maybeSingle();
        if (studentError) {
            console.error('[CRITICAL SUPABASE ERROR - Student Mapping]:', JSON.stringify(studentError, null, 2));
            return callback({ code: grpc.status.INTERNAL, message: 'Database query failed during student lookup' }, null);
        }
        if (!studentRow) {
            console.warn(`[Student Mapping Warning]: Auth user ${auth_user_id} has no student record. Returning empty grades list.`);
            return callback(null, { grades: [] });
        }
        const student_id_pk = studentRow.id;
        const { data: enrollments, error: enrollError } = await supabase
            .from('enrollments')
            .select(
        // alias the related courses row to `course` so the nested object is predictable
        `id, course_id, grade, course: courses(id, course_code, course_name)`)
            .eq('student_id', student_id_pk)
            .order('id', { ascending: true });
        // debug the raw enrollments returned from the DB to verify nested course payload
        console.debug('[Grades gRPC] Raw enrollments:', JSON.stringify(enrollments, null, 2));
        if (enrollError) {
            console.error('[CRITICAL SUPABASE ERROR - Enrollments]:', JSON.stringify(enrollError, null, 2));
            return callback({ code: grpc.status.INTERNAL, message: 'Database query failed during grade fetch' }, null);
        }
        const grades = (enrollments ?? []).map((e) => {
            const courseObj = e.courses ?? e.course ?? null;
            return {
                enrollment_id: e.id,
                course_id: e.course_id,
                grade: String(e.grade || ''),
                course: courseObj ? {
                    id: courseObj.id,
                    course_code: courseObj.course_code ?? courseObj.courseCode ?? '',
                    course_name: courseObj.course_name ?? courseObj.courseName ?? ''
                } : null
            };
        });
        callback(null, { grades });
    }
    catch (err) {
        console.error('[Server Exception]:', err);
        callback({ code: grpc.status.INTERNAL, message: 'Unexpected server error' }, null);
    }
}
// ----- Start gRPC Server -----
export function startGradesGrpcServer(port = 50053) {
    const server = new grpc.Server();
    server.addService(gradesPackage.GradesService.service, {
        GetGrades: getGrades
    });
    const bindAddress = `0.0.0.0:${port}`;
    server.bindAsync(bindAddress, grpc.ServerCredentials.createInsecure(), (err, boundPort) => {
        if (err) {
            console.error('[gRPC] Failed to start GradesService:', err);
            return;
        }
        console.log(`[gRPC] GradesService running on ${bindAddress} (bound: ${boundPort})`);
        server.start();
    });
    return server;
}
// Start server if run directly
if (process.argv[1] === fileURLToPath(import.meta.url)) {
    startGradesGrpcServer(process.env.GRADES_GRPC_PORT || 50053);
}
