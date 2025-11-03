import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { db } from "./db";
import { calculateSurveyScore } from "./scoring";
import { eq } from "drizzle-orm";
import { sendUserInvitationEmail, sendSurveyNotificationEmail, sendCustomEmail, sendPasswordResetEmail, sendPasswordSetupEmail } from "./email";
import { geocodeAddress, searchAddresses } from "./geocoding";
import { analyzeSafetyPhoto, analyzeOverviewPhotos, transformFindingSentiment } from "./ai-vision";
import { requireAuth } from "./middleware";
import passport from "./auth";
import multer from "multer";
import path from "path";
import crypto from "crypto";
import bcrypt from "bcrypt";
import fs from "fs";
import { 
  insertClientSchema,
  insertContactSchema,
  insertProjectSchema,
  insertSurveyTemplateSchema,
  insertTemplateCheckSchema,
  insertSurveySchema,
  insertSurveyResponseSchema,
  insertSurveyPartySchema,
  insertDocumentTemplateSchema,
  insertTemplateSubjectSchema,
  insertTemplateSubsectionSchema,
  insertTemplateTextSchema,
  insertSurveySubsectionResponseSchema,
  insertDocumentSchema,
  insertUploadLinkSchema,
  insertScheduledSurveySchema,
  insertUserSchema,
  insertReportTemplateSchema,
  insertReportTemplateZoneSchema,
  insertReportTemplateBlockSchema,
  insertReportAssetSchema,
  insertAiFeedbackSchema,
  contacts,
  insertLocationTemplateSchema,
  insertLocationTemplateItemSchema,
  insertLocationSurveySchema,
  insertLocationSurveyItemSchema,
  insertLocationSurveyPhotoSchema,
} from "@shared/schema";
import { z } from "zod";

/**
 * Get the application URL based on the current environment
 * - Development: Uses REPLIT_DEV_DOMAIN (.replit.dev)
 * - Published: Uses REPLIT_DOMAINS (.replit.app)
 * - Fallback: localhost:5000
 */
export function getAppUrl(): string {
  // Check if running in published Replit environment
  if (process.env.REPLIT_DEPLOYMENT === '1' && process.env.REPLIT_DOMAINS) {
    // REPLIT_DOMAINS is a comma-separated list, take the first one
    const domains = process.env.REPLIT_DOMAINS.split(',');
    return `https://${domains[0].trim()}`;
  }
  
  // Check if running in development Replit environment
  if (process.env.REPLIT_DEV_DOMAIN) {
    return `https://${process.env.REPLIT_DEV_DOMAIN}`;
  }
  
  // Fallback to localhost for local development
  return 'http://localhost:5000';
}

// Configure multer for file uploads
const upload = multer({
  storage: multer.diskStorage({
    destination: "uploads/",
    filename: (_req, file, cb) => {
      const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
      cb(null, file.fieldname + "-" + uniqueSuffix + path.extname(file.originalname));
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
});

// Configure multer for report template assets
const reportAssetUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      try {
        const templateId = req.params.id || 'default';
        const dir = `uploads/report-templates/${templateId}`;
        // Create directory if it doesn't exist
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
      } catch (error) {
        console.error("Error creating upload directory:", error);
        cb(error as Error, '');
      }
    },
    filename: (_req, file, cb) => {
      const uniqueSuffix = Date.now() + "-" + crypto.randomBytes(6).toString('hex');
      cb(null, uniqueSuffix + path.extname(file.originalname));
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (_req, file, cb) => {
    // Only allow image files
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed') as any, false);
    }
  },
});

// Helper function to check if a date is a weekday
function isWeekday(date: Date): boolean {
  const day = date.getDay();
  return day !== 0 && day !== 6; // 0 = Sunday, 6 = Saturday
}

// Helper function to get next weekday
function getNextWeekday(date: Date): Date {
  const nextDate = new Date(date);
  do {
    nextDate.setDate(nextDate.getDate() + 1);
  } while (!isWeekday(nextDate));
  return nextDate;
}

// Helper function to generate scheduled survey dates
function generateScheduledDates(
  startDate: Date,
  endDate: Date,
  scheduleType: string,
  scheduleCount?: number | null
): Date[] {
  const dates: Date[] = [];
  
  if (!startDate || !endDate || scheduleType === "none") {
    return dates;
  }

  // Ensure start date is a weekday
  let currentDate = new Date(startDate);
  if (!isWeekday(currentDate)) {
    currentDate = getNextWeekday(currentDate);
  }

  const end = new Date(endDate);

  if (scheduleType === "fixed" && scheduleCount && scheduleCount > 0) {
    // For a single report, just use the start date
    if (scheduleCount === 1) {
      dates.push(new Date(currentDate));
    } else {
      // Calculate total weekdays between start and end
      let weekdaysCount = 0;
      let tempDate = new Date(currentDate);
      while (tempDate <= end) {
        if (isWeekday(tempDate)) {
          weekdaysCount++;
        }
        tempDate.setDate(tempDate.getDate() + 1);
      }
      
      // If we don't have enough weekdays, use all available weekdays
      if (weekdaysCount <= scheduleCount) {
        let tempDate = new Date(currentDate);
        while (tempDate <= end && dates.length < scheduleCount) {
          if (isWeekday(tempDate)) {
            dates.push(new Date(tempDate));
          }
          tempDate.setDate(tempDate.getDate() + 1);
        }
      } else {
        // Distribute evenly across weekdays
        const interval = Math.floor((weekdaysCount - 1) / (scheduleCount - 1));
        let weekdayCounter = 0;
        
        dates.push(new Date(currentDate)); // Add first date
        let tempDate = new Date(currentDate);
        
        for (let i = 1; i < scheduleCount - 1; i++) {
          // Skip to next scheduled weekday
          let targetWeekday = (i * interval);
          weekdayCounter = 0;
          tempDate = new Date(currentDate);
          
          while (weekdayCounter < targetWeekday && tempDate <= end) {
            tempDate.setDate(tempDate.getDate() + 1);
            if (isWeekday(tempDate)) {
              weekdayCounter++;
            }
          }
          
          if (tempDate <= end) {
            dates.push(new Date(tempDate));
          }
        }
        
        // Add the last date at the end (or closest weekday before end)
        let lastDate = new Date(end);
        if (!isWeekday(lastDate)) {
          // Go back to find previous weekday
          while (!isWeekday(lastDate) && lastDate > currentDate) {
            lastDate.setDate(lastDate.getDate() - 1);
          }
        }
        if (lastDate > currentDate && dates.length < scheduleCount) {
          dates.push(new Date(lastDate));
        }
      }
    }
  } else {
    // For weekly, biweekly, monthly schedules
    let daysToAdd = 7; // Default to weekly
    if (scheduleType === "biweekly") {
      daysToAdd = 14;
    } else if (scheduleType === "monthly") {
      daysToAdd = 30; // Approximate month
    }

    while (currentDate <= end) {
      dates.push(new Date(currentDate));
      
      // Add the interval
      let nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + daysToAdd);
      
      // Ensure next date is a weekday
      if (!isWeekday(nextDate)) {
        nextDate = getNextWeekday(nextDate);
      }
      
      currentDate = nextDate;
    }
  }

  return dates;
}

export async function registerRoutes(app: Express): Promise<Server> {
  // =====================
  // Authentication Routes
  // =====================
  
  // Login
  app.post("/api/auth/login", (req, res, next) => {
    passport.authenticate("local", (err: any, user: any, info: any) => {
      if (err) {
        return res.status(500).json({ message: "Authentication error" });
      }
      if (!user) {
        return res.status(401).json({ message: info?.message || "Invalid email or password" });
      }
      req.logIn(user, (err) => {
        if (err) {
          return res.status(500).json({ message: "Login failed" });
        }
        
        // Extend session duration if "Remember Me" is checked
        const rememberMe = req.body.rememberMe === true;
        if (rememberMe && req.session.cookie) {
          // Extend session to 30 days for "Remember Me"
          req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000; // 30 days
          
          // Explicitly save the session to persist the maxAge change, then respond
          req.session.save((saveErr) => {
            if (saveErr) {
              console.error("[AUTH] Failed to save session with remember me:", saveErr);
              return res.status(500).json({ message: "Failed to persist session" });
            }
            res.json({ user });
          });
        } else {
          // No remember me, respond immediately
          res.json({ user });
        }
      });
    })(req, res, next);
  });

  // Logout
  app.post("/api/auth/logout", (req, res) => {
    req.logout((err) => {
      if (err) {
        return res.status(500).json({ message: "Logout failed" });
      }
      res.json({ message: "Logged out successfully" });
    });
  });

  // Get current user
  app.get("/api/auth/me", (req, res) => {
    if (req.isAuthenticated()) {
      res.json({ user: req.user });
    } else {
      res.status(401).json({ message: "Not authenticated" });
    }
  });

  // Forgot password - generate reset token and send email
  app.post("/api/auth/forgot-password", async (req, res) => {
    try {
      const { email } = req.body;
      
      if (!email) {
        return res.status(400).json({ message: "Email is required" });
      }

      const user = await storage.getUserByEmail(email.toLowerCase());
      
      // Don't reveal if email exists or not (security best practice)
      if (!user) {
        return res.json({ message: "If an account exists with that email, a password reset link has been sent." });
      }

      // Generate reset token
      const resetToken = crypto.randomBytes(32).toString("hex");
      const resetExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

      // Save token to database
      await storage.updateUser(user.id, {
        passwordResetToken: resetToken,
        passwordResetExpires: resetExpires,
      });

      // Send reset email
      const appUrl = getAppUrl();
      const resetUrl = `${appUrl}/reset-password/${resetToken}`;

      // We'll implement this email template later
      await sendPasswordResetEmail(user.email, user.name, resetUrl);

      res.json({ message: "If an account exists with that email, a password reset link has been sent." });
    } catch (error) {
      console.error("Forgot password error:", error);
      res.status(500).json({ message: "Failed to process request" });
    }
  });

  // Reset password with token
  app.post("/api/auth/reset-password", async (req, res) => {
    try {
      const { token, password } = req.body;

      if (!token || !password) {
        return res.status(400).json({ message: "Token and password are required" });
      }

      if (password.length < 8) {
        return res.status(400).json({ message: "Password must be at least 8 characters long" });
      }

      // Find user by reset token
      const users = await storage.getUsers();
      const user = users.find(
        (u) => u.passwordResetToken === token && 
               u.passwordResetExpires && 
               new Date(u.passwordResetExpires) > new Date()
      );

      if (!user) {
        return res.status(400).json({ message: "Invalid or expired reset token" });
      }

      // Hash new password
      const passwordHash = await bcrypt.hash(password, 10);

      // Update password and clear reset token
      await storage.updateUser(user.id, {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpires: null,
      });

      res.json({ message: "Password has been reset successfully" });
    } catch (error) {
      console.error("Reset password error:", error);
      res.status(500).json({ message: "Failed to reset password" });
    }
  });

  // Setup password with token (for new user invitations)
  app.post("/api/auth/setup-password/:token", async (req, res) => {
    try {
      const { token } = req.params;
      const { password } = req.body;

      if (!password) {
        return res.status(400).json({ message: "Password is required" });
      }

      if (password.length < 8) {
        return res.status(400).json({ message: "Password must be at least 8 characters long" });
      }

      // Find user by reset token (reusing same field for initial setup)
      const users = await storage.getUsers();
      const user = users.find(
        (u) => u.passwordResetToken === token && 
               u.passwordResetExpires && 
               new Date(u.passwordResetExpires) > new Date()
      );

      if (!user) {
        return res.status(400).json({ message: "Invalid or expired setup link" });
      }

      // Hash password
      const passwordHash = await bcrypt.hash(password, 10);

      // Update password, clear token, and update invitation status
      await storage.updateUser(user.id, {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpires: null,
        invitationStatus: "accepted",
      });

      res.json({ message: "Password has been set successfully. You can now log in." });
    } catch (error) {
      console.error("Setup password error:", error);
      res.status(500).json({ message: "Failed to set password" });
    }
  });

  // =====================
  // Protected Routes (require authentication)
  // =====================
  
  // Statistics
  app.get("/api/stats", requireAuth, async (_req, res) => {
    try {
      const stats = await storage.getStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch statistics" });
    }
  });

  // Clients
  app.get("/api/clients", async (_req, res) => {
    try {
      const clients = await storage.getClients();
      res.json(clients);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch clients" });
    }
  });

  app.get("/api/clients/:id", async (req, res) => {
    try {
      const client = await storage.getClient(req.params.id);
      if (!client) {
        return res.status(404).json({ error: "Client not found" });
      }
      res.json(client);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch client" });
    }
  });

  app.post("/api/clients", async (req, res) => {
    try {
      const data = insertClientSchema.parse(req.body);
      const client = await storage.createClient(data);
      res.status(201).json(client);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create client" });
    }
  });

  app.patch("/api/clients/:id", async (req, res) => {
    try {
      const data = insertClientSchema.parse(req.body);
      const client = await storage.updateClient(req.params.id, data);
      if (!client) {
        return res.status(404).json({ error: "Client not found" });
      }
      res.json(client);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update client" });
    }
  });

  app.delete("/api/clients/:id", async (req, res) => {
    try {
      await storage.deleteClient(req.params.id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete client" });
    }
  });

  // Contacts with client relations
  app.get("/api/contacts", async (req, res) => {
    try {
      // Parse pagination parameters with proper validation
      const pageParam = req.query.page as string;
      const limitParam = req.query.limit as string;
      const projectId = req.query.projectId as string | undefined;
      
      let page = 1;
      let limit = 50;
      
      // If page is provided, validate it
      if (pageParam !== undefined) {
        const parsedPage = parseInt(pageParam, 10);
        if (isNaN(parsedPage) || !Number.isInteger(Number(pageParam))) {
          return res.status(400).json({ error: "Page must be a valid integer" });
        }
        page = parsedPage;
      }
      
      // If limit is provided, validate it
      if (limitParam !== undefined) {
        const parsedLimit = parseInt(limitParam, 10);
        if (isNaN(parsedLimit) || !Number.isInteger(Number(limitParam))) {
          return res.status(400).json({ error: "Limit must be a valid integer" });
        }
        limit = parsedLimit;
      }
      
      // Range validation
      if (page < 1 || page > 10000) {
        return res.status(400).json({ error: "Page must be between 1 and 10000" });
      }
      if (limit < 1 || limit > 100) {
        return res.status(400).json({ error: "Limit must be between 1 and 100" });
      }
      
      // If projectId is provided, use project-filtered query
      let contacts, total, totalPages;
      if (projectId) {
        const result = await storage.getContactsByProject(projectId, page, limit);
        contacts = result.data;
        total = result.total;
        totalPages = result.totalPages;
      } else {
        const result = await storage.getContacts(page, limit);
        contacts = result.data;
        total = result.total;
        totalPages = result.totalPages;
      }
      
      const clients = await storage.getClients();
      const clientMap = new Map(clients.map(c => [c.id, c]));
      
      const contactsWithClient = contacts.map(contact => ({
        ...contact,
        client: contact.clientId ? clientMap.get(contact.clientId) : undefined,
      }));
      
      res.json({
        data: contactsWithClient,
        total,
        page,
        limit,
        totalPages
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch contacts" });
    }
  });

  app.get("/api/contacts/:id", async (req, res) => {
    try {
      const contact = await storage.getContact(req.params.id);
      if (!contact) {
        return res.status(404).json({ error: "Contact not found" });
      }
      res.json(contact);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch contact" });
    }
  });

  app.post("/api/contacts", async (req, res) => {
    try {
      const data = insertContactSchema.parse(req.body);
      
      // Check for duplicate email if email is provided
      if (data.email) {
        const existingContacts = await db
          .select()
          .from(contacts)
          .where(eq(contacts.email, data.email))
          .limit(1);
        
        if (existingContacts.length > 0) {
          return res.status(409).json({ 
            error: "A contact with this email already exists",
            contact: existingContacts[0]
          });
        }
      }
      
      const contact = await storage.createContact(data);
      res.status(201).json(contact);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error creating contact:", error);
      res.status(500).json({ error: "Failed to create contact" });
    }
  });

  app.patch("/api/contacts/:id", async (req, res) => {
    try {
      const data = insertContactSchema.parse(req.body);
      const contact = await storage.updateContact(req.params.id, data);
      if (!contact) {
        return res.status(404).json({ error: "Contact not found" });
      }
      res.json(contact);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update contact" });
    }
  });

  app.delete("/api/contacts/:id", async (req, res) => {
    try {
      await storage.deleteContact(req.params.id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete contact" });
    }
  });

  app.post("/api/contacts/import", async (req, res) => {
    try {
      const { contacts } = req.body;
      
      if (!Array.isArray(contacts)) {
        return res.status(400).json({ error: "Contacts must be an array" });
      }

      // Validate each contact
      const validatedContacts = contacts.map(contact => 
        insertContactSchema.parse(contact)
      );

      const result = await storage.importContacts(validatedContacts);
      
      // Return appropriate HTTP status code
      if (result.failed > 0) {
        // If all failed, return 409 (Conflict) for duplicates or 400 for other errors
        const isDuplicateError = result.errors.some(e => e.toLowerCase().includes('duplicate'));
        return res.status(isDuplicateError ? 409 : 400).json(result);
      }
      
      res.json(result);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to import contacts" });
    }
  });

  // Check for duplicate contacts
  app.post("/api/contacts/check-duplicates", async (req, res) => {
    try {
      const { name, email, phone, excludeId } = req.body;
      
      if (!name && !email && !phone) {
        return res.status(400).json({ error: "At least one field (name, email, or phone) is required" });
      }

      // Helper: Calculate Levenshtein distance for fuzzy matching
      const levenshteinDistance = (a: string, b: string): number => {
        const matrix: number[][] = [];
        const aLen = a.length;
        const bLen = b.length;

        for (let i = 0; i <= bLen; i++) {
          matrix[i] = [i];
        }

        for (let j = 0; j <= aLen; j++) {
          matrix[0][j] = j;
        }

        for (let i = 1; i <= bLen; i++) {
          for (let j = 1; j <= aLen; j++) {
            if (b.charAt(i - 1) === a.charAt(j - 1)) {
              matrix[i][j] = matrix[i - 1][j - 1];
            } else {
              matrix[i][j] = Math.min(
                matrix[i - 1][j - 1] + 1,
                matrix[i][j - 1] + 1,
                matrix[i - 1][j] + 1
              );
            }
          }
        }

        return matrix[bLen][aLen];
      };

      // Helper: Calculate similarity percentage
      const similarityScore = (str1: string, str2: string): number => {
        const longer = str1.length > str2.length ? str1 : str2;
        const shorter = str1.length > str2.length ? str2 : str1;
        const distance = levenshteinDistance(longer.toLowerCase(), shorter.toLowerCase());
        const maxLength = longer.length;
        if (maxLength === 0) return 100;
        return ((maxLength - distance) / maxLength) * 100;
      };

      const { data: allContacts } = await storage.getContacts(1, 10000); // Get up to 10k contacts for duplicate check
      const duplicates: Array<{
        contact: any;
        matchType: 'name' | 'email' | 'phone';
        similarity: number;
      }> = [];

      for (const contact of allContacts) {
        // Skip the contact being edited
        if (excludeId && contact.id === excludeId) {
          continue;
        }

        let matched = false;
        let matchType: 'name' | 'email' | 'phone' = 'name';
        let similarity = 0;

        // Check exact email match
        if (email && contact.email && 
            email.toLowerCase().trim() === contact.email.toLowerCase().trim()) {
          matched = true;
          matchType = 'email';
          similarity = 100;
        }

        // Check exact phone match
        if (phone && contact.phone && 
            phone.replace(/\D/g, '') === contact.phone.replace(/\D/g, '')) {
          matched = true;
          matchType = 'phone';
          similarity = 100;
        }

        // Check fuzzy name match (only if name similarity > 70%)
        if (name && contact.name && name.trim().length >= 3) {
          const nameSimilarity = similarityScore(name, contact.name);
          if (nameSimilarity >= 70) {
            matched = true;
            matchType = 'name';
            similarity = Math.max(similarity, nameSimilarity);
          }
        }

        if (matched) {
          duplicates.push({
            contact,
            matchType,
            similarity: Math.round(similarity),
          });
        }
      }

      // Sort by similarity (highest first)
      duplicates.sort((a, b) => b.similarity - a.similarity);

      // Return top 5 matches
      res.json(duplicates.slice(0, 5));
    } catch (error) {
      console.error("Failed to check duplicates:", error);
      res.status(500).json({ error: "Failed to check duplicates" });
    }
  });

  // Projects with client and template relations
  app.get("/api/projects", async (req, res) => {
    try {
      // Parse pagination parameters with proper validation
      const pageParam = req.query.page as string;
      const limitParam = req.query.limit as string;
      
      let page = 1;
      let limit = 50;
      
      // If page is provided, validate it
      if (pageParam !== undefined) {
        const parsedPage = parseInt(pageParam, 10);
        if (isNaN(parsedPage) || !Number.isInteger(Number(pageParam))) {
          return res.status(400).json({ error: "Page must be a valid integer" });
        }
        page = parsedPage;
      }
      
      // If limit is provided, validate it
      if (limitParam !== undefined) {
        const parsedLimit = parseInt(limitParam, 10);
        if (isNaN(parsedLimit) || !Number.isInteger(Number(limitParam))) {
          return res.status(400).json({ error: "Limit must be a valid integer" });
        }
        limit = parsedLimit;
      }
      
      // Range validation
      if (page < 1 || page > 10000) {
        return res.status(400).json({ error: "Page must be between 1 and 10000" });
      }
      if (limit < 1 || limit > 100) {
        return res.status(400).json({ error: "Limit must be between 1 and 100" });
      }
      
      const { data: projects, total, totalPages } = await storage.getProjects(page, limit);
      const clients = await storage.getClients();
      const templates = await storage.getTemplates();
      const aiDomains = await storage.getAiDomains();
      
      const clientMap = new Map(clients.map(c => [c.id, c]));
      const templateMap = new Map(templates.map(t => [t.id, t]));
      const aiDomainMap = new Map(aiDomains.map(d => [d.id, d]));
      
      const projectsWithRelations = projects.map(project => {
        const client = project.clientId ? clientMap.get(project.clientId) : undefined;
        return {
          ...project,
          client,
          template: client?.templateId ? templateMap.get(client.templateId) : undefined,
          aiDomain: project.aiDomainId ? aiDomainMap.get(project.aiDomainId) : undefined,
        };
      });
      
      res.json({
        data: projectsWithRelations,
        total,
        page,
        limit,
        totalPages
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch projects" });
    }
  });

  // Get all projects without pagination (for mapping/lookup purposes)
  app.get("/api/projects/all", async (req, res) => {
    try {
      const { data: projects } = await storage.getProjects(1, 10000);
      const clients = await storage.getClients();
      const templates = await storage.getTemplates();
      const aiDomains = await storage.getAiDomains();
      
      const clientMap = new Map(clients.map(c => [c.id, c]));
      const templateMap = new Map(templates.map(t => [t.id, t]));
      const aiDomainMap = new Map(aiDomains.map(d => [d.id, d]));
      
      const projectsWithRelations = projects.map(project => {
        const client = project.clientId ? clientMap.get(project.clientId) : undefined;
        return {
          ...project,
          client,
          template: client?.templateId ? templateMap.get(client.templateId) : undefined,
          aiDomain: project.aiDomainId ? aiDomainMap.get(project.aiDomainId) : undefined,
        };
      });
      
      res.json(projectsWithRelations);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch all projects" });
    }
  });

  app.get("/api/projects/:id", async (req, res) => {
    try {
      const project = await storage.getProject(req.params.id);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }
      
      // Include client relationship with template info
      const clients = await storage.getClients();
      const templates = await storage.getTemplates();
      const aiDomains = await storage.getAiDomains();
      
      const client = project.clientId ? clients.find(c => c.id === project.clientId) : undefined;
      const template = client?.templateId ? templates.find(t => t.id === client.templateId) : undefined;
      const aiDomain = project.aiDomainId ? aiDomains.find(d => d.id === project.aiDomainId) : undefined;
      
      res.json({
        ...project,
        client,
        template,
        aiDomain,
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch project" });
    }
  });

  app.post("/api/projects", async (req, res) => {
    try {
      const data = insertProjectSchema.parse(req.body);
      
      // Verify client exists
      const client = await storage.getClient(data.clientId);
      if (!client) {
        return res.status(400).json({ error: "Invalid client ID" });
      }
      
      // Automatically geocode address if provided and coordinates are missing
      if (data.address && (!data.latitude || !data.longitude)) {
        const coords = await geocodeAddress(data.address);
        if (coords) {
          data.latitude = coords.latitude;
          data.longitude = coords.longitude;
        }
      }
      
      const project = await storage.createProject(data);
      
      // Generate scheduled surveys if scheduling is configured and client has a template
      if (
        data.scheduleType && 
        data.scheduleType !== "none" && 
        data.startDate && 
        data.endDate && 
        client.templateId
      ) {
        const scheduledDates = generateScheduledDates(
          new Date(data.startDate),
          new Date(data.endDate),
          data.scheduleType,
          data.scheduleCount
        );
        
        // Create scheduled surveys for each date
        for (const scheduledDate of scheduledDates) {
          await storage.createScheduledSurvey({
            templateId: client.templateId,
            clientId: data.clientId,
            projectId: project.id,
            scheduledDate,
            status: "pending",
          });
        }
      }
      
      // Generate VGP scheduled survey if enabled
      if (data.vgpEnabled && data.vgpDate && client.templateId) {
        await storage.createScheduledSurvey({
          templateId: client.templateId,
          clientId: data.clientId,
          projectId: project.id,
          scheduledDate: new Date(data.vgpDate),
          status: "pending",
        });
      }
      
      res.status(201).json(project);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create project" });
    }
  });

  app.patch("/api/projects/:id", async (req, res) => {
    try {
      const data = insertProjectSchema.partial().parse(req.body);
      
      // Get existing project to compare schedule settings
      const existingProject = await storage.getProject(req.params.id);
      if (!existingProject) {
        return res.status(404).json({ error: "Project not found" });
      }
      
      // Verify client exists if being updated
      if (data.clientId) {
        const client = await storage.getClient(data.clientId);
        if (!client) {
          return res.status(400).json({ error: "Invalid client ID" });
        }
      }
      
      // Automatically geocode address if it's being updated
      if (data.address !== undefined && data.address !== null) {
        const coords = await geocodeAddress(data.address);
        if (coords) {
          data.latitude = coords.latitude;
          data.longitude = coords.longitude;
        } else {
          // Clear coordinates if geocoding fails
          data.latitude = undefined;
          data.longitude = undefined;
        }
      }
      
      const project = await storage.updateProject(req.params.id, data);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }
      
      // Check if schedule settings changed
      const scheduleChanged = 
        (data.scheduleType !== undefined && data.scheduleType !== existingProject.scheduleType) ||
        (data.startDate !== undefined) ||
        (data.endDate !== undefined) ||
        (data.scheduleCount !== undefined);
      
      // Check if VGP settings changed
      const vgpChanged =
        (data.vgpEnabled !== undefined && data.vgpEnabled !== existingProject.vgpEnabled) ||
        (data.vgpDate !== undefined);
      
      // If schedule settings or VGP settings changed, regenerate all surveys
      if (scheduleChanged || vgpChanged) {
        // Delete all scheduled surveys for this project in one operation
        await storage.deleteScheduledSurveysByProject(req.params.id);
        
        // Get the client to access its template
        const client = await storage.getClient(project.clientId);
        
        if (client?.templateId) {
          // Always regenerate regular scheduled surveys if they exist
          if (project.scheduleType && project.scheduleType !== "none" && 
              project.startDate && project.endDate) {
            
            const scheduledDates = generateScheduledDates(
              new Date(project.startDate),
              new Date(project.endDate),
              project.scheduleType,
              project.scheduleCount
            );
            
            // Create all scheduled surveys
            for (const scheduledDate of scheduledDates) {
              await storage.createScheduledSurvey({
                templateId: client.templateId,
                clientId: project.clientId,
                projectId: project.id,
                scheduledDate,
                status: "pending",
              });
            }
          }
          
          // Always regenerate VGP scheduled survey if enabled
          if (project.vgpEnabled && project.vgpDate) {
            await storage.createScheduledSurvey({
              templateId: client.templateId,
              clientId: project.clientId,
              projectId: project.id,
              scheduledDate: new Date(project.vgpDate),
              status: "pending",
            });
          }
        }
      }
      
      res.json(project);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update project" });
    }
  });

  app.delete("/api/projects/:id", async (req, res) => {
    try {
      await storage.deleteProject(req.params.id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete project" });
    }
  });

  // Bulk geocode all projects with addresses but missing coordinates
  app.post("/api/projects/geocode-all", async (req, res) => {
    try {
      const { data: projects } = await storage.getProjects(1, 10000); // Get all projects
      const projectsToGeocode = projects.filter(
        p => p.address && (!p.latitude || !p.longitude)
      );
      
      let successCount = 0;
      let failureCount = 0;
      
      for (const project of projectsToGeocode) {
        const coords = await geocodeAddress(project.address!);
        if (coords) {
          await storage.updateProject(project.id, {
            latitude: coords.latitude,
            longitude: coords.longitude,
          });
          successCount++;
        } else {
          failureCount++;
        }
      }
      
      res.json({
        total: projectsToGeocode.length,
        success: successCount,
        failed: failureCount,
        message: `Geocoded ${successCount} projects successfully${failureCount > 0 ? `, ${failureCount} failed` : ''}`
      });
    } catch (error) {
      console.error("Bulk geocoding error:", error);
      res.status(500).json({ error: "Failed to geocode projects" });
    }
  });

  // Project-specific routes
  app.get("/api/projects/:id/contacts", async (req, res) => {
    try {
      const { data: projectContacts } = await storage.getContactsByProject(req.params.id, 1, 100);
      res.json(projectContacts);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch project contacts" });
    }
  });

  app.get("/api/projects/:id/surveys", async (req, res) => {
    try {
      // For project-specific surveys, fetch all and filter (small result set expected)
      const { data: surveys } = await storage.getSurveys(1, 1000); // Get up to 1000 surveys
      const projectSurveys = surveys.filter(s => s.projectId === req.params.id);
      res.json(projectSurveys);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch project surveys" });
    }
  });

  app.get("/api/projects/:id/scheduled-surveys", async (req, res) => {
    try {
      const scheduled = await storage.getScheduledSurveys();
      const projectScheduled = scheduled.filter(s => s.projectId === req.params.id);
      res.json(projectScheduled);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch project scheduled surveys" });
    }
  });

  app.get("/api/projects/:id/documents", async (req, res) => {
    try {
      const documents = await storage.getDocuments();
      const projectDocs = documents.filter(d => d.projectId === req.params.id);
      res.json(projectDocs);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch project documents" });
    }
  });

  app.post("/api/projects/:id/request-document", async (req, res) => {
    try {
      const { templateId } = req.body;
      
      if (!templateId) {
        return res.status(400).json({ error: "Template ID is required" });
      }

      // Fetch project details
      const project = await storage.getProject(req.params.id);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }

      // Fetch client details
      const client = await storage.getClient(project.clientId);
      if (!client) {
        return res.status(404).json({ error: "Client not found" });
      }

      // Fetch document template
      const template = await storage.getDocumentTemplate(templateId);
      if (!template) {
        return res.status(404).json({ error: "Document template not found" });
      }

      if (!template.isRequestable) {
        return res.status(400).json({ error: "This template is not requestable" });
      }

      // Fetch project contacts
      const { data: projectContacts } = await storage.getContactsByProject(req.params.id, 1, 100);
      
      // If no project contacts, use client email
      const recipientEmail = projectContacts.length > 0 
        ? projectContacts[0].email 
        : client.email;

      if (!recipientEmail) {
        return res.status(400).json({ error: "No email address found for client or project contacts" });
      }

      // Send email using Resend
      const { Resend } = await import("resend");
      const resend = new Resend(process.env.RESEND_API_KEY);

      const emailSubject = `Document Request: ${template.name}`;
      const emailContent = `
        <h2>Document Request</h2>
        <p>Dear Client,</p>
        <p>We kindly request that you provide the following document for project <strong>${project.name}</strong>:</p>
        <p><strong>Document:</strong> ${template.name}</p>
        ${template.content ? `<p>${template.content}</p>` : ''}
        <p>Please submit this document at your earliest convenience.</p>
        <p>Thank you for your cooperation.</p>
      `;

      await resend.emails.send({
        from: process.env.FROM_EMAIL || "SafetyPro <onboarding@resend.dev>",
        to: recipientEmail,
        subject: emailSubject,
        html: emailContent,
      });

      res.json({ message: "Document request sent successfully" });
    } catch (error) {
      console.error("Error sending document request:", error);
      res.status(500).json({ error: "Failed to send document request" });
    }
  });

  // Survey Templates with checks
  app.get("/api/templates", async (_req, res) => {
    try {
      const templates = await storage.getTemplates();
      const templatesWithChecks = await Promise.all(
        templates.map(async (template) => {
          const checks = await storage.getTemplateChecks(template.id);
          return { ...template, checks };
        })
      );
      res.json(templatesWithChecks);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch templates" });
    }
  });

  app.get("/api/templates/:id", async (req, res) => {
    try {
      const template = await storage.getTemplate(req.params.id);
      if (!template) {
        return res.status(404).json({ error: "Template not found" });
      }
      res.json(template);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch template" });
    }
  });

  // Get template with full structure (subjects -> subsections -> texts)
  app.get("/api/templates/:id/with-structure", async (req, res) => {
    try {
      const template = await storage.getTemplate(req.params.id);
      if (!template) {
        return res.status(404).json({ error: "Template not found" });
      }

      const subjects = await storage.getTemplateSubjects(template.id);
      
      // For each subject, fetch subsections and texts
      const subjectsWithData = await Promise.all(
        subjects.map(async (subject) => {
          const subsections = await storage.getTemplateSubsections(subject.id);
          
          const subsectionsWithData = await Promise.all(
            subsections.map(async (subsection) => {
              const texts = await storage.getTemplateTexts(subsection.id);
              return { ...subsection, texts };
            })
          );
          
          return { ...subject, subsections: subsectionsWithData };
        })
      );

      res.json({
        template,
        subjects: subjectsWithData,
      });
    } catch (error) {
      console.error("Error fetching template with structure:", error);
      res.status(500).json({ error: "Failed to fetch template structure" });
    }
  });

  app.post("/api/templates", async (req, res) => {
    try {
      const data = insertSurveyTemplateSchema.parse(req.body);
      const template = await storage.createTemplate(data);
      res.status(201).json(template);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create template" });
    }
  });

  app.patch("/api/templates/:id", async (req, res) => {
    try {
      const data = insertSurveyTemplateSchema.parse(req.body);
      const template = await storage.updateTemplate(req.params.id, data);
      if (!template) {
        return res.status(404).json({ error: "Template not found" });
      }
      res.json(template);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update template" });
    }
  });

  app.delete("/api/templates/:id", async (req, res) => {
    try {
      await storage.deleteTemplate(req.params.id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete template" });
    }
  });

  // Template Checks
  app.get("/api/templates/:id/checks", async (req, res) => {
    try {
      const checks = await storage.getTemplateChecks(req.params.id);
      res.json(checks);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch template checks" });
    }
  });

  app.post("/api/templates/:id/checks", async (req, res) => {
    try {
      const checksSchema = z.object({ checks: z.array(insertTemplateCheckSchema) });
      const { checks } = checksSchema.parse(req.body);
      const savedChecks = await storage.saveTemplateChecks(req.params.id, checks);
      res.json(savedChecks);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to save template checks" });
    }
  });

  // Template Subjects (Hierarchical: Level 1)
  app.get("/api/templates/:id/subjects", async (req, res) => {
    try {
      const subjects = await storage.getTemplateSubjects(req.params.id);
      res.json(subjects);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch template subjects" });
    }
  });

  app.post("/api/subjects", async (req, res) => {
    try {
      const data = insertTemplateSubjectSchema.parse(req.body);
      const subject = await storage.createTemplateSubject(data);
      res.status(201).json(subject);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create subject" });
    }
  });

  app.patch("/api/subjects/:id", async (req, res) => {
    try {
      const data = insertTemplateSubjectSchema.partial().parse(req.body);
      const subject = await storage.updateTemplateSubject(req.params.id, data);
      if (!subject) {
        return res.status(404).json({ error: "Subject not found" });
      }
      res.json(subject);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update subject" });
    }
  });

  app.delete("/api/subjects/:id", async (req, res) => {
    try {
      await storage.deleteTemplateSubject(req.params.id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete subject" });
    }
  });

  // Template Subsections (Hierarchical: Level 2)
  app.get("/api/subjects/:id/subsections", async (req, res) => {
    try {
      const subsections = await storage.getTemplateSubsections(req.params.id);
      res.json(subsections);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch subsections" });
    }
  });

  app.post("/api/subsections", async (req, res) => {
    try {
      const data = insertTemplateSubsectionSchema.parse(req.body);
      const subsection = await storage.createTemplateSubsection(data);
      res.status(201).json(subsection);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create subsection" });
    }
  });

  app.patch("/api/subsections/:id", async (req, res) => {
    try {
      const data = insertTemplateSubsectionSchema.partial().parse(req.body);
      const subsection = await storage.updateTemplateSubsection(req.params.id, data);
      if (!subsection) {
        return res.status(404).json({ error: "Subsection not found" });
      }
      res.json(subsection);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update subsection" });
    }
  });

  app.delete("/api/subsections/:id", async (req, res) => {
    try {
      await storage.deleteTemplateSubsection(req.params.id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete subsection" });
    }
  });

  // Template Texts (Hierarchical: Level 3 - Selectable texts)
  app.get("/api/subsections/:id/texts", async (req, res) => {
    try {
      const texts = await storage.getTemplateTexts(req.params.id);
      res.json(texts);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch texts" });
    }
  });

  app.post("/api/texts", async (req, res) => {
    try {
      const data = insertTemplateTextSchema.parse(req.body);
      const text = await storage.createTemplateText(data);
      res.status(201).json(text);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create text" });
    }
  });

  app.patch("/api/texts/:id", async (req, res) => {
    try {
      const data = insertTemplateTextSchema.partial().parse(req.body);
      const text = await storage.updateTemplateText(req.params.id, data);
      if (!text) {
        return res.status(404).json({ error: "Text not found" });
      }
      res.json(text);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update text" });
    }
  });

  app.delete("/api/texts/:id", async (req, res) => {
    try {
      await storage.deleteTemplateText(req.params.id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete text" });
    }
  });

  // Surveys with relations
  app.get("/api/surveys", async (req, res) => {
    try {
      // Parse pagination parameters with proper validation
      const pageParam = req.query.page as string;
      const limitParam = req.query.limit as string;
      
      let page = 1;
      let limit = 50;
      
      // If page is provided, validate it
      if (pageParam !== undefined) {
        const parsedPage = parseInt(pageParam, 10);
        if (isNaN(parsedPage) || !Number.isInteger(Number(pageParam))) {
          return res.status(400).json({ error: "Page must be a valid integer" });
        }
        page = parsedPage;
      }
      
      // If limit is provided, validate it
      if (limitParam !== undefined) {
        const parsedLimit = parseInt(limitParam, 10);
        if (isNaN(parsedLimit) || !Number.isInteger(Number(limitParam))) {
          return res.status(400).json({ error: "Limit must be a valid integer" });
        }
        limit = parsedLimit;
      }
      
      // Range validation
      if (page < 1 || page > 10000) {
        return res.status(400).json({ error: "Page must be between 1 and 10000" });
      }
      if (limit < 1 || limit > 100) {
        return res.status(400).json({ error: "Limit must be between 1 and 100" });
      }
      
      const { data: surveys, total, totalPages } = await storage.getSurveys(page, limit);
      const clients = await storage.getClients();
      const templates = await storage.getTemplates();
      const { data: projects } = await storage.getProjects(1, 10000); // Get all projects for mapping
      const clientMap = new Map(clients.map(c => [c.id, c]));
      const templateMap = new Map(templates.map(t => [t.id, t]));
      const projectMap = new Map(projects.map(p => [p.id, p]));
      
      const surveysWithRelations = surveys.map(survey => ({
        ...survey,
        client: survey.clientId ? clientMap.get(survey.clientId) : undefined,
        template: templateMap.get(survey.templateId),
        project: projectMap.get(survey.projectId),
      }));
      
      res.json({
        data: surveysWithRelations,
        total,
        page,
        limit,
        totalPages
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch surveys" });
    }
  });

  app.get("/api/surveys/:id", async (req, res) => {
    try {
      const survey = await storage.getSurvey(req.params.id);
      if (!survey) {
        return res.status(404).json({ error: "Survey not found" });
      }
      res.json(survey);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch survey" });
    }
  });

  // Get complete survey context for report generation
  app.get("/api/surveys/:id/report-context", async (req, res) => {
    try {
      const context = await storage.getSurveyReportContext(req.params.id);
      if (!context) {
        return res.status(404).json({ error: "Survey not found" });
      }
      res.json(context);
    } catch (error) {
      console.error("Error fetching survey report context:", error);
      res.status(500).json({ error: "Failed to fetch survey report context" });
    }
  });

  app.post("/api/surveys", async (req, res) => {
    try {
      const data = insertSurveySchema.parse(req.body);
      
      // Always derive clientId from project to ensure data integrity
      if (!data.projectId) {
        return res.status(400).json({ error: "Project ID is required" });
      }
      
      const project = await storage.getProject(data.projectId);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }
      
      // Always set clientId from project, ignoring any client-provided value
      data.clientId = project.clientId;
      
      const survey = await storage.createSurvey(data);
      res.status(201).json(survey);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create survey" });
    }
  });

  app.patch("/api/surveys/:id", async (req, res) => {
    try {
      const survey = await storage.updateSurvey(req.params.id, req.body);
      if (!survey) {
        return res.status(404).json({ error: "Survey not found" });
      }
      res.json(survey);
    } catch (error) {
      res.status(500).json({ error: "Failed to update survey" });
    }
  });

  app.delete("/api/surveys/:id", async (req, res) => {
    try {
      await storage.deleteSurvey(req.params.id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete survey" });
    }
  });

  // Survey Responses
  app.get("/api/surveys/:id/responses", async (req, res) => {
    try {
      const responses = await storage.getSurveyResponses(req.params.id);
      res.json(responses);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch survey responses" });
    }
  });

  app.post("/api/surveys/:id/responses", async (req, res) => {
    try {
      const data = insertSurveyResponseSchema.parse(req.body);
      const response = await storage.createSurveyResponse(data);
      res.status(201).json(response);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create survey response" });
    }
  });

  // Survey Subsection Responses (Hierarchical)
  app.post("/api/surveys/:id/subsection-responses", async (req, res) => {
    try {
      const data = insertSurveySubsectionResponseSchema.parse(req.body);
      const response = await storage.createSurveySubsectionResponse({
        ...data,
        surveyId: req.params.id,
      } as any);
      res.status(201).json(response);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create subsection response" });
    }
  });

  app.get("/api/surveys/:id/subsection-responses", async (req, res) => {
    try {
      const responses = await storage.getSurveySubsectionResponses(req.params.id);
      res.json(responses);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch subsection responses" });
    }
  });

  // Survey Parties
  app.get("/api/surveys/:id/parties", async (req, res) => {
    try {
      const parties = await storage.getSurveyParties(req.params.id);
      res.json(parties);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch survey parties" });
    }
  });

  app.post("/api/surveys/:id/parties", async (req, res) => {
    try {
      const partiesSchema = z.object({ parties: z.array(insertSurveyPartySchema) });
      const { parties } = partiesSchema.parse(req.body);
      const savedParties = await storage.saveSurveyParties(req.params.id, parties);
      res.json(savedParties);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to save survey parties" });
    }
  });

  // Survey Completion with Scoring
  app.post("/api/surveys/:id/complete", async (req, res) => {
    try {
      const score = await calculateSurveyScore(req.params.id);
      const survey = await storage.getSurvey(req.params.id);
      res.json({ survey, score });
    } catch (error) {
      res.status(500).json({ error: "Failed to complete and score survey" });
    }
  });

  // File Upload
  app.post("/api/upload", upload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }
      
      const fileUrl = `/uploads/${req.file.filename}`;
      res.json({ url: fileUrl, filename: req.file.filename });
    } catch (error) {
      res.status(500).json({ error: "Failed to upload file" });
    }
  });

  // AI Vision Analysis for Safety Photos
  app.post("/api/ai/analyze-photo", async (req, res) => {
    try {
      const { imageBase64, subsectionName, language, aiDomainId } = req.body;
      
      if (!imageBase64) {
        return res.status(400).json({ error: "Image data is required" });
      }
      
      const aiLanguage = (language === 'fr' || language === 'nl') ? language : 'nl';
      
      console.log("[AI VISION] Analyzing photo", subsectionName ? `for ${subsectionName}` : "", `(language: ${aiLanguage}, domain: ${aiDomainId || 'default'})`);
      
      const result = await analyzeSafetyPhoto(imageBase64, subsectionName, aiLanguage, aiDomainId);
      
      console.log("[AI VISION] Analysis complete:", {
        hasViolations: result.hasViolations,
        violationCount: result.violations.length,
        language: aiLanguage,
        aiDomainId: aiDomainId || 'default'
      });
      
      res.json(result);
    } catch (error) {
      console.error("[AI VISION] Analysis failed:", error);
      res.status(500).json({ 
        error: "Failed to analyze photo",
        details: error instanceof Error ? error.message : "Unknown error"
      });
    }
  });

  // AI Transform Finding Sentiment (flip positive to negative or vice versa)
  app.post("/api/ai/transform-finding", async (req, res) => {
    try {
      const { category, description, currentIsPositive, language } = req.body;
      
      if (!category || !description || currentIsPositive === undefined) {
        return res.status(400).json({ error: "Category, description, and currentIsPositive are required" });
      }

      const aiLanguage = (language === 'fr' || language === 'nl') ? language : 'nl';
      
      console.log("[AI VISION] Transforming finding sentiment:", {
        category,
        currentIsPositive,
        language: aiLanguage
      });

      const result = await transformFindingSentiment(category, description, currentIsPositive, aiLanguage);
      
      console.log("[AI VISION] Transform complete:", {
        newIsPositive: result.isPositive,
        category: result.category
      });

      res.json(result);
    } catch (error) {
      console.error("[AI VISION] Transform failed:", error);
      res.status(500).json({ 
        error: "Failed to transform finding",
        details: error instanceof Error ? error.message : "Unknown error"
      });
    }
  });

  // Create V2 Mobile Survey
  const createSurveyV2Schema = z.object({
    projectId: z.string(),
    clientId: z.string().optional(),
    aiLanguage: z.enum(['nl', 'fr', 'both']).default('nl'),
    surveyMode: z.enum(['ai-only', 'ai-template', 'manual-template']).optional().default('ai-only'),
    templateId: z.string().optional(),
    status: z.enum(['in-progress', 'completed']).optional().default('completed'),
    globalPhotoUrl: z.string().optional(),
    contractorPhotoUrl: z.string().optional(),
    aiIntroText: z.object({ nl: z.string(), fr: z.string() }).nullable().optional(),
    noActivity: z.boolean().optional(),
    sitePhotoUrls: z.array(z.string()).default([]),
    findings: z.array(z.any()).default([]),
    sitePhotosData: z.array(z.object({
      photoUrl: z.string(),
      aiPrediction: z.array(z.object({
        category: z.string(),
        description: z.any(), // Can be string or { nl: string, fr: string }
        isPositive: z.boolean(),
        severity: z.string().optional(),
        confidence: z.number().optional(),
      })),
      selectedIndices: z.array(z.number()),
      customViolations: z.array(z.string()),
    })).optional(),
    selectedContactIds: z.array(z.string()).optional(), // Backward compatibility
    contactsPresent: z.array(z.object({ contactId: z.string(), wasPresent: z.boolean() })).optional(),
    notes: z.string().optional(),
  });

  app.post("/api/surveys-v2", async (req, res) => {
    try {
      // Validate request body
      const surveyData = createSurveyV2Schema.parse(req.body);
      
      // Verify project exists
      const project = await storage.getProject(surveyData.projectId);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }
      
      // Enforce project-client relationship
      let clientId = project.clientId;
      if (surveyData.clientId) {
        // If client ID is provided, verify it matches the project's client
        if (surveyData.clientId !== project.clientId) {
          return res.status(400).json({ 
            error: "Client ID does not match project's client",
            projectClientId: project.clientId
          });
        }
        clientId = surveyData.clientId;
      }
      
      // Validate that the client has a default report template
      const client = await storage.getClient(clientId);
      if (!client) {
        return res.status(404).json({ error: "Client not found" });
      }
      
      // Only require report template for completed surveys (not for in-progress template surveys)
      const requiresReportTemplate = surveyData.status === 'completed' || !surveyData.status;
      
      if (requiresReportTemplate && !client.defaultReportTemplateId) {
        return res.status(400).json({ 
          error: "Client does not have a default report template configured",
          clientId: client.id,
          clientName: client.name,
          hint: "Please assign a report template to this client before creating surveys"
        });
      }
      
      // Verify the client's default report template exists (only if required)
      if (requiresReportTemplate) {
        const reportTemplate = await storage.getReportTemplate(client.defaultReportTemplateId!);
        if (!reportTemplate) {
          return res.status(400).json({ 
            error: "Client's default report template no longer exists",
            clientId: client.id,
            templateId: client.defaultReportTemplateId,
            hint: "Please assign a valid report template to this client"
          });
        }
      }
      
      // Get current user or default
      const conductedBy = (req as any).user?.username || "Field Worker";
      
      // Create the survey record
      const survey = await storage.createSurveyV2({
        projectId: surveyData.projectId,
        clientId,
        conductedBy,
        date: new Date(),
        aiLanguage: surveyData.aiLanguage,
        surveyMode: surveyData.surveyMode || 'ai-only',
        templateId: surveyData.templateId || null,
        globalPhotoUrl: surveyData.globalPhotoUrl || null,
        contractorPhotoUrl: surveyData.contractorPhotoUrl || null,
        aiIntroText: surveyData.aiIntroText || null,
        noActivity: surveyData.noActivity || false,
        sitePhotoUrls: surveyData.sitePhotoUrls,
        findings: surveyData.findings,
        selectedContactIds: surveyData.selectedContactIds || null,
        contactsPresent: surveyData.contactsPresent || null,
        notes: surveyData.notes || null,
        status: surveyData.status || 'completed',
      });
      
      console.log("[SURVEYS V2] Created survey:", survey.id);
      
      // Create AI feedback entries for each site photo
      if (surveyData.sitePhotosData && surveyData.sitePhotosData.length > 0) {
        const userId = (req as any).user?.id || null;
        
        for (const photoData of surveyData.sitePhotosData) {
          // Determine feedback type based on user selections
          let feedbackType: 'confirmation' | 'correction' | 'rejection' = 'confirmation';
          
          // If user selected different violations than AI predicted, it's a correction
          const hasCustomViolations = photoData.customViolations.length > 0;
          const selectedAllAIPredictions = photoData.selectedIndices.length === photoData.aiPrediction.length;
          const selectedNoAIPredictions = photoData.selectedIndices.length === 0 && !hasCustomViolations;
          
          if (hasCustomViolations || (!selectedAllAIPredictions && !selectedNoAIPredictions)) {
            feedbackType = 'correction';
          } else if (selectedNoAIPredictions && photoData.aiPrediction.length > 0) {
            feedbackType = 'rejection';
          }
          
          // Create the feedback entry
          // Note: surveyId is null for V2 surveys since they're in surveysV2 table, not surveys table
          await storage.createAiFeedback({
            surveyId: null, // V2 surveys are in surveysV2 table, not the old surveys table
            subsectionId: null, // V2 surveys don't use templates
            templateId: null,   // V2 surveys don't use templates
            photoUrl: photoData.photoUrl,
            aiPrediction: photoData.aiPrediction,
            userCorrection: photoData.selectedIndices.map(idx => idx.toString()),
            feedbackType,
            userId,
            notes: hasCustomViolations ? `Custom violations: ${photoData.customViolations.join(', ')}` : null,
          });
        }
        
        console.log("[SURVEYS V2] Created", surveyData.sitePhotosData.length, "AI feedback entries");
      }
      
      res.status(201).json(survey);
    } catch (error) {
      console.error("[SURVEYS V2] Failed to create survey:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create survey" });
    }
  });

  // Get all V2 Surveys with relations (for Reports page)
  app.get("/api/surveys-v2/all", async (req, res) => {
    try {
      // Parse pagination parameters with proper validation
      const pageParam = req.query.page as string;
      const limitParam = req.query.limit as string;
      
      let page = 1;
      let limit = 50;
      
      // If page is provided, validate it
      if (pageParam !== undefined) {
        const parsedPage = parseInt(pageParam, 10);
        if (isNaN(parsedPage) || !Number.isInteger(Number(pageParam))) {
          return res.status(400).json({ error: "Page must be a valid integer" });
        }
        page = parsedPage;
      }
      
      // If limit is provided, validate it
      if (limitParam !== undefined) {
        const parsedLimit = parseInt(limitParam, 10);
        if (isNaN(parsedLimit) || !Number.isInteger(Number(limitParam))) {
          return res.status(400).json({ error: "Limit must be a valid integer" });
        }
        limit = parsedLimit;
      }
      
      // Range validation
      if (page < 1 || page > 10000) {
        return res.status(400).json({ error: "Page must be between 1 and 10000" });
      }
      if (limit < 1 || limit > 100) {
        return res.status(400).json({ error: "Limit must be between 1 and 100" });
      }
      
      const { data: surveys, total, totalPages } = await storage.getAllSurveysV2(page, limit);
      const clients = await storage.getClients();
      const { data: projects } = await storage.getProjects(1, 10000); // Get all projects for mapping
      
      const clientMap = new Map(clients.map(c => [c.id, c]));
      const projectMap = new Map(projects.map(p => [p.id, p]));
      
      const surveysWithRelations = surveys.map(survey => ({
        ...survey,
        client: survey.clientId ? clientMap.get(survey.clientId) : undefined,
        project: survey.projectId ? projectMap.get(survey.projectId) : undefined,
      }));
      
      res.json({
        data: surveysWithRelations,
        total,
        page,
        limit,
        totalPages
      });
    } catch (error) {
      console.error("[SURVEYS V2] Failed to get all surveys:", error);
      res.status(500).json({ error: "Failed to get surveys" });
    }
  });

  // Get V2 Surveys by Project
  app.get("/api/projects/:projectId/surveys-v2", async (req, res) => {
    try {
      console.log("[SURVEYS V2] Getting surveys for project:", req.params.projectId);
      const surveys = await storage.getSurveysV2ByProject(req.params.projectId);
      console.log("[SURVEYS V2] Found surveys:", surveys.length);
      res.json(surveys);
    } catch (error) {
      console.error("[SURVEYS V2] Failed to get surveys:", error);
      res.status(500).json({ error: "Failed to get surveys" });
    }
  });

  // Delete V2 Survey
  app.delete("/api/surveys-v2/:id", async (req, res) => {
    try {
      await storage.deleteSurveyV2(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("[SURVEYS V2] Failed to delete survey:", error);
      res.status(500).json({ error: "Failed to delete survey" });
    }
  });

  // Get AI training accuracy by category and sentiment
  app.get("/api/ai/training-accuracy", async (req, res) => {
    try {
      const trainingExamples = await storage.getAiTraining();

      // Simplified accuracy calculation based on training examples count
      // For now, if there are 3+ training examples for a category/sentiment, consider it 100% trained
      const accuracyMap: Record<string, number> = {};
      
      // Group training examples by category and sentiment
      const trainingGroups: Record<string, typeof trainingExamples> = {};
      trainingExamples.forEach((example) => {
        const key = `${example.category}:${example.isGoodPractice}`;
        if (!trainingGroups[key]) {
          trainingGroups[key] = [];
        }
        trainingGroups[key].push(example);
      });

      // Calculate accuracy based on number of training examples
      // 3+ examples = 100% (fully trained)
      // 2 examples = 66%
      // 1 example = 33%
      // 0 examples = 0%
      Object.entries(trainingGroups).forEach(([key, examples]) => {
        const count = examples.length;
        if (count >= 3) {
          accuracyMap[key] = 100;
        } else if (count === 2) {
          accuracyMap[key] = 66;
        } else if (count === 1) {
          accuracyMap[key] = 33;
        } else {
          accuracyMap[key] = 0;
        }
      });

      res.json(accuracyMap);
    } catch (error) {
      console.error("[AI] Failed to calculate training accuracy:", error);
      res.status(500).json({ error: "Failed to calculate training accuracy" });
    }
  });

  // Get all unique categories from surveys (for finding/subject block dropdown)
  app.get("/api/surveys-v2/categories", async (_req, res) => {
    try {
      // Fetch all surveys (with high limit) for category extraction
      const { data: surveys } = await storage.getAllSurveysV2(1, 10000);
      const categories = new Set<string>();
      
      surveys.forEach(survey => {
        if (survey.findings && Array.isArray(survey.findings)) {
          (survey.findings as any[]).forEach((finding: any) => {
            if (finding.category) {
              // Handle both string and multilingual category formats
              if (typeof finding.category === 'string') {
                categories.add(finding.category);
              } else if (finding.category.nl) {
                categories.add(finding.category.nl);
              }
            }
          });
        }
      });
      
      res.json(Array.from(categories).sort());
    } catch (error) {
      console.error("[SURVEYS V2] Failed to fetch categories:", error);
      res.status(500).json({ error: "Failed to fetch categories" });
    }
  });

  // Get single V2 Survey by ID
  app.get("/api/surveys-v2/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const survey = await storage.getSurveyV2(id);
      
      if (!survey) {
        return res.status(404).json({ error: "Survey not found" });
      }
      
      res.json(survey);
    } catch (error) {
      console.error("[SURVEYS V2] Failed to get survey:", error);
      res.status(500).json({ error: "Failed to retrieve survey" });
    }
  });

  // Update V2 Survey (e.g., status, reportTemplateId)
  app.patch("/api/surveys-v2/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const updateData = req.body;

      // Verify survey exists
      const existingSurvey = await storage.getSurveyV2(id);
      if (!existingSurvey) {
        return res.status(404).json({ error: "Survey not found" });
      }

      // Update survey
      const updatedSurvey = await storage.updateSurveyV2(id, updateData);
      
      if (!updatedSurvey) {
        return res.status(500).json({ error: "Failed to update survey" });
      }

      console.log(`[SURVEYS V2] Updated survey ${id}:`, updateData);
      res.json(updatedSurvey);
    } catch (error) {
      console.error("[SURVEYS V2] Failed to update survey:", error);
      res.status(500).json({ error: "Failed to update survey" });
    }
  });

  // Get V2 Survey report context (for preview page)
  app.get("/api/surveys-v2/:id/report-context", async (req, res) => {
    try {
      const survey = await storage.getSurveyV2(req.params.id);
      if (!survey) {
        return res.status(404).json({ error: "Survey not found" });
      }

      const [client, project] = await Promise.all([
        survey.clientId ? storage.getClient(survey.clientId) : null,
        survey.projectId ? storage.getProject(survey.projectId) : null,
      ]);

      const contacts = client ? await storage.getContactsByClient(client.id) : [];

      // For template-based surveys, fetch template structure and responses
      let templateData: any = undefined;
      console.log(`[REPORT CONTEXT] Survey ${survey.id}: mode=${survey.surveyMode}, templateId=${survey.templateId}`);
      if (survey.surveyMode === 'ai-template' || survey.surveyMode === 'manual-template') {
        if (survey.templateId) {
          // Fetch template structure
          const template = await storage.getTemplate(survey.templateId);
          if (template) {
            const subjects = await storage.getTemplateSubjects(template.id);
            
            // For each subject, fetch subsections and texts
            const subjectsWithData = await Promise.all(
              subjects.map(async (subject) => {
                const subsections = await storage.getTemplateSubsections(subject.id);
                
                const subsectionsWithData = await Promise.all(
                  subsections.map(async (subsection) => {
                    const texts = await storage.getTemplateTexts(subsection.id);
                    return { ...subsection, texts };
                  })
                );
                
                return { ...subject, subsections: subsectionsWithData };
              })
            );
            
            // Fetch subsection responses
            const responses = await storage.getSurveySubsectionResponses(survey.id);
            console.log(`[REPORT CONTEXT] Found ${responses.length} responses`);
            if (responses.length > 0) {
              console.log(`[REPORT CONTEXT] First response:`, JSON.stringify(responses[0], null, 2));
            }
            
            templateData = {
              template,
              subjects: subjectsWithData,
              responses,
            };
          }
        }
      }

      // Transform survey data to flat object for template variable substitution
      const { transformSurveyV2DataForReport } = await import('./utils.js');
      const reportData = transformSurveyV2DataForReport({
        survey,
        client: client || undefined,
        project: project || undefined,
        contacts,
        templateData,
      });

      console.log(`[REPORT CONTEXT] Report data totalFindings: ${reportData.totalFindings}`);
      res.json(reportData);
    } catch (error) {
      console.error("[SURVEYS V2] Failed to get report context:", error);
      res.status(500).json({ error: "Failed to fetch report context" });
    }
  });

  // Download PDF report from a V2 mobile survey
  app.post("/api/surveys-v2/:surveyId/download-report", async (req, res) => {
    try {
      const { templateId } = z.object({ templateId: z.string() }).parse(req.body);
      
      // Fetch survey with related data
      const survey = await storage.getSurveyV2(req.params.surveyId);
      if (!survey) {
        return res.status(404).json({ error: "Survey not found" });
      }
      
      // Fetch related entities
      const [client, project] = await Promise.all([
        survey.clientId ? storage.getClient(survey.clientId) : null,
        survey.projectId ? storage.getProject(survey.projectId) : null,
      ]);
      
      // Fetch contacts for the client
      const contacts = client
        ? await storage.getContactsByClient(client.id)
        : [];
      
      // For template-based surveys, fetch template structure and responses
      let templateData: any = undefined;
      if (survey.surveyMode === 'ai-template' || survey.surveyMode === 'manual-template') {
        if (survey.templateId) {
          // Fetch template structure
          const template = await storage.getTemplate(survey.templateId);
          if (template) {
            const subjects = await storage.getTemplateSubjects(template.id);
            
            // For each subject, fetch subsections and texts
            const subjectsWithData = await Promise.all(
              subjects.map(async (subject) => {
                const subsections = await storage.getTemplateSubsections(subject.id);
                
                const subsectionsWithData = await Promise.all(
                  subsections.map(async (subsection) => {
                    const texts = await storage.getTemplateTexts(subsection.id);
                    return { ...subsection, texts };
                  })
                );
                
                return { ...subject, subsections: subsectionsWithData };
              })
            );
            
            // Fetch subsection responses
            const responses = await storage.getSurveySubsectionResponses(survey.id);
            
            templateData = {
              template,
              subjects: subjectsWithData,
              responses,
            };
          }
        }
      }
      
      // Transform survey data to flat object
      const { transformSurveyV2DataForReport } = await import('./utils.js');
      const reportData = transformSurveyV2DataForReport({
        survey,
        client: client || undefined,
        project: project || undefined,
        contacts,
        templateData,
      });
      
      // Get report template and generate report
      const reportTemplate = await storage.getReportTemplate(templateId);
      if (!reportTemplate) {
        return res.status(404).json({ error: "Report template not found" });
      }
      
      const blocks = await storage.getReportTemplateBlocks(templateId);
      
      // Update siteImage blocks to use the global photo URL
      const updatedBlocks = blocks.map(block => {
        if (block.type === 'siteImage' && survey.globalPhotoUrl) {
          return {
            ...block,
            settings: {
              ...(block.settings || {}),
              imageUrl: survey.globalPhotoUrl,
            },
          };
        }
        return block;
      });
      
      const { generateReport } = await import('./report-generator.js');
      const generatedReport = generateReport(reportTemplate, updatedBlocks, reportData);
      
      // Generate PDF
      const { generatePDF } = await import('./pdf-generator.js');
      const pdfBuffer = await generatePDF(generatedReport);
      
      // Set headers for PDF download
      const projectName = project?.name || 'Report';
      const fileName = `${reportTemplate.name}_${projectName}_${new Date().toISOString().split('T')[0]}.pdf`.replace(/[^a-z0-9_.-]/gi, '_');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      
      res.send(pdfBuffer);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error generating survey V2 PDF:", error);
      res.status(500).json({ error: "Failed to generate survey PDF" });
    }
  });

  // Save template-based survey subsection responses
  app.post("/api/surveys-v2/:surveyId/template-responses", async (req, res) => {
    try {
      const surveyId = req.params.surveyId;
      
      // Verify survey exists and is template-based
      const survey = await storage.getSurveyV2(surveyId);
      if (!survey) {
        return res.status(404).json({ error: "Survey not found" });
      }
      
      if (survey.surveyMode === "ai-only") {
        return res.status(400).json({ error: "Cannot save template responses for AI-only surveys" });
      }
      
      // Validate request body - expect array of subsection responses
      const responsesSchema = z.array(
        z.object({
          subsectionId: z.string(),
          selectedTextIds: z.array(z.string()).optional(),
          notes: z.string().optional(),
          photoUrls: z.array(z.string()).optional(),
          status: z.string().optional(),
          aiSuggestions: z.any().optional(),
          customViolations: z.array(z.string()).optional(),
        })
      );
      
      const responses = responsesSchema.parse(req.body);
      
      // Save each response (upsert: update if exists, create if not)
      const savedResponses = [];
      
      for (const response of responses) {
        // Check if response already exists for this subsection
        const existingResponses = await storage.getSurveySubsectionResponses(surveyId);
        const existing = existingResponses.find(r => r.subsectionId === response.subsectionId);
        
        let saved;
        if (existing) {
          // Update existing response
          saved = await storage.updateSurveySubsectionResponse(existing.id, response);
        } else {
          // Create new response
          saved = await storage.createSurveySubsectionResponse({
            surveyId,
            ...response,
          });
        }
        
        if (saved) {
          savedResponses.push(saved);
        }
      }
      
      res.status(200).json(savedResponses);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error saving template responses:", error);
      res.status(500).json({ error: "Failed to save template responses" });
    }
  });

  // Upload photo for a survey
  app.post("/api/surveys-v2/:surveyId/upload-photo", (req, res) => {
    upload.single("photo")(req, res, async (err) => {
      try {
        if (err) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: "File size exceeds 10MB limit" });
          }
          return res.status(400).json({ error: err.message });
        }
        
        if (!req.file) {
          return res.status(400).json({ error: "No photo uploaded" });
        }
        
        const surveyId = req.params.surveyId;
        
        // Verify survey exists
        const survey = await storage.getSurveyV2(surveyId);
        if (!survey) {
          return res.status(404).json({ error: "Survey not found" });
        }
        
        // Return the uploaded photo URL
        const photoUrl = `/uploads/${req.file.filename}`;
        res.status(200).json({ photoUrl });
      } catch (error) {
        console.error("Error uploading photo:", error);
        res.status(500).json({ error: "Failed to upload photo" });
      }
    });
  });

  // Get template subsection responses for a survey
  app.get("/api/surveys-v2/:surveyId/template-responses", async (req, res) => {
    try {
      const surveyId = req.params.surveyId;
      
      // Verify survey exists
      const survey = await storage.getSurveyV2(surveyId);
      if (!survey) {
        return res.status(404).json({ error: "Survey not found" });
      }
      
      const responses = await storage.getSurveySubsectionResponses(surveyId);
      res.json(responses);
    } catch (error) {
      console.error("Error fetching template responses:", error);
      res.status(500).json({ error: "Failed to fetch template responses" });
    }
  });

  // AI Vision Analysis for Overview Photos (Global + Contractor)
  app.post("/api/ai/analyze-overview", async (req, res) => {
    try {
      const { globalImageBase64, contractorImageBase64, language, streetAddress } = req.body;
      
      if (!globalImageBase64 || !contractorImageBase64) {
        return res.status(400).json({ error: "Both global and contractor images are required" });
      }
      
      const aiLanguage = (language === 'fr' || language === 'nl') ? language : 'nl';
      
      console.log("[AI VISION] Analyzing overview photos (language: " + aiLanguage + ", street: " + (streetAddress || "unknown") + ")");
      
      const result = await analyzeOverviewPhotos(globalImageBase64, contractorImageBase64, aiLanguage, streetAddress);
      
      console.log("[AI VISION] Overview analysis complete");
      
      res.json(result);
    } catch (error) {
      console.error("[AI VISION] Overview analysis failed:", error);
      res.status(500).json({ 
        error: "Failed to analyze overview photos",
        details: error instanceof Error ? error.message : "Unknown error"
      });
    }
  });

  // AI Feedback - Save user corrections to improve AI predictions
  app.post("/api/ai-feedback", async (req, res) => {
    try {
      const data = insertAiFeedbackSchema.parse(req.body);
      const feedback = await storage.createAiFeedback(data);
      
      console.log("[AI FEEDBACK] Saved feedback:", {
        feedbackType: feedback.feedbackType,
        subsectionId: feedback.subsectionId,
        templateId: feedback.templateId
      });
      
      res.status(201).json(feedback);
    } catch (error) {
      console.error("[AI FEEDBACK] Failed to save feedback:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to save AI feedback" });
    }
  });

  // AI Feedback - Get all feedback for review/training
  app.get("/api/ai-feedback", async (req, res) => {
    try {
      const { templateId, subsectionId, feedbackType, limit } = req.query;
      
      const feedback = await storage.getAiFeedback({
        templateId: templateId as string | undefined,
        subsectionId: subsectionId as string | undefined,
        feedbackType: feedbackType as string | undefined,
        limit: limit ? parseInt(limit as string) : undefined,
      });
      
      res.json(feedback);
    } catch (error) {
      console.error("[AI FEEDBACK] Failed to fetch feedback:", error);
      res.status(500).json({ error: "Failed to fetch AI feedback" });
    }
  });

  // AI Feedback - Get statistics about AI accuracy
  app.get("/api/ai-feedback/stats", async (req, res) => {
    try {
      const stats = await storage.getAiFeedbackStats();
      res.json(stats);
    } catch (error) {
      console.error("[AI FEEDBACK] Failed to fetch stats:", error);
      res.status(500).json({ error: "Failed to fetch AI feedback stats" });
    }
  });

  // AI Feedback - Get time series data for trend analysis
  app.get("/api/ai-feedback/timeseries", async (req, res) => {
    try {
      const days = req.query.days ? parseInt(req.query.days as string) : 30;
      const timeSeries = await storage.getAiFeedbackTimeSeries(days);
      res.json(timeSeries);
    } catch (error) {
      console.error("[AI FEEDBACK] Failed to fetch time series:", error);
      res.status(500).json({ error: "Failed to fetch AI feedback time series" });
    }
  });

  // AI Feedback - Delete feedback entry
  app.delete("/api/ai-feedback/:id", async (req, res) => {
    try {
      await storage.deleteAiFeedback(req.params.id);
      console.log("[AI FEEDBACK] Deleted feedback:", req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("[AI FEEDBACK] Failed to delete feedback:", error);
      res.status(500).json({ error: "Failed to delete AI feedback" });
    }
  });

  // AI Feedback - Get feedback analytics by domain
  app.get("/api/ai-feedback/by-domain", async (req, res) => {
    try {
      const analytics = await storage.getFeedbackByDomain();
      res.json(analytics);
    } catch (error) {
      console.error("[AI FEEDBACK] Failed to fetch domain analytics:", error);
      res.status(500).json({ error: "Failed to fetch feedback by domain" });
    }
  });

  // AI Training - Create manual training example
  app.post("/api/ai-training", async (req, res) => {
    try {
      const { insertAiTrainingSchema } = await import("@shared/schema");
      const data = insertAiTrainingSchema.parse(req.body);
      const training = await storage.createAiTraining(data);
      
      console.log("[AI TRAINING] Created training example:", {
        id: training.id,
        category: training.category,
        isGoodPractice: training.isGoodPractice,
        language: training.language
      });
      
      res.status(201).json(training);
    } catch (error) {
      console.error("[AI TRAINING] Failed to create training:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create AI training example" });
    }
  });

  // AI Training - Get training examples
  app.get("/api/ai-training", async (req, res) => {
    try {
      const { category, isGoodPractice, language, limit } = req.query;
      
      const training = await storage.getAiTraining({
        category: category as string | undefined,
        isGoodPractice: isGoodPractice === 'true' ? true : isGoodPractice === 'false' ? false : undefined,
        language: language as string | undefined,
        limit: limit ? parseInt(limit as string) : undefined,
      });
      
      res.json(training);
    } catch (error) {
      console.error("[AI TRAINING] Failed to fetch training:", error);
      res.status(500).json({ error: "Failed to fetch AI training examples" });
    }
  });

  // AI Training - Delete training example
  app.delete("/api/ai-training/:id", async (req, res) => {
    try {
      await storage.deleteAiTraining(req.params.id);
      console.log("[AI TRAINING] Deleted training example:", req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("[AI TRAINING] Failed to delete training:", error);
      res.status(500).json({ error: "Failed to delete AI training example" });
    }
  });

  // AI Training - Get training examples with accuracy percentages
  app.get("/api/ai-training/accuracy", async (req, res) => {
    try {
      const { language } = req.query;
      
      // Get all training examples
      const trainingExamples = await storage.getAiTraining({
        language: language as string | undefined,
      });
      
      // Get all AI feedback entries
      const feedbackEntries = await storage.getAiFeedback({ limit: 1000 });
      
      // Helper function to check if descriptions are similar
      const areDescriptionsSimilar = (desc1: string, desc2: string | { nl: string, fr: string } | undefined): boolean => {
        if (!desc1 || !desc2) return false;
        
        const normalizedDesc1 = desc1.toLowerCase().trim();
        const normalizedDesc2 = typeof desc2 === 'string' 
          ? desc2.toLowerCase().trim() 
          : ((desc2 as any)?.nl || (desc2 as any)?.fr || '').toLowerCase().trim();
        
        if (!normalizedDesc2) return false;
        
        // Check for exact match
        if (normalizedDesc1 === normalizedDesc2) return true;
        
        // Check if one contains the other
        if (normalizedDesc1.includes(normalizedDesc2) || normalizedDesc2.includes(normalizedDesc1)) {
          return true;
        }
        
        // Extract keywords (words longer than 3 chars)
        const getKeywords = (text: string) => text.split(/\s+/).filter(word => word.length > 3);
        const keywords1 = getKeywords(normalizedDesc1);
        const keywords2 = getKeywords(normalizedDesc2);
        
        // Check if at least 50% of keywords match
        if (keywords1.length > 0 && keywords2.length > 0) {
          const matchingKeywords = keywords1.filter(k => keywords2.some(k2 => k.includes(k2) || k2.includes(k)));
          const matchRatio = matchingKeywords.length / Math.min(keywords1.length, keywords2.length);
          return matchRatio >= 0.5;
        }
        
        return false;
      };
      
      // Calculate accuracy for each training example
      const trainingWithAccuracy = trainingExamples.map(training => {
        // Find feedback entries that match this specific training example
        const matchingFeedback = feedbackEntries.filter(feedback => {
          // Parse AI predictions
          const predictions = Array.isArray(feedback.aiPrediction) 
            ? feedback.aiPrediction 
            : [];
          
          // Check if any AI prediction matches this training example
          return predictions.some((pred: any) => {
            // Must match category
            if (pred.category !== training.category) return false;
            
            // Must match sentiment (good practice vs violation)
            const predIsPositive = pred.isPositive === true;
            if (predIsPositive !== training.isGoodPractice) return false;
            
            // Must have similar description
            return areDescriptionsSimilar(training.description, pred.description);
          });
        });
        
        if (matchingFeedback.length === 0) {
          return {
            ...training,
            accuracyPercentage: null,
            totalPredictions: 0,
            correctPredictions: 0,
          };
        }
        
        // Calculate accuracy based on feedback type
        // confirmation = AI was correct (user agreed with AI)
        // correction/rejection = AI was wrong (user disagreed)
        const correctPredictions = matchingFeedback.filter(
          f => f.feedbackType === 'confirmation'
        ).length;
        
        const accuracyPercentage = (correctPredictions / matchingFeedback.length) * 100;
        
        return {
          ...training,
          accuracyPercentage: Math.round(accuracyPercentage * 10) / 10, // Round to 1 decimal
          totalPredictions: matchingFeedback.length,
          correctPredictions,
        };
      });
      
      // Sort by accuracy (lowest first to prioritize improvement areas)
      const sorted = trainingWithAccuracy.sort((a, b) => {
        if (a.accuracyPercentage === null) return 1;
        if (b.accuracyPercentage === null) return -1;
        return a.accuracyPercentage - b.accuracyPercentage;
      });
      
      res.json(sorted);
    } catch (error) {
      console.error("[AI TRAINING] Failed to calculate accuracy:", error);
      res.status(500).json({ error: "Failed to calculate training accuracy" });
    }
  });

  // AI Domains - Specialized AI configurations for different inspection types
  app.get("/api/ai-domains", async (_req, res) => {
    try {
      const domains = await storage.getAiDomains();
      res.json(domains);
    } catch (error) {
      console.error("[AI DOMAINS] Failed to fetch AI domains:", error);
      res.status(500).json({ error: "Failed to fetch AI domains" });
    }
  });

  app.get("/api/ai-domains/:id", async (req, res) => {
    try {
      const domain = await storage.getAiDomain(req.params.id);
      if (!domain) {
        return res.status(404).json({ error: "AI domain not found" });
      }
      res.json(domain);
    } catch (error) {
      console.error("[AI DOMAINS] Failed to fetch AI domain:", error);
      res.status(500).json({ error: "Failed to fetch AI domain" });
    }
  });

  app.post("/api/ai-domains", async (req, res) => {
    try {
      const { insertAiDomainSchema } = await import("@shared/schema");
      const data = insertAiDomainSchema.parse(req.body);
      const domain = await storage.createAiDomain(data);
      
      console.log("[AI DOMAINS] Created domain:", {
        id: domain.id,
        name: domain.name,
        active: domain.active
      });
      
      res.status(201).json(domain);
    } catch (error) {
      console.error("[AI DOMAINS] Failed to create AI domain:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create AI domain" });
    }
  });

  app.patch("/api/ai-domains/:id", async (req, res) => {
    try {
      const { insertAiDomainSchema } = await import("@shared/schema");
      const data = insertAiDomainSchema.partial().parse(req.body);
      const domain = await storage.updateAiDomain(req.params.id, data);
      
      if (!domain) {
        return res.status(404).json({ error: "AI domain not found" });
      }
      
      console.log("[AI DOMAINS] Updated domain:", {
        id: domain.id,
        name: domain.name,
        active: domain.active
      });
      
      res.json(domain);
    } catch (error) {
      console.error("[AI DOMAINS] Failed to update AI domain:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update AI domain" });
    }
  });

  app.delete("/api/ai-domains/:id", async (req, res) => {
    try {
      await storage.deleteAiDomain(req.params.id);
      console.log("[AI DOMAINS] Deleted domain:", req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("[AI DOMAINS] Failed to delete AI domain:", error);
      res.status(500).json({ error: "Failed to delete AI domain" });
    }
  });

  // Document Templates (for emails, PDFs, client-facing documents)
  app.get("/api/document-templates", async (_req, res) => {
    try {
      const templates = await storage.getDocumentTemplates();
      res.json(templates);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch document templates" });
    }
  });

  app.get("/api/document-templates/:id", async (req, res) => {
    try {
      const template = await storage.getDocumentTemplate(req.params.id);
      if (!template) {
        return res.status(404).json({ error: "Document template not found" });
      }
      res.json(template);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch document template" });
    }
  });

  app.post("/api/document-templates", async (req, res) => {
    try {
      const data = insertDocumentTemplateSchema.parse(req.body);
      const template = await storage.createDocumentTemplate(data);
      res.status(201).json(template);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create document template" });
    }
  });

  app.patch("/api/document-templates/:id", async (req, res) => {
    try {
      const data = insertDocumentTemplateSchema.parse(req.body);
      const template = await storage.updateDocumentTemplate(req.params.id, data);
      if (!template) {
        return res.status(404).json({ error: "Document template not found" });
      }
      res.json(template);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to update document template" });
    }
  });

  app.delete("/api/document-templates/:id", async (req, res) => {
    try {
      await storage.deleteDocumentTemplate(req.params.id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete document template" });
    }
  });

  // Documents with client relations
  app.get("/api/documents", async (_req, res) => {
    try {
      const documents = await storage.getDocuments();
      const clients = await storage.getClients();
      const clientMap = new Map(clients.map(c => [c.id, c]));
      
      const documentsWithClient = documents.map(doc => ({
        ...doc,
        client: clientMap.get(doc.clientId),
      }));
      
      res.json(documentsWithClient);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch documents" });
    }
  });

  app.post("/api/documents", upload.single("file"), async (req, res) => {
    try {
      let url = req.body.url;
      
      // If a file was uploaded, use its path
      if (req.file) {
        url = `/uploads/${req.file.filename}`;
      }
      
      if (!url) {
        return res.status(400).json({ error: "No file or URL provided" });
      }
      
      const data = insertDocumentSchema.parse({
        ...req.body,
        url,
      });
      
      const document = await storage.createDocument(data);
      res.status(201).json(document);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create document" });
    }
  });

  // Upload Links with client relations
  app.get("/api/upload-links", async (_req, res) => {
    try {
      const links = await storage.getUploadLinks();
      const clients = await storage.getClients();
      const clientMap = new Map(clients.map(c => [c.id, c]));
      
      const linksWithClient = links.map(link => ({
        ...link,
        client: clientMap.get(link.clientId),
      }));
      
      res.json(linksWithClient);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch upload links" });
    }
  });

  app.get("/api/upload-links/:token", async (req, res) => {
    try {
      const link = await storage.getUploadLinkByToken(req.params.token);
      if (!link) {
        return res.status(404).json({ error: "Upload link not found" });
      }
      res.json(link);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch upload link" });
    }
  });

  app.post("/api/upload-links", async (req, res) => {
    try {
      const data = insertUploadLinkSchema.parse(req.body);
      const link = await storage.createUploadLink(data);
      res.status(201).json(link);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create upload link" });
    }
  });

  // Scheduled Surveys with relations
  app.get("/api/scheduled-surveys", async (req, res) => {
    try {
      const { dateFilter, showCompleted } = req.query;
      
      let surveys = await storage.getScheduledSurveys();
      const clients = await storage.getClients();
      const templates = await storage.getTemplates();
      const { data: projects } = await storage.getProjects(1, 10000); // Get all projects for mapping
      const clientMap = new Map(clients.map(c => [c.id, c]));
      const templateMap = new Map(templates.map(t => [t.id, t]));
      const projectMap = new Map(projects.map(p => [p.id, p]));
      
      // Filter by completion status
      if (showCompleted === 'false') {
        surveys = surveys.filter(s => s.status !== 'completed' && !s.completedAt);
      }
      
      // Filter by date range
      const now = new Date();
      if (dateFilter === 'today') {
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const endOfToday = new Date(startOfToday);
        endOfToday.setDate(endOfToday.getDate() + 1);
        surveys = surveys.filter(s => {
          const schedDate = new Date(s.scheduledDate);
          return schedDate >= startOfToday && schedDate < endOfToday;
        });
      } else if (dateFilter === 'tomorrow') {
        const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);
        const endOfTomorrow = new Date(startOfTomorrow);
        endOfTomorrow.setDate(endOfTomorrow.getDate() + 1);
        surveys = surveys.filter(s => {
          const schedDate = new Date(s.scheduledDate);
          return schedDate >= startOfTomorrow && schedDate < endOfTomorrow;
        });
      } else if (dateFilter === 'next-week') {
        const endOfWeek = new Date(now);
        endOfWeek.setDate(endOfWeek.getDate() + 7);
        surveys = surveys.filter(s => {
          const schedDate = new Date(s.scheduledDate);
          return schedDate >= now && schedDate <= endOfWeek;
        });
      } else if (dateFilter === 'next-month') {
        const endOfMonth = new Date(now);
        endOfMonth.setMonth(endOfMonth.getMonth() + 1);
        surveys = surveys.filter(s => {
          const schedDate = new Date(s.scheduledDate);
          return schedDate >= now && schedDate <= endOfMonth;
        });
      }
      
      // Filter to show only the first unassigned visit per project
      // This ensures we don't put too-future visits in agendas
      const assignedSurveys = surveys.filter(s => s.assignedUserId);
      const unassignedSurveys = surveys.filter(s => !s.assignedUserId);
      
      // Separate surveys with and without projects
      const surveysWithProjects = unassignedSurveys.filter(s => s.projectId);
      const surveysWithoutProjects = unassignedSurveys.filter(s => !s.projectId);
      
      // Group unassigned surveys by project
      const surveysByProject = new Map<string, typeof surveys>();
      surveysWithProjects.forEach(survey => {
        const projectId = survey.projectId!;
        if (!surveysByProject.has(projectId)) {
          surveysByProject.set(projectId, []);
        }
        surveysByProject.get(projectId)!.push(survey);
      });
      
      // For each project, keep the earliest scheduled survey + any VGP/PID surveys
      const filteredProjectSurveys: typeof surveys = [];
      surveysByProject.forEach((projectSurveys, projectId) => {
        // Sort by scheduled date (earliest first)
        const sortedSurveys = projectSurveys.sort((a, b) => 
          new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime()
        );
        
        // Always include the earliest survey
        if (sortedSurveys.length > 0) {
          filteredProjectSurveys.push(sortedSurveys[0]);
        }
        
        // Also include VGP/PID surveys even if they're not the earliest
        const project = projectMap.get(projectId);
        if (project) {
          sortedSurveys.forEach(survey => {
            // Check if this is a VGP survey
            if (project.vgpEnabled && project.vgpDate) {
              const surveyDate = new Date(survey.scheduledDate).toDateString();
              const vgpDate = new Date(project.vgpDate).toDateString();
              if (surveyDate === vgpDate && !filteredProjectSurveys.includes(survey)) {
                filteredProjectSurveys.push(survey);
              }
            }
            // Check if this is a PID survey
            if (project.pidDate) {
              const surveyDate = new Date(survey.scheduledDate).toDateString();
              const pidDate = new Date(project.pidDate).toDateString();
              if (surveyDate === pidDate && !filteredProjectSurveys.includes(survey)) {
                filteredProjectSurveys.push(survey);
              }
            }
          });
        }
      });
      
      // Combine all surveys: assigned (for user agendas), filtered project surveys, and all non-project surveys
      surveys = [...assignedSurveys, ...filteredProjectSurveys, ...surveysWithoutProjects];
      
      // Sort the final list by scheduled date (earliest first) to maintain chronological order
      surveys.sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
      
      const surveysWithRelations = surveys.map(survey => ({
        ...survey,
        client: clientMap.get(survey.clientId),
        template: templateMap.get(survey.templateId),
        project: survey.projectId ? projectMap.get(survey.projectId) : undefined,
      }));
      
      res.json(surveysWithRelations);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch scheduled surveys" });
    }
  });

  app.post("/api/scheduled-surveys", async (req, res) => {
    try {
      const data = insertScheduledSurveySchema.parse(req.body);
      const survey = await storage.createScheduledSurvey(data);
      res.status(201).json(survey);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create scheduled survey" });
    }
  });

  app.patch("/api/scheduled-surveys/:id", async (req, res) => {
    try {
      const survey = await storage.updateScheduledSurvey(req.params.id, req.body);
      if (!survey) {
        return res.status(404).json({ error: "Scheduled survey not found" });
      }
      res.json(survey);
    } catch (error) {
      res.status(500).json({ error: "Failed to update scheduled survey" });
    }
  });

  app.delete("/api/scheduled-surveys/:id", async (req, res) => {
    try {
      await storage.deleteScheduledSurvey(req.params.id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete scheduled survey" });
    }
  });

  app.post("/api/scheduled-surveys/:id/toggle-completion", async (req, res) => {
    try {
      const surveys = await storage.getScheduledSurveys();
      const survey = surveys.find(s => s.id === req.params.id);
      
      if (!survey) {
        return res.status(404).json({ error: "Scheduled survey not found" });
      }
      
      const isCompleted = survey.completedAt !== null;
      const updatedSurvey = await storage.updateScheduledSurvey(req.params.id, {
        status: isCompleted ? "pending" : "completed",
        completedAt: isCompleted ? null : new Date(),
        completedBy: isCompleted ? null : (req.body.completedBy || "Unknown"),
      });
      
      res.json(updatedSurvey);
    } catch (error) {
      res.status(500).json({ error: "Failed to toggle completion status" });
    }
  });

  // Bulk update assigned user for multiple scheduled surveys
  app.post("/api/scheduled-surveys/bulk-assign", async (req, res) => {
    try {
      const { surveyIds, assignedUserId, scheduledDate } = req.body;
      
      if (!Array.isArray(surveyIds) || surveyIds.length === 0) {
        return res.status(400).json({ error: "surveyIds must be a non-empty array" });
      }
      
      const updates: any = {
        assignedUserId: assignedUserId === "unassigned" ? null : assignedUserId
      };
      
      // If a new scheduled date is provided, update it
      if (scheduledDate) {
        updates.scheduledDate = new Date(scheduledDate);
      }
      
      const updatedSurveys = await Promise.all(
        surveyIds.map(id => storage.updateScheduledSurvey(id, updates))
      );
      
      res.json(updatedSurveys);
    } catch (error) {
      res.status(500).json({ error: "Failed to bulk assign surveys" });
    }
  });

  // Push survey to next week and shift all related scheduled surveys
  app.post("/api/scheduled-surveys/:id/push-to-next-week", async (req, res) => {
    try {
      const surveys = await storage.getScheduledSurveys();
      const targetSurvey = surveys.find(s => s.id === req.params.id);
      
      if (!targetSurvey) {
        return res.status(404).json({ error: "Scheduled survey not found" });
      }
      
      // Get all surveys for the same client (to shift them all)
      const clientSurveys = surveys.filter(s => s.clientId === targetSurvey.clientId);
      
      // Sort by scheduled date
      clientSurveys.sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
      
      // Update all surveys - push them forward by 1 week
      const updatedSurveys = await Promise.all(
        clientSurveys.map(survey => {
          const currentDate = new Date(survey.scheduledDate);
          const newDate = new Date(currentDate.getTime() + 7 * 24 * 60 * 60 * 1000); // Add 7 days
          
          // Reset surveyStatus to null for the target survey so it can be handled fresh next week
          const updates: any = { scheduledDate: newDate };
          if (survey.id === req.params.id) {
            updates.surveyStatus = null;
          }
          
          return storage.updateScheduledSurvey(survey.id, updates);
        })
      );
      
      // Get unique project IDs from the affected surveys
      const projectIdsSet = new Set(clientSurveys.map(s => s.projectId).filter(Boolean));
      const projectIds = Array.from(projectIdsSet) as string[];
      
      // Update each project's schedule dates by adding 7 days
      await Promise.all(
        projectIds.map(async (projectId) => {
          const project = await storage.getProject(projectId);
          
          if (project && (project.startDate || project.endDate)) {
            const updates: any = {};
            
            if (project.startDate) {
              const newStartDate = new Date(project.startDate);
              newStartDate.setDate(newStartDate.getDate() + 7);
              updates.startDate = newStartDate;
            }
            
            if (project.endDate) {
              const newEndDate = new Date(project.endDate);
              newEndDate.setDate(newEndDate.getDate() + 7);
              updates.endDate = newEndDate;
            }
            
            await storage.updateProject(projectId, updates);
          }
        })
      );
      
      res.json(updatedSurveys);
    } catch (error) {
      console.error("Error pushing survey to next week:", error);
      res.status(500).json({ error: "Failed to push survey to next week" });
    }
  });

  // Reschedule survey to custom date and shift all related scheduled surveys
  app.post("/api/scheduled-surveys/:id/reschedule", async (req, res) => {
    try {
      const { newDate } = req.body;
      
      if (!newDate) {
        return res.status(400).json({ error: "newDate is required" });
      }
      
      const surveys = await storage.getScheduledSurveys();
      const targetSurvey = surveys.find(s => s.id === req.params.id);
      
      if (!targetSurvey) {
        return res.status(404).json({ error: "Scheduled survey not found" });
      }
      
      if (!targetSurvey.projectId) {
        return res.status(400).json({ error: "Survey must be associated with a project" });
      }
      
      // Calculate the time difference between current and new date
      const currentDate = new Date(targetSurvey.scheduledDate);
      const targetDate = new Date(newDate);
      const timeDiff = targetDate.getTime() - currentDate.getTime();
      
      // Get all surveys for the same PROJECT that are scheduled on or after the target survey
      // (only shift future cadence, not historical completed surveys)
      const projectSurveys = surveys.filter(s => 
        s.projectId === targetSurvey.projectId && 
        new Date(s.scheduledDate).getTime() >= currentDate.getTime()
      );
      
      // Sort by scheduled date
      projectSurveys.sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
      
      // Update all future surveys - push them forward by the calculated time difference
      const updatedSurveys = await Promise.all(
        projectSurveys.map(survey => {
          const surveyDate = new Date(survey.scheduledDate);
          const newSurveyDate = new Date(surveyDate.getTime() + timeDiff);
          
          // Reset surveyStatus to null for the target survey so it can be handled fresh
          const updates: any = { scheduledDate: newSurveyDate };
          if (survey.id === req.params.id) {
            updates.surveyStatus = null;
          }
          
          return storage.updateScheduledSurvey(survey.id, updates);
        })
      );
      
      // Update the project's schedule dates by the same time difference
      const project = await storage.getProject(targetSurvey.projectId);
      
      if (project && (project.startDate || project.endDate)) {
        const updates: any = {};
        
        if (project.startDate) {
          const newStartDate = new Date(project.startDate.getTime() + timeDiff);
          updates.startDate = newStartDate;
        }
        
        if (project.endDate) {
          const newEndDate = new Date(project.endDate.getTime() + timeDiff);
          updates.endDate = newEndDate;
        }
        
        await storage.updateProject(targetSurvey.projectId, updates);
      }
      
      res.json(updatedSurveys);
    } catch (error) {
      console.error("Error rescheduling survey:", error);
      res.status(500).json({ error: "Failed to reschedule survey" });
    }
  });

  // End project - remove future surveys and create PID survey
  app.post("/api/projects/:id/end-project", async (req, res) => {
    try {
      const projectId = req.params.id;
      const project = await storage.getProject(projectId);
      
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }
      
      // Get the client to access the template
      const client = await storage.getClient(project.clientId);
      if (!client || !client.templateId) {
        return res.status(400).json({ error: "Project client must have a template assigned" });
      }
      
      // Get all scheduled surveys for this project
      const allSurveys = await storage.getScheduledSurveys();
      const projectSurveys = allSurveys.filter(s => s.projectId === projectId);
      
      // Find surveys that are in the future and not completed
      const now = new Date();
      const futureSurveys = projectSurveys.filter(s => {
        const surveyDate = new Date(s.scheduledDate);
        return surveyDate > now && s.status !== "completed";
      });
      
      // Delete future surveys
      await Promise.all(
        futureSurveys.map(survey => storage.deleteScheduledSurvey(survey.id))
      );
      
      // Create PID survey scheduled for today
      const pidDate = new Date();
      pidDate.setHours(0, 0, 0, 0); // Set to start of day
      
      const pidSurvey = await storage.createScheduledSurvey({
        templateId: client.templateId,
        clientId: project.clientId,
        projectId: projectId,
        scheduledDate: pidDate,
        status: "pending",
      });
      
      // Update project with pidDate
      await storage.updateProject(projectId, {
        pidDate: pidDate,
      });
      
      res.json({
        message: "Project ended successfully",
        deletedSurveys: futureSurveys.length,
        pidSurvey,
      });
    } catch (error) {
      console.error("Error ending project:", error);
      res.status(500).json({ error: "Failed to end project" });
    }
  });

  // Users
  app.get("/api/users", async (_req, res) => {
    try {
      const users = await storage.getUsers();
      res.json(users);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch users" });
    }
  });

  app.get("/api/users/:id", async (req, res) => {
    try {
      const user = await storage.getUser(req.params.id);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json(user);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch user" });
    }
  });

  app.post("/api/users", async (req, res) => {
    try {
      const data = insertUserSchema.parse(req.body);
      
      // Check if user with this email already exists
      const existingUser = await storage.getUserByEmail(data.email);
      if (existingUser) {
        return res.status(409).json({ error: "User with this email already exists" });
      }
      
      const user = await storage.createUser(data);
      res.status(201).json(user);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      res.status(500).json({ error: "Failed to create user" });
    }
  });

  app.patch("/api/users/:id", async (req, res) => {
    try {
      const user = await storage.updateUser(req.params.id, req.body);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json(user);
    } catch (error) {
      res.status(500).json({ error: "Failed to update user" });
    }
  });

  app.delete("/api/users/:id", async (req, res) => {
    try {
      await storage.deleteUser(req.params.id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete user" });
    }
  });

  app.post("/api/users/:id/send-invite", async (req, res) => {
    try {
      const user = await storage.getUser(req.params.id);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Generate secure setup token (32 random bytes)
      const setupToken = crypto.randomBytes(32).toString('hex');
      const tokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours from now
      
      // Store the setup token and expiry
      await storage.updateUser(req.params.id, {
        passwordResetToken: setupToken,
        passwordResetExpires: tokenExpiry,
        invitationStatus: "sent"
      });
      
      // Build setup URL
      const appUrl = getAppUrl();
      const setupUrl = `${appUrl}/setup-password/${setupToken}`;
      
      // Send password setup email
      try {
        await sendPasswordSetupEmail(user.email, user.name, setupUrl);
        console.log(`[INVITE] Successfully sent password setup email to ${user.email}`);
        res.json({ success: true, message: "Password setup email sent successfully" });
      } catch (emailError: any) {
        // Log the email error and revert status
        console.error(`[INVITE] Email sending failed for ${user.email}:`, emailError);
        
        // Revert user status since email failed
        await storage.updateUser(req.params.id, {
          passwordResetToken: null,
          passwordResetExpires: null,
          invitationStatus: "pending"
        });
        
        // Return specific error message
        const errorMessage = emailError.message || "Unknown email error";
        return res.status(500).json({ 
          error: "Failed to send invitation email",
          details: errorMessage,
          suggestion: errorMessage.includes('not authorized') 
            ? 'Please verify your email domain in Resend or use onboarding@resend.dev for testing'
            : errorMessage.includes('not configured')
            ? 'Please configure the Resend integration in your Replit settings'
            : 'Please check the server logs for more details'
        });
      }
    } catch (error: any) {
      console.error("[INVITE] Error in send-invite endpoint:", error);
      res.status(500).json({ 
        error: "Failed to send invitation email",
        details: error.message || "Unknown error"
      });
    }
  });

  const surveyNotificationSchema = z.object({
    recipientEmail: z.string().email("Invalid email address"),
  });

  app.post("/api/surveys/:id/send-notification", async (req, res) => {
    try {
      const { recipientEmail } = surveyNotificationSchema.parse(req.body);
      
      const survey = await storage.getSurvey(req.params.id);
      if (!survey) {
        return res.status(404).json({ error: "Survey not found" });
      }
      
      if (!survey.clientId) {
        return res.status(400).json({ error: "Survey has no associated client" });
      }
      
      const client = await storage.getClient(survey.clientId);
      if (!client) {
        return res.status(404).json({ error: "Client not found" });
      }
      
      await sendSurveyNotificationEmail(
        recipientEmail,
        client.name,
        survey.date.toISOString(),
        Number(survey.score) || 0,
        survey.id
      );
      
      res.json({ success: true, message: "Notification email sent successfully" });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error sending survey notification:", error);
      res.status(500).json({ error: "Failed to send notification email" });
    }
  });

  const customEmailSchema = z.object({
    to: z.string().email("Invalid email address"),
    subject: z.string().min(1, "Subject is required").max(200, "Subject too long"),
    htmlContent: z.string().min(1, "Content is required").max(50000, "Content too long"),
  });

  app.post("/api/emails/send-custom", async (req, res) => {
    try {
      const { to, subject, htmlContent } = customEmailSchema.parse(req.body);
      
      await sendCustomEmail(to, subject, htmlContent);
      
      res.json({ success: true, message: "Email sent successfully" });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error sending custom email:", error);
      res.status(500).json({ error: "Failed to send email" });
    }
  });

  // ============================================================
  // Report Templates Routes
  // ============================================================

  // Get all report templates
  app.get("/api/report-templates", async (_req, res) => {
    try {
      const templates = await storage.getReportTemplates();
      res.json(templates);
    } catch (error) {
      console.error("Error fetching report templates:", error);
      res.status(500).json({ error: "Failed to fetch report templates" });
    }
  });

  // Get sample data for live preview (MUST be before :id route)
  app.get("/api/report-templates/sample-data", async (req, res) => {
    try {
      const { generateSampleData } = await import('./report-generator.js');
      const sampleData = generateSampleData();
      res.json(sampleData);
    } catch (error) {
      console.error("Error generating sample data:", error);
      res.status(500).json({ error: "Failed to generate sample data" });
    }
  });

  // Get a single report template
  app.get("/api/report-templates/:id", async (req, res) => {
    try {
      const template = await storage.getReportTemplate(req.params.id);
      if (!template) {
        return res.status(404).json({ error: "Report template not found" });
      }
      res.json(template);
    } catch (error) {
      console.error("Error fetching report template:", error);
      res.status(500).json({ error: "Failed to fetch report template" });
    }
  });

  // Create a new report template
  app.post("/api/report-templates", async (req, res) => {
    try {
      const validatedData = insertReportTemplateSchema.parse(req.body);
      const template = await storage.createReportTemplate(validatedData);
      res.status(201).json(template);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error creating report template:", error);
      res.status(500).json({ error: "Failed to create report template" });
    }
  });

  // Update a report template
  app.patch("/api/report-templates/:id", async (req, res) => {
    try {
      const validatedData = insertReportTemplateSchema.partial().parse(req.body);
      const template = await storage.updateReportTemplate(req.params.id, validatedData);
      if (!template) {
        return res.status(404).json({ error: "Report template not found" });
      }
      res.json(template);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error updating report template:", error);
      res.status(500).json({ error: "Failed to update report template" });
    }
  });

  // Delete a report template
  app.delete("/api/report-templates/:id", async (req, res) => {
    try {
      // Check if any clients are using this template as their default
      const allClients = await storage.getClients();
      const clientsUsingTemplate = allClients.filter(
        client => client.defaultReportTemplateId === req.params.id
      );
      
      if (clientsUsingTemplate.length > 0) {
        const clientNames = clientsUsingTemplate.map(c => c.name).join(", ");
        return res.status(400).json({ 
          error: "Cannot delete report template",
          reason: "This template is currently assigned as the default template for one or more clients",
          affectedClients: clientsUsingTemplate.map(c => ({ id: c.id, name: c.name })),
          hint: `Please remove this template from the following clients first: ${clientNames}`
        });
      }
      
      await storage.deleteReportTemplate(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting report template:", error);
      res.status(500).json({ error: "Failed to delete report template" });
    }
  });

  // Get zones for a template
  app.get("/api/report-templates/:id/zones", async (req, res) => {
    try {
      const zones = await storage.getReportTemplateZones(req.params.id);
      res.json(zones);
    } catch (error) {
      console.error("Error fetching template zones:", error);
      res.status(500).json({ error: "Failed to fetch template zones" });
    }
  });

  // Create a new zone for a template
  app.post("/api/report-templates/:id/zones", async (req, res) => {
    try {
      const validatedData = insertReportTemplateZoneSchema.parse({
        ...req.body,
        templateId: req.params.id,
      });
      const zone = await storage.createReportTemplateZone(validatedData);
      res.status(201).json(zone);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error creating template zone:", error);
      res.status(500).json({ error: "Failed to create template zone" });
    }
  });

  // Update a template zone
  app.patch("/api/report-templates/:templateId/zones/:zoneId", async (req, res) => {
    try {
      const validatedData = insertReportTemplateZoneSchema.partial().parse(req.body);
      const zone = await storage.updateReportTemplateZone(req.params.zoneId, validatedData);
      if (!zone) {
        return res.status(404).json({ error: "Template zone not found" });
      }
      res.json(zone);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error updating template zone:", error);
      res.status(500).json({ error: "Failed to update template zone" });
    }
  });

  // Delete a template zone
  app.delete("/api/report-templates/:templateId/zones/:zoneId", async (req, res) => {
    try {
      await storage.deleteReportTemplateZone(req.params.zoneId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting template zone:", error);
      res.status(500).json({ error: "Failed to delete template zone" });
    }
  });

  // Get blocks for a template
  app.get("/api/report-templates/:id/blocks", async (req, res) => {
    try {
      const blocks = await storage.getReportTemplateBlocks(req.params.id);
      res.json(blocks);
    } catch (error) {
      console.error("Error fetching template blocks:", error);
      res.status(500).json({ error: "Failed to fetch template blocks" });
    }
  });

  // Create a new block for a template
  app.post("/api/report-templates/:id/blocks", async (req, res) => {
    try {
      const validatedData = insertReportTemplateBlockSchema.parse({
        ...req.body,
        templateId: req.params.id,
      });
      const block = await storage.createReportTemplateBlock(validatedData);
      res.status(201).json(block);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error creating template block:", error);
      res.status(500).json({ error: "Failed to create template block" });
    }
  });

  // Update a template block
  app.patch("/api/report-template-blocks/:id", async (req, res) => {
    try {
      const validatedData = insertReportTemplateBlockSchema.partial().parse(req.body);
      
      // Get the existing block to find its template
      const existingBlock = await storage.getReportTemplateBlock(req.params.id);
      if (!existingBlock) {
        return res.status(404).json({ error: "Template block not found" });
      }

      // Get the template to access allowedVariables
      const template = await storage.getReportTemplate(existingBlock.templateId);
      if (!template) {
        return res.status(404).json({ error: "Template not found" });
      }

      // Validate variables in content if content is being updated
      if (validatedData.content) {
        const { validateBlockContent } = await import('./utils.js');
        const allowedVars = Array.isArray(template.allowedVariables) 
          ? template.allowedVariables 
          : [];
        const validation = validateBlockContent(
          validatedData.content,
          allowedVars
        );
        
        if (!validation.isValid) {
          return res.status(400).json({
            error: "Invalid variables in content",
            invalidVariables: validation.invalidVariables,
            message: `The following variables are not allowed: ${validation.invalidVariables.map(v => `{{${v}}}`).join(", ")}`
          });
        }
      }

      const block = await storage.updateReportTemplateBlock(req.params.id, validatedData);
      if (!block) {
        return res.status(404).json({ error: "Template block not found" });
      }
      res.json(block);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error updating template block:", error);
      res.status(500).json({ error: "Failed to update template block" });
    }
  });

  // Delete a template block
  app.delete("/api/report-template-blocks/:id", async (req, res) => {
    try {
      await storage.deleteReportTemplateBlock(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting template block:", error);
      res.status(500).json({ error: "Failed to delete template block" });
    }
  });

  // Reorder template blocks
  const reorderBlocksSchema = z.object({
    blocks: z.array(z.object({
      id: z.string(),
      orderIndex: z.number(),
    })),
  });

  app.post("/api/report-template-blocks/reorder", async (req, res) => {
    try {
      const { blocks } = reorderBlocksSchema.parse(req.body);
      await storage.reorderReportTemplateBlocks(blocks);
      res.json({ success: true });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error reordering template blocks:", error);
      res.status(500).json({ error: "Failed to reorder template blocks" });
    }
  });

  // Get assets for a template
  app.get("/api/report-templates/:id/assets", async (req, res) => {
    try {
      const assets = await storage.getReportAssets(req.params.id);
      res.json(assets);
    } catch (error) {
      console.error("Error fetching template assets:", error);
      res.status(500).json({ error: "Failed to fetch template assets" });
    }
  });

  // Upload an asset for a template
  app.post("/api/report-templates/:id/assets", (req, res) => {
    reportAssetUpload.single("file")(req, res, async (err) => {
      try {
        // Handle multer errors
        if (err) {
          if (err.message === 'Only image files are allowed') {
            return res.status(400).json({ error: "Only image files are allowed (PNG, JPG, GIF, WEBP)" });
          }
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: "File size exceeds 10MB limit" });
          }
          console.error("Multer error:", err);
          return res.status(400).json({ error: "File upload failed" });
        }

        if (!req.file) {
          return res.status(400).json({ error: "No file uploaded" });
        }

        const assetData = insertReportAssetSchema.parse({
          templateId: req.params.id,
          type: req.body.assetType || "image",
          filename: req.file.originalname,
          url: `/${req.file.path.replace(/\\/g, '/')}`, // Normalize Windows paths
          metadata: {
            fileSize: req.file.size,
            mimeType: req.file.mimetype,
            originalPath: req.file.path,
          },
        });

        const asset = await storage.createReportAsset(assetData);
        res.status(201).json(asset);
      } catch (error) {
        if (error instanceof z.ZodError) {
          return res.status(400).json({ error: error.errors });
        }
        console.error("Error uploading template asset:", error);
        res.status(500).json({ error: "Failed to upload template asset" });
      }
    });
  });

  // Delete an asset
  app.delete("/api/report-assets/:id", async (req, res) => {
    try {
      await storage.deleteReportAsset(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting template asset:", error);
      res.status(500).json({ error: "Failed to delete template asset" });
    }
  });

  // Preview a report template with sample data
  app.post("/api/report-templates/:id/preview", async (req, res) => {
    try {
      const template = await storage.getReportTemplate(req.params.id);
      if (!template) {
        return res.status(404).json({ error: "Template not found" });
      }

      const blocks = await storage.getReportTemplateBlocks(req.params.id);
      
      const { generateReport, generateSampleData } = await import('./report-generator.js');
      const sampleData = generateSampleData();
      const generatedReport = generateReport(template, blocks, sampleData);
      
      res.json(generatedReport);
    } catch (error) {
      console.error("Error generating preview:", error);
      res.status(500).json({ error: "Failed to generate preview" });
    }
  });

  // Download PDF preview with sample data (shared handler)
  const downloadPDFPreview = async (req: any, res: any) => {
    try {
      const template = await storage.getReportTemplate(req.params.id);
      if (!template) {
        return res.status(404).json({ error: "Template not found" });
      }

      const blocks = await storage.getReportTemplateBlocks(req.params.id);
      
      const { generateReport, generateSampleData } = await import('./report-generator.js');
      const sampleData = generateSampleData();
      const generatedReport = generateReport(template, blocks, sampleData);
      
      // Generate PDF
      const { generatePDF } = await import('./pdf-generator.js');
      const pdfBuffer = await generatePDF(generatedReport);
      
      // Set headers for PDF download
      const fileName = `${template.name.replace(/[^a-z0-9]/gi, '_')}_Preview.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      
      res.send(pdfBuffer);
    } catch (error) {
      console.error("Error generating PDF preview:", error);
      res.status(500).json({ error: "Failed to generate PDF preview" });
    }
  };

  // Support both GET and POST for PDF download
  app.get("/api/report-templates/:id/download-preview", downloadPDFPreview);
  app.post("/api/report-templates/:id/download-preview", downloadPDFPreview);

  // Generate a report with provided data
  const generateReportSchema = z.object({
    data: z.record(z.any()),
  });

  app.post("/api/report-templates/:id/generate", async (req, res) => {
    try {
      const { data } = generateReportSchema.parse(req.body);
      
      const template = await storage.getReportTemplate(req.params.id);
      if (!template) {
        return res.status(404).json({ error: "Template not found" });
      }

      const blocks = await storage.getReportTemplateBlocks(req.params.id);
      
      const { generateReport } = await import('./report-generator.js');
      const generatedReport = generateReport(template, blocks, data);
      
      res.json(generatedReport);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error generating report:", error);
      res.status(500).json({ error: "Failed to generate report" });
    }
  });

  // Generate a report from a survey
  app.post("/api/surveys/:surveyId/report", async (req, res) => {
    try {
      const { templateId } = z.object({ templateId: z.string() }).parse(req.body);
      
      // Fetch survey with related data
      const survey = await storage.getSurvey(req.params.surveyId);
      if (!survey) {
        return res.status(404).json({ error: "Survey not found" });
      }
      
      // Fetch related entities
      const [client, project, surveyTemplate] = await Promise.all([
        survey.clientId ? storage.getClient(survey.clientId) : null,
        survey.projectId ? storage.getProject(survey.projectId) : null,
        storage.getTemplate(survey.templateId),
      ]);
      
      // Fetch contacts for the client
      const contacts = client
        ? await storage.getContactsByClient(client.id)
        : [];
      
      // Fetch survey responses
      const responses = await storage.getSurveySubsectionResponses(survey.id);
      
      // Transform survey data to flat object
      const { transformSurveyDataForReport } = await import('./utils.js');
      const reportData = transformSurveyDataForReport({
        survey,
        client: client || undefined,
        project: project || undefined,
        template: surveyTemplate || undefined,
        contacts,
        responses,
      });
      
      // Get report template and generate report
      const reportTemplate = await storage.getReportTemplate(templateId);
      if (!reportTemplate) {
        return res.status(404).json({ error: "Report template not found" });
      }
      
      const blocks = await storage.getReportTemplateBlocks(templateId);
      const { generateReport } = await import('./report-generator.js');
      const generatedReport = generateReport(reportTemplate, blocks, reportData);
      
      res.json(generatedReport);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error generating survey report:", error);
      res.status(500).json({ error: "Failed to generate survey report" });
    }
  });

  // Download PDF report from a survey
  app.post("/api/surveys/:surveyId/download-report", async (req, res) => {
    try {
      const { templateId } = z.object({ templateId: z.string() }).parse(req.body);
      
      // Fetch survey with related data
      const survey = await storage.getSurvey(req.params.surveyId);
      if (!survey) {
        return res.status(404).json({ error: "Survey not found" });
      }
      
      // Fetch related entities
      const [client, project, surveyTemplate] = await Promise.all([
        survey.clientId ? storage.getClient(survey.clientId) : null,
        survey.projectId ? storage.getProject(survey.projectId) : null,
        storage.getTemplate(survey.templateId),
      ]);
      
      // Fetch contacts for the client
      const contacts = client
        ? await storage.getContactsByClient(client.id)
        : [];
      
      // Fetch survey responses
      const responses = await storage.getSurveySubsectionResponses(survey.id);
      
      // Transform survey data to flat object
      const { transformSurveyDataForReport } = await import('./utils.js');
      const reportData = transformSurveyDataForReport({
        survey,
        client: client || undefined,
        project: project || undefined,
        template: surveyTemplate || undefined,
        contacts,
        responses,
      });
      
      // Get report template and generate report
      const reportTemplate = await storage.getReportTemplate(templateId);
      if (!reportTemplate) {
        return res.status(404).json({ error: "Report template not found" });
      }
      
      const blocks = await storage.getReportTemplateBlocks(templateId);
      const { generateReport } = await import('./report-generator.js');
      const generatedReport = generateReport(reportTemplate, blocks, reportData);
      
      // Generate PDF
      const { generatePDF } = await import('./pdf-generator.js');
      const pdfBuffer = await generatePDF(generatedReport);
      
      // Set headers for PDF download
      const projectName = project?.name || 'Report';
      const fileName = `${reportTemplate.name}_${projectName}_${new Date().toISOString().split('T')[0]}.pdf`.replace(/[^a-z0-9_.-]/gi, '_');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      
      res.send(pdfBuffer);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error generating survey PDF:", error);
      res.status(500).json({ error: "Failed to generate survey PDF" });
    }
  });

  // Search for address suggestions
  app.get("/api/addresses/search", async (req, res) => {
    try {
      const query = req.query.q as string;
      const limit = parseInt(req.query.limit as string) || 5;
      
      if (!query || query.trim().length < 3) {
        return res.json([]);
      }

      const suggestions = await searchAddresses(query, limit);
      res.json(suggestions);
    } catch (error) {
      console.error("Error searching addresses:", error);
      res.status(500).json({ error: "Failed to search addresses" });
    }
  });

  // ==========================================
  // SIMPLIFIED LOCATION SURVEY SYSTEM ROUTES
  // ==========================================

  // Location Templates - Get all templates
  app.get("/api/location-templates", requireAuth, async (_req, res) => {
    try {
      const templates = await storage.getLocationTemplates();
      res.json(templates);
    } catch (error) {
      console.error("Error fetching location templates:", error);
      res.status(500).json({ error: "Failed to fetch location templates" });
    }
  });

  // Location Templates - Get template with items
  app.get("/api/location-templates/:id", requireAuth, async (req, res) => {
    try {
      const template = await storage.getLocationTemplateWithItems(req.params.id);
      if (!template) {
        return res.status(404).json({ error: "Template not found" });
      }
      res.json(template);
    } catch (error) {
      console.error("Error fetching location template:", error);
      res.status(500).json({ error: "Failed to fetch location template" });
    }
  });

  // Location Templates - Create template
  app.post("/api/location-templates", requireAuth, async (req, res) => {
    try {
      const validated = insertLocationTemplateSchema.parse(req.body);
      const template = await storage.createLocationTemplate(validated);
      res.status(201).json(template);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error creating location template:", error);
      res.status(500).json({ error: "Failed to create location template" });
    }
  });

  // Location Templates - Update template
  app.put("/api/location-templates/:id", requireAuth, async (req, res) => {
    try {
      const validated = insertLocationTemplateSchema.partial().parse(req.body);
      const template = await storage.updateLocationTemplate(req.params.id, validated);
      if (!template) {
        return res.status(404).json({ error: "Template not found" });
      }
      res.json(template);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error updating location template:", error);
      res.status(500).json({ error: "Failed to update location template" });
    }
  });

  // Location Templates - Delete template
  app.delete("/api/location-templates/:id", requireAuth, async (req, res) => {
    try {
      await storage.deleteLocationTemplate(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting location template:", error);
      res.status(500).json({ error: "Failed to delete location template" });
    }
  });

  // Location Template Items - Create item
  app.post("/api/location-template-items", requireAuth, async (req, res) => {
    try {
      const validated = insertLocationTemplateItemSchema.parse(req.body);
      const item = await storage.createLocationTemplateItem(validated);
      res.status(201).json(item);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error creating location template item:", error);
      res.status(500).json({ error: "Failed to create location template item" });
    }
  });

  // Location Template Items - Update item
  app.put("/api/location-template-items/:id", requireAuth, async (req, res) => {
    try {
      const validated = insertLocationTemplateItemSchema.partial().parse(req.body);
      const item = await storage.updateLocationTemplateItem(req.params.id, validated);
      if (!item) {
        return res.status(404).json({ error: "Template item not found" });
      }
      res.json(item);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error updating location template item:", error);
      res.status(500).json({ error: "Failed to update location template item" });
    }
  });

  // Location Template Items - Delete item
  app.delete("/api/location-template-items/:id", requireAuth, async (req, res) => {
    try {
      await storage.deleteLocationTemplateItem(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting location template item:", error);
      res.status(500).json({ error: "Failed to delete location template item" });
    }
  });

  // Location Template Items - Reorder items
  app.post("/api/location-template-items/reorder", requireAuth, async (req, res) => {
    try {
      const items = req.body as { id: string; order: number }[];
      await storage.reorderLocationTemplateItems(items);
      res.status(200).json({ success: true });
    } catch (error) {
      console.error("Error reordering location template items:", error);
      res.status(500).json({ error: "Failed to reorder location template items" });
    }
  });

  // Location Surveys - Get all surveys
  app.get("/api/location-surveys", requireAuth, async (req, res) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const surveys = await storage.getLocationSurveys(page, limit);
      res.json(surveys);
    } catch (error) {
      console.error("Error fetching location surveys:", error);
      res.status(500).json({ error: "Failed to fetch location surveys" });
    }
  });

  // Location Surveys - Get survey with items and photos
  app.get("/api/location-surveys/:id", requireAuth, async (req, res) => {
    try {
      const survey = await storage.getLocationSurveyWithItems(req.params.id);
      if (!survey) {
        return res.status(404).json({ error: "Survey not found" });
      }
      res.json(survey);
    } catch (error) {
      console.error("Error fetching location survey:", error);
      res.status(500).json({ error: "Failed to fetch location survey" });
    }
  });

  // Location Surveys - Create survey (optionally from template)
  app.post("/api/location-surveys", requireAuth, async (req, res) => {
    try {
      const user = req.user as any;
      const surveyData = {
        ...req.body,
        conductedBy: user?.name || user?.email || "Unknown User",
      };
      const validated = insertLocationSurveySchema.parse(surveyData);
      const survey = await storage.createLocationSurvey(validated);
      
      // If creating from a template, clone the template items
      if (validated.templateId) {
        const templateItems = await storage.getLocationTemplateItems(validated.templateId);
        
        // Create survey items from template items in a transaction
        await Promise.all(
          templateItems.map((templateItem, index) =>
            storage.createLocationSurveyItem({
              surveyId: survey.id,
              title: templateItem.title,
              description: null,
              order: index,
            })
          )
        );
      }
      
      // Return survey with items
      const surveyWithItems = await storage.getLocationSurveyWithItems(survey.id);
      res.status(201).json(surveyWithItems);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error creating location survey:", error);
      res.status(500).json({ error: "Failed to create location survey" });
    }
  });

  // Location Surveys - Update survey
  app.put("/api/location-surveys/:id", requireAuth, async (req, res) => {
    try {
      const validated = insertLocationSurveySchema.partial().parse(req.body);
      const survey = await storage.updateLocationSurvey(req.params.id, validated);
      if (!survey) {
        return res.status(404).json({ error: "Survey not found" });
      }
      res.json(survey);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error updating location survey:", error);
      res.status(500).json({ error: "Failed to update location survey" });
    }
  });

  // Location Surveys - Delete survey
  app.delete("/api/location-surveys/:id", requireAuth, async (req, res) => {
    try {
      await storage.deleteLocationSurvey(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting location survey:", error);
      res.status(500).json({ error: "Failed to delete location survey" });
    }
  });

  // Location Survey Items - Create item
  app.post("/api/location-survey-items", requireAuth, async (req, res) => {
    try {
      const validated = insertLocationSurveyItemSchema.parse(req.body);
      const item = await storage.createLocationSurveyItem(validated);
      res.status(201).json(item);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error creating location survey item:", error);
      res.status(500).json({ error: "Failed to create location survey item" });
    }
  });

  // Location Survey Items - Update item
  app.put("/api/location-survey-items/:id", requireAuth, async (req, res) => {
    try {
      const validated = insertLocationSurveyItemSchema.partial().parse(req.body);
      const item = await storage.updateLocationSurveyItem(req.params.id, validated);
      if (!item) {
        return res.status(404).json({ error: "Survey item not found" });
      }
      res.json(item);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error updating location survey item:", error);
      res.status(500).json({ error: "Failed to update location survey item" });
    }
  });

  // Location Survey Items - Delete item
  app.delete("/api/location-survey-items/:id", requireAuth, async (req, res) => {
    try {
      await storage.deleteLocationSurveyItem(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting location survey item:", error);
      res.status(500).json({ error: "Failed to delete location survey item" });
    }
  });

  // Location Survey Photos - Upload single photo
  app.post("/api/location-survey-photos", requireAuth, upload.single("photo"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      const { surveyItemId, order, caption } = req.body;
      const photoData = {
        surveyItemId,
        url: `/uploads/${req.file.filename}`,
        filename: req.file.originalname,
        caption: caption || null,
        order: parseInt(order) || 0,
      };

      const validated = insertLocationSurveyPhotoSchema.parse(photoData);
      const photo = await storage.createLocationSurveyPhoto(validated);
      res.status(201).json(photo);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error uploading location survey photo:", error);
      res.status(500).json({ error: "Failed to upload photo" });
    }
  });

  // Location Survey Photos - Bulk upload photos (supports 150-200+ photos)
  app.post("/api/location-survey-photos/bulk", requireAuth, upload.array("photos", 250), async (req, res) => {
    try {
      if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
        return res.status(400).json({ error: "No files uploaded" });
      }

      const { surveyItemId } = req.body;
      if (!surveyItemId) {
        return res.status(400).json({ error: "surveyItemId is required" });
      }

      // Get existing photo count to continue ordering
      const existingPhotos = await storage.getLocationSurveyPhotos(surveyItemId);
      let startOrder = existingPhotos.length;

      // Create photo records for all uploaded files
      const photos = await Promise.all(
        req.files.map(async (file, index) => {
          const photoData = {
            surveyItemId,
            url: `/uploads/${file.filename}`,
            filename: file.originalname,
            caption: null,
            order: startOrder + index,
          };

          const validated = insertLocationSurveyPhotoSchema.parse(photoData);
          return await storage.createLocationSurveyPhoto(validated);
        })
      );

      res.status(201).json({ 
        success: true, 
        count: photos.length,
        photos 
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error bulk uploading location survey photos:", error);
      res.status(500).json({ error: "Failed to bulk upload photos" });
    }
  });

  // Location Survey Photos - Update photo (caption, order)
  app.put("/api/location-survey-photos/:id", requireAuth, async (req, res) => {
    try {
      const validated = insertLocationSurveyPhotoSchema.partial().parse(req.body);
      const photo = await storage.updateLocationSurveyPhoto(req.params.id, validated);
      if (!photo) {
        return res.status(404).json({ error: "Photo not found" });
      }
      res.json(photo);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error updating location survey photo:", error);
      res.status(500).json({ error: "Failed to update photo" });
    }
  });

  // Location Survey Photos - Delete photo
  app.delete("/api/location-survey-photos/:id", requireAuth, async (req, res) => {
    try {
      await storage.deleteLocationSurveyPhoto(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting location survey photo:", error);
      res.status(500).json({ error: "Failed to delete photo" });
    }
  });

  // Location Survey Photos - Reorder photos
  app.post("/api/location-survey-photos/reorder", requireAuth, async (req, res) => {
    try {
      const photos = req.body as { id: string; order: number }[];
      await storage.reorderLocationSurveyPhotos(photos);
      res.status(200).json({ success: true });
    } catch (error) {
      console.error("Error reordering location survey photos:", error);
      res.status(500).json({ error: "Failed to reorder photos" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
