'use strict';

// Tokenize JavaScript with the editor lexer so comments and strings containing
// import-like text remain intact. Native import maps preserve cyclic graphs.
async function prepareModules(doc, entry, entries) {
  const scripts = [...doc.querySelectorAll('script[type="module"]')];
  if (!scripts.length) return;
  const pending = new Set();
  const imports = Object.create(null);
  const keyFor = path => 'forge-local/' + path.split('/').map(encodeURIComponent).join('/');

  function rewrite(source, from) {
    const lexer = CodeMirror.getMode({indentUnit:2}, 'javascript');
    const state = CodeMirror.startState(lexer);
    let previous = '', before = '';
    return source.split('\n').map(line => {
      const stream = new CodeMirror.StringStream(line);
      let built = '';
      while (!stream.eol()) {
        stream.start = stream.pos;
        const style = lexer.token(stream, state);
        if (stream.pos <= stream.start) stream.next();
        let token = stream.current();
        const specifier = previous === 'import' || previous === 'from' || (before === 'import' && previous === '(');
        if (specifier && style === 'string' && /^(['"])(?:\.{1,2}\/|\/)/.test(token)) {
          const path = resolveRef(from, token.slice(1, -1));
          if (entries.get(path)?.kind === 'text') {
            pending.add(path);
            token = JSON.stringify(keyFor(path));
          }
        }
        built += token;
        if (token.trim() && style !== 'comment') { before = previous; previous = token; }
      }
      return built;
    }).join('\n');
  }

  for (const node of scripts) {
    const src = node.getAttribute('src');
    if (src) {
      const path = resolveRef(entry, src);
      if (entries.get(path)?.kind !== 'text') { node.remove(); continue; }
      pending.add(path);
      node.removeAttribute('src');
      node.textContent = 'import ' + JSON.stringify(keyFor(path)) + ';';
    } else {
      node.textContent = rewrite(node.textContent, entry).replace(/<\/script/gi, '<\\/script');
    }
  }
  for (const path of pending) {
    const source = rewrite(entries.get(path).text, path) + '\n//# sourceURL=forge/' + path;
    imports[keyFor(path)] = await dataURL(new Blob([source], {type:'text/javascript'}));
  }
  const map = doc.createElement('script');
  map.type = 'importmap';
  map.textContent = JSON.stringify({imports}).replace(/</g,'\\u003c');
  doc.head.prepend(map);
}
