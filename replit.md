# SafetyPro - Client Safety Survey Management System

## Overview
SafetyPro is a comprehensive client safety survey management application designed to streamline safety inspections and reporting. It provides a robust system for managing clients, projects, contacts, and hierarchical survey templates. Key capabilities include weighted scoring, document generation, automated reporting, granular user permissions, and a mobile Progressive Web App (PWA) with AI-powered safety violation detection, offering a complete solution for safety professionals.

## Recent Changes (October 23, 2025)
- **Report Template Builder: Split-Screen Live Preview:**
  - **MAJOR REFACTOR:** Replaced modal-based preview with split-screen live preview layout
  - Preview panel displays alongside canvas, auto-updating when blocks change via TanStack Query cache invalidation
  - Added toggle button to show/hide preview panel (defaults to visible)
  - Canvas width: 50% when preview shown, 100% when preview hidden
  - New API endpoint: GET `/api/report-templates/sample-data` for fetching sample survey data
  - Live preview uses `useMemo` to recompute when blocks or sample data changes
  - Removed legacy preview dialog and associated state (previewMutation, previewData, previewOpen)
  - Added "Download Test PDF" button for quick PDF generation with sample data
  - Layout structure: Left sidebar (block palette) + Main content area (canvas + preview) + Right sidebar (block properties)
  - **Bug Fixes:**
    - Fixed route ordering: `/api/report-templates/sample-data` now before `:id` route (resolves "Loading preview..." stuck state)
    - Fixed ContactsBlockPreview to support compact layout matching PDF generator behavior
    - Compact layout shows role, email, phone horizontally on same line; default layout shows vertically stacked
- **Site Image Block Size Settings:**
  - Implemented configurable size settings for Site Image blocks: "small", "medium", "large", "full width"
  - Preview uses Tailwind classes: max-w-sm (384px), max-w-2xl (672px), max-w-4xl (896px), w-full
  - PDF generator uses aligned pixel values: 384px, 672px, 896px, 100%
  - Added backward compatible caption handling: `settings.caption` fallback to `content.caption`
  - Respects `showCaption` setting (defaults to true for backward compatibility)
  - Consistent sizing and caption behavior across live preview and PDF generation
- **Report Template Validation & Safety:**
  - Added validation to prevent V2 survey creation if client lacks a valid default report template
  - Added validation to prevent deletion of report templates assigned to clients
  - Added `defaultReportTemplateId` field to clients table for V2 report template association
  - Created Zod schemas for validating scoring configuration format
- **Dynamic Scoring System Architecture:**
  - **MAJOR REFACTOR:** Moved scoring configuration from reportTemplates to clients table (separation of concerns: scoring = business logic on clients, templates = layout only)
  - Added `scoringConfig` JSONB field to clients table for client-specific safety violation scoring
  - Created TypeScript types and Zod validators for ScoringSubject and ScoringConfig
  - Scoring supports: multi-language category names, configurable weights (% deductions), priority ordering, and pass thresholds
  - Deductive scoring method: starts at 100%, subtracts weight for each unique violation category found
  - Categories are dynamically discovered from AI findings in actual surveys (not predefined)
  - Added Report Data block display modes: "auto" (categories ordered by scoring weight/priority) and "custom" (manual ordering with ability to insert custom categories)
  - Scoring is optional per client - clients without scoring can use custom category ordering
  - Database sync: Use `npm run db:push` to sync schema changes
  - Created ScoringConfigEditor component for managing client-specific scoring weights and categories (UI integration pending)
- **Report Preview Enhancement:**
  - Fixed report preview to display new categoryLayout format with colored backgrounds and photos
  - Added `findingsData` field to `ReportDataContext` TypeScript type for proper type safety
  - Report preview now shows violations (red background) and good practices (green background) with photos on the right
  - Removed unsafe `as any` type casts from alignment checks
- **V1 Survey System Deprecation:**
  - Removed V1 survey template builder UI (`/survey-templates` page)
  - Removed V1 survey execution pages (`/surveys/new` and legacy mobile pages)
  - Removed navigation menu items and routes for deprecated V1 components
  - Removed "Conduct Report" buttons from Reports page
  - **Note:** Backend template API and schema retained for scheduling system compatibility; full removal requires refactoring scheduled surveys system
- **VGP (Veiligheids- en Gezondheidsplan) Scheduling Feature:**
  - Added VGP toggle and date picker to project form for scheduling safety and health plan surveys
  - Updated projects database schema with `vgp_enabled` boolean and `vgp_date` timestamp columns
  - VGP surveys created as unassigned scheduled surveys, appearing automatically in Schedule page unassigned list
  - Implemented unified regeneration logic to preserve both regular and VGP surveys when updating settings
  - VGP surveys use client's template and can be assigned to field workers like regular surveys
- **"No Activity on Site" Toggle Feature:**
  - Added toggle checkbox on mobile survey Overview page to mark when no site activity occurred
  - Integrated with offline storage for draft persistence and recovery
  - Updated surveysV2 database schema with `no_activity` boolean column (default: false)
  - Implemented multi-language report generation with 5 message variations in Dutch and 5 in French
  - Deterministic variation selection based on survey ID ensures consistent messaging per survey
  - When enabled, replaces contractor/site information in reports with localized "no activity" messages

## Previous Changes (October 22, 2025)
- **PDF Report Generation Fixes:**
  - Fixed logo and site images not loading in PDFs by converting relative URLs to absolute URLs for Puppeteer
  - Implemented comprehensive fallback logic for site images (settings → content → reportData)
  - Fixed V2 survey data rendering in PDF reports to show actual findings instead of placeholders
  - Fixed company info spacing using div elements with proper margins
  - Extended ReportDataContext type to include siteImage, globalPhotoUrl, and contractorPhotoUrl fields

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
- **Hierarchical Survey Templates:** Three-level structure (Subjects → Subsections → Selectable Texts) with weighted scoring.
- **Survey Execution:** Projects link to surveys; templates auto-select from client or are manually chosen. Supports text selection, photo uploads, and custom notes.
- **Automated Scoring:** Weighted scoring based on selected texts.
- **Document Generation:** Customizable templates for reports, emails, and PDFs with dynamic placeholders.
- **Visual Report Template Builder:** Block-based PDF report builder with drag-and-drop, variable substitution, and server-side PDF generation.
- **Email Integration:** Transactional email system via Resend for user invitations and notifications.
- **User Management:** Role-based permissions and email invitations.
- **Contact Management:** CSV import with validation.
- **Client Management:** CRUD with optional survey template assignment.
- **Project Management:** Organization of surveys by project locations; projects inherit client survey templates.
- **Automated Scheduling:** Projects with "weekly" or "fixed" schedule types automatically generate surveys using client templates.
- **Geocoding & Address Autocomplete:** Automatic address geocoding and real-time suggestions using Nominatim (OpenStreetMap) API.
- **Schedule Management:** Dual-view (List/Map) system for unassigned surveys with date/client filtering, bulk assignment, and route planning. "Push to Next Week" feature for "no_activity" surveys.
- **User-Specific Agenda Management:** Individual user agenda pages showing assigned surveys grouped by date with drag-and-drop reordering. Surveys are clickable and open a confirmation dialog to navigate directly to the mobile PWA with the project pre-selected via URL parameter.
- **Route Planning:** Integrated address-based route calculation using leaflet-routing-machine.
- **Survey Status Tracking:** Color-coded status system ("ok", "need_to_call", "no_activity").
- **Survey Reassignment:** Surveys can be reassigned between users or to an unassigned state.
- **Mobile PWA with AI Vision:**
    - Progressive Web App for field workers (`/surveys/mobile`) with camera-first workflow, offline support, and AI analysis.
    - **AI Vision Integration:** OpenAI Vision API (GPT-4o) integration via Replit AI Integrations for safety violation detection in photos.
    - **Offline Support:** Service Worker for caching and IndexedDB for local storage of survey drafts, photos, and current subsection index with auto-save.
    - **Draft Restoration:** Restores survey progress on app reload.
    - **Background Sync:** Automatic submission of unsynced surveys when online.
    - **AI Feedback & Training System:** Allows field workers to provide feedback on AI predictions, which administrators can review on a dedicated `/ai-feedback` page with accuracy metrics and time-series analytics.
    - **PDF Report Integration:** Submitted mobile surveys (surveysV2) can generate PDF reports using visual report templates. Global photo automatically maps to "Site Image" block type in report templates. API endpoint: `POST /api/surveys-v2/:surveyId/download-report` with `templateId` in request body.

**Feature Specifications:**
- **Client Management:** CRUD operations.
- **Project Management:** Creation, tracking, and association with clients and templates.
- **Contact Management:** CRUD with CSV import.
- **Survey Template Builder:** Accordion-based UI.
- **Survey Execution:** Project-based with template fallback logic and real-time validation.
- **Document Generation:** Creation of various document types from templates.
- **Calendar Scheduling:** Assignment of daily safety surveys.
- **Document Management:** Secure unique upload links.
- **User Management:** User creation, permission toggles, invitation workflow.
- **Dashboard:** Real-time statistics and analytics.

**System Design Choices:**
- **Database Schema:** Designed for clients, projects, contacts, survey templates, surveys, document templates, documents, upload links, scheduled surveys, users, and visual report templates.
- **API Endpoints:** Comprehensive RESTful API.
- **Project Structure:** Clear separation of concerns (`client/`, `server/`, `shared/`).
- **Development Environment:** Vite (frontend), Express (backend).

## External Dependencies
- **PostgreSQL (Neon):** Primary database.
- **Resend:** Email service for transactional emails, configured via Replit Connectors.
- **Multer:** Middleware for file uploads.
- **Papaparse:** JavaScript library for parsing CSV files.
- **Nominatim (OpenStreetMap):** Free geocoding and address search API.
- **OpenAI Vision API:** Integrated via Replit AI Integrations for AI-powered safety violation detection.