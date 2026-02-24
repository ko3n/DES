import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROTO_PATH = path.resolve(__dirname, '../../protos/course.proto');

// Proto-loader options to preserve field names and handle longs correctly
const protoLoaderOptions = {
  keepCase: true,      // Preserve field names as-is
  longs: String,       // Return longs as strings
  enums: String,       // Return enums as strings
  defaults: true,      // Include default values
  oneofs: true         // Include oneofs
};

const packageDefinition = protoLoader.loadSync(PROTO_PATH, protoLoaderOptions);
const courseProto = (grpc.loadPackageDefinition(packageDefinition) as any).course;

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

const courseServerImplementation = {
  async listCourses(call: grpc.ServerUnaryCall<any, any>, callback: grpc.sendUnaryData<any>) {
    console.log('[gRPC CourseService] Received listCourses RPC.');
    try {
      console.log('[gRPC CourseService] Querying Supabase for all courses...');
      // Try without specifying columns first to see what's available
      const { data, error } = await supabase.from('courses').select('*');
      if (error) {
        console.error(`[gRPC CourseService] Supabase query failed. LOG: ${error.message}`);
        return callback({ code: grpc.status.INTERNAL, message: 'Database query failed' });
      }
      console.log(`[gRPC CourseService] Supabase query successful. Found ${data.length} courses.`);
      console.log('[gRPC CourseService] Raw Supabase data (first row keys):', data.length > 0 ? Object.keys(data[0]) : 'no data');
      console.log('[gRPC CourseService] Raw Supabase data (full):', JSON.stringify(data, null, 2));
      
      // Map to proto Course structure to ensure proper field names
      const courses = (data || []).map((row: any) => ({
        id: row.id || '',
        course_code: row.course_code || '',
        course_name: row.course_name || '',
        faculty_id: row.faculty_id || ''
      }));
      
      console.log('[gRPC CourseService] Mapped courses response:', JSON.stringify(courses, null, 2));
      callback(null, { courses });
    } catch (e: any) {
      console.error(`[gRPC CourseService] Unexpected error. LOG: ${e.message}`);
      callback({ code: grpc.status.INTERNAL, message: 'Internal server error' });
    }
  },

  async getEnrolledStudents(call: grpc.ServerUnaryCall<any, any>, callback: grpc.sendUnaryData<any>) {
    const { courseId } = call.request;
    console.log(`[gRPC CourseService] Received getEnrolledStudents RPC for courseId: ${courseId}`);
    try {
        console.log('[gRPC CourseService] Querying Supabase for enrollments and related student/user data...');
        
        const { data, error } = await supabase
            .from('enrollments')
            .select(`
              id,
              grade,
              student_id,
              students (
                user_id,
                student_number,
                users (
                  name
                )
              )
            `)
            .eq('course_id', courseId);
        
        if (error) {
            console.error(`[gRPC CourseService] Supabase query failed. LOG: ${error.message}`);
            return callback({ code: grpc.status.INTERNAL, message: 'Database query failed' });
        }


        const students = (data || [])
            .map((row: any) => {
                const studentProfile = row.students;
                if (!studentProfile) {
                    console.warn(`[gRPC CourseService] Found an enrollment (id: ${row.id}) with no matching student profile. This student will not be displayed.`);
                    return null; 
                }

                return {
                    enrollmentId: row.id,
                    studentId: row.student_id,
                    grade: row.grade,
                    studentNumber: studentProfile.student_number || 'N/A',
                    name: studentProfile.users?.name || 'Student Name Missing',
                };
            })
            .filter(Boolean); // This removes any null entries from the list.

        console.log(`[gRPC CourseService] Supabase query successful. Mapped ${students.length} valid students out of ${data?.length || 0} enrollments.`);
        callback(null, { students });

    } catch (e: any) {
        console.error(`[gRPC CourseService] Unexpected error in getEnrolledStudents. LOG: ${e.message}`);
        callback({ code: grpc.status.INTERNAL, message: 'Internal server error' });
    }
  }
};

function main() {
  const server = new grpc.Server();
  server.addService(courseProto.CourseService.service, courseServerImplementation);
  const port = process.env.COURSE_GRPC_PORT || 50051;
  server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err, boundPort) => {
    if (err) {
      console.error(`[gRPC CourseService] Server failed to bind. LOG: ${err.message}`);
      return;
    }
    server.start();
    console.log(`[gRPC CourseService] Node is UP and running on port ${boundPort}`);
  });
}

main();