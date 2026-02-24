import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROTO_PATH = path.resolve(__dirname, '../../protos/auth.proto');

// Proto-loader options to preserve field names and handle longs correctly
const protoLoaderOptions = {
  keepCase: true,      // Preserve field names as-is
  longs: String,       // Return longs as strings
  enums: String,       // Return enums as strings
  defaults: true,      // Include default values
  oneofs: true         // Include oneofs
};

const packageDefinition = protoLoader.loadSync(PROTO_PATH, protoLoaderOptions);
const authProto = (grpc.loadPackageDefinition(packageDefinition) as any).auth;

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

const authServerImplementation = {
  async validateToken(call: grpc.ServerUnaryCall<any, any>, callback: grpc.sendUnaryData<any>) {
    const token = call.request.token;
    console.log('[gRPC AuthService] Received validateToken RPC.');

    try {
      console.log('[gRPC AuthService] Contacting Supabase to validate token...');
      const { data: { user }, error } = await supabase.auth.getUser(token);

      if (error || !user) {
        console.warn(`[gRPC AuthService] Supabase validation failed. LOG: ${error?.message}`);
        return callback(null, { valid: false, error: error?.message || 'Invalid or expired token' });
      }

      console.log(`[gRPC AuthService] Supabase validation successful for user ${user.email}.`);
      const userPayload = {
        sub: user.id,
        email: user.email ?? '',
        role: user.role ?? ''
      };
      
      console.log('[gRPC AuthService] Sending success response.');
      callback(null, { valid: true, user: userPayload });

    } catch (e: any) {
      console.error(`[gRPC AuthService] Unexpected error during token validation. LOG: ${e.message}`);
      callback({ code: grpc.status.INTERNAL, message: 'Internal server error' });
    }
  }
};

function main() {
  const server = new grpc.Server();
  server.addService(authProto.AuthService.service, authServerImplementation);
  const port = process.env.AUTH_GRPC_PORT || 50054;
  server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err, boundPort) => {
    if (err) {
      console.error(`[gRPC AuthService] Server failed to bind. LOG: ${err.message}`);
      return;
    }
    server.start();
    console.log(`[gRPC AuthService] Node is UP and running on port ${boundPort}`);
  });
}

main();