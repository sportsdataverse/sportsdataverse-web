
<p align="center">
<img
    width=160px
    src="frontend/public/logo/logo.png"
    alt="sportsdataverse.org"
/>
</p>
<h3 align="center"><a href="https://sportsdataverse.org">SportsDataverse.org</a></h3>
<div align="center">

  ![Github stars](https://img.shields.io/github/stars/sportsdataverse/sportsdataverse-web?style=flat-square)

</div>


The Next.js application serves the public package directory, projects, MDX articles,
community tools and the browser analytics platform. The Python collector is a
separate manual job. Its local JSON outputs do not populate the live directory.

## Local development

Use Node 24 and npm with the committed lockfile. From the repository root, run

```sh
cd frontend
npm ci
```

Copy [the environment template](frontend/.env.example) to `frontend/.env.local`
and supply development credentials only. Set `MONGODB_URI` and `DB_NAME` for
catalog pages and `SUPABASE_URL` and `SUPABASE_KEY` for view counts.
See the [frontend guide](frontend/README.md) for feature-specific setup.

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000). For a production-mode check,
run `npm run build` followed by `npm start` from the same directory.

## Verification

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

See the [maintainability review](docs/maintainability.md) for architectural boundaries,
known failure modes and recommended follow-up tests.

### Backend (data fetcher)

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

The lockfile (`uv.lock`, repo root) is committed for reproducible installs. To update deps:

```bash
cd python
uv lock --upgrade
uv sync
```
