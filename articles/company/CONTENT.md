# Content Pillars

## Frequency Target: 2-3 posts/week

### Pillar 1: Tech / Storage & Infra (40%) - `tech/`
Your existing repos = goldmine.

**Angles:**
- Build in public: "I built s3mover to migrate 2TB without OOM"
- Deep dive: architecture, failure modes, benchmarks
- Ops: SeaweedFS Primary+DR, EC 6+3, Data Movement, tiering, postgres2 filer

**Series:**
- s3mover: Resumable S3 migrations that don't lose data
- seaweedfs-cluster: From validate -> render -> deploy -> DR canary

**Sources:** `../s3mover/README.md`, `../seaweedfs-cluster/README.md`, `../s3mover/docs/TEST_REPORT.md`

### Pillar 2: AI Agents (25%) - `agent-ai/`
Build in public. Less theory, more what you actually shipped.

**Angles:**
- Agents for devops / infra (your seaweedfs-cluster is perfect use case)
- Agent memory, tool use, MCP, multi-agent workflows
- Failures: why agents hallucinate on infra tasks, how you fixed with guardrails
- Benchmarks: LangGraph vs CrewAI vs AutoGen vs raw function calling

**Series ideas:**
- "I replaced manual swctl checks with an agent - what broke?"
- "Agent that watches SeaweedFS DR lag and auto-heals (sw-guard as agent)"
- "Building an AI agent to review s3mover transfer logs"

### Pillar 3: Healthcare Hub (20%) - `healthcare-hub/`
Intersection of your tech + fitness + AI.

**Angles:**
- Digital health infra: HIPAA-aware storage, S3 + SeaweedFS for medical imaging, DICOM, patient data
- AI for healthcare: triage agents, report summarization, clinical note agents
- Fitness x Health: Apple Health / Whoop / Garmin data + AI coaching
- Healthcare Hub product: your own build-in-public for a health data app

**Series ideas:**
- "Storing 1M medical files/day on SeaweedFS - what I learned from 1M/day design"
- "I built a Healthcare Hub to unify Apple Health + Whoop + lab reports"

### Pillar 4: Fitness (15%) - `fitness/`
Accountability + experiments. Keep personal, data-driven.

**Angles:**
- 30/60/90 day experiments: steps, lifts, run, sleep
- Tech-assisted fitness: code to track workouts, spreadsheets, AI coach
- Mistakes and lessons for busy devs

**Series ideas:**
- "Dev at desk 12h/day: My 5K to 10K in 90 days with data"
- "I coded my own workout tracker because apps sucked"
