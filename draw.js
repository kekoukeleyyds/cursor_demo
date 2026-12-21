// 像素画面。对外只有 PixelDraw.draw。屏幕像素 = (世界像素 - 镜头) * 缩放。
const PixelDraw = (function () {
  const COLOR_DARK = '#c47a00';
  const COLOR_MID = '#ffb000';
  const COLOR_HI = '#ffe566';
  const COLOR_INK = '#14110e';

  function rect(ctx, x, y, w, h, color) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    if (rw <= 0 || rh <= 0) return;
    ctx.fillStyle = color;
    ctx.fillRect(rx, ry, rw, rh);
  }

  function draw(ctx, frame) {
    if (!ctx || !frame) return;

    ctx.imageSmoothingEnabled = false;
    ctx.shadowBlur = 0;

    const config = frame.config || {};
    const camera = frame.camera || { x: 0, y: 0 };
    const scale = config.scale > 0 ? config.scale : 1;
    const tile = config.tile > 0 ? config.tile : 16;
    const canvasW = ctx.canvas.width;
    const canvasH = ctx.canvas.height;
    // 视口按世界像素；若给的是画布像素，取较大值，避免边上的格子被裁掉。
    const viewW = Math.max(config.viewW || 0, canvasW / scale);
    const viewH = Math.max(config.viewH || 0, canvasH / scale);
    const camX = Math.round(camera.x || 0);
    const camY = Math.round(camera.y || 0);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    rect(ctx, 0, 0, canvasW, canvasH, '#071833');
    drawClouds(ctx, camX, scale, viewW);

    ctx.setTransform(scale, 0, 0, scale, -camX * scale, -camY * scale);
    drawTiles(ctx, frame.tiles, tile, camX, camY, viewW, viewH);
    drawGoal(ctx, frame.goal);
    drawEnemies(ctx, frame.enemies);
    drawParticles(ctx, frame.particles);
    drawHero(ctx, frame.player);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawStatus(ctx, frame.status, canvasW, canvasH);
  }

  // 方块云只跟镜头横轴的 0.3 倍走，比地面慢。形状按序号固定，不会每帧乱闪。
  function drawClouds(ctx, camX, scale, viewW) {
    const parallax = Math.round(camX * 0.3);
    ctx.setTransform(scale, 0, 0, scale, -parallax * scale, 0);

    const gap = 200;
    const start = Math.floor((parallax - 80) / gap) * gap;
    const end = parallax + viewW + 80;
    const shapes = [
      [[0, 10, 18, 8], [8, 2, 16, 8], [18, 12, 14, 6]],
      [[0, 6, 12, 8], [8, 0, 20, 10], [22, 8, 10, 6]],
      [[2, 0, 12, 6], [0, 6, 24, 8], [10, 14, 12, 4]]
    ];

    for (let x = start; x < end; x += gap) {
      const index = Math.floor(x / gap);
      const shape = shapes[((index % shapes.length) + shapes.length) % shapes.length];
      const yBase = 14 + ((((index % 4) + 4) % 4) * 16);
      for (let i = 0; i < shape.length; i++) {
        const block = shape[i];
        const bx = x + block[0];
        const by = yBase + block[1];
        rect(ctx, bx, by, block[2], block[3], '#8eabc8');
        rect(ctx, bx, by, block[2], 2, '#d5e3f4');
        rect(ctx, bx, by + block[3] - 2, block[2], 2, '#6d8caf');
      }
    }
  }

  function drawTiles(ctx, tiles, tile, camX, camY, viewW, viewH) {
    if (!tiles || !tiles.length) return;
    const minCol = Math.max(0, Math.floor(camX / tile) - 2);
    const maxCol = Math.ceil((camX + viewW) / tile) + 2;
    const minRow = Math.max(0, Math.floor(camY / tile) - 2);
    const maxRow = Math.ceil((camY + viewH) / tile) + 2;

    for (let row = minRow; row < maxRow && row < tiles.length; row++) {
      const line = tiles[row];
      if (!line) continue;
      const last = Math.min(maxCol, line.length);
      for (let col = minCol; col < last; col++) {
        const cell = line[col];
        if (cell !== 1 && cell !== 2) continue;
        const x = col * tile;
        const y = row * tile;
        if (cell === 1) drawSolid(ctx, tiles, row, col, x, y, tile);
        else drawBrick(ctx, x, y, tile, row);
      }
    }
  }

  function covered(tiles, row, col) {
    if (row < 0 || !tiles[row]) return false;
    const cell = tiles[row][col];
    return cell === 1 || cell === 2;
  }

  function drawSolid(ctx, tiles, row, col, x, y, size) {
    rect(ctx, x, y, size, size, '#6b4226');
    rect(ctx, x, y + size - 2, size, 2, '#4e2e18');
    if (!covered(tiles, row, col + 1)) {
      rect(ctx, x + size - 2, y, 2, size, '#4e2e18');
    }
    // 露在外面的顶面才铺一条绿。
    if (!covered(tiles, row - 1, col)) {
      const grass = Math.max(3, Math.round(size * 0.22));
      rect(ctx, x, y, size, grass, '#2f8a34');
      rect(ctx, x, y, size, 2, '#8ed65a');
    }
  }

  function drawBrick(ctx, x, y, size, row) {
    const mortar = '#7a3018';
    rect(ctx, x, y, size, size, '#e06a3a');
    const mid = Math.floor(size / 2);
    rect(ctx, x, y, size, 1, mortar);
    rect(ctx, x, y + mid, size, 1, mortar);
    rect(ctx, x, y + size - 1, size, 1, mortar);
    const seam = row % 2 === 0 ? mid : 0;
    rect(ctx, x + seam, y, 1, mid, mortar);
    rect(ctx, x + ((seam + mid) % size), y + mid, 1, size - mid, mortar);
  }

  function drawGoal(ctx, goal) {
    if (!goal) return;
    const x = goal.x;
    const y = goal.y;
    const h = Math.max(4, goal.h || 0);
    rect(ctx, x, y, 4, h, '#f3efe2');
    rect(ctx, x, y, 1, h, '#c9c2ae');
    rect(ctx, x - 1, y - 3, 6, 4, COLOR_HI);
    rect(ctx, x + 4, y + 2, 12, 8, '#3ecf6e');
    rect(ctx, x + 4, y + 2, 12, 2, '#e8ffe8');
    rect(ctx, x + 4, y + 8, 12, 2, '#1c8a46');
  }

  function drawEnemies(ctx, enemies) {
    if (!enemies) return;
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (!enemy || enemy.alive === false) continue;
      const x = enemy.x;
      const y = enemy.y;
      const w = Math.max(4, enemy.w || 0);
      const h = Math.max(4, enemy.h || 0);
      rect(ctx, x, y, w, h, '#241816');
      rect(ctx, x, y, w, 2, '#3a2824');
      rect(ctx, x, y + h - 2, w, 2, '#120c0c');
      const eye = Math.max(2, Math.floor(w / 6));
      const eyeY = y + Math.max(2, Math.floor(h * 0.28));
      const left = x + Math.floor(w * 0.22);
      const right = x + Math.floor(w * 0.62);
      rect(ctx, left, eyeY, eye, eye, '#f4f4f4');
      rect(ctx, right, eyeY, eye, eye, '#f4f4f4');
      rect(ctx, left + eye - 1, eyeY + eye - 1, 1, 1, COLOR_INK);
      rect(ctx, right + eye - 1, eyeY + eye - 1, 1, 1, COLOR_INK);
    }
  }

  function drawParticles(ctx, particles) {
    if (!particles) return;
    for (let i = 0; i < particles.length; i++) {
      const dust = particles[i];
      if (!dust || !dust.maxLife) continue;
      let alpha = dust.life / dust.maxLife;
      if (alpha <= 0) continue;
      if (alpha > 1) alpha = 1;
      ctx.globalAlpha = alpha;
      rect(ctx, dust.x, dust.y, 2, 2, '#e4d2a4');
    }
    ctx.globalAlpha = 1;
  }

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function drawHero(ctx, player) {
    if (!player || !isFinite(player.x) || !isFinite(player.y)) return;
    const pose = buildPose(player);

    ctx.save();
    placeHero(ctx, pose);
    drawOrbs(ctx, pose, false);
    drawUniform(ctx, pose, false);
    ctx.restore();

    // 同形再铺一层亮黄。只用加色和透明度，不用阴影模糊。
    ctx.save();
    placeHero(ctx, pose);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35;
    drawOrbs(ctx, pose, true);
    drawUniform(ctx, pose, true);
    ctx.restore();

    ctx.save();
    placeHero(ctx, pose);
    drawStaff(ctx, pose);
    drawEyes(ctx, pose);
    ctx.restore();
  }

  function buildPose(player) {
    const anim = player.anim || 'idle';
    const time = player.animTime || 0;
    const speed = Math.abs(player.vx || 0);
    const rate = 8 + Math.min(speed, 480) * 0.035;
    return {
      anim: anim,
      time: time,
      drop: anim === 'land' ? 3 : 0,
      bob: anim === 'idle' && mod(Math.floor(time * 2), 2) === 1 ? -1 : 0,
      tick: Math.floor(time * rate),
      facing: player.facing === -1 ? -1 : 1,
      anchorX: Math.round(player.x + (player.w || 0) / 2),
      anchorY: Math.round(player.y + (player.h || 0))
    };
  }

  // 脚底对齐碰撞箱底边，水平以碰撞箱中心为轴。面向左时整个人（含棒和光球）镜像。
  function placeHero(ctx, pose) {
    ctx.translate(pose.anchorX, pose.anchorY + pose.bob);
    ctx.scale(pose.facing, 1);
  }

  function uniformBox(ctx, x, y, w, h, glow) {
    if (glow) {
      rect(ctx, x, y, w, h, COLOR_HI);
      return;
    }
    rect(ctx, x, y, w, h, COLOR_MID);
    rect(ctx, x, y, w, 1, COLOR_HI);
    rect(ctx, x, y, 1, h, COLOR_HI);
    if (w > 1) rect(ctx, x + w - 1, y, 1, h, COLOR_DARK);
    if (h > 1) rect(ctx, x, y + h - 1, w, 1, COLOR_DARK);
  }

  function legParts(pose) {
    const anim = pose.anim;
    if (anim === 'rise') return [[-3, -5, 3, 4], [1, -5, 3, 4]];
    if (anim === 'fall') return [[-5, -6, 3, 6], [2, -6, 3, 6]];
    if (anim === 'land') return [[-4, -3, 4, 3], [1, -3, 4, 3]];
    if (anim === 'run') {
      const frame = mod(pose.tick, 4);
      if (frame === 0) return [[-5, -5, 3, 5], [2, -8, 3, 8]];
      if (frame === 1) return [[-3, -6, 3, 6], [1, -4, 3, 4]];
      if (frame === 2) return [[-4, -8, 3, 8], [2, -5, 3, 5]];
      return [[-2, -4, 3, 4], [1, -7, 3, 7]];
    }
    return [[-4, -7, 3, 7], [1, -7, 3, 7]];
  }

  function drawUniform(ctx, pose, glow) {
    const drop = pose.drop;
    const land = pose.anim === 'land';
    const under = [[-6, -12 + drop, 3, land ? 5 : 6]].concat(legParts(pose));
    const body = [
      [-5, -11 + drop, 10, land ? 6 : 8],
      [-4, -18 + drop, 8, land ? 6 : 8],
      [4, -13 + drop, 2, land ? 6 : 8]
    ];
    const hair = [
      [-5, -24 + drop, 2, 8],
      [-2, -24 + drop, 3, 8],
      [1, -24 + drop, 2, 7],
      [3, -23 + drop, 2, 6]
    ];
    const groups = [under, body, hair];
    for (let g = 0; g < groups.length; g++) {
      const parts = groups[g];
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        uniformBox(ctx, part[0], part[1], part[2], part[3], glow);
      }
    }
    if (!glow) rect(ctx, -4, -7 + drop, 8, 2, COLOR_DARK);
  }

  // 偏移是面向右时的光球中心，收在碰撞箱附近。面向左由镜像把 x 反过来。
  function drawOrbs(ctx, pose, glow) {
    const spots = [
      { x: -7, y: -8, phase: 0 },
      { x: -5, y: -18, phase: 1.7 }
    ];
    for (let i = 0; i < spots.length; i++) {
      const spot = spots[i];
      const y = spot.y + pose.drop + Math.sin(pose.time * 3 + spot.phase) * 2;
      drawOrb(ctx, spot.x - 3, y - 3, glow);
    }
  }

  function drawOrb(ctx, x, y, glow) {
    const ox = Math.round(x);
    const oy = Math.round(y);
    if (glow) {
      rect(ctx, ox, oy, 6, 1, COLOR_HI);
      rect(ctx, ox, oy + 5, 6, 1, COLOR_HI);
      rect(ctx, ox, oy, 1, 6, COLOR_HI);
      rect(ctx, ox + 5, oy, 1, 6, COLOR_HI);
      return;
    }
    rect(ctx, ox, oy, 6, 6, COLOR_MID);
    rect(ctx, ox, oy, 6, 1, COLOR_HI);
    rect(ctx, ox, oy, 1, 6, COLOR_HI);
    rect(ctx, ox + 1, oy + 1, 4, 4, COLOR_INK);
  }

  function drawStaff(ctx, pose) {
    const origin = staffOrigin(pose);
    rect(ctx, origin[0], origin[1], 3, 12, '#161616');
    rect(ctx, origin[0] + 1, origin[1], 1, 12, '#2a2a2a');
  }

  function staffOrigin(pose) {
    const drop = pose.drop;
    if (pose.anim === 'rise' || pose.anim === 'fall') return [5, -17 + drop];
    if (pose.anim === 'land') return [5, -11 + drop];
    if (pose.anim === 'run') {
      return mod(pose.tick, 2) === 0 ? [3, -20 + drop] : [5, -13 + drop];
    }
    return [4, -18 + drop];
  }

  function drawEyes(ctx, pose) {
    const y = -16 + pose.drop;
    rect(ctx, -3, y, 2, 2, COLOR_INK);
    rect(ctx, 1, y, 2, 2, COLOR_INK);
  }

  function drawStatus(ctx, status, width, height) {
    if (status !== 'dead' && status !== 'win') return;
    ctx.fillStyle = 'rgba(5, 10, 24, 0.55)';
    ctx.fillRect(0, 0, width, height);

    const titleSize = Math.max(20, Math.round(height / 10));
    const hintSize = Math.max(14, Math.round(titleSize * 0.5));
    const centerX = Math.round(width / 2);
    const centerY = Math.round(height / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLOR_HI;
    ctx.font = titleSize + 'px "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(status === 'dead' ? '落败' : '到达', centerX, centerY - Math.round(hintSize * 0.8));
    ctx.fillStyle = '#f4f4f4';
    ctx.font = hintSize + 'px "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('按 R 或 Enter 重开', centerX, centerY + Math.round(titleSize * 0.55));
  }

  return { draw: draw };
})();
