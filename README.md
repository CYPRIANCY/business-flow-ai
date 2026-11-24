# BusinessFlow AI (Phase 1 MVP)

A web-based CRM and daily operations workspace built for small marketing and service agencies in Nigeria.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Lucide Icons
- **Backend:** Node.js, Express.js, TypeScript, Prisma ORM, PostgreSQL, Zod, Helmet, Rate Limiting
- **Testing:** Vitest, Supertest, React Testing Library

## Quick Start
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env` from `.env.example` with a PostgreSQL `DATABASE_URL` and a 32+ character `SESSION_SECRET` (see `docs/DATABASE_SETUP.md`).
3. Generate Prisma Client and apply migrations:
   ```bash
   npm run prisma:generate
   npm run prisma:migrate:deploy
   ```
4. Start the development server on port 3000:
   ```bash
   npm run dev
   ```
5. Run automated tests, type-check, and production build:
   ```bash
   npm test
   npm run typecheck
   npm run build
   ```
