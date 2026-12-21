// Test-only instrumentation. Measure the linked program at first use, once
// per program. Never infer texture use from shader source or frame timing.
function installGroundProbe(cap) {
  const p = WebGL2RenderingContext.prototype;
  const stats = window.__streetGL = { programs: [], errors: [] };
  const owners = new WeakMap(), seen = new WeakMap();
  const get = p.getParameter, use = p.useProgram;
  p.getParameter = function (key) {
    const value = get.call(this, key);
    if (key !== this.MAX_TEXTURE_IMAGE_UNITS) return value;
    stats.hardware = value;
    stats.limit = cap ? Math.min(cap, value) : value;
    return stats.limit;
  };
  function inspect(gl, program) {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      stats.errors.push(gl.getProgramInfoLog(program) || 'Link failed');
      return null;
    }
    const names = [];
    for (let i = 0, n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i < n; ++i) {
      const { type, size, name } = gl.getActiveUniform(program, i);
      // WebGL2 float, integer and shadow samplers, including 3D and arrays.
      if ([0x8b5e, 0x8b5f, 0x8b60, 0x8b62, 0x8dc1, 0x8dc4, 0x8dc5,
        0x8dca, 0x8dcb, 0x8dcc, 0x8dcf, 0x8dd2, 0x8dd3, 0x8dd4, 0x8dd7].includes(type))
        names.push(...Array(size).fill(name));
    }
    // These three materials sample textures only in the fragment stage.
    const kind = names.includes('aggregate') ? 'paving' : names.includes('asphaltRelief') ? 'asphalt'
      : names.includes('waveSlopes') ? 'water' : null;
    if (!kind) return null;
    const row = { kind, names, draws: 0 };
    stats.programs.push(row);
    return row;
  }
  p.useProgram = function (program) {
    if (program && !seen.has(program)) seen.set(program, inspect(this, program));
    owners.set(this, program && seen.get(program));
    return use.call(this, program);
  };
  for (const key of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const draw = p[key];
    p[key] = function (...args) {
      const row = owners.get(this);
      if (row && args[key.startsWith('drawArrays') ? 2 : 1] > 0) row.draws++;
      return draw.apply(this, args);
    };
  }
}

function checkGround(stats, required = ['paving', 'asphalt', 'water']) {
  if (!stats?.limit) throw Error('WebGL2 fragment texture limit was not measured');
  if (stats.errors.length) throw Error(stats.errors.join('\n'));
  for (const { kind, names } of stats.programs) {
    if (names.length > stats.limit) throw Error(kind + ' uses ' + names.length + '/' + stats.limit + ' texture units');
    if (kind !== 'water' && !names.includes('rainCover')) throw Error(kind + ' lost shelter');
    if ((kind === 'water' || stats.limit >= 17) && !names.includes('rainRipples')) throw Error(kind + ' lost its rain sheet');
  }
  const counts = {};
  for (const kind of required) {
    const rows = stats.programs.filter((r) => r.kind === kind && r.draws);
    if (!rows.length) throw Error('No draw for ' + kind);
    counts[kind] = Math.max(...rows.map((r) => r.names.length));
  }
  return { hardware: stats.hardware, limit: stats.limit, ...counts };
}
module.exports = { installGroundProbe, checkGround };
