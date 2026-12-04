#!/usr/bin/env bash
#
# Release the selected workspace packages, pushing each release commit with its tag.
#
#   RELEASE_FILTER           pnpm filter selecting the packages to release (default: [HEAD^])
#   DEFAULT_BRANCH           branch to push the release commits and tags to (default: master)
#   RETRY_SLEEP_SECONDS      base delay between push retries (default: 15)
#   PUBLISH_POLL_SECONDS     delay between registry checks while rescuing a failed publish (default: 10)
#   PUBLISH_CONFIRM_SECONDS  delay between registry checks after a publish (default: 20)
#
# Never pass `--` to `pnpm run`: pnpm forwards the separator literally, so the script
# would never see `--no-push` and versioner would pull and push on its own.
# `set -f`: filter tokens and versions are handed to pnpm/node/git verbatim.
set -uo pipefail
set -f

filter=${RELEASE_FILTER:-[HEAD^]}
branch=${DEFAULT_BRANCH:-master}
retry_sleep=${RETRY_SLEEP_SECONDS:-15}
publish_poll=${PUBLISH_POLL_SECONDS:-10}
confirm_poll=${PUBLISH_CONFIRM_SECONDS:-20}
state_dir=${RUNNER_TEMP:-/tmp}/release-state
summary=${GITHUB_STEP_SUMMARY:-/dev/null}
mkdir -p "$state_dir"

pkg_field() { node -e "console.log(require(process.argv[1]).$2)" "$PWD/$1/package.json"; }
npm_latest() {
  npm view "$1" version >"$state_dir/npm-view.out" 2>"$state_dir/npm-view.err"
  if [ "$?" -ne 0 ]; then
    grep -q E404 "$state_dir/npm-view.err" && return 3
    return 1
  fi
  tail -n 1 "$state_dir/npm-view.out"
}
is_published() {
  [ "$(curl -s -m 30 -o /dev/null -w '%{http_code}' \
    "https://registry.npmjs.org/${1//\//%2F}/$2")" = "200" ]
}
poll_registry() {
  polls=0
  while [ "$polls" -lt "$3" ]; do
    is_published "$1" "$2" && return 0
    polls=$((polls + 1))
    [ "$polls" -lt "$3" ] && sleep "$4"
  done
  return 1
}
wait_published() { poll_registry "$1" "$2" 12 "$publish_poll"; }
confirm_published() { poll_registry "$1" "$2" 30 "$confirm_poll"; }
note() { printf '::notice::%s\n' "$1"; }
report() { printf '::error::%s\n' "$1"; }

bundle_state() {
  git bundle create "$state_dir/release.bundle" HEAD $run_tags "^refs/remotes/origin/$branch" \
    >/dev/null 2>&1 || true
}

mark_remaining() {
  seen=0
  for candidate in $selected; do
    if [ "$seen" -eq 1 ]; then
      not_attempted="$not_attempted ./$candidate"
    fi
    [ "$candidate" = "$1" ] && seen=1
  done
}

# 0 pushed, 2 pushed after merging origin/$branch, 1 not pushed
push_release() {
  tag=$1
  merged_during_push=0
  attempt=1
  while [ "$attempt" -le 3 ]; do
    if git push --atomic origin "HEAD:refs/heads/$branch" "refs/tags/$tag" 2>"$state_dir/push.err"; then
      [ "$merged_during_push" -eq 1 ] && return 2
      return 0
    fi
    if grep -Eq 'remote rejected|already exists' "$state_dir/push.err"; then
      bundle_state
      report "push of $tag was rejected by the remote (conflicting refs); not merging"
      return 1
    fi
    if grep -Eq 'non-fast-forward|fetch first' "$state_dir/push.err"; then
      printf '::warning::push of %s was rejected as non-fast-forward; merging origin/%s\n' "$tag" "$branch"
      if ! git fetch --no-tags origin "+refs/heads/$branch:refs/remotes/origin/$branch" ||
        ! git merge --no-edit -m "chore(release): merge origin/$branch" "refs/remotes/origin/$branch"; then
        git merge --abort >/dev/null 2>&1 || true
        bundle_state
        report "$tag could not be merged onto origin/$branch; the release was not pushed"
        return 1
      fi
      merged_during_push=1
      attempt=$((attempt + 1))
      continue
    fi
    [ "$attempt" -lt 3 ] || break
    printf '::warning::atomic push failed (attempt %s); retrying\n' "$attempt"
    sleep $((attempt * retry_sleep))
    attempt=$((attempt + 1))
  done
  bundle_state
  report "push of $tag failed; the release commit and tag exist only locally"
  return 1
}

selected=
selection_error=0
unmatched_required=
for token in $filter; do
  token_selected=0
  dirs=$(pnpm --filter "$token" exec pwd 2>/dev/null) || selection_error=1
  for dir in $dirs; do
    [ -d "$dir" ] || continue
    token_selected=1
    rel=${dir#"$PWD"/}
    case " $selected " in
      *" $rel "*) ;;
      *) selected="$selected $rel" ;;
    esac
  done
  if [ "$token_selected" -eq 0 ]; then
    printf '::warning::no package matched filter token %s\n' "$token"
    case "$token" in
      ./*) unmatched_required="$unmatched_required $token" ;;
      *) [ "${GITHUB_EVENT_NAME:-}" = "workflow_dispatch" ] && unmatched_required="$unmatched_required $token" ;;
    esac
  fi
done

if [ -n "${unmatched_required# }" ]; then
  for token in ${unmatched_required# }; do
    report "filter token matched no package: $token"
  done
  printf '### Release\n\nFilter `%s` matched no package; nothing was released.\n' "$filter" >>"$summary"
  exit 1
fi

if [ -z "${selected# }" ]; then
  if [ "$selection_error" -ne 0 ]; then
    report "package selection failed: pnpm could not resolve filter '$filter'"
    exit 1
  fi
  note "no package matched '$filter'; nothing to release"
  printf '### Release\n\nNo package matched `%s`.\n' "$filter" >>"$summary"
  exit 0
fi

released=
failed=
diverged=
not_attempted=
no_commits=
run_tags=
incomplete=

for rel in $selected; do
  name=$(pkg_field "$rel" name)
  version=$(pkg_field "$rel" version)
  short=${name##*/}
  short=${short#plugin-}

  newest_tag=$(git tag --list "$short-v*" --sort=-v:refname | head -n 1)
  if [ -n "$newest_tag" ] &&
    [ "$(git rev-parse -q --verify "refs/tags/$newest_tag^{commit}")" = "$(git rev-parse HEAD)" ]; then
    note "$name is already released at $newest_tag; nothing changed since"
    continue
  fi

  latest=$(npm_latest "$name")
  latest_status=$?
  if [ "$latest_status" -eq 1 ]; then
    report "$name: could not read the latest version from npm; skipping"
    failed="$failed $name@$version"
    continue
  fi
  if [ -n "$latest" ] && [ "$latest" = "$version" ] &&
    ! git rev-parse -q --verify "refs/tags/$short-v$version" >/dev/null; then
    report "$name@$version is the latest on npm but tag $short-v$version is missing"
    diverged="$diverged $name@$version"
    continue
  fi
  if [ -n "$latest" ] && [ "$latest" != "$version" ]; then
    report "$name's latest published version $latest does not match the tree version $version"
    diverged="$diverged $name@$version"
    continue
  fi

  before=$(git rev-parse HEAD)
  status=0
  GIT_CONFIG_COUNT=1 \
  GIT_CONFIG_KEY_0=remote.origin.pushurl \
  GIT_CONFIG_VALUE_0=disabled \
    pnpm run package:release "$PWD/$rel" --no-push || status=$?

  new_version=$(pkg_field "$rel" version)
  if [ "$new_version" = "$version" ]; then
    if [ "$status" -ne 0 ]; then
      report "$name: versioner exited with $status before changing the version"
      failed="$failed $name@$version"
    else
      note "$name has no matching commits; skipped"
      no_commits="$no_commits ./$rel"
    fi
    continue
  fi

  tag="$short-v$new_version"
  if [ "$(git rev-parse HEAD)" = "$before" ]; then
    git reset --hard "$before" >/dev/null
    report "$name@$new_version: versioner exited with $status before committing; the version bump was rolled back"
    failed="$failed $name@$new_version"
    continue
  fi
  if [ "$(git rev-parse -q --verify HEAD^)" != "$before" ]; then
    bundle_state
    mark_remaining "$rel"
    report "$name@$new_version: versioner rewrote history; stopped before tagging or pushing"
    failed="$failed $name@$new_version"
    break
  fi

  if [ "$status" -ne 0 ] &&
    [ "$(git rev-parse -q --verify "refs/tags/$tag^{commit}")" != "$(git rev-parse HEAD)" ] &&
    ! wait_published "$name" "$new_version"; then
    git tag -d "$tag" >/dev/null 2>&1
    git reset --hard "$before" >/dev/null
    report "$name@$new_version did not appear on the registry; its release commit and tag were rolled back. If npm staged it, \`npm stage approve\` the version before retrying"
    failed="$failed $name@$new_version"
    continue
  fi

  pnpm exec prettier --write "$rel/CHANGELOG.md" >/dev/null 2>&1 || true
  if ! git add "$rel/CHANGELOG.md"; then
    bundle_state
    mark_remaining "$rel"
    report "$name@$new_version: could not stage $rel/CHANGELOG.md; stopped before pushing"
    failed="$failed $name@$new_version"
    break
  fi
  if ! git diff --cached --quiet -- "$rel/CHANGELOG.md"; then
    if ! git commit --no-verify --amend --no-edit; then
      bundle_state
      mark_remaining "$rel"
      report "$name@$new_version: could not amend the changelog into the release commit; stopped before pushing"
      failed="$failed $name@$new_version"
      break
    fi
  fi
  if ! git tag -f "$tag" >/dev/null; then
    bundle_state
    mark_remaining "$rel"
    report "$name@$new_version: could not move tag $tag onto the release commit; stopped before pushing"
    failed="$failed $name@$new_version"
    break
  fi
  run_tags="$run_tags refs/tags/$tag"

  merged=0
  push_release "$tag"
  push_status=$?
  if [ "$push_status" -eq 1 ]; then
    mark_remaining "$rel"
    failed="$failed $name@$new_version"
    break
  fi
  [ "$push_status" -eq 2 ] && merged=1

  released="$released $name@$new_version"
  if [ "$status" -ne 0 ]; then
    report "$name@$new_version was published but versioner exited with $status"
    failed="$failed $name@$new_version"
  elif ! confirm_published "$name" "$new_version"; then
    report "$name@$new_version is not visible on the registry yet, although its release commit and tag are already pushed. Either the registry is still caching a successful publish, or npm staged the version and it needs \`npm stage approve\`; reconcile by hand instead of rewriting the pushed release"
    failed="$failed $name@$new_version"
  else
    note "$name@$new_version released"
  fi

  if [ "$merged" -eq 1 ]; then
    mark_remaining "$rel"
    [ -z "$not_attempted" ] || incomplete=1
    printf '::warning::origin/%s was merged to push %s; stopping before the remaining packages (their dist and lockfile predate the merge)\n' \
      "$branch" "$tag"
    break
  fi
done

printf '### Release\n\n- released:%s\n- failed:%s\n- diverged:%s\n- not attempted:%s\n- no matching commits:%s\n' \
  "${released:- none}" "${failed:- none}" "${diverged:- none}" "${not_attempted:- none}" \
  "${no_commits:- none}" >>"$summary"

if [ -n "${not_attempted# }" ]; then
  printf '\nnot attempted — re-dispatch with packages=%s\n' "${not_attempted# }" >>"$summary"
fi

no_release=0
if [ "${GITHUB_EVENT_NAME:-}" = "workflow_dispatch" ] && [ -z "${released# }" ]; then
  report "workflow_dispatch released no package; nothing was published"
  no_release=1
fi

[ -z "${failed# }" ] && [ -z "${diverged# }" ] && [ -z "$incomplete" ] && [ "$no_release" -eq 0 ]
