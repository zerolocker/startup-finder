/**
 * One company, one issue.
 *
 * A Form D amendment, a second filing weeks later, and a headline that sits in
 * an RSS feed for a week all bring the same company back on later days. Nothing
 * used to notice: each issue was built from scratch, so a repeat was researched
 * again and asked to be graded again.
 *
 * Measured over the 94 issues on disk when this was written: 1,134 of 4,077
 * assessments — 27.8% — were of a company an earlier issue had already
 * researched. At ~$0.25-0.30-equivalent each that is roughly $300 of plan usage
 * spent to show the reader a company they had already judged. The run of
 * 2026-12-01..04 alone spent 48 of its 268 assessments that way.
 *
 * The shards are the record of what has been seen, so there is no new state to
 * keep in step: an id carrying an assessment in any *other* issue has been
 * researched, and does not come back.
 */

import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { LABELS_PATH, RUNS_DIR } from '../paths.ts';
import { readAll, streamAll } from '../store/jsonl.ts';
import type { RunCompany } from '../types.ts';

const SHARD_RE = /^(\d{4}-\d{2}-\d{2})\.jsonl$/;

/**
 * Company id -> the earliest other issue that already researched it.
 *
 * Deliberately only counts rows that carry an assessment. A company that has
 * merely *appeared* has cost nothing and taught the reader nothing, and
 * suppressing it would strand it for good when a rate limit abandoned the issue
 * it appeared in — one company sat unresearched in eight consecutive issues
 * that way.
 */
export async function assessedInOtherIssues(date: string, runsDir = RUNS_DIR): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  let files: string[];
  try {
    files = await readdir(runsDir);
  } catch {
    return out; // no issues yet
  }
  // Ascending, so the issue recorded against an id is the first one to have it.
  for (const file of files.sort()) {
    const match = SHARD_RE.exec(file);
    if (!match || match[1] === date) continue;
    for await (const company of streamAll<RunCompany>(join(runsDir, file))) {
      if (company.assessment && !out.has(company.id)) out.set(company.id, match[1]!);
    }
  }
  return out;
}

interface LabelLine {
  companyId: string;
  runId: string;
}

/** Company ids the reader has already graded in this issue. */
export async function gradedInIssue(date: string, labelsPath = LABELS_PATH): Promise<Set<string>> {
  const labels = await readAll<LabelLine>(labelsPath);
  return new Set(labels.filter((l) => l?.runId === date).map((l) => l.companyId));
}

export interface PruneResult<T> {
  kept: T[];
  dropped: Array<{ id: string; seenIn: string }>;
}

/**
 * Drop the companies another issue already researched.
 *
 * `protect` overrides the history: this issue has already researched the row,
 * or the reader has already graded it here. Removing one of those would discard
 * an assessment that was paid for, or orphan a grade — and a grade is the only
 * ground truth the app has.
 */
export function dropAlreadySeen<T extends { id: string }>(
  companies: readonly T[],
  seen: ReadonlyMap<string, string>,
  protect: (company: T) => boolean = () => false,
): PruneResult<T> {
  const kept: T[] = [];
  const dropped: Array<{ id: string; seenIn: string }> = [];
  for (const company of companies) {
    const seenIn = seen.get(company.id);
    if (seenIn === undefined || protect(company)) kept.push(company);
    else dropped.push({ id: company.id, seenIn });
  }
  return { kept, dropped };
}
