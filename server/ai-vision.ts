import OpenAI from "openai";
import type { IStorage } from "./storage";

// This is using Replit's AI Integrations service, which provides OpenAI-compatible API access 
// without requiring your own OpenAI API key. Charges are billed to your Replit credits.
// The newest OpenAI model is "gpt-5" which was released August 7, 2025. do not change this unless explicitly requested by the user
const openai = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY
});

export interface SafetyViolation {
  category: string;
  description: string | { nl: string; fr: string };
  suggestedText?: string | { nl: string; fr: string };
  severity?: string;
  isPositive?: boolean;
  confidence?: number;
}

interface ViolationAnalysisResult {
  violations: SafetyViolation[];
}

export const REPORT_TYPE_SLUGS = {
  SAFETY_SURVEY: 'safety_survey',
  ASBESTOS_INVENTORY: 'asbestos_inventory',
  SITE_DESCRIPTION: 'site_description'
};

type ReportTypeSlug = typeof REPORT_TYPE_SLUGS[keyof typeof REPORT_TYPE_SLUGS];

// Normalize slug to handle both dash and underscore formats, case variations, and whitespace
function normalizeSlug(slug: string): ReportTypeSlug {
  // Trim whitespace and lowercase for case-insensitive matching
  const normalized = slug.trim().toLowerCase().replace(/-/g, '_');
  
  // Map to known slugs
  if (normalized === REPORT_TYPE_SLUGS.SAFETY_SURVEY) return REPORT_TYPE_SLUGS.SAFETY_SURVEY;
  if (normalized === REPORT_TYPE_SLUGS.ASBESTOS_INVENTORY) return REPORT_TYPE_SLUGS.ASBESTOS_INVENTORY;
  if (normalized === REPORT_TYPE_SLUGS.SITE_DESCRIPTION) return REPORT_TYPE_SLUGS.SITE_DESCRIPTION;
  
  // Return a safe error message without throwing
  throw new Error(`Unknown report type slug: "${slug}" (normalized: "${normalized}"). Valid values: ${Object.values(REPORT_TYPE_SLUGS).join(', ')}`);
}

interface CategoryTranslations {
  [key: string]: string;
}

function getCategoriesForReportType(reportTypeSlug: ReportTypeSlug, language: 'nl' | 'fr'): CategoryTranslations {
  const categories: Record<ReportTypeSlug, Record<'nl' | 'fr', CategoryTranslations>> = {
    [REPORT_TYPE_SLUGS.SAFETY_SURVEY]: {
      nl: {
        ppe: "Persoonlijke Beschermingsmiddelen (PBM)",
        falling: "Valgevaar",
        scaffolding: "Steigers",
        electricity: "Elektriciteit",
        hazmat: "Gevaarlijke Stoffen",
        machinery: "Machines en Gereedschap",
        housekeeping: "Orde en Netheid",
        signage: "Signalisatie en Markering"
      },
      fr: {
        ppe: "Équipements de Protection Individuelle (EPI)",
        falling: "Risque de Chute",
        scaffolding: "Échafaudages",
        electricity: "Électricité",
        hazmat: "Substances Dangereuses",
        machinery: "Machines et Outils",
        housekeeping: "Ordre et Propreté",
        signage: "Signalisation et Marquage"
      }
    },
    [REPORT_TYPE_SLUGS.ASBESTOS_INVENTORY]: {
      nl: {
        asbestos_confirmed: "Asbest Bevestigd",
        asbestos_suspected: "Asbest Verdacht",
        asbestos_free: "Asbestvrij",
        ceiling: "Plafond",
        walls: "Muren",
        floor: "Vloer",
        pipes: "Leidingen",
        roof: "Dak"
      },
      fr: {
        asbestos_confirmed: "Amiante Confirmé",
        asbestos_suspected: "Amiante Suspecté",
        asbestos_free: "Sans Amiante",
        ceiling: "Plafond",
        walls: "Murs",
        floor: "Sol",
        pipes: "Tuyaux",
        roof: "Toit"
      }
    },
    [REPORT_TYPE_SLUGS.SITE_DESCRIPTION]: {
      nl: {
        location: "Locatie en Toegang",
        surroundings: "Omgeving",
        infrastructure: "Infrastructuur",
        traffic: "Verkeer",
        utilities: "Nutsvoorzieningen",
        terrain: "Terrein",
        weather: "Weersomstandigheden",
        nearby_risks: "Nabijgelegen Risico's"
      },
      fr: {
        location: "Localisation et Accès",
        surroundings: "Environnement",
        infrastructure: "Infrastructure",
        traffic: "Circulation",
        utilities: "Services Publics",
        terrain: "Terrain",
        weather: "Conditions Météorologiques",
        nearby_risks: "Risques à Proximité"
      }
    }
  };

  return categories[reportTypeSlug][language];
}

function buildPromptForReportType(
  reportTypeSlug: ReportTypeSlug,
  language: 'nl' | 'fr',
  subsectionName: string,
  learnedExamplesSection: string,
  translatedCategories: string
): string {
  const languageInstructions = language === 'nl' 
    ? 'Provide ALL text output in Dutch (Nederlands). Use clear, professional safety terminology.'
    : 'Provide ALL text output in French (Français). Use clear, professional safety terminology.';

  if (reportTypeSlug === REPORT_TYPE_SLUGS.ASBESTOS_INVENTORY) {
    return `You are an asbestos inspection AI analyzing construction site photos. Your task is to identify potential asbestos-containing materials (ACM) and provide factual observations.

${learnedExamplesSection}

Analyze this photo for potential asbestos materials. For each observation, provide:

1. **category**: Material category where asbestos might be present
   - Use ONLY these categories (in ${language}): "${translatedCategories}"

2. **description**: Factual observation of material (in ${language})
   - Describe what you see: material type, condition, location
   - Example (NL): "Golfplaten op het dak, grijze kleur, vermoedelijk asbestzement"
   - Example (FR): "Plaques ondulées sur le toit, couleur grise, probablement amiante-ciment"

3. **isPositive**: Classification
   - true = Material is CONFIRMED asbestos-free or no asbestos visible
   - false = Material is CONFIRMED asbestos OR SUSPECTED asbestos

4. **severity**: Risk level (ONLY for confirmed/suspected asbestos, isPositive=false)
   - "low" = Material intact, well-maintained, minimal risk
   - "medium" = Material showing wear, requires monitoring
   - "high" = Material damaged, friable, requires immediate attention
   - "critical" = Severe damage, active fiber release, emergency action needed
   - Omit severity for asbestos-free materials (isPositive=true)

5. **confidence**: How certain you are (0.0 to 1.0)
   - 0.9-1.0 = Very confident identification
   - 0.7-0.9 = Likely, based on typical appearance
   - 0.5-0.7 = Uncertain, requires professional testing

CRITICAL RULES:
- Only flag materials with visible asbestos characteristics (fibrous texture, specific era construction)
- DO NOT flag modern materials or obviously asbestos-free items
- When uncertain, use lower confidence scores
- ${languageInstructions}
- Subsection context: "${subsectionName}" - focus observations relevant to this area

Return ONLY a JSON object with this structure:
{
  "violations": [
    {
      "category": "Category in ${language}",
      "description": "Material description in ${language}",
      "isPositive": false,
      "severity": "medium",
      "confidence": 0.75
    }
  ]
}`;
  }

  if (reportTypeSlug === REPORT_TYPE_SLUGS.SITE_DESCRIPTION) {
    return `You are a construction site documentation AI analyzing photos. Your task is to provide factual observations about the site environment, infrastructure, and conditions.

${learnedExamplesSection}

Analyze this photo and document site characteristics. For each observation, provide:

1. **category**: Aspect of the site being documented
   - Use ONLY these categories (in ${language}): "${translatedCategories}"

2. **description**: Factual observation (in ${language})
   - Describe what you see: features, conditions, infrastructure
   - Example (NL): "Toegangsweg is een smalle straat met eenrichtingsverkeer"
   - Example (FR): "La voie d'accès est une rue étroite à sens unique"

3. **isPositive**: Nature of observation
   - true = Positive feature or favorable condition
   - false = Challenge, limitation, or concern to note

4. **confidence**: How certain you are (0.0 to 1.0)

CRITICAL RULES:
- Focus on objective, observable facts about the site
- Document both favorable and challenging conditions
- ${languageInstructions}
- Subsection context: "${subsectionName}" - focus observations relevant to this area

Return ONLY a JSON object with this structure:
{
  "violations": [
    {
      "category": "Category in ${language}",
      "description": "Site description in ${language}",
      "isPositive": true,
      "confidence": 0.9
    }
  ]
}`;
  }

  // Default: Safety Survey
  return `You are a construction safety inspector AI analyzing site photos. Your task is to identify safety violations and good safety practices.

${learnedExamplesSection}

Analyze this photo for safety observations. For each finding, provide:

1. **category**: Safety domain
   - Use ONLY these categories (in ${language}): "${translatedCategories}"

2. **description**: What you observe (in ${language})
   - For violations: Describe the unsafe condition
   - For good practices: Describe the safe condition
   - Example violation (NL): "Werknemer draagt geen helm in de bouwzone"
   - Example good practice (NL): "Werknemer draagt volledige PBM inclusief veiligheidshelm en harnas"

3. **suggestedText**: Recommendation or acknowledgment (in ${language})
   - For violations: How to fix it
   - For good practices: Brief acknowledgment
   - Example violation (NL): "Zorg ervoor dat alle werknemers verplicht een veiligheidshelm dragen"
   - Example good practice (NL): "Veiligheidsprocedure wordt correct gevolgd"

4. **isPositive**: Type of finding
   - true = GOOD PRACTICE (safe condition, proper equipment)
   - false = VIOLATION (unsafe condition, missing protection)

5. **severity**: Danger level (ONLY for violations, isPositive=false)
   - "low" = Minor issue, low risk
   - "medium" = Moderate risk, should be addressed soon
   - "high" = Serious risk, requires immediate attention
   - "critical" = Life-threatening, stop work immediately
   - Omit severity for good practices (isPositive=true)

6. **confidence**: How certain you are (0.0 to 1.0)

CRITICAL RULES:
- Only flag clear safety issues or exemplary practices
- ${languageInstructions}
- Avoid generic observations
- Be specific about what makes something safe or unsafe
- Subsection context: "${subsectionName}" - focus on relevant safety aspects

IMPORTANT - TEXT VARIATION: Vary your wording while keeping professional tone. Use different sentence structures and synonyms. Do not always use the same phrasing.

Return ONLY a JSON object with this structure:
{
  "violations": [
    {
      "category": "Category in ${language}",
      "description": "What you observe in ${language}",
      "suggestedText": "Recommendation in ${language}",
      "isPositive": false,
      "severity": "high",
      "confidence": 0.85
    }
  ]
}`;
}

export async function analyzeSafetyPhoto(
  imageBase64: string,
  reportTypeId: string,
  subsectionName: string,
  language: 'nl' | 'fr' = 'nl',
  storage: IStorage
): Promise<ViolationAnalysisResult> {
  try {
    const reportType = await storage.getReportType(reportTypeId);
    if (!reportType) {
      throw new Error(`Report type ${reportTypeId} not found`);
    }

    console.log("[AI VISION] Report type:", { id: reportType.id, displayName: reportType.displayName, slug: reportType.slug });

    // Normalize and validate report type slug (handles both dash and underscore formats)
    let normalizedSlug: ReportTypeSlug;
    try {
      normalizedSlug = normalizeSlug(reportType.slug);
      console.log("[AI VISION] Normalized slug:", reportType.slug, "->", normalizedSlug);
    } catch (error) {
      // Log the error but continue with a safe fallback to safety_survey
      console.warn("[AI VISION] Unknown report type slug, using safety_survey as fallback:", reportType.slug, error);
      normalizedSlug = REPORT_TYPE_SLUGS.SAFETY_SURVEY;
    }

    const trainingExamples = await storage.getAiTraining({ 
      reportTypeId,
      language, 
      limit: 20
    });

    const categoryTranslations = getCategoriesForReportType(normalizedSlug, language);
    const translatedCategories = Object.values(categoryTranslations).join('" | "');

    // Build learned examples section
    let learnedExamplesSection = '';
    if (trainingExamples.length > 0) {
      const violations = trainingExamples.filter(ex => !ex.isGoodPractice);
      const goodPractices = trainingExamples.filter(ex => ex.isGoodPractice);
      
      learnedExamplesSection = `
LEARNED EXAMPLES (Reference these when analyzing):
${violations.length > 0 ? `
Common ${normalizedSlug === REPORT_TYPE_SLUGS.ASBESTOS_INVENTORY ? 'CONFIRMED ASBESTOS MATERIALS' : normalizedSlug === REPORT_TYPE_SLUGS.SITE_DESCRIPTION ? 'OBSERVATIONS' : 'VIOLATIONS'} we've identified in the past:
${violations.map(ex => `- [${ex.category}] ${ex.description}${ex.severity ? ` (Severity: ${ex.severity})` : ''}`).join('\n')}
` : ''}
${goodPractices.length > 0 ? `
Common ${normalizedSlug === REPORT_TYPE_SLUGS.SITE_DESCRIPTION ? 'DOCUMENTED FEATURES' : 'GOOD PRACTICES'} we've identified in the past:
${goodPractices.map(ex => `- [${ex.category}] ${ex.description}`).join('\n')}
` : ''}
Use these learned examples as reference points when analyzing the current photo. If you see similar situations, describe them using similar language and categorization. The learned examples help you understand what we consider important to flag.
`;
    }

    const prompt = buildPromptForReportType(
      normalizedSlug,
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
      console.error("[AI VISION] No response content from OpenAI");
      throw new Error("No response from AI");
    }

    // Validate content is not empty/whitespace
    if (!content.trim()) {
      console.error("[AI VISION] Empty response content from OpenAI");
      throw new Error("Empty response from AI");
    }

    // Try to parse JSON with better error handling
    let result: ViolationAnalysisResult;
    try {
      result = JSON.parse(content) as ViolationAnalysisResult;
    } catch (parseError) {
      console.error("[AI VISION] JSON parse error. Raw content:", content);
      console.error("[AI VISION] Parse error details:", parseError);
      throw new Error(`Failed to parse AI response: ${parseError instanceof Error ? parseError.message : 'Unknown parse error'}`);
    }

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

Return your analysis as a JSON object with this structure:
{
  "category": "${category}",
  "description": "Inverted description in ${language}",
  "suggestedText": "Inverted recommendation in ${language}",
  "severity": "${currentIsPositive ? 'medium' : 'low'}",
  "isPositive": ${!currentIsPositive},
  "confidence": 0.95
}`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 500,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("No response from AI");
    }

    const result = JSON.parse(content) as SafetyViolation;
    return result;
  } catch (error) {
    console.error("[AI VISION] Error transforming sentiment:", error);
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

export async function extractContactFromPhoto(imageBase64: string): Promise<ExtractedContact> {
  try {
    const prompt = `You are an AI that extracts contact information from business cards or vehicle photos.

Analyze this image and extract ALL visible contact information. Look for:
- Person name (if visible on a business card)
- Company/business name (on vehicles, business cards, or signage)
- Email address
- Phone number (including country code if visible, otherwise assume +32 for Belgium)
- Job title/role (if visible)

IMPORTANT RULES:
- Extract information EXACTLY as written, preserving formatting and capitalization
- For phone numbers: include country code if visible, otherwise add +32
- If a field is not visible or cannot be determined, use null
- Company name can come from vehicle branding, business card, or signage
- Be thorough - check all visible text in the image

Return your analysis as a JSON object with this structure:
{
  "name": "Full Name or null",
  "email": "email@example.com or null",
  "phone": "+32123456789 or null",
  "company": "Company Name or null",
  "role": "Job Title or null"
}

Example output:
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

export interface SectionSuggestion {
  suggestedSection: string;
  confidence: number;
  isNewSection: boolean;
  reasoning: string;
}

export async function suggestPhotoSection(
  imageBase64: string,
  existingSections: string[],
  reportTypeSlug: string,
  language: 'nl' | 'fr' = 'nl'
): Promise<SectionSuggestion> {
  try {
    const languageInstructions = language === 'nl' 
      ? 'All text output must be in Dutch (Nederlands).'
      : 'All text output must be in French (Français).';

    const existingSectionsList = existingSections.length > 0
      ? `\n\nEXISTING SECTIONS IN THIS REPORT:\n${existingSections.map((s, i) => `${i + 1}. "${s}"`).join('\n')}\n\nPrefer matching to one of these existing sections when possible.`
      : '\n\nNo existing sections yet. You can suggest a new section name.';

    const prompt = `You are a construction documentation AI. Analyze this photo and suggest which section/room/area it should be categorized under.

${existingSectionsList}

Your task:
1. Identify what the photo shows (room type, area, activity, subject matter)
2. If it matches an EXISTING SECTION, return that exact section name
3. If it doesn't match any existing section, suggest a NEW descriptive section name

IMPORTANT RULES:
- ${languageInstructions}
- Be specific and descriptive (e.g., "Badkamer" not "Room", "Parking Zone A" not "Outside")
- For safety surveys: focus on location/area (e.g., "Parking", "Kantoor", "Magazijn")
- For documents/papers: suggest "Documenten" or specific document type
- Keep section names short (1-3 words maximum)
- Use consistent naming with existing sections when possible
- If photo shows multiple areas, pick the most prominent one

Examples of good section names:
- Rooms: "Badkamer", "Keuken", "Slaapkamer", "Living", "Gang", "Toilet"
- Work areas: "Parking", "Magazijn", "Kantoor", "Werkplaats", "Ontvangst"
- Construction: "Zone A", "Zone B", "Ingang", "Dak", "Kelder"
- Documents: "Documenten", "Plannen", "Certificaten"

Return ONLY a JSON object with this structure:
{
  "suggestedSection": "Section name in ${language}",
  "confidence": 0.85,
  "isNewSection": false,
  "reasoning": "Brief explanation why this section fits (in ${language})"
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
      max_tokens: 300,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("No response from AI");
    }

    const result = JSON.parse(content) as SectionSuggestion;
    
    // Validate if suggested section matches existing ones
    const exactMatch = existingSections.find(s => s.toLowerCase() === result.suggestedSection.toLowerCase());
    if (exactMatch) {
      result.suggestedSection = exactMatch; // Use exact casing from existing section
      result.isNewSection = false;
    } else {
      result.isNewSection = true;
    }

    return result;
  } catch (error) {
    console.error("[AI VISION] Error suggesting section:", error);
    throw error;
  }
}

export async function analyzeOverviewPhotos(
  globalImageBase64: string,
  contractorImageBase64: string | null,
  language: 'nl' | 'fr' = 'nl',
  streetAddress?: string
): Promise<OverviewAnalysisResult> {
  try {
    const streetInfo = streetAddress 
      ? `- The street address where photos were taken: ${streetAddress}` 
      : '- The street/location (if visible on signage or in the photos)';
    
    const hasContractor = !!contractorImageBase64;
    
    const prompt = hasContractor
      ? `You are a construction safety inspector AI. Analyze these two photos to generate an introduction for a safety report:

1. Global site photo - shows the overall construction site
2. Contractor name board photo - shows the contractor's identification sign

Generate a concise, factual introduction text that includes:
- The contractor name (read from the name board)
- Where they are from or what role/specialty they have (if visible)
- The type of work being performed (inferred from the site photo)
${streetInfo}

IMPORTANT: Be neutral and factual. Simply state who the contractor is and what they do. DO NOT praise, applaud, or compliment the contractor. Keep it professional and straightforward.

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

Be concise and vary the sentence structure. Use neutral, professional inspection language.`
      : `You are a construction safety inspector AI. Analyze this photo to generate an introduction for a safety report:

1. Global site photo - shows the overall construction site

Generate a concise, factual introduction text that describes:
- The type of construction/work site (e.g., road work, building construction, renovation)
- The type of work being performed (inferred from the site photo)
- Notable features or activities visible at the site
${streetInfo}

IMPORTANT: Be neutral and factual. Describe what you see without embellishment. Keep it professional and straightforward.

${streetAddress ? `The street address is: ${streetAddress}. Make sure to include this in the introduction.` : ''}

Provide the introduction in BOTH Dutch (nl) and French (fr).

Return your analysis as a JSON object with this structure:
{
  "introText": {
    "nl": "Factual site description in Dutch: work type, activities, street location",
    "fr": "Factual site description in French: work type, activities, street location"
  }
}

Example: "Wegenwerken worden uitgevoerd in de Wetstraat 123, Brussel. Het werk omvat straatbekisting en asfaltering."

Be concise and use neutral, professional inspection language.`;

    // Build content array - conditionally include contractor photo
    const content: any[] = [
      { type: "text", text: prompt },
      {
        type: "image_url",
        image_url: {
          url: `data:image/jpeg;base64,${globalImageBase64}`,
        },
      },
    ];

    if (hasContractor) {
      content.push({
        type: "image_url",
        image_url: {
          url: `data:image/jpeg;base64,${contractorImageBase64}`,
        },
      });
    }

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: content as any,
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 500,
    });

    const responseContent = response.choices[0]?.message?.content;
    if (!responseContent) {
      throw new Error("No response from AI");
    }

    const result = JSON.parse(responseContent) as OverviewAnalysisResult;
    return result;
  } catch (error) {
    console.error("[AI VISION] Error analyzing overview photos:", error);
    throw error;
  }
}
