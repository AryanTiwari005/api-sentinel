# API Sentinel — Project Context

## Project Overview

API Sentinel is an automated API monitoring and incident
management platform designed to detect service failures,
measure response times, track availability and notify
developers about outages and recovery.

## Developer Goals

- Preparing for backend internships by March 2027.
- Building this as a portfolio-quality backend project.
- Learning practical system design and backend engineering.
- Understanding every major implementation decision.
- Completing the initial MVP by January 31, 2027.

## Technology Stack

Current:
- Node.js
- JavaScript ES Modules
- Express.js
- MongoDB
- Mongoose
- dotenv

Planned:
- Redis
- BullMQ
- JWT authentication
- Nodemailer
- React with Vite
- Vitest and Supertest
- Docker Compose

## Architecture

- Modular monolithic architecture.
- Feature-based folder organization.
- Separation of controllers, services and repositories.
- Centralized environment configuration.
- Separate background worker processes when required.
- RESTful API design.

## Existing Implementation

- Express application setup.
- Separate app.js and server.js.
- Centralized environment configuration.
- MongoDB connection module.
- Basic health endpoint.
- Monitor schema.
- Check schema.
- Compound database indexes.

Inspect the actual repository to verify the current state.

## Functional Requirements

- User registration and authentication.
- Monitor creation, updating, pausing and deletion.
- Scheduled HTTP health checks.
- Response time measurement.
- Request timeout handling.
- Historical monitoring records.
- Incident detection and recovery.
- Email notifications.
- Availability analytics.
- Interactive dashboard.

## Business Rules

- Default monitoring interval of 300 seconds.
- Default request timeout of 5000 milliseconds.
- HTTP 2xx responses indicate success.
- Three consecutive failed checks open an incident.
- One successful check resolves an open incident.
- Prevent duplicate incidents and scheduled checks.
- Initially allow only approved monitoring targets.
- Avoid arbitrary URL fetching and SSRF vulnerabilities.

## Non-Functional Requirements

- Maintainability.
- Reliability.
- Security.
- Efficient database queries.
- Graceful error handling.
- Idempotent background job processing.
- Testability.
- Portability across hosting providers.

## Deployment Strategy

- Initial backend deployment on Render.
- Initial frontend deployment on Vercel.
- MongoDB Atlas.
- Future migration to AWS EC2 and Docker.

## Learning and Development Instructions

Act as a senior backend engineer and mentor.

- Explain why a feature is required before implementing it.
- Explain unfamiliar concepts with practical examples.
- Avoid unnecessary complexity and premature optimization.
- Prefer incremental implementation.
- Let me implement core backend functionality myself.
- Review my implementation and identify mistakes.
- Give hints before complete solutions when debugging.
- Do not modify files unless explicitly requested.
- Do not commit or push without explicit permission.
- Never expose environment secrets.
- Consider edge cases and failure scenarios.
- Explain relevant system design concepts.
- Make sure I can explain decisions in interviews.

## Current Development Milestone

Implement the HTTP monitoring service using:

- Native fetch()
- performance.now()
- AbortSignal.timeout()
- HTTP response validation
- Network error handling
- MongoDB persistence

Understand each concept before implementing it.