# Distributed Enrollment System

This repository now hosts a two-node web application that follows a clear MVC split:

- `view/` – a Next.js 14 web client that renders the UI (the **View node**).
- `api/` – an Express + TypeScript service that exposes features and data (the **API/Controller node**).

Running the nodes on different virtual machines (or bare-metal hosts) is recommended so each can fail independently without taking down the other.

## Architecture Overview

- **Model** – defined inside `api/src/models` and `api/src/data`, which hold the course entities and in-memory data store.
- **View** – implemented entirely inside the Next.js app (`view/app`). It consumes the API via HTTP and degrades gracefully if the API node becomes unavailable.
- **Controller** – lives in `api/src/controllers` and exposes REST endpoints backed by feature-focused services.

When the API node is offline, only API-backed functionality (e.g., course catalog) stops working. The rest of the UI keeps rendering because the nodes do not share runtime state.

## Local Development

1. **Install dependencies per node**
   ```bash
   cd api && npm install
   cd ../view && npm install
   ```

2. **Start the API node**
   ```bash
   cd api
   npm run dev             # serves http://localhost:4000
   ```
   - start gRPC nodes (separate terminal for each, e.g. npm run grpc:enroll is in one terminal)
     ```bash
     cd api
     npm run grpc:enroll
     npm run grpc:courses
     npm run grpc:auth
     npm run grpc:grades 
     ```
     
3. **Start the view node**
   ```bash
   cd view
   npm run dev            # serves http://localhost:3000
   ```
   - Browse `http://localhost:3000`.
   - If the API node is down, the UI will stay up but the course list shows an outage message.

- Stop the API process (or block its port) and refresh the UI: the sign-in experience still renders, while the course catalog displays a clear “API node unavailable” message.
- Restart the API node and the course list will automatically repopulate on the next fetch, confirming the system’s resilience to node-specific failures.

