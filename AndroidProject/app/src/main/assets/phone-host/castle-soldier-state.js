/* Serialization helpers for the existing Adventure invasion ledger. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SightlineCastleSoldierState=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function refsList(refs){var out=[];refs.forEach(function(ref){(ref._soldierRecords||[]).forEach(function(r){out.push({ref:ref,record:r});});});return out;}
  function snapshot(refs){
    return {version:1,records:refsList(refs).map(function(item){var r=item.record,a=r.actor;
      if(a){r.health=Math.max(0,Number(a.hp)||0);r.armor=Math.max(0,Number(a.armor)||0);r.alive=!!a.alive;r.infected=!!a.infected||!!r.infected;if(a.weapon)r.weapon=a.weapon;if(a.aiAmmo)r.ammo=a.aiAmmo;}
      var ammo=r.ammo||{},p=r.post,cp=a&&a.infected?{x:a.x,y:a.y||0,z:a.z}:r._conversionPosition;
      return{id:r.id,owner:r.owner,index:r.index,operatorId:r.operatorId,royal:!!r.royal,health:r.health,maxHealth:r.maxHealth,armor:r.armor,alive:!!r.alive,infected:!!r.infected,weapon:r.weapon,ammo:{mag:ammo.mag,res:ammo.res,reload:ammo.reload},post:p?{x:p.x,y:p.y||0,z:p.z}:null,role:r.role,order:r.order,shotCooldown:Math.max(0,Number(r._shotCooldown)||0),conversionPending:!!r._conversionPending,conversionAt:Number.isFinite(r._conversionAt)?r._conversionAt:null,conversionTarget:Number.isInteger(r._conversionTarget)?r._conversionTarget:null,conversionPosition:cp?{x:cp.x,y:cp.y||0,z:cp.z}:null,convertedZombieIndex:Number.isInteger(r._convertedZombieIndex)?r._convertedZombieIndex:null,infectionRemaining:a&&a.infected?Math.max(0,Number(a.infT)||0):null};
    })};
  }
  function restore(refs,pack,weapons,operators,validPost,elapsed,validPosition){
    if(!pack||pack.version!==1||!Array.isArray(pack.records))return false;
    var current=refsList(refs),map=Object.create(null),saved=Object.create(null),i;
    if(current.length!==pack.records.length)return false;
    for(i=0;i<current.length;i++){var item=current[i],r=item.record;if(!r||typeof r.id!=='string'||map[r.id]||r.actor)return false;map[r.id]=item;}
    for(i=0;i<pack.records.length;i++){
      var q=pack.records[i],entry=q&&map[q.id],a=q&&q.ammo,p=q&&q.post;
      var cp=q&&q.conversionPosition;if(!entry||saved[q.id]||q.owner!==entry.record.owner||q.index!==entry.record.index||!!q.royal!==!!entry.record.royal||!weapons[q.weapon]||!operators(q.operatorId)||typeof q.alive!=='boolean'||typeof q.infected!=='boolean'||q.alive&&q.infected||!Number.isFinite(q.health)||!Number.isFinite(q.maxHealth)||q.maxHealth<=0||q.health<0||q.health>q.maxHealth||q.alive!==(q.health>0)||!Number.isFinite(q.armor)||q.armor<0||!a||!Number.isFinite(a.mag)||a.mag<0||!Number.isFinite(a.res)||a.res<0||!Number.isFinite(a.reload)||a.reload<0||p&&(!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.z)||!validPost(p))||cp&&(!Number.isFinite(cp.x)||!Number.isFinite(cp.y)||!Number.isFinite(cp.z)||validPosition&&!validPosition(cp)))return false;
      saved[q.id]=q;
    }
    current.forEach(function(item){var r=item.record,q=saved[r.id];r.operatorId=q.operatorId;r.health=q.health;r.maxHealth=q.maxHealth;r.armor=q.armor;r.alive=q.alive;r.infected=q.infected;r.weapon=q.weapon;r.ammo={mag:q.ammo.mag,res:q.ammo.res,reload:q.ammo.reload};if(q.post)r.post={x:q.post.x,y:q.post.y,z:q.post.z};r.role=typeof q.role==='string'?q.role:r.role;r.order=typeof q.order==='string'?q.order:'defend';r._shotCooldown=Math.max(0,Number(q.shotCooldown)||0);r._infectionRemaining=Number.isFinite(q.infectionRemaining)?Math.max(0,q.infectionRemaining):null;r._conversionPending=!!q.conversionPending||!!(!q.alive&&q.infected&&r._infectionRemaining!==null&&q.convertedZombieIndex==null);r._conversionAt=Number.isFinite(q.conversionAt)?q.conversionAt:Math.max(0,Number(elapsed)||0)+(r._infectionRemaining||0);r._conversionTarget=Number.isInteger(q.conversionTarget)?q.conversionTarget:0;r._conversionPosition=q.conversionPosition?{x:q.conversionPosition.x,y:q.conversionPosition.y,z:q.conversionPosition.z}:null;r._convertedZombieIndex=Number.isInteger(q.convertedZombieIndex)?q.convertedZombieIndex:null;});
    refs.forEach(function(ref){if(ref._soldierRecords)ref._simLosses=ref._soldierRecords.reduce(function(n,r){return n+(r.alive?0:1);},0);});return true;
  }
  return{snapshot:snapshot,restore:restore};
});
