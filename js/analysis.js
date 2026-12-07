'use strict';

// A pure worker task can also be tested without a DOM.
function analyzeTask({
  kind,
  files,
  query
}) {
  const results = [];
  if (kind === 'search') {
    const needle = query.toLocaleLowerCase();
    for (const [path, text] of files) {
      const lines = text.split(/\r\n?|\n/);
      for (let i = 0; i < lines.length; i++) {
        const ch = lines[i].toLocaleLowerCase().indexOf(needle);
        if (ch < 0) continue;
        results.push({
          type: path + ':' + (i + 1),
          message: lines[i].trim().slice(0, 200),
          loc: {
            path,
            line: i + 1,
            ch
          }
        });
        if (results.length === 500) return results;
      }
    }
  } else {
    for (const [path, text] of files) {
      try {
        if (/\.json$/i.test(path)) JSON.parse(text);else if (!/^\s*(?:import\s*(?:[\w{*"'\n]|\()|export\s)/m.test(text)) new Function(text);
      } catch (error) {
        const match = /line (\d+) column (\d+)/i.exec(error.message);
        results.push({
          type: 'error',
          message: path + ' · ' + error.message,
          loc: {
            path,
            line: match ? Number(match[1]) : 1,
            ch: match ? Number(match[2]) - 1 : 0
          }
        });
      }
    }
  }
  return results;
}
const runningWorkers = new Map();
function analyzeInBackground(task) {
  const previous = runningWorkers.get(task.kind);
  if (previous) {
    previous.worker.terminate();
    URL.revokeObjectURL(previous.url);
    previous.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const source = 'self.onmessage=e=>{try{postMessage({value:(' + analyzeTask.toString() + ')(e.data)})}catch(err){postMessage({error:err.message})}}';
    const url = URL.createObjectURL(new Blob([source], {
      type: 'text/javascript'
    }));
    let worker;
    try {
      worker = new Worker(url);
    } catch (error) {
      URL.revokeObjectURL(url);
      reject(error);
      return;
    }
    runningWorkers.set(task.kind, {
      worker,
      url,
      resolve
    });
    const finish = () => {
      worker.terminate();
      URL.revokeObjectURL(url);
      runningWorkers.delete(task.kind);
    };
    worker.onmessage = e => {
      finish();
      if (e.data.error) reject(Error(e.data.error));else resolve(e.data.value);
    };
    worker.onerror = e => {
      finish();
      reject(Error(e.message || 'Worker non disponibile'));
    };
    worker.postMessage(task);
  });
}
