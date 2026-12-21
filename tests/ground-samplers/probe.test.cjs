const { test } = require('node:test');
const assert = require('node:assert/strict');
const { installGroundProbe, checkGround } = require('./probe.cjs');

test('count arrays, observe draws and reject a 17th sampler even on a 32-unit machine', () => {
  class GL {
    MAX_TEXTURE_IMAGE_UNITS = 1;
    LINK_STATUS = 2;
    ACTIVE_UNIFORMS = 3;
    getParameter() { return 32; }
    useProgram() {}
    drawElements() {}
    getProgramParameter(prog, key) { return key === this.LINK_STATUS ? !prog.failed : prog.length; }
    getProgramInfoLog() { return 'broken link'; }
    getActiveUniform(prog, i) { return prog[i]; }
  }
  const probe = {};
  new Function('WebGL2RenderingContext', 'window', '(' + installGroundProbe + ')(16)')(GL, probe);
  const g = new GL(), s = probe.__streetGL;
  assert.equal(g.getParameter(g.MAX_TEXTURE_IMAGE_UNITS), 16);
  const tex = (name, size = 1, type = 0x8b5e) => ({ name, size, type });
  const draw = (program) => {
    g.useProgram(program);
    g.drawElements(4, 60);
  };
  const common = [tex('rainCover'), tex('canyonSky', 1, 0x8b5f), tex('canyonSun', 1, 0x8b5f),
    tex('directionalShadowMap[0]', 2), tex('shadowBounds[0]', 2), tex('other[0]', 8)];
  draw([tex('waveSlopes'), tex('rainRipples')]);
  assert.throws(() => checkGround(s), /No draw for paving/);
  draw([tex('aggregate'), ...common]);
  assert.throws(() => checkGround(s), /No draw for asphalt/);
  const street = [tex('asphaltRelief'), ...common];
  g.useProgram(street);
  g.drawElements(4, 0);
  assert.throws(() => checkGround(s), /No draw for asphalt/);
  draw(street);
  assert.deepEqual(checkGround(s), { hardware: 32, limit: 16, paving: 16, asphalt: 16, water: 2 });
  draw([...street, tex('rainRipples')]);
  assert.throws(() => checkGround(s), /asphalt uses 17\/16/);
  draw({ failed: true });
  assert.throws(() => checkGround(s), /broken link/);
});
