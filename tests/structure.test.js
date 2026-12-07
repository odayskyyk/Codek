'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {parseProjectStructure, mergeProjectStructure} = require('../js/structure.js');

test('parses a Unicode tree and omits its project root', () => {
  const tree = `progetto/
├── index.html
├── styles.css
├── assets/
│   └── logo.svg
└── js/
    ├── app.js
    ├── state.js
    └── ui.js`;
  assert.deepEqual([...parseProjectStructure(tree)], [
    ['index.html', 'text'], ['styles.css', 'text'], ['assets', 'dir'], ['assets/logo.svg', 'text'],
    ['js', 'dir'], ['js/app.js', 'text'], ['js/state.js', 'text'], ['js/ui.js', 'text']
  ]);
});

test('parses path lists, bullet lists, and directories inferred from children', () => {
  assert.deepEqual([...parseProjectStructure('- pages/home.html\n- images/')], [
    ['pages', 'dir'], ['pages/home.html', 'text'], ['images', 'dir']
  ]);
});

test('rejects unsafe paths, conflicting file and directory names, and skipped tree levels', () => {
  assert.throws(() => parseProjectStructure('../secret.txt'), /Percorso non valido/);
  assert.throws(() => parseProjectStructure('asset\nasset/logo.svg'), /file è usato anche come cartella/);
  assert.throws(() => parseProjectStructure('root/\n│       └── deep.txt'), /livello di rientro mancante/);
});

test('merges new entries without replacing existing or unlisted files', () => {
  const existing = new Map([
    ['index.html', {kind:'text', text:'original index'}],
    ['keep.txt', {kind:'text', text:'keep this'}],
    ['assets', {kind:'dir'}],
    ['assets/logo.svg', {kind:'text', text:'original logo'}]
  ]);
  const listed = parseProjectStructure(`project/\n├── index.html\n├── assets/\n│   └── logo.svg\n└── js/\n    └── app.js`);
  const merged = mergeProjectStructure(existing, listed);
  assert.equal(merged.entries.get('index.html').text, 'original index');
  assert.equal(merged.entries.get('assets/logo.svg').text, 'original logo');
  assert.equal(merged.entries.get('keep.txt').text, 'keep this');
  assert.equal(merged.entries.get('js/app.js').kind, 'text');
  assert.equal(merged.duplicates, 2);
  assert.equal(merged.conflicts, 0);
  assert(!merged.entries.has('project'));
  assert(!existing.has('js'));
});

test('skips path conflicts without leaving partial folders', () => {
  const existing = new Map([['new/blocked', {kind:'text', text:'keep'}]]);
  const merged = mergeProjectStructure(existing, new Map([['new/blocked/child.js', 'text']]));
  assert.equal(merged.conflicts, 1);
  assert.equal(merged.entries.size, existing.size);
  assert.equal(merged.entries.get('new/blocked').text, 'keep');
  assert(!merged.entries.has('new/blocked/child.js'));
});
