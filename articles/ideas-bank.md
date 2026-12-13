# Ideas Bank

Add 2-3 new ideas per week. Status: [ ] idea, [→] drafting, [✓] published

## PILLAR 1: Tech / Storage & Infra - from `s3mover/` & `seaweedfs-cluster/`

### From s3mover (MinIO -> SeaweedFS mover)
- [ ] **I Migrated 2TB from MinIO to SeaweedFS Without 1 Byte Lost: s3mover Build Story** - hook from README: resumable, dashboard, kill -9 safe
- [ ] **S3 Has No Date Filter — So I Built One: How s3mover Lists 1,000 Keys at a Time Without OOM**
- [ ] **Why Your S3 Migration Crashes: MinIO Memory Spikes + SeaweedFS Folder Object Bug (keys ending in `/`)**
- [ ] **Hard-Killed at 35%, Resumed, and Verified Every MD5: How I Tested 6 Migration Scenarios**
- [ ] **Dashboard for 1M Objects: SQLite State, Token Buckets, and Verifying 100% Transferred Honestly**

### From seaweedfs-cluster (Primary + DR toolkit)
- [ ] **One YAML to Rule 2 Datacenters: Deploying SeaweedFS Enterprise Primary + DR From Inventory**
- [ ] **EC 6+3 vs 10+4: Why Your SeaweedFS Validator Fails EC Layout on Purpose (and How to Fix)**
- [ ] **Data Movement, Volume Tiering, and the E-08 Bug: When Killing All Workers Orphans Jobs**
- [ ] **postgres2 Filer Store: Visibility, SIGKILL Tests, and Insert Rates for 1M Files/Day at 10x Peak**
- [ ] **5 Tools That Keep SeaweedFS Alive Day-2: sw-canary, sw-guard, s3-reconcile, sw-failback**

### From the XML ingestion pipeline
- [→] **We Ditched the DOM and Made 100K XML Files 4× Faster** - DRAFT 2026-12-05 ✓ MD+HTML ready (`tech/drafts/2026-12-05-vtd-xml-100k-files.md`; VTD-XML + `VTDXMLUtil`; replace illustrative benchmark table with real run before publishing)

### From the Spring Boot boilerplate
- [→] **Spring Boot Boilerplate + htmx: CRUD Without a SPA** - DRAFT 2026-12-13 ✓ MD+HTML ready (`tech/drafts/2026-12-13-spring-boot-htmx-crud.md`; runnable example + Postman collection + Playwright/Cypress suites in `tech/examples/spring-boot-boilerplate-htmx/`)

## PILLAR 2: AI Agents

- [ ] **I Built an Agent That Watches DR Lag and Auto-Heals SeaweedFS (sw-guard as an AI Agent)**
- [→] **Agents Need Resumability Too: How s3mover's SQLite + Retry Logic Taught Me Agent Architecture** - DRAFT 2026-11-11 ✓ MD+HTML ready (claims checked vs `reports/enterprise/remediation/selfheal-*.json`)
- [ ] **My Agent Hallucinated My Infrastructure — Here's the Guardrail Stack That Fixed It (validate/render/verify)**
- [→] **Agentic AI Inside Epic's Flow: The Model Is the Easy Part** - DRAFT 2026-11-27 ✓ MD+HTML ready (`agent-ai/drafts/`; Epic FHIR sandbox, CDS Hooks, idempotent write-back)
- [→] **Jira Without API Tokens: Automating Ticket-to-Branch With an AI Browser** - DRAFT 2026-12-05 ✓ MD+HTML ready (`agent-ai/drafts/2026-12-05-egolite-jira-automation.md`; ego lite + `ego-browser` + git; sample repo + synthetic Jira lab in `egolite-jira-automation/` at the repo root; companion short (demo in text) + two-video analysis short alongside)
- [ ] **LangGraph vs CrewAI for Infra Ops: I Tested an Agent on 38 E2E Acceptance Tests**
- [ ] **Building an Agent to Explain s3mover Transfer Logs in Plain English for On-Call**
- [ ] **Multi-Agent DR Drill: Primary Agent, DR Agent, and Canary Agent Debate Failover**

## PILLAR 3: Healthcare Hub / Digital Health

- [ ] **Storing 1M Medical Files/Day on SeaweedFS: What the 1M/day Design Taught Me About DICOM at Scale**
- [ ] **I’m Building a Healthcare Hub: Apple Health + Whoop + Labs in One Secure S3 Store**
- [ ] **AI Triage Agent for Clinic Notes: Summarization with Audit Trail (Why I Chose Structured Output)**
- [ ] **HIPAA-Aware S3 for Healthcare: Encryption, postgres2 Metadata, and DR Failback for Patient Data**
- [ ] **From Fitness Tracker to Clinical Insight: Can a Dev’s Data Pipeline Work for Health Data?**

## PILLAR 4: Fitness

- [→] **Desk Dev, 12 Hours Sitting: I'm Walking 10K Steps for 30 Days (Day 1 Baseline)** - DRAFT 2026-11-13 ✓ MD+HTML ready (log via `fitness/tools/step_tracker.py`; Day 30 wrap still open)
- [ ] **I Built My Own Workout Logger Because Apps Suck — 3 Weeks of Running Data**
- [ ] **5K to 10K in 90 Days While Working Full-Time: Split, Sleep, and What Failed**
- [ ] **Sleep, Caffeine, and Coding Flow: Correlation My Whoop Data Found**

---
### Weekly Prompt
"If this were a series, what's Episode 2?" - Every idea above should spawn 2-4 follow-ups.