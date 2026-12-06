# FixNear — Civic Issue Reporting & Municipal Resolution Platform

FixNear is a full-stack MERN (MongoDB Atlas, Express.js, React.js, Node.js) application enabling citizens to report local civic issues with geolocation and photos, while empowering municipal administrators, department administrators, and field workers to verify, prioritize, assign, repair, and audit resolutions with real-time notifications and SLA enforcement.

## Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Axios, Context API, Socket.IO Client, Recharts, Leaflet + OpenStreetMap
- **Backend:** Node.js, Express.js, Mongoose (MongoDB Atlas), JWT + Refresh Tokens, bcrypt, Multer, Zod, Socket.IO, Helmet, Express Rate Limit
- **Testing:** Jest, Supertest

## Project Structure
- `client/` — React + Vite frontend with role-based dashboards (`CITIZEN`, `DEPARTMENT_ADMIN`, `FIELD_WORKER`, `MUNICIPAL_ADMIN`, `SUPER_ADMIN`) and Public Transparency Portal
- `server/` — Modular Express.js API, Mongoose models, duplicate & priority engines, SLA scheduler, Socket.IO server, and Jest + Supertest test suite

## Setup Instructions

1. **Configure Environment Variables**
   - Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` (MongoDB Atlas connection string), `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `CLIENT_URL`.
   - Copy `client/.env.example` to `client/.env` and set `VITE_API_URL` and `VITE_SOCKET_URL`.

2. **Install Dependencies**
   ```bash
   npm install --prefix server
   npm install --prefix client
   ```

3. **Seed Initial Data (Optional)**
   ```bash
   npm run seed --prefix server
   ```
   Seeds default departments, wards, SLA configurations, and demo accounts for all 5 roles.

4. **Run Development Servers**
   ```bash
   npm run dev:server
   npm run dev:client
   ```

5. **Run Production Build & Tests**
   ```bash
   npm run build --prefix client
   npm test --prefix server
   ```

## Core API Endpoints
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET/PUT /api/auth/me`
- `GET/POST /api/issues`, `GET/PATCH /api/issues/:id`, `POST /api/issues/:id/verify`, `POST /api/issues/:id/assign-department`, `POST /api/issues/:id/status`, `POST /api/issues/:id/citizen-verify`, `POST /api/issues/:id/reopen`, `GET /api/issues/nearby`
- `GET /api/issues/:id/duplicates`, `POST /api/issues/:id/duplicates/link`, `POST /api/issues/:id/duplicates/separate`
- `POST /api/issues/:id/vote`, `GET/POST /api/issues/:id/comments`
- `GET/POST /api/tasks`, `POST /api/tasks/:id/accept`, `POST /api/tasks/:id/reject`, `PATCH /api/tasks/:id/progress`, `POST /api/tasks/:id/complete`
- `GET/POST/PUT /api/departments`, `GET/POST/PUT /api/wards`, `GET/POST/PUT /api/categories`
- `GET/PUT /api/sla`, `POST /api/sla/run-check`, `GET/PUT /api/priority-config`
- `GET /api/users`, `PATCH /api/users/:id/status`, `PATCH /api/users/:id/role`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`
- `GET /api/analytics/public`, `GET /api/analytics/municipal`, `GET /api/analytics/department`, `GET /api/analytics/export-csv`
- `GET /api/audit-logs`
