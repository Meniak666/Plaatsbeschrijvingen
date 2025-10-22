# SafetyPro - Client Safety Survey Management System

## Overview
SafetyPro is a comprehensive client safety survey management application for conducting, tracking, and analyzing safety inspections. Its primary purpose is to streamline safety inspections and reporting by providing a robust system for managing clients, projects, contacts, and hierarchical survey templates. Key capabilities include weighted scoring, document generation, automated reporting, and granular user permissions, offering a complete solution for safety professionals.

## User Preferences
I prefer clear and concise communication. When explaining technical concepts, please use simple language and avoid excessive jargon. I value an iterative development approach, where we can build features incrementally and gather feedback. Please ask before making any major architectural changes or significant modifications to existing features. Ensure all new features are thoroughly tested. I prefer detailed explanations for complex issues or decisions. Do not make changes to the `shared/` folder unless explicitly instructed.

## System Architecture
SafetyPro is a Linear/Productivity Tool with a professional blue primary theme. The application uses a React, TypeScript, Tailwind CSS, Shadcn UI, TanStack Query, and Wouter frontend, communicating with an Express.js backend. Data is stored in PostgreSQL (Neon) and managed with Drizzle ORM.

**UI/UX Decisions:**
- **Color Scheme:** Professional blue primary, safety green for success, warning amber, danger red.
- **Typography:** Inter font for UI, JetBrains Mono for monospace.
- **Theming:** Dark mode support with automatic detection.
- **Layout:** Card-based for information display, collapsible sidebar for navigation.
- **Button Placement:** Standardized "Add" button in the top-right header.

**Technical Implementations:**
- **Hierarchical Survey Templates:** Three-level structure (Subjects → Subsections → Selectable Texts) with weighted scoring.
- **Survey Execution:** Surveys are linked to Projects (not Clients directly). The conduct-survey page uses project-based selection, with templates auto-selected from the client or manually selected if the client has no template. Supports text selection, photo uploads per subsection, and custom notes. Backend enforces data integrity by auto-deriving clientId from the project's clientId.
- **Automated Scoring:** Weighted scoring based on selected texts.
- **Document Templates:** Customizable templates for reports, emails, and PDFs with dynamic placeholders.
- **Visual Report Template Builder:** Block-based PDF report builder with drag-and-drop interface, variable substitution ({{variable}} syntax), and server-side PDF generation. Supports 7 block types and ordered zones (header, body, footer).
- **Email Integration:** Transactional email system via Resend for user invitations and notifications with HTML templates.
- **User Management:** Role-based permissions and email invitations.
- **Contact Management:** CSV import with validation.
- **File Uploads:** Multer-based handling for photos and documents (10MB limit).
- **Client Management:** CRUD operations with optional survey template assignment. Templates assigned at the client level are automatically used for all projects under that client. All projects belonging to the same client share the same survey template.
- **Project Management:** Organization of surveys by project locations. Projects inherit their survey template from their parent client. Surveys are created for specific projects and visible in the project's reports tab. Auto-generated scheduled surveys use the client's template for survey creation. The database enforces that projectId is required for all surveys, while clientId is auto-derived from the project.
- **Automated Scheduling:** Projects with scheduleType "weekly" or "fixed" automatically generate scheduled surveys using the client's assigned template. Updating schedule settings regenerates surveys; disabling schedules deletes existing surveys. If a client has no template assigned, scheduled surveys are not created.
- **Geocoding Integration:** Automatic address geocoding using Nominatim (OpenStreetMap) API for project coordinates. Includes bulk "Geocode All" functionality with rate limiting (1 req/sec).
- **Address Autocomplete:** Real-time address suggestions in Client and Project forms using Nominatim (OpenStreetMap) API. Features debounced search (500ms), loading indicators, and popover-based suggestion display. Minimum 3 characters required to trigger search. Respects 1 req/sec rate limiting. Implemented as reusable AddressAutocomplete component integrated with react-hook-form.
- **Schedule Management:** Dual-view system (List/Map) for managing unassigned surveys. Date filtering with 5 options: All Dates, Today, Tomorrow, Next 7 Days, Next 30 Days (available in both views). Client filtering with multi-select checkboxes. Both views display surveys in consistent 3-column format: Project name | Address | Date (no label prefixes). List view supports multi-select checkbox functionality with bulk user assignment. Map view displays surveys grouped by project location with clickable status-colored markers (green="ok", yellow="need_to_call", red="no_activity"); clicking markers auto-selects surveys at that location, turning markers white. Selected surveys appear in "Selected Reports" card below the map with full assignment/status controls. Both views support survey-level selection and bulk assignment with optional date override via calendar picker. Map view also includes route planning: selecting 2+ markers enables "Calculate Route" to display optimized routing with distance/duration metrics; "Clear" button resets both route and selection state. **Push to Next Week:** For surveys with "no_activity" status, a blue "Push to Next Week" button appears alongside the delete button. Clicking this shifts ALL surveys for the same client forward by 7 days, resets the clicked survey's status to null (removing the buttons), AND automatically updates the start/end dates of all affected projects by +7 days. Project schedule dates are immediately updated in the database and visible in the Edit Project modal. This ensures project schedules stay synchronized with pushed surveys, with automatic cache invalidation for real-time UI updates.
- **User-Specific Agenda Management:** Individual user agenda pages accessed via collapsible Schedule submenu in sidebar. Each user agenda displays their assigned surveys grouped by date in collapsible sections (e.g., "Monday, October 21, 2024") with survey count badges. All date sections expand by default for weekly planning visibility. Surveys within each date maintain drag-and-drop reordering capability across date boundaries. Manual order persists while fresh server data (status changes, additions/deletions) flows through automatically.
- **Route Planning:** Integrated address-based route calculation using leaflet-routing-machine (OpenStreetMap). Users can add their address in settings (with proper Zod validation) and view optimized routes from their location to all assigned survey sites on an interactive map with distance/duration metrics. User addresses persist correctly across edit sessions.
- **Survey Status Tracking:** Color-coded status system for surveys with three states: "ok" (green), "need_to_call" (yellow), "no_activity" (red). Status changes apply visual color coding to entire survey rows for quick status identification. Status persists across schedule and user agenda views.
- **Survey Reassignment:** Surveys can be reassigned between users or moved back to unassigned state via dropdown menus. Reassignments update in real-time across all views using predicate-based query invalidation for immediate UI synchronization.
- **Scrollable Pages:** All pages (Dashboard, Clients, Projects, Contacts, Reports, Documents, Schedule, Templates) are fully scrollable with proper overflow handling for better usability with large datasets.
- **Mobile PWA with AI Vision:** Progressive Web App for field workers to conduct mobile surveys with AI-powered safety violation detection. Accessible at `/surveys/mobile` with camera-first workflow, offline support, and real-time AI analysis using OpenAI Vision (GPT-4o).
  - **AI Vision Integration:** OpenAI Vision API integration via Replit AI Integrations (no API key required, billed to Replit credits at ~$0.01-0.03 per image). Server-side analysis service (`server/ai-vision.ts`) processes safety photos and returns structured violation data with categories, severity levels, and confidence scores.
  - **Mobile Survey Workflow:** Project selection → template auto-loads → camera captures photos per subsection → AI analyzes for violations → worker reviews/adjusts → submits. Built with responsive UI optimized for tablets/smartphones.
  - **Offline Support:** Service Worker (`public/service-worker.js`) provides cache-first strategy for app shell and runtime resources. IndexedDB storage (`client/src/lib/offline-storage.ts`) persists survey drafts, photos, and current subsection index locally with auto-save (1-second throttle). Stable draft IDs generated once per survey session. Draft persistence triggers on any change to responses, notes, photos, or subsection navigation.
  - **Draft Restoration:** Two-effect restoration flow prevents race conditions: first effect finds/creates draft ID when project selected, second effect restores responses when both draft ID and subsections are ready. Photos converted from data URLs back to blobs for submission. Subsection index restored so workers resume at exact step they left off. "Draft Restored" toast confirms successful restoration.
  - **Background Sync:** Automatic sync of unsynced surveys when connection is restored. Runs on both component mount (if already online) and 'online' event. Submits survey data to backend, uploads all photos via FormData, and deletes drafts + photos after successful sync. Visual progress toasts inform users of sync status (starting, success, errors).
  - **Offline Indicators:** WiFi/WifiOff badges in both project selection and survey headers show current connection status. Visual feedback helps users understand when they're working offline.
  - **Photo Storage:** Camera-captured photos saved to IndexedDB as data URLs for offline access. Photos persist with stable IDs (strings) and are linked to survey drafts. On restoration, data URLs converted to blobs for upload compatibility. Cleanup on successful submission removes both drafts and associated photos.
  - **PWA Manifest:** Installable app experience with custom manifest (`public/manifest.json`) defining app name, icons, theme colors, and standalone display mode for mobile devices.

**Feature Specifications:**
- **Client Management:** CRUD operations.
- **Project Management:** Creation, tracking, and association with clients and templates. Project reports tab displays all surveys conducted for that specific project.
- **Contact Management:** CRUD with CSV import.
- **Survey Template Builder:** Accordion-based UI for managing templates.
- **Survey Execution:** Project-based survey creation with template fallback logic. Guided completion with real-time validation. If a project's client has a template assigned, it auto-selects; otherwise, users manually select a template.
- **Document Generation:** Creation of various document types from templates.
- **Calendar Scheduling:** Assignment of daily safety surveys.
- **Document Management:** Secure unique upload links for client submissions.
- **User Management:** User creation, permission toggles, invitation workflow.
- **Dashboard:** Real-time statistics and analytics.

**System Design Choices:**
- **Database Schema:** Designed to support all core entities including clients, projects, contacts, hierarchical survey templates, surveys, document templates, documents, upload links, scheduled surveys, users, and visual report templates.
- **API Endpoints:** Comprehensive RESTful API for all core functionalities, including specialized endpoints for bulk operations, email, and report template management.
- **Project Structure:** Clear separation of concerns with `client/`, `server/`, and `shared/` directories.
- **Development Environment:** Vite for frontend, Express for backend.

## External Dependencies
- **PostgreSQL (Neon):** Primary database.
- **Resend:** Email service for transactional emails.
  - **Configuration:** Configured via Replit Connectors integration.
  - **From Email:** Currently set to `onboarding@resend.dev` (Resend's test email).
  - **Testing Limitation:** The `onboarding@resend.dev` address can ONLY send emails to the account owner's verified email (`frederik.vancoillie@gmail.com`). It cannot send to other recipients.
  - **Production Setup:** To send emails to all users, verify a custom domain at https://resend.com/domains and update the "From Email" in the Resend connector to use your verified domain (e.g., `noreply@ab-solid.be`).
  - **Error Logging:** Comprehensive error logging implemented with `[EMAIL]` and `[INVITE]` prefixes showing from/to addresses and detailed Resend API errors for debugging.
  - **Frontend Error Display:** Toast notifications display detailed error messages with actionable suggestions when email sending fails.
- **Multer:** Middleware for file uploads.
- **Papaparse:** JavaScript library for parsing CSV files.
- **Nominatim (OpenStreetMap):** Free geocoding and address search API for address autocomplete and coordinate conversion. Rate limited to 1 request per second (fair use policy).