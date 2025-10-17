// Reference: javascript_database blueprint - adapted for comprehensive storage interface
import { db } from "./db";
import { eq, desc } from "drizzle-orm";
import {
  clients,
  contacts,
  surveyTemplates,
  templateChecks,
  surveys,
  surveyResponses,
  surveyParties,
  emailTemplates,
  documents,
  uploadLinks,
  scheduledSurveys,
  users,
  type Client,
  type InsertClient,
  type Contact,
  type InsertContact,
  type SurveyTemplate,
  type InsertSurveyTemplate,
  type TemplateCheck,
  type InsertTemplateCheck,
  type Survey,
  type InsertSurvey,
  type SurveyResponse,
  type InsertSurveyResponse,
  type SurveyParty,
  type InsertSurveyParty,
  type EmailTemplate,
  type InsertEmailTemplate,
  type Document,
  type InsertDocument,
  type UploadLink,
  type InsertUploadLink,
  type ScheduledSurvey,
  type InsertScheduledSurvey,
  type User,
  type InsertUser,
} from "@shared/schema";

export interface IStorage {
  // Clients
  getClients(): Promise<Client[]>;
  getClient(id: string): Promise<Client | undefined>;
  createClient(client: InsertClient): Promise<Client>;
  updateClient(id: string, client: InsertClient): Promise<Client | undefined>;
  deleteClient(id: string): Promise<void>;

  // Contacts
  getContacts(): Promise<Contact[]>;
  getContact(id: string): Promise<Contact | undefined>;
  getContactsByClient(clientId: string): Promise<Contact[]>;
  createContact(contact: InsertContact): Promise<Contact>;
  updateContact(id: string, contact: InsertContact): Promise<Contact | undefined>;
  deleteContact(id: string): Promise<void>;
  importContacts(contacts: InsertContact[]): Promise<{ imported: number; failed: number; errors: string[] }>;

  // Survey Templates
  getTemplates(): Promise<SurveyTemplate[]>;
  getTemplate(id: string): Promise<SurveyTemplate | undefined>;
  createTemplate(template: InsertSurveyTemplate): Promise<SurveyTemplate>;
  updateTemplate(id: string, template: InsertSurveyTemplate): Promise<SurveyTemplate | undefined>;
  deleteTemplate(id: string): Promise<void>;

  // Template Checks
  getTemplateChecks(templateId: string): Promise<TemplateCheck[]>;
  saveTemplateChecks(templateId: string, checks: InsertTemplateCheck[]): Promise<TemplateCheck[]>;

  // Surveys
  getSurveys(): Promise<Survey[]>;
  getSurvey(id: string): Promise<Survey | undefined>;
  createSurvey(survey: InsertSurvey): Promise<Survey>;
  updateSurvey(id: string, survey: Partial<InsertSurvey>): Promise<Survey | undefined>;
  deleteSurvey(id: string): Promise<void>;

  // Survey Responses
  getSurveyResponses(surveyId: string): Promise<SurveyResponse[]>;
  createSurveyResponse(response: InsertSurveyResponse): Promise<SurveyResponse>;

  // Survey Parties
  getSurveyParties(surveyId: string): Promise<SurveyParty[]>;
  saveSurveyParties(surveyId: string, parties: InsertSurveyParty[]): Promise<SurveyParty[]>;

  // Email Templates
  getEmailTemplates(): Promise<EmailTemplate[]>;
  getEmailTemplate(id: string): Promise<EmailTemplate | undefined>;
  createEmailTemplate(template: InsertEmailTemplate): Promise<EmailTemplate>;
  updateEmailTemplate(id: string, template: InsertEmailTemplate): Promise<EmailTemplate | undefined>;
  deleteEmailTemplate(id: string): Promise<void>;

  // Documents
  getDocuments(): Promise<Document[]>;
  getDocumentsByClient(clientId: string): Promise<Document[]>;
  createDocument(document: InsertDocument): Promise<Document>;

  // Upload Links
  getUploadLinks(): Promise<UploadLink[]>;
  getUploadLinkByToken(token: string): Promise<UploadLink | undefined>;
  createUploadLink(link: InsertUploadLink): Promise<UploadLink>;

  // Scheduled Surveys
  getScheduledSurveys(): Promise<ScheduledSurvey[]>;
  createScheduledSurvey(survey: InsertScheduledSurvey): Promise<ScheduledSurvey>;
  updateScheduledSurvey(id: string, survey: Partial<InsertScheduledSurvey>): Promise<ScheduledSurvey | undefined>;

  // Users
  getUsers(): Promise<User[]>;
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string, user: Partial<InsertUser>): Promise<User | undefined>;
  deleteUser(id: string): Promise<void>;

  // Statistics
  getStats(): Promise<{
    totalClients: number;
    totalTemplates: number;
    totalSurveys: number;
    scheduledSurveys: number;
    averageScore: number;
  }>;
}

export class DatabaseStorage implements IStorage {
  // Clients
  async getClients(): Promise<Client[]> {
    return await db.select().from(clients).orderBy(desc(clients.createdAt));
  }

  async getClient(id: string): Promise<Client | undefined> {
    const [client] = await db.select().from(clients).where(eq(clients.id, id));
    return client || undefined;
  }

  async createClient(insertClient: InsertClient): Promise<Client> {
    const [client] = await db.insert(clients).values(insertClient).returning();
    return client;
  }

  async updateClient(id: string, insertClient: InsertClient): Promise<Client | undefined> {
    const [client] = await db.update(clients).set(insertClient).where(eq(clients.id, id)).returning();
    return client || undefined;
  }

  async deleteClient(id: string): Promise<void> {
    await db.delete(clients).where(eq(clients.id, id));
  }

  // Contacts
  async getContacts(): Promise<Contact[]> {
    return await db.select().from(contacts).orderBy(desc(contacts.createdAt));
  }

  async getContact(id: string): Promise<Contact | undefined> {
    const [contact] = await db.select().from(contacts).where(eq(contacts.id, id));
    return contact || undefined;
  }

  async getContactsByClient(clientId: string): Promise<Contact[]> {
    return await db.select().from(contacts).where(eq(contacts.clientId, clientId));
  }

  async createContact(insertContact: InsertContact): Promise<Contact> {
    const [contact] = await db.insert(contacts).values(insertContact).returning();
    return contact;
  }

  async updateContact(id: string, insertContact: InsertContact): Promise<Contact | undefined> {
    const [contact] = await db.update(contacts).set(insertContact).where(eq(contacts.id, id)).returning();
    return contact || undefined;
  }

  async deleteContact(id: string): Promise<void> {
    await db.delete(contacts).where(eq(contacts.id, id));
  }

  async importContacts(insertContacts: InsertContact[]): Promise<{ imported: number; failed: number; errors: string[] }> {
    if (insertContacts.length === 0) {
      return { imported: 0, failed: 0, errors: [] };
    }

    try {
      // Use transaction for atomic import
      await db.transaction(async (tx) => {
        // Get existing emails to check for duplicates
        const existingContacts = await tx.select({ email: contacts.email }).from(contacts);
        const existingEmails = new Set(
          existingContacts.map((c) => c.email?.toLowerCase()).filter(Boolean)
        );

        // Check for duplicates in the batch
        const emailsInBatch = new Set<string>();
        for (let i = 0; i < insertContacts.length; i++) {
          const contact = insertContacts[i];
          const email = contact.email?.toLowerCase();

          if (email) {
            if (existingEmails.has(email)) {
              throw new Error(`Duplicate email: ${contact.email} already exists in database`);
            }
            if (emailsInBatch.has(email)) {
              throw new Error(`Duplicate email: ${contact.email} appears multiple times in import`);
            }
            emailsInBatch.add(email);
          }
        }

        // Insert all contacts in transaction
        await tx.insert(contacts).values(insertContacts);
      });

      return { imported: insertContacts.length, failed: 0, errors: [] };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return { 
        imported: 0, 
        failed: insertContacts.length, 
        errors: [errorMessage] 
      };
    }
  }

  // Survey Templates
  async getTemplates(): Promise<SurveyTemplate[]> {
    return await db.select().from(surveyTemplates).orderBy(desc(surveyTemplates.createdAt));
  }

  async getTemplate(id: string): Promise<SurveyTemplate | undefined> {
    const [template] = await db.select().from(surveyTemplates).where(eq(surveyTemplates.id, id));
    return template || undefined;
  }

  async createTemplate(insertTemplate: InsertSurveyTemplate): Promise<SurveyTemplate> {
    const [template] = await db.insert(surveyTemplates).values(insertTemplate).returning();
    return template;
  }

  async updateTemplate(id: string, insertTemplate: InsertSurveyTemplate): Promise<SurveyTemplate | undefined> {
    const [template] = await db.update(surveyTemplates).set(insertTemplate).where(eq(surveyTemplates.id, id)).returning();
    return template || undefined;
  }

  async deleteTemplate(id: string): Promise<void> {
    await db.delete(surveyTemplates).where(eq(surveyTemplates.id, id));
  }

  // Template Checks
  async getTemplateChecks(templateId: string): Promise<TemplateCheck[]> {
    return await db.select().from(templateChecks).where(eq(templateChecks.templateId, templateId));
  }

  async saveTemplateChecks(templateId: string, checks: InsertTemplateCheck[]): Promise<TemplateCheck[]> {
    await db.delete(templateChecks).where(eq(templateChecks.templateId, templateId));
    if (checks.length === 0) return [];
    return await db.insert(templateChecks).values(checks).returning();
  }

  // Surveys
  async getSurveys(): Promise<Survey[]> {
    return await db.select().from(surveys).orderBy(desc(surveys.date));
  }

  async getSurvey(id: string): Promise<Survey | undefined> {
    const [survey] = await db.select().from(surveys).where(eq(surveys.id, id));
    return survey || undefined;
  }

  async createSurvey(insertSurvey: InsertSurvey): Promise<Survey> {
    const [survey] = await db.insert(surveys).values(insertSurvey).returning();
    return survey;
  }

  async updateSurvey(id: string, updateData: Partial<InsertSurvey>): Promise<Survey | undefined> {
    const [survey] = await db.update(surveys).set(updateData).where(eq(surveys.id, id)).returning();
    return survey || undefined;
  }

  async deleteSurvey(id: string): Promise<void> {
    await db.delete(surveys).where(eq(surveys.id, id));
  }

  // Survey Responses
  async getSurveyResponses(surveyId: string): Promise<SurveyResponse[]> {
    return await db.select().from(surveyResponses).where(eq(surveyResponses.surveyId, surveyId));
  }

  async createSurveyResponse(insertResponse: InsertSurveyResponse): Promise<SurveyResponse> {
    const [response] = await db.insert(surveyResponses).values(insertResponse).returning();
    return response;
  }

  // Survey Parties
  async getSurveyParties(surveyId: string): Promise<SurveyParty[]> {
    return await db.select().from(surveyParties).where(eq(surveyParties.surveyId, surveyId));
  }

  async saveSurveyParties(surveyId: string, parties: InsertSurveyParty[]): Promise<SurveyParty[]> {
    await db.delete(surveyParties).where(eq(surveyParties.surveyId, surveyId));
    if (parties.length === 0) return [];
    return await db.insert(surveyParties).values(parties).returning();
  }

  // Email Templates
  async getEmailTemplates(): Promise<EmailTemplate[]> {
    return await db.select().from(emailTemplates).orderBy(desc(emailTemplates.createdAt));
  }

  async getEmailTemplate(id: string): Promise<EmailTemplate | undefined> {
    const [template] = await db.select().from(emailTemplates).where(eq(emailTemplates.id, id));
    return template || undefined;
  }

  async createEmailTemplate(insertTemplate: InsertEmailTemplate): Promise<EmailTemplate> {
    const [template] = await db.insert(emailTemplates).values(insertTemplate).returning();
    return template;
  }

  async updateEmailTemplate(id: string, insertTemplate: InsertEmailTemplate): Promise<EmailTemplate | undefined> {
    const [template] = await db.update(emailTemplates).set(insertTemplate).where(eq(emailTemplates.id, id)).returning();
    return template || undefined;
  }

  async deleteEmailTemplate(id: string): Promise<void> {
    await db.delete(emailTemplates).where(eq(emailTemplates.id, id));
  }

  // Documents
  async getDocuments(): Promise<Document[]> {
    return await db.select().from(documents).orderBy(desc(documents.uploadedAt));
  }

  async getDocumentsByClient(clientId: string): Promise<Document[]> {
    return await db.select().from(documents).where(eq(documents.clientId, clientId));
  }

  async createDocument(insertDocument: InsertDocument): Promise<Document> {
    const [document] = await db.insert(documents).values(insertDocument).returning();
    return document;
  }

  // Upload Links
  async getUploadLinks(): Promise<UploadLink[]> {
    return await db.select().from(uploadLinks).orderBy(desc(uploadLinks.createdAt));
  }

  async getUploadLinkByToken(token: string): Promise<UploadLink | undefined> {
    const [link] = await db.select().from(uploadLinks).where(eq(uploadLinks.token, token));
    return link || undefined;
  }

  async createUploadLink(insertLink: InsertUploadLink): Promise<UploadLink> {
    const [link] = await db.insert(uploadLinks).values(insertLink).returning();
    return link;
  }

  // Scheduled Surveys
  async getScheduledSurveys(): Promise<ScheduledSurvey[]> {
    return await db.select().from(scheduledSurveys).orderBy(desc(scheduledSurveys.scheduledDate));
  }

  async createScheduledSurvey(insertSurvey: InsertScheduledSurvey): Promise<ScheduledSurvey> {
    const [survey] = await db.insert(scheduledSurveys).values(insertSurvey).returning();
    return survey;
  }

  async updateScheduledSurvey(id: string, updateData: Partial<InsertScheduledSurvey>): Promise<ScheduledSurvey | undefined> {
    const [survey] = await db.update(scheduledSurveys).set(updateData).where(eq(scheduledSurveys.id, id)).returning();
    return survey || undefined;
  }

  // Users
  async getUsers(): Promise<User[]> {
    return await db.select().from(users).orderBy(desc(users.invitedAt));
  }

  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async updateUser(id: string, updateData: Partial<InsertUser>): Promise<User | undefined> {
    const [user] = await db.update(users).set(updateData).where(eq(users.id, id)).returning();
    return user || undefined;
  }

  async deleteUser(id: string): Promise<void> {
    await db.delete(users).where(eq(users.id, id));
  }

  // Statistics
  async getStats(): Promise<{
    totalClients: number;
    totalTemplates: number;
    totalSurveys: number;
    scheduledSurveys: number;
    averageScore: number;
  }> {
    const [clientCount] = await db.select().from(clients);
    const [templateCount] = await db.select().from(surveyTemplates);
    const allSurveys = await db.select().from(surveys);
    const scheduled = await db.select().from(scheduledSurveys).where(eq(scheduledSurveys.status, "pending"));

    const completedSurveys = allSurveys.filter(s => s.status === "completed" && s.score !== null);
    const avgScore = completedSurveys.length > 0
      ? completedSurveys.reduce((sum, s) => sum + Number(s.score), 0) / completedSurveys.length
      : 0;

    return {
      totalClients: await db.select().from(clients).then(r => r.length),
      totalTemplates: await db.select().from(surveyTemplates).then(r => r.length),
      totalSurveys: allSurveys.filter(s => s.status === "completed").length,
      scheduledSurveys: scheduled.length,
      averageScore: avgScore,
    };
  }
}

export const storage = new DatabaseStorage();
