import OpenAI from "openai";
import { storage } from "./storage";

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
  solution?: string; // Solution for violations, explanation for good practices
  isPositive?: boolean; // True for good practices, false/undefined for violations
}

export interface ViolationAnalysisResult {
  violations: SafetyViolation[];
  summary: string;
  hasViolations: boolean;
}

export async function analyzeSafetyPhoto(
  imageBase64: string,
  subsectionName?: string,
  language: 'nl' | 'fr' = 'nl',
  aiDomainId?: string
): Promise<ViolationAnalysisResult> {
  try {
    // Fetch AI domain configuration if provided
    let aiDomain;
    if (aiDomainId) {
      aiDomain = await storage.getAiDomain(aiDomainId);
      if (!aiDomain) {
        console.warn(`[AI VISION] AI domain not found: ${aiDomainId}, using default configuration`);
      }
    }

    // Fetch AI training examples to teach the AI
    const trainingExamples = await storage.getAiTraining({ 
      language, 
      limit: 20 // Get up to 20 most recent examples
    });

    const languageInstructions = language === 'nl' 
      ? 'Provide all text in Dutch (Nederlands). Use clear, professional safety terminology.'
      : 'Provide all text in French (Français). Use clear, professional safety terminology.';

    // Use domain categories if available, otherwise use default categories
    let categoryTranslations;
    if (aiDomain && aiDomain.categories && Array.isArray(aiDomain.categories) && aiDomain.categories.length > 0) {
      // Use domain-specific categories
      categoryTranslations = aiDomain.categories.reduce((acc, cat) => {
        acc[cat] = cat; // Categories are already translated in the domain
        return acc;
      }, {} as Record<string, string>);
    } else {
      // Use default categories
      categoryTranslations = language === 'nl' ? {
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
    
    const translatedCategories = Object.values(categoryTranslations).join('" | "');

    // Build learned examples section
    let learnedExamplesSection = '';
    if (trainingExamples.length > 0) {
      const violations = trainingExamples.filter(ex => !ex.isGoodPractice);
      const goodPractices = trainingExamples.filter(ex => ex.isGoodPractice);
      
      learnedExamplesSection = `
LEARNED EXAMPLES (Reference these when analyzing):
${violations.length > 0 ? `
Common VIOLATIONS we've identified in the past:
${violations.map(ex => `- [${ex.category}] ${ex.description}${ex.severity ? ` (Severity: ${ex.severity})` : ''}`).join('\n')}
` : ''}
${goodPractices.length > 0 ? `
Common GOOD PRACTICES we've identified in the past:
${goodPractices.map(ex => `- [${ex.category}] ${ex.description}`).join('\n')}
` : ''}
Use these learned examples as reference points when analyzing the current photo. If you see similar situations, describe them using similar language and categorization. The learned examples help you understand what we consider important to flag.
`;
    }

    // Build the base prompt using domain-specific configuration or defaults
    const baseSystemPrompt = aiDomain?.systemPrompt || 
      'You are a construction safety inspector AI. Analyze this photo for BOTH safety violations AND good safety practices.';
    
    const defaultGuidelines = `Look for:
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
- Clear emergency exits and fire safety compliance`;

    const analysisGuidelines = aiDomain?.analysisGuidelines || defaultGuidelines;

    const prompt = `${baseSystemPrompt}

${subsectionName ? `Context: This photo is for the "${subsectionName}" inspection section.` : ""}
${learnedExamplesSection}
${analysisGuidelines}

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
