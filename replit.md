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
- **Authentication System:** Production-ready Passport.js authentication with session-based login (24-hour default, 30-day with "Remember Me"), secure password reset/setup via 24-hour expiring email tokens, comprehensive route protection, and race-condition-free auth state management using TanStack Query with await refetchQueries pattern. All auth mutations refetch user state before navigation to prevent redirect loops. Test account available: agent@test.com / agent123.
- **Hierarchical Survey Templates:** Three-level structure (Subjects → Subsections → Selectable Texts) with weighted scoring.
- **Survey Execution:** Projects link to surveys; templates auto-select from client or are manually chosen. Supports text selection, photo uploads, and custom notes.
- **Automated Scoring:** Weighted scoring based on selected texts; scoring configuration is client-specific.
- **Document Generation:** Customizable templates for reports, emails, and PDFs with dynamic placeholders. A block-based visual report template builder with split-screen live preview is implemented for PDF report generation. PDF reports display contacts marked as present with green check (✓) and localized text ("Aanwezig" Dutch / "Présent" French) in both compact and default layouts. **All survey photos in PDFs are rendered at 8cm x 6cm (4:3 aspect ratio) for consistent, professional presentation. Global picture settings (siteImage block) support small (6cm), medium (8cm), and large (10cm) sizing options.** Text blocks support full-width option for section titles and headers that span the entire page width. **Repeating PDF headers/footers use dedicated "pageHeader" and "pageFooter" layout zones with blocks (logo, text, companyInfo) that render on every page using Puppeteer's headerTemplate/footerTemplate mechanism, preventing content overlap through automatic margin calculation (30mm top, 20mm bottom). Meta variables ({{meta.printDate}}, {{meta.page}}, {{meta.totalPages}}) are supported in text blocks for dynamic content like page numbers and print dates. The sanitizer allows safe <span> tags with pageNumber/totalPages classes for Puppeteer pagination.**
- **Email Integration:** Transactional email system for user invitations, password resets, and notifications via Resend.
- **User Management:** Role-based permissions, email invitations with secure setup links, and user account management.
- **Contact Management:** CRUD operations with CSV import, real-time duplicate detection, and inline contact creation with amber warning UI for duplicates. Duplicate detection uses 500ms debounced API calls with immediate visual feedback. Email duplicates are blocked at both client and server levels with user-friendly error messages.
- **Client Management:** CRUD with optional survey template and scoring configuration assignment.
- **Project Management:** Organization of surveys by project locations; projects inherit client survey templates. Includes VGP (Veiligheids- en Gezondheidsplan) scheduling.
- **Automated Scheduling:** Projects with "weekly" or "fixed" schedule types automatically generate surveys.
- **Geocoding & Address Autocomplete:** Automatic address geocoding and real-time suggestions.
- **Schedule Management:** Dual-view (List/Map) system for unassigned surveys with filtering, bulk assignment, and route planning.
- **User-Specific Agenda Management:** Individual user agenda pages for assigned surveys with drag-and-drop reordering.
- **Mobile PWA with AI Vision:** A unified Progressive Web App (`conduct-survey-mobile-v2.tsx`) for field workers that handles both new surveys and assigned surveys. Supports three survey modes: **Pure AI Mode** (camera-first workflow with AI violation detection), **AI+Template Mode** (AI analysis mapped to template categories), and **Manual Template Mode** (manual selection from template with hierarchical photo attachment and inline contact creation). All modes support offline operation, draft restoration, background sync, and multi-language reporting (NL/FR). Pure AI mode includes the "No Activity on Site" toggle and AI feedback system for continuous learning. Manual Template Mode features hierarchical photo attachment (up to 10 photos per text/subsection/subject) with camera/gallery upload, inline contact creation with duplicate detection, and automatic photo aggregation on submission, providing a complete field survey experience. **All photos are automatically cropped to 8cm x 6cm (4:3 aspect ratio, 800x600px) using center-crop algorithm to ensure consistent sizing across PDFs and reports.**
  - **Assigned Survey Loading:** When accessed with a `surveyId` URL parameter (e.g., `/surveys/mobile?surveyId=abc123`), the PWA automatically loads the assigned survey data, pre-populates the project selection, and restores any existing survey state. Used when field workers click "Open PWA" from their user agenda.
  - **Template Caching:** Survey templates are automatically cached in IndexedDB with 7-day expiration for offline access. When online, templates are fetched from the API and cached; when offline, cached templates are used as fallback, ensuring AI+Template mode works without network connectivity.
  - **Offline Draft Persistence:** All three survey modes persist drafts to IndexedDB with automatic debounced saving. AI+Template mode stores violation-to-template mappings (violationId, photoId, originalIdx, textId, violationText) alongside survey data, ensuring no data loss on page refresh or app closure. Drafts are restored on component mount and deleted after successful submission.
  - **Inline Contact Creation:** Supports adding new contacts directly from the PWA with real-time duplicate detection (500ms debounced), amber-bordered warning UI for similar contacts, and email duplicate blocking to maintain data quality during field operations.
- **AI Domains:** Configurable AI inspection profiles that specialize safety analysis for different inspection types. Each domain contains a custom system prompt, category list, and analysis guidelines. Domains are selectable at the project level to ensure consistent, specialized AI analysis across all surveys for that project. Includes three default domains: General Construction Safety, Asbestos Inspection, and Location Description. Management UI provides full CRUD operations for creating and customizing AI domains.
- **AI Performance Analytics:** Domain-specific feedback analytics showing AI accuracy metrics grouped by inspection type. Available on the Feedback page, displaying per-domain statistics including total feedback, confirmations, corrections, rejections, and calculated accuracy rates. Helps identify which domains need prompt improvements.
- **Training Workflow:** Domain Improvement Insights section on the Training page that prioritizes AI domains needing attention based on accuracy thresholds (<75%), correction counts (>5), and rejection counts (>3). Provides actionable suggestions and direct links to edit domain prompts, creating a continuous improvement feedback loop.

**Feature Specifications:**
- **Authentication:** Secure login/logout with "Remember Me" functionality (extends session from 24 hours to 30 days), password reset via email, new user password setup via email, session management, route protection.
- **Client Management:** CRUD operations.
- **Project Management:** Creation, tracking, and association with clients and templates.
- **Contact Management:** CRUD with CSV import, real-time duplicate detection, inline creation from Projects page and PWA survey with amber-bordered warning cards for duplicates.
- **Survey Template Builder:** Accordion-based UI for creating hierarchical templates.
- **Survey Execution:** Project-based with template fallback logic and real-time validation.
- **Document Generation:** Creation of various document types from templates, including dynamic PDF reports.
- **Calendar Scheduling:** Assignment of daily safety surveys and VGP surveys.
- **Document Management:** Secure unique upload links.
- **User Management:** User creation, permission toggles, invitation workflow with secure email links.
- **Dashboard:** Real-time statistics and analytics.

**System Design Choices:**
- **Database Schema:** Designed for clients, projects (with aiDomainId foreign key), contacts, survey templates, surveys, document templates, documents, upload links, scheduled surveys, users with authentication fields (passwordResetToken, passwordSetupToken, lastLoginAt), visual report templates, and AI domains (aiDomains table for managing inspection-specific AI configurations).
- **API Endpoints:** Comprehensive RESTful API with authentication middleware protecting all routes except public auth endpoints.
- **Project Structure:** Clear separation of concerns (`client/`, `server/`, `shared/`).
- **Development Environment:** Vite (frontend), Express (backend).
- **Authentication Architecture:** Passport.js with local strategy, session-based authentication with proper session persistence (req.session.save() callback ensures Remember Me maxAge is persisted before response), AuthProvider with TanStack Query (staleTime: 0), await refetchQueries pattern to prevent race conditions.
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