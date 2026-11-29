import { ArenaGame } from './game.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game-canvas');
const ready = $('ready-overlay');
const overlay = $('match-overlay');
const help = $('controls-dialog');
const replayControl=$('replay-level'), replayParent=replayControl.parentNode, replayNext=replayControl.nextSibling, replayClass=replayControl.className;
const campaignAreas=['nest','bridge','shrine','sanctuary','canopy','moonlit'];
function restoreReplayControl(){replayParent.insertBefore(replayControl,replayNext);replayControl.className=replayClass;replayControl.textContent='PLAY AGAIN';$('restart-button').hidden=false;}
function completionChoices(){replayControl.textContent='PLAY AGAIN';replayControl.hidden=false;replayControl.className='primary-button';document.querySelector('.match-dialog').insertBefore(replayControl,$('resume-button'));$('resume-button').textContent='CONTINUE';$('resume-button').dataset.action='continue-campaign';$('restart-button').hidden=true;$('continue-bridge').hidden=true;}
function showLoadedCompletion(info){showResult({...info,victory:true,bestCombo:0,playerHealth:100});$('match-eyebrow').textContent='SAVED ATTEMPT COMPLETE';$('match-description').textContent='This saved attempt is complete. Play Again restores its enemies in a new saved run. Continue returns to your campaign destination.';}
let lastState = { mode: 'ready', energy: 40 };
let sound = false;
let helpWasPlaying = false;
let toastTimer;
let lastClashStamp = null;
let difficultyLabel = 'ADAPTIVE COMBAT';

const game = new ArenaGame(canvas, {
  onUpdate: updateHUD,
  onPause(paused) {
    if (paused) showPause();
    else overlay.hidden = true;
  },
  onEnd: showResult,
  onAttemptLoaded: showLoadedCompletion,
  onAreaChanged() { ready.hidden = true; overlay.hidden = true; canvas.focus({ preventScroll: true }); },
  onNotice: toast,
});
game.setSound(false);

function updateHUD(state) {
  lastState = state;
  const creatures = state.encounter !== 'duel';
  document.body.classList.toggle('creature-encounter', creatures);
  $('enemy-name').textContent = state.nest ? 'SPIDER NEST' : creatures ? 'EMBER SPIDER' : 'Y–MAN';
  $('enemy-emblem').textContent = creatures ? '✦' : 'Y';
  $('enemy-intent-owner').textContent = creatures ? 'SPIDER INTENT' : 'Y–MAN INTENT';
  $('encounter-mode-label').textContent = state.nest ? 'SPIDER NEST' : creatures ? 'EMBER SPIDER' : 'SOLO BATTLE';
  $('encounter-mode-tag').textContent = state.nest ? '3 WAVES' : creatures ? 'SINGLE CREATURE' : 'VS AI';
  $('enemy-role').textContent = creatures ? 'CREATURE' : 'HUNTER AI';
  $('enemy-subtitle').textContent = creatures ? 'EMBER BROOD' : 'THE BRANCH LETTER';
  $('enemy-difficulty').textContent = creatures ? 'WATCH THE WIND-UP' : difficultyLabel;
  $('round-label').textContent = state.nest ? 'WAVE ' + state.nest.wave + ' / 3' : creatures ? 'EMBER SPIDER' : 'ROUND 01';
  $('encounter-objective').textContent = creatures ? 'CLEAR ENEMIES' : 'ELIMINATION';
  $('portal-progress').textContent = 'Portal runes: ' + (state.progress?.runeCount || 0) + '/3';
  $('nest-cleared').hidden = !state.progress?.clearedEncounters.includes('spider-nest');
  $('nest-cleared').textContent='Ember rune collected';
  const bridgeButton = document.querySelector('[data-encounter="bridge"]');
  bridgeButton.disabled = false;
  bridgeButton.textContent = 'Explore · Broken Skybridge';
  $('encounter-status').hidden = !creatures;
  $('encounter-status').textContent = state.nest ? (state.nest.cleared ? 'Nest cleared · Portal runes: ' + state.progress.runeCount + '/3' : 'Wave ' + state.nest.wave + '/3 · ' + state.nest.alive + ' alive · ' + state.nest.pending + ' incoming · Retry returns to start') : 'Single Ember Spider · Watch its bite and leap wind-ups';
  $('map-enemy').hidden = creatures;
  const mapCreatures = $('map-creatures');
  mapCreatures.replaceChildren(...(state.creatures || []).filter(actor => actor.hp > 0).map(actor => {
    const marker = document.createElement('i'); marker.className = 'map-enemy creature-marker';
    marker.style.left = (actor.x / (state.world?.width || 3200) * 100) + '%';
    marker.title = actor.role; return marker;
  }));
  document.querySelectorAll('[data-encounter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.encounter === state.encounter)));
  $('player-hp').textContent = Math.ceil(state.playerHealth);
  $('enemy-hp').textContent = creatures ? (state.creatures || []).filter(actor => actor.hp > 0).length : Math.ceil(state.enemyHealth);
  $('enemy-health-max').textContent = creatures ? ' / ' + (state.nest ? 3 : 1) + ' ALIVE' : ' / 100';
  $('player-health').style.width = `${state.playerHealth}%`;
  $('enemy-health').style.width = `${state.enemyHealth}%`;
  const stamina = Math.max(0, Math.min(100, state.playerStamina ?? 100));
  const enemyStamina = Math.max(0, Math.min(100, state.enemyStamina ?? 100));
  $('player-stamina').style.width = `${stamina}%`;
  $('enemy-stamina').style.width = `${enemyStamina}%`;
  $('player-stamina-value').textContent = Math.ceil(stamina);
  $('enemy-stamina-value').textContent = Math.ceil(enemyStamina);
  $('stamina-label').textContent = `${Math.ceil(stamina)} / 100`;
  $('defense-stamina-fill').style.width = `${stamina}%`;
  const playerDefense = state.defense?.player;
  const enemyDefense = state.defense?.enemy;
  $('player-guard-status').textContent = playerDefense?.guardBroken > 0 ? 'BROKEN' : state.guardActive ? 'BLOCKING' : playerDefense?.evadeTime > 0 ? 'EVADING' : 'GUARD';
  $('enemy-guard-status').textContent = enemyDefense?.guardBroken > 0 ? 'BROKEN' : state.enemyGuard ? 'BLOCKING' : enemyDefense?.evadeTime > 0 ? 'EVADING' : 'GUARD';
  $('guard-description').textContent = playerDefense?.guardBroken > 0 ? 'Guard broken · recovering' : state.guardActive ? 'Guard raised · release to recover' : 'Hold to block · time a parry';
  document.querySelectorAll('[data-guard]').forEach(button => {
    button.classList.toggle('guard-raised', !!state.guardActive);
    button.setAttribute('aria-pressed', String(!!state.guardActive));
  });
  document.body.classList.toggle('battle-active', state.mode === 'playing');
  const zoom = state.camera?.zoom ?? 1;
  $('camera-zoom').textContent = `${zoom.toFixed(2)}×`;
  const worldWidth = state.world?.width || 3200;
  $('world-span').textContent = worldWidth.toLocaleString('en-US');
  if (state.positions) {
    $('map-player').style.left = `${state.positions.player.x / worldWidth * 100}%`;
    $('map-enemy').style.left = `${state.positions.enemy.x / worldWidth * 100}%`;
  }
  const visibleWidth = (state.camera?.viewWidth || 1440) / zoom;
  const mapLeft = Math.max(0, (state.camera?.x ?? worldWidth / 2) - visibleWidth / 2) / worldWidth * 100;
  $('map-camera').style.left = `${mapLeft}%`;
  $('map-camera').style.width = `${Math.min(100 - mapLeft, visibleWidth / worldWidth * 100)}%`;
  const moves = { crescent: 'VERDANT CRESCENT', flame: 'SPIRIT FLAME', volley: 'THORN VOLLEY', heavy: 'HEAVY BLAST', blast: 'ENERGY BLAST', guard: 'BRANCH GUARD', evade: 'EVASIVE STEP', hunting: 'HUNTING' };
  $('enemy-move').textContent = state.enemyGuard ? 'BRANCH GUARD' : enemyDefense?.evadeTime > 0 ? 'EVASIVE STEP' : moves[state.enemyMove] || state.enemyMove || 'HUNTING';
  $('enemy-intent').classList.toggle('intent-defending', !!state.enemyGuard || enemyDefense?.evadeTime > 0);
  $('energy-value').textContent = Math.floor(state.energy);
  const form=state.overdriveActive||state.finalXReserved>0, reserve=state.overdriveRemaining||0, duration=state.overdriveDuration||12;
  $('burst-charge').style.width = `${form?reserve/duration*100:state.energy}%`;
  const burst = document.querySelector('[data-ability="burst"]');
  burst.classList.toggle('charged', form?reserve>=duration*.25:state.energy>=100);
  $('burst-description').textContent = form?(state.finalXReserved?'FINAL X COMMITTED':'Needs 25% reserve · consumes rest'):state.energy >= 100 ? 'READY TO UNLEASH' : `Energy ${Math.floor(state.energy)}%`;
  $('slash-description').textContent = form?'Three physical chain strikes':'Close-range combo';
  const names={slash:['BLADE SLASH','CHAIN REND','J'],cross:['CROSS STRIKE','SCARLET LANCE','U / W+U'],orbit:['INFERNO ORBIT','CRIMSON CYCLONE','S+J'],nova:['NOVA BREAKER','CRIMSON RIFT','I'],burst:['X–BURST','FINAL X','W+I']};
  for(const [key,[normal,transformed,keys]] of Object.entries(names))document.querySelectorAll(`[data-ability="${key}"], [data-touch-attack="${key}"]`).forEach(button=>{const label=button.querySelector('.ability-name');if(label)label.textContent=form?transformed:normal;button.setAttribute('aria-label',(form?transformed:normal)+' · '+keys);const tier=button.querySelector('.power-tier');if(tier)tier.textContent='PWR '+(key==='burst'?'IV':form&&key!=='slash'?'III':key==='orbit'?'II':key==='nova'?'III':'I');});
  $('cross-description').textContent=form?'Piercing · 8% reserve':'Ranged energy';$('orbit-description').textContent=form?'One hit per target · 12% reserve':'Spinning flame slash';$('nova-description').textContent=form?'Gather then burst · 17% reserve':'Explosive strike';
  $('overdrive-status').textContent = form?'OVERDRIVE · '+Math.ceil(reserve/duration*100)+'% RESERVE · DAMAGE +25%'+(state.counterReady?' · COUNTER READY':'')+(state.finalXReserved?' · FINAL X WIND-UP':''):'';
  $('transform-description').textContent = state.overdriveActive ? 'ACTIVE · Damage +25%' : state.energy >= 100 ? 'READY TO TRANSFORM' : 'Requires 100% energy';
  document.querySelector('[data-ability="transform"]').classList.toggle('charged', state.overdriveActive || state.energy >= 100);
  $('combo-display').textContent = state.combo >= 2 ? `${state.combo} HIT COMBO` : '';
  const labels = { completed:'SAVED ATTEMPT COMPLETE', ready: 'AWAITING CHALLENGER', playing: 'BATTLE IN PROGRESS', paused: 'BATTLE PAUSED', ended: 'BATTLE COMPLETE' };
  $('session-status').textContent = labels[state.mode] || '';
  $('pause-button').hidden = state.mode !== 'playing';
  $('battle-hint').textContent = state.mode === 'ready' ? 'YOUR FIGHT. YOUR RULES.' : form ? 'OVERDRIVE RESERVE · W+I FINAL X · PARRY FOR COUNTER' : state.energy >= 100 ? 'FULL ENERGY · W+I X–BURST / J+K OVERDRIVE' : 'STAY SHARP. STAY MOVING.';
  const max = { slash: .38, cross: 1.25, orbit: 3.2, laser: 4, nova: 5.5, dash: 1.45, evade: 2.2 };
  const laser = state.laser;
  $('laser-description').textContent = laser?.phase === 'charging' ? 'Charging…' : laser?.phase === 'firing' ? 'BEAM ACTIVE' : state.cooldowns?.laser > 0 ? `${state.cooldowns.laser.toFixed(1)}s cooldown` : 'Piercing beam';
  document.querySelector('[data-ability="laser"]').classList.toggle('firing', !!laser);
  for (const [key, seconds] of Object.entries(state.cooldowns || {})) {
    const button = document.querySelector(`[data-ability="${key}"]`);
    if (!button) continue;
    button.classList.toggle('on-cooldown', seconds > 0);
    if (key !== 'burst') button.querySelector('.cooldown-bar').style.width = `${Math.min(100, seconds / max[key] * 100)}%`;
  }
  const clash = state.clash;
  const recent = clash && state.time - clash.time < 1.1 && state.mode === 'playing';
  $('clash-banner').hidden = !recent;
  const clashStamp = recent ? `${clash.time}:${clash.outcome}:${clash.winner}` : null;
  if (recent && clashStamp !== lastClashStamp) {
    const cancel = clash.outcome === 'cancel';
    $('clash-banner').dataset.outcome = cancel ? 'cancel' : clash.winner === 'enemy' ? 'enemy-break' : 'player-break';
    $('clash-banner-label').textContent = cancel ? 'ATTACKS COLLIDED' : clash.winner === 'enemy' ? creatures ? 'SPIDER OVERPOWERS' : 'Y–MAN OVERPOWERS' : 'X–MAN OVERPOWERS';
    $('clash-banner-title').textContent = cancel ? 'CANCELLED' : 'BREAKTHROUGH';
    $('clash-banner-detail').textContent = cancel ? 'EQUAL POWER · NO DAMAGE' : 'STRONGER ATTACK CONTINUES';
  }
  lastClashStamp = clashStamp;
  const counts = state.clashes;
  const total = counts ? counts.cancels + counts.breakthroughs : 0;
  $('clash-total').textContent = total > 0 ? `${total} CLASH${total === 1 ? '' : 'ES'} THIS ROUND` : 'TIME YOUR COUNTER.';
  $('status-effects').textContent = [state.statusEffects?.rooted ? '♧ Root slowed' : '', state.statusEffects?.webbed ? '🕸 Webbed' : '', state.statusEffects?.poisoned ? '● Poisoned' : ''].filter(Boolean).join(' · ');
  $('map-platforms').replaceChildren(...(state.bridge?.platforms || []).map(platform => {
    const marker = document.createElement('i'); marker.className = 'map-platform';
    marker.style.left = platform.x / state.world.width * 100 + '%'; marker.style.width = platform.w / state.world.width * 100 + '%';
    marker.style.top = platform.y < 550 ? '1px' : '7px'; return marker;
  }));
  if (state.bridge) {
    $('enemy-name').textContent = 'SKYBRIDGE'; $('enemy-intent-owner').textContent = 'CREATURE INTENT';
    $('enemy-subtitle').textContent = 'BATS & EMBER SPIDERS';
    $('encounter-mode-label').textContent = 'BROKEN SKYBRIDGE'; $('encounter-mode-tag').textContent = 'TRAVERSAL';
    $('round-label').textContent = 'SKY RUINS'; $('encounter-objective').textContent = 'REACH THE SHRINE';
    $('enemy-health-max').textContent = ' NEARBY';
    $('enemy-hp').textContent = state.creatures.filter(actor => actor.hp > 0 && Math.abs(actor.x - state.positions.player.x) < 1000).length;
    $('encounter-status').textContent = state.bridge.cleared ? 'Forgotten Shrine entrance reached · Bridge cleared' : `Broken Skybridge · ${Math.round(state.bridge.distance / 4800 * 100)}% across · Entrance checkpoint · ${state.bridge.rewardCollected ? 'Sky cache collected' : 'Optional sky cache above'}`;
  }
  document.querySelectorAll('[data-encounter]').forEach(button => { button.disabled = button.dataset.encounter==='shrine'&&!state.progress?.clearedEncounters.includes('broken-skybridge') || button.dataset.encounter==='sanctuary'&&!state.progress?.clearedEncounters.includes('forgotten-shrine') || button.dataset.encounter==='canopy'&&!state.progress?.clearedEncounters.includes('stone-golem-sanctuary') || button.dataset.encounter==='moonlit'&&!state.progress?.clearedEncounters.includes('whispering-canopy'); });
  const shrineMenu=document.querySelector('[data-encounter="shrine"]');
  shrineMenu.textContent=shrineMenu.disabled?'Forgotten Shrine · Locked':state.progress?.checkpoint==='shrine-entrance'?'Continue · Forgotten Shrine':'Forgotten Shrine';
  const sanctuaryMenu=document.querySelector('[data-encounter="sanctuary"]');
  sanctuaryMenu.textContent=sanctuaryMenu.disabled?'Stone Golem Sanctuary · Locked':state.progress?.checkpoint==='sanctuary-entrance'?'Continue · Sanctuary':'Stone Golem Sanctuary';
  const huntMenu=document.querySelector('[data-encounter="moonlit"]');huntMenu.textContent=huntMenu.disabled?'Moonlit Hunt · Locked':state.progress?.checkpoint==='moonlit-entrance'?'Continue · Moonlit Hunt':'Moonlit Hunt';
  const canopyMenu=document.querySelector('[data-encounter="canopy"]');
  canopyMenu.textContent=canopyMenu.disabled?'Whispering Canopy · Locked':state.progress?.checkpoint?.startsWith('canopy-')?'Continue · Whispering Canopy':'Whispering Canopy';
  if (state.level) {
    const level = state.level;
    $('replay-level').hidden = false;
    $('encounter-status').hidden = false;
    $('encounter-status').textContent = !level.initialized ? 'Loading the complete Sky Ruins enemy roster…' : level.savedClear ? (level.portalActive ? 'Saved level cleared · 0 enemies remaining · Portal active · Replay Level restores combat' : 'Saved level cleared · Validating portal readiness · Replay Level restores combat') :
      'Defeat all enemies to activate the portal · ' + level.remaining + ' remaining · Nest ' + level.nestRemaining + ' · Bridge ' + level.bridgeRemaining;
    $('encounter-objective').textContent = level.portalActive ? 'PORTAL ACTIVE' : 'EXPLORE FREELY';
    $('world-span').textContent = '8,000';
    $('map-player').style.left = (state.positions.player.x + level.offset) / level.mapWidth * 100 + '%';
    const visible = (state.camera.viewWidth || 1440) / state.camera.zoom;
    const left = Math.max(0, state.camera.x - visible / 2 + level.offset);
    $('map-camera').style.left = left / level.mapWidth * 100 + '%';
    $('map-camera').style.width = Math.min(visible, level.mapWidth - left) / level.mapWidth * 100 + '%';
    $('map-creatures').replaceChildren(...level.markers.map(entry => {
      const marker = document.createElement('i');
      marker.className = 'map-enemy creature-marker' + (level.remaining <= 3 ? ' last-enemy' : '');
      marker.style.left = entry.x / level.mapWidth * 100 + '%';
      marker.title = entry.area + ' · ' + entry.kind; marker.setAttribute('aria-label', marker.title);
      return marker;
    }));
    $('map-platforms').replaceChildren(...(state.bridge?.platforms || []).map(platform => {
      const marker = document.createElement('i'); marker.className = 'map-platform';
      marker.style.left = (platform.x + level.offset) / level.mapWidth * 100 + '%'; marker.style.width = platform.w / level.mapWidth * 100 + '%';
      marker.style.top = platform.y < 550 ? '1px' : '7px'; return marker;
    }));
  } else $('replay-level').hidden = true;
  if(state.shrine){
    const shrine=state.shrine; $('replay-level').hidden=false;
    $('enemy-name').textContent='FLAME SPRITES';$('enemy-intent-owner').textContent='FLAME INTENT';
    $('enemy-subtitle').textContent='HOSTILE SHRINE GUARDIANS';$('encounter-mode-label').textContent='FORGOTTEN SHRINE';$('encounter-mode-tag').textContent='STAGE II';
    $('round-label').textContent='SHRINE';$('encounter-objective').textContent=shrine.altarActive?'ALTAR ACTIVE':'ACTIVATE ALTAR';
    $('enemy-hp').textContent=state.creatures.filter(a=>a.hp>0&&Math.abs(a.x-state.positions.player.x)<850).length;$('enemy-health-max').textContent=' NEARBY';
    $('encounter-status').hidden=false;$('encounter-status').textContent=shrine.altarActive?'Altar active · Rune 2/3 · Shrine exit unlocked':('Defeat all Flame Sprites to activate the altar · '+shrine.remaining+'/8 remaining · '+shrine.pending+' incoming');
    $('world-span').textContent='4,200';$('map-creatures').replaceChildren(...shrine.markers.map(a=>{const m=document.createElement('i');m.className='map-enemy creature-marker'+(shrine.remaining<=3?' last-enemy':'');m.style.left=a.x/4200*100+'%';m.title='Hostile Flame Sprite';return m;}));
    $('map-platforms').replaceChildren(...shrine.platforms.map(p=>{const m=document.createElement('i');m.className='map-platform';m.style.left=p.x/4200*100+'%';m.style.width=p.w/4200*100+'%';m.style.top=p.y<600?'1px':'7px';return m;}));
  }
  if(state.sanctuary){
    const b=state.sanctuary;
    $('replay-level').hidden=b.practice;
    $('enemy-name').textContent='STONE GOLEM';$('enemy-subtitle').textContent='SANCTUARY GUARDIAN';$('enemy-role').textContent='BOSS';
    $('enemy-hp').textContent=Math.ceil(b.hp);$('enemy-health-max').textContent=' / '+b.maxHp;$('enemy-health').style.width=(b.hp/b.maxHp*100)+'%';
    $('enemy-intent-owner').textContent='GOLEM INTENT';$('enemy-move').textContent=b.coreExposed?'CORE EXPOSED · ×1.5':b.state.toUpperCase();
    $('encounter-mode-label').textContent=b.practice?'GOLEM PRACTICE':'STONE GOLEM SANCTUARY';$('encounter-mode-tag').textContent='PHASE '+b.phase;
    $('round-label').textContent='PHASE '+b.phase;$('encounter-objective').textContent=b.gateReady?'SKY GATE ACTIVE':b.practice?'PRACTICE':'DEFEAT THE GUARDIAN';
    $('encounter-status').hidden=false;$('encounter-status').textContent=b.practice?'Boss practice · No campaign progress or rewards':b.cleared?(b.gateReady?'Sanctuary cleared · Rune 3/3 · Enter the Sky Gate →':'Sanctuary cleared · Sky Gate needs all three runes · Return left for missing runes'):'Defeat Stone Golem to claim the third rune · Safe entrance checkpoint';
  }
  if(state.hunt){
    const h=state.hunt,b=h.boss;
    $('enemy-name').textContent='NIGHTFANG';$('enemy-subtitle').textContent='MOONLIT HUNTER';$('enemy-role').textContent='BOSS & PACK';
    $('enemy-intent-owner').textContent='NIGHTFANG INTENT';$('enemy-move').textContent=b?.hp>0?(b.attack||b.state).toUpperCase():h.wolves?'CLEAR THE PACK':'CLEARED';
    $('enemy-hp').textContent=Math.ceil(b?.hp||0);$('enemy-health-max').textContent=' / '+(b?.maxHp||680);$('enemy-health').style.width=((b?.hp||0)/(b?.maxHp||680)*100)+'%';
    $('encounter-mode-label').textContent=h.practice?'NIGHTFANG PRACTICE':'MOONLIT HUNT';$('encounter-mode-tag').textContent='PHASE '+(b?.phase||2);
    $('round-label').textContent=h.darkness>0?'NIGHTFALL HUNT':'MOONLIT HUNT';$('encounter-objective').textContent=h.exitActive?'HUNT EXIT ACTIVE':'DEFEAT NIGHTFANG & PACK';
    $('encounter-status').hidden=false;$('encounter-status').textContent=(h.practice?'Isolated Practice · ':h.exitActive?'Moonlit Hunt cleared · Enter exit → · ':'Entrance checkpoint · ')+h.wolves+' wolves alive · '+h.calls+'/2 pack calls used';
    $('replay-level').hidden=h.practice;
    $('map-creatures').replaceChildren(...state.creatures.filter(a=>a.hp>0).map(a=>{const m=document.createElement('i');m.className='map-enemy creature-marker';m.style.left=a.x/3600*100+'%';m.title=a.kind;return m;}));
    $('map-platforms').replaceChildren(...h.platforms.map(p=>{const m=document.createElement('i');m.className='map-platform';m.style.left=p.x/3600*100+'%';m.style.width=p.w/3600*100+'%';m.style.top=p.y<800?'1px':'7px';return m;}));
  }
  if(state.canopy){
    const area=state.canopy,b=area.boss&&((area.practice&&!area.world)||area.boss.nearby&&area.boss.hp>0)?area.boss:null;
    $('replay-level').hidden=area.practice;
    $('enemy-name').textContent=b?'VINE TITAN':'WHISPERING CANOPY';$('enemy-subtitle').textContent=b?'ANCIENT ROOT GUARDIAN':'LEAF SPIRITS · SPIDERS · BATS';
    $('enemy-role').textContent=b?'FINAL BOSS':'FOREST CREATURES';$('enemy-intent-owner').textContent=b?'TITAN INTENT':'CREATURE INTENT';
    $('encounter-mode-label').textContent=area.practice?area.practiceLabel:'WHISPERING CANOPY';$('encounter-mode-tag').textContent=b?'PHASE '+b.phase:'WORLD II';
    $('round-label').textContent=b?'PHASE '+b.phase:'CANOPY';$('encounter-objective').textContent=area.exitActive?'FOREST EXIT ACTIVE':area.practice?'PRACTICE':'EXPLORE & CLEAR FOREST';
    if(b){$('enemy-hp').textContent=Math.ceil(b.hp);$('enemy-health-max').textContent=' / '+b.maxHp;$('enemy-health').style.width=(b.hp/b.maxHp*100)+'%';$('enemy-move').textContent=b.rootsExposed?'ROOTS EXPOSED · ×1.5':b.state.toUpperCase();}
    else{$('enemy-hp').textContent=state.creatures.filter(a=>a.hp>0&&Math.abs(a.x-state.positions.player.x)<900).length;$('enemy-health-max').textContent=' NEARBY';}
    $('encounter-status').hidden=false;$('encounter-status').textContent=area.practice?area.practiceLabel+' · No campaign save changes'+(area.world?' · '+area.remaining+'/'+area.total+' remaining':''):area.exitActive?'Forest cleared · Exit active → · Replay restores this forest only':'Defeat all forest enemies to activate the exit · '+area.remaining+'/'+area.total+' remaining · '+area.minions+' minions · '+area.pending+' pending';
    $('map-creatures').replaceChildren(...(!area.world?state.creatures:area.markers).filter(a=>a.hp!==0).map(a=>{const m=document.createElement('i');m.className='map-enemy creature-marker'+(area.world&&area.remaining<=3?' last-enemy':'');m.style.left=a.x/7000*100+'%';m.title=a.kind==='titan'||a.kind==='vine-titan'?'Vine Titan':a.kind;return m;}));
    $('map-platforms').replaceChildren(...area.platforms.map(p=>{const m=document.createElement('i');m.className='map-platform';m.style.left=p.x/7000*100+'%';m.style.width=p.w/7000*100+'%';m.style.top=p.y<800?'1px':'7px';return m;}));
  }
  if(state.attempt?.replay&&!$('encounter-status').hidden)$('encounter-status').textContent='Replay · '+$('encounter-status').textContent;
}

function start() {
  if(game.mode==='completed')return;
  restoreReplayControl();
  ready.hidden = true;
  overlay.hidden = true;
  game.start();
  canvas.focus({ preventScroll: true });
}
function restart() {
  restoreReplayControl();
  ready.hidden = true;
  overlay.hidden = true;
  game.restart();
  canvas.focus({ preventScroll: true });
}
$('replay-level').addEventListener('click', () => {
  restoreReplayControl();
  if(game.replayLevel()){ready.hidden=true;overlay.hidden=true;canvas.focus({preventScroll:true});toast('New replay saved · enemies restored · permanent progress preserved');}
});
function showPause() {
  $('continue-bridge').hidden = true;
  $('match-eyebrow').textContent = 'BATTLE PAUSED';
  $('match-title').textContent = 'CATCH YOUR BREATH.';
  $('match-description').textContent = 'The battlefield can wait. Your opponent won’t.';
  $('match-stats').hidden = true;
  $('resume-button').innerHTML = 'BACK TO BATTLE <svg class="icon"><use href="#i-play"/></svg>';
  $('resume-button').dataset.action = 'resume';
  overlay.hidden = false;
  if (!help.open) $('resume-button').focus({ preventScroll: true });
}
function showResult(result) {
  ready.hidden = true;
  $('match-eyebrow').textContent = result.encounter !== 'duel' ? (result.victory ? 'ENCOUNTER CLEARED' : 'CHECKPOINT RETRY') : result.victory ? 'THE BLADE PREVAILS' : 'THE BRANCH STRIKES BACK';
  $('match-title').textContent = result.encounter === 'nest' ? (result.victory ? 'NEST CLEARED.' : 'THE NEST ENDURES.') : result.victory ? 'VICTORY IS YOURS.' : 'BENT. NOT BROKEN.';
  $('match-description').textContent = result.encounter !== 'duel' ? (result.victory ? (result.encounter === 'nest' ? (result.rewardEarned ? 'Ember rune awarded. Portal runes: ' + lastState.progress.runeCount + '/3' : 'Nest cleared. The Ember rune is already yours.') : 'The Ember Spider has fallen.') : 'Retry from the encounter-start checkpoint.') : result.victory ? 'Y-Man has fallen. The shattered sky belongs to you.' : 'Y-Man won this round. Come back with a sharper edge.';
  $('match-stats').hidden = false;
  $('match-stats').replaceChildren(...[
    [`${result.bestCombo} HIT`, 'BEST COMBO'],
    [String(Math.ceil(result.playerHealth)), 'HEALTH LEFT'],
    ...(result.encounter === 'nest' ? [[lastState.progress.runeCount + '/3', 'PORTAL RUNES']] : []),
  ].map(([value, label]) => {
    const div = document.createElement('div');
    const strong = document.createElement('strong');
    const span = document.createElement('span');
    strong.textContent = value; span.textContent = label;
    div.append(strong, span); return div;
  }));
  $('resume-button').innerHTML = result.encounter === 'nest' ? 'RETRY NEST' : 'FIGHT AGAIN <svg class="icon"><use href="#i-arrow"/></svg>';
  $('resume-button').dataset.action = 'restart';
  $('continue-bridge').hidden = !(result.encounter === 'nest' && result.victory);
  if(['sanctuary','golem-practice'].includes(result.encounter)){
    const practice=result.encounter==='golem-practice';
    $('match-eyebrow').textContent=practice?'BOSS PRACTICE · NO CAMPAIGN REWARDS':result.victory?'THREE PORTAL RUNES · 3/3':'SANCTUARY ENTRANCE CHECKPOINT';
    $('match-title').textContent=result.victory?(practice?'GUARDIAN DEFEATED.':'SKY RUINS COMPLETE.'):'THE GUARDIAN ENDURES.';
    $('match-description').textContent=practice?'Practice remains separate from campaign saves. Retry to face both phases again.':result.victory?'The Sky Gate enters Whispering Canopy. Your runes and Sanctuary clear are saved.':'Retry from the safe entrance. Previous-stage clears and permanent rewards remain saved.';
    $('resume-button').textContent=practice?'RETRY PRACTICE':'RETURN TO SANCTUARY';$('restart-button').textContent=practice?'RETRY PRACTICE':'RETRY SANCTUARY';
  }
  if(['moonlit','nightfang-practice'].includes(result.encounter)){
    $('match-eyebrow').textContent=result.encounter==='nightfang-practice'?'ISOLATED NIGHTFANG PRACTICE':'MOONLIT HUNT';
    $('match-title').textContent=result.victory?'MOONLIT HUNT COMPLETE.':'THE HUNT CONTINUES.';
    $('match-description').textContent=result.victory?'Nightfang and his summoned pack are defeated. The next destination is not implemented yet. Permanent progress is preserved.':'Retry from the safe entrance with a fresh boss, summon budget and pack. Earlier worlds and rewards remain saved.';
    $('resume-button').textContent='RETRY HUNT';$('restart-button').textContent='RETRY HUNT';
  }
  if(result.encounter==='canopy-practice'||result.encounter.startsWith('leaf-')){
    $('match-eyebrow').textContent='ISOLATED PRACTICE';$('match-title').textContent=result.victory?'PRACTICE CLEARED.':'TRY AGAIN.';
    $('match-description').textContent='Campaign saves and permanent rewards are unchanged.';
    $('resume-button').textContent='RETRY PRACTICE';$('restart-button').textContent='RETRY PRACTICE';
  }
  if(['canopy','titan-practice'].includes(result.encounter)){
    const practice=result.encounter==='titan-practice';
    $('match-eyebrow').textContent=practice?'ISOLATED TITAN PRACTICE':result.victory?'ALL FOREST ENEMIES DEFEATED':'FOREST CHECKPOINT';
    $('match-title').textContent=result.victory?(practice?'TITAN DEFEATED.':'WHISPERING CANOPY COMPLETE.'):'THE ROOTS ENDURE.';
    $('match-description').textContent=practice?'No campaign rewards or progress were changed. Retry to practise both phases.':result.victory?'The forest exit is open and your clear is saved. The forest exit leads to Moonlit Hunt.':'Retry at your saved forest checkpoint. Legitimate defeats, earlier worlds and all Sky Ruins runes remain saved.';
    $('resume-button').textContent=practice?'RETRY TITAN PRACTICE':'RETURN TO CANOPY';$('restart-button').textContent=practice?'RETRY TITAN PRACTICE':'RETRY CHECKPOINT';
  }
  if(result.encounter==='shrine'){
    $('match-eyebrow').textContent=result.victory?'SECOND PORTAL RUNE · 2/3':'SHRINE ENTRANCE CHECKPOINT';
    $('match-title').textContent=result.victory?'SHRINE COMPLETE.':'THE FLAMES ENDURE.';
    $('match-description').textContent=result.victory?'Forgotten Shrine cleared. Enter the right-hand exit to reach Stone Golem Sanctuary.':'Retry from the safe Shrine entrance. Previous clears, defeated enemies and permanent runes are preserved.';
    $('resume-button').textContent='RETURN TO SHRINE';$('restart-button').textContent='RETRY SHRINE';
  }
  if (result.encounter === 'bridge') {
    $('match-eyebrow').textContent = result.victory ? 'SKY RUINS · BRIDGE CLEARED' : 'ENTRANCE CHECKPOINT';
    $('match-title').textContent = result.victory ? 'FORGOTTEN SHRINE.' : 'RETURN TO THE BRIDGE.';
    $('match-description').textContent = result.victory ? 'You reached the Shrine entrance. Its interior awaits a future chapter.' : 'Retry from the bridge entrance. Your Ember rune and collected cache are safe.';
    $('resume-button').textContent = 'RETRY BRIDGE';
  }
  if(result.victory&&campaignAreas.includes(result.encounter))completionChoices();
  overlay.hidden = false;
  $('resume-button').focus({ preventScroll: true });
}
function toast(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').classList.add('show');
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2600);
}
function openHelp() {
  if (help.open) return;
  helpWasPlaying = lastState.mode === 'playing';
  if (helpWasPlaying) game.pause();
  help.showModal();
}
function closeHelp() {
  if (help.open) help.close();
}
help.addEventListener('close', () => {
  if (helpWasPlaying) { game.resume(); canvas.focus({ preventScroll: true }); }
  helpWasPlaying = false;
});
help.addEventListener('cancel', (event) => { event.preventDefault(); closeHelp(); });
help.addEventListener('click', (event) => {
  if (event.target === help) {
    const bounds = help.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeHelp();
  }
});
$('nav-controls').addEventListener('click', openHelp);
$('controls-button').addEventListener('click', openHelp);
document.querySelector('.dialog-close').addEventListener('click', closeHelp);
document.querySelector('.dialog-done').addEventListener('click', closeHelp);
let practiceWasPlaying=false;
$('practice-button').addEventListener('click',()=>{practiceWasPlaying=game.mode==='playing';if(practiceWasPlaying)game.pause();$('practice-dialog').showModal();});
$('practice-close').addEventListener('click',()=>$('practice-dialog').close());
$('practice-dialog').addEventListener('close',()=>{if(practiceWasPlaying){game.resume();canvas.focus({preventScroll:true});}practiceWasPlaying=false;});
$('start-button').addEventListener('click', start);
document.querySelectorAll('[data-encounter]').forEach(button => button.addEventListener('click', () => {
  restoreReplayControl();
  if (!game.selectEncounter(button.dataset.encounter)) return;
  if(game.mode==='completed')return;
  practiceWasPlaying=false;if($('practice-dialog').open)$('practice-dialog').close();
  ready.hidden = false; overlay.hidden = true;
  const spider = button.dataset.encounter !== 'duel';
  $('ready-title').textContent = button.dataset.encounter === 'nest' ? 'ENTER THE SPIDER NEST.' : spider ? 'FACE THE EMBER SPIDER.' : 'THE SKY HAS NO SECOND PLACE.';
  $('ready-description').textContent = button.dataset.encounter === 'nest' ? 'Fight the nest or walk right to explore Skybridge. Return anytime.' : spider ? 'Watch the wind-up. Strike between attacks.' : 'Take the blade. Break the branches.';
  $('restart-button').textContent = spider ? 'RETRY ENCOUNTER' : 'RESTART BATTLE';
  if(['moonlit','nightfang-practice'].includes(button.dataset.encounter)){
    $('ready-title').textContent='FACE NIGHTFANG.';$('ready-description').textContent='Moonlit Hunt: watch the claw chain, sonic pressure waves, darkness ambushes, charged howl and limited wolf summons. Practice never changes campaign saves.';$('restart-button').textContent='RETRY HUNT';
  }
  if(['canopy','titan-practice'].includes(button.dataset.encounter)){
    $('ready-title').textContent=button.dataset.encounter==='titan-practice'?'FACE THE VINE TITAN.':'ENTER WHISPERING CANOPY.';
    $('ready-description').textContent=button.dataset.encounter==='titan-practice'?'Giant boss practice, isolated from campaign saves. Watch charging cues, evade the storm, and punish exposed roots.':'Six Leaf Spirits, five web spiders, three poison bats and one final Vine Titan. Explore freely. All forest enemies are required for the final exit.';
    $('restart-button').textContent='RETRY FOREST CHECKPOINT';
  }
  if(button.dataset.encounter==='canopy-practice'||button.dataset.encounter.startsWith('leaf-')){
    $('ready-title').textContent=button.textContent.toUpperCase();
    $('ready-description').textContent='Isolated updated-world practice. No campaign defeats, clears, checkpoints or permanent rewards change.';
    $('restart-button').textContent='RETRY PRACTICE';
  }
  if(['sanctuary','golem-practice'].includes(button.dataset.encounter)){
    $('ready-title').textContent='FACE THE STONE GOLEM.';
    $('ready-description').textContent=button.dataset.encounter==='golem-practice'?'Isolated boss practice. No campaign rewards. Watch the anticipation, then punish recovery.':'Claim the third rune. Two phases, arcing rocks and jumpable shockwaves. Safe entrance checkpoint saved.';
    $('restart-button').textContent='RETRY GOLEM';
  }
  if(button.dataset.encounter==='shrine'){
    $('ready-title').textContent='ENTER FORGOTTEN SHRINE.';
    $('ready-description').textContent='Eight hostile Flame Sprites guard the rune altar. Explore freely. Safe entrance checkpoint saved.';
    $('restart-button').textContent='RETRY SHRINE';
  }
  if (button.dataset.encounter === 'bridge') {
    $('ready-title').textContent = 'CROSS THE BROKEN SKYBRIDGE.';
    $('ready-description').textContent = 'Explore freely. Return left to Spider Nest. Clear all twelve Sky Ruins enemies to activate the final portal.';
    $('restart-button').textContent = 'RETRY BRIDGE';
  }
}));
$('continue-bridge').addEventListener('click', () => {
  if (!game.selectEncounter('bridge')) return;
  start();
});
$('restart-button').addEventListener('click', restart);
$('resume-button').addEventListener('click', () => {
  if($('resume-button').dataset.action==='continue-campaign'){restoreReplayControl();const continued=game.continueCampaign();if(continued&&game.mode!=='completed'){ready.hidden=true;overlay.hidden=true;}canvas.focus({preventScroll:true});}
  else if ($('resume-button').dataset.action === 'restart') restart();
  else { game.resume(); canvas.focus({ preventScroll: true }); }
});
$('pause-button').addEventListener('click', () => game.pause());
$('sound-button').addEventListener('click', () => {
  sound = !sound;
  game.setSound(sound);
  if (sound && lastState.mode === 'playing') game.unlockAudio();
  $('sound-button').querySelector('use').setAttribute('href', sound ? '#i-sound' : '#i-mute');
  $('sound-button').setAttribute('aria-label', sound ? 'Mute sound' : 'Enable sound');
  $('sound-button').title = sound ? 'Mute sound' : 'Enable sound';
  toast(sound ? 'Battle audio enabled' : 'Battle audio muted');
});
$('fullscreen-button').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.querySelector('.game-shell').requestFullscreen();
  } catch { toast('Fullscreen is unavailable in this browser.'); }
});
document.addEventListener('fullscreenchange', () => {
  $('fullscreen-button').setAttribute('aria-label', document.fullscreenElement ? 'Exit fullscreen' : 'Toggle fullscreen');
});
document.querySelectorAll('[data-difficulty]').forEach(button => button.addEventListener('click', () => {
  const hard = button.dataset.difficulty === 'hard';
  game.setDifficulty(button.dataset.difficulty);
  document.querySelectorAll('[data-difficulty]').forEach(item => {
    const selected = item === button;
    item.classList.toggle('selected', selected);
    item.setAttribute('aria-pressed', String(selected));
  });
  difficultyLabel = hard ? 'RELENTLESS COMBAT' : 'ADAPTIVE COMBAT';
  $('enemy-difficulty').textContent = difficultyLabel;
  toast(hard ? 'Relentless mode · faster pursuit, heavier blasts' : 'Normal mode · the hunt is on');
}));
function useAbility(type) {
  if (lastState.mode !== 'playing') {
    if (lastState.mode === 'ready') toast('Enter the arena to use your abilities.');
    return;
  }
  if (type === 'burst' && !lastState.overdriveActive && !lastState.finalXReserved && lastState.energy < 100) toast('X-Burst needs 100% energy. Land attacks to charge it.');
  game.useAbility(type);
  canvas.focus({ preventScroll: true });
}
document.querySelectorAll('[data-ability]').forEach(button => button.addEventListener('click', () => useAbility(button.dataset.ability)));
document.querySelectorAll('[data-touch-attack]').forEach(button => button.addEventListener('click', () => useAbility(button.dataset.touchAttack)));
function bindHeldControl(button, press, release) {
  button.addEventListener('pointerdown', event => {
    event.preventDefault(); button.setPointerCapture(event.pointerId); press();
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) button.addEventListener(name, release);
  button.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || !['Space', 'Enter'].includes(event.code)) return;
    event.preventDefault(); event.stopPropagation();
    if (!event.repeat) press();
  });
  button.addEventListener('keyup', event => {
    if (['Space', 'Enter'].includes(event.code)) { event.preventDefault(); event.stopPropagation(); release(); }
  });
}
bindHeldControl($('touch-slash'), () => {
  if (lastState.mode === 'playing') { game.touchSlash = true; game.useAbility('slash'); }
}, () => { game.touchSlash = false; });
document.querySelectorAll('[data-move]').forEach(button => {
  const direction = button.dataset.move === 'left' ? -1 : 1;
  bindHeldControl(button, () => { if (lastState.mode === 'playing') game.move(direction, true); }, () => game.move(direction, false));
});
bindHeldControl($('touch-jump'), () => game.jump(), () => game.releaseJump());
document.querySelectorAll('[data-guard]').forEach(button => {
  bindHeldControl(button, () => {
    if (lastState.mode === 'playing') game.holdGuard(true);
    else if (lastState.mode === 'ready') toast('Enter the arena to raise your guard.');
  }, () => game.holdGuard(false));
});
// Capture modal keys before they reach the arena's global controls.
document.addEventListener('keydown', event => {
  if (help.open) {
    if (event.code === 'Escape') { event.preventDefault(); closeHelp(); }
    if (event.code !== 'Tab') event.stopPropagation();
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented || event.target.closest('input, textarea, select, [contenteditable]')) return;
  if (event.code === 'Enter' && lastState.mode === 'ready' && event.target.tagName !== 'BUTTON') { event.preventDefault(); start(); }
  if (!event.repeat && !event.target.closest('button, a') && (event.code === 'KeyH' || (event.code === 'Slash' && event.shiftKey))) { event.preventDefault(); openHelp(); }
}, true);
document.addEventListener('visibilitychange', () => { if (document.hidden && lastState.mode === 'playing') game.pause(); });

if(game.restoreAttempt() && game.mode!=='completed'){ready.hidden=true;overlay.hidden=true;}
