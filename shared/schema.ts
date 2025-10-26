import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, boolean, timestamp, numeric, jsonb, index, unique } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Clients table
export const clients = pgTable("clients", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  number: text("number"),
  address: text("address"),
  email: text("email"),
  phone: text("phone"),
  notes: text("notes"),
  templateId: varchar("template_id").references(() => surveyTemplates.id, { onDelete: "set null" }),
  defaultReportTemplateId: varchar("default_report_template_id").references(() => reportTemplates.id, { onDelete: "set null" }),
  defaultEmailTemplateId: varchar("default_email_template_id").references(() => documentTemplates.id, { onDelete: "set null" }),
  reportTypeId: varchar("report_type_id").references(() => reportTypes.id, { onDelete: "set null" }), // Default report type for projects under this client
  scoringConfig: jsonb("scoring_config"), // Scoring configuration for safety violation categories, weights, and thresholds
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  reportTypeIdIdx: index("clients_report_type_id_idx").on(table.reportTypeId),
}));

export const clientsRelations = relations(clients, ({ one, many }) => ({
  template: one(surveyTemplates, {
    fields: [clients.templateId],
    references: [surveyTemplates.id],
  }),
  defaultReportTemplate: one(reportTemplates, {
    fields: [clients.defaultReportTemplateId],
    references: [reportTemplates.id],
  }),
  defaultEmailTemplate: one(documentTemplates, {
    fields: [clients.defaultEmailTemplateId],
    references: [documentTemplates.id],
  }),
  reportType: one(reportTypes, {
    fields: [clients.reportTypeId],
    references: [reportTypes.id],
  }),
  contacts: many(contacts),
  surveys: many(surveys),
  documents: many(documents),
  uploadLinks: many(uploadLinks),
  scheduledSurveys: many(scheduledSurveys),
  projects: many(projects),
}));

// Contacts table
export const contacts = pgTable("contacts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clientId: varchar("client_id").references(() => clients.id, { onDelete: "cascade" }),
  projectId: varchar("project_id").references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  role: text("role"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  clientIdIdx: index("contacts_client_id_idx").on(table.clientId),
  projectIdIdx: index("contacts_project_id_idx").on(table.projectId),
}));

export const contactsRelations = relations(contacts, ({ one, many }) => ({
  client: one(clients, {
    fields: [contacts.clientId],
    references: [clients.id],
  }),
  project: one(projects, {
    fields: [contacts.projectId],
    references: [projects.id],
  }),
  surveyResponses: many(surveyResponses),
  surveyParties: many(surveyParties),
}));

// Projects table
export const projects = pgTable("projects", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  number: text("number"),
  description: text("description"),
  address: text("address"),
  latitude: text("latitude"),
  longitude: text("longitude"),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  clientId: varchar("client_id").references(() => clients.id, { onDelete: "cascade" }).notNull(),
  reportTypeId: varchar("report_type_id").references(() => reportTypes.id, { onDelete: "restrict" }),
  scheduleType: text("schedule_type").default("none"),
  scheduleCount: integer("schedule_count"),
  vgpEnabled: boolean("vgp_enabled").default(false),
  vgpDate: timestamp("vgp_date"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  clientIdIdx: index("projects_client_id_idx").on(table.clientId),
  reportTypeIdIdx: index("projects_report_type_id_idx").on(table.reportTypeId),
  startDateIdx: index("projects_start_date_idx").on(table.startDate),
  endDateIdx: index("projects_end_date_idx").on(table.endDate),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  client: one(clients, {
    fields: [projects.clientId],
    references: [clients.id],
  }),
  reportType: one(reportTypes, {
    fields: [projects.reportTypeId],
    references: [reportTypes.id],
  }),
  contacts: many(contacts),
  surveys: many(surveys),
  documents: many(documents),
  scheduledSurveys: many(scheduledSurveys),
}));

// Survey Templates table
export const surveyTemplates = pgTable("survey_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  reportTypeId: varchar("report_type_id").references(() => reportTypes.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  reportTypeIdIdx: index("survey_templates_report_type_id_idx").on(table.reportTypeId),
}));

export const surveyTemplatesRelations = relations(surveyTemplates, ({ one, many }) => ({
  reportType: one(reportTypes, {
    fields: [surveyTemplates.reportTypeId],
    references: [reportTypes.id],
  }),
  checks: many(templateChecks),
  subjects: many(templateSubjects),
  surveys: many(surveys),
  scheduledSurveys: many(scheduledSurveys),
  projects: many(projects),
}));

// Template Checks table
export const templateChecks = pgTable("template_checks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => surveyTemplates.id, { onDelete: "cascade" }).notNull(),
  question: text("question").notNull(),
  weight: numeric("weight").default("1").notNull(),
  order: integer("order").notNull(),
}, (table) => ({
  templateIdIdx: index("template_checks_template_id_idx").on(table.templateId),
}));

export const templateChecksRelations = relations(templateChecks, ({ one, many }) => ({
  template: one(surveyTemplates, {
    fields: [templateChecks.templateId],
    references: [surveyTemplates.id],
  }),
  responses: many(surveyResponses),
}));

// Template Subjects table (Hierarchical: Level 1)
export const templateSubjects = pgTable("template_subjects", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => surveyTemplates.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  order: integer("order").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  templateIdIdx: index("template_subjects_template_id_idx").on(table.templateId),
}));

export const templateSubjectsRelations = relations(templateSubjects, ({ one, many }) => ({
  template: one(surveyTemplates, {
    fields: [templateSubjects.templateId],
    references: [surveyTemplates.id],
  }),
  subsections: many(templateSubsections),
}));

// Template Subsections table (Hierarchical: Level 2)
export const templateSubsections = pgTable("template_subsections", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  subjectId: varchar("subject_id").references(() => templateSubjects.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  status: text("status").default("neutral"),
  statusIcon: text("status_icon").default("Circle"),
  weightPercentage: integer("weight_percentage").default(0).notNull(),
  order: integer("order").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  subjectIdIdx: index("template_subsections_subject_id_idx").on(table.subjectId),
}));

export const templateSubsectionsRelations = relations(templateSubsections, ({ one, many }) => ({
  subject: one(templateSubjects, {
    fields: [templateSubsections.subjectId],
    references: [templateSubjects.id],
  }),
  texts: many(templateTexts),
  responses: many(surveySubsectionResponses),
}));

// Template Texts table (Hierarchical: Level 3 - selectable texts)
export const templateTexts = pgTable("template_texts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  subsectionId: varchar("subsection_id").references(() => templateSubsections.id, { onDelete: "cascade" }).notNull(),
  text: text("text").notNull(),
  weight: numeric("weight").default("1").notNull(),
  order: integer("order").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  subsectionIdIdx: index("template_texts_subsection_id_idx").on(table.subsectionId),
}));

export const templateTextsRelations = relations(templateTexts, ({ one }) => ({
  subsection: one(templateSubsections, {
    fields: [templateTexts.subsectionId],
    references: [templateSubsections.id],
  }),
}));

// Survey Subsection Responses table (replaces survey_responses for hierarchical structure)
export const surveySubsectionResponses = pgTable("survey_subsection_responses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  surveyId: varchar("survey_id").references(() => surveys.id, { onDelete: "cascade" }).notNull(),
  subsectionId: varchar("subsection_id").references(() => templateSubsections.id, { onDelete: "restrict" }).notNull(),
  status: text("status").default("neutral"),
  selectedTextIds: text("selected_text_ids").array(),
  notes: text("notes"),
  photoUrls: text("photo_urls").array(),
  assignedContactId: varchar("assigned_contact_id").references(() => contacts.id, { onDelete: "set null" }),
  aiSuggestions: jsonb("ai_suggestions"), // Array of {text: string, selected: boolean} - AI-generated violation text
  customViolations: text("custom_violations").array(), // User-added custom violation text
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  surveyIdIdx: index("survey_subsection_responses_survey_id_idx").on(table.surveyId),
  subsectionIdIdx: index("survey_subsection_responses_subsection_id_idx").on(table.subsectionId),
}));

export const surveySubsectionResponsesRelations = relations(surveySubsectionResponses, ({ one }) => ({
  survey: one(surveys, {
    fields: [surveySubsectionResponses.surveyId],
    references: [surveys.id],
  }),
  subsection: one(templateSubsections, {
    fields: [surveySubsectionResponses.subsectionId],
    references: [templateSubsections.id],
  }),
  assignedContact: one(contacts, {
    fields: [surveySubsectionResponses.assignedContactId],
    references: [contacts.id],
  }),
}));

// Surveys table
export const surveys = pgTable("surveys", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => surveyTemplates.id, { onDelete: "restrict" }).notNull(),
  projectId: varchar("project_id").references(() => projects.id, { onDelete: "cascade" }).notNull(),
  clientId: varchar("client_id").references(() => clients.id, { onDelete: "cascade" }),
  reportTypeId: varchar("report_type_id").references(() => reportTypes.id, { onDelete: "restrict" }),
  conductedBy: text("conducted_by").notNull(),
  date: timestamp("date").defaultNow().notNull(),
  score: numeric("score"),
  status: text("status").default("draft").notNull(),
  notes: text("notes"),
  aiLanguage: text("ai_language").default("nl").notNull(), // 'nl' (Dutch) or 'fr' (French) for AI suggestions
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  clientIdIdx: index("surveys_client_id_idx").on(table.clientId),
  projectIdIdx: index("surveys_project_id_idx").on(table.projectId),
  templateIdIdx: index("surveys_template_id_idx").on(table.templateId),
  reportTypeIdIdx: index("surveys_report_type_id_idx").on(table.reportTypeId),
  dateIdx: index("surveys_date_idx").on(table.date),
  statusIdx: index("surveys_status_idx").on(table.status),
}));

export const surveysRelations = relations(surveys, ({ one, many }) => ({
  template: one(surveyTemplates, {
    fields: [surveys.templateId],
    references: [surveyTemplates.id],
  }),
  client: one(clients, {
    fields: [surveys.clientId],
    references: [clients.id],
  }),
  project: one(projects, {
    fields: [surveys.projectId],
    references: [projects.id],
  }),
  reportType: one(reportTypes, {
    fields: [surveys.reportTypeId],
    references: [reportTypes.id],
  }),
  responses: many(surveyResponses),
  subsectionResponses: many(surveySubsectionResponses),
  parties: many(surveyParties),
}));

// Surveys V2 table - For simplified mobile surveys without templates
export const surveysV2 = pgTable("surveys_v2", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").references(() => projects.id, { onDelete: "cascade" }).notNull(),
  clientId: varchar("client_id").references(() => clients.id, { onDelete: "cascade" }),
  reportTypeId: varchar("report_type_id").references(() => reportTypes.id, { onDelete: "restrict" }),
  reportNumber: integer("report_number"), // Sequential report number per project for naming: clientNumber_projectNumber_reportNumber_clientName
  conductedBy: text("conducted_by").notNull(),
  date: timestamp("date").defaultNow().notNull(),
  aiLanguage: text("ai_language").default("nl").notNull(), // 'nl', 'fr', or 'both'
  
  // Overview section
  globalPhotoUrl: text("global_photo_url"),
  contractorPhotoUrl: text("contractor_photo_url"),
  aiIntroText: jsonb("ai_intro_text"), // { nl: string, fr: string }
  noActivity: boolean("no_activity").default(false), // True if no activity on site
  
  // Site photos
  sitePhotoUrls: text("site_photo_urls").array(),
  
  // Findings (violations + custom observations)
  findings: jsonb("findings"), // Array of {photoIndex, type, category, description, isPositive, language}
  
  // Selected contacts for this survey/report
  selectedContactIds: text("selected_contact_ids").array(),
  
  // Summary
  notes: text("notes"),
  status: text("status").default("completed").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  projectIdIdx: index("surveys_v2_project_id_idx").on(table.projectId),
  clientIdIdx: index("surveys_v2_client_id_idx").on(table.clientId),
  reportTypeIdIdx: index("surveys_v2_report_type_id_idx").on(table.reportTypeId),
  dateIdx: index("surveys_v2_date_idx").on(table.date),
  reportNumberIdx: index("surveys_v2_report_number_idx").on(table.projectId, table.reportNumber),
  uniqueProjectReportNumber: unique("surveys_v2_project_report_number_unique").on(table.projectId, table.reportNumber),
}));

export const surveysV2Relations = relations(surveysV2, ({ one, many }) => ({
  client: one(clients, {
    fields: [surveysV2.clientId],
    references: [clients.id],
  }),
  project: one(projects, {
    fields: [surveysV2.projectId],
    references: [projects.id],
  }),
  reportType: one(reportTypes, {
    fields: [surveysV2.reportTypeId],
    references: [reportTypes.id],
  }),
  reportItems: many(reportItems),
}));

// Survey Responses table
export const surveyResponses = pgTable("survey_responses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  surveyId: varchar("survey_id").references(() => surveys.id, { onDelete: "cascade" }).notNull(),
  checkId: varchar("check_id").references(() => templateChecks.id, { onDelete: "restrict" }).notNull(),
  response: text("response").notNull(),
  notes: text("notes"),
  photoUrls: text("photo_urls").array(),
  assignedContactId: varchar("assigned_contact_id").references(() => contacts.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  surveyIdIdx: index("survey_responses_survey_id_idx").on(table.surveyId),
  checkIdIdx: index("survey_responses_check_id_idx").on(table.checkId),
}));

export const surveyResponsesRelations = relations(surveyResponses, ({ one }) => ({
  survey: one(surveys, {
    fields: [surveyResponses.surveyId],
    references: [surveys.id],
  }),
  check: one(templateChecks, {
    fields: [surveyResponses.checkId],
    references: [templateChecks.id],
  }),
  assignedContact: one(contacts, {
    fields: [surveyResponses.assignedContactId],
    references: [contacts.id],
  }),
}));

// Survey Parties table
export const surveyParties = pgTable("survey_parties", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  surveyId: varchar("survey_id").references(() => surveys.id, { onDelete: "cascade" }).notNull(),
  contactId: varchar("contact_id").references(() => contacts.id, { onDelete: "cascade" }).notNull(),
  wasPresent: boolean("was_present").default(false).notNull(),
}, (table) => ({
  surveyIdIdx: index("survey_parties_survey_id_idx").on(table.surveyId),
  contactIdIdx: index("survey_parties_contact_id_idx").on(table.contactId),
}));

export const surveyPartiesRelations = relations(surveyParties, ({ one }) => ({
  survey: one(surveys, {
    fields: [surveyParties.surveyId],
    references: [surveys.id],
  }),
  contact: one(contacts, {
    fields: [surveyParties.contactId],
    references: [contacts.id],
  }),
}));

// AI Feedback table (for training and improving AI predictions)
export const aiFeedback = pgTable("ai_feedback", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  surveyId: varchar("survey_id").references(() => surveys.id, { onDelete: "cascade" }),
  subsectionId: varchar("subsection_id").references(() => templateSubsections.id, { onDelete: "cascade" }), // Nullable for V2 mobile surveys
  templateId: varchar("template_id").references(() => surveyTemplates.id, { onDelete: "cascade" }), // Nullable for V2 mobile surveys
  photoUrl: text("photo_url").notNull(),
  aiPrediction: jsonb("ai_prediction").notNull(), // Array of AI-detected violations
  userCorrection: text("user_correction").array(), // Array of text IDs user selected
  feedbackType: text("feedback_type").notNull(), // 'correction' | 'confirmation' | 'rejection'
  userId: varchar("user_id").references(() => users.id, { onDelete: "set null" }),
  notes: text("notes"), // Optional notes about why the correction was made
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  surveyIdIdx: index("ai_feedback_survey_id_idx").on(table.surveyId),
  subsectionIdIdx: index("ai_feedback_subsection_id_idx").on(table.subsectionId),
  templateIdIdx: index("ai_feedback_template_id_idx").on(table.templateId),
  userIdIdx: index("ai_feedback_user_id_idx").on(table.userId),
}));

export const aiFeedbackRelations = relations(aiFeedback, ({ one }) => ({
  survey: one(surveys, {
    fields: [aiFeedback.surveyId],
    references: [surveys.id],
  }),
  subsection: one(templateSubsections, {
    fields: [aiFeedback.subsectionId],
    references: [templateSubsections.id],
  }),
  template: one(surveyTemplates, {
    fields: [aiFeedback.templateId],
    references: [surveyTemplates.id],
  }),
  user: one(users, {
    fields: [aiFeedback.userId],
    references: [users.id],
  }),
}));

// AI Training table (manually added examples to teach the AI)
export const aiTraining = pgTable("ai_training", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  reportTypeId: varchar("report_type_id").references(() => reportTypes.id, { onDelete: "cascade" }).notNull(), // Link to specific report type
  photoUrl: text("photo_url").notNull(),
  title: text("title").notNull(), // Short title like "Proper PPE Usage" or "Missing Safety Railings"
  description: text("description").notNull(), // Detailed description of what's good or bad
  category: text("category").notNull(), // PPE, Fall Hazard, Electrical, etc.
  isGoodPractice: boolean("is_good_practice").notNull(), // true for good, false for violations
  severity: text("severity"), // low, medium, high, critical (for violations)
  tags: text("tags").array(), // Additional tags for better matching
  language: text("language").default("nl").notNull(), // nl or fr
  createdBy: varchar("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  createdByIdx: index("ai_training_created_by_idx").on(table.createdBy),
  reportTypeIdIdx: index("ai_training_report_type_id_idx").on(table.reportTypeId),
}));

export const aiTrainingRelations = relations(aiTraining, ({ one }) => ({
  creator: one(users, {
    fields: [aiTraining.createdBy],
    references: [users.id],
  }),
  reportType: one(reportTypes, {
    fields: [aiTraining.reportTypeId],
    references: [reportTypes.id],
  }),
}));

// Document Templates table (for emails, PDFs, client-facing documents)
export const documentTemplates = pgTable("document_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  type: text("type").default("email").notNull(), // email, pdf, report, etc.
  subject: text("subject"), // For email templates
  content: text("content").notNull(), // Template content with placeholders
  placeholders: jsonb("placeholders"), // {field: description} for dynamic fields
  settings: jsonb("settings"), // Template-specific settings (logo URL, address, etc.)
  isRequestable: boolean("is_requestable").default(false).notNull(), // Can be requested from clients
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Documents table
export const documents = pgTable("documents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clientId: varchar("client_id").references(() => clients.id, { onDelete: "cascade" }).notNull(),
  projectId: varchar("project_id").references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  url: text("url").notNull(),
  status: text("status").default("received").notNull(), // received, ok, nok
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
}, (table) => ({
  clientIdIdx: index("documents_client_id_idx").on(table.clientId),
  projectIdIdx: index("documents_project_id_idx").on(table.projectId),
}));

export const documentsRelations = relations(documents, ({ one }) => ({
  client: one(clients, {
    fields: [documents.clientId],
    references: [clients.id],
  }),
  project: one(projects, {
    fields: [documents.projectId],
    references: [projects.id],
  }),
}));

// Upload Links table
export const uploadLinks = pgTable("upload_links", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clientId: varchar("client_id").references(() => clients.id, { onDelete: "cascade" }).notNull(),
  token: varchar("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  clientIdIdx: index("upload_links_client_id_idx").on(table.clientId),
  expiresAtIdx: index("upload_links_expires_at_idx").on(table.expiresAt),
}));

export const uploadLinksRelations = relations(uploadLinks, ({ one }) => ({
  client: one(clients, {
    fields: [uploadLinks.clientId],
    references: [clients.id],
  }),
}));

// Scheduled Surveys table
export const scheduledSurveys = pgTable("scheduled_surveys", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => surveyTemplates.id, { onDelete: "cascade" }).notNull(),
  clientId: varchar("client_id").references(() => clients.id, { onDelete: "cascade" }).notNull(),
  projectId: varchar("project_id").references(() => projects.id, { onDelete: "cascade" }),
  scheduledDate: timestamp("scheduled_date").notNull(),
  assignedUserId: text("assigned_user_id"),
  status: text("status").default("pending").notNull(),
  surveyStatus: text("survey_status"),
  completedAt: timestamp("completed_at"),
  completedBy: text("completed_by"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  clientIdIdx: index("scheduled_surveys_client_id_idx").on(table.clientId),
  projectIdIdx: index("scheduled_surveys_project_id_idx").on(table.projectId),
  templateIdIdx: index("scheduled_surveys_template_id_idx").on(table.templateId),
  scheduledDateIdx: index("scheduled_surveys_scheduled_date_idx").on(table.scheduledDate),
  assignedUserIdIdx: index("scheduled_surveys_assigned_user_id_idx").on(table.assignedUserId),
  statusIdx: index("scheduled_surveys_status_idx").on(table.status),
}));

export const scheduledSurveysRelations = relations(scheduledSurveys, ({ one }) => ({
  template: one(surveyTemplates, {
    fields: [scheduledSurveys.templateId],
    references: [surveyTemplates.id],
  }),
  client: one(clients, {
    fields: [scheduledSurveys.clientId],
    references: [clients.id],
  }),
  project: one(projects, {
    fields: [scheduledSurveys.projectId],
    references: [projects.id],
  }),
}));

// Users table
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  address: text("address"),
  passwordHash: text("password_hash"),
  passwordResetToken: text("password_reset_token"),
  passwordResetExpires: timestamp("password_reset_expires"),
  lastLoginAt: timestamp("last_login_at"),
  invitationStatus: text("invitation_status").default("pending").notNull(),
  invitedAt: timestamp("invited_at").defaultNow().notNull(),
  canManageClients: boolean("can_manage_clients").default(false).notNull(),
  canManageContacts: boolean("can_manage_contacts").default(false).notNull(),
  canManageTemplates: boolean("can_manage_templates").default(false).notNull(),
  canConductSurveys: boolean("can_conduct_surveys").default(true).notNull(),
  canManageDocuments: boolean("can_manage_documents").default(false).notNull(),
  canManageUsers: boolean("can_manage_users").default(false).notNull(),
  canViewReports: boolean("can_view_reports").default(true).notNull(),
  canScheduleSurveys: boolean("can_schedule_surveys").default(false).notNull(),
});

// Report Templates (Visual PDF report builder)
export const reportTemplates = pgTable("report_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  reportTypeId: varchar("report_type_id").references(() => reportTypes.id, { onDelete: "restrict" }),
  defaultLocale: text("default_locale").default("en").notNull(),
  thumbnailUrl: text("thumbnail_url"),
  allowedVariables: jsonb("allowed_variables"), // Array of allowed variable keys
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  reportTypeIdIdx: index("report_templates_report_type_id_idx").on(table.reportTypeId),
}));

export const reportTemplatesRelations = relations(reportTemplates, ({ one, many }) => ({
  reportType: one(reportTypes, {
    fields: [reportTemplates.reportTypeId],
    references: [reportTypes.id],
  }),
  blocks: many(reportTemplateBlocks),
  assets: many(reportAssets),
  zones: many(reportTemplateZones),
}));

// Report Template Zones (Custom sections in report templates)
export const reportTemplateZones = pgTable("report_template_zones", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => reportTemplates.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(), // Display name (e.g., "Header", "Executive Summary", "Findings")
  zoneKey: text("zone_key").notNull(), // Unique key for this template (e.g., "header", "executiveSummary")
  orderIndex: integer("order_index").notNull(), // Display order
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  templateIdIdx: index("report_template_zones_template_id_idx").on(table.templateId),
}));

export const reportTemplateZonesRelations = relations(reportTemplateZones, ({ one, many }) => ({
  template: one(reportTemplates, {
    fields: [reportTemplateZones.templateId],
    references: [reportTemplates.id],
  }),
  blocks: many(reportTemplateBlocks),
}));

// Report Template Blocks (Individual building blocks in a report template)
export const reportTemplateBlocks = pgTable("report_template_blocks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => reportTemplates.id, { onDelete: "cascade" }).notNull(),
  type: text("type").notNull(), // logo, companyInfo, reportHeader, siteImage, contacts, text, reportData
  orderIndex: integer("order_index").notNull(),
  layoutZone: text("layout_zone").notNull(), // References reportTemplateZones.zoneKey
  alignment: text("alignment").default("left").notNull(), // left, center, right (for horizontal positioning)
  settings: jsonb("settings"), // Block-specific settings (e.g., image size, text formatting)
  content: jsonb("content"), // Block content (text, variable bindings, etc.)
  isLocked: boolean("is_locked").default(false).notNull(), // Prevent deletion/reordering
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  templateIdIdx: index("report_template_blocks_template_id_idx").on(table.templateId),
}));

export const reportTemplateBlocksRelations = relations(reportTemplateBlocks, ({ one }) => ({
  template: one(reportTemplates, {
    fields: [reportTemplateBlocks.templateId],
    references: [reportTemplates.id],
  }),
  zone: one(reportTemplateZones, {
    fields: [reportTemplateBlocks.layoutZone],
    references: [reportTemplateZones.zoneKey],
  }),
}));

// Report Assets (Uploaded images and resources for report templates)
export const reportAssets = pgTable("report_assets", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => reportTemplates.id, { onDelete: "cascade" }).notNull(),
  type: text("type").notNull(), // image, logo
  url: text("url").notNull(),
  filename: text("filename").notNull(),
  metadata: jsonb("metadata"), // Width, height, file size, etc.
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  templateIdIdx: index("report_assets_template_id_idx").on(table.templateId),
}));

export const reportAssetsRelations = relations(reportAssets, ({ one }) => ({
  template: one(reportTemplates, {
    fields: [reportAssets.templateId],
    references: [reportTemplates.id],
  }),
}));

// Report Types table (defines different types of reports: safety-survey, photo-report, site-description)
export const reportTypes = pgTable("report_types", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  slug: text("slug").notNull().unique(), // e.g., "safety-survey", "photo-report", "site-description"
  displayName: text("display_name").notNull(), // User-friendly name
  description: text("description"), // Optional description
  usesScoring: boolean("uses_scoring").default(false).notNull(), // Does this type use weighted scoring?
  requiresContacts: boolean("requires_contacts").default(false).notNull(), // Are contacts required?
  hasPhotoGallery: boolean("has_photo_gallery").default(false).notNull(), // Special photo gallery block in PDF?
  requiresAIAnalysis: boolean("requires_ai_analysis").default(false).notNull(), // AI hazard detection active?
  allowsScheduling: boolean("allows_scheduling").default(false).notNull(), // Can this type be scheduled?
  requiresProject: boolean("requires_project").default(true).notNull(), // Must be associated with a project?
  defaultReportDataTemplateId: varchar("default_report_data_template_id").references(() => reportDataTemplates.id, { onDelete: "set null" }), // Default Report Data Template for this report type
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const reportTypesRelations = relations(reportTypes, ({ one, many }) => ({
  defaultReportDataTemplate: one(reportDataTemplates, {
    fields: [reportTypes.defaultReportDataTemplateId],
    references: [reportDataTemplates.id],
  }),
  surveyTemplates: many(surveyTemplates),
  projects: many(projects),
  surveys: many(surveys),
  reportTemplates: many(reportTemplates),
  reportDataTemplates: many(reportDataTemplates),
  presetLists: many(presetLists),
}));

// Preset Lists table (predefined section/room/group names for quick adding in reports)
export const presetLists = pgTable("preset_lists", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(), // e.g., "Residential Rooms", "Office Zones", "Construction Areas"
  description: text("description"), // Optional description
  items: text("items").array().notNull(), // Array of preset names, e.g., ["Badkamer", "Keuken", "Living"]
  reportTypeId: varchar("report_type_id").references(() => reportTypes.id, { onDelete: "cascade" }), // Optional: limit to specific report type
  isGlobal: boolean("is_global").default(true).notNull(), // If true, available for all report types (when reportTypeId is null)
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  reportTypeIdIdx: index("preset_lists_report_type_id_idx").on(table.reportTypeId),
}));

export const presetListsRelations = relations(presetLists, ({ one }) => ({
  reportType: one(reportTypes, {
    fields: [presetLists.reportTypeId],
    references: [reportTypes.id],
  }),
}));

// Report Items table (groupings of photos with metadata for domain-specific reports)
export const reportItems = pgTable("report_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  surveyV2Id: varchar("survey_v2_id").references(() => surveysV2.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull(), // e.g., "Asbest Type A - Gang"
  type: text("type"), // Domain-specific: asbestos type, equipment type, etc.
  riskScore: text("risk_score"), // Domain-specific: High/Medium/Low, or numeric score
  location: text("location"), // Specific location description
  aiFindings: jsonb("ai_findings"), // AI-detected findings for this item
  metadata: jsonb("metadata"), // Flexible field for domain-specific data
  order: integer("order").notNull().default(0), // Display order
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  surveyV2IdIdx: index("report_items_survey_v2_id_idx").on(table.surveyV2Id),
  orderIdx: index("report_items_order_idx").on(table.order),
}));

export const reportItemsRelations = relations(reportItems, ({ one, many }) => ({
  survey: one(surveysV2, {
    fields: [reportItems.surveyV2Id],
    references: [surveysV2.id],
  }),
  photos: many(reportPhotos),
}));

// Report Photos table (individual photos within report items)
export const reportPhotos = pgTable("report_photos", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  reportItemId: varchar("report_item_id").references(() => reportItems.id, { onDelete: "cascade" }).notNull(),
  url: text("url").notNull(), // Photo URL/path
  aiAnalysis: jsonb("ai_analysis"), // AI analysis results for this specific photo
  caption: text("caption"), // User-editable caption
  order: integer("order").notNull().default(0), // Display order within the item
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  reportItemIdIdx: index("report_photos_report_item_id_idx").on(table.reportItemId),
  orderIdx: index("report_photos_order_idx").on(table.order),
}));

export const reportPhotosRelations = relations(reportPhotos, ({ one }) => ({
  item: one(reportItems, {
    fields: [reportPhotos.reportItemId],
    references: [reportItems.id],
  }),
}));

// Report Data Templates (Modular templates for formatting survey findings/violations within reportData blocks)
export const reportDataTemplates = pgTable("report_data_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  reportTypeId: varchar("report_type_id").references(() => reportTypes.id, { onDelete: "restrict" }),
  isDefault: boolean("is_default").default(false).notNull(), // Is this the default template for this report type?
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  reportTypeIdIdx: index("report_data_templates_report_type_id_idx").on(table.reportTypeId),
}));

export const reportDataTemplatesRelations = relations(reportDataTemplates, ({ one, many }) => ({
  reportType: one(reportTypes, {
    fields: [reportDataTemplates.reportTypeId],
    references: [reportTypes.id],
  }),
  blocks: many(reportDataTemplateBlocks),
}));

// Report Data Template Blocks (Individual formatting blocks within a Report Data Template)
export const reportDataTemplateBlocks = pgTable("report_data_template_blocks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => reportDataTemplates.id, { onDelete: "cascade" }).notNull(),
  type: text("type").notNull(), // titleStyle, textBoxStyle, photoLayout, statisticalSummary, conditionalSection, signatureBlock, spacer, categoryLayout, findingsDisplay
  label: text("label"), // User-friendly label for the block
  settings: jsonb("settings").notNull(), // Block-specific configuration (colors, fonts, layout, conditions, etc.)
  orderIndex: integer("order_index").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  templateIdIdx: index("report_data_template_blocks_template_id_idx").on(table.templateId),
  orderIndexIdx: index("report_data_template_blocks_order_index_idx").on(table.orderIndex),
}));

export const reportDataTemplateBlocksRelations = relations(reportDataTemplateBlocks, ({ one }) => ({
  template: one(reportDataTemplates, {
    fields: [reportDataTemplateBlocks.templateId],
    references: [reportDataTemplates.id],
  }),
}));

// Scoring Configuration Zod Schemas (defined before insert schemas to avoid circular dependency)
export const scoringSubjectSchema = z.object({
  id: z.string().min(1),
  name: z.object({
    nl: z.string().min(1),
    fr: z.string().min(1),
  }),
  weight: z.number().min(0).max(100),
  priority: z.number().int().min(1),
});

export const scoringConfigSchema = z.object({
  subjects: z.array(scoringSubjectSchema).min(1),
  scoreMethod: z.literal("deductive"),
  startScore: z.number().min(0).max(100).default(100),
  passThreshold: z.number().min(0).max(100).optional(),
});

// Scoring Configuration Types
export type ScoringSubject = z.infer<typeof scoringSubjectSchema>;
export type ScoringConfig = z.infer<typeof scoringConfigSchema>;

// Insert schemas
export const insertClientSchema = createInsertSchema(clients).omit({ id: true, createdAt: true }).extend({
  scoringConfig: scoringConfigSchema.nullable().optional(),
});
export const insertContactSchema = createInsertSchema(contacts).omit({ id: true, createdAt: true });
export const insertSurveyTemplateSchema = createInsertSchema(surveyTemplates).omit({ id: true, createdAt: true });
export const insertTemplateCheckSchema = createInsertSchema(templateChecks).omit({ id: true });
export const insertSurveySchema = createInsertSchema(surveys).omit({ id: true, createdAt: true, score: true });
export const insertSurveyResponseSchema = createInsertSchema(surveyResponses).omit({ id: true, createdAt: true });
export const insertSurveyPartySchema = createInsertSchema(surveyParties).omit({ id: true });
export const insertTemplateSubjectSchema = createInsertSchema(templateSubjects).omit({ id: true, createdAt: true });
export const insertTemplateSubsectionSchema = createInsertSchema(templateSubsections).omit({ id: true, createdAt: true });
export const insertTemplateTextSchema = createInsertSchema(templateTexts).omit({ id: true, createdAt: true });
export const insertSurveySubsectionResponseSchema = createInsertSchema(surveySubsectionResponses).omit({ id: true, createdAt: true, surveyId: true });
export const insertDocumentTemplateSchema = createInsertSchema(documentTemplates).omit({ id: true, createdAt: true });
export const insertDocumentSchema = createInsertSchema(documents).omit({ id: true, uploadedAt: true });
export const insertUploadLinkSchema = createInsertSchema(uploadLinks).omit({ id: true, createdAt: true });
export const insertScheduledSurveySchema = createInsertSchema(scheduledSurveys).omit({ id: true, createdAt: true }).extend({
  scheduledDate: z.coerce.date(),
  completedAt: z.coerce.date().optional().nullable(),
});
export const insertUserSchema = createInsertSchema(users).omit({ id: true, invitedAt: true, passwordHash: true });
export const insertProjectSchema = createInsertSchema(projects).omit({ id: true, createdAt: true }).extend({
  startDate: z.coerce.date().optional().nullable(),
  endDate: z.coerce.date().optional().nullable(),
  vgpDate: z.coerce.date().optional().nullable(),
});
export const insertReportTemplateSchema = createInsertSchema(reportTemplates).omit({ id: true, createdAt: true, updatedAt: true });
export const insertReportTemplateZoneSchema = createInsertSchema(reportTemplateZones).omit({ id: true, createdAt: true });
export const insertReportTemplateBlockSchema = createInsertSchema(reportTemplateBlocks).omit({ id: true, createdAt: true });
export const insertReportAssetSchema = createInsertSchema(reportAssets).omit({ id: true, createdAt: true });
export const insertAiFeedbackSchema = createInsertSchema(aiFeedback).omit({ id: true, createdAt: true });
export const insertAiTrainingSchema = createInsertSchema(aiTraining).omit({ id: true, createdAt: true });
export const insertSurveyV2Schema = createInsertSchema(surveysV2).omit({ id: true, createdAt: true });
export const insertReportTypeSchema = createInsertSchema(reportTypes).omit({ id: true, createdAt: true });
export const insertPresetListSchema = createInsertSchema(presetLists).omit({ id: true, createdAt: true });
export const insertReportItemSchema = createInsertSchema(reportItems).omit({ id: true, createdAt: true });
export const insertReportPhotoSchema = createInsertSchema(reportPhotos).omit({ id: true, createdAt: true });
export const insertReportDataTemplateSchema = createInsertSchema(reportDataTemplates).omit({ id: true, createdAt: true, updatedAt: true });
export const insertReportDataTemplateBlockSchema = createInsertSchema(reportDataTemplateBlocks).omit({ id: true, createdAt: true });

// Types
export type Client = typeof clients.$inferSelect;
export type InsertClient = z.infer<typeof insertClientSchema>;
export type Contact = typeof contacts.$inferSelect;
export type InsertContact = z.infer<typeof insertContactSchema>;
export type SurveyTemplate = typeof surveyTemplates.$inferSelect;
export type InsertSurveyTemplate = z.infer<typeof insertSurveyTemplateSchema>;
export type TemplateCheck = typeof templateChecks.$inferSelect;
export type InsertTemplateCheck = z.infer<typeof insertTemplateCheckSchema>;
export type Survey = typeof surveys.$inferSelect;
export type InsertSurvey = z.infer<typeof insertSurveySchema>;
export type SurveyResponse = typeof surveyResponses.$inferSelect;
export type InsertSurveyResponse = z.infer<typeof insertSurveyResponseSchema>;
export type SurveyParty = typeof surveyParties.$inferSelect;
export type InsertSurveyParty = z.infer<typeof insertSurveyPartySchema>;
export type TemplateSubject = typeof templateSubjects.$inferSelect;
export type InsertTemplateSubject = z.infer<typeof insertTemplateSubjectSchema>;
export type TemplateSubsection = typeof templateSubsections.$inferSelect;
export type InsertTemplateSubsection = z.infer<typeof insertTemplateSubsectionSchema>;
export type TemplateText = typeof templateTexts.$inferSelect;
export type InsertTemplateText = z.infer<typeof insertTemplateTextSchema>;
export type SurveySubsectionResponse = typeof surveySubsectionResponses.$inferSelect;
export type InsertSurveySubsectionResponse = z.infer<typeof insertSurveySubsectionResponseSchema>;
export type DocumentTemplate = typeof documentTemplates.$inferSelect;
export type InsertDocumentTemplate = z.infer<typeof insertDocumentTemplateSchema>;
export type Document = typeof documents.$inferSelect;
export type InsertDocument = z.infer<typeof insertDocumentSchema>;
export type UploadLink = typeof uploadLinks.$inferSelect;
export type InsertUploadLink = z.infer<typeof insertUploadLinkSchema>;
export type ScheduledSurvey = typeof scheduledSurveys.$inferSelect;
export type InsertScheduledSurvey = z.infer<typeof insertScheduledSurveySchema>;
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Project = typeof projects.$inferSelect;
export type InsertProject = z.infer<typeof insertProjectSchema>;
export type ReportTemplate = typeof reportTemplates.$inferSelect;
export type InsertReportTemplate = z.infer<typeof insertReportTemplateSchema>;
export type ReportTemplateZone = typeof reportTemplateZones.$inferSelect;
export type InsertReportTemplateZone = z.infer<typeof insertReportTemplateZoneSchema>;
export type ReportTemplateBlock = typeof reportTemplateBlocks.$inferSelect;
export type InsertReportTemplateBlock = z.infer<typeof insertReportTemplateBlockSchema>;
export type ReportAsset = typeof reportAssets.$inferSelect;
export type InsertReportAsset = z.infer<typeof insertReportAssetSchema>;
export type AiFeedback = typeof aiFeedback.$inferSelect;
export type InsertAiFeedback = z.infer<typeof insertAiFeedbackSchema>;
export type AiTraining = typeof aiTraining.$inferSelect;
export type InsertAiTraining = z.infer<typeof insertAiTrainingSchema>;
export type SurveyV2 = typeof surveysV2.$inferSelect;
export type InsertSurveyV2 = z.infer<typeof insertSurveyV2Schema>;
export type ReportType = typeof reportTypes.$inferSelect;
export type InsertReportType = z.infer<typeof insertReportTypeSchema>;
export type PresetList = typeof presetLists.$inferSelect;
export type InsertPresetList = z.infer<typeof insertPresetListSchema>;
export type ReportItem = typeof reportItems.$inferSelect;
export type InsertReportItem = z.infer<typeof insertReportItemSchema>;
export type ReportPhoto = typeof reportPhotos.$inferSelect;
export type InsertReportPhoto = z.infer<typeof insertReportPhotoSchema>;
export type ReportDataTemplate = typeof reportDataTemplates.$inferSelect;
export type InsertReportDataTemplate = z.infer<typeof insertReportDataTemplateSchema>;
export type ReportDataTemplateBlock = typeof reportDataTemplateBlocks.$inferSelect;
export type InsertReportDataTemplateBlock = z.infer<typeof insertReportDataTemplateBlockSchema>;
