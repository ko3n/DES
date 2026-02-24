# Enrollment API Node

This Express + TypeScript project exposes the data and controller logic for the enrollment portal. It is designed to run on its own VM/bare-metal host so the UI node can continue to render even if this service goes offline.

## Available Scripts

```bash
npm install        # install dependencies
npm run dev        # start with hot reload on http://localhost:4000
npm run build      # compile to dist/
npm start          # run compiled server
```

## Endpoints

- `GET /api/courses` – returns the course catalog (data source for the UI node).
- `GET /api/health` – reports feature-level status to aid monitoring.

Because all controllers live under `/api`, you can easily front this node with a load balancer or API gateway.

