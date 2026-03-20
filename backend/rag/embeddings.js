const OpenAI = require("openai");

function chunkArray(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/**
 * Create embeddings using OpenAI embeddings endpoint.
 * RAG requirement: each chunk must be embedded and stored, never the whole doc.
 */
async function createEmbeddings({ apiKey, model, inputTexts, batchSize = 64 }) {
  if (!apiKey) throw new Error("OPENAI_API_KEY is missing");

  const client = new OpenAI({ apiKey });
  
  const chunks = chunkArray(inputTexts, batchSize);

  const vectors = [];
  for (const batch of chunks) {
    const resp = await client.embeddings.create({
      model,
      input: batch,
    });
    // Ensure we keep the same order as inputs (OpenAI provides `index`).
    const batchVectors = new Array(batch.length);
    for (const item of resp.data) {
      batchVectors[item.index] = item.embedding;
    }
    for (const v of batchVectors) vectors.push(v);
  }

  return vectors;
}

module.exports = {
  createEmbeddings,
};

