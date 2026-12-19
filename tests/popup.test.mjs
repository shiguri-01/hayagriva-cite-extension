import test from 'node:test';
import assert from 'node:assert/strict';

const ids = ['typeSelect', 'includeAccessDate', 'notice', 'yamlOutput', 'copyBtn', 'copyBtnLabel'];
const flush = () => new Promise(resolve => setImmediate(resolve));
let sequence = 0;

// Exercise the popup's event handlers without requiring Chrome or DOM dependencies.
async function setup({ query = async () => [{ id: 1, url: 'https://example.com/', title: 'Page' }], extract = async () => [{ result: { url: 'https://example.com/', title: 'Page', type: 'web' } }], write = async () => {}, fallback = () => false } = {}) {
  const handlers = {};
  const elements = Object.fromEntries(ids.map(id => {
    const events = {};
    const classes = new Set();
    return [id, {
      value: '', checked: true, disabled: true, textContent: '', style: {}, scrollHeight: 214,
      selectionStart: 0, selectionEnd: 0, selectionDirection: 'none', scrollTop: 0, scrollLeft: 0,
      classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name) },
      setAttribute() {},
      addEventListener: (name, callback) => { events[name] = callback; },
      fire: name => events[name](),
      focus() { document.activeElement = this; },
      select() { this.selectionStart = 0; this.selectionEnd = this.value.length; },
      setSelectionRange(start, end, direction) { Object.assign(this, {selectionStart: start, selectionEnd: end, selectionDirection: direction}); },
      setRangeText(text, start, end) { this.value = this.value.slice(0, start) + text + this.value.slice(end); },
    }];
  }));
  globalThis.document = {
    getElementById: id => elements[id],
    addEventListener: (name, callback) => { handlers[name] = callback; },
    execCommand: fallback,
    activeElement: elements.copyBtn,
  };
  globalThis.chrome = { tabs: { query }, scripting: { executeScript: extract } };
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {clipboard: {writeText: write}}});
  await import(`../popup.js?test=${++sequence}`);
  await flush();
  return { ...elements, handlers };
}

test('loading and empty editor cannot copy; shortcut ignores IME composition', async () => {
  let complete;
  let copies = 0;
  const ui = await setup({query: () => new Promise(resolve => {complete = resolve;}), write: async () => {copies++;}});
  assert.equal(ui.copyBtn.disabled, true);
  await ui.copyBtn.fire('click');
  assert.equal(copies, 0);
  complete([{id: 1, url: 'https://example.com/'}]);
  await flush();
  assert.equal(ui.copyBtn.disabled, false);
  ui.handlers.keydown({key: 'Enter', ctrlKey: true, isComposing: true, preventDefault() {throw Error('IME intercepted');}});
  assert.equal(copies, 0);
  ui.yamlOutput.value = '   ';
  ui.yamlOutput.fire('input');
  assert.equal(ui.copyBtn.disabled, true);
  await ui.copyBtn.fire('click');
  assert.equal(copies, 0);
});

test('manually edited YAML is copied and never regenerated on type change', async () => {
  const copies = [];
  const ui = await setup({write: async value => copies.push(value)});
  ui.yamlOutput.value = ui.yamlOutput.value.replace(/^.*:/m, 'my-key:').replace('title: Page', 'title: Edited');
  ui.yamlOutput.fire('input');
  ui.typeSelect.value = 'article';
  ui.typeSelect.fire('change');
  assert.match(ui.yamlOutput.value, /^my-key:\n  type: article\n  title: Edited/m);
  await ui.copyBtn.fire('click');
  assert.deepEqual(copies, [ui.yamlOutput.value]);
  assert.equal(ui.copyBtnLabel.textContent, 'コピーしました');
  ui.yamlOutput.fire('input');
  assert.equal(ui.copyBtnLabel.textContent, 'コピー');
});

test('failed fallback reports failure, not success, and restores selection', async () => {
  const ui = await setup({write: async () => {throw Error('denied');}, fallback: () => false});
  ui.yamlOutput.setSelectionRange(2, 5, 'forward');
  ui.yamlOutput.focus();
  await ui.copyBtn.fire('click');
  assert.match(ui.notice.textContent, /コピーできませんでした/);
  assert.equal(ui.copyBtn.classList.contains('copied'), false);
  assert.equal(ui.yamlOutput.selectionStart, 2);
  assert.equal(ui.yamlOutput.selectionEnd, 5);
  assert.equal(document.activeElement, ui.yamlOutput);
});

test('successful legacy fallback reports success and restores focus', async () => {
  const ui = await setup({write: async () => {throw Error('denied');}, fallback: () => true});
  await ui.copyBtn.fire('click');
  assert.equal(ui.copyBtnLabel.textContent, 'コピーしました');
  assert.equal(document.activeElement, ui.copyBtn);
  ui.yamlOutput.fire('input');
});

test('missing active tab leaves copy unavailable; absent metadata uses fallback', async () => {
  let ui = await setup({query: async () => []});
  assert.equal(ui.copyBtn.disabled, true);
  assert.match(ui.notice.textContent, /見つかりません/);
  ui = await setup({extract: async () => []});
  assert.equal(ui.copyBtn.disabled, false);
  assert.match(ui.notice.textContent, /基本情報/);
  assert.match(ui.yamlOutput.value, /title: Page/);
});

test('access-date toggle keeps manual edits and tracks unsupported URL changes', async () => {
  const ui = await setup();
  ui.yamlOutput.value = ui.yamlOutput.value.replace('title: Page', 'title: Revised').replace('https://example.com/', 'https://other.example/');
  ui.yamlOutput.fire('input');
  ui.includeAccessDate.checked = false;
  ui.includeAccessDate.fire('change');
  assert.match(ui.yamlOutput.value, /title: Revised\n  url: https:\/\/other.example\//);
  ui.yamlOutput.value = ui.yamlOutput.value.replace('  url: https://other.example/', '  url: {value: https://other.example/}');
  ui.yamlOutput.fire('input');
  assert.equal(ui.includeAccessDate.disabled, true);
  assert.equal(ui.copyBtn.disabled, false);
});

test('repeated copy during a pending write does not duplicate it or copy new edits on fallback', async () => {
  let rejectWrite;
  let writes = 0;
  let fallbacks = 0;
  const ui = await setup({write: () => { writes++; return new Promise((_, reject) => { rejectWrite = reject; }); }, fallback: () => { fallbacks++; return true; }});
  const pending = ui.copyBtn.fire('click');
  await ui.copyBtn.fire('click');
  assert.equal(writes, 1);
  ui.yamlOutput.value += '  author: Another\n';
  ui.yamlOutput.fire('input');
  rejectWrite(Error('denied'));
  await pending;
  assert.equal(fallbacks, 0);
  assert.equal(ui.copyBtn.classList.contains('copied'), false);
});
