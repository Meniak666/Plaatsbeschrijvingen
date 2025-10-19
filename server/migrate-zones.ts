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

      if (existingZones.length > 0) {
        console.log(`  ✓ Template already has ${existingZones.length} zones, skipping`);
        continue;
      }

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

      // Update existing blocks to map old zone names to new zone keys
      const blocks = await db
        .select()
        .from(reportTemplateBlocks)
        .where(eq(reportTemplateBlocks.templateId, template.id));

      console.log(`  Found ${blocks.length} blocks to update`);

      // Map old zone names to new zone keys
      const zoneMapping: Record<string, string> = {
        topHeader: "header",
        rightHeader: "header",
        body: "body",
        footer: "footer",
      };

      for (const block of blocks) {
        const newZoneKey = zoneMapping[block.layoutZone] || "body";
        
        if (newZoneKey !== block.layoutZone) {
          await db
            .update(reportTemplateBlocks)
            .set({ layoutZone: newZoneKey })
            .where(eq(reportTemplateBlocks.id, block.id));
          console.log(`  ✓ Updated block ${block.id}: ${block.layoutZone} → ${newZoneKey}`);
        }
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
