#!/usr/bin/env python3
"""
MD -> Medium-ready HTML converter (no deps).
Usage: python3 md_to_html.py input.md [output.html]
If output omitted, writes input.html alongside.
"""
import sys, re, html, pathlib

def md_to_html(md_text: str) -> str:
    lines = md_text.splitlines()
    out = []
    in_code = False
    code_lang = ""
    code_buf = []
    in_ul = False
    in_ol = False
    in_table = False
    table_head = []
    table_rows = []
    in_blockquote = False
    para = []

    def flush_para():
        if para:
            txt = " ".join(para).strip()
            if txt:
                out.append(f"<p>{inline(txt)}</p>")
            para.clear()

    def close_lists():
        nonlocal in_ul, in_ol
        if in_ul:
            out.append("</ul>")
            in_ul = False
        if in_ol:
            out.append("</ol>")
            in_ol = False

    def flush_table():
        nonlocal in_table, table_head, table_rows
        if in_table:
            if table_head:
                out.append("<table>")
                out.append("<thead><tr>" + "".join(f"<th>{inline(c.strip())}</th>" for c in table_head) + "</tr></thead>")
                out.append("<tbody>")
                for r in table_rows:
                    out.append("<tr>" + "".join(f"<td>{inline(c.strip())}</td>" for c in r) + "</tr>")
                out.append("</tbody></table>")
            table_head = []
            table_rows = []
            in_table = False

    def inline(t: str) -> str:
        t = html.escape(t, quote=False)
        # restore code spans first (escaped already, so reconstruct)
        # inline code `code`
        t = re.sub(r"`([^`]+)`", r"<code>\1</code>", t)
        t = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", t)
        t = re.sub(r"\*([^*]+)\*", r"<em>\1</em>", t)
        t = re.sub(r"\[([^\]]+)\]\((https?://[^)]+)\)", r'<a href="\2">\1</a>', t)
        return t

    for raw in lines:
        line = raw.rstrip()
        stripped = line.strip()
        # code fences
        if stripped.startswith("```"):
            flush_para(); close_lists(); flush_table()
            if not in_code:
                in_code = True
                code_lang = stripped[3:].strip()
                code_buf = []
            else:
                in_code = False
                code = "\n".join(code_buf)
                out.append(f'<pre><code class="language-{html.escape(code_lang)}">{html.escape(code)}</code></pre>')
            continue
        if in_code:
            code_buf.append(raw)
            continue
        if stripped == "":
            flush_para(); close_lists(); flush_table()
            if in_blockquote:
                out.append("</blockquote>")
                in_blockquote = False
            continue
        if stripped.startswith("---"):
            flush_para(); close_lists(); flush_table()
            out.append("<hr>")
            continue
        # headings
        m = re.match(r"^(#{1,6})\s+(.*)$", stripped)
        if m:
            flush_para(); close_lists(); flush_table()
            level = len(m.group(1))
            out.append(f"<h{level}>{inline(m.group(2))}</h{level}>")
            continue
        # table
        if stripped.startswith("|") and stripped.endswith("|"):
            flush_para(); close_lists()
            cells = [c for c in stripped.strip("|").split("|")]
            # separator row
            if all(re.match(r"^\s*:?-{3,}:?\s*$", c.strip()) for c in cells):
                continue
            if not in_table:
                in_table = True
                table_head = cells
            else:
                table_rows.append(cells)
            continue
        if in_table:
            flush_table()
        # blockquote
        if stripped.startswith(">"):
            flush_para(); close_lists()
            if not in_blockquote:
                out.append("<blockquote>")
                in_blockquote = True
            out.append(f"<p>{inline(stripped[1:].strip())}</p>")
            continue
        if in_blockquote and not stripped.startswith(">"):
            out.append("</blockquote>")
            in_blockquote = False
        # ordered list
        m = re.match(r"^\d+\.\s+(.*)$", stripped)
        if m:
            flush_para()
            if in_ul:
                out.append("</ul>"); in_ul = False
            if not in_ol:
                out.append("<ol>"); in_ol = True
            out.append(f"<li>{inline(m.group(1))}</li>")
            continue
        # unordered list
        m = re.match(r"^[-*]\s+(.*)$", stripped)
        if m:
            flush_para()
            if in_ol:
                out.append("</ol>"); in_ol = False
            if not in_ul:
                out.append("<ul>"); in_ul = True
            out.append(f"<li>{inline(m.group(1))}</li>")
            continue
        # normal para
        para.append(stripped)
    flush_para(); close_lists(); flush_table()
    if in_blockquote:
        out.append("</blockquote>")
    body = "\n".join(out)
    return f"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\">\n<title>Medium Article</title>\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<style>body{{font-family:Georgia,serif;max-width:780px;margin:40px auto;padding:0 20px;line-height:1.75;font-size:18px;color:#222}}pre{{background:#f6f8fa;padding:16px;overflow:auto;border-radius:8px}}code{{background:#f6f8fa;padding:2px 6px;border-radius:4px;font-size:15px}}table{{border-collapse:collapse;width:100%;margin:20px 0}}th,td{{border:1px solid #dfe2e5;padding:8px 12px;text-align:left;font-size:16px}}th{{background:#f6f8fa}}blockquote{{border-left:4px solid #e5e7eb;padding-left:16px;color:#555;margin:20px 0}}</style>\n</head><body>\n{body}\n</body></html>\n"

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python3 md_to_html.py input.md [output.html]")
        sys.exit(1)
    inp = pathlib.Path(sys.argv[1])
    outp = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else inp.with_suffix(".html")
    md = inp.read_text(encoding="utf-8")
    html_out = md_to_html(md)
    outp.write_text(html_out, encoding="utf-8")
    print(f"Wrote {outp}")
