import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROTO_DIR = path.resolve(__dirname, '../protos');

type AnyObject = { [key: string]: any };

// Service health status tracking
interface ServiceHealth {
  name: string;
  healthy: boolean;
  lastChecked: number;
  lastError?: string;
}

const serviceHealth: Record<string, ServiceHealth> = {
  auth: { name: 'AuthService', healthy: false, lastChecked: 0 },
  course: { name: 'CourseService', healthy: false, lastChecked: 0 },
  enroll: { name: 'EnrollService', healthy: false, lastChecked: 0 },
  grades: { name: 'GradesService', healthy: false, lastChecked: 0 }
};

const createGrpcClient = (protoName: string, serviceName: string, address: string) => {
  // Proto-loader options to preserve field names and handle longs correctly
  const protoLoaderOptions = {
    keepCase: true,      // Preserve field names as-is (don't convert to camelCase in proto definitions)
    longs: String,       // Return longs as strings instead of BigInt
    enums: String,       // Return enums as strings
    defaults: true,      // Include default values
    oneofs: true         // Include oneofs
  };

  const packageDefinition = protoLoader.loadSync(path.join(PROTO_DIR, protoName), protoLoaderOptions);
  const proto = grpc.loadPackageDefinition(packageDefinition) as any;
  const namespace = proto[Object.keys(proto)[0]];
  const client = new namespace[serviceName](address, grpc.credentials.createInsecure());

  console.log(`[Gateway] Creating gRPC client for ${serviceName} targeting ${address}`);
  return client;
};

const authClient = createGrpcClient('auth.proto', 'AuthService', process.env.AUTH_GRPC_ADDR || 'localhost:50054');
const courseClient = createGrpcClient('course.proto', 'CourseService', process.env.COURSE_GRPC_ADDR || 'localhost:50051');
const enrollClient = createGrpcClient('enroll.proto', 'EnrollService', process.env.ENROLL_GRPC_ADDR || 'localhost:50052');
const gradesClient = createGrpcClient('grades.proto', 'GradesService', process.env.GRADES_GRPC_ADDR || 'localhost:50053');

// --- Helper: Call gRPC with timeout and error handling ---
function callGrpcWithTimeout<T>(
  client: any,
  method: string,
  request: any,
  timeoutMs: number = 5000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`gRPC call to ${method} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    (client as any)[method](request, (err: any, response: any) => {
      clearTimeout(timeout);
      if (err) reject(err);
      else resolve(response);
    });
  });
}

// --- Health Check Endpoint ---
async function checkServiceHealth(
  serviceName: string,
  client: any,
  checkFn: () => Promise<boolean>
) {
  const key = serviceName.toLowerCase().split('service')[0];
  try {
    const isHealthy = await checkFn();
    serviceHealth[key].healthy = isHealthy;
    serviceHealth[key].lastChecked = Date.now();
    serviceHealth[key].lastError = undefined;
    console.log(`[Gateway] ${serviceName} health check: ${isHealthy ? 'HEALTHY' : 'UNHEALTHY'}`);
  } catch (err: any) {
    serviceHealth[key].healthy = false;
    serviceHealth[key].lastChecked = Date.now();
    serviceHealth[key].lastError = err.message;
    console.error(`[Gateway] ${serviceName} health check failed: ${err.message}`);
  }
}

// Initialize health checks
async function initializeHealthChecks() {
  // Auth service health check
  await checkServiceHealth('AuthService', authClient, async () => {
    const response = await callGrpcWithTimeout(authClient, 'validateToken', { token: 'healthcheck' }, 3000);
    return !!response; // If we got a response (valid or not), service is responding
  });

  // Course service health check
  await checkServiceHealth('CourseService', courseClient, async () => {
    const response = await callGrpcWithTimeout(courseClient, 'listCourses', {}, 3000);
    return !!response; // If we got here without error, service is healthy
  });

  // Enroll service health check
  await checkServiceHealth('EnrollService', enrollClient, async () => {
    try {
      // Try enrollStudent - will fail with NOT_FOUND but service will respond
      await callGrpcWithTimeout(enrollClient, 'enrollStudent', { student_id: 'healthcheck', course_id: 'healthcheck' }, 3000);
      return true;
    } catch (err: any) {
      // If error is from the service logic (NOT_FOUND, etc.), service is healthy
      // If error is timeout or method not found, service is unhealthy
      if (err.message.includes('timed out') || err.message.includes('not found on client')) {
        throw err; // Re-throw to mark service as unhealthy
      }
      // Otherwise, service responded (even with an error), so it's healthy
      return true;
    }
  });

  // Grades service health check
  await checkServiceHealth('GradesService', gradesClient, async () => {
    const response = await callGrpcWithTimeout(gradesClient, 'getStudentGrades', { studentId: 'healthcheck' }, 3000);
    return !!response; // Returns true if we got a response
  });

  // Re-check every 30 seconds
  setInterval(() => {
    initializeHealthChecks();
  }, 30000);
}

// Start initial health checks - delay to allow services to start
initializeHealthChecks().catch(err => {
  console.error('[Gateway] Failed to initialize health checks:', err);
});

// Re-run health checks immediately on startup with a small delay
setTimeout(() => {
  console.log('[Gateway] Running health checks after startup delay...');
  initializeHealthChecks().catch(err => {
    console.error('[Gateway] Health check error:', err);
  });
}, 2000);

// --- Middleware ---
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000', credentials: true }));
app.use(express.json({ limit: '1mb' }));

async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  const token = authHeader.replace('Bearer ', '');

  console.log('[Gateway] Auth middleware: Validating token via AuthService...');

  // Check auth service health first
  if (!serviceHealth.auth.healthy) {
    console.warn('[Gateway] Auth middleware: AuthService is marked unhealthy, but attempting call...');
  }

  try {
    const response = await callGrpcWithTimeout<any>(authClient, 'validateToken', { token }, 5000);

    if (!response.valid || !response.user) {
      console.warn(`[Gateway] Auth middleware: Token invalid. LOG: ${response.error}`);
      return res.status(401).json({ error: response.error || 'Invalid or expired token' });
    }

    console.log(`[Gateway] Auth middleware: Token valid for user ${response.user.email}. Attaching user to request.`);
    (req as any).user = response.user;
    next();
  } catch (err: any) {
    console.error(`[Gateway] Auth middleware: gRPC call to AuthService failed. LOG: ${err.message}`);
    serviceHealth.auth.healthy = false;
    serviceHealth.auth.lastError = err.message;
    return res.status(503).json({
      error: 'Authentication service unavailable',
      details: 'The authentication service is currently unavailable. Please try again later.'
    });
  }
}

// Health check endpoint (no auth required)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'api-gateway',
    services: serviceHealth,
    timestamp: new Date().toISOString()
  });
});

// Course Routes
app.get('/api/courses', requireAuth, async (req, res) => {
  if (!serviceHealth.course.healthy) {
    console.warn('[Gateway] GET /api/courses: CourseService marked unhealthy');
  }

  console.log('[Gateway] GET /api/courses: Calling CourseService.ListCourses...');
  try {
    const response = await callGrpcWithTimeout<any>(courseClient, 'listCourses', {}, 5000);
    console.log('[Gateway] GET /api/courses: Successfully received courses.');
    console.log('[Gateway] GET /api/courses: Raw response:', JSON.stringify(response, null, 2));
    serviceHealth.course.healthy = true;
    res.json(response.courses);
  } catch (err: any) {
    console.error(`[Gateway] GET /api/courses: gRPC call failed. LOG: ${err.message}`);
    serviceHealth.course.healthy = false;
    serviceHealth.course.lastError = err.message;
    res.status(503).json({ error: 'Course service unavailable', details: err.message });
  }
});

app.get('/api/courses/:courseId/students', requireAuth, async (req, res) => {
  const { courseId } = req.params;

  if (!serviceHealth.course.healthy) {
    console.warn('[Gateway] GET /api/courses/.../students: CourseService marked unhealthy');
  }

  console.log(`[Gateway] GET /api/courses/${courseId}/students: Calling CourseService.GetEnrolledStudents...`);
  try {
    const response = await callGrpcWithTimeout<any>(courseClient, 'getEnrolledStudents', { courseId }, 5000);
    console.log(`[Gateway] GET /api/courses/.../students: Successfully received student list.`);
    serviceHealth.course.healthy = true;
    res.json({ students: response.students || [] });
  } catch (err: any) {
    console.error(`[Gateway] GET /api/courses/.../students: gRPC call failed. LOG: ${err.message}`);
    serviceHealth.course.healthy = false;
    serviceHealth.course.lastError = err.message;
    res.status(503).json({ error: 'Course service unavailable', details: err.message });
  }
});

// Student Routes
app.get('/api/students/grades', requireAuth, async (req, res) => {
  const studentId = (req as any).user.sub;

  if (!serviceHealth.grades.healthy) {
    console.warn('[Gateway] GET /api/students/grades: GradesService marked unhealthy');
  }

  console.log(`[Gateway] GET /api/students/grades: Calling GradesService.GetStudentGrades for student ${studentId}...`);
  try {
    const response = await callGrpcWithTimeout<any>(gradesClient, 'getStudentGrades', { studentId }, 5000);
    console.log('[Gateway] GET /api/students/grades: Successfully received grades.');
    serviceHealth.grades.healthy = true;
    res.json({ grades: response.grades });
  } catch (err: any) {
    console.error(`[Gateway] GET /api/students/grades: gRPC call failed. LOG: ${err.message}`);
    serviceHealth.grades.healthy = false;
    serviceHealth.grades.lastError = err.message;
    res.status(503).json({ error: 'Grades service unavailable', details: err.message });
  }
});

app.get('/api/students/enrollments', requireAuth, async (req, res) => {
  const studentId = (req as any).user.sub;

  if (!serviceHealth.enroll.healthy) {
    console.warn('[Gateway] GET /api/students/enrollments: EnrollService marked unhealthy');
  }

  console.log(`[Gateway] GET /api/students/enrollments: Calling EnrollService.GetStudentEnrollments for student ${studentId}...`);
  try {
    const response = await callGrpcWithTimeout<any>(enrollClient, 'getStudentEnrollments', { studentId }, 5000);
    console.log('[Gateway] GET /api/students/enrollments: Successfully received enrollment IDs.');
    serviceHealth.enroll.healthy = true;
    res.json((response.courses || []).map((c: any) => c.id));
  } catch (err: any) {
    console.error(`[Gateway] GET /api/students/enrollments: gRPC call failed. LOG: ${err.message}`);
    serviceHealth.enroll.healthy = false;
    serviceHealth.enroll.lastError = err.message;
    res.status(503).json({ error: 'Enrollment service unavailable', details: err.message });
  }
});

// Enrollment Routes
app.post('/api/enrollments', requireAuth, async (req, res) => {
  const { course_id: courseId } = req.body;
  const studentId = (req as any).user.sub;

  if (!serviceHealth.enroll.healthy) {
    console.warn('[Gateway] POST /api/enrollments: EnrollService marked unhealthy');
  }

  console.log(`[Gateway] POST /api/enrollments: Calling EnrollService.EnrollStudent for student ${studentId} in course ${courseId}...`);

  try {
    const response = await callGrpcWithTimeout<any>(enrollClient, 'enrollStudent', { student_id: studentId, course_id: courseId }, 5000);
    console.log('[Gateway] POST /api/enrollments: Successfully enrolled.');
    serviceHealth.enroll.healthy = true;
    res.status(201).json({ success: true, enrollment: response.enrollment });
  } catch (err: any) {
    console.error(`[Gateway] POST /api/enrollments: gRPC call failed. LOG: ${err.message}`);
    serviceHealth.enroll.healthy = false;
    serviceHealth.enroll.lastError = err.message;
    res.status(503).json({ error: 'Enrollment service unavailable', details: err.message });
  }
});


app.patch('/api/enrollments/grades', requireAuth, async (req, res) => {
  const { updates } = req.body as { updates?: AnyObject[] };

  console.log(`[Gateway] PATCH /api/enrollments/grades: Received request body: ${JSON.stringify(req.body)}`);

  if (!updates || !Array.isArray(updates)) {
    console.warn('[Gateway] PATCH /api/enrollments/grades: Invalid or missing updates array.');
    return res.status(400).json({ error: 'Invalid request body. "updates" array is required.' });
  }

  const mappedUpdates = updates.map((u: AnyObject, i: number) => {
    const enrollmentId = u.enrollmentId ?? u.enrollment_id ?? u.id ?? null;
    const grade = u.grade ?? u.value ?? null;
    return { enrollmentId, grade, __orig: u, __index: i };
  });

  console.log('[Gateway] PATCH /api/enrollments/grades: Mapped updates for gRPC:', JSON.stringify(mappedUpdates, null, 2));

  // Validate
  const invalid = mappedUpdates.find(m => !m.enrollmentId || typeof m.enrollmentId !== 'string');
  if (invalid) {
    console.error('[Gateway] PATCH /api/enrollments/grades: Missing or invalid enrollmentId in one or more updates.', invalid);
    return res.status(400).json({ error: 'Each update must include a valid enrollmentId (or enrollment_id).' });
  }

  // use snake_case field names to match proto definition (when keepCase: true)
  const grpcPayload = {
    updates: mappedUpdates.map(({ enrollmentId, grade }) => ({
      enrollment_id: enrollmentId,  // change from enrollmentId to enrollment_id
      grade
    }))
  };

  console.log(`[Gateway] PATCH /api/enrollments/grades: Calling GradesService.UpdateGrades with payload: ${JSON.stringify(grpcPayload)}`);

  if (!serviceHealth.grades.healthy) {
    console.warn('[Gateway] PATCH /api/enrollments/grades: GradesService marked unhealthy');
  }

  try {
    const response = await callGrpcWithTimeout<any>(gradesClient, 'updateGrades', grpcPayload, 10000);
    console.log('[Gateway] PATCH /api/enrollments/grades: Successfully updated grades via gRPC.', response);
    serviceHealth.grades.healthy = true;
    return res.json({ success: response.success, message: 'Grades updated successfully.' });
  } catch (err: any) {
    console.error(`[Gateway] PATCH /api/enrollments/grades: gRPC call failed. LOG: ${err.message}`);
    serviceHealth.grades.healthy = false;
    serviceHealth.grades.lastError = err.message;
    return res.status(503).json({ error: 'Grades service unavailable', details: err.message });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`[Gateway] API Gateway server running on http://localhost:${PORT}`);
  console.log('[Gateway] Waiting for service health checks to complete...');
});