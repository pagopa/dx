---
id: UC-01
status: ready
priority: Must
parent_dr: design-review.md
---

<!--
  Lo stato `ready` è proposto. La conferma spetta a chi revisiona il
  documento. Vedi `ready.use-cases` nel DR/SRS.
-->

# `UC-01`: Caricare l'accordo firmato (fase 1)

JTBD collegato: [`JTBD-01`](../../prd.md#user-goals). Partner Entity vuole
inviare l'accordo firmato per aderire a CED e portare la pratica in attesa di
revisione senza aprire un ticket di assistenza.

Attore principale: Partner Entity. Resta da stabilire se a inviare l'accordo
sia chi rappresenta l'ente o chi ha ricevuto una delega (`open.item-003` nel
DR/SRS, `OQ-03` nel PRD).

Attori secondari: N/A. La revisione da parte di CED Back Office e le notifiche
successive al caricamento non rientrano nel pilota. Il registro delle pratiche
è un componente del sistema, mentre l'eventuale integrazione con Documents Archive
resta da confermare nel DR/SRS (`solution.context.item-004`).

Fonte: [PRD CED Adhesion](../../prd.md) e
[DR/SRS del pilota](../design-review.md). Il PRD cita una prima bozza del
Service Blueprint senza fornire un collegamento.

Passaggio del Service Blueprint: invio dell'accordo firmato da parte di Partner
Entity, come descritto nel PRD.

Entità del dominio: `Practice` (pratica di adesione, stati proposti `REQUEST`
e `PENDING`) e `Document` (accordo firmato associato alla pratica,
`signingStep = 1`). La validità del documento dipende dal modello di accordo
(`Agreement template`), la cui versione è ancora da definire (`open.item-001`).

Evento di avvio: Partner Entity seleziona il file dell'accordo firmato e invia
il modulo di caricamento.

## Precondizioni

- Il flusso presuppone che esista già una pratica in `REQUEST` e che il portale
  ne conosca l'`onboardingId`. La creazione della pratica non rientra nel pilota
  (`open.item-011`).
- Modello e versione dell'accordo, formati di firma ammessi e strumento di
  verifica restano da confermare (`open.item-001`, `open.item-002` e
  `open.item-006`). CAdES è un'ipotesi.
- Il limite di dimensione è configurabile nella bozza di contratto. Il valore
  resta da stabilire (`open.item-010`).
- L'obbligo di autenticarsi per il pilota resta da decidere (`open.item-004`).

## Flusso principale

Il flusso segue la bozza del contratto `contracts.item-001`. I nomi degli stati
restano da confermare.

1. Partner Entity invia il file dal modulo del portale di adesione a CED.
2. Il portale chiama `POST /practices/{onboardingId}/agreements`: passa
   l'`onboardingId` nel percorso e il file nel corpo `multipart/form-data`.
3. Nella stessa richiesta l'API verifica l'estensione, la dimensione, il
   formato e la validità della firma e il digest del file. Se una verifica
   fallisce, si applica uno dei casi `E1`, `E2` o `E4`.
4. Se la pratica è in `REQUEST` e non ha ancora un `Document` valido con
   `signingStep = 1`, l'API salva il file riservato nell'archivio degli accordi,
   poi registra il `Document` con `signingStep = 1`. Negli altri casi si
   applica `A1` o `E3`.
5. L'API porta la pratica da `REQUEST` a `PENDING`.
6. L'API restituisce `201` con `documentId` e `status = PENDING`.
7. Il portale conferma il caricamento e mostra la pratica in `PENDING`.

## Flussi alternativi

- `A1`: per lo stesso `onboardingId` esiste già un `Document` valido con
  `signingStep = 1`. La bozza prevede che l'API risponda `409` con
  `PRACTICE_STATE_INVALID`, senza sovrascrivere il documento né modificare
  la pratica. La decisione sull'idempotenza è ancora aperta (`uc-open-01`).

## Eccezioni e casi limite

- `E1`: l'estensione del file non è ammessa. Errore
  `AGREEMENT_EXTENSION_INVALID`.
- `E2`: la firma è malformata, non è valida, usa un formato non ammesso oppure
  il digest non corrisponde. Errore `AGREEMENT_SIGNATURE_INVALID`.
- `E3`: la pratica non è in `REQUEST`, per esempio perché è già in `PENDING`.
  Errore `PRACTICE_STATE_INVALID`.
- `E4`: il file supera il limite del pilota. Errore `AGREEMENT_FILE_TOO_LARGE`.
  Il limite resta da confermare (`open.item-010`).

## Postcondizioni

- A caricamento riuscito, l'archivio contiene il file, il registro contiene
  il `Document` con `signingStep = 1` e la pratica è in `PENDING`.
- Nei casi `A1` ed `E1`–`E4`, la pratica e i documenti già registrati restano
  invariati. L'API non salva un nuovo file e restituisce l'errore previsto.
  Il campo `detail`, se presente, non contiene dati personali (`NFR-04`).

## Errori tipizzati

| Identificatore | Condizione | Risposta ed effetti |
| --- | --- | --- |
| `AGREEMENT_EXTENSION_INVALID` | Estensione non ammessa (`E1`). | `400`, senza salvare il file né modificare la pratica. |
| `AGREEMENT_SIGNATURE_INVALID` | Firma malformata, non valida o in un formato non ammesso, oppure digest non corrispondente (`E2`). | `400`, senza salvare il file né modificare la pratica. |
| `PRACTICE_STATE_INVALID` | Pratica fuori dallo stato `REQUEST` (`E3`) o documento valido già registrato per la fase 1 (`A1`, esito proposto). | `409`. Pratica invariata e documento esistente intatto. |
| `AGREEMENT_FILE_TOO_LARGE` | File oltre il limite di dimensione del pilota (`E4`). | `400`, senza salvare il file né modificare la pratica. |

## Verifiche di accettazione

- `AC-01`: se Partner Entity invia un accordo valido entro il limite di
  dimensione per una pratica in `REQUEST`, la pratica passa a `PENDING` e
  l'API restituisce `201` con il `documentId` del documento salvato e
  `status = PENDING`. Evidenza da produrre: prova end-to-end con un file
  dimostrativo.
- `AC-02`: per una pratica in `REQUEST`, eseguire due prove distinte: una con
  estensione non ammessa e una con estensione ammessa ma firma non valida.
  In entrambi i casi l'API risponde `400`, rispettivamente con
  `AGREEMENT_EXTENSION_INVALID` e `AGREEMENT_SIGNATURE_INVALID`. Lo stato
  della pratica e i documenti salvati restano invariati. Evidenza da
  produrre: prove di rifiuto.
- `AC-03` (esito proposto): se Partner Entity ripete il caricamento valido per
  una pratica che ha già un `Document` valido con `signingStep = 1`, l'API
  restituisce `409` con `PRACTICE_STATE_INVALID` e il documento esistente
  rimane intatto. Evidenza da produrre: prova di reinvio e di concorrenza.
  L'esito dipende da `uc-open-01`.

## Eventi di tracciamento

- Stato: da definire (`open.item-008` nel DR/SRS). Mancano il nome
  dell'evento, il passaggio che lo genera, il canale, il registro di
  riferimento e la metrica. Gli eventi di audit sono una proposta separata
  (`contracts.item-003`).

## Riferimenti

### Diagramma di sequenza

```mermaid
sequenceDiagram
    autonumber
    actor Entity as Partner Entity
    participant UI as Portale di adesione a CED
    participant API as API di adesione
    participant Store as Archivio degli accordi
    participant DB as Registro delle pratiche

    Entity->>UI: Seleziona e invia l'accordo firmato
    UI->>API: POST /practices/{onboardingId}/agreements (multipart/form-data)
    API->>API: Verifica estensione, dimensione, firma e digest
    alt File non valido (E1, E2, E4)
        API-->>UI: 400 con errore tipizzato
        UI-->>Entity: Mostra l'errore
    else Pratica fuori da REQUEST o fase 1 già registrata (E3, A1)
        API-->>UI: 409 PRACTICE_STATE_INVALID
        UI-->>Entity: Mostra l'errore
    else File valido e pratica pronta al caricamento
        API->>Store: Salva il file riservato
        API->>DB: Registra Document (signingStep = 1) e porta Practice in PENDING
        API-->>UI: 201 con documentId e status = PENDING
        UI-->>Entity: Conferma il caricamento e mostra PENDING
    end
```

- Service Blueprint: il PRD cita il passaggio di caricamento, ma manca il
  collegamento alla tavola (`references.service-blueprint`, `open.item-012`).
- Figma: nessuna schermata disponibile (`references.figma`, `open.item-012`).
- Componenti del DR/SRS: `solution.components.item-001` (elaborazione
  dell'accordo), `solution.components.item-002` (interfaccia di caricamento),
  `solution.components.item-003` (registro delle pratiche),
  `solution.components.item-004` (archivio degli accordi) e
  `solution.components.item-005` (telemetria).
- Contratti: [`openapi.yaml`](../openapi.yaml), bozza `contracts.item-001`.
  Operazioni: `uploadSignedAgreement` (`POST /practices/{onboardingId}/agreements`)
  e `getPractice` (`GET /practices/{onboardingId}`) per la lettura dello stato.
  La bozza cita anche `415` per il caricamento e `404` per la lettura, ma non
  assegna loro un identificatore di errore. Il contratto di persistenza
  `contracts.item-002` resta da scrivere (`open.item-005`).
- Evidenze di validazione: i file dimostrativi e le prove di rifiuto
  restano da aggiungere al repository applicativo (`open.item-005`).
  Vedi `validation.e2e` e `validation.contracts` nel DR/SRS.

## Questioni aperte e propagazione

| ID | Tipo | Questione | Impatto | Responsabile | Esito |
| --- | --- | --- | --- | --- | --- |
| `uc-open-01` | Decisione proposta | Se arriva un secondo caricamento valido per `signingStep = 1`, l'API restituisce `200` in modo idempotente o lo rifiuta con `409`? | Dalla decisione dipendono `A1`, la verifica `AC-03` e la risposta in `contracts.item-001`. | Product | La bozza prevede `409`; manca la conferma. |
