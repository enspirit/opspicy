// Elo, highlighted: the tokens say the whole text, and each word is of the kind the language gives it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eloHtml, tokensOf } from '../src/explorer/elo.ts';
import type { Kind } from '../src/explorer/elo.ts';

const kinds = (text: string): [Kind, string][] => tokensOf(text).filter((token) => token.kind !== 'text').map((token) => [token.kind, token.text]);

test('the tokens say the whole text, every character once', () => {
  for (const text of ["let x = 42 in if x > 0 then 'positive' else 'negative'", "trim(input.name) != ''", '# a comment\nP1D', 'D2024-01-15T10:30:00Z |> map(xs, x ~> x.id)', "'a\\n<b>&' < x && \"y\"", '']) {
    assert.equal(tokensOf(text).map((token) => token.text).join(''), text);
  }
});

test('keywords, literals, built-ins, types and functions are told apart from names', () => {
  assert.deepEqual(kinds('let a = true in if null then NOW else Int'), [
    ['keyword', 'let'],
    ['op', '='],
    ['literal', 'true'],
    ['keyword', 'in'],
    ['keyword', 'if'],
    ['literal', 'null'],
    ['keyword', 'then'],
    ['builtin', 'NOW'],
    ['keyword', 'else'],
    ['type', 'Int'],
  ]);
  assert.deepEqual(kinds('count(boards) == 2'), [['fn', 'count'], ['op', '=='], ['number', '2']]);
  assert.deepEqual(kinds('true and not null'), [['literal', 'true'], ['keyword', 'and'], ['keyword', 'not'], ['literal', 'null']]);
});

test('strings, numbers (dates and durations among them), comments, operators and data paths are their own kinds', () => {
  assert.deepEqual(kinds("'it''s'"), [['string', "'it'"], ['string', "'s'"]]);
  assert.deepEqual(kinds('1.5 .25 7'), [['number', '1.5'], ['number', '.25'], ['number', '7']]);
  assert.deepEqual(kinds('D2024-01-15 P1D PT2H'), [['number', 'D2024-01-15'], ['number', 'P1D'], ['number', 'PT2H']]);
  assert.deepEqual(kinds('x ~> x.id |> f # note'), [['op', '~>'], ['member', '.id'], ['op', '|>'], ['comment', '# note']]);
  assert.deepEqual(kinds('a..b'), [['op', '..']]);
  assert.deepEqual(kinds("'a\\nb' 'c'"), [['string', "'a\\nb'"], ['string', "'c'"]]);
});

test('the html escapes what is written, and only the tokens of a kind are wrapped', () => {
  const html = eloHtml("trim(name) != '<b>'");
  assert.equal(html, '<span class="e-fn">trim</span>(name) <span class="e-op">!=</span> <span class="e-string">&#39;&lt;b&gt;&#39;</span>');
});
