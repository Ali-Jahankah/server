# Campus Service Desk Server

TypeScript and Express API for authentication, user profiles, incident management, and dashboard data. MongoDB stores application data.

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- MongoDB (optional for local development; see below)

## Run locally

```sh
npm install
npm run dev
```

The API listens on `http://localhost:5001`; its health endpoint is `/api/health`. Configure optional settings in `.env`:

```env
PORT=5001
MONGODB_URI=mongodb://127.0.0.1:27017/campus_service_desk
JWT_SECRET=replace-with-a-private-secret
CLIENT_ORIGIN=http://localhost:5173,http://localhost:5174
```

If MongoDB is unavailable, the server starts a temporary in-memory database with sample records. Data in this fallback is not persistent.

Useful commands: `npm run build`, `npm test`, and `npm run seed`.
