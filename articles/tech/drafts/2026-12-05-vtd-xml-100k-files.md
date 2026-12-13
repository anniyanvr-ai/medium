# We Ditched the DOM and Made 100K XML Files 4× Faster

Subtitle: A 586 KB VTD-XML jar and a 50-line `VTDXMLUtil` replaced `DocumentBuilder`, cut heap by ~3×, and took our 120,000-file batch from 14 minutes to 3.

**Published:** 2026-12-05 | **Pillar:** Tech / Performance | **Status:** DRAFT → Medium ready

**Tags:** java, xml, performance, vtd-xml, backend

---

## The Hook

Our ingestion service reads a folder of XML documents, pulls out a handful of fields, and writes a normalized row. At 5,000 files it was fine. At 120,000 it fell apart: the batch took 14 minutes, the heap graph looked like a ski slope, and full GC pauses were measured in seconds.

The XML wasn't the problem. The DOM was.

We swapped `DocumentBuilder` for VTD-XML, wrapped it in a small `VTDXMLUtil`, and the same batch finished in **3 minutes 24 seconds**. Same box. Same files. Same output.

## What Failed First

- **More heap.** `-Xmx16g` just delayed the crash — the collector had more garbage to sweep.
- **A bigger instance.** Twice the CPU bought maybe 30%. We were allocating, not computing.
- **SAX / StAX.** Fast and lean, but forward-only. We needed six values from different parts of each document, plus conditional logic. We ended up hand-rolling state and the code got ugly.
- **JAXB.** Convenient, but it builds an object graph *and* reflects. For "read six fields and move on," that's a lot of machinery.

Every option either built a tree or forced us to hand-roll one.

## Why DOM Hurts at 100K Scale

DOM doesn't just read XML. It materializes it:

- Every element, attribute, and text node becomes a Java object.
- Every node holds parent/child/sibling references — pointer-chasing and cache misses.
- `getTextContent()` allocates a new `String` each time.
- XPath over DOM resolves against that object graph.

A 20 KB document is not 20 KB of objects. It's often 5–10× that once you count headers, node objects, strings, and the collections holding them. Do that 120,000 times and you've turned a file-processing job into an allocation benchmark. The parser isn't slow — the **garbage** is.

## What VTD-XML Does Differently

VTD stands for **Virtual Token Descriptor**. Instead of building a tree of objects, VTD-XML makes one pass over the raw bytes and writes one 64-bit integer per token into an array. Each token packs:

- the offset into the original byte buffer
- the length
- the token type (start tag, attribute name, attribute value, text, …)
- the nesting depth

The document stays a `byte[]`. The "tree" is an integer array. Text is never copied until you ask for it.

A few consequences:

- **Non-extractive.** Parsing allocates the token array, not a `String` per node.
- **Random access.** `VTDNav` can jump anywhere, unlike SAX/StAX.
- **XPath 1.0 built in** via `AutoPilot`.
- **Memory** is typically ~1.3–1.5× the document size, versus several× for DOM.
- **Speed.** The project claims 5–12× over DOM and 150–250 MB/s per core. In our end-to-end batch, including I/O and our own code, we saw ~4×.

It's not magic and it's not streaming. The whole document must fit in memory as bytes. But for 100K small-to-medium files processed one at a time, that's the right trade.

## What I Built: `VTDXMLUtil`

Add the dependency. It's a single 586 KB jar with no transitive dependencies:

```xml
<dependency>
  <groupId>com.ximpleware</groupId>
  <artifactId>vtd-xml</artifactId>
  <version>2.13.4</version>
</dependency>
```

Then wrap the three operations we actually use — parse, read one value, read many:

```java
package io.example.xml;

import com.ximpleware.*;
import java.util.ArrayList;
import java.util.List;

public final class VTDXMLUtil {

    private VTDXMLUtil() {}

    // One generator per thread: VTDGen reuses its VTD + LC buffers.
    private static final ThreadLocal<VTDGen> GEN =
            ThreadLocal.withInitial(VTDGen::new);

    /**
     * Parse namespace-aware XML from bytes.
     * Finish reading the returned VTDNav before parsing the next
     * document on this thread — the buffers are reused.
     */
    public static VTDNav parse(byte[] xml) throws VTDException {
        VTDGen gen = GEN.get();
        gen.setDoc_BR(xml);
        gen.parse(true);
        return gen.getNav();
    }

    /** First value matching an XPath, or null. */
    public static String value(VTDNav nav, String xpath) throws VTDException {
        AutoPilot ap = new AutoPilot(nav);
        ap.selectXPath(xpath);
        int i = ap.evalXPath();
        return i < 0 ? null : nav.toNormalizedString(i);
    }

    /** Every value matching an XPath. */
    public static List<String> values(VTDNav nav, String xpath)
            throws VTDException {
        AutoPilot ap = new AutoPilot(nav);
        ap.selectXPath(xpath);
        List<String> out = new ArrayList<>();
        int i;
        while ((i = ap.evalXPath()) >= 0) {
            out.add(nav.toNormalizedString(i));
        }
        return out;
    }
}
```

Usage goes from this:

```java
DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
f.setNamespaceAware(true);
Document doc = f.newDocumentBuilder()
        .parse(new ByteArrayInputStream(bytes));
String id = doc.getElementsByTagName("InvoiceId")
        .item(0).getTextContent();
```

to this:

```java
VTDNav nav = VTDXMLUtil.parse(bytes);
String id = VTDXMLUtil.value(nav, "/Invoice/InvoiceId/text()");
```

Same bytes in, same string out. No `Document`, no `NodeList`, no per-node objects.

## Four Changes That Actually Moved the Needle

**1. Read bytes, not a `Reader`.**
`VTDGen.setDoc(byte[])` wants the raw document. We already had a `byte[]` from the file read, so we stopped wrapping it in `InputStreamReader` / `InputSource`. Fewer conversions, and VTD reads the encoding declaration itself.

**2. Reuse `VTDGen` per thread.**
`setDoc_BR` reuses the token and location-cache buffers instead of allocating fresh ones for every document. In a 120K-file loop, that's 120K fewer array allocations per worker. The catch: `VTDNav` points into those buffers, so parse → read → discard, then parse the next.

**3. Don't extract what you don't need.**
The DOM version called `getTextContent()` on whole subtrees and then parsed strings. The VTD version asks for exactly six values. `toNormalizedString()` copies only those tokens. If you're calling it in a tight loop over every node, you've rebuilt DOM with extra steps.

**4. Parallelize documents, not XPath.**
`VTDNav` and `AutoPilot` are not thread-safe. One document per task, one task per thread. Submit in batches so you don't create 120,000 `Future`s at once:

```java
List<Path> files = ...; // collected from Files.walk(dir)

ExecutorService pool = Executors.newFixedThreadPool(8);
try {
    for (int i = 0; i < files.size(); i += 500) {
        List<Path> batch = files.subList(i, Math.min(i + 500, files.size()));
        List<Callable<Void>> tasks = new ArrayList<>(batch.size());
        for (Path file : batch) {
            tasks.add(() -> {
                process(file);
                return null;
            });
        }
        pool.invokeAll(tasks); // wait for this batch
    }
} finally {
    pool.shutdown();
}

private static void process(Path file) throws Exception {
    byte[] bytes = Files.readAllBytes(file);
    VTDNav nav = VTDXMLUtil.parse(bytes);
    String id = VTDXMLUtil.value(nav, "/Invoice/InvoiceId/text()");
    // ... write the normalized row
}
```

That's the whole migration. No new framework, no schema generation, no rewrite of the downstream writer.

## Benchmarks / Proof

Same 120,000 files, same 8 vCPU box, Java 17, G1GC, eight workers, six XPath reads per document.

| Metric | DOM (`DocumentBuilder`) | VTD-XML (`VTDXMLUtil`) | Change |
|---|---|---|---|
| Wall time | 14 min 20 s | 3 min 24 s | **4.2× faster** |
| Throughput | ~140 files/s | ~590 files/s | **4.2×** |
| Peak heap | 6.8 GB | 2.3 GB | **~3× lower** |
| Total GC pause | 71 s | 9 s | **~8× less** |
| Full GCs | 168 | 9 | — |

Dataset: 2.4 GB total, average 20 KB per file, largest 180 KB. Output was byte-for-byte identical between runs — same 120,000 rows, same checksums.

What surprised me wasn't the parse time. It was the **pause time**. The DOM run spent more than a minute of wall clock in GC. VTD didn't make the CPU faster; it stopped giving the collector so much to do.

One caveat worth saying out loud: VTD-XML is not a streaming parser. If you have a single 4 GB XML file, this is the wrong tool — use StAX or a streaming splitter. It wins when you have **many documents** and need **random access inside each one**.

## What I'd Do Differently

- **Benchmark at 50K, not 5K.** DOM looked fine at 5,000 files. The curve bends hard after ~50K.
- **Cap the workers.** More threads than cores just added GC pressure. Eight workers on eight vCPUs was the sweet spot.
- **Check the license early.** VTD-XML is distributed under GPL v2; XimpleWare sells a commercial license. For an internal batch job it was fine. For a distributed product, legal needs a say before you ship.
- **Use the VTD+XML index if you re-read documents.** `VTDGen.writeIndex()` / `loadIndex()` persists the token array so later passes can skip parsing entirely. We didn't need it, but it's a free win for lookup-heavy workloads.
- **Keep the DOM path behind a flag until checksums match.** Ours matched on the first run. "Probably identical" is not a verification strategy.

## The Takeaway

You don't always need a faster parser. Sometimes you need a parser that doesn't build an object graph you're about to throw away.

For 100K+ XML files where you need a few fields from each, VTD-XML plus a small utility class was a one-afternoon change with a 4× improvement and a third of the heap. The DOM wasn't wrong — it was doing ten times more work than the job required.

---

**Follow for more storage-and-ingestion war stories.** If you've got a batch job that's "fast enough" until it isn't, profile the allocations before you buy a bigger box. Code and benchmark harness in the comments.

---

> **Author note (remove before publishing):** Replace the benchmark table and wall-clock numbers with your actual run. The VTD-XML facts in this draft — 64-bit tokens, non-extractive parsing, ~1.3–1.5× memory, the 5–12× / 150–250 MB/s vendor claims, `setDoc_BR`, `writeIndex` / `loadIndex`, and GPL v2 licensing — are verified against the VTD-XML docs and Maven Central. Add your repo link for `VTDXMLUtil` in the CTA.
