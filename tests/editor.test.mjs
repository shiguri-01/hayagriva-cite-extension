import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHayagrivaYaml } from '../lib/hayagriva.js';
import { changeType, changeAccessDate, editorState } from '../lib/editor.js';

const date = '2026-12-19';
const original = buildHayagrivaYaml({ key: 'original', type: 'web', title: 'Title', url: 'https://example.com/', parentTitle: 'Parent', parentType: 'web', accessDate: date });
const apply = (text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end);

test('changing options retains edited citation key, title, author, comments and parent', () => {
  const edited = original.replace('original:', 'my-custom-key:').replace('title: Title', 'title: Edited # note\n  author: Jane Doe').replace('type: web', 'type: web # note');
  const typed = apply(edited, changeType(edited, 'article'));
  assert.equal(typed, edited.replace('type: web # note', 'type: article # note'));
  const without = apply(typed, changeAccessDate(typed, false, date));
  assert.equal(without, typed.replace('url:\n    value: https://example.com/\n    date: ' + date, 'url: https://example.com/'));
  assert.equal(apply(without, changeAccessDate(without, true, date)), typed);
});

test('an edited URL survives toggling the date', () => {
  const edited = original.replace('https://example.com/', '"https://example.org/issue?q=1" # source');
  const without = apply(edited, changeAccessDate(edited, false, date));
  assert.match(without, /url: "https:\/\/example.org\/issue\?q=1" # source/);
  assert.equal(apply(without, changeAccessDate(without, true, date)), edited);
});

test('controls follow manual changes and do not rewrite unsupported layouts', () => {
  assert.deepEqual(editorState(original), {type: 'web', accessDate: true});
  assert.deepEqual(editorState(original.replace('type: web', 'type: article')), {type: 'article', accessDate: true});
  const complex = original.replace('    date: ' + date, '    date: ' + date + '\n    custom: more');
  assert.equal(changeAccessDate(complex, false, date), null);
  assert.equal(editorState(complex).accessDate, undefined);
  assert.equal(changeType(original + 'another:\n  type: web\n', 'article'), null);
  assert.equal(changeType(original.replace('  title:', '  type: web\n  title:'), 'article'), null);
  assert.equal(editorState(original.replace('type: web', 'type: book')).type, undefined);
});

test('fallback URLs work, and missing URL does not add data', () => {
  const fallback = original.replace('https://example.com/', 'chrome://settings/');
  assert.equal(editorState(fallback).accessDate, true);
  assert.match(apply(fallback, changeAccessDate(fallback, false, date)), /url: chrome:\/\/settings\//);
  assert.equal(changeAccessDate('key:\n  type: web\n', true, date), null);
});
