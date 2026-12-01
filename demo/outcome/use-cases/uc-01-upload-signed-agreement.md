---
id: UC-01
status: ready
priority: Must
parent_dr: ../design-review.md
---

<!-- La proposta di promozione a `ready` attende conferma umana. Vedi `ready.use-cases` nel DR/SRS. -->

# `UC-01`: Caricare l'accordo firmato (fase 1)

**JTBD collegato**: [`JTBD-01`](../../prd.md#user-goals). Chi vuole aderire al CED carica l'accordo firmato per avviare la revisione della pratica senza chiedere assistenza. Nel pilota il flusso si ferma alla conferma del caricamento.

**Attore principale**: `Partner Entity`. Il ruolo preciso (rappresentante o delegato) è da confermare: `open.item-003` nel DR/SRS e `OQ-03` nel PRD.

**Attori secondari**: N/A – il `CED Back Office` interviene dopo il caricamento ed è fuori dal perimetro del pilota. `Documents Archive` (integrazione non confermata) e `Practice Registry` sono sistemi di supporto, non attori del PRD.

**Fonte**: [PRD preliminare del pilota di adesione al CED](../../prd.md) e [DR/SRS del pilota](../design-review.md).

**Passaggio del Service Blueprint**: caricamento dell'accordo da parte di `Partner Entity`, come descritto nel [PRD](../../prd.md#problem-statement). Il passaggio di revisione del back office è fuori perimetro.

**Entità di dominio**: `Practice` (stati proposti: `REQUEST` e `PENDING`), `Document` (`signingStep = 1`), `Agreement template` (versione da confermare).

**Evento di avvio**: `Partner Entity` seleziona il file dell'accordo firmato e invia il modulo di caricamento.

**Precondizioni**:

- Si assume che esista già una `Practice` in `REQUEST` e che il suo `onboardingId` sia noto (`open.item-011`). La creazione della pratica non fa parte del pilota.
- Il modello e la versione dell'accordo, il formato di firma ammesso e il componente che lo verificherà sono da confermare (`open.item-001`, `open.item-002`, `open.item-006`).
- Il limite di dimensione del file è configurabile; il valore per il pilota è da confermare (`open.item-010`).
- Il requisito di autenticazione di `Partner Entity` per il pilota è da confermare (`open.item-004`).

**Flusso principale**:

1. `Partner Entity` seleziona il file dell'accordo firmato nel portale di adesione al CED e invia il modulo.
2. L'interfaccia web invia all'API una richiesta `multipart/form-data` con il file e indica `onboardingId` nel percorso.
3. Il componente di elaborazione dell'accordo verifica l'estensione del file, il formato e la validità della firma e la corrispondenza del digest.
4. Se il file supera le verifiche, la `Practice` è in `REQUEST` e non esiste già un `Document` valido per la fase 1, il componente registra un `Document` con `signingStep = 1` e conserva il file riservato in `Agreement Storage`.
5. Il componente porta la `Practice` da `REQUEST` a `PENDING`.
6. L'API restituisce `201` con `documentId` e `status = PENDING`.
7. L'interfaccia conferma il caricamento e mostra lo stato `PENDING`.

**Flussi alternativi**:

- `A1`: se per lo stesso `onboardingId` esiste già un `Document` valido con `signingStep = 1`, la bozza OpenAPI propone `409` con `PRACTICE_STATE_INVALID`, senza sovrascrivere il documento esistente. La risposta a un secondo invio resta da decidere (`uc-open-01`).

**Eccezioni e casi limite**:

- `E1`: il file ha un'estensione non ammessa → `AGREEMENT_EXTENSION_INVALID`.
- `E2`: la firma è malformata, non è valida, usa un formato non ammesso oppure il digest non corrisponde → `AGREEMENT_SIGNATURE_INVALID`.
- `E3`: la pratica non è in `REQUEST`, per esempio perché è già in `PENDING` → `PRACTICE_STATE_INVALID`. Per il caso di un documento della fase 1 già presente si veda `A1`.
- `E4`: il file supera il limite configurato per il pilota → `AGREEMENT_FILE_TOO_LARGE`. Il valore del limite è da confermare (`open.item-010`).

**Postcondizioni**:

- Se il caricamento riesce, il `Document` con `signingStep = 1` è registrato, il file è conservato e la `Practice` è in `PENDING`.
- Se l'API rifiuta il caricamento per uno degli errori qui definiti, la `Practice` e i documenti esistenti restano invariati. L'API non salva un nuovo file e restituisce un errore tipizzato. L'eventuale campo `detail` non contiene dati personali.

**Errori**:

La [bozza OpenAPI](../openapi.yaml), `contracts.item-001`, definisce il formato delle risposte HTTP.

- `AGREEMENT_EXTENSION_INVALID`: estensione non ammessa. L'API rifiuta il file senza salvarlo né modificare la pratica.
- `AGREEMENT_SIGNATURE_INVALID`: firma malformata, non valida, di formato non ammesso o digest non corrispondente. L'API rifiuta il file senza salvarlo né modificare la pratica.
- `PRACTICE_STATE_INVALID`: pratica fuori dallo stato `REQUEST` o, secondo la proposta `A1`, documento valido della fase 1 già presente. L'API rifiuta il caricamento senza modificare la pratica né sovrascrivere il documento.
- `AGREEMENT_FILE_TOO_LARGE`: file oltre il limite configurato. L'API rifiuta il file senza salvarlo né modificare la pratica.

**Verifiche di accettazione**:

- `AC-01`: data una `Practice` in `REQUEST`, quando `Partner Entity` invia un accordo firmato valido entro il limite configurato, la pratica passa a `PENDING` e la risposta contiene un `documentId` e `status = PENDING`. Evidenza: da produrre con un file di prova nel test end-to-end.
- `AC-02`: data una `Practice` in `REQUEST`, provare separatamente il caricamento di un file con estensione non ammessa e quello di un file che non supera la verifica della firma. L'API restituisce rispettivamente `AGREEMENT_EXTENSION_INVALID` e `AGREEMENT_SIGNATURE_INVALID`. In entrambi i casi lo stato della pratica e i documenti archiviati restano invariati. Evidenza: test dei due rifiuti da produrre.
- `AC-03` (proposta, `uc-open-01`): dato un `Document` valido con `signingStep = 1` già presente per la pratica, quando `Partner Entity` invia di nuovo un accordo per la stessa fase, l'API restituisce `409` con `PRACTICE_STATE_INVALID` e non sovrascrive il documento. Evidenza: test di concorrenza e idempotenza da produrre dopo la decisione.

**Eventi di tracciamento**:

- Non è definito alcun evento di analisi di prodotto: nome, momento di emissione, canale e finalità sono da definire (`open.item-008` nel DR/SRS). Gli eventi di audit citati in `contracts.item-003` sono proposti, ma non ancora specificati.

**Riferimenti**:

- Diagramma di sequenza:

```mermaid
sequenceDiagram
    autonumber
    actor Entity as Partner Entity
    participant UI as Interfaccia web
    participant API as API di adesione
    participant Store as Agreement Storage
    participant DB as Practice Registry

    Entity->>UI: Seleziona il file e invia il modulo
    UI->>API: POST /practices/{onboardingId}/agreements (multipart/form-data)
    API->>API: Verifica il file e le condizioni per il caricamento
    alt File valido e pratica caricabile
        API->>Store: Salva il file riservato
        API->>DB: Registra Document (signingStep = 1) e porta Practice a PENDING
        API-->>UI: 201, documentId, status = PENDING
        UI-->>Entity: Mostra la conferma e lo stato PENDING
    else File non valido o oltre il limite (E1, E2, E4)
        API-->>UI: 400 con errore tipizzato
        UI-->>Entity: Mostra l'errore
    else Pratica fuori da REQUEST (E3) o invio ripetuto (A1, proposta)
        API-->>UI: 409 PRACTICE_STATE_INVALID
        UI-->>Entity: Mostra l'errore
    end
```

- Service Blueprint: citato nel PRD, ma non disponibile come documento consultabile (`references.service-blueprint`, `open.item-012`).
- Figma: non è disponibile un frame del flusso (`references.figma`, `open.item-012`).
- Componenti del DR/SRS: `solution.components.item-001` (elaborazione dell'accordo), `solution.components.item-002` (interfaccia web), `solution.components.item-003` (registro delle pratiche), `solution.components.item-004` (archivio degli accordi), `solution.components.item-005` (telemetria).
- Endpoint, OpenAPI e contratti dati: `contracts.item-001`, [bozza OpenAPI](../openapi.yaml): `uploadSignedAgreement` (`POST /practices/{onboardingId}/agreements`) e `getPractice` (`GET /practices/{onboardingId}`) per la lettura dello stato. Il contratto di persistenza (`contracts.item-002`) manca (`open.item-005`); quello di audit (`contracts.item-003`) è da specificare (`open.item-007`).
- Evidenze di validazione: [strategia di validazione nel DR/SRS](../design-review.md#validation-strategy--always), `validation.e2e` e `validation.contracts`. File di prova e test da aggiungere con il repository (`open.item-005`).

## Questioni aperte e propagazione

| ID           | Tipo                | Questione                                                                                               | Impatto                                         | Referente | Risoluzione / riferimento                                      |
| ------------ | ------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --------- | -------------------------------------------------------------- |
| `uc-open-01` | Decisione proposta  | Per un secondo invio valido nella stessa fase, restituire `200` in modo idempotente o respingere con `409`? | Determina `A1`, `AC-03` e `contracts.item-001`. | Product   | Da confermare. Il caso d'uso e la bozza OpenAPI propongono `409`. |
| `uc-open-02` | Lacuna del contratto | La bozza OpenAPI prevede `415` per un tipo di contenuto non supportato. Lo schema richiede `errorCode`, ma la bozza non assegna un codice a questa risposta. | Il rifiuto `415` non ha ancora un flusso di eccezione verificabile. | Da definire | [`contracts.item-001`](../openapi.yaml) |
