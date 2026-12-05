=== Fullbleed Commerce ===
Contributors: kfinkelstein
Donate link: https://github.com/sponsors/krflol
Tags: pdf, woocommerce, packing slips, order documents
Requires at least: 6.5
Tested up to: 7.1
Requires PHP: 7.4
Stable tag: 0.1.8
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Designed order summaries and packing slips, generated in the merchant's browser with Fullbleed.

== Description ==

Create an order summary or packing slip directly from WooCommerce Orders. Choose A4 or US Letter, an accent color, and a closing note. The bundled Fullbleed WebAssembly engine creates a downloadable PDF with embedded fonts.

Customize layouts with the included visual editor or paste your own static HTML and CSS. Insert order fields and repeating item rows, upload an embedded PNG/JPEG logo, and preview a real PDF before saving. Each document type has its own template. Import/export JSON backups or reset to the built-in design. Saved templates are private store options; order data and PDFs are not saved.

No external account, quota, watermark, telemetry, or cloud renderer. The plugin serves its own JavaScript, WebAssembly and fonts from your WordPress site. Order information is read through an authenticated, permission-checked WordPress endpoint and rendered in the authorized user's browser. The plugin does not store generated PDFs.

This is a preview for evaluation on staging stores. Order summaries are not fiscal invoices. Refunded orders and automatic email attachments are not supported. Browser document limits are 250 line items, 30 pages, and 30 seconds per render. Non-Latin text can require additional fonts not exposed by this preview; a missing-glyph error prevents delivery of incomplete PDFs.

== Installation ==

1. Install and activate WooCommerce.
2. Upload the Fullbleed Commerce ZIP using Plugins > Add New > Upload Plugin.
3. Activate it, then open WooCommerce > Fullbleed documents.
4. Enter an order ID, or use Create Fullbleed PDF on an order edit screen.

== Frequently Asked Questions ==

= Does customer information leave my store? =
This plugin sends no data to Fullbleed. It reads an order from your store in the authenticated admin browser and creates the PDF there. Downloads remain on the user's device.

= Does it require Node.js on my WordPress hosting? =
No. The browser runs the bundled WebAssembly renderer. Node.js is only used to build this plugin from source.

= Can I use it with HPOS? =
The plugin uses WooCommerce order APIs, not direct post or database queries. See the release verification record for the HPOS and legacy configurations actually tested.

= Where is the source? =
The ZIP includes a source/ directory with src/admin.js, src/browser-worker.js, tools/build.mjs and package-lock.json. From that source directory, run npm ci --ignore-scripts and npm run build with Node.js 26.10.0 or newer. See source/README.txt for copying the rebuilt assets. Fullbleed's engine source is https://github.com/fullbleed-engine/fullbleed-official and its Node integration is https://github.com/fullbleed-engine/fullbleed-node. Build metadata and license notices ship under assets/generated/.

== Screenshots ==

1. Create an order summary or packing slip from a WooCommerce order. Choose paper size, an accent color and a closing note; download the PDF generated in your browser.
2. Customize a template in the included visual editor. Select text and blocks, adjust their styling, and save a separate design for each document type.
3. Paste static HTML and print CSS, insert order fields, and preview the actual PDF before saving. The visual editor and source editor work on the same template.
4. Actual one-page order summary from the free Studio design, with embedded fonts and WooCommerce's original totals. All names, addresses and order data are fictional.

== Changelog ==

= 0.1.8 =
* Update the bundled Fullbleed renderer to 2.5.51 through the published Node 0.9.6 package.
* Preserve saved template HTML/CSS, local browser generation, and compatibility with Pro 0.1.2.
* Retain the visual typography controls introduced in 0.1.7. Review the PDF preview when upgrading an engine.

= 0.1.7 =
* Show the selected element's actual font, point size, weight and color in the visual editor, including styles inherited from template CSS.
* Preserve original print CSS when selecting elements. Undo, redo and clearing visual overrides restore the underlying typography.
* Keep element selection working after switching between Visual and HTML / CSS editing.
* Keep the Fullbleed 2.5.22 renderer, saved templates and compatible Pro 0.1.2 add-on.

= 0.1.6 =
* Update the bundled Fullbleed engine to 2.5.22. Custom numbered sections now restart their step counters correctly when a new section begins.
* Retain saved template HTML/CSS and local browser generation. Review your PDF preview after updating because corrected layout can change document appearance.
* Compatible with the unchanged Fullbleed Commerce Pro 0.1.2 add-on.

= 0.1.5 =
* Serve visual editor icons from the installed plugin and remove the external stylesheet fallback. Template editing and PDF downloads are verified with off-site requests blocked.
* Include the icon font license and reproducible build inputs. The PDF engine and saved templates are unchanged.

= 0.1.4 =
* Load the visual editor's bundled fonts correctly in WordPress Playground, including variable Inter weights and italic DM Serif Display.
* Keep typography values and unit menus readable in the style panel.
* PDF rendering, saved template content and the bundled Fullbleed 2.5.8 engine are unchanged.

= 0.1.3 =
* Update the bundled renderer to Fullbleed 2.5.8, including compact embedded fonts and corrected family selection. Saved template HTML/CSS is retained; PDF bytes can change with the engine update.
* Compatible with Fullbleed Commerce Pro 0.1.2. Browser generation remains local and account-free.

= 0.1.2 =
* Keep order-summary totals and the closing note together in built-in designs and new starter templates. Existing saved templates retain their own layout rules.

= 0.1.1 =
* Update the bundled renderer to Fullbleed 2.5.6. Bold text in custom templates extracts once when copied or searched in a PDF reader.

= 0.1.0 =
* WordPress directory preview: numeric plugin version and verified contributor metadata. The free document workflow and staging-preview limitations are unchanged from 0.1.0-alpha.3.

= 0.1.0-alpha.3 =
Use WordPress core libraries in the visual editor and include complete rebuildable editor source and notices.

= 0.1.0-alpha.2 =
Keep document controls disabled until the browser tools and installed add-ons are ready, so slow-loading scripts cannot submit an unhandled form or use an incomplete design.

= 0.1.0-alpha.1 =
Initial staging preview. No marketplace submission or production certification is implied.
