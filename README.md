<div align="center">

  <h1>Wellsaik Portfolio</h1>
  <p>An engineering portfolio for Unreal Engine tooling, games, and virtual production.</p>

  <img src=".github/assets/portfolio-header.jpg" alt="Wellsaik Portfolio preview" />

  <p><em>Portfolio preview coming soon.</em></p>

  <p>
    <a href="#deployment"><img src="https://img.shields.io/badge/GitHub%20Actions-build%20%26%20test-2088ff?style=flat-square&amp;logo=githubactions&amp;logoColor=white" alt="GitHub Actions build and test"></a>
    <a href="#deployment"><img src="https://img.shields.io/badge/GitHub%20Pages-static%20site-24292f?style=flat-square&amp;logo=github&amp;logoColor=white" alt="GitHub Pages static deployment"></a>
    <a href="#license"><img src="https://img.shields.io/badge/license-MIT%20planned-blue?style=flat-square" alt="Planned license: MIT"></a>
  </p>

  <!-- Replace the static GitHub Actions badge after portfolio.yml runs on main:
  <a href="https://github.com/ArtemIyX/WellsaikPortfolio/actions/workflows/portfolio.yml"><img src="https://github.com/ArtemIyX/WellsaikPortfolio/actions/workflows/portfolio.yml/badge.svg?branch=main" alt="Build, test, and deploy workflow status"></a>
  -->

  <p>
    <img src="https://img.shields.io/badge/Vue-3-42b883?style=flat-square&amp;logo=vuedotjs&amp;logoColor=white" alt="Vue 3">
    <img src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&amp;logo=typescript&amp;logoColor=white" alt="TypeScript strict mode">
    <img src="https://img.shields.io/badge/Vite-build-646cff?style=flat-square&amp;logo=vite&amp;logoColor=white" alt="Vite">
    <img src="https://img.shields.io/badge/Vue%20Router-navigation-35495e?style=flat-square&amp;logo=vuedotjs&amp;logoColor=white" alt="Vue Router">
    <img src="https://img.shields.io/badge/Pinia-state-8a5e00?style=flat-square" alt="Pinia">
    <img src="https://img.shields.io/badge/Node.js-24-43853d?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js 24">
    <img src="https://img.shields.io/badge/Vitest-unit%20tests-729b1b?style=flat-square&amp;logo=vitest&amp;logoColor=white" alt="Vitest unit tests">
    <img src="https://img.shields.io/badge/Playwright-browser%20tests-2e7d32?style=flat-square" alt="Playwright browser tests">
  </p>

  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="#make-it-yours">Make it yours</a> ·
    <a href="#checks">Checks</a> ·
    <a href="#deployment">Deployment</a>
  </p>

</div>

## About

The portfolio organizes work across Overview, Career, Projects, Links, and Contacts. Content lives in JSON, Markdown, and local media, with custom Vue presentations for projects that need richer layouts. The build emits a page for every route, including share metadata, a sitemap, and a standalone 404 page.

## Quick start

Use the Node.js version in [`.nvmrc`](.nvmrc). Clone the repository, install the locked dependencies, and start Vite.

```sh
git clone https://github.com/ArtemIyX/WellsaikPortfolio.git
cd WellsaikPortfolio
npm ci
npm run dev
```

Open the URL Vite prints. To try the portfolio with synthetic content, run `npm run dev:fixture` and open its `/portfolio-engine/` URL.

## Make it yours

1. **Set your site identity.** Edit [`src/content/site.json`](src/content/site.json) with your name, description, HTTPS `publicOrigin`, and `basePath`. For a GitHub Pages project site, use `https://<owner>.github.io` as the origin and `/<repository>/` as the base path. Use `/` when hosting at the domain root.
2. **Replace the profile and career content.** Update [`profile.json`](src/content/profile.json), [`contacts.json`](src/content/contacts.json), and [`links.json`](src/content/links.json). Replace the records in [`studios/`](src/content/studios/) and [`roles/`](src/content/roles/). Update cross-references, including `featuredProjectIds`, when you rename or remove entries.
3. **Add projects and media.** Create `src/content/projects/<project-id>/project.json` using an existing [project record](src/content/projects/actor-pool-unreal/project.json) as a reference. Match the record ID to its lowercase, hyphen-separated folder name. Use category and technology IDs from [`categories.json`](src/content/categories.json) and [`technologies.json`](src/content/technologies.json). Place publishable images, PDFs, and video under [`public/media/`](public/media/). Reference media by its path relative to that directory. For example, `public/media/projects/my-tool/cover.webp` has asset ID `projects/my-tool/cover.webp`.
4. **Choose a project presentation.** Start with `"presentation": { "kind": "default" }` for a metadata-only page. For a written case study, add `overview.md` beside `project.json`, start it with a level-two heading, and reference it in `presentation.documents` with `"kind": "markdown"`. Use mixed blocks for media and code, or set `"kind": "custom"` with `"key": "<project-id>/presentation"` and add a project-local `Presentation.vue`. See the [content schema](src/domain/content/schema.ts) for the available fields.
5. **Customize the design and preview.** Edit [`src/styles/tokens.css`](src/styles/tokens.css) for colors, spacing, and typography. The galaxy background lives in [`src/background/`](src/background/). Add the README banner at `.github/assets/portfolio-header.webp` and enable the image tag in the centered header. Update the clone URL and workflow badge link for your fork.
6. **Validate and build.** Run the checks below. Edit the authored files under `src/content/` because the build regenerates the catalog, loaders, and manifests in `src/generated/`.

## Checks

| Command | Purpose |
| --- | --- |
| `npm run content:validate` | Validate authored content, media, and cross-references |
| `npm run typecheck` | Check TypeScript and Vue templates |
| `npm test` | Generate fixtures and run unit tests |
| `npm run lint` | Run source, style, and design checks |
| `npx playwright install` | Install browsers for the end-to-end suite |
| `npm run test:e2e` | Build and test the fixture site in browsers |
| `npm run build` | Generate content, check types, build, emit routes, and audit `dist/` |

## Deployment

For GitHub Pages, set **Settings → Pages → Source** to **GitHub Actions**. Confirm that the origin and base path in [`site.json`](src/content/site.json) match the address where Pages will publish your site.

The [portfolio workflow](.github/workflows/portfolio.yml) builds and tests pull requests targeting `main`, pushes to `main`, and manual runs. Successful pushes to `main` deploy the audited `dist/` artifact. The Actions run includes a test summary and downloadable logs for build or test failures.

For another static host, publish the contents of `dist/` after `npm run build`. Configure the host to serve directory indexes so direct URLs such as `/projects/my-tool/` resolve to their emitted HTML.

## License

MIT is the intended project license. The license text will be added to [`LICENSE`](LICENSE). Third-party notices are in [`public/licenses/`](public/licenses/).
