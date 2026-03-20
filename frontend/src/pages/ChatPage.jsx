import React, { useEffect, useMemo, useState } from "react";
import LoadingSpinner from "../components/LoadingSpinner.jsx";

export default function ChatPage({ sessionId, analysis, onReset }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const matchScore = analysis?.matchScore ?? 0;
  const strengths = analysis?.strengths ?? [];
  const gaps = analysis?.gaps ?? [];
  const keyInsights = analysis?.keyInsights ?? "";

  const canSend = useMemo(() => input.trim().length > 0 && !loading, [input, loading]);

  useEffect(() => {
    // Optional: prefill a first message for context.
    // Keep blank so the recruiter can choose their own question.
  }, []);

  async function sendMessage(text) {
    try {
      setLoading(true);
      setError("");

      setMessages((prev) => [...prev, { role: "user", content: text }]);

      const resp = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message: text }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || "Chat failed");

      setMessages((prev) => [...prev, { role: "assistant", content: data.answer || "" }]);
    } catch (e) {
      setError(e.message || "Something went wrong");
    } finally {
      setLoading(false);
      setInput("");
    }
  }

  const suggested = [
    "Does the candidate have React experience?",
    "Can they handle backend architecture?",
    "What is their education?",
    "Do they have PostgreSQL experience?",
  ];

  return (
    <div className="chatWrap">
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="row">
            <button className="btn btnSecondary" onClick={onReset} disabled={loading}>
              New Screening
            </button>
          </div>
          <div className="pill">
            Session <code>{sessionId}</code>
          </div>
        </div>

        <div className="matchHero" style={{ marginTop: 14 }}>
          <div className="matchScore">
            <div className="matchScoreNum">{matchScore}%</div>
            <div className="matchScoreLabel">Match Score</div>
          </div>
          <div>
            <div className="cardTitle" style={{ marginBottom: 6 }}>
              Strengths (✔️)
            </div>
            {strengths.length === 0 ? (
              <div className="muted">No strong matches found in retrieved excerpts.</div>
            ) : (
              <ul className="list">
                {strengths.map((s) => (
                  <li key={s}>
                    <span className="ok">✔</span> {s}
                  </li>
                ))}
              </ul>
            )}

            <div className="cardTitle" style={{ marginTop: 14, marginBottom: 6 }}>
              Gaps (❌)
            </div>
            {gaps.length === 0 ? (
              <div className="muted">No major gaps detected.</div>
            ) : (
              <ul className="list">
                {gaps.map((g) => (
                  <li key={g}>
                    <span className="bad">✖</span> {g}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {keyInsights && (
          <div style={{ marginTop: 14 }}>
            <div className="cardTitle" style={{ marginBottom: 6 }}>
              Key Insights
            </div>
            <div style={{ whiteSpace: "pre-wrap", color: "rgba(255,255,255,0.86)", lineHeight: 1.5 }}>{keyInsights}</div>
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ padding: 16 }}>
          <div className="cardTitle" style={{ marginBottom: 10 }}>
            RAG Chat (Answers are grounded in retrieved resume + JD excerpts)
          </div>
          <div className="row" style={{ flexWrap: "wrap" }}>
            {suggested.map((q) => (
              <button key={q} className="btn btnSecondary" disabled={loading} onClick={() => sendMessage(q)}>
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="chatMessages" style={{ padding: 16, paddingTop: 0 }}>
          {messages.length === 0 ? (
            <div className="muted">Ask a question about the candidate. The assistant will retrieve relevant excerpts before answering.</div>
          ) : (
            messages.map((m, idx) => (
              <div key={idx} className={`msg ${m.role === "user" ? "msgUser" : "msgAssistant"}`}>
                <div className="msgRole">{m.role === "user" ? "You" : "Assistant"}</div>
                <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.45 }}>{m.content}</div>
              </div>
            ))
          )}
          {loading && <LoadingSpinner label="Retrieving context + generating answer..." />}
        </div>

        <div style={{ padding: 16, borderTop: "1px solid rgba(255,255,255,0.12)" }}>
          <div className="footerRow">
            <textarea
              className="input textarea"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about skills, experience, education, etc."
              disabled={loading}
            />
            <button className="btn" disabled={!canSend} onClick={() => sendMessage(input)}>
              Send
            </button>
          </div>
          {error && <div className="errorBox">{error}</div>}
        </div>
      </div>
    </div>
  );
}

