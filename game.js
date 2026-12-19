// 固定时间步主循环、输入、镜头、胜负，以及绘制模块缺失时的色块后备。

var 画布 = null;
var 画面 = null;
var 关卡 = null;
var 玩家 = null;
var 尘土 = [];
var 状态 = 'play';
var 镜头 = { x: 0, y: 0 };
var 输入 = { left: false, right: false, jumpHeld: false, jumpBuffer: 0 };
var 按住 = {};
var 音效已解锁 = false;
var 音效解锁中 = false;
var 累计时间 = 0;
var 上次时间 = 0;
var 最大补步 = 5;

function 取绘制() {
  if (typeof window !== 'undefined' && window.PixelDraw && typeof window.PixelDraw.draw === 'function') {
    return window.PixelDraw;
  }
  if (typeof PixelDraw !== 'undefined' && PixelDraw && typeof PixelDraw.draw === 'function') {
    return PixelDraw;
  }
  return null;
}

function 尝试解锁音效() {
  if (音效已解锁 || 音效解锁中) return;
  var api = 取音效();
  if (!api || typeof api.unlock !== 'function') return;
  try {
    var result = api.unlock();
    if (result && typeof result.then === 'function') {
      音效解锁中 = true;
      result.then(function (ok) {
        音效已解锁 = ok === true;
        音效解锁中 = false;
      }, function () {
        音效解锁中 = false;
      });
    } else {
      音效已解锁 = result === true;
    }
  } catch (err) {
    音效已解锁 = false;
    音效解锁中 = false;
  }
}

function 同步输入() {
  输入.left = !!(按住.ArrowLeft || 按住.KeyA);
  输入.right = !!(按住.ArrowRight || 按住.KeyD);
  输入.jumpHeld = !!(按住.Space || 按住.KeyK);
}

function 更新镜头() {
  var viewW = CONFIG.viewW;
  var viewH = CONFIG.viewH;
  var lookDir = Math.abs(玩家.vx) > 20 ? (玩家.vx > 0 ? 1 : -1) : 玩家.facing;
  var targetX = 玩家.x + 玩家.w / 2 + lookDir * 16 - viewW / 2;
  var diffX = targetX - 镜头.x;
  var deadX = Math.abs(玩家.vx) > 20 ? 2 : 28;
  if (diffX > deadX) 镜头.x += diffX - deadX;
  else if (diffX < -deadX) 镜头.x += diffX + deadX;

  var topMargin = 36;
  var bottomMargin = 48;
  if (玩家.y < 镜头.y + topMargin) 镜头.y = 玩家.y - topMargin;
  if (玩家.y + 玩家.h > 镜头.y + viewH - bottomMargin) {
    镜头.y = 玩家.y + 玩家.h - (viewH - bottomMargin);
  }

  var maxX = Math.max(0, 关卡.width - viewW);
  var maxY = Math.max(0, 关卡.height - viewH);
  if (镜头.x < 0) 镜头.x = 0;
  if (镜头.x > maxX) 镜头.x = maxX;
  if (镜头.y < 0) 镜头.y = 0;
  if (镜头.y > maxY) 镜头.y = maxY;
}

function 更新尘土(dt) {
  var i;
  for (i = 尘土.length - 1; i >= 0; i--) {
    var puff = 尘土[i];
    puff.life -= dt;
    if (puff.life <= 0) {
      尘土.splice(i, 1);
      continue;
    }
    puff.vy += 480 * dt;
    puff.x += puff.vx * dt;
    puff.y += puff.vy * dt;
  }
}

function 重开() {
  关卡 = createLevel();
  玩家 = createPlayer(关卡.spawn.x, 关卡.spawn.y);
  尘土 = [];
  状态 = 'play';
  输入.jumpBuffer = 0;
  镜头.x = 0;
  镜头.y = 0;
  更新镜头();
}

function 固定更新(dt) {
  同步输入();
  if (状态 === 'play') {
    var events = updatePlayer(玩家, 输入, 关卡, dt);
    var i;
    for (i = 0; i < 关卡.enemies.length; i++) 更新敌人(关卡.enemies[i], 关卡, dt);

    var stomped = false;
    for (i = 0; i < 关卡.enemies.length; i++) {
      var hit = 接触敌人(玩家, 关卡.enemies[i]);
      if (hit === 'stomp') stomped = true;
      if (hit === 'hurt') {
        状态 = 'dead';
        调用音效('hurt');
        break;
      }
    }
    if (stomped) events.landed = false;

    if (状态 === 'play' && 矩形重叠(玩家, 关卡.goal)) {
      状态 = 'win';
      调用音效('win');
    }
    if (状态 === 'play' && 玩家.y > 关卡.height) {
      状态 = 'dead';
      调用音效('hurt');
    }
    结算玩家事件(events, 玩家, 尘土);
  }
  更新尘土(dt);
}

function 组装画面() {
  return {
    config: CONFIG,
    camera: { x: 镜头.x, y: 镜头.y },
    player: {
      x: 玩家.x,
      y: 玩家.y,
      w: 玩家.w,
      h: 玩家.h,
      vx: 玩家.vx,
      vy: 玩家.vy,
      facing: 玩家.facing,
      anim: 玩家.anim,
      animTime: 玩家.animTime,
      onGround: 玩家.onGround
    },
    tiles: 关卡.tiles,
    enemies: 关卡.enemies,
    goal: 关卡.goal,
    particles: 尘土,
    status: 状态
  };
}

function 世界矩形(ctx, camera, scale, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect((x - camera.x) * scale, (y - camera.y) * scale, w * scale, h * scale);
}

function 调试绘制(ctx, frame) {
  var scale = frame.config.scale;
  var camera = frame.camera;
  var tile = frame.config.tile;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#14161f';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  var tiles = frame.tiles || [];
  var r;
  var c;
  for (r = 0; r < tiles.length; r++) {
    var row = tiles[r];
    for (c = 0; c < row.length; c++) {
      if (row[c] === 1) 世界矩形(ctx, camera, scale, c * tile, r * tile, tile, tile, '#3f6b4e');
      else if (row[c] === 2) 世界矩形(ctx, camera, scale, c * tile, r * tile, tile, tile, '#c45c26');
    }
  }

  if (frame.goal) {
    世界矩形(ctx, camera, scale, frame.goal.x, frame.goal.y, frame.goal.w, frame.goal.h, '#3ecf6e');
  }

  var enemies = frame.enemies || [];
  var i;
  for (i = 0; i < enemies.length; i++) {
    var enemy = enemies[i];
    if (!enemy || enemy.alive === false) continue;
    世界矩形(ctx, camera, scale, enemy.x, enemy.y, enemy.w, enemy.h, '#d2a03c');
  }

  var player = frame.player;
  if (player) {
    世界矩形(ctx, camera, scale, player.x, player.y, player.w, player.h, '#ffe566');
    var markW = 3;
    var markX = player.facing === -1 ? player.x : player.x + player.w - markW;
    世界矩形(ctx, camera, scale, markX, player.y + 4, markW, 3, '#14110e');
  }

  var particles = frame.particles || [];
  for (i = 0; i < particles.length; i++) {
    var puff = particles[i];
    if (!puff || puff.life <= 0) continue;
    世界矩形(ctx, camera, scale, puff.x, puff.y, 2, 2, '#e4d2a4');
  }

  if (frame.status === 'dead' || frame.status === 'win') {
    ctx.fillStyle = 'rgba(5, 10, 24, 0.55)';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe566';
    ctx.font = '48px "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.fillText(frame.status === 'dead' ? '落败' : '到达', ctx.canvas.width / 2, ctx.canvas.height / 2 - 28);
    ctx.fillStyle = '#f4f4f4';
    ctx.font = '24px "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.fillText('按 R 或 Enter 重开', ctx.canvas.width / 2, ctx.canvas.height / 2 + 24);
  }
}

function 渲染() {
  if (!画面) return;
  更新镜头();
  画面.imageSmoothingEnabled = false;
  画面.setTransform(1, 0, 0, 1, 0, 0);
  var frame = 组装画面();
  var drawer = 取绘制();
  var drew = false;
  if (drawer) {
    try {
      drawer.draw(画面, frame);
      drew = true;
    } catch (err) {
      drew = false;
    }
  }
  if (!drew) 调试绘制(画面, frame);
}

function 帧(now) {
  if (!上次时间) 上次时间 = now;
  var frameDt = (now - 上次时间) / 1000;
  上次时间 = now;
  if (frameDt < 0) frameDt = 0;
  if (frameDt > 0.25) frameDt = 0.25;
  累计时间 += frameDt;
  var steps = 0;
  while (累计时间 >= CONFIG.fixedDt && steps < 最大补步) {
    固定更新(CONFIG.fixedDt);
    累计时间 -= CONFIG.fixedDt;
    steps += 1;
  }
  if (累计时间 >= CONFIG.fixedDt) 累计时间 = 0;
  渲染();
  requestAnimationFrame(帧);
}

function 是操作键(code) {
  return code === 'ArrowLeft' || code === 'ArrowRight' || code === 'ArrowUp' || code === 'ArrowDown' ||
    code === 'KeyA' || code === 'KeyD' || code === 'KeyW' || code === 'KeyS' ||
    code === 'Space' || code === 'KeyK' || code === 'KeyR' ||
    code === 'Enter' || code === 'NumpadEnter';
}

function 按下(event) {
  if (是操作键(event.code)) event.preventDefault();
  尝试解锁音效();
  if (event.repeat) return;
  按住[event.code] = true;
  if (event.code === 'Space' || event.code === 'KeyK') 输入.jumpBuffer = CONFIG.jumpBuffer;
  if (event.code === 'KeyR' || event.code === 'Enter' || event.code === 'NumpadEnter') 重开();
}

function 松开(event) {
  if (是操作键(event.code)) event.preventDefault();
  按住[event.code] = false;
}

function 启动() {
  if (typeof document === 'undefined') return;
  画布 = document.getElementById('game');
  if (!画布) return;
  画布.width = CONFIG.viewW * CONFIG.scale;
  画布.height = CONFIG.viewH * CONFIG.scale;
  画面 = 画布.getContext('2d');
  画面.imageSmoothingEnabled = false;
  重开();
  window.addEventListener('keydown', 按下);
  window.addEventListener('keyup', 松开);
  window.addEventListener('blur', function () {
    按住 = {};
    输入.jumpHeld = false;
  });
  画布.addEventListener('pointerdown', function () {
    画布.focus();
    尝试解锁音效();
  });
  画布.focus();
  上次时间 = 0;
  requestAnimationFrame(帧);

  window.__game = {
    状态: function () {
      return {
        status: 状态,
        x: 玩家.x,
        y: 玩家.y,
        vx: 玩家.vx,
        vy: 玩家.vy,
        onGround: 玩家.onGround,
        anim: 玩家.anim,
        facing: 玩家.facing,
        camX: 镜头.x,
        camY: 镜头.y,
        enemyAlive: 关卡.enemies[0] ? 关卡.enemies[0].alive : false,
        enemyX: 关卡.enemies[0] ? 关卡.enemies[0].x : 0
      };
    }
  };
}

启动();
