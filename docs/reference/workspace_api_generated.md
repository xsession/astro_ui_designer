<!-- GENERATED FILE. Source: docs/scripts/generate_reference.mjs -->

# Workspace client API

Generated from `standalone/js/workspace-client.js`. In VS Code the same logical operations are bridged through the extension request surface.

| Client function | Parameters | Host endpoint |
|---|---|---|
| `openWorkspace` | `rootPath` | `/api/workspace/open` |
| `browseWorkspace` | `initialPath='',{staged=false}={}` | `/api/workspace/browse` |
| `readBrowsedWorkspaceFile` | `relativePath` | `/api/workspace/read-browsed` |
| `finishBrowsedWorkspace` | `restore=false` | `/api/workspace/finish-browse` |
| `rescanWorkspace` | `` | `/api/workspace/rescan` |
| `readWorkspaceFile` | `relativePath` | `/api/workspace/read` |
| `writeWorkspaceFile` | `relativePath,content` | `/api/workspace/write` |
| `statWorkspaceFile` | `relativePath` | `/api/workspace/stat` |
| `gitStatus` | `` | `/api/git/status` |
| `gitDiff` | `relativePath='',{staged=false}={}` | `/api/git/diff` |
| `gitStage` | `relativePath=''` | `/api/git/stage` |
| `gitCommit` | `message` | `/api/git/commit` |
| `gitBranches` | `` | `/api/git/branches` |
| `gitCreateBranch` | `name` | `/api/git/branch` |
| `gitSwitchBranch` | `name` | `/api/git/switch` |
| `gitPush` | `` | `/api/git/push` |
| `gitCreatePullRequest` | `options` | `/api/git/pr` |
| `startTkPreview` | `entry` | `/api/preview/tk-start` |
| `stopTkPreview` | `` | `/api/preview/tk-stop` |
| `startPreview` | `cwd=''` | `/api/preview/start` |
| `findPreviewLiterals` | `files,value` | `/api/preview/literals` |
| `planGeneratedExpression` | `data` | `/api/preview/generated-plan` |
| `planRuntimeExpression` | `data` | `/api/preview/runtime-plan` |
| `planPreviewLiteral` | `candidate,value,nextValue` | `/api/preview/literal-plan` |
| `connectPreview` | `url` | `/api/preview/connect` |
| `disconnectPreview` | `` | `/api/preview/disconnect` |
| `stopPreview` | `` | `/api/preview/stop` |
| `workspaceInfo` | `` | `/api/workspace/info` |
| `roundTripHealth` | `` | `/api/roundtrip/health` |
| `roundTripInspectSource` | `relativePath,backend='astro'` | `/api/roundtrip/inspect` |
| `roundTripPlanSource` | `{relativePath,backend='astro',baselineFingerprint='',sourceIdentity={},nodeId='',changes=[]}={}` | `/api/roundtrip/plan` |
| `roundTripApplySource` | `{relativePath,baselineFingerprint,nextSource,backend='astro'}={}` | `/api/roundtrip/apply` |
| `roundTripWatchStart` | `` | `/api/roundtrip/watch/start` |
| `roundTripWatchPoll` | `after=0` | `/api/roundtrip/watch/poll` |
| `roundTripWatchStop` | `` | `/api/roundtrip/watch/stop` |
| `roundTripPreviewStart` | `backend='astro'` | `/api/roundtrip/preview/start` |
| `roundTripPreviewStop` | `` | `/api/roundtrip/preview/stop` |
