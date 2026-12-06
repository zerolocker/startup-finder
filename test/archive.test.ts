/**
 * The committed archive under data/ must hold each company once.
 *
 * These are assertions about real data rather than about a function, and they
 * are here because the two things they pin are both recoverable only by
 * measurement: a company that slipped into two issues would ask the reader for
 * a second verdict, and a grade whose row is gone is ground truth lost. Both
 * were true of the archive before the cross-issue dedupe landed.
 */

import { readFile, readdir } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { INDEX_PATH, LABELS_PATH, RUNS_DIR, runShardPath } from '../src/paths.ts';
import { readAll } from '../src/store/jsonl.ts';
import type { RunCompany, RunIndexEntry } from '../src/types.ts';

const dates = (await readdir(RUNS_DIR))
  .filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f))
  .map((f) => f.replace('.jsonl', ''))
  .sort();

const issues = new Map<string, RunCompany[]>();
for (const date of dates) issues.set(date, await readAll<RunCompany>(runShardPath(date)));

describe('the committed archive', () => {
  it('has at least one issue to check', () => {
    expect(dates.length).toBeGreaterThan(0);
  });

  it('holds every company in exactly one issue', () => {
    const seen = new Map<string, string>();
    const repeats: string[] = [];
    for (const [date, rows] of issues) {
      for (const c of rows) {
        const first = seen.get(c.id);
        if (first) repeats.push(`${c.id}: ${first} and ${date}`);
        else seen.set(c.id, date);
      }
    }
    expect(repeats).toEqual([]);
  });

  it('keeps a row for every grade', async () => {
    const labels = await readAll<{ companyId: string; runId: string }>(LABELS_PATH);
    const orphaned = labels
      .filter((l) => !(issues.get(l.runId) ?? []).some((c) => c.id === l.companyId))
      .map((l) => `${l.runId}/${l.companyId}`);
    expect(orphaned).toEqual([]);
  });

  it('counts each issue in data/index.json the way its shard does', async () => {
    const index = JSON.parse(await readFile(INDEX_PATH, 'utf8')) as RunIndexEntry[];
    const wrong = index
      .filter((e) => issues.has(e.date))
      .filter((e) => {
        const rows = issues.get(e.date)!;
        return e.companies !== rows.length || e.assessed !== rows.filter((c) => c.assessment).length;
      })
      .map((e) => e.date);
    expect(wrong).toEqual([]);
  });
});
