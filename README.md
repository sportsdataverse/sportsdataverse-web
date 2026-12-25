# **sportsdataverse-web** <a href='https://sportsdataverse.org'><img src='https://raw.githubusercontent.com/sportsdataverse/sportsdataverse-web/main/frontend/public/logo/logo.png' align="right" width="20%" min-width="100px" alt="SportsDataverse logo" /></a>

The website of the SportsDataverse, at [sportsdataverse.org](https://sportsdataverse.org): the package directory,
projects, articles, community pages and the members' platform.

<!-- badges: start -->
[![unit tests](https://img.shields.io/github/actions/workflow/status/sportsdataverse/sportsdataverse-web/unit-tests.yml?branch=main&label=unit%20tests&logo=github&style=for-the-badge)](https://github.com/sportsdataverse/sportsdataverse-web/actions/workflows/unit-tests.yml?query=branch%3Amain)
[![catalog health](https://img.shields.io/github/actions/workflow/status/sportsdataverse/sportsdataverse-web/catalog-health.yml?branch=main&label=catalog%20health&logo=github&style=for-the-badge)](https://github.com/sportsdataverse/sportsdataverse-web/actions/workflows/catalog-health.yml?query=branch%3Amain)
[![Contributors](https://img.shields.io/github/contributors/sportsdataverse/sportsdataverse-web?style=for-the-badge)](https://github.com/sportsdataverse/sportsdataverse-web/graphs/contributors)
[![GitHub stars](https://img.shields.io/github/stars/sportsdataverse/sportsdataverse-web?logo=github&style=for-the-badge)](https://github.com/sportsdataverse/sportsdataverse-web)
[![X Follow](https://img.shields.io/twitter/follow/SportsDataverse?color=blue&label=%40SportsDataverse&logo=x&style=for-the-badge)](https://x.com/SportsDataverse)
<!-- badges: end -->

## **Features**

- **Directory:** every SportsDataverse [package](https://sportsdataverse.org/packages) and
  [project](https://sportsdataverse.org/projects), with [cheat sheets](https://sportsdataverse.org/cheatsheets).
- **Articles:** the [blog](https://sportsdataverse.org/blog) and code [snippets](https://sportsdataverse.org/snippets),
  written in MDX.
- **Community:** joining, the newsletter and the community survey.
- **Data API:** the [API reference](https://sportsdataverse.org/api-docs).
- **Platform:** data browsing and analytics tools in the browser for members of the GitHub organization.

## **Stack**

| Part | Built with | Where |
| --- | --- | --- |
| Site | [Next.js](https://nextjs.org/) 16 (App Router), React 19, TypeScript, Tailwind CSS 4 and shadcn/ui | [`frontend/`](frontend) |
| Content | MDX articles, snippets and static pages | [`posts/`](frontend/posts), [`snippets/`](frontend/snippets), [`static_pages/`](frontend/static_pages) |
| Storage | MongoDB for packages, projects and people; Supabase for view counts | [`lib/`](frontend/lib), [`supabase/`](frontend/supabase) |
| Sign-in, email and analytics | Auth.js with GitHub, Resend, Plausible | [`lib/`](frontend/lib) |
| Collector | Python, run by hand; its files stay local and do not fill the live directory | [`python/`](python) |

## **Run locally**

Use Node 24 and npm with the committed lockfile. From the repository root, run

```sh
cd frontend
npm ci
```

Copy [the environment template](frontend/.env.example) to `frontend/.env.local` and supply development credentials only.

| Variable | Purpose | Needed for |
| --- | --- | --- |
| `MONGODB_URI`, `DB_NAME` | The MongoDB database | Packages, projects, community pages |
| `SUPABASE_URL`, `SUPABASE_KEY` | The view counter | View counts |
| `GITHUB_ID`, `GITHUB_SECRET`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | GitHub sign-in | Package editing and the platform |

The template explains the rest, and the [frontend guide](frontend/README.md) covers feature-specific setup.

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000). For a production-mode check, run `npm run build` followed by
`npm start` from the same directory.

### **Checks**

Run these from `frontend/`. The unit tests do not require live services.

```sh
npm run lint -- --max-warnings=0
npx --no-install next typegen
npm run tsc
npm run test:lib
npm run test:scripts
```

Regenerate route types after switching branches or changing routes. From the
repository root run `python -m unittest python.test_catalog` for the collector.
With Chrome and playwright-core installed, set `BASE` to a preview URL and run
`node scripts/check-directory.mjs` from `frontend/` to exercise a throttled phone
against the actual catalog. An HTTP 200 alone can be the directory's retry page.

See the [maintainability review](docs/maintainability.md) for architectural boundaries, known failure modes and
recommended follow-up tests.

### **Collector**

The Python data-fetcher in `python/` uses [uv](https://docs.astral.sh/uv/) for packaging
and dependency management (requires Python 3.12 or later). Its `pyproject.toml` and `uv.lock` are at the
repo root; uv finds them from `python/`:

```bash
cd python
uv sync --locked
uv run --frozen python data_fetcher.py
uv run --frozen python catalog.py
```

Set `TOKEN` for authenticated GitHub API calls on a full run. Small public
samples can run anonymously within the GitHub rate limit.

The collector validates repository coverage and contributor references before
writing `frontend/data/{projects,users}.json`. The second command checks these files
against `data/input.txt` again and produces `frontend/data/inventory.csv` for
maintainers to inspect versions and last-commit dates. These files stay local.
The manual GitHub workflow does not deploy them or update MongoDB.
Run `python -m unittest python.test_catalog` from the repository root for the offline checks.

The lockfile (`uv.lock`, repo root) is committed for reproducible installs. To update the dependencies:

```bash
cd python
uv lock --upgrade
uv sync
```

## **Deploy**

Vercel builds `frontend/` for every commit and deploys `main` to [sportsdataverse.org](https://sportsdataverse.org), so
merging a pull request puts it live. A pull request that touches `frontend/` gets a preview, and the
[pr-evidence workflow](.github/workflows/pr-evidence.yml) posts its screenshots, Lighthouse comparison and walkthrough
videos.

## **The SportsDataverse**

The packages this site presents:

| Package | Sport / Scope |
| --- | --- |
| [**sportsdataverse-py**](https://py.sportsdataverse.org/) | Python |
| [**sportsdataverse-R**](https://r.sportsdataverse.org/) | The R packages: hoopR, wehoop, cfbfastR, baseballr, fastRhockey and more |
| [**sportsdataverse.js**](https://js.sportsdataverse.org/) | Node.js |
| [**sdvplot**](https://sdvplot.sportsdataverse.org/) · [**sdvplotR**](https://sdvplotR.sportsdataverse.org/) · [**sdvplot-js**](https://plot.sportsdataverse.org/) | Team logos, colors and headshots for plots and tables |

See the full ecosystem at [sportsdataverse.org](https://sportsdataverse.org/).

## **Follow the [SportsDataverse](https://x.com/SportsDataverse) on X and star this repo**

[![X Follow](https://img.shields.io/twitter/follow/SportsDataverse?color=blue&label=%40SportsDataverse&logo=x&style=for-the-badge)](https://x.com/SportsDataverse)
[![GitHub stars](https://img.shields.io/github/stars/sportsdataverse/sportsdataverse-web.svg?color=eee&logo=github&style=for-the-badge&label=Star%20sportsdataverse-web&maxAge=2592000)](https://github.com/sportsdataverse/sportsdataverse-web)

## **Our Authors**

- [Saiem Gilani](https://x.com/saiemgilani)
  <a href="https://x.com/saiemgilani" target="blank"><img src="https://img.shields.io/twitter/follow/saiemgilani?color=blue&label=%40saiemgilani&logo=x&style=for-the-badge" alt="@saiemgilani" /></a>
  <a href="https://github.com/saiemgilani" target="blank"><img src="https://img.shields.io/github/followers/saiemgilani?color=eee&logo=Github&style=for-the-badge" alt="@saiemgilani" /></a>

## **Citations**

To cite [**sportsdataverse.org**](https://sportsdataverse.org) in publications, use:

BibTeX Citation

```bibtex
@misc{gilani_2026_sdvweb,
  author = {Gilani, Saiem},
  title = {sportsdataverse.org: The SportsDataverse website},
  url = {https://sportsdataverse.org},
  year = {2026}
}
```

## **License**

[MIT](frontend/LICENSE)
