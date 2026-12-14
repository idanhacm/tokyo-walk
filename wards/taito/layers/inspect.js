// Read-only signs beside Kaminarimon that a visitor can inspect.
// The two vertical boards stand at local x = ±8.82 m, 0.5 m south of the gate
// axis frame used in landmarks() (origin -24.3, -52; rotated 0.076 rad), and
// face south toward the spawn. World positions are derived from that frame.
function inspectGateSigns() {
  const signs = {
    '-1': {
      label: 'sign',
      title: '浅草仲見世 · Nakamise',
      text:
        'Asakusa Nakamise. This board marks the start of the shopping street that runs about 250 metres ' +
        'north from Kaminarimon to Hōzōmon. The stalls along it are generic in this game.',
    },
    1: {
      label: 'sign',
      title: '雷門通り · Kaminarimon-dōri',
      text:
        'Kaminarimon-dōri. The avenue in front of the gate runs east toward the Sumida River and west ' +
        'toward Tawaramachi. Walk straight ahead through the gate for Nakamise.',
    },
  };
  at(-24.3, -52, 0.076, () => {
    for (const s of [-1, 1]) {
      const [x, z] = world(s * 8.82, 0.5),
        [ax, az] = world(s * 8.82, 1.5);
      inspectable({ x, z, nx: ax - x, nz: az - z, ...signs[s] });
    }
  });
}
