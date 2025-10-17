import { storage } from "./storage";

export async function calculateSurveyScore(surveyId: string): Promise<number> {
  // Get all responses for the survey
  const responses = await storage.getSurveyResponses(surveyId);
  
  if (responses.length === 0) {
    return 0;
  }

  // Get the survey to find the template
  const survey = await storage.getSurvey(surveyId);
  if (!survey) {
    throw new Error("Survey not found");
  }

  // Get all checks for the template to get weights
  const checks = await storage.getTemplateChecks(survey.templateId);
  const checkMap = new Map(checks.map(c => [c.id, c]));

  // Calculate weighted score
  let totalWeight = 0;
  let weightedScore = 0;

  for (const response of responses) {
    const check = checkMap.get(response.checkId);
    if (!check) continue;

    const weight = Number(check.weight);
    totalWeight += weight;

    // Assuming "pass" or "yes" responses count as full points
    if (response.response === "pass" || response.response === "yes") {
      weightedScore += weight;
    }
  }

  // Calculate percentage score
  const score = totalWeight > 0 ? (weightedScore / totalWeight) * 100 : 0;
  
  // Update the survey with the calculated score
  await storage.updateSurvey(surveyId, { 
    score: score.toString(),
    status: "completed"
  });

  return score;
}
