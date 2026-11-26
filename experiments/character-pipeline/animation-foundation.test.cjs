'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const animation=require('../../AndroidProject/app/src/main/assets/www/character-animation-foundation.js');

test('canonical stance is exclusive and locomotion never feeds posed joints back into gait',()=>{
  assert.deepEqual(animation.normalizeStance(1,1),{prone:1,crouch:0,stand:0});
  assert.deepEqual(animation.normalizeStance(-2,.25),{prone:.25,crouch:0,stand:.75});
  assert.throws(()=>animation.normalizeStance(NaN,0),/finite/);
  for(const phase of [-9,-1,0,1,9])assert.equal(animation.gaitSwing(0,phase,.6,0),0);
  assert.equal(animation.gaitSwing(.1,1,.6,0),Math.sin(1)*.6);
  assert.equal(animation.gaitSwing(.4,1,.6,.4),0);
});

test('two-bone solver keeps both authored segments fixed and reports unreachable targets',()=>{
  const out={elbow:[0,0,0],end:[0,0,0]};
  animation.solveTwoBone([0,0,0],[.2,-.2,-.5],[0,-1,0],.312,.292,out);
  assert.ok(out.residual<1e-12);assert.ok(out.upperError<1e-12);assert.ok(out.lowerError<1e-12);
  animation.solveTwoBone([0,0,0],[0,0,-1],[0,-1,0],.312,.292,out);
  assert.ok(Math.abs(out.reach-(.312+.292-.0001))<1e-12);
  assert.ok(Math.abs(out.residual-(1-(.312+.292-.0001)))<1e-12);
  assert.ok(out.upperError<1e-12&&out.lowerError<1e-12);
});

test('weapon root fit reconciles both hand sockets without changing weapon orientation',()=>{
  const root={x:.12,y:1.22,z:-.31},q={x:0,y:Math.sin(.31/2),z:0,w:Math.cos(.31/2)};
  const rotate=(v,out)=>{
    const x=v[0],y=v[1],z=v[2],qx=q.x,qy=q.y,qz=q.z,qw=q.w;
    out.x=(1-2*(qy*qy+qz*qz))*x+2*(qx*qy-qz*qw)*y+2*(qx*qz+qy*qw)*z;
    out.y=2*(qx*qy+qz*qw)*x+(1-2*(qx*qx+qz*qz))*y+2*(qy*qz-qx*qw)*z;
    out.z=2*(qx*qz-qy*qw)*x+2*(qy*qz+qx*qw)*y+(1-2*(qx*qx+qy*qy))*z;
    return out;
  };
  const right=rotate([0,0,0],{}),left=rotate([-.0442,.0269,-.2768],{});
  const shoulders={right:{x:.2172,y:1.4296,z:.0236},left:{x:-.2172,y:1.4296,z:.0236}};
  const fit=animation.fitWeaponRoot(root,right,left,shoulders.right,shoulders.left,.604,.604,{margin:.005,maxShift:.18},{});
  assert.equal(fit.feasible,true);assert.ok(fit.shift<.18);assert.ok(fit.rightError<=.001&&fit.leftError<=.001);
  const released=animation.fitWeaponRoot(root,right,rotate([-.0115,-.0269,-.124],{}),shoulders.right,shoulders.left,
    .604,.604,{margin:.005,maxShift:.18,leftActive:true},{});
  assert.equal(released.feasible,true);
  const impossible=animation.fitWeaponRoot(root,right,[0,0,0],{x:0,y:0,z:0},{x:3,y:0,z:0},.604,.604,{},{});
  assert.equal(impossible.possible,false);assert.equal(impossible.feasible,false);
  const limited=animation.fitWeaponRoot(root,right,left,{x:0,y:0,z:0},{x:0,y:0,z:0},.1,.1,{maxShift:.001},{});
  assert.ok(limited.shift<=.001000001);assert.equal(limited.feasible,false);
});
