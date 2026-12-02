// No two cases of a suite, and no two clauses, at the same address: a table, and the suite on disk.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressOf, sharedAddresses } from '../src/addresses.ts';
import { slug } from '../src/explorer/wiki.ts';
import { readSuite } from '../src/files.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import { SAID } from './said.ts';
import { boardsSuite } from './system.ts';

const { model } = modelOf({ ...SAID, words: [{ module: 'shared', conditions: [{ description: 'the requester is signed in', formaldef: 'true', violated: 'as visitor -> 401 auth.signedOut' }] }] });
const example = (more: Record<string, unknown> = {}) => ({ when: 'made', given: 'test/base, as member', then: 201, ...more });
const written = (name: string, more: Record<string, unknown> = {}) => operationOf(`boards/operations/${name}.yml`, { name, description: 'x', agent: 'Member', entry: 'POST /x', ReqPre: ['(x) the requester is signed in'], examples: [example()], ...more }, model).operation;

test('an address is a name with what an anchor cannot hold folded: as the explorer makes it', () => {
  const names = ['CreateBoard/ReqPre/2', 'boards/conditions/1', 'a b', 'A_b-c', 'été/1', 'x.y:z', ''];
  assert.deepEqual(names.map(addressOf), ['CreateBoard-ReqPre-2', 'boards-conditions-1', 'a-b', 'A_b-c', '-t--1', 'x-y-z', '']);
  assert.deepEqual(names.map(addressOf), names.map(slug));
});

test('each case and each clause of a suite has an address of its own, named after where it stands', () => {
  assert.deepEqual(sharedAddresses([written('CreateBoard'), written('RenameBoard', { examples: [example({ and: [{ description: 'it is kept', formaldef: 'true' }] })] })], model), []);
});

test('two cases, or two clauses, that a name puts at the same address are told, across operations', () => {
  const cases: [ReturnType<typeof written>[], RegExp][] = [
    [[written('CreateBoard', { examples: [example({ name: 'first' })] }), written('RenameBoard', { examples: [example({ name: 'first' })] })], /^the cases "first" \(boards\/operations\/CreateBoard\.yml\) and "first" \(boards\/operations\/RenameBoard\.yml\) are at the same address: name one otherwise$/],
    [[written('CreateBoard', { examples: [example({ name: 'made/once' }), example({ when: 'again', name: 'made once' })] })], /^the cases "made\/once" \(.*\) and "made once" \(.*\) are at the same address/],
    [[written('CreateBoard', { examples: [example({ name: 'CreateBoard/examples/2' }), example({ when: 'again' })] })], /^the cases "CreateBoard\/examples\/2" \(.*\) and "CreateBoard\/examples\/2" \(.*\) are at the same address/],
    [[written('CreateBoard', { examples: [example({ name: 'CreateBoard/ReqPre/1/violated', given: 'test/base, as member' })] })], /^the cases "CreateBoard\/ReqPre\/1\/violated" \(.*\) and "CreateBoard\/ReqPre\/1\/violated"/],
    [[written('CreateBoard', { ReqPost: [{ name: 'kept', description: 'it is kept' }] }), written('RenameBoard', { ReqPost: [{ name: 'kept', description: 'it is still kept' }] })], /^the clauses "kept" \(.*\) and "kept" \(.*\) are at the same address/],
    [[written('CreateBoard', { ReqPost: [{ name: 'CreateBoard.examples.1.and.1', description: 'it is kept' }], examples: [example({ and: ['it is answered'] })] })], /^the clauses "CreateBoard\.examples\.1\.and\.1" \(.*\) and "CreateBoard\/examples\/1\/and\/1" \(.*\) are at the same address/],
  ];
  for (const [operations, told] of cases) assert.match(sharedAddresses(operations, model).join('\n'), told);
});

test('a suite on disk whose names share an address is not read', () => {
  const named = 'examples:\n  - when: a member renames a board\n    name: CreateBoard/examples/1\n';
  const suite = boardsSuite({ 'specification/boards/operations/RenameBoard.yml': 'name: RenameBoard\ndescription: A member gives a board another name.\nagent: Member\nentry: PUT /api/boards/:id\ninput: BoardRenamed\n' + named + '    given: test/base, as member\n    input: { id: 1, name: Bills }\n    then: 200\n' });
  assert.deepEqual(readSuite(suite).problems, ['the cases "CreateBoard/examples/1" (boards/operations/CreateBoard.yml:20) and "CreateBoard/examples/1" (boards/operations/RenameBoard.yml:7) are at the same address: name one otherwise']);
  assert.deepEqual(readSuite(boardsSuite()).problems, []);
});
