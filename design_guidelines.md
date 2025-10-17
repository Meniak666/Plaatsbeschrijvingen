# Design Guidelines: Client Safety Survey Management System

## Design Approach

**Selected Approach:** Design System - Linear/Productivity Tool Pattern
**Justification:** This is a utility-focused, information-dense business application requiring efficiency, clarity, and professional aesthetics. Drawing inspiration from Linear, Asana, and modern SaaS productivity tools.

**Core Design Principles:**
- Clarity over decoration - every element serves a purpose
- Scan-ability for quick information retrieval
- Purposeful use of space - information density without clutter
- Professional, trustworthy appearance for safety compliance context

## Color Palette

**Light Mode:**
- Background: 0 0% 100% (pure white)
- Surface: 240 5% 96% (subtle gray cards/panels)
- Border: 240 6% 90% (soft dividers)
- Text Primary: 240 10% 10% (near black)
- Text Secondary: 240 4% 46% (medium gray)
- Primary Brand: 221 83% 53% (professional blue)
- Success: 142 71% 45% (safety green)
- Warning: 38 92% 50% (amber alerts)
- Danger: 0 84% 60% (critical red)

**Dark Mode:**
- Background: 240 10% 3.9% (deep dark)
- Surface: 240 6% 10% (elevated panels)
- Border: 240 4% 16% (subtle dividers)
- Text Primary: 0 0% 98% (near white)
- Text Secondary: 240 5% 65% (medium gray)
- Primary Brand: 217 91% 60% (lighter blue)
- Success: 142 76% 36% (muted green)
- Warning: 38 92% 50% (amber)
- Danger: 0 72% 51% (softer red)

## Typography

**Font Families:**
- Primary: 'Inter' (Google Fonts) - UI text, forms, data tables
- Monospace: 'JetBrains Mono' (Google Fonts) - codes, scores, technical data

**Type Scale:**
- Heading XL: text-4xl font-semibold (Dashboard headers)
- Heading L: text-2xl font-semibold (Section titles)
- Heading M: text-xl font-semibold (Card headers)
- Body L: text-base font-normal (Primary content)
- Body M: text-sm font-normal (Secondary content, labels)
- Body S: text-xs font-medium (Metadata, captions)

## Layout System

**Spacing Primitives:** Use Tailwind units of 2, 4, 6, 8, 12, 16 for consistent rhythm
- Micro spacing (gaps, padding): 2, 4
- Component spacing: 6, 8
- Section spacing: 12, 16
- Page margins: 8, 12

**Grid Structure:**
- Main container: max-w-7xl mx-auto px-6
- Two-column layouts: 60/40 split for form/preview patterns
- Three-column dashboard: equal columns on desktop, stack on mobile
- Sidebar navigation: 256px fixed width, collapsible to 64px icon-only

## Component Library

### Navigation
- **Top Bar:** Fixed header with logo, global search, notifications, user profile
- **Sidebar:** Collapsible navigation with icons, labels, section dividers, active state highlighting
- **Breadcrumbs:** Show current location hierarchy in complex workflows

### Data Display
- **Tables:** Striped rows, sticky headers, sortable columns, inline actions, row selection
- **Cards:** Subtle shadow, rounded-lg borders, hover lift effect, clear visual hierarchy
- **Survey Forms:** Progressive disclosure, section grouping, weighted indicators, photo upload zones
- **Score Displays:** Large numerical display with color-coded backgrounds, trend indicators, historical comparison

### Forms & Inputs
- **Text Inputs:** Consistent height (h-10), focus ring with primary color, label above input
- **Checkboxes:** Large touch targets, custom styled with brand colors, weighted value indicators
- **Dropdowns:** Searchable select components, multi-select with chips, recent selections
- **File Upload:** Drag-drop zones with preview thumbnails, progress indicators, file type validation
- **Rich Text Editor:** For survey notes and email templates, toolbar with essential formatting

### Calendar & Scheduling
- **Calendar View:** Month/week/day views, drag-drop scheduling, color-coded survey types
- **Route Map:** Embedded map view showing optimized daily routes, client pins with survey status
- **Time Blocks:** Visual representation of scheduled surveys with party information

### Email System
- **Template Selector:** Visual preview cards of email templates, edit/duplicate actions
- **Recipient Manager:** Multi-select contacts, role-based distribution, preview before send
- **Composition:** Split view with template editor and live preview

### Document Management
- **Upload Links:** Unique shareable URLs with QR codes, expiration settings, upload history
- **Document Generator:** Template library, field mapping interface, preview before generation
- **File Browser:** Grid/list views, filtering by type/date, batch operations

### Survey Management
- **Template Builder:** Drag-drop question ordering, weight configuration sliders, conditional logic
- **Active Survey:** Step-by-step progress, photo attachment per question, contact assignment dropdown
- **Results Dashboard:** Score overview, completion metrics, filtering by client/date/user

## Interactions & States

- **Hover States:** Subtle background color change (5% opacity shift), smooth 150ms transition
- **Active States:** Slight scale reduction (scale-95), immediate feedback
- **Loading States:** Skeleton screens for data tables, spinner for actions, progress bars for uploads
- **Empty States:** Illustrations with clear CTAs, helpful getting-started guidance
- **Success Feedback:** Toast notifications (top-right), inline success messages with checkmarks
- **Error Handling:** Inline validation messages, clear error states with corrective guidance

## Responsive Behavior

- **Desktop (1280px+):** Full sidebar, multi-column layouts, expanded tables
- **Tablet (768-1279px):** Collapsible sidebar, 2-column max, scrollable tables
- **Mobile (<768px):** Bottom navigation, single column, card-based layouts, simplified tables with expandable rows

## Accessibility

- Maintain WCAG AA contrast ratios (4.5:1 for text)
- Keyboard navigation throughout with visible focus indicators
- ARIA labels for all interactive elements
- Screen reader friendly table structures
- Touch targets minimum 44x44px on mobile

## Images

**Strategic Image Use:**
- **Client Logos:** Small circular avatars in lists and cards
- **Survey Photos:** Thumbnail previews in survey results, expandable lightbox
- **User Avatars:** Profile pictures in headers, comments, assignments
- **Empty State Illustrations:** Custom or from illustration libraries (unDraw, Storyset)
- **Document Previews:** PDF/image thumbnails in file browsers

**No Hero Images:** This is a utility application - every screen should immediately present functionality and data rather than promotional imagery.