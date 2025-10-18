# SafetyPro - Client Safety Survey Management System

## Overview
SafetyPro is a comprehensive client safety survey management application designed for conducting, tracking, and analyzing safety inspections with hierarchical survey templates, weighted scoring, document generation, and automated reporting.

## Key Features
- **Client Management**: Full CRUD operations for client organizations with contact information
- **Project Management**: Organize surveys by project locations with client and template associations
  - **Location Tracking**: Track project addresses with optional map image integration
  - **Project Numbers**: Assign unique project identifiers for easy reference
  - **Template Assignment**: Link survey templates to specific projects for streamlined workflows
- **Contact Management**: Track contacts across all clients with roles and responsibilities
  - **CSV Import**: Bulk import contacts from CSV files with validation and duplicate detection
- **Hierarchical Survey Templates**: Three-level template structure (Subjects → Subsections → Selectable Texts)
  - **Subjects**: Global categories for organizing survey content
  - **Subsections**: Detailed sections under each subject with photo upload capability
  - **Texts**: Predefined selectable texts with individual weights for scoring
  - **Template Builder**: Accordion-based UI for managing the complete hierarchy
- **Survey Execution**: Conduct surveys using hierarchical templates
  - **Text Selection**: Select from predefined texts for each subsection
  - **Photo Uploads**: Upload photos per subsection during survey completion
  - **Notes**: Add custom notes to each subsection
  - **Real-time Validation**: Visual indicators for completed subsections
- **Automated Scoring**: Weighted scoring based on selected texts and their individual weights
- **Document Templates**: Customizable templates for reports, emails, and PDFs
  - **Dynamic Placeholders**: Support for {{client_name}}, {{contact_name}}, {{survey_date}}, {{survey_score}}, {{company_logo}}, {{company_address}}
  - **Flexible Schema**: JSON-based placeholders and settings for extensibility
- **Calendar Scheduling**: Schedule daily safety surveys with user assignments
- **Document Management**: Generate unique upload links for client document submissions
- **User Management**: Add and manage users with granular role-based permissions
  - **Permission Toggles**: 8 individual permissions (manage clients, contacts, templates, surveys, documents, users, view reports, schedule surveys)
  - **Email Invitations**: Send professional invitation emails with temporary passwords using Resend
- **Email Integration**: Resend-powered transactional email system
  - **User Invitations**: Automated welcome emails with login credentials
  - **Survey Notifications**: Email alerts when surveys are completed with scores
  - **Custom Emails**: Flexible API for sending branded HTML emails
- **Dashboard**: Real-time statistics and analytics for all survey activities

## Tech Stack
- **Frontend**: React, TypeScript, Tailwind CSS, Shadcn UI, TanStack Query, Wouter
- **Backend**: Express.js, PostgreSQL (Neon), Drizzle ORM
- **Design**: Linear/Productivity Tool Pattern with professional blue theme

## Database Schema
- `clients` - Client organizations
- `projects` - Project locations with client and template associations
- `contacts` - Contact persons associated with clients
- `survey_templates` - Reusable survey templates
- `template_subjects` - Top-level subjects in hierarchical templates
- `template_subsections` - Second-level subsections under subjects
- `template_texts` - Third-level selectable texts with weights
- `template_checks` - Legacy individual checks (preserved for backward compatibility)
- `surveys` - Completed or in-progress surveys
- `survey_responses` - Legacy responses (preserved for backward compatibility)
- `survey_subsection_responses` - Hierarchical responses with selected texts, photos, and notes
- `survey_parties` - Track which parties were present during surveys
- `document_templates` - Customizable templates for documents, emails, and PDFs
- `documents` - Uploaded client documents
- `upload_links` - Unique tokens for client document uploads
- `scheduled_surveys` - Calendar-based survey assignments
- `users` - User accounts with granular permissions and invitation status

## API Endpoints
- `/api/stats` - Dashboard statistics
- `/api/clients/*` - Client CRUD operations
- `/api/projects/*` - Project CRUD operations with client and template hydration
- `/api/contacts/*` - Contact CRUD operations
  - `POST /api/contacts/import` - Bulk import contacts from CSV with transaction-based atomicity
- `/api/templates/*` - Survey template management
- `/api/templates/:id/checks` - Legacy template check configuration
- `/api/templates/:id/subjects` - Get all subjects for a template
- `/api/subjects/*` - Subject CRUD operations (create, update, delete)
- `/api/subjects/:id/subsections` - Get all subsections for a subject
- `/api/subsections/*` - Subsection CRUD operations
- `/api/subsections/:id/texts` - Get all texts for a subsection
- `/api/texts/*` - Text CRUD operations with weight management
- `/api/surveys/*` - Survey operations
- `/api/surveys/:id/responses` - Legacy survey response management
- `/api/surveys/:id/subsection-responses` - Hierarchical subsection responses with text selections and photos
- `/api/surveys/:id/parties` - Party tracking
- `/api/surveys/:id/complete` - Complete survey and calculate weighted score
- `/api/document-templates/*` - Document template management for reports, emails, PDFs
- `/api/documents/*` - Document management
- `/api/upload/*` - File upload endpoint (10MB limit)
- `/api/upload-links/*` - Upload link generation
- `/api/scheduled-surveys/*` - Survey scheduling
- `/api/users/*` - User management CRUD operations
  - `POST /api/users/:id/send-invite` - Send invitation email with temporary password
- `/api/surveys/:id/send-notification` - Send survey completion notification email
- `/api/emails/send-custom` - Send custom branded HTML emails

## Project Structure
- `client/` - React frontend application
  - `src/pages/` - Main application pages
  - `src/components/` - Reusable UI components
- `server/` - Express backend
  - `routes.ts` - API route definitions
  - `storage.ts` - Database storage layer
  - `db.ts` - Database connection
  - `email.ts` - Resend email service integration
  - `scoring.ts` - Weighted survey scoring calculations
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

## Recent Changes (October 18, 2025)
### UI/UX Improvements
- **Sidebar Navigation**: Created collapsible Templates sub-menu
  - Moved Survey Templates from main navigation into Templates sub-menu
  - Added Document Templates (renamed from Email Templates) to sub-menu
  - Implemented collapsible accordion with chevron indicator
  - Sub-menu auto-expands when on any template page
  - Cleaner navigation structure with FileStack icon for Templates parent item
- **Consistent Button Layout**: Standardized "Add" button placement across all pages
  - Clients, Projects, and Contacts pages now have "Add" buttons only in top-right header
  - Removed duplicate buttons from empty state cards for cleaner UI
  - Improved user experience with consistent button placement

### Client Number Field Enhancement
- **Database Schema**: Added `number` field to `clients` table for client identifiers
- **Frontend Update**: Client Number input field added to Clients form (positioned after Client Name)
- **Validation**: Optional field with placeholder "CLT-2025-001" for consistent numbering
- **Testing**: End-to-end validation confirmed CRUD operations work correctly with new field

### Projects Module - Location-Based Survey Organization
- **Database Schema**: New `projects` table for organizing surveys by location
  - Fields: name, number, description, address, mapImageUrl, clientId, templateId
  - Foreign key to clients with cascade delete for data integrity
  - Foreign key to templates with set null on deletion
  - Support for optional Google Maps static images via mapImageUrl field
- **Backend API**: Complete CRUD operations with Zod validation
  - `GET /api/projects` - Fetch all projects with hydrated client and template relations
  - `GET /api/projects/:id` - Fetch single project by ID
  - `POST /api/projects` - Create new project (requires name and clientId)
  - `PATCH /api/projects/:id` - Update project
  - `DELETE /api/projects/:id` - Delete project
  - Storage layer methods: getProjects, getProjectsByClient, createProject, updateProject, deleteProject
- **Frontend Implementation**: Projects page with card-based layout
  - Card grid displaying all projects with map images
  - Project cards show: name, number, client, template, address, description
  - Floating action button for creating new projects
  - Dialog-based form with client and template dropdowns
  - Edit and delete operations with confirmation
  - Full form validation using React Hook Form and Zod
  - Responsive design following SafetyPro Linear/Productivity Tool aesthetic
- **Navigation**: Added Projects to sidebar menu (after Clients) and registered route at `/projects`
- **Testing**: End-to-end testing validated with Playwright confirming all CRUD operations work correctly

### Email Integration with Resend - Enhanced Security & Mobile Support
- **Backend Implementation**: Complete email service using Resend integration
  - `server/email.ts` module with Resend client configuration
  - Cryptographically secure password generation using `crypto.randomBytes`
  - Bcrypt password hashing before database storage
  - User invitation emails with temporary passwords and branded HTML templates
  - Survey notification emails with scores and client information
  - Custom email API for flexible email distribution
- **API Endpoints**: Three new email endpoints with Zod validation
  - `POST /api/users/:id/send-invite` - Send professional welcome emails with secure temporary passwords
  - `POST /api/surveys/:id/send-notification` - Notify stakeholders when surveys complete
  - `POST /api/emails/send-custom` - Send custom branded HTML emails
- **Security Enhancements**:
  - Passwords generated with cryptographically secure random bytes (12 bytes → 16 characters)
  - Passwords hashed with bcrypt (cost factor 10) before database persistence
  - Password hash stored in database before email is sent to ensure recovery capability
  - Added `passwordHash` field to users schema (nullable text column)
  - Input validation with Zod for all email endpoints
- **Email Templates**: Mobile-responsive HTML email templates
  - Table-based layouts for cross-client compatibility
  - Meta viewport tags for proper mobile rendering
  - Professional SafetyPro blue theme (#1c64f2)
  - Welcome emails with login credentials and app URL
  - Survey completion notifications with color-coded scores (green for pass, red for fail)
- **Frontend Integration**: Settings page includes "Send Invite" button for pending users

## Recent Changes (October 17, 2025)
### Hierarchical Survey Templates Implementation
- **Database Migration**: Created three-level hierarchical structure
  - `template_subjects` table for global subjects
  - `template_subsections` table for detailed subsections
  - `template_texts` table for selectable texts with weights
  - `survey_subsection_responses` table for hierarchical responses
  - Preserved legacy `template_checks` and `survey_responses` for backward compatibility
- **Backend API**: Complete CRUD operations for hierarchical templates
  - Subject management endpoints
  - Subsection management endpoints
  - Text management with weight configuration
  - Subsection response tracking with text selections and photos
- **Frontend Rebuild**: Survey Templates page completely rewritten
  - Accordion-based UI for three-level hierarchy visualization
  - Nested dialogs for editing subjects, subsections, and texts
  - Real-time badge indicators for completion status
  - Drag-and-drop ordering support (order field in database)
- **Survey Execution**: New conduct-survey page created
  - Client and template selection with validation
  - Hierarchical display of subjects → subsections → texts
  - Checkbox-based text selection from predefined options
  - Photo upload per subsection with preview
  - Notes field per subsection
  - Visual indicators for completed subsections
  - Route added at `/surveys/new`
- **Document Templates Enhancement**: Renamed from Email Templates
  - Updated page titles and descriptions
  - Enhanced placeholder documentation ({{client_name}}, {{contact_name}}, {{survey_date}}, {{survey_score}}, {{company_logo}}, {{company_address}})
  - Backend schema already supports flexible JSON placeholders and settings
  - Sidebar updated to show "Templates" instead of "Email Templates"

### Earlier Changes
- Initial project setup with complete database schema
- All frontend pages implemented with exceptional visual design
- Complete backend API with database integration
- Dark mode theme support
- Responsive design across all breakpoints
- CSV import for contacts with papaparse library
- File upload handling with Multer (10MB limit)
- Automated weighted scoring system for surveys
- Static file serving for uploaded documents/photos
- User management system with role-based permissions
