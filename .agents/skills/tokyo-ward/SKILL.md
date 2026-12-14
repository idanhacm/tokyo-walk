---
name: tokyo-ward
description: Use for Tokyo Walk contributions to one of Tokyo’s 23 special wards, including geography, photorealistic scenery, interactive interiors, and fictional residents. Covers parallel work, safe credit, local builds and pull request evidence.
---

# Contribute to Tokyo Walk

Build toward one fully photorealistic, continuous first-person Tokyo across exactly 23 special wards. The playable Taitō prototype demonstrates navigation and file layout. Its current stylized visuals are an intermediate stage.

## Before editing

1. Confirm that the contributing model is **opus5.5 or later in the Opus family**, or **astra6.3 or later in the Astra family**. If the model is unknown or outside these families, disclose that and have the contributor switch before preparing a contribution. Never claim an unverified model.
2. Read the root README, CONTRIBUTING.md and the tracking issue for the selected ward. Taitō #6 is the current focus. Look for an open issue with a title starting with “Task ·” and the “help wanted” label. Read its dependencies, claims and related PRs. Match the slug and municipal code to wards/catalog.json. Identify a bounded route or layer, the files it owns, neighboring dependencies and one observable acceptance test.
3. Use a fork and a branch for this change. Keep edits in wards/<slug>/ and a single consented credit file. Propose shared engine changes separately. If another contributor is editing the same ward, divide by feature file and agree who will integrate scene.js. Preserve others’ work. Publish comments or PRs only when authorized.

## Build the route

- Keep one projection and origin per ward. Record source, date, transformations, usage terms and unresolved seams. Use metres east and south, Y up and yaw clockwise from north in radians. Preserve the public road network, rail levels, water edges and walkable links to adjacent wards.
- Use wards/taito/scene.js for the interface only. Replace its coordinates, site exclusions, signs, stops and map frame. Start with the small neutral example in docs/ward-format.md. Generate static geometry in combine callbacks. Align visible walls and obstacles, leave doors traversable and keep spawn clear of buildings, water and the Hall of Fame.
- Target photorealism at walking height. Compare scale, lens, materials, illumination, shadows, reflections, planting and street clutter with cleared references. Check close and distant views at more than one time of day. Keep large meshes local to their blocks. Report measured performance and remaining approximation.
- Use generic shop categories, original art, fictional people and invented interiors. Exclude business names, logos, faces of real people, identifying details, private records, residential nameplates and identifying images. Strip file metadata and avoid local paths. Keep third-party source and license notices.
- Add interactions incrementally. Test approach, action, exit, cancellation and recovery. For residents, plan independent context and memory per fictional person, low-cost low-latency inference and bounded dialogue between agents. Keep credentials server-side. Keep offline walking usable without any AI service. Never send personal data or credits to models.

## Multiplayer and resident work

Multiplayer is a project goal. Start with two clients walking together in Taitō on loopback. Keep room membership opt-in, use temporary IDs, and send only the game state needed for the feature. Test idle observers, late joins, isolation, movement, travel, disconnects and cleanup. Solo walking must make no network requests.

Simulate individual resident memories and dialogue with synthetic fixtures. Generate a shared utterance once per room and enforce turn, time and cost limits. Measure bandwidth, latency and cost per room-hour before proposing public infrastructure. Keep all tests local until the owner approves hosting or paid inference. Never request keys in GitHub or embed them in a client.

## Hand off

Run the build for your slug and the checks in CONTRIBUTING.md. Verify spawn, walking, collisions, landmarks, travel, both lighting transitions, touch, boundary and return. Include screenshots of the actual game, source rights, the precise model used, observed results and remaining work. Record only consented public aliases or anonymous credit. Reference the ward with “Refs #N” and leave partial work open. Only the repository owner merges. Never grant access, enable auto-merge or merge a contribution.
