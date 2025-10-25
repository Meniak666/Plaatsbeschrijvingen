// Reference: javascript_database blueprint - adapted for comprehensive storage interface
import { db } from "./db";
import { eq, desc, inArray, and, sql } from "drizzle-orm";
import { ReportTypeRegistry } from "./report-type-registry";
import {
  clients,
  contacts,
  projects,
  surveyTemplates,
  templateChecks,
  templateSubjects,
  templateSubsections,
  templateTexts,
  surveys,
  surveysV2,
  surveyResponses,
  surveySubsectionResponses,
  surveyParties,
  documentTemplates,
  documents,
  uploadLinks,
  scheduledSurveys,
  users,
  reportTemplates,
  reportTemplateZones,
  reportTemplateBlocks,
  reportAssets,
  reportTypes,
  reportItems,
  reportPhotos,
  reportDataTemplates,
  reportDataTemplateBlocks,
  presetLists,
  type Client,
  type InsertClient,
  type Contact,
  type InsertContact,
  type Project,
  type InsertProject,
  type SurveyTemplate,
  type InsertSurveyTemplate,
  type TemplateCheck,
  type InsertTemplateCheck,
  type TemplateSubject,
  type InsertTemplateSubject,
  type TemplateSubsection,
  type InsertTemplateSubsection,
  type TemplateText,
  type InsertTemplateText,
  type Survey,
  type InsertSurvey,
  type SurveyV2,
  type InsertSurveyV2,
  type SurveyResponse,
  type InsertSurveyResponse,
  type SurveySubsectionResponse,
  type InsertSurveySubsectionResponse,
  type SurveyParty,
  type InsertSurveyParty,
  type DocumentTemplate,
  type InsertDocumentTemplate,
  type Document,
  type InsertDocument,
  type UploadLink,
  type InsertUploadLink,
  type ScheduledSurvey,
  type InsertScheduledSurvey,
  type User,
  type InsertUser,
  type ReportTemplate,
  type InsertReportTemplate,
  type ReportTemplateZone,
  type InsertReportTemplateZone,
  type ReportTemplateBlock,
  type InsertReportTemplateBlock,
  type ReportAsset,
  type InsertReportAsset,
  type ReportType,
  type InsertReportType,
  type ReportItem,
  type InsertReportItem,
  type ReportPhoto,
  type InsertReportPhoto,
  type ReportDataTemplate,
  type InsertReportDataTemplate,
  type ReportDataTemplateBlock,
  type InsertReportDataTemplateBlock,
  type PresetList,
  type InsertPresetList,
  aiFeedback,
  type AiFeedback,
  type InsertAiFeedback,
  type AiTraining,
  type InsertAiTraining,
} from "@shared/schema";

export interface IStorage {
  // Clients
  getClients(): Promise<Client[]>;
  getClient(id: string): Promise<Client | undefined>;
  createClient(client: InsertClient): Promise<Client>;
  updateClient(id: string, client: InsertClient): Promise<Client | undefined>;
  deleteClient(id: string): Promise<void>;

  // Contacts
  getContacts(page?: number, limit?: number): Promise<{ data: Contact[], total: number, page: number, totalPages: number }>;
  getContact(id: string): Promise<Contact | undefined>;
  getContactsByClient(clientId: string): Promise<Contact[]>;
  getContactsByProject(projectId: string, page?: number, limit?: number): Promise<{ data: Contact[], total: number, page: number, totalPages: number }>;
  createContact(contact: InsertContact): Promise<Contact>;
  updateContact(id: string, contact: InsertContact): Promise<Contact | undefined>;
  deleteContact(id: string): Promise<void>;
  importContacts(contacts: InsertContact[]): Promise<{ imported: number; failed: number; errors: string[] }>;

  // Projects
  getProjects(page?: number, limit?: number, options?: { reportTypeId?: string }): Promise<{ data: Project[], total: number, page: number, totalPages: number }>;
  getProject(id: string): Promise<Project | undefined>;
  getProjectsByClient(clientId: string): Promise<Project[]>;
  createProject(project: InsertProject): Promise<Project>;
  updateProject(id: string, project: Partial<InsertProject>): Promise<Project | undefined>;
  deleteProject(id: string): Promise<void>;

  // Survey Templates
  getTemplates(options?: { reportTypeId?: string }): Promise<SurveyTemplate[]>;
  getTemplate(id: string): Promise<SurveyTemplate | undefined>;
  createTemplate(template: InsertSurveyTemplate): Promise<SurveyTemplate>;
  updateTemplate(id: string, template: InsertSurveyTemplate): Promise<SurveyTemplate | undefined>;
  deleteTemplate(id: string): Promise<void>;

  // Template Checks (legacy - for backward compatibility)
  getTemplateChecks(templateId: string): Promise<TemplateCheck[]>;
  saveTemplateChecks(templateId: string, checks: InsertTemplateCheck[]): Promise<TemplateCheck[]>;

  // Template Subjects (hierarchical structure)
  getTemplateSubjects(templateId: string): Promise<TemplateSubject[]>;
  createTemplateSubject(subject: InsertTemplateSubject): Promise<TemplateSubject>;
  updateTemplateSubject(id: string, subject: Partial<InsertTemplateSubject>): Promise<TemplateSubject | undefined>;
  deleteTemplateSubject(id: string): Promise<void>;

  // Template Subsections
  getTemplateSubsections(subjectId: string): Promise<TemplateSubsection[]>;
  getSubsection(id: string): Promise<TemplateSubsection | undefined>;
  createTemplateSubsection(subsection: InsertTemplateSubsection): Promise<TemplateSubsection>;
  updateTemplateSubsection(id: string, subsection: Partial<InsertTemplateSubsection>): Promise<TemplateSubsection | undefined>;
  deleteTemplateSubsection(id: string): Promise<void>;

  // Template Texts
  getTemplateTexts(subsectionId: string): Promise<TemplateText[]>;
  createTemplateText(text: InsertTemplateText): Promise<TemplateText>;
  updateTemplateText(id: string, text: Partial<InsertTemplateText>): Promise<TemplateText | undefined>;
  deleteTemplateText(id: string): Promise<void>;

  // Surveys
  getSurveys(page?: number, limit?: number, options?: { reportTypeId?: string }): Promise<{ data: Survey[], total: number, page: number, totalPages: number }>;
  getSurvey(id: string): Promise<Survey | undefined>;
  getSurveyReportContext(id: string): Promise<any>; // Returns complete survey context with all relations
  createSurvey(survey: InsertSurvey): Promise<Survey>;
  updateSurvey(id: string, survey: Partial<Survey>): Promise<Survey | undefined>;
  deleteSurvey(id: string): Promise<void>;

  // Survey Responses (legacy - for backward compatibility)
  getSurveyResponses(surveyId: string): Promise<SurveyResponse[]>;
  createSurveyResponse(response: InsertSurveyResponse): Promise<SurveyResponse>;

  // Survey Subsection Responses (hierarchical structure)
  getSurveySubsectionResponses(surveyId: string): Promise<SurveySubsectionResponse[]>;
  createSurveySubsectionResponse(response: InsertSurveySubsectionResponse): Promise<SurveySubsectionResponse>;
  updateSurveySubsectionResponse(id: string, response: Partial<InsertSurveySubsectionResponse>): Promise<SurveySubsectionResponse | undefined>;

  // Survey Parties
  getSurveyParties(surveyId: string): Promise<SurveyParty[]>;
  saveSurveyParties(surveyId: string, parties: InsertSurveyParty[]): Promise<SurveyParty[]>;

  // Document Templates (for emails, PDFs, client-facing documents)
  getDocumentTemplates(): Promise<DocumentTemplate[]>;
  getDocumentTemplate(id: string): Promise<DocumentTemplate | undefined>;
  createDocumentTemplate(template: InsertDocumentTemplate): Promise<DocumentTemplate>;
  updateDocumentTemplate(id: string, template: InsertDocumentTemplate): Promise<DocumentTemplate | undefined>;
  deleteDocumentTemplate(id: string): Promise<void>;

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
  deleteScheduledSurvey(id: string): Promise<void>;
  deleteScheduledSurveysByProject(projectId: string): Promise<void>;

  // Users
  getUsers(): Promise<User[]>;
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string, user: Partial<Omit<User, 'id' | 'invitedAt'>>): Promise<User | undefined>;
  updateUserLastLogin(id: string): Promise<void>;
  deleteUser(id: string): Promise<void>;

  // Report Templates
  getReportTemplates(): Promise<ReportTemplate[]>;
  getReportTemplate(id: string): Promise<ReportTemplate | undefined>;
  createReportTemplate(template: InsertReportTemplate): Promise<ReportTemplate>;
  updateReportTemplate(id: string, template: Partial<InsertReportTemplate>): Promise<ReportTemplate | undefined>;
  deleteReportTemplate(id: string): Promise<void>;

  // Report Template Zones
  getReportTemplateZones(templateId: string): Promise<ReportTemplateZone[]>;
  getReportTemplateZone(id: string): Promise<ReportTemplateZone | undefined>;
  createReportTemplateZone(zone: InsertReportTemplateZone): Promise<ReportTemplateZone>;
  updateReportTemplateZone(id: string, zone: Partial<InsertReportTemplateZone>): Promise<ReportTemplateZone | undefined>;
  deleteReportTemplateZone(id: string): Promise<void>;

  // Report Template Blocks
  getReportTemplateBlocks(templateId: string): Promise<ReportTemplateBlock[]>;
  getReportTemplateBlock(id: string): Promise<ReportTemplateBlock | undefined>;
  createReportTemplateBlock(block: InsertReportTemplateBlock): Promise<ReportTemplateBlock>;
  updateReportTemplateBlock(id: string, block: Partial<InsertReportTemplateBlock>): Promise<ReportTemplateBlock | undefined>;
  deleteReportTemplateBlock(id: string): Promise<void>;
  reorderReportTemplateBlocks(blocks: { id: string; orderIndex: number }[]): Promise<void>;

  // Report Assets
  getReportAssets(templateId: string): Promise<ReportAsset[]>;
  getReportAsset(id: string): Promise<ReportAsset | undefined>;
  createReportAsset(asset: InsertReportAsset): Promise<ReportAsset>;
  deleteReportAsset(id: string): Promise<void>;

  // Report Data Templates (Modular templates for formatting survey findings/violations)
  getReportDataTemplates(reportTypeId?: string): Promise<ReportDataTemplate[]>;
  getReportDataTemplate(id: string): Promise<ReportDataTemplate | undefined>;
  createReportDataTemplate(template: InsertReportDataTemplate): Promise<ReportDataTemplate>;
  updateReportDataTemplate(id: string, template: Partial<InsertReportDataTemplate>): Promise<ReportDataTemplate | undefined>;
  deleteReportDataTemplate(id: string): Promise<void>;

  // Report Data Template Blocks
  getReportDataTemplateBlocks(templateId: string): Promise<ReportDataTemplateBlock[]>;
  getReportDataTemplateBlock(id: string): Promise<ReportDataTemplateBlock | undefined>;
  createReportDataTemplateBlock(block: InsertReportDataTemplateBlock): Promise<ReportDataTemplateBlock>;
  updateReportDataTemplateBlock(id: string, block: Partial<InsertReportDataTemplateBlock>): Promise<ReportDataTemplateBlock | undefined>;
  deleteReportDataTemplateBlock(id: string): Promise<void>;
  reorderReportDataTemplateBlocks(blocks: { id: string; orderIndex: number }[]): Promise<void>;

  // Statistics
  getStats(reportTypeId?: string): Promise<{
    totalClients: number;
    totalTemplates: number;
    totalSurveys: number;
    scheduledSurveys: number;
    averageScore: number;
  }>;
  
  // AI Feedback - For training and improving AI predictions
  createAiFeedback(feedback: InsertAiFeedback): Promise<AiFeedback>;
  getAiFeedback(filters?: { templateId?: string; subsectionId?: string; feedbackType?: string; limit?: number }): Promise<AiFeedback[]>;
  getAiFeedbackStats(): Promise<{ total: number; confirmations: number; corrections: number; rejections: number; accuracyRate: number }>;
  getAiFeedbackTimeSeries(days?: number): Promise<Array<{ date: string; confirmations: number; corrections: number; rejections: number; accuracyRate: number }>>;
  deleteAiFeedback(id: string): Promise<void>;
  
  // AI Training - Manually added examples to teach the AI
  createAiTraining(training: InsertAiTraining): Promise<AiTraining>;
  getAiTraining(filters?: { reportTypeId?: string; category?: string; isGoodPractice?: boolean; language?: string; limit?: number }): Promise<AiTraining[]>;
  deleteAiTraining(id: string): Promise<void>;
  
  // Report Types
  getReportTypes(): Promise<ReportType[]>;
  getReportType(id: string): Promise<ReportType | undefined>;
  getReportTypeBySlug(slug: string): Promise<ReportType | undefined>;
  
  // Preset Lists
  getPresetLists(reportTypeId?: string): Promise<PresetList[]>;
  createPresetList(presetList: InsertPresetList): Promise<PresetList>;
  updatePresetList(id: string, presetList: Partial<InsertPresetList>): Promise<PresetList | undefined>;
  deletePresetList(id: string): Promise<void>;
  
  // Surveys V2 (Mobile Simplified Surveys)
  createSurveyV2(survey: InsertSurveyV2): Promise<SurveyV2>;
  getSurveyV2(id: string): Promise<SurveyV2 | undefined>;
  getAllSurveysV2(page?: number, limit?: number): Promise<{ data: SurveyV2[], total: number, page: number, totalPages: number }>;
  getSurveysV2ByProject(projectId: string): Promise<SurveyV2[]>;
  updateSurveyV2(id: string, survey: Partial<SurveyV2>): Promise<SurveyV2 | undefined>;
  deleteSurveyV2(id: string): Promise<void>;
  
  // Report Items (groupings of photos with metadata for domain-specific reports)
  getReportItems(surveyV2Id: string): Promise<ReportItem[]>;
  getReportItem(id: string): Promise<ReportItem | undefined>;
  createReportItem(item: InsertReportItem): Promise<ReportItem>;
  updateReportItem(id: string, item: Partial<InsertReportItem>): Promise<ReportItem | undefined>;
  deleteReportItem(id: string): Promise<void>;
  reorderReportItems(items: { id: string; order: number }[]): Promise<void>;
  
  // Report Photos (individual photos within report items)
  getReportPhotos(reportItemId: string): Promise<ReportPhoto[]>;
  getReportPhoto(id: string): Promise<ReportPhoto | undefined>;
  createReportPhoto(photo: InsertReportPhoto): Promise<ReportPhoto>;
  updateReportPhoto(id: string, photo: Partial<InsertReportPhoto>): Promise<ReportPhoto | undefined>;
  deleteReportPhoto(id: string): Promise<void>;
  reorderReportPhotos(photos: { id: string; order: number }[]): Promise<void>;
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
  async getContacts(page: number = 1, limit: number = 50): Promise<{ data: Contact[], total: number, page: number, totalPages: number }> {
    const offset = (page - 1) * limit;
    
    // Get total count
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(contacts);
    const total = count || 0;
    const totalPages = Math.ceil(total / limit);
    
    // Get paginated data
    const data = await db
      .select()
      .from(contacts)
      .orderBy(desc(contacts.createdAt))
      .limit(limit)
      .offset(offset);
    
    return { data, total, page, totalPages };
  }

  async getContact(id: string): Promise<Contact | undefined> {
    const [contact] = await db.select().from(contacts).where(eq(contacts.id, id));
    return contact || undefined;
  }

  async getContactsByClient(clientId: string): Promise<Contact[]> {
    return await db.select().from(contacts).where(eq(contacts.clientId, clientId));
  }

  async getContactsByProject(projectId: string, page: number = 1, limit: number = 100): Promise<{ data: Contact[], total: number, page: number, totalPages: number }> {
    const offset = (page - 1) * limit;
    
    // Get total count for this project
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(contacts)
      .where(eq(contacts.projectId, projectId));
    const total = count || 0;
    const totalPages = Math.ceil(total / limit);
    
    // Get paginated data for this project
    const data = await db
      .select()
      .from(contacts)
      .where(eq(contacts.projectId, projectId))
      .orderBy(desc(contacts.createdAt))
      .limit(limit)
      .offset(offset);
    
    return { data, total, page, totalPages };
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

  // Projects
  async getProjects(page: number = 1, limit: number = 50, options?: { reportTypeId?: string }): Promise<{ data: Project[], total: number, page: number, totalPages: number }> {
    const offset = (page - 1) * limit;
    
    // Get total count with optional filter
    const [{ count }] = options?.reportTypeId
      ? await db.select({ count: sql<number>`count(*)::int` })
          .from(projects)
          .where(eq(projects.reportTypeId, options.reportTypeId))
      : await db.select({ count: sql<number>`count(*)::int` })
          .from(projects);
    
    const total = count || 0;
    const totalPages = Math.ceil(total / limit);
    
    // Get paginated data with optional filter
    const data = options?.reportTypeId
      ? await db.select()
          .from(projects)
          .where(eq(projects.reportTypeId, options.reportTypeId))
          .orderBy(desc(projects.createdAt))
          .limit(limit)
          .offset(offset)
      : await db.select()
          .from(projects)
          .orderBy(desc(projects.createdAt))
          .limit(limit)
          .offset(offset);
    
    return { data, total, page, totalPages };
  }

  async getProject(id: string): Promise<Project | undefined> {
    const [project] = await db.select().from(projects).where(eq(projects.id, id));
    return project || undefined;
  }

  async getProjectsByClient(clientId: string): Promise<Project[]> {
    return await db.select().from(projects).where(eq(projects.clientId, clientId));
  }

  async createProject(insertProject: InsertProject): Promise<Project> {
    const [project] = await db.insert(projects).values(insertProject).returning();
    return project;
  }

  async updateProject(id: string, updateData: Partial<InsertProject>): Promise<Project | undefined> {
    const [project] = await db.update(projects).set(updateData).where(eq(projects.id, id)).returning();
    return project || undefined;
  }

  async deleteProject(id: string): Promise<void> {
    await db.delete(projects).where(eq(projects.id, id));
  }

  // Survey Templates
  async getTemplates(options?: { reportTypeId?: string }): Promise<SurveyTemplate[]> {
    const query = db.select().from(surveyTemplates);
    
    if (options?.reportTypeId) {
      return await query
        .where(eq(surveyTemplates.reportTypeId, options.reportTypeId))
        .orderBy(desc(surveyTemplates.createdAt));
    }
    
    return await query.orderBy(desc(surveyTemplates.createdAt));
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
  async getSurveys(page: number = 1, limit: number = 50, options?: { reportTypeId?: string }): Promise<{ data: Survey[], total: number, page: number, totalPages: number }> {
    const offset = (page - 1) * limit;
    
    // Get total count with optional filter
    const [{ count }] = options?.reportTypeId
      ? await db.select({ count: sql<number>`count(*)::int` })
          .from(surveys)
          .where(eq(surveys.reportTypeId, options.reportTypeId))
      : await db.select({ count: sql<number>`count(*)::int` })
          .from(surveys);
    
    const total = count || 0;
    const totalPages = Math.ceil(total / limit);
    
    // Get paginated data with optional filter
    const data = options?.reportTypeId
      ? await db.select()
          .from(surveys)
          .where(eq(surveys.reportTypeId, options.reportTypeId))
          .orderBy(desc(surveys.date))
          .limit(limit)
          .offset(offset)
      : await db.select()
          .from(surveys)
          .orderBy(desc(surveys.date))
          .limit(limit)
          .offset(offset);
    
    return { data, total, page, totalPages };
  }

  async getSurvey(id: string): Promise<Survey | undefined> {
    const [survey] = await db.select().from(surveys).where(eq(surveys.id, id));
    return survey || undefined;
  }

  async getSurveyReportContext(id: string): Promise<any> {
    // Fetch survey with all relations
    const [survey] = await db.select().from(surveys).where(eq(surveys.id, id));
    if (!survey) return null;

    // Fetch related data and template structure
    const [client, project, template, subsectionResponses, projectContacts, allSubjects] = await Promise.all([
      db.select().from(clients).where(eq(clients.id, survey.clientId)).then(r => r[0]),
      survey.projectId ? db.select().from(projects).where(eq(projects.id, survey.projectId)).then(r => r[0]) : Promise.resolve(null),
      db.select().from(surveyTemplates).where(eq(surveyTemplates.id, survey.templateId)).then(r => r[0]),
      db.select().from(surveySubsectionResponses).where(eq(surveySubsectionResponses.surveyId, id)),
      survey.projectId ? db.select().from(contacts).where(eq(contacts.projectId, survey.projectId)) : Promise.resolve([]),
      db.select().from(templateSubjects).where(eq(templateSubjects.templateId, survey.templateId)),
    ]);

    // Verify required relations exist
    if (!client || !template) {
      return null;
    }

    // Fetch subsections and texts (hierarchical - filter by subject IDs using safe inArray)
    const subjectIds = allSubjects.map(s => s.id);
    const allSubsections = subjectIds.length > 0
      ? await db.select().from(templateSubsections).where(
          inArray(templateSubsections.subjectId, subjectIds)
        )
      : [];
    const subsectionIds = allSubsections.map(s => s.id);
    const allTexts = subsectionIds.length > 0
      ? await db.select().from(templateTexts).where(
          inArray(templateTexts.subsectionId, subsectionIds)
        )
      : [];

    // Group subsections and texts by subject/subsection for efficient lookup
    const subsectionsBySubject = new Map<string, typeof allSubsections>();
    allSubsections.forEach(subsection => {
      if (!subsectionsBySubject.has(subsection.subjectId)) {
        subsectionsBySubject.set(subsection.subjectId, []);
      }
      subsectionsBySubject.get(subsection.subjectId)!.push(subsection);
    });

    const textsBySubsection = new Map<string, typeof allTexts>();
    allTexts.forEach(text => {
      if (!textsBySubsection.has(text.subsectionId)) {
        textsBySubsection.set(text.subsectionId, []);
      }
      textsBySubsection.get(text.subsectionId)!.push(text);
    });

    // Build hierarchical survey response data
    const surveyResponsesData = {
      subjects: allSubjects.map((subject) => {
        const subsections = subsectionsBySubject.get(subject.id) || [];
        
        return {
          id: subject.id,
          name: subject.name,
          subsections: subsections.map((subsection) => {
            const response = subsectionResponses.find(r => r.subsectionId === subsection.id);
            const allSubsectionTexts = textsBySubsection.get(subsection.id) || [];
            const selectedTexts = response?.selectedTextIds 
              ? allSubsectionTexts.filter(t => response.selectedTextIds?.includes(t.id))
              : [];

            return {
              id: subsection.id,
              name: subsection.name,
              status: response?.status || null,
              selectedTexts: selectedTexts.map(t => ({
                id: t.id,
                text: t.text,
                weight: t.weight,
              })),
              notes: response?.notes || null,
              photoUrls: response?.photoUrls || [],
            };
          }),
        };
      }),
    };

    // Transform to match ReportDataContext interface
    return {
      client: {
        name: client.name,
        number: client.number,
        address: client.address,
        email: client.email,
        phone: client.phone,
        notes: client.notes,
      },
      project: project ? {
        name: project.name,
        number: project.number,
        description: project.description,
        address: project.address,
        startDate: project.startDate,
        endDate: project.endDate,
      } : null,
      survey: {
        conductedBy: survey.conductedBy,
        date: survey.date,
        score: survey.score,
        status: survey.status,
        notes: survey.notes,
      },
      template: {
        name: template.name,
        description: template.description,
      },
      contacts: projectContacts.map(c => ({
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        role: c.role,
      })),
      surveyResponses: surveyResponsesData,
      generatedDate: new Date(),
      generatedBy: "System", // TODO: Get from authenticated user when auth is implemented
    };
  }

  async createSurvey(insertSurvey: InsertSurvey): Promise<Survey> {
    const [survey] = await db.insert(surveys).values(insertSurvey).returning();
    return survey;
  }

  async updateSurvey(id: string, updateData: Partial<Survey>): Promise<Survey | undefined> {
    const [survey] = await db.update(surveys).set(updateData).where(eq(surveys.id, id)).returning();
    return survey || undefined;
  }

  async deleteSurvey(id: string): Promise<void> {
    await db.delete(surveys).where(eq(surveys.id, id));
  }

  // Surveys V2 (Mobile Simplified Surveys)
  async createSurveyV2(insertSurvey: InsertSurveyV2): Promise<SurveyV2> {
    const [survey] = await db.insert(surveysV2).values(insertSurvey).returning();
    return survey;
  }

  async getSurveyV2(id: string): Promise<SurveyV2 | undefined> {
    const survey = await db.select().from(surveysV2).where(eq(surveysV2.id, id)).limit(1);
    return survey[0] || undefined;
  }

  async getAllSurveysV2(page: number = 1, limit: number = 50): Promise<{ data: SurveyV2[], total: number, page: number, totalPages: number }> {
    const offset = (page - 1) * limit;
    
    // Get total count
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(surveysV2);
    const total = count || 0;
    const totalPages = Math.ceil(total / limit);
    
    // Get paginated data
    const data = await db
      .select()
      .from(surveysV2)
      .orderBy(desc(surveysV2.date))
      .limit(limit)
      .offset(offset);
    
    return { data, total, page, totalPages };
  }

  async getSurveysV2ByProject(projectId: string): Promise<SurveyV2[]> {
    return await db.select().from(surveysV2).where(eq(surveysV2.projectId, projectId)).orderBy(desc(surveysV2.date));
  }

  async updateSurveyV2(id: string, updateData: Partial<SurveyV2>): Promise<SurveyV2 | undefined> {
    const [survey] = await db.update(surveysV2).set(updateData).where(eq(surveysV2.id, id)).returning();
    return survey || undefined;
  }

  async deleteSurveyV2(id: string): Promise<void> {
    await db.delete(surveysV2).where(eq(surveysV2.id, id));
  }

  // Report Items
  async getReportItems(surveyV2Id: string): Promise<ReportItem[]> {
    return await db
      .select()
      .from(reportItems)
      .where(eq(reportItems.surveyV2Id, surveyV2Id))
      .orderBy(reportItems.order);
  }

  async getReportItem(id: string): Promise<ReportItem | undefined> {
    const [item] = await db.select().from(reportItems).where(eq(reportItems.id, id));
    return item || undefined;
  }

  async createReportItem(insertItem: InsertReportItem): Promise<ReportItem> {
    const [item] = await db.insert(reportItems).values(insertItem).returning();
    return item;
  }

  async updateReportItem(id: string, updateData: Partial<InsertReportItem>): Promise<ReportItem | undefined> {
    const [item] = await db.update(reportItems).set(updateData).where(eq(reportItems.id, id)).returning();
    return item || undefined;
  }

  async deleteReportItem(id: string): Promise<void> {
    // First, get the item to find its survey
    const item = await db.query.reportItems.findFirst({
      where: eq(reportItems.id, id),
    });
    
    if (!item) {
      throw new Error("Report item not found");
    }
    
    // Find the "Uncategorized Photos" item for this survey
    const uncategorizedItem = await db.query.reportItems.findFirst({
      where: and(
        eq(reportItems.surveyV2Id, item.surveyV2Id),
        eq(reportItems.title, "Uncategorized Photos")
      ),
    });
    
    if (!uncategorizedItem) {
      throw new Error("Uncategorized Photos item not found for this survey");
    }
    
    // Move all photos from this item to Uncategorized
    await db.update(reportPhotos)
      .set({ reportItemId: uncategorizedItem.id })
      .where(eq(reportPhotos.reportItemId, id));
    
    // Now safe to delete the item
    await db.delete(reportItems).where(eq(reportItems.id, id));
  }

  async reorderReportItems(items: { id: string; order: number }[]): Promise<void> {
    for (const item of items) {
      await db.update(reportItems).set({ order: item.order }).where(eq(reportItems.id, item.id));
    }
  }

  // Report Photos
  async getReportPhotos(reportItemId: string): Promise<ReportPhoto[]> {
    return await db
      .select()
      .from(reportPhotos)
      .where(eq(reportPhotos.reportItemId, reportItemId))
      .orderBy(reportPhotos.order);
  }

  async getReportPhoto(id: string): Promise<ReportPhoto | undefined> {
    const [photo] = await db.select().from(reportPhotos).where(eq(reportPhotos.id, id));
    return photo || undefined;
  }

  async createReportPhoto(insertPhoto: InsertReportPhoto): Promise<ReportPhoto> {
    const [photo] = await db.insert(reportPhotos).values(insertPhoto).returning();
    return photo;
  }

  async updateReportPhoto(id: string, updateData: Partial<InsertReportPhoto>): Promise<ReportPhoto | undefined> {
    const [photo] = await db.update(reportPhotos).set(updateData).where(eq(reportPhotos.id, id)).returning();
    return photo || undefined;
  }

  async deleteReportPhoto(id: string): Promise<void> {
    await db.delete(reportPhotos).where(eq(reportPhotos.id, id));
  }

  async reorderReportPhotos(photos: { id: string; order: number }[]): Promise<void> {
    for (const photo of photos) {
      await db.update(reportPhotos).set({ order: photo.order }).where(eq(reportPhotos.id, photo.id));
    }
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

  // Template Subjects
  async getTemplateSubjects(templateId: string): Promise<TemplateSubject[]> {
    return await db.select().from(templateSubjects).where(eq(templateSubjects.templateId, templateId)).orderBy(templateSubjects.order);
  }

  async createTemplateSubject(insertSubject: InsertTemplateSubject): Promise<TemplateSubject> {
    const [subject] = await db.insert(templateSubjects).values(insertSubject).returning();
    return subject;
  }

  async updateTemplateSubject(id: string, updateData: Partial<InsertTemplateSubject>): Promise<TemplateSubject | undefined> {
    const [subject] = await db.update(templateSubjects).set(updateData).where(eq(templateSubjects.id, id)).returning();
    return subject || undefined;
  }

  async deleteTemplateSubject(id: string): Promise<void> {
    await db.delete(templateSubjects).where(eq(templateSubjects.id, id));
  }

  // Template Subsections
  async getTemplateSubsections(subjectId: string): Promise<TemplateSubsection[]> {
    return await db.select().from(templateSubsections).where(eq(templateSubsections.subjectId, subjectId)).orderBy(templateSubsections.order);
  }

  async getSubsection(id: string): Promise<TemplateSubsection | undefined> {
    const [subsection] = await db.select().from(templateSubsections).where(eq(templateSubsections.id, id));
    return subsection || undefined;
  }

  async createTemplateSubsection(insertSubsection: InsertTemplateSubsection): Promise<TemplateSubsection> {
    const [subsection] = await db.insert(templateSubsections).values(insertSubsection).returning();
    return subsection;
  }

  async updateTemplateSubsection(id: string, updateData: Partial<InsertTemplateSubsection>): Promise<TemplateSubsection | undefined> {
    const [subsection] = await db.update(templateSubsections).set(updateData).where(eq(templateSubsections.id, id)).returning();
    return subsection || undefined;
  }

  async deleteTemplateSubsection(id: string): Promise<void> {
    await db.delete(templateSubsections).where(eq(templateSubsections.id, id));
  }

  // Template Texts
  async getTemplateTexts(subsectionId: string): Promise<TemplateText[]> {
    return await db.select().from(templateTexts).where(eq(templateTexts.subsectionId, subsectionId)).orderBy(templateTexts.order);
  }

  async createTemplateText(insertText: InsertTemplateText): Promise<TemplateText> {
    const [text] = await db.insert(templateTexts).values(insertText).returning();
    return text;
  }

  async updateTemplateText(id: string, updateData: Partial<InsertTemplateText>): Promise<TemplateText | undefined> {
    const [text] = await db.update(templateTexts).set(updateData).where(eq(templateTexts.id, id)).returning();
    return text || undefined;
  }

  async deleteTemplateText(id: string): Promise<void> {
    await db.delete(templateTexts).where(eq(templateTexts.id, id));
  }

  // Survey Subsection Responses
  async getSurveySubsectionResponses(surveyId: string): Promise<SurveySubsectionResponse[]> {
    return await db.select().from(surveySubsectionResponses).where(eq(surveySubsectionResponses.surveyId, surveyId));
  }

  async createSurveySubsectionResponse(insertResponse: InsertSurveySubsectionResponse): Promise<SurveySubsectionResponse> {
    const [response] = await db.insert(surveySubsectionResponses).values(insertResponse).returning();
    return response;
  }

  async updateSurveySubsectionResponse(id: string, updateData: Partial<InsertSurveySubsectionResponse>): Promise<SurveySubsectionResponse | undefined> {
    const [response] = await db.update(surveySubsectionResponses).set(updateData).where(eq(surveySubsectionResponses.id, id)).returning();
    return response || undefined;
  }

  // Document Templates
  async getDocumentTemplates(): Promise<DocumentTemplate[]> {
    return await db.select().from(documentTemplates).orderBy(desc(documentTemplates.createdAt));
  }

  async getDocumentTemplate(id: string): Promise<DocumentTemplate | undefined> {
    const [template] = await db.select().from(documentTemplates).where(eq(documentTemplates.id, id));
    return template || undefined;
  }

  async createDocumentTemplate(insertTemplate: InsertDocumentTemplate): Promise<DocumentTemplate> {
    const [template] = await db.insert(documentTemplates).values(insertTemplate).returning();
    return template;
  }

  async updateDocumentTemplate(id: string, insertTemplate: InsertDocumentTemplate): Promise<DocumentTemplate | undefined> {
    const [template] = await db.update(documentTemplates).set(insertTemplate).where(eq(documentTemplates.id, id)).returning();
    return template || undefined;
  }

  async deleteDocumentTemplate(id: string): Promise<void> {
    await db.delete(documentTemplates).where(eq(documentTemplates.id, id));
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

  async deleteScheduledSurvey(id: string): Promise<void> {
    await db.delete(scheduledSurveys).where(eq(scheduledSurveys.id, id));
  }

  async deleteScheduledSurveysByProject(projectId: string): Promise<void> {
    await db.delete(scheduledSurveys).where(eq(scheduledSurveys.projectId, projectId));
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

  async updateUser(id: string, updateData: Partial<Omit<User, 'id' | 'invitedAt'>>): Promise<User | undefined> {
    const [user] = await db.update(users).set(updateData as any).where(eq(users.id, id)).returning();
    return user || undefined;
  }

  async updateUserLastLogin(id: string): Promise<void> {
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, id));
  }

  async deleteUser(id: string): Promise<void> {
    await db.delete(users).where(eq(users.id, id));
  }

  // Report Templates
  async getReportTemplates(): Promise<ReportTemplate[]> {
    return await db.select().from(reportTemplates).orderBy(desc(reportTemplates.createdAt));
  }

  async getReportTemplate(id: string): Promise<ReportTemplate | undefined> {
    const [template] = await db.select().from(reportTemplates).where(eq(reportTemplates.id, id));
    return template || undefined;
  }

  async createReportTemplate(insertTemplate: InsertReportTemplate): Promise<ReportTemplate> {
    const [template] = await db.insert(reportTemplates).values(insertTemplate).returning();
    return template;
  }

  async updateReportTemplate(id: string, updateData: Partial<InsertReportTemplate>): Promise<ReportTemplate | undefined> {
    const [template] = await db.update(reportTemplates).set({ ...updateData, updatedAt: new Date() }).where(eq(reportTemplates.id, id)).returning();
    return template || undefined;
  }

  async deleteReportTemplate(id: string): Promise<void> {
    await db.delete(reportTemplates).where(eq(reportTemplates.id, id));
  }

  // Report Template Zones
  async getReportTemplateZones(templateId: string): Promise<ReportTemplateZone[]> {
    return await db.select().from(reportTemplateZones).where(eq(reportTemplateZones.templateId, templateId)).orderBy(reportTemplateZones.orderIndex);
  }

  async getReportTemplateZone(id: string): Promise<ReportTemplateZone | undefined> {
    const [zone] = await db.select().from(reportTemplateZones).where(eq(reportTemplateZones.id, id));
    return zone || undefined;
  }

  async createReportTemplateZone(insertZone: InsertReportTemplateZone): Promise<ReportTemplateZone> {
    const [zone] = await db.insert(reportTemplateZones).values(insertZone).returning();
    return zone;
  }

  async updateReportTemplateZone(id: string, updateData: Partial<InsertReportTemplateZone>): Promise<ReportTemplateZone | undefined> {
    const [zone] = await db.update(reportTemplateZones).set(updateData).where(eq(reportTemplateZones.id, id)).returning();
    return zone || undefined;
  }

  async deleteReportTemplateZone(id: string): Promise<void> {
    await db.delete(reportTemplateZones).where(eq(reportTemplateZones.id, id));
  }

  // Report Template Blocks
  async getReportTemplateBlocks(templateId: string): Promise<ReportTemplateBlock[]> {
    return await db.select().from(reportTemplateBlocks).where(eq(reportTemplateBlocks.templateId, templateId)).orderBy(reportTemplateBlocks.orderIndex);
  }

  async getReportTemplateBlock(id: string): Promise<ReportTemplateBlock | undefined> {
    const [block] = await db.select().from(reportTemplateBlocks).where(eq(reportTemplateBlocks.id, id));
    return block || undefined;
  }

  async createReportTemplateBlock(insertBlock: InsertReportTemplateBlock): Promise<ReportTemplateBlock> {
    const [block] = await db.insert(reportTemplateBlocks).values(insertBlock).returning();
    return block;
  }

  async updateReportTemplateBlock(id: string, updateData: Partial<InsertReportTemplateBlock>): Promise<ReportTemplateBlock | undefined> {
    const [block] = await db.update(reportTemplateBlocks).set(updateData).where(eq(reportTemplateBlocks.id, id)).returning();
    return block || undefined;
  }

  async deleteReportTemplateBlock(id: string): Promise<void> {
    await db.delete(reportTemplateBlocks).where(eq(reportTemplateBlocks.id, id));
  }

  async reorderReportTemplateBlocks(blocks: { id: string; orderIndex: number }[]): Promise<void> {
    for (const block of blocks) {
      await db.update(reportTemplateBlocks).set({ orderIndex: block.orderIndex }).where(eq(reportTemplateBlocks.id, block.id));
    }
  }

  // Report Assets
  async getReportAssets(templateId: string): Promise<ReportAsset[]> {
    return await db.select().from(reportAssets).where(eq(reportAssets.templateId, templateId)).orderBy(desc(reportAssets.createdAt));
  }

  async getReportAsset(id: string): Promise<ReportAsset | undefined> {
    const [asset] = await db.select().from(reportAssets).where(eq(reportAssets.id, id));
    return asset || undefined;
  }

  async createReportAsset(insertAsset: InsertReportAsset): Promise<ReportAsset> {
    const [asset] = await db.insert(reportAssets).values(insertAsset).returning();
    return asset;
  }

  async deleteReportAsset(id: string): Promise<void> {
    await db.delete(reportAssets).where(eq(reportAssets.id, id));
  }

  // Report Data Templates (Modular templates for formatting survey findings/violations)
  async getReportDataTemplates(reportTypeId?: string): Promise<ReportDataTemplate[]> {
    if (reportTypeId) {
      return await db.select().from(reportDataTemplates)
        .where(eq(reportDataTemplates.reportTypeId, reportTypeId))
        .orderBy(desc(reportDataTemplates.createdAt));
    }
    return await db.select().from(reportDataTemplates).orderBy(desc(reportDataTemplates.createdAt));
  }

  async getReportDataTemplate(id: string): Promise<ReportDataTemplate | undefined> {
    const [template] = await db.select().from(reportDataTemplates).where(eq(reportDataTemplates.id, id));
    return template || undefined;
  }

  async createReportDataTemplate(insertTemplate: InsertReportDataTemplate): Promise<ReportDataTemplate> {
    const [template] = await db.insert(reportDataTemplates).values(insertTemplate).returning();
    return template;
  }

  async updateReportDataTemplate(id: string, updateData: Partial<InsertReportDataTemplate>): Promise<ReportDataTemplate | undefined> {
    const [template] = await db.update(reportDataTemplates).set({ ...updateData, updatedAt: new Date() }).where(eq(reportDataTemplates.id, id)).returning();
    return template || undefined;
  }

  async deleteReportDataTemplate(id: string): Promise<void> {
    await db.delete(reportDataTemplates).where(eq(reportDataTemplates.id, id));
  }

  // Report Data Template Blocks
  async getReportDataTemplateBlocks(templateId: string): Promise<ReportDataTemplateBlock[]> {
    return await db.select().from(reportDataTemplateBlocks).where(eq(reportDataTemplateBlocks.templateId, templateId)).orderBy(reportDataTemplateBlocks.orderIndex);
  }

  async getReportDataTemplateBlock(id: string): Promise<ReportDataTemplateBlock | undefined> {
    const [block] = await db.select().from(reportDataTemplateBlocks).where(eq(reportDataTemplateBlocks.id, id));
    return block || undefined;
  }

  async createReportDataTemplateBlock(insertBlock: InsertReportDataTemplateBlock): Promise<ReportDataTemplateBlock> {
    const [block] = await db.insert(reportDataTemplateBlocks).values(insertBlock).returning();
    return block;
  }

  async updateReportDataTemplateBlock(id: string, updateData: Partial<InsertReportDataTemplateBlock>): Promise<ReportDataTemplateBlock | undefined> {
    const [block] = await db.update(reportDataTemplateBlocks).set(updateData).where(eq(reportDataTemplateBlocks.id, id)).returning();
    return block || undefined;
  }

  async deleteReportDataTemplateBlock(id: string): Promise<void> {
    await db.delete(reportDataTemplateBlocks).where(eq(reportDataTemplateBlocks.id, id));
  }

  async reorderReportDataTemplateBlocks(blocks: { id: string; orderIndex: number }[]): Promise<void> {
    for (const block of blocks) {
      await db.update(reportDataTemplateBlocks).set({ orderIndex: block.orderIndex }).where(eq(reportDataTemplateBlocks.id, block.id));
    }
  }

  // Statistics
  async getStats(reportTypeId?: string): Promise<{
    totalClients: number;
    totalTemplates: number;
    totalSurveys: number;
    scheduledSurveys: number;
    averageScore: number;
  }> {
    // If reportTypeId is provided, filter stats by report type
    if (reportTypeId) {
      // Use SQL queries with joins for efficient filtering
      const [clientsResult, templatesResult, allSurveys] = await Promise.all([
        db.select().from(clients).where(eq(clients.reportTypeId, reportTypeId)),
        db.select().from(surveyTemplates).where(eq(surveyTemplates.reportTypeId, reportTypeId)),
        db.select().from(surveys).where(eq(surveys.reportTypeId, reportTypeId))
      ]);
      
      // Filter scheduled surveys via join with projects
      // Use leftJoin to handle edge cases where project might be NULL
      const scheduledResult = await db
        .select({ id: scheduledSurveys.id })
        .from(scheduledSurveys)
        .leftJoin(projects, eq(scheduledSurveys.projectId, projects.id))
        .where(
          and(
            eq(scheduledSurveys.status, "pending"),
            eq(projects.reportTypeId, reportTypeId)
          )
        );
      
      const completedSurveys = allSurveys.filter(s => s.status === "completed" && s.score !== null);
      const avgScore = completedSurveys.length > 0
        ? completedSurveys.reduce((sum, s) => sum + Number(s.score), 0) / completedSurveys.length
        : 0;

      return {
        totalClients: clientsResult.length,
        totalTemplates: templatesResult.length,
        totalSurveys: allSurveys.filter(s => s.status === "completed").length,
        scheduledSurveys: scheduledResult.length,
        averageScore: avgScore,
      };
    }
    
    // No filter - return all stats (existing logic)
    const [allClients, allTemplates, allSurveys, scheduled] = await Promise.all([
      db.select().from(clients),
      db.select().from(surveyTemplates),
      db.select().from(surveys),
      db.select().from(scheduledSurveys).where(eq(scheduledSurveys.status, "pending"))
    ]);

    const completedSurveys = allSurveys.filter(s => s.status === "completed" && s.score !== null);
    const avgScore = completedSurveys.length > 0
      ? completedSurveys.reduce((sum, s) => sum + Number(s.score), 0) / completedSurveys.length
      : 0;

    return {
      totalClients: allClients.length,
      totalTemplates: allTemplates.length,
      totalSurveys: allSurveys.filter(s => s.status === "completed").length,
      scheduledSurveys: scheduled.length,
      averageScore: avgScore,
    };
  }

  // AI Feedback - For training and improving AI predictions
  async createAiFeedback(feedback: InsertAiFeedback): Promise<AiFeedback> {
    const [created] = await db.insert(aiFeedback).values(feedback).returning();
    return created;
  }

  async getAiFeedback(filters?: { 
    templateId?: string; 
    subsectionId?: string; 
    feedbackType?: string; 
    limit?: number 
  }): Promise<AiFeedback[]> {
    let query = db.select().from(aiFeedback);
    
    const conditions = [];
    if (filters?.templateId) {
      conditions.push(eq(aiFeedback.templateId, filters.templateId));
    }
    if (filters?.subsectionId) {
      conditions.push(eq(aiFeedback.subsectionId, filters.subsectionId));
    }
    if (filters?.feedbackType) {
      conditions.push(eq(aiFeedback.feedbackType, filters.feedbackType));
    }
    
    if (conditions.length > 0) {
      query = query.where(conditions[0]); // Apply first condition
    }
    
    const results = await query.orderBy(desc(aiFeedback.createdAt));
    
    if (filters?.limit) {
      return results.slice(0, filters.limit);
    }
    
    return results;
  }

  async getAiFeedbackStats(): Promise<{ 
    total: number;
    confirmations: number;
    corrections: number;
    rejections: number;
    accuracyRate: number;
  }> {
    const allFeedback = await db.select().from(aiFeedback);
    
    const confirmations = allFeedback.filter(f => f.feedbackType === 'confirmation').length;
    const corrections = allFeedback.filter(f => f.feedbackType === 'correction').length;
    const rejections = allFeedback.filter(f => f.feedbackType === 'rejection').length;
    
    // Accuracy rate = (confirmations / (confirmations + corrections + rejections)) * 100
    // If AI was correct (confirmation), it's a success. Corrections and rejections are failures.
    const totalFeedback = confirmations + corrections + rejections;
    const accuracyRate = totalFeedback > 0 ? (confirmations / totalFeedback) * 100 : 0;
    
    return {
      total: allFeedback.length,
      confirmations,
      corrections,
      rejections,
      accuracyRate,
    };
  }

  async getAiFeedbackTimeSeries(days: number = 30): Promise<Array<{
    date: string;
    confirmations: number;
    corrections: number;
    rejections: number;
    accuracyRate: number;
  }>> {
    const allFeedback = await db.select().from(aiFeedback).orderBy(desc(aiFeedback.createdAt));
    
    // Group feedback by date
    const feedbackByDate: Record<string, { confirmations: number; corrections: number; rejections: number }> = {};
    
    for (const feedback of allFeedback) {
      const dateKey = new Date(feedback.createdAt).toISOString().split('T')[0]; // YYYY-MM-DD
      
      if (!feedbackByDate[dateKey]) {
        feedbackByDate[dateKey] = { confirmations: 0, corrections: 0, rejections: 0 };
      }
      
      if (feedback.feedbackType === 'confirmation') {
        feedbackByDate[dateKey].confirmations++;
      } else if (feedback.feedbackType === 'correction') {
        feedbackByDate[dateKey].corrections++;
      } else if (feedback.feedbackType === 'rejection') {
        feedbackByDate[dateKey].rejections++;
      }
    }
    
    // Create time series for the last N days
    const result = [];
    const today = new Date();
    
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateKey = date.toISOString().split('T')[0];
      
      const dayData = feedbackByDate[dateKey] || { confirmations: 0, corrections: 0, rejections: 0 };
      const total = dayData.confirmations + dayData.corrections + dayData.rejections;
      const accuracyRate = total > 0 ? (dayData.confirmations / total) * 100 : 0;
      
      result.push({
        date: dateKey,
        ...dayData,
        accuracyRate,
      });
    }
    
    return result;
  }

  async deleteAiFeedback(id: string): Promise<void> {
    await db.delete(aiFeedback).where(eq(aiFeedback.id, id));
  }
  
  // AI Training - Manually added examples to teach the AI
  async createAiTraining(training: InsertAiTraining): Promise<AiTraining> {
    const { aiTraining } = await import("@shared/schema");
    const [created] = await db.insert(aiTraining).values(training).returning();
    return created;
  }

  async getAiTraining(filters?: { 
    reportTypeId?: string;
    category?: string; 
    isGoodPractice?: boolean; 
    language?: string; 
    limit?: number 
  }): Promise<AiTraining[]> {
    const { aiTraining } = await import("@shared/schema");
    
    let query = db.select().from(aiTraining);
    
    if (!filters) {
      return await query;
    }
    
    const conditions = [];
    if (filters.reportTypeId) {
      conditions.push(eq(aiTraining.reportTypeId, filters.reportTypeId));
    }
    if (filters.category) {
      conditions.push(eq(aiTraining.category, filters.category));
    }
    if (filters.isGoodPractice !== undefined) {
      conditions.push(eq(aiTraining.isGoodPractice, filters.isGoodPractice));
    }
    if (filters.language) {
      conditions.push(eq(aiTraining.language, filters.language));
    }
    
    if (conditions.length > 0) {
      query = query.where(and(...conditions) as any) as any;
    }
    
    const results = await query;
    
    if (filters.limit) {
      return results.slice(0, filters.limit);
    }
    
    return results;
  }

  async deleteAiTraining(id: string): Promise<void> {
    const { aiTraining } = await import("@shared/schema");
    await db.delete(aiTraining).where(eq(aiTraining.id, id));
  }
  
  // Report Types
  async getReportTypes(): Promise<ReportType[]> {
    return await db.select().from(reportTypes).orderBy(reportTypes.slug);
  }

  async getReportType(id: string): Promise<ReportType | undefined> {
    const [reportType] = await db.select().from(reportTypes).where(eq(reportTypes.id, id));
    return reportType || undefined;
  }

  async getReportTypeBySlug(slug: string): Promise<ReportType | undefined> {
    const [reportType] = await db.select().from(reportTypes).where(eq(reportTypes.slug, slug));
    return reportType || undefined;
  }
  
  // Preset Lists
  async getPresetLists(reportTypeId?: string): Promise<PresetList[]> {
    if (reportTypeId) {
      // Get lists for specific report type + global lists
      return await db.select().from(presetLists).where(
        sql`${presetLists.reportTypeId} = ${reportTypeId} OR ${presetLists.isGlobal} = true`
      ).orderBy(presetLists.name);
    }
    // Get all global lists
    return await db.select().from(presetLists).where(eq(presetLists.isGlobal, true)).orderBy(presetLists.name);
  }

  async createPresetList(presetList: InsertPresetList): Promise<PresetList> {
    const [created] = await db.insert(presetLists).values(presetList).returning();
    return created;
  }

  async updatePresetList(id: string, presetList: Partial<InsertPresetList>): Promise<PresetList | undefined> {
    const [updated] = await db.update(presetLists).set(presetList).where(eq(presetLists.id, id)).returning();
    return updated || undefined;
  }

  async deletePresetList(id: string): Promise<void> {
    await db.delete(presetLists).where(eq(presetLists.id, id));
  }
}

export const storage = new DatabaseStorage();
