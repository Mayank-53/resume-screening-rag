const { retrieveTopKChunks } = require("../rag/search");
const { safeJsonParse } = require("./jsonUtils");

function formatChunksForPrompt(chunks) {
  return chunks
    .map((c, idx) => `Chunk ${idx + 1}:\n${c.text}`)
    .join("\n\n---\n\n");
}

async function extractJobSkills({ jdVectorStore, embedQuery, llm, apiKey, models }) {
  const topChunks = await retrieveTopKChunks({
    vectorStore: jdVectorStore,
    embedQuery,
    queryText: "Extract job requirements: list must-have and nice-to-have skills/technologies.",
    topK: 8,
  });

  const context = formatChunksForPrompt(topChunks);

  const system = [
    "You are a strict information extractor for resume screening.",
    "Return ONLY valid JSON. No extra text.",
    "If the context is insufficient, return empty arrays.",
  ].join(" ");

  const user = [
    "From the job description excerpts below, extract:",
    "- jobTitle (string, may be empty)",
    "- mustHaveSkills (string[])",
    "- niceToHaveSkills (string[])",
    "- requiredSkills (string[]) // mustHave + niceToHave",
    "",
    "Job Description Excerpts:",
    context,
  ].join("\n");

  const raw = await llm({
    apiKey,
    model: models.chatModel,
    system,
    user,
  });

  const parsed = safeJsonParse(raw) || {};
  const mustHaveSkills = Array.isArray(parsed.mustHaveSkills) ? parsed.mustHaveSkills : [];
  const niceToHaveSkills = Array.isArray(parsed.niceToHaveSkills) ? parsed.niceToHaveSkills : [];
  const requiredSkills = Array.isArray(parsed.requiredSkills)
    ? parsed.requiredSkills
    : unique([...mustHaveSkills, ...niceToHaveSkills]);

  return {
    jobTitle: typeof parsed.jobTitle === "string" ? parsed.jobTitle : "",
    mustHaveSkills,
    niceToHaveSkills,
    requiredSkills,
  };
}

function unique(arr) {
  return Array.from(new Set(arr));
}

async function extractCandidateProfile({ resumeVectorStore, embedQuery, llm, apiKey, models }) {
  const skillsChunks = await retrieveTopKChunks({
    vectorStore: resumeVectorStore,
    embedQuery,
    queryText: "Extract candidate skills and technologies.",
    topK: 8,
  });

  const expChunks = await retrieveTopKChunks({
    vectorStore: resumeVectorStore,
    embedQuery,
    queryText: "Extract candidate work experience roles and key responsibilities/deliverables.",
    topK: 8,
  });

  const eduChunks = await retrieveTopKChunks({
    vectorStore: resumeVectorStore,
    embedQuery,
    queryText: "Extract candidate education degrees, institutions, and graduation years if present.",
    topK: 8,
  });

  const summaryChunks = await retrieveTopKChunks({
    vectorStore: resumeVectorStore,
    embedQuery,
    queryText: "Provide a concise overall candidate summary (1-3 sentences).",
    topK: 6,
  });

  const system = [
    "You are a strict information extractor for resume screening.",
    "Return ONLY valid JSON. No extra text.",
  ].join(" ");

  const skillsContext = formatChunksForPrompt(skillsChunks);
  const expContext = formatChunksForPrompt(expChunks);
  const eduContext = formatChunksForPrompt(eduChunks);
  const summaryContext = formatChunksForPrompt(summaryChunks);

  // One LLM call that returns all fields, so fewer round-trips.
  const user = [
    "From the resume excerpts below, extract:",
    "- skills (string[])",
    "- experienceSummary (string) // summarize roles and impact",
    "- education (string[]) // list entries like Degree - School (Year) if available",
    "- candidateSummary (string) // 1-3 sentences",
    "",
    "Skills Excerpts:",
    skillsContext,
    "",
    "Experience Excerpts:",
    expContext,
    "",
    "Education Excerpts:",
    eduContext,
    "",
    "Summary Excerpts:",
    summaryContext,
  ].join("\n");

  const raw = await llm({
    apiKey,
    model: models.chatModel,
    system,
    user,
  });

  const parsed = safeJsonParse(raw) || {};
  return {
    skills: Array.isArray(parsed.skills) ? parsed.skills : [],
    experienceSummary: typeof parsed.experienceSummary === "string" ? parsed.experienceSummary : "",
    education: Array.isArray(parsed.education) ? parsed.education : [],
    candidateSummary: typeof parsed.candidateSummary === "string" ? parsed.candidateSummary : "",
  };
}

async function generateKeyInsights({
  resumeVectorStore,
  jdVectorStore,
  embedQuery,
  llm,
  apiKey,
  models,
  matchContext,
}) {
  const resumeContext = await retrieveTopKChunks({
    vectorStore: resumeVectorStore,
    embedQuery,
    queryText: `Focus on strengths and gaps. Candidate skills and experience relevant to: ${matchContext.requiredSkills.join(", ")}.`,
    topK: 10,
  });

  const jdContext = await retrieveTopKChunks({
    vectorStore: jdVectorStore,
    embedQuery,
    queryText: "Focus on job must-have requirements, responsibilities, and key technical expectations.",
    topK: 8,
  });

  const system = [
    "You are a resume screening assistant.",
    "Answer ONLY using the provided excerpts.",
    "Do not invent details.",
  ].join(" ");

  const user = [
    "Using the Resume Excerpts and Job Description Excerpts below, produce:",
    "- strengths: list up to 5 bullet points (strings)",
    "- gaps: list up to 5 bullet points (strings) where candidate seems missing or weaker",
    "- keyInsights: 2-4 sentence paragraph explaining overall fit",
    "",
    "Resume Excerpts:",
    formatChunksForPrompt(resumeContext),
    "",
    "Job Description Excerpts:",
    formatChunksForPrompt(jdContext),
    "",
    "Additionally, this skill match context was computed deterministically:",
    JSON.stringify(matchContext, null, 2),
    "",
    "Return ONLY JSON with keys: strengths, gaps, keyInsights.",
  ].join("\n");

  const raw = await llm({
    apiKey,
    model: models.chatModel,
    system,
    user,
    temperature: 0.2,
  });

  const parsed = safeJsonParse(raw) || {};
  return {
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    gaps: Array.isArray(parsed.gaps) ? parsed.gaps : [],
    keyInsights: typeof parsed.keyInsights === "string" ? parsed.keyInsights : "",
  };
}

async function ragChatAnswer({
  resumeVectorStore,
  jdVectorStore,
  embedQuery,
  llm,
  apiKey,
  models,
  question,
  chatHistory = [],
}) {
  const resumeContext = await retrieveTopKChunks({
    vectorStore: resumeVectorStore,
    embedQuery,
    queryText: question,
    topK: 8,
  });

  const jdContext = await retrieveTopKChunks({
    vectorStore: jdVectorStore,
    embedQuery,
    queryText: question,
    topK: 6,
  });

  const contextText = [
    "Resume excerpts (authoritative for candidate background):",
    formatChunksForPrompt(resumeContext),
    "",
    "Job description excerpts (authoritative for job requirements):",
    formatChunksForPrompt(jdContext),
  ].join("\n");

  const system = [
    "You are a resume screening assistant using RAG.",
    "You MUST answer using only the provided excerpts.",
    "If the excerpts do not contain the answer, say: 'I don't know based on the provided context.'",
  ].join(" ");

  // Keep history short so prompts remain bounded.
  const trimmedHistory = (chatHistory || []).slice(-10);
  const historyText = trimmedHistory
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n");

  const user = [
    "Conversation so far:",
    historyText || "(none)",
    "",
    "Question:",
    question,
    "",
    "Excerpts:",
    contextText,
    "",
    "Answer the question. Be specific and do not guess.",
  ].join("\n");

  const raw = await llm({
    apiKey,
    model: models.chatModel,
    system,
    user,
    temperature: 0.2,
  });

  return raw;
}

module.exports = {
  extractJobSkills,
  extractCandidateProfile,
  generateKeyInsights,
  ragChatAnswer,
};

