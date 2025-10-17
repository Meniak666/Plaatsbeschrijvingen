# SafetyPro - Client Safety Survey Management System

## Overview
SafetyPro is a comprehensive client safety survey management application designed for conducting, tracking, and analyzing safety inspections with weighted scoring, email distribution, and automated reporting.

## Key Features
- **Client Management**: Full CRUD operations for client organizations with contact information
- **Contact Management**: Track contacts across all clients with roles and responsibilities
- **Survey Templates**: Create customizable templates with weighted scoring for each check
- **Survey Execution**: Conduct surveys with photo uploads, contact assignments, and party tracking
- **Automated Scoring**: Weighted scoring calculation based on template configuration
- **Email Templates**: Customizable email templates with variable substitution
- **Calendar Scheduling**: Schedule daily safety surveys with user assignments
- **Document Management**: Generate unique upload links for client document submissions
- **Dashboard**: Real-time statistics and analytics for all survey activities

## Tech Stack
- **Frontend**: React, TypeScript, Tailwind CSS, Shadcn UI, TanStack Query, Wouter
- **Backend**: Express.js, PostgreSQL (Neon), Drizzle ORM
- **Design**: Linear/Productivity Tool Pattern with professional blue theme

## Database Schema
- `clients` - Client organizations
- `contacts` - Contact persons associated with clients
- `survey_templates` - Reusable survey templates
- `template_checks` - Individual checks within templates with weights
- `surveys` - Completed or in-progress surveys
- `survey_responses` - Responses to individual checks with photos and assignments
- `survey_parties` - Track which parties were present during surveys
- `email_templates` - Customizable email templates
- `documents` - Uploaded client documents
- `upload_links` - Unique tokens for client document uploads
- `scheduled_surveys` - Calendar-based survey assignments

## API Endpoints
- `/api/stats` - Dashboard statistics
- `/api/clients/*` - Client CRUD operations
- `/api/contacts/*` - Contact CRUD operations
- `/api/templates/*` - Survey template management
- `/api/templates/:id/checks` - Template check configuration
- `/api/surveys/*` - Survey operations
- `/api/surveys/:id/responses` - Survey response management
- `/api/surveys/:id/parties` - Party tracking
- `/api/email-templates/*` - Email template management
- `/api/documents/*` - Document management
- `/api/upload-links/*` - Upload link generation
- `/api/scheduled-surveys/*` - Survey scheduling

## Project Structure
- `client/` - React frontend application
  - `src/pages/` - Main application pages
  - `src/components/` - Reusable UI components
- `server/` - Express backend
  - `routes.ts` - API route definitions
  - `storage.ts` - Database storage layer
  - `db.ts` - Database connection
- `shared/` - Shared TypeScript types and schemas

## Development
The application uses Vite for development with hot module replacement. All routes are served through Express with frontend served via Vite middleware.

## Design System
Following Linear/Productivity Tool design pattern with:
- Professional blue primary color (221 83% 53%)
- Safety green for success states (142 71% 45%)
- Warning amber for alerts (38 92% 50%)
- Danger red for critical items (0 84% 60%)
- Inter font for UI, JetBrains Mono for monospace
- Consistent spacing using Tailwind units (2, 4, 6, 8, 12, 16)
- Dark mode support with automatic theme detection

## Recent Changes
- Initial project setup with complete database schema
- All frontend pages implemented with exceptional visual design
- Complete backend API with database integration
- Dark mode theme support
- Responsive design across all breakpoints
