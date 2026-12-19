// 单条从左到右的 48×12 字符串地图。
// 0-6 平地，7 一格沟，8-13 助跑，14-15 两格高台，16-19 落地，
// 20 沟、21 小岛、22 沟，23-26 落地，27-34 低顶路段（第 5 行砖），
// 35 断口，36-42 敌人平台，43 山壁，44-47 终点地面。
var 地图行 = [
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '............................BBBBBB..............',
  '................................................',
  '................................................',
  '..............##...........................#....',
  '..............##...........................#....',
  '#######.############.#.############.############',
  '#######.############.#.############.############'
];

function createLevel() {
  var tile = CONFIG.tile;
  var tiles = [];
  var r;
  var c;
  for (r = 0; r < 地图行.length; r++) {
    var line = 地图行[r];
    if (line.length !== 48) {
      throw new Error('地图第 ' + r + ' 行长度应为 48，实际 ' + line.length);
    }
    var row = [];
    for (c = 0; c < line.length; c++) {
      var ch = line.charAt(c);
      if (ch === '#') row.push(1);
      else if (ch === 'B') row.push(2);
      else row.push(0);
    }
    tiles.push(row);
  }

  return {
    cols: 48,
    rows: tiles.length,
    tiles: tiles,
    width: 48 * tile,
    height: tiles.length * tile,
    spawn: { x: tile * 2 + 3, y: tile * 10 - 16 },
    enemies: [
      {
        x: tile * 39,
        y: tile * 9,
        w: 16,
        h: 16,
        alive: true,
        dir: 1,
        speed: 36
      }
    ],
    // 旗杆从高处落到地面，跳起来也跨不过去。
    goal: {
      x: tile * 46,
      y: tile * 3,
      w: 14,
      h: tile * 7
    }
  };
}

// 碰到山壁或前方脚下没有地面时折返，避免走进墙或走出悬崖。
function 更新敌人(enemy, level, dt) {
  if (!enemy || !enemy.alive) return;
  var tile = CONFIG.tile;
  var dir = enemy.dir >= 0 ? 1 : -1;
  var frontX = dir > 0 ? enemy.x + enemy.w + 0.5 : enemy.x - 0.5;
  var midY = enemy.y + enemy.h * 0.5;
  var footX = dir > 0 ? enemy.x + enemy.w - 1 : enemy.x + 1;
  var belowX = footX + dir * tile * 0.55;
  var belowY = enemy.y + enemy.h + 1;

  var turned = 点实心(level, frontX, midY) || !点实心(level, belowX, belowY);
  if (turned) dir = -dir;

  enemy.x += dir * enemy.speed * dt;

  var hits = 收集实心(level, enemy.x, enemy.y, enemy.w, enemy.h);
  if (hits.length && dir > 0) {
    var minTx = hits[0].tx;
    var i;
    for (i = 1; i < hits.length; i++) if (hits[i].tx < minTx) minTx = hits[i].tx;
    enemy.x = minTx * tile - enemy.w;
  } else if (hits.length) {
    var maxTx = hits[0].tx;
    var j;
    for (j = 1; j < hits.length; j++) if (hits[j].tx > maxTx) maxTx = hits[j].tx;
    enemy.x = (maxTx + 1) * tile;
  }
  if (hits.length && !turned) dir = -dir;
  enemy.dir = dir;
}
