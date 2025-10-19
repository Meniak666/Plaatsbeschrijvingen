/**
 * Migration script to create default zones for existing report templates
 * This ensures backward compatibility when adding the zones feature
 */

import { db } from "./db";
import { reportTemplates, reportTemplateZones, reportTemplateBlocks } from "@shared/schema";
import { eq } from "drizzle-orm";

async function migrateZones() {
  console.log("Starting zone migration...");

  try {
    // Get all existing templates
    const templates = await db.select().from(reportTemplates);
    console.log(`Found ${templates.length} templates to migrate`);

    for (const template of templates) {
      console.log(`\nMigrating template: ${template.name} (${template.id})`);

      // Check if this template already has zones
      const existingZones = await db
        .select()
        .from(reportTemplateZones)
        .where(eq(reportTemplateZones.templateId, template.id));

      let zonesCreated = false;
      if (existingZones.length > 0) {
        console.log(`  ✓ Template already has ${existingZones.length} zones`);
        console.log(`  Still checking blocks for zone key updates...`);
      } else {
        // Create default zones for this template
        const defaultZones = [
          { name: "Header", zoneKey: "header", orderIndex: 1 },
          { name: "Body", zoneKey: "body", orderIndex: 2 },
          { name: "Footer", zoneKey: "footer", orderIndex: 3 },
        ];

        for (const zone of defaultZones) {
          await db.insert(reportTemplateZones).values({
            templateId: template.id,
            name: zone.name,
            zoneKey: zone.zoneKey,
            orderIndex: zone.orderIndex,
          });
          console.log(`  ✓ Created zone: ${zone.name} (${zone.zoneKey})`);
        }
        zonesCreated = true;
      }

      // Update existing blocks to map old zone names to new zone keys
      const blocks = await db
        .select()
        .from(reportTemplateBlocks)
        .where(eq(reportTemplateBlocks.templateId, template.id));

      console.log(`  Found ${blocks.length} blocks to check`);

      // Comprehensive mapping of all possible legacy zone keys to new zone keys
      const zoneMapping: Record<string, string> = {
        // Header variations (including the canonical "header" key)
        header: "header",
        topHeader: "header",
        rightHeader: "header",
        leftHeader: "header",
        headerTop: "header",
        headerLeft: "header",
        headerRight: "header",
        // Body variations (including the canonical "body" key)
        body: "body",
        content: "body",
        main: "body",
        mainContent: "body",
        // Footer variations (including the canonical "footer" key)
        footer: "footer",
        bottomSection: "footer",
        footerBottom: "footer",
      };

      let updatedCount = 0;
      let skippedCount = 0;
      let unknownZones: string[] = [];

      for (const block of blocks) {
        const newZoneKey = zoneMapping[block.layoutZone];
        
        if (!newZoneKey) {
          // Unknown zone key - use "body" as fallback and log warning
          console.log(`  ⚠ Warning: Unknown zone key "${block.layoutZone}" for block ${block.id.substring(0, 8)}, mapping to "body"`);
          unknownZones.push(block.layoutZone);
          await db
            .update(reportTemplateBlocks)
            .set({ layoutZone: "body" })
            .where(eq(reportTemplateBlocks.id, block.id));
          updatedCount++;
        } else if (newZoneKey !== block.layoutZone) {
          // Zone key needs to be updated
          await db
            .update(reportTemplateBlocks)
            .set({ layoutZone: newZoneKey })
            .where(eq(reportTemplateBlocks.id, block.id));
          console.log(`  ✓ Updated block ${block.id.substring(0, 8)}: ${block.layoutZone} → ${newZoneKey}`);
          updatedCount++;
        } else {
          // Zone key is already correct
          console.log(`  - Block ${block.id.substring(0, 8)}: ${block.layoutZone} (no change needed)`);
          skippedCount++;
        }
      }

      console.log(`  Summary: ${updatedCount} updated, ${skippedCount} unchanged`);
      if (unknownZones.length > 0) {
        console.log(`  Unknown zones encountered: ${unknownZones.join(", ")}`);
      }
    }

    console.log("\n✅ Zone migration completed successfully!");
  } catch (error) {
    console.error("❌ Error during zone migration:", error);
    throw error;
  }
}

// Run the migration
migrateZones()
  .then(() => {
    console.log("Migration finished");
    process.exit(0);
  })
  .catch((error) => {
    console.error("Migration failed:", error);
    process.exit(1);
  });
