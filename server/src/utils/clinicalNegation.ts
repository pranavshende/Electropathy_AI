/**
 * Lightweight NegEx-style clinical negation guard for red-flag regex detectors.
 * Prevents false positives on sentences such as:
 *   "No history of fever, vomiting, seizures, chest pain, shortness of breath or visual aura."
 *   "No known family history of epilepsy, stroke or brain tumours."
 * While preserving alerts when a positive finding appears in another clause or after a contrast word:
 *   "No history of fever, but sudden chest pain."
 */

const CLAUSE_SPLIT_RE = /[.!?;:\n]+|\b(?:but|however|yet|except|although|though|while|now|suddenly developed|developed|currently has|presents with)\b|लेकिन|परंतु|पर|किंतु|पण|परंतु|आता/gi;

const NEGATION_PREFIX_RE =
  /\b(?:no|no\s+history\s+of|no\s+h\/o|no\s+known|no\s+family\s+history\s+of|no\s+known\s+family\s+history\s+of|no\s+evidence\s+of|no\s+signs?\s+of|no\s+focal|denies|denied|without|absence\s+of|absent|negative\s+for|free\s+of|neither|nor|none\s+of|not\s+having|not\s+present)\b|कोई\s+नहीं|नहीं\s+है|कोणताही|कोणतीही|काहीही/i;

const NEGATION_SUFFIX_RE =
  /^\s*(?:is|are|was|were)?\s*(?:absent|negative|denied|ruled\s*out|not\s+present|none)\b|^\s*(?:नाही|नहीं|nahi)/i;

export function hasNonNegatedMatch(text: string, pattern: RegExp): boolean {
  if (!text) return false;
  const clauses = text.split(CLAUSE_SPLIT_RE);
  const globalFlags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;

  for (const rawClause of clauses) {
    const clause = rawClause.trim();
    if (!clause) continue;

    const re = new RegExp(pattern.source, globalFlags);
    let match: RegExpExecArray | null;
    while ((match = re.exec(clause)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      const before = clause.slice(Math.max(0, start - 160), start);
      const after = clause.slice(end, Math.min(clause.length, end + 40));

      const negatedBefore = NEGATION_PREFIX_RE.test(before);
      const negatedAfter = NEGATION_SUFFIX_RE.test(after);
      if (!negatedBefore && !negatedAfter) {
        return true;
      }
      if (match[0].length === 0) break;
    }
  }
  return false;
}
