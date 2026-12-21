// Restore the numeric ward map before any city layer reads it. The first
// point of a feature is relative to the previous feature's first point.
// Subsequent points are relative to the previous point in this feature.
function unpackWard(base, encoded) {
  const bytes = atob(encoded);
  let offset = 0;
  function read() {
    let value = 0;
    for (let shift = 0; shift <= 28 && offset < bytes.length; shift += 7) {
      const b = bytes.charCodeAt(offset++);
      value |= (b & 127) << shift;
      if (b < 128) return value >>> 0;
    }
    throw Error('Incomplete ward map');
  }
  function delta() {
    const n = read();
    return (n >>> 1) ^ -(n & 1);
  }
  function features(tags) {
    const rows = new Array(read());
    let startX = 0, startZ = 0;
    for (let j = 0; j < rows.length; j++) {
      const header = read(), count = Math.floor(header / tags);
      const row = tags === 1 ? [] : [header % tags];
      let x = startX, z = startZ;
      for (let k = 0; k < count; k++) {
        x += delta();
        z += delta();
        if (!k) { startX = x; startZ = z; }
        row.push(x / 10, z / 10);
      }
      rows[j] = row;
    }
    return rows;
  }
  base.roads = features(5);
  base.rail = features(1);
  base.buildings = features(2);
  if (read()) {
    base.heights = base.buildings.map(() => {
      const h = read();
      return h ? [h / 10, read()] : null;
    });
  }
  if (offset !== bytes.length) throw Error('Trailing ward data');
  return base;
}
