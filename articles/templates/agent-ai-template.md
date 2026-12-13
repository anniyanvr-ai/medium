# AI AGENT: I Built an Agent That {{Does X}} — Here's What Broke

Subtitle: Build-in-public, with logs and fixes

**Tags:** ai agents, llm, automation, devtools

---

## The Job I Wanted to Automate
{{Could be: watch SeaweedFS DR lag, triage s3mover failures, summarize health reports.}}

## First Version (naive prompt + tools)
{{What tools it had, prompt sketch.}}

## What Broke
{{3 specific failures with real logs / hallucinations.}}

## Fix 1: Guardrails
{{Validation, structured output, human-in-loop, sw-guard style checks.}}

## Fix 2: Memory & State
{{SQLite like s3mover? Vector store? Simple file?}}

## Final Architecture
{{Diagram description + code snippet.}}

## Benchmarks / Cost
{{Accuracy, latency, $/run.}}

## What I Learned About Agents in Infra
{{Punchline: agents need the same resumability as s3mover - durable state, retries, verify.}}

## Code
{{GitHub + demo.}}

---
SEO: Add architecture diagram, 1 failure screenshot, link to Tech pillar post.