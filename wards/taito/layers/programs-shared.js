// Shared programs: lit materials that differ only in which of a picture,
// a normal map and an emissive map they carry compile one program between
// them instead of one each. Each material of such a group is given the
// group's maps (a white or flat stand-in where it has none) and a uniform
// that says which of them are its own; the shader reads a map only where it
// is. A branch on a uniform costs next to nothing even on a software
// renderer, which skips a branch that no pixel of a quad takes, and every
// pixel comes out as with the material's own program. Fewer programs to link
// and to build for the first draw make a shorter load. sharePrograms() runs
// before the view's programs are compiled (start() and firstView() in
// src/walk.js); a material that is already compiled, or that brings a map
// its group lacks, keeps a program of its own.
//
// The choice is made in three.js's own map, emissive and normal map chunks
// (sharedChunks), behind SHARED_MAPS, which only a shared material defines,
// so a shader patch that replaces one of those chunks still finds it. The
// emissive chunk also skips its texture read wherever the emissive light is
// still black, as on every façade: black times the picture is black.
const sharedGroups = new Map(),
  sharedSlots = ['map', 'normalMap', 'emissiveMap'];
// Stand-ins for a missing picture or emissive map (white) and normal map
// (flat), so a shader that read one anyway would draw the same.
let sharedBlank = null,
  sharedFlat = null;
// Groups by everything that makes a program but these maps: the kind of
// material, its shader patches (its cache key) and its state. Only opaque
// street finishes, whose patches leave these chunks alone.
function sharedSignature(m) {
  if (!(m.isMeshLambertMaterial || (m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial))) return null;
  if (m.customProgramCacheKey === T.Material.prototype.customProgramCacheKey) return null;
  // Floodlit finishes (floodlit() in hozomon.js) join the street's groups,
  // whose programs then all carry the floodlights.
  const key = sharedKey(m);
  if (key !== 'street') return null;
  if (m.transparent || m.alphaHash || m.alphaToCoverage || m.normalMapType !== T.TangentSpaceNormalMap) return null;
  for (const k of ['alphaMap', 'aoMap', 'lightMap', 'bumpMap', 'displacementMap', 'roughnessMap', 'metalnessMap', 'envMap', 'specularMap', 'gradientMap'])
    if (m[k]) return null;
  if (m.defines && Object.keys(m.defines).some((d) => d !== 'STANDARD')) return null;
  if (sharedSlots.some((k) => m[k] && (m[k].channel || m[k].isVideoTexture))) return null;
  return [m.type, key, m.alphaTest > 0, m.side, m.vertexColors, m.flatShading, m.fog, m.dithering, m.toneMapped, m.premultipliedAlpha, m.forceSinglePass].join('|');
}
function sharedKey(m) {
  const key = String(m.customProgramCacheKey());
  return typeof floodShader === 'function' ? key.replace(/^floodlit:/, '') : key;
}
// The floodlights' uniforms for a street finish that is not floodlit.
const sharedFloodFrame = { value: new T.Vector4() },
  sharedFloodNone = { value: 2 };
// Adds the shared paths to three.js's chunks, once. False if a chunk is not
// as expected, and then nothing is shared.
function sharedChunks() {
  const C = T.ShaderChunk;
  if (C.map_fragment.includes('SHARED_MAPS')) return true;
  const read = 'vec4 sampledDiffuseColor = texture2D( map, vMapUv );',
    emissive = 'vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );',
    normal = 'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;\n\tmapN.xy *= normalScale;\n\tnormal = normalize( tbn * mapN );';
  const frame = 'mat3 tbn = getTangentFrame( - vViewPosition, normal,';
  if (C.map_fragment.split(read).length !== 2 || C.emissivemap_fragment.split(emissive).length !== 2 || C.normal_fragment_maps.split(normal).length !== 2) return false;
  const begin = C.normal_fragment_begin.indexOf(frame),
    end = begin < 0 ? -1 : C.normal_fragment_begin.indexOf(');', begin);
  if (end < 0 || C.normal_fragment_begin.split(frame).length !== 2) return false;
  const close = C.emissivemap_fragment.lastIndexOf('#endif');
  if (!C.emissivemap_fragment.slice(0, close).trim().endsWith('totalEmissiveRadiance *= emissiveColor.rgb;')) return false;
  C.map_fragment = C.map_fragment.replace(
    read,
    `#ifdef SHARED_MAPS
	vec4 sampledDiffuseColor = vec4( 1.0 );
	if ( sharedMaps.x > .5 ) sampledDiffuseColor = texture2D( map, vMapUv );
	#else
	${read}
	#endif`,
  );
  C.emissivemap_fragment =
    C.emissivemap_fragment.slice(0, close).replace(
      emissive,
      `if ( totalEmissiveRadiance != vec3( 0.0 ) ) {
	vec4 emissiveColor = vec4( 1.0 );
	#ifdef SHARED_MAPS
	if ( sharedMaps.z > .5 )
	#endif
	emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );`,
    ) +
    '}\n' +
    C.emissivemap_fragment.slice(close);
  // The tangent frame only where the material has a normal map of its own.
  C.normal_fragment_begin =
    C.normal_fragment_begin.slice(0, begin) +
    `#ifdef SHARED_MAPS
		mat3 tbn = mat3( 1.0 );
		if ( sharedMaps.y > .5 ) tbn = getTangentFrame( - vViewPosition, normal, vNormalMapUv );
		#else
		${C.normal_fragment_begin.slice(begin, end + 2)}
		#endif` +
    C.normal_fragment_begin.slice(end + 2);
  C.normal_fragment_maps = C.normal_fragment_maps.replace(
    normal,
    `#ifdef SHARED_MAPS
	if ( sharedMaps.y > .5 ) {
	#endif
	${normal}
	#ifdef SHARED_MAPS
	}
	#endif`,
  );
  return true;
}
function sharePrograms() {
  // Signs that take the paper lanterns' program (temple-finish.js).
  if (typeof templeLanterns === 'function') templeLanterns();
  if (!sharedChunks()) return;
  if (!sharedBlank) {
    sharedBlank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    sharedFlat = new T.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    sharedBlank.needsUpdate = sharedFlat.needsUpdate = true;
  }
  const found = new Set(Object.values(materials));
  scene.traverse((o) => {
    if (o.isMesh) for (const m of [o.material].flat()) if (m) found.add(m);
  });
  const fresh = new Map();
  for (const m of found) {
    if (m.userData.shared !== undefined || renderer.properties.has(m)) continue;
    const sign = sharedSignature(m);
    if (!sign) continue;
    m.userData.shared = null;
    if (!fresh.has(sign)) fresh.set(sign, []);
    fresh.get(sign).push(m);
  }
  for (const [sign, list] of fresh) {
    let group = sharedGroups.get(sign);
    if (!group) {
      // A group's maps are fixed by the materials that first form it.
      const slots = sharedSlots.filter((k) => list.some((m) => m[k]));
      if (new Set(list.map((m) => sharedSlots.map((k) => !!m[k]).join())).size < 2) continue;
      const base = sharedKey(list[0]);
      group = { slots, key: base + '|shared:' + slots.join('+'), flood: base === 'street' && typeof floodShader === 'function' };
      sharedGroups.set(sign, group);
    }
    for (const m of list) if (sharedSlots.every((k) => !m[k] || group.slots.includes(k))) shareProgram(m, group);
  }
}
// Gives m its group's maps and program.
function shareProgram(m, { slots, key, flood }) {
  for (const k of slots) if (!m[k]) m[k] = k === 'normalMap' ? sharedFlat : sharedBlank;
  // x: the picture is the material's own, y: the normal map is, z: the
  // emissive map is. Read at each upload, so the flags follow the maps if
  // they change.
  const flags = new T.Vector3(),
    real = (k) => !!m[k] && m[k] !== sharedBlank && m[k] !== sharedFlat,
    uniform = {
      get value() {
        return flags.set(real('map') ? 1 : 0, real('normalMap') ? 1 : 0, real('emissiveMap') ? 1 : 0);
      },
    };
  const before = m.onBeforeCompile;
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    if (flood && !shader.uniforms.floodKind) floodShader(shader, sharedFloodFrame, sharedFloodNone);
    shader.uniforms.sharedMaps = uniform;
    if (!shader.fragmentShader.includes('#define SHARED_MAPS'))
      shader.fragmentShader = '#define SHARED_MAPS\nuniform vec3 sharedMaps;\n' + shader.fragmentShader;
  };
  m.customProgramCacheKey = () => key;
  m.userData.shared = key;
}
