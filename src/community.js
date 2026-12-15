// Original, reproducible foliage. A leaf cluster is drawn once per material.
function canopy(seed) {
  const roll = random(seed);
  return paint(1024, 1024, (g) => {
    const branch = (x, y, a, length, depth) => {
      let X = x + Math.sin(a) * length,
        Y = y - Math.cos(a) * length;
      g.lineWidth = depth * depth * 0.7 + 1;
      g.strokeStyle = '#674d34';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(X, Y);
      g.stroke();
      if (depth > 0) {
        for (let i = -1; i <= 1; i++)
          branch(
            X,
            Y,
            a + i * (0.44 + roll() * 0.41) + (roll() - 0.5) * 0.55,
            length * (0.62 + roll() * 0.18),
            depth - 1,
          );
      } else
        for (let i = 0; i < 68; i++) {
          const angle = roll() * 2 * PI,
            r = 58 * Math.sqrt(roll()),
            dy = Math.sin(angle) * r;
          g.fillStyle = 'hsl(' + (63 + roll() * 25) + ' 44% ' + (30 + roll() * 33 - dy * 0.17) + '%)';
          g.beginPath();
          g.ellipse(
            X + Math.cos(angle) * r,
            Y + dy,
            4 + roll() * 7,
            3 + roll() * 4,
            roll() * PI,
            0,
            PI * 2,
          );
          g.fill();
        }
    };
    for (let i = -2; i <= 2; i++) branch(512, 852, i * 0.46, 204, 4);
  });
}

// Credits are chosen explicitly. Never read git author names or profile data.
function seeCredits() {
  const [name, area, x, z, yaw] = stops[0];
  travel([name, area, x, z, yaw + PI, 0.012]);
}
// The wall shows up to 8 rows of 3 names. Larger lists are split into pages
// that advance on their own, so the board never outgrows the spawn area.
const creditColumns = 3,
  creditRows = 8,
  creditPageSeconds = 8,
  creditViewMetres = 90; // beyond this the names are too small to read
function creditPages(names) {
  const size = creditColumns * creditRows,
    pages = [];
  for (let i = 0; i < names.length; i += size) pages.push(names.slice(i, i + size));
  return pages.length ? pages : [[]];
}
function drawCredits(c, w, h, names, page, pages) {
  c.fillStyle = '#182c32';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#c9994e';
  c.lineWidth = 6;
  c.strokeRect(19, 19, w - 38, h - 38);
  c.fillStyle = '#f7bf6d';
  c.textAlign = 'center';
  c.font = '600 43px ' + font;
  c.fillText('T O K Y O   /   2 3', w / 2, 104);
  c.fillStyle = '#fcf2d9';
  c.font = 'bold 100px ' + font;
  c.fillText('Hall of Fame', w / 2, 227);
  c.fillStyle = '#fbd79d';
  if (!credits.length) {
    c.font = '48px ' + font;
    c.fillText('Tokyo Walk contributors', w / 2, 392);
  }
  names.forEach((name, i) => {
    const inRow = Math.min(names.length - creditColumns * Math.floor(i / creditColumns), creditColumns);
    // Shrink long aliases instead of squeezing them, down to a legible minimum.
    c.font = '48px ' + font;
    const size = Math.max(30, Math.min(48, (48 * 440) / c.measureText(name).width));
    c.font = size + 'px ' + font;
    c.fillText(
      name,
      w / 2 + ((i % creditColumns) - (inRow - 1) / 2) * 464,
      350 + Math.floor(i / creditColumns) * 82,
      444,
    );
  });
  if (pages > 1) {
    c.fillStyle = '#c9994e';
    c.font = '600 38px ' + font;
    c.fillText('Page ' + (page + 1) + ' of ' + pages + '  ·  ' + credits.length + ' contributors', w / 2, h - 52);
  }
}
function hallOfFame() {
  const [, , x, z, yaw] = stops[0],
    pages = creditPages(credits),
    rows = Math.max(1, Math.ceil(pages[0].length / creditColumns));
  const height = Math.max(2.2, 1.36 + rows * 0.32 + (pages.length > 1 ? 0.3 : 0));
  let page = 0,
    shownAt = null, // when the current page last came into view
    bounds = null;
  const board = paint(1536, Math.round(height * 256), (c, w, h) => drawCredits(c, w, h, pages[0], 0, pages.length));
  // Pages turn only while the board can be seen, so a player resting far away
  // costs no texture uploads or redraws. Coming back restarts the reading time.
  const view = new T.Frustum(),
    viewMatrix = new T.Matrix4();
  const inView = () => {
    if (!bounds || camera.position.distanceTo(bounds.getCenter(new T.Vector3())) > creditViewMetres) return false;
    camera.updateMatrixWorld();
    viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    return view.setFromProjectionMatrix(viewMatrix).intersectsBox(bounds);
  };
  if (pages.length > 1)
    setInterval(() => {
      const t = performance.now();
      if (!inView()) return void (shownAt = null);
      shownAt ??= t;
      if (t - shownAt < creditPageSeconds * 1000) return;
      shownAt = t;
      page = (page + 1) % pages.length;
      const canvas = board.image;
      drawCredits(canvas.getContext('2d'), canvas.width, canvas.height, pages[page], page, pages.length);
      board.needsUpdate = true;
      dirty = true;
    }, 500);
  material('signCredits', board, { emissive: 0xffffff, emissiveMap: board, emissiveIntensity: 0.5 });
  combine(() =>
    at(x, z, yaw, () =>
      at(0, 5.25, PI, () => {
        box(0, 0, 0, 6.54, 0.37, 0.7, 0x615655);
        box(0, 0.37, 0, 6.31, height + 0.48, 0.39, wood);
        box(0, 0.85 + height, 0, 6.77, 0.17, 0.72, dark);
        wall(0, 0.6, 0.201, 6, height, white, 'signCredits');
        obstacle(0, 0, 6.6, 0.7);
        const [u, v] = world(0, 0);
        bounds = new T.Box3(new T.Vector3(u - 3.4, 0, v - 3.4), new T.Vector3(u + 3.4, 1.4 + height, v + 3.4));
      }),
    ),
  );
}
