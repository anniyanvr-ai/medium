# Medium Content System - Crouton Alpha

Central operating system for Medium: Storage Infra, AI Agents, Healthcare Hub, Fitness.

## Structure

```
articles/
  tech/               # Pillar 1: Storage & Distributed Systems
    drafts/
    published/
  fitness/            # Pillar 4: Fitness Experiments
    drafts/
    published/
  agent-ai/           # Pillar 2: AI Agents - Build in Public
    drafts/
    published/
  healthcare-hub/     # Pillar 3: Healthcare Hub + Digital Health
    drafts/
    published/
  templates/
  ideas-bank.md
  publishing-calendar.md
  seo-checklist.md
```

## Source Projects (already in repo)
- `../s3mover/` - MinIO -> MinIO / SeaweedFS mover. Resumable, date-filtered, dashboard.
- `../seaweedfs-cluster/` - Primary + DR deployment toolkit for SeaweedFS Enterprise.

## How to maintain in 20 mins/week

**Rule: ALWAYS keep MD + HTML pair for easy import**

```bash
# after editing a .md draft, regenerate HTML:
python3 articles/tools/md_to_html.py articles/tech/drafts/YYYY-MM-DD-slug.md
# or all:
for f in articles/*/drafts/*.md; do python3 articles/tools/md_to_html.py "$f"; done
```

Medium import: New Story → `...` → Import a story → upload the `.html` file. MD stays source of truth, HTML is generated.

1. Add ideas to `ideas-bank.md` (5/week)
2. Move 1 idea -> draft (copy template from `templates/`)
3. Write 1 article/week minimum, publish 2/week ideal
4. Monthly: Update 1 old post (new screenshots/data, retitle), link new <-> old
5. Quarterly: Review top 3 posts, double down on that pillar

## Start here
- `templates/` - copy-paste starters for all 4 pillars
- `ideas-bank.md` - pre-filled with 20+ ideas from your READMEs
- `publishing-calendar.md` - 30-day plan mapped to M/W/F