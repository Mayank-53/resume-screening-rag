function getExt(filename = "") {
  const m = filename.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : "";
}

/**
 * Parse uploaded file buffer into plain text.
 * Supports PDF (pdf-parse) and TXT/MD.
 */
async function parseFileToText({ buffer, originalName = "" }) {
  const ext = getExt(originalName);

  if (ext === "pdf") {
    // pdf-parse (pdfjs) expects browser globals like DOMMatrix in some environments.
    // Provide a minimal Node-compatible polyfill.
    if (typeof global.DOMMatrix === "undefined") {
      try {
        // dommatrix exports DOMMatrix (or sets up globals depending on version).
        const dommatrix = require("dommatrix");
        global.DOMMatrix = dommatrix.DOMMatrix || dommatrix;
      } catch (e) {
        // If polyfill isn't available, pdf-parse will throw a helpful error.
      }
    }

    const pdfParse = require("pdf-parse");
    const data = await pdfParse(buffer);
    return (data.text || "").trim();
  }

  if (ext === "txt" || ext === "md" || ext === "text") {
    return buffer.toString("utf8").trim();
  }

  // Default: try utf-8
  return buffer.toString("utf8").trim();
}

module.exports = {
  parseFileToText,
};

