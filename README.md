# Resume Screening Tool (RAG) - Node.js + React

An AI-powered resume screening web app that:
- Uploads a candidate resume (PDF/TXT)
- Uploads a job description (PDF/TXT)
- Computes a **Match Score** (percentage), **Strengths**, and **Gaps**
- Provides a **chat interface** where answers are generated using **real RAG** (embeddings + similarity search + retrieved context)

## Tech Stack
- Backend: Node.js + Express
- RAG: OpenAI embeddings + cosine similarity search over an in-memory vector store
- PDF parsing: `pdf-parse`
- Frontend: React + Vite

## RAG Workflow (Required)
```mermaid
flowchart TD
  A[Upload Resume & Job Description] --> B[Parse documents (PDF/TXT)]
  B --> C[Chunk text into smaller sections]
  C --> D[Generate embeddings per chunk]
  D --> E[Store in Vector DB (in-memory)]
  F[User Query] --> G[Embed query]
  G --> H[Similarity search (cosine)]
  H --> I[Retrieve top relevant chunks]
  I --> J[LLM generates answer using retrieved context only]
  J --> K[Return answer to UI]
```

## Setup Instructions
### 1) Prerequisites
- Node.js (tested with Node 20.x)
- An OpenAI API key

### 2) Backend
```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env` and set `OPENAI_API_KEY`.

Start the server:
```bash
npm run start
```

Backend runs on `http://localhost:4000`.

### 3) Frontend
```bash
cd ../frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:5173`.

## API Endpoints
### Upload Resume
`POST /api/upload/resume`
- Content-Type: `multipart/form-data`
- Form fields:
  - `file`: resume file (PDF/TXT)
  - `sessionId` (optional): existing screening session
- Response:
  - `sessionId`
  - `chunksCount`

### Upload Job Description
`POST /api/upload/jd`
- Content-Type: `multipart/form-data`
- Form fields:
  - `file`: job description file (PDF/TXT)
  - `sessionId`: session to attach to

### Analyze (Match Score + Strengths/Gaps + Insights)
`POST /api/analyze`
- Content-Type: `application/json`
- Body:
```json
{ "sessionId": "..." }
```
- Response includes:
  - `matchScore`
  - `strengths`
  - `gaps`
  - `keyInsights`
  - `profile` (skills/experience/education/summary)
  - `job` (must-have and nice-to-have skills)

### Chat (RAG)
`POST /api/chat`
- Content-Type: `application/json`
- Body:
```json
{ "sessionId": "...", "message": "..." }
```
- Response:
  - `answer`: generated using retrieved resume + JD excerpts only

### Delete Session
`DELETE /api/session/:sessionId`

## Architecture Explanation (How Real RAG is Implemented)
1. **Parse**: uploaded PDF/TXT becomes plain text (`pdf-parse` for PDFs).
2. **Chunk**: the text is split into overlapping chunks (character-based chunking).
3. **Embed**: each chunk is embedded via OpenAI embeddings.
4. **Vector DB**: embeddings + chunk text are stored in an in-memory vector store.
5. **Query**:
   - The user question is embedded
   - Cosine similarity search retrieves the top-k most relevant chunks
   - The LLM is asked to answer **only using those retrieved chunks** (context-only prompt)

## Sample Data
This repo includes sample resumes and job descriptions under:
- `backend/sample-data/`
- `frontend/src/samples/`

The UI has buttons to auto-load sample text files.

## Folder Structure
- `backend/`
  - `server.js`
  - `rag/`
    - `chunker.js`
    - `embeddings.js`
    - `vectorStore.js`
    - `search.js`
  - `utils/`
    - `parseFile.js`
    - `llm.js`
    - `jsonUtils.js`
    - `extractors.js`
    - `matchScore.js`
  - `sample-data/` (2 resumes + 2 job descriptions)
- `frontend/`
  - `src/components/`
    - `LoadingSpinner.jsx`
  - `src/pages/`
    - `UploadPage.jsx`
    - `ChatPage.jsx`
  - `src/samples/` (sample resumes/JDs as `.txt`)

