# Universal UI Designer

A visual, source-aware UI designer for browser, Electron and VS Code workflows.

Watch the [zero to hero video tutorials](docs/tutorials/zero_to_hero.md), or start with the [documentation home](docs/index.md), [installation guide](docs/tutorials/getting_started.md), or [theory of operation](docs/theory/system_overview.md).

```sh
npm install
./start_designer.sh             # browser; on Windows use start_designer.bat
./start_electron.sh              # Electron desktop app; on Windows use start_electron.bat
```

To build the documentation, install `docs/requirements.txt` and run `mkdocs build --strict`. The previous README and historical project documents are preserved in [docs/archive](docs/archive/index.md).

GitHub Actions can deploy the documentation and publish version-tagged installers; see the [release and Pages guide](docs/operations/github_release_and_pages.md).

Licence: MIT, see [LICENSE](LICENSE) and [LICENSE-NOTICE.md](LICENSE-NOTICE.md).
