// 玩家运动：可变跳、土狼时间、跳跃缓冲，以及先横向后纵向的轴对齐碰撞。
// 碰撞箱约 12×16，坐标是左上角，脚底贴齐格子。

var 碰撞边距 = 0.02;
var 踩踏速度 = -150;

function createPlayer(x, y) {
  return {
    x: x,
    y: y,
    w: 12,
    h: 16,
    vx: 0,
    vy: 0,
    facing: 1,
    anim: 'idle',
    animTime: 0,
    onGround: true,
    coyote: CONFIG.coyote,
    varJump: false,
    jumpTime: 0,
    landTime: 0,
    prevY: y,
    prevBottom: y + 16
  };
}

function 取音效() {
  if (typeof window !== 'undefined' && window.PixelAudio) return window.PixelAudio;
  if (typeof PixelAudio !== 'undefined' && PixelAudio) return PixelAudio;
  return null;
}

function 调用音效(name) {
  var api = 取音效();
  if (!api || typeof api[name] !== 'function') return;
  try {
    api[name]();
  } catch (err) {
    // 音效失败时玩法继续。
  }
}

function 格子实心(level, tx, ty) {
  if (!level) return false;
  if (tx < 0 || tx >= level.cols) return true;
  if (ty < 0 || ty >= level.rows) return false;
  var cell = level.tiles[ty][tx];
  return cell === 1 || cell === 2;
}

function 点实心(level, x, y) {
  var tile = CONFIG.tile;
  return 格子实心(level, Math.floor(x / tile), Math.floor(y / tile));
}

function 收集实心(level, x, y, w, h) {
  var tile = CONFIG.tile;
  var hits = [];
  if (w <= 0 || h <= 0) return hits;
  var x0 = Math.floor((x + 碰撞边距) / tile);
  var y0 = Math.floor((y + 碰撞边距) / tile);
  var x1 = Math.floor((x + w - 碰撞边距) / tile);
  var y1 = Math.floor((y + h - 碰撞边距) / tile);
  var ty;
  var tx;
  for (ty = y0; ty <= y1; ty++) {
    for (tx = x0; tx <= x1; tx++) {
      if (格子实心(level, tx, ty)) hits.push({ tx: tx, ty: ty });
    }
  }
  return hits;
}

function 脚底着地(level, player) {
  if (player.vy < 0) return false;
  return 收集实心(level, player.x, player.y + player.h, player.w, 1).length > 0;
}

function 重叠最少的横推(player, hits) {
  var tile = CONFIG.tile;
  var best = null;
  var i;
  for (i = 0; i < hits.length; i++) {
    var leftEdge = hits[i].tx * tile;
    var rightEdge = leftEdge + tile;
    var pushLeft = player.x + player.w - leftEdge;
    var pushRight = rightEdge - player.x;
    var candidate = pushLeft < pushRight
      ? { pen: pushLeft, x: leftEdge - player.w }
      : { pen: pushRight, x: rightEdge };
    if (!best || candidate.pen < best.pen) best = candidate;
  }
  if (best) player.x = best.x;
}

function 移动横向(player, level, dt) {
  player.x += player.vx * dt;
  var hits = 收集实心(level, player.x, player.y, player.w, player.h);
  if (!hits.length) return;
  var tile = CONFIG.tile;
  if (player.vx > 0) {
    var minTx = hits[0].tx;
    var i;
    for (i = 1; i < hits.length; i++) if (hits[i].tx < minTx) minTx = hits[i].tx;
    player.x = minTx * tile - player.w;
    player.vx = 0;
  } else if (player.vx < 0) {
    var maxTx = hits[0].tx;
    var j;
    for (j = 1; j < hits.length; j++) if (hits[j].tx > maxTx) maxTx = hits[j].tx;
    player.x = (maxTx + 1) * tile;
    player.vx = 0;
  } else {
    重叠最少的横推(player, hits);
  }
}

function 移动纵向(player, level, dt) {
  var result = { ground: false, ceiling: false };
  player.y += player.vy * dt;
  var hits = 收集实心(level, player.x, player.y, player.w, player.h);
  if (!hits.length) return result;
  var tile = CONFIG.tile;
  if (player.vy > 0) {
    var minTy = hits[0].ty;
    var i;
    for (i = 1; i < hits.length; i++) if (hits[i].ty < minTy) minTy = hits[i].ty;
    player.y = minTy * tile - player.h;
    player.vy = 0;
    result.ground = true;
  } else if (player.vy < 0) {
    var maxTy = hits[0].ty;
    var j;
    for (j = 1; j < hits.length; j++) if (hits[j].ty > maxTy) maxTy = hits[j].ty;
    player.y = (maxTy + 1) * tile;
    player.vy = 0;
    result.ceiling = true;
  }
  return result;
}

function 起跳(player, input, events) {
  player.vy = CONFIG.jumpVel;
  player.onGround = false;
  player.coyote = 0;
  player.varJump = true;
  player.jumpTime = 0;
  player.landTime = 0;
  input.jumpBuffer = 0;
  events.jumped = true;
}

function 切换动画(player, name) {
  if (player.anim === name) return;
  player.anim = name;
  player.animTime = 0;
}

function 更新动画(player, dt) {
  var next = 'idle';
  if (!player.onGround) next = player.vy < 0 ? 'rise' : 'fall';
  else if (player.landTime > 0) next = 'land';
  else if (Math.abs(player.vx) > 18) next = 'run';
  切换动画(player, next);
  player.animTime += dt;
  if (player.landTime > 0) player.landTime = Math.max(0, player.landTime - dt);
}

function updatePlayer(player, input, level, dt) {
  var events = { jumped: false, landed: false, bumped: false };
  var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  if (dir !== 0) {
    player.facing = dir > 0 ? 1 : -1;
    var accel = player.onGround ? CONFIG.groundAccel : CONFIG.airAccel;
    player.vx += dir * accel * dt;
    if (player.vx > CONFIG.maxRun) player.vx = CONFIG.maxRun;
    if (player.vx < -CONFIG.maxRun) player.vx = -CONFIG.maxRun;
  } else {
    var brake = (player.onGround ? CONFIG.friction : CONFIG.friction * 0.5) * dt;
    if (Math.abs(player.vx) <= brake) player.vx = 0;
    else player.vx -= Math.sign(player.vx) * brake;
  }

  player.prevY = player.y;
  player.prevBottom = player.y + player.h;
  移动横向(player, level, dt);

  // 走出悬崖的同一物理步就离地，这一步仍可用土狼时间起跳。
  if (player.vy >= 0 && !脚底着地(level, player)) player.onGround = false;

  if (input.jumpBuffer > 0 && (player.onGround || player.coyote > 0)) {
    起跳(player, input, events);
  }

  if (!player.onGround) {
    var gravity = CONFIG.gravFall;
    if (player.vy <= 0) {
      var cutShort = player.varJump && !input.jumpHeld && player.jumpTime >= CONFIG.minJumpTime;
      gravity = cutShort ? CONFIG.gravCut : CONFIG.gravHold;
    }
    player.vy += gravity * dt;
    if (player.vy > CONFIG.maxFall) player.vy = CONFIG.maxFall;
    if (player.varJump) player.jumpTime += dt;
  } else {
    player.vy = 0;
  }

  var vertical = 移动纵向(player, level, dt);
  if (vertical.ceiling) events.bumped = true;

  var grounded = vertical.ground || (player.vy >= 0 && 脚底着地(level, player));
  if (grounded && !player.onGround && !events.jumped) events.landed = true;

  // 落地前按下的跳，在落地这一步生效。
  if (grounded && input.jumpBuffer > 0 && !events.jumped) {
    if (!player.onGround) events.landed = true;
    起跳(player, input, events);
    grounded = false;
  }

  if (events.landed) player.landTime = 0.05;
  if (grounded) {
    player.coyote = CONFIG.coyote;
    player.varJump = false;
    player.jumpTime = 0;
  } else {
    player.coyote = Math.max(0, player.coyote - dt);
  }
  player.onGround = grounded;

  if (input.jumpBuffer > 0) input.jumpBuffer = Math.max(0, input.jumpBuffer - dt);
  更新动画(player, dt);
  return events;
}

function 矩形重叠(a, b) {
  if (!a || !b) return false;
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// 从上方踩中返回 stomp，侧面相撞返回 hurt，没碰到返回 null。
function 接触敌人(player, enemy) {
  if (!enemy || enemy.alive === false) return null;
  if (!矩形重叠(player, enemy)) return null;
  var fromAbove = player.vy > 0 && player.prevBottom <= enemy.y + 4;
  if (fromAbove) {
    enemy.alive = false;
    player.vy = 踩踏速度;
    player.onGround = false;
    player.varJump = false;
    player.jumpTime = 0;
    player.landTime = 0;
    player.coyote = 0;
    切换动画(player, 'rise');
    return 'stomp';
  }
  return 'hurt';
}

function 生成落地尘土(particles, player) {
  var count = 5;
  var i;
  for (i = 0; i < count; i++) {
    var life = 0.22 + Math.random() * 0.14;
    particles.push({
      x: player.x + (player.w * i) / (count - 1),
      y: player.y + player.h - 1,
      vx: (i - (count - 1) / 2) * 16,
      vy: -18 - Math.random() * 22,
      life: life,
      maxLife: life
    });
  }
}

function 结算玩家事件(events, player, particles) {
  if (!events) return;
  if (events.jumped) 调用音效('jump');
  if (events.bumped) 调用音效('bump');
  if (events.landed) {
    调用音效('land');
    生成落地尘土(particles, player);
  }
}
