# FixNear TODO

- [x] Phase 1: Install backend & frontend dependencies, configure Tailwind & Vite
- [x] Phase 2: Implement Mongoose models and database connection
- [x] Phase 3: Implement JWT auth, refresh tokens, bcrypt, password reset, RBAC
- [x] Phase 4: Build React design system, layouts, reusable components
- [x] Phase 5: Citizen dashboard & issue reporting (Leaflet + GPS + Multer photos)
- [x] Phase 6: Department Admin & Field Worker dashboards & workflows
- [x] Phase 7: Municipal Admin & Super Admin dashboards, CSV export, audit logs
- [x] Phase 8: Smart Duplicate Detection & Smart Priority Engine
- [x] Phase 9: SLA scheduled jobs & Socket.IO real-time notifications
- [x] Phase 10: Public Transparency Dashboard (Recharts + Leaflet)
- [x] Phase 11: Jest + Supertest comprehensive test suite (2 suites, 10 tests passing)
- [x] Phase 12: Final production build & verification (`vite build` passing)

## Deployment Notes
- Configure `server/.env` with your MongoDB Atlas `MONGODB_URI`, production JWT secrets, and `CLIENT_URL`.
- Run `npm run seed --prefix server` to populate initial departments, wards, categories, SLA policies, and demo role accounts.
