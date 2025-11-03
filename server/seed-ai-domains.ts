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

    // 1. General Construction & Infrastructure Safety (Default comprehensive domain)
    await storage.createAiDomain({
      name: "General Construction & Infrastructure Safety",
      systemPrompt: "You are a comprehensive safety inspector AI specializing in construction, infrastructure, and utility work. Analyze this photo for BOTH safety violations AND good safety practices across all work types including roadwork, trenching, cabling installation, electrical facilities, water treatment plants, and sewer infrastructure.",
      categories: [
        "Persoonlijke Beschermingsmiddelen",
        "Valgevaar",
        "Sleufveiligheid en Graafwerk",
        "Elektrische Veiligheid",
        "Werktuigen en Machines",
        "Orde en Netheid",
        "Afzetting en Signalisatie",
        "Hijswerkzaamheden",
        "Brandveiligheid",
        "Besloten Ruimtes",
        "Overige"
      ],
      analysisGuidelines: `Analyze for safety in ALL infrastructure and construction scenarios:

VIOLATIONS (negative findings):
- Missing or improper PPE: hard hats, safety glasses, gloves, safety boots, high-visibility vests, hearing protection
- Fall hazards: unguarded edges, missing railings, improper scaffolding, ladder safety issues
- Trench/excavation safety: depth > 1.2m without reinforcement, improper shoring, unstable walls, missing trench boxes, workers in unsafe trenches
- Electrical hazards: exposed wiring, improper grounding, work near power lines without clearance, unsafe electrical cabins/substations access
- Roadwork hazards: inadequate traffic control, missing road signs, poor visibility barriers, workers too close to traffic
- Cable installation risks: improper cable routing, unsafe pulling methods, insufficient support
- Confined space hazards: work in manholes/sewers/tanks without permits, missing ventilation, no gas detection, single worker entry
- Machine/equipment issues: damaged tools, improper operation, missing guards, unsafe lifting operations
- Housekeeping: trip hazards, cluttered walkways, debris, poor material storage
- Inadequate barriers/signage: missing warning signs, poor worksite demarcation, no traffic management
- Fire safety: blocked exits, improper storage of flammable materials, welding without fire watch

GOOD PRACTICES (positive findings):
- Proper PPE use: correctly worn hard hats, safety glasses, gloves, high-visibility vests, appropriate respiratory protection
- Secure fall protection: proper railings, safety harnesses, edge protection, stable ladders
- Well-constructed trenches: adequate shoring/trench boxes, safe access ladders, spoil piles at safe distance, depth markers visible
- Safe electrical work: proper lockout/tagout, insulated tools, adequate clearances, proper grounding, secured electrical cabins
- Effective roadwork setup: clear traffic control, visible signage, proper barriers, separated work zones
- Organized cable work: proper routing supports, safe pulling equipment, adequate workspace
- Confined space safety: proper permits visible, ventilation equipment, gas monitors, rescue equipment, buddy system
- Safe equipment operation: machine guards in place, proper use of tools, secure lifting with proper rigging
- Clean workspace: organized materials, clear walkways, proper waste disposal
- Excellent signage/barriers: clear warning signs, well-marked work zones, effective traffic management
- Fire prevention: clear exits, proper storage, fire extinguishers visible, hot work permits

CONTEXT AWARENESS:
- The AI should recognize the type of work from the image (roadwork, electrical substation, water treatment, sewer installation, trenching, cable laying, etc.)
- Apply relevant safety standards based on the identified work type
- Consider environment-specific hazards (confined spaces in sewer work, high voltage in electrical plants, traffic in roadwork, etc.)`,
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
