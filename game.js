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
// 失焦回来后，仍按住的键可能只再发出 repeat，用这个标记把 repeat 当成当前真实按住。
var 等待按键恢复 = false;
var 页面字体 = '"PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';

function 取绘制() {
  // PixelDraw 用 const 声明，不会挂到 window 上，只查词法全局。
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

function 清空输入() {
  按住 = {};
  输入.left = false;
  输入.right = false;
  输入.jumpHeld = false;
  输入.jumpBuffer = 0;
}

function 失焦处理() {
  清空输入();
  等待按键恢复 = false;
}

function 获焦处理() {
  // 回来后不沿用失焦前的按键表；后续真实按键或仍按住产生的 repeat 会立刻写回。
  等待按键恢复 = true;
}

function 更新镜头() {
  var viewW = CONFIG.viewW;
  var viewH = CONFIG.viewH;
  var lookDir = Math.abs(玩家.vx) > 20 ? (玩家.vx > 0 ? 1 : -1) : 玩家.facing;
  var targetX = 玩家.x + 玩家.w / 2 + lookDir * CONFIG.camLookAhead - viewW / 2;
  var diffX = targetX - 镜头.x;
  var deadX = Math.abs(玩家.vx) > 20 ? CONFIG.camDeadzoneMove : CONFIG.camDeadzoneIdle;
  if (diffX > deadX) 镜头.x += diffX - deadX;
  else if (diffX < -deadX) 镜头.x += diffX + deadX;

  var topMargin = CONFIG.camMarginTop;
  var bottomMargin = CONFIG.camMarginBottom;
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
    puff.vy += CONFIG.dustGravity * dt;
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

function 生成踩踏尘土(particles, enemy) {
  var count = 4;
  var i;
  var cx = enemy.x + enemy.w / 2;
  var cy = enemy.y + 2;
  for (i = 0; i < count; i++) {
    var life = 0.18 + Math.random() * 0.12;
    particles.push({
      x: cx + (i - (count - 1) / 2) * 3,
      y: cy,
      vx: (i - (count - 1) / 2) * 18,
      vy: -16 - Math.random() * 20,
      life: life,
      maxLife: life
    });
  }
}

function 固定更新(dt) {
  同步输入();
  if (状态 === 'play') {
    var events = updatePlayer(玩家, 输入, 关卡, dt);
    var i;
    for (i = 0; i < 关卡.enemies.length; i++) 更新敌人(关卡.enemies[i], 关卡, dt);

    var stomped = false;
    for (i = 0; i < 关卡.enemies.length; i++) {
      var enemy = 关卡.enemies[i];
      var hit = 接触敌人(玩家, enemy);
      if (hit === 'stomp') {
        stomped = true;
        调用音效('stomp');
        生成踩踏尘土(尘土, enemy);
      }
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
    // 脚底越过地图底边并留出余量后再失败，掉坑反馈更快。
    if (状态 === 'play' && 玩家.y + 玩家.h > 关卡.height + CONFIG.pitFailMargin) {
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

function 画胜负文字(ctx, status) {
  if (status !== 'dead' && status !== 'win') return;
  var width = ctx.canvas.width;
  var height = ctx.canvas.height;
  ctx.fillStyle = 'rgba(5, 10, 24, 0.55)';
  ctx.fillRect(0, 0, width, height);
  var titleSize = Math.max(20, Math.round(height / 10));
  var hintSize = Math.max(14, Math.round(titleSize * 0.5));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe566';
  ctx.font = titleSize + 'px ' + 页面字体;
  ctx.fillText(status === 'dead' ? '落败' : '到达', width / 2, height / 2 - Math.round(hintSize * 0.8));
  ctx.fillStyle = '#f4f4f4';
  ctx.font = hintSize + 'px ' + 页面字体;
  ctx.fillText('按 R 或 Enter 重开', width / 2, height / 2 + Math.round(titleSize * 0.55));
}

// 绘制失败时的简化后备：背景、色块和胜负字，并标明这是降级画面。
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
  }

  画胜负文字(ctx, frame.status);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ff6b6b';
  ctx.font = '16px ' + 页面字体;
  ctx.fillText('绘制失败', 8, 8);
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
      console.error('正式绘制失败', err);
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
  if (frameDt > CONFIG.maxFrameDt) frameDt = CONFIG.maxFrameDt;
  累计时间 += frameDt;
  var steps = 0;
  var maxSteps = CONFIG.maxCatchUpSteps > 0 ? CONFIG.maxCatchUpSteps : 5;
  while (累计时间 >= CONFIG.fixedDt && steps < maxSteps) {
    固定更新(CONFIG.fixedDt);
    累计时间 -= CONFIG.fixedDt;
    steps += 1;
  }
  // 达到补步上限时丢掉超出的整步，保留不足一步的余数。
  if (累计时间 >= CONFIG.fixedDt) {
    累计时间 = 累计时间 % CONFIG.fixedDt;
  }
  渲染();
  requestAnimationFrame(帧);
}

function 是操作键(code) {
  return code === 'ArrowLeft' || code === 'ArrowRight' ||
    code === 'KeyA' || code === 'KeyD' ||
    code === 'Space' || code === 'KeyK' || code === 'KeyR' ||
    code === 'Enter' || code === 'NumpadEnter';
}

function 按下(event) {
  if (是操作键(event.code)) event.preventDefault();
  尝试解锁音效();
  if (event.repeat) {
    // 切回窗口后若键还按着，浏览器用 repeat 补发时立刻恢复按住状态。
    if (等待按键恢复) {
      按住[event.code] = true;
      同步输入();
    }
    return;
  }
  等待按键恢复 = false;
  按住[event.code] = true;
  if (event.code === 'Space' || event.code === 'KeyK') 输入.jumpBuffer = CONFIG.jumpBuffer;
  if (event.code === 'KeyR' || event.code === 'Enter' || event.code === 'NumpadEnter') 重开();
}

function 松开(event) {
  if (是操作键(event.code)) event.preventDefault();
  按住[event.code] = false;
}

function 调整画布显示() {
  if (!画布) return;
  var viewW = CONFIG.viewW;
  var viewH = CONFIG.viewH;
  var title = document.querySelector('h1');
  var hint = document.querySelector('p');
  var bodyStyle = window.getComputedStyle(document.body);
  var padX = (parseFloat(bodyStyle.paddingLeft) || 0) + (parseFloat(bodyStyle.paddingRight) || 0);
  var padY = (parseFloat(bodyStyle.paddingTop) || 0) + (parseFloat(bodyStyle.paddingBottom) || 0);
  var gap = parseFloat(bodyStyle.rowGap || bodyStyle.gap) || 12;
  var extraW = padX + 8;
  var extraH = padY + gap * 2 + (title ? title.offsetHeight : 0) + (hint ? hint.offsetHeight : 0) + 8;
  var availW = Math.max(viewW, window.innerWidth - extraW);
  var availH = Math.max(viewH, window.innerHeight - extraH);
  var mul = Math.floor(Math.min(availW / viewW, availH / viewH));
  if (mul < 1) mul = 1;
  画布.style.width = (viewW * mul) + 'px';
  画布.style.height = (viewH * mul) + 'px';
}

function 启动() {
  if (typeof document === 'undefined') return;
  画布 = document.getElementById('game');
  if (!画布) return;
  画布.width = CONFIG.viewW * CONFIG.scale;
  画布.height = CONFIG.viewH * CONFIG.scale;
  画面 = 画布.getContext('2d');
  画面.imageSmoothingEnabled = false;
  调整画布显示();
  重开();
  window.addEventListener('keydown', 按下);
  window.addEventListener('keyup', 松开);
  window.addEventListener('blur', 失焦处理);
  window.addEventListener('focus', 获焦处理);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) 失焦处理();
    else 获焦处理();
  });
  window.addEventListener('resize', 调整画布显示);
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
        enemyX: 关卡.enemies[0] ? 关卡.enemies[0].x : 0,
        enemyY: 关卡.enemies[0] ? 关卡.enemies[0].y : 0,
        jumpBuffer: 输入.jumpBuffer,
        jumpHeld: 输入.jumpHeld,
        left: 输入.left,
        right: 输入.right,
        canvasCssW: 画布.clientWidth,
        canvasCssH: 画布.clientHeight,
        particles: 尘土.length
      };
    }
  };
}

启动();
