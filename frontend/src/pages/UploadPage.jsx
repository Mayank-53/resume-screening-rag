import React, { useMemo, useState } from "react";
import LoadingSpinner from "../components/LoadingSpinner.jsx";

import sampleResume1 from "../samples/resume_1.txt?raw";
import sampleResume2 from "../samples/resume_2.txt?raw";
import sampleJd1 from "../samples/jd_1.txt?raw";
import sampleJd2 from "../samples/jd_2.txt?raw";

function createTextFile(filename, text) {
  return new File([text], filename, { type: "text/plain" });
}

export default function UploadPage({ onAnalyzed }) {
  const [resumeFile, setResumeFile] = useState(null);
  const [jdFile, setJdFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [lastSessionId, setLastSessionId] = useState(null);

  const canAnalyze = useMemo(() => Boolean(resumeFile && jdFile) && !loading, [resumeFile, jdFile, loading]);

  async function uploadDoc(endpoint, file, sessionId) {
    const fd = new FormData();
    fd.append("file", file);
    if (sessionId) fd.append("sessionId", sessionId);

    const resp = await fetch(endpoint, {
      method: "POST",
      body: fd,
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error || "Upload failed");
    return data;
  }

  async function handleAnalyzeWithFiles(resume, jd) {
    try {
      setLoading(true);
      setError("");

      const resumeRes = await uploadDoc("/api/upload/resume", resume);
      const sessionId = resumeRes.sessionId;
      setLastSessionId(sessionId);

      await uploadDoc("/api/upload/jd", jd, sessionId);

      const analyzeResp = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });

      const analysis = await analyzeResp.json().catch(() => ({}));
      if (!analyzeResp.ok) throw new Error(analysis.error || "Analyze failed");

      onAnalyzed(analysis);
    } catch (e) {
      setError(e.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function handleAnalyze() {
    if (!resumeFile || !jdFile) return;
    return handleAnalyzeWithFiles(resumeFile, jdFile);
  }

  async function useSample(sampleId) {
    const cfg =
      sampleId === "1"
        ? {
            resume: { name: "resume_1.txt", text: sampleResume1 },
            jd: { name: "jd_1.txt", text: sampleJd1 },
          }
        : {
            resume: { name: "resume_2.txt", text: sampleResume2 },
            jd: { name: "jd_2.txt", text: sampleJd2 },
          };

    const resume = createTextFile(cfg.resume.name, cfg.resume.text);
    const jd = createTextFile(cfg.jd.name, cfg.jd.text);
    setResumeFile(resume);
    setJdFile(jd);
    await handleAnalyzeWithFiles(resume, jd);
  }

  return (
    <div>
      <div className="header">
        <div className="brand">
          <div className="brandTitle">Resume Screening with RAG</div>
          <div className="brandSub">Upload documents, get match scoring, then chat grounded in retrieved excerpts.</div>
        </div>
        <div className="pill">RAG: embeddings + vector search + context-only LLM</div>
      </div>

      <div className="grid2">
        <div className="card">
          <div className="cardTitle">1) Upload Resume (PDF/TXT)</div>
          <input
            className="input"
            type="file"
            accept=".pdf,.txt,.md,text/plain,application/pdf"
            onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
            disabled={loading}
          />
          <div style={{ marginTop: 10 }} className="muted">
            {resumeFile ? `Selected: ${resumeFile.name}` : "No resume selected"}
          </div>
        </div>

        <div className="card">
          <div className="cardTitle">2) Upload Job Description (PDF/TXT)</div>
          <input
            className="input"
            type="file"
            accept=".pdf,.txt,.md,text/plain,application/pdf"
            onChange={(e) => setJdFile(e.target.files?.[0] || null)}
            disabled={loading}
          />
          <div style={{ marginTop: 10 }} className="muted">
            {jdFile ? `Selected: ${jdFile.name}` : "No job description selected"}
          </div>
        </div>
      </div>

      <div style={{ marginTop: 14 }} className="row">
        <button className="btn btnSecondary" disabled={loading} onClick={() => useSample("1")}>
          Use Sample Resume 1 + JD 1
        </button>
        <button className="btn btnSecondary" disabled={loading} onClick={() => useSample("2")}>
          Use Sample Resume 2 + JD 2
        </button>
      </div>

      <div style={{ marginTop: 14 }} className="row">
        <button className="btn" onClick={handleAnalyze} disabled={!canAnalyze}>
          {loading ? "Indexing & Analyzing..." : "Get Match Score + Insights"}
        </button>
      </div>

      {loading && <LoadingSpinner label="Building embeddings and running analysis..." />}
      {error && <div className="errorBox">{error}</div>}

      {lastSessionId && !loading && (
        <div style={{ marginTop: 12 }} className="muted">
          Session: <code>{lastSessionId}</code>
        </div>
      )}
    </div>
  );
}

