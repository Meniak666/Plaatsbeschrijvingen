# SafetyPro - Client Safety Survey Management System

## Overview
SafetyPro is a comprehensive client safety survey management application designed for conducting, tracking, and analyzing safety inspections. Its core purpose is to provide a robust system for managing clients, projects, contacts, and hierarchical survey templates, ultimately streamlining safety inspections and reporting. Key capabilities include weighted scoring, document generation, automated reporting, and granular user permissions. The project aims to offer a complete solution for safety professionals to manage their survey workflows efficiently, from scheduling to analysis and client communication.

## User Preferences
I prefer clear and concise communication. When explaining technical concepts, please use simple language and avoid excessive jargon. I value an iterative development approach, where we can build features incrementally and gather feedback. Please ask before making any major architectural changes or significant modifications to existing features. Ensure all new features are thoroughly tested. I prefer detailed explanations for complex issues or decisions. Do not make changes to the `shared/` folder unless explicitly instructed.

## System Architecture
SafetyPro follows a Linear/Productivity Tool design pattern with a professional blue primary theme. The application is built with a React, TypeScript, Tailwind CSS, Shadcn UI, TanStack Query, and Wouter frontend, interacting with an Express.js backend. Data persistence is managed using PostgreSQL (Neon) and Drizzle ORM.

**UI/UX Decisions:**
- **Color Scheme:** Professional blue primary (221 83% 53%), safety green for success (142 71% 45%), warning amber (38 92% 50%), danger red (0 84% 60%).
- **Typography:** Inter font for UI, JetBrains Mono for monospace.
- **Spacing:** Consistent Tailwind unit spacing.
- **Theming:** Dark mode support with automatic theme detection.
- **Layout:** Card-based layouts for displaying information (e.g., projects).
- **Navigation:** Collapsible sidebar menu with organized sub-menus for templates.
- **Button Placement:** Standardized "Add" button placement in the top-right header for consistency.

**Technical Implementations:**
- **Hierarchical Survey Templates:** Three-level structure (Subjects → Subsections → Selectable Texts) with individual weights for scoring.
- **Survey Execution:** Supports text selection, photo uploads per subsection, and custom notes.
- **Automated Scoring:** Weighted scoring based on selected texts.
- **Document Templates:** Customizable templates for reports, emails, and PDFs with dynamic placeholders.
- **Visual Report Template Builder:** NEW - Block-based PDF report builder with drag-and-drop interface, variable substitution ({{variable}} syntax), and server-side PDF generation. Supports 7 block types (logo, companyInfo, reportHeader, siteImage, contacts, text, reportData) organized in ordered zones (header, body, footer).
- **Email Integration:** Transactional email system powered by Resend for user invitations and notifications, utilizing mobile-responsive HTML templates.
- **User Management:** Granular role-based permissions and email invitations with temporary passwords.
- **Contact Management:** CSV import functionality with validation.
- **File Uploads:** Multer-based file upload handling (10MB limit) for photos and documents.
- **Project Management:** Organization of surveys by project locations with client and template associations.

**Feature Specifications:**
- **Client Management:** CRUD for client organizations.
- **Project Management:** Project creation, tracking (address, map images, numbers), and association with clients and templates.
- **Contact Management:** CRUD for contacts with CSV import.
- **Survey Template Builder:** Accordion-based UI for managing hierarchical templates.
- **Survey Execution:** Guided survey completion with real-time validation.
- **Document Generation:** Generation of various document types (reports, emails, PDFs) from templates.
- **Calendar Scheduling:** Assignment of daily safety surveys.
- **Document Management:** Secure unique upload links for client submissions.
- **User Management:** User creation, permission toggles, and invitation workflow.
- **Dashboard:** Real-time statistics and analytics.

**System Design Choices:**
- **Database Schema:** Designed to support clients, projects, contacts, hierarchical survey templates (`survey_templates`, `template_subjects`, `template_subsections`, `template_texts`), surveys (`surveys`, `survey_subsection_responses`), document templates, documents, upload links, scheduled surveys, users, and visual report templates (`report_templates`, `report_template_blocks`, `report_assets`).
- **API Endpoints:** Comprehensive RESTful API for all core functionalities, including specialized endpoints for bulk operations (e.g., contact import), email sending, and report template management.
- **Project Structure:** Clear separation of concerns with `client/`, `server/`, and `shared/` directories.
- **Development Environment:** Vite for frontend development with HMR, Express for backend.

## Recent Changes (October 19, 2025)

### Visual Report Template Builder - Phase 1-3 Complete
**Feature:** Block-based visual PDF report template builder with variable substitution and server-side generation.

**Completed:**
1. **Database Schema** (Phase 1):
   - `report_templates`: Stores report template metadata (name, description, defaultLocale, allowedVariables)
   - `report_template_blocks`: Stores individual blocks with type, zone, order, and configuration
   - `report_assets`: Stores uploaded images and logos for use in templates
   - 7 block types: logo, companyInfo, reportHeader, siteImage, contacts, text, reportData
   - 3 zones: header, body, footer

2. **Backend API** (Phase 2):
   - Storage interface methods: getAllReportTemplates, getReportTemplateById, createReportTemplate, updateReportTemplate, deleteReportTemplate, getBlocksByTemplateId, createBlock, updateBlock, deleteBlock, getReportAssetsByTemplateId, createReportAsset
   - RESTful API routes: GET/POST /api/report-templates, GET/PATCH/DELETE /api/report-templates/:id, GET/POST /api/report-templates/:templateId/blocks, PATCH/DELETE /api/report-templates/:templateId/blocks/:blockId, GET/POST /api/report-templates/:templateId/assets

3. **Report Templates Management Page** (Phase 3 - Task 4):
   - List view showing all report templates with cards
   - Create/Edit dialog with form validation
   - Delete confirmation dialog
   - Multi-language support (EN, FR, NL)
   - "Open Builder" button on each template (navigates to builder - to be implemented)
   - Proper mutation handling with JSON response parsing
   - End-to-end tested and verified (create, edit, delete flows)

4. **Visual Template Builder Page** (Phase 3 - Task 5):
   - Three-panel layout: palette sidebar, canvas area, properties sidebar
   - Block palette with 7 clickable block types using lucide-react icons
   - Zone selector dialog for choosing where to add blocks
   - Quick-add buttons in zone headers for direct block addition
   - 4 zones (topHeader, rightHeader, body, footer) with ordered blocks
   - Block selection, deletion, and positioning display
   - Complete interaction model with proper mutations and cache invalidation
   - End-to-end tested and verified (click-to-add, zone selection, block management)

5. **Block Property Editors** (Phase 3 - Task 6):
   - Comprehensive editor forms for all 7 block types
   - Variable Picker component showing allowed variables as clickable badges (copy to clipboard)
   - All editors use Shadcn UI components (Checkbox, Select, Input, Textarea)
   - Block types: Logo, Text, ReportHeader, CompanyInfo, SiteImage, Contacts, ReportData
   - Settings persist in block.settings JSONB field
   - Content persists in block.content JSONB field
   - Update mutation with toast notifications
   - End-to-end tested and working

6. **Variable System Validation** (Phase 3 - Task 7):
   - **Client & Server Validation Utilities**: extractVariables(), validateVariables(), validateBlockContent()
   - **VariableValidationAlert Component**: Real-time feedback showing invalid variables with descriptive messages
   - **Frontend Validation**: Text, ReportHeader, and CompanyInfo editors validate in real-time
   - **Form Watch Integration**: Uses form.watch() to validate as user types
   - **Disabled Save Buttons**: Prevents saving when invalid variables detected
   - **Backend Enforcement**: PATCH /api/report-template-blocks/:id validates against template.allowedVariables
   - **400 Error Responses**: Backend returns detailed error messages listing invalid variables
   - **Regex Pattern**: /\{\{([^}]+)\}\}/g extracts variable names from {{variable}} syntax
   - End-to-end tested with valid, invalid, and mixed variable scenarios

7. **Image Upload Infrastructure** (Phase 3 - Task 11):
   - **Asset Storage**: Template-specific directory structure (`uploads/report-templates/{templateId}/`)
   - **Multer Configuration**: 10MB file size limit, image-only uploads (PNG, JPG, GIF, WEBP)
   - **Error Handling**: Explicit multer error handling returning 400-level responses with descriptive messages
   - **Asset Library Component**: Grid display of uploaded images with file size metadata
   - **Upload Dialog**: Drag-and-drop file upload with instant preview
   - **Logo Editor Integration**: Browse button opens asset library, selected image displays with alignment controls
   - **SiteImage Editor Integration**: Browse button opens asset library, selected image displays with caption/width controls
   - **Path Normalization**: Windows path compatibility with forward slash conversion
   - **Preview & PDF**: Uploaded images render in report preview and generated PDFs via `/uploads/*` static route
   - End-to-end tested: upload → select → display → save → preview flow verified

**Current Status & Planned Enhancements:**
- ✅ **Working**: All 7 block editors functional with save/load
- ✅ **Working**: Variable picker displays and copies variables
- ✅ **Working**: Shadcn components throughout
- ✅ **Working**: Variable validation enforced frontend + backend
- ✅ **Working**: Image upload infrastructure for Logo/SiteImage blocks

**In Progress:**
- None - Ready for next phase

**Pending:**
- Phase 4: Dynamic data integration and variable substitution
- Phase 5: Server-side PDF generation using Playwright/Puppeteer
- Phase 6: Integration with survey completion workflow

## External Dependencies
- **PostgreSQL (Neon):** Primary database for all application data.
- **Resend:** Email service for transactional emails (user invitations, survey notifications, custom emails).
- **Multer:** Middleware for handling `multipart/form-data`, primarily for file uploads.
- **Papaparse:** JavaScript library for parsing CSV files (used in contact import).