// A name in a formaldef leads to the citizen it names, as Elo's parser reads it: never a bound
// variable, a member, a key, a text, nor the citizen whose formaldef it is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eloHtml, refsOf } from '../src/explorer/elo.ts';
import type { About } from '../src/explorer/elo.ts';
import { NOTHING_SAID } from '../src/suite.ts';
import type { Model } from '../src/suite.ts';

const module = 'shared';
const definition = (kind: 'predicate' | 'function', name: string, parameters: string[] = []) => ({ kind, name, parameters, description: name, formaldef: 'true', module });
const model: Model = {
  ...NOTHING_SAID,
  state: [...['boards', 'me', 'name'].map((name) => ({ name, description: name, module, formaldef: `GET /${name}`, web: { path: `/${name}` }, ...(name === 'boards' ? { db: { table: 'boards', key: ['id'], attributes: ['name'] } } : {}) })), { name: 'cards', description: 'cards', module, item: { name: 'card', key: ['id'] }, web: { path: '/cards' }, db: { table: 'cards', key: ['id'], attributes: [] } }, { name: 'users', description: 'users', module, item: { name: 'user', key: ['email'] }, db: { table: 'users', key: ['email'], attributes: [] } }],
  definitions: [definition('predicate', 'seesBoard', ['id']), definition('predicate', 'administrator'), definition('function', 'board', ['id']), definition('function', 'b')],
  types: ['Board', 'BoardFilter', 'Tree'].map((name) => ({ name, description: name, formaldef: '{}', module })),
  actors: [{ name: 'admin', description: 'admin', is: 'Administrator', with: null }],
};
const refs = refsOf(model);

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const unescape = (html: string): string => html.replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity] ?? entity);

/** The text as it is shown, each link written `[name](anchor)`, every other tag left out. */
const shown = (text: string, about?: About): string =>
  unescape(eloHtml(text, refs, about).replace(/<a class="ref" href="#([^"]*)">([^<]*)<\/a>/g, '[$2]($1)').replace(/<[^>]*>/g, ''));

test('the anchors of the suite are those of the explorer, by name', () => {
  assert.deepEqual([...refs.names], [['boards', 'state-boards'], ['me', 'state-me'], ['name', 'state-name'], ['cards', 'state-cards'], ['users', 'state-users'], ['card', 'state-cards'], ['seesBoard', 'predicate-seesBoard'], ['administrator', 'predicate-administrator'], ['board', 'function-board'], ['b', 'function-b']]);
  assert.deepEqual([...refs.types.values()], ['type-Board', 'type-BoardFilter', 'type-Tree']);
  // What the database shows is a state, and leads to it after `db.`: a state the database alone shows has no item to read without it.
  assert.deepEqual([...refs.relations], [['boards', 'state-boards'], ['cards', 'state-cards'], ['users', 'state-users'], ['card', 'state-cards'], ['user', 'state-users']]);
  assert.deepEqual([...refs.actors], [['admin', 'actor-admin']]);
});

test('a predicate, a function, a state or the item of one named free, after old. or seenBy.<actor>., and what the database shows after db., lead to it', () => {
  const cases: [string, string][] = [
    ['seesBoard(input.id)', '[seesBoard](predicate-seesBoard)(input.id)'],
    ['administrator', '[administrator](predicate-administrator)'],
    ['board(output.id).name', '[board](function-board)(output.id).name'],
    ["count(boards) == 2 && me.role == 'admin'", "count([boards](state-boards)) == 2 && [me](state-me).role == 'admin'"],
    ['old.board(input.id)', 'old.[board](function-board)(input.id)'],
    ['count(old.boards)', 'count(old.[boards](state-boards))'],
    ['seenBy.admin.boards', 'seenBy.[admin](actor-admin).[boards](state-boards)'],
    ['!seenBy.admin.seesBoard(output.id)', '!seenBy.[admin](actor-admin).[seesBoard](predicate-seesBoard)(output.id)'],
    ['old.seenBy.admin.me', 'old.seenBy.[admin](actor-admin).[me](state-me)'],
    ['count(db.boards) == count(old.db.boards) + 1', 'count(db.[boards](state-boards)) == count(old.db.[boards](state-boards)) + 1'],
    // The item of a collection leads to its state, through whatever shows it.
    ['card(input.id).name == old.card(input.id).name', '[card](state-cards)(input.id).name == old.[card](state-cards)(input.id).name'],
    ["seenBy.admin.card(1) == null && db.card(1) != null && old.db.user('a') == null", "seenBy.[admin](actor-admin).[card](state-cards)(1) == null && db.[card](state-cards)(1) != null && old.db.[user](state-users)('a') == null"],
  ];
  for (const [text, expected] of cases) assert.equal(shown(text), expected, text);
});

test('a type leads to it wherever Elo reads a type, and a built-in type does not', () => {
  const cases: [string, string, About?][] = [
    ['Board = { id: Int, filter: BoardFilter }', 'Board = { id: Int, filter: [BoardFilter](type-BoardFilter) }', { self: 'type-Board' }],
    ['Boards = [Board] | Null', 'Boards = [[Board](type-Board)] | Null'],
    ['input |> Board', 'input |> [Board](type-Board)'],
    ["Named = String(s | !isBlank(s) && s != name)", "Named = String(s | !isBlank(s) && s != [name](state-name))"],
    ['Id = Int', 'Id = Int'],
    ['input.id |> Int', 'input.id |> Int'],
  ];
  for (const [text, expected, about] of cases) assert.equal(shown(text, about), expected, text);
});

test('what the expression binds, what the definition is given, members, keys, texts and comments never lead anywhere', () => {
  const cases: [string, string, About?][] = [
    ['any(boards, b ~> b.id == 1) && b', 'any([boards](state-boards), b ~> b.id == 1) && [b](function-b)'],
    ['map(boards, fn(me, name ~> me.id + name))', 'map([boards](state-boards), fn(me, name ~> me.id + name))'],
    ['let x = me, me = 2 in me + x', 'let x = [me](state-me), me = 2 in me + x'],
    ["any(boards, b ~> any(b.items, me ~> me.id == b.id)) && me.role == 'admin'", "any([boards](state-boards), b ~> any(b.items, me ~> me.id == b.id)) && [me](state-me).role == 'admin'"],
    ['find(boards, one ~> one.name == name)', 'find([boards](state-boards), one ~> one.name == name)', { given: ['name'] }],
    ['{ name: me.name, board: 1 }', '{ name: [me](state-me).name, board: 1 }'],
    ["'boards' == me # and boards", "'boards' == [me](state-me) # and boards"],
    ['let old = me in old.boards', 'let old = [me](state-me) in old.boards'],
    ['input.x && output.y && world.z && nothingChanged && count(_.before.boards) > 0', 'input.x && output.y && world.z && nothingChanged && count(_.before.boards) > 0'],
  ];
  for (const [text, expected, about] of cases) assert.equal(shown(text, about), expected, text);
});

test('the citizen whose formaldef it is does not lead to itself', () => {
  assert.equal(shown("me.role == 'admin' && administrator", { self: 'predicate-administrator' }), "[me](state-me).role == 'admin' && administrator");
  assert.equal(shown('Tree = { kids: [Tree], board: Board }', { self: 'type-Tree' }), 'Tree = { kids: [Tree], board: [Board](type-Board) }');
});

test('a function of Elo\'s own, called, is that function: never the state or the word a suite gave the same name, which is led to where it is not called', () => {
  const state = (name: string) => ({ name, description: name, module: 'boards', formaldef: `GET /${name}`, path: `/${name}` });
  const named = refsOf({ ...model, state: [...model.state, state('count'), state('filter')], definitions: [...model.definitions, definition('function', 'first', ['these'])] });
  const led = (text: string): string => unescape(eloHtml(text, named).replace(/<a class="ref" href="#([^"]*)">([^<]*)<\/a>/g, '[$2]($1)').replace(/<[^>]*>/g, ''));
  const cases: [string, string][] = [
    ['count(boards)', 'count([boards](state-boards))'],
    ['count', '[count](state-count)'],
    ['count(boards) + count', 'count([boards](state-boards)) + [count](state-count)'],
    ['boards |> count', '[boards](state-boards) |> count'],
    ['first(boards)', 'first([boards](state-boards))'],
    ['boards |> first', '[boards](state-boards) |> first'],
    ['filter(boards, b ~> b.id == count)', 'filter([boards](state-boards), b ~> b.id == [count](state-count))'],
    ['filter.n + count(filter)', '[filter](state-filter).n + count([filter](state-filter))'],
    ['old.count', 'old.[count](state-count)'],
    ['old.first(boards)', 'old.[first](function-first)([boards](state-boards))'],
    ['seenBy.admin.first(old.count)', 'seenBy.[admin](actor-admin).[first](function-first)(old.[count](state-count))'],
    ['map(boards, count ~> count.id)', 'map([boards](state-boards), count ~> count.id)'],
    ['seesBoard(count) && board(1)', '[seesBoard](predicate-seesBoard)([count](state-count)) && [board](function-board)(1)'],
  ];
  for (const [text, expected] of cases) assert.equal(led(text), expected, text);
});

test('a formaldef Elo cannot read is shown as it is, with no link', () => {
  for (const text of ['count(boards', 'boards ? me', 'Board = { id: Int,', '']) assert.equal(shown(text), text);
});

test('with links, the markup still says the whole text, every character once', () => {
  const texts = ['seenBy.admin.seesBoard(output.id) && board(1).name == \'<b>&</b>\'', '# boards\nBoard = { id: Int, filter: BoardFilter }', "count(db.boards)\n  == count(old.db.boards) # 'x'", 'any(boards, b ~> b.id == me.id)'];
  for (const text of texts) assert.equal(unescape(eloHtml(text, refs).replace(/<[^>]*>/g, '')), text);
});

test('a link is written inside the span of its token, its href escaped', () => {
  assert.equal(eloHtml('seenBy.admin.boards', refs), 'seenBy<span class="e-member">.<a class="ref" href="#actor-admin">admin</a>.<a class="ref" href="#state-boards">boards</a></span>');
  assert.equal(eloHtml('seesBoard(1)', refs), '<a class="ref" href="#predicate-seesBoard">seesBoard</a>(<span class="e-number">1</span>)');
});
