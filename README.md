# BusinessFlow AI

### Agency CRM & Operations Workspace

BusinessFlow AI is a web-based customer relationship management (CRM) and daily operations workspace designed for small marketing and service agencies in Nigeria.

The project aims to help agencies organize their customers, enquiries, tasks, and follow-ups in one workspace, making it easier to track business activities and manage daily operations.

**Project Status:** Phase 1 MVP

## Overview

Small agencies often manage customer information, enquiries, tasks, and follow-ups across different tools or manual processes. BusinessFlow AI brings these activities together in one application.

The application provides a centralized workspace for managing customer relationships and monitoring ongoing business activities.

## Core Features

### Customer Management
- Create and manage customer records.
- Keep customer information organized.
- Access customer information within the workspace.

### Enquiry Management
- Record and manage business enquiries.
- Track enquiries through the application.
- Organize potential customer opportunities.

### Task Management
- Create and manage tasks.
- Track task progress and status.
- Monitor pending and overdue tasks.

### Follow-up Management
- Organize customer follow-up activities.
- Track pending and overdue follow-ups.
- Help reduce missed follow-up opportunities.

### Activity Tracking
- Record and display relevant workspace activities.
- Provide visibility into recent business operations.

### Dashboard
- Display key business activity metrics.
- Show customer and enquiry information.
- Provide task and follow-up summaries.

### Authentication and Account Security
- User registration.
- Email verification.
- Login and authentication.
- Password reset functionality.
- Session-based authentication.

## Technology Stack

### Frontend
- React 19
- TypeScript
- Vite
- Tailwind CSS
- React Router
- TanStack Query
- React Hook Form
- Zod
- Lucide Icons

### Backend
- Node.js
- Express.js
- TypeScript
- Prisma ORM
- PostgreSQL
- Zod
- Helmet
- Rate Limiting

### Testing
- Vitest
- Supertest
- React Testing Library
- PostgreSQL integration testing

### Development and Automation
- Git
- GitHub
- GitHub Actions
- Prisma Database Migrations

## Application Architecture

BusinessFlow AI uses a React frontend and a Node.js/Express backend.

The frontend communicates with backend API endpoints to perform application operations. The backend handles application requests and interacts with PostgreSQL through Prisma ORM.

PostgreSQL stores the application's persistent data, while Prisma provides database access and migration management.

## Database

The project uses PostgreSQL as its relational database and Prisma ORM for database access.

Database migrations are managed through Prisma.

For database configuration and setup instructions, see:

`docs/DATABASE_SETUP.md`

## Authentication and Security

The application includes account registration, email verification, login, and password reset workflows.

Backend security-related technologies include:
- Helmet
- Rate Limiting
- Zod validation
- Session-based authentication

## Testing and Quality Assurance

The project uses automated testing tools to support application quality.

- **Vitest:** Test execution.
- **Supertest:** Backend API testing.
- **React Testing Library:** Frontend component testing.
- **PostgreSQL integration tests:** Database-related integration testing.

GitHub Actions workflows are used for automated database migration and PostgreSQL integration-test processes.

## Getting Started

### Prerequisites

Before running the application, ensure you have:

- Node.js
- npm
- PostgreSQL
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/CYPRIANCY/business-flow-ai.git
```

### 2. Navigate to the Project

```bash
cd business-flow-ai
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create your local environment configuration using the project's `.env.example` file.

Configure the required PostgreSQL `DATABASE_URL` and a secure `SESSION_SECRET` of at least 32 characters.

Refer to:

`docs/DATABASE_SETUP.md`

Never commit real passwords, API keys, session secrets, or other credentials to GitHub.

### 5. Generate Prisma Client

```bash
npm run prisma:generate
```

### 6. Apply Database Migrations

```bash
npm run prisma:migrate:deploy
```

### 7. Start the Development Server

```bash
npm run dev
```

The development server runs on port 3000 according to the current project configuration.

## Running Tests

Run the automated test suite:

```bash
npm test
```

Run TypeScript type checking:

```bash
npm run typecheck
```

Build the application:

```bash
npm run build
```

## Project Repository

GitHub: https://github.com/CYPRIANCY/business-flow-ai

## Project Goals

BusinessFlow AI is being developed to provide small marketing and service agencies with a simple workspace for organizing customer relationships and daily business operations.

The current focus is on the core CRM and operations functionality, with future improvements guided by practical business needs.

---

**Developed by:** Sesugh Cyprian Akpen

**Role:** Backend Developer / Project Developer
