import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, boolean, timestamp, numeric, jsonb } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Clients table
export const clients = pgTable("clients", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  address: text("address"),
  email: text("email"),
  phone: text("phone"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const clientsRelations = relations(clients, ({ many }) => ({
  contacts: many(contacts),
  surveys: many(surveys),
  documents: many(documents),
  uploadLinks: many(uploadLinks),
  scheduledSurveys: many(scheduledSurveys),
}));

// Contacts table
export const contacts = pgTable("contacts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clientId: varchar("client_id").references(() => clients.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  role: text("role"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const contactsRelations = relations(contacts, ({ one, many }) => ({
  client: one(clients, {
    fields: [contacts.clientId],
    references: [clients.id],
  }),
  surveyResponses: many(surveyResponses),
  surveyParties: many(surveyParties),
}));

// Survey Templates table
export const surveyTemplates = pgTable("survey_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const surveyTemplatesRelations = relations(surveyTemplates, ({ many }) => ({
  checks: many(templateChecks),
  surveys: many(surveys),
  scheduledSurveys: many(scheduledSurveys),
}));

// Template Checks table
export const templateChecks = pgTable("template_checks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => surveyTemplates.id, { onDelete: "cascade" }).notNull(),
  question: text("question").notNull(),
  weight: numeric("weight").default("1").notNull(),
  order: integer("order").notNull(),
});

export const templateChecksRelations = relations(templateChecks, ({ one, many }) => ({
  template: one(surveyTemplates, {
    fields: [templateChecks.templateId],
    references: [surveyTemplates.id],
  }),
  responses: many(surveyResponses),
}));

// Surveys table
export const surveys = pgTable("surveys", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => surveyTemplates.id, { onDelete: "restrict" }).notNull(),
  clientId: varchar("client_id").references(() => clients.id, { onDelete: "cascade" }).notNull(),
  conductedBy: text("conducted_by").notNull(),
  date: timestamp("date").defaultNow().notNull(),
  score: numeric("score"),
  status: text("status").default("draft").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const surveysRelations = relations(surveys, ({ one, many }) => ({
  template: one(surveyTemplates, {
    fields: [surveys.templateId],
    references: [surveyTemplates.id],
  }),
  client: one(clients, {
    fields: [surveys.clientId],
    references: [clients.id],
  }),
  responses: many(surveyResponses),
  parties: many(surveyParties),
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
});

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
});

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

// Email Templates table
export const emailTemplates = pgTable("email_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  templateVars: text("template_vars").array(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Documents table
export const documents = pgTable("documents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clientId: varchar("client_id").references(() => clients.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
});

export const documentsRelations = relations(documents, ({ one }) => ({
  client: one(clients, {
    fields: [documents.clientId],
    references: [clients.id],
  }),
}));

// Upload Links table
export const uploadLinks = pgTable("upload_links", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clientId: varchar("client_id").references(() => clients.id, { onDelete: "cascade" }).notNull(),
  token: varchar("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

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
  scheduledDate: timestamp("scheduled_date").notNull(),
  assignedUserId: text("assigned_user_id"),
  status: text("status").default("pending").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const scheduledSurveysRelations = relations(scheduledSurveys, ({ one }) => ({
  template: one(surveyTemplates, {
    fields: [scheduledSurveys.templateId],
    references: [surveyTemplates.id],
  }),
  client: one(clients, {
    fields: [scheduledSurveys.clientId],
    references: [clients.id],
  }),
}));

// Users table
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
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

// Insert schemas
export const insertClientSchema = createInsertSchema(clients).omit({ id: true, createdAt: true });
export const insertContactSchema = createInsertSchema(contacts).omit({ id: true, createdAt: true });
export const insertSurveyTemplateSchema = createInsertSchema(surveyTemplates).omit({ id: true, createdAt: true });
export const insertTemplateCheckSchema = createInsertSchema(templateChecks).omit({ id: true });
export const insertSurveySchema = createInsertSchema(surveys).omit({ id: true, createdAt: true, score: true });
export const insertSurveyResponseSchema = createInsertSchema(surveyResponses).omit({ id: true, createdAt: true });
export const insertSurveyPartySchema = createInsertSchema(surveyParties).omit({ id: true });
export const insertEmailTemplateSchema = createInsertSchema(emailTemplates).omit({ id: true, createdAt: true });
export const insertDocumentSchema = createInsertSchema(documents).omit({ id: true, uploadedAt: true });
export const insertUploadLinkSchema = createInsertSchema(uploadLinks).omit({ id: true, createdAt: true });
export const insertScheduledSurveySchema = createInsertSchema(scheduledSurveys).omit({ id: true, createdAt: true });
export const insertUserSchema = createInsertSchema(users).omit({ id: true, invitedAt: true });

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
export type EmailTemplate = typeof emailTemplates.$inferSelect;
export type InsertEmailTemplate = z.infer<typeof insertEmailTemplateSchema>;
export type Document = typeof documents.$inferSelect;
export type InsertDocument = z.infer<typeof insertDocumentSchema>;
export type UploadLink = typeof uploadLinks.$inferSelect;
export type InsertUploadLink = z.infer<typeof insertUploadLinkSchema>;
export type ScheduledSurvey = typeof scheduledSurveys.$inferSelect;
export type InsertScheduledSurvey = z.infer<typeof insertScheduledSurveySchema>;
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
