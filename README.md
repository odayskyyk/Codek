# Codek

**Codek è un IDE locale e leggero per creare, modificare e provare progetti web direttamente sul tuo dispositivo.** Riunisce in una sola finestra l’esploratore dei file, l’editor, l’anteprima live e gli strumenti di debug. Non richiede account, servizi cloud, CDN o chiavi API.

La Versione 2 conserva il flusso di lavoro di Codek e rende l’interfaccia più curata e reattiva: superfici con maggiore profondità, dettagli luminosi, risposte rapide ai comandi e transizioni sobrie. Il risultato è un ambiente di lavoro più piacevole senza aggiungere passaggi al lavoro quotidiano.

## Perché usare Codek

- **Un progetto, tutti gli strumenti essenziali.** Passa dal file al risultato nel browser integrato, senza configurare un ambiente di sviluppo complesso.
- **Lavoro locale e portabile.** I progetti restano nel browser o nell’app sul dispositivo; puoi importare ed esportare cartelle e archivi ZIP.
- **Feedback immediato.** Modifica HTML, CSS e JavaScript e osserva l’anteprima aggiornata. Console, diagnostica e ricerca aiutano a trovare gli errori.
- **Interfaccia adattabile.** Ridimensiona e riordina i pannelli, controlla il layout mobile e regola editor e anteprima.
- **Nessun servizio esterno necessario.** L’interfaccia e le librerie sono incluse nel progetto. Puoi usarlo senza registrarti o configurare credenziali.

## Funzionalità principali

### Progetti e file

- Crea progetti, file, cartelle e strutture di cartelle da un elenco di percorsi o da un albero di testo.
- Importa file singoli, cartelle o ZIP; organizza i contenuti con rinomina, spostamento, copia, duplicazione e rimozione.
- Modifica file di testo e conserva risorse binarie come immagini e font.
- Salva automaticamente nel browser e, quando supportato, scrivi i file in una cartella locale collegata.
- Esporta il progetto completo come archivio ZIP.
- Consulta e ripristina le versioni recenti dei file.

### Editor e anteprima

- Modifica i file con CodeMirror: schede, evidenziazione della sintassi, ricerca e sostituzione, suggerimenti locali, minimappa e scorciatoie da tastiera.
- Prova pagine HTML con CSS, script e risorse del progetto nell’anteprima sandbox.
- Passa tra viewport desktop e mobile, cambia pagina iniziale, naviga i link interni e ispeziona gli elementi.
- Usa aggiornamento live, console interattiva, pannello dei problemi, ricerca nel progetto e registro delle operazioni.
- Ridimensiona i pannelli o concentra lo spazio sull’editor, sull’anteprima o sulla console.

Codek è pensato per prototipi, esercizi, piccole pagine e modifiche rapide. Per applicazioni che richiedono un backend, dipendenze npm, un bundler o un runtime server, è più adatto un ambiente di sviluppo completo.

## Avvio sul computer

Serve un browser moderno. Non occorre compilare l’applicazione web.

1. Scarica o estrai l’intera cartella del progetto.
2. Apri un terminale nella cartella e avvia un server locale:

   ```sh
   python -m http.server 8000 --bind 127.0.0.1
   ```

   Se il comando si chiama `python3`, usa `python3` al posto di `python`.

3. Apri [http://127.0.0.1:8000/](http://127.0.0.1:8000/). Il server è raggiungibile soltanto dal dispositivo locale.
4. Interrompi il server con `Ctrl+C` quando hai terminato.

Puoi anche aprire `index.html` direttamente, ma i browser possono limitare archiviazione e accesso ai file quando la pagina usa `file://`. Per ritrovare i progetti salvati nel browser, riutilizza lo stesso browser, profilo e indirizzo locale. Esporta ZIP per avere una copia indipendente.

## App Android

Codek include Capacitor e uno script per generare un APK di debug. Per la compilazione locale servono Node.js 22, Java 21 e Android SDK:

```sh
npm ci
npm run android:apk
```

Lo script prepara la versione web, sincronizza il progetto Android, genera le risorse e compila l’APK in `Codek.apk` nella cartella principale. Sono disponibili anche i workflow GitHub Actions del repository per produrre l’artefatto APK.

## Versione 1 e Versione 2

La cronologia Git conserva la Versione 1 sul branch `v1` e sul tag `v1.0.0`; lo sviluppo della Versione 2 prosegue sul branch `v2`.

| Area | Versione 1 | Versione 2 |
|---|---|---|
| Progetti, file, editor e anteprima | Flusso di lavoro locale completo | Funzionalità di base mantenute |
| Salvataggio, importazione ed esportazione | Persistenza nel browser e ZIP | Stessi flussi e comandi di build/APK |
| Aspetto | Interfaccia Codek grigio ardesia con accenti gialli | Gerarchia visiva più ricca, luce e profondità più curate |
| Movimento | Interazioni essenziali | Transizioni più fluide, feedback sui comandi e animazioni discrete |
| Accessibilità del movimento | Transizioni essenziali | Le animazioni rispettano `prefers-reduced-motion` |

La V2 migliora la presentazione e la risposta visiva dell’interfaccia; non cambia il modo in cui sono organizzati o salvati i progetti.

## Uso rapido

| Azione | Come fare |
|---|---|
| Creare un file o una cartella | Usa i pulsanti accanto alla radice dell’esploratore. Puoi inserire percorsi annidati come `components/card/index.html`. |
| Importare un progetto | Usa **Apri** per file, cartelle o archivi ZIP. Il menu del progetto permette di aprire cartelle e ZIP come progetti distinti. |
| Costruire una struttura | Scegli **Nuova struttura** e incolla un albero o un elenco di percorsi. |
| Salvare una copia | Le modifiche vengono salvate automaticamente nel browser; **Esporta** crea uno ZIP portabile. |
| Cercare nel progetto | Usa la ricerca nella barra laterale oppure `Ctrl+Shift+F`. Seleziona un risultato per raggiungere la riga. |
| Aprire un file recente | `Ctrl+P` apre la ricerca rapida dei file. |
| Provare su schermi diversi | Seleziona desktop o mobile nella barra dell’anteprima e usa il controllo di rotazione. |
| Ispezionare la pagina | Attiva il mirino nell’anteprima e seleziona un elemento. |
| Regolare lo spazio di lavoro | Trascina i divisori e usa i controlli di layout e di espansione dell’anteprima. |
| Impostare editor e tema | Apri **Impostazioni** per carattere, a capo, minimappa, anteprima live e tema. |

## Scorciatoie

| Tasti | Azione |
|---|---|
| `Ctrl+S` | Registra una versione del progetto |
| `Ctrl+O` | Apri dal computer |
| `Ctrl+Alt+N` / `Ctrl+Alt+W` | Nuovo file / chiudi scheda |
| `Ctrl+P` / `Ctrl+Shift+P` | Cerca file / apri la palette comandi |
| `Ctrl+F` / `Ctrl+H` | Cerca / sostituisci nel file |
| `Ctrl+Shift+F` / `Ctrl+G` | Cerca nel progetto / vai alla riga |
| `Ctrl+/` | Commenta o decommenta le righe |
| `Alt+↑` / `Alt+↓` | Sposta la riga corrente |
| `Alt+Shift+↓` | Duplica la riga corrente |
| `Alt+Shift+F` | Formatta JSON o reindenta il documento |
| `Ctrl+Spazio` | Mostra suggerimenti locali |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Annulla / ripeti |
| `Esc` | Chiudi un dialogo o l’anteprima espansa |

Su macOS i comandi riconoscono anche `Cmd`. `Ctrl+clic` (o `Cmd+clic` su Mac) aggiunge cursori; `Alt+trascinamento` crea una selezione rettangolare.

## Struttura del progetto

```text
codek/
├── index.html             # Interfaccia e struttura dell’IDE
├── css/style.css          # Tema, layout, transizioni e animazioni
├── js/
│   ├── app.js             # Progetti, schede, comandi e layout
│   ├── editor.js          # Editor, suggerimenti e minimappa
│   ├── fileSystem.js      # Archivio, file, cartelle e ZIP
│   ├── preview.js         # Anteprima, dispositivi e console del frame
│   ├── modules.js         # Import ES locali
│   ├── analysis.js        # Ricerca e diagnostica in worker
│   ├── console.js         # Console, problemi, output e ricerca
│   ├── structure.js       # Importazione di strutture di file
│   └── ui.js              # Icone, dialoghi e componenti condivisi
├── vendor/                # CodeMirror, JSZip e relative licenze
├── scripts/build-web.mjs  # Preparazione degli asset web per Capacitor
├── tests/                 # Collaudo browser
└── .github/workflows/     # Workflow GitHub Actions, inclusa la build APK
```

L’applicazione web usa JavaScript e CSS senza framework di interfaccia. CodeMirror gestisce l’editor; JSZip legge e crea gli archivi. IndexedDB conserva i progetti e le versioni, mentre localStorage contiene le preferenze. L’anteprima usa un iframe sandbox; ricerca e diagnostica lavorano in Web Worker. La build Android copia gli asset web in `www/` e li sincronizza con Capacitor.

## Collaudo

Con il server locale attivo, apri `/tests/browser.html` e seleziona **Avvia collaudo**. La suite del browser verifica anteprima, persistenza, ricerca, diagnostica, console, archivi ZIP, operazioni sui file, moduli ES e layout mobile. Per evitare modifiche ai tuoi lavori, esegui il collaudo con un profilo browser dedicato.

## Limiti da conoscere

- L’anteprima esegue HTML, CSS e JavaScript per browser. Gli altri linguaggi possono essere modificati e archiviati, ma non hanno un runtime integrato.
- Il supporto è rivolto a risorse locali e percorsi comuni. Dipendenze npm, bundler, backend, import calcolati e risorse caricate a runtime richiedono un ambiente di sviluppo dedicato.
- L’anteprima è isolata in un iframe sandbox, ma non equivale a una macchina virtuale. Un loop infinito o un consumo eccessivo di memoria nel codice provato può rallentare la scheda.
- L’accesso diretto al filesystem dipende dal browser e dai permessi concessi. ZIP e salvataggio automatico nel browser sono alternative portabili.
- I limiti di importazione sono 5.000 voci, 20 MiB per file e 100 MiB per progetto.

## Crediti

Codek include CodeMirror e JSZip in `vendor/`; i file di licenza e le note di attribuzione sono distribuiti insieme alle librerie.
