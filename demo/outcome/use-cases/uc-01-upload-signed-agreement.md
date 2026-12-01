---
id: UC-01
status: ready
priority: Must
parent_dr: ../design-review.md
---

# `UC-01`: Caricamento dell'accordo firmato (fase 1)

Lo stato `ready` resta proposto, in attesa di conferma umana (voce `ready.use-cases` del [DR/SRS](../design-review.md#execution-readiness)). Il flusso descrive il comportamento previsto per il pilota; il contratto API è ancora in bozza.

**JTBD collegato**: [`JTBD-01`](../../prd.md#user-goals) — Aderire a CED caricando l'accordo firmato e portare la pratica in attesa di revisione senza aprire un ticket di assistenza.

**Attore primario**: Partner Entity. Il ruolo preciso (rappresentante o delegato) è da confermare: `open.item-003` del DR/SRS e `OQ-03` del PRD.

**Attori secondari**: non applicabile al flusso pilota. La revisione di back office e le notifiche successive al caricamento sono fuori perimetro.

**Fonte**: [PRD — CED Adhesion](../../prd.md#problem-statement) e [DR/SRS — CED Adhesion: signed agreement upload (pilot)](../design-review.md#use-case-index).

**Passaggio del Service Blueprint**: caricamento dell'accordo firmato da parte di Partner Entity, come descritto nel PRD. Il passaggio non è verificabile sul Blueprint: vedere `open.item-012` del DR/SRS.

**Entità di dominio**: `Practice`, `Document`, `Agreement template` e `Partner Entity`, come definite nel [modello di dominio del DR/SRS](../design-review.md#domain-model-and-glossary--always).

**Evento di avvio**: Partner Entity invia il modulo del portale di adesione CED dopo aver selezionato il file dell'accordo firmato.

**Precondizioni**:

- Si assume che esista già una `Practice` identificata da `onboardingId` nello stato proposto `REQUEST`; la creazione della pratica è fuori perimetro (`open.item-011`).
- Modello e versione dell'accordo, formati di firma ammessi, verifica della firma e dimensione massima non sono definitivi. CAdES è un'ipotesi, non un vincolo confermato (`open.item-001`, `open.item-002`, `open.item-006`, `open.item-010`).
- Non è ancora deciso se il pilota richieda l'autenticazione di Partner Entity (`open.item-004`).

**Flusso principale**:

1. Partner Entity seleziona il file dell'accordo firmato e lo invia dal modulo del portale.
2. L'interfaccia invia una richiesta `multipart/form-data` a `uploadSignedAgreement`: `onboardingId` è nel percorso e `file` nel corpo della richiesta.
3. L'API verifica l'estensione e la dimensione del file, il formato e la validità della firma e la corrispondenza del digest. L'esito positivo presuppone che la pratica sia in `REQUEST` e che non esista già un `Document` valido per la fase 1.
4. L'API registra un `Document` con `signingStep = 1`, associato alla pratica, e salva il file riservato nell'archivio degli accordi.
5. L'API porta la pratica da `REQUEST` a `PENDING`.
6. L'API risponde con `201`, `documentId` e `status = PENDING`.
7. L'interfaccia conferma il caricamento e mostra la pratica in `PENDING`.

**Flussi alternativi**:

- `A1`: se esiste già un `Document` valido con `signingStep = 1` per lo stesso `onboardingId`, la bozza OpenAPI prevede `PRACTICE_STATE_INVALID` senza sovrascrivere il documento né modificare la pratica. L'esito resta proposto (`uc-open-01`).

**Eccezioni e casi limite**:

- `E1`: il file ha un'estensione non ammessa. Errore: `AGREEMENT_EXTENSION_INVALID`.
- `E2`: la firma è malformata o non valida, il formato non è ammesso oppure il digest non corrisponde. Errore: `AGREEMENT_SIGNATURE_INVALID`.
- `E3`: la pratica non è in `REQUEST`, ad esempio è già in `PENDING`. Errore: `PRACTICE_STATE_INVALID`.
- `E4`: il file supera la dimensione massima del pilota, ancora da confermare (`open.item-010`). Errore: `AGREEMENT_FILE_TOO_LARGE`.

**Postcondizioni**:

- In caso di successo, il `Document` della fase 1 è associato alla `Practice`, il file è conservato nell'archivio e la pratica risulta `PENDING`.
- Per i rifiuti descritti in `A1` e `E1`–`E4`, la pratica e i documenti esistenti restano invariati e non viene salvato alcun nuovo file. Il campo `detail` dell'errore non contiene dati personali.

**Errori**:

La rappresentazione HTTP è definita nella bozza `contracts.item-001`.

- `AGREEMENT_EXTENSION_INVALID`: estensione non ammessa. L'API rifiuta il file senza modificare la pratica o l'archivio.
- `AGREEMENT_SIGNATURE_INVALID`: firma malformata o non valida, formato non ammesso o digest non corrispondente. L'API rifiuta il file senza modificare la pratica o l'archivio.
- `PRACTICE_STATE_INVALID`: pratica non in `REQUEST` oppure documento valido della fase 1 già presente (`A1`, esito proposto). L'API rifiuta il caricamento senza modificare la pratica o sovrascrivere il documento.
- `AGREEMENT_FILE_TOO_LARGE`: file oltre il limite configurato per il pilota. L'API rifiuta il file senza modificare la pratica o l'archivio.

**Criteri di accettazione**:

- `AC-01`: data una pratica in `REQUEST`, quando Partner Entity carica un accordo firmato valido entro il limite del pilota, allora l'API risponde `201` con `documentId` e `status = PENDING`, e la pratica risulta in `PENDING`. Evidenza: test end-to-end con file dimostrativo, da predisporre (`validation.e2e`).
- `AC-02`: data una pratica in `REQUEST`, verificare separatamente ciascun difetto su un file per il resto valido: estensione non ammessa → `AGREEMENT_EXTENSION_INVALID`; firma malformata o non valida, formato di firma non ammesso oppure digest non corrispondente → `AGREEMENT_SIGNATURE_INVALID`. In ogni prova lo stato della pratica e i documenti archiviati restano invariati. Evidenza: test negativi, da predisporre (`validation.e2e`).
- `AC-03`: data una pratica che ha già un `Document` valido con `signingStep = 1`, quando Partner Entity invia un altro accordo valido per la fase 1, allora l'API risponde `409` con `PRACTICE_STATE_INVALID` e il documento esistente non viene sovrascritto. Criterio proposto, subordinato a `uc-open-01`. Evidenza: test di reinvio, da predisporre (`validation.contracts`).

**Eventi di tracciamento**:

- Nessun evento di analisi di prodotto è definito: nome, attivazione, canale e finalità restano da specificare nel registro di tracciamento (`open.item-008`). Gli eventi di audit per i tentativi di caricamento e le transizioni di stato sono distinti e solo proposti (`contracts.item-003`, `open.item-007`).

**Riferimenti**:

- Diagramma di sequenza del flusso proposto:

```mermaid
sequenceDiagram
    autonumber
    actor Entity as Partner Entity
    participant UI as Portale di adesione CED
    participant API as API di adesione
    participant Store as Archivio degli accordi
    participant DB as Registro delle pratiche

    Entity->>UI: Seleziona e invia l'accordo firmato
    UI->>API: POST /practices/{onboardingId}/agreements (multipart)
    API->>API: Verifica estensione, dimensione, firma e digest
    API->>DB: Legge stato della pratica e presenza del documento di fase 1
    alt File non valido (E1, E2, E4)
        API-->>UI: 400 con errore tipizzato
        UI-->>Entity: Mostra il rifiuto
    else Pratica non in REQUEST o documento valido già presente (E3, A1)
        API-->>UI: 409 PRACTICE_STATE_INVALID
        UI-->>Entity: Mostra il rifiuto
    else File valido e pratica ammissibile
        API->>Store: Salva il file riservato
        API->>DB: Registra Document (signingStep = 1) e porta Practice in PENDING
        API-->>UI: 201 documentId, status = PENDING
        UI-->>Entity: Conferma il caricamento e mostra PENDING
    end
```

- Service Blueprint: citato nel PRD, ma senza collegamento (`references.service-blueprint`, `open.item-012`).
- Figma: nessun flusso o schermata forniti (`references.figma`, `open.item-012`).
- Componenti del [DR/SRS](../design-review.md#solution-design): `solution.components.item-001` (elaborazione dell'accordo), `solution.components.item-002` (interfaccia di caricamento), `solution.components.item-003` (registro delle pratiche), `solution.components.item-004` (archivio degli accordi), `solution.components.item-005` (telemetria).
- [Contratti](../design-review.md#data-contracts): `contracts.item-001` ([bozza OpenAPI](../openapi.yaml)), operazioni `uploadSignedAgreement` (`POST /practices/{onboardingId}/agreements`) e `getPractice` (`GET /practices/{onboardingId}`) per la lettura dello stato. `contracts.item-002` (persistenza) e `contracts.item-003` (audit) non sono ancora specificati.
- Evidenze di validazione: [strategia di validazione del DR/SRS](../design-review.md#execution-readiness), voci `validation.e2e` e `validation.contracts`. File dimostrativi ed esiti dei test non ancora disponibili (`open.item-005`).

## Questioni aperte e propagazione

Per le questioni trasversali si rimanda al [DR/SRS](../design-review.md#open-questions).

| ID | Tipo | Questione | Impatto | Responsabile | Risoluzione / riferimento |
| --- | --- | --- | --- | --- | --- |
| `uc-open-01` | Decisione proposta | Un nuovo caricamento valido per la fase 1 deve essere idempotente (`200`) o rifiutato (`409`)? | Determina `A1`, `AC-03` e la risposta OpenAPI. Una volta confermata, allineare il contratto, i test e il [backlog derivato](../tickets.md). | Product | Da decidere; la bozza OpenAPI prevede `409`. |
| `uc-open-02` | Lacuna del contratto | La bozza OpenAPI non assegna un codice semantico al `415` di `uploadSignedAgreement` né al `404` di `getPractice`. | I due esiti non hanno ancora un errore tipizzato né un criterio di accettazione nel caso d'uso. | Engineering (da confermare) | Da definire in `contracts.item-001`. |
