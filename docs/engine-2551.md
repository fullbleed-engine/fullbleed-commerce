# Commerce renderer update: 0.1.8

Commerce 0.1.8 uses published `fullbleed@0.9.6` and engine 2.5.51 for browser
generation and the optional server renderer. Saved HTML/CSS and the existing
template format remain unchanged. The Pro 0.1.2 archive is byte-for-byte unchanged.

Install the [free preview ZIP](https://github.com/fullbleed-engine/fullbleed-commerce/releases/download/v0.1.8/fullbleed-commerce-0.1.8.zip)
on a staging store, then preview your own templates before updating a live store.
The release remains an evaluation preview. It does not establish WordPress.org
publication, Shopify production deployment or a live paid service.

## Existing document results

The retained comparison contains 180 synthetic pagination documents plus the
frozen saved-template fixture. All 181 PDFs are byte-for-byte identical between
engine 2.5.22 and 2.5.51 on Windows. The qualified Linux run produces the same
181 PDFs. Independent readers also compare text, page membership and geometry.
This is evidence for these documents, not a claim about every template.

The saved template keeps its original HTML/CSS and previous checksums; the new
engine checksum was approved only after comparing the actual PDFs. Its old
pagination rules remain authoritative. Current built-in long-order templates
keep totals and closing content together. The two-page care appendix retains
the expected 1.1, 1.2 and 2.1 section numbering.

## Verified workflows

The [qualified CI run](https://github.com/fullbleed-engine/fullbleed-commerce/actions/runs/47541210626)
checks the exact source `81e3c9a9f79fe52d3db82577df9c0ec7cfa4b448`:

- 68 shared Node tests and strict WordPress Plugin Check.
- 46 WordPress authorization checks and 87 editor/PDF checks across Chrome,
  Firefox and WebKit, including actual custom-template downloads.
- 46 upgrade checks across HPOS and legacy order storage, starting with the
  public 0.1.7 ZIP and retaining saved templates and automation settings.
- 1,260 pagination checks and seven numbered-template checks.
- 168 WooCommerce automation checks and 76 customer-download checks across
  both storage modes, using the packaged free and Pro plugins.
- 72 deployment checks through real local TLS and private SMTP. Four synthetic
  messages arrive, including queued attachments and delivery after a renderer
  outage; pending jobs reach zero and temporary attachments are cleaned up.
- 19 server-app checks, 32 synthetic authenticated-plan browser checks, and
  container recovery/rendering checks. A finite workload submits 24 jobs across
  four synthetic stores with at most two renders at once, under 0.5 CPU and
  512 MiB. HTTP health checks report no errors during that fixture.

These checks use published packages and prebuilt binaries. No native compilation
ran. The container workload does not establish production capacity. Private SMTP
receipt does not establish delivery to external inboxes, and stubbed Shopify APIs
do not establish live billing. The separate intermittent native-process issue
is not claimed fixed by this renderer update.

The [release report](release-018-verification.json) and
[permanent evidence archive](https://github.com/fullbleed-engine/fullbleed-commerce/releases/download/v0.1.8/commerce-0.1.8-verification.zip)
retain package hashes, PDF bytes, screenshots and detailed check records.

## Reproduce the renderer checks

With Node 26.10.0 and Python 3.11, install only published packages:

```sh
npm ci --ignore-scripts
python -m pip install --only-binary=:all: pypdf==6.1.1
npm run build
npm test
node tools/render-pagination.mjs
python tools/check-pagination.py
node tools/render-template-counters.mjs
python tools/check-template-counters.py
```

The manual `plugin-directory.yml` workflow also checks WordPress, three browser
engines, packaged automation and the container. It requires the shipped Linux
filesystem binding and has no native-build fallback.
