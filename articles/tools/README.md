# Tools - Medium Import Helper

From now on **every draft has MD + HTML pair** for easy import.

## Convert one file
```bash
python3 articles/tools/md_to_html.py articles/tech/drafts/YYYY-MM-DD-title.md
# creates YYYY-MM-DD-title.html next to it
```

## Convert all drafts
```bash
for f in articles/*/drafts/*.md; do python3 articles/tools/md_to_html.py "$f"; done
```

## Import to Medium

### Option A: HTML import (Keeps tables/code)
1. Medium → New Story → `...` menu (top right) → **Import a story**
2. Upload `YYYY-MM-DD-title.html`
3. Add cover image, subtitle, tags from MD header
4. Publish

### Option B: Copy-paste MD
1. Copy MD → paste into new story
2. Fix tables/code manually (HTML is faster)

## Convention
- MD = source of truth (edit this)
- HTML = generated, never edit manually → regenerate after MD changes
- When you move draft → published, move both files