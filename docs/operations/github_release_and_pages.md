# GitHub releases and Pages

The repository provides separate workflows for versioned releases and the MkDocs site. They run in GitHub Actions after the workflow files are on the relevant branch; creating these workflows does not itself publish a release or enable Pages.

## Deploy the documentation

1. In GitHub, open **Settings → Pages → Build and deployment** and select **GitHub Actions** as the source.
2. Push a documentation or application change to `main`, or run **Deploy documentation** from the Actions tab.
3. The workflow checks links, builds MkDocs with the configured Pages base URL, uploads the site artifact and deploys it to the `github-pages` environment. The deployment job reports the published URL.

GitHub environment protection rules and repository permissions can require an administrator to configure or approve deployment. See [GitHub's Pages configuration guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Publish a release

1. Set the same semantic version in `VERSION`, the root `package.json`, and `vscode-extension/package.json`; keep both runtime version displays in sync. Commit the changes and run the project's checks.
2. Create and push a matching tag, for example:

   ```sh
   git tag v1.0.0
   git push origin v1.0.0
   ```

3. The **Release** workflow verifies that the tag exists, points to the checked-out commit, and matches all three version fields. It runs the full Linux suite and builds the VSIX.
4. Linux, Windows and macOS jobs build and smoke-test the Electron app, then produce their platform packages. The release is published only after all jobs succeed. Prerelease tags such as `v1.0.0-rc.1` are marked as prereleases when a new release is created.
5. The final job creates a GitHub release with generated notes and uploads the Linux AppImage and Debian package, Windows installer, macOS DMG and ZIP, and VSIX. A rerun for an existing release replaces assets with matching names; existing release notes and release settings are retained.

To rebuild an existing tag manually, run **Release** from the Actions tab and enter the tag. Packages are unsigned unless a separate signing setup is added. GitHub Actions needs permission to write repository contents for the publishing job.
