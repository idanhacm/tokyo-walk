// No renderer needed. Play through with the same step cap as a slow laptop.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const source=readFileSync('wards/taito/layers/kinako.js','utf8').split('function kinakoKit')[0];
const run=Function('assert','hz','localStorage',source+`
const reduced=false,PI=Math.PI,f=kinako,dt=1/hz,impact={active:false},sprint={active:false};
const streetObjects={},teaTrip={},samples={},guide=null;
const ramen={shops:new Map([[f.shop,{at:{s:0,c:1},entry:{x:0,z:0},door:0}]])};
const impactMissing=()=>false,clamp=(v,l,h)=>Math.max(l,Math.min(v,h)),peopleRemoteWrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
let dirty=false,clear=true;
const player={x:0,z:2.25},streetReach=()=>clear;
const homePoint=(_,u,v)=>[u,v],relativeTo=(_,x,z)=>[x,z],kinakoKit=()=>({root:{}});
const soundAt=()=>{},hint=()=>{},kinakoPose=()=>{};
function wait(t){for(let i=0;i<Math.ceil(t*hz);i++)kinakoStep(dt)}
function face(p,h){
 player.yaw=Math.atan2(p.x-player.x,player.z-p.z);
 player.pitch=Math.atan2(h-1.664,Math.hypot(p.x-player.x,p.z-player.z));
}
function use(act){
 const t=kinakoTarget();
 assert.equal(t?.act,act);
 kinakoUse(t);
}
wait(1);
if(f.friend){face(f.cat,.27);use('play');
assert.equal(kinakoFlight(f.play),.07);
assert.ok(f.play.t<0);
wait(3);assert.equal(f.play,null);return}
face(f.cat,.27);
clear=false;assert.equal(kinakoTarget(),undefined);kinakoBell();assert.ok(!f.shy);
clear=true;kinakoBell();wait(1);
assert.ok(f.shy);face(f.cat,.27);use('calm');wait(2);
assert.ok(!f.shy);face(f.cat,.27);use('pet');wait(2);
player.x=-2.22;player.z=.15;face(f.ball,.07);use('find');
assert.ok(f.carrying && !f.friend);wait(1);
player.x=0;player.z=2.2;face(f.cat,.27);use('play');
assert.ok(f.play && !f.friend);
for(let i=0;i<=130;i++)assert.ok(kinakoFlight({t:i/100})>=.07);
wait(2.6);
assert.ok(f.friend && !f.play);
const u=f.u;
face(f.cat,.27);use('play');
assert.equal(kinakoFlight(f.play),.07);
assert.ok(f.play.t<0 && f.rest.u*u>0);
wait(3);
assert.ok(f.u*u<0 && !f.play);
wait(3);dirty=false;wait(2);assert.equal(dirty,false,'idle cat should sleep');
player.x=-30;wait(.3);assert.ok(!f.kit.root.visible);
player.x=0;wait(.3);assert.ok(f.near && f.friend && f.kit.root.visible);
impact.active=true;wait(.3);assert.ok(!f.near);
`);
for(const hz of [4,11,30,60,120]){
 let memory='broken';
 const store={getItem:()=>memory,setItem:(k,v)=>memory=v};
 run(assert,hz,store);
 assert.equal(memory,'friend');
 run(assert,hz,store);
 const denied=()=>{throw Error('storage disabled')};
 run(assert,hz,{getItem:denied,setItem:denied});
}
console.log('Kinako: reach, bell, reassurance, lost ball, two throws, idle, travel and storage passed at 4–120 Hz');
