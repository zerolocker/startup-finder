import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assessedInOtherIssues, dropAlreadySeen, gradedInIssue } from '../src/pipeline/dedupe.ts';
import { withinWindow } from '../src/sources/news.ts';
import type { Assessment, NewsItem, RunCompany } from '../src/types.ts';

const ASSESSMENT = { fit: 70, isOperatingCompany: true } as unknown as Assessment;

function row(id: string, assessed: boolean): RunCompany {
  return {
    id,
    name: id,
    normalizedName: id,
    sources: [],
    latestFunding: null,
    fundingEvents: [],
    location: null,
    people: [],
    evidence: [],
    firstSeenAt: '2026-08-01T00:00:00Z',
    lastUpdatedAt: '2026-08-01T00:00:00Z',
    assessment: assessed ? ASSESSMENT : null,
    researchedAt: assessed ? '2026-08-01T00:00:00Z' : null,
  };
}

async function issuesDir(shards: Record<string, RunCompany[]>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'sf-dedupe-'));
  for (const [date, rows] of Object.entries(shards)) {
    await writeFile(join(dir, `${date}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
  }
  return dir;
}

describe('assessedInOtherIssues', () => {
  it('reports the earliest other issue that researched a company', async () => {
    const dir = await issuesDir({
      '2026-08-11': [row('acme', true)],
      '2026-08-12': [row('acme', true)],
      '2026-08-13': [row('acme', false)],
    });
    expect(await assessedInOtherIssues('2026-08-13', dir)).toEqual(new Map([['acme', '2026-08-11']]));
  });

  it('ignores the issue being built, so a day never dedupes against itself', async () => {
    const dir = await issuesDir({ '2026-08-11': [row('acme', true)] });
    expect(await assessedInOtherIssues('2026-08-11', dir)).toEqual(new Map());
  });

  // A company that only ever *appeared* cost nothing and taught the reader
  // nothing. Suppressing it would strand it for good when a rate limit
  // abandoned the issue it appeared in — one company sat unresearched in eight
  // consecutive issues that way.
  it('does not count an appearance that was never researched', async () => {
    const dir = await issuesDir({ '2026-08-11': [row('cloudnc', false)] });
    expect(await assessedInOtherIssues('2026-08-12', dir)).toEqual(new Map());
  });

  it('returns nothing when there are no issues yet', async () => {
    expect(await assessedInOtherIssues('2026-08-11', join(tmpdir(), 'sf-does-not-exist'))).toEqual(new Map());
  });
});

describe('gradedInIssue', () => {
  it('reads only the grades given in that issue', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'sf-labels-'));
    const path = join(dir, 'labels.jsonl');
    await writeFile(
      path,
      [
        JSON.stringify({ companyId: 'acme', grade: 2, runId: '2026-08-11' }),
        JSON.stringify({ companyId: 'zeta', grade: 0, runId: '2026-08-12' }),
      ].join('\n') + '\n',
      'utf8',
    );
    expect(await gradedInIssue('2026-08-11', path)).toEqual(new Set(['acme']));
  });

  it('is empty when no grades exist', async () => {
    expect(await gradedInIssue('2026-08-11', join(tmpdir(), 'sf-no-labels.jsonl'))).toEqual(new Set());
  });
});

describe('dropAlreadySeen', () => {
  const seen = new Map([['acme', '2026-08-11']]);

  it('drops a company an earlier issue already researched', () => {
    const { kept, dropped } = dropAlreadySeen([row('acme', false), row('zeta', false)], seen);
    expect(kept.map((c) => c.id)).toEqual(['zeta']);
    expect(dropped).toEqual([{ id: 'acme', seenIn: '2026-08-11' }]);
  });

  it('keeps a row this issue has already paid to research', () => {
    const { kept } = dropAlreadySeen([row('acme', true)], seen, (c) => !!c.assessment);
    expect(kept.map((c) => c.id)).toEqual(['acme']);
  });

  // Grades are the only ground truth the app has; removing a graded row would
  // orphan the line in data/labels.jsonl that points at it.
  it('keeps a row the reader has already graded here', () => {
    const graded = new Set(['acme']);
    const { kept } = dropAlreadySeen([row('acme', false)], seen, (c) => graded.has(c.id));
    expect(kept.map((c) => c.id)).toEqual(['acme']);
  });

  it('passes everything through when nothing has been seen', () => {
    const { kept, dropped } = dropAlreadySeen([row('acme', false)], new Map());
    expect(kept).toHaveLength(1);
    expect(dropped).toEqual([]);
  });
});

describe('withinWindow', () => {
  const item = (publishedAt: string): NewsItem => ({
    id: publishedAt,
    title: 'Acme raises $10M',
    url: 'https://news.test/' + publishedAt,
    publishedAt,
    source: 'test',
    summary: '',
  });

  // A feed is a window on *now*: 409 of the 1,533 news-sourced rows on disk
  // when this was written were published after the day their issue covers.
  it('leaves a headline published after the covered day to a later issue', () => {
    const items = [item('2026-08-13T09:00:00Z'), item('2026-08-11T09:00:00Z')];
    expect(withinWindow(items, '2026-08-11').map((i) => i.id)).toEqual(['2026-08-11T09:00:00Z']);
  });

  it('keeps the covered day itself, whatever the hour', () => {
    expect(withinWindow([item('2026-08-11T23:59:00Z')], '2026-08-11')).toHaveLength(1);
  });

  it('keeps everything when no day is given', () => {
    expect(withinWindow([item('2030-01-01T00:00:00Z')], undefined)).toHaveLength(1);
  });
});
