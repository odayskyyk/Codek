# Codek

IDE personale offline di Kristian Odayskyy. L’applicazione non richiede un account, un modello AI o chiavi API. La versione web si avvia senza compilazione.

## Avvio

1. Estrai l’intera cartella `forge-ai` dall’archivio.
2. Da un terminale aperto **dentro la cartella**, se hai Python 3, esegui `python -m http.server 8000 --bind 127.0.0.1`. Su sistemi che usano il comando `python3`, sostituiscilo a `python`.
3. Apri **http://127.0.0.1:8000/**. Questo indirizzo serve i file esclusivamente sul tuo dispositivo. Per terminare il server premi Ctrl+C.

Puoi anche aprire direttamente `index.html` in un browser che consente script e archiviazione da file locali. Su Android estrai prima tutto lo ZIP. I visualizzatori di allegati che aprono soltanto il documento HTML possono impedire il caricamento delle cartelle adiacenti. Il percorso verificato è il server locale con Chromium desktop.

Mantieni lo stesso indirizzo, porta e profilo del browser per ritrovare i progetti. Usa **Esporta** per una copia indipendente dal browser.

## Primo utilizzo

Al primo avvio viene creato **Progetto senza titolo**, senza contenuti dimostrativi. Crea file dall’esploratore o importa una struttura. Il lavoro e le preferenze vengono salvati automaticamente sul dispositivo.

| Operazione | Dove si trova |
|---|---|
| Creare un file o una cartella annidata | Pulsanti accanto alla radice. Un percorso come `components/card/index.html` crea i livelli necessari. |
| Creare un albero di file da testo | **Nuova struttura** nella toolbar: incolla un albero Unicode o un elenco di percorsi. Le voci nuove vengono aggiunte, i duplicati sono saltati e i file esistenti restano invariati. |
| Rinomina, sposta, copia, taglia, incolla, duplica, scarica, elimina | Seleziona la voce e apri **…** nell’esploratore. È disponibile anche il clic destro. |
| Importare file nel progetto | **Apri**. La destinazione è la cartella selezionata o la cartella del file selezionato. Una collisione annulla l’intera importazione. |
| Aprire una cartella o uno ZIP come progetto distinto | Menu con il nome del progetto. Una cartella letta con il selettore nativo conserva anche le cartelle vuote. |
| Riaprire una scheda chiusa | **Ctrl+P**. I file aperti di recente compaiono per primi. |
| Chiudere le altre schede | Clic destro sulla scheda da tenere aperta. |
| Salvare il progetto | Automaticamente, nel browser o nell’app sul dispositivo. **Esporta** crea una copia ZIP indipendente. |
| Scrivere tutti i file in una destinazione | Menu progetto → **Salva nella cartella**. Controlla la destinazione alla conferma di sovrascrittura. |
| Ripristinare una versione | Cronologia delle versioni disponibile dalla palette comandi. Il ripristino diventa una bozza modificabile. |
| Cercare testo in più file | Lente nella barra sinistra oppure **Ctrl+Shift+F**. Seleziona un risultato per arrivare alla riga. |
| Spostare o dimensionare i pannelli | Trascina i divisori. Il pulsante layout dell’anteprima include metà schermo, pannello stretto e inversione dei lati. Il pulsante espandi occupa tutta l’area dell’app. |
| Provare schermi diversi | Selettore MacBook Pro e iPhone 18 Pro sopra l’anteprima. Il valore in pixel indica il viewport interno. |
| Scegliere una pagina d’ingresso | Menu nella barra indirizzo dell’anteprima. I link HTML interni consentono di cambiare pagina e tornare indietro. |
| Ispezionare un elemento | Mirino accanto al ricaricamento, poi clic sull’elemento. La console mostra tag, ID e dimensioni. |
| Eseguire un’espressione | Campo in fondo a **Console**. I comandi lavorano nella pagina d’anteprima attuale. Un aggiornamento ricrea la pagina e il suo stato. |
| Configurare editor e anteprima | **Impostazioni** per dimensione del carattere, a capo, minimappa e aggiornamento live. |
| Consultare statistiche, comandi e autore | Barre laterale e superiore. La palette permette di cercare le azioni principali. |

## Architettura

La pagina carica script classici locali in ordine esplicito, così il caricamento dell’IDE non dipende da richieste fetch o da un server di moduli. **CodeMirror 5.65.18** gestisce i documenti, il rendering delle righe visibili, le selezioni e l’undo. **JSZip** costruisce e legge gli archivi. Le due librerie sono incluse in `vendor/` con le relative licenze.

Il modello del progetto usa percorsi relativi e distingue cartelle, testo UTF-8 e dati binari. IndexedDB conserva progetti e versioni. Le preferenze di interfaccia usano localStorage. Le modifiche vengono archiviate dopo una breve pausa. Il salvataggio esplicito registra le versioni e aggiorna i file collegati per la sessione.

L’anteprima usa un iframe sandbox con origine opaca. Il documento HTML di ingresso viene composto con gli stili e le risorse locali. Una mappa degli import collega i moduli ES raggiungibili da percorsi letterali relativi. La console comunica con il frame attraverso messaggi associati alla singola esecuzione. Ricerca globale e controllo sintattico lavorano in Web Worker.

Il design riprende grigio ardesia, accenti gialli e vetro traslucido. Dialoghi e palette usano superfici traslucide. Il codice e le coordinate hanno un carattere monospaziato locale. Le cornici dei dispositivi simulano le proporzioni con un viewport reale ridotto visivamente per entrare nel pannello.

## Struttura completa

```text
codek/
├── index.html
├── README.md
├── css/
│   └── style.css
├── js/
│   ├── analysis.js       # Ricerca e diagnostica in worker
│   ├── app.js            # Progetti, albero, schede, comandi e layout
│   ├── console.js        # Log, tabelle, problemi, output e risultati
│   ├── editor.js         # Documenti, modalità, completamento e minimappa
│   ├── fileSystem.js     # Percorsi, IndexedDB, file, cartelle e archivi
│   ├── modules.js        # Risoluzione degli import ES locali
│   ├── preview.js        # Anteprima, risorse, dispositivi e bridge console
│   └── ui.js             # Icone, dialoghi e componenti condivisi
├── tests/
│   ├── browser.html
│   └── browser.js
└── vendor/
    ├── codemirror.js
    ├── codemirror.css
    ├── jszip.min.js
    ├── CodeMirror-LICENSE.txt
    ├── JSZip-LICENSE.md
    ├── Playwright-LICENSE.txt
    └── ThirdPartyNotices.txt
```

## App Android

Il progetto include una build Capacitor e un workflow GitHub Actions. Per compilare localmente servono Node.js 22, Java 21 e Android SDK:

1. Esegui `npm ci` nella cartella del progetto.
2. Esegui `npm run android:apk`.
3. Al termine trovi `Codek.apk` nella cartella principale.

In alternativa, carica il progetto su GitHub, apri **Actions → Build Codek APK → Run workflow** e attendi il completamento. Apri l’esecuzione, scarica l’artefatto **Codek.apk** e decomprimi il file scaricato.

## Scorciatoie

| Combinazione | Azione |
|---|---|
| Ctrl+S | Registra una versione del progetto |
| Ctrl+O | Apri dal computer |
| Ctrl+Alt+N / Ctrl+Alt+W | Nuovo file / chiudi scheda |
| Ctrl+P / Ctrl+Shift+P | Cerca file / palette comandi |
| Ctrl+F / Ctrl+H | Cerca / sostituisci nel file |
| Ctrl+Shift+F / Ctrl+G | Ricerca nel progetto / vai alla riga |
| Ctrl+/ | Commenta o decommenta le righe |
| Alt+↑ / Alt+↓ | Sposta la riga corrente |
| Alt+Shift+↓ | Duplica la riga corrente |
| Alt+Shift+F | Formatta JSON oppure reindenta con la modalità del linguaggio |
| Ctrl+Spazio | Suggerimenti HTML, CSS o JavaScript sul prefisso corrente |
| Ctrl+clic, su Mac Cmd+clic | Aggiungi cursori |
| Alt+trascinamento | Selezione rettangolare |
| Ctrl+Z / Ctrl+Shift+Z | Annulla / ripeti nell’editor |
| Esc | Chiudi dialogo o anteprima espansa |

Su macOS i comandi di progetto riconoscono Cmd. La scorciatoia alternativa per nuovo file e chiusura scheda evita i comandi del browser per nuova finestra e chiusura della pagina. La palette resta accessibile quando una combinazione è riservata dal sistema.

## Collaudo

Nel server locale apri **/tests/browser.html** e seleziona **Avvia collaudo**. La suite crea un progetto di prova e ripristina il progetto iniziale. Per provare senza interferire con lavori aperti usa un profilo browser dedicato.

La suite è stata eseguita in Chromium desktop. Sono passati tutti i 16 controlli.

| Area | Controllo effettuato |
|---|---|
| Anteprima | HTML del progetto, colore CSS calcolato, larghezza naturale dell’SVG e messaggio proveniente dallo script locale |
| Editor e persistenza | Cambio scheda, modifica, marcatore di bozza, salvataggio, controllo delle versioni e rilettura da IndexedDB |
| Ricerca | Worker, risultato cliccabile e posizione del cursore |
| Debug | Esecuzione nel frame, avviso e intercettazione di un errore asincrono |
| Diagnostica | Errore sintattico JavaScript, JSON malformato e file valido |
| ZIP | Andata e ritorno con caratteri Unicode, CRLF, cartella vuota e byte binari |
| Errori di importazione | Archivio illeggibile e conflitto tra un file e una directory |
| Dimensioni | Albero di 722 voci e ricerca di una riga in un testo di oltre 2 MiB |
| Operazioni sull’albero | Rinomina ricorsiva della cartella con scheda aperta e duplicazione |
| Permessi | Rifiuto di scrittura simulato e verifica della bozza recuperabile |
| Altri linguaggi | File Python leggibile con anteprima del sorgente e avviso di esecuzione indisponibile |
| Scrittura reale nel browser | Creazione di una cartella privata del browser, scrittura tramite handle, rilettura e cartella vuota |
| Versioni e tastiera | Ripristino del contenuto precedente e apertura della ricerca rapida |
| Console tabellare | Stampa di oggetti con console.table e verifica delle celle |
| Moduli ES | Script modulare locale con import ed export concatenati su tre file |
| Smartphone | Cambio tra portrait e landscape e verifica della larghezza effettiva del viewport |

Il selettore grafico di cartelle del sistema operativo e il suo consenso reale restano da provare sul dispositivo finale. Il test di scrittura usa la cartella privata del browser. Android, Safari e Firefox non sono stati collaudati. La policy del browser di prova ha impedito la verifica diretta da file://. Il test sul file grande riguarda ricerca e struttura dati, non misura latenza di battitura o frequenza dei fotogrammi.

## Miglioramenti futuri

Un language server locale per completamento semantico e refactoring, un confronto delle versioni riga per riga, un archivio incrementale per progetto e test di compatibilità su Android e Safari sarebbero le estensioni più utili.

## Presupposti e limiti

- **Esecuzione.** L’anteprima esegue HTML, CSS e JavaScript per browser. TypeScript, Python, Java, PHP, C/C++, C#, Go, Rust e SQL si possono organizzare, modificare e salvare. I linguaggi senza runtime integrato mostrano il sorgente. Il supporto lessicale di Go, Rust, PHP, SQL e YAML è essenziale. Le estensioni sconosciute usano testo semplice.
- **Progetti web.** Sono supportati riferimenti locali comuni, fogli CSS, immagini, font, script classici e moduli ES con percorsi letterali. Import calcolati, bare specifier npm, asset caricati da fetch, service worker, bundler, backend, CSS complesso con import condizionali, srcset e riferimenti generati a runtime richiedono un ambiente dedicato. Le risorse inline e quelle locali risolte coprono il flusso di prova documentato.
- **Privacy.** L’IDE è privo di telemetria e CDN. Il link GitHub di About apre il sito soltanto su richiesta. La policy dell’anteprima blocca fetch, risorse remote ordinarie, moduli esterni, form e frame annidati. Per provare codice arbitrario senza alcuna possibilità di traffico a livello di dispositivo, scollega la rete. Un iframe non offre le garanzie di una macchina virtuale e la navigazione avviata da script ha regole proprie.
- **Isolamento e carico.** Gli errori ordinari della pagina vengono intercettati. Un ciclo infinito o l’esaurimento della memoria nel codice del progetto può rallentare o bloccare la scheda. L’esecuzione DOM non dispone di un timeout universale.
- **File locali.** La scrittura sul disco usa la File System Access API quando è disponibile e autorizzata. Altrimenti puoi importare copie ed esportare ZIP. Al riavvio occorre ricollegare la destinazione. Rinomine ed eliminazioni operano sull’albero dell’archivio. La scrittura su cartella crea o aggiorna i percorsi presenti e conserva sul disco eventuali vecchi nomi o file rimossi dal progetto. Per ottenere una copia esatta, esporta in una cartella vuota. La scrittura di più file può riuscire parzialmente.
- **Archivio.** Modalità privata, quote o cancellazione dei dati del browser possono compromettere la persistenza. Lo ZIP contiene i file correnti e le cartelle. Versioni, preferenze e schede appartengono all’archivio del browser. Per evitare conflitti, modifica ciascun progetto in una sola scheda del browser.
- **Limiti espliciti.** Importazione ed esportazione applicano limiti di 5.000 voci, 20 MiB per file e 100 MiB di contenuto per progetto. ZIP cifrati e multipart non sono supportati. I nomi accettati dal progetto potrebbero essere rifiutati dal filesystem di destinazione. I file binari e il testo con codifica diversa da UTF-8 conservano i byte originali come risorse scaricabili.
- **Editor.** I suggerimenti sono locali e lessicali. La formattazione strutturale è disponibile per JSON. Gli altri linguaggi usano il reindentatore della modalità disponibile. La formattazione è limitata a 12.000 righe. La ricerca globale mostra le prime 500 righe corrispondenti. Il pannello dei sorgenti non eseguibili mostra fino a 20.000 caratteri, mentre l’editor mantiene l’intero file.
- **Versioni e diagnostica.** Per file fino a circa 2 milioni di caratteri sono conservate al massimo 12 versioni, con un budget di circa 3 milioni di caratteri per file. La diagnostica statica analizza JSON e la sintassi di script JS classici. I moduli vengono controllati in esecuzione dal browser. Riga e colonna precise dipendono dai dati forniti dal motore. Ogni elenco log mantiene fino a 600 messaggi.
- **Dispositivi.** MacBook Pro e iPhone 18 Pro simulano proporzioni, orientamento e viewport CSS. Prestazioni hardware, densità fisica, tastiera virtuale e comportamento del vero dispositivo richiedono una prova sul dispositivo.
