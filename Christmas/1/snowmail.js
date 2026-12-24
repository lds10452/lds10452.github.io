/* =========================================================
 * snowmail.js — 圣诞极光雪夜 · 粒子圣诞树
 * 单文件 Canvas 2D 实现，不依赖任何外部库
 * 画面元素：极光 / 星空 / 弯月 / 雪山 / 雪村 / 雪人 / 粒子圣诞树
 *          彩灯螺旋带 / 挂饰 / 顶部星星 / 落雪 / 流星 / 代码打字 / Merry Christmas
 * ========================================================= */
(function () {
  'use strict';

  /* =========================================================
   * 一、基础工具
   * ========================================================= */
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeOutBack = (t) => {
    t = clamp(t, 0, 1);
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  // 固定种子随机数：让山、房子、树的位置每次打开都一样
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const IS_MOBILE = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    Math.min(window.innerWidth, window.innerHeight) < 560;

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const staticCv = document.createElement('canvas');       // 静态背景（天空/山/村庄）离屏缓存
  const auroraCv = document.createElement('canvas');       // 低分辨率极光层，放大后自然模糊
  auroraCv.width = 320;
  auroraCv.height = 180;
  const actx = auroraCv.getContext('2d');

  let W = 0, H = 0, DPR = 1, L = null;
  let time = 0;                    // 全局时间（秒）
  let lastT = 0, prevTime = 0;
  let nextMeteor = 1.6;            // 下一颗随机流星的时间
  let sparkleTimer = 1.2;          // 树底星火小喷泉的计时器
  let figSparkTimer = 0;           // 两个小人现身时的闪烁星火计时器
  let lastTapT = 0, lastTapX = 0, lastTapY = 0;   // 双击/双点重播检测
  let merryBurstAt = -1;           // Merry Christmas 写完瞬间的爆闪时刻

  /* =========================================================
   * 二、时间轴常量与状态
   *    0 ~ 4.25s    开场预览：完整圣诞树 + Merry Christmas + 代码前 6 行
   *    4.25 ~ 4.65s 转场消散：树/文字/代码淡出，流星划过
   *    4.65s ~      重建：代码逐行打出 → 光柱上升 → 粒子树从上往下生长
   *                 → 挂饰/灯带逐个点亮 → 顶部星星弹出 → Merry Christmas 手写 → 永驻
   * ========================================================= */
  const PREVIEW_END = 4.25;
  const RESET_END = 4.65;

  const STATE = {
    preview: true,
    dissolve: 0,
    buildT: -1,
    codeAlpha: 1,
    treeProg: 1,
    treeAlpha: 1,
    starPop: 1,
    merryReveal: 1,
    merryAlpha: 1,
    subAlpha: 1,
    streamAmt: 0,
    orbU: -1,
    apexFlash: 0,
    figAlpha: 1,
    beamU: -1,        // 结尾光束进度（<0 未开始，0~1 下落中，>1 已落地）
    beamAge: -1       // 光束落地后经过的时间（秒）
  };

  /* =========================================================
   * 三、布局与尺寸自适应
   * ========================================================= */
  function computeLayout() {
    const portrait = H > W * 1.12;
    const l = { W: W, H: H, portrait: portrait };

    if (!portrait) {
      // 横屏：Merry Christmas 放到顶部居中；圣诞树下移一点，给顶部标题让出空间
      l.tree = { cx: W * 0.5, apexY: H * 0.25, baseY: H * 0.925 };
      l.merry = { cx: W * 0.5, cy: H * 0.10, fs: clamp(H * 0.076, 26, 76), maxW: W * 0.62 };
      l.houseScale = 1;
      // 结尾牵手看树的“两个小人”位置（视频里在树底右前方）
      l.figures = { x: W * 0.728, y: H * 0.984, s: H * 0.074 };
      l.moon = { x: W * 0.818, y: H * 0.155, r: H * 0.027 };
    } else {
      // 竖屏（手机）：与电脑端保持同一套构图——Merry Christmas 在顶部居中；
      // 圣诞树整体放大（底部宽度约 1.5 倍，高度尽量撑满屏幕），顶部仍给标题留出空间
      l.tree = { cx: W * 0.5, apexY: H * 0.235, baseY: H * 0.975 };
      l.merry = { cx: W * 0.5, cy: H * 0.11, fs: clamp(W * 0.095, 24, 60), maxW: W * 0.86 };
      l.houseScale = 1.55;
      l.figures = { x: W * 0.86, y: H * 0.955, s: W * 0.135 };
      l.moon = { x: W * 0.84, y: H * 0.046, r: W * 0.042 };
    }

    // 圣诞树尺寸
    const th = l.tree.baseY - l.tree.apexY;
    l.tree.h = th;
    l.tree.rx = Math.min(portrait ? W * 0.405 : W * 0.215, th * (portrait ? 0.47 : 0.44));

    // Merry Christmas 字号 & 副标题
    l.merry.subFs = clamp(portrait ? W * 0.031 : H * 0.0205, 10, 22);
    l.merry.subCy = l.merry.cy + l.merry.fs * 0.62 + l.merry.subFs * 0.6;

    // ---- 左侧代码面板：拆成左右两列，分布在圣诞树上半部分的左右两侧（电脑/手机统一） ----
    const maxEm = CODE_LINES.reduce(function (m, line) { return Math.max(m, codeLineEm(line)); }, 0);
    const codeFs = portrait ? clamp(W * 0.019, 7.5, 12) : clamp(Math.min(H * 0.019, W * 0.023), 10, 18);
    const colW = maxEm * codeFs;
    const cTitleFs = codeFs * 1.22;
    const cTotalH = cTitleFs * 1.55 + codeFs * 1.35 + 7 * codeFs * 1.86;
    const bandMid = l.tree.apexY + th * 0.31;          // 树上半身（约 31% 高度处）作为两列代码的垂直中心
    let codeY = bandMid - cTotalH / 2;
    const titleBottom = l.merry.subCy + l.merry.subFs * 2.15;
    if (codeY < titleBottom) codeY = titleBottom;
    const rxBand = l.tree.rx * Math.pow(0.31, 1.02) * tierShape(0.31);
    const gapC = codeFs * 1.5;
    let xL = l.tree.cx - rxBand - gapC - colW;
    let xR = l.tree.cx + rxBand + gapC;
    const minX = W * 0.025, maxR = W * 0.975;
    if (xL < minX) xL = minX;
    if (xR + colW > maxR) xR = maxR - colW;
    if (xR < xL + colW + W * 0.03) xR = Math.min(maxR - colW, xL + colW + W * 0.03);
    l.code = { fs: codeFs, xL: xL, xR: xR, y: codeY, colW: colW, split: 8 };

    // 雪村房子：[x比例, 底部y比例, 宽度比例, 样式]
    const defs = [
      [0.052, 0.862, 0.048, 0], [0.122, 0.836, 0.074, 2], [0.196, 0.878, 0.062, 1], [0.252, 0.842, 0.042, 0], [0.292, 0.864, 0.036, 1],
      [0.734, 0.872, 0.044, 0], [0.778, 0.842, 0.054, 1], [0.846, 0.850, 0.082, 2], [0.912, 0.876, 0.058, 1], [0.952, 0.844, 0.044, 0]
    ];
    l.houses = defs.map(function (d) {
      return { x: d[0] * W, y: d[1] * H, w: d[2] * W * l.houseScale, v: d[3] };
    });
    L = l;
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    computeLayout();
    buildStaticBg();
    buildMerry();
    initSnow();
    initStars();
  }

  /* =========================================================
   * 四、静态背景：夜空 / 月亮 / 远山 / 雪地 / 雪村 / 松林 / 雪人
   * ========================================================= */
  function buildStaticBg() {
    staticCv.width = canvas.width;
    staticCv.height = canvas.height;
    const c = staticCv.getContext('2d');
    c.setTransform(DPR, 0, 0, DPR, 0, 0);

    // ---- 1) 夜空渐变（更饱和的深蓝 → 青蓝 → 紫蓝） ----
    let g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#030820');
    g.addColorStop(0.24, '#061338');
    g.addColorStop(0.46, '#0a1f58');
    g.addColorStop(0.64, '#0f2769');
    g.addColorStop(0.78, '#0a1a46');
    g.addColorStop(1, '#050b24');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    // 地平线附近蓝青色光晕
    g = c.createRadialGradient(W * 0.5, H * 0.58, 0, W * 0.5, H * 0.58, W * 0.58);
    g.addColorStop(0, 'rgba(54, 116, 214, 0.42)');
    g.addColorStop(0.45, 'rgba(36, 74, 168, 0.2)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    g = c.createRadialGradient(W * 0.68, H * 0.16, 0, W * 0.68, H * 0.16, W * 0.52);
    g.addColorStop(0, 'rgba(98, 72, 210, 0.2)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    // ---- 1.5) 斜跨夜空的淡淡银河星尘 ----
    c.save();
    c.translate(W * 0.5, H * 0.32);
    c.rotate(-0.42);
    g = c.createLinearGradient(0, -H * 0.12, 0, H * 0.12);
    g.addColorStop(0, 'rgba(90, 130, 230, 0)');
    g.addColorStop(0.5, 'rgba(120, 160, 245, 0.10)');
    g.addColorStop(1, 'rgba(90, 130, 230, 0)');
    c.fillStyle = g;
    c.fillRect(-W * 0.75, -H * 0.12, W * 1.5, H * 0.24);
    const mw = mulberry32(3301);
    for (let i = 0; i < 190; i++) {
      const mx = (mw() - 0.5) * W * 1.5;
      const my = (mw() + mw() + mw() - 1.5) * H * 0.045;
      c.fillStyle = 'rgba(206,224,255,' + (0.12 + mw() * 0.36).toFixed(3) + ')';
      c.beginPath(); c.arc(mx, my, 0.4 + mw() * 0.75, 0, TAU); c.fill();
    }
    c.restore();

    // ---- 2) 弯月 ----
    drawMoon(c);

    // ---- 3) 三层远山 ----
    drawRidge(c, [
      [0, 0.60], [0.06, 0.54], [0.12, 0.48], [0.16, 0.52], [0.22, 0.44], [0.27, 0.50], [0.32, 0.46],
      [0.37, 0.35], [0.43, 0.40], [0.48, 0.38], [0.54, 0.43], [0.60, 0.35], [0.66, 0.41], [0.72, 0.37],
      [0.78, 0.43], [0.84, 0.40], [0.90, 0.44], [0.95, 0.40], [1, 0.44]
    ], '#1a2c64', '#0f1e4a', 0.9);
    drawRidge(c, [
      [0, 0.68], [0.05, 0.62], [0.11, 0.56], [0.17, 0.62], [0.23, 0.55], [0.30, 0.63], [0.36, 0.60],
      [0.42, 0.52], [0.48, 0.60], [0.55, 0.66], [0.62, 0.58], [0.68, 0.64], [0.75, 0.57], [0.82, 0.63],
      [0.88, 0.59], [0.95, 0.66], [1, 0.62]
    ], '#101d49', '#0a1537', 1);
    drawRidge(c, [
      [0, 0.77], [0.06, 0.72], [0.13, 0.76], [0.20, 0.70], [0.28, 0.77], [0.35, 0.73], [0.43, 0.79],
      [0.50, 0.75], [0.58, 0.79], [0.66, 0.73], [0.73, 0.77], [0.81, 0.71], [0.88, 0.76], [0.95, 0.72], [1, 0.75]
    ], '#0b163b', '#07102c', 1);

    // ---- 4) 雪地 ----
    g = c.createLinearGradient(0, H * 0.76, 0, H);
    g.addColorStop(0, '#1c2f68');
    g.addColorStop(0.45, '#122149');
    g.addColorStop(1, '#070f2b');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, H);
    c.lineTo(0, H * 0.795);
    c.quadraticCurveTo(W * 0.10, H * 0.778, W * 0.24, H * 0.798);
    c.quadraticCurveTo(W * 0.40, H * 0.824, W * 0.52, H * 0.812);
    c.quadraticCurveTo(W * 0.66, H * 0.798, W * 0.78, H * 0.792);
    c.quadraticCurveTo(W * 0.91, H * 0.786, W, H * 0.806);
    c.lineTo(W, H);
    c.closePath();
    c.fill();

    // 雪地表面柔和高光
    g = c.createLinearGradient(0, H * 0.79, 0, H * 0.95);
    g.addColorStop(0, 'rgba(120, 160, 235, 0.18)');
    g.addColorStop(1, 'rgba(120, 160, 235, 0)');
    c.fillStyle = g;
    c.fillRect(0, H * 0.79, W, H * 0.2);

    // ---- 5) 远处松林 + 雪村 ----
    drawVillage(c);

    // ---- 6) 最前景雪坡暗影 ----
    g = c.createLinearGradient(0, H * 0.9, 0, H);
    g.addColorStop(0, 'rgba(4, 9, 28, 0)');
    g.addColorStop(1, 'rgba(3, 7, 22, 0.78)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, H);
    c.lineTo(0, H * 0.905);
    c.quadraticCurveTo(W * 0.3, H * 0.875, W * 0.62, H * 0.912);
    c.quadraticCurveTo(W * 0.82, H * 0.93, W, H * 0.888);
    c.lineTo(W, H);
    c.closePath();
    c.fill();
  }

  function drawMoon(c) {
    const m = L.moon;
    // 月晕
    let g = c.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 5.2);
    g.addColorStop(0, 'rgba(255, 236, 170, 0.22)');
    g.addColorStop(0.4, 'rgba(255, 228, 150, 0.08)');
    g.addColorStop(1, 'rgba(255, 220, 140, 0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(m.x, m.y, m.r * 5.2, 0, TAU); c.fill();

    // 用离屏小画布“画圆再挖掉偏移圆”得到弯月，避免把背景挖出透明洞
    const r = m.r;
    const size = Math.ceil(r * 4) + 4;
    const tmp = document.createElement('canvas');
    tmp.width = size; tmp.height = size;
    const tc = tmp.getContext('2d');
    const half = size / 2;
    tc.shadowColor = 'rgba(255, 228, 150, 0.85)';
    tc.shadowBlur = r * 1.3;
    tc.fillStyle = '#ffecb0';
    tc.beginPath(); tc.arc(half, half, r, 0, TAU); tc.fill();
    tc.shadowBlur = 0;
    tc.globalCompositeOperation = 'destination-out';
    tc.beginPath(); tc.arc(half + r * 0.46, half - r * 0.2, r * 0.88, 0, TAU); tc.fill();
    c.drawImage(tmp, m.x - half, m.y - half, size, size);
  }

  function drawRidge(c, pts, topColor, bottomColor, alpha) {
    const g = c.createLinearGradient(0, H * 0.3, 0, H * 0.9);
    g.addColorStop(0, topColor);
    g.addColorStop(1, bottomColor);
    c.globalAlpha = alpha;
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, H);
    for (let i = 0; i < pts.length; i++) c.lineTo(pts[i][0] * W, pts[i][1] * H);
    c.lineTo(W, H);
    c.closePath();
    c.fill();
    // 山脊淡蓝色轮廓光
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(130, 165, 245, 0.16)';
    c.lineWidth = 1.2;
    c.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i][0] * W, y = pts[i][1] * H;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
  }

  // 一棵几何松树（静态剪影用）
  function drawPine(c, x, baseY, h, color, rim) {
    const w = h * 0.5;
    c.fillStyle = color;
    c.fillRect(x - w * 0.045, baseY - h * 0.1, w * 0.09, h * 0.13);
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const f = i / (tiers - 1);
      const by = baseY - h * 0.07 - h * 0.66 * f;      // 该层底边
      const th = h * 0.42;
      const hw = w * (0.20 + 0.28 * f);
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x, by - th);
      c.lineTo(x + hw * 0.58, by - th * 0.34);
      c.lineTo(x + hw * 0.28, by - th * 0.4);
      c.lineTo(x + hw, by);
      c.lineTo(x - hw, by);
      c.lineTo(x - hw * 0.28, by - th * 0.4);
      c.lineTo(x - hw * 0.58, by - th * 0.34);
      c.closePath();
      c.fill();
      if (rim) {
        c.strokeStyle = rim;
        c.lineWidth = Math.max(0.7, h * 0.01);
        c.beginPath();
        c.moveTo(x, by - th);
        c.lineTo(x - hw * 0.58, by - th * 0.34);
        c.lineTo(x - hw * 0.28, by - th * 0.4);
        c.lineTo(x - hw, by);
        c.stroke();
      }
    }
  }

  // 一栋亮着暖灯的小木屋
  function drawHouse(c, x, y, w, v) {
    const h = w * 0.74;
    const bodyTop = y - h * 0.56;

    // 地面暖光晕
    let g = c.createRadialGradient(x, y, 0, x, y, w * 0.95);
    g.addColorStop(0, 'rgba(255, 190, 110, 0.14)');
    g.addColorStop(1, 'rgba(255, 190, 110, 0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(x, y + h * 0.02, w * 0.95, h * 0.34, 0, 0, TAU); c.fill();

    // 屋脚雪堆
    g = c.createLinearGradient(0, y - h * 0.1, 0, y + h * 0.16);
    g.addColorStop(0, 'rgba(176, 200, 240, 0.36)');
    g.addColorStop(1, 'rgba(120, 150, 205, 0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(x, y + h * 0.06, w * 0.68, h * 0.2, 0, 0, TAU); c.fill();

    // 墙体
    g = c.createLinearGradient(0, bodyTop, 0, y);
    g.addColorStop(0, '#232d55');
    g.addColorStop(1, '#131c3d');
    c.fillStyle = g;
    c.fillRect(x - w * 0.5, bodyTop, w, h * 0.56);

    // 墙体底部窗户暖色反光
    g = c.createLinearGradient(0, y - h * 0.2, 0, y);
    g.addColorStop(0, 'rgba(255, 190, 110, 0)');
    g.addColorStop(1, 'rgba(255, 175, 90, 0.2)');
    c.fillStyle = g;
    c.fillRect(x - w * 0.5, y - h * 0.2, w, h * 0.2);

    // 屋顶（厚厚积雪）
    const eaveY = y - h * 0.545, peakY = y - h * 1.03;
    g = c.createLinearGradient(0, peakY, 0, eaveY + h * 0.06);
    g.addColorStop(0, '#f4f8ff');
    g.addColorStop(0.55, '#d6e4fb');
    g.addColorStop(1, '#a8bfe9');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x - w * 0.65, eaveY + h * 0.02);
    c.lineTo(x - w * 0.54, eaveY - h * 0.035);
    c.lineTo(x, peakY);
    c.lineTo(x + w * 0.54, eaveY - h * 0.035);
    c.lineTo(x + w * 0.65, eaveY + h * 0.02);
    c.lineTo(x + w * 0.56, eaveY + h * 0.08);
    c.lineTo(x, peakY + h * 0.09);
    c.lineTo(x - w * 0.56, eaveY + h * 0.08);
    c.closePath();
    c.fill();
    // 屋檐阴影线
    c.strokeStyle = 'rgba(66, 92, 148, 0.55)';
    c.lineWidth = Math.max(1, h * 0.022);
    c.beginPath();
    c.moveTo(x - w * 0.57, eaveY + h * 0.082);
    c.lineTo(x, peakY + h * 0.094);
    c.lineTo(x + w * 0.57, eaveY + h * 0.082);
    c.stroke();

    // 烟囱
    if (v === 2) {
      const cx = x + w * 0.28, cy = y - h * 0.87, cw = w * 0.1, chh = h * 0.27;
      c.fillStyle = '#1b2548';
      c.fillRect(cx - cw / 2, cy - chh * 0.45, cw, chh);
      c.fillStyle = '#eef4ff';
      c.beginPath(); c.ellipse(cx, cy - chh * 0.45, cw * 0.68, chh * 0.2, 0, 0, TAU); c.fill();
    }

    // 发光小窗
    function win(wx, wy, ww, wh) {
      const gg = c.createRadialGradient(wx, wy, 0, wx, wy, wh * 3.2);
      gg.addColorStop(0, 'rgba(255, 196, 104, 0.42)');
      gg.addColorStop(0.45, 'rgba(255, 176, 84, 0.16)');
      gg.addColorStop(1, 'rgba(255, 170, 70, 0)');
      c.fillStyle = gg;
      c.beginPath(); c.arc(wx, wy, wh * 3.2, 0, TAU); c.fill();
      const g2 = c.createLinearGradient(0, wy - wh / 2, 0, wy + wh / 2);
      g2.addColorStop(0, '#fff1c2');
      g2.addColorStop(1, '#ffb455');
      c.fillStyle = g2;
      c.fillRect(wx - ww / 2, wy - wh / 2, ww, wh);
      c.strokeStyle = 'rgba(70, 50, 60, 0.7)';
      c.lineWidth = Math.max(0.8, ww * 0.13);
      c.beginPath();
      c.moveTo(wx, wy - wh / 2); c.lineTo(wx, wy + wh / 2);
      c.moveTo(wx - ww / 2, wy); c.lineTo(wx + ww / 2, wy);
      c.stroke();
    }

    // 门
    const doorW = w * 0.14, doorH = h * 0.3;
    const doorX = x + (v === 1 ? w * 0.1 : -w * 0.09);
    c.fillStyle = '#0f1630';
    c.beginPath();
    if (c.roundRect) c.roundRect(doorX - doorW / 2, y - doorH, doorW, doorH, doorW * 0.3);
    else c.rect(doorX - doorW / 2, y - doorH, doorW, doorH);
    c.fill();
    c.fillStyle = 'rgba(255, 190, 100, 0.5)';
    c.fillRect(doorX - doorW * 0.32, y - doorH * 0.82, doorW * 0.64, doorH * 0.34);

    // 窗户排布
    const wh = h * 0.155, ww = w * 0.115;
    const wy = y - h * 0.29;
    const rows = v === 2 ? [-0.35, -0.02, 0.33] : v === 1 ? [-0.31, 0.0, 0.31] : [-0.25, 0.2];
    rows.forEach(function (ox, i) {
      if (v === 2 && i === 1) return;
      const wx = x + ox * w;
      if (Math.abs(wx - doorX) < doorW * 0.85) return;
      win(wx, wy, ww, wh);
    });
    if (v >= 1) win(x, y - h * 0.72, w * 0.095, h * 0.13);        // 阁楼窗
    else win(x + w * 0.02, y - h * 0.72, w * 0.09, h * 0.12);
  }

  function drawVillage(c) {
    const rnd = mulberry32(20261225);
    const hs = L.houseScale;

    // 远处地平线松林
    const nBack = 40;
    for (let i = 0; i < nBack; i++) {
      const fx = (i + rnd() * 0.75) / nBack;
      const x = fx * W;
      const h = H * (0.032 + rnd() * 0.045) * (L.portrait ? 1.5 : 1);
      const by = H * (0.807 + rnd() * 0.014);
      drawPine(c, x, by, h, rnd() < 0.5 ? '#0b1a3f' : '#0d1d46');
    }

    // 村庄两侧的中景松树
    const sidePines = [
      [0.02, 0.83, 0.085], [0.085, 0.822, 0.075], [0.16, 0.828, 0.052], [0.235, 0.825, 0.045], [0.325, 0.83, 0.05],
      [0.70, 0.826, 0.05], [0.76, 0.82, 0.06], [0.90, 0.822, 0.07], [0.965, 0.826, 0.08], [0.995, 0.82, 0.06]
    ];
    sidePines.forEach(function (p) {
      drawPine(c, p[0] * W, p[1] * H, p[2] * H, '#0a183c');
    });

    // 房子
    L.houses.forEach(function (h) {
      drawHouse(c, h.x, h.y, h.w, h.v);
    });

    // 房子之间的低矮松树与灌木
    const midPines = [
      [0.032, 0.89, 0.065], [0.092, 0.885, 0.046], [0.172, 0.9, 0.058], [0.226, 0.888, 0.042], [0.272, 0.895, 0.036],
      [0.706, 0.89, 0.045], [0.762, 0.898, 0.055], [0.812, 0.892, 0.04], [0.888, 0.902, 0.05], [0.94, 0.888, 0.042]
    ];
    midPines.forEach(function (p) {
      drawPine(c, p[0] * W, p[1] * H, p[2] * H * hs, '#081431');
    });

    // 最前景：左右边缘的大松树剪影
    const fg = [
      [0.012, 1.03, 0.30, '#050c22'], [0.058, 1.02, 0.22, '#060e26'], [0.11, 1.01, 0.15, '#07102a'],
      [0.985, 1.03, 0.28, '#050c22'], [0.93, 1.015, 0.19, '#060e26']
    ];
    fg.forEach(function (p) {
      drawPine(c, p[0] * W, p[1] * H, p[2] * H, p[3], 'rgba(110,140,205,0.14)');
    });
  }

  /* =========================================================
   * 五、动态星空 / 极光 / 落雪 / 流星
   * ========================================================= */
  let stars = [];
  function initStars() {
    stars = [];
    const rnd = mulberry32(7788);
    const n = IS_MOBILE ? 170 : 290;
    for (let i = 0; i < n; i++) {
      const big = rnd() < 0.07;
      stars.push({
        x: rnd(), y: Math.pow(rnd(), 1.3) * 0.68 + 0.01,
        r: big ? 1.5 + rnd() * 0.95 : 0.45 + rnd() * 1.0,
        ph: rnd() * TAU, sp: 0.5 + rnd() * 2.2, base: 0.38 + rnd() * 0.58,
        big: big, col: rnd() < 0.25 ? '190,214,255' : '234,242,255'
      });
    }
  }

  function drawStars(t) {
    ctx.save();
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = 0.5 + 0.5 * Math.sin(t * s.sp + s.ph);
      const a = s.base * (0.35 + 0.65 * tw * tw);
      const x = s.x * W, y = s.y * H;
      if (s.big) {
        // 大星星带光晕和十字星芒
        const g = ctx.createRadialGradient(x, y, 0, x, y, s.r * 5);
        g.addColorStop(0, 'rgba(' + s.col + ',' + (a * 0.55).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(' + s.col + ',0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, s.r * 5, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(' + s.col + ',' + (a * 0.55).toFixed(3) + ')';
        ctx.lineWidth = 0.9;
        const len = s.r * (4 + tw * 3);
        ctx.beginPath();
        ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
        ctx.moveTo(x, y - len); ctx.lineTo(x, y + len);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(' + s.col + ',' + Math.min(1, a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // 极光参数（两条主帘 + 一条淡副帘 + 一条紫边）
  const AURORA_BANDS = [
    { x0: -0.06, x1: 0.60, baseY: 0.205, amp: 0.058, freq: 8.5, phase: 0.4, hUp: 0.165, hDown: 0.10, speed: 0.5, peak: 0.28, width: 0.27, power: 1.25 },
    { x0: 0.38, x1: 1.08, baseY: 0.168, amp: 0.050, freq: 7.2, phase: 2.1, hUp: 0.175, hDown: 0.095, speed: 0.42, peak: 0.75, width: 0.34, power: 1.3 },
    { x0: 0.14, x1: 0.92, baseY: 0.108, amp: 0.032, freq: 5.4, phase: 4.4, hUp: 0.095, hDown: 0.06, speed: 0.3, peak: 0.52, width: 0.30, faint: true, power: 0.7 },
    { x0: -0.02, x1: 0.52, baseY: 0.275, amp: 0.04, freq: 6.4, phase: 5.2, hUp: 0.07, hDown: 0.04, speed: 0.36, peak: 0.20, width: 0.22, violet: true, power: 0.75 }
  ];

  function drawAurora(t) {
    const aw = auroraCv.width, ah = auroraCv.height;
    actx.clearRect(0, 0, aw, ah);
    actx.globalCompositeOperation = 'lighter';
    for (let bi = 0; bi < AURORA_BANDS.length; bi++) {
      const b = AURORA_BANDS[bi];
      const x0 = Math.max(0, Math.floor(b.x0 * aw));
      const x1 = Math.min(aw - 1, Math.ceil(b.x1 * aw));
      for (let xi = x0; xi <= x1; xi += 2) {
        const fx = xi / aw;
        const win = Math.exp(-Math.pow((fx - b.peak) / b.width, 2) * 2.1);
        if (win < 0.025) continue;
        // 帘幕底边：一条缓慢起伏的波浪线
        const yBase = (b.baseY +
          b.amp * Math.sin(fx * b.freq + b.phase + t * b.speed * 0.55) +
          b.amp * 0.42 * Math.sin(fx * b.freq * 2.3 + b.phase * 1.7 - t * b.speed * 0.35)) * ah;
        // 每一束光柱高低错落，像真正的极光帘
        const pillar = 0.55 + 0.45 * Math.pow(Math.sin(fx * 23 + t * 0.9 + b.phase), 2);
        const hUp = b.hUp * ah * (0.55 + 0.75 * pillar);
        const hDown = b.hDown * ah * (0.6 + 0.4 * pillar);
        const m = 0.5 + 0.5 * Math.sin(fx * b.freq * 1.6 + b.phase + t * 0.55);
        const m2 = 0.5 + 0.5 * Math.sin(fx * b.freq * 3.1 - t * 0.4 + b.phase * 2);
        let r, g, bl;
        if (b.violet) {
          r = Math.round(110 + 50 * m); g = Math.round(94 + 40 * m2); bl = Math.round(235 + 20 * m);
        } else {
          r = Math.round(38 + 52 * m2);
          g = Math.round(214 + 34 * m);
          bl = Math.round(176 + 62 * m2);
        }
        // 细密的竖向光束条纹
        const ray = 0.42 + 0.58 * Math.pow(Math.sin(fx * 62 + t * 2.0 + b.phase), 2);
        const a = win * (b.faint ? 0.085 : 0.165) * b.power * (0.45 + 0.55 * ray);
        // 从底边向上分 4 段逐渐变淡，形成帘幕垂落感
        const segs = 4;
        for (let sgi = 0; sgi < segs; sgi++) {
          const f0 = sgi / segs, f1 = (sgi + 1) / segs;
          const fa = a * (1 - f0 * 0.82);
          actx.fillStyle = 'rgba(' + r + ',' + g + ',' + bl + ',' + fa.toFixed(3) + ')';
          actx.fillRect(xi, yBase - hUp * f1, 2, hUp * (f1 - f0) + 0.4);
        }
        // 底部再垂一点淡淡的余光
        actx.fillStyle = 'rgba(' + r + ',' + g + ',' + bl + ',' + (a * 0.4).toFixed(3) + ')';
        actx.fillRect(xi, yBase, 2, hDown);
        // 靠近底边最亮的一层青白核心
        const a2 = a * 0.9;
        actx.fillStyle = 'rgba(' + Math.round(160 + 55 * m) + ',' + Math.round(240 + 12 * m) + ',255,' + a2.toFixed(3) + ')';
        actx.fillRect(xi, yBase - hUp * 0.30, 2, hUp * 0.5);
      }
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.98;
    ctx.drawImage(auroraCv, 0, -H * 0.02, W, H * 1.04);
    // 左上极光略提亮，增强通透感
    const lg = ctx.createLinearGradient(0, 0, W * 0.55, H * 0.4);
    lg.addColorStop(0, 'rgba(64, 255, 200, 0.06)');
    lg.addColorStop(1, 'rgba(64, 255, 200, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, W * 0.55, H * 0.45);
    ctx.restore();
  }

  // ---- 雪花精灵（3 种造型）----
  const flakeSprites = [];
  function buildFlakeSprites() {
    flakeSprites.length = 0;
    for (let v = 0; v < 3; v++) {
      const s = 96;
      const cv = document.createElement('canvas');
      cv.width = s; cv.height = s;
      const c = cv.getContext('2d');
      c.translate(s / 2, s / 2);
      c.lineCap = 'round';
      c.shadowColor = 'rgba(170, 210, 255, 0.9)';
      c.shadowBlur = 5;
      for (let k = 0; k < 6; k++) {
        c.save();
        c.rotate(k * Math.PI / 3);
        c.strokeStyle = 'rgba(238, 246, 255, 0.95)';
        c.lineWidth = 2.6;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -s * 0.42); c.stroke();
        if (v !== 1 || k % 2 === 0) {
          c.lineWidth = 2.0;
          const twigs = [[0.20, 0.115, 0.95], [0.31, 0.085, 0.95]];
          for (let ti = 0; ti < twigs.length; ti++) {
            const p = twigs[ti][0], len = twigs[ti][1], ang = twigs[ti][2];
            c.beginPath();
            c.moveTo(0, -s * p);
            c.lineTo(Math.sin(ang) * s * len, -s * p - Math.cos(ang) * s * len);
            c.moveTo(0, -s * p);
            c.lineTo(-Math.sin(ang) * s * len, -s * p - Math.cos(ang) * s * len);
            c.stroke();
          }
        }
        if (v === 2) {
          c.lineWidth = 1.8;
          c.beginPath();
          c.moveTo(0, -s * 0.16); c.lineTo(s * 0.06, -s * 0.09); c.lineTo(0, -s * 0.02); c.lineTo(-s * 0.06, -s * 0.09);
          c.closePath(); c.stroke();
        }
        c.restore();
      }
      flakeSprites.push(cv);
    }
  }

  let snowDots = [], snowFront = [], snowFlakes = [];
  function initSnow() {
    snowDots = []; snowFront = []; snowFlakes = [];
    const sc = Math.max(0.7, Math.min(W, H) / 780);
    const nB = IS_MOBILE ? 55 : 90;
    const nF = IS_MOBILE ? 32 : 52;
    const nBig = IS_MOBILE ? 8 : 12;
    let i;
    for (i = 0; i < nB; i++) {
      snowDots.push({
        x: Math.random() * W, y: Math.random() * H, r: rand(0.6, 1.9) * sc,
        vy: rand(10, 28) * sc, drift: rand(6, 20), freq: rand(0.4, 1.2), ph: rand(0, TAU), a: rand(0.3, 0.78)
      });
    }
    for (i = 0; i < nF; i++) {
      snowFront.push({
        x: Math.random() * W, y: Math.random() * H, r: rand(0.9, 2.5) * sc,
        vy: rand(16, 42) * sc, drift: rand(8, 24), freq: rand(0.4, 1.3), ph: rand(0, TAU), a: rand(0.45, 0.9)
      });
    }
    for (i = 0; i < nBig; i++) {
      snowFlakes.push({
        x: Math.random() * W, y: Math.random() * H, sp: rand(14, 34) * sc,
        size: rand(15, 40) * sc, rot: rand(0, TAU), vr: rand(-0.32, 0.32),
        drift: rand(8, 22), freq: rand(0.3, 0.8), ph: rand(0, TAU), a: rand(0.5, 0.88),
        sprite: (Math.random() * 3) | 0
      });
    }
  }

  function updateSnow(dt) {
    const wind = Math.sin(time * 0.3) * 8;
    function step(arr) {
      for (let i = 0; i < arr.length; i++) {
        const p = arr[i];
        p.y += p.vy * dt;
        p.x += (Math.sin(time * p.freq + p.ph) * p.drift + wind) * dt;
        if (p.y > H + 8) { p.y = -8; p.x = Math.random() * W; }
        if (p.x < -12) p.x = W + 10;
        if (p.x > W + 12) p.x = -10;
      }
    }
    step(snowDots);
    step(snowFront);
    for (let i = 0; i < snowFlakes.length; i++) {
      const f = snowFlakes[i];
      f.y += f.sp * dt;
      f.x += Math.sin(time * f.freq + f.ph) * f.drift * dt;
      f.rot += f.vr * dt;
      if (f.y > H + 50) { f.y = -50; f.x = Math.random() * W; }
    }
  }

  function drawSnowDots(arr) {
    ctx.save();
    ctx.fillStyle = '#eaf2ff';
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      const tw = 0.65 + 0.35 * Math.sin(time * 1.6 + p.ph);
      ctx.globalAlpha = Math.min(1, p.a * tw);
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawSnowFlakes() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < snowFlakes.length; i++) {
      const f = snowFlakes[i];
      const sp = flakeSprites[f.sprite];
      if (!sp) continue;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.globalAlpha = f.a * (0.72 + 0.28 * Math.sin(time * 1.1 + f.ph));
      ctx.drawImage(sp, -f.size / 2, -f.size / 2, f.size, f.size);
      ctx.restore();
    }
    ctx.restore();
  }

  // ---- 流星 ----
  let meteors = [];
  function spawnMeteor(x, y, ang, speed, len, life, w) {
    meteors.push({
      x: x, y: y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
      ang: ang, len: len, life: life, max: life, w: w
    });
  }
  function spawnRandomMeteor() {
    const fromLeft = Math.random() < 0.5;
    const x = fromLeft ? rand(0.02, 0.34) * W : rand(0.66, 0.98) * W;
    const y = rand(0.03, 0.26) * H;
    const ang = fromLeft ? rand(0.45, 0.85) : Math.PI - rand(0.45, 0.85);
    const sp = Math.max(W, H) * rand(0.32, 0.5);
    spawnMeteor(x, y, ang, sp, Math.min(W, H) * rand(0.16, 0.28), rand(0.9, 1.4), 1.5);
  }
  function spawnResetMeteors() {
    spawnMeteor(W * 0.12, H * 0.08, 0.82, W * 0.42, W * 0.14, 1.25, 1.9);
    spawnMeteor(W * 0.82, H * 0.18, Math.PI - 0.72, W * 0.40, W * 0.17, 1.35, 2.2);
  }
  function updateMeteors(dt) {
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= dt;
      if (m.life <= 0) meteors.splice(i, 1);
    }
  }
  function drawMeteors() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < meteors.length; i++) {
      const m = meteors[i];
      const k = 1 - m.life / m.max;
      const env = Math.sin(Math.PI * clamp(k, 0, 1));
      const dx = Math.cos(m.ang), dy = Math.sin(m.ang);
      const hx = m.x, hy = m.y;
      const tx = hx - dx * m.len, ty = hy - dy * m.len;
      const g = ctx.createLinearGradient(tx, ty, hx, hy);
      g.addColorStop(0, 'rgba(160,205,255,0)');
      g.addColorStop(0.7, 'rgba(200,228,255,' + (0.55 * env).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,255,255,' + (0.95 * env).toFixed(3) + ')');
      ctx.strokeStyle = g;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = m.w * 2.8;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = m.w;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      // 流星头部光晕
      const rg = ctx.createRadialGradient(hx, hy, 0, hx, hy, m.w * 8);
      rg.addColorStop(0, 'rgba(255,255,255,' + (0.95 * env).toFixed(3) + ')');
      rg.addColorStop(0.35, 'rgba(180,220,255,' + (0.5 * env).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(140,190,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(hx, hy, m.w * 8, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  /* =========================================================
   * 六、圣诞树数据：树身粒子 / 螺旋灯带 / 挂饰 / 小图标 / 光尘
   * ========================================================= */
  let treePts = [], ribbons = [], ornaments = [], icons = [], dustPts = [], streamPts = [];
  let burstPts = [];

  // 圣诞树内部层数：每一层像一圈松枝，枝梢向外舒展、层与层之间向内收一点
  const TREE_TIERS = 8;
  function tierShape(t) {
    const u = clamp(t, 0, 1) * TREE_TIERS;
    const f = u - Math.floor(u);          // 0 = 本层顶部，1 = 本层底部枝梢
    const IN = 0.84;                      // 层顶向内收的比例（收得含蓄一点，保持优美锥形）
    if (f < 0.18) {
      const k = f / 0.18;
      return 1 - (1 - IN) * (k * k * (3 - 2 * k));
    }
    const k = (f - 0.18) / 0.82;
    return IN + (1 - IN) * Math.pow(k, 0.85);
  }
  // 光滑的锥形外轮廓：给螺旋光轨、挂饰、雪地光晕用，保持线条流畅
  function coneBase(t) {
    return L.tree.rx * Math.pow(clamp(t, 0, 1), 1.02);
  }
  // 带分层枝叶凹凸的轮廓：给树身粒子用，内部能看出一层层的松枝
  function coneRadius(t) {
    return coneBase(t) * tierShape(t);
  }

  function initTree() {
    treePts = []; ribbons = []; ornaments = []; icons = []; dustPts = []; streamPts = [];
    const rnd = mulberry32(20261225);

    // 树身星点粒子：按“一层层松枝”的结构来生成，内部能看出一层层向外舒展的树枝，而不是实心圆锥
    const nTP = IS_MOBILE ? 1150 : 2350;
    const BRANCHES = 10;                       // 每一层大约 10 根放射状枝条
    for (let i = 0; i < nTP; i++) {
      let t, ang, rho, f = 0.6, tip = false, lum = 0.85;
      if (rnd() < 0.64) {
        // 主体：落在某一层枝条上（越靠下的层越宽，粒子越多）
        const tk = Math.floor(Math.pow(rnd(), 0.8) * TREE_TIERS);
        const useTip = rnd() < 0.46;           // 接近一半粒子贴在枝梢外缘，让每层轮廓毛茸茸
        f = useTip ? 0.8 + rnd() * 0.2 : 0.18 + Math.pow(rnd(), 0.62) * 0.64;
        t = clamp((tk + f) / TREE_TIERS, 0, 1);
        // 沿着放射状“树枝”分布，层与层之间错开半个枝位
        const branch = Math.floor(rnd() * BRANCHES);
        const spokeAng = (branch / BRANCHES) * TAU + tk * 0.32;
        ang = spokeAng + (rnd() - 0.5) * (0.3 + (1 - f) * 0.36);
        // 枝条从里到外都有粒子，枝梢更密，内部留一点缝隙露出层次
        rho = useTip ? 0.72 + Math.pow(rnd(), 0.6) * 0.28 : 0.16 + Math.pow(rnd(), 0.78) * 0.6;
        tip = useTip && f > 0.9 && rho > 0.84;
        // 层底枝梢更亮、层顶稍暗，让每一层的层次更分明
        lum = 0.56 + 0.58 * f;
      } else {
        // 散落的星尘：轻轻柔化枝条边缘
        t = Math.pow(rnd(), 0.86);
        ang = rnd() * TAU;
        rho = 0.06 + Math.pow(rnd(), 0.55) * 0.92;
        lum = 0.78 + rnd() * 0.2;
      }
      const cr = rnd();
      let rgb = '226,239,255';
      if (cr > 0.76) rgb = '158,206,255';
      else if (cr > 0.90) rgb = '160,244,255';
      else if (cr < 0.18) rgb = '255,255,255';
      const fr = rnd();
      treePts.push({
        t: t, ang: ang, rho: rho, size: (tip ? 1.0 : 0.68) + rnd() * 1.45, rgb: rgb,
        ph: rnd() * TAU, sp: 0.8 + rnd() * 2.6, a: (tip ? 0.72 : 0.45) + rnd() * 0.5,
        spark: fr < 0.03 || (tip && fr < 0.14), bokeh: fr > 0.968,
        tip: tip, lum: lum
      });
    }
    // 树干：树中心一条若隐若现的亮芯，让整棵树更有主干
    const nTrunk = IS_MOBILE ? 46 : 84;
    for (let i = 0; i < nTrunk; i++) {
      treePts.push({
        t: 0.05 + rnd() * 0.93, ang: rnd() * TAU, rho: 0.02 + rnd() * 0.06,
        size: 0.8 + rnd() * 1.1, rgb: rnd() < 0.55 ? '255,236,200' : '220,232,255',
        ph: rnd() * TAU, sp: 0.6 + rnd() * 1.4, a: 0.3 + rnd() * 0.34,
        spark: false, bokeh: false, tip: false, lum: 1
      });
    }

    // 树周围缓缓上浮的光尘
    const nD = IS_MOBILE ? 34 : 62;
    for (let i = 0; i < nD; i++) {
      dustPts.push({
        t: rnd(), ang: rnd() * TAU, rad: 0.92 + rnd() * 0.5,
        size: 0.8 + rnd() * 1.4, ph: rnd() * TAU, sp: 0.5 + rnd() * 1.2, up: 0.018 + rnd() * 0.035
      });
    }

    // 发光螺旋光轨：4 条均匀错开、圈数一致的多层螺旋，流光由上而下盘旋
    const nR = IS_MOBILE ? 3 : 4;
    for (let i = 0; i < nR; i++) {
      ribbons.push({
        ang0: (i / nR) * TAU + rnd() * 0.3,
        turns: 3.25 + (rnd() - 0.5) * 0.12,
        phase: rnd() * TAU,
        rMul: 1.0 + i * 0.048,
        beadOff: rnd(),
        warmPh: rnd() * TAU,
        flow: 0.042 + rnd() * 0.026         // 流光流动的基础速度（整体放慢一半，各光流在此基础上有快有慢）
      });
    }

    // 树上的挂饰：红苹果为主，穿插金 / 粉 / 冰蓝 / 银白玻璃彩球
    const palette = [
      { kind: 'apple', base: '#ef2b3c', light: '#ff9aa0', dark: '#7a0c19', glow: '255,86,96' },
      { kind: 'ball', base: '#ffb02e', light: '#fff0bf', dark: '#9a5206', glow: '255,185,80' },
      { kind: 'ball', base: '#ff5c8a', light: '#ffd0dc', dark: '#8e1c44', glow: '255,120,160' },
      { kind: 'ball', base: '#7fc4ff', light: '#f0f9ff', dark: '#2b5fa8', glow: '140,205,255' },
      { kind: 'ball', base: '#e8f1ff', light: '#ffffff', dark: '#7f97c8', glow: '205,230,255' }
    ];
    // 错落排布：高度从上到下均匀分布、左右一东一西交替，苹果与彩球穿插其间
    // 每项：[高度比例t, 角度偏移(正=左侧/负=右侧), 配色索引]
    const layout = [
      [0.14, -0.55, 0], [0.19, 0.62, 1], [0.25, -0.92, 0], [0.30, 0.38, 2],
      [0.36, -0.68, 0], [0.42, 0.88, 3], [0.48, -0.40, 0], [0.53, 0.56, 4],
      [0.58, -0.85, 0], [0.63, 0.30, 1], [0.68, -0.58, 0], [0.73, 0.76, 2],
      [0.78, -0.36, 0], [0.82, 0.48, 3], [0.86, -0.78, 0], [0.90, 0.24, 1],
      [0.94, -0.52, 0], [0.33, 0.92, 4], [0.61, -1.12, 1], [0.76, 1.05, 2], [0.51, -1.18, 3]
    ];
    const nO = IS_MOBILE ? 15 : 21;
    for (let i = 0; i < nO; i++) {
      const l = layout[i];
      const t = clamp(l[0] + (rnd() - 0.5) * 0.03, 0.12, 0.95);
      const ang = Math.PI / 2 + l[1] + (rnd() - 0.5) * 0.12;
      const pal = palette[l[2]];
      const isApple = pal.kind === 'apple';
      ornaments.push({
        t: t, ang: ang, rho: 1.03,
        size: (isApple ? 4.9 : 4.2) + t * (isApple ? 4.6 : 4.1),
        kind: pal.kind, pal: pal, ph: rnd() * TAU
      });
    }

    // 挂在树上的小装饰：小相框、心愿卡片、丝带蝴蝶结、小铃铛、拐杖糖，外加信封/礼物盒点缀
    // 高度错开、左右交替，像真的挂满枝头的小礼物
    icons = [
      { t: 0.17, ang: Math.PI / 2 - 0.62, kind: 'frame', ph: 0.4 },
      { t: 0.22, ang: Math.PI / 2 + 0.66, kind: 'card', ph: 1.2 },
      { t: 0.28, ang: Math.PI / 2 + 0.24, kind: 'cane', ph: 2.0 },
      { t: 0.34, ang: Math.PI / 2 - 0.88, kind: 'bow', ph: 2.8 },
      { t: 0.40, ang: Math.PI / 2 - 0.32, kind: 'bell', ph: 3.5 },
      { t: 0.47, ang: Math.PI / 2 + 0.9, kind: 'frame', ph: 4.3 },
      { t: 0.53, ang: Math.PI / 2 + 0.1, kind: 'cane', ph: 5.0 },
      { t: 0.59, ang: Math.PI / 2 - 0.68, kind: 'card', ph: 5.8 },
      { t: 0.66, ang: Math.PI / 2 + 0.58, kind: 'bow', ph: 0.9 },
      { t: 0.71, ang: Math.PI / 2 - 0.12, kind: 'bell', ph: 1.9 },
      { t: 0.78, ang: Math.PI / 2 + 0.84, kind: 'cane', ph: 2.6 },
      { t: 0.84, ang: Math.PI / 2 - 0.58, kind: 'frame', ph: 3.3 },
      { t: 0.90, ang: Math.PI / 2 + 0.3, kind: 'bow', ph: 4.1 },
      { t: 0.43, ang: Math.PI / 2 + 0.46, kind: 'mail', ph: 4.8 },
      { t: 0.62, ang: Math.PI / 2 - 0.96, kind: 'gift', ph: 5.5 }
    ];

    // 上升光柱粒子
    const nS = IS_MOBILE ? 62 : 110;
    for (let i = 0; i < nS; i++) {
      streamPts.push({
        ph: rnd(), sp: 0.16 + rnd() * 0.22, off: rnd() * 2 - 1,
        spread: 0.5 + rnd() * 0.7, size: 0.8 + rnd() * 1.6, sway: rnd() * TAU
      });
    }
  }

  // 溶解 / 点击时的闪光粒子
  function spawnBurstPts(x, y, n, opt) {
    opt = opt || {};
    for (let i = 0; i < n; i++) {
      const a = opt.radial ? rand(0, TAU) : rand(-Math.PI * 0.9, -Math.PI * 0.1);
      const sp = opt.radial ? rand(40, 210) : rand(25, 110);
      const life = rand(opt.minLife || 0.45, opt.maxLife || 1.0);
      burstPts.push({
        x: x + rand(-6, 6), y: y + rand(-6, 6),
        vx: Math.cos(a) * sp + (opt.vx || 0), vy: Math.sin(a) * sp + (opt.vy || 0),
        life: life, max: life, size: rand(0.9, 2.3),
        rgb: Math.random() < 0.45 ? '235,245,255' : (Math.random() < 0.5 ? '170,214,255' : '255,236,190'),
        grav: opt.grav != null ? opt.grav : 120
      });
    }
  }
  function spawnDissolve() {
    const T = L.tree;
    const n = IS_MOBILE ? 70 : 130;
    for (let i = 0; i < n; i++) {
      const p = treePts[(Math.random() * treePts.length) | 0];
      const rad = coneRadius(p.t) * p.rho;
      const x = T.cx + Math.cos(p.ang) * rad;
      const y = T.apexY + p.t * T.h;
      const life = rand(0.4, 0.95);
      burstPts.push({
        x: x, y: y,
        vx: (x - T.cx) * 0.9 + rand(-30, 30),
        vy: rand(-100, -20) + (y - T.apexY) * -0.15,
        life: life, max: life, size: rand(0.9, 2.4),
        rgb: Math.random() < 0.5 ? '232,242,255' : '170,215,255', grav: 150
      });
    }
  }
  // Merry Christmas 写完瞬间：在标题周围散出一圈上升星火
  function spawnMerrySparkles() {
    if (!merry) return;
    const cx = L.merry.cx, cy = L.merry.cy;
    const n = IS_MOBILE ? 18 : 34;
    for (let i = 0; i < n; i++) {
      const x = cx + (Math.random() - 0.5) * merry.tw * 1.12;
      const y = cy + (Math.random() - 0.5) * merry.fs * 1.5;
      const life = rand(0.6, 1.5);
      burstPts.push({
        x: x, y: y, vx: rand(-26, 26), vy: rand(-46, -10),
        life: life, max: life, size: rand(0.8, 2.1),
        rgb: i % 3 === 0 ? '255,232,190' : '200,230,255', grav: -8
      });
    }
  }
  function spawnClickBurst(x, y) {
    spawnBurstPts(x, y, IS_MOBILE ? 16 : 26, { radial: true, vx: 0, vy: -20, grav: 60, maxLife: 0.9 });
    const ang = Math.random() < 0.5 ? rand(0.5, 0.9) : Math.PI - rand(0.5, 0.9);
    spawnMeteor(x, y, ang, W * 0.36, W * 0.14, 1.0, 1.5);
  }
  // 树底侧面偶尔冒出一小簇上升的星火（像雪地上被风吹起的亮雪）
  function spawnBaseSparkle() {
    const T = L.tree;
    const side = Math.random() < 0.5 ? -1 : 1;
    const bx = T.cx + side * T.rx * rand(0.35, 1.05);
    const by = T.baseY + rand(-14, 10);
    const n = IS_MOBILE ? 6 : 10;
    for (let i = 0; i < n; i++) {
      const life = rand(0.7, 1.5);
      burstPts.push({
        x: bx + rand(-14, 14), y: by + rand(-6, 6),
        vx: rand(-22, 22), vy: rand(-72, -28),
        life: life, max: life, size: rand(0.8, 2.0),
        rgb: Math.random() < 0.6 ? '228,241,255' : '182,222,255', grav: -16
      });
    }
  }
  function updateBurstPts(dt) {
    for (let i = burstPts.length - 1; i >= 0; i--) {
      const p = burstPts[i];
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) burstPts.splice(i, 1);
    }
  }
  function drawBurstPts() {
    if (!burstPts.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < burstPts.length; i++) {
      const p = burstPts[i];
      const k = clamp(p.life / p.max, 0, 1);
      const a = Math.pow(k, 1.3);
      dot(p.x, p.y, p.size + 1.8, p.rgb, a * 0.35);
      dot(p.x, p.y, p.size, '255,255,255', a);
    }
    ctx.restore();
  }

  /* =========================================================
   * 七、圣诞树绘制
   * ========================================================= */
  function dot(x, y, r, rgb, a) {
    if (a <= 0.004 || r <= 0) return;
    ctx.fillStyle = 'rgba(' + rgb + ',' + Math.min(1, a).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  // 一串稳定的 0~1 伪随机数（让每颗星的闪烁节奏/位置固定）
  function hash01(i) {
    const v = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    return v - Math.floor(v);
  }

  // 一颗十字星芒
  function drawGlint(x, y, len, a, rgb) {
    if (a <= 0.01 || len <= 0) return;
    ctx.strokeStyle = 'rgba(' + rgb + ',' + Math.min(1, a).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.7, len * 0.065);
    ctx.beginPath();
    ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
    ctx.moveTo(x, y - len); ctx.lineTo(x, y + len);
    ctx.stroke();
  }

  // 树底雪地光晕 + 雪地上细碎的星芒反光
  function drawBaseGlow() {
    const prog = STATE.treeProg, alpha = STATE.treeAlpha;
    if (prog <= 0.02 || alpha <= 0.01) return;
    const T = L.tree;
    const U = clamp(T.h / 580, 0.65, 1.4);
    const a = alpha * clamp(prog * 1.4, 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    let g = ctx.createRadialGradient(T.cx, T.baseY, 0, T.cx, T.baseY, T.rx * 1.7);
    g.addColorStop(0, 'rgba(186,222,255,' + (0.5 * a).toFixed(3) + ')');
    g.addColorStop(0.42, 'rgba(120,170,255,' + (0.22 * a).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(60,100,220,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(T.cx, T.baseY + 4, T.rx * 1.7, T.rx * 0.46, 0, 0, TAU); ctx.fill();
    g = ctx.createRadialGradient(T.cx, T.baseY, 0, T.cx, T.baseY, T.rx * 0.55);
    g.addColorStop(0, 'rgba(240,248,255,' + (0.44 * a).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(180,215,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(T.cx, T.baseY + 2, T.rx * 0.55, T.rx * 0.17, 0, 0, TAU); ctx.fill();

    // 雪地表面散落的闪烁星芒
    const nG = IS_MOBILE ? 26 : 46;
    for (let i = 0; i < nG; i++) {
      const h1 = hash01(i * 3.7 + 11);
      const h2 = hash01(i * 9.1 + 5);
      const ang = h1 * TAU;
      const rr = T.rx * (0.14 + h2 * 1.35);
      const x = T.cx + Math.cos(ang) * rr;
      const y = T.baseY + 4 + Math.sin(ang) * rr * 0.27;
      const tw = 0.5 + 0.5 * Math.sin(time * (1.4 + h2 * 2.4) + i * 1.9);
      const ga = a * (0.16 + 0.62 * tw * tw) * (0.35 + 0.65 * h1);
      dot(x, y, (0.7 + h2 * 1.1) * U, '228,242,255', ga);
      if (h1 > 0.78 && tw > 0.45) drawGlint(x, y, (1.5 + tw * 1.8) * U, ga * 0.75, '232,245,255');
    }
    ctx.restore();
  }

  // 灯带上的采样点
  function strandPos(st, s) {
    const T = L.tree;
    const t = 0.06 + s * 0.92;
    const ang = st.ang0 + st.turns * TAU * s + 0.18 * Math.sin(s * 7.2 + st.phase);
    // 光轨沿着光滑锥形外缘盘旋，保持优雅的螺旋曲线
    const rad = coneBase(t) * st.rMul + 1.8 * Math.sin(s * 17 + st.phase);
    return {
      x: T.cx + Math.cos(ang) * rad,
      y: T.apexY + t * T.h + 2.6 * Math.sin(s * 9 + st.phase),
      t: t
    };
  }

  // 螺旋流光光轨：全部由“大小不一、间隔不一的光点”组成（没有实线、没有虚线描边）。
  // 流光拖尾沿着圣诞树锥形轮廓由上而下盘旋流动，辉光与树身星点融为一体。
  function drawRibbons(prog, alpha, U) {
    const sMax = clamp((prog * 1.06 - 0.05) / 0.92, 0, 1);
    if (sMax <= 0.004) return;
    for (let si = 0; si < ribbons.length; si++) {
      const st = ribbons[si];
      const depth = 0.64 + 0.36 * (si % 2 === 0 ? 1 : 0.72);   // 外层光轨稍暗，做出层次
      const aBase = alpha * depth;
      ctx.save();
      ctx.lineCap = 'round';

      // ---- A. 沿曲线铺一层疏密不一、大小不一的细碎星点（融进树身粒子） ----
      let s = 0.012, j = 0;
      while (s < sMax) {
        const h1 = hash01(j * 5.3 + si * 91.7);
        const h2 = hash01(j * 9.7 + si * 43.1);
        const h3 = hash01(j * 3.1 + si * 17.9);
        const p = strandPos(st, s);
        const big = h1 > 0.9;                                   // 偶尔冒出一颗稍大的亮珠
        const r = (big ? 1.05 + h2 * 1.1 : 0.35 + h2 * 0.72) * U;
        const tw = 0.5 + 0.5 * Math.sin(time * (1.5 + h3 * 2.6) + j * 1.1 + st.phase);
        const warm = Math.sin(s * 17 + st.warmPh) > 0.74;
        const a = aBase * (0.2 + 0.6 * tw) * (big ? 0.95 : 0.78);
        const rgb = warm ? '255,224,170' : (h3 > 0.72 ? '188,228,255' : (h3 > 0.4 ? '232,244,255' : '255,255,255'));
        if (big) dot(p.x, p.y, r * 3.2, warm ? '255,196,120' : '120,185,255', a * 0.3);
        dot(p.x, p.y, r, rgb, Math.min(1, a));
        // 步长随机 0.005 ~ 0.021，光点间隔不一
        s += 0.005 + 0.016 * h2 * h2;
        j++;
      }

      // ---- B. 几颗较大的“星结”光珠：位置、大小都不规则，带辉光 ----
      const nKnots = 7;
      for (let k = 0; k < nKnots; k++) {
        const ks = 0.03 + hash01(k * 17.3 + si * 53.9) * 0.92;
        if (ks > sMax) continue;
        const p = strandPos(st, ks);
        const kh = hash01(k * 7.7 + si * 29.3);
        const kr = (1.25 + kh * 1.5) * U;
        const tw = 0.55 + 0.45 * Math.sin(time * (1.9 + kh * 1.6) + k * 2.1 + st.phase);
        const warm = kh > 0.58;
        const gg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, kr * 4.2);
        gg.addColorStop(0, (warm ? 'rgba(255,196,120,' : 'rgba(140,200,255,') + (0.36 * aBase * tw).toFixed(3) + ')');
        gg.addColorStop(1, warm ? 'rgba(255,196,120,0)' : 'rgba(140,200,255,0)');
        ctx.fillStyle = gg;
        ctx.beginPath(); ctx.arc(p.x, p.y, kr * 4.2, 0, TAU); ctx.fill();
        dot(p.x, p.y, kr + 1.6, warm ? '255,205,130' : '150,205,255', 0.4 * aBase * tw);
        dot(p.x, p.y, kr, warm ? '255,238,200' : '238,248,255', 0.95 * aBase * tw);
        if (kh > 0.72) drawGlint(p.x, p.y, kr * (1.6 + tw * 1.2), 0.65 * aBase * tw, '240,248,255');
      }

      // ---- C. 连续流光拖尾：光点串成的彗尾，由树顶(0)沿螺旋向树底(1)流动 ----
      const nStreams = 7;   // 每条光轨 7 束流光（4 条光轨各多 1 束，共多出 4 条流光）
      for (let c = 0; c < nStreams; c++) {
        const off = c / nStreams + st.beadOff + (hash01(c * 11.3 + si * 7.1) - 0.5) * 0.07;
        // 每束流光速度各不相同（在基础速度上乘 0.6 ~ 1.4 倍），有快有慢
        const spd = st.flow * (0.6 + 0.8 * hash01(c * 5.1 + si * 23.7));
        const headS = (((off + time * spd) % 1) + 1) % 1;   // s 递增 → 自上而下
        const tailN = 20;
        let ts = headS;
        for (let k = 0; k <= tailN; k++) {
          if (ts >= 0 && ts <= sMax) {
            const p = strandPos(st, ts);
            const f = 1 - k / tailN;                             // 1=头部，0=尾端
            const hh = hash01(k * 4.7 + c * 13.1 + si * 3.3);
            const tw = 0.75 + 0.25 * Math.sin(time * 5 + k * 0.9 + c);
            const a = aBase * Math.pow(f, 1.55) * tw * (0.75 + 0.25 * hh);
            const r = (0.32 + f * f * 1.9 + hh * 0.25) * U;
            const warm = Math.sin(ts * 15 + st.warmPh) > 0.75;
            const rgb = warm ? '255,226,175' : (f > 0.72 ? '255,255,255' : '188,226,255');
            if (k <= 3) {
              dot(p.x, p.y, r * 3.6, warm ? '255,196,120' : '130,190,255', a * 0.34);
            }
            dot(p.x, p.y, r, rgb, Math.min(1, a));
            if (k === 0) {
              dot(p.x, p.y, r * 1.5, '255,255,255', 0.95 * aBase);
              drawGlint(p.x, p.y, r * (2.0 + tw * 1.2), 0.6 * aBase, '235,246,255');
            }
          }
          // 往尾端（上方）走：步长逐渐拉大，拖尾越往后越稀疏
          ts -= 0.0065 + 0.014 * (k / tailN) * (0.6 + 0.8 * hash01(k * 2.3 + c * 5.7));
        }
      }

      // ---- D. 生长中的光轨端点：亮点 + 小星芒 ----
      if (sMax < 0.998) {
        const p = strandPos(st, sMax);
        const rr = (2.8 + 1.0 * Math.sin(time * 9 + st.phase)) * U;
        dot(p.x, p.y, rr + 4.5, '150,210,255', 0.4 * aBase);
        dot(p.x, p.y, rr, '255,255,255', 0.95 * aBase);
        drawGlint(p.x, p.y, rr * 1.8, 0.6 * aBase, '220,240,255');
      }
      ctx.restore();
    }
  }

  // 写实小彩灯的颜色表：暖白 / 红 / 绿 / 蓝 / 粉 / 黄
  const BULB_COLORS = [
    { core: '#fff7e2', mid: '#ffc45c', rim: '#a85e10', glow: '255,182,92' },   // 暖白
    { core: '#ffe3dc', mid: '#ff5a60', rim: '#8a1420', glow: '255,92,102' },   // 红
    { core: '#eafff2', mid: '#55e08e', rim: '#157844', glow: '96,232,146' },   // 绿
    { core: '#e8f4ff', mid: '#62aaff', rim: '#154a96', glow: '104,172,255' },  // 蓝
    { core: '#fff1fb', mid: '#ff8ed6', rim: '#9e3a80', glow: '255,146,218' },  // 粉
    { core: '#fffbe2', mid: '#ffdf68', rim: '#a5861c', glow: '255,226,122' }   // 黄
  ];
  // 颜色排列顺序：相邻两颗颜色一定不同，也不会形成死板循环
  const BULB_ORDER = [0, 1, 2, 3, 4, 5, 1, 3, 0, 4, 2, 5];

  // 小彩灯：一条多色灯串，从树顶开始螺旋绕 5 圈垂挂到树底
  // 灯线是淡白色光轨；绕到树背面的光轨和灯泡都隐藏不显示，只露出正面部分
  function drawWarmLights(prog, alpha, U) {
    const sMax = clamp((prog * 1.06 - 0.04) / 0.93, 0, 1);
    if (sMax <= 0.004) return;
    const T = L.tree;
    const turns = 5.0;                        // 从树顶绕 5 圈往下挂
    const ang0 = 0.6;
    // 螺旋上某个高度 t 对应的绕树角度
    const spiralAng = function (t) { return ang0 + ((t - 0.025) / 0.925) * turns * TAU; };
    const wireCount = IS_MOBILE ? 60 : 90;     // 光轨采样点（数量多保证曲线顺滑）
    const pts = [];
    for (let i = 0; i <= wireCount; i++) {
      const u = i / wireCount;
      const t = 0.025 + u * 0.925;
      if (t > sMax + 0.02) break;
      const ang = ang0 + u * turns * TAU;
      const rad = coneBase(t) * 1.075 + 2.2 * Math.sin(t * 22 + 1.3);
      pts.push({
        x: T.cx + Math.cos(ang) * rad,
        y: T.apexY + t * T.h + 1.8 * Math.sin(t * 15 + 0.7),
        t: t, ang: ang, i: i
      });
    }
    if (!pts.length) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = 'lighter';

    // ---- 1) 灯线 → 炫酷光轨：三层流光线条 + 沿光轨跑动的亮珠；背面部分不显示 ----
    if (pts.length > 1) {
      const wireSegs = [];
      for (let k = 1; k < pts.length; k++) {
        const a0 = pts[k - 1], b0 = pts[k];
        // sin(ang) > 0 表示朝向观众（正面），背面线段直接跳过不画
        if (Math.sin(a0.ang) <= 0.02 || Math.sin(b0.ang) <= 0.02) continue;
        wireSegs.push({
          ax: a0.x, ay: a0.y, bx: b0.x, by: b0.y,
          cx: (a0.x + b0.x) / 2, cy: (a0.y + b0.y) / 2 + 1.8 * U,
          k: k
        });
      }
      // 按给定宽度和颜色画一遍全部正面的光轨线段
      const strokeSegs = function (widthU, colFn) {
        ctx.lineWidth = Math.max(0.7, widthU * U);
        for (let sig = 0; sig < wireSegs.length; sig++) {
          const sg = wireSegs[sig];
          ctx.strokeStyle = colFn(sg);
          ctx.beginPath();
          ctx.moveTo(sg.ax, sg.ay);
          ctx.quadraticCurveTo(sg.cx, sg.cy, sg.bx, sg.by);
          ctx.stroke();
        }
      };
      // 外层大范围冰蓝柔光
      strokeSegs(8.2, function () {
        return 'rgba(110,180,255,' + (0.13 * alpha).toFixed(3) + ')';
      });
      // 中层光轨：亮度顺着流光微微起伏
      strokeSegs(3.6, function (sg) {
        const wave = 0.55 + 0.45 * Math.sin(sg.k * 0.6 - time * 3.4);
        return 'rgba(175,220,255,' + (0.26 * alpha * (0.65 + 0.35 * wave)).toFixed(3) + ')';
      });
      // 亮芯：流光经过的地方更亮更白
      strokeSegs(1.35, function (sg) {
        const wave = Math.pow(0.5 + 0.5 * Math.sin(sg.k * 0.6 - time * 3.4), 2);
        return 'rgba(' + Math.round(226 + 29 * wave) + ',' + Math.round(240 + 15 * wave) +
          ',255,' + ((0.4 + 0.52 * wave) * alpha).toFixed(3) + ')';
      });
      // 三颗沿光轨快速跑动的亮珠（带光晕和十字星芒），像能量在光轨里流动
      for (let p = 0; p < 3; p++) {
        const u = ((time * 0.16 + p / 3) % 1 + 1) % 1;
        const fi = u * (pts.length - 1);
        const k0 = Math.floor(fi), k1 = Math.min(pts.length - 1, k0 + 1);
        const fr = fi - k0;
        const a0 = pts[k0], b0 = pts[k1];
        if (Math.sin(a0.ang) <= 0.05 || Math.sin(b0.ang) <= 0.05) continue;
        // 沿灯线的下垂弧线插值
        const mx = (a0.x + b0.x) / 2, my = (a0.y + b0.y) / 2 + 1.8 * U;
        const inv = 1 - fr;
        const px = inv * inv * a0.x + 2 * inv * fr * mx + fr * fr * b0.x;
        const py = inv * inv * a0.y + 2 * inv * fr * my + fr * fr * b0.y;
        dot(px, py, 7.5 * U, '120,190,255', 0.16 * alpha);
        dot(px, py, 4.0 * U, '190,228,255', 0.45 * alpha);
        dot(px, py, 1.9 * U, '255,255,255', 0.95 * alpha);
        drawGlint(px, py, 5.5 * U, 0.7 * alpha, '230,244,255');
      }
    }

    // ---- 2) 灯泡参数：灯泡独立按稀疏数量挂在光轨上（不要那么密集），背面跳过 ----
    const bulbCount = IS_MOBILE ? 26 : 36;
    const bulbs = [];
    for (let k = 0; k < bulbCount; k++) {
      const t = 0.04 + (k / bulbCount) * 0.90;
      if (t > sMax + 0.02) break;
      const ang = spiralAng(t);
      const sa = Math.sin(ang);
      if (sa <= 0.1) continue;                 // 绕到树背面的灯泡不显示
      const rad = coneBase(t) * 1.075 + 2.2 * Math.sin(t * 22 + 1.3);
      const p = {
        x: T.cx + Math.cos(ang) * rad,
        y: T.apexY + t * T.h + 1.8 * Math.sin(t * 15 + 0.7),
        t: t, ang: ang
      };
      const front = 0.78 + 0.22 * sa;
      const col = BULB_COLORS[BULB_ORDER[(k + 2) % BULB_ORDER.length]];
      const h = hash01(k * 4.7 + 1.3);
      const r = (4.95 + (k % 3) * 0.6) * U * front;   // 比上一版小三分之一
      const sockH = r * 0.92;
      const cx = p.x;
      const cy = p.y + sockH + r * 0.92;       // 灯泡挂在灯座下面
      const edge = clamp((sMax - t) / 0.04, 0, 1);
      const tw = 0.76 + 0.24 * Math.sin(time * (1.3 + h * 1.5) + k * 1.7);
      const a = alpha * edge * tw * (0.78 + 0.22 * sa);
      bulbs.push({ p: p, r: r, sockH: sockH, cx: cx, cy: cy, col: col, a: a, h: h, k: k });
    }

    // ---- 3) 灯泡光晕（叠加发光，颜色跟着灯泡颜色走） ----
    ctx.globalCompositeOperation = 'lighter';
    for (let b = 0; b < bulbs.length; b++) {
      const q = bulbs[b];
      const g = q.col.glow;
      dot(q.cx, q.cy, q.r * 4.6, g, q.a * 0.13);
      dot(q.cx, q.cy, q.r * 2.3, g, q.a * 0.24);
      dot(q.cx, q.cy, q.r * 1.15, '255,248,230', q.a * 0.35);
    }

    // ---- 4) 灯座 + 玻璃灯泡（普通模式，色彩扎实像真实小彩灯） ----
    ctx.globalCompositeOperation = 'source-over';
    for (let b = 0; b < bulbs.length; b++) {
      const q = bulbs[b];
      const p = q.p, r = q.r;
      ctx.globalAlpha = clamp(q.a, 0, 1);
      // 灯座（深色小塑料帽，接在灯线下方）
      ctx.fillStyle = '#1b2430';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(p.x - r * 0.34, p.y - r * 0.08, r * 0.68, q.sockH, r * 0.18);
      else ctx.rect(p.x - r * 0.34, p.y - r * 0.08, r * 0.68, q.sockH);
      ctx.fill();
      ctx.fillStyle = 'rgba(120, 145, 180, 0.35)';
      ctx.fillRect(p.x - r * 0.26, p.y + r * 0.02, r * 0.14, q.sockH * 0.72);
      // 玻璃灯泡：中心灯丝最亮 → 饱和色 → 深色边缘
      const bg = ctx.createRadialGradient(
        q.cx - r * 0.22, q.cy - r * 0.26, r * 0.05,
        q.cx, q.cy, r * 1.12
      );
      bg.addColorStop(0, '#fffdf2');
      bg.addColorStop(0.26, q.col.core);
      bg.addColorStop(0.58, q.col.mid);
      bg.addColorStop(1, q.col.rim);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(q.cx, q.cy, r, r * 1.06, 0, 0, TAU);
      ctx.fill();
      // 玻璃边缘暗轮廓
      ctx.strokeStyle = 'rgba(10, 14, 24, 0.28)';
      ctx.lineWidth = Math.max(0.6, r * 0.1);
      ctx.stroke();
      // 灯丝热点
      ctx.fillStyle = 'rgba(255, 253, 238, ' + (0.85 * q.a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(q.cx + r * 0.02, q.cy + r * 0.02, r * 0.3, 0, TAU); ctx.fill();
      // 玻璃高光
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.72 * q.a).toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(q.cx - r * 0.34, q.cy - r * 0.38, r * 0.2, r * 0.32, -0.6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawIcon(x, y, kind, col, size, a) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = Math.min(1, a);
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = Math.max(1, size * 0.11);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (kind === 'gift') {
      ctx.strokeRect(-size * 0.5, -size * 0.28, size, size * 0.72);
      ctx.strokeRect(-size * 0.58, -size * 0.5, size * 1.16, size * 0.22);
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.5); ctx.lineTo(0, size * 0.44);
      ctx.moveTo(-size * 0.5, -size * 0.14); ctx.lineTo(size * 0.5, -size * 0.14);
      ctx.stroke();
    } else if (kind === 'mail') {
      ctx.strokeRect(-size * 0.58, -size * 0.4, size * 1.16, size * 0.8);
      ctx.beginPath();
      ctx.moveTo(-size * 0.58, -size * 0.4); ctx.lineTo(0, size * 0.06); ctx.lineTo(size * 0.58, -size * 0.4);
      ctx.stroke();
      ctx.fillStyle = '#ff9bbd';
      ctx.beginPath(); ctx.arc(0, size * 0.16, size * 0.11, 0, TAU); ctx.fill();
    } else if (kind === 'bell') {
      ctx.beginPath();
      ctx.moveTo(-size * 0.42, size * 0.22);
      ctx.quadraticCurveTo(-size * 0.42, -size * 0.32, 0, -size * 0.42);
      ctx.quadraticCurveTo(size * 0.42, -size * 0.32, size * 0.42, size * 0.22);
      ctx.lineTo(size * 0.55, size * 0.34);
      ctx.lineTo(-size * 0.55, size * 0.34);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath(); ctx.arc(0, size * 0.45, size * 0.1, 0, TAU); ctx.fill();
    } else {
      for (let k = 0; k < 3; k++) {
        const ang = k * Math.PI / 3;
        ctx.beginPath();
        ctx.moveTo(-Math.cos(ang) * size * 0.5, -Math.sin(ang) * size * 0.5);
        ctx.lineTo(Math.cos(ang) * size * 0.5, Math.sin(ang) * size * 0.5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 一颗挂在树上的红苹果：圆润果身 + 顶部果窝 + 果柄 + 小绿叶
  function drawAppleBody(x, y, sz, pal) {
    ctx.save();
    ctx.translate(x, y);
    // 果身
    const g = ctx.createRadialGradient(-sz * 0.36, -sz * 0.42, sz * 0.04, 0, 0, sz * 1.15);
    g.addColorStop(0, '#ffe4dc');
    g.addColorStop(0.15, '#ff9a98');
    g.addColorStop(0.52, pal.base);
    g.addColorStop(1, pal.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -sz * 0.80);
    ctx.bezierCurveTo(sz * 0.26, -sz * 1.02, sz * 1.02, -sz * 0.88, sz * 0.97, -sz * 0.12);
    ctx.bezierCurveTo(sz * 0.93, sz * 0.46, sz * 0.62, sz * 1.0, sz * 0.24, sz * 1.0);
    ctx.bezierCurveTo(sz * 0.12, sz * 1.0, sz * 0.05, sz * 0.9, 0, sz * 0.9);
    ctx.bezierCurveTo(-sz * 0.05, sz * 0.9, -sz * 0.12, sz * 1.0, -sz * 0.24, sz * 1.0);
    ctx.bezierCurveTo(-sz * 0.62, sz * 1.0, -sz * 0.93, sz * 0.46, -sz * 0.97, -sz * 0.12);
    ctx.bezierCurveTo(-sz * 1.02, -sz * 0.88, -sz * 0.26, -sz * 1.02, 0, -sz * 0.80);
    ctx.closePath();
    ctx.fill();
    // 顶部果窝阴影
    ctx.strokeStyle = 'rgba(110, 12, 24, 0.55)';
    ctx.lineWidth = Math.max(0.8, sz * 0.11);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-sz * 0.16, -sz * 0.82);
    ctx.quadraticCurveTo(0, -sz * 0.70, sz * 0.16, -sz * 0.82);
    ctx.stroke();
    // 果柄
    ctx.strokeStyle = '#7a4a2a';
    ctx.lineWidth = Math.max(1.1, sz * 0.15);
    ctx.beginPath();
    ctx.moveTo(0, -sz * 0.80);
    ctx.quadraticCurveTo(sz * 0.06, -sz * 1.14, sz * 0.20, -sz * 1.24);
    ctx.stroke();
    // 小绿叶
    ctx.fillStyle = '#4fb266';
    ctx.beginPath();
    ctx.ellipse(sz * 0.46, -sz * 1.14, sz * 0.36, sz * 0.15, -0.55, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(190, 245, 195, 0.6)';
    ctx.beginPath();
    ctx.ellipse(sz * 0.40, -sz * 1.18, sz * 0.16, sz * 0.06, -0.55, 0, TAU);
    ctx.fill();
    // 弧形高光
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = Math.max(1, sz * 0.1);
    ctx.beginPath();
    ctx.arc(-sz * 0.08, sz * 0.06, sz * 0.72, Math.PI * 1.08, Math.PI * 1.38);
    ctx.stroke();
    ctx.restore();
  }

  function drawOrnaments(prog, alpha, U) {
    const T = L.tree;
    for (let i = 0; i < ornaments.length; i++) {
      const o = ornaments[i];
      const pop = clamp((prog - o.t) / 0.08, 0, 1);
      if (pop <= 0) continue;
      const rad = coneBase(o.t) * o.rho;
      const x = T.cx + Math.cos(o.ang) * rad + Math.sin(time * 0.9 + o.ph) * 1.6 * U;
      const y = T.apexY + o.t * T.h + Math.sin(time * 1.25 + o.ph) * 2.0 * U;
      const front = 0.55 + 0.45 * Math.max(0, Math.sin(o.ang));
      const sz = o.size * U * easeOutBack(pop) * (0.85 + 0.2 * front);
      const a = alpha * clamp(pop * 2, 0, 1) * front;
      // 弹出瞬间的光圈
      if (pop < 1) {
        const fa = (1 - pop) * 0.55 * alpha;
        ctx.strokeStyle = 'rgba(255,250,235,' + fa.toFixed(3) + ')';
        ctx.lineWidth = 1.2 * U;
        ctx.beginPath(); ctx.arc(x, y, o.size * U * (1 + pop * 2.4), 0, TAU); ctx.stroke();
      }
      // 光晕（叠加发光）
      ctx.globalCompositeOperation = 'lighter';
      const gg = ctx.createRadialGradient(x, y, 0, x, y, sz * 2.2);
      gg.addColorStop(0, 'rgba(' + o.pal.glow + ',' + (0.26 * a).toFixed(3) + ')');
      gg.addColorStop(1, 'rgba(' + o.pal.glow + ',0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(x, y, sz * 2.2, 0, TAU); ctx.fill();
      // 挂饰本体用普通模式画，颜色更饱满
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, a);
      if (o.kind === 'apple') {
        // 红苹果挂饰
        drawAppleBody(x, y, sz * 1.12, o.pal);
      } else {
        // 玻璃彩球
        const sg = ctx.createRadialGradient(x - sz * 0.38, y - sz * 0.42, sz * 0.05, x, y, sz * 1.05);
        sg.addColorStop(0, '#ffffff');
        sg.addColorStop(0.16, o.pal.light);
        sg.addColorStop(0.56, o.pal.base);
        sg.addColorStop(1, o.pal.dark);
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(x, y, sz, 0, TAU); ctx.fill();
        // 右下边缘反光，更像玻璃彩球
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.32 * a).toFixed(3) + ')';
        ctx.lineWidth = Math.max(0.8, sz * 0.1);
        ctx.beginPath(); ctx.arc(x, y, sz * 0.78, 0.35, 1.4); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter';
      if (o.kind === 'apple') {
        dot(x - sz * 0.44, y - sz * 0.38, sz * 0.15, '255,255,255', 0.8 * a);
      } else {
        dot(x - sz * 0.34, y - sz * 0.38, sz * 0.19, '255,255,255', 0.9 * a);
      }
      // 偶尔闪一下十字高光
      const gl = Math.pow(Math.max(0, Math.sin(time * 1.7 + o.ph * 3.1)), 8);
      if (gl > 0.08) drawGlint(x, y, sz * (1.5 + gl * 1.5), gl * 0.8 * a, '255,250,240');
    }
    // 小挂件：相框、心愿卡、蝴蝶结、铃铛、拐杖糖等（挂在枝上轻轻摆动）
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < icons.length; i++) {
      const ic = icons[i];
      const pop = clamp((prog - ic.t) / 0.07, 0, 1);
      if (pop <= 0) continue;
      const rad = coneBase(ic.t) * 1.03;
      const ax = T.cx + Math.cos(ic.ang) * rad;
      const ay = T.apexY + ic.t * T.h;
      const a = alpha * clamp(pop * 2, 0, 1);
      const sp = (16.5 + ic.t * 4.4) * U * easeOutBack(pop);
      const sway = Math.sin(time * 1.25 + ic.ph) * 0.1;
      const hang = (8 + ic.t * 2.6) * U;
      // 出现时的小光圈
      if (pop < 1) {
        const fa = (1 - pop) * 0.5 * alpha;
        ctx.strokeStyle = 'rgba(255,246,220,' + fa.toFixed(3) + ')';
        ctx.lineWidth = 1.2 * U;
        ctx.beginPath(); ctx.arc(ax, ay + hang + sp * 0.5, sp * (0.9 + pop * 1.6), 0, TAU); ctx.stroke();
      }
      drawCharm(ax, ay, hang, sway, ic.kind, sp, a, ic.ph);
      ctx.globalCompositeOperation = 'lighter';
    }
  }

  // 单个挂饰的绘制：顶部是挂绳，下面是会轻轻摆动的相框 / 心愿卡 / 蝴蝶结 / 铃铛 / 拐杖糖
  function drawCharm(ax, ay, hangLen, sway, kind, s, a, ph) {
    if (a <= 0.01) return;
    ctx.save();
    ctx.translate(ax, ay);

    // 挂绳
    ctx.strokeStyle = 'rgba(255, 228, 176,' + (0.5 * a).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.8, s * 0.05);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, hangLen); ctx.stroke();

    ctx.translate(0, hangLen);
    ctx.rotate(sway);

    // 背后的暖色微光
    ctx.globalCompositeOperation = 'lighter';
    const tw0 = 0.6 + 0.4 * Math.sin(time * 1.7 + ph * 2.1);
    dot(0, s * 0.48, s * 1.25, '255,196,110', 0.10 * a * tw0);
    dot(0, s * 0.48, s * 0.78, '255,224,160', 0.08 * a * tw0);

    // 挂饰本体用普通模式，颜色更饱满
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (kind === 'frame') {
      // ===== 小相框：金色画框 + 里面是雪夜小树 =====
      const w = s * 0.94, h = s * 1.02;
      ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = Math.max(1, s * 0.09);
      ctx.beginPath(); ctx.arc(0, -s * 0.05, s * 0.09, 0, TAU); ctx.stroke();
      const fg = ctx.createLinearGradient(-w / 2, 0, w / 2, h);
      fg.addColorStop(0, '#ffe9b8'); fg.addColorStop(0.5, '#d79a45'); fg.addColorStop(1, '#9c6524');
      ctx.fillStyle = fg;
      const fx = -w / 2, fy = s * 0.04;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(fx, fy, w, h, s * 0.12); else ctx.rect(fx, fy, w, h);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,56,20,0.65)'; ctx.lineWidth = Math.max(0.8, s * 0.055);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(fx, fy, w, h, s * 0.12); else ctx.rect(fx, fy, w, h);
      ctx.stroke();
      // 照片区域
      const ix = fx + s * 0.12, iy = fy + s * 0.12, iw = w - s * 0.24, ih = h - s * 0.24;
      const pg = ctx.createLinearGradient(0, iy, 0, iy + ih);
      pg.addColorStop(0, '#1f3f7d'); pg.addColorStop(0.7, '#4a79bd'); pg.addColorStop(1, '#a9c8ef');
      ctx.fillStyle = pg;
      ctx.fillRect(ix, iy, iw, ih);
      // 小雪山
      ctx.fillStyle = 'rgba(236,244,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(ix, iy + ih);
      ctx.quadraticCurveTo(ix + iw * 0.35, iy + ih * 0.68, ix + iw, iy + ih * 0.86);
      ctx.lineTo(ix + iw, iy + ih);
      ctx.closePath(); ctx.fill();
      // 小圣诞树
      ctx.fillStyle = '#2f9a63';
      ctx.beginPath();
      ctx.moveTo(ix + iw * 0.62, iy + ih * 0.24);
      ctx.lineTo(ix + iw * 0.86, iy + ih * 0.72);
      ctx.lineTo(ix + iw * 0.38, iy + ih * 0.72);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c98a3a';
      ctx.fillRect(ix + iw * 0.58, iy + ih * 0.72, iw * 0.09, ih * 0.12);
      // 小雪花点
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ix + iw * 0.26, iy + ih * 0.22, s * 0.045, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(ix + iw * 0.78, iy + ih * 0.16, s * 0.035, 0, TAU); ctx.fill();
      // 玻璃反光
      ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = Math.max(1, s * 0.07);
      ctx.beginPath(); ctx.moveTo(ix + iw * 0.08, iy + ih * 0.3); ctx.lineTo(ix + iw * 0.34, iy + ih * 0.06); ctx.stroke();
    } else if (kind === 'card') {
      // ===== 心愿卡片：米色小卡片 + 小爱心 + 两行心愿字 =====
      const w = s * 0.86, h = s * 0.98;
      ctx.save();
      ctx.rotate(-0.07);
      const cg = ctx.createLinearGradient(0, 0, 0, h);
      cg.addColorStop(0, '#fffaf0'); cg.addColorStop(1, '#efdbb4');
      ctx.fillStyle = cg;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-w / 2, s * 0.04, w, h, s * 0.09); else ctx.rect(-w / 2, s * 0.04, w, h);
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,110,64,0.62)'; ctx.lineWidth = Math.max(0.8, s * 0.05);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-w / 2, s * 0.04, w, h, s * 0.09); else ctx.rect(-w / 2, s * 0.04, w, h);
      ctx.stroke();
      // 内框细线
      ctx.strokeStyle = 'rgba(214,136,96,0.5)'; ctx.lineWidth = Math.max(0.7, s * 0.035);
      ctx.strokeRect(-w / 2 + s * 0.11, s * 0.15, w - s * 0.22, h - s * 0.22);
      // 小爱心
      ctx.fillStyle = '#ef5468';
      const hy = s * 0.34;
      ctx.beginPath();
      ctx.moveTo(0, hy + s * 0.11);
      ctx.bezierCurveTo(-s * 0.2, hy - s * 0.02, -s * 0.1, hy - s * 0.16, 0, hy - s * 0.05);
      ctx.bezierCurveTo(s * 0.1, hy - s * 0.16, s * 0.2, hy - s * 0.02, 0, hy + s * 0.11);
      ctx.fill();
      // 两行心愿短线
      ctx.strokeStyle = '#b98a52'; ctx.lineWidth = Math.max(0.9, s * 0.055);
      ctx.beginPath();
      ctx.moveTo(-w * 0.28, s * 0.62); ctx.lineTo(w * 0.26, s * 0.62);
      ctx.moveTo(-w * 0.24, s * 0.76); ctx.lineTo(w * 0.16, s * 0.76);
      ctx.stroke();
      ctx.restore();
      // 顶部红绳与小结
      ctx.strokeStyle = '#e8455a'; ctx.lineWidth = Math.max(1, s * 0.07);
      ctx.beginPath(); ctx.arc(0, s * 0.08, s * 0.075, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#ff6a7c';
      ctx.beginPath(); ctx.arc(0, s * 0.04, s * 0.07, 0, TAU); ctx.fill();
    } else if (kind === 'bow') {
      // ===== 丝带蝴蝶结 =====
      const bg = ctx.createLinearGradient(-s * 0.7, 0, s * 0.7, s * 0.5);
      bg.addColorStop(0, '#ff7d8e'); bg.addColorStop(0.55, '#e0344d'); bg.addColorStop(1, '#a81f38');
      ctx.fillStyle = bg;
      // 左右两个环
      ctx.beginPath();
      ctx.moveTo(0, s * 0.18);
      ctx.bezierCurveTo(-s * 0.2, -s * 0.28, -s * 0.82, -s * 0.22, -s * 0.66, s * 0.18);
      ctx.bezierCurveTo(-s * 0.58, s * 0.38, -s * 0.2, s * 0.3, 0, s * 0.24);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, s * 0.18);
      ctx.bezierCurveTo(s * 0.2, -s * 0.28, s * 0.82, -s * 0.22, s * 0.66, s * 0.18);
      ctx.bezierCurveTo(s * 0.58, s * 0.38, s * 0.2, s * 0.3, 0, s * 0.24);
      ctx.closePath(); ctx.fill();
      // 两条飘带
      ctx.fillStyle = '#c92742';
      ctx.beginPath();
      ctx.moveTo(-s * 0.06, s * 0.24); ctx.lineTo(-s * 0.34, s * 0.86);
      ctx.lineTo(-s * 0.18, s * 0.78); ctx.lineTo(-s * 0.08, s * 0.9);
      ctx.lineTo(s * 0.02, s * 0.32); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(s * 0.06, s * 0.24); ctx.lineTo(s * 0.36, s * 0.82);
      ctx.lineTo(s * 0.2, s * 0.76); ctx.lineTo(s * 0.12, s * 0.88);
      ctx.lineTo(-s * 0.02, s * 0.32); ctx.closePath(); ctx.fill();
      // 中心结
      ctx.fillStyle = '#ffb3be';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-s * 0.13, s * 0.1, s * 0.26, s * 0.22, s * 0.1); else ctx.rect(-s * 0.13, s * 0.1, s * 0.26, s * 0.22);
      ctx.fill();
      // 高光
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(0.9, s * 0.055);
      ctx.beginPath(); ctx.moveTo(-s * 0.5, s * 0.02); ctx.quadraticCurveTo(-s * 0.36, -s * 0.06, -s * 0.2, s * 0.08); ctx.stroke();
    } else if (kind === 'bell') {
      // ===== 小铃铛：金色铃身 + 顶部挂环 + 铃舌 =====
      ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = Math.max(1, s * 0.08);
      ctx.beginPath(); ctx.arc(0, s * 0.05, s * 0.085, 0, TAU); ctx.stroke();
      const g = ctx.createLinearGradient(-s * 0.45, 0, s * 0.45, s * 0.8);
      g.addColorStop(0, '#fff4cf'); g.addColorStop(0.45, '#ffc95c'); g.addColorStop(1, '#a86a18');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-s * 0.46, s * 0.68);
      ctx.quadraticCurveTo(-s * 0.42, s * 0.18, 0, s * 0.12);
      ctx.quadraticCurveTo(s * 0.42, s * 0.18, s * 0.46, s * 0.68);
      ctx.quadraticCurveTo(s * 0.6, s * 0.76, s * 0.62, s * 0.84);
      ctx.lineTo(-s * 0.62, s * 0.84);
      ctx.quadraticCurveTo(-s * 0.6, s * 0.76, -s * 0.46, s * 0.68);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(110,66,14,0.6)'; ctx.lineWidth = Math.max(0.8, s * 0.055); ctx.stroke();
      // 铃口亮边
      ctx.strokeStyle = 'rgba(255,246,210,0.8)'; ctx.lineWidth = Math.max(0.9, s * 0.065);
      ctx.beginPath(); ctx.moveTo(-s * 0.6, s * 0.8); ctx.lineTo(s * 0.6, s * 0.8); ctx.stroke();
      // 铃舌
      ctx.fillStyle = '#ffe8ab';
      ctx.beginPath(); ctx.arc(0, s * 0.92, s * 0.12, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(110,66,14,0.55)'; ctx.lineWidth = Math.max(0.7, s * 0.045); ctx.stroke();
      // 高光
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = Math.max(0.9, s * 0.07);
      ctx.beginPath(); ctx.arc(-s * 0.1, s * 0.42, s * 0.26, Math.PI * 1.08, Math.PI * 1.45); ctx.stroke();
    } else if (kind === 'cane') {
      // ===== 拐杖糖：白底红条纹的弯钩糖杖 =====
      ctx.save();
      ctx.rotate(-0.12);
      function canePath() {
        ctx.beginPath();
        ctx.moveTo(-s * 0.12, s * 1.02);
        ctx.lineTo(-s * 0.12, s * 0.34);
        ctx.arc(s * 0.16, s * 0.34, s * 0.28, Math.PI, 0, false);
        ctx.lineTo(s * 0.44, s * 0.52);
      }
      const cw = Math.max(3, s * 0.3);
      // 阴影边
      ctx.strokeStyle = 'rgba(96,54,60,0.45)';
      ctx.lineWidth = cw + Math.max(1.2, s * 0.08);
      canePath(); ctx.stroke();
      // 白色糖体
      ctx.strokeStyle = '#fff8f5';
      ctx.lineWidth = cw;
      canePath(); ctx.stroke();
      // 红色斜条纹（沿路径的虚线）
      ctx.strokeStyle = '#ef3d54';
      ctx.lineWidth = cw * 0.92;
      ctx.setLineDash([cw * 0.72, cw * 0.95]);
      canePath(); ctx.stroke();
      ctx.setLineDash([]);
      // 高光
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = cw * 0.22;
      ctx.beginPath();
      ctx.moveTo(-s * 0.2, s * 0.95); ctx.lineTo(-s * 0.2, s * 0.38);
      ctx.stroke();
      ctx.restore();
    } else {
      // 信封 / 礼物盒等小图标沿用原画法
      ctx.globalAlpha = 1;
      drawIcon(0, s * 0.55, kind, kind === 'gift' ? '#cfe2ff' : '#e6efff', s * 0.72, 1);
    }

    // 偶尔闪一下星芒
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    const gl = Math.pow(Math.max(0, Math.sin(time * 1.9 + ph * 2.7)), 8);
    if (gl > 0.06) drawGlint(s * 0.28, s * 0.35, s * (0.95 + gl * 0.85), gl * 0.82 * a, '255,244,214');
    ctx.restore();
  }

  // 树底雪地光环：虚线星轨 + 星点 + 环绕彗星 + 扩散涟漪，不再是实心椭圆线
  function drawGroundRings(prog, alpha, U) {
    const ra = clamp((prog - 0.86) / 0.14, 0, 1) * alpha;
    if (ra <= 0.01) return;
    const T = L.tree, cy = T.baseY + 5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 向外扩散的雪地涟漪
    for (let ri = 0; ri < 2; ri++) {
      const u = (time * 0.38 + ri * 0.5) % 1;
      const rr = T.rx * (0.5 + u * 1.1);
      const a = (1 - u) * 0.20 * ra;
      if (a > 0.01) {
        ctx.strokeStyle = 'rgba(170,215,255,' + a.toFixed(3) + ')';
        ctx.lineWidth = 1.2 * U;
        ctx.beginPath(); ctx.ellipse(T.cx, cy, rr, rr * 0.27, 0.03, 0, TAU); ctx.stroke();
      }
    }

    const orbits = [
      { rx: T.rx * 1.18, ry: T.rx * 0.31, rot: 0.04, dir: 1, sp: 0.8, h: 0 },
      { rx: T.rx * 1.0, ry: T.rx * 0.24, rot: -0.05, dir: -1, sp: 0.55, h: 1 }
    ];
    for (let oi = 0; oi < orbits.length; oi++) {
      const o = orbits[oi];
      // 虚线星轨
      const nSeg = 34;
      for (let i = 0; i < nSeg; i++) {
        if (i % 2 === 1) continue;
        const a0 = (i / nSeg) * TAU, a1 = ((i + 0.72) / nSeg) * TAU;
        ctx.strokeStyle = 'rgba(180,220,255,' + (0.20 * ra).toFixed(3) + ')';
        ctx.lineWidth = 1.1 * U;
        ctx.beginPath(); ctx.ellipse(T.cx, cy, o.rx, o.ry, o.rot, a0, a1); ctx.stroke();
      }
      // 轨道上星星点点的小闪光
      const nDots = 30;
      for (let i = 0; i < nDots; i++) {
        const ang = (i / nDots) * TAU;
        const ex = Math.cos(ang) * o.rx, ey = Math.sin(ang) * o.ry;
        const cr = Math.cos(o.rot), sr = Math.sin(o.rot);
        const px = T.cx + ex * cr - ey * sr, py = cy + ex * sr + ey * cr;
        const tw = 0.5 + 0.5 * Math.sin(time * 2.2 + i * 1.7 + oi * 2);
        dot(px, py, (0.8 + tw * 0.9) * U, '225,240,255', ra * (0.18 + 0.42 * tw));
      }
      // 环绕彗星亮珠（带渐隐拖尾）
      for (let c = 0; c < 2; c++) {
        const base = time * o.sp * o.dir * (c ? 0.72 : 1) + c * 2.4 + o.h * 1.9;
        const tail = 20;
        for (let j = tail; j >= 0; j--) {
          const ang = base - o.dir * (j / tail) * 0.9;
          const ex = Math.cos(ang) * o.rx, ey = Math.sin(ang) * o.ry;
          const cr = Math.cos(o.rot), sr = Math.sin(o.rot);
          const px = T.cx + ex * cr - ey * sr;
          const py = cy + ex * sr + ey * cr;
          const k = 1 - j / tail;
          const a = ra * k * k * 0.8;
          const rr = (0.7 + 1.9 * k * k) * U;
          dot(px, py, rr + 1.6 * k, '150,210,255', a * 0.36);
          dot(px, py, rr, '248,252,255', a);
        }
      }
    }
    ctx.restore();
  }

  // 顶部五角星
  function drawTopperStar(T, pop, alpha, U) {
    const R = T.h * 0.058 * clamp(U, 0.82, 1.22);
    const sc = easeOutBack(pop);
    const cx = T.cx, cy = T.apexY - R * 0.10;
    const a = alpha * clamp(pop * 2.2, 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 弹出瞬间的闪光与十字射线
    if (pop < 1) {
      const k = 1 - pop;
      const rad = R * 5.5 * (0.5 + k);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, 'rgba(235,246,255,' + (0.8 * k * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(140,200,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(220,240,255,' + (0.7 * k * a).toFixed(3) + ')';
      ctx.lineWidth = 1.6 * U;
      for (let i = 0; i < 4; i++) {
        const ang = i * Math.PI / 4 + time * 0.4;
        const len = R * (2.4 + k * 3.2);
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(ang) * len, cy - Math.sin(ang) * len);
        ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
        ctx.stroke();
      }
    }

    // 星辉
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.6);
    halo.addColorStop(0, 'rgba(190,225,255,' + (0.35 * a).toFixed(3) + ')');
    halo.addColorStop(1, 'rgba(140,200,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, R * 2.6, 0, TAU); ctx.fill();

    // 缓慢旋转的星芒射线（每隔几秒亮一下）
    const flare = Math.pow(Math.max(0, Math.sin(time * 1.15)), 8);
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 8; i++) {
      const ang = i * Math.PI / 4 + time * 0.22;
      const longRay = i % 2 === 0;
      const len = R * (longRay ? 2.5 + flare * 2.2 : 1.45) * (0.9 + 0.1 * Math.sin(time * 3 + i));
      const rad = ctx.createLinearGradient(0, 0, Math.cos(ang) * len, Math.sin(ang) * len);
      rad.addColorStop(0, 'rgba(230,244,255,' + Math.min(1, (0.32 + 0.22 * flare) * a).toFixed(3) + ')');
      rad.addColorStop(1, 'rgba(180,220,255,0)');
      ctx.strokeStyle = rad;
      ctx.lineWidth = (longRay ? 1.8 : 1.1) * U;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ang) * len, Math.sin(ang) * len); ctx.stroke();
    }
    ctx.restore();

    function starPath(r1, r2, rot) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + rot + i * Math.PI / 5;
        const rr = (i % 2 === 0 ? r1 : r2) * sc;
        const px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    ctx.lineJoin = 'round';
    starPath(R, R * 0.42, 0); ctx.strokeStyle = 'rgba(150,205,255,' + (0.35 * a).toFixed(3) + ')'; ctx.lineWidth = 9 * U; ctx.stroke();
    starPath(R, R * 0.42, 0); ctx.strokeStyle = 'rgba(225,240,255,' + (0.85 * a).toFixed(3) + ')'; ctx.lineWidth = 3.2 * U; ctx.stroke();
    starPath(R, R * 0.42, 0); ctx.strokeStyle = 'rgba(255,255,255,' + (0.95 * a).toFixed(3) + ')'; ctx.lineWidth = 1.7 * U; ctx.stroke();
    starPath(R * 0.5, R * 0.21, Math.PI); ctx.strokeStyle = 'rgba(230,244,255,' + (0.55 * a).toFixed(3) + ')'; ctx.lineWidth = 1.1 * U; ctx.stroke();
    dot(cx, cy, R * 0.14 * (0.8 + 0.3 * Math.sin(time * 4)), '255,255,255', 0.9 * a);
    ctx.restore();
  }

  // 上升光柱 + 光球 + 顶点闪光
  function drawStream() {
    const T = L.tree;
    const amt = STATE.streamAmt;
    const U = clamp(T.h / 580, 0.65, 1.4);
    if (amt > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < streamPts.length; i++) {
        const p = streamPts[i];
        const u = (time * p.sp + p.ph) % 1;
        const y = T.baseY - u * T.h * 0.98;
        const x = T.cx +
          Math.sin(u * 6 + p.sway + time * 0.6) * T.rx * 0.16 * (0.3 + 0.7 * u) +
          p.off * T.rx * 0.26 * (0.25 + 0.85 * u);
        const fade = Math.sin(Math.PI * Math.min(1, u * 1.08)) * 0.9 + 0.1;
        const a = amt * fade * (0.45 + 0.55 * Math.pow(Math.sin(time * 3 + p.sway), 2));
        const r = p.size * U;
        dot(x, y, r + 1.8, '150,205,255', a * 0.35);
        dot(x, y, r, '235,245,255', a);
      }
      ctx.restore();
    }
    // 沿中轴上升的光球
    if (STATE.orbU >= 0) {
      const u = STATE.orbU;
      const eu = u * u * (3 - 2 * u);
      const y = T.baseY - (T.baseY - T.apexY) * eu * 0.96;
      const x = T.cx;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const r = 5.5 * U * (0.85 + 0.3 * Math.sin(time * 14));
      const tg = ctx.createLinearGradient(x, y, x, y + 90 * U);
      tg.addColorStop(0, 'rgba(230,242,255,0.55)');
      tg.addColorStop(1, 'rgba(170,215,255,0)');
      ctx.strokeStyle = tg;
      ctx.lineWidth = r * 0.9;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 90 * U); ctx.stroke();
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
      g.addColorStop(0, 'rgba(235,246,255,0.95)');
      g.addColorStop(0.25, 'rgba(170,220,255,0.5)');
      g.addColorStop(1, 'rgba(120,180,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r * 5, 0, TAU); ctx.fill();
      dot(x, y, r, '255,255,255', 1);
      ctx.restore();
    }
    // 树顶闪光（光球到达树顶）
    if (STATE.apexFlash > 0) {
      const a = STATE.apexFlash;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const r = T.h * 0.16 * (1 + (1 - a) * 1.8);
      const g = ctx.createRadialGradient(T.cx, T.apexY, 0, T.cx, T.apexY, r);
      g.addColorStop(0, 'rgba(235,246,255,' + (0.75 * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(150,205,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(T.cx, T.apexY, r, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  // 树干：从雪地里长出来的暖棕色主干，上细下粗、顶部渐隐融进树冠粒子
  function drawTrunk(prog, alpha) {
    if (prog <= 0.6 || alpha <= 0.01) return;
    const T = L.tree;
    const grow = clamp((prog - 0.6) / 0.3, 0, 1);        // 树冠快长完时，树干从雪地里向上长出
    const eGrow = grow * grow * (3 - 2 * grow);
    const trunkH = T.h * 0.30 * eGrow;                   // 露出的主干高度（约树高 3 成）
    if (trunkH < 2) return;
    const baseW = T.rx * 0.115;                          // 底部半宽
    const topW = T.rx * 0.032;                           // 顶部半宽（伸进树冠）
    const y0 = T.baseY + 4;                              // 根部（略埋进雪里）
    const y1 = y0 - trunkH;

    ctx.save();

    // 树干后方的暖色光晕
    ctx.globalCompositeOperation = 'lighter';
    const ag = ctx.createRadialGradient(T.cx, y0 - trunkH * 0.35, 0, T.cx, y0 - trunkH * 0.35, trunkH * 0.7);
    ag.addColorStop(0, 'rgba(255,170,90,' + (0.13 * alpha).toFixed(3) + ')');
    ag.addColorStop(1, 'rgba(255,150,70,0)');
    ctx.fillStyle = ag;
    ctx.beginPath(); ctx.ellipse(T.cx, y0 - trunkH * 0.35, baseW * 2.6, trunkH * 0.7, 0, 0, TAU); ctx.fill();

    // 树干轮廓（上细下粗，根部略外扩）
    function trunkPath() {
      ctx.beginPath();
      ctx.moveTo(T.cx - baseW * 1.12, y0);
      ctx.bezierCurveTo(T.cx - baseW * 0.82, y0 - trunkH * 0.18, T.cx - baseW * 0.6, y0 - trunkH * 0.5, T.cx - topW, y1);
      ctx.lineTo(T.cx + topW, y1);
      ctx.bezierCurveTo(T.cx + baseW * 0.6, y0 - trunkH * 0.5, T.cx + baseW * 0.82, y0 - trunkH * 0.18, T.cx + baseW * 1.12, y0);
      ctx.closePath();
    }

    // 树干本体：用竖向 alpha 渐变，顶部透明、自然融进树冠粒子
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    const vg = ctx.createLinearGradient(0, y1, 0, y0);
    vg.addColorStop(0, 'rgba(76,48,32,0)');
    vg.addColorStop(0.26, 'rgba(76,48,32,0.88)');
    vg.addColorStop(0.62, 'rgba(66,42,28,1)');
    vg.addColorStop(1, 'rgba(38,24,22,1)');
    ctx.fillStyle = vg;
    trunkPath();
    ctx.fill();

    // 圆润的明暗：左侧暖光照亮、右侧月光冷边（裁切在树干内部）
    ctx.save();
    trunkPath();
    ctx.clip();
    const hg = ctx.createLinearGradient(T.cx - baseW * 1.1, 0, T.cx + baseW * 1.1, 0);
    hg.addColorStop(0, 'rgba(8, 8, 16, 0.62)');
    hg.addColorStop(0.26, 'rgba(255, 196, 128, 0.14)');
    hg.addColorStop(0.5, 'rgba(255, 208, 146, 0.30)');
    hg.addColorStop(0.72, 'rgba(70, 44, 30, 0.22)');
    hg.addColorStop(1, 'rgba(8, 10, 24, 0.68)');
    ctx.fillStyle = hg;
    ctx.fillRect(T.cx - baseW * 1.3, y1, baseW * 2.6, trunkH);

    // 弯曲的树皮纹路（只画在下半段，顶部随渐变隐去）
    ctx.strokeStyle = 'rgba(26, 15, 16, 0.42)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const h = hash01(i * 3.3 + 5.1);
      const h2 = hash01(i * 7.7 + 2.3);
      const bx = T.cx + (h - 0.5) * baseW * 1.25;
      ctx.lineWidth = Math.max(1, baseW * (0.055 + h2 * 0.05));
      ctx.beginPath();
      ctx.moveTo(bx, y0);
      ctx.bezierCurveTo(
        bx + (h - 0.5) * baseW * 0.5 + (h2 - 0.5) * baseW * 0.3, y0 - trunkH * 0.2,
        bx + (h2 - 0.5) * baseW * 0.6, y0 - trunkH * 0.45,
        bx + (h - 0.5) * topW * 1.5, y0 - trunkH * 0.78
      );
      ctx.stroke();
    }
    // 一个小树结
    const ky = y0 - trunkH * 0.42;
    const kx = T.cx + baseW * 0.24;
    ctx.strokeStyle = 'rgba(24, 14, 15, 0.5)';
    ctx.lineWidth = Math.max(1, baseW * 0.06);
    ctx.beginPath(); ctx.ellipse(kx, ky, baseW * 0.2, baseW * 0.28, 0.2, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(20, 12, 13, 0.35)';
    ctx.beginPath(); ctx.ellipse(kx, ky, baseW * 0.1, baseW * 0.15, 0.2, 0, TAU); ctx.fill();
    ctx.restore();

    // 根部积雪（盖住树干最底下一截）
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(214, 228, 252, 0.86)';
    ctx.beginPath(); ctx.ellipse(T.cx - baseW * 0.55, y0 + 1, baseW * 1.0, baseW * 0.34, -0.08, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(206, 222, 250, 0.82)';
    ctx.beginPath(); ctx.ellipse(T.cx + baseW * 0.62, y0 + 2, baseW * 0.86, baseW * 0.3, 0.06, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath(); ctx.ellipse(T.cx - baseW * 0.66, y0 - baseW * 0.1, baseW * 0.52, baseW * 0.15, -0.1, 0, TAU); ctx.fill();

    ctx.restore();
  }

  function drawTree() {
    const T = L.tree;
    const prog = STATE.treeProg, alpha = STATE.treeAlpha;
    drawBaseGlow();
    drawTrunk(prog, alpha);

    if (prog > 0 && alpha > 0.005) {
      const edge = prog * 1.06 + 0.015;       // 生长前沿：只有 t <= edge 的部分已经长出来
      const U = clamp(T.h / 580, 0.65, 1.4);
      const breathe = 0.92 + 0.08 * Math.sin(time * 1.25);   // 整棵树轻轻呼吸
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // 0) 树体内部柔光：让粒子树看起来有体积、有光晕
      const auraY = T.baseY - T.h * 0.34;
      const aura = ctx.createRadialGradient(T.cx, auraY, 0, T.cx, auraY, T.h * 0.62);
      aura.addColorStop(0, 'rgba(110,170,255,' + (0.20 * prog * alpha).toFixed(3) + ')');
      aura.addColorStop(0.55, 'rgba(70,120,230,' + (0.09 * prog * alpha).toFixed(3) + ')');
      aura.addColorStop(1, 'rgba(40,80,200,0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.ellipse(T.cx, auraY, T.rx * 1.22, T.h * 0.56, 0, 0, TAU); ctx.fill();

      // 1) 树身星点粒子（含大光斑与十字亮星）
      for (let i = 0; i < treePts.length; i++) {
        const p = treePts[i];
        if (p.t > edge) continue;
        const vis = clamp((edge - p.t) / 0.05, 0, 1) * alpha;
        const rad = coneRadius(p.t) * p.rho;
        const x = T.cx + Math.cos(p.ang) * rad;
        const y = T.apexY + p.t * T.h;
        const front = 0.5 + 0.5 * Math.sin(p.ang);
        const tw = 0.55 + 0.45 * Math.sin(time * p.sp + p.ph);
        const nearEdge = p.t > edge - 0.10;
        let a = vis * (0.28 + 0.52 * front) * (0.5 + 0.5 * tw) * p.a * breathe * (p.lum || 1);
        let r = p.size * U * (0.85 + 0.25 * front) * (p.tip ? 1.12 : 1);
        if (nearEdge) {
          const b = 1 - (edge - p.t) / 0.10;
          a *= 1 + b * 1.6;
          r *= 1 + b * 0.5;
        }
        if (p.tip) a *= 1.22;          // 枝梢更亮，轮廓更清晰
        if (p.bokeh) {
          // 虚化的大光斑：让树有前后景深
          dot(x, y, r * 4.6, p.rgb, Math.min(1, a * 0.22));
          dot(x, y, r * 1.9, p.rgb, Math.min(1, a * 0.5));
          continue;
        }
        dot(x, y, r + 1.8, '130,190,255', Math.min(1, a * 0.42));
        dot(x, y, r, p.rgb, Math.min(1, a));
        if (p.spark && (tw > 0.35 || nearEdge)) {
          drawGlint(x, y, r * (2.2 + tw * 1.9), Math.min(1, a * (0.55 + 0.35 * tw)), '236,246,255');
        }
      }

      // 2) 螺旋灯带
      drawRibbons(prog, alpha, U);
      // 3) 挂饰与小图标
      drawOrnaments(prog, alpha, U);
      // 3.5) 从树顶螺旋往下挂的暖光小彩灯（画在挂饰之上，更醒目）
      drawWarmLights(prog, alpha, U);
      // 4) 树底光环与彗星
      drawGroundRings(prog, alpha, U);
      // 5) 树顶星星
      if (STATE.starPop > 0) drawTopperStar(T, STATE.starPop, alpha, U);

      // 6) 树周围缓缓上浮的光尘
      if (prog > 0.2) {
        for (let i = 0; i < dustPts.length; i++) {
          const p = dustPts[i];
          const tt = (p.t + time * p.up) % 1;
          if (tt > edge) continue;
          // 边上升边绕着树盘旋
          const swirl = p.ang + time * 0.28 + tt * 2.0;
          const x = T.cx + Math.cos(swirl) * coneRadius(tt) * p.rad;
          const y = T.apexY + tt * T.h + Math.sin(time * p.sp + p.ph) * 7 * U;
          const a = alpha * 0.62 * (0.35 + 0.65 * Math.pow(Math.sin(time * 1.7 + p.ph), 2));
          dot(x, y, p.size * U + 1.8, '140,195,255', a * 0.35);
          dot(x, y, p.size * U, '220,238,255', a);
        }
      }
      ctx.restore();
    }

    drawStream();
    drawBurstPts();
  }

  /* =========================================================
   * 七点四、结尾光束：从树顶星星落下一道光束到地面（落到两个小人所在位置）
   * ========================================================= */
  function drawBeam() {
    const bu = STATE.beamU, age = STATE.beamAge;
    if (bu < 0) return;
    const T = L.tree, f = L.figures;
    const U = clamp(T.h / 580, 0.65, 1.4);
    // 起点：树顶星星中心；终点：两个小人脚下的雪地
    const sx = T.cx, sy = T.apexY - T.h * 0.015;
    const tx = f.x, ty = f.y - f.s * 0.04;
    const dx = tx - sx, dy = ty - sy;
    const cxp = sx + dx * 0.55, cyp = sy + dy * 0.10;

    function bp(u) {
      const v = 1 - u;
      return {
        x: v * v * sx + 2 * v * u * cxp + u * u * tx,
        y: v * v * sy + 2 * v * u * cyp + u * u * ty
      };
    }

    const uHead = Math.min(1, bu);
    const landed = age >= 0;
    const fade = landed ? clamp(1 - age / 0.5, 0, 1) : 1;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // ---- 光束本体：从头部往回拖出的三层流光尾迹 ----
    if (fade > 0.01) {
      const trailLen = Math.min(0.42, uHead * 0.9 + 0.05);
      const u0 = Math.max(0, uHead - trailLen);
      const segs = 26;
      let prev = bp(u0);
      for (let i = 1; i <= segs; i++) {
        const u = u0 + (uHead - u0) * (i / segs);
        const p = bp(u);
        const k = i / segs;                              // 0 = 尾端，1 = 头部
        const a = Math.pow(k, 1.6) * fade;
        // 外圈柔光
        ctx.strokeStyle = 'rgba(110,180,255,' + (0.22 * a).toFixed(3) + ')';
        ctx.lineWidth = (26 * k + 4) * U;
        ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        // 中层光柱
        ctx.strokeStyle = 'rgba(175,225,255,' + (0.55 * a).toFixed(3) + ')';
        ctx.lineWidth = (8 * k + 1.5) * U;
        ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        // 亮芯
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.95 * a).toFixed(3) + ')';
        ctx.lineWidth = (2.4 * k + 0.7) * U;
        ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        prev = p;
      }
      // 光束沿途洒落的星尘小光点
      const flick = Math.floor(time * 10);
      for (let i = 0; i < 22; i++) {
        const u = u0 + (uHead - u0) * hash01(i * 3.7 + flick * 1.7);
        if (u <= 0.02 || u > uHead) continue;
        const p = bp(u);
        const h = hash01(i * 5.3 + 2.1);
        const k = (u - u0) / (uHead - u0 + 0.001);
        const a = fade * Math.pow(k, 1.5) * (0.4 + 0.6 * h);
        const ox = (h - 0.5) * 22 * U;
        const oy = (hash01(i * 7.1) - 0.5) * 14 * U;
        const r = (0.7 + h * 1.4) * U;
        dot(p.x + ox, p.y + oy, r + 1.6, '130,190,255', a * 0.4);
        dot(p.x + ox, p.y + oy, r, '240,248,255', a);
      }
    }

    // ---- 光束头部：明亮光球 + 十字星芒 + 光晕 ----
    if (!landed) {
      const hp = bp(uHead);
      const pulse = 0.85 + 0.25 * Math.sin(time * 16);
      const r = 7.5 * U * pulse;
      const g = ctx.createRadialGradient(hp.x, hp.y, 0, hp.x, hp.y, r * 4.5);
      g.addColorStop(0, 'rgba(255,255,255,0.98)');
      g.addColorStop(0.25, 'rgba(185,228,255,0.7)');
      g.addColorStop(1, 'rgba(120,180,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(hp.x, hp.y, r * 4.5, 0, TAU); ctx.fill();
      drawGlint(hp.x, hp.y, r * 3.0, 0.9, '240,248,255');
      drawGlint(hp.x, hp.y, r * 1.8, 0.8, '255,255,255');
      dot(hp.x, hp.y, r, '255,255,255', 1);
    }

    // ---- 刚离开星星时的闪光 ----
    if (!landed && uHead < 0.25) {
      const a = 1 - uHead / 0.25;
      const gr = T.h * 0.085 * (1 + (1 - a) * 1.2);
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, gr);
      g.addColorStop(0, 'rgba(235,246,255,' + (0.75 * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(150,205,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, gr, 0, TAU); ctx.fill();
    }

    // ---- 落到地面：闪光 + 两圈向外扩散的雪地涟漪 ----
    if (landed && age < 1.3) {
      if (age < 0.45) {
        const a = 1 - age / 0.45;
        const gr = f.s * (1.2 + age * 2.2);
        const g = ctx.createRadialGradient(tx, ty, 0, tx, ty, gr);
        g.addColorStop(0, 'rgba(255,255,255,' + (0.95 * a).toFixed(3) + ')');
        g.addColorStop(0.35, 'rgba(185,228,255,' + (0.55 * a).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(120,180,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(tx, ty, gr, gr * 0.42, 0, 0, TAU); ctx.fill();
      }
      for (let ri = 0; ri < 2; ri++) {
        const au = age - ri * 0.14;
        if (au < 0 || au > 0.85) continue;
        const k = au / 0.85;
        const rx = f.s * (0.45 + k * 3.2);
        const a = (1 - k) * 0.8;
        ctx.strokeStyle = 'rgba(214,238,255,' + a.toFixed(3) + ')';
        ctx.lineWidth = (2.2 - k * 1.4) * U;
        ctx.beginPath(); ctx.ellipse(tx, ty, rx, rx * 0.32, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(130,190,255,' + (a * 0.4).toFixed(3) + ')';
        ctx.lineWidth = (6 - k * 4) * U;
        ctx.beginPath(); ctx.ellipse(tx, ty, rx, rx * 0.32, 0, 0, TAU); ctx.stroke();
      }
    }

    ctx.restore();
  }

  /* =========================================================
   * 七点五、结尾的两个小人：背对镜头、手牵手抬头看树（像视频里那样最后现身）
   * ========================================================= */
  function drawFigures(alpha) {
    if (alpha <= 0.005) return;
    const f = L.figures;
    const s = f.s;
    const bob = Math.sin(time * 1.15) * s * 0.016;        // 轻轻呼吸/晃动
    const x = f.x, y = f.y + bob;

    // 现身瞬间的柔和白色光晕
    if (alpha < 0.995) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const ga = (1 - alpha) * 0.55;
      const gr = s * 1.25;
      const gg = ctx.createRadialGradient(x, y - s * 0.45, 0, x, y - s * 0.45, gr);
      gg.addColorStop(0, 'rgba(214,234,255,' + ga.toFixed(3) + ')');
      gg.addColorStop(1, 'rgba(160,205,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(x, y - s * 0.45, gr, 0, TAU); ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    // 现身的缩放弹入（从地面长出来）
    const sc = 0.85 + 0.15 * easeOutCubic(alpha);
    ctx.translate(x, f.y);
    ctx.scale(sc, sc);
    ctx.translate(-x, -f.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 地面阴影
    ctx.fillStyle = 'rgba(4, 8, 26, 0.5)';
    ctx.beginPath(); ctx.ellipse(x, f.y + s * 0.02, s * 0.62, s * 0.12, 0, 0, TAU); ctx.fill();

    const OUT = 'rgba(248, 244, 236, 0.88)';             // 奶白色描边（夜景里的贴纸光边）
    const lw = Math.max(1, s * 0.018);

    // ===== 左边男生：藏青大衣 + 米色围巾 + 深色圆帽（头向右歪，靠在女生头上） =====
    const lx = x - s * 0.235;
    let g = ctx.createLinearGradient(lx, y - s * 0.62, lx, y);
    g.addColorStop(0, '#26304c'); g.addColorStop(1, '#121a30');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(lx - s * 0.16, y - s * 0.58);
    ctx.quadraticCurveTo(lx - s * 0.20, y - s * 0.30, lx - s * 0.19, y - s * 0.03);
    ctx.lineTo(lx + s * 0.15, y - s * 0.03);
    ctx.quadraticCurveTo(lx + s * 0.17, y - s * 0.30, lx + s * 0.16, y - s * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.stroke();

    // 米色围巾（绕颈一圈 + 一条垂在左边）
    ctx.fillStyle = '#f1e2c2';
    ctx.beginPath();
    ctx.moveTo(lx - s * 0.14, y - s * 0.62);
    ctx.quadraticCurveTo(lx, y - s * 0.56, lx + s * 0.14, y - s * 0.62);
    ctx.quadraticCurveTo(lx + s * 0.13, y - s * 0.52, lx, y - s * 0.51);
    ctx.quadraticCurveTo(lx - s * 0.13, y - s * 0.52, lx - s * 0.14, y - s * 0.62);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(lx - s * 0.13, y - s * 0.58);
    ctx.quadraticCurveTo(lx - s * 0.19, y - s * 0.44, lx - s * 0.17, y - s * 0.26);
    ctx.lineTo(lx - s * 0.07, y - s * 0.27);
    ctx.quadraticCurveTo(lx - s * 0.08, y - s * 0.44, lx - s * 0.05, y - s * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,250,240,0.7)'; ctx.lineWidth = lw * 0.75; ctx.stroke();

    // 男生左臂自然垂下
    ctx.strokeStyle = '#1a2138'; ctx.lineWidth = s * 0.075;
    ctx.beginPath();
    ctx.moveTo(lx - s * 0.13, y - s * 0.55);
    ctx.quadraticCurveTo(lx - s * 0.21, y - s * 0.43, lx - s * 0.18, y - s * 0.31);
    ctx.stroke();
    ctx.strokeStyle = OUT; ctx.lineWidth = lw * 0.8;
    ctx.beginPath();
    ctx.moveTo(lx - s * 0.18, y - s * 0.56);
    ctx.quadraticCurveTo(lx - s * 0.26, y - s * 0.43, lx - s * 0.23, y - s * 0.31);
    ctx.stroke();

    // 男生头部：向右歪，轻轻靠在女生头顶（先画，随后女生帽子压在前面形成依偎感）
    const boyTilt = 0.28 + Math.sin(time * 1.1) * 0.015;
    ctx.save();
    ctx.translate(x - s * 0.185, y - s * 0.80);
    ctx.rotate(boyTilt);
    ctx.fillStyle = '#1b2030';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.142, 0, TAU); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.stroke();
    ctx.strokeStyle = 'rgba(122, 138, 186, 0.55)'; ctx.lineWidth = lw * 0.9;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.098, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
    ctx.restore();

    // ===== 右边女生：深莓红长外套 + 粉色毛球帽（身体微向左倾，头靠在男生肩上） =====
    const rx = x + s * 0.20;
    g = ctx.createLinearGradient(rx, y - s * 0.66, rx, y);
    g.addColorStop(0, '#5c2b46'); g.addColorStop(0.6, '#43203a'); g.addColorStop(1, '#291326');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.09, y - s * 0.60);
    ctx.quadraticCurveTo(x + s * 0.02, y - s * 0.34, rx - s * 0.24, y - s * 0.03);
    ctx.lineTo(rx + s * 0.20, y - s * 0.03);
    ctx.quadraticCurveTo(rx + s * 0.16, y - s * 0.32, x + s * 0.14, y - s * 0.60);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.stroke();
    // 大衣中缝
    ctx.strokeStyle = 'rgba(255, 225, 235, 0.26)'; ctx.lineWidth = lw * 0.8;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.03, y - s * 0.56);
    ctx.quadraticCurveTo(rx - s * 0.02, y - s * 0.30, rx + s * 0.02, y - s * 0.05);
    ctx.stroke();

    // 女生头部：向左歪，靠在男生右肩上；粉色毛球帽画在最前面，完整可见
    const girlTilt = -0.28 - Math.sin(time * 1.1) * 0.015;
    ctx.save();
    ctx.translate(x + s * 0.015, y - s * 0.70);
    ctx.rotate(girlTilt);
    // 头（背面）
    ctx.fillStyle = '#2a1b28';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.132, 0, TAU); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.stroke();
    // 粉色毛线帽
    ctx.fillStyle = '#f08aa8';
    ctx.beginPath();
    ctx.arc(0, -s * 0.04, s * 0.156, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(s * 0.12, -s * 0.012, 0, -s * 0.02);
    ctx.quadraticCurveTo(-s * 0.12, -s * 0.012, -s * 0.149, -s * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = lw * 0.85; ctx.stroke();
    // 白色帽檐
    ctx.strokeStyle = '#fff1f5'; ctx.lineWidth = s * 0.05;
    ctx.beginPath(); ctx.arc(0, -s * 0.02, s * 0.132, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    // 白色毛球
    ctx.fillStyle = '#fff6f8';
    ctx.beginPath(); ctx.arc(-s * 0.01, -s * 0.235, s * 0.064, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,230,0.7)'; ctx.lineWidth = lw * 0.6; ctx.stroke();
    ctx.restore();

    // ===== 两人在中间牵着手 =====
    const hx = x - s * 0.02, hy = y - s * 0.405;
    ctx.strokeStyle = '#1b2239'; ctx.lineWidth = s * 0.07;
    ctx.beginPath();
    ctx.moveTo(lx + s * 0.14, y - s * 0.55);
    ctx.quadraticCurveTo(lx + s * 0.21, y - s * 0.44, hx - s * 0.02, hy);
    ctx.stroke();
    ctx.strokeStyle = '#3c1c32'; ctx.lineWidth = s * 0.07;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.06, y - s * 0.55);
    ctx.quadraticCurveTo(x - s * 0.08, y - s * 0.46, hx + s * 0.02, hy);
    ctx.stroke();
    // 牵着的小手
    ctx.fillStyle = '#f4ddc8';
    ctx.beginPath(); ctx.arc(hx, hy, s * 0.045, 0, TAU); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = lw * 0.9; ctx.stroke();

    ctx.restore();
  }

  // 两个小人现身前的魔法星火
  function spawnFigureMagic() {
    const f = L.figures;
    spawnBurstPts(f.x, f.y - f.s * 0.45, IS_MOBILE ? 26 : 46,
      { radial: true, vx: 0, vy: -30, grav: -10, minLife: 0.6, maxLife: 1.3 });
  }

  /* =========================================================
   * 八、右侧手写体：Merry Christmas（星尘粒子拼字 + 书写揭示）
   * ========================================================= */
  let merry = null;
  const MERRY_FONT_FAMILY = '"Brush Script MT","Segoe Script","Snell Roundhand","Apple Chancery","Dancing Script",cursive';

  function buildMerry() {
    if (!L) return;
    const maxW = L.merry.maxW;
    let fs = L.merry.fs;
    const mc = document.createElement('canvas').getContext('2d');
    let font = 'italic 400 ' + fs + 'px ' + MERRY_FONT_FAMILY;
    mc.font = font;
    let tw = mc.measureText('Merry Christmas').width;
    if (tw > maxW) {
      fs = Math.floor(fs * maxW / tw);
      font = 'italic 400 ' + fs + 'px ' + MERRY_FONT_FAMILY;
      mc.font = font;
      tw = mc.measureText('Merry Christmas').width;
    }
    const pad = Math.ceil(fs * 0.6);
    const cw = Math.ceil(tw + pad * 2);
    const ch = Math.ceil(fs * 1.7);
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.font = font;
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.fillStyle = '#fff';
    const baseline = Math.round(fs * 1.15);
    g.fillText('Merry Christmas', pad, baseline);
    const data = g.getImageData(0, 0, cw, ch).data;
    const step = Math.max(2, Math.round(fs / 24));
    const pts = [];
    for (let y = 0; y < ch; y += step) {
      for (let x = 0; x < cw; x += step) {
        if (data[(y * cw + x) * 4 + 3] > 110) pts.push(x - pad, y - baseline);
      }
    }
    // 抽稀：避免粒子过多拖慢手机
    const maxPts = IS_MOBILE ? 420 : 850;
    let sel = pts;
    const total = pts.length / 2;
    if (total > maxPts) {
      sel = [];
      const stride = total / maxPts;
      for (let i = 0; i < maxPts; i++) {
        const k = Math.floor(i * stride);
        sel.push(pts[k * 2], pts[k * 2 + 1]);
      }
    }
    merry = {
      fs: fs, font: font, tw: tw, pts: sel,
      scale: clamp(fs / 62, 0.7, 1.5)
    };
  }

  function drawMerry() {
    if (!merry) return;
    const ma = STATE.merryAlpha;
    if (ma <= 0.01) return;
    const R = STATE.merryReveal;
    if (R <= 0.002) return;
    const x0 = L.merry.cx - merry.tw / 2;
    const baseY = L.merry.cy + merry.fs * 0.30;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 标题后方的柔和蓝色光晕（呼吸明暗）
    const auraCy = baseY - merry.fs * 0.32;
    const auraA = ma * (0.55 + 0.2 * Math.sin(time * 1.4));
    const aura = ctx.createRadialGradient(L.merry.cx, auraCy, 0, L.merry.cx, auraCy, merry.tw * 0.62);
    aura.addColorStop(0, 'rgba(90,150,255,' + (0.17 * auraA).toFixed(3) + ')');
    aura.addColorStop(0.55, 'rgba(70,120,240,' + (0.08 * auraA).toFixed(3) + ')');
    aura.addColorStop(1, 'rgba(60,100,220,0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.ellipse(L.merry.cx, auraCy, merry.tw * 0.62, merry.fs * 1.18, 0, 0, TAU); ctx.fill();

    // 写完瞬间的爆闪强度（0~1 逐渐衰减）
    let burstFlash = 0;
    if (merryBurstAt > 0) {
      const bAge = time - merryBurstAt;
      if (bAge >= 0 && bAge < 0.7) burstFlash = 1 - bAge / 0.7;
    }

    // 手写体底纹：用矩形裁切实现从左到右“书写”效果
    // 填充改为 暖金 → 白 → 冰蓝 → 白 → 暖金 的丝带渐变，并叠加大范围辉光
    const rw = (merry.tw + 16) * R;
    if (rw > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0 - 8, baseY - merry.fs * 1.38, rw, merry.fs * 2.1);
      ctx.clip();
      ctx.font = merry.font;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.globalAlpha = ma;
      const tg = ctx.createLinearGradient(x0, 0, x0 + merry.tw, 0);
      tg.addColorStop(0, '#fff2d4');
      tg.addColorStop(0.26, '#ffffff');
      tg.addColorStop(0.52, '#bfe8ff');
      tg.addColorStop(0.76, '#ffffff');
      tg.addColorStop(1, '#ffe2ac');
      ctx.shadowColor = 'rgba(150,205,255,0.95)';
      ctx.shadowBlur = Math.max(10, merry.fs * 0.28);
      ctx.fillStyle = tg;
      ctx.fillText('Merry Christmas', x0, baseY);
      ctx.shadowBlur = 0;
      // 霓虹描边：外圈冰蓝柔边 + 内圈暖白亮边，让手写体像发光灯管一样有立体感
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(140,208,255,' + (0.38 + 0.4 * burstFlash).toFixed(3) + ')';
      ctx.lineWidth = Math.max(2.2, merry.fs * 0.06);
      ctx.strokeText('Merry Christmas', x0, baseY);
      ctx.strokeStyle = 'rgba(255,250,236,' + (0.5 + 0.4 * burstFlash).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, merry.fs * 0.024);
      ctx.strokeText('Merry Christmas', x0, baseY);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.3 + 0.4 * burstFlash).toFixed(3) + ')';
      ctx.fillText('Merry Christmas', x0, baseY);
      ctx.restore();
    }

    // 星尘粒子：沿着字形闪烁（写完后再有一道流光缓缓扫过）
    const pts = merry.pts, n = pts.length / 2, sc = merry.scale;
    const lim = merry.tw * R + 10;
    const sweepX = x0 + (((time * 0.45) % 1.55) - 0.22) * merry.tw * 1.15;
    for (let i = 0; i < n; i++) {
      const rel = pts[i * 2];
      if (rel > lim) continue;
      const px = x0 + rel, py = baseY + pts[i * 2 + 1];
      const edge = clamp(1 - (lim - rel) / (merry.tw * 0.10), 0, 1);
      const tw = 0.55 + 0.45 * Math.sin(time * (2.2 + (i % 7) * 0.35) + i * 1.7);
      const shimmer = Math.max(0, 1 - Math.abs(px - sweepX) / (merry.tw * 0.17));
      const a = Math.min(1, ma * (0.36 + 0.55 * tw) * (0.7 + 0.55 * edge) * (1 + shimmer * 0.85));
      const r = (0.7 + ((i * 7) % 5) * 0.16) * sc * (1 + 0.5 * edge * tw + shimmer * 0.45);
      dot(px, py, r + 1.8, '140,195,255', a * 0.3);
      const pick = i % 13;
      const rgb = pick === 0 ? '255,232,184' : (pick === 1 ? '178,222,255' : (pick === 2 ? '255,246,225' : '255,255,255'));
      dot(px, py, r, rgb, a);
      if (i % 17 === 0 && (tw > 0.4 || shimmer > 0.3)) {
        drawGlint(px, py, r * (2.2 + tw * 1.8), Math.min(1, a * 0.8), '236,246,255');
        dot(px, py, r * 0.7, '255,250,235', Math.min(1, a * 0.9));
      }
    }

    // 书写中：还没写到的位置先飘来一些“预告星火”，像被笔尖吸过去一样
    if (R < 0.995) {
      for (let i = 0; i < n; i += 21) {
        const rel = pts[i * 2];
        if (rel <= lim || rel > lim + merry.tw * 0.12) continue;
        const k = 1 - (rel - lim) / (merry.tw * 0.12);
        const px = x0 + rel, py = baseY + pts[i * 2 + 1];
        const h = hash01(i * 3.1 + 0.7);
        const ox = Math.sin(time * 3 + i) * merry.fs * 0.45 * k;
        const oy = -merry.fs * 0.55 * (1 - k) + Math.cos(time * 2.3 + i) * merry.fs * 0.12 * k;
        dot(px + ox, py + oy, (0.8 + h) * sc * k, '190,228,255', ma * 0.55 * k);
        dot(px + ox, py + oy, (0.5 + h * 0.6) * sc * k, '255,255,255', ma * 0.75 * k);
      }
    }

    // 标题上的三颗大星芒（会明暗闪烁）
    const starPts = [[0.045, -0.34, 1.05], [0.50, -0.74, 2.35], [0.955, -0.24, 3.65]];
    if (R > 0.5) {
      for (let si = 0; si < starPts.length; si++) {
        const sp = starPts[si];
        const sx = x0 + merry.tw * sp[0];
        const sy = baseY + merry.fs * sp[1];
        const flare = Math.pow(Math.max(0, Math.sin(time * 1.6 + sp[2])), 5);
        const aS = ma * clamp((R - 0.5) / 0.3, 0, 1) * (0.45 + 0.55 * flare);
        const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, merry.fs * (0.18 + flare * 0.14));
        halo.addColorStop(0, 'rgba(255,248,225,' + (0.5 * aS).toFixed(3) + ')');
        halo.addColorStop(1, 'rgba(160,210,255,0)');
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(sx, sy, merry.fs * (0.18 + flare * 0.14), 0, TAU); ctx.fill();
        drawGlint(sx, sy, merry.fs * (0.18 + flare * 0.30), aS, '232,245,255');
        drawGlint(sx, sy, merry.fs * (0.12 + flare * 0.20), aS * 0.9, '255,238,205');
        dot(sx, sy, merry.fs * (0.04 + flare * 0.035), '255,255,255', aS);
      }
    }
    // 标题周围漂浮的细碎星尘
    for (let i = 0; i < 9; i++) {
      const h = hash01(i * 4.3 + 2.2);
      const fx2 = x0 + merry.tw * (0.06 + hash01(i * 7.1 + 1.3) * 0.92);
      const fy2 = baseY - merry.fs * (0.18 + h * 0.72) + Math.sin(time * (0.8 + h) + i * 1.7) * merry.fs * 0.09;
      const tw2 = 0.5 + 0.5 * Math.sin(time * (2.1 + h * 1.8) + i * 2.3);
      dot(fx2, fy2, (0.9 + h * 1.2) * sc, i % 3 === 0 ? '255,236,200' : '210,232,255', ma * (0.22 + 0.5 * tw2));
    }

    // 书写中的笔尖：竖向柔光光幕 + 光球 + 旋转星芒 + 绕飞的小星火
    if (R < 0.995) {
      const hx = x0 + merry.tw * R, hy = baseY - merry.fs * 0.32;
      // 竖向柔和光幕（像光笔划过夜空留下的光帘）
      ctx.save();
      ctx.translate(hx, hy);
      ctx.scale(0.42, 1.3);
      const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, merry.fs * 1.05);
      bg.addColorStop(0, 'rgba(214,238,255,' + (0.55 * ma).toFixed(3) + ')');
      bg.addColorStop(0.45, 'rgba(140,200,255,' + (0.22 * ma).toFixed(3) + ')');
      bg.addColorStop(1, 'rgba(100,160,255,0)');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(0, 0, merry.fs * 1.05, 0, TAU); ctx.fill();
      ctx.restore();
      // 光球
      const rr = merry.fs * 0.075 * (0.85 + 0.3 * Math.sin(time * 16));
      const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, rr * 5.2);
      g.addColorStop(0, 'rgba(255,255,255,0.98)');
      g.addColorStop(0.3, 'rgba(170,220,255,0.58)');
      g.addColorStop(1, 'rgba(120,180,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(hx, hy, rr * 5.2, 0, TAU); ctx.fill();
      // 双色旋转星芒
      drawGlint(hx, hy, merry.fs * 0.42 * (0.8 + 0.3 * Math.sin(time * 18)), 0.9 * ma, '236,246,255');
      drawGlint(hx, hy, merry.fs * 0.28 * (0.8 + 0.3 * Math.cos(time * 18)), 0.8 * ma, '255,238,205');
      // 两颗绕笔尖旋转的小星火
      for (let k = 0; k < 2; k++) {
        const ang = time * 5.2 + k * Math.PI;
        const ox = Math.cos(ang) * merry.fs * 0.22;
        const oy = Math.sin(ang) * merry.fs * 0.16;
        dot(hx + ox, hy + oy, 4.2 * sc, '150,205,255', 0.3 * ma);
        dot(hx + ox, hy + oy, 1.8 * sc, '255,255,255', 0.9 * ma);
      }
    }

    // 刚写完的瞬间：扩散光环 + 放射星芒 + 中心爆闪
    if (merryBurstAt > 0) {
      const bAge = time - merryBurstAt;
      if (bAge >= 0 && bAge < 1.35) {
        const k = bAge / 1.35;
        const fadeB = (1 - k) * (1 - k);
        const tcx = L.merry.cx, tcy = baseY - merry.fs * 0.32;
        // 向外扩散的光环
        const rx = merry.tw * (0.16 + k * 0.44);
        ctx.save();
        ctx.strokeStyle = 'rgba(214,238,255,' + (0.85 * fadeB).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.2, merry.fs * 0.075 * (1 - k) + 0.6);
        ctx.beginPath(); ctx.ellipse(tcx, tcy, rx, rx * 0.34, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(140,200,255,' + (0.35 * fadeB).toFixed(3) + ')';
        ctx.lineWidth = merry.fs * 0.16 * (1 - k) + 1;
        ctx.beginPath(); ctx.ellipse(tcx, tcy, rx, rx * 0.34, 0, 0, TAU); ctx.stroke();
        // 放射星芒
        const rn = 12;
        for (let i = 0; i < rn; i++) {
          const ang = (i / rn) * TAU + 0.2;
          const r0 = merry.tw * (0.07 + k * 0.10) * (0.6 + 0.4 * hash01(i * 2.3));
          const r1 = r0 + merry.tw * 0.16 * (0.5 + 0.5 * hash01(i * 4.1)) * Math.sin(Math.PI * Math.min(1, k * 1.25));
          ctx.strokeStyle = 'rgba(232,245,255,' + (0.7 * fadeB).toFixed(3) + ')';
          ctx.lineWidth = Math.max(1, 2.2 * (1 - k) * sc);
          ctx.beginPath();
          ctx.moveTo(tcx + Math.cos(ang) * r0, tcy + Math.sin(ang) * r0 * 0.45);
          ctx.lineTo(tcx + Math.cos(ang) * r1, tcy + Math.sin(ang) * r1 * 0.45);
          ctx.stroke();
        }
        // 中心爆闪
        const cf = Math.sin(Math.PI * Math.min(1, bAge / 0.9)) * 0.85;
        if (cf > 0.02) {
          const cg = ctx.createRadialGradient(tcx, tcy, 0, tcx, tcy, merry.tw * 0.44);
          cg.addColorStop(0, 'rgba(255,252,240,' + (0.5 * cf).toFixed(3) + ')');
          cg.addColorStop(0.5, 'rgba(170,220,255,' + (0.22 * cf).toFixed(3) + ')');
          cg.addColorStop(1, 'rgba(140,190,255,0)');
          ctx.fillStyle = cg;
          ctx.beginPath(); ctx.ellipse(tcx, tcy, merry.tw * 0.44, merry.fs * 1.1, 0, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
    }
    ctx.restore();

    // 副标题：两端星芒 + 暖白/冰蓝渐变文字 + 下方流光装饰线
    const sa = STATE.subAlpha;
    if (sa > 0.01) {
      const txt = '愿你岁岁平安，常欣喜';
      const fs = L.merry.subFs;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.font = '500 ' + fs + 'px "Microsoft YaHei","PingFang SC","Hiragino Sans GB",sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      const gap = fs * 0.46;
      const adv = [];
      let textW = 0;
      for (let i = 0; i < txt.length; i++) {
        const w = ctx.measureText(txt[i]).width;
        adv.push(w);
        textW += w + gap;
      }
      textW -= gap;
      const totalW = textW + fs * 2.8;
      const y = L.merry.subCy;

      // 文字：横向渐变（暖金 → 白 → 冰蓝 → 暖金）+ 逐字错峰从上方落下 + 呼吸闪烁
      const grad = ctx.createLinearGradient(L.merry.cx - totalW / 2, 0, L.merry.cx + totalW / 2, 0);
      grad.addColorStop(0, '#ffe8c4');
      grad.addColorStop(0.3, '#ffffff');
      grad.addColorStop(0.68, '#d6efff');
      grad.addColorStop(1, '#ffe0b0');
      ctx.shadowColor = 'rgba(130,185,255,0.88)';
      ctx.shadowBlur = Math.max(5, fs * 0.78);
      ctx.fillStyle = grad;
      let x = L.merry.cx - totalW / 2 + fs * 0.85;
      for (let i = 0; i < txt.length; i++) {
        const ca = clamp(sa * 1.55 - i * 0.055, 0, 1);      // 每个字依次出现
        const rise = (1 - easeOutCubic(ca)) * fs * 1.5;      // 从上方轻轻落到位置
        ctx.globalAlpha = ca * (0.8 + 0.2 * Math.sin(time * 2.4 + i * 1.35));
        ctx.fillText(txt[i], x + adv[i] / 2, y - rise);
        x += adv[i] + gap;
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;

      // 两端的小星星（代替原来的圆点，会一闪一闪）
      const ends = [L.merry.cx - totalW / 2 + fs * 0.62, L.merry.cx + totalW / 2 - fs * 0.62];
      for (let e = 0; e < 2; e++) {
        const flare = Math.pow(Math.max(0, Math.sin(time * 1.8 + e * 2.1)), 4);
        drawGlint(ends[e], y, fs * (0.78 + flare * 0.55), sa * (0.55 + 0.4 * flare), '236,246,255');
        drawGlint(ends[e], y, fs * (0.46 + flare * 0.3), sa * 0.5, '255,236,200');
        dot(ends[e], y, fs * (0.14 + flare * 0.08), '255,255,255', sa * (0.8 + 0.2 * flare));
      }

      // 下方的流光装饰线：细线向两边展开 + 中心小菱形 + 来回流动的光点
      const lineAlpha = sa * clamp((sa - 0.35) / 0.65, 0, 1);
      if (lineAlpha > 0.01) {
        const lineY = y + fs * 1.55;
        const half = totalW * 0.42;
        const lg = ctx.createLinearGradient(L.merry.cx - half, 0, L.merry.cx + half, 0);
        lg.addColorStop(0, 'rgba(180,215,255,0)');
        lg.addColorStop(0.5, 'rgba(222,240,255,' + (0.62 * lineAlpha).toFixed(3) + ')');
        lg.addColorStop(1, 'rgba(180,215,255,0)');
        ctx.strokeStyle = lg;
        ctx.lineWidth = Math.max(1, fs * 0.08);
        ctx.beginPath();
        ctx.moveTo(L.merry.cx - half * (0.35 + 0.65 * sa), lineY);
        ctx.lineTo(L.merry.cx + half * (0.35 + 0.65 * sa), lineY);
        ctx.stroke();
        // 中心小菱形
        const dm = fs * 0.22 * (0.72 + 0.28 * Math.sin(time * 2.2));
        ctx.fillStyle = 'rgba(236,246,255,' + (0.88 * lineAlpha).toFixed(3) + ')';
        ctx.save();
        ctx.translate(L.merry.cx, lineY);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-dm / 2, -dm / 2, dm, dm);
        ctx.restore();
        // 线上来回流动的光点
        for (let p = 0; p < 2; p++) {
          const pu = 0.5 + 0.42 * Math.sin(time * 1.1 + p * 2.6);
          const px2 = L.merry.cx + (pu - 0.5) * 2 * half;
          const tw3 = 0.5 + 0.5 * Math.sin(time * 3.1 + p * 1.7);
          dot(px2, lineY, fs * (0.14 + 0.08 * tw3), '255,255,255', lineAlpha * (0.55 + 0.4 * tw3));
          drawGlint(px2, lineY, fs * (0.38 + 0.22 * tw3), lineAlpha * (0.4 + 0.32 * tw3), '220,240,255');
        }
      }
      ctx.restore();
    }
  }

  /* =========================================================
   * 九、左上角代码面板（snowmail.js 打字机效果）
   * ========================================================= */
  const CODE_LINES = [
    { n: '01', segs: [['c', '// 北极邮局 · 圣诞特快']] },
    { n: '02', segs: [['k', 'const'], ['p', ' '], ['v', 'you'], ['p', ' = '], ['s', '"屏幕前的你"'], ['p', ';']] },
    { n: '03', segs: [] },
    { n: '04', segs: [['c', '// 今晚，驯鹿跑两趟']] },
    { n: '05', segs: [['v', 'deer'], ['m', '.take'], ['p', '('], ['s', '"你的烦恼"'], ['p', ');']] },
    { n: '06', segs: [['v', 'deer'], ['m', '.bring'], ['p', '('], ['s', '"满满的好运"'], ['p', ');']] },
    { n: '07', segs: [] },
    { n: '08', segs: [['c', '// 顺便给明天施个魔法']] },
    { n: '09', segs: [['v', 'alarm'], ['m', '.snooze'], ['p', '('], ['s', '"再睡五分钟"'], ['p', ');']] },
    { n: '10', segs: [['v', 'coffee'], ['m', '.add'], ['p', '('], ['s', '"双倍快乐"'], ['p', ');']] },
    { n: '11', segs: [['v', 'wallet'], ['m', '.fill'], ['p', '('], ['s', '"意外之财"'], ['p', ');']] },
    { n: '12', segs: [] },
    { n: '13', segs: [['v', 'stars'], ['m', '.wish'], ['p', '('], ['v', 'you'], ['p', ', '], ['s', '"所愿皆成"'], ['p', ');']] },
    { n: '14', segs: [['v', 'santa'], ['m', '.send'], ['p', '('], ['v', 'you'], ['p', ', '], ['s', '"圣诞快乐！"'], ['p', ');']] },
    { n: '15', segs: [['c', '// 已签收，快乐永久有效 '], ['h', '♡']] }
  ];

  const CHAR_T = 0.05;          // 每个字的打字间隔（秒）
  const PAUSE_T = 0.22;         // 一行打完后的停顿
  const BLANK_T = 0.3;          // 空行停顿
  const CODE_T0 = 0.45;         // 重建阶段开始后多久开始打第一行
  let CODE_SCHED = [], CODE_FULL = [], CODE_TOTAL_END = 0;
  const CODE_COLORS = {
    n: '#63739e', c: '#8ea3d0', k: '#ff8f7a', s: '#ffcf7a',
    v: '#e9f1ff', m: '#bcd9ff', p: '#aebbe0', h: '#ffa1c4'
  };
  let codeCounts = [], codeCursor = -1;   // 当前每行打到第几个字、光标所在行

  function initCode() {
    let acc = CODE_T0;
    CODE_SCHED = CODE_LINES.map(function (line) {
      let len = 0;
      for (let i = 0; i < line.segs.length; i++) len += line.segs[i][1].length;
      const dur = len === 0 ? BLANK_T : len * CHAR_T;
      const item = { start: acc, dur: dur, len: len };
      acc += dur + (len === 0 ? 0 : PAUSE_T);
      return item;
    });
    CODE_FULL = CODE_SCHED.map(function (s) { return s.len; });
    CODE_TOTAL_END = acc;
  }

  // 计算当前时刻代码面板每个字显示情况
  function computeCodeState() {
    let counts, cursor = -1;
    if (STATE.preview || STATE.dissolve > 0) {
      // 开场预览：左右两列代码都完整显示，开场画面更对称完整
      counts = CODE_FULL.slice();
      cursor = -1;
    } else if (STATE.buildT >= 0) {
      const T = STATE.buildT;
      counts = CODE_FULL.map(function (len, i) {
        const s = CODE_SCHED[i];
        if (T < s.start) return -1;
        if (len === 0) return 0;
        return Math.min(len, Math.floor((T - s.start) / CHAR_T) + 1);
      });
      if (T < CODE_TOTAL_END + 0.6) {
        for (let i = CODE_LINES.length - 1; i >= 0; i--) {
          if (T >= CODE_SCHED[i].start) { cursor = i; break; }
        }
      }
    } else {
      counts = CODE_FULL.map(function () { return -1; });
    }
    codeCounts = counts;
    codeCursor = cursor;
  }

  // 代码字符宽度估算：中文/全角/♡ 按 1.02em，英文数字按 0.61em，用来把两列代码摆进树两侧的空间
  function codeCharEm(ch) {
    return /[\u2e80-\u9fff\uff00-\uffef♡]/.test(ch) ? 1.02 : 0.61;
  }
  function codeLineEm(line) {
    let em = 2.55;                                  // 行号列宽
    for (let s = 0; s < line.segs.length; s++) {
      const txt = line.segs[s][1];
      for (let i = 0; i < txt.length; i++) em += codeCharEm(txt[i]);
    }
    return em;
  }

  // 直接在画布上绘制代码面板：左右两列，贴在圣诞树上半部分两侧
  // （渲染顺序排在圣诞树之前，树会盖在文字上，像在树背面）
  function drawCodePanel() {
    if (STATE.codeAlpha <= 0.01) return;
    const C = L.code;
    const xL = C.xL, xR = C.xR, y = C.y, fs = C.fs;
    const titleFs = fs * 1.22;
    const lineH = fs * 1.86;
    const noW = fs * 2.55;
    const split = C.split || 8;

    ctx.save();
    ctx.globalAlpha = STATE.codeAlpha;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.shadowColor = 'rgba(110,160,255,0.45)';
    ctx.shadowBlur = Math.max(2, fs * 0.55);

    // 左列顶部标题：snowmail.js + 装饰细线
    ctx.font = '700 ' + titleFs + 'px "Cascadia Mono", Consolas, "Courier New", "Microsoft YaHei", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('snowmail.js', xL, y + titleFs);
    const tw = ctx.measureText('snowmail.js').width;
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(186,204,238,0.55)';
    ctx.lineWidth = Math.max(1, fs * 0.08);
    ctx.beginPath();
    ctx.moveTo(xL + tw + fs * 0.75, y + titleFs * 0.66);
    ctx.lineTo(xL + tw + fs * 0.75 + fs * 3.1, y + titleFs * 0.66);
    ctx.stroke();

    // 右列顶部：一条对称的装饰细线 + 小星芒，视觉上与左列呼应
    const ry = y + titleFs * 0.68;
    ctx.strokeStyle = 'rgba(190,212,245,0.34)';
    ctx.lineWidth = Math.max(1, fs * 0.075);
    ctx.beginPath();
    ctx.moveTo(xR + fs * 1.5, ry);
    ctx.lineTo(xR + C.colW * 0.86, ry);
    ctx.stroke();
    drawGlint(xR + fs * 0.55, ry, fs * 1.15, 0.6 * STATE.codeAlpha, '226,242,255');

    // 代码行（01~08 在左列，09~15 在右列，首行基线对齐）
    ctx.font = '400 ' + fs + 'px "Cascadia Mono", Consolas, "SFMono-Regular", "Courier New", "Microsoft YaHei", monospace';
    const firstBase = y + titleFs * 1.55 + fs * 1.35;
    const blinkOn = (time * 1.1) % 1 < 0.58;
    for (let i = 0; i < CODE_LINES.length; i++) {
      const count = codeCounts[i] === undefined ? -1 : codeCounts[i];
      if (count < 0) continue;
      const line = CODE_LINES[i];
      const leftCol = i < split;
      const colX = leftCol ? xL : xR;
      const row = leftCol ? i : i - split;
      const by = firstBase + row * lineH;
      // 行号
      ctx.fillStyle = CODE_COLORS.n;
      ctx.fillText(line.n, colX, by);
      // 已打出的字符片段（按语法配色）
      let rem = count;
      let cx = colX + noW;
      for (let s = 0; s < line.segs.length && rem > 0; s++) {
        const txt = line.segs[s][1].slice(0, rem);
        if (!txt.length) break;
        ctx.fillStyle = CODE_COLORS[line.segs[s][0]] || '#e9f1ff';
        ctx.fillText(txt, cx, by);
        cx += ctx.measureText(txt).width;
        rem -= txt.length;
      }
      // 闪烁光标
      if (i === codeCursor && blinkOn) {
        const cw = Math.max(1.5, fs * 0.14), chh = fs * 1.05;
        ctx.fillStyle = '#ffd27a';
        ctx.shadowColor = 'rgba(255,210,122,0.85)';
        ctx.shadowBlur = fs * 0.55;
        ctx.fillRect(cx + fs * 0.08, by - fs * 0.82, cw, chh);
        ctx.shadowColor = 'rgba(110,160,255,0.45)';
        ctx.shadowBlur = Math.max(2, fs * 0.55);
      }
    }
    ctx.restore();
  }

  /* =========================================================
   * 十、时间轴状态计算 & 事件触发
   * ========================================================= */
  function updateFlags() {
    const t = time;
    if (t < PREVIEW_END) {
      // 开场预览：完整树 + 星星 + 完整 Merry Christmas + 代码前 6 行
      STATE.preview = true; STATE.dissolve = 0; STATE.buildT = -1;
      STATE.codeAlpha = 1;
      STATE.treeProg = 1; STATE.treeAlpha = 1; STATE.starPop = 1;
      STATE.merryReveal = 1; STATE.merryAlpha = 1; STATE.subAlpha = 1;
      STATE.streamAmt = 0; STATE.orbU = -1; STATE.apexFlash = 0;
      STATE.figAlpha = 1;                                        // 预览画面里两个小人已经在树下
      STATE.beamU = -1; STATE.beamAge = -1;
    } else if (t < RESET_END) {
      // 转场：快速淡出
      const k = (t - PREVIEW_END) / (RESET_END - PREVIEW_END);
      STATE.preview = false; STATE.dissolve = k; STATE.buildT = -1;
      STATE.codeAlpha = clamp(1 - k * 2.2, 0, 1);
      STATE.treeProg = 1; STATE.treeAlpha = clamp(1 - k * 1.9, 0, 1); STATE.starPop = 1;
      STATE.merryReveal = 1; STATE.merryAlpha = clamp(1 - k * 2.2, 0, 1);
      STATE.subAlpha = STATE.merryAlpha;
      STATE.streamAmt = 0; STATE.orbU = -1; STATE.apexFlash = 0;
      STATE.figAlpha = clamp(1 - k * 2.2, 0, 1);
      STATE.beamU = -1; STATE.beamAge = -1;
    } else {
      // 重建阶段
      const T = t - RESET_END;
      STATE.preview = false; STATE.dissolve = 0; STATE.buildT = T;
      STATE.codeAlpha = clamp(T / 0.35, 0, 1);
      // 粒子树从上往下生长：T 4.1 ~ 10.0
      STATE.treeProg = clamp((T - 4.1) / 5.9, 0, 1);
      STATE.treeAlpha = STATE.treeProg > 0 ? 1 : 0;
      // 顶部星星：T 14.4 弹出
      STATE.starPop = clamp((T - 14.4) / 0.6, 0, 1);
      // Merry Christmas：T 10.7 ~ 13.05 书写
      STATE.merryReveal = clamp((T - 10.7) / 2.35, 0, 1);
      STATE.merryAlpha = 1;
      // 副标题：T 13.1 淡入
      STATE.subAlpha = clamp((T - 13.1) / 0.6, 0, 1);
      // 上升光柱：T 1.45 淡入，T 11.4 前淡出
      const sIn = clamp((T - 1.45) / 0.7, 0, 1);
      const sOut = clamp((11.4 - T) / 1.4, 0, 1);
      STATE.streamAmt = Math.min(sIn, sOut);
      // 光球：T 3.4 ~ 4.2 从树底升到树顶
      STATE.orbU = (T >= 3.4 && T <= 4.35) ? clamp((T - 3.4) / 0.8, 0, 1) : -1;
      // 光球到达树顶时的闪光：T 4.2 ~ 4.9
      STATE.apexFlash = (T > 4.2 && T < 4.9) ? 1 - (T - 4.2) / 0.7 : 0;
      // 结尾流程：约 19.75s 从树顶星星落下一道光束，20.6s 落到地面，
      // 星火炸开、涟漪扩散后，两个小人再从落点处现身（20.6s ~ 21.5s）
      const beamStart = 15.1, beamDur = 0.85;
      STATE.beamU = (T >= beamStart) ? clamp((T - beamStart) / beamDur, 0, 1.5) : -1;
      STATE.beamAge = (T >= beamStart + beamDur) ? (T - (beamStart + beamDur)) : -1;
      STATE.figAlpha = clamp((T - (beamStart + beamDur)) / 0.9, 0, 1);
    }
  }

  function checkEvents(prev, now) {
    // 预览结束：树散成星光，同时放出两颗大流星
    if (prev < PREVIEW_END && now >= PREVIEW_END) spawnDissolve();
    if (prev < 4.48 && now >= 4.48) spawnResetMeteors();
    // Merry Christmas 刚写完：爆闪光环 + 标题四周星火
    if (prev < 17.7 && now >= 17.7) {
      merryBurstAt = time;
      spawnMerrySparkles();
    }
    // 光束落到地面的瞬间：炸开魔法星火，随后两个小人现身
    if (prev < 20.6 && now >= 20.6) spawnFigureMagic();
    // 随机流星
    if (now > nextMeteor) {
      if (!(now > 4.15 && now < 4.95)) spawnRandomMeteor();
      nextMeteor = now + rand(2.2, 4.6);
    }
  }

  function resetScene() {
    time = 0;
    meteors.length = 0;
    burstPts.length = 0;
    nextMeteor = 1.6;
    sparkleTimer = 1.2;
    figSparkTimer = 0;
    lastTapT = 0;
    merryBurstAt = -1;
  }

  /* =========================================================
   * 十一、渲染主流程
   * ========================================================= */
  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);

    // 1) 静态背景（天空/月亮/远山/雪地/雪村）
    ctx.drawImage(staticCv, 0, 0, W, H);
    // 2) 极光
    drawAurora(time);
    // 3) 闪烁星星
    drawStars(time);
    // 4) 流星
    drawMeteors();
    // 5) 背景层小雪花
    drawSnowDots(snowDots);
    // 5.5) 左侧代码面板（画在圣诞树之前，树会盖住它 → 看起来像在树的背面）
    drawCodePanel();
    // 6) 圣诞树（含树底光晕、光柱、挂饰、星星、光环）
    drawTree();
    // 6.3) 从树顶星星落下的结尾光束
    drawBeam();
    // 6.5) 树前右下方手牵手的两个小人（光落后才现身）
    drawFigures(STATE.figAlpha);
    // 7) 前景层雪花与大雪花
    drawSnowDots(snowFront);
    drawSnowFlakes();
    // 8) 右侧 Merry Christmas 与副标题
    drawMerry();
  }

  function frame(now) {
    if (!lastT) lastT = now;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    prevTime = time;
    time += dt;

    checkEvents(prevTime, time);
    updateFlags();
    computeCodeState();
    updateSnow(dt);
    updateMeteors(dt);
    updateBurstPts(dt);

    // 树成形后，树底周围时不时冒出一簇上升的星火
    if (STATE.treeProg > 0.92 && STATE.treeAlpha > 0.5) {
      sparkleTimer -= dt;
      if (sparkleTimer <= 0) {
        spawnBaseSparkle();
        sparkleTimer = rand(1.5, 2.8);
      }
    }

    // 两个小人现身过程中的闪烁星火
    if (STATE.figAlpha > 0.02 && STATE.figAlpha < 0.995) {
      figSparkTimer -= dt;
      if (figSparkTimer <= 0) {
        const f = L.figures;
        spawnBurstPts(
          f.x + rand(-f.s * 0.55, f.s * 0.55),
          f.y - f.s * rand(0.08, 1.0),
          3,
          { radial: true, grav: -14, minLife: 0.4, maxLife: 0.9 }
        );
        figSparkTimer = 0.045;
      }
    }

    render();

    requestAnimationFrame(frame);
  }

  /* =========================================================
   * 十二、背景音乐 & 启动交互
   * ========================================================= */
  // 背景音乐：循环播放同目录下的 bgm.mp3（如林俊杰《White Christmas》）
  // 注意：音频文件需自行准备（受版权保护，不能由代码附带），命名为 bgm.mp3 放在本目录即可
  function setupBgm() {
    const bgm = document.getElementById('bgm');
    if (!bgm) return;
    let wanted = false;      // 用户是否已经想听音乐（首次点击/触摸后为 true）
    let retry = 0;           // 加载失败重试次数（文件缺失时不要无限重试）

    function tryPlay() {
      if (!bgm.paused) return;
      try { bgm.muted = false; } catch (e) {}
      const p = bgm.play();
      if (p && p.catch) p.catch(function () {});
    }

    function playBgm() {
      wanted = true;
      if (bgm.error || bgm.networkState === 3) {
        if (retry > 4) return;
        retry++;
        try { bgm.load(); } catch (e) {}
      }
      tryPlay();
      // 微信内置浏览器（X5 内核）经常要等 WeixinJSBridge 回调里调用才能出声
      if (typeof WeixinJSBridge !== 'undefined' && WeixinJSBridge.invoke) {
        WeixinJSBridge.invoke('getNetworkType', {}, function () { tryPlay(); });
      }
    }

    // 页面加载先尝试自动播放（电脑浏览器可直接出声；手机被拦截会静默忽略）
    tryPlay();

    // 微信内置浏览器：桥接准备好后自动补播
    document.addEventListener('WeixinJSBridgeReady', function () { playBgm(); }, false);

    // 各种“用户操作”都监听一遍，适配不同安卓/iOS 浏览器认可的解锁时机
    ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'click', 'keydown'].forEach(function (ev) {
      window.addEventListener(ev, playBgm, ev === 'touchstart' || ev === 'touchend' ? { passive: true } : undefined);
    });

    // 手机端切后台、来电、缓冲卡顿等导致暂停时自动续播
    bgm.addEventListener('ended', function () { bgm.currentTime = 0; tryPlay(); });
    bgm.addEventListener('pause', function () {
      if (wanted && !document.hidden && bgm.currentTime > 0.1) setTimeout(tryPlay, 300);
    });
    bgm.addEventListener('error', function () {
      if (!wanted || retry > 4) return;
      retry++;
      setTimeout(function () { try { bgm.load(); } catch (e) {} tryPlay(); }, 1500);
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && wanted) tryPlay();
    });

    // 兜底轮询：只要用户点过页面、音乐还没在播（被系统或浏览器拦住），每 0.8 秒补播一次
    setInterval(function () {
      if (wanted && !document.hidden && bgm.paused && retry <= 4) tryPlay();
    }, 800);
  }

  function boot() {
    setupBgm();
    buildFlakeSprites();
    initCode();
    resize();
    initTree();

    // 点击任意位置：放一小簇星光 + 一颗流星；快速双击/双点画面：重新播放
    window.addEventListener('pointerdown', function (e) {
      const now = performance.now();
      const dx = e.clientX - lastTapX, dy = e.clientY - lastTapY;
      if (now - lastTapT < 340 && dx * dx + dy * dy < 1600) {
        lastTapT = 0;
        resetScene();
        return;
      }
      lastTapT = now;
      lastTapX = e.clientX;
      lastTapY = e.clientY;
      spawnClickBurst(e.clientX, e.clientY);
    });
    // 按 R 重新播放整段动画
    window.addEventListener('keydown', function (e) {
      if (e.key === 'r' || e.key === 'R') resetScene();
    });
    window.addEventListener('resize', resize);

    updateFlags();
    requestAnimationFrame(frame);
  }

  boot();
})();
