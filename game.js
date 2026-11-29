import {runStamp,scopeFor,selectAttempt,forkReplay,returnToCampaign,completedAttempt,checkpointArea,currentRunSource} from './attempt-state.js';
import {HUNT_WIDTH,HUNT_HEIGHT,huntMode,createHuntPlatforms,createHunt,updateNightfang,updateHuntWolf,hurtNightfang,hurtHuntWolf,parryNightfang,advanceHunt,huntSummary,updateNightfangWave} from './nightfang.js';
import {drawNightfang,drawHuntAttack,drawHuntWorld} from './nightfang-sprites.js';
import {createLeaf,updateLeaf,hurtLeaf,leafCommitted} from './leaf-spirit.js';
import {drawLeaf} from './leaf-spirit-sprites.js';
import { OVERDRIVE_TUNING, resetOverdriveCombat, tryOverdriveAttack, updateOverdriveCombat, grantCounterCharge, commitLaserCounter, interruptFinalX, counterStagger } from './overdrive-combat.js';
import { drawOverdriveAttack, drawFinalXWarning } from './overdrive-effects.js';
import { createTitan, updateTitan, hurtTitan, updateTitanHazards, TITAN_TUNING } from './titan.js';
import { CANOPY_WIDTH, CANOPY_HEIGHT, CANOPY_ENTRANCE, CANOPY_BOSS_CHECKPOINT, TITAN_ID, createCanopyPlatforms, createCanopy, advanceCanopy, canopySummary, canopyEntry } from './canopy.js';
import { drawTitan, drawTitanProjectile, drawTitanEffect, drawTitanHazards, drawCanopyPlatform, drawCanopyScenery } from './canopy-sprites.js';
import { createGolem, updateGolem, hurtGolem, GOLEM_TUNING, GOLEM_ID, SANCTUARY_WIDTH, SANCTUARY_HEIGHT, SANCTUARY_CHECKPOINT, createSanctuaryPlatforms, advanceSanctuary, sanctuarySummary, drawSanctuary, waveOnTerrain } from './golem.js';
import { drawGolem, drawGolemProjectile, drawGolemEffect } from './golem-sprites.js';
import { createFlame, updateFlame, hurtFlame, flameCommitted } from './flame-sprite.js';
import { drawFlame, drawEmber } from './flame-sprites.js';
import { SHRINE_WIDTH, SHRINE_HEIGHT, SHRINE_CHECKPOINT, createShrinePlatforms, createShrine, advanceShrine, shrineSummary, shrineEntry, drawShrine } from './shrine.js';
import { rosterEntry, captureLevelActors, levelSummary, updatePortal, isSkyArea, initializeLevelRoster } from './level-roster.js';
import { CREATURE_TUNING, movementSlow, freshStatuses, applyStatus, breakWeb, clearHostileEffects, updateStatuses, updateHazards, drawStatuses, drawStatusProjectile } from './status-effects.js';
import { createGate, registerEnemy, recordDefeat, clearGate, remainingRequired } from './encounters.js';
import { drawXMan } from './fighter-sprites.js';
import { ATTACK_STRENGTH, combatAttacks, resolveCombat } from './combat.js';
import { drawCombatSpecials, drawAttackProjectile, drawClashEffect } from './combat-effects.js';
import { drawEnemySpecials, drawEnemyProjectile, drawDefense, drawDefenseEffect } from './enemy-effects.js';
import { WORLD_WIDTH, WORLD_HEIGHT, PLAYER_SPAWN, ENEMY_SPAWN, createPlatforms } from './world.js';
import { ArenaCamera } from './camera.js';
import { ArenaInput } from './input.js';
import { overdriveFrame, drawOverdrive, TRANSFORM_DURATION, REVERT_DURATION, CHAIN_CONTACT } from './overdrive-sprites.js';
import { createSpider, updateSpider, hurtSpider, isCommitted } from './spider.js';
import { drawSpider } from './spider-sprites.js';
import { createBat, updateBat, hurtBat, batCommitted } from './bat.js';
import { drawBat, drawSkyPlatform } from './sky-sprites.js';
import { BRIDGE_WIDTH, BRIDGE_HEIGHT, BRIDGE_CHECKPOINT, createBridgePlatforms, createBridge, advanceBridge, activateBridgeCombat, drawBridgeObjectives } from './bridge.js';
import { loadProgress, saveProgress, createNest, advanceNest, completeNestWave, drawPendingSpawns, NEST_WAVES } from './nest.js';

const WIDTH = 1440;
const HEIGHT = 780;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const lerp = (a, b, t) => a + (b - a) * t;
const random = (a, b) => a + Math.random() * (b - a);
const defenseState = () => ({ stamina: 100, guarding: false, guardTime: 0, guardCooldown: 0, guardBroken: 0, staminaDelay: 0, evadeTime: 0, evadeDir: 0, evadeCooldown: 0, parryFlash: 0 });

export class ArenaGame {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.options = options;
    this.mode = 'ready';
    this.sound = true;
    this.difficulty = 'normal';
    this.encounter = 'duel';
    this.overdriveConfig={...OVERDRIVE_TUNING,...options.overdriveTuning};
    this.nextCreatureId = 0; this.encounterSerial = 0;
    try { this.progressStorage = options.progressStorage ?? window.localStorage; } catch { this.progressStorage = undefined; }
    this.progress = loadProgress(this.progressStorage);
    this.liveEnemySnapshots = new Map();
    this.keys = new Set();
    this.input = new ArenaInput(this, options.inputNow);
    this.clock = 0;
    this.last = performance.now();
    this.assets = {};
    for (const name of ['arena', 'x-man', 'y-man', 'x-man-atlas']) {
      const img = new Image();
      img.src = `./assets/${name}.${name === 'x-man-atlas' ? 'png' : 'svg'}`;
      img.onload = () => { this.assets[name] = img; };
    }
    for (const name of ['xman-transform', 'xman-overdrive-combat', 'xman-overdrive-movement', 'ember-spider', 'sky-ruins-background', 'sky-ruins-platforms', 'bat-zombie-sheet', 'flame-sprite-enemy', 'stone-golem-boss-combat', 'stone-golem-effects', 'whispering-canopy-background', 'whispering-canopy-terrain', 'vine-creature-combat', 'vine-creature-effects', 'vine-titan-boss-attacks', 'vine-titan-signature-effects','crimson-overdrive-effects','leaf-spirit-base-clean','leaf-spirit-combat-clean','nightfang-boss-combat','nightfang-effects','nightfang-wolf-minions','nightfang-movement-expansion']) {
      const img = new Image();
      img.onload = () => { this.assets[name] = img; };
      img.src = `./assets/${name}.png`;
    }
    this.world = { width: WORLD_WIDTH, height: WORLD_HEIGHT };
    this.platforms = createPlatforms();
    this.camera = new ArenaCamera();
    this.ambient = Array.from({ length: 46 }, (_, i) => ({ x: random(0, WORLD_WIDTH), y: random(80, WORLD_HEIGHT), speed: random(5, 20), size: random(.7, 2.1), phase: i * 1.7 }));
    this.reset();
    this.keydown = this.handleKeyDown.bind(this);
    this.keyup = this.handleKeyUp.bind(this);
    this.blur = () => { this.neutralControls(); if (this.mode === 'playing') this.pause(); };
    window.addEventListener('keydown', this.keydown);
    window.addEventListener('keyup', this.keyup);
    window.addEventListener('blur', this.blur);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
    this.emit();
  }

  reset() {
    captureLevelActors(this);
    initializeLevelRoster(this);
    this.neutralControls();
    this.encounterId = this.encounter + ":" + (++this.encounterSerial);
    this.statuses = freshStatuses(); this.hazards = []; this.titanHazards=[];
    this.gate = null;this.hunt=null;
    const bridgeMode = this.encounter === 'bridge', shrineMode = this.encounter === 'shrine', bossMode = ['sanctuary','golem-practice'].includes(this.encounter), canopyMode=['canopy','titan-practice','canopy-practice','leaf-scout-practice','leaf-binder-practice','leaf-guard-practice','moonlit','nightfang-practice'].includes(this.encounter);
    this.world = { width: huntMode(this.encounter) ? HUNT_WIDTH : canopyMode ? CANOPY_WIDTH : bossMode ? SANCTUARY_WIDTH : shrineMode ? SHRINE_WIDTH : bridgeMode ? BRIDGE_WIDTH : WORLD_WIDTH, height: huntMode(this.encounter) ? HUNT_HEIGHT : canopyMode ? CANOPY_HEIGHT : bossMode ? SANCTUARY_HEIGHT : shrineMode ? SHRINE_HEIGHT : bridgeMode ? BRIDGE_HEIGHT : WORLD_HEIGHT };
    this.platforms = huntMode(this.encounter) ? createHuntPlatforms() : canopyMode ? createCanopyPlatforms() : bossMode ? createSanctuaryPlatforms() : shrineMode ? createShrinePlatforms() : bridgeMode ? createBridgePlatforms() : createPlatforms();
    this.camera.worldWidth = this.world.width; this.camera.worldHeight = this.world.height;
    this.camera.followPlayer = this.encounter !== 'duel'; this.camera.bossFocus=null;this.camera.allowBossZoom=canopyMode;this.camera.followFloorY=canopyMode?760:520;
    this.overdriveRemaining = 0;resetOverdriveCombat(this);
    this.player = { ...defenseState(), ...PLAYER_SPAWN, vx: 0, vy: 0, hp: 100, dir: 1, grounded: true, jumps: 0, invincible: 0, action: 'idle', actionTime: 0, dashTime: 0, drop: 0, coyote: .1, jumpBuffer: 0, jumpHeld: false, poseTime: 0, stridePhase: 0, footTimer: 0, landing: 0 };
    Object.assign(this.player, { overdrive: false, formPhase: null, formTime: 0, slashCombo: 0, lastSlashTime: -Infinity, slashAirborne: false, jumpElapsed: 0, idleTime: 0 });
    this.enemy = { ...defenseState(), ...ENEMY_SPAWN, vx: 0, vy: 0, hp: 100, dir: -1, grounded: true, jumps: 0, invincible: 0, action: 'idle', actionTime: 0, shoot: 1.6, charge: 0, jumpTimer: 0, aiTime: 0, drop: 0, volley: 0, heavy: false, move: 'blast', guardTimer: 0, defenseReaction: 0 };
    this.player.id = 'player';
    this.enemy.id = 'y-man';
    this.spiders = [];
    this.energy = 40;
    this.time = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.comboTimer = 0;
    this.cooldowns = { slash: 0, cross: 0, burst: 0, dash: 0, laser: 0, orbit: 0, nova: 0, evade: 0 };
    this.attackVolumes = [];
    this.specials = [];
    this.lastClash = null;
    this.clashCounts = { cancel: 0, breakthrough: 0 };
    this.projectiles = [];
    this.particles = [];
    this.effects = [];
    this.floaters = [];
    this.shake = 0;
    this.flash = 0;
    this.emitTimer = 0;
    this.endPending = false;
    this.laser = null;
    this.ghostTimer = 0;
    this.accumulator = 0;
    if (!bridgeMode && !shrineMode && !bossMode && !canopyMode) this.gate = createGate(this.encounterId, 22, 3100);
    if (this.encounter === 'duel') registerEnemy(this, this.enemy);
    if (this.encounter === 'spider') this.spawnSpider('ember', 1600);
    this.nest = this.encounter === 'nest' ? createNest(this.progress) : null;
    if(this.nest)this.nest.pending=this.nest.pending.map(e=>({...e,...runStamp(this)}));
    if (this.nest) { this.gate.pending = this.nest.pending.length; this.gate.wavesRemaining = NEST_WAVES.length - this.nest.waveIndex - 1; }
    this.bridge = bridgeMode ? createBridge() : null;
    this.shrine = shrineMode ? createShrine(this) : null;
    this.canopy=this.encounter==='canopy'?createCanopy(this):null;
    if(huntMode(this.encounter))this.hunt=createHunt(this);
    if(this.encounter==='canopy-practice')this.canopy=createCanopy(this);
    if(this.encounter.startsWith('leaf-'))this.spawnLeaf('practice-'+this.encounter,this.encounter.split('-')[1],850,900);
    if(canopyMode)Object.assign(this.player,this.encounter==='canopy'&&this.progress.forestCheckpoint==='boss'?CANOPY_BOSS_CHECKPOINT:CANOPY_ENTRANCE);
    if(this.encounter.startsWith('leaf-'))Object.assign(this.player,{x:500,y:900});
    if(this.encounter==='titan-practice'){Object.assign(this.player,{x:4600,y:900});this.spawnTitan('practice-vine-titan',5500,900);}
    if (bossMode) Object.assign(this.player, SANCTUARY_CHECKPOINT);
    if (this.encounter==='golem-practice') this.spawnGolem('practice-stone-golem',1000,700);
    if (shrineMode) Object.assign(this.player, SHRINE_CHECKPOINT);
    if (bridgeMode) Object.assign(this.player, BRIDGE_CHECKPOINT);
    if (this.nest) {
      const { x, y, hp, energy } = this.nest.checkpoint;
      Object.assign(this.player, { x, y, hp });
      this.energy = energy;
    }
    this.camera.bossFocus=this.spiders.find(a=>['vine-titan','nightfang'].includes(a.kind)&&a.hp>0&&Math.abs(a.x-this.player.x)<(a.kind==='nightfang'?950:1400))||null;
    this.camera.reset(this.player, this.cameraTargets());
  }

  transitionArea(destination = null) {
    const p = this.player;
    const target = destination || (this.encounter==='moonlit'&&p.x<150&&p.grounded?'canopy':this.encounter==='canopy'&&p.x<150&&p.grounded?'sanctuary':this.encounter === 'sanctuary' && p.x < 150 && p.grounded ? 'shrine' : this.encounter === 'shrine' && p.x < 150 && p.grounded ? 'bridge' : this.encounter === 'nest' && p.x > 2970 && p.grounded ? 'bridge' : this.bridge && p.x < 150 && p.grounded ? 'nest' : null);
    if (!target) return false;
    const travel = { hp: p.hp, energy: this.energy, overdriveRemaining: this.overdriveRemaining,overdriveDuration:this.overdriveDuration,
      overdrive: p.overdrive, formPhase: p.formPhase, formTime: p.formTime, cooldowns: { ...this.cooldowns }, statuses: this.statuses,
      movement: [...this.keys].filter(key => key === 'KeyA' || key === 'KeyD') };
    this.previousArea=this.encounter;
    if(!this.selectEncounter(target,{travel:true}))return false;
    if (target === 'shrine' && this.previousArea === 'sanctuary') Object.assign(this.player,{x:3650,y:700});
    if(target==='sanctuary'&&this.previousArea==='canopy')Object.assign(this.player,{x:2750,y:700});
    if(target==='canopy')Object.assign(this.player,this.previousArea==='moonlit'?{x:6500,y:900}:CANOPY_ENTRANCE);
    if (target === 'nest') Object.assign(this.player, { x: 2810, y: 660 });
    if (target === 'bridge' && this.previousArea === 'shrine') Object.assign(this.player,{x:4300,y:700});
    Object.assign(this.player, { hp: travel.hp, overdrive: travel.overdrive, formPhase: travel.formPhase, formTime: travel.formTime });
    this.energy = travel.energy; this.overdriveRemaining = travel.overdriveRemaining;this.overdriveDuration=travel.overdriveDuration; this.cooldowns = travel.cooldowns; this.statuses = travel.statuses;
    for (const key of travel.movement) this.keys.add(key);
    this.camera.reset(this.player, this.cameraTargets());
    this.start(); this.options.onAreaChanged?.(target);
    return true;
  }
  enemyActors() { return (this.encounter === 'duel' ? [this.enemy] : this.spiders).filter(actor => actor.hp > 0); }
  cameraTargets() { return this.encounter === 'duel' ? this.enemy : []; }
  isEncounterLive(id) { return this.mode === 'playing' && (id === this.encounterId || id === this.gate?.id) && !(this.gate?.id === id && this.gate.cleared); }
  attackSource(attack) {
    if (attack?.source) return attack.source;
    if (attack?.sourceId) return this.spiders.find(actor => actor.id === attack.sourceId);
    return attack?.owner === 'player' ? this.player : attack?.owner === 'enemy' && this.encounter === 'duel' ? this.enemy : null;
  }
  cancelActorAttacks(actor) {
    for (const attack of [...this.attackVolumes, ...this.projectiles, ...this.specials]) {
      if ((attack.source === actor || attack.sourceId === actor.id) && !attack.survivesSource) { attack.cancelled = true; attack.life = 0; }
    }
  }
  persistProgress() { if(!scopeFor(this.encounter))return false;return saveProgress(this.progress, this.progressStorage); }
  guardRun(callback) {
    const run=this.runId,epoch=this.progress.saveEpoch,generation=this.encounterId;
    return (...args)=>{if(run!==this.runId||epoch!==this.progress.saveEpoch||generation!==this.encounterId)return false;return callback(...args);};
  }
  replayLevel(options={}) {
    if(!scopeFor(this.encounter)){this.restart();return true;}
    this.persistProgress();const prior=this.progress,area=this.encounter;
    const next=forkReplay(prior,area,options);
    if(!saveProgress(next,this.progressStorage,{expectedEpoch:prior.saveEpoch})){this.options.onNotice?.('New attempt could not be saved. Your existing run is unchanged.');return false;}
    this.neutralControls();this.spiders=[];this.liveEnemySnapshots.clear();this.progress=next;
    this.selectEncounter(area);this.start();return true;
  }
  restoreAttempt() {
    const area=this.progress.activeAttempt?.selectedLevel||checkpointArea(this.progress.campaignCheckpoint);
    if(!area||!this.selectEncounter(area,{restore:true}))return false;
    if(this.mode!=='completed')this.start();return true;
  }
  continueCampaign() {
    const wasReplay=this.progress.replaySession,old=this.progress;
    let area=checkpointArea(old.campaignCheckpoint)||'bridge';
    if(!wasReplay&&completedAttempt(old,this.encounter)&&area===this.encounter)area=({nest:'bridge',bridge:'shrine',shrine:'sanctuary',sanctuary:'canopy',canopy:'moonlit'})[area]||area;
    const next=returnToCampaign(old);
    if(!saveProgress(next,this.progressStorage,{expectedEpoch:old.saveEpoch}))return false;
    this.neutralControls();this.spiders=[];this.liveEnemySnapshots.clear();this.progress=next;
    if(!this.selectEncounter(area))return false;
    if(this.mode!=='completed')this.start();return true;
  }

  restoreRosterActor(actor) {
    if(this.encounter.endsWith('-practice'))return actor;
    if (rosterEntry(actor.id)||shrineEntry(actor.id)||canopyEntry(actor.id)) Object.assign(actor, this.liveEnemySnapshots.get(actor.id) || {});
    return actor;
  }
  spawnSpider(role, x, y = 660, required = true, stableId = null) {
    if (stableId && this.spiders.some(a => a.id === stableId)) return this.spiders.find(a => a.id === stableId);
    const actor = this.restoreRosterActor(createSpider(stableId || `spider-${++this.nextCreatureId}`, role, x, y));
    this.spiders.push(actor);
    registerEnemy(this, actor, required);
    return actor;
  }
  spawnBat(x, y, required = true, stableId = null) {
    if (stableId && this.spiders.some(a => a.id === stableId)) return this.spiders.find(a => a.id === stableId);
    const actor = this.restoreRosterActor(createBat(stableId || `bat-${++this.nextCreatureId}`, x, y));
    this.spiders.push(actor);
    registerEnemy(this, actor, required);
    return actor;
  }
  spawnFlame(x,y,stableId=null) {
    if(stableId&&this.spiders.some(a=>a.id===stableId))return this.spiders.find(a=>a.id===stableId);
    const actor=this.restoreRosterActor(createFlame(stableId||`flame-${++this.nextCreatureId}`,x,y));
    this.spiders.push(actor);registerEnemy(this,actor,true);return actor;
  }
  spawnGolem(id=GOLEM_ID,x=1600,y=700) {
    const old=this.spiders.find(a=>a.id===id);if(old)return old;
    const actor=createGolem(id,x,y);this.spiders.push(actor);registerEnemy(this,actor,true);return actor;
  }
  recordGolemFall(actor) { recordDefeat(this,actor,'fall'); }
  spawnLeaf(id,role,x,y=900) {
    const old=this.spiders.find(a=>a.id===id);if(old)return old;
    const actor=this.restoreRosterActor(createLeaf(id,role,x,y));this.spiders.push(actor);registerEnemy(this,actor,true);return actor;
  }
  spawnTitan(id=TITAN_ID,x=5500,y=900) {
    const old=this.spiders.find(a=>a.id===id);if(old)return old;
    const actor=createTitan(id,x,y);this.spiders.push(actor);registerEnemy(this,actor,true);return actor;
  }
  selectEncounter(type,options={}) {
    if (!['duel', 'spider', 'nest', 'bridge', 'shrine', 'sanctuary', 'golem-practice', 'canopy', 'titan-practice', 'canopy-practice', 'leaf-scout-practice', 'leaf-binder-practice', 'leaf-guard-practice','moonlit','nightfang-practice'].includes(type)) return false;
    if(type==='moonlit'&&!this.progress.forestComplete&&!this.progress.clearedEncounters.includes('whispering-canopy'))return false;
    if(type==='canopy'&&!this.progress.clearedEncounters.includes('stone-golem-sanctuary'))return false;
    if(type==='sanctuary'&&!this.progress.clearedEncounters.includes('forgotten-shrine'))return false;
    if(type==='shrine'&&!this.progress.portalActivated&&!this.progress.clearedEncounters.includes('broken-skybridge'))return false;
    captureLevelActors(this);
    this.encounter = type;
    const attempt=selectAttempt(this.progress,type);this.runId=attempt?.runId||null;
    if(attempt){
      // A complete validated ledger also repairs legacy saves written before
      // their portal callback. Loading it never awards or emits another clear.
      if(completedAttempt(this.progress,type)){
        if(type==='bridge')this.progress.portalActivated=true;
        if(type==='shrine')this.progress.shrineAltarActive=true;
        if(type==='canopy')this.progress.forestComplete=true;
      }
      this.progress.checkpoint=type==='canopy'&&this.progress.forestCheckpoint==='boss'?'canopy-boss':type+'-entrance';
      this.persistProgress();
    }
    this.spiders = [];
    this.mode = 'ready';
    this.reset();
    this.loadedAttemptComplete=!!attempt&&completedAttempt(this.progress,type)&&!options.travel;
    if(this.loadedAttemptComplete)this.mode='completed';
    this.emit();
    if(this.loadedAttemptComplete)this.options.onAttemptLoaded?.({encounter:type,completed:true,runId:this.runId});
    return true;
  }

  start() {
    if(this.mode==='completed')return false;
    if (this.mode === 'paused') return this.resume();
    if (this.mode === 'ended') this.reset();
    this.mode = 'playing';
    this.unlockAudio();
    this.emit();
  }

  restart() { if(scopeFor(this.encounter)&&completedAttempt(this.progress,this.encounter))return this.replayLevel();this.reset(); this.mode = 'playing'; this.keys.clear(); this.unlockAudio(); this.emit(); }
  pause() { if (this.mode !== 'playing') return; this.mode = 'paused'; this.neutralControls(); this.emit(); this.options.onPause?.(true); }
  resume() { if (this.mode !== 'paused') return; this.mode = 'playing'; this.neutralControls(); this.unlockAudio(); this.emit(); this.options.onPause?.(false); }
  setSound(value) { this.sound = Boolean(value); }
  setDifficulty(value) { this.difficulty = value === 'hard' ? 'hard' : 'normal'; }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * this.dpr));
    const height = Math.max(1, Math.round(rect.height * this.dpr));
    const changed = this.canvas.width !== width || this.canvas.height !== height;
    // Assigning even the same dimensions clears the canvas. Repaint actual
    // resizes immediately rather than exposing an empty frame until the next RAF.
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.scale = Math.min(this.canvas.width / WIDTH, this.canvas.height / HEIGHT);
    this.offsetX = (this.canvas.width - WIDTH * this.scale) / 2;
    this.offsetY = (this.canvas.height - HEIGHT * this.scale) / 2;
    if (changed && this.raf) this.render();
  }

  handleKeyDown(event) { this.input.keydown(event); }
  handleKeyUp(event) { this.input.keyup(event); }

  useAbility(type) {
    if (this.mode !== 'playing') return false;
    if (type === 'transform') return this.transform();
    if (type === 'drop') return this.dropThrough();
    if (type === 'dash') return this.dash();
    if (type === 'orbit' || type === 'laser') {
      this.guard(false);
      this.guardRecovery = Math.max(this.guardRecovery, .07);
    }
    const activated = this.attack(type === 'cross-up' ? 'cross' : type, type === 'cross-up' || this.keys.has('KeyW'));
    if (activated && (type === 'orbit' || type === 'laser')) this.guardRecovery = this.player.actionTime;
    return activated;
  }

  dropThrough() {
    const p = this.player;
    const platform = this.platforms.find(platform => p.grounded && Math.abs(p.y - platform.y) < 4 && p.x > platform.x && p.x < platform.x + platform.w);
    if (this.mode !== 'playing' || !platform || platform.solid || platform === this.platforms[0]) return false;
    this.guard(false);
    this.guardRecovery = .22;
    p.drop = .22; p.coyote = 0; p.jumpBuffer = 0; p.jumpHeld = false;
    p.y += 6; p.grounded = false;
    return true;
  }

  transform() {
    if (this.mode !== 'playing') return false;
    if(this.finalXCast)return false;
    if (this.overdriveRemaining > 0 || this.energy < 100) {
      const message = this.overdriveRemaining > 0 ? 'CRIMSON OVERDRIVE ACTIVE' : 'CRIMSON OVERDRIVE NEEDS 100% ENERGY';
      this.floaters.push({ x: this.player.x, y: this.player.y - 175, text: message, color: '#ff9baa', life: 1.5 });
      this.options.onNotice?.(message);
      return false;
    }
    this.energy = 0;
    this.overdriveDuration=this.overdriveConfig.duration;this.counterCharge=0;this.overdriveRemaining=this.overdriveDuration;
    Object.assign(this.player, { overdrive: true, formPhase: 'transform', formTime: 0 });
    if (!this.player.grounded || this.player.guarding || this.player.actionTime > 0 || this.player.dashTime > 0 || Math.abs(this.player.vx) > 70) this.player.formPhase = null;
    this.sparks(this.player.x, this.player.y - 70, '#ff2947', 45, 320);
    this.options.onNotice?.('CRIMSON OVERDRIVE · ATTACK DAMAGE +25%');
    this.emit();
    return true;
  }

  holdGuard(pressed) {
    this.touchGuard = pressed;
    this.syncGuard();
  }

  syncGuard() {
    if (!(this.keys.has('KeyS') || this.touchGuard)) { this.guard(false); return; }
    if (this.guardRecovery > 0 || this.player.actionTime > 0 || this.player.dashTime > 0 || this.laser) return;
    this.guard(true);
  }
  move(direction, pressed) {
    const key = direction < 0 ? 'KeyA' : 'KeyD';
    if (pressed) this.keys.add(key); else this.keys.delete(key);
  }
  jump() {
    const p = this.player;
    if (this.mode !== 'playing' || p.guardBroken > 0 || p.evadeTime > 0) return false;
    p.jumpBuffer = .12;
    p.jumpHeld = true;
    return this.consumeJump();
  }
  consumeJump() {
    const p = this.player;
    const groundJump = p.grounded || p.coyote > 0;
    if (!groundJump && p.jumps >= 2) return false;
    if (groundJump) p.jumps = 0;
    else if (p.jumps === 0) p.jumps = 1;
    p.vy = p.jumps === 0 ? -715 : -665;
    if (!p.jumpHeld) p.vy *= .6;
    p.grounded = false;
    p.jumps++;
    p.coyote = 0;
    p.jumpBuffer = 0;
    p.action = 'jump';
    p.formPhase = null;
    p.jumpElapsed = 0;
    p.actionTime = 0;
    p.landing = 0;
    this.ghostTimer = .04;
    this.sparks(p.x, p.y, '#c6d8ef', 11, 150);
    this.effects.push({ type: 'jump', x: p.x, y: p.y, life: .4, max: .4, color: '#f54e5e' });
    this.tone(180, 450, .13, 'sine', .05);
    return true;
  }
  releaseJump() {
    this.player.jumpHeld = false;
    if (this.player.vy < -285) this.player.vy = -285;
  }
  dash() {
    if (this.mode !== 'playing' || this.cooldowns.dash > 0 || this.laser || this.player.guardBroken > 0 || this.player.evadeTime > 0) return false;
    interruptFinalX(this);this.guard(false);
    breakWeb(this);
    this.player.dashTime = .17;
    this.player.formPhase = null;
    // The middle transformed Flash Step frame already includes a ghost trail.
    if (this.player.overdrive) this.effects = this.effects.filter(effect => effect.type !== 'ghost');
    this.player.invincible = .22;
    this.player.vy *= .1;
    this.cooldowns.dash = 1.45;
    this.tone(230, 60, .16, 'sawtooth', .025);
    return true;
  }

  neutralControls() {
    this.keys.clear();
    this.input.clear();
    this.touchGuard = false;
    this.touchSlash = false;
    this.guardRecovery = 0;
    for (const actor of [this.player, this.enemy, ...(this.spiders || [])]) {
      if (!actor) continue;
      actor.guarding = false;
      actor.jumpHeld = false;
      actor.jumpBuffer = 0;
      actor.guardTime = 0;
      actor.guardTimer = 0;
    }
  }

  guard(pressed) { return this.setGuard(this.player, pressed); }
  setGuard(actor, pressed) {
    if (!pressed) {
      if (actor.guarding) {
        actor.guarding = false;
        actor.guardCooldown = Math.max(actor.guardCooldown, .25);
        actor.staminaDelay = Math.max(actor.staminaDelay, .3);
      }
      return true;
    }
    if (this.mode !== 'playing' || actor.guarding || actor.guardBroken > 0 || actor.guardCooldown > 0 || actor.evadeTime > 0 || actor.stamina < 10 || (actor === this.player && this.laser)) return false;
    actor.guarding = true;
    if (actor === this.player) actor.formPhase = null;
    actor.guardTime = 0;
    actor.action = 'guard';
    actor.actionTime = 0;
    if (actor === this.enemy) { actor.charge = 0; actor.shoot = Math.max(actor.shoot, .6); }
    return true;
  }

  breakGuard(actor) {
    actor.guarding = false;
    actor.stamina = 0;
    actor.guardBroken = .9;
    actor.staminaDelay = 1.1;
    actor.guardCooldown = 1;
    actor.action = 'guard-break'; actor.actionTime = .9;
    actor.vx *= .25;
    this.effects.push({ type: 'guard-break', owner: actor === this.player ? 'player' : 'enemy', x: actor.x, y: actor.y - 70, dir: actor.dir, life: .6, max: .6, color: '#ffe2a3' });
    this.floaters.push({ x: actor.x, y: actor.y - 175, text: 'GUARD BREAK', color: '#ffd08b', life: 1 });
    this.shake = Math.max(this.shake, 5);
    this.tone(130, 45, .2, 'square', .04);
  }

  updateDefense(actor, dt) {
    actor.guardCooldown = Math.max(0, actor.guardCooldown - dt);
    actor.guardBroken = Math.max(0, actor.guardBroken - dt);
    actor.evadeCooldown = Math.max(0, actor.evadeCooldown - dt);
    actor.evadeTime = Math.max(0, actor.evadeTime - dt);
    actor.staminaDelay = Math.max(0, actor.staminaDelay - dt);
    actor.parryFlash = Math.max(0, actor.parryFlash - dt);
    if (actor.guarding) {
      actor.guardTime += dt;
      actor.stamina = Math.max(0, actor.stamina - 12 * dt);
      if (actor.stamina <= 0) this.breakGuard(actor);
    } else if (actor.evadeTime <= 0 && actor.guardBroken <= 0 && actor.staminaDelay <= 0) actor.stamina = Math.min(100, actor.stamina + 22 * dt);
  }

  evade() {
    const input = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
    return this.evadeFighter(this.player, input || -this.player.dir);
  }
  evadeFighter(actor, direction, hop = false) {
    const cooldown = actor === this.player ? this.cooldowns.evade : actor.evadeCooldown;
    if (this.mode !== 'playing' || cooldown > 0 || actor.stamina < 20 || actor.guardBroken > 0 || actor.evadeTime > 0 || (actor === this.player && this.laser)) return false;
    this.setGuard(actor, false);
    actor.stamina -= 20;
    actor.staminaDelay = .7;
    actor.evadeTime = .24;
    actor.evadeDir = direction < 0 ? -1 : 1;
    actor.invincible = Math.max(actor.invincible, .27);
    actor.evadeCooldown = actor === this.player ? 2.2 : 4.5;
    if (actor === this.player) { this.cooldowns.evade = 2.2; actor.dashTime = 0; }
    else { actor.charge = 0; actor.shoot = Math.max(actor.shoot, .7); }
    actor.vx = actor.evadeDir * 850;
    if (hop && actor.grounded) { actor.vy = -520; actor.grounded = false; actor.jumps = 1; }
    actor.action = 'evade'; actor.actionTime = .24;
    this.effects.push({ type: 'evade', owner: actor === this.player ? 'player' : 'enemy', x: actor.x, y: actor.y - 70, dir: actor.evadeDir, life: .3, max: .3 });
    this.tone(230, 55, .15, 'triangle', .025);
    return true;
  }

  attack(type = 'slash', upward = false) {
    if (this.mode !== 'playing' || this.cooldowns[type] > 0 || this.laser || this.player.guarding || this.player.guardBroken > 0 || this.player.evadeTime > 0) return false;
    const p = this.player;
    const variation=tryOverdriveAttack(this,type,upward);if(variation!==null)return variation;
    const damageMultiplier = this.overdriveRemaining > 0 ? this.overdriveConfig.damageBonus : 1;
    if (type === 'slash') {
      this.cooldowns.slash = .38;
      p.action = 'slash'; p.actionTime = .3;
      p.slashAirborne = !p.grounded;
      p.slashCombo = this.time - p.lastSlashTime < .85 ? (p.slashCombo + 1) % 3 : 0;
      p.lastSlashTime = this.time;
      const visual = { type: 'slash', x: p.x + p.dir * 45, y: p.y - 68, dir: p.dir, life: .27, max: .27, color: '#ff394f' };
      if (!p.overdrive) this.effects.push(visual);
      this.attackVolumes.push({
        type: 'slash', owner: 'player',
        x: p.x + p.dir * 65, y: p.y - 65, radius: 92, dir: p.dir,
        strength: 1, damage: 17 * damageMultiplier,
        life: CHAIN_CONTACT.end, max: CHAIN_CONTACT.end,
        follow: true, offset: 65, hit: false,
        visual: p.overdrive ? null : visual,
        phase: p.overdrive ? 'charging' : 'active',
        windup: p.overdrive ? CHAIN_CONTACT.start : 0,
      });
      this.tone(530, 95, .12, 'sawtooth', .028);
    } else if (type === 'cross') {
      this.cooldowns.cross = 1.25;
      p.action = 'cross'; p.actionTime = .35;
      this.projectiles.push({ x: p.x + (upward ? 0 : p.dir * 45), y: p.y - 65, vx: upward ? 0 : p.dir * 950, vy: upward ? -950 : 0, life: 4, owner: 'player', kind: 'cross', radius: 26, damage: 13 * damageMultiplier, strength: 1, projectile: true, rotation: 0 });
      this.sparks(p.x + p.dir * 48, p.y - 64, '#ff5267', 9, 150);
      this.tone(620, 180, .2, 'triangle', .055);
    } else if (type === 'laser') {
      this.cooldowns.laser = 4;
      p.action = 'laser'; p.actionTime = .86;
      this.laser = { type: 'laser', owner: 'player', shape: 'beam', length: this.world.width, strength: 3, damage: 29 * damageMultiplier, life: .82, phase: 'charging', elapsed: 0, dir: p.dir, x: p.x + p.dir * 55, y: p.y - 72, hit: false, particleTimer: 0 };
      commitLaserCounter(this);
      this.effects.push({ type: 'charge-ring', x: p.x + p.dir * 55, y: p.y - 72, life: .32, max: .32, color: '#ff344e' });
      this.tone(170, 950, .32, 'sine', .045);
    } else if (type === 'orbit') {
      this.cooldowns.orbit = 3.2;
      p.action = 'orbit'; p.actionTime = .77;
      this.specials.push({ type: 'orbit', owner: 'player', x: p.x, y: p.y - 70, dir: p.dir, elapsed: 0, phase: 'charging', life: .77, max: .77, radius: 180, strength: 2, damage: 26 * damageMultiplier, cancelled: false, hit: false });
      this.tone(150, 600, .25, 'triangle', .04);
    } else if (type === 'nova') {
      this.cooldowns.nova = 5.5;
      p.action = 'nova'; p.actionTime = .6;
      this.specials.push({ type: 'nova-charge', owner: 'player', x: p.x + p.dir * 48, y: p.y - 70, dir: p.dir, elapsed: 0, phase: 'charging', life: .25, max: .25, strength: 3, damage: 32 * damageMultiplier });
      this.tone(120, 700, .25, 'sine', .055);
    } else if (type === 'burst') {
      if (this.energy < 100) { this.floaters.push({ x: p.x, y: p.y - 150, text: 'CHARGE TO 100%', color: '#ecb6bc', life: .9 }); return false; }
      this.energy = 0;
      this.cooldowns.burst = 8;
      p.action = 'burst'; p.actionTime = .8; p.invincible = .9;
      const visual = { type: 'burst', x: p.x, y: p.y - 70, life: .9, max: .9, color: '#ff2947' };
      this.effects.push(visual);
      this.attackVolumes.push({ type: 'burst', owner: 'player', x: p.x, y: p.y - 60, dir: p.dir, radius: 560, strength: 4, damage: 38 * damageMultiplier, life: .55, max: .55, hit: false, visual });
      this.shake = 18; this.flash = .24;
      this.sparks(p.x, p.y - 60, '#ff324f', 75, 600);
      this.tone(80, 500, .5, 'sawtooth', .07);
    } else return false;
    p.formPhase = null;
    this.emit();
    return true;
  }

  hit(target, damage, direction, type, attack = null, region = null) {
    if(target!==this.player&&!currentRunSource(this,target)||attack?.owner==='enemy'&&(!currentRunSource(this,attack)||!currentRunSource(this,attack.source)))return {outcome:'stale',consumed:false};
    if (target.hp <= 0 || target.invincible > 0 || target.evadeTime > 0) return { outcome: 'evaded', consumed: false };
    const isPlayer = target === this.player;
    let outcome = 'hit';
    const source = this.attackSource(attack);
    const frontal = attack?.projectile ? direction * target.dir < 0 : source ? (source.x - target.x) * target.dir >= -8 : direction * target.dir < 0;
    if (target.guarding && target.guardBroken <= 0 && frontal) {
      if (target.guardTime <= .16) {
        if(isPlayer){grantCounterCharge(this,attack);parryNightfang(this,attack);}
        target.parryFlash = .3;
        this.effects.push({ type: 'parry', owner: isPlayer ? 'player' : 'enemy', x: target.x + target.dir * 34, y: target.y - 70, dir: target.dir, life: .4, max: .4 });
        this.floaters.push({ x: target.x, y: target.y - 170, text: 'PERFECT PARRY', color: isPlayer ? '#ffe3bf' : '#d9ffb1', life: .8 });
        this.tone(900, 500, .13, 'triangle', .04);
        return { outcome: 'parried', consumed: true };
      }
      const cost = damage * 1.2 + 5;
      target.staminaDelay = .8;
      if (target.stamina < cost) { this.breakGuard(target); damage = Math.ceil(damage * .6); outcome = 'guard-broken'; }
      else {
        target.stamina -= cost;
        damage = Math.max(1, Math.ceil(damage * .2));
        outcome = 'blocked';
        this.effects.push({ type: 'block', owner: isPlayer ? 'player' : 'enemy', x: target.x + target.dir * 34, y: target.y - 70, dir: target.dir, life: .25, max: .25 });
      }
    }
    if (attack?.statusEffect) {
      const applied = !['blocked', 'parried'].includes(outcome) && applyStatus(this, attack.statusEffect, attack);
      if (applied) {
        this.floaters.push({ x: target.x, y: target.y - 150, text: attack.statusEffect === 'web' ? 'WEBBED' : 'POISONED', color: attack.statusEffect === 'web' ? '#d5f3ff' : '#b4f377', life: 1 });
        if (attack.statusEffect === 'poison') this.effects.push({ type: 'poison-splash', x: target.x, y: target.y - 50, life: .4, max: .4, hostile: true, encounterId: attack.encounterId });
      }
      return { outcome, consumed: true, damage: 0 };
    }
    if(target.kind==='stone-golem'&&target.coreExposed) damage *= GOLEM_TUNING.coreBonus;
    if(target.kind==='vine-titan'&&target.rootsExposed&&region==='root')damage*=TITAN_TUNING.rootBonus;
    if(isPlayer&&outcome!=='blocked'&&attack?.statusOnHit)applyStatus(this,attack.statusOnHit,attack);
    target.hp = Math.max(0, target.hp - damage);
    if (isPlayer) {target.formPhase = null;if(outcome!=='blocked')interruptFinalX(this);}
    target.invincible = outcome === 'blocked' ? .08 : isPlayer ? .62 : .22;
    target.vx = direction * (outcome === 'blocked' ? 55 : type === 'burst' ? 520 : 230);
    if (outcome !== 'blocked') {
      target.vy = Math.min(target.vy, -100);
      if (target.guardBroken <= 0) { target.action = 'hurt'; target.actionTime = .21; }
    }
    this.shake = Math.max(this.shake, outcome === 'blocked' ? 2 : isPlayer ? 8 : 5);
    this.floaters.push({ x: target.x + random(-15, 15), y: target.y - 120, text: outcome === 'blocked' ? `BLOCK −${damage}` : `−${damage}`, color: isPlayer ? '#ff6678' : '#b7ff9f', life: 1 });
    this.sparks(target.x, target.y - 70, isPlayer ? '#ff6678' : '#a6ff5d', outcome === 'blocked' ? 7 : 18, 260);
    if (!isPlayer && outcome !== 'blocked') {
      this.energy = Math.min(100, this.energy + (type === 'slash' ? 18 : 12));
      this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo); this.comboTimer = 2.6;
    } else if (isPlayer) { this.combo = 0; this.energy = Math.min(100, this.energy + 6); }
    this.tone(isPlayer ? 95 : 145, 45, .1, 'square', .035);
    if(target.kind==='nightfang')hurtNightfang(this,target);
    if(target.kind==='hunt-wolf')hurtHuntWolf(this,target);
    if(target.kind==='leaf-spirit')hurtLeaf(this,target,outcome);
    if (target.kind === 'ember-spider') hurtSpider(this, target);
    if (target.kind === 'vampire-bat') hurtBat(this, target);
    if (target.kind === 'flame-sprite') hurtFlame(this, target);
    if (target.kind === 'stone-golem') hurtGolem(this,target);
    if(target.kind==='vine-titan')hurtTitan(this,target,region);
    if(outcome!=='blocked')counterStagger(this,target,attack);
    if (target.hp <= 0) {
      if (isPlayer) this.finish('enemy');
      else { recordDefeat(this, target); if (this.encounter === 'duel') clearGate(this, () => this.finish('player')); }
    }
    return { outcome, consumed: true, damage };
  }

  finish(winner) {
    if (this.endPending) return;
    this.endPending = true;
    this.mode = 'ended';
    const transformedDefeat = winner === 'enemy' && this.player.overdrive;
    Object.assign(this.player, { overdrive: false, formPhase: transformedDefeat ? 'defeat' : null, formTime: 0, defeatStarted: this.clock });
    this.overdriveRemaining = 0;resetOverdriveCombat(this);
    this.laser = null;
    this.attackVolumes = [];
    this.specials = [];
    this.projectiles = [];
    clearHostileEffects(this);this.titanHazards=[];
    this.neutralControls();
    if (this.nest && winner !== 'player') this.nest.pending = [];
    if (this.bridge) this.bridge.pending = [];
    if (this.shrine) this.shrine.pending = [];
    if(this.canopy)this.canopy.pending=[];if(this.hunt){this.hunt.darkness=0;this.hunt.trails=[];this.hunt.debris=[];}
    for (const actor of this.spiders) this.cancelActorAttacks(actor);
    const loser = winner === 'player' ? (this.encounter === 'duel' ? this.enemy : this.spiders.at(-1)) : this.player;
    if (loser) {
      loser.action = 'defeat';
      this.sparks(loser.x, loser.y - 60, winner === 'player' ? '#adff5f' : '#ff4a64', 65, 380);
    }
    this.emit();
    this.options.onEnd?.({ winner, victory: winner === 'player', encounter: this.encounter, rewardEarned: this.nest?.rewardEarned || false, bestCombo: this.bestCombo, playerHealth: this.player.hp, enemyHealth: this.enemyActors().reduce((sum, actor) => sum + actor.hp, 0) });
  }

  update(dt) {
    if (this.mode !== 'paused') this.clock += dt;
    if (this.mode !== 'paused') {
      for (const actor of this.spiders) if (actor.hp <= 0) actor.stateTime += dt;
      for (const a of this.particles) { a.x += a.vx * dt; a.y += a.vy * dt; a.vy += a.gravity * dt; a.life -= dt; }
      this.particles = this.particles.filter(a => a.life > 0);
      for (const a of this.effects) a.life -= dt;
      this.effects = this.effects.filter(a => a.life > 0);
      for (const a of this.floaters) { a.y -= 36 * dt; a.life -= dt; }
      this.floaters = this.floaters.filter(a => a.life > 0);
      this.shake = Math.max(0, this.shake - dt * 32);
      this.flash = Math.max(0, this.flash - dt);
    }
    if (this.mode !== 'playing') { if (this.mode === 'ready') this.camera.update(dt, this.player, this.cameraTargets()); return; }
    this.time += dt;
    updateStatuses(this, dt);
    if (this.mode !== 'playing') return;
    updateHazards(this, dt);
    if (this.nest) advanceNest(this, dt);
    const wasOverdrive = this.overdriveRemaining > 0;
    this.overdriveRemaining = Math.max(0, this.overdriveRemaining - dt);
    this.counterCharge=Math.max(0,this.counterCharge-dt);
    this.player.overdrive = this.overdriveRemaining > 0;
    this.player.formTime += dt;
    this.player.jumpElapsed += dt;
    this.player.idleTime += dt;
    if (wasOverdrive && !this.player.overdrive) {
      this.player.formPhase = 'revert';
      this.player.formTime = 0;this.counterCharge=0;
    }
    if ((this.player.formPhase === 'transform' && this.player.formTime >= TRANSFORM_DURATION) ||
        (this.player.formPhase === 'revert' && this.player.formTime >= REVERT_DURATION)) this.player.formPhase = null;
    this.guardRecovery = Math.max(0, this.guardRecovery - dt);
    this.input.flush();
    this.updateDefense(this.player, dt);
    if (this.encounter === 'duel') this.updateDefense(this.enemy, dt);
    this.energy = Math.min(100, this.energy + dt * 2.5);
    for (const key of Object.keys(this.cooldowns)) this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt);
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.combo = 0;
    const p = this.player;
    for (const fighter of [this.player, ...this.enemyActors()]) { fighter.previousX = fighter.x; fighter.previousY = fighter.y; }
    p.poseTime += dt * (p.grounded ? Math.abs(p.vx) / 365 : 1);
    p.stridePhase += Math.abs(p.vx) * dt * .05;
    p.coyote = p.grounded ? .1 : Math.max(0, p.coyote - dt);
    p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
    p.landing = Math.max(0, p.landing - dt * 5);
    if (this.keys.has('KeyS') || this.touchGuard) this.syncGuard();
    const left = this.keys.has('KeyA');
    const right = this.keys.has('KeyD');
    if (p.evadeTime > 0) {
      p.vx = p.evadeDir * 850;
    } else if (p.guardBroken > 0) {
      p.vx *= Math.exp(-dt * 18);
    } else if (p.dashTime > 0) {
      p.dashTime -= dt; p.vx = p.dir * 1080; p.vy = 0;
    } else {
      const input = Number(right) - Number(left);
      if (input) p.formPhase = null;
      const response = input ? (p.grounded ? 19 : 11) : (p.grounded ? 22 : 3.5);
      p.vx = lerp(p.vx, input * (p.guarding ? 105 : this.laser ? 100 : 385) * movementSlow(this.statuses), 1 - Math.exp(-dt * response));
      if (Math.abs(p.vx) < 2 && !input) p.vx = 0;
      if (input && !this.laser) p.dir = input;
      if ((this.input.slashHeld || this.touchSlash) && !this.laser && !p.guarding) this.attack('slash');
    }
    this.physics(p, dt);
    if (this.transitionArea()) return;
    if (this.fallRecovered) { this.fallRecovered = false; return; }
    if (p.grounded && p.jumpBuffer > 0) this.consumeJump();
    const hasBakedTrail = p.overdrive && p.dashTime > 0;
    if (!hasBakedTrail && ((!p.grounded && Math.hypot(p.vx, p.vy) > 60) || p.dashTime > 0)) {
      this.ghostTimer += dt;
      if (this.ghostTimer >= .04) {
        this.ghostTimer %= .04;
        this.effects.push({ type: 'ghost', x: p.x, y: p.y, dir: p.dir, action: p.action, actionTime: p.actionTime, vx: p.vx, vy: p.vy, grounded: p.grounded, poseTime: p.poseTime, phase: p.stridePhase, stridePhase: p.stridePhase, spriteFrame: overdriveFrame(p, this.clock), life: .32, max: .32 });
      }
    } else this.ghostTimer = 0;
    if (p.grounded && Math.abs(p.vx) > 85) {
      p.footTimer += dt;
      if (p.footTimer > .075) { p.footTimer = 0; this.sparks(p.x - p.dir * 19, p.y - 1, '#a5a9bf', 2, 45); }
    } else p.footTimer = 0;
    if (this.encounter === 'duel') {
      if(this.enemy.counterStaggerUntil>this.time){this.enemy.vx*=Math.exp(-dt*12);this.physics(this.enemy,dt);}
      else this.updateAI(dt);
    }
    else for (const actor of this.spiders) {
      if (this.gate?.cleared && actor.encounterId === this.gate.id) { this.cancelActorAttacks(actor); continue; }
      const nearby = this.enemyActors().filter(a => Math.abs(a.x - p.x) < 850).sort((a,b) => Math.abs(a.x-p.x)-Math.abs(b.x-p.x)).slice(0,4);
      const canCommit = nearby.includes(actor) && nearby.filter(a => isCommitted(a) || batCommitted(a) || flameCommitted(a) || leafCommitted(a)).length < 1;
      if(actor.counterStaggerUntil>this.time&&actor.hp>0){actor.vx*=Math.exp(-dt*12);if(actor.kind==='leaf-spirit'){actor.invincible=Math.max(0,actor.invincible-dt);actor.animationTime+=dt;}if(!['vampire-bat','leaf-spirit'].includes(actor.kind))this.physics(actor,dt);continue;}
      if(actor.kind==='nightfang')updateNightfang(this,actor,dt);
      else if(actor.kind==='hunt-wolf')updateHuntWolf(this,actor,dt);
      else if(actor.kind==='leaf-spirit')updateLeaf(this,actor,dt,canCommit);
      else if(actor.kind==='vine-titan')updateTitan(this,actor,dt);
      else if (actor.kind === 'stone-golem') updateGolem(this,actor,dt);
      else if (actor.kind === 'flame-sprite') updateFlame(this,actor,dt,canCommit);
      else if (actor.kind === 'vampire-bat') updateBat(this, actor, dt, canCommit);
      else updateSpider(this, actor, dt, canCommit);
    }
    if(this.encounter.startsWith('leaf-')&&this.spiders.length&&this.spiders.every(a=>a.hp<=0))this.finish('player');
    updateOverdriveCombat(this,dt);
    this.updateLaser(dt);
    this.updateSpecials(dt);
    for (const volume of this.attackVolumes) {
      volume.previousX = volume.x; volume.previousY = volume.y;
      volume.life -= dt;
      if (volume.windup > 0) {
        volume.windup = Math.max(0, volume.windup - dt);
        if (volume.windup <= 1e-8) volume.phase = 'active';
      }
      if (volume.follow) {
        const owner = this.attackSource(volume);
        if (!owner || owner.hp <= 0) { volume.cancelled = true; volume.life = 0; continue; }
        volume.x = owner.x + volume.dir * volume.offset; volume.y = owner.y - (volume.yOffset ?? 65);
      }
    }
    updateTitanHazards(this,dt);
    for (const a of this.projectiles) {
      a.previousX = a.x; a.previousY = a.y;
      updateNightfangWave(a,dt);
      a.projectile = true;
      a.strength ??= ATTACK_STRENGTH[a.kind] || 1;
      a.vy += (a.gravity || 0) * dt;
      a.x += a.vx * dt; a.y += a.vy * dt; a.life -= dt; a.rotation += dt * 8;
      if(!waveOnTerrain(this,a))continue;
      if (a.kind!=='nightfang-sonic'&&Math.random() < .5) this.particles.push({ x: a.x, y: a.y, vx: -a.vx * .08 + random(-20, 20), vy: random(-35, 35), life: .3, max: .3, color: a.owner === 'player' ? '#ff3f59' : '#9efb4b', size: random(1, 4), gravity: 0 });
    }
    resolveCombat(this);
    if (this.encounter === 'spider' && this.mode === 'playing') clearGate(this, () => this.finish('player'));
    if (this.nest) completeNestWave(this);
    if (this.bridge) { const area=this.encounter; advanceBridge(this,dt); if(area!==this.encounter)return; }
    if (this.shrine) { const area=this.encounter; advanceShrine(this,dt);if(area!==this.encounter)return; }
    {const area=this.encounter;advanceSanctuary(this);if(area!==this.encounter)return;}
    {const area=this.encounter;advanceCanopy(this,dt);if(area!==this.encounter)return;}
    advanceHunt(this,dt);
    this.camera.bossFocus=this.spiders.find(a=>a.kind==='vine-titan'&&a.hp>0&&Math.abs(a.x-this.player.x)<1400)||null;
    updatePortal(this);
    this.camera.update(dt, this.player, this.cameraTargets());
    this.projectiles = this.projectiles.filter(a => a.life > 0 && a.x > -100 && a.x < this.world.width + 100 && a.y > -300 && a.y < this.world.height + 100);
    this.emitTimer += dt;
    if (this.emitTimer > .1) { this.emit(); this.emitTimer = 0; }
  }

  updateLaser(dt) {
    const beam = this.laser;
    if (!beam) return;
    beam.elapsed += dt;
    const p = this.player;
    beam.previousX = beam.x; beam.previousY = beam.y;
    beam.life = .82 - beam.elapsed;
    p.dir = beam.dir;
    p.action = 'laser';
    p.actionTime = Math.max(p.actionTime, .05);
    beam.x = p.x + beam.dir * 55;
    beam.y = p.y - 72;
    beam.particleTimer += dt;
    if (beam.elapsed < .32) {
      if (beam.particleTimer >= .04) {
        beam.particleTimer = 0;
        const angle = random(0, Math.PI * 2), r = random(24, 48);
        this.particles.push({ x: beam.x + Math.cos(angle) * r, y: beam.y + Math.sin(angle) * r, vx: -Math.cos(angle) * 95, vy: -Math.sin(angle) * 95, life: .22, max: .22, color: '#ff657a', size: 3, gravity: 0 });
      }
      return;
    }
    if (beam.phase !== 'firing') {
      beam.phase = 'firing';
      this.shake = Math.max(this.shake, 6);
      this.flash = .07;
      this.sparks(beam.x, beam.y, '#ff8595', 22, 250);
      this.tone(780, 85, .45, 'sawtooth', .045);
      this.tone(145, 45, .5, 'triangle', .06);
      this.emit();
    }
    if (beam.elapsed >= .82) { this.laser = null; this.emit(); return; }
    if (beam.particleTimer >= .05) {
      beam.particleTimer = 0;
      this.sparks(beam.x + beam.dir * 20, beam.y, '#ff8c9b', 3, 180);
    }
  }

  updateSpecials(dt) {
    const p = this.player;
    for (const special of this.specials) {
      if (special.cancelled || special.life <= 0) continue;
      special.previousX = special.x; special.previousY = special.y;
      special.elapsed += dt; special.life -= dt;
      if (special.type !== 'flame') {
        special.x = p.x + (special.type === 'nova-charge' ? special.dir * 48 : 0);
        special.y = p.y - 70;
      }
      if (special.type === 'flame' && special.elapsed >= .65 && special.phase === 'charging') {
        special.phase = 'active';
        this.sparks(special.x, special.groundY - 20, '#b9ff48', 24, 260);
        this.tone(120, 340, .25, 'sawtooth', .035);
      }
      if (special.type === 'orbit') {
        if (special.elapsed >= .12 && special.phase === 'charging') {
          special.phase = 'active';
          this.sparks(special.x, special.y, '#ffb23f', 22, 300);
          this.tone(520, 120, .4, 'sawtooth', .035);
        }
      } else if (special.type === 'nova-charge' && special.life <= 0) {
        this.projectiles.push({ kind: 'nova', owner: special.owner, x: special.x + special.dir * 20, y: special.y, vx: special.dir * 700, vy: 0, life: 3.8, max: 3.8, radius: 38, strength: 3, damage: special.damage, rotation: 0, dir: special.dir, projectile: true });
        this.sparks(special.x, special.y, '#ffbb63', 18, 210);
        this.tone(620, 65, .28, 'sawtooth', .055);
      }
    }
    this.specials = this.specials.filter(special => !special.cancelled && special.life > 0);
  }

  physics(actor, dt) {
    const isPlayer = actor === this.player;
    actor.invincible = Math.max(0, actor.invincible - dt);
    actor.actionTime = Math.max(0, actor.actionTime - dt);
    actor.drop = Math.max(0, actor.drop - dt);
    const previousY = actor.y;
    if (!actor.dashTime || actor.dashTime <= 0) {
      // A gentler apex joins the rising and falling arcs without a hard snap.
      const gravity = !isPlayer ? (actor.motionGravity||1850) : actor.vy > 80 ? 2160 : Math.abs(actor.vy) < 110 && actor.jumpHeld ? 1120 : 1720;
      actor.vy = Math.min(1100, actor.vy + gravity * dt);
    }
    actor.x = clamp(actor.x + actor.vx * dt, 22, this.world.width - 22);
    if (isPlayer && this.bridge) activateBridgeCombat(this, actor.x);
    actor.y += actor.vy * dt;
    actor.grounded = false;
    if (actor.vy >= 0) {
      for (const platform of [...this.platforms].sort((a, b) => a.y - b.y)) {
        if (actor.drop > 0 && !platform.solid && platform !== this.platforms[0]) continue;
        const onSurface = platform.seamless ? actor.x >= platform.x && actor.x <= platform.x + platform.w : actor.x > platform.x + 8 && actor.x < platform.x + platform.w - 8;
        if (onSurface && previousY <= platform.y + 3 && actor.y >= platform.y) {
          const impact = actor.vy;
          actor.y = platform.y; actor.vy = 0; actor.grounded = true; actor.jumps = 0;
          if (impact > 240) {
            this.sparks(actor.x, actor.y - 3, '#abbad4', impact > 450 ? 12 : 7, 130);
            this.effects.push({ type: 'land', x: actor.x, y: actor.y - 1, life: .3, max: .3, color: isPlayer ? '#ff7d8c' : '#a6ed7a' });
            if (isPlayer) actor.landing = Math.min(1, impact / 850);
            if (actor.actionTime <= 0) { actor.action = 'land'; actor.actionTime = .16; }
          }
          break;
        }
      }
    }
    if (actor.y > this.world.height + 140) {
      if(['nightfang','hunt-wolf'].includes(actor.kind)){actor.hp=0;if(actor.kind==='nightfang')hurtNightfang(this,actor);else hurtHuntWolf(this,actor);recordDefeat(this,actor,'fall');return;}
      if(actor.kind==='vine-titan'){actor.hp=0;hurtTitan(this,actor);recordDefeat(this,actor,'fall');return;}
      if(actor.kind==='stone-golem'){actor.hp=0;hurtGolem(this,actor);recordDefeat(this,actor,'fall');return;}
      if (['ember-spider','flame-sprite'].includes(actor.kind)) { actor.hp = 0; if(actor.kind==='flame-sprite')hurtFlame(this,actor);else hurtSpider(this, actor); recordDefeat(this, actor, 'fall'); return; }
      if (isPlayer && (this.bridge||this.shrine||['sanctuary','golem-practice','canopy','titan-practice','canopy-practice','leaf-scout-practice','leaf-binder-practice','leaf-guard-practice','moonlit','nightfang-practice'].includes(this.encounter))) {
        const health = Math.max(0, actor.hp - 12);
        this.reset(); this.player.hp = health; this.player.invincible = 1.5;
        this.fallRecovered = true;
        this.options.onNotice?.((this.canopy?'CANOPY':this.shrine?'SHRINE':this.bridge?'BRIDGE':'SANCTUARY')+' CHECKPOINT · FALL −12');
        if (health <= 0) this.finish('enemy'); else this.emit();
        return;
      }
      actor.x = isPlayer ? PLAYER_SPAWN.x : ENEMY_SPAWN.x; actor.y = 630; actor.vx = 0; actor.vy = 0; actor.jumps = 0;
      actor.hp = Math.max(0, actor.hp - 12); actor.invincible = 1.5;
      this.floaters.push({ x: actor.x, y: 510, text: 'FALL −12', color: isPlayer ? '#ff7383' : '#b4ff91', life: 1.2 });
      if (actor.hp <= 0) {
        if (isPlayer) this.finish('enemy');
        else { recordDefeat(this, actor, 'fall'); clearGate(this, () => this.finish('player')); }
      }
    }
    if (actor.hp > 0 && actor.guardBroken > 0) actor.action = 'guard-break';
    else if (actor.guarding) actor.action = 'guard';
    else if (actor.evadeTime > 0) actor.action = 'evade';
    else if (actor.actionTime <= 0 && actor.hp > 0) actor.action = !actor.grounded ? 'jump' : Math.abs(actor.vx) > 55 ? 'run' : 'idle';
  }

  updateAI(dt) {
    const e = this.enemy, p = this.player;
    e.aiTime += dt; e.shoot -= dt; e.jumpTimer -= dt;
    e.dir = p.x > e.x ? 1 : -1;
    const dx = p.x - e.x, dy = p.y - e.y;
    const hard = this.difficulty === 'hard';
    const approaching = this.projectiles.filter(shot => shot.owner === 'player' && (shot.x - e.x) * shot.vx < 0 && Math.abs(shot.y - (e.y - 65)) < 130 && Math.abs(shot.x - e.x) < 520);
    const bigThreat = (this.laser && this.laser.dir * (e.x - p.x) > 0 && Math.abs(dy) < 130 && Math.abs(dx) < 2000) || approaching.some(shot => shot.strength >= 3);
    e.defenseReaction = bigThreat ? e.defenseReaction + dt : 0;
    if (this.time > 4 && e.defenseReaction > .12 && e.evadeCooldown <= 0) {
      const away = Math.sign(e.x - p.x) || 1;
      const direction = e.x + away * 220 < 100 || e.x + away * 220 > WORLD_WIDTH - 100 ? -away : away;
      this.evadeFighter(e, direction, true);
      e.defenseReaction = 0;
    } else if (this.time > 3 && !bigThreat && approaching.length && e.guardCooldown <= 0 && !e.guarding && e.evadeTime <= 0 && e.stamina > 30) {
      if (this.setGuard(e, true)) e.guardTimer = .48;
    }
    if (e.guarding) {
      e.guardTimer -= dt;
      if (e.guardTimer <= 0) { this.setGuard(e, false); e.guardCooldown = 3; }
    }
    let desired = Math.abs(dx) > 230 ? e.dir * (hard ? 285 : 230) : Math.abs(dx) < 95 ? -e.dir * 100 : 0;
    if (dy < -80 && !e.guarding && e.evadeTime <= 0 && e.guardBroken <= 0) {
      const reachable = this.platforms.filter(a => a.y < e.y - 30 && a.y > e.y - 250);
      const platform = reachable.sort((a, b) => Math.abs(clamp(p.x, a.x + 35, a.x + a.w - 35) - e.x) - Math.abs(clamp(p.x, b.x + 35, b.x + b.w - 35) - e.x))[0];
      if (platform) {
        const targetX = clamp(p.x, platform.x + 35, platform.x + platform.w - 35);
        desired = Math.sign(targetX - e.x) * (hard ? 280 : 225);
        if (e.grounded && e.jumpTimer <= 0 && Math.abs(targetX - e.x) < 340) { e.vy = -730; e.grounded = false; e.jumps = 1; e.jumpTimer = 1; }
        if (!e.grounded && e.jumps === 1 && e.vy > -60 && e.y > platform.y + 20) { e.vy = -640; e.jumps = 2; }
      }
    } else if (dy > 100 && e.grounded && e.jumpTimer <= 0) { e.drop = .22; e.y += 6; e.jumpTimer = .7; }
    const canAttack = !e.guarding && e.guardBroken <= 0 && e.evadeTime <= 0;
    if (canAttack && e.charge > 0) {
      e.charge -= dt; desired *= .12;
      if (e.charge <= 0) this.fireEnemyMove();
    } else if (canAttack && e.shoot <= 0 && Math.abs(dx) < 2800 && Math.abs(dy) < 600) {
      const sequence = ['blast', 'crescent', 'flame', 'volley', 'heavy'];
      e.move = this.time < 5 ? 'blast' : sequence[e.volley % sequence.length];
      e.heavy = e.move === 'heavy';
      e.charge = e.move === 'flame' ? .5 : e.move === 'volley' ? .5 : e.move === 'crescent' ? .58 : e.heavy ? (hard ? .7 : .95) : (hard ? .48 : .7);
      e.shoot = e.move === 'flame' ? 4.3 : e.move === 'volley' ? 3.1 : e.move === 'crescent' ? 2.8 : e.heavy ? 2.6 : 2.1;
      e.action = 'charge'; e.actionTime = e.charge;
    }
    if (e.evadeTime > 0) e.vx = e.evadeDir * 850;
    else if (e.guardBroken > 0) e.vx *= Math.exp(-dt * 18);
    else {
      if (e.guarding) desired *= .25;
      e.vx = lerp(e.vx, desired, 1 - Math.exp(-dt * 5));
    }
    if (e.y > 590 && ((e.x < 115 && e.vx < 0) || (e.x > WORLD_WIDTH - 115 && e.vx > 0))) { e.vx *= -.5; if (e.grounded && e.evadeTime <= 0) e.vy = -670; }
    this.physics(e, dt);
    if (canAttack && Math.abs(e.x - p.x) < 66 && Math.abs(e.y - p.y) < 95 && e.aiTime > .8) {
      e.aiTime = 0;
      const visual = { type: 'slash', x: e.x + e.dir * 40, y: e.y - 65, dir: e.dir, life: .28, max: .28, color: '#a2ff53' };
      this.effects.push(visual);
      this.attackVolumes.push({ type: 'melee', owner: 'enemy', x: e.x + e.dir * 35, y: e.y - 65, radius: 52, dir: e.dir, strength: 1, damage: 7, life: .2, max: .2, hit: false, visual });
    }
  }

  fireEnemyMove() {
    const e = this.enemy, p = this.player;
    const origin = { x: e.x + e.dir * 38, y: e.y - 72 };
    const aimX = p.x + p.vx * .17, aimY = p.y - 65 + clamp(p.vy * .12, -65, 65);
    const angle = Math.atan2(aimY - origin.y, aimX - origin.x);
    const hard = this.difficulty === 'hard';
    e.volley++;
    if (e.move === 'flame') {
      const floor = this.platforms.filter(platform => p.x > platform.x && p.x < platform.x + platform.w && platform.y >= p.y - 12).sort((a, b) => a.y - b.y)[0] || this.platforms[0];
      const x = clamp(p.x + clamp(p.vx * .2, -100, 100), floor.x + 45, floor.x + floor.w - 45);
      this.specials.push({ type: 'flame', owner: 'enemy', x, y: floor.y - 55, groundY: floor.y, dir: e.dir, elapsed: 0, phase: 'charging', life: 1.3, max: 1.3, radius: 100, strength: 2, damage: 20, hit: false });
    } else {
      const volley = e.move === 'volley';
      const crescent = e.move === 'crescent';
      const heavy = e.move === 'heavy';
      const speed = crescent ? 600 : volley ? 650 : heavy ? (hard ? 485 : 395) : (hard ? 550 : 450);
      const spread = volley ? [-.2, 0, .2] : hard && this.time > 10 && !crescent ? [-.12, 0, .12] : [0];
      for (const offset of spread) this.projectiles.push({ ...origin, vx: Math.cos(angle + offset) * speed, vy: Math.sin(angle + offset) * speed, owner: 'enemy', kind: crescent ? 'crescent' : volley ? 'thorn' : heavy ? 'heavy' : 'blast', strength: crescent || heavy ? 2 : 1, projectile: true, life: WORLD_WIDTH / speed + 1, max: WORLD_WIDTH / speed + 1, radius: crescent ? 30 : volley ? 12 : heavy ? 25 : 17, damage: crescent ? 16 : volley ? 8 : heavy ? 18 : hard ? 12 : 10, rotation: 0 });
    }
    this.sparks(origin.x, origin.y, '#b0ff4e', 15, 230);
    e.action = 'blast'; e.actionTime = .35;
    this.tone(e.move === 'flame' ? 120 : 310, 90, .2, 'triangle', .035);
  }

  sparks(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const angle = random(0, Math.PI * 2), force = random(speed * .2, speed);
      const life = random(.2, .65);
      this.particles.push({ x, y, vx: Math.cos(angle) * force, vy: Math.sin(angle) * force - 55, color, size: random(1.5, 4), life, max: life, gravity: 450 });
    }
  }

  emit() {
    const recentClash = this.lastClash && this.time - this.lastClash.time < 1.6 ? { ...this.lastClash } : null;
    const defense = { player: { guardBroken: this.player.guardBroken, evadeTime: this.player.evadeTime, parryFlash: this.player.parryFlash }, enemy: { guardBroken: this.enemy.guardBroken, evadeTime: this.enemy.evadeTime, parryFlash: this.enemy.parryFlash } };
    const focus = this.enemyActors()[0];
    const creatures = this.spiders.map(actor => ({ id: actor.id, kind: actor.kind, role: actor.role, hp: actor.hp, maxHp: actor.maxHp, x: actor.x, y: actor.y, state: actor.state }));
    const enemyMove = this.encounter === 'duel' ? (this.enemy.guarding ? 'guard' : this.enemy.evadeTime > 0 ? 'evade' : this.enemy.move) : focus?.state || 'cleared';
    const nest = this.nest ? { wave: this.nest.waveIndex + 1, totalWaves: NEST_WAVES.length, alive: this.enemyActors().length, pending: this.nest.pending.length, cleared: this.nest.cleared } : null;
    const bridge = this.bridge ? { cleared: this.bridge.cleared, rewardCollected: this.progress.rewards.includes('skybridge-cache'), pending: this.bridge.pending.length, checkpoint: 'bridge-entrance', distance: Math.round(this.player.x), platforms: this.platforms.map(p => ({ x: p.x, y: p.y, w: p.w })) } : null;
    const progress = { portalRunes: [...this.progress.portalRunes], clearedEncounters: [...this.progress.clearedEncounters], rewards: [...this.progress.rewards], checkpoint: this.progress.campaignCheckpoint??this.progress.checkpoint, runeCount: Math.min(3, this.progress.portalRunes.length) };
    const enemyHealth = (this.bridge||this.shrine||['sanctuary','golem-practice','canopy','titan-practice','canopy-practice','leaf-scout-practice','leaf-binder-practice','leaf-guard-practice','moonlit','nightfang-practice'].includes(this.encounter)) ? Math.min(100, this.enemyActors().reduce((sum, actor) => sum + actor.hp, 0) / Math.max(1, this.enemyActors().reduce((sum, actor) => sum + actor.maxHp, 0)) * 100) : this.encounter === 'duel' ? Math.ceil(this.enemy.hp) : this.enemyActors().reduce((sum, actor) => sum + actor.hp, 0) / (55 * (this.nest ? NEST_WAVES[this.nest.waveIndex].length : 1)) * 100;
    const gate = this.gate ? { id: this.gate.id, remaining: remainingRequired(this.gate), pending: this.nest?.pending.length ?? this.gate.pending, wavesRemaining: this.nest ? NEST_WAVES.length - this.nest.waveIndex - 1 : this.gate.wavesRemaining } : null;
    const statusEffects = { rooted: !!this.statuses.root, webbed: !!this.statuses.web, poisoned: !!this.statuses.poison };
    const level = levelSummary(this);
    const shrine = shrineSummary(this);
    const state = { attempt:{runId:this.runId,replay:this.progress.replaySession===true,completed:this.mode==='completed',campaignCheckpoint:this.progress.campaignCheckpoint},hunt:huntSummary(this), canopy:canopySummary(this), sanctuary:sanctuarySummary(this), shrine, level, gate, statusEffects, encounter: this.encounter, nest, bridge, progress, creatures, clash: recentClash, clashes: { cancels: this.clashCounts.cancel, breakthroughs: this.clashCounts.breakthrough }, playerHealth: Math.ceil(this.player.hp), enemyHealth, energy: Math.floor(this.energy), overdriveActive: this.overdriveRemaining > 0, overdriveRemaining:this.overdriveRemaining,overdriveDuration:this.overdriveDuration,counterReady:this.counterCharge>0,finalXReserved:this.finalXCast?.reserve||0, time: this.time, combo: this.combo, bestCombo: this.bestCombo, mode: this.mode, cooldowns: { ...this.cooldowns }, laser: this.laser ? { phase: this.laser.phase, elapsed: this.laser.elapsed, dir: this.laser.dir, hit: this.laser.hit } : null, playerStamina: this.player.stamina, enemyStamina: this.enemy.stamina, guardActive: this.player.guarding, enemyGuard: this.enemy.guarding, defense, camera: this.camera.getState(), world: { ...this.world }, positions: { player: { x: this.player.x, y: this.player.y }, enemy: { x: focus?.x ?? this.player.x, y: focus?.y ?? this.player.y } }, enemyMove };
    this.options.onUpdate?.(state);
    window.__arenaDebug = { ...state, player: { x: this.player.x, y: this.player.y, vx: this.player.vx, vy: this.player.vy, jumps: this.player.jumps, grounded: this.player.grounded, action: this.player.action, poseTime: this.player.poseTime, guarding: this.player.guarding, guardTime: this.player.guardTime, guardBroken: this.player.guardBroken, stamina: this.player.stamina, evadeTime: this.player.evadeTime, parryFlash: this.player.parryFlash }, enemy: { x: this.enemy.x, y: this.enemy.y, action: this.enemy.action, guarding: this.enemy.guarding, guardTime: this.enemy.guardTime, guardBroken: this.enemy.guardBroken, stamina: this.enemy.stamina, evadeTime: this.enemy.evadeTime, parryFlash: this.enemy.parryFlash }, projectiles: this.projectiles.length, attacks: combatAttacks(this, true).map(attack => ({ type: attack.kind || attack.type || 'projectile', owner: attack.owner, strength: attack.strength, damage: attack.damage, x: attack.x, y: attack.y, radius: attack.radius, phase: attack.phase, life: attack.life, hit: !!attack.hit })), clashCounts: { ...this.clashCounts }, enemyHeavy: this.enemy.heavy, ghosts: this.effects.filter(fx => fx.type === 'ghost').length };
  }

  loop(now) {
    const dt = Math.max(0, Math.min((now - this.last) / 1000, .067));
    this.last = now;
    this.accumulator += dt;
    // Fixed small steps preserve jump arcs and controls across frame rates.
    while (this.accumulator >= 1 / 120) {
      this.update(1 / 120);
      this.accumulator -= 1 / 120;
    }
    this.render();
    this.raf = requestAnimationFrame(this.loop);
  }

  render() {
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#080e1c'; c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(this.scale, 0, 0, this.scale, this.offsetX, this.offsetY);
    c.save();
    this.drawBackground(c);
    c.save();
    this.camera.apply(c);
    if (this.shake > 0) c.translate(random(-this.shake, this.shake) / this.camera.zoom, random(-this.shake * .5, this.shake * .5) / this.camera.zoom);
    for (const platform of [...this.platforms].sort((a, b) => a.y - b.y)) this.drawPlatform(c, platform);
    if (this.bridge) drawBridgeObjectives(c, this);
    if (this.shrine) drawShrine(c,this);
    if(['sanctuary','golem-practice'].includes(this.encounter))drawSanctuary(c,this);
    if(['canopy','titan-practice','canopy-practice','leaf-scout-practice','leaf-binder-practice','leaf-guard-practice','moonlit','nightfang-practice'].includes(this.encounter)&&!this.hunt)drawCanopyScenery(c,this);
    if (this.nest) { c.fillStyle = '#d4e2ff'; c.font = '700 16px Arial'; c.textAlign = 'center'; c.fillText('EXPLORE SKYBRIDGE →', 2810, 490); c.font = '12px Arial'; c.fillText('RETURN TO UNFINISHED FIGHTS ANYTIME', 2810, 515); }
    drawStatuses(c, this);
    if(this.hunt)drawHuntWorld(c,this);
    // Floating atmospheric specks keep the arena alive between rounds.
    for (const a of this.ambient) {
      const y = (a.y - this.clock * a.speed % WORLD_HEIGHT + WORLD_HEIGHT) % WORLD_HEIGHT;
      c.globalAlpha = .2 + .3 * Math.sin(this.clock + a.phase) ** 2;
      c.fillStyle = a.phase % 3 < 1 ? '#bca4ff' : '#a5c7f5';
      c.fillRect(a.x + Math.sin(this.clock * .2 + a.phase) * 14, y, a.size, a.size);
    }
    c.globalAlpha = 1;
    for (const fx of this.effects) if (fx.type === 'ghost') this.drawFighter(c, this.player, true, fx);
    this.drawFighter(c, this.player, true);
    if (this.encounter === 'duel') this.drawFighter(c, this.enemy, false);
    else {
      drawPendingSpawns(c, this.nest);
      for (const actor of this.spiders) {
        if(['nightfang','hunt-wolf'].includes(actor.kind))drawNightfang(c,this,actor);
        else if(actor.kind==='leaf-spirit')drawLeaf(c,this.assets,actor);
        else if(actor.kind==='vine-titan')drawTitan(c,this.assets,actor);
        else if(actor.kind==='stone-golem')drawGolem(c,this.assets['stone-golem-boss-combat'],actor);
        else if (actor.kind==='flame-sprite') drawFlame(c,this.assets['flame-sprite-enemy'],actor);
        else if (actor.kind === 'vampire-bat') drawBat(c, this.assets['bat-zombie-sheet'], actor);
        else drawSpider(c, this.assets['ember-spider'], actor);
      }
    }
    drawDefense(c, this.player, true, this.clock);
    if (this.encounter === 'duel') drawDefense(c, this.enemy, false, this.clock);
    drawCombatSpecials(c, this);
    drawEnemySpecials(c, this);
    for (const shot of this.projectiles) this.drawProjectile(c, shot);
    this.drawLaser(c);
    for(const a of this.attackVolumes)if(a.odEffect&&!a.cancelled&&a.life>0)drawOverdriveAttack(c,this.assets['crimson-overdrive-effects'],a);
    drawFinalXWarning(c,this);
    for(const a of this.attackVolumes)if(a.type==='nightfang-beam')drawHuntAttack(c,this.assets,a);
    drawTitanHazards(c,this);
    for (const fx of this.effects) this.drawEffect(c, fx);
    if (this.encounter === 'duel' && this.enemy.charge > 0 && this.mode === 'playing') {
      const e = this.enemy, p = this.player;
      c.save(); c.globalAlpha = .2 + Math.sin(this.clock * 35) * .12; c.strokeStyle = '#aaff54'; c.lineWidth = 2; c.setLineDash([8, 12]);
      c.beginPath(); c.moveTo(e.x + e.dir * 38, e.y - 72); c.lineTo(p.x, p.y - 65); c.stroke(); c.restore();
      const duration = e.heavy ? (this.difficulty === 'hard' ? .7 : .95) : (this.difficulty === 'hard' ? .48 : .7);
      const chargeProgress = clamp(1 - e.charge / duration, 0, 1);
      const radius = (e.heavy ? 19 : 12) + chargeProgress * (e.heavy ? 27 : 21);
      this.glow(c, e.x + e.dir * 38, e.y - 72, radius * 2.5, '#aaff4f', .6);
      c.strokeStyle = '#d3ff9b'; c.lineWidth = 2; c.beginPath(); c.arc(e.x + e.dir * 38, e.y - 72, radius, 0, Math.PI * 2); c.stroke();
      if (e.heavy) {
        c.save(); c.fillStyle = '#dcffab'; c.textAlign = 'center'; c.font = '700 10px Arial';
        c.shadowColor = '#10210b'; c.shadowBlur = 8;
        c.fillText('HEAVY · POWER II', e.x, e.y - 184);
        c.restore();
      }
    }
    for (const a of this.particles) {
      c.globalAlpha = clamp(a.life / a.max, 0, 1); c.fillStyle = a.color; c.shadowColor = a.color; c.shadowBlur = 8;
      c.fillRect(a.x, a.y, a.size, a.size * .65);
    }
    c.shadowBlur = 0; c.globalAlpha = 1;
    for (const a of this.floaters) {
      c.globalAlpha = Math.min(1, a.life * 3); c.fillStyle = a.color; c.font = '700 22px "Arial", sans-serif'; c.textAlign = 'center'; c.shadowColor = '#000'; c.shadowBlur = 8; c.fillText(a.text, a.x, a.y);
    }
    c.shadowBlur = 0; c.globalAlpha = 1;
    c.restore(); // Back to virtual screen space for intro, combo, flash, and vignette.
    if (this.combo > 1 && this.mode === 'playing') {
      c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = 'italic 800 34px Arial'; c.fillText(`${this.combo} HITS`, 50, 110);
      c.fillStyle = '#ff5269'; c.font = '700 11px Arial'; c.fillText(this.combo > 4 ? 'RELENTLESS' : 'BLADE COMBO', 52, 131);
    }
    if (this.time < 2.5 && this.mode === 'playing') {
      c.globalAlpha = Math.min(1, this.time * 2, (2.5 - this.time) * 2); c.textAlign = 'center';
      c.font = 'italic 900 44px Arial'; c.fillStyle = '#f3f0ff'; c.shadowColor = '#6d5bcc'; c.shadowBlur = 25; c.fillText('BREAK THE SILENCE.', WIDTH / 2, 155); c.shadowBlur = 0; c.globalAlpha = 1;
    }
    if (this.flash > 0) { c.globalAlpha = this.flash * 1.8; c.fillStyle = '#ff718c'; c.fillRect(0, 0, WIDTH, HEIGHT); c.globalAlpha = 1; }
    const vignette = c.createRadialGradient(WIDTH / 2, HEIGHT * .48, 280, WIDTH / 2, HEIGHT * .48, 850);
    vignette.addColorStop(0, '#02061300'); vignette.addColorStop(1, '#020611aa'); c.fillStyle = vignette; c.fillRect(0, 0, WIDTH, HEIGHT);
    c.restore();
  }

  drawBackground(c) {
    if(['canopy','titan-practice','canopy-practice','leaf-scout-practice','leaf-binder-practice','leaf-guard-practice','moonlit','nightfang-practice'].includes(this.encounter)&&this.assets['whispering-canopy-background']){
      const parallax=(this.camera.x/this.world.width-.5)*100;
      c.drawImage(this.assets['whispering-canopy-background'],-450-parallax,0,2340,780);
      c.fillStyle='#142c2844';c.fillRect(0,0,WIDTH,HEIGHT);return;
    }
    if ((this.bridge||this.shrine||['sanctuary','golem-practice','canopy','titan-practice','canopy-practice','leaf-scout-practice','leaf-binder-practice','leaf-guard-practice','moonlit','nightfang-practice'].includes(this.encounter)) && this.assets['sky-ruins-background']) {
      // Preserve the panorama's aspect ratio. Fade its baked foreground into
      // mist so only the separately drawn islands read as playable surfaces.
      const parallax = (this.camera.x / this.world.width - .5) * 65;
      c.drawImage(this.assets['sky-ruins-background'], -450 - parallax, -85, 2340, 780);
      const mist = c.createLinearGradient(0, 70, 0, HEIGHT);
      mist.addColorStop(0, '#13294166'); mist.addColorStop(.45, '#1b3655dc'); mist.addColorStop(1, '#10233bfa');
      c.fillStyle = mist; c.fillRect(0, 0, WIDTH, HEIGHT);
      return;
    }
    if (this.assets.arena) {
      const parallax = (this.camera.x / WORLD_WIDTH - .5) * 38;
      c.drawImage(this.assets.arena, -24 - parallax, -12, WIDTH + 48, HEIGHT + 24); return;
    }
    const sky = c.createLinearGradient(0, 0, 0, HEIGHT); sky.addColorStop(0, '#0b152d'); sky.addColorStop(.55, '#294e70'); sky.addColorStop(1, '#101a33'); c.fillStyle = sky; c.fillRect(0, 0, WIDTH, HEIGHT);
    this.glow(c, 790, 270, 480, '#4c789e', .4);
    for (let layer = 0; layer < 3; layer++) {
      c.fillStyle = ['#1c3653', '#142b48', '#101f3a'][layer];
      for (let i = 0; i < 10; i++) {
        const x = i * 176 - 60 + layer * 53, base = 560 + layer * 90, h = 180 + Math.sin(i * 7 + layer * 4) * 125;
        c.beginPath(); c.moveTo(x - 90, base + 70); c.lineTo(x - 26, base - h + 40); c.lineTo(x, base - h); c.lineTo(x + 38, base - h + 85); c.lineTo(x + 95, base + 70); c.closePath(); c.fill();
        c.fillStyle = ['#2b4864', '#1d3854', '#172b45'][layer]; c.beginPath(); c.moveTo(x, base - h); c.lineTo(x + 38, base - h + 85); c.lineTo(x + 20, base + 30); c.closePath(); c.fill(); c.fillStyle = ['#1c3653', '#142b48', '#101f3a'][layer];
      }
    }
    const mist = c.createLinearGradient(0, 420, 0, 780); mist.addColorStop(0, '#7e9bc300'); mist.addColorStop(.5, '#7e9bc322'); mist.addColorStop(1, '#14213900'); c.fillStyle = mist; c.fillRect(0, 420, WIDTH, 360);
    for (let i = 0; i < 13; i++) {
      const x = (i * 283 + 100) % WIDTH, y = 80 + (i * 113) % 480, size = 10 + (i % 4) * 7;
      c.save(); c.translate(x, y + Math.sin(this.clock * .35 + i) * 7); c.rotate(.4 * Math.sin(i)); c.fillStyle = '#1b304b'; c.beginPath(); c.moveTo(-size, 0); c.lineTo(0, -size); c.lineTo(size * .7, -size * .4); c.lineTo(size * .3, size * 1.3); c.closePath(); c.fill(); c.strokeStyle = '#52678366'; c.stroke(); c.restore();
    }
  }

  drawPlatform(c, p) {
    if(['canopy','titan-practice','canopy-practice','leaf-scout-practice','leaf-binder-practice','leaf-guard-practice','moonlit','nightfang-practice'].includes(this.encounter)){drawCanopyPlatform(c,this.assets['whispering-canopy-terrain'],p);return;}
    if ((this.bridge||this.shrine||['sanctuary','golem-practice','canopy','titan-practice','canopy-practice','leaf-scout-practice','leaf-binder-practice','leaf-guard-practice','moonlit','nightfang-practice'].includes(this.encounter)) && drawSkyPlatform(c, this.assets['sky-ruins-platforms'], p)) return;
    if (this.bridge||this.shrine||['sanctuary','golem-practice','canopy','titan-practice','canopy-practice','leaf-scout-practice','leaf-binder-practice','leaf-guard-practice','moonlit','nightfang-practice'].includes(this.encounter)) { c.fillStyle = '#685b86'; c.fillRect(p.x, p.y, p.w, 45); return; }
    const { x, y, w, depth: d, seed } = p;
    // Stable, uneven geometry gives every island a unique fractured silhouette.
    // These vertices are purely visual; the existing collision surface is y.
    if (!p.rock) {
      const noise = n => { const value = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return value - Math.floor(value); };
      const count = Math.max(5, Math.round(w / 71));
      const edge = [], bottom = [], rear = [], middle = [];
      for (let i = 0; i <= count; i++) {
        const fraction = i === 0 ? 0 : i === count ? 1 : (i + (noise(i + 2) - .5) * .65) / count;
        const xx = fraction * w;
        edge.push([xx, 7 + noise(i + 23) * 12]);
        const taper = .25 + .75 * Math.sin(fraction * Math.PI) ** .45;
        bottom.push([clamp(xx + (noise(i + 77) - .5) * 48, 0, w), d * (.35 + noise(i + 43) * .8) * taper + 15]);
        rear.push([clamp(xx + (noise(i + 121) - .5) * 34, 0, w), -5 - noise(i + 151) * 13]);
        middle.push([clamp(xx + (noise(i + 190) - .5) * 29, 0, w), -2 + noise(i + 211) * 8]);
      }
      rear[0] = [15, -2]; rear[count] = [w - 14, -3];
      bottom[0] = [19, 29]; bottom[count] = [w - 18, 28];
      const facets = [], slabs = [], cracks = [], flecks = [];
      const sideColors = ['#192238', '#252e48', '#313b55', '#1b253b', '#36405a', '#10192c', '#222b43', '#141c31'];
      const topColors = ['#75839d', '#566783', '#65738f', '#8b96ad', '#485b79', '#667691', '#7b87a0'];
      for (let i = 0; i < count; i++) {
        const a = edge[i], b = edge[i + 1], downA = bottom[i], downB = bottom[i + 1];
        const pivot = [lerp(a[0], b[0], .25 + noise(i + 250) * .5), lerp(a[1], Math.max(downA[1], downB[1]), .25 + noise(i + 270) * .35)];
        facets.push({ points: [a, b, pivot], color: sideColors[Math.floor(noise(i + 300) * sideColors.length)] });
        facets.push({ points: [a, pivot, downA], color: sideColors[Math.floor(noise(i + 320) * sideColors.length)] });
        facets.push({ points: [pivot, b, downB], color: sideColors[Math.floor(noise(i + 340) * sideColors.length)] });
        facets.push({ points: [downA, pivot, downB], color: sideColors[Math.floor(noise(i + 360) * sideColors.length)] });
        slabs.push({ points: [rear[i], rear[i + 1], middle[i + 1], middle[i]], color: topColors[Math.floor(noise(i + 400) * topColors.length)] });
        slabs.push({ points: [middle[i], middle[i + 1], b, a], color: topColors[Math.floor(noise(i + 420) * topColors.length)] });
        if (noise(i + 450) > .61) slabs.push({ points: [middle[i], [a[0] + (b[0] - a[0]) * .43, a[1] - 1], a], color: '#35465f' });
        if (i > 0 && i < count - 1 && noise(i + 480) > .42) {
          const start = [lerp(rear[i][0], rear[i + 1][0], .2), lerp(rear[i][1], rear[i + 1][1], .2)];
          const bend = [a[0] + (b[0] - a[0]) * .3, 1];
          const lip = [a[0] + (b[0] - a[0]) * .52, a[1] - 1];
          const tip = [lerp(pivot[0], downA[0], .43), lerp(pivot[1], downA[1], .74)];
          cracks.push([start, bend, lip, [pivot[0] + 5, pivot[1] * .78], [pivot[0] - 2, pivot[1] + 5], tip]);
        }
        for (let j = 0; j < 2; j++) {
          const xx = lerp(a[0], b[0], noise(i * 3 + j + 510));
          flecks.push([[xx, noise(i * 2 + j + 530) * 9 - 7], [xx + 8 + noise(i + j + 540) * 14, noise(i + j + 550) * 8 - 5]]);
        }
      }
      p.rock = { edge, bottom, rear, facets, slabs, cracks, flecks };
    }
    const r = p.rock;
    const path = points => { c.beginPath(); points.forEach(([xx, yy], i) => i ? c.lineTo(xx, yy) : c.moveTo(xx, yy)); };
    const polygon = (points, fill) => { path(points); c.closePath(); c.fillStyle = fill; c.fill(); };
    c.save(); c.translate(x, y);
    this.glow(c, w * .48, d * .5, Math.min(w * .55, 180), '#7954d3', .18);
    polygon([...r.edge, ...[...r.bottom].reverse()], '#11192b');
    for (const facet of r.facets) {
      polygon(facet.points, facet.color);
      c.strokeStyle = '#070f2090'; c.lineWidth = .8; c.stroke();
      // Thin mineral highlights follow angled fracture planes, never vertical tiles.
      path([facet.points[0], facet.points[1]]); c.strokeStyle = '#8595b526'; c.lineWidth = .8; c.stroke();
    }
    polygon([...r.rear, ...[...r.edge].reverse()], '#4a5b78');
    for (const slab of r.slabs) {
      polygon(slab.points, slab.color);
      c.lineWidth = 1.8; c.strokeStyle = '#1b2a4390'; c.stroke();
      path([slab.points[0], slab.points[1]]); c.strokeStyle = '#c3d0e27a'; c.lineWidth = 1.1; c.stroke();
    }
    for (const line of r.flecks) { path(line); c.strokeStyle = '#d2d7e560'; c.lineWidth = 1; c.stroke(); }
    for (const crack of r.cracks) {
      path(crack); c.strokeStyle = '#301552'; c.lineWidth = 7; c.stroke();
      c.shadowColor = '#9a5dff'; c.shadowBlur = 17;
      path(crack); c.strokeStyle = '#a76bff'; c.lineWidth = 3.2; c.stroke();
      c.shadowBlur = 0; path(crack); c.strokeStyle = '#e7c1ff'; c.lineWidth = 1.2; c.stroke();
      // A smaller branching fissure breaks away from the main crystal vein.
      path([crack[2], [crack[2][0] + 13, crack[2][1] + 9], [crack[2][0] + 23, crack[2][1] + 6]]);
      c.strokeStyle = '#a36bf3'; c.lineWidth = 1.4; c.stroke();
    }
    c.restore();
  }

  drawFighter(c, actor, isPlayer, ghost) {
    const x = ghost?.x ?? actor.x, y = ghost?.y ?? actor.y;
    const pose = ghost ? { ...actor, ...ghost } : actor;
    const selected = isPlayer ? (ghost ? ghost.spriteFrame : overdriveFrame(pose, this.clock)) : null;
    const useOverdrive = selected && this.assets[selected.sheet];
    const color = isPlayer ? '#ff354f' : '#9cff53';
    const running = pose.action === 'run';
    const useAtlas = isPlayer && this.assets['x-man-atlas'];
    const bob = !useOverdrive && pose.grounded ? Math.sin((ghost?.poseTime ?? this.clock) * (running ? 19 : 3)) * (running ? 1.5 : .7) : 0;
    c.save();
    if (!ghost) {
      c.globalAlpha = .4; c.fillStyle = '#030815'; c.beginPath(); c.ellipse(x, y + 4, 42, 8, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
      this.glow(c, x, y - 54, 89, color, actor.action === 'burst' ? .4 : .08);
      if (isPlayer && this.overdriveRemaining > 0) {
        this.glow(c, x, y - 80, 145, '#ff173f', .35 + Math.sin(this.clock * 9) * .1);
        c.strokeStyle = '#ff4869'; c.lineWidth = 3;
        c.beginPath(); c.ellipse(x, y - 75, 78, 112, Math.sin(this.clock * 3) * .12, 0, Math.PI * 2); c.stroke();
      }
    }
    c.translate(x, y + bob);
    const facing = ghost?.dir ?? actor.dir;
    c.scale(facing, 1);
    if (pose.action === 'defeat' && !useOverdrive) { c.translate(10, -15); c.rotate(1.2); c.globalAlpha = .6; }
    if (running && !useAtlas) c.rotate(.09);
    if (pose.action === 'slash' && !useOverdrive) c.rotate(Math.sin(pose.actionTime * 20) * .075);
    if (pose.action === 'hurt' && !useOverdrive) c.rotate(-.1);
    if (ghost && !useAtlas) c.globalAlpha = ghost.life / ghost.max * .3;
    else if (!ghost && actor.invincible > 0 && actor.action !== 'burst') c.globalAlpha = .55 + Math.sin(this.clock * 60) * .25;
    const img = this.assets[isPlayer ? 'x-man' : 'y-man'];
    if (useOverdrive) {
      const blend = !ghost && pose.formPhase === 'revert' ? clamp((pose.formTime - .45) / .15, 0, 1) : 0;
      c.save();
      c.globalAlpha *= 1 - blend;
      drawOverdrive(c, this.assets, selected, ghost);
      c.restore();
      if (blend > 0 && useAtlas) {
        c.save();
        c.globalAlpha *= blend;
        drawXMan(c, this.assets['x-man-atlas'], actor, this.clock);
        c.restore();
      }
    } else if (useAtlas) {
      drawXMan(c, this.assets['x-man-atlas'], actor, this.clock, ghost);
    } else if (img) {
      c.shadowColor = color; c.shadowBlur = actor.action === 'burst' ? 26 : 9;
      c.drawImage(img, -67, -142, 134, 145);
      c.shadowBlur = 0;
    } else this.drawFallbackFighter(c, isPlayer, actor);
    c.restore();
    if (!ghost && actor.hp > 0) {
      c.textAlign = 'center'; c.font = '700 10px Arial'; c.fillStyle = isPlayer ? '#ff9ba7' : '#c3edab'; c.globalAlpha = .92;
      const labelY = useAtlas ? y - 177 : y - 161;
      c.fillText(isPlayer ? 'YOU' : 'CPU', x, labelY);
      c.fillStyle = '#080e1b99'; c.fillRect(x - 21, labelY + 9, 42, 3); c.fillStyle = color; c.fillRect(x - 21, labelY + 9, 42 * actor.hp / 100, 3); c.globalAlpha = 1;
    }
  }

  drawFallbackFighter(c, isPlayer, actor) {
    const color = isPlayer ? '#ff374d' : '#96ff4c', metal = isPlayer ? '#bcc4d6' : '#cfb874';
    const poly = (points, fill, stroke = '#101625') => { c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = stroke; c.lineWidth = 2; c.stroke(); };
    // Separate silhouette pieces make motion legible even if external assets fail.
    if (isPlayer) poly([[-22, -103], [-66, -76], [-54, -54], [-86, -42], [-33, -48], [-17, -77]], '#902131');
    const run = actor.action === 'run' ? Math.sin(this.clock * 18) * 10 : 0;
    c.save(); c.translate(-19, -42); c.rotate(run * .028); poly([[-11, -8], [11, -5], [8, 26], [17, 39], [-15, 39], [-10, 22]], '#273044'); poly([[-7, 6], [7, 10], [4, 28], [-10, 27]], metal); c.restore();
    c.save(); c.translate(19, -42); c.rotate(-run * .028); poly([[-10, -8], [12, -5], [7, 26], [19, 39], [-13, 39], [-9, 21]], '#273044'); poly([[-4, 4], [9, 8], [4, 26], [-9, 28]], metal); c.restore();
    poly([[-27, -101], [0, -113], [28, -99], [18, -52], [0, -42], [-18, -53]], '#1a2230');
    poly([[-24, -104], [-47, -118], [-36, -83], [-25, -78], [-16, -91]], metal);
    poly([[25, -104], [47, -118], [35, -83], [24, -78], [16, -91]], metal);
    poly([[-34, -86], [-44, -57], [-33, -40], [-23, -55], [-23, -83]], '#384258');
    poly([[34, -86], [44, -57], [34, -39], [22, -54], [23, -83]], '#384258');
    if (isPlayer) { poly([[-44, -63], [-64, -34], [-36, -44], [-28, -61]], metal); poly([[35, -67], [64, -27], [45, -35], [27, -61]], metal); }
    poly([[-18, -132], [0, -143], [18, -132], [13, -111], [0, -104], [-13, -112]], '#283247');
    poly([[-18, -130], [-27, -153], [-4, -135], [0, -128]], metal); poly([[18, -130], [27, -153], [4, -135], [0, -128]], metal);
    c.shadowColor = color; c.shadowBlur = 12;
    poly([[-13, -127], [0, -118], [13, -127], [7, -115], [0, -111], [-7, -115]], color, color);
    c.strokeStyle = color; c.lineWidth = 6; c.beginPath();
    if (isPlayer) { c.moveTo(-15, -96); c.lineTo(15, -64); c.moveTo(15, -96); c.lineTo(-15, -64); }
    else { c.moveTo(-17, -98); c.lineTo(0, -82); c.lineTo(17, -98); c.moveTo(0, -82); c.lineTo(0, -62); }
    c.stroke(); c.shadowBlur = 0;
    if (!isPlayer) {
      c.strokeStyle = '#b59b50'; c.lineWidth = 5; c.beginPath(); c.moveTo(-25, -104); c.lineTo(-46, -140); c.lineTo(-43, -163); c.moveTo(-38, -126); c.lineTo(-62, -133); c.moveTo(25, -104); c.lineTo(46, -140); c.lineTo(43, -163); c.moveTo(38, -126); c.lineTo(62, -133); c.stroke();
      for (const [x, y] of [[-43, -166], [-63, -136], [43, -166], [63, -136]]) poly([[x, y], [x - 5, y - 12], [x + 5, y - 8]], color, '#457735');
    }
  }

  drawProjectile(c, a) {
    if(drawHuntAttack(c,this.assets,a))return;
    if(drawOverdriveAttack(c,this.assets['crimson-overdrive-effects'],a))return;
    if(drawTitanProjectile(c,this.assets,a))return;
    if(drawGolemProjectile(c,this.assets['stone-golem-effects'],a))return;
    if(drawEmber(c,a))return;
    if (drawStatusProjectile(c, a)) return;
    if (drawEnemyProjectile(c, a, this.clock) || drawAttackProjectile(c, a, this.clock)) return;
    const player = a.owner === 'player', color = player ? '#ff3655' : '#a3ff57';
    c.save(); c.translate(a.x, a.y);
    this.glow(c, 0, 0, a.radius * 2.8, color, .5);
    c.rotate(a.rotation);
    c.shadowColor = color; c.shadowBlur = 16;
    c.strokeStyle = color; c.lineWidth = player ? 6 : 3;
    c.beginPath();
    if (player) { c.moveTo(-21, -21); c.lineTo(21, 21); c.moveTo(-21, 21); c.lineTo(21, -21); }
    else { c.moveTo(0, -21); c.lineTo(15, 0); c.lineTo(0, 21); c.lineTo(-15, 0); c.closePath(); c.fillStyle = '#8aff3988'; c.fill(); }
    c.stroke(); c.lineWidth = 2; c.strokeStyle = '#f5ffe4'; c.stroke(); c.restore();
  }

  drawLaser(c) {
    const beam = this.laser;
    if (!beam) return;
    const charging = beam.phase === 'charging';
    const charge = clamp(beam.elapsed / .32, 0, 1);
    const t = Math.max(0, beam.elapsed - .32);
    const envelope = charging ? charge : Math.min(1, t * 30, (.5 - t) * 12);
    c.save();
    c.translate(beam.x, beam.y);
    c.scale(beam.dir, 1);
    this.glow(c, 0, 0, 50 + charge * 55, '#ff264c', charging ? .3 + charge * .35 : .6 * envelope);
    if (charging) {
      c.strokeStyle = '#ff8799'; c.lineWidth = 2; c.shadowColor = '#ff244b'; c.shadowBlur = 15;
      c.beginPath(); c.arc(0, 0, 27 - charge * 13, this.clock * 5, this.clock * 5 + Math.PI * 1.7); c.stroke();
      c.lineWidth = 1;
      for (let i = 0; i < 7; i++) {
        const a = i * Math.PI * 2 / 7 + this.clock * 2;
        const r = 21 + (1 - charge) * 45;
        c.beginPath(); c.moveTo(Math.cos(a) * r, Math.sin(a) * r); c.lineTo(Math.cos(a) * (r + 12), Math.sin(a) * (r + 12)); c.stroke();
      }
      c.fillStyle = '#fff0f4'; c.beginPath(); c.arc(0, 0, 3 + charge * 8, 0, Math.PI * 2); c.fill();
      c.restore(); return;
    }
    const length = beam.dir > 0 ? this.world.width - beam.x + 40 : beam.x + 40;
    const half = (26 + Math.sin(this.clock * 80) * 2) * Math.max(.05, envelope);
    c.globalAlpha = Math.max(0, envelope);
    const halo = c.createLinearGradient(0, -half * 2.8, 0, half * 2.8);
    halo.addColorStop(0, '#ff123800'); halo.addColorStop(.3, '#ff123844'); halo.addColorStop(.5, '#ff527bd0'); halo.addColorStop(.7, '#ff123844'); halo.addColorStop(1, '#ff123800');
    c.fillStyle = halo; c.fillRect(0, -half * 2.8, length, half * 5.6);
    c.shadowColor = '#ff1747'; c.shadowBlur = 24;
    c.fillStyle = '#ff244dc9';
    c.beginPath(); c.moveTo(0, -half * .7); c.lineTo(28, -half); c.lineTo(length, -half * .74); c.lineTo(length, half * .74); c.lineTo(28, half); c.lineTo(0, half * .7); c.closePath(); c.fill();
    c.shadowBlur = 12; c.fillStyle = '#ff9aae'; c.fillRect(0, -half * .45, length, half * .9);
    c.shadowColor = '#fff3f7'; c.fillStyle = '#fff4f7'; c.fillRect(0, -half * .17, length, half * .34);
    c.shadowBlur = 0;
    c.strokeStyle = '#ffbcc9'; c.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) {
      const xx = ((i * 197 + t * 1400) % (length + 180)) - 90;
      if (xx < 10 || xx > length) continue;
      c.globalAlpha = .25 * envelope;
      c.beginPath(); c.ellipse(xx, 0, 9, half * 1.6, 0, 0, Math.PI * 2); c.stroke();
    }
    c.globalAlpha = envelope;
    c.strokeStyle = '#fff7fa'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(0, 0, 12, half * 1.35, 0, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#fff5f7'; c.beginPath(); c.arc(0, 0, 10, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  drawEffect(c, fx) {
    if(drawHuntAttack(c,this.assets,fx))return;
    if(drawOverdriveAttack(c,this.assets['crimson-overdrive-effects'],fx))return;
    if(drawTitanEffect(c,this.assets,fx))return;
    if(drawGolemEffect(c,this.assets['stone-golem-effects'],fx))return;
    if (drawDefenseEffect(c, fx, this.clock) || drawClashEffect(c, fx, this.clock)) return;
    if (fx.type === 'ghost') return;
    const progress = 1 - fx.life / fx.max;
    c.save(); c.translate(fx.x, fx.y); c.globalAlpha = Math.min(1, fx.life / fx.max * 2);
    c.strokeStyle = fx.color; c.shadowColor = fx.color; c.shadowBlur = 22;
    if (fx.type === 'slash') {
      c.scale(fx.dir, 1); c.rotate(-.6 + progress * 1.5); c.lineWidth = 11 * (1 - progress) + 2;
      c.beginPath(); c.arc(-22, 0, 95, -1.25, 1.1); c.stroke(); c.lineWidth = 3; c.strokeStyle = '#fff0f1'; c.stroke();
      c.lineWidth = 1; c.strokeStyle = fx.color; c.beginPath(); c.arc(-22, 0, 111, -1.2, .7); c.stroke();
    } else if (fx.type === 'burst') {
      const r = 30 + progress * 540;
      this.glow(c, 0, 0, r, '#ff3a55', .35 * (1 - progress));
      c.lineWidth = 8 * (1 - progress) + 1; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
      c.lineWidth = 15 * (1 - progress) + 2; c.beginPath(); c.moveTo(-r * .65, -r * .65); c.lineTo(r * .65, r * .65); c.moveTo(r * .65, -r * .65); c.lineTo(-r * .65, r * .65); c.stroke();
      c.lineWidth = 3; c.strokeStyle = '#ffe6ef'; c.stroke();
    } else if (fx.type === 'jump' || fx.type === 'land') {
      c.scale(1, .25); c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 20 + progress * 65, 0, Math.PI * 2); c.stroke();
    } else if (fx.type === 'charge-ring') {
      c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, 8 + (1 - progress) * 46, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
  }

  glow(c, x, y, radius, color, opacity) {
    c.save(); c.globalAlpha *= opacity;
    const g = c.createRadialGradient(x, y, 0, x, y, Math.max(1, radius)); g.addColorStop(0, color); g.addColorStop(1, `${color}00`);
    c.fillStyle = g; c.fillRect(x - radius, y - radius, radius * 2, radius * 2); c.restore();
  }

  unlockAudio() {
    if (!this.sound) return;
    try { if (!this.audio) this.audio = new (window.AudioContext || window.webkitAudioContext)(); if (this.audio.state === 'suspended') this.audio.resume(); } catch { /* The game works when browser audio is unavailable. */ }
  }
  tone(start, end, length, type = 'sine', volume = .04) {
    if (!this.sound || !this.audio || this.audio.state !== 'running') return;
    try {
      const osc = this.audio.createOscillator(), gain = this.audio.createGain();
      osc.type = type; osc.frequency.setValueAtTime(start, this.audio.currentTime); osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), this.audio.currentTime + length);
      gain.gain.setValueAtTime(volume, this.audio.currentTime); gain.gain.exponentialRampToValueAtTime(.001, this.audio.currentTime + length);
      osc.connect(gain); gain.connect(this.audio.destination); osc.start(); osc.stop(this.audio.currentTime + length);
    } catch { /* Audio is an optional enhancement. */ }
  }

  destroy() {
    cancelAnimationFrame(this.raf); this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.keydown); window.removeEventListener('keyup', this.keyup); window.removeEventListener('blur', this.blur);
    this.audio?.close();
  }
}
