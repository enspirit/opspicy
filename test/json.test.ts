// JSON, highlighted: the tokens say the whole text, and each kind of token is its own.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jsonHtml } from '../src/explorer/json.ts';

test('the highlighted JSON says the whole text, and escapes it', () => {
  const text = '{"name":"x <b>","shared":false,"n":-1.5e3,"filter":{"keywords":null}}';
  const plain = jsonHtml(text).replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  assert.equal(plain, text);
  assert.doesNotMatch(jsonHtml(text), /<b>/);
});

test('keys, strings, numbers, literals and punctuation are their own classes', () => {
  const html = jsonHtml('{"a":"b","c":12,"d":true,"e":null}');
  assert.match(html, /<span class="j-key">&quot;a&quot;<\/span>/);
  assert.match(html, /<span class="j-str">&quot;b&quot;<\/span>/);
  assert.match(html, /<span class="j-num">12<\/span>/);
  assert.match(html, /<span class="j-lit">true<\/span>/);
  assert.match(html, /<span class="j-lit">null<\/span>/);
  assert.match(html, /<span class="j-p">\{<\/span>/);
});
