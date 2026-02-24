// src/grpc/enroll-server.ts
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROTO_PATH = path.resolve(__dirname, '../../protos/enroll.proto');

// Proto-loader options to preserve field names and handle longs correctly
const protoLoaderOptions = {
  keepCase: true,      // Preserve field names as-is
  longs: String,       // Return longs as strings
  enums: String,       // Return enums as strings
  defaults: true,      // Include default values
  oneofs: true         // Include oneofs
};

const packageDefinition = protoLoader.loadSync(PROTO_PATH, protoLoaderOptions);
const enrollProto = (grpc.loadPackageDefinition(packageDefinition) as any).enroll;

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

const enrollServerImplementation = {
  async enrollStudent(call: grpc.ServerUnaryCall<any, any>, callback: grpc.sendUnaryData<any>) {
    const { student_id: authUserId, course_id: courseId } = call.request; // Rename for clarity
    console.log(`[gRPC EnrollService] Received enrollStudent RPC for auth user ${authUserId} in course ${courseId}.`);

    try {
      console.log(`[gRPC EnrollService] Looking up student profile for auth user ID...`);
      const { data: studentProfile, error: studentError } = await supabase
        .from('students')
        .select('id')
        .eq('user_id', authUserId)
        .single();

      if (studentError || !studentProfile) {
        console.error(`[gRPC EnrollService] Could not find a student profile for auth user ${authUserId}. LOG: ${studentError?.message}`);
        return callback({ code: grpc.status.NOT_FOUND, message: 'Student profile not found for the authenticated user.' });
      }

      const actualStudentId = studentProfile.id;
      console.log(`[gRPC EnrollService] Found student profile ID: ${actualStudentId}. Now creating enrollment.`);

      const { data, error } = await supabase
        .from('enrollments')
        .insert({ student_id: actualStudentId, course_id: courseId }) // <-- Using the correct ID
        .select()
        .single();

      if (error) {
        console.error(`[gRPC EnrollService] Supabase insert failed. LOG: ${error.message}`);
        return callback({ code: grpc.status.ALREADY_EXISTS, message: 'You are already enrolled in this course.' });
      }

      console.log(`[gRPC EnrollService] Supabase insert successful. Enrollment ID: ${data.id}.`);
      callback(null, { enrollment: data });

    } catch (e: any) {
      console.error(`[gRPC EnrollService] Unexpected enroll error. LOG: ${e.message}`);
      callback({ code: grpc.status.INTERNAL, message: 'An internal server error occurred' });
    }
  }, 

  async getStudentEnrollments(call: grpc.ServerUnaryCall<any, any>, callback: grpc.sendUnaryData<any>) {
    const { studentId } = call.request;
    console.log(`[gRPC EnrollService] Received getStudentEnrollments RPC for student ${studentId}.`);
    try {
        console.log('[gRPC EnrollService] Querying Supabase for enrollments...');
        const { data, error } = await supabase.from('enrollments').select('courses(id, course_code, course_name)').eq('student_id', studentId);
        if (error) {
            console.error(`[gRPC EnrollService] Supabase query failed. LOG: ${error.message}`);
            return callback({ code: grpc.status.INTERNAL, message: 'Database query failed' });
        }
        const courses = (data || []).map(e => e.courses).filter(Boolean);
        console.log(`[gRPC EnrollService] Supabase query successful. Found ${courses.length} enrollments.`);
        callback(null, { courses });
    } catch (e: any) {
      console.error(`[gRPC EnrollService] Unexpected error. LOG: ${e.message}`);
      callback({ code: grpc.status.INTERNAL, message: 'Internal server error' });
    }
  }
};

function main() {
  const server = new grpc.Server();
  server.addService(enrollProto.EnrollService.service, enrollServerImplementation);
  const port = process.env.ENROLL_GRPC_PORT || 50052;
  server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err, boundPort) => {
    if (err) {
      console.error(`[gRPC EnrollService] Server failed to bind. LOG: ${err.message}`);
      return;
    }
    server.start();
    console.log(`[gRPC EnrollService] Node is UP and running on port ${boundPort}`);
  });
}

main();