// People, part four: other players. In a shared walk (multiplayer/client)
// each other walker is drawn as one of the crowd's own people, by the same
// program and levels of detail (people-body.js): a person in winter clothes
// whose coat or jacket takes the player's colour, walking with the remote
// walker's speed, stepping without sliding and turning with its heading;
// standing, the head looks round first and the body follows. The client
// finds this through window.tokyoFigure and keeps its plain figure where the
// hook is missing (other wards, older builds).
// Every other walker takes a slot in one shared set of meshes, made on the
// first join and kept: joining and leaving allocate nothing on the GPU.
const peopleRemote = { cap: 16, meshes: null, slots: [] };
// The meshes: the four levels, the shade under the feet and the sun's
// shadow, each instanced from its own small list (as the crowd's).
function peopleRemoteMeshes() {
  if (peopleRemote.meshes) return peopleRemote.meshes;
  if (typeof crowdReady !== 'function' || !crowdReady()) return null;
  const cap = peopleRemote.cap,
    fields = [['pMove', 0], ['pGait', 4], ['pBody', 8], ['pStyle', 12], ['pLook', 16], ['pColA', 20], ['pColB', 24], ['pExtra', 28], ['pWear', 32], ['pAct', 36]],
    lods = crowd.lods.map((m, i) => crowdMesh(m.geometry, m.material, crowd.bands[i][0], crowd.bands[i][1], cap, 40, fields)),
    shadow = crowdMesh(crowd.shadow.geometry, crowd.shadow.material, 0, PEOPLE_RANGE, cap, 8, [['sMove', 0], ['sSize', 4]]);
  shadow.renderOrder = 2;
  const g = new T.InstancedBufferGeometry();
  for (const [k, v] of Object.entries(shadow.geometry.attributes)) g.setAttribute(k, v);
  g.setIndex(shadow.geometry.index);
  g.instanceCount = 0;
  const sun = new T.Mesh(g, crowd.sun.material);
  Object.assign(sun, { frustumCulled: false, visible: false, receiveShadow: true, castShadow: false, renderOrder: 2 });
  scene.add(sun);
  peopleRemote.meshes = { lods, shadow, sun };
  return peopleRemote.meshes;
}
// A player's own person, from their id: an adult of either sex in a down
// jacket, a wool coat or a jacket in the player's colour; no umbrella, nothing
// that needs a hand.
function peopleRemoteLook(colour, id) {
  let seed = 7;
  for (const c of String(id ?? colour)) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const out = new Float32Array(28),
    Z = PEOPLE_ZONES,
    F3 = PEOPLE_F3;
  crowdLook(random(seed + 1), 'adult', CROWD_STREET, 0, out, 0);
  let f3 = out[27] & ~((1 << (Z.folded - 8)) | (1 << (Z.stick - 8)) | (1 << (Z.walker - 8)) | (1 << (Z.suitcase - 8)) | (1 << (Z.camera - 8)));
  if ((f3 & 3) === 0) f3 = (f3 & ~15) | 2 | (3 << F3.front);
  out[27] = f3;
  out[14] = colour & 0xffffff;
  out[4] = out[4] & ~((1 << Z.umbrella) | (1 << Z.handBag));
  if (out[8] < 0.8) out[8] = 0.86;
  out[20] &= ~(3 << PEOPLE_F2.item);
  return out;
}
const peopleRemoteWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Writes every slot's rows and picks the levels to draw by the camera's
// distance (with the crowd's margin, as crowdLists).
function peopleRemoteLists() {
  const M = peopleRemote.meshes;
  if (!M) return;
  const c = camera.position,
    L = M.lods.map((m) => m.userData),
    sh = M.shadow.userData,
    dark = [0.6, 0.5, 0.36][mode];
  for (const l of L) l.count = 0;
  sh.count = 0;
  for (const s of peopleRemote.slots) {
    if (!s.posed) continue;
    const d = Math.hypot(s.row[0] - c.x, s.row[2] - c.z);
    for (let i = 0; i < L.length; i++) if (d > crowd.bands[i][0] - PEOPLE_MARGIN && d < crowd.bands[i][1] + PEOPLE_MARGIN) crowdWrite(L[i], s.row);
    const H = s.row[8];
    s.shade.set([s.row[0], s.row[1], s.row[2], s.row[3], 0.28 + 0.06 * H, 0.3 + 0.18 * Math.min(1, s.row[5]), dark, H]);
    crowdWrite(sh, s.shade);
  }
  for (const mesh of [...M.lods, M.shadow]) {
    const U = mesh.userData;
    mesh.geometry.instanceCount = U.count;
    mesh.visible = U.count > 0;
    U.buffer.clearUpdateRanges();
    U.buffer.addUpdateRange(0, Math.max(1, U.count) * U.stride);
    U.buffer.needsUpdate = true;
  }
  M.sun.geometry.instanceCount = sh.count;
  M.sun.visible = sh.count > 0 && mode !== 2;
}
window.tokyoFigure = {
  // A handle for the client to add to the scene; null leaves it its own
  // plain figure.
  create(colour, id) {
    if (!peopleRemoteMeshes() || peopleRemote.slots.length >= peopleRemote.cap) return null;
    const handle = new T.Object3D(),
      look = peopleRemoteLook(colour, id),
      row = new Float32Array(40);
    row.set(look, 8);
    handle.userData.tokyoFigure = { row, shade: new Float32Array(8), posed: false, phase: 0, v: 0, h: 0, x: 0, z: 0, t: 0, at: [NaN, NaN], mode: -1 };
    peopleRemote.slots.push(handle.userData.tokyoFigure);
    return handle;
  },
  // Moves the person to a state from RemoteWalker.update(): place, heading,
  // speed. True when what is drawn changed.
  pose(handle, state) {
    const s = handle?.userData?.tokyoFigure;
    if (!s || !state || !Number.isFinite(state.x) || !Number.isFinite(state.z)) return false;
    const now = performance.now() / 1000,
      dt = s.posed ? Math.min(0.25, Math.max(0, now - s.t)) : 0,
      row = s.row,
      H = row[8],
      moved = s.posed ? Math.hypot(state.x - s.x, state.z - s.z) : 0,
      jump = moved > 6;
    s.t = now;
    // Speed, eased from the samples'; a player's quick walk shows as a brisk
    // walk, a run as a run.
    const want = state.motion > 0.02 && !jump ? Math.max(0, state.speed || 0) : 0;
    s.v = jump || !s.posed ? want : s.v + (want - s.v) * (1 - Math.exp(-6 * dt));
    if (s.v < 0.02 && want === 0) s.v = 0;
    const g = s.v > 3.2 ? s.v : Math.min(s.v, 1.85),
      S = crowdStride(H, g, false) * crowdStrideK(row[19]),
      walkW = clamp((g - 0.05) / 0.37, 0.3, 1);
    // The feet keep their place on the ground: the phase runs with the
    // distance covered over the stride the shader draws at that speed.
    if (!jump) s.phase = (s.phase + moved / (S * walkW)) % 1;
    // Heading: walking, the body turns to the walker's; standing, the head
    // turns first, the body once the look goes far round.
    const yaw = Number.isFinite(state.yaw) ? state.yaw : s.h,
      off = peopleRemoteWrap(yaw - s.h);
    if (!s.posed || jump) s.h = yaw;
    else if (s.v > 0.3 || Math.abs(off) > 0.7 || s.turn) {
      s.h = peopleRemoteWrap(s.h + off * (1 - Math.exp(-(s.v > 0.3 ? 9 : 5) * dt)));
      s.turn = Math.abs(peopleRemoteWrap(yaw - s.h)) > 0.12;
    }
    const head = clamp(-peopleRemoteWrap(yaw - s.h), -0.75, 0.75);
    s.x = state.x;
    s.z = state.z;
    const before = row[0] + 3 * row[2] + 5 * row[3] + 7 * row[4] + 11 * row[5] + 13 * row[36];
    row[0] = state.x;
    row[1] = crowdFloor(state.x, state.z);
    row[2] = state.z;
    row[3] = s.h;
    row[4] = s.phase;
    row[5] = g;
    row[6] = 0;
    row[7] = 0;
    row[36] = head;
    const c = camera.position,
      changed = !s.posed || before !== row[0] + 3 * row[2] + 5 * row[3] + 7 * row[4] + 11 * row[5] + 13 * row[36] || s.mode !== mode || Math.hypot(c.x - s.at[0], c.z - s.at[1]) > 0.5;
    s.posed = true;
    if (changed) {
      s.mode = mode;
      s.at = [c.x, c.z];
      peopleRemoteLists();
    }
    return changed;
  },
  dispose(handle) {
    const s = handle?.userData?.tokyoFigure;
    handle?.removeFromParent?.();
    if (!s) return;
    peopleRemote.slots = peopleRemote.slots.filter((x) => x !== s);
    peopleRemoteLists();
  },
};
