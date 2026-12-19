// 全局手感数值。世界单位是像素和秒，向上为负。
var CONFIG = {
  tile: 16,
  viewW: 320,
  viewH: 180,
  scale: 3,
  maxRun: 140,
  groundAccel: 800,
  friction: 1200,
  airAccel: 500,
  jumpVel: -320,
  gravHold: 900,
  gravCut: 1600,
  gravFall: 1400,
  maxFall: 400,
  minJumpTime: 0.08,
  coyote: 0.10,
  jumpBuffer: 0.10,
  fixedDt: 1 / 60
};
