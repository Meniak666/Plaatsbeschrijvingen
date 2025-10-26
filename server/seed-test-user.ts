import { storage } from "./storage";
import bcrypt from "bcrypt";

/**
 * Seed script to create a test user for automated testing
 * Credentials: agent-test@safetypro.dev / TestAgent2025!
 */
async function seedTestUser() {
  const testEmail = "agent-test@safetypro.dev";
  const testPassword = "TestAgent2025!";
  const testName = "Agent Test User";

  try {
    // Check if test user already exists
    const existingUser = await storage.getUserByEmail(testEmail);
    
    if (existingUser) {
      console.log(`✓ Test user already exists: ${testEmail}`);
      console.log(`  User ID: ${existingUser.id}`);
      console.log(`  Name: ${existingUser.name}`);
      return;
    }

    // Hash the password
    const passwordHash = await bcrypt.hash(testPassword, 10);

    // Create test user
    const user = await storage.createUser({
      email: testEmail,
      name: testName,
      passwordHash,
      canManageUsers: true,
      canManageClients: true,
      canManageTemplates: true,
      canManageDocuments: true,
      canManageContacts: true,
      canViewReports: true,
      canScheduleSurveys: true,
      canConductSurveys: true,
      invitationStatus: "active",
    });

    console.log(`✓ Test user created successfully!`);
    console.log(`  Email: ${testEmail}`);
    console.log(`  Password: ${testPassword}`);
    console.log(`  User ID: ${user.id}`);
    console.log(`  Name: ${user.name}`);
    console.log(`\n  This user has all permissions enabled for testing.`);
  } catch (error) {
    console.error(`✗ Failed to create test user:`, error);
    throw error;
  }
}

// Run the seed function
seedTestUser()
  .then(() => {
    console.log('\n✓ Seed completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n✗ Seed failed:', error);
    process.exit(1);
  });
