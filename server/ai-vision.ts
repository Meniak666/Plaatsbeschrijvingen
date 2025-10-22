import OpenAI from "openai";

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
}

export interface ViolationAnalysisResult {
  violations: SafetyViolation[];
  summary: string;
  hasViolations: boolean;
}

export async function analyzeSafetyPhoto(
  imageBase64: string,
  subsectionName?: string,
  language: 'nl' | 'fr' = 'nl'
): Promise<ViolationAnalysisResult> {
  try {
    const languageInstructions = language === 'nl' 
      ? 'Provide all text in Dutch (Nederlands). Use clear, professional safety terminology.'
      : 'Provide all text in French (Français). Use clear, professional safety terminology.';

    const prompt = `You are a construction safety inspector AI. Analyze this photo for safety violations.

${subsectionName ? `Context: This photo is for the "${subsectionName}" inspection section.` : ""}

Look for common safety violations such as:
- Missing or improper Personal Protective Equipment (PPE): hard hats, safety glasses, gloves, safety boots, high-visibility vests
- Fall hazards: unguarded edges, missing railings, improper scaffolding
- Trench safety: depth > 1.2m without reinforcement, improper shoring
- Electrical hazards: exposed wiring, improper grounding
- Housekeeping: trip hazards, cluttered walkways, debris
- Equipment issues: damaged tools, improper storage
- Fire safety: blocked exits, improper storage of flammable materials

IMPORTANT: ${languageInstructions}

Return your analysis as a JSON object with this structure:
{
  "violations": [
    {
      "category": "PPE" | "Fall Hazard" | "Trench Safety" | "Electrical" | "Housekeeping" | "Equipment" | "Fire Safety" | "Other",
      "description": "Detailed description of the violation in ${language === 'nl' ? 'Dutch' : 'French'}",
      "severity": "low" | "medium" | "high" | "critical",
      "confidence": 0.0-1.0,
      "suggestedText": "Brief text in ${language === 'nl' ? 'Dutch' : 'French'} suitable for a safety report"
    }
  ],
  "summary": "Overall summary in ${language === 'nl' ? 'Dutch' : 'French'}",
  "hasViolations": true/false
}

If no violations are found, return empty violations array with hasViolations: false.
Be specific and detailed in your descriptions. Only flag clear violations with high confidence.`;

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
      max_tokens: 1000,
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
