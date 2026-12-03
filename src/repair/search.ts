import { ALPHABET } from '../codec/base32.ts';

/**
 * Mutilation repair search (FR1-FR9).
 *
 * Pure function over normalised symbol strings; the codebook layer
 * injects parsing and CRC via `tryParse`, so this module imports
 * nothing but the codec alphabet (NFR1, FR8).
 */

export type RepairKind = 'substitution' | 'transposition';

/** A generated candidate before validity testing (FR1, FR6, FR7). */
export interface RawCandidate {
  /** Position of the changed symbol (first of the pair for transpositions). */
  index: number;
  /** Symbol(s) replaced: one for substitution, the pair for transposition. */
  from: string;
  to: string;
  kind: RepairKind;
  /** The candidate symbol string (FR7: deduplicated, never the input). */
  symbols: string;
}

/** A candidate that passed `tryParse`, carrying its parsed message. */
export interface RepairCandidate<M> extends RawCandidate {
  message: M;
}

/** Public `Repair` shape (docs/CODEC_API.md): the internal `symbols` dropped. */
export interface Repair<M> {
  index: number;
  from: string;
  to: string;
  kind: RepairKind;
  message: M;
}

export type ParseOutcome<M> = { ok: true; message: M } | { ok: false };

/**
 * Candidate validity callback (FR2). Receives the candidate as an array
 * of Crockford symbols. Must be non-throwing by contract (the codebook
 * decode path is typed-result only, P4); a throw is treated as a failed
 * candidate so `repairSearch` never throws (FR9).
 */
export type TryParse<M> = (symbols: string[]) => ParseOutcome<M>;

/** Minimum codegram length in symbols: 9 header bits + 16 CRC bits. */
export const MIN_SYMBOLS = 5;

/**
 * Generate every single-character substitution and adjacent-transposition
 * candidate of a normalised symbol string, in deterministic order
 * (position ascending, candidate symbol ascending; substitutions before
 * transpositions), deduplicated by resulting string (FR1, FR6, FR7).
 * Inputs shorter than `MIN_SYMBOLS` yield no candidates; never throws (FR9).
 */
export function generateCandidates(input: string): RawCandidate[] {
  const out: RawCandidate[] = [];
  const n = input.length;
  if (n < MIN_SYMBOLS) return out;

  const seen = new Set<string>();

  for (let p = 0; p < n; p++) {
    const original = input[p];
    for (const s of ALPHABET) {
      if (s === original) continue;
      const symbols = input.slice(0, p) + s + input.slice(p + 1);
      if (seen.has(symbols)) continue;
      seen.add(symbols);
      out.push({ index: p, from: original, to: s, kind: 'substitution', symbols });
    }
  }

  for (let p = 0; p + 1 < n; p++) {
    const a = input[p];
    const b = input[p + 1];
    if (a === b) continue; // FR7: swapping equal symbols is a no-op
    const symbols = input.slice(0, p) + b + a + input.slice(p + 2);
    if (seen.has(symbols)) continue;
    seen.add(symbols);
    out.push({ index: p, from: a + b, to: b + a, kind: 'transposition', symbols });
  }

  return out;
}

/**
 * Full repair search (FR2, FR3 support): generate candidates, test each
 * with the injected `tryParse` (bitstream length, CRC, version, template,
 * fields), keep the passing ones in generation order. Never throws for
 * any input, including empty and non-symbol strings (FR9).
 *
 * The message type is `NonNullable<M>` because a parse callback written
 * as `ok ? { ok: true, message } : { ok: false }` lets TypeScript infer
 * `M | undefined`; a passing candidate always carries a message.
 */
export function repairSearch<M>(input: string, tryParse: TryParse<M>): RepairCandidate<NonNullable<M>>[] {
  const out: RepairCandidate<NonNullable<M>>[] = [];
  for (const c of generateCandidates(input)) {
    let outcome: ParseOutcome<M>;
    try {
      outcome = tryParse([...c.symbols]);
    } catch {
      continue; // FR9: a throwing parse just fails the candidate
    }
    if (outcome.ok && outcome.message !== undefined) {
      out.push({ ...c, message: outcome.message as NonNullable<M> });
    }
  }
  return out;
}

/**
 * Classification helper (FR3, FR4, FR5): the candidate list is returned
 * as-is; unique-vs-ambiguous is decided by the caller. This function
 * shapes a candidate into the public `Repair`, dropping `symbols`.
 */
export function toRepair<M>(candidate: RepairCandidate<M>): Repair<M> {
  const { symbols, ...repair } = candidate;
  void symbols;
  return repair;
}
