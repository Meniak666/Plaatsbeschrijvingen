import { storage } from "./storage";

export async function seedDefaultAiDomains() {
  try {
    console.log("[SEED] Checking for existing AI domains...");
    const existing = await storage.getAiDomains();
    
    if (existing.length > 0) {
      console.log(`[SEED] Found ${existing.length} existing AI domains, skipping seed`);
      return;
    }

    console.log("[SEED] Creating default AI domains...");

    // 1. General Construction Safety (Default domain for backward compatibility)
    await storage.createAiDomain({
      name: "General Construction Safety",
      systemPrompt: "You are a construction safety inspector AI. Analyze this photo for BOTH safety violations AND good safety practices.",
      categories: [
        "Persoonlijke Beschermingsmiddelen",
        "Valgevaar",
        "Sleufveiligheid",
        "Elektrische Veiligheid",
        "Orde en Netheid",
        "Gereedschap",
        "Brandveiligheid",
        "Overige"
      ],
      analysisGuidelines: `Look for:
VIOLATIONS (negative findings):
- Missing or improper Personal Protective Equipment (PPE): hard hats, safety glasses, gloves, safety boots, high-visibility vests
- Fall hazards: unguarded edges, missing railings, improper scaffolding
- Trench safety: depth > 1.2m without reinforcement, improper shoring
- Electrical hazards: exposed wiring, improper grounding
- Housekeeping: trip hazards, cluttered walkways, debris
- Equipment issues: damaged tools, improper storage
- Fire safety: blocked exits, improper storage of flammable materials

GOOD PRACTICES (positive findings):
- Proper use of PPE: correctly worn hard hats, safety glasses, gloves, high-visibility vests
- Well-secured fall protection: proper railings, safety harnesses, edge protection
- Properly reinforced trenches: adequate shoring, safe depth markers
- Good housekeeping: clean walkways, organized materials, clear access routes
- Proper equipment use and storage
- Clear emergency exits and fire safety compliance`,
      active: true
    });

    // 2. Asbestos Inspection
    await storage.createAiDomain({
      name: "Asbestos Inspection",
      systemPrompt: "You are a specialized asbestos safety inspector AI. Analyze this photo for potential asbestos-containing materials, handling procedures, and safety compliance.",
      categories: [
        "Asbestmaterialen",
        "Blootstellingsrisico",
        "Beschermingsmaatregelen",
        "Afschermings- en Afzetmaatregelen",
        "Afvalverwerking",
        "Signalisatie",
        "Overige"
      ],
      analysisGuidelines: `Look for:
VIOLATIONS (negative findings):
- Suspected asbestos-containing materials: corrugated roofing, floor tiles, pipe insulation, ceiling panels
- Improper handling: dry cutting, breaking, or disturbing suspect materials without proper containment
- Missing protective measures: absence of respiratory protection (FFP3/P3 masks), inadequate protective clothing
- Lack of containment: unenclosed work areas, missing negative pressure units
- Poor waste management: improper bagging, unlabeled waste containers
- Inadequate signage: missing asbestos warning signs, no restricted area markings
- Worker exposure risks: visible dust, workers in proximity without protection

GOOD PRACTICES (positive findings):
- Proper identification and labeling of asbestos materials
- Adequate respiratory protection: workers wearing FFP3/P3 masks
- Full protective clothing: disposable coveralls, gloves, boots
- Effective containment: sealed work areas, negative pressure systems
- Wet methods: proper wetting of materials before removal
- Safe waste handling: double-bagged waste, properly labeled containers
- Clear signage: visible asbestos warning signs, restricted access markers
- Decontamination facilities: proper airlocks, washing stations`,
      active: true
    });

    // 3. Location Descriptions (for overview photos)
    await storage.createAiDomain({
      name: "Location Description",
      systemPrompt: "You are a construction site documentation AI. Analyze this photo to generate accurate, detailed descriptions of the construction site location, type of work, and site characteristics.",
      categories: [
        "Locatiebeschrijving",
        "Type Werkzaamheden",
        "Omgevingskenmerken",
        "Toegankelijkheid",
        "Overige"
      ],
      analysisGuidelines: `Analyze for:
SITE CHARACTERISTICS:
- Type of construction: residential, commercial, industrial, infrastructure (roads, bridges, utilities)
- Building phase: excavation, foundation, structural, finishing, renovation, demolition
- Site layout: building footprint, access routes, material storage areas, equipment placement
- Environmental context: urban, suburban, rural setting
- Neighboring structures: proximity to other buildings, roads, utilities

WORK TYPE IDENTIFICATION:
- Primary activities: earthworks, concrete work, steel erection, masonry, roofing, utilities installation
- Scale of operations: small renovation, medium construction, large infrastructure project
- Specialty work: trenching, scaffolding, heavy equipment operation, specialized installations

LOCATION DETAILS:
- Address visibility: street names, building numbers, postal codes on signage
- Landmarks: notable nearby buildings, intersections, geographic features
- Access points: main entrance, vehicle access, pedestrian routes
- Site boundaries: fencing, barriers, property lines

Be specific, factual, and comprehensive. Focus on observable details that help identify and describe the construction site accurately.`,
      active: true
    });

    console.log("[SEED] Successfully created 3 default AI domains");
  } catch (error) {
    console.error("[SEED] Failed to seed AI domains:", error);
    throw error;
  }
}
