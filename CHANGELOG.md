# Changelog

## Unreleased

### Themes

- The Themes gallery calls every secondary inverse color "Inverse muted". Light swatches such as Stock and Paper use that theme's ink at 15% for their edge. In dark mode, swatches within about 10% lightness of the page, including Ink, use the theme's light inverse color at 15%, and the On dark band has a 10% edge.

### Export

- OTF fonts with CFF (PostScript) outlines, such as STIX Two Math, embed as a CFF subset with the matching PDF font type. They were previously embedded whole under a TrueType declaration, which PDF readers report as a font type mismatch and some mail services reject as an attachment. Fonts with only CFF2 outlines are refused at import.
- Arabic and other non-ASCII document titles, authors, subjects, bookmarks, and image alternate text are written as Unicode text strings, so PDF readers show them correctly instead of garbled characters.

## 0.6.1 — 2026-10-16

### Share designs

- Share editable themes and templates with `npx opendoc packs export`, inspect their contents and PDF previews without executing source, and install trusted packs into another workspace. Packs include required source and asset revisions, validate and render in staging, and never overwrite existing designs. Available in both editions through the new `opendoc-share` skill.

### Themes

- The Themes gallery lists Civic Spectrum’s inverse text, inverse notes, and inverse rule, and Field Manual’s inverse rule, on that theme’s ink or dark surface. A 20px gap separates them from the base colors. Those colors were already defined for dark surfaces in each theme. Any other palette that names inverse colors and an Ink or Dark surface, including OpenDoc Neutral, uses the same band.

### Document review and authoring

- Text lines stay inside their text box. `Document` and running headers and footers now default to greedy line breaking. Forme's optimal breaker accepted lines that fit only with narrower word spaces, then drew unjustified text at full width, up to about a third of the line's word spaces past the column. Documents that used the previous default re-break on their next render, and a paragraph that ran past its column gains a line. An explicit `lineBreaking: 'optimal'` still takes precedence.
- A `line-overflow` review warning reports a text line drawn beyond its text box, with its block, source, and bounds.
- Short tables stay on one page. A `DataTable` of three rows or fewer now keeps together by default and moves to the next page whole when it cannot fit, instead of splitting and leaving one row under a repeated caption and header. `DataTable` accepts `keepTogether` to move a longer table whole or to let a short one split. Documents with a short table near a page bottom repaginate on their next render.
- A `split-table` review warning reports a table split that leaves fewer than two rows, or only its source note, on a page, with its block, source, and bounds. Each table's block metadata records its header, body, and trailing row counts as `tableRows`.

### Presentations

- PowerPoint exports give each slide its theme paper color as a native slide background, including any `backgroundOpacity`, instead of a selectable full-slide picture. Slides with `backgroundImage` or `backgroundMedia` still export that artwork as a full-slide picture with its opacity.

### Export

- Exporting through a running OpenDoc session reports that a document is still rendering when its preview is not ready by the deadline. Previously the last status check could time out at the deadline and report only "The operation was aborted due to timeout".

### Install or update

Both npm editions use version `0.6.1`: `@ryanyahya/opendoc` and `@ryanyahya/opendoc-headless`.

For a workspace created from 0.6.0, stop its browser service first, then run:

```sh
npx opendoc update
```

The default updater stays within the 0.6 line, so no explicit version is needed. Restart the normal edition with `npx opendoc start` afterward. Updates preserve authored content and local catalogs. Documents with a short table near a page bottom, or a paragraph that ran past its column, repaginate on their next render.

## 0.6.0 — 2026-10-05

### Arabic and right-to-left text

- PDFs, presentations, and PowerPoint exports support Arabic and mixed Arabic and English text. Set `direction` and `lang` on a theme or `Document`. The repaired Forme engine (core `0.20.1-opendoc.4`) lays out each line with the Unicode Bidirectional Algorithm, joins Arabic letters, and mirrors rows, lists, and tables.
- Noto Naskh Arabic 2.021 is bundled as a shared font asset, and Arabic text that a document's fonts cannot draw falls back to it automatically. A character that no font covers prints as `?` and is reported as a `missing-glyphs` issue.
- PowerPoint exports mark right-to-left paragraphs, follow the engine's resolved line direction, and align each paragraph as its PDF lines are aligned.
- Comments, text corrections, search, and name fields in the app follow the direction of the typed text.

### Version history

- Each document keeps 90 days of versions in `documents/<id>/.history/`. The app records saved edits, agent writes, and restores. Without a running service, as always in Headless, `create`, `check`, `review`, `export`, `comments`, `documents`, and `history` record agent edits first.
- The reader's **History** tab names each change by its kind and opening words, groups versions by day and by ten-minute bursts, and marks changed words. A version's changes are grouped by the section they belong to. One **Restore** action brings back one item or a section or slide with or without its contents, and **Restore whole version** in the version's heading brings back everything; each confirmation names the scope and opens in view with focus, and each restore offers Undo. Escape steps back from a confirmation, then a version, then the panel.
- `npx opendoc history list|show|block|restore` works in both editions. `list --json` adds `groups` and each version's `description`; `show --json` adds `words` to changed blocks.
- Deleted comments stay restorable for 90 days under **Recently deleted**, `comments list --deleted`, and `comments restore`. `comments delete` is available from the command line.

### Organization

- Tags use a version 2 model: one of nine types for documents and templates, one status per document (`draft`, `in-review`, `final`, `archived`), a language derived from source text, and custom tags. `npx opendoc tags` sets, shows, and finds them, with `--type`, `--status`, and `--language` filters. Version 1 `tags.json` files are read as version 2 and saved in the new form on the next change.
- Library pages share one filter bar: search, the page's main choice as buttons (a project's formats, theme folders, template formats, or media, logos, and fonts), one **Filter** button with removable chips for type, status, language, tags, and similar choices, and a remembered sort order such as **Last edited** or **Title A–Z**. Choices that would not narrow the list are hidden, and the address keeps the search and filters. Document, theme, and template summaries report when their source last changed (`updatedAt`), and logo and font summaries when their current version was saved.
- Theme folders are single-level and appear as folder buttons in the Themes filter bar. Nested folders from earlier versions are flattened, and the flat form is saved on the next folder or assignment change.
- Projects can set separate default themes for documents and presentations with `--document-theme` and `--presentation-theme`. Earlier versions report a `projects.json` with different defaults as invalid.
- `npx opendoc documents rename|duplicate|delete|trash|restore` manages documents from the command line in both editions. Deleted documents keep their history, comments, tags, and status in Trash.

### Reader and feedback

- Comments and History share one side panel, docked beside the pages on wide screens and a bottom sheet on narrow ones. The reader toolbar's **Comments** and **History** buttons open its tabs; **Comments** shows the number of open comments. The selection bar holds Edit, Comment, and History and steps aside while the editor or comment composer is open; a separate save bar appears only while there are changes to save.
- Comments can target a phrase within a paragraph or table cell. `comments add --phrase "words"` does the same from the command line, with `--target <field-id>` when the words appear in more than one field, and `comments list --anchors` reports whether each comment still finds its text. `comments add` works without a running service.
- Double-clicking text opens the editor. List items, plain `DataTable` cells and column headings, text passed through local helper components, and literal text a document passes to theme components are editable. Labels a theme or template generates explain why they cannot be edited.
- The document menu groups Rename, Duplicate, Move to project, Details, and Status, then Previous exports with its own archive icon, then Delete. In the reader, Appearance and the agent skills list live in a labelled **Skills and appearance** menu.
- Each comment shows when it was created, and deleting one offers Undo. Export suggests the document title as the filename.
- Views load in the background once OpenDoc is running, so they still open if the local server stops later. A view that could not load during an outage reloads by itself when the server returns, and the rest of the app stays usable instead of going blank.
- Each reader page is one tab stop, with arrow keys moving in reading order. Text fields share the buttons' focus ring, badge text meets WCAG AA contrast, the type scale is larger, and keyboard hints are hidden on touch screens.

### Creating with your agent

- **Create with your agent** replaces the copy-prompt dialog. It shows three steps, keeps the prompt visible beside the brief, and lets you change the format, project, theme (defaulting to the project's default for that format, listed with folders), and template (filtered by format, with its type) before copying. Ctrl+Enter copies, and Alt+N (Option+N on a Mac) opens it from the Documents, Presentations, and project pages. Project pages, **Use this template**, and **Create with this theme** fill in their choice. After copying, a **Waiting for your agent** card on the project and library pages turns to **Ready** when the new work appears; it is kept in browser storage only.

### PowerPoint export

- Every exported object has a unique, descriptive name.

### Agent skills

- Workspaces include ten skills. New: `opendoc-revise-document`, `opendoc-assets-media`, `opendoc-history`, and `opendoc-organize`. The existing skills cover Arabic text, table rows, projects, phrase comments, and re-export.

### Install or update

Both npm editions use version `0.6.0`: `@ryanyahya/opendoc` and `@ryanyahya/opendoc-headless`.

Version 0.6.0 is the new compatibility baseline. Start with a fresh workspace; updating a 0.5.x or earlier workspace to 0.6.0 is unsupported.

```sh
npx --yes @ryanyahya/opendoc@0.6.0 init /path/to/new-workspace
# Or, for Headless:
npx --yes @ryanyahya/opendoc-headless@0.6.0 init /path/to/new-workspace
```

New workspaces include the full current starter library and Arabic font asset. From this baseline, `npx opendoc update` selects future compatible 0.6.x releases; stop the normal edition's service before updating. Pre-1.0 updates stay within the current minor version by default.

## 0.5.0 — 2026-09-16

### Document review and authoring

- `opendoc review <id> --export` prepares PDF and editable PowerPoint from one captured presentation render. Failed preparation preserves the previous complete output set.
- Review reports include element bounds, parent coordinates, clipping ancestors, source locations, and line counts, plus changed and removed pages compared with the previous review.
- Layout warnings identify overlapping text, footer-area intrusion, split callouts, oversized keep-together blocks, and explicit paragraph line-limit violations.
- `Paragraph maxLines` expresses a review expectation without truncating text. `Block` and `Callout` accept `keepTogether`.

### PowerPoint export

- Uniform rounded panels export as editable rounded rectangles.
- Unsupported styling is reported during PDF review before PowerPoint export. Rounded containers that clip children are explicitly rejected for PowerPoint because separate child shapes cannot preserve that clipping; PDF output remains available.

### Reliability and contributor tooling

- Media freshness detects same-size source rewrites on filesystems with coarse timestamp resolution.
- Contributor verification helpers exercise the running application, exports, and review output. Startup requires an authenticated session handshake, cleans up failed launches, and supports linked checkout paths.
- Update acceptance uses the tested release's version instead of assuming a fixed baseline.

### Install or update

Both npm editions use version `0.5.0`: `@ryanyahya/opendoc` and `@ryanyahya/opendoc-headless`.

For an existing initialized workspace, stop its browser service first, then run:

```sh
npx opendoc update --version 0.5.0
```

The explicit version is necessary when moving from `0.4.x`, because the default updater stays within the current minor version before `1.0`. Restart the normal edition with `npx opendoc start` afterward.

Native PowerPoint appearance still requires inspection in PowerPoint; package and content checks do not establish visual equivalence.

## 0.4.0

Initial public npm release of the normal and Headless editions, including PDF production, editable PowerPoint export, shared themes and templates, and workspace-preserving updates.
