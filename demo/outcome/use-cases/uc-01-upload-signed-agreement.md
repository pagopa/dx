---
id: UC-01
status: ready
priority: Must
---

# `UC-01`: Caricare la convenzione firmata (passo 1)

**JTBD collegato**: [`JTBD-01`](../../prd.md#user-goals). Chi vuole aderire al CED carica la convenzione firmata e vede che la pratica è in attesa di verifica, senza aprire un ticket di assistenza.

**Attore principale**: Partner Entity. Resta da confermare chi effettua il caricamento: il rappresentante o un delegato ([`OQ-03` nel PRD](../../prd.md#open-points)).

**Attori secondari**: N/A — il CED Back Office interviene dopo il caricamento, fuori dal perimetro del pilota.

**Fonti**: [PRD — CED Adhesion](../../prd.md), [DR/SRS — CED Adhesion: signed agreement upload (pilot)](../design-review.md) e [bozza OpenAPI — CED Adhesion: Signed Agreement Upload API](../openapi.yaml). Il [DR/SRS](../design-review.md#readiness-gates--always) registra `ready` come proposta in attesa di conferma umana. Flussi, stati ed esiti API qui sotto descrivono il comportamento proposto per il pilota.

**Passo del Service Blueprint**: caricamento della convenzione firmata da parte di Partner Entity. Il PRD cita il blueprint senza fornire un link.

**Entità di dominio**: `Practice` (la pratica di adesione, con stati proposti `REQUEST` e `PENDING`), `Document` (la convenzione firmata, associata a una pratica e a un `signingStep`) e `Agreement template` (il modello della convenzione, la cui versione è da definire). I nomi seguono il [glossario del DR/SRS](../design-review.md#domain-model-and-glossary--always).

**Evento di avvio**: Partner Entity invia il modulo di caricamento dopo aver selezionato il file della convenzione firmata.

**Precondizioni**:

- Per il flusso principale si assume che esista già una pratica in `REQUEST`, con un `onboardingId` noto. La creazione della pratica è fuori dal perimetro del pilota (`open.item-011`).
- Restano da definire il modello e la versione della convenzione (`open.item-001`), i formati di firma ammessi (`open.item-002`), l'autenticazione (`open.item-004`), lo strumento di verifica della firma (`open.item-006`) e la dimensione massima del file (`open.item-010`). La bozza OpenAPI prevede che formato e limite siano configurabili. Le decisioni sono tracciate nel [DR/SRS](../design-review.md#open-questions-assumptions-decisions-and-change-propagation--always).

**Flusso principale**:

1. Partner Entity invia il file selezionato dal portale di adesione al CED.
2. L'interfaccia invia il file all'API con una richiesta `multipart/form-data`. L'`onboardingId` identifica la pratica nel percorso della richiesta.
3. L'API verifica l'estensione, il formato e la validità della firma e controlla il digest del file.
4. Se le verifiche passano, la pratica è in `REQUEST` e non ha già un documento valido per il passo 1, l'API salva il file nell'archivio riservato e registra il `Document` con `signingStep = 1`.
5. L'API porta la pratica in `PENDING` e risponde con `201`, `documentId` e `status = PENDING`.
6. Il portale conferma il caricamento e mostra che la pratica è in attesa di verifica (`PENDING`).

**Flussi alternativi**:

- `A1` — Se per lo stesso `onboardingId` esiste già un `Document` valido con `signingStep = 1`, la bozza OpenAPI prevede il rifiuto senza sovrascrittura, con l'errore `PRACTICE_STATE_INVALID`. La risposta al duplicato resta da confermare (`uc-open-01`).

**Eccezioni e casi limite**:

- `E1` — Il file ha un'estensione non ammessa: `AGREEMENT_EXTENSION_INVALID`.
- `E2` — La firma è malformata, non valida o in un formato non ammesso, oppure il digest non corrisponde: `AGREEMENT_SIGNATURE_INVALID`.
- `E3` — La pratica non è in `REQUEST`, per esempio perché è già in `PENDING`: `PRACTICE_STATE_INVALID`. Per un documento del passo 1 già presente si applica `A1`.
- `E4` — Il file supera il limite del pilota: `AGREEMENT_FILE_TOO_LARGE`. Il valore del limite resta da definire (`open.item-010`).

**Postcondizioni**:

- Se il caricamento riesce, il file riservato è in archivio, il `Document` con `signingStep = 1` è registrato e la pratica è in `PENDING`.
- Per i rifiuti descritti in `A1` ed `E1`–`E4`, la pratica e i documenti esistenti restano invariati e l'API non salva un nuovo file. Il campo `detail` dell'errore, se presente, non contiene dati personali.

**Errori**:

Il formato delle risposte è definito nella [bozza OpenAPI](../openapi.yaml).

- `AGREEMENT_EXTENSION_INVALID`: estensione non ammessa; l'API rifiuta il file senza salvarlo.
- `AGREEMENT_SIGNATURE_INVALID`: firma malformata o non valida, formato non ammesso o digest non corrispondente; l'API rifiuta il file senza salvarlo.
- `PRACTICE_STATE_INVALID`: pratica fuori da `REQUEST` o, secondo la proposta in `A1`, documento valido per il passo 1 già presente; l'API rifiuta il caricamento e lascia intatta la pratica, compresi i documenti esistenti.
- `AGREEMENT_FILE_TOO_LARGE`: file oltre il limite del pilota; l'API rifiuta il file senza salvarlo.

**Criteri di accettazione**:

- `AC-01` — Data una pratica in `REQUEST` e una convenzione firmata valida entro il limite del pilota, quando Partner Entity invia il file, la pratica passa in `PENDING` e l'API restituisce `documentId` e `status = PENDING`. Evidenza: TBD, test end-to-end con file di esempio.
- `AC-02` — Data una pratica in `REQUEST`, verificare separatamente il caricamento di un file con estensione non ammessa e quello di un file che non supera la verifica della firma o del digest. L'API restituisce rispettivamente `AGREEMENT_EXTENSION_INVALID` e `AGREEMENT_SIGNATURE_INVALID`; in entrambi i casi lo stato della pratica e i documenti salvati restano invariati. Evidenza: TBD, test dei casi di rifiuto.
- `AC-03` — Secondo la proposta in `A1`, se la pratica ha già un `Document` valido con `signingStep = 1`, un secondo caricamento valido per lo stesso passo riceve `409` con `PRACTICE_STATE_INVALID` e non sovrascrive il documento. Evidenza: TBD, test del caricamento duplicato dopo la decisione su `uc-open-01`.

**Eventi di tracking**:

- TBD — Product non ha ancora definito gli eventi di analisi del pilota (`open.item-008` nel [DR/SRS](../design-review.md#open-questions-assumptions-decisions-and-change-propagation--always)). Gli eventi di audit, distinti dal tracking di prodotto, sono proposti ma non specificati (`contracts.item-003`).

**Riferimenti**:

- Diagramma di sequenza del flusso proposto:

```mermaid
sequenceDiagram
    autonumber
    actor Entity as Partner Entity
    participant UI as Interfaccia di caricamento
    participant API as Adhesion API
    participant Store as Archivio delle convenzioni
    participant DB as Registro delle pratiche

    Entity->>UI: Invia la convenzione firmata
    UI->>API: POST /practices/{onboardingId}/agreements (multipart)
    API->>API: Verifica il file e i requisiti della pratica
    alt File non valido (E1, E2, E4)
        API-->>UI: 400 con errore tipizzato
        UI-->>Entity: Mostra l'errore
    else Pratica fuori da REQUEST o duplicato (E3, A1)
        API-->>UI: 409 PRACTICE_STATE_INVALID
        UI-->>Entity: Mostra l'errore
    else File valido e pratica in REQUEST senza duplicati
        API->>Store: Salva il file riservato
        API->>DB: Registra il Document con signingStep = 1 e porta la Practice in PENDING
        API-->>UI: 201 con documentId e status = PENDING
        UI-->>Entity: Conferma il caricamento e mostra PENDING
    end
```

- Service Blueprint: TBD — il PRD lo cita, ma non è disponibile un link al passo di caricamento (`open.item-012`).
- Figma: TBD — non è disponibile un frame del flusso di caricamento (`open.item-012`).
- Componenti di architettura: [elaborazione della convenzione, interfaccia web, registro delle pratiche, archivio e telemetria](../design-review.md#static-component-view--if-applicable) (`solution.components.item-001`–`solution.components.item-005`).
- Contratti: [bozza OpenAPI](../openapi.yaml) (`contracts.item-001`). `uploadSignedAgreement`: `POST /practices/{onboardingId}/agreements`. `getPractice`: `GET /practices/{onboardingId}`, per leggere lo stato della pratica.
- Evidenze di validazione: TBD — il [DR/SRS](../design-review.md#validation-strategy--always) propone test end-to-end e verifiche del contratto. File di esempio e test dipendono dalla creazione del repository (`open.item-005`).

## Questioni aperte e modifiche da propagare

| ID | Tipo | Questione | Impatto | Responsabile | Risoluzione / riferimento |
|---|---|---|---|---|---|
| `uc-open-01` | Decisione proposta | Un secondo caricamento valido per il passo 1 deve restituire `200` in modo idempotente o essere rifiutato con `409`? | Determina `A1`, `AC-03` e la risposta API. | Product | TBD — la [bozza OpenAPI](../openapi.yaml) propone `409` senza sovrascrittura. |
| `uc-open-02` | Questione aperta | Quale `errorCode` restituisce l'upload quando il tipo di contenuto non è supportato? La bozza prevede `415` senza definirne il codice. | Il contratto richiede `errorCode`, ma non consente ancora di verificare la risposta `415`. | Engineering (responsabile del contratto, da confermare) | TBD — [bozza OpenAPI](../openapi.yaml). |
| `uc-open-03` | Questione aperta | Come risponde l'API a un valore di `signingStep` maggiore di `1`? Il pilota accetta solo il passo 1, ma lo schema ammette valori più alti. | Manca un esito verificabile per un passo di firma fuori perimetro. | Engineering (responsabile del contratto, da confermare) | TBD — [bozza OpenAPI](../openapi.yaml). |
