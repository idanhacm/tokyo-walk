// The four zelkovas beside Kaminarimon (wardTree in streets.js), grown like
// every other tree (trees-grow.js) so that they match the rest of the ward
// and sway with it, their crowns narrowed and lifted clear of the stall
// signs and leaning away from the stalls and the gate's eaves. They stand in
// the paving, with no tufts at their feet. Lengths are metres in the gate's
// frame, where the street runs along z.
function gateTree(x, z, h) {
  const s = Math.sign(x),
    front = z > 0;
  return growTree(x, z, h, 1, true, {
    kind: 'zelkova',
    narrow: front ? 1.12 : 0.7,
    clear: front ? 3.7 : 5.1,
    shift: front ? [-s * 1.4, 0.4] : [-s * 0.6, -1.1],
    bare: true,
  });
}
