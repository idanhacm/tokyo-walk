// Check the actual program emitted by the builder against each source map.
// This runs without a browser, renderer or external dependencies.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const python = `
import json, sys
sys.path.insert(0, 'tools')
from build import map_source
print(json.dumps(map_source(sys.stdin.read())))
`;
function check(source, packed) {
  const [decoder, expr] = JSON.parse(execFileSync('python3',['-c',python], {
    input: source, encoding:'utf8', maxBuffer:32*1024*1024,
  }));
  if (packed !== undefined) assert.equal(!!decoder, packed);
  const actual = new Function(decoder + '\nreturn ' + expr)();
  // JSON drops the sign of zero, which has no spatial meaning here.
  assert.deepEqual(JSON.parse(JSON.stringify(actual)),JSON.parse(JSON.stringify(JSON.parse(source))));
}
for (const ward of readdirSync('wards',{withFileTypes:true})) {
  if (!ward.isDirectory()) continue;
  check(readFileSync('wards/'+ward.name+'/map.json','utf8'),ward.name === 'taito' ? true : undefined);
  console.log(ward.name + ' decoded map matches all source features.');
}
const data={ roads:[[1,-11.7,3.1,-11.9,3.5]],rail:[],buildings:Array(512).fill([0,-11,2,-10,2,-10,3]) };
check(JSON.stringify(data),true);
data.roads[0][1]=.007;
check(JSON.stringify(data),false);
