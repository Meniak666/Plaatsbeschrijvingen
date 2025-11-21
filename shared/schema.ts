import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, boolean, timestamp, numeric, jsonb, index } from "drizzle-orm/pg-core";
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
  scoringConfig: jsonb("scoring_config"), // Scoring configuration for safety violation categories, weights, and thresholds
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const clientsRelations = relations(clients, ({ one, many }) => ({
  defaultReportTemplate: one(reportTemplates, {
    fields: [clients.defaultReportTemplateId],
    references: [reportTemplates.id],
  }),
  contacts: many(contacts),
  documents: many(documents),
  uploadLinks: many(uploadLinks),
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

export const contactsRelations = relations(contacts, ({ one }) => ({
  client: one(clients, {
    fields: [contacts.clientId],
    references: [clients.id],
  }),
  project: one(projects, {
    fields: [contacts.projectId],
    references: [projects.id],
  }),
}));

// AI Domains table (for configuring AI inspection profiles)
export const aiDomains = pgTable("ai_domains", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  systemPrompt: text("system_prompt").notNull(),
  categories: jsonb("categories").notNull(), // Array of category strings
  analysisGuidelines: text("analysis_guidelines"),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const aiDomainsRelations = relations(aiDomains, ({ many }) => ({
  projects: many(projects),
  feedback: many(aiFeedback),
}));

// Projects table
export const projects = pgTable("projects", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  assignedExpertId: varchar("assigned_expert_id").references(() => users.id, { onDelete: "set null" }),
  customFieldTemplateId: varchar("custom_field_template_id").references(() => customFieldTemplates.id, { onDelete: "set null" }),
  customFields: jsonb("custom_fields"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  assignedExpertIdIdx: index("projects_assigned_expert_id_idx").on(table.assignedExpertId),
  customFieldTemplateIdIdx: index("projects_custom_field_template_id_idx").on(table.customFieldTemplateId),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  assignedExpert: one(users, {
    fields: [projects.assignedExpertId],
    references: [users.id],
  }),
  customFieldTemplate: one(customFieldTemplates, {
    fields: [projects.customFieldTemplateId],
    references: [customFieldTemplates.id],
  }),
  contacts: many(contacts),
  documents: many(documents),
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

// Users table
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  address: text("address"),
  signatureUrl: text("signature_url"),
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
  defaultLocale: text("default_locale").default("en").notNull(),
  thumbnailUrl: text("thumbnail_url"),
  allowedVariables: jsonb("allowed_variables"), // Array of allowed variable keys
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const reportTemplatesRelations = relations(reportTemplates, ({ many }) => ({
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
  type: text("type").notNull(), // logo, companyInfo, reportHeader, titleBlock, siteImage, contacts, text, reportData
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
export const insertContactSchema = createInsertSchema(contacts).omit({ id: true, createdAt: true }).extend({
  name: z.string().min(1, "Name is required"),
});
export const insertSurveyTemplateSchema = createInsertSchema(surveyTemplates).omit({ id: true, createdAt: true });
export const insertTemplateCheckSchema = createInsertSchema(templateChecks).omit({ id: true });
export const insertSurveySchema = createInsertSchema(surveys).omit({ id: true, createdAt: true, score: true });
export const insertSurveyResponseSchema = createInsertSchema(surveyResponses).omit({ id: true, createdAt: true });
export const insertSurveyPartySchema = createInsertSchema(surveyParties).omit({ id: true });
export const insertTemplateSubjectSchema = createInsertSchema(templateSubjects).omit({ id: true, createdAt: true });
export const insertTemplateSubsectionSchema = createInsertSchema(templateSubsections).omit({ id: true, createdAt: true });
export const insertTemplateTextSchema = createInsertSchema(templateTexts).omit({ id: true, createdAt: true });
export const insertSurveySubsectionResponseSchema = createInsertSchema(surveySubsectionResponses).omit({ id: true, createdAt: true });
export const insertDocumentTemplateSchema = createInsertSchema(documentTemplates).omit({ id: true, createdAt: true });
export const insertDocumentSchema = createInsertSchema(documents).omit({ id: true, uploadedAt: true });
export const insertUploadLinkSchema = createInsertSchema(uploadLinks).omit({ id: true, createdAt: true });
export const insertScheduledSurveySchema = createInsertSchema(scheduledSurveys).omit({ id: true, createdAt: true }).extend({
  scheduledDate: z.coerce.date(),
  completedAt: z.coerce.date().optional().nullable(),
});
export const insertUserSchema = createInsertSchema(users).omit({ id: true, invitedAt: true, passwordHash: true });
export const insertProjectSchema = createInsertSchema(projects).omit({ id: true, createdAt: true });
export const insertReportTemplateSchema = createInsertSchema(reportTemplates).omit({ id: true, createdAt: true, updatedAt: true });
export const insertReportTemplateZoneSchema = createInsertSchema(reportTemplateZones).omit({ id: true, createdAt: true });
export const insertReportTemplateBlockSchema = createInsertSchema(reportTemplateBlocks).omit({ id: true, createdAt: true }).extend({
  type: z.enum(["logo", "companyInfo", "reportHeader", "titleBlock", "siteImage", "contacts", "text", "reportData"]),
});
export const insertReportAssetSchema = createInsertSchema(reportAssets).omit({ id: true, createdAt: true });
export const insertSurveyV2Schema = createInsertSchema(surveysV2).omit({ id: true, createdAt: true });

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
export type SurveyV2 = typeof surveysV2.$inferSelect;
export type InsertSurveyV2 = z.infer<typeof insertSurveyV2Schema>;

// ==========================================
// SIMPLIFIED LOCATION SURVEY SYSTEM
// ==========================================

// Location Templates - Simple reusable lists of location titles
export const locationTemplates = pgTable("location_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const locationTemplatesRelations = relations(locationTemplates, ({ many }) => ({
  items: many(locationTemplateItems),
  surveys: many(locationSurveys),
}));

// Location Template Items - Individual location titles within a template
export const locationTemplateItems = pgTable("location_template_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => locationTemplates.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull(), // Location/place title (e.g., "Main Entrance", "Parking Lot")
  order: integer("order").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  templateIdIdx: index("location_template_items_template_id_idx").on(table.templateId),
}));

export const locationTemplateItemsRelations = relations(locationTemplateItems, ({ one }) => ({
  template: one(locationTemplates, {
    fields: [locationTemplateItems.templateId],
    references: [locationTemplates.id],
  }),
}));

// Location Surveys - Main survey table
export const locationSurveys = pgTable("location_surveys", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").references(() => projects.id, { onDelete: "cascade" }),
  clientId: varchar("client_id").references(() => clients.id, { onDelete: "cascade" }),
  templateId: varchar("template_id").references(() => locationTemplates.id, { onDelete: "restrict" }),
  name: text("name").notNull(), // Survey name (e.g., "Site Visit - January 2024")
  conductedBy: text("conducted_by").notNull(), // Auto-filled from authenticated user
  date: timestamp("date").defaultNow().notNull(),
  notes: text("notes"), // General survey notes
  globalPhotoUrl: text("global_photo_url"), // Optional global site image that maps to Site Image block in PDFs
  status: text("status").default("draft").notNull(), // draft, in_progress, completed
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  projectIdIdx: index("location_surveys_project_id_idx").on(table.projectId),
  clientIdIdx: index("location_surveys_client_id_idx").on(table.clientId),
  templateIdIdx: index("location_surveys_template_id_idx").on(table.templateId),
  dateIdx: index("location_surveys_date_idx").on(table.date),
}));

export const locationSurveysRelations = relations(locationSurveys, ({ one, many }) => ({
  project: one(projects, {
    fields: [locationSurveys.projectId],
    references: [projects.id],
  }),
  client: one(clients, {
    fields: [locationSurveys.clientId],
    references: [clients.id],
  }),
  template: one(locationTemplates, {
    fields: [locationSurveys.templateId],
    references: [locationTemplates.id],
  }),
  items: many(locationSurveyItems),
}));

// Location Survey Items - Each location/section within a survey
export const locationSurveyItems = pgTable("location_survey_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  surveyId: varchar("survey_id").references(() => locationSurveys.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull(), // Location title (e.g., "Main Entrance", "Floor 2 Hallway")
  description: text("description"), // Text description for this location
  order: integer("order").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  surveyIdIdx: index("location_survey_items_survey_id_idx").on(table.surveyId),
}));

export const locationSurveyItemsRelations = relations(locationSurveyItems, ({ one, many }) => ({
  survey: one(locationSurveys, {
    fields: [locationSurveyItems.surveyId],
    references: [locationSurveys.id],
  }),
  photos: many(locationSurveyPhotos),
}));

// Location Survey Photos - Photos associated with each location
export const locationSurveyPhotos = pgTable("location_survey_photos", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  surveyItemId: varchar("survey_item_id").references(() => locationSurveyItems.id, { onDelete: "cascade" }).notNull(),
  url: text("url").notNull(),
  filename: text("filename").notNull(),
  caption: text("caption"), // Optional caption for the photo
  order: integer("order").notNull(),
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
}, (table) => ({
  surveyItemIdIdx: index("location_survey_photos_survey_item_id_idx").on(table.surveyItemId),
}));

export const locationSurveyPhotosRelations = relations(locationSurveyPhotos, ({ one }) => ({
  surveyItem: one(locationSurveyItems, {
    fields: [locationSurveyPhotos.surveyItemId],
    references: [locationSurveyItems.id],
  }),
}));

// AI Feedback table (for tracking AI prediction accuracy and user corrections)
export const aiFeedback = pgTable("ai_feedback", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  surveyId: varchar("survey_id"),
  subsectionId: varchar("subsection_id"),
  templateId: varchar("template_id"),
  photoUrl: text("photo_url").notNull(),
  aiPrediction: jsonb("ai_prediction").notNull(), // Original AI prediction data
  userCorrection: text("user_correction").array(), // User's corrected categories/findings
  feedbackType: text("feedback_type").notNull(), // 'confirmed', 'corrected', 'rejected'
  userId: varchar("user_id").references(() => users.id, { onDelete: "set null" }),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const aiFeedbackRelations = relations(aiFeedback, ({ one }) => ({
  user: one(users, {
    fields: [aiFeedback.userId],
    references: [users.id],
  }),
}));

// Custom Field Templates - Reusable field name templates for projects
export const customFieldTemplates = pgTable("custom_field_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  fieldNames: jsonb("field_names").notNull(), // Array of field name strings
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  userIdIdx: index("custom_field_templates_user_id_idx").on(table.userId),
}));

export const customFieldTemplatesRelations = relations(customFieldTemplates, ({ one }) => ({
  user: one(users, {
    fields: [customFieldTemplates.userId],
    references: [users.id],
  }),
}));

// Insert schemas for location surveys
export const insertLocationTemplateSchema = createInsertSchema(locationTemplates).omit({ id: true, createdAt: true });
export const insertLocationTemplateItemSchema = createInsertSchema(locationTemplateItems).omit({ id: true, createdAt: true });
export const insertLocationSurveySchema = createInsertSchema(locationSurveys).omit({ id: true, createdAt: true });
export const insertLocationSurveyItemSchema = createInsertSchema(locationSurveyItems).omit({ id: true, createdAt: true });
export const insertLocationSurveyPhotoSchema = createInsertSchema(locationSurveyPhotos).omit({ id: true, uploadedAt: true });

// Types for location surveys
export type LocationTemplate = typeof locationTemplates.$inferSelect;
export type InsertLocationTemplate = z.infer<typeof insertLocationTemplateSchema>;
export type LocationTemplateItem = typeof locationTemplateItems.$inferSelect;
export type InsertLocationTemplateItem = z.infer<typeof insertLocationTemplateItemSchema>;
export type LocationSurvey = typeof locationSurveys.$inferSelect;
export type InsertLocationSurvey = z.infer<typeof insertLocationSurveySchema>;
export type LocationSurveyItem = typeof locationSurveyItems.$inferSelect;
export type InsertLocationSurveyItem = z.infer<typeof insertLocationSurveyItemSchema>;
export type LocationSurveyPhoto = typeof locationSurveyPhotos.$inferSelect;
export type InsertLocationSurveyPhoto = z.infer<typeof insertLocationSurveyPhotoSchema>;

// Insert schemas and types for custom field templates
export const insertCustomFieldTemplateSchema = createInsertSchema(customFieldTemplates).omit({ id: true, createdAt: true });
export type CustomFieldTemplate = typeof customFieldTemplates.$inferSelect;
export type InsertCustomFieldTemplate = z.infer<typeof insertCustomFieldTemplateSchema>;
