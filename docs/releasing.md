# Releasing

Releases are cut from `main` by pushing an annotated tag `vX.Y.Z`. The tag is the only trigger for `.github/workflows/release.yml`, which builds the native binaries and creates the GitHub release, and for the container image publish in `.github/workflows/images.yml`. A tag runs the workflow files as they exist at the tagged commit, so a workflow fix must be on `main` before the tag is pushed.

## Versioning

While the project is `0.x`:

- a breaking change (`feat!`, `fix!`, `build!`, or a `BREAKING CHANGE:` footer) bumps the minor version and resets patch to 0;
- a `feat` bumps the minor version;
- a `fix`, `perf` or `revert` bumps the patch version only when shipped alone;
- `docs`, `chore`, `ci`, `test`, `style`, `refactor` and dependency bumps do not trigger a release on their own.

Unlike orchard, the version is not derived from the tag. `gradle.properties` (`version=`) and `frontend/package.json` (`"version"`) must both equal `X.Y.Z` on the tagged commit, and `release.yml` fails the build if either differs from the tag. Bump both in one commit on `main` before tagging. That commit goes through a pull request, because `main` is protected.

Pre-release tags such as `v0.7.0-rc1` do not trigger a release.

## Cadence

Cut a release when both hold:

- `main` has at least one user-visible or breaking change since the last tag;
- at least four weeks have passed since the last tag, or a security or data-loss fix is waiting.

A single urgent fix may be released as a patch at any time. Skip a window when `main` has no releasable change.

## Procedure

1. Check the CI run for the commit you will tag: `gh run list --workflow=CI --branch main --limit 10 --json headSha,conclusion,status,databaseId`, then find the entry whose `headSha` is that commit. The `Build and test` job must be `success`. CI runs `./gradlew build` on pushes to `main` and on pull requests, so it is the build and unit-test gate. Do not tag a commit whose CI run is missing, pending, cancelled or red.
2. Bump the version on `main` if it is not already at the release version: change `gradle.properties` and `frontend/package.json` in one commit, open a pull request, and merge it once CI is green. Then repeat step 1 on the bump commit.
3. Re-derive the release facts: the commit list since the last tag, the tag gap for the cadence rule, and the package visibility. Do not carry numbers over from an earlier release.
4. Create an annotated tag `vX.Y.Z` on the commit that passed steps 1 and 2, and push it: `git tag -a vX.Y.Z -m vX.Y.Z` then `git push origin vX.Y.Z`. Never move or re-point a tag after it is pushed.
5. Watch the `Release` run. `release.yml` builds the native binaries for `linux-amd64`, `linux-arm64` and `macos-arm64`, then creates the GitHub release with checksums. `images.yml` builds and pushes `ghcr.io/orchard-cde/orchard-ui-backend:vX.Y.Z` for `linux/amd64` and `linux/arm64`. The GitHub release does not depend on the image job, and the image job does not depend on the native builds.
6. Verify (below).
7. Release notes are the workflow's auto-generated notes (`generate_release_notes: true`). For a release with breaking changes, the notes carry no migration guidance, so anyone upgrading must read the breaking pull requests.

## Verification

Before the tag: the green CI run on the tagged commit (Procedure step 1). Neither release workflow runs tests, so that run is the only build and test evidence for the release commit.

After publish:

- `gh release view vX.Y.Z` lists the three binary tarballs, the jars if any, and `checksums-sha256.txt`.
- `docker buildx imagetools inspect ghcr.io/orchard-cde/orchard-ui-backend:vX.Y.Z` shows both `linux/amd64` and `linux/arm64`, and the digest matches the one in the run's step summary.
- The package is public: `gh api /orgs/orchard-cde/packages/container/orchard-ui-backend --jq .visibility` must print `public`. The command needs the `read:packages` scope. If it prints `private`, stop and get the owner's go-ahead. Then set the package to public on its page (Package settings, Danger Zone, Change visibility, Public) and tell the owner. A public package cannot be made private again.

This does not cover the image's runtime behaviour, which the release workflow does not start. The published image has not been run from the registry.

## Failure

- A build or image job fails on the tag: re-run the failed run on the same tag. The tag is not moved. A re-run pushes the same image tags again, overwriting any image pushed before the failure.
- A re-run cannot fix it: fix on `main` and cut the next patch. Leave the broken tag in place. Deleting a tag is shared state and needs the owner's go-ahead.
- A GHCR tag was published but is wrong: do not overwrite it. Cut a patch. Deleting a GHCR tag also needs the owner's go-ahead.

## Not used

- The `Create Release` workflow (`.github/workflows/create-release.yml`) is broken by branch protection. Do not run it.
- Do not run `gh release create` by hand. Push the tag and let the workflow create the release.
