# SafetyPro - Client Safety Survey Management System

## Overview
SafetyPro is a comprehensive client safety survey management application designed to streamline safety inspections and reporting. It provides a robust system for managing clients, projects, contacts, and hierarchical survey templates. Key capabilities include weighted scoring, document generation, automated reporting, granular user permissions, and a mobile Progressive Web App (PWA) with AI-powered safety violation detection, offering a complete solution for safety professionals. The project aims to enhance safety protocols, improve reporting efficiency, and provide actionable insights for safety professionals.

## User Preferences
I prefer clear and concise communication. When explaining technical concepts, please use simple language and avoid excessive jargon. I value an iterative development approach, where we can build features incrementally and gather feedback. Please ask before making any major architectural changes or significant modifications to existing features. Ensure all new features are thoroughly tested. I prefer detailed explanations for complex issues or decisions. Do not make changes to the `shared/` folder unless explicitly instructed.

## System Architecture
SafetyPro is a Linear/Productivity Tool with a professional blue primary theme, utilizing a React, TypeScript, Tailwind CSS, Shadcn UI, TanStack Query, and Wouter frontend. The frontend communicates with an Express.js backend, and data is stored in PostgreSQL (Neon) managed with Drizzle ORM.

**UI/UX Decisions:**
- **Color Scheme:** Professional blue primary, safety green, warning amber, danger red.
- **Typography:** Inter font for UI, JetBrains Mono for monospace.
- **Theming:** Dark mode support with automatic detection.
- **Layout:** Card-based information display, collapsible sidebar for navigation.
- **Button Placement:** Standardized "Add" button in the top-right header.

**Technical Implementations:**
- **Authentication System:** Production-ready Passport.js authentication with session-based login, secure password reset/setup via 24-hour expiring email tokens, comprehensive route protection, and race-condition-free auth state management using TanStack Query with await refetchQueries pattern. All auth mutations refetch user state before navigation to prevent redirect loops.
- **Modular Report Type Architecture:** Flexible report type system supporting multiple survey/report formats through capability flags. Three default types (Safety Survey, Photo Report, Site Description) with six capability flags (usesScoring, requiresContacts, hasPhotoGallery, requiresAIAnalysis, allowsScheduling, requiresProject). Report types control which features/blocks are available in templates and which functionality is enabled for clients/projects. Clients set default report types for their projects; projects can override the client default. Dashboard provides report type filtering for statistics. PDF Template Builder shows capability-based block filtering (e.g., Scoring Summary only for types with usesScoring=true, Photo Gallery for types with hasPhotoGallery=true). All UI components display capability badges for visual indication.
- **Hierarchical Survey Templates:** Three-level structure (Subjects → Subsections → Selectable Texts) with weighted scoring. NOTE: Legacy templates no longer used since AI-based mobile workflow implementation.
- **Survey Execution:** Projects link to surveys; templates auto-select from client or are manually chosen. Supports text selection, photo uploads, and custom notes.
- **Automated Scoring:** Weighted scoring based on selected texts; scoring configuration is client-specific. Only active for report types with usesScoring=true capability.
- **Document Generation:** Customizable templates for reports, emails, and PDFs with dynamic placeholders. A block-based visual report template builder with split-screen live preview is implemented for PDF report generation. Block availability is controlled by report type capabilities.
- **Report Data Template Builder:** Visual builder for formatting mobile survey findings/violations with real-time preview. Features include: drag-and-drop block ordering (textBoxStyle, titleStyle, photoLayout, statisticalSummary, categoryLayout, conditionalSection, signatureBlock), customizable text box styles with solution/oplossing toggle, category grouping layouts, and photo positioning settings. Uses Zustand for optimistic UI updates with server-first persistence pattern. Settings changes persist after page refresh using synchronized local state management.
- **Email Integration:** Transactional email system for user invitations, password resets, and notifications via Resend.
- **User Management:** Role-based permissions, email invitations with secure setup links, and user account management.
- **Contact Management:** CRUD operations with CSV import and real-time duplicate detection.
- **Client Management:** CRUD with optional report type assignment. Report type sets the default for all client projects and controls which capabilities are available.
- **Project Management:** Organization of surveys by project locations; projects inherit client report types by default with manual override capability using form dirtyFields tracking. Includes VGP (Veiligheids- en Gezondheidsplan) scheduling.
- **Automated Scheduling:** Projects with "weekly" or "fixed" schedule types automatically generate surveys. Only available for report types with allowsScheduling=true capability.
- **Geocoding & Address Autocomplete:** Automatic address geocoding and real-time suggestions.
- **Schedule Management:** Dual-view (List/Map) system for unassigned surveys with filtering, bulk assignment, and route planning.
- **User-Specific Agenda Management:** Individual user agenda pages for assigned surveys with drag-and-drop reordering.
- **Mobile PWA with AI Vision:** A Progressive Web App for field workers with a camera-first workflow, offline support, and AI analysis (OpenAI Vision API) for safety violation detection. Includes draft restoration, background sync, and an AI feedback system. Supports "No Activity on Site" toggle with multi-language reporting. AI analysis availability controlled by report type's requiresAIAnalysis capability flag. **Critical Fix (Oct 2025):** Survey completion now automatically builds the `surveysV2.findings` JSONB field from `reportItems` and `reportPhotos` tables when status transitions to "completed", ensuring PDF generation has data to work with.

**Feature Specifications:**
- **Authentication:** Secure login/logout, password reset via email, new user password setup via email, session management, route protection.
- **Client Management:** CRUD operations.
- **Project Management:** Creation, tracking, and association with clients and templates.
- **Contact Management:** CRUD with CSV import and duplicate detection.
- **Survey Template Builder:** Accordion-based UI for creating hierarchical templates.
- **Survey Execution:** Project-based with template fallback logic and real-time validation.
- **Document Generation:** Creation of various document types from templates, including dynamic PDF reports.
- **Calendar Scheduling:** Assignment of daily safety surveys and VGP surveys.
- **Document Management:** Secure unique upload links.
- **User Management:** User creation, permission toggles, invitation workflow with secure email links.
- **Dashboard:** Real-time statistics and analytics.

**System Design Choices:**
- **Database Schema:** Designed for clients, projects, contacts, survey templates, surveys, document templates, documents, upload links, scheduled surveys, users with authentication fields (passwordResetToken, passwordSetupToken, lastLoginAt), visual report templates, and report types. Report types table stores capability flags (usesScoring, requiresContacts, hasPhotoGallery, requiresAIAnalysis, allowsScheduling, requiresProject) that control feature availability. Foreign key reportTypeId added to clients, projects, surveys, survey_templates, and visual_report_templates tables with proper indexes for efficient filtering.
- **API Endpoints:** Comprehensive RESTful API with authentication middleware protecting all routes except public auth endpoints.
- **Project Structure:** Clear separation of concerns (`client/`, `server/`, `shared/`).
- **Development Environment:** Vite (frontend), Express (backend).
- **Authentication Architecture:** Passport.js with local strategy, session store in PostgreSQL, AuthProvider with TanStack Query (staleTime: 0), await refetchQueries pattern to prevent race conditions.
- **URL Generation:** Helper function `getAppUrl()` in server/routes.ts dynamically generates correct URLs based on environment (REPLIT_DOMAINS for published apps, REPLIT_DEV_DOMAIN for development, localhost:5000 fallback). Used for password reset/setup links in emails to ensure proper domain resolution across all environments.
- **Performance Optimizations:**
  - **Database Indexing:** Comprehensive indexes on all major tables including foreign keys (clientId, projectId, userId, templateId), status fields, and date columns for optimal query performance.
  - **API Pagination:** Production-ready pagination system for surveys, contacts, and projects with strict input validation (page: 1-10000, limit: 1-100), protection against DoS attacks, and paginated responses including metadata (`{ data, total, page, limit, totalPages }`). Missing parameters default to page=1, limit=50; invalid inputs return explicit 400 errors.

## External Dependencies
- **PostgreSQL (Neon):** Primary database.
- **Resend:** Email service for transactional emails.
- **Multer:** Middleware for file uploads.
- **Papaparse:** JavaScript library for parsing CSV files.
- **Nominatim (OpenStreetMap):** Geocoding and address search API.
- **OpenAI Vision API:** Integrated via Replit AI Integrations for AI-powered safety violation detection.