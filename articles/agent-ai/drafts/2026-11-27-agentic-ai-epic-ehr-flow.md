# Agentic AI Inside Epic's Flow: The Model Is the Easy Part

Subtitle: I wired an agent into Epic's FHIR sandbox. It was fast, fluent, and useless — until I stopped building a chatbot and started building for the chart.

**Published:** 2026-11-27 | **Pillar:** AI Agents × Healthcare Hub | **Status:** DRAFT → Medium ready

**Tags:** ai agents, healthcare, epic ehr, fhir, digital health

---

## The Demo That Fooled Me

I built a triage and note-drafting agent for my healthcare hub. Synthetic encounter in, clean SOAP note out, six seconds, every time. I was proud of it.

Then I showed it to a friend who does Epic build for a living. He watched the whole demo, nodded, and asked one question:

> "Where does the clinician see it?"

I said, "In my app."

He said, "Then it doesn't exist."

That sentence cost me three weeks and saved the project.

Here is the thing I had to internalize: in Epic, **the chart is the workflow**. An agent that lives in a separate tab is a demo. An agent that appears inside the encounter, with the right patient context, scoped to what it may read, writing back to a place a clinician can sign or reject — that is a product.

Almost none of that is the model.

**What this post is:** what I learned building against Epic's public FHIR sandbox and the open.epic specifications, as of November 2026.

**What this post is not:** a claim that I have a live health-system deployment. I don't. Activation is per customer, and no blog post shortcuts it. No PHI appears here — sandbox and synthetic data only. This is an engineering post, not clinical or compliance advice.

---

## First, the Map: Epic Is Not One API

Before you design an agent, you have to know which door you are walking through. Epic exposes several, and they are not interchangeable.

| Surface | What it is for | What it means for an agent |
|---|---|---|
| FHIR R4 REST | Read and some writes of structured clinical data | The default. Over 640 endpoints in Epic's catalog. Read is broad, write is narrow and resource-specific. |
| SMART on FHIR | OAuth 2.0 launch inside Epic or MyChart | How the agent gets identity and scopes. Backend Services for server-to-server. |
| CDS Hooks | Real-time, clinician-facing decision support inside a workflow step | How the agent shows up at the moment of care. Cards, suggestions, app links. |
| Bulk FHIR | Group export for analytics | Population work, not encounter work. Wrong tool for a live agent. |
| HL7v2 | Real-time events: admits, results, orders | Notifications and triggers. Not decision support. |
| MCP / Agent Factory connectors | Agent-to-Epic tool connections | Pilots through end of 2026, general availability planned Q1 2027. Read first; write not announced. |

Two details from Epic's own developer docs that changed my design:

1. **CDS Hooks is only for real-time, clinician-facing decision support.** If your service never returns clinician-facing content, you are using the wrong interface. Use an event-based interface for notifications, and FHIRcast for context sync.
2. **Writes are the narrow part.** `DocumentReference.Create` for notes, `Observation.Create`, `Condition.Create`, and unsigned orders via CDS Hooks. Delete is generally unavailable. Design for append and amend.

The API is the door. The flow is the building. Most agent demos get through the door and never enter the building.

---

## The Flow I Actually Had to Design

This is the sequence that finally worked. Every step exists because skipping it broke something.

1. **Trigger inside the encounter.** A CDS Hook fires during the clinician's workflow — not a cron job, not a chat window.
2. **Context from Epic, not from the model.** Patient and encounter identifiers come from the launch or hook context. The model never resolves who the patient is.
3. **Deterministic context assembly.** Dedupe resources, sort by date, cap the token budget, drop what the use case does not need. This is ordinary code, and it should stay ordinary code.
4. **Draft as structured data.** The model returns JSON with a citation — a resource ID — for every claim, not a paragraph of prose.
5. **Validate before anyone sees it.** Schema check, citation check, and a hard rule: no source, no sentence.
6. **Present in the chart.** A CDS card with a suggestion, or a SMART app link when the clinician needs to edit.
7. **Human signs.** The agent proposes. The clinician disposes.
8. **Write back.** `DocumentReference.Create` for the note. Append or amend, never delete.
9. **Verify by reading back.** Fetch the created resource, store its ID, write the audit row. Do not trust the create response alone.

In one picture:

```
[Encounter in Epic]
      |
      v
[CDS Hook: patient-view / encounter-start]
      |
      +--> prefetch: Patient, Encounter, Condition, Observation,
      |              MedicationRequest, AllergyIntolerance, DocumentReference
      v
[context builder: dedupe -> date sort -> token cap]
      |
      v
[LLM draft: structured JSON, one citation per claim]
      |
      v
[validator: schema + every claim has a source] --fail--> {"cards": []}
      |
      v
[CDS card in the chart] --> [clinician reviews / signs]
      |
      v
[DocumentReference.Create] --> [read-back verify] --> [audit log]
```

Notice how little of that diagram is the model. One box out of nine.

---

## What Broke

Three failures, one root cause.

### Failure 1: The agent lived outside the chart

My first version had a beautiful web UI. Clinicians do not alt-tab during a visit. Adoption was zero, and it had nothing to do with output quality.

Worse, I had built a notification service and called it decision support. Epic's docs are blunt about this: CDS Hooks should trigger real-time, clinician-facing content. If your service never returns clinician-facing content, it is the wrong interface. I was firing a hook, doing work in the background, and returning nothing useful — which is a notification with extra steps.

**Fix:** return a card with a concrete suggestion, and only launch the full SMART app when the clinician actually needs to edit something. Epic's own guidance is that suggestions are less disruptive than app launches. Use the lighter surface first.

### Failure 2: The model picked the patient

I asked it to "pull the latest labs for John Smith." There were two John Smiths. The agent picked one, confidently, and summarized the wrong chart.

This is the failure that should scare you. It is not a hallucination in the text. It is a hallucination in the identity layer, and every downstream sentence inherits it.

**Fix:** the patient ID comes from Epic's launch context, full stop. If you genuinely need matching, use `Patient.$match` with deterministic demographics, and still require a human to confirm. Scope the token to one patient and one encounter, keep it short-lived, and re-check authorization before any consequential operation.

The prompt is not an identity provider.

### Failure 3: It wrote twice, then could not take it back

A write timed out. The retry succeeded. Now the chart had two nearly identical notes.

FHIR `create` is not idempotent, and Epic generally does not give you delete. So the duplicate is not an error you clean up — it is a duplicate in a medical record.

**Fix:** an idempotency key derived from encounter, template version, and a hash of the input resource versions. Store it in `DocumentReference.identifier`, check before create, and make amendments append-only. On retry, search by key first. If it exists, return the existing ID instead of creating another.

### The root cause

I kept optimizing the model. The model was never the failure.

The failure was the transaction around it: who is the patient, what may I read, where does the output land, who signs it, and how do I prove it happened. Those are five ordinary engineering questions, and every one of them outranks "which model."

---

## The Fix: Five Rules That Made It Useful

**1. Identity comes from the launch context, never the prompt.**
Patient and encounter IDs are inputs from Epic. The model may describe them; it may not decide them.

**2. Read narrowly, per action.**
SMART Backend Services with the narrowest scopes that still support the use case. Short-lived tokens. A per-action authorization check before anything consequential. Log every read with a reason, so you can answer "why did it look at that record."

**3. Write into the flow, not around it.**
`DocumentReference.Create` for notes. CDS Hooks unsigned orders when the agent proposes an order. Append and amend, never delete. If the output cannot land where the clinician already works, it did not happen.

**4. Every sentence carries a source.**
Structured JSON, one citation per claim. The validator drops uncited sentences. If nothing survives validation, return an empty card set. Silence is a valid, professional answer.

**5. Idempotent by construction.**
Key, check-before-create, read-back verify, audit row. The same discipline I use in my storage mover: never report done until an independent check says done.

Here is the shape that finally worked, simplified:

```python
# cds_hooks.py — the handler, stripped down
def handle_patient_view(hook: dict) -> dict:
    ctx = hook["context"]
    patient_id = ctx["patientId"]        # from Epic, not from the model
    encounter_id = ctx.get("encounterId")

    bundle = prefetch(ctx)               # Patient, Condition, Observation, Meds, Allergies, Notes
    facts = build_facts(bundle)          # deterministic: dedupe, date sort, token cap

    draft = llm_draft(facts, schema=DraftNote)   # JSON, one citation per claim
    draft = drop_uncited(draft, facts)           # no source -> no sentence

    if not draft.sections:
        return {"cards": []}                     # silence beats confident noise

    return {
        "cards": [{
            "uuid": stable_uuid(encounter_id, draft.template_version),
            "summary": draft.headline,
            "indicator": "info",
            "detail": draft.markdown,
            "source": {"label": "Healthcare Hub"},
            "links": [{
                "label": "Review draft",
                "url": draft.smart_link,
                "type": "smart",
            }],
        }]
    }
```

And the write path, where most of the real safety lives:

```python
def write_note(draft, patient_id, encounter_id):
    key = idem_key(encounter_id, draft.template_version, draft.input_versions)

    existing = fhir.search("DocumentReference", identifier=key)
    if existing:                        # retry after a timeout: do not create twice
        return existing[0]["id"]

    created = fhir.create("DocumentReference", {
        "resourceType": "DocumentReference",
        "status": "current",
        "identifier": [{
            "system": "https://hub.example/note-key",
            "value": key,
        }],
        "subject": {"reference": f"Patient/{patient_id}"},
        "context": {"encounter": [{"reference": f"Encounter/{encounter_id}"}]},
        "type": {"text": "AI-assisted triage draft"},
        "description": "AI draft - requires clinician review",
        "content": [{
            "attachment": {
                "contentType": "text/plain",
                "data": b64(draft.text),
            }
        }],
    })

    readback = fhir.read("DocumentReference", created["id"])   # verify, do not assume
    audit(patient_id, encounter_id, key, readback["id"])
    return readback["id"]
```

Two caveats before you copy this. Field names and supported writes vary by API version and profile, so check the specific Epic on FHIR specification for the resource you are using. And `context.encounter` is R4; older versions differ.

---

## The Latency Budget

CDS Hooks is a synchronous, in-workflow experience. The clinician is mid-encounter. If you make them wait, you have already lost, even if the output is perfect.

These are the budgets I designed to, not measured production numbers:

| Stage | Budget | Why |
|---|---|---|
| Prefetch | 600 ms | Parallel resource reads, narrow search parameters |
| Context build | 150 ms | Local CPU work, no network |
| Model draft | 1,200 ms | Small context, structured output, capped tokens |
| Validate | 80 ms | Schema and citation checks |
| Total p50 | ~2 s | Fast enough to stay in the flow |
| Total p95 | ~4 s | Beyond this, return a link to an async draft instead of blocking |

The design rule that matters: **anything slower than a few seconds becomes an asynchronous draft with a link**, not a spinner in the encounter. A slow correct answer delivered at the wrong moment is still a wrong answer.

On cost: per-encounter spend is dominated by how much of the chart you drag into the prompt, not by the model you pick. Cap the context, cite what you use, and drop the rest. That is cheaper and safer at the same time.

---

## What MCP Changes, and What It Does Not

As of November 2026, the Epic agent story is moving fast:

- open.epic now has an **MCP server** so an AI client can search and interpret Epic's own specs, playbooks, and FAQs.
- Epic introduced **Connectors** in October 2026, letting its own agents reach third-party tools.
- Epic plans to let **external AI agents retrieve EHR data over MCP by Q1 2027**, with developer connectors discoverable in Epic Showroom from March 2027.
- **Write-through-MCP has not been announced.** Read is the announced path.
- MCP starts with USCDI v5 data and adds tools over time; it is not all 640+ FHIR APIs on day one.

| What MCP changes | What MCP does not change |
|---|---|
| Transport: tool calls instead of hand-rolled REST | Who the agent acts for |
| Discovery: an agent can find available tools | Which scopes it actually has |
| Time to a first working call in sandbox | Per-action authorization |
| How connectors get distributed | Where the output lands in the chart |
| | Who signs, and who is accountable |
| | Whether a health system turns you on |

That last row is the one people underestimate. Epic's own executives describe the model plainly: Epic supplies the technology, and patients and health systems decide which applications connect. MCP makes the agent easier to connect. It does not make the agent safe to trust.

The flow is still the product.

---

## Checklist for Teams Starting Monday

1. **Pick a use case where a mistake costs money, not safety.** Eligibility checks, prior-auth status, denial triage, note drafting with sign-off. Earn the clinical use case.
2. **Confirm API access in writing.** Which APIs, which scopes, which environment, and who at the health system owns the activation.
3. **Decide who the agent logs in as before the pilot**, not after compliance asks.
4. **Get launch context working before you touch a model.** If patient identity is not solved, nothing downstream matters.
5. **Build write-back and read-back verification on day one.** Not week six, when the demo is already impressive.
6. **Log every read and write with a reason.** The first legal question ends deployments that cannot answer it.
7. **Build the no-card path.** Returning nothing is a feature. A confident wrong card is a liability.
8. **Never send PHI to a model without a BAA and a data path you can defend.** Sandbox first, always.

---

## What I Learned

I came into this thinking the hard part would be clinical reasoning. It was not. The hard part was the same hard part as my infra agent: durable state, narrow permissions, independent verification, and honest exit codes.

The difference is the blast radius. When my SeaweedFS agent said "done" and was wrong, I re-ran a job. When a clinical agent says "done" and is wrong, the sentence becomes part of a medical record.

That is the whole argument for building agents like storage movers. Page the work. Checkpoint the state. Verify with something other than the model's own summary. And never let the model be the one who decides who the patient is.

The model is the easy part. The flow is the job.

If you have shipped an agent into Epic — or tried and got stuck at activation — I want to hear where it broke. Especially the boring parts: scopes, patient matching, write-back. Those are the stories that actually help the next team.

---

## Code and References

- Epic on FHIR developer docs: [fhir.epic.com](https://fhir.epic.com/)
- open.epic developer program and interface catalog: [open.epic.com](https://open.epic.com/)
- CDS Hooks specification: [cds-hooks.hl7.org](https://cds-hooks.hl7.org/)
- SMART App Launch and Backend Services: [docs.smarthealthit.org](https://docs.smarthealthit.org/)
- Epic's clinical decision support and AI validation playbooks live under the open.epic documentation set — read them before you design the card.

Related posts in this series:

- [Agents Need Resumability Too: What s3mover Taught Me About Building Reliable Agents](https://medium.com/)
- [I Migrated 2TB from MinIO to SeaweedFS Without 1 Byte Lost](https://medium.com/)
- Building a Healthcare Hub: Apple Health, Whoop, and Labs in One Secure Store (upcoming)

---

**Before publishing:**
- Replace both `https://medium.com/` placeholders with the real post URLs (resumability + 2TB migration).
- Swap the latency table for your actual sandbox logs, or keep the "designed to" framing.
- Medium does not render tables natively; after the HTML import, check the three tables and convert them to images if they flatten.
- Add two screenshots: the CDS card rendered in the sandbox, and a `DocumentReference` read-back with the audit row.
- Cover image: `2026-11-27-agentic-ai-epic-ehr-flow-cover.png` (1200x800, 3:2). A 1200x630 wide crop for LinkedIn/X is next to it as `-cover-wide.png`. Nine pipeline steps, one amber: the model is one box out of nine.
- Alternate titles: "The Chart Is the Workflow: Agentic AI in Epic, Minus the Hype" · "I Built an Agent for Epic. The Model Was the Least Important Part."
- Final check: no PHI, no real patient names, no customer identifiers, and every Epic claim still true on the publish date.
