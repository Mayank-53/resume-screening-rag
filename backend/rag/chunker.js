function normalizeText(text) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    // Collapse repeated whitespace to keep embeddings focused
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Simple character-based chunking with overlap.
 * This keeps the pipeline beginner-friendly while still enabling real RAG.
 */
function chunkText(text, { chunkSize = 1200, overlap = 200 } = {}) {
  const cleaned = normalizeText(text);
  if (!cleaned) return [];

  if (chunkSize <= overlap) {
    throw new Error("chunkSize must be greater than overlap");
  }

  const chunks = [];
  const step = chunkSize - overlap;
  for (let i = 0; i < cleaned.length; i += step) {
    const chunk = cleaned.slice(i, i + chunkSize).trim();
    if (chunk.length < 50) continue; // skip tiny chunks
    chunks.push(chunk);
  }
  return chunks;
}

module.exports = {
  chunkText,
};

