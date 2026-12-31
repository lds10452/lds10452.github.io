/* =========================================================
 * 2027 新年快乐 · 跨年烟花秀（纯 Canvas 2D，无外部依赖）
 * 画面构成：夜空 / 远山 / 城市灯火 / 江面倒影 / 烟花
 * 时间轴：静夜金火花 → 金色数字 3 2 1 → 「2027 新年快乐」→ 三只金色光绘公羊 →
 *         快闪祝福语（2026落幕 … 凡是过往，皆为序章）→「烟火向星辰 / 所愿皆成真」→
 *         零星光点蓄势 → 跨年烟花齐放（已去掉参考视频 11~20 秒段落）
 * ========================================================= */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const LOOP = 38.86;  // 已去掉参考视频 11~20 秒的金色光带段；后面加了一串祝福语，公羊段为配合主角烟花慢速升空又整体后移 0.62s，循环时长相应加长

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function seeded(seed) {
    let a = seed | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 烟花 / 粒子配色
  const P = {
    pink: [255, 92, 180], magenta: [255, 72, 214], purple: [174, 104, 255], violet: [140, 96, 255],
    gold: [255, 196, 92], amber: [255, 168, 60], warm: [255, 230, 190],
    white: [245, 248, 255], blue: [96, 164, 255], ice: [152, 214, 255], cyan: [112, 236, 255],
    red: [255, 78, 92], orange: [255, 142, 68], green: [122, 240, 152]
  };

  const cv = document.getElementById('scene');
  const ctx = cv.getContext('2d');
  const bgCv = document.createElement('canvas');
  const bgx = bgCv.getContext('2d');
  const IS_MOBILE = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (Math.min(window.innerWidth, window.innerHeight) < 540 && window.innerHeight > window.innerWidth);

  let W = 0, H = 0, DPR = 1, portrait = false;
  let horizonY = 0, waterH = 0, VS = 1, U = 1;
  const L = {};          // 布局锚点
  let staticCols = [];   // 岸边灯带（用于江面倒影）
  let reeds = [];        // 前景芦苇剪影
  let starList = [];     // 会闪烁的亮星

  let time = 0;
  let showT = 0;
  const QUERY = new URLSearchParams(window.location.search);
  const FREEZE = QUERY.get('freeze') === '1';   // 预览用：?t=秒数&freeze=1 定格在指定时间点

  /* =========================================================
   * 一、尺寸与布局
   * ========================================================= */
  function computeLayout() {
    portrait = H > W * 1.12;
    horizonY = H * (portrait ? 0.67 : 0.70);
    waterH = H - horizonY;
    VS = clamp(Math.max(W, H) / 1280, 0.62, 1.5);
    U = clamp(Math.min(W / 1280, H / 720), 0.5, 1.8);

    // 倒计时数字（参考视频里的 3 / 2 / 1 很大，约占画面高度三分之一，居中略偏上）
    L.cyDigit = horizonY - H * (portrait ? 0.26 : 0.30);
    L.fsDigit = Math.min(H * (portrait ? 0.34 : 0.46), W * (portrait ? 0.62 : 0.42));
    // 2027（参考视频里在画面中上方，比数字稍小一点）
    L.cyYear = horizonY - H * (portrait ? 0.43 : 0.50);
    L.fsYear = Math.min(H * (portrait ? 0.175 : 0.228), W * (portrait ? 0.20 : 0.235));
    // 「新年快乐」四个字（放在 2027 正下方，参考视频里是逐字从左往右写出来的）
    L.cxNewYear = W * 0.5;
    L.cyNewYear = horizonY - H * (portrait ? 0.30 : 0.32);
    L.fsNewYear = Math.min(H * (portrait ? 0.095 : 0.125), W * (portrait ? 0.15 : 0.10));
    // 祝福语「烟火向星辰 / 所愿皆成真」：分两行金色楷体，放在画面中上部
    // 每行 5 个字，宽度压到 0.50W 以内 → 字号可以放大，笔画更清楚；行距跟着字号走，两行不挤
    L.fsWish = Math.min(H * (portrait ? 0.078 : 0.118), W * (portrait ? 0.75 : 0.50) / 5);
    L.cyWish1 = horizonY - H * (portrait ? 0.355 : 0.43);    // 第一行：烟火向星辰
    L.cyWish2 = horizonY - H * (portrait ? 0.268 : 0.295);   // 第二行：所愿皆成真
    // 快闪祝福语（2026落幕 / 2027登场 / 愿我们 …）：单行居中，放在“烟火向星辰”两行中间的高度
    L.cyLines = horizonY - H * (portrait ? 0.30 : 0.368);

    // 三只金色光绘公羊（2027 丁未羊年）：位置、大小按参考视频 8.5~8.9s 量出来的比例
    // 左边 0.20 金橙（较小，朝右腾跃）、中间 0.50 正金黄（最大最高，朝右腾跃）、右边 0.81 粉紫（较小，朝左腾跃）
    // 三只留在这里不动（不跳不飘不转），只是原地亮着展示腾跃的光绘造型
    // size 是光绘点阵的“半高”基准（点阵坐标归一化到 [-1,1]），所以每只公羊实际高度 ≈ 2*size
    const sk = portrait ? Math.min(H * 0.10, W * 0.20) : Math.min(H * 0.165, W * 0.10);
    L.goats = [
      { x: W * (portrait ? 0.22 : 0.20), y: horizonY - H * (portrait ? 0.30 : 0.322), size: sk * 0.88 },
      { x: W * 0.50, y: horizonY - H * (portrait ? 0.38 : 0.402), size: sk * 1.12 },
      { x: W * (portrait ? 0.78 : 0.81), y: horizonY - H * (portrait ? 0.32 : 0.338), size: sk * 0.90 }
    ];

  }

  // 网址里的 ?t=秒数：直接快进到指定时刻（预览 / 截图用），freeze=1 时还要定格
  function fastForward(target) {
    let acc = 0;
    while (acc < target) {
      const st = Math.min(0.033, target - acc);
      update(st);
      acc += st;
    }
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    computeLayout();
    buildBackground();
    buildSchedule();
    resetShow(true);
    // 带 ?t= 预览时，窗口尺寸变化会重建布局，这里重新快进到目标时刻，避免画面被清空
    const jumpT = parseFloat(QUERY.get('t') || '0');
    if (jumpT > 0) fastForward(jumpT);
  }

  /* =========================================================
   * 二、静态夜景底图（夜空 / 远山 / 城市 / 岸边灯火 / 江面）
   * ========================================================= */
  function buildBackground() {
    bgCv.width = Math.round(W * DPR);
    bgCv.height = Math.round(H * DPR);
    bgx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const rng = seeded(20270101);

    // 夜空渐变
    const sky = bgx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, '#04050d');
    sky.addColorStop(0.42, '#0b1026');
    sky.addColorStop(0.76, '#181a40');
    sky.addColorStop(1, '#2a2653');
    bgx.fillStyle = sky;
    bgx.fillRect(0, 0, W, horizonY + 2);

    // 高空紫色 / 蓝色云霭
    const nebCols = ['92,62,150', '40,62,134', '118,64,152', '46,94,152', '70,50,130'];
    for (let i = 0; i < 14; i++) {
      const x = rng() * W;
      const y = rng() * horizonY * 0.68;
      const r = (0.12 + rng() * 0.22) * W;
      const c = nebCols[(rng() * nebCols.length) | 0];
      const g = bgx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(' + c + ',' + (0.06 + rng() * 0.08).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + c + ',0)');
      bgx.fillStyle = g;
      bgx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // 星点
    starList = [];
    for (let i = 0; i < 170; i++) {
      const x = rng() * W, y = rng() * horizonY * 0.74;
      const a = 0.18 + rng() * 0.62, r = 0.5 + rng() * 0.9;
      bgx.fillStyle = 'rgba(230,238,255,' + a.toFixed(2) + ')';
      bgx.beginPath(); bgx.arc(x, y, r, 0, TAU); bgx.fill();
      if (i % 5 === 0 && y < horizonY * 0.62) {
        starList.push({ x: x, y: y, r: r * 1.15, ph: rng() * TAU, sp: 0.6 + rng() * 1.4 });
      }
    }

    // 地平线暖色光晕
    const hg = bgx.createLinearGradient(0, horizonY - H * 0.09, 0, horizonY + 4);
    hg.addColorStop(0, 'rgba(120,80,170,0)');
    hg.addColorStop(0.6, 'rgba(190,120,160,0.12)');
    hg.addColorStop(1, 'rgba(255,186,110,0.26)');
    bgx.fillStyle = hg;
    bgx.fillRect(0, horizonY - H * 0.09, W, H * 0.09 + 4);

    // 远山（两层折线山脊）
    const farPts = [[0, 0], [0.025, 0.03], [0.06, 0.075], [0.095, 0.055], [0.125, 0.105], [0.165, 0.075],
      [0.205, 0.135], [0.245, 0.092], [0.285, 0.07], [0.325, 0.118], [0.37, 0.082], [0.415, 0.045],
      [0.465, 0.085], [0.52, 0.055], [0.575, 0.095], [0.635, 0.06], [0.695, 0.082], [0.755, 0.05],
      [0.81, 0.074], [0.87, 0.04], [0.93, 0.065], [0.97, 0.025], [1, 0.012]];
    function drawRidge(pts, amp, col) {
      bgx.beginPath();
      bgx.moveTo(0, horizonY + 1);
      for (let i = 0; i < pts.length; i++) {
        bgx.lineTo(pts[i][0] * W, horizonY - pts[i][1] * amp * H);
      }
      bgx.lineTo(W, horizonY + 1);
      bgx.closePath();
      bgx.fillStyle = col;
      bgx.fill();
    }
    drawRidge(farPts, 1.0, '#151b38');
    const nearPts = [[0, 0], [0.04, 0.022], [0.08, 0.05], [0.125, 0.036], [0.16, 0.07], [0.2, 0.046],
      [0.25, 0.085], [0.3, 0.05], [0.34, 0.032], [0.39, 0.065], [0.44, 0.04], [0.49, 0.02], [0.54, 0.052],
      [0.6, 0.03], [0.66, 0.058], [0.72, 0.035], [0.78, 0.054], [0.845, 0.03], [0.9, 0.045], [0.95, 0.02], [1, 0.008]];
    drawRidge(nearPts, 0.9, '#0a1024');

    // 城市低矮楼群剪影 + 窗户灯
    let bx = -10;
    while (bx < W + 10) {
      const bw = (6 + rng() * 18) * (portrait ? 0.9 : 1);
      const bh = (4 + rng() * 20) * (0.7 + U * 0.4);
      const by = horizonY - bh;
      bgx.fillStyle = rng() < 0.5 ? '#0a1526' : '#0b1729';
      bgx.fillRect(bx, by, bw, bh + 1);
      // 窗户
      const nw = Math.floor(bw * bh / 42);
      for (let k = 0; k < nw; k++) {
        const wx = bx + 1 + rng() * Math.max(1, bw - 2);
        const wy = by + 1.5 + rng() * Math.max(1, bh - 2);
        const warm = rng() < 0.8;
        bgx.fillStyle = warm ? 'rgba(255,204,128,' + (0.35 + rng() * 0.5).toFixed(2) + ')'
          : 'rgba(170,210,255,' + (0.25 + rng() * 0.35).toFixed(2) + ')';
        bgx.fillRect(wx, wy, 1.4, 1.6);
      }
      bx += bw + 2 + rng() * 7;
    }

    // 岸边灯带（金色小灯珠，记录到 staticCols 供江面倒影使用）
    staticCols = [];
    const beadN = IS_MOBILE ? 46 : 64;
    const beadCols = [[255, 204, 118], [255, 224, 168], [255, 170, 110], [255, 150, 188], [190, 210, 255]];
    for (let i = 0; i < beadN; i++) {
      const f = i / (beadN - 1);
      const x = W * (0.012 + f * 0.815) + (rng() - 0.5) * 6 * U;
      const col = beadCols[(rng() * beadCols.length) | 0];
      const a = 0.55 + rng() * 0.45;
      const w = (2.0 + rng() * 2.6) * Math.max(0.7, U);
      staticCols.push({ x: x, col: col, a: a, w: w, depth: 0.42 + rng() * 0.42, ph: rng() * TAU, sp: rng() * 1.8 });
      // 灯珠本体
      const g = bgx.createRadialGradient(x, horizonY - 1, 0, x, horizonY - 1, 6 * Math.max(0.7, U));
      g.addColorStop(0, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.95)');
      g.addColorStop(0.35, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.5)');
      g.addColorStop(1, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0)');
      bgx.fillStyle = g;
      bgx.beginPath(); bgx.arc(x, horizonY - 1, 6 * Math.max(0.7, U), 0, TAU); bgx.fill();
    }
    // 岸边护栏灯线
    const strip = bgx.createLinearGradient(W * 0.012, 0, W * 0.83, 0);
    strip.addColorStop(0, 'rgba(255,196,110,0.05)');
    strip.addColorStop(0.5, 'rgba(255,208,130,0.42)');
    strip.addColorStop(1, 'rgba(255,196,110,0.08)');
    bgx.fillStyle = strip;
    bgx.fillRect(W * 0.012, horizonY - 1.6, W * 0.818, 1.6);

    // 江面
    const wg = bgx.createLinearGradient(0, horizonY, 0, H);
    wg.addColorStop(0, '#0b1228');
    wg.addColorStop(0.35, '#081022');
    wg.addColorStop(1, '#03060e');
    bgx.fillStyle = wg;
    bgx.fillRect(0, horizonY, W, waterH + 1);
    // 近岸反光带
    const wgTop = bgx.createLinearGradient(0, horizonY, 0, horizonY + waterH * 0.28);
    wgTop.addColorStop(0, 'rgba(255,188,112,0.16)');
    wgTop.addColorStop(1, 'rgba(255,188,112,0)');
    bgx.fillStyle = wgTop;
    bgx.fillRect(0, horizonY, W, waterH * 0.28);
    // 水面静态细纹
    for (let i = 0; i < 46; i++) {
      const y = horizonY + 4 + rng() * (waterH - 8);
      const x = rng() * W;
      const len = (10 + rng() * 70) * (0.5 + U * 0.5);
      bgx.fillStyle = 'rgba(160,190,255,' + (0.025 + rng() * 0.04).toFixed(3) + ')';
      bgx.fillRect(x - len / 2, y, len, 1);
    }
    // 水天交界暗线
    bgx.fillStyle = 'rgba(6,8,18,0.55)';
    bgx.fillRect(0, horizonY, W, 1.6);

    // 前景芦苇（左右下角）
    reeds = [];
    const rr = seeded(777);
    for (let i = 0; i < 26; i++) {
      const left = i < 13;
      const bx2 = left ? rr() * W * 0.14 : W - rr() * W * 0.13;
      const hgt = (0.10 + rr() * 0.16) * H;
      const bend = (rr() - 0.5) * W * 0.07 + (left ? 1 : -1) * H * 0.02;
      reeds.push({ x: bx2, h: hgt, bend: bend, w: 1 + rr() * 1.6 });
    }
  }

  // 会呼吸闪烁的亮星（让夜空更有生气）
  function drawStars() {
    if (!starList.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < starList.length; i++) {
      const st = starList[i];
      const a = 0.28 + 0.32 * Math.sin(time * st.sp + st.ph);
      if (a <= 0.03) continue;
      dot(st.x, st.y, st.r * 2.2, [190, 210, 255], a * 0.25);
      dot(st.x, st.y, st.r, [232, 240, 255], a);
      if (st.r > 1.2 && a > 0.35) {
        const s = st.r * 5 * (a * 1.4);
        ctx.strokeStyle = 'rgba(210,226,255,' + (a * 0.35).toFixed(3) + ')';
        ctx.lineWidth = Math.max(0.6, st.r * 0.5);
        ctx.beginPath();
        ctx.moveTo(st.x - s, st.y); ctx.lineTo(st.x + s, st.y);
        ctx.moveTo(st.x, st.y - s); ctx.lineTo(st.x, st.y + s);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawReeds() {
    ctx.save();
    ctx.strokeStyle = 'rgba(3,5,11,0.92)';
    ctx.lineCap = 'round';
    for (let i = 0; i < reeds.length; i++) {
      const r = reeds[i];
      ctx.lineWidth = r.w;
      ctx.beginPath();
      ctx.moveTo(r.x, H + 2);
      ctx.quadraticCurveTo(r.x + r.bend * 0.25, H - r.h * 0.55, r.x + r.bend, H - r.h);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* =========================================================
   * 三、基础绘制工具
   * ========================================================= */
  // 复用的临时颜色数组（drawSparks 里算“燃烧变色”时用，避免每帧给几千个粒子新建数组）
  const _cTmp = [0, 0, 0];

  function dot(x, y, r, col, a) {
    if (a <= 0.004 || r <= 0.05) return;
    ctx.fillStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + Math.min(1, a).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  // 十字星芒（只在字形/光绘公羊里用，调用方已经开着 lighter 合成模式，这里不再重复 save/restore，省性能）
  function glint(x, y, size, a, col) {
    if (a <= 0.01) return;
    const c = col || [255, 228, 170];
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.min(1, a * 0.8).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.8, size * 0.13);
    ctx.beginPath();
    ctx.moveTo(x - size, y); ctx.lineTo(x + size, y);
    ctx.moveTo(x, y - size); ctx.lineTo(x, y + size);
    ctx.stroke();
    // 斜向小光芒
    ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.min(1, a * 0.35).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.6, size * 0.09);
    ctx.beginPath();
    ctx.moveTo(x - size * 0.5, y - size * 0.5); ctx.lineTo(x + size * 0.5, y + size * 0.5);
    ctx.moveTo(x - size * 0.5, y + size * 0.5); ctx.lineTo(x + size * 0.5, y - size * 0.5);
    ctx.stroke();
    dot(x, y, size * 0.38, [255, 250, 235], a);
  }

  /* =========================================================
   * 四、江面倒影
   * ========================================================= */
  const refls = [];

  function addRefl(x, col, a, w, depth, ttl) {
    if (refls.length > 56) refls.shift();
    refls.push({
      x: x, col: col, a: a, w: Math.max(24, w),
      depth: clamp(depth, waterH * 0.25, waterH * 0.95),
      ttl: ttl, life: ttl, ph: Math.random() * TAU
    });
  }

  function updateRefls(dt) {
    for (let i = refls.length - 1; i >= 0; i--) {
      refls[i].life -= dt;
      if (refls[i].life <= 0) refls.splice(i, 1);
    }
  }

  function drawWater() {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizonY, W, waterH + 1);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';

    // 1) 岸边灯带的持续倒影
    for (let i = 0; i < staticCols.length; i++) {
      const sc = staticCols[i];
      const depth = waterH * sc.depth;
      const seg = Math.max(7, Math.round(13 * sc.depth));
      for (let j = 0; j < seg; j++) {
        const fj = (j + 0.5) / seg;
        const yy = horizonY + Math.pow(fj, 1.55) * depth;
        const sh = Math.sin(time * (2.1 + sc.sp) + sc.ph + j * 1.35);
        const aa = (1 - fj) * sc.a * (0.4 + 0.4 * sh);
        if (aa <= 0.012) continue;
        const ww = sc.w * (0.7 + 0.5 * Math.sin(time * 1.6 + sc.ph + j * 0.9));
        const dx = Math.sin(time * 1.4 + j * 1.1 + sc.ph) * 4.5 * VS * (0.3 + fj);
        ctx.fillStyle = 'rgba(' + sc.col[0] + ',' + sc.col[1] + ',' + sc.col[2] + ',' + aa.toFixed(3) + ')';
        ctx.fillRect(sc.x + dx - ww / 2, yy, Math.max(1, ww), Math.max(1, (1.3 + fj * 1.5) * VS));
      }
    }

    // 2) 烟花爆炸产生的临时倒影
    for (let i = 0; i < refls.length; i++) {
      const rf = refls[i];
      const k = clamp(rf.life / rf.ttl, 0, 1);
      const aa0 = rf.a * Math.pow(k, 1.25);
      if (aa0 <= 0.012) continue;
      const cols = 6;
      for (let c = 0; c < cols; c++) {
        const ox = ((c + 0.5) / cols - 0.5) * rf.w;
        const cph = hash(c * 3.7 + rf.ph);
        for (let j = 0; j < 10; j++) {
          const fj = (j + 0.5) / 10;
          const yy = horizonY + Math.pow(fj, 1.5) * rf.depth;
          const fl = 0.5 + 0.5 * Math.sin(time * (3.0 + cph * 2) + c * 1.6 + j * 1.2 + rf.ph);
          const aa = aa0 * Math.pow(1 - fj, 1.25) * fl;
          if (aa <= 0.012) continue;
          const ww = rf.w / cols * (0.8 + 0.6 * cph);
          const dx = Math.sin(time * 1.8 + j * 1.3 + c) * 5 * VS * (0.25 + fj);
          ctx.fillStyle = 'rgba(' + rf.col[0] + ',' + rf.col[1] + ',' + rf.col[2] + ',' + aa.toFixed(3) + ')';
          ctx.fillRect(rf.x + ox + dx - ww / 2, yy, Math.max(1, ww), Math.max(1, (1.6 + fj * 1.4) * VS));
        }
      }
    }

    // 2.5) 烟花粒子在江面的镜像倒影（纵向压扁 + 水波晃动，更接近真实水面）
    const rStep = IS_MOBILE ? 2 : 1;
    for (let i = 0; i < sparks.length; i += rStep) {
      const s = sparks[i];
      if (s.y > horizonY - 8) continue;
      let k = clamp(s.life / s.maxLife, 0, 1);
      let a = clamp(k * 1.55, 0, 1);
      if (s.tw) a *= 0.55 + 0.45 * Math.sin(s.life * s.tw + s.ph);
      if (a <= 0.06) continue;
      const ry = horizonY + (horizonY - s.y) * 0.52;
      if (ry > H + 6) continue;
      const depth = (ry - horizonY) / waterH;
      const wob = Math.sin(time * 2.1 + ry * 0.075 + s.x * 0.015) * (3 + depth * 16) * VS;
      const ww = Math.max(1, s.size * 1.1);
      const c = s.col;
      ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a * 0.17).toFixed(3) + ')';
      ctx.fillRect(s.x + wob - ww / 2, ry, ww, Math.max(1.2, ww * 1.4));
    }

    // 3) 金色文字 / 光绘公羊的倒影
    for (let s = 0; s < shapes.length; s++) {
      const sh = shapes[s];
      const age = showT - sh.createT;
      if (age < 0) continue;
      const fadeP = clamp((age - (sh.appear + sh.hold)) / sh.fade, 0, 1);
      if (fadeP >= 1) continue;
      const aG = clamp(age / (sh.appear * 0.5), 0, 1) * (1 - fadeP);
      if (aG <= 0.02) continue;
      const width = Math.max(sh.halfW * 2.0, W * 0.06);
      const cols = Math.max(6, Math.round(width / (W * 0.045)));
      // 光绘公羊会缓缓向右飘，倒影跟着一起移动
      const sdx = sh.driftX ? sh.driftX * age : 0;
      const gc = sh.kind === 'goat' ? sh.cols[0] : [255, 205, 115];
      for (let c = 0; c < cols; c++) {
        const fx = sh.cx + sdx - width / 2 + (c + 0.5) / cols * width;
        for (let j = 0; j < 9; j++) {
          const fj = (j + 0.5) / 9;
          const yy = horizonY + Math.pow(fj, 1.55) * waterH * 0.72;
          const fl = 0.5 + 0.5 * Math.sin(time * (3.0 + hash(c) * 2) + c * 1.9 + j * 1.1);
          const aa = aG * 0.26 * Math.pow(1 - fj, 1.2) * fl;
          if (aa <= 0.012) continue;
          const ww = width / cols * (0.7 + 0.5 * hash(c * 5.3));
          const dx = Math.sin(time * 1.7 + j * 1.2 + c) * 5 * VS;
          ctx.fillStyle = 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',' + aa.toFixed(3) + ')';
          ctx.fillRect(fx + dx - ww / 2, yy, Math.max(1, ww), Math.max(1, (1.5 + fj * 1.3) * VS));
        }
      }
    }

    ctx.restore();
  }

  /* =========================================================
   * 五、烟雾 / 闪光 / 火花粒子 / 火箭
   * ========================================================= */
  const smokes = [];
  const flashes = [];
  const rings = [];
  const sparks = [];
  const rockets = [];
  const MAXS = IS_MOBILE ? 4200 : 6400;

  function addSmoke(x, y, r, col, a, life, vx, vy) {
    if (smokes.length > 150) smokes.shift();
    smokes.push({ x: x, y: y, r: r, col: col, a: a, life: life, maxLife: life, vx: vx || 0, vy: vy || 0 });
  }

  function updateSmokes(dt) {
    for (let i = smokes.length - 1; i >= 0; i--) {
      const s = smokes[i];
      // 轻微气流扰动，让烟雾飘得更自然
      s.vx += Math.sin(time * 0.75 + s.y * 0.012 + s.x * 0.004) * 7 * VS * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) smokes.splice(i, 1);
    }
  }

  /* =========================================================
   * 柔光贴图缓存：烟雾和爆闪每帧都要画很多个“中间亮四周透明的圆”，
   * 如果每个都临时 createRadialGradient 会很耗性能（手机上容易掉帧）。
   * 这里按颜色把柔光圆预先画到一张 64x64 的小贴图上，之后每帧只要 drawImage + 调透明度，
   * 画面效果完全一样，但绘制速度快很多 → 动画更流畅。
   * ========================================================= */
  const glowSprites = {};
  function glowSprite(col, midStop) {
    const ms = midStop || 0.5;
    const key = col[0] + ',' + col[1] + ',' + col[2] + ',' + ms;
    let sp = glowSprites[key];
    if (!sp) {
      sp = document.createElement('canvas');
      sp.width = 64; sp.height = 64;
      const g = sp.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      const rgb = col[0] + ',' + col[1] + ',' + col[2];
      gr.addColorStop(0, 'rgba(' + rgb + ',1)');
      gr.addColorStop(ms, 'rgba(' + rgb + ',' + (ms < 0.5 ? 0.82 : 0.45) + ')');
      gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      glowSprites[key] = sp;
    }
    return sp;
  }

  function drawSmokes() {
    if (!smokes.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < smokes.length; i++) {
      const s = smokes[i];
      const k = clamp(s.life / s.maxLife, 0, 1);
      const a = s.a * Math.min(1, k * 2.2) * Math.sqrt(k);
      if (a <= 0.006) continue;
      const r = s.r * (1 + (1 - k) * 1.6);
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(glowSprite(s.col, 0.55), s.x - r, s.y - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  function addFlash(x, y, r, col, a, life) {
    flashes.push({ x: x, y: y, r: r, col: col, a: a, life: life, maxLife: life });
  }

  function addRing(x, y, col, maxR, life, a) {
    if (rings.length > 24) rings.shift();
    rings.push({ x: x, y: y, col: col, maxR: maxR, life: life, maxLife: life, a: a });
  }

  function updateFlashes(dt) {
    for (let i = flashes.length - 1; i >= 0; i--) {
      flashes[i].life -= dt;
      if (flashes[i].life <= 0) flashes.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].life -= dt;
      if (rings[i].life <= 0) rings.splice(i, 1);
    }
  }

  function drawFlashes() {
    if (!flashes.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < flashes.length; i++) {
      const f = flashes[i];
      const k = clamp(f.life / f.maxLife, 0, 1);
      const r = f.r * (1 + (1 - k) * 1.3);
      const a = f.a * k * k;
      if (a <= 0.004) continue;
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(glowSprite(f.col, 0.5), f.x - r, f.y - r, r * 2, r * 2);
    }
    // 爆开冲击波光圈（现在只有环形烟花 ring 才会产生，几乎看不到，保留兼容）
    for (let i = 0; i < rings.length; i++) {
      const rg = rings[i];
      const p = 1 - clamp(rg.life / rg.maxLife, 0, 1);
      const rad = rg.maxR * (1 - Math.pow(1 - p, 2.2));
      const aa = rg.a * Math.pow(1 - p, 2.0);
      if (aa <= 0.01 || rad <= 1) continue;
      ctx.strokeStyle = 'rgba(' + rg.col[0] + ',' + rg.col[1] + ',' + rg.col[2] + ',' + aa.toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.6, (1 - p) * 2.6 * VS);
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rad, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function addSpark(x, y, vx, vy, life, size, col, o) {
    if (sparks.length >= MAXS) return;
    o = o || {};
    sparks.push({
      x: x, y: y, vx: vx, vy: vy, life: life, maxLife: life, size: size, col: col,
      grav: o.grav || 0, drag: o.drag !== undefined ? o.drag : 1.25,
      tw: o.tw || 0, trail: o.trail || 0, trailRate: o.trailRate || 0, tacc: 0,
      crackle: !!o.crackle,
      ph: Math.random() * TAU
    });
  }

  function updateSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        sparks[i] = sparks[sparks.length - 1];
        sparks.pop();
        continue;
      }
      const decay = Math.exp(-s.drag * dt);
      s.vx *= decay;
      s.vy = s.vy * decay + s.grav * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.trailRate > 0 && sparks.length < MAXS) {
        s.tacc += dt;
        if (s.tacc >= 1 / s.trailRate) {
          s.tacc = 0;
          addSpark(s.x + rnd(-1.5, 1.5) * VS, s.y + rnd(-1.5, 1.5) * VS,
            s.vx * rnd(-0.15, 0.15), s.vy * rnd(-0.15, 0.15) + rnd(-6, 10) * VS,
            rnd(0.28, 0.62), s.size * rnd(0.42, 0.7), s.col,
            { grav: s.grav * 0.5, drag: 1.7, tw: 4.5 });
        }
      }
      // 尾段爆裂（crackle）：快熄灭的粒子噼里啪啦闪出白色碎星
      if (s.crackle && s.life < s.maxLife * 0.42 && sparks.length < MAXS && Math.random() < dt * 24) {
        addSpark(s.x + rnd(-3, 3) * VS, s.y + rnd(-3, 3) * VS,
          s.vx * rnd(-0.2, 0.2) + rnd(-14, 14) * VS,
          s.vy * rnd(-0.2, 0.2) + rnd(-14, 14) * VS,
          rnd(0.16, 0.38), rnd(0.7, 1.25) * VS,
          Math.random() < 0.6 ? [255, 242, 214] : s.col,
          { grav: s.grav * 0.4, drag: 2.1, tw: 34 });
      }
    }
    // 更新这一帧前把粒子数控制住：过满时移除最老的（数组前部）
    if (sparks.length > MAXS) sparks.splice(0, sparks.length - MAXS);
  }

  function drawSparks() {
    if (!sparks.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      const k = s.life / s.maxLife;
      let a = clamp(k * 2.1, 0, 1);
      if (s.tw) a *= 0.62 + 0.38 * Math.sin(s.life * s.tw + s.ph);
      if (s.crackle && k < 0.42) a *= 0.45 + 0.55 * Math.abs(Math.sin(s.life * 54 + s.ph));
      // 燃尽前最后闪两下再暗掉（真实火星在快熄灭时都会忽明忽暗地挣扎一下）
      if (k < 0.26) a *= 0.35 + 0.65 * Math.abs(Math.sin(s.life * 62 + s.ph * 3));
      if (a <= 0.012) continue;
      const col = s.col;
      // 燃烧变色：刚炸开时白热偏亮 → 中段本色 → 快熄灭时冷却成暗橙红余烬（像真火星慢慢烧完）
      let cr = col[0], cg = col[1], cb = col[2];
      if (k > 0.8) {
        const h = ((k - 0.8) / 0.2) * 0.38;
        cr += (255 - cr) * h; cg += (255 - cg) * h; cb += (255 - cb) * h;
      } else if (k < 0.45) {
        const m = ((0.45 - k) / 0.45) * 0.62;
        cr += (255 - cr) * m; cg += (122 - cg) * m; cb += (46 - cb) * m;
      }
      cr = cr | 0; cg = cg | 0; cb = cb | 0;
      _cTmp[0] = cr; _cTmp[1] = cg; _cTmp[2] = cb;
      const r = s.size * (0.55 + 0.45 * k);
      const tr = cr + ',' + cg + ',' + cb;
      // 拖尾长度随寿命缩短（快熄灭时尾巴自然收短，更像真实火星）；圆点球(0.035)不画尾巴只留圆点
      if (s.trail > 0.05) {
        // 拖尾用带重力弧度的二次曲线：尾巴暗、靠近头部亮，像真正的火星划出的光迹
        let bt = s.trail * (0.3 + 0.7 * k);
        // 关键：粒子刚炸开时还没来得及飞远，拖尾不能超过它出生后实际经过的时间，
        // 否则尾巴会“倒着”画到爆炸点后面去（棕榈扇刚炸开时会出现一排奇怪的金色竖杆）
        const sAge = s.maxLife - s.life;
        if (bt > sAge) bt = sAge;
        const tx = s.x - s.vx * bt, ty = s.y - s.vy * bt + 0.5 * s.grav * bt * bt;
        const mx = s.x - s.vx * bt * 0.5, my = s.y - s.vy * bt * 0.5 + 0.125 * s.grav * bt * bt;
        // 外层柔光（只给稍大的火星画，小火星省掉一次描边，画面更轻快）
        if (r > 0.85) {
          ctx.strokeStyle = 'rgba(' + tr + ',' + (a * 0.15).toFixed(3) + ')';
          ctx.lineWidth = Math.max(1.5, r * 2.9);
          ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(mx, my, s.x, s.y); ctx.stroke();
        }
        // 整条尾迹（偏暗，尾部自然渐隐）
        ctx.strokeStyle = 'rgba(' + tr + ',' + (a * 0.4).toFixed(3) + ')';
        ctx.lineWidth = Math.max(0.9, r * 0.95);
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(mx, my, s.x, s.y); ctx.stroke();
        // 靠近头部的半段（更亮）
        const qx = 0.25 * tx + 0.5 * mx + 0.25 * s.x;
        const qy = 0.25 * ty + 0.5 * my + 0.25 * s.y;
        const cx2 = 0.5 * (mx + s.x), cy2 = 0.5 * (my + s.y);
        ctx.strokeStyle = 'rgba(' + tr + ',' + (a * 0.92).toFixed(3) + ')';
        ctx.lineWidth = Math.max(0.75, r * 0.8);
        ctx.beginPath(); ctx.moveTo(qx, qy); ctx.quadraticCurveTo(cx2, cy2, s.x, s.y); ctx.stroke();
      }
      if (r > 1.05) {
        dot(s.x, s.y, r * 2.8, _cTmp, a * 0.2);
      }
      dot(s.x, s.y, r * 1.2, _cTmp, a * 0.85);
      // 白热亮心：每个火星头部都有一颗更小更亮的核心，颜色才不会糊成一片
      if (r > 0.6) {
        dot(s.x, s.y, Math.max(0.4, r * 0.55), mixWhite(_cTmp, 0.72), Math.min(1, a * 0.95));
      }
    }
    ctx.restore();
  }

  function rocketPos(r) {
    const p = clamp(r.t / r.dur, 0, 1);
    // pw 是上升的缓动指数：普通火箭 1.06（接近匀速、略微越升越快）；主角火箭 1.28（点火后慢慢窜起、越升越快）
    const e = Math.pow(p, r.pw || 1.06);
    const wob = Math.sin(p * 11 + r.wob) * r.wobAmp * Math.sin(Math.PI * p);
    return [r.sx + (r.tx - r.sx) * e + wob, r.sy + (r.ty - r.sy) * e - Math.sin(Math.PI * p) * r.curve];
  }

  function spawnRocket(tx, ty, opts, lb) {
    // hero 主角火箭（会变成公羊的那三枚）统一用最亮的金色，升空时更醒目；普通火箭还用自己烟花的颜色
    const col = opts.hero ? P.gold : ((opts.cols && opts.cols[0]) || opts.col || P.gold);
    const sx = tx + rnd(-0.045, 0.045) * W;
    const sy = horizonY + rnd(-2, 4);
    // 升空时长直接等于提前量 lb：触发时刻是 t - lb，飞满 lb 正好在爆炸时刻 t 炸开，
    // 不再乘 0.98，这样“升空过程”的时长就严格等于 lb（buildSchedule 里已保证 lb 至少 1.02 秒）
    const dur = Math.max(0.2, lb || 0.5);
    rockets.push({
      sx: sx, sy: sy, x: sx, y: sy, tx: tx, ty: ty, t: 0, dur: dur,
      curve: rnd(-0.025, 0.025) * W, col: col, opts: opts, acc: 0,
      wob: rnd(0, TAU), wobAmp: rnd(5, 15) * VS * (opts.hero ? 1.25 : 1),   // hero 的摆动幅度略大一点，上升轨迹有一点点自然的弧度
      pw: opts.hero ? 1.28 : 1.06   // 上升节奏：略微加速，越升越快一点，更像真的火箭
    });
    // 发射瞬间：岸边一小撮被点燃的金色火花 + 一小团闪光，让“升起”有明确的起点
    // （hero 主角烟花的发射火花略多一点，点火闪光也稍亮，和普通小火箭区分开）
    for (let k = 0; k < (opts.hero ? 8 : 5); k++) {
      addSpark(sx + rnd(-4, 4) * VS, horizonY + rnd(-3, 1) * VS,
        rnd(-26, 26) * VS, rnd(-48, -14) * VS, rnd(0.22, 0.42), rnd(0.6, 1.0) * VS * (opts.hero ? 1.12 : 1),
        Math.random() < 0.5 ? P.gold : P.warm, { grav: 0.06 * H, drag: 1.8, tw: 9 });
    }
    addFlash(sx, horizonY, (opts.hero ? 26 : 20) * VS, P.warm, opts.hero ? 0.34 : 0.26, 0.2);
    addRefl(sx, col, 0.22, W * 0.03, waterH * 0.32, dur + 0.9);
  }

  function updateRockets(dt) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.t += dt;
      const pos = rocketPos(r);
      r.x = pos[0]; r.y = pos[1];
      r.acc += dt;
      // 上升途中不停往下掉火星（真实烟花的火箭尾部就是一条散落的金色火星流，带短拖尾）
      // hero 主角火箭掉得稍密一点、火星略大，升空轨迹更醒目（只是略加强，整体仍和普通火箭一个画风）
      const hero = !!r.opts.hero;
      if (r.acc >= (hero ? 0.008 : 0.012)) {
        r.acc = 0;
        addSpark(r.x + rnd(-1.2, 1.2) * VS, r.y + rnd(0, 3) * VS,
          rnd(-13, 13) * VS, rnd(18, 44) * VS, rnd(0.26, 0.55), rnd(0.6, 1.1) * VS * (hero ? 1.12 : 1),
          Math.random() < 0.5 ? P.gold : (Math.random() < 0.5 ? P.warm : P.orange),
          { grav: 0.04 * H, drag: 1.9, tw: 6, trail: 0.05 });
      }
      if (r.t >= r.dur) {
        burst(r.tx, r.ty, r.opts);
        rockets.splice(i, 1);
      }
    }
  }

  function drawRockets() {
    if (!rockets.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < rockets.length; i++) {
      const r = rockets[i];
      const c = r.col;
      const hk = r.opts.hero ? 1.35 : 1;   // 主角烟花的火箭只比普通火箭略粗一点点，画风保持一致，不再画成大光球
      const save = r.t;
      // 尾迹：只叠 4 段沿着飞行轨迹、渐暗渐细的折线（像一颗拖着流星尾的上升烟花）。
      // 之前那层沿着“尾点到火箭头”直接拉直线的宽柔光带已经去掉：火箭轨迹是弯的，
      // 直连的柔光带会歪在轨迹旁边，看起来像一根透明的直条，很不真实
      let px = r.x, py = r.y;
      for (let seg = 1; seg <= 4; seg++) {
        r.t = Math.max(0, save - r.dur * 0.07 * seg);
        const pp = rocketPos(r);
        const fade = 1 - seg / 5;
        ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (0.85 * fade).toFixed(3) + ')';
        ctx.lineWidth = Math.max(0.8, 2.8 * VS * fade * hk);
        ctx.beginPath();
        ctx.moveTo(pp[0], pp[1]);
        ctx.lineTo(px, py);
        ctx.stroke();
        px = pp[0]; py = pp[1];
      }
      r.t = save;
      // 头部：彩色小光晕 + 白热亮核（真实烟花的火箭头就是一粒很小的白热点，不再额外加一圈大光晕）
      dot(r.x, r.y, 5.4 * VS * hk, c, 0.3);
      dot(r.x, r.y, 2.6 * VS * hk, mixWhite(c, 0.5), 0.95);
      dot(r.x, r.y, 1.3 * VS * hk, [255, 252, 242], 1);
    }
    ctx.restore();
  }

  /* =========================================================
   * 六、烟花爆炸
   * ========================================================= */
  // 把颜色往白色提亮一点（用来画粒子的白热亮心）
  function mixWhite(col, k) {
    return [
      Math.round(col[0] + (255 - col[0]) * k),
      Math.round(col[1] + (255 - col[1]) * k),
      Math.round(col[2] + (255 - col[2]) * k)
    ];
  }

  /* 烟花爆炸
   * 真实烟花的关键：①瞬间高速炸开、随后被空气阻力迅速“刹住”悬停（阻力大、初速度大）
   *                 ②每粒火星都拖一条很长的亮尾巴，刚炸开时像一圈放射状光芒
   *                 ③粒子小而密、头部白热、尾部带颜色，而不是一团团大光斑
   *                 ④花朵有内芯 + 外层两层颜色，看起来更饱满有层次
   * o: { fw:'peony'|'chrys'|'willow'|'fountain'|'ring'|'palm'|'ball', cols, count, speed, size, lifeMul, grav, smokeN... }
   */
  function burst(x, y, o) {
    o = o || {};
    const unit = portrait ? W * 0.98 : H;
    const fw = o.fw || 'peony';
    const scale = IS_MOBILE ? 0.8 : 1;
    // 不同花型放大粒子数量，让花更饱满（真实烟花一朵有几百个火星）；棕榈扇的粒子数由调用方精确指定
    const fwMul = fw === 'willow' ? 1.45 : fw === 'chrys' ? 2.1 : fw === 'peony' ? 2.0 : fw === 'fountain' ? 2.6 : fw === 'palm' ? 1.0 : fw === 'ball' ? 1.7 : 2.2;
    const count = Math.max(8, Math.round((o.count || 96) * scale * fwMul));
    const cols = o.cols || [o.col || P.gold];
    const mainCol = cols[0];
    const sizeMul = o.size || 1;
    const szK = VS * sizeMul;
    const lifeMul = o.lifeMul || 1;

    // 1) 爆炸半径（最终扩散到多大）→ 再按阻力反推初速度：v0 = 半径 × 阻力
    const radius = (o.speed || 0.16) * unit * (fw === 'fountain' ? 1 : 1.78);
    const drag = o.drag !== undefined ? o.drag : (fw === 'willow' ? 1.2 : fw === 'palm' ? 2.6 : fw === 'ball' ? 3.0 : fw === 'fountain' ? 0.85 : 2.25);
    let v0 = fw === 'fountain' ? 0 : radius * drag;
    if (fw === 'willow') v0 *= 1.4;   // 柳树向上喷得更高，再靠重力垂下来

    // 2) 重力：柳树要明显下垂，喷泉是小抛物线，棕榈扇缓慢下坠
    const g = (o.grav !== undefined ? o.grav : (fw === 'willow' ? 0.10 : fw === 'palm' ? 0.085 : fw === 'fountain' ? 0.11 : fw === 'ball' ? 0.04 : 0.055)) * H;

    // 3) 每个花型的拖尾时长 / 闪烁频率 / 寿命
    let trail, tw, lifeMin, lifeMax;
    if (fw === 'willow') { trail = 0.17; tw = 1.5; lifeMin = 2.6; lifeMax = 3.7; }
    else if (fw === 'chrys') { trail = 0.15; tw = 2.6; lifeMin = 1.5; lifeMax = 2.3; }
    else if (fw === 'palm') { trail = 0.26; tw = 1.8; lifeMin = 1.3; lifeMax = 1.9; }
    else if (fw === 'ball') { trail = 0.035; tw = 6.5; lifeMin = 1.3; lifeMax = 2.0; }
    else if (fw === 'fountain') { trail = 0.11; tw = 3.0; lifeMin = 0.85; lifeMax = 1.55; }
    else if (fw === 'ring') { trail = 0.12; tw = 3.2; lifeMin = 1.2; lifeMax = 1.8; }
    else { trail = 0.125; tw = 3.6; lifeMin = 1.15; lifeMax = 1.75; }
    if (o.trail !== undefined) trail = o.trail;
    if (o.tw !== undefined) tw = o.tw;

    for (let i = 0; i < count; i++) {
      const ci = (Math.random() * cols.length) | 0;
      let col = cols[ci];
      let ang, sp, life, inner = false, star = false;
      if (fw === 'willow') {
        // 柳树：朝斜上方喷出，重力会让它自然垂成瀑布
        ang = -Math.PI * (0.12 + Math.random() * 0.76);
        sp = v0 * (0.55 + 0.45 * Math.sqrt(Math.random()));
        life = rnd(lifeMin, lifeMax);
      } else if (fw === 'fountain') {
        // 喷泉：从地面向上喷的扇形，小抛物线
        ang = -Math.PI * (0.22 + Math.random() * 0.56);
        sp = (o.speed || 0.06) * unit * rnd(1.5, 3.4);
        life = rnd(lifeMin, lifeMax);
      } else if (fw === 'ring') {
        ang = (i / count) * TAU + rnd(-0.02, 0.02);
        sp = v0 * rnd(0.94, 1.04);
        life = rnd(lifeMin, lifeMax);
      } else if (fw === 'palm') {
        // 棕榈 / 扇叶（参考视频 5.2s 中间两翼展开的金色长光柱）：
        // 左右两翼共 13 条固定方向的光柱（只在斜上方 7°~36°，避免挡住中间的文字），
        // 每条光柱上排一串不同速度的粒子 → 形成又长又直的粗光柱
        const rays = 13;
        const ri = i % rays;
        const layer = Math.floor(i / rays);
        const perRay = Math.ceil(count / rays);
        let frac;
        if (o.up) frac = 0.06 + (ri / (rays - 1)) * 0.88;       // 立扇：向上展开的半圆扇形（低空一排小扇子）
        else if (ri < 6) frac = 0.80 + 0.16 * (ri / 5);         // 左翼：144° → 173°
        else frac = 0.04 + 0.16 * ((ri - 6) / 6);               // 右翼：7° → 36°
        ang = -Math.PI * frac + rnd(-0.012, 0.012);
        sp = v0 * (0.55 + 0.45 * ((layer + Math.random()) / perRay));
        life = rnd(lifeMin, lifeMax);
      } else if (fw === 'ball') {
        // 圆点球：小半径、强阻力、几乎无拖尾 → 一颗颗圆点排成的发光小球
        // 半径用 sqrt 分布（从球心一直铺到边缘），是实心圆点球而不是空心圈
        ang = Math.random() * TAU;
        sp = v0 * Math.sqrt(Math.random());
        life = rnd(lifeMin, lifeMax);
      } else {
        // 牡丹 / 菊花：满球爆开。约 3 成火星作为“内芯”（另一颜色、飞得近、寿命稍短），
        // 外层火星半径用 sqrt 分布从 0.36 一路铺到 1，花朵从里到外都饱满，不会只剩一圈空壳
        ang = Math.random() * TAU;
        const u = Math.random();
        if (u < 0.28) {
          inner = true;
          sp = v0 * rnd(0.2, 0.42);
          col = cols.length > 1 ? cols[(ci + 1) % cols.length] : mixWhite(mainCol, 0.4);
          life = rnd(lifeMin, lifeMax) * 0.8;
        } else if (u > 0.93) {
          // 花心大亮星（约 7%）：颗粒更大更白、飞在中间层、烧得更久 → 花朵中间有几颗显眼的亮星，层次更真实
          star = true;
          sp = v0 * rnd(0.42, 0.72);
          col = mixWhite(col, 0.32);
          life = rnd(lifeMin, lifeMax) * 1.12;
        } else {
          sp = v0 * (0.36 + 0.64 * Math.sqrt(Math.random()));
          life = rnd(lifeMin, lifeMax);
        }
      }
      let sz = rnd(0.95, 1.75) * szK;
      if (star) sz *= 1.5;
      addSpark(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp, life * lifeMul, sz, col, {
        grav: g * rnd(0.8, 1.2), drag: drag * rnd(0.9, 1.1), tw: tw, trail: trail,
        crackle: (fw === 'chrys' || fw === 'peony') && !inner && Math.random() < 0.3
      });
    }

    // 4) 爆开瞬间的白热闪光 + 彩色环境光（核心闪光收敛一点，避免画面中间过曝成一团白）
    addFlash(x, y, (o.flashR || 44) * VS * Math.sqrt(sizeMul), mainCol, o.flashA !== undefined ? o.flashA : 0.34, 0.13);
    if (fw !== 'fountain' && fw !== 'ball') {
      addFlash(x, y, radius * 1.15, mainCol, 0.085, 0.32);
      addFlash(x, y, radius * 0.16, [255, 250, 235], 0.32, 0.09);
      // 参考视频里看不到明确的圆形冲击波，只有环形烟花 ring 才画光圈，其余花型更贴近真实
      if (fw === 'ring') addRing(x, y, mainCol, radius * rnd(1.0, 1.1), rnd(0.36, 0.52), 0.14);
      // 三朵“变公羊”的主角烟花（hero）额外加一圈金色冲击波，炸开的那一下比别的烟花更醒目
      else if (o.hero) addRing(x, y, mainCol, radius * 1.2, 0.6, 0.5);
    }

    // 5) 江面倒影
    addRefl(x, mainCol, o.refA !== undefined ? o.refA : 0.62,
      (o.refW || 0.15) * W * (0.7 + unit / Math.max(W, H) * 0.3),
      waterH * rnd(0.55, 0.85), rnd(2.0, 3.1));

    // 6) 彩色烟雾
    const smokeN = o.smokeN !== undefined ? o.smokeN : (fw === 'willow' ? 6 : fw === 'chrys' ? 5 : 3);
    const smokeA = o.smokeA !== undefined ? o.smokeA : 1;
    for (let j = 0; j < smokeN; j++) {
      addSmoke(x + rnd(-0.05, 0.05) * W, y + rnd(-0.035, 0.035) * H,
        rnd(0.055, 0.105) * Math.min(W, H * 1.2), cols[j % cols.length],
        rnd(0.075, 0.15) * smokeA, rnd(2.4, 4.4), rnd(-9, 9) * VS, rnd(-11, -2) * VS);
    }
  }

  /* =========================================================
   * 七、金色粒子造型（数字 / 2027 新年 / 光绘公羊）
   * ========================================================= */
  const shapes = [];

  function samplePoints(c, step, maxN) {
    const cw = c.width, ch = c.height;
    const data = c.getContext('2d').getImageData(0, 0, cw, ch).data;
    let arr = [];
    for (let y = Math.floor(step / 2); y < ch; y += step) {
      for (let x = Math.floor(step / 2); x < cw; x += step) {
        if (data[(y * cw + x) * 4 + 3] > 130) arr.push({ x: x - cw / 2, y: y - ch / 2 });
      }
    }
    if (maxN && arr.length > maxN) {
      shuffle(arr);
      arr = arr.slice(0, maxN);
    }
    return arr;
  }

  // 估算一段文字的“视觉宽度”（一个汉字/全角标点算 1，数字字母 + 号算 0.58），用来给每句快闪祝福语自动选字号
  function textUnits(s) {
    let u = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === ' ') u += 0.12;                     // 空格（已缩到很小）按 0.12 个字宽估算
      else if (/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(s[i])) u += 1;
      else u += 0.58;
    }
    return Math.max(1, u);
  }

  // 把一段文字画到离屏画布并采样成光点
  // strokeW > 0 时给文字再描一圈同色粗边（楷体笔画细，加粗后采样出来才饱满、看得清楚）
  // spaceScale：文字里含空格时用的“空格宽度倍率”，比如 0.28 表示空格只占字体默认空格宽度的 28%
  function sampleText(text, fontPx, fontFamily, stepFactor, maxN, strokeW, spaceScale) {
    const c = document.createElement('canvas');
    let g = c.getContext('2d');
    const font = 'bold ' + fontPx + 'px ' + fontFamily;
    g.font = font;
    const tw = Math.ceil(g.measureText(text).width);
    const cw = Math.ceil(tw + fontPx * 0.45);
    const ch = Math.ceil(fontPx * 1.45);
    c.width = cw; c.height = ch;
    g = c.getContext('2d');
    g.font = font;
    g.fillStyle = '#fff';
    g.strokeStyle = '#fff';
    g.lineJoin = 'round';
    const paint = function (txt, x, y) {
      g.fillText(txt, x, y);
      if (strokeW) {
        g.lineWidth = strokeW;
        g.strokeText(txt, x, y);
      }
    };
    if (spaceScale && text.indexOf(' ') >= 0) {
      // 逐字符绘制：空格宽度 = 字体默认空格宽度 × spaceScale，方便精确调 “+ n” 的间距
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      const spW = g.measureText(' ').width * spaceScale;
      const glyphs = [];
      let total = 0;
      for (let i = 0; i < text.length; i++) {
        const chr = text[i];
        const w = chr === ' ' ? spW : g.measureText(chr).width;
        glyphs.push({ ch: chr, w: w });
        total += w;
      }
      let px0 = cw / 2 - total / 2;
      for (let i = 0; i < glyphs.length; i++) {
        if (glyphs[i].ch !== ' ') paint(glyphs[i].ch, px0, ch / 2);
        px0 += glyphs[i].w;
      }
    } else {
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      paint(text, cw / 2, ch / 2);
    }
    const step = Math.max(2, Math.round(fontPx * stepFactor));
    return samplePoints(c, step, maxN);
  }

  // ---- 三只金色光绘公羊（2027 丁未羊年）：两张参考图采样出来的“金色光点阵” ----
  // 之前手绘的卡通盘角羊已经整体去掉，换成两张参考图的效果：腾空飞跃的金色光绘公羊。
  // 点阵是离线采样好、直接写死在下面两段字符串里的（运行时只解码，不加载任何图片）：
  //   1) 先按亮度把外圈糊光滤掉，只留下发光的金色线条像素，再沿着线条均匀撒点 → 约 2150 个勾勒出光绘线条的金色光点；
  //   2) 以整只羊外接框的中心为原点，把坐标归一化到 [-1, 1]；
  //   3) 每个点的 x、y 各量化成 2 位 36 进制字符（0 ~ 1295 对应 -1 ~ 1），一个点 4 个字符，整只羊约 8.6KB 文本。
  // GOAT_DATA_A：第一张参考图（朝右腾跃、头顶大卷角），给左、中两只公羊用；
  // GOAT_DATA_B：第二张参考图（朝左腾跃、长弯角向后飘），给右边那只公羊用。
  const GOAT_DATA_A = 'ka01p210n21bob1dmx1flc1hml1ho71hmd1jng1jou1jm41ln21lof1lpv1lli1nml1nnk1noy1nkc1plu1pmt1pns1poy1pkl1rlu1rmx1rnx1rpa1rkg1tli1tmn1tnq1tow1tpx1tl11vm01vn01vnz1vp41vq31vkl1xlk1xml1xnk1xoj1xpx1xkg1zle1zmd1znc1zob1zpt1zjh21l121m021n821o721pi21qi21kl23lm23mn23ns23oq23qe23k624l524mb24nk24oj24pz24jf26ki26lm26na26of26px26jb28ki28lw28n428oh28pn28qo28k42alb2an02aoh2aq52aj32ckg2cly2cob2cpg2cqw2cjy2elb2eob2epi2er22ejs2gkz2gob2gpc2gr72gjl2ikr2iof2ipe2ir72ijd2kkj2kol2kpj2krb2kjf2mke2mon2mpn2mr92mjh2olo2op02oqq2oio2qjs2qow2qpv2qrh2qjh2sof2spg2sr22sii2ujq2upe2ur42uig2wjn2wpe2wr72wim2xjq2xpg2xr42xia2zjd2zoy2zq12zrn2zim31jn31pp31rb31i633j533pe33qg33rv33iq35p435q735rr35ic37jo37q537rt37i639jb39px39rj39hz3biz3bpt3brf3bhp3dio3dpx3drh3dhj3fii3fpn3frd3fh93hi83hpi3hrj3hhb3jic3jpl3jrf3jhd3lig3lq13lrd3lh53ni63npi3nqs3ngy3phx3pmz3pqo3pgy3rhx3rn03rqs3rd03shl3sik3sqi3ss43shd3uic3un23uqo3ucx3whd3wic3wmt3wqd3ws43whh3yii3yq73yrv3yh240i240o340qu40gb42hh42o342qu42si42hb44kx44qi44s244gy46hz46oh46qy46gk48hj48oj48r248go4aht4aqe4ase4ah44ci84cqo4csm4ch54eou4er04egi4ght4gqo4grp4ggk4ii24iqs4irt4iss4ih04ki84kqq4krz4ksx4kgs4mhx4mqs4msa4mgb4nhn4nqg4ns84ngc4pht4pqo4ptp4pgk4rii4rr04rfx4thj4tqu4tfr4vhf4vqs4vft4xhl4xso4xfh4zhb4zqo4zts4zge51jy51sz51fn53hh53qb53ty53gc55jo55tw55fz57o357p257uc57g959nx59p059uc59fv5bjh5bon5bsq5bf85dhf5do75dpc5dug5dg35fnv5fow5fun5ffj5gnk5gon5gsq5geo5ih55inq5iso5ivi5ih95knv5ktb5keu5mj75ms65mvy5mfz5onk5otd5oef5qh25qna5qw45qf45shf5snk5se95uh45un05utb5ue35wh45wn45wsz5weq5yh95yn85ydc60f060mh60sx60ed62h562n262dg64fn64ml64wr64eh66mn66wz66eb68hh68n468dg6afg6amt6acn6bdz6bh56bn46bwb6bd06den6dmv6dqo6dc76fd66fh26fn86fbq6hcp6hdo6hmp6hpi6hby6jcx6jg76jn26job6jb16lc26ld26lh96lnq6loq6lax6nbw6ncz6nim6no16naa6pb96pc76ph06pnv6pow6pcp6rna6rol6r9u6tng6toq6th46vos6vhb6xpz6xhb6zh071wt71hd73x173pr74h776wd76pj78wr78pj7awl7apj7cpe7ehb7gh77ih77kwp7kpg7mp47ohb7qh47sp87svd7sio7uur7uvq7ulw7wul7wh47yly7yup7yhj7zp27zul7zls81ts81i283pa83ue83m085th85hf87m687t787hb89ou89sv89u289lu8bs28bt18bhd8dlu8ds28dt38dhf8flq8fs88ftj8fiq8hou8hth8his8jow8jhn8lly8l2r8nlo8nt98nim8pm48phf8rix8rou8rhp8sls8st78siz8uoo8uhp8wlk8wow8wht8ylo8yp28yi690lu90t590j592m492td92lb94oq94hv96l596ol96t796j998lm98p698i69akz9am09asz9aic9ckz9cm29ct39cis9ekr9els9esg9eii9gka9gl99gou9ght9ijh9iki9ilm9isc9iia9kk69klg9kp09kia9mk09ml99moq9mi49njn9nkv9non9nt59nix9pkv9poj9pt19piv9rkv9rol9rsz9rix9tkx9ton9tt19tiz9vkv9voo9vt79vjd9xkx9xoo9xt79xj99zka9zl99zs89zioa1joa1kna1ona1sxa1j3a3k2a3l1a3owa3iqa5joa5kna5ooa5t1a5jja7kia7ona7t1a7jja9kia9ona9t1a9jdabkcabosabt3abjnadkladowadt7adjuafolafsoafjnagklagp8agiqaikiaipaaiflakosakt5akosamt5amonaoszaoofaqsvaqh7aspcash4auowauh0awsuawofayt9ayseb0odb2t9b2oqb4odb6tdb6osb8o7batdbaolbbtsbbpabdo5bfs8bfodbhthbholbjnzblq1blo5bntlbnolbpo5brtqbroqbtnxbvtsbvojbxohbzo9c1o3c3nkc5pgc5nxc6thc6nzc8tqc8o3cau0caobccngcertcenxcgm2citycio5cknicmowcmmxcoofcomncqo1cqu4cqnocstwcsnmcuu2cus2cwnxcyn6czueczthd1n4d3mrd5u4d5nqd7mfd9tdd9mhdbu8dbmdddu8ddmddfu4dfm9dhu2dhm2djt5djlqdloldluidlmbdnu8dnm4dpt3dpl3drnkdrujdrnidtvkdtmxduutdum7dwohdwuldwm4dyo5dyp4dykie0mpe0nze0oye0uje0lqe2nae2o9e2p8e2uie2lwe4n6e4oye4q3e4une4m0e6nae6pee6u2e6kne8m7e8o7e8pve8uee8loeamveapleau2ealbecmjecppecu6ecl9eemjeepzeeueeelkegmlegq5eguleglueipteiuaeileekmjekqgekklemlsemq1emuaeml9enm7enqqenkneplmepqdepuaepl1erm0erqgerucerknetloetq7etuaetklevlqevqoevuievkzexmdextjexkgezloezqoezujezlbf1qif1uef1l9f3qdf3sqf3kzf5quf5htf7lyf7t5f7k6f9lkf9r9f9k2fbqmfbs8fbkpfdr6fduzfdqmffrlffkifhr2fhu2fhkpfirdfikcfkr6fku2fkqsfmtdfmkgforhfouifor6fqtjfqk4fsrdfsuxfsr6futyfuqyfwrxfwkefyrpfyjyg0rjg0jog2r9g2tqg2r7g4tsg4m0g6rxg6k2g8rrg8jngarjgajfgbrjgbhngdrlgdhngfrdgft1gfj3ghrlghugghj7gjrlgjxigjjdglrlglxcgliognlmgns2gnxognizgplsgps8gpxmgpiogrl3grs6grxegr9ygtj1gtrngtungtxmgt9wgvixgvrpgvwngvy1gvi6gxjygxt3gxx6gx9mgzikgzrrgzwbgzy5gzgyh1ioh1s4h1wph1y9h1geh3ieh3s6h3whh3ydh3gch5i0h5rph5tnh5y3h599h6h2h6i0h6s2h6u8h6y9h6fgh8goh8hnh8rhh8soh8w9h8ynh8flhagmhahlharnhasohaw2ha8shcfahcgohchnhcs1hcvbhcy9hceoheg1heh0heiiheskhey1he8thgfhhggghghfhgskhgxihg8ohif8hig7hih5hirhhisxhiyjhie7hkfhhkgghkhfhkj9hksahkvghk6mhmenhmflhmgkhmhjhmj1hmsmhmx4hm88hoefhofghogehohdhoichos1houzhoynhodthqeshqfrhqgqhqhphqiqhqsehqybhq88hse5hsf4hsg3hsh2hsi0hsrfhssxhsyfhs8chuebhufahugmhuhlhuikhuskhuybhu8ahwe3hwf2hwgyhwhxhwrxhwughwyhhw88hydxhyewhyhhhyrjhyuihyyfhy84i0dmi0eli0rbi0sqi0y3i07xi1dei1edi1rni1u0i1y7i17yi3dci3ebi3s2i3u2i3y9i37yi5d8i5e7i5rdi5thi5xsi57hi7cxi7dvi7fni7sei7xci7ydi78mi9dci9ebi9rri9sui9xqi97fibcpibdoibeuibs2ibt7ibxkib79id95iddaideoidrzidt9idxkid7bifcbifdaifejifhdifsuifxeif75ihc9ihdaihedihfcihrtiht7ihxzih7pijcpijdoijeoijfxijsoijxzij8eilcnildmileoilfrils2ilxuil8cinchindginehinfrins2inx2in79ipbyipcxipe7ipf6iprzipx6ip7firc2ird0ire5irf4irrxirxwir7nitc5itd4ite7itf6its2ity5it7piuc2iud0iudziuf2iux2iu75iw8miwcfiwdeiwfaiwvmiw6wiy8kiycdiydsiyrniy69j07jj0bsj0crj0osj0xoj079j2bej2cjj2gsj2xoj27dj4boj4cnj4hvj4uvj46qj68gj6c7j6ewj6tnj66mj87lj8boj8cnj8qoj86kja7tjabmjacnjaquja6kjc88jcbujch0jcxajc72je8vjechjej3jexgje75jgaxjgcjjgqijgxqjg8ajibyjiixjixiji77jk8xjkc0jkizjk2njm7vjmbmjmfajmxgjm7fjobgjochjox4jo77jpa0jpc0jpx8jp7bjr9wjrbwjrugjr6kjt8ijtb5jtc4jt6ejv8gjvbgjvu6jv6sjx8ijxbbjxm7jxxcjx7jjz9yjzbmjzu2jz6ck18ek1b5k1nek1x6k17dk38xk3b1k3c2k3tsk34sk57pk59hk5b5k5nek5x4k57hk791k7a8k7bmk7tuk76kk97vk99hk9b1k9kak9w9k96ikb7rkb97kbatkbbskbtlkb4bkd7jkd91kda0kdbokdt7kd43kf79kf91kfalkfbmkftdkf41kh7jkh97khatkhfhkhthkh3xki7bki8ikiaxkinikitjki6ekk7pkk8vkkavkknikkthkk3skm7hkm8okmackmbikmsqkmw2km6kko7xko91koazkonukotdko6ckq7pkq8tkqaxkqnvkqt9kq6iks7rks8sksb5kss4kstdks3aku7dku8gkuatkunqkusuku2xkw75kw8ikwaxkwnukwsvkw6kky8akyb9kynukysokywtky75l0azl0jsl0pil0t1l06wl2anl2fcl2ool2sxl26ul4ajl4fal4o9l4sml4wtl48xl6azl6nvl6s8l6vol679l8all8gcl8p6l8skl8wnl87rla8qlaazlanzlarxlavbla77lc86lcaelcfalcohlcs1lcvelc7dld8cldapldo7ldr9ldseldwlld7plfaplfollfrjlfuxlf6slha8lho3lhp2lhr0lhs2lhwllh8kljarljojljprljrrljwflj7pllagllobllpallrpllv9ll7xln8xlno3lnp6lnqilnrhlnv9ln7plp8olpb3lpp2lpq1lpr0lps1lpwllp8ilrbmlroylrpxlrqwlrutlr7vltalltowltpvltqultuplt7hlvlulvpalvq9lvr7lvv5lvaglxp2lxq1lxr0lxuzlxaelzoulzptlzqslzuxlzagm1ohm1pgm1qem1urm1agm3ojm3pim3qym32rm5o5m5pam5wbm5b3m6p2m6wbm6azm8ojm8urm8ahmao7map8maaemcnvmcowmc9wmeaxmeo7mew0meajmgi8mgj7mgnzmgoymga6mihpmij5min8mio7mivwmianmkismkjqmkn8mko7mkvwmkapmmiemmjsmmmtmmnsmmoqmmaemogwmojqmokpmompmonomoonmoaamqgomqjlmqkjmqlimqmhmqnmmqolmqa6msgomsjnmsklmslkmsmzmso3msvomsahmuiqmujqmukpmumrmunvmutwmua4mwgimwm2mwnmmwtnmwvymwb5mylomynqmytqmyw0myaxn0mzn0nxn0v5n0a8n1frn1n0n1o3n1v9n1agn3hbn3ncn3tdn3vdn3atn5mfn5nin5t7n5v7n5aln7lyn7non7tjn7vmn7b5n9mxn9sxn9v3n9ajnbg7nbnanbsxnbv1nbavndg9ndmrndnxnduzndaxnflynfnanft9nfahnhgsnhn0nht1nhv7nhb9njmvnjsxnja6nlbinlmpnlt1nlalnnfvnnmznntpnnavnpfxnpn0npupnpb7nrgbnrn2nrunnrbbntg9ntn6ntajnuflnulsnusqnuajnwbqnwlgnwsonwalnyfgnyl5nysunyapo0fto0m6o0tno0beo2k8o2mro2uco2cjo4k4o4sqo4aco6fjo6k2o6tbo6ajo8fjo8lbo8suo8u2o8bwoaivoajwoamfoatboabcocfpocj3ocm7oct7ocaeoefcoeluoet1oe9bogbwoglwogt7ogaaoifgoisgoitfoibiokhnokt5okapomfnomssomtsomfjoosuooaaopfeopsooptnopfaorseortdorfcotsmota8ovfaovsmovacoxfaoxskoxagozfgozsvozdgp1gbp1aap3f8p3t5p3eqp5hfp5ajp7h7p7anp9fgp9aepbfapba4pdf0pda0pfespfsipfelphhdpheopj8mpkespk9upmf0pma2pofapoefpq7vpselps9wpuf2pub7pw9opyenpyebq088q2ejq2biq4h5q4e3q695q8e5q89lqaeoqa9sqcefqc9jqdebqd93qfdvqf7jqh93qhdsqh6qqj7rqj93qjdsqj6gql7fql8tqld6qlh0ql6uqn7tqn8tqndmqngwqn6oqp7nqp8mqp9yqpgbqp69qr7tqr8sqrdiqrh0qr77qt86qt95qtdtqt5vqv7fqv8eqvd8qvh0qv6aqx7yqx97qxdoqx5hqz6gqz7fqz8eqzdcqzgyqz63r172r186r1d8r1gsr15zr36yr37yr3dcr3gqr35xr56yr593r5dir55cr76ir795r7dcr75er88xr8d4r84mra8srad2ra4wrc8trcd6rc4ureclregbre8krgd8rg5crictrigoric0rkd6rk8armcjrmgirm8eroclrogcro8krqchrqgbrq88rscbrsfzrs80ruc4ruftru7nrwb9rwfcrwgbrw7xryazryc5ryg1ry7fs0aes0bss0fts06ws17vs1b1s1c0s1g3s17hs38ss3b3s3f0s3gbs37ls58qs5aes5bcs5g1s57ns78ms79ms7als7fas76qs97ps98qs99os9ans9f8s96usb7vsb8vsb9usbdasbfxsb7dsd8csd9bsdessd3vsf7fsf8esff6sf6msh7pshf2sh6msj86sjfesj79slf2sl6ssnf0sn6sspeyspc9sreysrc2stenst6qsvcfsvewsvbkswe7sw6gsybusyelsybbt0ebt0b9t2e7t2cdt465t6cbt6e3t6bbt8dzt8cxta1ytcd2tc6itedctea4tg67tic2ti6etkcltk7ytmcltmbbtocttobotp6etrbwtr7nttc9ttb9tv63txbbtx6atzbqtzbbu17bu3bwu3beu56eu7bsu7b7u967ub61udbmudbbuf79uh61uj5tukbsukbeum6yuo65uq5nusb9usaxuu6suw5xuyequyb5v06mv25pv4bov4apv69ov85vva5lvcalvc6cvd5jvfaevf9yvh65vj5gvl5avnaavna0vp5gvr52vta8vt63vv5hvxacvx5xvz5cw14uw34uw54uw750w85gwa4qwe5rwg63wi5lwk4wwm4fwoacwo5rwq4bws91ws4fwu91wucfwu5pwwaaww4fwy8zwyalwy8ox0aax05cx29wx249x38xx343x58sx5aex55jx7a4x75ax99ux947xb93xb3xxd8oxd9wxd58xf9fxf4lxh93xh3xxj8mxj9oxj8ixl9mxl8ixn9jxn91xp8kxr27xt8xxt8gxv4wxw8zxw8ixy4uy095y08sy288y44oy638y88ey84lya49yc34ye2tyg4lyg49yi32yk84yk47ym2yyo4jyo3xyq30yr2pyt43yt34yv4fyv3oyx2vyz41yz3ez12xz341z33cz52xz73zz73iz930zb2lzd3kzd3azf30zh2nzj3mzj3czk30zm30zo32zq3ezs36zw';
  const GOAT_DATA_B = 'eq1te72wdr30es30dn32ej32fg32du34eq34cl36dp36el36fg36cy37du37eq37fm37cj39dj39ef39ff39b33bc83bda3beb3bff3bgg3bbn3dcl3ddu3df73dg73db33fbz3fcy3fdy3ffx3fak3hbg3hch3hdf3hfz3hgv3hax3jc43jd03jg13jgz3jat3lc13lcx3lgb3lh83lax3mce3meo3mgq3mag3oc23odn3of13ogz3oa73qbr3qcy3qf73qgq3q9s3sbe3sce3sfm3sh33s9w3ube3ud03ugt3u9m3wba3wc63wgx3w9m3yba3ycg3ygz3y9j40b740c640gr40ht409y41bn41h6419d43ax43bv43h1439745at45cc45hk45ag47bn47hl47ak49c449hv499m4bes4bhv4bab4dbx4dif4dag4fbv4f8u4gai4ghe4g924ias4iht4i9b4kbm4k8w4mat4mht4m9b4obg4ojf4oaq4qi44qa14shn4s8q4uai4ujh4u9w4vh64vjl4v944xao4x894za14zic4z9f51e75188539z53hx5389559y55ej55if558s57ak57f357ie579j59dh59fo59kq599z5afo5ain5a8f5cas5cic5c895ea15egb5eme5e9f5gd05gif5g845ia55ihp5i7w5k9q5kgm5kmc5k9d5mcp5mir5m945oa15oir5o845q9z5qip5q825ra55rif5r7u5t9o5til5t7n5v945vc15vm55v885xa95xin5x7l5z9h5zh55zl35z7y619o61he61m1617y63ag63j0637u659o65ir65m8659b66hp66m3669268hp68m368956ahn6ajb6a7t6c9d6ciy6cm56c806e9s6ej66em56e806gb76gjd6g7h6i946iiu6ilq6i7t6k9h6kj96km16k8w6lhx6ljh6llz6l976nj86nlq6n7l6pi66pjw6plz6p946rif6rl56r7e6t996tip6tkw6tlt6t7y6vih6vk26vky6vlt6v8n6xip6xkb6xl76x7c6z9k6zjj6zkj6zlg6z8y70in70kb70lb707l729u72jw72kw72m5728q74ir74k974l5747j768q76ip76k776l3767f789278it78kj78lg788w7aj07akz7a7j7cad7ckb7c767e9b7ejd7ekh7e767f8o7fbx7fjf7fkb7fo47f8l7hbn7hcj7hju7hkq7h847j9d7jbz7jcv7jk27j747l8l7lba7lc67ld27lk77l7c7n8j7nb87nc47nd07nk97n7n7p8j7pb87pcg7pdc7p7r7r8s7rbc7rc87rd47r7n7t8w7tb87tce7tda7t7l7u9b7ubg7uie7u807was7wdd7w7t7yai7yds7y9480dc807a82d2826v84d2846t86d8866z886c89d0896t8b6i8ddd8dct8f6i8hcx8h788j5v8lcg8l688ncn8n708ocv8o788q5z8sc48s688ucc8u708wcc8w708ybe8yeu8y7r90bz907892ax925v94az94bv947j95bp9580975k9b599d5e9f579h9s9h7j9j6t9k6p9max9ob59qb19sas9uaz9wb59yb89zbca143a5b5a7b8a9bgab3qaebiag3lak3lam3jao3daqceaqbtas43avbeaxbgazbkb1brb339b73bb837bad4babvbcbrbe97bg3hbibvbibibk4sbm3fbn90bn3ubp8ubp3sbr6xbrc6br8nbt3hbv7tbvbzbv68bx74bx84bxc1bx6cbz78bz84bzc2bz63c17wc1c2c15vc27ac2bxc25gc470c43wc672c64xc8btc84ucabrca4fcc7ecc49ce76ceu4ce72cgc4cgbtch78cjc4cjbnclvkclbxcn7lcp7hcrt6crbzct8dcv7jcxc6cxbzcy7td0cad08dd2d6d28hd4fod48dd6ccd67ud8ced88hdacgdabmdcchdcbkddcgddbkdf7ldhbndh7ldjbrdjcndjbzdl7pdnc6dn7tdpc8dp7tdrccdr7udscgds8dducpdu8bdwcpdw9zdy7he0cae0zze0bre2rme289e4cle47te6cee67ne7cae77ne9cge97pebceeb7jedbvedcred7uefceefqoef7uehclehs1eh84ejd2ej7nelclelrcel80emcyemrvem82eod2eorveo9feqcyeqrkeq7rescresrges7jeucteulteu7cewclewdpewrzew7neycneyeyeyxcey84f0eqf0s3f07lf1dpf1f0f1s5f17jf3dsf3eof3fkf3rzf37cf5cvf5emf5gef5sgf57uf7eof7s6f77lf9edf9fdf9slf97tfbehfbsgfb7jfdehfdsefd7cffejffsrff7rfgrofgszfgbnfieyfisvfi7lfkeyfksnfk7efmeqfmrxfmtcfmd8fof9fosvfo7afqehfqfkfqt8fq7ffsesfsfofssvfs7efueqfufmfusvfu7tfveufvfsfvsrfvypfvelfxfgfxrvfxt6fxcvfzf1fzg9fznafzstfz7eg1e7g1fig1mrg1nyg1szg17hg3ewg3fxg3mzg3nvg3szg37hg5ejg5fig5kwg5mng5njg5ong5t8g595g7emg7fig7lmg7mig7neg7oag7srg772g9e6g9fbg9ldg9meg9nag9o6g9s1g9teg995gbf0gbfvgblogbmkgbnggbocgbs1gbtjgbdlgceygcg1gclegcmagcn6gco2gcoygct0gc78gedwgef9gegbgelogemkgenggeocgepjget8ge8bggehggfxggl5ggm3ggmzggnxggosggs3ggtjggclgieygigbgil1gilxgimtgio4gip0girzgitagi78gkesgkg5gkkogklkgkmggko0gkp2gkqigkt6gk76gmejgmg5gmk9gml5gmm1gmn2gmojgmplgmsrgm6tgocrgof9gogqgokqgolmgomkgonggoougoq1got6gob7gqf9gqgzgqksgqlogqmkgqnggqodgqpjgqsrgq6xgrdagrgogrjugrksgrlogrncgro8grplgrspgrtrgrcggtgigthegtk2gtkygtmkgtnygtpfgts3gttjgt7fgvf9gvh8gvjjgvkfgvldgvntgvp4gvs1gvtagv74gxf5gxh6gxi2gxjdgxk9gxl5gxnvgxoygxpugxsxgx6xgzcagzh3gzhzgziygzjugzkqgzmrgzojgzpjgzsngz6nh1c2h1gzh1hxh1iwh1jsh1kqh1nrh1p7h1qzh1sxh16th3c2h3h3h3hzh3iuh3jqh3kmh3nrh3p0h3q1h3srh36nh5bxh5h1h5i4h5j0h5jwh5kuh5onh5q0h5skh5uqh5bth6h6h6ich6j8h6k4h6mth6oyh6qih6snh66rh8bzh8hkh8ifh8jbh8k7h8n1h8p4h8q7h8rvh8t8h86xhabzhahphailhajhhakjhao4hapdhaqxhas8hatcha74hchkhcifhcjbhckmhcmxhcphhcr3hcsihctthcbghehzheiwhekjhemxheosheq0herthet6he6vhgbvhgjyhgmnhgowhgq7hgrohgt2hg6thibkhijohimehipdhiqfhirqhiszhi6thkbehkjohkmkhkpmhkqzhkrvhktchk6zhlbihljfhlmmhlpuhlr7hls6hltthl7lhnj0hnlxhnpmhnqihns5hntwhnb3hpiyhpmnhppqhpqohps6hp6ghrb5hriuhrmmhrpyhrt0hryxhrb3htithtpohtqkhttnhtb1hviahvlkhvqdhvthhv8fhxhahxjlhxqfhxtjhxaxhzi2hzj4hzqihztehz78i0bni0iwi0qki0tfi078i2bii2q1i2qxi272i4bci4q1i4qxi46ri6a9i6g3i6qmi6t0i67ai8b5i8qgi8s6i86xiaasiapoiaqviaskia70icavicqdicrxic6xieaqieqmiescie74ifaoifqiifsiif76ihasihqqih74ijaoijqkij6pilagilqsil74inasinqxin7eipbtipr9ipadirquir6ritabitq5itskit7yiukhiureiu84iwasiwrbiw7eiyakiyr1iy7cj0aij0r1j07aj2aej2r3j27ej4akj4r5j47hj6aqj6rgj68lj8mkj86tj9a7j9r9j97ajba9jbrejb7hjdadjdrgjd7pjfamjfrqjf90jhamjhrojh7pjjadjjrbjj7fjla9jlr3jl6kjn9yjniljnrkjn7wjoakjomijorqjo82jqaijqqfjqrrjq82jsaijsqzjs7eju9wjuijjurgju82jwazjwqvjw7njya3jymkjy6rk09mk0aik0rek082k2abk2rbk27wk4a5k4rek480k59yk5rgk58ok7qsk77wk99yk9rck982kb9ykbqukb6nkd9wkdr9kd88kfabkfrmkf9hkhqzkh8hkja1kjr1kj72kk9okkr1kk7ekmabkmrikm8wkokuko89kqa5kqrqkq9kkslzks6tku9jkuhakurqku9fkwcekw8hkya5kyreky9bkzaikzrqkz94l1adl1rcl194l3a9l3rgl397l5ael5rrl59dl7lel78ql99sl9qsl98qlb9olbqklb8lld9qldqxld92leadle86lg9qlgrelg9mlirvli9slkrvlk9mlmrklm9bloaklow3lo9wlqqolq9blsaklsrvls9jltkultqglt99lvkjlvqflv90lxa1lxlslxvqlx9qlzlelzx5lz9qm1kum1rxm19fm3jqm3rmm39bm5amm5qvm53wm79wm7l9m73om897m8dhm8m5m83jma4fma9qmajumarkma3smc4qmc9smcjjmcr3mc3jme4fme5ime9ymek2merrme3omg4omg5qmg9kmgedmgmemgrqmg3lmi55mi6ami9ymiitmimxmi39mk5emk6cmk9jmkakmklzmkrrmk3jmm5xmm8ymma1mmj0mmmzmm37mn4mmn6pmn9kmnaomnltmnn2mn3bmp6lmp7jmp9qmpb3mplvmpmzmptnmp4umr72mr82mr8ymr9ymrb3mrijmrmrmr30mt57mt7fmtadmti8mtmnmts8mt70mv80mvagmvfzmvm8mvn4mv34mx86mx95mxa5mxe0mxm8mxn4mx30mz8umz9qmzammze9mzmemzs1mz39n19dn1ain1d0n1men1nan134n29on2b5n2hkn2n1n2sgn27cn4dln4mmn4s1n430n6bgn6h8n6n6n6sln64bn8dwn8mnn8qin82unae0nal9nar3na2rnce2ncmtncp0ncuwnce6nemvnes8netpnedsnggonglengnjngt8ng36niebnildnipfnit4ni2ynjdynjkbnjnnnjt6nju2njuynj5anlfznln2nlsknltnnlujnlvhnldsnnn2nno4nntfnnubnnvdnn3lnpdlnpj0npnrnpt0nptwnpv4np34nrcnnrjhnrnxnrtenrubnrvjnr3lnte0ntj9ntntntt4ntu0ntvjnt39nv5knvdunvgxnvnxnvt4nvu2nvvonv3jnxcxnxemnxj8nxo4nxtjnxufnxvbnx30ny43nydpnyeqnyiynynxnythnyv4ny32o065o0dwo0euo0j6o0szo0w5o043o2dfo2efo2ino2oao22yo44do4dro4gbo4o0o4t8o43wo66to6e6o6ldo6rvo63lo87lo8e2o8i6o8o6o8tlo86roadloaemoag9oao6oatnoa4doccvoce6ocf1och6ocohoctuoc72odd8ode6odf1odhrodocodttod3jof7wofdjofejofhrofonofu0of36oh7aoh8dohdaohe9ohhkohojohtwohv2oh7joj8nojdrojemojhiojoroju8oj3dol7wolcjoldyoleuolh5olopoltlolv2ol7pon8lond8onebonf7ong3ono2onp7ontyonuuon49op89opceopdwopf3opg5opo8oppdopteopu9opv5op7hor8forclordnorf3orfzoroyorsportuoruqor3jos82os8yosclosdnosgkosowospsost6osu2osv0os4gou8qoubroucvoudwoulvoup7ouq3outfouubou3dow7low94owbpowcnowdpowelowolowpmowrqowtfowubow3hoy7joy90oy9woybtoyd0oye0oyewoylsoypboyquoysioytpoyuloy3mp08up09qp0aop0cjp0dpp0f1p0lxp0pdp0srp0ttp0upp03mp28up29qp2bcp2clp2e2p2oup2pwp2snp2tjp2unp23sp499p4a5p4bmp4chp4e9p4p9p4q5p4r1p4sxp4uup44dp69dp6a9p6bcp6c8p6e7p6p2p6pyp6qup6rxp6svp6vkp678p79yp7atp7btp7cpp7m5p7plp7qip7rep7sep7vbp76vp99qp9amp9bmp9chp9mtp9q3p9r3p9s1p9v7p96tpb9wpbaspbbrpbf3pbpupbqqpbrmpbu8pb66pd9zpdavpdbrpdm3pdpwpdqspdropdv9pd6npfaepfbapfc6pfpwpfqspfropfvjpf6tphakphbgphm7phqfphrbphvhph6lpjaepjbapjmcpjqxpjvhpj6pplakplbgplrgpl3qpm9ypmbmpmqopmvdpm6cpoakponnporkpovhpo65pqa1pqncpqqxpqrtpqyrpq6gpsmmpso0psr9pstjps41pu6cpumppunrpuriputwpu4qpw9jpwn4pwropwvmpw5xpy9opyn6pyohpyu4py4vq09bq0mvq0ntq0rxq0voq05qq19mq1njq1qzq1v9q143q35vq3n4q3ojq3vhq359q590q5nnq5onq5u4q54vq75rq7naq7ofq7pbq7u6q743q95oq9ntq9orq9pmq9qiq9vdq955qb92qbocqbp7qbqsqbubqb4fqd8jqdo8qdp4qdq0qdrcqdvoqd8bqfohqfpdqfqkqfusqf4uqg8jqgq9qgufqg40qi8dqiquqiupqi4xqkq3qkrqqkvsqk7yqmroqmvqqm7eqorgqovjqo51qqqsqqunqq43qs7nqssaqsvyqs70qurmquvoqu5oqvrtqvvoqv5qqxrzqxw3qx5qqzs8qz4br16pr1ser151r36ir3uwr34xr56er5s8r545r766r7s3r745r966r9sar945rb63rbscrb49rcrercvurc5oresare45rgrxrgw5rg5trivwri5qrkv7rk4brmserm41ros1rowbro5vrqw9rq5vrrw9rr61rtw9rt5xrvvzrv5vrxwdrxs8rz4bs1vjs14fs3w1s34xs5wgs54us6sts63ws86gs8w7s84qsa6tsawesa4qsc6vscwbsc4vse72sewmse57sgqbsg3lsi5asiqxsiwdsi4xsk6xsksxskwxsk59sl78slwmsl4qsn74snvqsn49sp70spvwsp4bsr6ksrt4sr3hst6kstt0st39sv5csvs1svx1sv5asxs1sxwxsx4dsz7fszw1sz40t06it0tat0x8t05gt2s3t2wzt247t47ct4vut432t65qt6s3t6w3t637t86it8t2t8wst837ta6ktatetaxata5qtc7ctctrtcxntc5xte7ftew7te30tf6itfsatfx7tf3oth6ith7fthvzth2utj65tj72tjtetjxatj3qtl6ltl7htlx1tl3otn6ntn7jtnxctn3dtp6ltp7htpxgtp3ftr6ptrsatrxmtr68tt76ttwbtt2ptu70tusitu2htw6ztwsktwyvtw6xtysityxpty2yu07au0sru0xgu02lu278u2t4u2xiu22ju47fu4thu4wgu437u6seu6uhu6xxu67eu8tcu8xvu8sgu9tcu9xmu939ubsxubupub28udspuduhudx3ud3duftcufwguf39uhtfuhwguh36ujtcujwduj1xult2ulunulwvul2nuntlunv2unyiun36uptwupwiupylup2cuqtnuquyuqyiuq1xustcusuluswxusyyus2yuutruuv0uuynuu24uwtnuwuuuwxguw26uy1pv01ev232v22wv42sv52wv71cvb1jvd1pvf1nvh1jvj2dvk1hvm1gvo18vs1avw20vz14w30zw70twb0xwd11we0vwg0vwi28wk0iwo0rwq0zws0twt0nwv0mwx0nwz0ex120x11tx31lx50rx724x716x80axa18xa0ixc1exc0pxe1lxe0xxg0cxi18xi0rxk0exm1axm14xn0zxp18xr0nxz';

  // 把 36 进制压缩字符串还原成 [-1, 1] 的归一化坐标数组（页面加载时解码一次，存起来反复用）
  function decodeGoatData(str) {
    const out = [];
    for (let i = 0; i + 3 < str.length; i += 4) {
      // 前 2 位是 x，后 2 位是 y；647.5 = 1295 / 2，正好把 0~1295 映射回 -1~1
      out.push({
        x: parseInt(str.substr(i, 2), 36) / 647.5 - 1,
        y: parseInt(str.substr(i + 2, 2), 36) / 647.5 - 1
      });
    }
    return out;
  }
  const GOAT_PTS_A = decodeGoatData(GOAT_DATA_A);
  const GOAT_PTS_B = decodeGoatData(GOAT_DATA_B);

  // 取出一只光绘公羊的光点阵（坐标已乘上 size，直接就是相对羊身中心的像素偏移）
  // pose = 'A' 朝右腾跃 / 'B' 朝左腾跃；size 是“半高”基准，整只羊实际高度约 2*size
  // 手机端粒子预算有限，等间隔抽稀到 850 个点，轮廓依然完整
  function sampleGoat(size, pose) {
    const src = pose === 'B' ? GOAT_PTS_B : GOAT_PTS_A;
    const maxN = IS_MOBILE ? Math.min(850, src.length) : src.length;
    const step = src.length / maxN;
    const out = [];
    for (let i = 0; i < maxN; i++) {
      const p = src[Math.floor(i * step)];
      out.push({ x: p.x * size, y: p.y * size });
    }
    return out;
  }

  // 把采样点变成“会聚拢 / 会散开”的粒子集合
  // mode = 'center'：所有粒子从 (cx, cy) 周围一小团里聚出来（数字、光绘公羊）
  // mode = 'local' ：每颗粒子在自己目标位置附近闪出来再聚到位（文字 2027 / 新年快乐，原地聚成字不拖长尾巴）
  // transOpts: { rad 初始散布半径, delaySpread 出现先后随机差, dur 聚拢用时 }
  // meta.xrDelay：按 x 从左到右再加一段延迟（「新年快乐」就是靠它一个字一个字写出来）
  function buildShapeObj(local, cx, cy, mode, transOpts, meta) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < local.length; i++) {
      const l = local[i];
      if (l.x < minX) minX = l.x;
      if (l.x > maxX) maxX = l.x;
      if (l.y < minY) minY = l.y;
      if (l.y > maxY) maxY = l.y;
    }
    const spanX = Math.max(1, maxX - minX);
    const cols = meta.cols || [P.gold, P.amber, P.warm];
    const sizeMul = meta.sizeMul || 1;
    const fx = meta.fx || '';   // 展开特效（快闪祝福语每句不一样）：落雨 / 升起 / 合拢 / 绽放 / 闪现 / 旋涡 / 卷轴 / 斜扫，空 = 原来的原地聚拢
    const pts = [];
    const jit = meta.jitter || 0;   // 采样点随机抖动（打破规则网格，让粒子看起来是自然散落的星火而不是点阵）
    const xrDelay = meta.xrDelay || 0;
    for (let i = 0; i < local.length; i++) {
      const l = local[i];
      const tx = cx + l.x + (jit ? rnd(-jit, jit) : 0);
      const ty = cy + l.y + (jit ? rnd(-jit, jit) : 0);
      const xr = (l.x - minX) / spanX;
      const delayBase = Math.random() * (transOpts.delaySpread || 0.3);
      let sx, sy, delay;
      let pol = null;   // 旋涡特效专用：记下每颗粒子的极坐标起点，绘制时按极坐标插值就能走出螺旋线
      if (fx === 'rain') {          // 落雨：从画面上方竖直砸下来（像流星雨，适合「落幕」）
        sx = tx + rnd(-14, 14) * VS; sy = ty - H * 0.42; delay = delayBase + xrDelay * xr;
      } else if (fx === 'rise') {   // 升起：从下方（江岸方向）涌上来（适合「登场」）
        sx = tx + rnd(-12, 12) * VS; sy = ty + H * 0.36; delay = delayBase + xrDelay * xr;
      } else if (fx === 'sides') {  // 合拢：左半边从屏幕左边、右半边从屏幕右边水平飞进来
        const dir = tx >= cx ? 1 : -1;
        sx = tx + dir * W * (0.34 + rnd(0, 0.12)); sy = ty + rnd(-18, 18) * VS; delay = delayBase + xrDelay * xr;
      } else if (fx === 'star') {   // 绽放：所有粒子从文字中心向四周炸开（带一点回弹，像一朵烟花炸成字）
        const ang = Math.atan2(ty - cy, tx - cx), d = Math.hypot(tx - cx, ty - cy);
        sx = cx + Math.cos(ang) * d * 0.05; sy = cy + Math.sin(ang) * d * 0.05; delay = delayBase;
      } else if (fx === 'pop') {    // 闪现：原地出现，靠“从小到大弹一下”冒出来
        sx = tx; sy = ty; delay = delayBase;
      } else if (fx === 'scroll') { // 卷轴：从正中间一条竖线向左右两侧刷开（越靠外的粒子越晚出发）
        sx = cx + (tx - cx) * 0.05; sy = ty + rnd(-3, 3) * VS;
        delay = Math.abs(xr - 0.5) * 0.24 + delayBase * 0.3;
      } else if (fx === 'diag') {   // 斜扫：从左上往右下斜着扫进来（每颗粒子出发距离随机错开一点，免得挤成一条实心白带）
        const k = rnd(0.72, 1.38);
        sx = tx - W * 0.28 * k; sy = ty - H * 0.20 * k; delay = delayBase + xrDelay * xr;
      } else if (fx === 'vortex') { // 旋涡：起点在目标外侧多转 85°~140° 的地方，绕着文字中心螺旋卷入
        const a1 = Math.atan2(ty - cy, tx - cx);
        const r1 = Math.hypot(tx - cx, ty - cy);
        const da = rnd(1.5, 2.45);
        const r0 = r1 + Math.min(W, H) * 0.22 + rnd(0, 60) * VS;
        sx = cx + Math.cos(a1 + da) * r0; sy = cy + Math.sin(a1 + da) * r0;
        delay = delayBase + xrDelay * xr;
        pol = { a1: a1, da: da, r0: r0, r1: r1 };
      } else {
        const rad = transOpts.rad || 40;
        const ang = Math.random() * TAU;
        const rr = Math.sqrt(Math.random()) * rad;
        // 原地聚拢：起点就在目标点周围；从中心聚拢：所有粒子从形状中心附近出发
        const bx = mode === 'local' ? tx : cx, by = mode === 'local' ? ty : cy;
        sx = bx + Math.cos(ang) * rr;
        sy = by + Math.sin(ang) * rr;
        delay = delayBase + xrDelay * xr;
      }
      const dur = transOpts.dur ? rnd(transOpts.dur * 0.78, transOpts.dur) : rnd(0.42, 0.66);
      const coreRate = meta.coreRate !== undefined ? meta.coreRate : 1;   // 白热亮心的比例（文字调低一点，笔画不会糊成白色）
      const pt = {
        tx: tx, ty: ty, sx: sx, sy: sy, delay: delay, dur: dur,
        size: rnd(1.35, 2.35) * VS * sizeMul,
        ph: Math.random() * TAU, spd: rnd(2.2, 4.4),
        ft: rnd(0.65, 1.4),   // 散开时每颗粒子消失的快慢略有不同 → 看起来是碎成一块块再消失
        core: Math.random() < coreRate,
        big: Math.random() < (meta.bigRate || 0.08),
        ci: (Math.random() * cols.length) | 0
      };
      if (pol) { pt.a1 = pol.a1; pt.da = pol.da; pt.r0 = pol.r0; pt.r1 = pol.r1; }
      pts.push(pt);
    }
    return {
      pts: pts, cx: cx, cy: cy, halfW: (maxX - minX) / 2, halfH: (maxY - minY) / 2,
      appear: meta.appear || 0.8, hold: meta.hold || 1, fade: meta.fade || 0.8,
      cols: cols, arc: meta.arc || 0, createT: 0, kind: meta.kind || '', fx: fx,
      driftX: meta.driftX || 0,   // 整体向右漂移速度（公羊是静止的，这个值是 0；保留字段给倒影/谢幕位置用）
      glowA: meta.glowA !== undefined ? meta.glowA : 1   // 粒子外层柔光的强弱（数字调暗一点，颜色才保持金黄不发白）
    };
  }

  // 快闪短句“展开特效”的飞天缓动：同样的 0→1 飞行进度，不同特效的节奏不一样
  function easeFx(fx, pr) {
    if (fx === 'rain') return pr * pr;                      // 落雨：越落越快（像被吸下去）
    if (fx === 'star' || fx === 'pop') {                    // 绽放 / 闪现：冲过头一点点再回弹一下
      const s = 1.35, q = pr - 1;
      return 1 + (s + 1) * q * q * q + s * q * q;
    }
    if (fx === 'vortex') return 1 - Math.pow(1 - pr, 2.4); // 旋涡：一进来很快，快到位时慢下来
    return 1 - Math.pow(1 - pr, 3);                         // 其余特效：先快后慢稳稳冲到位
  }

  function createShape(def) {
    let shape = null;
    if (def.kind === 'digit') {
      const local = sampleText(def.text, L.fsDigit,
        '"Arial Black", Impact, "Microsoft YaHei", "PingFang SC", sans-serif', 0.024, 640);
      const cx = W * 0.49, cy = L.cyDigit;
      // 数字出现时先来一小团金色火花做“引子”，粒子再从这一团里迅速聚成数字；
      // 收敛范围更小、更快（0.5s 内成形），停留 0.36s 后轻轻散开
      burst(cx, cy, { fw: 'peony', cols: [P.gold, P.warm], count: 20, speed: 0.04, size: 0.75, smokeN: 0, refA: 0.24, flashA: 0.2, flashR: 26 });
      shape = buildShapeObj(local, cx, cy, 'center', { rad: Math.min(W, H) * 0.07, delaySpread: 0.18, dur: 0.34 }, {
        appear: 0.5, hold: 0.36, fade: 0.2,
        cols: [P.gold, P.amber, P.warm], bigRate: 0.08, sizeMul: 1.12, kind: 'digit', glowA: 0.5,
        jitter: Math.max(2, L.fsDigit * 0.017)   // 打散点阵，变成自然散落的金色星火
      });
    } else if (def.kind === 'year' || def.kind === 'greet') {
      let local, cx, cy, meta, trans;
      if (def.kind === 'year') {
        // 「2027」：4.56s 出现（0.5s 内在原地聚成字），停留到约 7.2s 才开始散开消失（比原来多停 0.5s）
        // 采样更密（0.032）+ 颗粒抖动，笔画连成一条条饱满的金色星火带，不再是稀疏的“点阵”
        local = sampleText('2027', L.fsYear,
          '"Arial Black", Impact, "Microsoft YaHei", "PingFang SC", sans-serif', 0.032, 1500);
        cx = W * 0.5; cy = L.cyYear;
        // 原地闪出来再聚到位 + 从左到右轻微错开，像一笔扫过去把字“点”出来
        trans = { rad: Math.min(W, H) * 0.09, delaySpread: 0.08, dur: 0.4 };
        meta = {
          xrDelay: 0.06, appear: 0.52, hold: 2.12, fade: 0.68, sizeMul: 0.88, bigRate: 0.15, kind: 'year',
          glowA: 1.05, coreRate: 0.7, jitter: Math.max(1.5, L.fsYear * 0.032 * 0.42)
        };
      } else {
        // 「新年快乐」：参考视频里是 4.7~6.1s 从左到右一个字一个字写出来的
        // 字放大 + 采样更密 + 颗粒更小 + 几乎不加粗 → 笔画之间不黏连，四个字清晰好认
        local = sampleText('新年快乐', L.fsNewYear,
          '"STKaiti","KaiTi","Kaiti SC","Microsoft YaHei","PingFang SC",serif', 0.035, 1900, L.fsNewYear * 0.012);
        cx = L.cxNewYear; cy = L.cyNewYear;
        trans = { rad: Math.min(W, H) * 0.04, delaySpread: 0.07, dur: 0.28 };
        meta = {
          xrDelay: 1.0, appear: 1.15, hold: 1.15, fade: 0.34, sizeMul: 0.62, bigRate: 0.14, kind: 'greet',
          glowA: 0.62, coreRate: 0.25, jitter: Math.max(1.0, L.fsNewYear * 0.035 * 0.3)
        };
      }
      meta.cols = def.kind === 'greet' ? [P.gold, P.amber, P.orange] : [P.gold, P.amber, P.warm];
      shape = buildShapeObj(local, cx, cy, 'local', trans, meta);
    } else if (def.kind === 'wish') {
      // 「烟火向星辰 / 所愿皆成真」：在一串快闪祝福语之后出现，作为整段文字的收束，
      // 分两行（line=0 上行 烟火向星辰，line=1 下行 所愿皆成真），沿用「新年快乐」的金色楷体质感，
      // 从左到右逐字写出，最后变淡飘落，正好接上后面的蓄势段
      const text = def.line === 0 ? '烟火向星辰' : '所愿皆成真';
      const local = sampleText(text, L.fsWish,
        '"STKaiti","KaiTi","Kaiti SC","Microsoft YaHei","PingFang SC",serif', 0.035, 2000, L.fsWish * 0.012);
      const cx = W * 0.5, cy = def.line === 0 ? L.cyWish1 : L.cyWish2;
      shape = buildShapeObj(local, cx, cy, 'local', { rad: Math.min(W, H) * 0.035, delaySpread: 0.06, dur: 0.28 }, {
        xrDelay: 0.5, appear: 0.95, hold: 1.45, fade: 0.45, sizeMul: 0.64, bigRate: 0.12, kind: 'wish',
        glowA: 0.62, coreRate: 0.25, jitter: Math.max(1.0, L.fsWish * 0.035 * 0.3),
        cols: [P.gold, P.amber, P.orange]
      });
    } else if (def.kind === 'line') {
      // 「2026落幕 → 2027登场 → 愿我们 → 新的一年 → 健康+n → 好运+n → 财富+n → 凡是过往，皆为序章」
      // 一串快闪祝福语：每句单行居中、按字数自动定字号（长句自动缩小，保证不超出屏幕），
      // 从左到右快速写出，短停一下就飘散，紧接着下一句，像字幕一样一句接一句
      // 文本可以用 \n 手动换行（长句换两行 → 每行更窄、字能放大，笔画不挤在一起）
      const rows = def.text.split('\n');
      let maxUnits = 1;
      for (let ri = 0; ri < rows.length; ri++) maxUnits = Math.max(maxUnits, textUnits(rows[ri]));
      // 字号尽量大（普通句桌面最高 0.14H；def.big 的 7 条短句字号放大 1.5 倍 → 最高 0.21H），
      // 同时限制整行宽度不超出屏幕（普通句 0.50W、放大句 0.62W；竖屏 0.66W / 0.86W）
      const fs = Math.min(
        H * (portrait ? 0.105 : 0.14) * (def.big ? 1.5 : 1),
        W * (portrait ? (def.big ? 0.86 : 0.66) : (def.big ? 0.62 : 0.50)) / maxUnits
      );
      const lineH = fs * 1.16;
      const local = [];
      for (let ri = 0; ri < rows.length; ri++) {
        const pts = sampleText(rows[ri], fs,
          '"STKaiti","KaiTi","Kaiti SC","Microsoft YaHei","PingFang SC",serif', 0.035, 1500, fs * 0.012, 0.28);
        const yoff = (ri - (rows.length - 1) / 2) * lineH;
        for (let k = 0; k < pts.length; k++) {
          local.push({ x: pts[k].x, y: pts[k].y + yoff });
        }
      }
      // 长句（「凡是过往 / 皆为序章」两行共 8 个字）采样点远比其他句多，飞到一半容易叠成一大片白，
      // 统一抽稀到最多 1600 个点（短句本来就不到 1600，不受影响）
      if (local.length > 1600) { shuffle(local); local.length = 1600; }
      // 每句快闪祝福语换一种“展开特效”（def.fx，见 buildShapeObj / easeFx / drawShapes）：
      // 落雨(rain) → 升起(rise) → 两侧合拢(sides) → 中心绽放(star) → 原地闪现(pop) → 旋涡卷入(vortex) → 卷轴展开(scroll) → 斜向扫入(diag)
      // 整体节奏不变（起笔约 0.95s、停留 0.75s、飘散 0.45s、句间隔 1.75s），只是粒子“怎么飞到位”各不相同。
      // 每种特效的“粒子飞入用时 / 随机先后 / 从左到右的错开量”按飞行距离微调，保证 0.95s 内全部到位
      const fx = def.fx || 'sweep';
      const FX = {
        rain:   { dur: 0.50, delaySpread: 0.08, xrDelay: 0.34 },
        rise:   { dur: 0.50, delaySpread: 0.08, xrDelay: 0.34 },
        sides:  { dur: 0.50, delaySpread: 0.18, xrDelay: 0.22 },
        star:   { dur: 0.56, delaySpread: 0.06, xrDelay: 0 },
        pop:    { dur: 0.32, delaySpread: 0.45, xrDelay: 0 },
        vortex: { dur: 0.56, delaySpread: 0.08, xrDelay: 0.26 },
        scroll: { dur: 0.50, delaySpread: 0.06, xrDelay: 0 },
        diag:   { dur: 0.48, delaySpread: 0.14, xrDelay: 0.28 },
        sweep:  { dur: 0.28, delaySpread: 0.06, xrDelay: 0.50 }   // 兜底：原来的“从左到右快速写出”
      };
      const fxc = FX[fx] || FX.sweep;
      shape = buildShapeObj(local, W * 0.5, L.cyLines, 'local', { rad: Math.min(W, H) * 0.035, delaySpread: fxc.delaySpread, dur: fxc.dur }, {
        xrDelay: fxc.xrDelay, appear: 0.95, hold: 0.75, fade: 0.45, sizeMul: 0.64, bigRate: 0.1, kind: 'line',
        glowA: 0.62, coreRate: 0.25, jitter: Math.max(1.0, fs * 0.035 * 0.3),
        fx: fx,
        cols: def.cols || [P.gold, P.amber, P.orange]
      });
    } else if (def.kind === 'goat') {
      const s = L.goats[def.idx];
      // 左、中两只用第一张参考图的姿态（朝右腾跃），右边那只用第二张参考图的姿态（朝左腾跃）
      const local = sampleGoat(s.size, def.idx === 2 ? 'B' : 'A');
      // 三只公羊配色沿用参考视频：左边金橙、中间正金黄最亮、右边粉紫
      // （右边不用接近白色的 warm，否则两千多个光点叠在一起会发白，失去粉紫的色调）
      const cols = def.idx === 0 ? [P.amber, P.gold, P.orange]
        : def.idx === 1 ? [P.gold, P.warm, P.amber]
        : [P.pink, P.magenta, P.purple];
      // 三只公羊约好都在 10.11s 散开：越晚出场的停留时间越短
      // （8.64/8.82/8.94 出场 + 0.6s 显形，停留比之前少约半秒）
      const holdBy = [0.69, 0.87, 0.57];
      shape = buildShapeObj(local, s.x, s.y, 'center', { rad: s.size * 1.05, delaySpread: 0.14, dur: 0.46 }, {
        appear: 0.6, hold: holdBy[def.idx], fade: 0.3,
        cols: cols, bigRate: 0.05, sizeMul: 0.75, kind: 'goat',
        // 光绘质感：光点都落在“亮线”上、点与点叠得很密，所以柔光和亮芯都要收着给，不然会叠成一团白；
        // 少量十字星芒 + 抖动 → 像一笔一笔画出来的金色光线，还能看见细碎的闪光
        glowA: 0.35, coreRate: 0.2, jitter: s.size * 0.008,
        arc: s.size * 0.28                                   // 汇聚时带一点上抛弧线，像被烟花“托”上去
        // 公羊不做任何动作：不跳、不飘、不转、不拉伸，成形后原地亮着，停够时间就散成金火花
      });
    }
    if (shape) {
      shape.createT = showT;
      shapes.push(shape);
    }
  }

  function updateShapes(dt) {
    for (let i = shapes.length - 1; i >= 0; i--) {
      const sh = shapes[i];
      const age = showT - sh.createT;
      if (age > sh.appear + sh.hold + sh.fade) { shapes.splice(i, 1); continue; }
      // 成形“点亮”瞬间：加一层柔和的金色闪光，数字/文字/光绘公羊出现得更有仪式感
      if (!sh.lit && age >= sh.appear * 0.92) {
        sh.lit = true;
        if (sh.kind === 'digit' || sh.kind === 'year' || sh.kind === 'greet' || sh.kind === 'wish' || sh.kind === 'line') {
          addFlash(sh.cx, sh.cy, Math.max(sh.halfW * 1.3, 44), [255, 214, 140], 0.14, 0.26);
        } else if (sh.kind === 'goat') {
          addFlash(sh.cx + sh.driftX * age, sh.cy, Math.max(sh.halfW * 1.1, 40), [255, 220, 160], 0.12, 0.24);
        }
      }
      // 光绘公羊谢幕：保持时间一到，整只羊“嘭”地散成一团金色下垂火花（约 10.11s：等「新年快乐」消失、三朵主角烟花慢慢升空炸完，公羊才出场）
      if (sh.kind === 'goat' && !sh.burstDone && age >= sh.appear + sh.hold) {
        sh.burstDone = true;
        burst(sh.cx + sh.driftX * age, sh.cy, {
          fw: 'willow', cols: [P.gold, P.warm, P.amber], count: 84, speed: 0.085,
          size: 0.9, smokeN: 3, smokeA: 0.9, refA: 0.45
        });
      }
      // 字形稳定燃烧时，偶尔飘落金色余烬，像真的烟花在燃烧；
      // 光绘公羊不做任何动作（不跳、不飘、不转、不甩火星），羊形原地不动，只保留光点自身的闪烁和成形/散开过程
      if (sh.kind !== 'goat' && age > sh.appear * 0.75 && age < sh.appear + sh.hold + sh.fade * 0.6 && sh.pts.length) {
        sh.emberAcc = (sh.emberAcc || 0) + dt * (IS_MOBILE ? 9 : 15);
        while (sh.emberAcc >= 1) {
          sh.emberAcc -= 1;
          const p = sh.pts[(Math.random() * sh.pts.length) | 0];
          addSpark(p.tx + rnd(-2, 2) * VS, p.ty + rnd(-2, 2) * VS,
            rnd(-11, 11) * VS, rnd(-4, 13) * VS, rnd(0.5, 1.15), rnd(0.65, 1.25) * VS,
            Math.random() < 0.4 ? P.warm : P.gold, { grav: 0.04 * H, drag: 1.35, tw: 6 });
        }
      }
    }
  }

  function drawShapes() {
    if (!shapes.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let s = 0; s < shapes.length; s++) {
      const sh = shapes[s];
      const age = showT - sh.createT;
      if (age < 0) continue;
      const fadeP = clamp((age - (sh.appear + sh.hold)) / sh.fade, 0, 1);
      if (fadeP >= 1) continue;
      const alphaG = 1 - fadeP;
      // 整体位移：公羊不做任何动作（不跳、不飘、不转、不拉伸），driftX 是 0，所以 dxs / dys 恒为 0，羊形一直待在原地；
      // 文字形状的 driftX 也是 0。保留这两个变量，下面的柔光、聚拢、散开都统一按这个位移来算
      const dxs = sh.driftX * age;
      const dys = 0;
      // 整体一层柔光，让粒子字/光绘公羊更有“烟花燃烧”的光晕感（公羊按自身配色，其它统一暖金）
      const glowIn = clamp(age / (sh.appear * 0.55), 0, 1) * alphaG;
      if (glowIn > 0.02) {
        const gr = Math.max(sh.halfW * 1.25, 36);
        const hx0 = sh.cx + dxs, hy0 = sh.cy + dys;
        const gc = sh.kind === 'goat' ? sh.cols[0] : [255, 176, 74];
        const g = ctx.createRadialGradient(hx0, hy0, 0, hx0, hy0, gr);
        g.addColorStop(0, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',' + (0.13 * glowIn).toFixed(3) + ')');
        g.addColorStop(0.55, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',' + (0.06 * glowIn).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',0)');
        ctx.fillStyle = g;
        ctx.fillRect(hx0 - gr, hy0 - gr * 0.8, gr * 2, gr * 1.6);
      }
      for (let i = 0; i < sh.pts.length; i++) {
        const p = sh.pts[i];
        if (age < p.delay) continue;
        const tt = age - p.delay;
        const c = sh.cols[p.ci % sh.cols.length];
        // 光绘公羊是两千多个光点挤在一条条亮线上，单点透明度要压低（op），叠加起来才是“亮而不白”的金色光绘；
        // 聚拢阶段粒子全挤在中心一小团里，同样要压，不然成形前会闪出一个大白球
        const op = sh.kind === 'goat' ? 0.42 : 1;
        if (tt < p.dur) {
          // 飞入 / 展开阶段：每句祝福语用各自的特效缓动（sh.fx）飞到位
          const pr = tt / p.dur;
          const pr2 = Math.max(0, pr - 0.16);
          const e = easeFx(sh.fx, pr);
          const e2 = easeFx(sh.fx, pr2);
          let x, y, x2, y2;
          if (sh.fx === 'vortex') {
            // 旋涡：按极坐标插值（角度从外侧多转的位置转回目标角、半径同步收小）→ 粒子沿着螺旋线旋进字里
            const rr = p.r1 + (p.r0 - p.r1) * (1 - e), ang = p.a1 + p.da * (1 - e);
            x = sh.cx + Math.cos(ang) * rr + dxs;
            y = sh.cy + Math.sin(ang) * rr + dys;
            const rr2 = p.r1 + (p.r0 - p.r1) * (1 - e2), ang2 = p.a1 + p.da * (1 - e2);
            x2 = sh.cx + Math.cos(ang2) * rr2 + dxs;
            y2 = sh.cy + Math.sin(ang2) * rr2 + dys;
          } else {
            x = p.sx + (p.tx - p.sx) * e + dxs;
            y = p.sy + (p.ty - p.sy) * e - Math.sin(Math.PI * pr) * sh.arc + dys;
            x2 = p.sx + (p.tx - p.sx) * e2 + dxs;
            y2 = p.sy + (p.ty - p.sy) * e2 - Math.sin(Math.PI * pr2) * sh.arc + dys;
          }
          const a = Math.min(1, pr * 4 + 0.15) * alphaG * op;
          if (sh.fx === 'pop') {
            // 闪现：粒子不动位置，原地由小到大“啵”地弹出来（半径跟着缓动过冲一下），不画飞行拖尾
            const sc = 0.15 + 0.85 * e;
            dot(x, y, p.size * 2.0 * sc, c, a * 0.3 * sh.glowA);
            dot(x, y, p.size * 1.4 * sc, c, a);
            dot(x, y, p.size * 0.68 * sc, [255, 250, 236], a * 0.9);
            if (p.big) glint(x, y, p.size * 5.8 * sc, a * 0.5, [255, 212, 130]);
          } else {
            // 其余特效：拖着一段短短的运动拖尾飞到位（落雨是竖直光 streak、合拢是水平 streak、绽放是放射状……）
            ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a * 0.55).toFixed(3) + ')';
            ctx.lineWidth = Math.max(0.7, p.size * 0.9);
            ctx.beginPath();
            ctx.moveTo(x2, y2);
            ctx.lineTo(x, y);
            ctx.stroke();
            dot(x, y, p.size * 1.4, c, a);
            dot(x, y, p.size * 0.68, [255, 250, 236], a * 0.9);
          }
        } else {
          const tw = 0.62 + 0.38 * Math.sin(time * p.spd + p.ph);
          // 散开阶段：每颗粒子按自己的节奏变淡、抖动变大、慢慢往下掉 → 像真的烟花字碎成星点飘散
          const fa = clamp(1 - fadeP * p.ft, 0, 1);
          if (fa <= 0.03) continue;
          const jit = 0.8 + fadeP * 9;
          const x = p.tx + dxs + Math.sin(time * p.spd * 0.7 + p.ph) * jit;
          const y = p.ty + dys + Math.cos(time * p.spd * 0.8 + p.ph) * (0.8 + fadeP * 7) + fadeP * H * 0.035;
          const a = alphaG * fa * (0.55 + 0.45 * tw) * op;
          const sz = p.size * (0.85 + 0.25 * tw);
          dot(x, y, sz * 3.2, c, a * 0.22 * sh.glowA);
          dot(x, y, sz, c, a);
          if (p.core) dot(x, y, sz * 0.44, mixWhite(c, 0.45), Math.min(1, a * 1.02));
          if (p.big) glint(x, y, sz * 5.8 * tw, a * 0.58, [255, 212, 130]);
        }
      }
    }
    ctx.restore();
  }

  /* =========================================================
   * 九、演出时间轴
   * ========================================================= */
  let burstDefs = [], shapeDefs = [], burstIdx = 0, shapeIdx = 0;

  function buildSchedule() {
    burstDefs = [];
    shapeDefs = [];
    const B = function (t, xf, ah, o, lb) {
      burstDefs.push({ t: t, x: W * xf, y: horizonY - H * ah, opts: o, lb: lb === undefined ? 0.5 : lb });
    };
    const SC = function (t, xf, ah, cols, n, spread, aMul) {
      burstDefs.push({
        t: t, opts: { fw: 'smoke', xf: xf, y: horizonY - H * ah, cols: cols, n: n, spread: spread, aMul: aMul || 1 }, lb: 0
      });
    };

    // ---- 0 ~ 4.5s：完全按参考视频的「静夜金火花」节奏 ----
    // 0~1.1s 是安静的夜空：只有几股小火泉和一枚缓缓升空的火箭（升空 0.62s，真实烟花的升空时间），
    // 1.14s 在画面正中炸开一小团金火花 → 聚成金色数字「3」；之后数字之间用一小团金色小球衔接：
    // 3（1.14s）→ 金色小球（2.22s）→ 2（2.36s）→ 金色小球（3.34s）→ 1（3.38s）→ 4.6s「2027」
    // 3.15~4.55s 岸边一排紫色/粉色小扇形喷泉与少量白色小火箭，为 4.45s 起的两朵大菊花做铺垫

    // 静夜：几股岸边小火泉
    B(0.35, 0.16, 0.055, { fw: 'fountain', cols: [P.gold, P.warm], count: 26, speed: 0.042, size: 0.8, smokeN: 0, refA: 0.25, refW: 0.05 }, 0.18);
    B(0.72, 0.83, 0.055, { fw: 'fountain', cols: [P.white, P.gold], count: 26, speed: 0.042, size: 0.8, smokeN: 0, refA: 0.25, refW: 0.05 }, 0.18);
    B(1.55, 0.78, 0.06, { fw: 'fountain', cols: [P.gold, P.warm], count: 28, speed: 0.045, size: 0.82, smokeN: 0, refA: 0.25, refW: 0.05 }, 0.2);
    B(2.05, 0.22, 0.06, { fw: 'fountain', cols: [P.white, P.pink], count: 28, speed: 0.045, size: 0.82, smokeN: 0, refA: 0.25, refW: 0.05 }, 0.2);
    B(2.75, 0.80, 0.065, { fw: 'fountain', cols: [P.gold], count: 28, speed: 0.046, size: 0.82, smokeN: 0, refA: 0.25, refW: 0.05 }, 0.2);
    B(3.02, 0.18, 0.06, { fw: 'fountain', cols: [P.pink, P.warm], count: 28, speed: 0.045, size: 0.82, smokeN: 0, refA: 0.25, refW: 0.05 }, 0.2);

    // 1.14s 的中央小金火花（由火箭升空送来，之后立刻聚成数字 3）
    B(1.14, 0.49, 0.30, { fw: 'peony', cols: [P.gold, P.warm], count: 18, speed: 0.032, size: 0.72, smokeN: 0, refA: 0.22, refW: 0.05, flashA: 0.2, flashR: 24 }, 0.62);

    // 数字之间的两团金色小球（参考 2.3s / 3.5s 画面中央偏左的小金花）
    B(2.22, 0.46, 0.29, { fw: 'chrys', cols: [P.gold, P.warm, P.amber], count: 34, speed: 0.042, size: 0.82, trail: 0.12, smokeN: 1, smokeA: 0.6, refA: 0.35, refW: 0.08 }, 0.34);
    B(3.34, 0.46, 0.29, { fw: 'chrys', cols: [P.gold, P.warm, P.orange], count: 36, speed: 0.044, size: 0.84, trail: 0.12, smokeN: 1, smokeA: 0.6, refA: 0.35, refW: 0.08 }, 0.34);

    // 少量“只有升空尾迹 + 顶端白色小闪光”的小火箭，让安静阶段不空
    const popDefs = [
      [1.62, 0.86, 0.34], [1.96, 0.14, 0.30], [2.58, 0.70, 0.42], [2.92, 0.30, 0.38],
      [3.28, 0.86, 0.30], [3.66, 0.12, 0.28], [4.02, 0.66, 0.40], [4.32, 0.34, 0.32]
    ];
    for (let i = 0; i < popDefs.length; i++) {
      const pd = popDefs[i];
      B(pd[0], pd[1], pd[2], { fw: 'peony', cols: [P.white, P.warm], count: 10, speed: 0.02, size: 0.62, smokeN: 0, refA: 0.16, refW: 0.04, flashA: 0.14, flashR: 14 }, 0.5);
    }

    // 3.15 ~ 4.55s 岸边一排紫色/粉色小扇（低空立扇形喷泉，参考 3.8~4.4s 底部那排紫色小扇子）
    const fanDefs = [
      [3.15, 0.20, [P.violet, P.pink]], [3.18, 0.80, [P.purple, P.pink]],
      [3.52, 0.34, [P.magenta, P.pink]], [3.56, 0.66, [P.violet, P.purple]],
      [3.80, 0.20, [P.pink, P.warm]], [3.84, 0.80, [P.pink, P.violet]],
      [3.98, 0.50, [P.magenta, P.violet]],
      [4.16, 0.34, [P.violet, P.pink]], [4.20, 0.66, [P.pink, P.warm]],
      [4.38, 0.22, [P.pink, P.magenta]], [4.42, 0.78, [P.violet, P.pink]]
    ];
    for (let i = 0; i < fanDefs.length; i++) {
      const fd = fanDefs[i];
      B(fd[0], fd[1], 0.055, { fw: 'palm', up: true, cols: fd[2], count: 78, speed: 0.13, size: 0.78, trail: 0.2, smokeN: 1, smokeA: 0.5, refA: 0.3, refW: 0.07 }, 0.24);
    }

    // ================= 5 ~ 10.6s：按参考视频完整复刻 =================
    // 节奏：4.7s 左右两朵大菊花 → 4.96s 中间金色棕榈大扇 → 5~6.4s「新年快乐」逐字写出
    //       → 7.2s 起「2027」散开 → 「新年快乐」7.38s 完全消失后，7.40s 起三朵主角烟花依次升空
    //       → 8.64s 起三只光绘公羊依次现身（爆炸变成羊）、10.11s 一起散成金火花
    //       → 公羊出场前后（7.36 ~ 10.34s）背景小烟花特意调稀，让三朵主角烟花和公羊更突出
    //       → 9.3s 起天空接连绽放新礼花（10.05s 左右粉 / 冰蓝 / 紫三朵大菊花）
    // 全程下半屏是一条不停歇的低空彩花 + 喷泉 + 彩云带

    // 1) 左右两朵大菊花（停留约 2.5s 后带着长拖尾慢慢垂落，对应参考 4.7~7.6s）
    B(4.45, 0.13, 0.34, { fw: 'chrys', cols: [P.pink, P.magenta, P.warm], count: 150, speed: 0.095, lifeMul: 1.85, size: 1.0, smokeN: 5, smokeA: 0.95, refA: 0.6 }, 0.35);
    B(4.52, 0.80, 0.34, { fw: 'chrys', cols: [P.purple, P.violet, P.pink], count: 150, speed: 0.095, lifeMul: 1.85, size: 1.0, smokeN: 5, smokeA: 0.95, refA: 0.6 }, 0.35);

    // 2) 中间金色棕榈大扇（参考 5.2s 里两翼展开的金色长光柱）+ 中心粉色菊花
    B(4.72, 0.50, 0.15, { fw: 'palm', cols: [P.gold, P.warm, P.amber], count: 156, speed: 0.45, size: 1.0, smokeN: 3, smokeA: 0.8, refA: 0.45 }, 0.3);
    B(4.86, 0.46, 0.19, { fw: 'chrys', cols: [P.pink, P.warm, P.magenta], count: 66, speed: 0.07, size: 0.95, smokeN: 2, smokeA: 0.9, refA: 0.45, refW: 0.09 }, 0.3);

    // 3) 5.2s 时最显眼的几个小圆球：左中紫色球、右中白球、最右青色点球
    B(4.78, 0.21, 0.175, { fw: 'ball', cols: [P.violet, P.purple, P.white], count: 54, speed: 0.032, size: 1.0, smokeN: 1, smokeA: 0.7, refA: 0.4, refW: 0.07 }, 0.28);
    B(4.84, 0.71, 0.175, { fw: 'ball', cols: [P.white, P.warm], count: 54, speed: 0.032, size: 1.0, smokeN: 1, smokeA: 0.7, refA: 0.4, refW: 0.07 }, 0.28);
    B(4.90, 0.86, 0.105, { fw: 'ball', cols: [P.cyan, P.ice, P.blue], count: 64, speed: 0.042, size: 1.05, smokeN: 1, smokeA: 0.7, refA: 0.4, refW: 0.07 }, 0.28);

    // 公羊出场前后（主角烟花 7.40s 升空 → 公羊 8.64s 现身 → 10.11s 散开）把背景小烟花调稀，
    // 减少画面里的干扰，让三朵“变公羊”的主角烟花和公羊更突出
    const QUIET_A = 7.36, QUIET_B = 10.34;
    const inQuiet = function (t) { return t >= QUIET_A && t <= QUIET_B; };

    // 4) 贯穿 4.9 ~ 10.6s 的低空彩色礼花带：约每 0.115s 一朵，左右错落、大小不一
    //    （固定种子 → 每次打开排布都一样）；公羊前后只保留 1/3，其余时段不变
    const lowCols = [
      [P.pink, P.magenta], [P.gold, P.orange], [P.cyan, P.blue], [P.green, P.warm],
      [P.red, P.orange], [P.purple, P.violet], [P.magenta, P.pink], [P.orange, P.gold],
      [P.red, P.pink], [P.blue, P.cyan], [P.green, P.cyan], [P.pink, P.warm]
    ];
    const rngLow = seeded(20271231);
    let lowI = 0;
    for (let t = 4.72; t <= 10.55; t += 0.115) {
      const xf = 0.09 + rngLow() * 0.84;
      const ah = 0.14 + rngLow() * 0.10;
      const cols = lowCols[(rngLow() * lowCols.length) | 0];
      const roll = rngLow();
      const big = rngLow() < 0.35;
      const fw = roll < 0.42 ? 'peony' : roll < 0.72 ? 'chrys' : roll < 0.86 ? 'ball' : 'peony';
      const tt = t + rngLow() * 0.04;
      // 随机数照常消耗（保证其它时段的排布不变），只在公羊前后按“每 3 朵留 1 朵”来放
      if (inQuiet(tt) && (lowI++ % 3 !== 0)) continue;
      B(tt, xf, ah, {
        fw: fw, cols: cols, count: big ? 72 : 56, speed: big ? 0.09 : 0.07,
        size: big ? 1.0 : 0.9, smokeN: 2, smokeA: 1.15, refA: 0.55, refW: 0.10
      }, 0.26);
    }

    // 5) 沿岸不停往上喷的喷泉光柱
    const fntCols = [[P.gold, P.warm], [P.white, P.ice], [P.pink, P.warm], [P.cyan, P.white], [P.green, P.warm]];
    let fntI = 0;
    for (let t = 4.70; t <= 10.55; t += 0.26) {
      const xf = 0.08 + rngLow() * 0.84;
      const fc = fntCols[(rngLow() * fntCols.length) | 0];
      // 公羊前后的岸边喷泉减半
      if (inQuiet(t) && (fntI++ % 2 !== 0)) continue;
      B(t, xf, 0.062, { fw: 'fountain', cols: fc, count: 50, speed: 0.058, size: 0.85, smokeN: 0, refA: 0.3, refW: 0.07 }, 0.2);
    }

    // 6) 低空金色/粉色弧形垂落（柳树式弧线，像一把把小伞撑开再垂下）
    for (let t = 5.25; t <= 10.4; t += 0.88) {
      const xf = 0.16 + rngLow() * 0.68;
      const wh = 0.20 + rngLow() * 0.08;
      const wcols = rngLow() < 0.55 ? [P.gold, P.warm] : [P.pink, P.warm];
      // 公羊前后不放这种覆盖面很大的低空垂落烟花，避免和羊叠在一起
      if (inQuiet(t)) continue;
      B(t, xf, wh, {
        fw: 'willow', cols: wcols,
        count: 58, speed: 0.06, size: 0.85, smokeN: 2, smokeA: 0.9, refA: 0.45, refW: 0.09
      }, 0.3);
    }

    // 7) 低空点球（参考视频里隔一会儿就冒出一颗的青色/紫色/粉色圆点球）
    const ballCols = [P.cyan, P.violet, P.pink, P.blue, P.magenta, P.ice];
    let ballIdx = 0;
    for (let t = 5.55; t <= 10.45; t += 0.82) {
      const bxf = 0.08 + rngLow() * 0.84;
      const bah = 0.15 + rngLow() * 0.09;
      const bcol = ballCols[ballIdx++ % ballCols.length];
      // 公羊前后不放低空圆点球（它们很亮，容易抢公羊的戏）
      if (inQuiet(t)) continue;
      B(t, bxf, bah, {
        fw: 'ball', cols: [bcol, P.warm],
        count: 64, speed: 0.046, size: 1.05, smokeN: 1, smokeA: 0.8, refA: 0.45, refW: 0.08
      }, 0.3);
    }

    // 8) 彩云带：贴着低空烟花铺一层粉/紫/白/青烟雾，江面被映得五颜六色
    const cloudCols = [[P.pink, P.white, P.purple], [P.white, P.cyan, P.pink], [P.purple, P.pink, P.gold], [P.cyan, P.white, P.green]];
    let cloudI = 0;
    for (let t = 4.70; t <= 10.5; t += 0.42) {
      const cxf = 0.20 + rngLow() * 0.60;
      const ccols = cloudCols[(rngLow() * cloudCols.length) | 0];
      // 公羊前后彩云带只留 1/3：烟雾少一点，天空更透亮，公羊更清楚
      if (inQuiet(t) && (cloudI++ % 3 !== 0)) continue;
      SC(t, cxf, 0.075, ccols, 8, 0.42, 1.45);
    }

    // 8.5) 10.8 ~ 28.1s 文本祝福阶段：烟花不停，一直保持放烟花的热闹氛围
    //      （低空彩花带继续但要稍微疏一点，并且中空烟花只放左右两侧，把画面中间让给文字）
    for (let t = 10.80; t <= 28.11; t += 0.165) {
      const xf = 0.09 + rngLow() * 0.84;
      const ah = 0.14 + rngLow() * 0.10;
      const cols = lowCols[(rngLow() * lowCols.length) | 0];
      const roll = rngLow();
      const big = rngLow() < 0.35;
      const fw = roll < 0.42 ? 'peony' : roll < 0.72 ? 'chrys' : roll < 0.86 ? 'ball' : 'peony';
      B(t + rngLow() * 0.04, xf, ah, {
        fw: fw, cols: cols, count: big ? 58 : 46, speed: big ? 0.086 : 0.068,
        size: big ? 0.98 : 0.9, smokeN: 2, smokeA: 1.1, refA: 0.52, refW: 0.09
      }, 0.26);
    }
    for (let t = 10.85; t <= 28.11; t += 0.40) {
      const xf = 0.08 + rngLow() * 0.84;
      const fc = fntCols[(rngLow() * fntCols.length) | 0];
      B(t, xf, 0.062, { fw: 'fountain', cols: fc, count: 42, speed: 0.054, size: 0.82, smokeN: 0, refA: 0.28, refW: 0.07 }, 0.2);
    }
    for (let t = 11.05; t <= 28.06; t += 0.62) {
      const cxf = 0.22 + rngLow() * 0.56;
      const ccols = cloudCols[(rngLow() * cloudCols.length) | 0];
      SC(t, cxf, 0.075, ccols, 6, 0.42, 1.25);
    }
    // 左右两侧的中空烟花（x 只在 0.05~0.22 / 0.78~0.95，避开中间的文字区）
    const sideCols = [[P.pink, P.magenta], [P.cyan, P.blue], [P.gold, P.orange], [P.purple, P.violet], [P.green, P.warm], [P.red, P.pink], [P.white, P.ice], [P.magenta, P.pink]];
    let sideI = 0;
    for (let t = 10.90; t <= 28.06; t += 0.50) {
      const left = (sideI % 2 === 0);
      const xf = left ? (0.05 + rngLow() * 0.17) : (0.78 + rngLow() * 0.17);
      const ah = 0.22 + rngLow() * 0.22;
      const sc = sideCols[sideI % sideCols.length];
      B(t, xf, ah, {
        fw: sideI % 3 === 0 ? 'chrys' : 'peony', cols: sc, count: 44, speed: 0.068, size: 0.92,
        smokeN: 2, smokeA: 0.9, refA: 0.42, refW: 0.08
      }, 0.35);
      sideI++;
    }

    // 9) 羊群散开（10.11s）之后，天空接连绽放的新礼花（对应参考 9.3 ~ 10.3s）
    //    （开头两朵低空小礼花从 9.30/9.32 挪到 10.18/10.20：羊还在展示的时候不放，画面干净一点）
    B(10.18, 0.06, 0.17, { fw: 'peony', cols: [P.pink, P.warm], count: 44, speed: 0.055, smokeN: 2, refA: 0.45, refW: 0.09 }, 0.28);
    B(10.20, 0.90, 0.17, { fw: 'peony', cols: [P.gold, P.warm], count: 44, speed: 0.055, smokeN: 2, refA: 0.45, refW: 0.09 }, 0.28);
    B(10.12, 0.17, 0.40, { fw: 'chrys', cols: [P.gold, P.warm], count: 72, speed: 0.062, size: 0.95, smokeN: 2, refA: 0.5 }, 0.32);
    B(10.14, 0.82, 0.39, { fw: 'chrys', cols: [P.white, P.pink, P.ice], count: 72, speed: 0.062, size: 0.95, smokeN: 2, refA: 0.5 }, 0.32);
    B(10.34, 0.46, 0.37, { fw: 'peony', cols: [P.gold, P.warm], count: 92, speed: 0.068, size: 1.0, smokeN: 2, refA: 0.5 }, 0.32);
    B(10.52, 0.50, 0.33, { fw: 'chrys', cols: [P.white, P.gold, P.warm], count: 104, speed: 0.078, size: 1.0, smokeN: 3, refA: 0.55 }, 0.32);
    B(10.54, 0.29, 0.30, { fw: 'peony', cols: [P.orange, P.pink], count: 76, speed: 0.062, size: 0.95, smokeN: 2, refA: 0.5 }, 0.32);
    B(10.66, 0.10, 0.45, { fw: 'chrys', cols: [P.pink, P.magenta, P.warm], count: 128, speed: 0.098, lifeMul: 1.15, size: 1.02, smokeN: 4, refA: 0.58 }, 0.35);
    B(10.70, 0.36, 0.48, { fw: 'chrys', cols: [P.ice, P.cyan, P.white], count: 116, speed: 0.09, lifeMul: 1.15, size: 1.0, smokeN: 4, refA: 0.55 }, 0.35);
    B(10.74, 0.80, 0.46, { fw: 'chrys', cols: [P.purple, P.violet, P.pink], count: 132, speed: 0.10, lifeMul: 1.15, size: 1.02, smokeN: 4, refA: 0.58 }, 0.35);
    B(10.78, 0.50, 0.43, { fw: 'peony', cols: [P.white, P.gold], count: 68, speed: 0.056, size: 0.95, smokeN: 2, refA: 0.5 }, 0.32);
    B(11.02, 0.70, 0.30, { fw: 'peony', cols: [P.green, P.cyan], count: 62, speed: 0.06, size: 0.95, smokeN: 2, refA: 0.45 }, 0.3);
    B(11.08, 0.24, 0.28, { fw: 'peony', cols: [P.pink, P.purple], count: 62, speed: 0.06, size: 0.95, smokeN: 2, refA: 0.45 }, 0.3);

    // ---- 23.3 ~ 31.3s 跨年烟花齐放 ----
    const finStart = burstDefs.length;   // 记住齐放这组烟花在数组里的起始位置，稍后整组后移
    B(23.35, 0.50, 0.44, { fw: 'chrys', cols: [P.white, P.warm], count: 150, speed: 0.17, lifeMul: 1.35, size: 1.15, refA: 0.62 }, 0.5);
    B(24.10, 0.52, 0.46, { fw: 'chrys', cols: [P.ice, P.white, P.blue], count: 155, speed: 0.175, lifeMul: 1.35, size: 1.15, refA: 0.62 }, 0.5);
    B(24.28, 0.24, 0.34, { fw: 'peony', cols: [P.white, P.warm], count: 52, speed: 0.09 }, 0.45);
    B(24.90, 0.50, 0.45, { fw: 'chrys', cols: [P.pink, P.magenta, P.purple], count: 150, speed: 0.17, lifeMul: 1.35, size: 1.15, smokeA: 1.2, refA: 0.6 }, 0.5);
    B(25.52, 0.20, 0.40, { fw: 'chrys', cols: [P.purple, P.violet], count: 96, speed: 0.135, size: 1.05 }, 0.5);
    B(25.58, 0.81, 0.41, { fw: 'chrys', cols: [P.pink, P.warm], count: 96, speed: 0.135, size: 1.05 }, 0.5);
    B(26.10, 0.52, 0.48, { fw: 'willow', cols: [P.gold, P.warm], count: 150, speed: 0.155, lifeMul: 1.12, size: 1.1 }, 0.5);
    B(26.18, 0.35, 0.36, { fw: 'peony', cols: [P.pink, P.warm], count: 66, speed: 0.10 }, 0.45);
    B(26.80, 0.50, 0.46, { fw: 'willow', cols: [P.violet, P.white, P.pink], count: 160, speed: 0.16, lifeMul: 1.15, size: 1.12, smokeA: 1.2 }, 0.5);
    B(26.88, 0.68, 0.50, { fw: 'peony', cols: [P.white], count: 64, speed: 0.105 }, 0.45);
    B(26.94, 0.85, 0.40, { fw: 'peony', cols: [P.orange, P.pink], count: 76, speed: 0.115 }, 0.45);
    B(27.00, 0.17, 0.40, { fw: 'peony', cols: [P.purple, P.violet], count: 70, speed: 0.11 }, 0.45);
    B(27.52, 0.36, 0.43, { fw: 'chrys', cols: [P.gold, P.warm], count: 100, speed: 0.14, size: 1.05 }, 0.5);
    B(27.58, 0.63, 0.42, { fw: 'chrys', cols: [P.purple, P.magenta], count: 100, speed: 0.14, size: 1.05 }, 0.5);
    B(27.64, 0.17, 0.35, { fw: 'peony', cols: [P.pink, P.warm], count: 62, speed: 0.10 }, 0.45);
    B(27.70, 0.76, 0.33, { fw: 'peony', cols: [P.blue, P.cyan], count: 52, speed: 0.095 }, 0.45);
    B(28.22, 0.58, 0.47, { fw: 'chrys', cols: [P.white, P.gold], count: 140, speed: 0.165, lifeMul: 1.3, size: 1.12 }, 0.5);
    B(28.30, 0.25, 0.40, { fw: 'chrys', cols: [P.purple, P.violet], count: 92, speed: 0.13 }, 0.5);
    B(28.36, 0.82, 0.44, { fw: 'chrys', cols: [P.red, P.pink], count: 92, speed: 0.13 }, 0.5);
    B(28.92, 0.41, 0.46, { fw: 'willow', cols: [P.gold, P.amber], count: 135, speed: 0.15, lifeMul: 1.05 }, 0.5);
    B(28.98, 0.63, 0.43, { fw: 'chrys', cols: [P.purple, P.pink], count: 96, speed: 0.135 }, 0.5);
    B(29.04, 0.82, 0.46, { fw: 'chrys', cols: [P.pink, P.warm], count: 88, speed: 0.13 }, 0.5);
    B(29.58, 0.52, 0.45, { fw: 'peony', cols: [P.white, P.gold, P.warm], count: 120, speed: 0.15, lifeMul: 1.25, size: 1.1 }, 0.5);
    B(29.66, 0.20, 0.40, { fw: 'chrys', cols: [P.purple, P.violet], count: 86, speed: 0.125 }, 0.5);
    B(29.72, 0.83, 0.42, { fw: 'chrys', cols: [P.pink, P.magenta], count: 86, speed: 0.125 }, 0.5);
    B(30.08, 0.46, 0.09, { fw: 'peony', cols: [P.gold, P.warm], count: 54, speed: 0.07, smokeN: 4 }, 0.3);
    B(30.15, 0.74, 0.08, { fw: 'peony', cols: [P.pink, P.cyan], count: 50, speed: 0.065, smokeN: 4 }, 0.3);
    B(30.22, 0.22, 0.08, { fw: 'peony', cols: [P.white, P.gold], count: 46, speed: 0.06, smokeN: 3 }, 0.3);
    B(30.35, 0.52, 0.44, { fw: 'willow', cols: [P.gold, P.warm], count: 150, speed: 0.155, lifeMul: 0.95 }, 0.4);
    B(30.48, 0.82, 0.40, { fw: 'purple', cols: [P.purple, P.violet], count: 76, speed: 0.115 }, 0.4);
    B(30.55, 0.18, 0.42, { fw: 'chrys', cols: [P.pink, P.warm], count: 82, speed: 0.125 }, 0.4);

    // 已去掉参考视频 11~20 秒段落：跨年烟花齐放（原 23.3s 起）整体后移。
    // 6.25s = 去掉 11~20 秒段落的 6.0s + 祝福语放慢的 0.25s；
    // 再 +0.44s 是等「新年快乐」消失后主角烟花才升空，再 +0.62s 是主角烟花升空速度放慢一倍后整体往后顺延
    // 只挪 finStart 之后的那组齐放烟花（不能用“时间 ≥ 23.3s”来判断，因为文本阶段的彩花带也会超过 23.3s）
    for (let i = finStart; i < burstDefs.length; i++) {
      burstDefs[i].t += 7.31;
    }

    // ---- 金色粒子造型（数字 3 2 1、2027、新年快乐、三只光绘公羊）----
    // 公羊的出场顺序按参考视频：中间先现身，然后左边、右边，三只都在 10.11s 散开。
    // 比参考视频的 7.58/9.05 晚了 1.06s：先等「新年快乐」7.38s 完全消失（+0.44s），
    // 再让三枚主角火箭用一倍慢的速度从 7.40/7.58/7.70s 慢慢升空 1.24s 才炸开（再 +0.62s）
    shapeDefs.push({ t: 1.14, kind: 'digit', text: '3' });
    shapeDefs.push({ t: 2.36, kind: 'digit', text: '2' });
    shapeDefs.push({ t: 3.38, kind: 'digit', text: '1' });
    shapeDefs.push({ t: 4.56, kind: 'year' });
    shapeDefs.push({ t: 4.74, kind: 'greet' });
    shapeDefs.push({ t: 8.64, kind: 'goat', idx: 1 });
    shapeDefs.push({ t: 8.82, kind: 'goat', idx: 0 });
    shapeDefs.push({ t: 8.94, kind: 'goat', idx: 2 });

    // ---- 三只光绘公羊专属的“主角烟花”：火箭升空 → 在公羊位置炸开 → 爆炸散开的同时“变”成公羊 ----
    // 和公羊出场的时间点一一对齐（中间 8.64、左边 8.82、右边 8.94），火箭提前 1.24s 从岸边升空（升空速度比原来慢一倍），
    // 也就是 7.40 / 7.58 / 7.70s 点火 —— 正好在「新年快乐」7.38s 完全消失之后才开始升空。
    // 为了比其它烟花更明显、更突出：标上 hero（火箭更粗更亮、尾迹火星更多），
    // 爆炸的火星更多更大、半径更大、爆开闪光更强，还额外多一圈金色冲击波光环，颜色也和对应的公羊配色呼应
    const goatFire = [
      [8.64, 1, [P.gold, P.warm, P.amber]],
      [8.82, 0, [P.amber, P.gold, P.warm]],
      [8.94, 2, [P.pink, P.magenta, P.warm]]
    ];
    for (let k = 0; k < goatFire.length; k++) {
      const gs = L.goats[goatFire[k][1]];   // 这只公羊的位置，烟花就在它头顶炸开
      B(goatFire[k][0], gs.x / W, (horizonY - gs.y) / H, {
        fw: 'chrys', hero: true, cols: goatFire[k][2], count: 132, speed: 0.146,
        size: 1.2, lifeMul: 0.8, smokeN: 3, smokeA: 1.1, refA: 0.66, refW: 0.16,
        flashA: 0.42, flashR: 80
      }, 1.24);   // 升空用时 1.24s（原 0.62s 的两倍，升得更慢更从容）
    }
    // 一串祝福语：羊散开（10.11s）之后依次显示，显示速度与「烟火向星辰 / 所愿皆成真」一致（起笔 0.95s、飘散 0.45s，见 createShape 的 line 分支），
    // 每句停留 0.75s → 起笔 0.95 + 停留 0.75 = 1.70s，所以句间间隔定为 1.75s（上一句刚开始飘散时下一句正好起笔）
    // 2026落幕 → 2027登场 → 愿我们 → 新的一年 → 健康+n → 好运+n → 财富+n → 凡是过往，皆为序章
    // 前 7 条短句 big=1（字号放大到 1.5 倍）；最后一句「凡是过往 / 皆为序章」两行显示、不要逗号
    // 每句祝福语配一种不同的“展开特效”（第 4 列，实现见 createShape 的 line 分支 / buildShapeObj / easeFx）：
    // 落幕=从天而降落雨、登场=从下涌起、愿我们=左右合拢、新的一年=中心绽放、健康=原地闪现、
    // 好运=旋涡卷入、财富=卷轴刷开、凡是过往=斜向扫入
    const lines = [
      ['2026落幕', [P.amber, P.gold, P.orange], 1, 'rain'],
      ['2027登场', [P.gold, P.warm, P.amber], 1, 'rise'],
      ['愿我们', [P.gold, P.pink, P.warm], 1, 'sides'],
      ['新的一年', [P.pink, P.gold, P.warm], 1, 'star'],
      ['健康+ n', [P.green, P.gold, P.warm], 1, 'pop'],
      ['好运+ n', [P.gold, P.amber, P.warm], 1, 'vortex'],
      ['财富+ n', [P.orange, P.gold, P.amber], 1, 'scroll'],
      ['凡是过往\n皆为序章', [P.ice, P.white, P.gold], 0, 'diag']
    ];
    for (let i = 0; i < lines.length; i++) {
      shapeDefs.push({ t: 10.48 + i * 1.75, kind: 'line', text: lines[i][0], cols: lines[i][1], big: lines[i][2], fx: lines[i][3] });
    }
    // 「烟火向星辰 / 所愿皆成真」：最后一句 22.73s 出现、24.88s 散完 → 25.11s / 25.31s 开始写，停 1.45s，28.2s 前散掉
    shapeDefs.push({ t: 25.11, kind: 'wish', line: 0 });
    shapeDefs.push({ t: 25.31, kind: 'wish', line: 1 });

    // ---- 28.3 ~ 29.5s 零星光点蓄势（能看到升空的火箭拖尾），为 30.7s 起的跨年齐放做铺垫 ----
    // 注意：这几条是后加的，时间直接写成对齐后的绝对时间（齐放的移位已在上面做完）
    B(28.26, 0.42, 0.28, { fw: 'peony', cols: [P.white, P.warm], count: 30, speed: 0.05 }, 0.55);
    B(28.65, 0.56, 0.32, { fw: 'peony', cols: [P.gold, P.white], count: 28, speed: 0.048 }, 0.55);
    B(28.99, 0.38, 0.18, { fw: 'peony', cols: [P.purple, P.pink], count: 46, speed: 0.07, smokeN: 4, smokeA: 1.1 }, 0.55);
    B(29.21, 0.62, 0.36, { fw: 'peony', cols: [P.white], count: 26, speed: 0.045 }, 0.55);
    B(29.39, 0.48, 0.34, { fw: 'peony', cols: [P.gold, P.warm], count: 26, speed: 0.045 }, 0.55);
    B(29.49, 0.70, 0.26, { fw: 'peony', cols: [P.white, P.pink], count: 28, speed: 0.048 }, 0.55);
    // 所有烟花（只冒烟不升空的烟雾除外）升空过程都至少持续 1 秒：
    // 把升空提前量 lb 统一抬到不小于 1.02s —— 爆炸时刻 t 完全不变，只是更早从岸边点火、慢慢升上去。
    // 开头 0~1s 的几朵没法提前到“开演前”点火，它们的 lb 最多就取自己的爆炸时刻 t（第 0 秒就点火）
    for (let i = 0; i < burstDefs.length; i++) {
      const d = burstDefs[i];
      if (d.opts && d.opts.fw === 'smoke') continue;
      d.lb = Math.min(Math.max(d.lb, 1.02), Math.max(0.2, d.t));
    }
    // 必须按“发射时刻（爆炸时刻 t 减去升空提前量 lb）”排序：主循环是一个顺序指针，
    // 用 showT >= t - lb 依次触发；如果按爆炸时刻 t 排序，提前量大的烟花（比如升空 1.24s 的主角烟花）
    // 会被排在它前面的小烟花卡住，导致升空/爆炸被推迟、错过和公羊出场对齐的时间
    burstDefs.sort(function (a, b) { return (a.t - a.lb) - (b.t - b.lb); });
  }

  function triggerDef(def) {
    const o = def.opts || {};
    if (o.fw === 'smoke') {
      for (let i = 0; i < o.n; i++) {
        const x = (o.xf + rnd(-0.5, 0.5) * o.spread) * W;
        const y = o.y + rnd(-0.025, 0.04) * H;
        addSmoke(x, y, rnd(0.055, 0.105) * Math.min(W, H), o.cols[(Math.random() * o.cols.length) | 0],
          rnd(0.075, 0.145) * (o.aMul || 1), rnd(3.2, 5.6), rnd(-10, 10) * VS, rnd(-9, -2) * VS);
      }
      return;
    }
    spawnRocket(def.x, def.y, o, def.lb);
  }

  /* =========================================================
   * 十、重置 & 主循环
   * ========================================================= */
  function resetShow(toZero) {
    if (toZero) showT = 0;
    sparks.length = 0; smokes.length = 0; rockets.length = 0;
    shapes.length = 0; flashes.length = 0; rings.length = 0; refls.length = 0;
    burstIdx = 0; shapeIdx = 0;
  }

  function update(dt) {
    time += dt;
    showT += dt;
    if (showT >= LOOP) {
      showT -= LOOP;
      resetShow(false);
    }
    while (burstIdx < burstDefs.length && showT >= burstDefs[burstIdx].t - burstDefs[burstIdx].lb) {
      triggerDef(burstDefs[burstIdx++]);
    }
    while (shapeIdx < shapeDefs.length && showT >= shapeDefs[shapeIdx].t) {
      createShape(shapeDefs[shapeIdx++]);
    }
    updateSparks(dt);
    updateRockets(dt);
    updateSmokes(dt);
    updateFlashes(dt);
    updateRefls(dt);
    updateShapes(dt);
  }

  function drawLoopFade() {
    let a = 0;
    if (showT < 0.12) a = (1 - showT / 0.12) * 0.55;
    if (showT > LOOP - 0.4) a = Math.max(a, (showT - (LOOP - 0.4)) / 0.4 * 0.88);
    if (a > 0.004) {
      ctx.fillStyle = 'rgba(3,4,10,' + Math.min(0.95, a).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(bgCv, 0, 0, W, H);
    drawStars();
    drawSmokes();
    drawFlashes();
    drawRockets();
    drawSparks();
    drawShapes();
    drawWater();
    drawReeds();
    drawLoopFade();
  }

  let lastT = 0;
  function frame(now) {
    if (!lastT) lastT = now;
    let dt = (now - lastT) / 1000;
    lastT = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;
    if (!FREEZE) update(dt);
    render();
    requestAnimationFrame(frame);
  }

  /* =========================================================
   * 十一、交互 & 背景音乐
   * ========================================================= */
  let lastTapT = 0, lastTapX = 0, lastTapY = 0;

  function userBurst(x, y) {
    const cols = [P.pink, P.purple, P.gold, P.cyan, P.white, P.orange, P.blue];
    const col = cols[(Math.random() * cols.length) | 0];
    burst(x, y, {
      fw: 'chrys', cols: [col, P.warm], count: 62, speed: 0.10, size: 0.95,
      smokeN: 2, refA: 0.55, refW: 0.11, flashA: 0.32
    });
  }

  function replayAll() {
    resetShow(true);
    const bgm = document.getElementById('bgm');
    if (bgm) {
      bgmCued = false;   // 重播时音乐也回到起始点（第 56 秒）重新播，见 cueBgm
      tryPlayBgm();
    }
  }

  function bindInteractions() {
    window.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.tagName === 'AUDIO') return;
      const now = performance.now();
      const dx = e.clientX - lastTapX, dy = e.clientY - lastTapY;
      if (now - lastTapT < 340 && dx * dx + dy * dy < 1600) {
        lastTapT = 0;
        replayAll();
        return;
      }
      lastTapT = now;
      lastTapX = e.clientX;
      lastTapY = e.clientY;
      userBurst(e.clientX, e.clientY);
    });
    window.addEventListener('keydown', function (e) {
      if (e.key === 'r' || e.key === 'R') replayAll();
    });
    window.addEventListener('dblclick', function (e) { replayAll(); });
    // 重播按钮式防止移动端双击缩放
    window.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
  }

  // 背景音乐：复用生日页同款手机/微信兼容方案（音乐独立循环，不再与演出时间轴强行对齐）
  // 背景音乐从 bgm.mp3 的第 56 秒开始播（BGM_START），播到结尾再回到第 56 秒继续循环
  const BGM_START = 56;
  let bgmWanted = false, bgmRetry = 0;
  let bgmCued = false;   // 是否已经把进度拨到起始点（第 56 秒）
  // 把音乐进度拨到第 56 秒；音频元数据还没加载好（duration 还拿不到）时先不动，等 loadedmetadata 事件再拨
  function cueBgm() {
    const bgm = document.getElementById('bgm');
    if (!bgm || bgmCued) return;
    try {
      if (!(bgm.duration > BGM_START)) return;   // duration 是 NaN 或比 56 秒还短 → 还没准备好 / 音频不对
      bgm.currentTime = BGM_START;
      bgmCued = true;
    } catch (e) {}
  }
  function tryPlayBgm() {
    const bgm = document.getElementById('bgm');
    if (!bgm) return;
    cueBgm();
    if (!bgm.paused) return;
    try { bgm.muted = false; } catch (e) {}
    const p = bgm.play();
    if (p && p.catch) p.catch(function () {});
  }
  function playBgm() {
    const bgm = document.getElementById('bgm');
    if (!bgm) return;
    bgmWanted = true;
    if (bgm.error || bgm.networkState === 3) {
      if (bgmRetry > 4) return;
      bgmRetry++;
      bgmCued = false;   // 重新加载音频后，加载好元数据要再拨回第 56 秒
      try { bgm.load(); } catch (e) {}
    }
    tryPlayBgm();
    if (typeof WeixinJSBridge !== 'undefined' && WeixinJSBridge.invoke) {
      WeixinJSBridge.invoke('getNetworkType', {}, function () { tryPlayBgm(); });
    }
  }
  function setupBgm() {
    const bgm = document.getElementById('bgm');
    if (!bgm) return;
    tryPlayBgm();
    document.addEventListener('WeixinJSBridgeReady', function () { playBgm(); }, false);
    ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'click', 'keydown'].forEach(function (ev) {
      window.addEventListener(ev, playBgm, ev === 'touchstart' || ev === 'touchend' ? { passive: true } : undefined);
    });
    bgm.addEventListener('loadedmetadata', function () { cueBgm(); });
    // 播到文件结尾：不是回到 0 秒，而是回到第 56 秒接着循环（index.html 里已去掉 loop 属性，否则会从 0 秒重新开始）
    bgm.addEventListener('ended', function () { bgmCued = false; tryPlayBgm(); });
    bgm.addEventListener('pause', function () {
      if (bgmWanted && !document.hidden && bgm.currentTime > 0.1) setTimeout(tryPlayBgm, 300);
    });
    bgm.addEventListener('error', function () {
      if (!bgmWanted || bgmRetry > 4) return;
      bgmRetry++;
      bgmCued = false;   // 同上：重试加载后要再拨回第 56 秒
      setTimeout(function () { try { bgm.load(); } catch (e) {} tryPlayBgm(); }, 1500);
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && bgmWanted) tryPlayBgm();
    });
    setInterval(function () {
      if (bgmWanted && !document.hidden && bgm.paused && bgmRetry <= 4) tryPlayBgm();
    }, 800);
  }

  /* =========================================================
   * 启动
   * ========================================================= */
  setupBgm();
  bindInteractions();
  resize();   // resize() 内部已经处理 ?t=快进
  requestAnimationFrame(frame);
})();
