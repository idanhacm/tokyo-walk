# Contributing to Tokyo Walk

## Choose one place to improve

Start with [tasks ready to claim](https://github.com/idanhacm/tokyo-walk/issues?q=is%3Aissue+is%3Aopen+in%3Atitle+Task+label%3A%22help+wanted%22). Choose a single unclaimed task. P1 is the highest priority. The [23 ward trackers](https://github.com/idanhacm/tokyo-walk/issues?q=is%3Aissue+in%3Atitle+%2223%22+sort%3Acreated-asc) describe longer-term goals. [Taitō #6](https://github.com/idanhacm/tokyo-walk/issues/6) is active.

**Minimum model requirement for contributions** is opus5.5 or a newer Opus release, or astra6.3 or a newer Astra release. Use one of these models and identify the exact release in the PR. This is a contributor policy, separate from the inexpensive models planned for in-game residents. The owner reviews the declaration. GitHub cannot verify which model produced a change.

1. Read the [ward skill](.agents/skills/tokyo-ward/SKILL.md). Load it as `$tokyo-ward` in a compatible agent or give its contents to the approved model.
2. Check claims and open PRs on the task and ward tracker. Comment on the task with your route, layer and files. For example, “I’m taking the Nakamise tea stall in wards/taito/layers/tea-stall.js. I’ll verify entry and exit from both ends.” Leave other routes available.
3. Fork this repository. Clone your fork and create a branch. Replace YOUR_HANDLE with your GitHub handle.

```sh
git clone https://github.com/YOUR_HANDLE/tokyo-walk.git
cd tokyo-walk
git remote add upstream https://github.com/idanhacm/tokyo-walk.git
git switch -c ward/taito-stall-entrances
python3 tools/build.py taito -o preview.html
```

Open preview.html in a WebGL 2 browser. Build from source after each change. Python 3.10 or newer is sufficient for packaging. The checked-in index.html is a snapshot maintained by the owner.

## Parallel work

- Put geometry, control points and local logic under `wards/<slug>/`. See the [ward format](docs/ward-format.md). You can build two wards at once with separate output names.
- Within a ward, agree on an origin first. Give each collaborator a distinct file. The scene integrator wires the pieces together. Record seams using geographic coordinates and check both sides of each border.
- Coordinate changes to src, vendor, textures, tools or shared formats in a separate PR. Keep the shared engine functional for every playable ward. Avoid committing generated previews, caches, raw map tiles or unrelated changes.
- If you pause, leave a short progress note so the next contributor knows what is free.

## Multiplayer and residents

Build the first shared walk on loopback with two independent browser sessions. Keep solo play offline and make joining explicit. Use temporary IDs, room-local state and fictional avatars. Test movement while the other player stands still, disconnects, rejoining, map travel and room isolation. The [multiplayer milestone](https://github.com/idanhacm/tokyo-walk/issues/35) tracks the integration.

Use synthetic conversations and a simulated provider to measure calls, latency and cost per room-hour. Give every resident separate context. Listeners in the same room can share one generated line. Keep model credentials server-side. Measure bandwidth and usage locally before the owner chooses hosting, a provider and a spending cap. Never post credentials in an issue or PR.

## Quality and privacy

The target is full photorealism at street level. Compare geometry, perspective, scale, lighting, shadows, materials and distant silhouettes against references you may use. Describe what remains approximate. Submit original or appropriately licensed work with its source, license, attribution and modifications. Do not upload unlicensed photography, map captures or proprietary models.

Use real public geography with generic shop categories and fictional people. Exclude real businesses, branding, identifying faces, names, registration plates, private addresses, private interiors and personal stories. Check screenshots, metadata, file paths and Git author settings before publishing. Use GitHub’s no-reply address if you prefer. GitHub usernames and published Git history can be public.

## Hall of Fame

Each contributor receives credit at the spawn wall. Choose your own public alias or anonymous credit. For your first merged contribution, include one new file under `credits/` using an unrelated random identifier. Reuse your existing entry on later PRs. Choose one of these formats.

```json
{"alias":"MoonlitPath"}
```

```json
{"anonymous":true}
```

The alias limit is 24 letters, numbers, underscores, spaces or hyphens. Do not identify another person or add an email, business name or legal identity. The build accepts exactly one field per file: `anonymous` must be the literal `true`, and repeated fields, numeric flags, blank aliases or extra fields stop the build with a message that names the file but never its contents (`python3 -m unittest discover -s tools -p test_credits.py` covers these cases). The owner checks consent and duplicates at review. The game reads these files on build. It never extracts names from commit metadata. Request a credit change by editing your file. Previous public commits may still be visible.

## Verify and submit

1. Run `python3 tools/check.py` and build your ward. Open the output offline. Test desktop and touch, including spawn, a connected walk, collisions, each changed stop, map taps, boundary, lighting, Hall of Fame and return. Check the browser console and network log. GitHub Actions repeats the check on every PR, builds each ward and loads it in headless Chromium. It walks forward, opens the map, travels to the last stop, saves a photo, copies a spot link and follows it back after pressing R, failing on script errors, network requests or broken controls. To run the same smoke test locally, run `npm install --no-save playwright@1.63.0 && npx playwright install chromium` (the version CI uses), then `node tools/smoke.cjs preview.html`. CI also runs `node tools/smoke.cjs --full` on Taitō; run it locally for graphics or shared-code changes. It visits every map stop at 1440 × 900, finds a stop by name, saves a photo, starts the on-foot guide, cycles the light, resets and opens the Hall of Fame, then repeats map travel, the touch stick and lighting on an iPhone 13 viewport. `--self-test` confirms that a broken temporary copy fails. CI also runs the feature checks in `tests/`: map pin resume, pond reflection fades, the Sumida seam walk and river approach fixtures, the tea stall kettle, the frame time readout and an idle Hall of Fame. Each folder's README explains its check. To compare performance before and after a change, run `node tools/perf.cjs preview.html` on both builds: it prints the load time and, at every stop, the median and slowest frame, the draw calls per frame (with those into the shadow map or reflection) and the triangles drawn.
2. Include daytime and nighttime screenshots (`node tools/shots.cjs preview.html --stops 1,2 --light day,night` saves them as JPEGs with the display hidden; `--plain` turns off bloom and grading), the tested browser and viewport, load time or frame rate, reference rights and known issues. Retest Taitō when changing shared code. Keep any AI service optional. Never commit tokens, personal data or conversations.
3. Update from upstream, stage only your changes, commit and push to your fork.

```sh
git fetch upstream
git rebase upstream/main
git add wards/taito/ credits/
git diff --cached --stat
git commit -m "Make Nakamise stall entrances walkable"
git push -u origin HEAD
```

Open a PR against upstream main. Fill in the template and use **Refs #6** for a partial Taitō change. Avoid automatic closing keywords on ward trackers. Only the owner can merge. Contributors work through forks and PRs. The owner refreshes the playable snapshot and checks credit before releasing a build.
