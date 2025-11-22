// Reference: javascript_database blueprint - adapted for comprehensive storage interface
import { db } from "./db";
import { eq, desc, inArray, and, sql } from "drizzle-orm";
import {
  clients,
  contacts,
  projects,
  documentTemplates,
  documents,
  uploadLinks,
  users,
  reportTemplates,
  reportTemplateZones,
  reportTemplateBlocks,
  reportAssets,
  type Client,
  type InsertClient,
  type Contact,
  type InsertContact,
  type Project,
  type InsertProject,
  type DocumentTemplate,
  type InsertDocumentTemplate,
  type Document,
  type InsertDocument,
  type UploadLink,
  type InsertUploadLink,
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
  locationTemplates,
  type LocationTemplate,
  type InsertLocationTemplate,
  locationTemplateItems,
  type LocationTemplateItem,
  type InsertLocationTemplateItem,
  locationSurveys,
  type LocationSurvey,
  type InsertLocationSurvey,
  locationSurveyItems,
  type LocationSurveyItem,
  type InsertLocationSurveyItem,
  locationSurveyPhotos,
  type LocationSurveyPhoto,
  type InsertLocationSurveyPhoto,
  customFieldTemplates,
  type CustomFieldTemplate,
  type InsertCustomFieldTemplate,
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
  getProjects(page?: number, limit?: number): Promise<{ data: Project[], total: number, page: number, totalPages: number }>;
  getProject(id: string): Promise<Project | undefined>;
  createProject(project: InsertProject): Promise<Project>;
  updateProject(id: string, project: Partial<InsertProject>): Promise<Project | undefined>;
  deleteProject(id: string): Promise<void>;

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

  // Statistics
  getStats(): Promise<{
    totalClients: number;
    totalProjects: number;
    totalContacts: number;
  }>;

  // ==========================================
  // SIMPLIFIED LOCATION SURVEY SYSTEM
  // ==========================================
  
  // Location Templates
  getLocationTemplates(): Promise<LocationTemplate[]>;
  getLocationTemplate(id: string): Promise<LocationTemplate | undefined>;
  getLocationTemplateWithItems(id: string): Promise<(LocationTemplate & { items: LocationTemplateItem[] }) | undefined>;
  createLocationTemplate(template: InsertLocationTemplate): Promise<LocationTemplate>;
  updateLocationTemplate(id: string, template: Partial<InsertLocationTemplate>): Promise<LocationTemplate | undefined>;
  deleteLocationTemplate(id: string): Promise<void>;
  
  // Location Template Items
  getLocationTemplateItems(templateId: string): Promise<LocationTemplateItem[]>;
  createLocationTemplateItem(item: InsertLocationTemplateItem): Promise<LocationTemplateItem>;
  updateLocationTemplateItem(id: string, item: Partial<InsertLocationTemplateItem>): Promise<LocationTemplateItem | undefined>;
  deleteLocationTemplateItem(id: string): Promise<void>;
  reorderLocationTemplateItems(items: { id: string; order: number }[]): Promise<void>;
  
  // Location Surveys
  getLocationSurveys(page?: number, limit?: number): Promise<{ data: LocationSurvey[], total: number, page: number, totalPages: number }>;
  getLocationSurvey(id: string): Promise<LocationSurvey | undefined>;
  getLocationSurveyWithItems(id: string): Promise<(LocationSurvey & { items: (LocationSurveyItem & { photos: LocationSurveyPhoto[] })[] }) | undefined>;
  createLocationSurvey(survey: InsertLocationSurvey): Promise<LocationSurvey>;
  updateLocationSurvey(id: string, survey: Partial<InsertLocationSurvey>): Promise<LocationSurvey | undefined>;
  deleteLocationSurvey(id: string): Promise<void>;
  
  // Location Survey Items
  getLocationSurveyItems(surveyId: string): Promise<LocationSurveyItem[]>;
  getLocationSurveyItem(id: string): Promise<LocationSurveyItem | undefined>;
  createLocationSurveyItem(item: InsertLocationSurveyItem): Promise<LocationSurveyItem>;
  updateLocationSurveyItem(id: string, item: Partial<InsertLocationSurveyItem>): Promise<LocationSurveyItem | undefined>;
  deleteLocationSurveyItem(id: string): Promise<void>;
  reorderLocationSurveyItems(items: { id: string; order: number }[]): Promise<void>;
  
  // Location Survey Photos
  getLocationSurveyPhotos(surveyItemId: string): Promise<LocationSurveyPhoto[]>;
  createLocationSurveyPhoto(photo: InsertLocationSurveyPhoto): Promise<LocationSurveyPhoto>;
  updateLocationSurveyPhoto(id: string, photo: Partial<InsertLocationSurveyPhoto>): Promise<LocationSurveyPhoto | undefined>;
  deleteLocationSurveyPhoto(id: string): Promise<void>;
  reorderLocationSurveyPhotos(photos: { id: string; order: number }[]): Promise<void>;

  // Custom Field Templates
  getCustomFieldTemplates(userId: string): Promise<CustomFieldTemplate[]>;
  getCustomFieldTemplate(id: string): Promise<CustomFieldTemplate | undefined>;
  createCustomFieldTemplate(template: InsertCustomFieldTemplate): Promise<CustomFieldTemplate>;
  updateCustomFieldTemplate(id: string, template: Partial<InsertCustomFieldTemplate>): Promise<CustomFieldTemplate | undefined>;
  deleteCustomFieldTemplate(id: string): Promise<void>;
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
  async getProjects(page: number = 1, limit: number = 50): Promise<{ data: Project[], total: number, page: number, totalPages: number }> {
    const offset = (page - 1) * limit;
    
    // Get total count
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(projects);
    const total = count || 0;
    const totalPages = Math.ceil(total / limit);
    
    // Get paginated data
    const data = await db
      .select()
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

  // Users
  async getUsers(): Promise<User[]> {
    return await db.select().from(users).orderBy(desc(users.createdAt));
  }

  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async updateUser(id: string, updateData: Partial<Omit<User, 'id' | 'invitedAt'>>): Promise<User | undefined> {
    const [user] = await db.update(users).set(updateData).where(eq(users.id, id)).returning();
    return user || undefined;
  }

  async updateUserLastLogin(id: string): Promise<void> {
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, id));
  }

  async deleteUser(id: string): Promise<void> {
    await db.delete(users).where(eq(users.id, id));
  }

  // Statistics
  async getStats(): Promise<{
    totalClients: number;
    totalProjects: number;
    totalContacts: number;
  }> {
    const clientCount = await db.select().from(clients).then(r => r.length);
    const projectCount = await db.select().from(projects).then(r => r.length);
    const contactCount = await db.select().from(contacts).then(r => r.length);

    return {
      totalClients: clientCount,
      totalProjects: projectCount,
      totalContacts: contactCount,
    };
  }

  // ==========================================
  // SIMPLIFIED LOCATION SURVEY SYSTEM
  // ==========================================
  
  // Location Templates
  async getLocationTemplates(): Promise<LocationTemplate[]> {
    return await db.select().from(locationTemplates).orderBy(desc(locationTemplates.createdAt));
  }

  async getLocationTemplate(id: string): Promise<LocationTemplate | undefined> {
    const [template] = await db.select().from(locationTemplates).where(eq(locationTemplates.id, id));
    return template || undefined;
  }

  async getLocationTemplateWithItems(id: string): Promise<(LocationTemplate & { items: LocationTemplateItem[] }) | undefined> {
    const template = await this.getLocationTemplate(id);
    if (!template) return undefined;

    const items = await this.getLocationTemplateItems(id);
    return { ...template, items };
  }

  async createLocationTemplate(insertTemplate: InsertLocationTemplate): Promise<LocationTemplate> {
    const [template] = await db.insert(locationTemplates).values(insertTemplate).returning();
    return template;
  }

  async updateLocationTemplate(id: string, insertTemplate: Partial<InsertLocationTemplate>): Promise<LocationTemplate | undefined> {
    const [template] = await db.update(locationTemplates).set(insertTemplate).where(eq(locationTemplates.id, id)).returning();
    return template || undefined;
  }

  async deleteLocationTemplate(id: string): Promise<void> {
    await db.delete(locationTemplates).where(eq(locationTemplates.id, id));
  }

  // Location Template Items
  async getLocationTemplateItems(templateId: string): Promise<LocationTemplateItem[]> {
    return await db.select().from(locationTemplateItems)
      .where(eq(locationTemplateItems.templateId, templateId))
      .orderBy(locationTemplateItems.order);
  }

  async createLocationTemplateItem(insertItem: InsertLocationTemplateItem): Promise<LocationTemplateItem> {
    const [item] = await db.insert(locationTemplateItems).values(insertItem).returning();
    return item;
  }

  async updateLocationTemplateItem(id: string, insertItem: Partial<InsertLocationTemplateItem>): Promise<LocationTemplateItem | undefined> {
    const [item] = await db.update(locationTemplateItems).set(insertItem).where(eq(locationTemplateItems.id, id)).returning();
    return item || undefined;
  }

  async deleteLocationTemplateItem(id: string): Promise<void> {
    await db.delete(locationTemplateItems).where(eq(locationTemplateItems.id, id));
  }

  async reorderLocationTemplateItems(items: { id: string; order: number }[]): Promise<void> {
    await db.transaction(async (tx) => {
      for (const item of items) {
        await tx.update(locationTemplateItems)
          .set({ order: item.order })
          .where(eq(locationTemplateItems.id, item.id));
      }
    });
  }

  // Location Surveys
  async getLocationSurveys(page: number = 1, limit: number = 50): Promise<{ data: LocationSurvey[], total: number, page: number, totalPages: number }> {
    const offset = (page - 1) * limit;
    
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(locationSurveys);
    const total = count || 0;
    const totalPages = Math.ceil(total / limit);
    
    const data = await db.select().from(locationSurveys)
      .orderBy(desc(locationSurveys.date))
      .limit(limit)
      .offset(offset);
    
    return { data, total, page, totalPages };
  }

  async getLocationSurvey(id: string): Promise<LocationSurvey | undefined> {
    const [survey] = await db.select().from(locationSurveys).where(eq(locationSurveys.id, id));
    return survey || undefined;
  }

  async getLocationSurveyWithItems(id: string): Promise<(LocationSurvey & { items: (LocationSurveyItem & { photos: LocationSurveyPhoto[] })[] }) | undefined> {
    const survey = await this.getLocationSurvey(id);
    if (!survey) return undefined;

    const items = await this.getLocationSurveyItems(id);
    const itemsWithPhotos = await Promise.all(
      items.map(async (item) => {
        const photos = await this.getLocationSurveyPhotos(item.id);
        return { ...item, photos };
      })
    );

    return { ...survey, items: itemsWithPhotos };
  }

  async createLocationSurvey(insertSurvey: InsertLocationSurvey): Promise<LocationSurvey> {
    const [survey] = await db.insert(locationSurveys).values(insertSurvey).returning();
    return survey;
  }

  async updateLocationSurvey(id: string, insertSurvey: Partial<InsertLocationSurvey>): Promise<LocationSurvey | undefined> {
    const [survey] = await db.update(locationSurveys).set(insertSurvey).where(eq(locationSurveys.id, id)).returning();
    return survey || undefined;
  }

  async deleteLocationSurvey(id: string): Promise<void> {
    await db.delete(locationSurveys).where(eq(locationSurveys.id, id));
  }

  // Location Survey Items
  async getLocationSurveyItems(surveyId: string): Promise<LocationSurveyItem[]> {
    return await db.select().from(locationSurveyItems)
      .where(eq(locationSurveyItems.surveyId, surveyId))
      .orderBy(locationSurveyItems.order);
  }

  async getLocationSurveyItem(id: string): Promise<LocationSurveyItem | undefined> {
    const [item] = await db.select().from(locationSurveyItems).where(eq(locationSurveyItems.id, id));
    return item || undefined;
  }

  async createLocationSurveyItem(insertItem: InsertLocationSurveyItem): Promise<LocationSurveyItem> {
    const [item] = await db.insert(locationSurveyItems).values(insertItem).returning();
    return item;
  }

  async updateLocationSurveyItem(id: string, insertItem: Partial<InsertLocationSurveyItem>): Promise<LocationSurveyItem | undefined> {
    const [item] = await db.update(locationSurveyItems).set(insertItem).where(eq(locationSurveyItems.id, id)).returning();
    return item || undefined;
  }

  async deleteLocationSurveyItem(id: string): Promise<void> {
    await db.delete(locationSurveyItems).where(eq(locationSurveyItems.id, id));
  }

  async reorderLocationSurveyItems(items: { id: string; order: number }[]): Promise<void> {
    await db.transaction(async (tx) => {
      for (const item of items) {
        await tx.update(locationSurveyItems)
          .set({ order: item.order })
          .where(eq(locationSurveyItems.id, item.id));
      }
    });
  }

  // Location Survey Photos
  async getLocationSurveyPhotos(surveyItemId: string): Promise<LocationSurveyPhoto[]> {
    return await db.select().from(locationSurveyPhotos)
      .where(eq(locationSurveyPhotos.surveyItemId, surveyItemId))
      .orderBy(locationSurveyPhotos.order);
  }

  async createLocationSurveyPhoto(insertPhoto: InsertLocationSurveyPhoto): Promise<LocationSurveyPhoto> {
    const [photo] = await db.insert(locationSurveyPhotos).values(insertPhoto).returning();
    return photo;
  }

  async updateLocationSurveyPhoto(id: string, insertPhoto: Partial<InsertLocationSurveyPhoto>): Promise<LocationSurveyPhoto | undefined> {
    const [photo] = await db.update(locationSurveyPhotos).set(insertPhoto).where(eq(locationSurveyPhotos.id, id)).returning();
    return photo || undefined;
  }

  async deleteLocationSurveyPhoto(id: string): Promise<void> {
    await db.delete(locationSurveyPhotos).where(eq(locationSurveyPhotos.id, id));
  }

  async reorderLocationSurveyPhotos(photos: { id: string; order: number }[]): Promise<void> {
    await db.transaction(async (tx) => {
      for (const photo of photos) {
        await tx.update(locationSurveyPhotos)
          .set({ order: photo.order })
          .where(eq(locationSurveyPhotos.id, photo.id));
      }
    });
  }

  // Custom Field Templates
  async getCustomFieldTemplates(userId: string): Promise<CustomFieldTemplate[]> {
    return await db.select().from(customFieldTemplates)
      .where(eq(customFieldTemplates.userId, userId))
      .orderBy(desc(customFieldTemplates.createdAt));
  }

  async getCustomFieldTemplate(id: string): Promise<CustomFieldTemplate | undefined> {
    const [template] = await db.select().from(customFieldTemplates).where(eq(customFieldTemplates.id, id));
    return template || undefined;
  }

  async createCustomFieldTemplate(insertTemplate: InsertCustomFieldTemplate): Promise<CustomFieldTemplate> {
    const [template] = await db.insert(customFieldTemplates).values(insertTemplate).returning();
    return template;
  }

  async updateCustomFieldTemplate(id: string, updateData: Partial<InsertCustomFieldTemplate>): Promise<CustomFieldTemplate | undefined> {
    const [template] = await db.update(customFieldTemplates)
      .set(updateData)
      .where(eq(customFieldTemplates.id, id))
      .returning();
    return template || undefined;
  }

  async deleteCustomFieldTemplate(id: string): Promise<void> {
    await db.delete(customFieldTemplates).where(eq(customFieldTemplates.id, id));
  }
}

export const storage = new DatabaseStorage();
