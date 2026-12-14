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
function hallOfFame() {
  const [, , x, z, yaw] = stops[0],
    rows = Math.max(1, Math.ceil(credits.length / 3));
  const height = Math.max(2.2, 1.36 + rows * 0.32);
  const board = paint(1536, Math.min(4096, Math.round(height * 256)), (c, w, h) => {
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
    c.font = '48px ' + font;
    if (!credits.length) c.fillText('Tokyo Walk contributors', w / 2, 392);
    credits.forEach((name, i) =>
      c.fillText(
        name,
        w / 2 + ((i % 3) - (Math.min(credits.length - 3 * Math.floor(i / 3), 3) - 1) / 2) * 464,
        350 + Math.floor(i / 3) * 82,
        444,
      ),
    );
  });
  material('signCredits', board, { emissive: 0xffffff, emissiveMap: board, emissiveIntensity: 0.5 });
  combine(() =>
    at(x, z, yaw, () =>
      at(0, 5.25, PI, () => {
        box(0, 0, 0, 6.54, 0.37, 0.7, 0x615655);
        box(0, 0.37, 0, 6.31, height + 0.48, 0.39, wood);
        box(0, 0.85 + height, 0, 6.77, 0.17, 0.72, dark);
        wall(0, 0.6, 0.201, 6, height, white, 'signCredits');
        obstacle(0, 0, 6.6, 0.7);
      }),
    ),
  );
}
