import React, { useMemo, useState } from "react";
import UploadPage from "./pages/UploadPage.jsx";
import ChatPage from "./pages/ChatPage.jsx";

export default function App() {
  const [sessionId, setSessionId] = useState(null);
  const [analysis, setAnalysis] = useState(null);

  const hasAnalysis = useMemo(() => Boolean(sessionId && analysis), [sessionId, analysis]);

  return (
    <div className="container">
      {!hasAnalysis ? (
        <UploadPage
          onAnalyzed={(result) => {
            setSessionId(result.sessionId);
            setAnalysis(result);
          }}
        />
      ) : (
        <ChatPage sessionId={sessionId} analysis={analysis} onReset={() => setAnalysis(null)} />
      )}
    </div>
  );
}

