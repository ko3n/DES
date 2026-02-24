import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROTO_PATH = path.resolve(__dirname, '../../protos/grades.proto');

// Proto-loader options to preserve field names and handle longs correctly
const protoLoaderOptions = {
  keepCase: true,      // Preserve field names as-is
  longs: String,       // Return longs as strings
  enums: String,       // Return enums as strings
  defaults: true,      // Include default values
  oneofs: true         // Include oneofs
};

const packageDefinition = protoLoader.loadSync(PROTO_PATH, protoLoaderOptions);
const gradesProto = (grpc.loadPackageDefinition(packageDefinition) as any).grades;

const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
);



const gradesServerImplementation = {

    async getStudentGrades(call: grpc.ServerUnaryCall<any, any>, callback: grpc.sendUnaryData<any>) {
        const { studentId: authUserId } = call.request;
        console.log(`[gRPC GradesService] Received getStudentGrades RPC for auth user ID ${authUserId}.`);

        try {
            const { data: studentProfile, error: studentError } = await supabase
                .from('students')
                .select('id')
                .eq('user_id', authUserId)
                .single();

            if (studentError || !studentProfile) {
                console.error(`[gRPC GradesService] Could not find a student profile for auth user ${authUserId}. LOG: ${studentError?.message}`);
                return callback(null, { grades: [] });
            }

            const actualStudentId = studentProfile.id;
            const { data, error } = await supabase
                .from('enrollments')
                .select('id, grade, courses(id, course_code, course_name)')
                .eq('student_id', actualStudentId);

            if (error) {
                console.error(`[gRPC GradesService] Supabase query failed for student ${actualStudentId}. LOG: ${error.message}`);
                return callback({ code: grpc.status.INTERNAL, message: 'Database query failed' });
            }

            const grades = (data || []).map((e: any) => ({
                enrollmentId: e.id,
                grade: e.grade,
                course: {
                    courseId: e.courses.id,
                    courseCode: e.courses.course_code,
                    courseName: e.courses.course_name
                }
            }));

            console.log(`[gRPC GradesService] Supabase query successful. Found ${grades.length} grades for student ${actualStudentId}.`);
            callback(null, { grades });

        } catch (e: any) {
            console.error(`[gRPC GradesService] Unexpected error. LOG: ${e.message}`);
            callback({ code: grpc.status.INTERNAL, message: 'Internal server error' });
        }
    },


    async updateGrades(call: grpc.ServerUnaryCall<any, any>, callback: grpc.sendUnaryData<any>) {
    const updates = call.request.updates || [];

    console.log(`\n================= UPDATE GRADES RPC =================`);
    console.log(`[gRPC GradesService] Received updateGrades RPC with ${updates.length} updates.`);
    console.log(`[gRPC GradesService] RAW RPC REQUEST:`);
    console.log(JSON.stringify(call.request, null, 2));

    console.log(`[gRPC GradesService] Extracted updates array:`);
    console.log(JSON.stringify(updates, null, 2));

    if (!Array.isArray(updates)) {
        console.error(`[gRPC GradesService] ERROR: updates is not an array.`);
        return callback({
            code: grpc.status.INVALID_ARGUMENT,
            message: '`updates` must be an array'
        });
    }

    try {
        console.log(`[gRPC GradesService] Executing bulk update on Supabase...`);

        const updatePromises = updates.map((u: any, index: number) => {
            console.log(`\n--- Update #${index + 1} -----------------------------------`);
            console.log(`Raw object: ${JSON.stringify(u)}`);

            // LOG ALL KEYS
            console.log(`Keys received: ${Object.keys(u).join(', ')}`);

            // FIX: Access enrollment_id (snake_case) because keepCase: true preserves proto field names
            console.log(`u.enrollment_id = ${u.enrollment_id}`);
            console.log(`u.enrollmentId = ${u.enrollmentId}`);

            // Use enrollment_id (snake_case) to match proto field name
            const enrollmentId = u.enrollment_id || u.enrollmentId;

            if (!enrollmentId) {
                console.error(`[gRPC GradesService] ERROR: Missing enrollmentId for update index ${index}`);
                return Promise.resolve({
                    error: { message: `Invalid request: missing enrollmentId (got ${enrollmentId})` }
                });
            }

            console.log(`[gRPC GradesService] Updating enrollment ${enrollmentId} with grade ${u.grade}.`);

            return supabase
                .from('enrollments')
                .update({ grade: u.grade })
                .eq('id', enrollmentId);
        });

        const results = await Promise.all(updatePromises);

        let failedUpdates = 0;

        results.forEach((result, index) => {
            console.log(`\n--- Result for update #${index + 1} -----------------------------------`);

            if (result.error) {
                failedUpdates++;
                const enrollmentId = updates[index].enrollment_id || updates[index].enrollmentId;
                console.error(`[gRPC GradesService] FAILED update for enrollmentId: ${enrollmentId}`);
                console.error(`[gRPC GradesService] Supabase Error Details: ${result.error.message}`);
            } else {
                const enrollmentId = updates[index].enrollment_id || updates[index].enrollmentId;
                console.log(`[gRPC GradesService] Update successful for enrollmentId: ${enrollmentId}`);
            }
        });

        if (failedUpdates > 0) {
            console.error(`[gRPC GradesService] ${failedUpdates} out of ${updates.length} updates failed.`);
            return callback({
                code: grpc.status.INTERNAL,
                message: 'One or more grade updates failed. Check server logs for details.'
            });
        }

        console.log(`[gRPC GradesService] All ${updates.length} updates succeeded.`);
        return callback(null, { success: true });

    } catch (e: any) {
        console.error(`[gRPC GradesService] Unexpected error during bulk update. LOG: ${e.message}`);
        callback({ code: grpc.status.INTERNAL, message: 'Internal server error' });
    }
}
};



function main() {
    const server = new grpc.Server();
    server.addService(gradesProto.GradesService.service, gradesServerImplementation);

    const port = process.env.GRADES_GRPC_PORT || 50053;

    server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err, boundPort) => {
        if (err) {
            console.error(`[gRPC GradesService] Server failed to bind. LOG: ${err.message}`);
            return;
        }
        server.start();
        console.log(`[gRPC GradesService] Node is UP and running on port ${boundPort}`);
    });
}

main();
