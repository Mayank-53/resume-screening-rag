function cosineSimilarity(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function retrieveTopKChunks({
  vectorStore,
  embedQuery,
  queryText,
  topK = 6,
}) {
  if (!vectorStore || vectorStore.items.length === 0) {
    return [];
  }

  const queryEmbedding = await embedQuery(queryText);

  const scored = vectorStore.items.map((item) => {
    const score = cosineSimilarity(queryEmbedding, item.embedding);
    return { score, text: item.text, metadata: item.metadata };
  });

  scored.sort((x, y) => y.score - x.score);
  return scored.slice(0, topK);
}

module.exports = {
  cosineSimilarity,
  retrieveTopKChunks,
};

