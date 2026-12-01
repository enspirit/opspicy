// What was made of a suite on disk is kept for as long as the disk says the same: what is asked
// of the disk, what is made again and when. On directories made for the test.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { kept, stampOf, suiteAt } from '../src/explorer/afresh.ts';
import { documentKept, optionsOf } from '../src/explorer/site.ts';
import { boardsSuite } from './system.ts';

test('what is kept is made once for as long as the stamp is the same, and again each time it is another', () => {
  const stamps = ['a', 'a', 'b', 'b', 'a', 'a', 'c'];
  let [asked, made] = [0, 0];
  const read = kept(() => stamps[asked++]!, () => `made ${++made}`);
  assert.deepEqual(stamps.map(() => read()), ['made 1', 'made 1', 'made 2', 'made 2', 'made 3', 'made 3', 'made 4']);
});

test('what could not be made is not kept: it is tried again, and what was made before it is not given in its place', () => {
  let asked = 0;
  const read = kept(() => 'same', () => {
    if (++asked < 3) throw new Error(`cannot be made (${asked})`);
    return `made at ${asked}`;
  });
  assert.throws(read, /cannot be made \(1\)/);
  assert.throws(read, /cannot be made \(2\)/);
  assert.deepEqual([read(), read(), asked], ['made at 3', 'made at 3', 3]);
  const stamps = ['a', 'b', 'b'];
  const other = kept(() => stamps.shift()!, () => {
    if (stamps.length === 1) throw new Error('b cannot be made');
    return `made with ${stamps.length} left`;
  });
  assert.deepEqual([other(), (() => assert.throws(other, /b cannot be made/))(), other()], ['made with 2 left', undefined, 'made with 0 left']);
});

test('the stamp of a directory is the same until a file under it is edited, added or removed, however deep; what is not there has a stamp too', () => {
  const root = mkdtempSync(join(tmpdir(), 'opspicy-stamp-'));
  mkdirSync(join(root, 'boards/operations'), { recursive: true });
  writeFileSync(join(root, 'system.yml'), 'one');
  writeFileSync(join(root, 'boards/operations/CreateBoard.yml'), 'name: CreateBoard');
  const report = join(root, '..', `report-${process.pid}.json`);
  const now = (): string => stampOf(root, report, undefined);
  const changed = (what: string, change: () => void): void => {
    const before = now();
    assert.equal(now(), before, `the same before ${what}`);
    change();
    assert.notEqual(now(), before, what);
  };
  changed('a file is longer', () => writeFileSync(join(root, 'boards/operations/CreateBoard.yml'), 'name: CreateBoards'));
  changed('a file of the same size is written later', () => utimesSync(join(root, 'system.yml'), new Date(2030, 0, 1), new Date(2030, 0, 1)));
  changed('a file is added', () => writeFileSync(join(root, 'boards/types.elo'), ''));
  changed('a directory is added, empty', () => mkdirSync(join(root, 'members')));
  changed('a file is removed', () => rmSync(join(root, 'boards/types.elo')));
  changed('a file that was not there is', () => writeFileSync(report, '{}'));
  changed('and is no longer', () => rmSync(report));
  assert.equal(stampOf(undefined), '');
});

test('a suite is read once for as long as its specification is what it was, and again once a file of it changed: what is beside it does not count', () => {
  const root = boardsSuite();
  const first = suiteAt(root);
  writeFileSync(join(root, 'review.md'), '# Specification review\n');
  assert.equal(suiteAt(root), first);
  assert.equal(suiteAt(`${root}/.`), first);
  const file = join(root, 'specification/boards/operations/CreateBoard.yml');
  writeFileSync(file, readFileSync(file, 'utf8').replace('A member makes a board.', 'A member makes a board, and names it.'));
  const second = suiteAt(root);
  assert.notEqual(second, first);
  assert.deepEqual([first, second].map((suite) => suite.operations.find((one) => one.name === 'CreateBoard')!.description), ['A member makes a board.', 'A member makes a board, and names it.']);
  assert.equal(suiteAt(root), second);
  assert.notEqual(suiteAt(boardsSuite()), second);
});

test('the document a server gives is written once, and again when the suite, its configuration or the report of its run changed', () => {
  const root = boardsSuite();
  const report = join(root, 'last.json');
  const written = documentKept(optionsOf([root, `--report=${report}`]));
  const generated = (html: string): string => /"generated":"([^"]+)"/.exec(html)![1]!;
  const first = written();
  assert.equal(written(), first);
  const again = (what: string, change: () => void, shows: RegExp): string => {
    const before = written();
    change();
    const after = written();
    assert.notEqual(after, before, what);
    assert.match(after, shows, what);
    assert.equal(written(), after, what);
    return after;
  };
  const file = join(root, 'specification/system.yml');
  again('a module says something else', () => writeFileSync(file, readFileSync(file, 'utf8').replace('The boards.', 'The boards, each a named view.')), /The boards, each a named view\./);
  again('there is a report', () => writeFileSync(report, JSON.stringify({ format: 'opspicy-report/1', when: '2026-11-27T07:30:00.000Z', narrowed: [], fast: true, stopped: false, operations: [] })), /"run":\{"when":"2026-11-27T07:30:00.000Z"/);
  const last = again('the configuration is touched', () => utimesSync(join(root, 'config.ts'), new Date(2030, 0, 1), new Date(2030, 0, 1)), /The boards, each a named view\./);
  assert.ok(generated(last) >= generated(first));
});
