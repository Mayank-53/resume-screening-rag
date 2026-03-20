const path = require("path");
require("dotenv").config({
  // Make env loading independent of where `node server.js` is started from.
  path: path.resolve(__dirname, ".env"),
});

const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { randomUUID } = require("crypto");

const { chunkText } = require("./rag/chunker");
const { createEmbeddings } = require("./rag/embeddings");
const { InMemoryVectorStore } = require("./rag/vectorStore");
const { parseFileToText } = require("./utils/parseFile");
const { callChatLLM } = require("./utils/llm");
const {
  extractJobSkills,
  extractCandidateProfile,
  generateKeyInsights,
  ragChatAnswer,
} = require("./utils/extractors");
const { computeMatchScore } = require("./utils/matchScore");

const app = express();
app.use(
  cors({
    origin: ["http://localhost:5173"],
  }),
);
app.use(express.json({ limit: "1mb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024, // 8MB
  },
});

const sessions = new Map();

function getSession(sessionId) {
  const id = sessionId && sessions.has(sessionId) ? sessionId : randomUUID();
  if (!sessions.has(id)) {
    sessions.set(id, {
      resume: null, // { text, vectorStore }
      jd: null, // { text, vectorStore }
      chatHistory: [],
      createdAt: Date.now(),
    });
  }
  return { sessionId: id, session: sessions.get(id) };
}

async function buildVectorStoreFromText({
  apiKey,
  embedModel,
  text,
  chunkSize = 1200,
  overlap = 200,
}) {
  const chunks = chunkText(text, { chunkSize, overlap });
  const vectorStore = new InMemoryVectorStore();

  // Embed chunks and store vectors.
  const vectors = await createEmbeddings({
    apiKey,
    model: embedModel,
    inputTexts: chunks,
  });

  for (let i = 0; i < chunks.length; i++) {
    vectorStore.add({
      embedding: vectors[i],
      text: chunks[i],
      metadata: { chunkIndex: i },
    });
  }

  return { vectorStore, chunksCount: chunks.length };
}

function requireApiKey() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is missing in environment variables.");
  return apiKey;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/upload/resume", upload.single("file"), async (req, res) => {
  try {
    const apiKey = requireApiKey();
    const embedModel = process.env.OPENAI_EMBED_MODEL || "text-embedding-3-small";

    if (!req.file) return res.status(400).json({ error: "Resume file is required" });

    const { sessionId, session } = getSession(req.body.sessionId);

    const text = await parseFileToText({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
    });

    if (!text || text.length < 50) {
      return res.status(400).json({ error: "Resume text is too short or could not parse." });
    }

    const { vectorStore, chunksCount } = await buildVectorStoreFromText({
      apiKey,
      embedModel,
      text,
    });

    session.resume = {
      text,
      vectorStore,
      chunksCount,
    };

    res.json({
      sessionId,
      message: "Resume uploaded and indexed for RAG.",
      chunksCount,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || "Failed to upload resume" });
  }
});

app.post("/api/upload/jd", upload.single("file"), async (req, res) => {
  try {
    const apiKey = requireApiKey();
    const embedModel = process.env.OPENAI_EMBED_MODEL || "text-embedding-3-small";

    if (!req.file) return res.status(400).json({ error: "Job description file is required" });

    const { sessionId, session } = getSession(req.body.sessionId);

    const text = await parseFileToText({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
    });

    if (!text || text.length < 50) {
      return res.status(400).json({ error: "JD text is too short or could not parse." });
    }

    const { vectorStore, chunksCount } = await buildVectorStoreFromText({
      apiKey,
      embedModel,
      text,
    });

    session.jd = {
      text,
      vectorStore,
      chunksCount,
    };

    res.json({
      sessionId,
      message: "Job description uploaded and indexed for RAG.",
      chunksCount,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || "Failed to upload job description" });
  }
});

app.post("/api/analyze", async (req, res) => {
  try {
    const apiKey = requireApiKey();
    const chatModel = process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini";
    const embedModel = process.env.OPENAI_EMBED_MODEL || "text-embedding-3-small";

    const sessionId = req.body.sessionId;
    if (!sessionId || !sessions.has(sessionId)) {
      return res.status(400).json({ error: "Valid sessionId is required" });
    }
    const session = sessions.get(sessionId);

    if (!session.resume || !session.jd) {
      return res.status(400).json({ error: "Please upload both resume and job description first." });
    }

    const embedQuery = async (queryText) => {
      const vectors = await createEmbeddings({
        apiKey,
        model: embedModel,
        inputTexts: [queryText],
        batchSize: 1,
      });
      return vectors[0];
    };

    const llm = async ({ model, system, user, temperature = 0.2 }) => {
      return callChatLLM({
        apiKey,
        model,
        system,
        user,
        temperature,
      });
    };

    // Extract structured requirements & profile using RAG.
    const jobSkills = await extractJobSkills({
      jdVectorStore: session.jd.vectorStore,
      embedQuery,
      llm,
      apiKey,
      models: { chatModel },
    });

    const candidateProfile = await extractCandidateProfile({
      resumeVectorStore: session.resume.vectorStore,
      embedQuery,
      llm,
      apiKey,
      models: { chatModel },
    });

    const match = computeMatchScore({
      requiredSkills: jobSkills.requiredSkills,
      mustHaveSkills: jobSkills.mustHaveSkills,
      candidateSkills: candidateProfile.skills,
    });

    const matchContext = {
      jobTitle: jobSkills.jobTitle,
      requiredSkills: jobSkills.requiredSkills,
      mustHaveSkills: jobSkills.mustHaveSkills,
      matchedSkills: match.strengths,
      missingSkills: match.gaps,
      matchScore: match.matchScore,
    };

    // Key insights: LLM summary grounded in retrieved excerpts.
    const keyInsights = await generateKeyInsights({
      resumeVectorStore: session.resume.vectorStore,
      jdVectorStore: session.jd.vectorStore,
      embedQuery,
      llm,
      apiKey,
      models: { chatModel },
      matchContext,
    });

    res.json({
      sessionId,
      matchScore: match.matchScore,
      strengths: unique([...match.strengths, ...keyInsights.strengths]).slice(0, 10),
      gaps: unique([...match.gaps, ...keyInsights.gaps]).slice(0, 10),
      keyInsights: keyInsights.keyInsights,
      profile: candidateProfile,
      job: jobSkills,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || "Analyze failed" });
  }
});

function unique(arr) {
  return Array.from(new Set(arr));
}

app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = requireApiKey();
    const chatModel = process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini";
    const embedModel = process.env.OPENAI_EMBED_MODEL || "text-embedding-3-small";

    const { sessionId, message } = req.body || {};
    if (!sessionId || !sessions.has(sessionId)) {
      return res.status(400).json({ error: "Valid sessionId is required" });
    }
    if (!message || !message.trim()) {
      return res.status(400).json({ error: "Message is required" });
    }

    const session = sessions.get(sessionId);
    if (!session.resume || !session.jd) {
      return res.status(400).json({ error: "Please upload both resume and job description first." });
    }

    const embedQuery = async (queryText) => {
      const vectors = await createEmbeddings({
        apiKey,
        model: embedModel,
        inputTexts: [queryText],
        batchSize: 1,
      });
      return vectors[0];
    };

    const llm = async ({ model, system, user, temperature = 0.2 }) => {
      return callChatLLM({
        apiKey,
        model,
        system,
        user,
        temperature,
      });
    };

    const answer = await ragChatAnswer({
      resumeVectorStore: session.resume.vectorStore,
      jdVectorStore: session.jd.vectorStore,
      embedQuery,
      llm,
      apiKey,
      models: { chatModel },
      question: message,
      chatHistory: session.chatHistory,
    });

    session.chatHistory.push({ role: "user", content: message });
    session.chatHistory.push({ role: "assistant", content: answer });

    res.json({ answer });
  } catch (err) {
    res.status(500).json({ error: err.message || "Chat failed" });
  }
});

// Cleanup endpoint (optional).
app.delete("/api/session/:sessionId", (req, res) => {
  const { sessionId } = req.params;
  sessions.delete(sessionId);
  res.json({ ok: true });
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`OPENAI_API_KEY loaded: ${Boolean(process.env.OPENAI_API_KEY)}`);
  console.log(`Resume Screening RAG backend listening on port ${port}`);
});

