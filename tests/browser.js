'use strict';

const pause = ms => new Promise(r => setTimeout(r, ms));
const w = document.querySelector('iframe').contentWindow;
const run = code => w.eval(code);
function assert(ok, description) {
  if (!ok) throw Error(description);
}
async function until(condition) {
  for (let i = 0; i < 100; i++) {
    if (await condition()) return;
    await pause(50);
  }
  throw Error('Tempo di attesa superato');
}
document.querySelector('#run').onclick = async function () {
  this.disabled = true;
  const results = document.querySelector('#results');
  results.replaceChildren();
  let original, testId, oldPrefs;
  async function check(label, fn) {
    const li = document.createElement('li');
    results.append(li);
    try {
      await fn();
      li.textContent = 'OK · ' + label;
    } catch (e) {
      li.className = 'fail';
      li.textContent = 'ERRORE · ' + label + ' · ' + e.message;
    }
  }
  try {
    await until(() => {
      try {
        return run('!!project&&!swapLock');
      } catch {
        return false;
      }
    });
    original = run('project.id');
    oldPrefs = run('structuredClone(prefs)');
    await run("activate(newProject('Collaudo temporaneo',true))");
    testId = run('project.id');
    await check('Anteprima HTML, foglio CSS, SVG e script locale', async () => {
      await until(() => run("logs.some(x=>x.message.includes('Studio orbitale pronto'))"));
      run(`frameCommand('eval','[getComputedStyle(document.body).backgroundColor,document.images[0].naturalWidth].join("|")')`);
      await until(() => run("logs.some(x=>x.message.startsWith('rgb(223, 223, 212)|')&&!x.message.endsWith('|0'))"));
    });
    await check('Scheda, modifica, salvataggio, versioni e IndexedDB', async () => {
      run("openFile('js/main.js');cm.replaceRange('// prova\\n',{line:0,ch:0})");
      assert(run("project.entries.get('js/main.js').dirty"), 'Stato modifica assente');
      await run('saveAll()');
      assert(await run("(async()=>{const e=(await readDB('projects',project.id)).entries.get('js/main.js');return !e.dirty&&e.versions.length>=2&&e.text.startsWith('// prova')})()"), 'Contenuto o versioni errati');
    });
    await check('Ricerca globale nel worker e salto alla riga', async () => {
      run("showPanel('search');$('globalQuery').value='querySelector';");
      await run('searchProject()');
      run("$('messages').firstElementChild.click()");
      assert(run("project.active==='js/main.js'&&cm.getCursor().line===1"), 'Posizione errata');
    });
    await check('Console JavaScript, avvisi ed errori asincroni', async () => {
      await run('refreshPreview(true)');
      await pause(220);
      run(`frameCommand('eval','console.warn("test avviso");setTimeout(()=>{throw Error("errore collaudo")},0)')`);
      await until(() => run("issues.some(x=>x.type==='warn'&&x.message.includes('test avviso'))&&issues.some(x=>x.type==='error'&&x.message.includes('errore collaudo'))"));
    });
    await check('Diagnostica JS e JSON nel worker', async () => {
      const rows = await run("analyzeInBackground({kind:'lint',files:[['a.js','const ='],['a.json','{]'],['ok.js','let n=1']]})");
      assert(rows?.length === 2, 'Segnalazioni errate');
    });
    await check('ZIP con testo Unicode, cartella vuota e dati binari', async () => {
      assert(await run(`(async()=>{const m=new Map();addEntry(m,'x/y/è & a.txt',textEntry('caffè\\r\\n'));addEntry(m,'vuota',{kind:'dir'});addEntry(m,'x/raw.bin',{kind:'binary',blob:new Blob([new Uint8Array([0,255,3])])});const out=await unzip(await zipProject({entries:m}));return out.get('vuota').kind==='dir'&&out.get('x/y/è & a.txt').text==='caffè\\r\\n'&&new Uint8Array(await out.get('x/raw.bin').blob.arrayBuffer())[1]===255})()`), 'Contenuti diversi');
    });
    await check('Nuova struttura, merge sicuro e aggiornamento albero', async () => {
      const tree = `progetto/\n├── index.html\n├── styles.css\n├── assets/\n│   └── logo.svg\n└── js/\n    ├── app.js\n    ├── state.js\n    └── ui.js`;
      run("addEntry(project.entries,'assets/logo.svg',textEntry('preserva'))");
      run('applyProjectStructure(parseProjectStructure(' + JSON.stringify(tree) + '))');
      assert(run("project.entries.get('assets/logo.svg').text==='preserva'"), 'Il duplicato esistente è stato sovrascritto');
      assert(run("project.entries.has('index.html')&&project.entries.has('styles.css')&&project.entries.has('js/state.js')&&project.entries.has('js/ui.js')"), 'File della struttura assenti');
      assert(run("project.entries.has('js/main.js')&&!project.entries.has('progetto')&&project.expanded.includes('assets')&&project.expanded.includes('js')"), 'File non elencati o albero del progetto non conservati');
    });
    await check('ZIP corrotto e conflitti di percorso', async () => {
      assert(await run("(async()=>{try{await unzip(new Blob(['oops']));return false}catch{}const m=new Map();addEntry(m,'a',textEntry(''));try{addEntry(m,'a/b',textEntry(''));return false}catch{return true}})()"), 'Importazione non rifiutata');
    });
    await check('Molte cartelle e file di testo da 2 MiB', async () => {
      assert(await run(`(async()=>{const m=new Map();const large='x'.repeat(2*MiB)+'\\nAGO';for(let i=0;i<240;i++)addEntry(m,'src/p'+i+'/s/v.txt',textEntry('abc'));addEntry(m,'big.txt',textEntry(large));validateSize(m);const r=await analyzeInBackground({kind:'search',query:'AGO',files:[['big.txt',large]]});return m.size===722&&r[0].loc.line===2})()`), 'Albero o ricerca errati');
    });
    await check('Rinomina ricorsiva, duplicazione e schede aperte', async () => {
      run("relocate('js','scripts',false);relocate('scripts','copia',true)");
      assert(run("project.active==='scripts/main.js'&&project.entries.has('copia/main.js')&&!project.entries.has('js/main.js')"), 'Riferimenti errati');
    });
    await check('Permesso negato simulato e recupero della bozza', async () => {
      assert(await run(`(async()=>{const p=project.active,e=project.entries.get(p);e.dirty=true;diskHandles.set(p,{getFile:async()=>new File([''],'x'),createWritable:async()=>{throw new DOMException('Accesso negato','NotAllowedError')}});try{await saveAll();return false}catch(err){return err.name==='NotAllowedError'&&(await readDB('projects',project.id)).entries.get(p).dirty}finally{diskHandles.delete(p)}})()`), 'Bozza o errore assente');
    });
    await check('Linguaggio non eseguibile e anteprima evidenziata', async () => {
      run("addEntry(project.entries,'test.py',textEntry('def prova():\\n  return 2'));openFile('test.py')");
      await run('refreshPreview()');
      assert(run("frame.srcdoc.includes('Esecuzione non disponibile')&&frame.srcdoc.includes('return')"), 'Fallback assente');
    });
    await check('Scrittura e rilettura di una cartella privata del browser', async () => {
      assert(await run(`(async()=>{const root=await navigator.storage.getDirectory(),name='forge-test-'+crypto.randomUUID();const dir=await root.getDirectoryHandle(name,{create:true});try{await createDirs(dir,'vuota');const h=await targetHandle(dir,'css/tema.css');await writeDisk(h,new Blob(['body { color: red; }']));const r=await readDirectory(dir);return r.entries.get('css/tema.css').text.includes('red')&&r.entries.has('vuota')}finally{await root.removeEntry(name,{recursive:true})}})()`), 'Scrittura o lettura fallita');
    });
    await check('Ripristino versione e ricerca rapida da tastiera', async () => {
      run("openFile('scripts/main.js');versions();");
      const buttons = w.document.querySelectorAll('#dialogBody .list button');
      assert(buttons.length >= 2, 'Versioni assenti');
      const oldConfirm = w.confirm;
      try {
        w.confirm = () => true;
        buttons[buttons.length - 1].click();
      } finally {
        w.confirm = oldConfirm;
      }
      assert(run("!cm.getValue().startsWith('// prova')"), 'Ripristino fallito');
      w.document.dispatchEvent(new w.KeyboardEvent('keydown', {
        key: 'p',
        ctrlKey: true,
        bubbles: true
      }));
      assert(w.document.querySelector('#modal h2').textContent.includes('Apri un file'), 'Ricerca rapida assente');
      run('closeModal()');
    });
    await check('console.table genera una tabella consultabile', async () => {
      await run('refreshPreview(true)');
      await pause(250);
      run(`showPanel('console');frameCommand('eval','console.table([{forma:"orbita",angolo:30}])')`);
      await until(() => w.document.querySelector('#messages table')?.textContent.includes('orbita'));
    });
    await check('Moduli ES locali con import ed export annidati', async () => {
      await run(`(async()=>{addEntry(project.entries,'mod.html',textEntry('<script type="module" src="lib/start.js"></script>'));addEntry(project.entries,'lib/start.js',textEntry('import { val } from "./util.js"; console.info("Modulo " + val)'));addEntry(project.entries,'lib/util.js',textEntry('export { val } from "./value.js";'));addEntry(project.entries,'lib/value.js',textEntry('export const val=42;'));project.entry='mod.html';await refreshPreview(true)})()`);
      await until(()=>run("logs.some(x=>x.message==='Modulo 42')"));
    });
    await check('iPhone 18 Pro, rotazione e dimensioni effettive', async () => {
      run("prefs.device='mobile';prefs.rotate=false;sizeDevice()");
      const a = run('frame.clientWidth');
      run('prefs.rotate=true;sizeDevice()');
      assert(run('frame.clientWidth') > a, 'Rotazione non applicata');
    });
  } finally {
    if (original && testId) {
      await run("(async()=>activate(await readDB('projects'," + JSON.stringify(original) + ")))()");
      await run("removeProject(" + JSON.stringify(testId) + ")");
      Object.assign(run('prefs'), oldPrefs);
      run('applyLayout()');
    }
    this.disabled = false;
  }
};
