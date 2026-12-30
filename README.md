<p align="center"><img src="docs/assets/banner.png" alt="blog-stasis-src: A static blog built with Stasis, with posts written in Org-mode and compiled to HTML" width="880"></p>

<p align="center"><strong>A static blog built with Stasis, with posts written in Org-mode and compiled to HTML</strong></p>

<p align="center"><a href="https://github.com/conao3/blog-stasis-src/actions/workflows/check.yml"><img src="https://github.com/conao3/blog-stasis-src/actions/workflows/check.yml/badge.svg?branch=master" alt="CI"></a> <a href="https://github.com/conao3/blog-stasis-src/stargazers"><img src="https://img.shields.io/github/stars/conao3/blog-stasis-src?style=flat" alt="GitHub stars"></a></p>

<p align="center"><a href="#quick-start">Quick Start</a> | <a href="#writing-articles">Writing Articles</a> | <a href="#makefile-targets">Makefile Targets</a> | <a href="#docs">Docs</a></p>

# blog-stasis-src

Publishing a technical blog authored in Org-mode requires a pipeline that converts Org sources into HTML fragments and builds verifiable static pages. `blog-stasis-src` compiles `contents.org` and `articles.org` via Emacs into `generated/contents/` and renders the static site with Stasis on Clojure 1.12.8.

## Quick start

Run the local development server, build the static site, and run the test suite with `make`:

```bash
# Start the local server on http://localhost:8080
make dev

# Export the static site to target/
make build

# Run Node and Clojure test suites
make test
```

## Writing articles

1. Edit `contents.org` for top-level pages or `articles.org` for blog posts.
2. Load `scripts/stasis-export.el` in Emacs and run `M-x my/stasis-export` to regenerate HTML files under `generated/contents/`.
3. Run `make dev` to preview the rendered pages on port 8080, then run `make test` and the audit targets before publishing.

## Makefile targets

| Target | Purpose |
| --- | --- |
| `make dev` | Serve the Stasis site locally on port 8080. |
| `make build` | Export the compiled static site into `target/`. |
| `make test` | Run both `test-node` and `test-clojure` test suites. |
| `make package` | Package the built site output for release. |
| `make check-golden` | Verify generated output against golden snapshots. |
| `make check-images` | Audit image references and assets across posts. |
| `make check-post-index` | Validate the post index and metadata consistency. |
| `make oss-map` | Generate or update the OSS portfolio map data. |
| `make spectrum` | Run the spectrum check target. |

## Docs

- [docs/portfolio-map.md](docs/portfolio-map.md) documents the portfolio mapping layout.

## License

Licensed under the [Apache-2.0](LICENSE) License.
