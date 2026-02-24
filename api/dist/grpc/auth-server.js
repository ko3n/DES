import path from 'path';
import { fileURLToPath } from 'url';
import grpc from '@grpc/grpc-js';
import protoLoader from '@grpc/proto-loader';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROTO_PATH = path.resolve(__dirname, '../../protos/auth.proto');
const packageDef = protoLoader.loadSync(PROTO_PATH, {});
const grpcObject = grpc.loadPackageDefinition(packageDef);
const authPackage = grpcObject.auth;
// Supabase client for auth verification only
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false }
});
async function validateToken(call, callback) {
    const token = call.request.token;
    if (!token) {
        return callback(null, {
            valid: false,
            error: 'Missing token'
        });
    }
    try {
        const { data: { user }, error } = await supabase.auth.getUser(token);
        if (error || !user) {
            console.error('[gRPC Auth] Invalid token:', error);
            return callback(null, {
                valid: false,
                error: 'Invalid or expired token'
            });
        }
        const responseUser = {
            id: user.id,
            email: user.email ?? '',
            role: user.user_metadata?.role ?? '',
            sub: user.id
        };
        callback(null, {
            valid: true,
            user: responseUser,
            error: ''
        });
    }
    catch (err) {
        console.error('[gRPC Auth] Unexpected error:', err);
        callback({
            code: grpc.status.INTERNAL,
            message: 'Auth service error'
        }, null);
    }
}
export function startAuthGrpcServer(port = 50054) {
    const server = new grpc.Server();
    server.addService(authPackage.AuthService.service, {
        ValidateToken: validateToken
    });
    const bindAddress = `0.0.0.0:${port}`;
    server.bindAsync(bindAddress, grpc.ServerCredentials.createInsecure(), (err, boundPort) => {
        if (err) {
            console.error('[gRPC Auth] Failed to bind AuthService server:', err);
            return;
        }
        console.log(`[gRPC Auth] AuthService running on ${bindAddress} (bound: ${boundPort})`);
        server.start();
    });
    return server;
}
// Allow running this as a standalone node
if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const port = process.env.AUTH_GRPC_PORT || 50054;
    startAuthGrpcServer(port);
}
