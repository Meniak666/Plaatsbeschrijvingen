import OpenAI from "openai";
import { storage } from "./storage";
import { REPORT_TYPE_SLUGS } from "./report-type-registry";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY!,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

export interface SafetyViolation {
  category: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  confidence: number;
  suggestedText?: string;
  solution?: string;
  isPositive?: boolean;
}

export interface ViolationAnalysisResult {
  violations: SafetyViolation[];
  summary: string;
  hasViolations: boolean;
}

/**
 * Get categories for a specific report type in the requested language
 */
function getCategoriesForReportType(reportTypeSlug: string, language: 'nl' | 'fr'): Record<string, string> {
  if (reportTypeSlug === REPORT_TYPE_SLUGS.ASBESTOS_INVENTORY) {
    return language === 'nl' ? {
      'Roofing': 'Dakbedekking',
      'Insulation': 'Isolatie',
      'Floor Materials': 'Vloermaterialen',
      'Ceiling': 'Plafond',
      'Cement Products': 'Cementproducten',
      'Pipes': 'Leidingen',
      'Other': 'Overige'
    } : {
      'Roofing': 'Couverture',
      'Insulation': 'Isolation',
      'Floor Materials': 'Matériaux de Sol',
      'Ceiling': 'Plafond',
      'Cement Products': 'Produits en Ciment',
      'Pipes': 'Tuyaux',
      'Other': 'Autre'
    };
  } else if (reportTypeSlug === REPORT_TYPE_SLUGS.SITE_DESCRIPTION) {
    return language === 'nl' ? {
      'Building Materials': 'Bouwmaterialen',
      'Construction Phase': 'Bouwfase',
      'Site Conditions': 'Terreincondities',
      'Structural Elements': 'Structurele Elementen',
      'Architectural Features': 'Architectonische Kenmerken',
      'Equipment': 'Gereedschap',
      'Other': 'Overige'
    } : {
      'Building Materials': 'Matériaux de Construction',
      'Construction Phase': 'Phase de Construction',
      'Site Conditions': 'Conditions du Site',
      'Structural Elements': 'Éléments Structurels',
      'Architectural Features': 'Caractéristiques Architecturales',
      'Equipment': 'Équipement',
      'Other': 'Autre'
    };
  } else {
    // Safety Survey (default)
    return language === 'nl' ? {
      'PPE': 'Persoonlijke Beschermingsmiddelen',
      'Fall Hazard': 'Valgevaar',
      'Trench Safety': 'Sleufveiligheid',
      'Electrical': 'Elektrische Veiligheid',
      'Housekeeping': 'Orde en Netheid',
      'Equipment': 'Gereedschap',
      'Fire Safety': 'Brandveiligheid',
      'Other': 'Overige'
    } : {
      'PPE': 'Équipements de Protection Individuelle',
      'Fall Hazard': 'Risque de Chute',
      'Trench Safety': 'Sécurité des Tranchées',
      'Electrical': 'Sécurité Électrique',
      'Housekeeping': 'Ordre et Propreté',
      'Equipment': 'Équipement',
      'Fire Safety': 'Sécurité Incendie',
      'Other': 'Autre'
    };
  }
}

/**
 * Build the AI prompt based on report type
 */
function buildPromptForReportType(
  reportTypeSlug: string,
  language: 'nl' | 'fr',
  subsectionName: string | undefined,
  learnedExamplesSection: string,
  translatedCategories: string
): string {
  const languageInstructions = language === 'nl' 
    ? 'Provide all text in Dutch (Nederlands). Use clear, professional terminology.'
    : 'Provide all text in French (Français). Use clear, professional terminology.';

  if (reportTypeSlug === REPORT_TYPE_SLUGS.ASBESTOS_INVENTORY) {
    return `You are an asbestos detection AI specialized in identifying potentially asbestos-containing materials (ACMs).

${subsectionName ? `Context: This photo is for the "${subsectionName}" inspection section.` : ""}
${learnedExamplesSection}

ASBESTOS DETECTION FOCUS:
Analyze the photo for materials that may contain asbestos. Look for:

ROOFING MATERIALS:
- Corrugated cement sheets (golfplaten/eterniet)
- Flat cement roof panels
- Ridge tiles and flashing
- Shingles manufactured before 2000

INSULATION:
- Pipe wrap and lagging
- Boiler insulation
- Spray-on insulation
- Loose-fill insulation

FLOOR MATERIALS:
- Vinyl floor tiles (especially 9x9 inch or 12x12 inch)
- Sheet vinyl flooring
- Adhesives and mastics
- Backing materials

CEILING & WALLS:
- Ceiling tiles and panels
- Textured coatings ("popcorn" ceilings)
- Wall panels and boards

CEMENT PRODUCTS:
- Cement boards and sheets
- Cement pipes and conduits
- Cement cladding

Compare observed materials with learned examples from past laboratory-confirmed asbestos findings. If materials resemble previously confirmed ACMs, mention this in your analysis.

IMPORTANT: ${languageInstructions}

Return your analysis as a JSON object with this structure:
{
  "violations": [
    {
      "category": "${translatedCategories}",
      "description": "Detailed description (2-4 sentences) in ${language === 'nl' ? 'Dutch' : 'French'} of the observed material, its characteristics (color, texture, age indicators), and why it may contain asbestos. Reference similar materials from learned examples if applicable.",
      "severity": "low" | "medium" | "high" | "critical",
      "confidence": 0.0-1.0,
      "suggestedText": "Brief report text in ${language === 'nl' ? 'Dutch' : 'French'}",
      "solution": "Recommended action: laboratory testing, safe handling procedures, or removal guidelines (1-2 sentences) in ${language === 'nl' ? 'Dutch' : 'French'}",
      "isPositive": false
    }
  ],
  "summary": "Overall summary of potential asbestos findings in ${language === 'nl' ? 'Dutch' : 'French'}",
  "hasViolations": true/false
}

CONFIDENCE LEVELS:
- 0.9-1.0: Material closely matches known ACM characteristics and learned examples
- 0.7-0.9: Material has typical ACM indicators (age, appearance, type)
- 0.5-0.7: Material is suspicious but requires expert assessment
- <0.5: Low suspicion, mention only if other factors suggest ACM presence

Be specific about material characteristics. Only flag materials with clear indicators of potential asbestos content.`;

  } else if (reportTypeSlug === REPORT_TYPE_SLUGS.SITE_DESCRIPTION) {
    return `You are a construction site documentation AI. Provide objective, factual descriptions of what you observe.

${subsectionName ? `Context: This photo is for the "${subsectionName}" documentation section.` : ""}
${learnedExamplesSection}

SITE DOCUMENTATION FOCUS:
Analyze the photo objectively and document:

BUILDING MATERIALS:
- Primary materials used (brick, concrete, wood, steel, glass)
- Material condition and quality
- Notable material combinations

CONSTRUCTION PHASE:
- Current stage (foundation, framing, finishing, completed)
- Work in progress
- Installation methods visible

SITE CONDITIONS:
- Weather impact (wet, dry, seasonal factors)
- Soil type and ground conditions
- Access routes and site layout
- Surrounding environment

STRUCTURAL ELEMENTS:
- Framing systems
- Support structures
- Foundations and footings
- Load-bearing elements

ARCHITECTURAL FEATURES:
- Design elements
- Building systems (HVAC, electrical, plumbing)
- Finishing details
- Unique characteristics

IMPORTANT: ${languageInstructions}
Be purely descriptive - no safety judgments, no violations. Document what you observe objectively.

Return your analysis as a JSON object with this structure:
{
  "violations": [
    {
      "category": "${translatedCategories}",
      "description": "Objective description (2-4 sentences) in ${language === 'nl' ? 'Dutch' : 'French'} of what is observed in the photo - materials, phase, conditions, or features",
      "severity": "low",
      "confidence": 0.0-1.0,
      "suggestedText": "Brief documentation text in ${language === 'nl' ? 'Dutch' : 'French'}",
      "solution": "Context or additional notes about this observation (1-2 sentences) in ${language === 'nl' ? 'Dutch' : 'French'}",
      "isPositive": true
    }
  ],
  "summary": "Overall site description summary in ${language === 'nl' ? 'Dutch' : 'French'}",
  "hasViolations": false
}

All findings should have isPositive: true (these are observations, not violations). Use severity: "low" for all findings.

DESCRIPTION GUIDELINES:
- Be factual and precise
- Include measurements or quantities when visible
- Note material conditions
- Describe installation methods
- Reference learned examples for consistency

Provide comprehensive documentation. All findings are positive observations.`;

  } else {
    // Safety Survey (default)
    return `You are a construction safety inspector AI. Analyze this photo for BOTH safety violations AND good safety practices.

${subsectionName ? `Context: This photo is for the "${subsectionName}" inspection section.` : ""}
${learnedExamplesSection}
Look for:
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
- Clear emergency exits and fire safety compliance

IMPORTANT: ${languageInstructions}

Return your analysis as a JSON object with this structure:
{
  "violations": [
    {
      "category": "${translatedCategories}",
      "description": "Detailed, comprehensive description (2-4 sentences) in ${language === 'nl' ? 'Dutch' : 'French'} explaining what is observed, why it matters, and potential consequences",
      "severity": "low" | "medium" | "high" | "critical",
      "confidence": 0.0-1.0,
      "suggestedText": "Brief report text in ${language === 'nl' ? 'Dutch' : 'French'}",
      "solution": "For violations: specific actionable solution (1-2 sentences). For good practices: explanation of why this is beneficial (1-2 sentences). In ${language === 'nl' ? 'Dutch' : 'French'}",
      "isPositive": true/false (true for good practices, false for violations)
    }
  ],
  "summary": "Overall summary in ${language === 'nl' ? 'Dutch' : 'French'}",
  "hasViolations": true/false
}

Include BOTH positive and negative findings. 

DESCRIPTION GUIDELINES:
- Make descriptions substantial (2-4 sentences) that explain: what you observe, why it matters, and potential consequences
- For violations: explain the risk, who is affected, and under what conditions the hazard could cause harm
- For good practices: explain what is being done correctly and the safety benefits

SOLUTION/EXPLANATION GUIDELINES:
- For VIOLATIONS: provide a specific, actionable solution (1-2 sentences). Example: "Install guardrails at least 1.1m high along the entire edge perimeter. Ensure handrails can support 900N horizontal force per regulations."
- For GOOD PRACTICES: explain why this practice is beneficial (1-2 sentences). Example: "This prevents debris from falling onto workers below and maintains clear evacuation routes in case of emergency."

IMPORTANT - TEXT VARIATION: Vary your wording each time while keeping the same professional tone. Use different sentence structures, synonyms, and phrasings to make each report unique and dynamic. Keep category titles consistent but vary descriptions and suggested text significantly. Examples:
- Instead of always saying "Worker is wearing...", alternate with "Individual has on...", "Person is equipped with...", "Operator utilizes..."
- Vary severity language: "potential hazard", "safety concern", "risk factor", "danger present"
- Mix description styles: direct observations, contextual descriptions, detailed explanations

Be specific and detailed. Only flag clear findings with high confidence.`;
  }
}

export async function analyzeSafetyPhoto(
  imageBase64: string,
  reportTypeId: string,
  subsectionName?: string,
  language: 'nl' | 'fr' = 'nl'
): Promise<ViolationAnalysisResult> {
  try {
    // Fetch the report type to get its slug
    const reportType = await storage.getReportType(reportTypeId);
    if (!reportType) {
      throw new Error(`Report type not found: ${reportTypeId}`);
    }

    // Fetch AI training examples filtered by report type and language
    const trainingExamples = await storage.getAiTraining({ 
      reportTypeId,
      language, 
      limit: 20
    });

    const categoryTranslations = getCategoriesForReportType(reportType.slug, language);
    const translatedCategories = Object.values(categoryTranslations).join('" | "');

    // Build learned examples section
    let learnedExamplesSection = '';
    if (trainingExamples.length > 0) {
      const violations = trainingExamples.filter(ex => !ex.isGoodPractice);
      const goodPractices = trainingExamples.filter(ex => ex.isGoodPractice);
      
      learnedExamplesSection = `
LEARNED EXAMPLES (Reference these when analyzing):
${violations.length > 0 ? `
Common ${reportType.slug === REPORT_TYPE_SLUGS.ASBESTOS_INVENTORY ? 'CONFIRMED ASBESTOS MATERIALS' : reportType.slug === REPORT_TYPE_SLUGS.SITE_DESCRIPTION ? 'OBSERVATIONS' : 'VIOLATIONS'} we've identified in the past:
${violations.map(ex => `- [${ex.category}] ${ex.description}${ex.severity ? ` (Severity: ${ex.severity})` : ''}`).join('\n')}
` : ''}
${goodPractices.length > 0 ? `
Common ${reportType.slug === REPORT_TYPE_SLUGS.SITE_DESCRIPTION ? 'DOCUMENTED FEATURES' : 'GOOD PRACTICES'} we've identified in the past:
${goodPractices.map(ex => `- [${ex.category}] ${ex.description}`).join('\n')}
` : ''}
Use these learned examples as reference points when analyzing the current photo. If you see similar situations, describe them using similar language and categorization. The learned examples help you understand what we consider important to flag.
`;
    }

    const prompt = buildPromptForReportType(
      reportType.slug,
      language,
      subsectionName,
      learnedExamplesSection,
      translatedCategories
    );

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${imageBase64}`,
              },
            },
          ],
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 2000,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("No response from AI");
    }

    const result = JSON.parse(content) as ViolationAnalysisResult;
    return result;
  } catch (error) {
    console.error("[AI VISION] Error analyzing photo:", error);
    throw error;
  }
}

export interface OverviewAnalysisResult {
  introText: {
    nl: string;
    fr: string;
  };
}

export async function transformFindingSentiment(
  category: string,
  description: string,
  currentIsPositive: boolean,
  language: 'nl' | 'fr' = 'nl'
): Promise<SafetyViolation> {
  try {
    const languageInstructions = language === 'nl' 
      ? 'Provide all text in Dutch (Nederlands). Use clear, professional safety terminology.'
      : 'Provide all text in French (Français). Use clear, professional safety terminology.';

    const direction = currentIsPositive 
      ? 'Transform this GOOD PRACTICE into a VIOLATION/HAZARD'
      : 'Transform this VIOLATION/HAZARD into a GOOD PRACTICE';

    const prompt = `You are a construction safety inspector AI. ${direction}.

Current finding:
- Category: ${category}
- Description: ${description}
- Currently marked as: ${currentIsPositive ? 'GOOD PRACTICE' : 'VIOLATION'}

${direction} by inverting the safety observation:
${currentIsPositive 
  ? '- If it says "worker IS wearing PPE", change to "worker is NOT wearing PPE"\n- If it says "area IS properly secured", change to "area is NOT secured"\n- Change severity from low to medium/high\n- Set isPositive to false'
  : '- If it says "worker is NOT wearing PPE", change to "worker IS wearing proper PPE"\n- If it says "area is NOT secured", change to "area IS properly secured"\n- Change severity to low\n- Set isPositive to true'
}

IMPORTANT: ${languageInstructions}
Keep the same category but completely rewrite the description and suggestedText to reflect the opposite safety condition.

IMPORTANT - TEXT VARIATION: Vary your wording while keeping professional tone. Use different sentence structures and synonyms.

Return your transformed finding as a JSON object:
{
  "category": "${category}",
  "description": "Completely rewritten comprehensive description (2-4 sentences) reflecting opposite condition in ${language === 'nl' ? 'Dutch' : 'French'}",
  "severity": "low" | "medium" | "high" | "critical",
  "confidence": 0.8,
  "suggestedText": "Brief report text in ${language === 'nl' ? 'Dutch' : 'French'}",
  "solution": "${!currentIsPositive ? 'Explanation of why this good practice is beneficial (1-2 sentences)' : 'Specific actionable solution to fix this violation (1-2 sentences)'}",
  "isPositive": ${!currentIsPositive}
}`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: prompt }],
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 600,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("No response from AI");
    }

    const result = JSON.parse(content) as SafetyViolation;
    return result;
  } catch (error) {
    console.error("[AI VISION] Error transforming finding sentiment:", error);
    throw error;
  }
}

export interface ExtractedContact {
  name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  role: string | null;
}

/**
 * Extract contact information from business card or vehicle photo
 */
export async function extractContactFromPhoto(
  imageBase64: string
): Promise<ExtractedContact> {
  try {
    const prompt = `You are a contact information extraction AI. Analyze this photo which could be:
1. A business card (visitekaartje)
2. A company vehicle with contact information on the side
3. A company sign or poster with contact details

Extract ALL visible contact information and return it in a structured format.

EXTRACTION RULES:
- Name: Extract person name from business card, or company representative name if visible
- Email: Extract email address if present
- Phone: Extract phone number(s) - include country code if visible, otherwise add +32 (Belgium) or +31 (Netherlands) prefix
- Company: Extract company/business name
- Role: Extract job title or role if visible

PHONE NUMBER FORMATTING:
- Clean up phone numbers: remove spaces, dots, slashes
- Add country code if missing: +32 for Belgium, +31 for Netherlands
- Examples: 
  - "0475 12 34 56" → "+32475123456"
  - "06 12 34 56 78" → "+31612345678"
  - "+32 2 123 45 67" → "+3221234567"

IMPORTANT: Be thorough - extract all information you can see clearly. If a field is not visible or unclear, set it to null.

Return your extraction as a JSON object with this structure:
{
  "name": "Full Name or null",
  "email": "email@example.com or null",
  "phone": "+32475123456 or null",
  "company": "Company Name or null",
  "role": "Job Title or null"
}

Examples of good extractions:
{
  "name": "Jan Janssens",
  "email": "jan@company.be",
  "phone": "+32475123456",
  "company": "ABC Bouwwerken",
  "role": "Project Manager"
}

{
  "name": null,
  "email": "info@transportbv.nl",
  "phone": "+31612345678",
  "company": "Transport BV",
  "role": null
}`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${imageBase64}`,
              },
            },
          ],
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 500,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("No response from AI");
    }

    const result = JSON.parse(content) as ExtractedContact;
    return result;
  } catch (error) {
    console.error("[AI VISION] Error extracting contact:", error);
    throw error;
  }
}

export async function analyzeOverviewPhotos(
  globalImageBase64: string,
  contractorImageBase64: string,
  language: 'nl' | 'fr' = 'nl',
  streetAddress?: string
): Promise<OverviewAnalysisResult> {
  try {
    const streetInfo = streetAddress 
      ? `- The street address where photos were taken: ${streetAddress}` 
      : '- The street/location (if visible on signage or in the photos)';
    
    const prompt = `You are a construction safety inspector AI. Analyze these two photos to generate an introduction for a safety report:

1. Global site photo - shows the overall construction site
2. Contractor name board photo - shows the contractor's identification sign

Generate a concise, factual introduction text that includes:
- The contractor name (read from the name board)
- Where they are from or what role/specialty they have (if visible)
- The type of work being performed (inferred from the site photo)
${streetInfo}

IMPORTANT: Be neutral and factual. Simply state who the contractor is and what they do. Do NOT praise, applaud, or compliment the contractor. Keep it professional and straightforward.

${streetAddress ? `The street address is: ${streetAddress}. Make sure to include this in the introduction.` : ''}

Provide the introduction in BOTH Dutch (nl) and French (fr).

Return your analysis as a JSON object with this structure:
{
  "introText": {
    "nl": "Factual introduction in Dutch: contractor name, origin/role, work type, street location",
    "fr": "Factual introduction in French: contractor name, origin/role, work type, street location"
  }
}

Example tone (DO USE): "Aannemer ABC uit Brussel voert wegenwerken uit in de Wetstraat 123, Brussel."
Example tone (DON'T USE): "We zijn verheugd om met de gerespecteerde firma ABC te werken..."

IMPORTANT - TEXT VARIATION: Vary your sentence structure and phrasing each time while maintaining the same professional, factual tone. Examples of variation:
- "Aannemer X voert werken uit..." OR "X is actief met werken..." OR "De firma X verricht werkzaamheden..."
- "Contractor X performs work..." OR "X carries out operations..." OR "Company X is conducting work..."
Keep the facts the same but vary how you present them to make each report feel unique.

Be concise and vary the sentence structure. Use neutral, professional inspection language.`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${globalImageBase64}`,
              },
            },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${contractorImageBase64}`,
              },
            },
          ],
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 500,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("No response from AI");
    }

    const result = JSON.parse(content) as OverviewAnalysisResult;
    return result;
  } catch (error) {
    console.error("[AI VISION] Error analyzing overview photos:", error);
    throw error;
  }
}
