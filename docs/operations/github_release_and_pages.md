# GitHub releases and Pages

The repository provides separate workflows for versioned releases and the MkDocs site. They run in GitHub Actions after the workflow files are on the relevant branch; creating these workflows does not itself publish a release or enable Pages.

## Deploy the documentation

1. In GitHub, open **Settings → Pages → Build and deployment** and select **GitHub Actions** as the source. With the other choice, **Deploy from a branch**, GitHub also starts its own "pages build and deployment" run on every push. That run tries to build the repository with Jekyll, fails, and shows a red mark next to each commit, although the documentation workflow still publishes the site.
2. Push a documentation or application change to `main`, or run **Deploy documentation** from the Actions tab.
3. The workflow checks links, builds MkDocs with the configured Pages base URL, uploads the site artifact and deploys it to the `github-pages` environment. The deployment job reports the published URL.

GitHub environment protection rules and repository permissions can require an administrator to configure or approve deployment. See [GitHub's Pages configuration guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Publish a release

1. Run `npm run version:set -- 1.2.3` (with the new number). It writes the version to `VERSION`, the root `package.json`, `vscode-extension/package.json` and `package-lock.json`; the designer shows whatever `VERSION` holds, so nothing else needs editing. Commit the changes and run the project's checks.
2. Push the commit to `main`, then create and push a matching tag, for example:

   ```sh
   git push origin main
   git tag v1.0.0
   git push origin v1.0.0
   ```

3. The **Release** workflow verifies that the tag exists, points to the checked-out commit, is part of `main`, and matches the version fields. It runs the full Linux suite and builds the VSIX.
4. Linux, Windows and macOS jobs build and smoke-test the Electron app, then produce their platform packages. The release is published only after all jobs succeed. Prerelease tags such as `v1.0.0-rc.1` are marked as prereleases when a new release is created.
5. The final job creates a GitHub release with generated notes and uploads the Linux AppImage and Debian package, Windows installer, macOS DMG and ZIP, the VSIX, and `SHA256SUMS.txt` with a checksum for each file. A new release is created together with its files, so it is never visible without them. Desktop files are named `astro-ui-designer-<version>-<system>-<architecture>`; the name has no spaces because GitHub rewrites spaces in uploaded file names. A rerun for an existing release replaces assets with matching names; existing release notes and release settings are retained.

To rebuild an existing tag manually, run **Release** from the Actions tab and enter the tag. Packages are unsigned unless a separate signing setup is added. GitHub Actions needs permission to write repository contents for the publishing job.

To check a download, put it in the same folder as `SHA256SUMS.txt` and run `sha256sum --check --ignore-missing SHA256SUMS.txt` (on macOS: `shasum -a 256 --check --ignore-missing SHA256SUMS.txt`).

## Dependencies and workflow maintenance

- **Lockfile.** `package-lock.json` is committed and the workflows install with `npm ci`, so every run uses the same packages. After changing a dependency in `package.json`, run `npm install --package-lock-only` and commit both files; a test fails when they disagree.
- **Actions.** Each action is named by its full commit, with the release in a comment. A test checks this, and also that checkouts do not keep the access token and that no user-supplied text is placed in a shell command.
- **Updates.** `.github/dependabot.yml` asks Dependabot for one grouped pull request a month for the actions, the npm packages and the documentation tools. CI runs on those pull requests like on any other.
- **Runs on `main`** are never cancelled, so each commit keeps its own result. A newer push to a pull request replaces the older run.
