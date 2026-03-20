class InMemoryVectorStore {
  constructor() {
    /** @type {Array<{embedding:number[], text:string, metadata?:object}>} */
    this.items = [];
  }

  add({ embedding, text, metadata = {} }) {
    if (!Array.isArray(embedding)) throw new Error("Embedding must be an array");
    this.items.push({ embedding, text, metadata });
  }

  size() {
    return this.items.length;
  }
}

module.exports = {
  InMemoryVectorStore,
};

