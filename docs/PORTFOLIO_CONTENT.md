# Portfolio content authoring guide

The portfolio builds a static site from approved JSON, Markdown, local media and optional Vue project presentations. The synthetic fixture site is available for testing while the owner prepares production content. GitHub workflows and public publishing are deferred.

## Run the fixture site from a clean checkout

Use the Node version pinned in [.nvmrc](../.nvmrc). Run commands from the repository root.

```sh
npm ci
npm run dev:fixture
```

Open the URL Vite prints. The fixture uses the `/portfolio-engine/` base. Its content and PDFs are synthetic, and production uses a separate source directory and output.

```sh
npm run content:validate -- --fixture
npm run lint
npm run test
npx playwright install
npm run test:e2e
```

`npm run test` regenerates fixture manifests for the unit and component suite. The Playwright command builds the fixture and starts the directory-index static server for Chromium, Firefox and WebKit. Stop any manually started server on port 4179 before launching it. [Package commands](../package.json) · [Browser configuration](../playwright.config.ts)

To inspect the emitted files directly, build and start the same static server yourself.

```sh
npm run build:fixture
npm exec -- tsx scripts/serve-fixture.ts
```

The served fixture is at `http://127.0.0.1:4179/portfolio-engine/`. Its output is under `node_modules/.cache/portfolio-engine/fixture/`. Use the fixture to exercise a journey, and use the schema and linked examples below to learn the authoring format. [Fixture inputs](../tests/fixtures/content/) · [Static server entry point](../scripts/serve-fixture.ts)

## Add approved production content

Create these inputs when the owner has approved the facts, links and files.

```text
src/content/
  site.json
  profile.json
  contacts.json
  links.json
  categories.json
  technologies.json
  studios/<studio-id>.json
  roles/<role-id>.json
  projects/<project-id>/
    project.json
    overview.md
    Presentation.vue
    components/<component-name>.vue
    snippets/<file>
public/media/
  projects/<project-id>/
  studios/<studio-id>/
  profile/
```

The six root JSON files are required. The per-project Markdown, Vue, snippets and media directories are optional and depend on authored content. A standalone entity JSON object uses `schemaVersion: 1`. Categories and technologies are top-level arrays of objects. Stable record IDs use up to 80 lowercase ASCII letters or digits grouped with hyphens. An entity's filename or project folder must match its ID. Omit optional fields or sections when you have no data. The strict schema rejects unknown fields, unsupported versions and empty required text. [Content schema](../src/domain/content/schema.ts)

| File                                 | Publishable inputs                                                                                                                                                                                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `site.json`                          | `siteName`, actual `publicOrigin`, `basePath` and `defaultDescription`. Optional `defaultShareImage` and `defaultShareImageAlt`.                                                                                                               |
| `profile.json`                       | `name`, `title`, `biography` and ordered `featuredProjectIds`. Optional specialization, location, timezone, highlights and SEO. Highlights use an approved label and detail and may reference an actual role or project.                       |
| `contacts.json`                      | Optional `intro`, `email`, `availability`, `professionalLinks`, `cv` and SEO. Availability uses a supplied `label` and optional `detail` and `updatedOn` date in `YYYY-MM-DD` format.                                                          |
| `links.json`                         | `groups`, each with an ID, title, explicit order and links. Keep community and general developer links here. A link has a visible label, HTTPS URL and optional description. On Around the web, LinkedIn, GitHub, Discord, Steam and Telegram icons are selected from the hostname. Other URLs get a generic link icon. Empty groups are omitted.                           |
| `categories.json`                    | Category ID, label and order, with optional description. Use meaningful, stable categories.                                                                                                                                   |
| `technologies.json`                  | Technology ID, label and kind, with optional aliases and description.                                                                                                                                          |
| `studios/<studio-id>.json`           | ID, name, disclosure and `roleIds`. Optional description, approved logo, website and SEO.                                                                                                                                                      |
| `roles/<role-id>.json`               | ID, `studioId`, title and disclosure. Optional period, summary, responsibilities, achievements, `technologyIds` and `projectIds`.                                                                                                              |
| `projects/<project-id>/project.json` | ID, title, summary, kind, disclosure, a nonempty `categoryIds` array, a `technologyIds` array and presentation. Optional status, period, tags, `featuredOrder`, approved media, links, contributions, explicit relations and SEO. |

### Origin, base and metadata

Set `publicOrigin` to the actual HTTPS origin with the host and optional port. Put the mount path in `basePath`. Use `/` at the host root or `/repository-name/` for a repository site. Keep both slashes on a repository base. The production gate rejects fixture, reserved and local hosts. Local verification serves the configured base on loopback while the emitted canonical URLs retain the real origin. [Site config schema](../src/domain/content/schema.ts) · [Origin validation](../scripts/content/site-origin.ts)

Use `seo.title` and `seo.description` when a page needs authored overrides. Set `seo.image` and optional `seo.imageAlt` using an approved image asset, or use the site defaults. If no approved share image is available, omit the fields. Canonicals and sitemap entries are the clean directory URLs without view parameters or fragments. The static emitter gives Overview, Career, Projects, Links, Contacts and every published project and studio their own initial HTML and share metadata. [Static route configuration](../scripts/static/config.ts) · [Metadata fields](../src/domain/content/route-head.ts)

### Roles, dates and project references

1. List each role under its actual studio and point the role back through `studioId`. Use `projectIds` and project `contributions[].roleId` only for actual relationships. If both sides declare the relationship, keep them consistent. Distinguish your contribution from the wider team's work.
2. Store known dates as `{ "precision": "year", "value": "YYYY" }` or `{ "precision": "month", "value": "YYYY-MM" }`. A supplied period has an optional `start` and a required `end`. Use `end.kind: "ended"` with an optional `date`, or `end.kind: "ongoing"` only when confirmed. Omit unknown dates or the whole period. Overview shows the latest started ongoing role and its studio when available. Its compact timeline shows the studio and years for each dated role that has started. Timeline bars need enough date evidence. A commercial project uses its own period when shown on the timeline.
3. Give each project an authored kind and use category and technology IDs that exist in their respective catalogs. Declare actual `related` edges as `depends-on`, `part-of` or `related-to`. One `related-to` edge represents the two-way association. Keep authored metrics in context and leave unknown measures absent.
4. Use `profile.featuredProjectIds` to order the Overview selection and `featuredOrder` to put selected projects first in Projects. Set optional `"gridImportance": 1`, `2`, or `3` for desktop tile area weights of 1, 2, or 4. Omitted values use `1`. Narrow layouts use a responsive grid with larger tiles for higher importance. Set `catalogCovers.grid` to an optimized preview asset for the full tile and `catalogCovers.list` to a separate 2:1 asset for List. Both asset IDs are optional and relative to `public/media/`.
5. The disclosure labels are `public`, `restricted` and `anonymized`. Every included record enters a public static artifact. Include only approved wording and media for restricted and anonymized work. Review identifiers and metadata that could reveal the source.

[Studio example](../tests/fixtures/content/studios/fixture-studio.json) · [Role and project reference checks](../src/domain/content/relationships.ts)

## Choose a project presentation

| Kind       | Authoring                                                                                                                                                                                                                                                                                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `default`  | Use `"presentation": { "kind": "default" }` for a structured page from the metadata, with available media, contributions and links. [Synthetic default project](../tests/fixtures/content/projects/fixture-toolkit/project.json)                                                                                                                           |
| `markdown` | List relative `documents` with `path` and optional `title`. The app renders documents in order, followed by applicable structured sections. [Synthetic Markdown project](../tests/fixtures/content/projects/fixture-case-study/project.json)                                                                                                               |
| `mixed`    | Supply ordered `blocks` of type `markdown`, `gallery`, `video`, `diagram`, `code`, `metrics`, `contributions`, `links`, `pdf` or `custom`. A PDF block takes an `assetId`, `label` and optional `title`. Code paths are under the project's `snippets/` directory and need a language. [Synthetic mixed project](../tests/fixtures/content/projects/fixture-renderer/project.json) |
| `custom`   | Supply a key such as `project-id/presentation` in the presentation object. That key maps to the project's `Presentation.vue`. A named custom block key maps to `components/<component-name>.vue` in the same project. [Synthetic custom project](../tests/fixtures/content/projects/fixture-visualizer/project.json)             |

Start Markdown overview files with an `H2` and use headings at levels 2 through 6. The shared project header supplies the page `H1`. Use relative file references inside the project, a heading slug for a same-document anchor, a canonical site route such as `/projects/project-id/` for an internal link, and credential-free HTTPS for external links. The generator validates targets, scopes heading IDs by document, and compiles sanitized HTML. Markdown image sources use `asset:<AssetId>` and require meaningful alt text. [Synthetic Markdown example](../tests/fixtures/content/projects/fixture-renderer/overview.md) · [Markdown processor](../scripts/content/markdown.ts)

Custom Vue is reviewed code that runs in the visitor's browser. Use the typed readonly project and technology props and the supplied `resolveAsset` and `openProject` functions. Keep the shared header and shell in place, use scoped styles and the existing design tokens, and keep keyboard and reduced-motion behavior usable. Bundle assets locally and use the component's interaction to present approved content. [Custom component props](../src/domain/content/document-types.ts) · [Synthetic Vue block](../tests/fixtures/content/projects/fixture-renderer/components/steps.vue)

## Approve and reference media

An `assetId` is the case-sensitive path relative to `public/media/`, such as `projects/project-id/diagram.svg`. Store the actual approved file there. The generator checks path safety, MIME signatures and available intrinsic dimensions. Use supported images and local MP4 or WebM, with informative image alt text and optional truthful captions. Inert SVG illustration assets use approved elements and internal references. Keep private, draft and unused files out of the public tree.

A video entry supplies its title, asset and audio classification. Use `audio: "meaningful"` when the sound conveys information and supply local WebVTT captions. Provide a transcript when applicable. Reference an approved poster only when available. Use a valid local PDF for `contacts.cv`, with its `assetId`, label and optional authored `updatedOn` date in `YYYY-MM-DD` format. Overview and Contacts expose the CV when that entry exists. [Media validation](../scripts/content/media.ts) · [Synthetic captions](../tests/fixtures/content/public/media/projects/fixture-renderer/pipeline.en.vtt)

Before adding an asset, approve its publication rights, visible content, captions, titles and embedded metadata. Verify that recognizable people, environments and proprietary information are cleared for publication. Keep the existing local font notices and third-party licenses with the built artifact. [Font notices](../public/fonts/LICENSES.txt) · [Third-party notices](../public/licenses/)

## Update and verify content

1. Edit the authored sources and references. When removing a project, remove its featured, role, highlight, Markdown and related-project references and remove any unused public assets. Repeat for deleted studios, roles, categories and technologies. Keep an existing ID when changing a title. Changing the ID changes public URLs, so decide how existing links will be handled before renaming.
2. Validate and regenerate production input. Inspect errors at the reported source file or field. Fix the source reference or shape and rerun. Generated manifests and loaders under `src/generated/` are build output.
3. Build from the current authored sources. The build regenerates content, typechecks, bundles with Vite, emits directory HTML and audits the actual artifact. `dist/` is the production output. Keep fixture output and private receipts outside any publishing artifact.

```sh
npm run content:validate
npm run content:generate
npm run typecheck
npm run lint
npm run test
npm run build
npm run audit:artifact
```

Validation checks inputs without producing manifests. Generation writes the selected profile's manifests. The standalone `npm run static:emit` command works on a built shell with matching profile provenance. For standalone fixture emission or audit, use `npm run static:emit -- --fixture` or `npm run audit:artifact -- --fixture`. Use the full profile build after authored changes so the client bundle and static pages share the same inputs. [Build commands](../package.json) · [Content build](../scripts/content/build.ts) · [Artifact audit](../scripts/static/audit.ts)

### Inspect the actual artifact

Serve the output with the directory-index static server at the exact `basePath`. These local-production commands assume the site's base is `/`. For a repository site, pass its actual repository base instead.

```sh
npm exec -- tsx scripts/serve-fixture.ts --root dist --base / --port 4180
```

- Open fresh Overview, Links and Contacts requests, plus a project and a studio URL. Reload each direct URL and verify normal keyboard navigation and Back/Forward. Inspect portrait and desktop layouts at 4:3, 16:9, 21:9 and 32:9.
- Inspect page source or disable JavaScript. Check the real heading and summary, one canonical and title, route-specific share tags, local navigation and the sitemap's expected URLs. Request an unknown URL and confirm an HTTP 404 with local Overview and Projects actions.
- Check requests for local hashed scripts, worker, fonts, media and any approved CV. Confirm the email tile opens the mail handler and the single Open CV tile opens the local PDF. Verify the app remains usable when reduced motion is enabled or the galaxy worker cannot start.
- Inspect the artifact and Git changes for fixture names and media, confidential data, secrets, private drafts and unintended files. Review factual copy, accessibility and disclosure with the actual production content. Automated checks supplement that review.
- The current audit emits two review notices for Pinia's FileSaver dependency because it contains computed XMLHttpRequest targets. Fixture browser tests observed only same-origin requests. Repeat the request check against the approved production artifact when available.

[Artifact browser checks](../tests/e2e/static-output.spec.ts) · [Same-origin fixture checks](../tests/e2e/directories.spec.ts) · [Audit notice handling](../scripts/static/audit.ts)

### Troubleshoot common failures

| Symptom                                                                             | Action                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Required production sources are missing                                             | Continue with fixture commands for local development. Supply the six approved root JSON files and actual origin and base to start the production checks.                                                   |
| Unknown ID, duplicate rank or impossible period                                     | Fix the reported JSON path. Check filename and stable ID agreement, reciprocal role/studio links, featured rank uniqueness and date precision.                                                             |
| Missing media, unsafe URL or invalid signature                                      | Confirm the exact approved file and asset ID, a supported real file format and any required alt or captions. Use the configured base in generated URLs. Correct the source rather than editing output.     |
| Refresh gives 404 for a known page, or assets are missing                           | Run the full build, check `dist/<route>/index.html`, and mount the output at the same base as Vite. Verify with the static server and request the exact asset URL.                                         |
| Galaxy stays on the static background                                               | Check reduced-motion preference, browser worker and WebGL capability, and the worker request in the network panel. The page retains its approved local backdrop and navigation.                            |
| Fonts fall back                                                                     | Check local font requests, the Vite base and the shipped font-notice file. Verify against the freshly built artifact.                                                                                      |
| Project detail fails to load                                       | Try the visible retry action. If an old page still references prior hashed files after a rebuild, reload explicitly to fetch the current entry.                                                            |
| Audit rejects a source map, private file, fixture copy or external runtime resource | Remove the unexpected file or resource at its source, rebuild the correct profile, and rerun the audit and browser request checks. Review the flagged output path and its original import or public asset. |

A verified fixture run establishes local app behavior with controlled inputs. Production acceptance needs the approved content, actual origin and base, the production artifact audit and manual review of the real site. Record physical-device and screen reader evidence when available. This guide uses local verification commands. Public release and workflow setup remain deferred.
