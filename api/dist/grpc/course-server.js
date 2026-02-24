import path from 'path';
import { fileURLToPath } from 'url';
import grpc from '@grpc/grpc-js';
import protoLoader from '@grpc/proto-loader';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
dotenv.config();
// Resolve __dirname in ESM/TypeScript context
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROTO_PATH = path.resolve(__dirname, '../../protos/course.proto');
const packageDef = protoLoader.loadSync(PROTO_PATH, {});
const grpcObject = grpc.loadPackageDefinition(packageDef);
const coursePackage = grpcObject.courses;
// Separate Supabase client for this gRPC node
const supabase = createClient(process.env.SUPABASE_URL, 
// Use service role here because this is a trusted backend node
process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false }
});
// Implementation of the GetCourses RPC
async function getCourses(call, callback) {
    try {
        const { data, error } = await supabase
            .from('courses')
            .select('id, course_code, course_name, faculty_id');
        if (error) {
            console.error('[gRPC] Supabase error in GetCourses:', error);
            return callback({
                code: grpc.status.INTERNAL,
                message: 'Failed to load courses'
            }, null);
        }
        const transformed = data?.map((course) => ({
            id: String(course.id),
            code: course.course_code,
            title: course.course_name,
            faculty_id: course.faculty_id ? String(course.faculty_id) : ''
        })) ?? [];
        callback(null, { courses: transformed });
    }
    catch (err) {
        console.error('[gRPC] Unexpected error in GetCourses:', err);
        callback({
            code: grpc.status.INTERNAL,
            message: 'Unexpected error in GetCourses'
        }, null);
    }
}
export function startCourseGrpcServer(port = 50051) {
    const server = new grpc.Server();
    server.addService(coursePackage.CourseService.service, {
        GetCourses: getCourses
    });
    const bindAddress = `0.0.0.0:${port}`;
    server.bindAsync(bindAddress, grpc.ServerCredentials.createInsecure(), (err, boundPort) => {
        if (err) {
            console.error('[gRPC] Failed to bind CourseService server:', err);
            return;
        }
        console.log(`[gRPC] CourseService running on ${bindAddress} (bound: ${boundPort})`);
        server.start();
    });
    return server;
}
// If this file is run directly (separate gRPC node), start the server here.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const port = process.env.COURSE_GRPC_PORT || 50051;
    startCourseGrpcServer(port);
}
