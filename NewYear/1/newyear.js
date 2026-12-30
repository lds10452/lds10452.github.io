/* =========================================================
 * 2027 新年快乐 · 跨年烟花秀（纯 Canvas 2D，无外部依赖）
 * 画面构成：夜空 / 远山 / 城市灯火 / 江面倒影 / 烟花
 * 时间轴：静夜金火花 → 金色数字 3 2 1 → 「2027 新年快乐」→ 三只金色卡通盘角羊 →
 *         快闪祝福语（2026落幕 … 凡是过往，皆为序章）→「烟火向星辰 / 所愿皆成真」→
 *         零星光点蓄势 → 跨年烟花齐放（已去掉参考视频 11~20 秒段落）
 * ========================================================= */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const LOOP = 27.0;   // 已去掉参考视频 11~20 秒的金色光带段；后面加了一串快闪祝福语，循环时长相应加长 4.4s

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

    // 三只金色卡通盘角羊（2027 丁未羊年）：位置、大小按参考视频 8.5~8.9s 量出来的比例
    // 左边 0.20 金橙（较小）、中间 0.50 正金黄（最大最高）、右边 0.81 粉紫（较小，flip 镜像）
    const sk = portrait ? Math.min(H * 0.10, W * 0.20) : Math.min(H * 0.165, W * 0.10);
    L.sheeps = [
      { x: W * (portrait ? 0.22 : 0.20), y: horizonY - H * (portrait ? 0.30 : 0.322), size: sk * 0.76, flip: false },
      { x: W * 0.50, y: horizonY - H * (portrait ? 0.38 : 0.402), size: sk * 1.0, flip: false },
      { x: W * (portrait ? 0.78 : 0.81), y: horizonY - H * (portrait ? 0.32 : 0.338), size: sk * 0.78, flip: true }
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

  // 十字星芒（只在字形/卡通羊里用，调用方已经开着 lighter 合成模式，这里不再重复 save/restore，省性能）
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

    // 3) 金色文字 / 卡通羊的倒影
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
      // 卡通羊会缓缓向右飘，倒影跟着一起移动
      const sdx = sh.driftX ? sh.driftX * age : 0;
      const gc = sh.kind === 'sheep' ? sh.cols[0] : [255, 205, 115];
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
    const e = Math.pow(p, 0.82);
    const wob = Math.sin(p * 11 + r.wob) * r.wobAmp * Math.sin(Math.PI * p);
    return [r.sx + (r.tx - r.sx) * e + wob, r.sy + (r.ty - r.sy) * e - Math.sin(Math.PI * p) * r.curve];
  }

  function spawnRocket(tx, ty, opts, lb) {
    const col = (opts.cols && opts.cols[0]) || opts.col || P.gold;
    const sx = tx + rnd(-0.045, 0.045) * W;
    const sy = horizonY + rnd(-2, 4);
    const dur = Math.max(0.2, (lb || 0.5) * 0.98);
    rockets.push({
      sx: sx, sy: sy, x: sx, y: sy, tx: tx, ty: ty, t: 0, dur: dur,
      curve: rnd(-0.025, 0.025) * W, col: col, opts: opts, acc: 0,
      wob: rnd(0, TAU), wobAmp: rnd(5, 15) * VS
    });
    // 发射瞬间：岸边一小撮被点燃的金色火花 + 一小团闪光，让“升起”有明确的起点
    for (let k = 0; k < 5; k++) {
      addSpark(sx + rnd(-4, 4) * VS, horizonY + rnd(-3, 1) * VS,
        rnd(-26, 26) * VS, rnd(-48, -14) * VS, rnd(0.22, 0.42), rnd(0.6, 1.0) * VS,
        Math.random() < 0.5 ? P.gold : P.warm, { grav: 0.06 * H, drag: 1.8, tw: 9 });
    }
    addFlash(sx, horizonY, 20 * VS, P.warm, 0.26, 0.2);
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
      if (r.acc >= 0.012) {
        r.acc = 0;
        addSpark(r.x + rnd(-1.2, 1.2) * VS, r.y + rnd(0, 3) * VS,
          rnd(-10, 10) * VS, rnd(18, 44) * VS, rnd(0.26, 0.55), rnd(0.6, 1.1) * VS,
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
      const save = r.t;
      // 尾迹：先画一条宽一点的淡色柔光带，再叠 4 段渐暗渐细的折线，越靠后越暗越细，
      // 像一颗拖着长流星尾的上升烟花（比之前 3 段短尾更有升空的冲劲）
      r.t = Math.max(0, save - r.dur * 0.28);
      const tailP = rocketPos(r);
      r.t = save;
      ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.16)';
      ctx.lineWidth = 6.5 * VS;
      ctx.beginPath();
      ctx.moveTo(tailP[0], tailP[1]);
      ctx.lineTo(r.x, r.y);
      ctx.stroke();
      let px = r.x, py = r.y;
      for (let seg = 1; seg <= 4; seg++) {
        r.t = Math.max(0, save - r.dur * 0.07 * seg);
        const pp = rocketPos(r);
        const fade = 1 - seg / 5;
        ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (0.85 * fade).toFixed(3) + ')';
        ctx.lineWidth = Math.max(0.8, 2.8 * VS * fade);
        ctx.beginPath();
        ctx.moveTo(pp[0], pp[1]);
        ctx.lineTo(px, py);
        ctx.stroke();
        px = pp[0]; py = pp[1];
      }
      r.t = save;
      // 头部：彩色小光晕 + 白热亮核
      dot(r.x, r.y, 5.4 * VS, c, 0.3);
      dot(r.x, r.y, 2.6 * VS, mixWhite(c, 0.5), 0.95);
      dot(r.x, r.y, 1.3 * VS, [255, 252, 242], 1);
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
   * 七、金色粒子造型（数字 / 2027 新年 / 卡通盘角羊）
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
      if (s[i] === ' ') u += 0.2;                      // 空格（已减半）按 0.2 个字宽估算
      else if (/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(s[i])) u += 1;
      else u += 0.58;
    }
    return Math.max(1, u);
  }

  // 把一段文字画到离屏画布并采样成光点
  // strokeW > 0 时给文字再描一圈同色粗边（楷体笔画细，加粗后采样出来才饱满、看得清楚）
  // spaceScale：文字里含空格时用的“空格宽度倍率”，比如 0.5 表示空格只占字体默认空格宽度的一半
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

  // 画一只腾空飞跃的卡通盘角羊（2027 丁未羊年），再把白色像素采样成光点坐标。
  // 造型要点：Q 版大圆头 + 两只大螺旋盘角（羊最醒目的标志，像两个“@”）
  //          + 头顶三撮卷刘海 + 弯弯的月牙笑眼 + 两侧腮红 + 张嘴大笑
  //          + 叶片状小耳朵 + 蓬松云朵波浪卷边的羊毛身体（内部半透明，采样后是“外亮内疏”的细碎闪点）
  //          + 四条腾空的短腿和圆蹄 + 上翘的蓬松小尾巴
  // 注意：这里只负责画“白色形状”，颜色由 drawShapes 里统一渲染成金色光点。
  // flip=true 表示左右镜像（右边那只羊朝左飞，三只羊一起朝中间聚拢）
  function sampleSheep(size, flip) {
    const c = document.createElement('canvas');
    const cw = Math.ceil(size * 3.5), ch = Math.ceil(size * 2.5);
    c.width = cw; c.height = ch;
    const g = c.getContext('2d');
    g.translate(cw / 2, ch / 2);
    if (flip) g.scale(-1, 1);   // 镜像：x 轴翻转
    g.strokeStyle = '#fff';
    g.fillStyle = '#fff';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const S = size;
    const lw = Math.max(2, S * 0.06);   // 通用线宽（决定光点带有多粗）

    // ---- 1) 身体：羊毛内部用半透明填充（alpha 143 > 采样阈值 130），采样后就是细细碎碎的闪点 ----
    // 填充范围比外轮廓小一圈、亮度更低 → 形成“外轮廓亮、内部稀疏”的蓬松羊毛质感
    const bx = -0.40 * S, by = 0.10 * S;
    g.save();
    g.fillStyle = 'rgba(255,255,255,0.53)';
    g.beginPath();
    g.ellipse(bx, by, 0.52 * S, 0.31 * S, 0, 0, TAU);
    g.fill();
    g.restore();
    // 云朵波浪卷边：沿椭圆排一圈小圆弧，只画朝外的那半圈 → 形成连续的蓬松羊毛轮廓
    g.lineWidth = lw * 0.95;
    const bumps = 10;
    for (let i = 0; i < bumps; i++) {
      const a = (i / bumps) * TAU + 0.3;
      const px = bx + Math.cos(a) * 0.58 * S;
      const py = by + Math.sin(a) * 0.36 * S;
      g.beginPath();
      g.arc(px, py, 0.205 * S, a - 0.95, a + 0.95);
      g.stroke();
    }
    // 身体内部的几道小卷毛（让羊毛不是死板一片）
    g.lineWidth = lw * 0.7;
    const curls = [[-0.70, 0.02], [-0.40, -0.10], [-0.12, 0.10], [-0.52, 0.24], [-0.28, -0.18]];
    for (let i = 0; i < curls.length; i++) {
      g.beginPath();
      g.arc(curls[i][0] * S, curls[i][1] * S, 0.085 * S, Math.PI * 0.15, Math.PI * 1.55);
      g.stroke();
    }

    // ---- 2) 头部：大圆脑袋（只描边，脸部留空显得通透）----
    const hx = 0.66 * S, hy = -0.20 * S, R = 0.45 * S;
    g.lineWidth = lw * 1.15;
    g.beginPath();
    g.arc(hx, hy, R, 0, TAU);
    g.stroke();

    // ---- 3) 两只大螺旋盘角（羊最显眼的标志，像两个“@”）----
    // 关键：每圈半径要拉开足够距离（1.65 圈 + 细一点的线），螺旋的缝隙才看得清，
    // 否则圈太密会糊成两个实心圆，看起来就像小熊的圆耳朵了
    g.lineWidth = lw * 0.92;
    const horn = function (cx0, cy0, r0, dir) {
      g.beginPath();
      for (let t = 0; t <= 1.001; t += 0.03) {
        const ang = -Math.PI * 0.5 + dir * t * TAU * 1.65;   // 螺旋角度：1.65 圈
        const rr = r0 * (0.14 + 0.86 * t);                    // 半径由小到大
        const px = cx0 + Math.cos(ang) * rr, py = cy0 + Math.sin(ang) * rr;
        if (t === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke();
    };
    // 角根长在头顶两侧（和脑袋轮廓有重叠），不能悬空在头顶上方，否则看起来像小熊的圆耳朵
    horn(hx - 0.34 * S, hy - 0.40 * S, 0.31 * S, 1);    // 左角
    horn(hx + 0.34 * S, hy - 0.40 * S, 0.31 * S, -1);   // 右角

    // ---- 4) 额头卷刘海：两角之间（略靠下，避开盘角）三撮小卷毛 ----
    g.lineWidth = lw * 0.85;
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.arc(hx + i * 0.12 * S, hy - R * 0.82, 0.072 * S, Math.PI * 1.03, Math.PI * 1.97);
      g.stroke();
    }

    // ---- 5) 叶片状小耳朵（左右各一只，略微下垂）----
    g.lineWidth = lw * 0.95;
    const ear = function (sx, rot) {
      g.save();
      g.translate(hx + sx * (R + 0.02 * S), hy + 0.02 * S);
      g.rotate(rot);
      g.beginPath();
      g.ellipse(sx * 0.15 * S, 0, 0.16 * S, 0.08 * S, 0, 0, TAU);
      g.stroke();
      g.restore();
    };
    ear(-1, -0.55);
    ear(1, 0.55);

    // ---- 6) 五官：月牙笑眼 + 腮红 + 张嘴大笑 + 小舌头 ----
    g.lineWidth = lw * 0.95;
    g.beginPath(); g.arc(hx - 0.17 * S, hy - 0.02 * S, 0.095 * S, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    g.beginPath(); g.arc(hx + 0.17 * S, hy - 0.02 * S, 0.095 * S, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    // 腮红（实心小圆点）
    g.beginPath(); g.arc(hx - 0.29 * S, hy + 0.10 * S, 0.062 * S, 0, TAU); g.fill();
    g.beginPath(); g.arc(hx + 0.29 * S, hy + 0.10 * S, 0.062 * S, 0, TAU); g.fill();
    // 张嘴笑（D 形口腔）+ 小舌头
    g.lineWidth = lw * 0.9;
    g.beginPath();
    g.arc(hx, hy + 0.10 * S, 0.13 * S, 0.08, Math.PI - 0.08);
    g.stroke();
    g.beginPath(); g.arc(hx, hy + 0.16 * S, 0.06 * S, 0, TAU); g.fill();

    // ---- 7) 四条弯腿 + 小圆蹄：用带弧度的曲线代替直棍，前腿向前伸、后腿向后蹬，像真的在腾空飞跃 ----
    g.lineWidth = lw * 1.85;
    const leg = function (x1, y1, mx, my, x2, y2) {
      g.beginPath();
      g.moveTo(x1 * S, y1 * S);
      g.quadraticCurveTo(mx * S, my * S, x2 * S, y2 * S);
      g.stroke();
      // 小蹄子（实心小圆，比腿略粗一点）
      g.beginPath(); g.arc(x2 * S, y2 * S, 0.072 * S, 0, TAU); g.fill();
    };
    leg(0.06, 0.40, 0.28, 0.58, 0.46, 0.80);      // 前腿（近）：向前下方伸出
    leg(-0.08, 0.44, 0.02, 0.66, 0.12, 0.92);     // 前腿（远）
    leg(-0.82, 0.38, -1.00, 0.54, -1.14, 0.70);   // 后腿（近）：向后下方蹬出
    leg(-0.62, 0.44, -0.74, 0.66, -0.80, 0.92);   // 后腿（远）

    // ---- 8) 上翘的蓬松小尾巴 ----
    const tx = -1.11 * S, ty = -0.25 * S;
    g.lineWidth = lw * 0.85;
    g.beginPath(); g.arc(tx, ty, 0.078 * S, 0, TAU); g.fill();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.2;
      g.beginPath();
      g.arc(tx + Math.cos(a) * 0.105 * S, ty + Math.sin(a) * 0.105 * S, 0.09 * S, a + Math.PI * 0.45, a + Math.PI * 1.55);
      g.stroke();
    }

    // 采样成光点：步长约 0.058 个 size，最多 720 个点
    return samplePoints(c, Math.max(2, Math.round(size * 0.058)), 720);
  }

  // 把采样点变成“会聚拢 / 会散开”的粒子集合
  // mode = 'center'：所有粒子从 (cx, cy) 周围一小团里聚出来（数字、卡通羊）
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
    const pts = [];
    const jit = meta.jitter || 0;   // 采样点随机抖动（打破规则网格，让粒子看起来是自然散落的星火而不是点阵）
    for (let i = 0; i < local.length; i++) {
      const l = local[i];
      const tx = cx + l.x + (jit ? rnd(-jit, jit) : 0);
      const ty = cy + l.y + (jit ? rnd(-jit, jit) : 0);
      const xr = (l.x - minX) / spanX;
      const rad = transOpts.rad || 40;
      const ang = Math.random() * TAU;
      const rr = Math.sqrt(Math.random()) * rad;
      // 原地聚拢：起点就在目标点周围；从中心聚拢：所有粒子从形状中心附近出发
      const bx = mode === 'local' ? tx : cx, by = mode === 'local' ? ty : cy;
      const sx = bx + Math.cos(ang) * rr;
      const sy = by + Math.sin(ang) * rr;
      const delay = Math.random() * (transOpts.delaySpread || 0.3) + (meta.xrDelay || 0) * xr;
      const dur = transOpts.dur ? rnd(transOpts.dur * 0.78, transOpts.dur) : rnd(0.42, 0.66);
      const coreRate = meta.coreRate !== undefined ? meta.coreRate : 1;   // 白热亮心的比例（文字调低一点，笔画不会糊成白色）
      pts.push({
        tx: tx, ty: ty, sx: sx, sy: sy, delay: delay, dur: dur,
        size: rnd(1.35, 2.35) * VS * sizeMul,
        ph: Math.random() * TAU, spd: rnd(2.2, 4.4),
        ft: rnd(0.65, 1.4),   // 散开时每颗粒子消失的快慢略有不同 → 看起来是碎成一块块再消失
        core: Math.random() < coreRate,
        big: Math.random() < (meta.bigRate || 0.08),
        ci: (Math.random() * cols.length) | 0
      });
    }
    return {
      pts: pts, cx: cx, cy: cy, halfW: (maxX - minX) / 2, halfH: (maxY - minY) / 2,
      appear: meta.appear || 0.8, hold: meta.hold || 1, fade: meta.fade || 0.8,
      cols: cols, arc: meta.arc || 0, createT: 0, kind: meta.kind || '',
      driftX: meta.driftX || 0, bobAmp: meta.bobAmp || 0, bobFreq: meta.bobFreq || 2.3, bobPh: Math.random() * TAU,
      // 跳跃参数：hop 跳起高度(px)、hopFreq 每秒跳几次、hopPh 起始相位、tiltAmp 起跳/下落时身体仰俯角、squash 滞空拉伸 / 落地压扁幅度
      hop: meta.hop || 0, hopFreq: meta.hopFreq || 2, hopPh: meta.hopPh || 0,
      tiltAmp: meta.tiltAmp || 0, squash: meta.squash || 0,
      glowA: meta.glowA !== undefined ? meta.glowA : 1   // 粒子外层柔光的强弱（数字调暗一点，颜色才保持金黄不发白）
    };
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
        xrDelay: 0.5, appear: 0.85, hold: 1.15, fade: 0.4, sizeMul: 0.64, bigRate: 0.12, kind: 'wish',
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
          '"STKaiti","KaiTi","Kaiti SC","Microsoft YaHei","PingFang SC",serif', 0.035, 1500, fs * 0.012, 0.5);
        const yoff = (ri - (rows.length - 1) / 2) * lineH;
        for (let k = 0; k < pts.length; k++) {
          local.push({ x: pts[k].x, y: pts[k].y + yoff });
        }
      }
      shape = buildShapeObj(local, W * 0.5, L.cyLines, 'local', { rad: Math.min(W, H) * 0.028, delaySpread: 0.04, dur: 0.2 }, {
        xrDelay: 0.16, appear: 0.3, hold: 0.24, fade: 0.16, sizeMul: 0.64, bigRate: 0.1, kind: 'line',
        glowA: 0.62, coreRate: 0.25, jitter: Math.max(1.0, fs * 0.035 * 0.3),
        cols: def.cols || [P.gold, P.amber, P.orange]
      });
    } else if (def.kind === 'sheep') {
      const s = L.sheeps[def.idx];
      const local = sampleSheep(s.size, s.flip);
      // 三只羊配色参考视频：左边金橙、中间正金黄最亮、右边粉紫描边
      const cols = def.idx === 0 ? [P.amber, P.gold, P.orange]
        : def.idx === 1 ? [P.gold, P.warm, P.amber]
        : [P.pink, P.purple, P.warm];
      // 三只羊约好都在 9.05s 散开：越晚出场的羊停留时间越短
      // （7.58/7.76/7.88 出场 + 0.6s 显形，停留比之前少约半秒）
      const holdBy = [0.69, 0.87, 0.57];
      shape = buildShapeObj(local, s.x, s.y, 'center', { rad: s.size * 1.05, delaySpread: 0.14, dur: 0.46 }, {
        appear: 0.6, hold: holdBy[def.idx], fade: 0.3,
        cols: cols, bigRate: 0.1, sizeMul: 0.82, kind: 'sheep',
        glowA: 1.05, coreRate: 0.5, jitter: s.size * 0.02,   // 抖动打散点阵、颗粒小一点、亮芯降一点 → 金色更自然不糊白
        arc: s.size * 0.28,                                  // 汇聚时带一点上抛弧线，像被烟花“托”上去
        driftX: W * 0.036,
        // 跳跃动作：三只羊各自错开节奏（每秒跳 2 次左右），沿抛物线一蹦一蹦向右跃进；
        // 起跳时仰头、下落时低头，滞空略微拉长、落地略微压扁 → 有弹性、有生命感
        hop: H * 0.052, hopFreq: [2.2, 1.95, 2.35][def.idx], hopPh: [0.12, 0.48, 0.78][def.idx],
        tiltAmp: 0.15, squash: 0.075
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
      // 成形“点亮”瞬间：加一层柔和的金色闪光，数字/文字/卡通羊出现得更有仪式感
      if (!sh.lit && age >= sh.appear * 0.92) {
        sh.lit = true;
        if (sh.kind === 'digit' || sh.kind === 'year' || sh.kind === 'greet' || sh.kind === 'wish' || sh.kind === 'line') {
          addFlash(sh.cx, sh.cy, Math.max(sh.halfW * 1.3, 44), [255, 214, 140], 0.14, 0.26);
        } else if (sh.kind === 'sheep') {
          addFlash(sh.cx + sh.driftX * age, sh.cy, Math.max(sh.halfW * 1.1, 40), [255, 220, 160], 0.12, 0.24);
        }
      }
      // 卡通羊谢幕：保持时间一到，整只羊“嘭”地散成一团金色下垂火花（对应参考视频约 9.05s）
      if (sh.kind === 'sheep' && !sh.burstDone && age >= sh.appear + sh.hold) {
        sh.burstDone = true;
        burst(sh.cx + sh.driftX * age, sh.cy, {
          fw: 'willow', cols: [P.gold, P.warm, P.amber], count: 84, speed: 0.085,
          size: 0.9, smokeN: 3, smokeA: 0.9, refA: 0.45
        });
      }
      // 字形/卡通羊稳定燃烧时，偶尔飘落金色余烬，像真的烟花在燃烧
      if (age > sh.appear * 0.75 && age < sh.appear + sh.hold + sh.fade * 0.6 && sh.pts.length) {
        const edx = sh.driftX * age;
        let edy = 0;
        let hopArc = 0;
        if (sh.hop > 0) {
          // 跳跃：算出当前是第几次跳跃、跳到了哪个阶段 p（0=落地，0.5=最高点，1=再次落地）
          const hp = age * sh.hopFreq + sh.hopPh;
          const p = hp - Math.floor(hp);
          hopArc = Math.sin(Math.PI * p);
          edy = -sh.hop * 4 * p * (1 - p);
          // 落地瞬间（p 从接近 1 回到 0）：在蹄子下方溅起一小簇金色尘花，跳跃的“落点感”更强
          if (sh.lastP !== undefined && p < sh.lastP && age > sh.appear * 0.98) {
            const bx0 = sh.cx + edx, by0 = sh.cy + sh.halfH * 0.85;
            for (let k = 0; k < (IS_MOBILE ? 4 : 6); k++) {
              addSpark(bx0 + rnd(-0.32, 0.32) * sh.halfW, by0 + rnd(-0.06, 0.10) * sh.halfH,
                rnd(-58, 26) * VS, rnd(-32, 6) * VS, rnd(0.24, 0.48), rnd(0.55, 1.0) * VS,
                Math.random() < 0.5 ? P.warm : P.gold, { grav: 0.05 * H, drag: 2.0, tw: 6, trail: 0.08 });
            }
          }
          sh.lastP = p;
        } else if (sh.bobAmp) {
          edy = Math.sin(age * sh.bobFreq + sh.bobPh) * sh.bobAmp;
        }
        // 卡通羊：从尾巴位置持续甩出一串向后拖的金色火星（参考视频里羊尾巴后面拖着长火星）；
        // 腾空时甩得更旺（hopArc 越大火星越密），落地缓冲时稍微收一点
        if (sh.kind === 'sheep' && age > sh.appear * 0.9) {
          sh.tailAcc = (sh.tailAcc || 0) + dt * (IS_MOBILE ? 24 : 36) * (sh.hop > 0 ? (0.55 + 1.05 * hopArc) : 1);
          while (sh.tailAcc >= 1) {
            sh.tailAcc -= 1;
            const tx0 = sh.cx + edx - sh.halfW * 0.98 + rnd(-0.05, 0.08) * sh.halfW;
            const ty0 = sh.cy + edy - sh.halfH * 0.20 + rnd(-0.12, 0.20) * sh.halfH;
            addSpark(tx0, ty0, rnd(-42, -14) * VS - sh.driftX * 0.4, rnd(-8, 15) * VS,
              rnd(0.5, 1.15), rnd(0.72, 1.35) * VS,
              Math.random() < 0.4 ? P.warm : (Math.random() < 0.5 ? P.gold : P.amber),
              { grav: 0.03 * H, drag: 1.1, tw: 7, trail: 0.12 });
          }
        }
        // 身体上的零散余烬（羊身上的少一点，主要靠尾巴火星）
        sh.emberAcc = (sh.emberAcc || 0) + dt * (sh.kind === 'sheep' ? (IS_MOBILE ? 5 : 8) : (IS_MOBILE ? 9 : 15));
        while (sh.emberAcc >= 1) {
          sh.emberAcc -= 1;
          const p = sh.pts[(Math.random() * sh.pts.length) | 0];
          addSpark(p.tx + edx + rnd(-2, 2) * VS, p.ty + edy + rnd(-2, 2) * VS,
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
      // 整体位移：卡通羊一边缓缓向右飘，一边“一蹦一蹦”地跳跃前进（文字形状 driftX/hop/bobAmp 都是 0）
      const dxs = sh.driftX * age;
      let dys = 0;
      let rot = 0, scx = 1, scy = 1;
      if (sh.hop > 0) {
        const hp = age * sh.hopFreq + sh.hopPh;
        const p = hp - Math.floor(hp);            // 0=落地，0.5=最高点，1=再次落地
        const hopArc = Math.sin(Math.PI * p);
        dys = -sh.hop * 4 * p * (1 - p);          // 抛物线：蹬地→腾空→下落
        rot = -Math.sin(p * TAU) * sh.tiltAmp;    // 起跳仰头（头在右边，所以是负角）、下落低头
        scy = 1 + sh.squash * (hopArc - 0.45);    // 滞空略微拉长、落地略微压扁
        scx = 1 - (scy - 1) * 0.6;                // 横向反向一点点，体积不会忽大忽小
      } else if (sh.bobAmp) {
        dys = Math.sin(age * sh.bobFreq + sh.bobPh) * sh.bobAmp;
      }
      // 以羊身中心为轴做旋转 / 压扁拉伸（文字形状这一组参数是默认值，等于不变换）
      const ax = sh.cx + dxs, ay = sh.cy + dys;
      const cosR = Math.cos(rot), sinR = Math.sin(rot);
      const hopping = sh.hop > 0 && (rot !== 0 || scy !== 1);
      // 整体一层柔光，让粒子字/卡通羊更有“烟花燃烧”的光晕感（羊按自身配色，其它统一暖金）
      const glowIn = clamp(age / (sh.appear * 0.55), 0, 1) * alphaG;
      if (glowIn > 0.02) {
        const gr = Math.max(sh.halfW * 1.25, 36);
        const hx0 = sh.cx + dxs, hy0 = sh.cy + dys;
        const gc = sh.kind === 'sheep' ? sh.cols[0] : [255, 176, 74];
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
        if (tt < p.dur) {
          const pr = tt / p.dur;
          const e = 1 - Math.pow(1 - pr, 3);
          const x = p.sx + (p.tx - p.sx) * e + dxs;
          const y = p.sy + (p.ty - p.sy) * e - Math.sin(Math.PI * pr) * sh.arc + dys;
          const pr2 = Math.max(0, pr - 0.16);
          const e2 = 1 - Math.pow(1 - pr2, 3);
          const x2 = p.sx + (p.tx - p.sx) * e2 + dxs;
          const y2 = p.sy + (p.ty - p.sy) * e2 - Math.sin(Math.PI * pr2) * sh.arc + dys;
          const a = Math.min(1, pr * 4 + 0.15) * alphaG;
          ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a * 0.55).toFixed(3) + ')';
          ctx.lineWidth = Math.max(0.7, p.size * 0.9);
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(x, y);
          ctx.stroke();
          dot(x, y, p.size * 1.4, c, a);
          dot(x, y, p.size * 0.68, [255, 250, 236], a * 0.9);
        } else {
          const tw = 0.62 + 0.38 * Math.sin(time * p.spd + p.ph);
          // 散开阶段：每颗粒子按自己的节奏变淡、抖动变大、慢慢往下掉 → 像真的烟花字碎成星点飘散
          const fa = clamp(1 - fadeP * p.ft, 0, 1);
          if (fa <= 0.03) continue;
          const jit = 0.8 + fadeP * 9;
          let x = p.tx + dxs + Math.sin(time * p.spd * 0.7 + p.ph) * jit;
          let y = p.ty + dys + Math.cos(time * p.spd * 0.8 + p.ph) * (0.8 + fadeP * 7) + fadeP * H * 0.035;
          if (hopping) {
            // 以羊身中心为轴：先压扁/拉长，再整体旋转一个仰俯角
            const rxp = (x - ax) * scx, ryp = (y - ay) * scy;
            x = ax + rxp * cosR - ryp * sinR;
            y = ay + rxp * sinR + ryp * cosR;
          }
          const a = alphaG * fa * (0.55 + 0.45 * tw);
          const sz = p.size * (0.85 + 0.25 * tw);
          dot(x, y, sz * 3.2, c, a * 0.22 * sh.glowA);
          // 卡通羊腾空时，每颗粒子身后拖一小段运动残影 → 看起来是在向右飞行，而不是一张静态贴纸
          if (sh.kind === 'sheep') {
            ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a * 0.2).toFixed(3) + ')';
            ctx.lineWidth = Math.max(0.7, sz * 0.85);
            ctx.beginPath();
            ctx.moveTo(x - W * 0.008, y + H * 0.0015);
            ctx.lineTo(x, y);
            ctx.stroke();
          }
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
    //       → 7.2s 起「2027」散开 → 7.58s 起三只盘角羊依次现身、9.05s 一起散成金火花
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

    // 4) 贯穿 4.9 ~ 10.6s 的低空彩色礼花带：约每 0.115s 一朵，左右错落、大小不一
    //    （固定种子 → 每次打开排布都一样）
    const lowCols = [
      [P.pink, P.magenta], [P.gold, P.orange], [P.cyan, P.blue], [P.green, P.warm],
      [P.red, P.orange], [P.purple, P.violet], [P.magenta, P.pink], [P.orange, P.gold],
      [P.red, P.pink], [P.blue, P.cyan], [P.green, P.cyan], [P.pink, P.warm]
    ];
    const rngLow = seeded(20271231);
    for (let t = 4.72; t <= 10.55; t += 0.115) {
      const xf = 0.09 + rngLow() * 0.84;
      const ah = 0.14 + rngLow() * 0.10;
      const cols = lowCols[(rngLow() * lowCols.length) | 0];
      const roll = rngLow();
      const big = rngLow() < 0.35;
      const fw = roll < 0.42 ? 'peony' : roll < 0.72 ? 'chrys' : roll < 0.86 ? 'ball' : 'peony';
      B(t + rngLow() * 0.04, xf, ah, {
        fw: fw, cols: cols, count: big ? 72 : 56, speed: big ? 0.09 : 0.07,
        size: big ? 1.0 : 0.9, smokeN: 2, smokeA: 1.15, refA: 0.55, refW: 0.10
      }, 0.26);
    }

    // 5) 沿岸不停往上喷的喷泉光柱
    const fntCols = [[P.gold, P.warm], [P.white, P.ice], [P.pink, P.warm], [P.cyan, P.white], [P.green, P.warm]];
    for (let t = 4.70; t <= 10.55; t += 0.26) {
      const xf = 0.08 + rngLow() * 0.84;
      const fc = fntCols[(rngLow() * fntCols.length) | 0];
      B(t, xf, 0.062, { fw: 'fountain', cols: fc, count: 50, speed: 0.058, size: 0.85, smokeN: 0, refA: 0.3, refW: 0.07 }, 0.2);
    }

    // 6) 低空金色/粉色弧形垂落（柳树式弧线，像一把把小伞撑开再垂下）
    for (let t = 5.25; t <= 10.4; t += 0.88) {
      const xf = 0.16 + rngLow() * 0.68;
      B(t, xf, 0.20 + rngLow() * 0.08, {
        fw: 'willow', cols: rngLow() < 0.55 ? [P.gold, P.warm] : [P.pink, P.warm],
        count: 58, speed: 0.06, size: 0.85, smokeN: 2, smokeA: 0.9, refA: 0.45, refW: 0.09
      }, 0.3);
    }

    // 7) 低空点球（参考视频里隔一会儿就冒出一颗的青色/紫色/粉色圆点球）
    const ballCols = [P.cyan, P.violet, P.pink, P.blue, P.magenta, P.ice];
    let ballIdx = 0;
    for (let t = 5.55; t <= 10.45; t += 0.82) {
      B(t, 0.08 + rngLow() * 0.84, 0.15 + rngLow() * 0.09, {
        fw: 'ball', cols: [ballCols[ballIdx++ % ballCols.length], P.warm],
        count: 64, speed: 0.046, size: 1.05, smokeN: 1, smokeA: 0.8, refA: 0.45, refW: 0.08
      }, 0.3);
    }

    // 8) 彩云带：贴着低空烟花铺一层粉/紫/白/青烟雾，江面被映得五颜六色
    const cloudCols = [[P.pink, P.white, P.purple], [P.white, P.cyan, P.pink], [P.purple, P.pink, P.gold], [P.cyan, P.white, P.green]];
    for (let t = 4.70; t <= 10.5; t += 0.42) {
      const cxf = 0.20 + rngLow() * 0.60;
      const ccols = cloudCols[(rngLow() * cloudCols.length) | 0];
      SC(t, cxf, 0.075, ccols, 8, 0.42, 1.45);
    }

    // 8.5) 10.7 ~ 17.5s 文本祝福阶段：烟花不停，一直保持放烟花的热闹氛围
    //      （低空彩花带继续但要稍微疏一点，并且中空烟花只放左右两侧，把画面中间让给文字）
    for (let t = 10.80; t <= 17.45; t += 0.165) {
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
    for (let t = 10.85; t <= 17.4; t += 0.40) {
      const xf = 0.08 + rngLow() * 0.84;
      const fc = fntCols[(rngLow() * fntCols.length) | 0];
      B(t, xf, 0.062, { fw: 'fountain', cols: fc, count: 42, speed: 0.054, size: 0.82, smokeN: 0, refA: 0.28, refW: 0.07 }, 0.2);
    }
    for (let t = 11.05; t <= 17.35; t += 0.62) {
      const cxf = 0.22 + rngLow() * 0.56;
      const ccols = cloudCols[(rngLow() * cloudCols.length) | 0];
      SC(t, cxf, 0.075, ccols, 6, 0.42, 1.25);
    }
    // 左右两侧的中空烟花（x 只在 0.05~0.22 / 0.78~0.95，避开中间的文字区）
    const sideCols = [[P.pink, P.magenta], [P.cyan, P.blue], [P.gold, P.orange], [P.purple, P.violet], [P.green, P.warm], [P.red, P.pink], [P.white, P.ice], [P.magenta, P.pink]];
    let sideI = 0;
    for (let t = 10.90; t <= 17.30; t += 0.50) {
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

    // 9) 羊群散开（9.05s）之后，天空接连绽放的新礼花（对应参考 9.3 ~ 10.3s）
    B(9.30, 0.06, 0.17, { fw: 'peony', cols: [P.pink, P.warm], count: 44, speed: 0.055, smokeN: 2, refA: 0.45, refW: 0.09 }, 0.28);
    B(9.32, 0.90, 0.17, { fw: 'peony', cols: [P.gold, P.warm], count: 44, speed: 0.055, smokeN: 2, refA: 0.45, refW: 0.09 }, 0.28);
    B(9.50, 0.17, 0.40, { fw: 'chrys', cols: [P.gold, P.warm], count: 72, speed: 0.062, size: 0.95, smokeN: 2, refA: 0.5 }, 0.32);
    B(9.52, 0.82, 0.39, { fw: 'chrys', cols: [P.white, P.pink, P.ice], count: 72, speed: 0.062, size: 0.95, smokeN: 2, refA: 0.5 }, 0.32);
    B(9.72, 0.46, 0.37, { fw: 'peony', cols: [P.gold, P.warm], count: 92, speed: 0.068, size: 1.0, smokeN: 2, refA: 0.5 }, 0.32);
    B(9.90, 0.50, 0.33, { fw: 'chrys', cols: [P.white, P.gold, P.warm], count: 104, speed: 0.078, size: 1.0, smokeN: 3, refA: 0.55 }, 0.32);
    B(9.92, 0.29, 0.30, { fw: 'peony', cols: [P.orange, P.pink], count: 76, speed: 0.062, size: 0.95, smokeN: 2, refA: 0.5 }, 0.32);
    B(10.04, 0.10, 0.45, { fw: 'chrys', cols: [P.pink, P.magenta, P.warm], count: 128, speed: 0.098, lifeMul: 1.15, size: 1.02, smokeN: 4, refA: 0.58 }, 0.35);
    B(10.08, 0.36, 0.48, { fw: 'chrys', cols: [P.ice, P.cyan, P.white], count: 116, speed: 0.09, lifeMul: 1.15, size: 1.0, smokeN: 4, refA: 0.55 }, 0.35);
    B(10.12, 0.80, 0.46, { fw: 'chrys', cols: [P.purple, P.violet, P.pink], count: 132, speed: 0.10, lifeMul: 1.15, size: 1.02, smokeN: 4, refA: 0.58 }, 0.35);
    B(10.16, 0.50, 0.43, { fw: 'peony', cols: [P.white, P.gold], count: 68, speed: 0.056, size: 0.95, smokeN: 2, refA: 0.5 }, 0.32);
    B(10.40, 0.70, 0.30, { fw: 'peony', cols: [P.green, P.cyan], count: 62, speed: 0.06, size: 0.95, smokeN: 2, refA: 0.45 }, 0.3);
    B(10.46, 0.24, 0.28, { fw: 'peony', cols: [P.pink, P.purple], count: 62, speed: 0.06, size: 0.95, smokeN: 2, refA: 0.45 }, 0.3);

    // ---- 16.5 ~ 19s 零星光点蓄势（能看到升空的火箭拖尾），为 18.9s 起的跨年齐放做铺垫 ----
    B(16.50, 0.42, 0.28, { fw: 'peony', cols: [P.white, P.warm], count: 30, speed: 0.05 }, 0.55);
    B(17.25, 0.56, 0.32, { fw: 'peony', cols: [P.gold, P.white], count: 28, speed: 0.048 }, 0.55);
    B(17.85, 0.38, 0.18, { fw: 'peony', cols: [P.purple, P.pink], count: 46, speed: 0.07, smokeN: 4, smokeA: 1.1 }, 0.55);
    B(18.35, 0.62, 0.36, { fw: 'peony', cols: [P.white], count: 26, speed: 0.045 }, 0.55);
    B(18.75, 0.48, 0.34, { fw: 'peony', cols: [P.gold, P.warm], count: 26, speed: 0.045 }, 0.55);
    B(19.00, 0.70, 0.26, { fw: 'peony', cols: [P.white, P.pink], count: 28, speed: 0.048 }, 0.55);

    // ---- 23.3 ~ 31.3s 跨年烟花齐放 ----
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

    // ---- 金色粒子造型（数字 3 2 1、2027、新年快乐、三只卡通盘角羊）----
    // 羊的出场顺序按参考视频：中间先现身，然后左边、右边，三只都在 9.05s 散开
    shapeDefs.push({ t: 1.14, kind: 'digit', text: '3' });
    shapeDefs.push({ t: 2.36, kind: 'digit', text: '2' });
    shapeDefs.push({ t: 3.38, kind: 'digit', text: '1' });
    shapeDefs.push({ t: 4.56, kind: 'year' });
    shapeDefs.push({ t: 4.74, kind: 'greet' });
    shapeDefs.push({ t: 7.58, kind: 'sheep', idx: 1 });
    shapeDefs.push({ t: 7.76, kind: 'sheep', idx: 0 });
    shapeDefs.push({ t: 7.88, kind: 'sheep', idx: 2 });
    // 一串快闪祝福语：羊散开（9.05s）之后依次显示，每句间隔 0.68s（单句总时长约 0.7s，快速切换不拖沓）
    // 2026落幕 → 2027登场 → 愿我们 → 新的一年 → 健康+n → 好运+n → 财富+n → 凡是过往，皆为序章
    // 前 7 条短句 big=1（字号放大到 1.5 倍）；最后一句「凡是过往 / 皆为序章」两行显示、不要逗号
    const lines = [
      ['2026落幕', [P.amber, P.gold, P.orange], 1],
      ['2027登场', [P.gold, P.warm, P.amber], 1],
      ['愿我们', [P.gold, P.pink, P.warm], 1],
      ['新的一年', [P.pink, P.gold, P.warm], 1],
      ['健康+ n', [P.green, P.gold, P.warm], 1],
      ['好运+ n', [P.gold, P.amber, P.warm], 1],
      ['财富+ n', [P.orange, P.gold, P.amber], 1],
      ['凡是过往\n皆为序章', [P.ice, P.white, P.gold], 0]
    ];
    for (let i = 0; i < lines.length; i++) {
      shapeDefs.push({ t: 9.42 + i * 0.68, kind: 'line', text: lines[i][0], cols: lines[i][1], big: lines[i][2] });
    }
    // 「烟火向星辰 / 所愿皆成真」：快闪祝福语之后的两行收束语，约 14.9s 开始写、16.5s 写完、17.7s 前散掉
    shapeDefs.push({ t: 15.10, kind: 'wish', line: 0 });
    shapeDefs.push({ t: 15.30, kind: 'wish', line: 1 });

    // 已去掉参考视频 11~20 秒段落：把跨年烟花齐放（原 23.3s 起）整体前移 4.45s → 18.9s 起
    for (let i = 0; i < burstDefs.length; i++) {
      if (burstDefs[i].t >= 23.3) burstDefs[i].t -= 4.45;
    }
    burstDefs.sort(function (a, b) { return a.t - b.t; });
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
      try { bgm.currentTime = 0; } catch (e) {}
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
  let bgmWanted = false, bgmRetry = 0;
  function tryPlayBgm() {
    const bgm = document.getElementById('bgm');
    if (!bgm || !bgm.paused) return;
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
    bgm.addEventListener('ended', function () { bgm.currentTime = 0; tryPlayBgm(); });
    bgm.addEventListener('pause', function () {
      if (bgmWanted && !document.hidden && bgm.currentTime > 0.1) setTimeout(tryPlayBgm, 300);
    });
    bgm.addEventListener('error', function () {
      if (!bgmWanted || bgmRetry > 4) return;
      bgmRetry++;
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
