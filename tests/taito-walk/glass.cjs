// Insert only into the temporary test build. A red card moves behind the
// walker. Test the actual displayed pixels, including post-processing.
module.exports = function checkGlass(read) {
  const door = streetObjects.doors.reduce((a, b) =>
    Math.hypot(a.x + 16.28, a.z + 107.55) < Math.hypot(b.x + 16.28, b.z + 107.55) ? a : b);
  const card = new T.Mesh(new T.BoxGeometry(.40, .55, .045),
    new T.MeshBasicMaterial({ color: new T.Color(5, 0, 0) }));
  const size = renderer.getDrawingBufferSize(new T.Vector2());
  const w = size.x, h = size.y;
  const pixels = read || (() => {
    const gl = renderer.getContext(), data = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return data;
  });
  const scores = [];
  const previous = { ...player }, life = look.life, fov = camera.fov;
  look.life = false;
  camera.fov = 72;
  camera.updateProjectionMatrix();
  scene.add(card);
  try {
    for (const side of [1, -1]) {
      const at = (u, d) => new T.Vector3(door.x + door.c*u - door.s*d, 1.65, door.z + door.s*u + door.c*d);
      const here = at(0, side*1.5);
      Object.assign(player, {x: here.x, z: here.z, yaw: Math.atan2(door.s, door.c) + (side < 0 ? PI : 0), pitch: 0});
      placeCamera();
      camera.updateMatrixWorld();
      shadow();
      const frames = [];
      for (const u of [-.79, .79]) {
        card.position.copy(at(u, side*2.06));
        card.rotation.y = -Math.atan2(door.s, door.c);
        if (card.position.clone().applyMatrix4(camera.matrixWorldInverse).z <= 0) throw Error('Card in direct view');
        glazing.revision++;
        for (let i = 0; i < 3; i++) reflectGlass(performance.now() + 400*i);
        renderView();
        frames.push(pixels());
      }
      for (const [k, u] of [-.79, .79].entries()) {
        // The moving sash is 37 mm in front of the average wall plane.
        const p = at(u, .074 - side*2.06).project(camera);
        const cx = Math.round((p.x+1)*w/2), cy = Math.round((p.y+1)*h/2);
        const radius = Math.max(2, Math.round(h * camera.projectionMatrix.elements[5] * .012));
        let n = 0, delta = 0;
        for (let j = cy-radius; j <= cy+radius; j++) for (let i = cx-radius; i <= cx+radius; i++) {
          const o = 4*(j*w+i);
          const red = (a) => a[o] - a[o+1];
          delta += red(frames[k]) - red(frames[1-k]);
          n++;
        }
        scores.push(Math.round(delta/n));
        if (!(delta/n > 12)) throw Error('Wrong reflected position or missing glass ' + [side, u, cx, cy, delta/n]);
      }
    }
  } finally {
    scene.remove(card);
    card.geometry.dispose();
    card.material.dispose();
    Object.assign(player, previous);
    look.life = life;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    glazing.revision++;
    placeCamera();
    dirty = true;
  }
  return scores;
};
