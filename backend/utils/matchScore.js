function normalizeToken(s) {
  return (s || "")
    .toString()
    .toLowerCase()
    .replace(/[^a-z0-9+#.\- ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function unique(arr) {
  return Array.from(new Set(arr));
}

function matchLists(candidateSkills = [], requiredSkills = []) {
  const cand = new Set(candidateSkills.map(normalizeToken).filter(Boolean));
  const req = unique(requiredSkills.map(normalizeToken).filter(Boolean));

  const matched = req.filter((r) => {
    // exact or contains (e.g., "node js" inside "node.js")
    for (const c of cand) {
      if (c === r) return true;
      if (c && r && c.includes(r)) return true;
      if (c && r && r.includes(c)) return true;
    }
    return false;
  });

  const missing = req.filter((r) => !matched.includes(r));
  return { matched, missing };
}

/**
 * Match score is based on must-have (if present), else all required skills.
 */
function computeMatchScore({ requiredSkills = [], mustHaveSkills = [], candidateSkills = [] }) {
  const required = mustHaveSkills.length > 0 ? mustHaveSkills : requiredSkills;

  const { matched, missing } = matchLists(candidateSkills, required);
  const denom = Math.max(required.length, 1);
  const score = Math.round((matched.length / denom) * 100);

  return {
    matchScore: score,
    strengths: matched,
    gaps: missing,
  };
}

module.exports = {
  computeMatchScore,
  matchLists,
};

