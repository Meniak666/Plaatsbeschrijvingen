import { storage } from "./storage";

export async function calculateSurveyScore(surveyId: string): Promise<number> {
  // Get the survey to find the template
  const survey = await storage.getSurvey(surveyId);
  if (!survey) {
    throw new Error("Survey not found");
  }

  // Get all subsection responses for the survey (hierarchical structure)
  const subsectionResponses = await storage.getSurveySubsectionResponses(surveyId);
  
  // If no subsection responses, fall back to legacy scoring
  if (subsectionResponses.length === 0) {
    return calculateLegacyScore(surveyId, survey.templateId);
  }

  // Calculate score based on subsection status and weight percentage
  // Starting from 0, OK adds percentage, Not OK subtracts percentage
  let score = 0;

  for (const response of subsectionResponses) {
    const subsection = await storage.getSubsection(response.subsectionId);
    if (!subsection) continue;

    const weightPercentage = subsection.weightPercentage || 0;
    // Use the status from the actual survey response, not the template default
    const status = response.status || "neutral";

    if (status === "ok") {
      score += weightPercentage;
    } else if (status === "notok") {
      score -= weightPercentage;
    }
    // neutral has no impact on score
  }
  
  // Update the survey with the calculated score
  await storage.updateSurvey(surveyId, { 
    score: score.toString(),
    status: "completed"
  });

  return score;
}

// Legacy scoring for backward compatibility with old template_checks structure
async function calculateLegacyScore(surveyId: string, templateId: string): Promise<number> {
  const responses = await storage.getSurveyResponses(surveyId);
  
  if (responses.length === 0) {
    return 0;
  }

  const checks = await storage.getTemplateChecks(templateId);
  const checkMap = new Map(checks.map(c => [c.id, c]));

  let totalWeight = 0;
  let weightedScore = 0;

  for (const response of responses) {
    const check = checkMap.get(response.checkId);
    if (!check) continue;

    const weight = Number(check.weight);
    totalWeight += weight;

    if (response.response === "pass" || response.response === "yes") {
      weightedScore += weight;
    }
  }

  const score = totalWeight > 0 ? (weightedScore / totalWeight) * 100 : 0;
  
  await storage.updateSurvey(surveyId, { 
    score: score.toString(),
    status: "completed"
  });

  return score;
}
