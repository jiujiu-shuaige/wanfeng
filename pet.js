/* 晚风仍在 · 网页桌宠（多宠物版）
   可选宠物：小黑（原版素材）、玄凤鹦鹉、小猫、小乌龟、小狐狸、柴犬、小鱼（后 6 种为原创矢量绘制，不依赖图片）
   互动：坐着眨眼 / 点身体叫 / 点头被敲 / 双击摸头 / 戳尾巴(右下) / 偶尔东张西望 / 打哈欠 /
        拖着走（任意位置）/ 久了睡觉 / 收起再叫出来；手机端也显示。
   宠物选择：个人中心 → 我的桌宠，存 localStorage（wf_pet_kind）。 */
(function () {
  if (window.__wfPetLoaded) return;
  window.__wfPetLoaded = true;
  if (document.getElementById('wfPet')) return;

  var script = document.currentScript;
  var base = (script && script.src ? script.src : 'pet.js').replace(/[^\/]*$/, '') + 'pet/';

  var LS_X = 'wf_pet_x_v1', LS_Y = 'wf_pet_y_v1', LS_HIDE = 'wf_pet_hidden_v1', LS_KIND = 'wf_pet_kind_v1';

  var PET_META = {
    xiaohei: { name: '小黑', sound: '喵～', img: true },
    cockatiel: { name: '小玄', sound: '啾啾～' },
    cat: { name: '小咪', sound: '喵～' },
    turtle: { name: '小龟', sound: '咕噜…' },
    fox: { name: '小狐', sound: '嘤嘤～' },
    shiba: { name: '小柴', sound: '汪汪！' },
    fish: { name: '小鱼', sound: '啵啵～' }
  };
  var KIND = 'xiaohei';
  try {
    var savedKind = localStorage.getItem(LS_KIND);
    if (savedKind && PET_META[savedKind]) KIND = savedKind;
  } catch (e) {}
  // 预览用：地址加 ?pet=cat / fox / shiba ... 可临时指定宠物（不写入本地设置）
  try {
    var qk = (location.search.match(/[?&]pet=([a-z]+)/) || [])[1];
    if (qk && PET_META[qk]) KIND = qk;
  } catch (e) {}
  var META = PET_META[KIND];

  var css = ''
    + '#wfPet{position:fixed;right:14px;bottom:10px;width:156px;height:146px;z-index:45;user-select:none;-webkit-user-select:none;touch-action:none;filter:drop-shadow(0 5px 8px rgba(31,42,68,.14));transition:opacity .25s}'
    + '#wfPet.wf-hidden{display:none}'
    + '#wfPet canvas{width:100%;height:100%;display:block;cursor:grab}'
    + '#wfPet canvas:active{cursor:grabbing}'
    + '#wfPet.dragging canvas{animation:wf-swing .85s ease-in-out infinite alternate;transform-origin:50% 92%}'
    + '@keyframes wf-swing{from{transform:rotate(-6deg) translateY(-2px)}to{transform:rotate(6deg) translateY(1px)}}'
    + '#wfPet .wf-bubble{position:absolute;left:50%;bottom:calc(100% - 18px);transform:translate(-50%,6px) scale(.9);background:#fff;color:#2a3350;font-size:12px;line-height:1;padding:7px 10px;border-radius:12px;border:1.5px solid #ffe0b8;box-shadow:0 3px 10px rgba(31,42,68,.12);white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;font-family:inherit;font-weight:600}'
    + '#wfPet .wf-bubble:after{content:"";position:absolute;left:50%;top:100%;margin-left:-5px;border:5px solid transparent;border-top-color:#fff;filter:drop-shadow(0 1.5px 0 #ffe0b8)}'
    + '#wfPet .wf-bubble.show{opacity:1;transform:translate(-50%,0) scale(1)}'
    + '#wfPet .wf-zzz{position:absolute;right:6px;top:22px;font-size:13px;font-weight:800;color:#7d8bb5;opacity:0;pointer-events:none;transition:opacity .3s;font-family:"Comic Sans MS",system-ui,sans-serif}'
    + '#wfPet.sleeping .wf-zzz{opacity:1;animation:wf-zzz 2.4s ease-in-out infinite}'
    + '@keyframes wf-zzz{0%{transform:translate(0,2px);opacity:.35}50%{transform:translate(3px,-4px);opacity:1}100%{transform:translate(0,2px);opacity:.35}}'
    + '#wfPet .wf-heart{position:absolute;left:50%;top:22%;font-size:14px;pointer-events:none;animation:wf-heart .9s ease-out forwards}'
    + '@keyframes wf-heart{0%{transform:translate(-50%,0) scale(.6);opacity:0}20%{opacity:1}100%{transform:translate(calc(-50% + var(--dx,0px)),-46px) scale(1.15);opacity:0}}'
    + '#wfPet .wf-close{position:absolute;right:-2px;top:6px;width:20px;height:20px;border-radius:50%;border:1.5px solid #ffe0b8;background:#fff;color:#8a94b3;font-size:13px;line-height:16px;text-align:center;cursor:pointer;padding:0;opacity:0;transition:opacity .2s;font-family:inherit;box-shadow:0 2px 6px rgba(31,42,68,.12)}'
    + '#wfPet:hover .wf-close{opacity:1}'
    + '#wfPetPaw{position:fixed;right:14px;bottom:12px;z-index:45;width:42px;height:42px;border-radius:50%;border:1.5px solid #ffe0b8;background:#fff;font-size:20px;line-height:38px;text-align:center;cursor:pointer;box-shadow:0 4px 12px rgba(31,42,68,.16);display:none;padding:0}'
    + '#wfPetPaw.show{display:block}'
    + '@media (hover:none){#wfPet .wf-close{opacity:.92}}'
    + '@media (max-width:700px){'
    + '  #wfPet{width:106px;height:99px;right:8px;bottom:calc(64px + env(safe-area-inset-bottom, 0px));filter:drop-shadow(0 4px 6px rgba(31,42,68,.14))}'
    + '  #wfPet .wf-bubble{bottom:calc(100% - 10px);font-size:11px;padding:6px 9px}'
    + '  #wfPet .wf-zzz{right:2px;top:10px;font-size:11px}'
    + '  #wfPet .wf-close{right:-4px;top:4px;width:20px;height:20px;font-size:13px;line-height:16px;opacity:.92}'
    + '  #wfPetPaw{width:38px;height:38px;font-size:18px;line-height:34px;right:10px;bottom:calc(64px + env(safe-area-inset-bottom, 0px))}'
    + '}'
    + '@media (prefers-reduced-motion:reduce){#wfPet *{animation:none!important}}';

  var style = document.createElement('style');
  style.id = 'wf-pet-style';
  style.textContent = css;
  document.head.appendChild(style);

  var pet = document.createElement('div');
  pet.id = 'wfPet';
  pet.innerHTML = '<canvas width="220" height="205" aria-label="' + META.name + '桌宠" role="img"></canvas>'
    + '<div class="wf-bubble"></div><div class="wf-zzz">Z z</div>'
    + '<button type="button" class="wf-close" title="收起' + META.name + '" aria-label="收起' + META.name + '">–</button>';
  document.body.appendChild(pet);

  var paw = document.createElement('button');
  paw.id = 'wfPetPaw';
  paw.type = 'button';
  paw.title = '叫' + META.name + '出来';
  paw.setAttribute('aria-label', '叫' + META.name + '出来');
  paw.textContent = '🐾';
  document.body.appendChild(paw);

  var canvas = pet.querySelector('canvas');
  var ctx = canvas.getContext('2d');
  var bubbleEl = pet.querySelector('.wf-bubble');

  var W = 220, H = 205, CX = 110, CY = 192, S = 0.5;

  // 素材尺寸与锚点（来自原版 rig.json / anim.json，仅小黑使用）
  var A = {
    sit: { w: 247, h: 300, ax: 123.5, ay: 296 },
    lid: { w: 247, h: 300, ax: 123.5, ay: 296 },
    sleep: { w: 384, h: 208, ax: 212.5, ay: 203 },
    held: { w: 287, h: 309, ax: 133.5, ay: 304 },
    meow: { fw: 255, fh: 318, cols: 9, n: 9, ms: [100, 100, 100, 100, 100, 100, 100, 100, 100], ax: 127.5, ay: 312 },
    wind: { fw: 320, fh: 320, cols: 4, n: 4, ms: [150, 130, 180, 180], ax: 150, ay: 312 },
    smile: { fw: 428, fh: 305, cols: 9, n: 9, ms: [120, 120, 120, 120, 120, 120, 120, 120, 120], ax: 212.5, ay: 300 },
    bonk: { fw: 380, fh: 360, cols: 8, n: 15, ms: [36, 34, 40, 135, 40, 48, 52, 50, 42, 42, 65, 42, 42, 40, 36], ax: 190, ay: 344 },
    tail: { fw: 520, fh: 360, cols: 7, n: 24, ms: [38, 44, 44, 56, 44, 48, 86, 46, 105, 42, 130, 62, 52, 92, 46, 40, 78, 48, 44, 44, 34, 44, 34, 38], ax: 190, ay: 344, s: 0.36, dx: -9, dy: 0 },
    yawn: { fw: 240, fh: 260, cols: 10, n: 30, ms: [200, 200, 265, 130, 130, 130, 130, 130, 130, 130, 130, 130, 215, 130, 130, 130, 195, 240, 195, 130, 130, 195, 185, 130, 130, 130, 130, 130, 130, 315], ax: 122, ay: 236.5, s: 0.75, dx: 0, dy: -5 }
  };
  var IMG = {};
  var NAMES = ['sit', 'lid'];
  var LAZY = ['meow', 'bonk', 'sleep', 'smile', 'tail', 'wind', 'yawn'];
  var lazyStarted = false, lazyIdx = 0;

  // 原创矢量宠物的动作时长（毫秒）
  var VDUR = { meow: 900, wind: 900, smile: 1100, bonk: 650, tail: 1100, yawn: 2400 };

  function loadImg(name) {
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { res(null); };
      im.src = base + name + '.webp';
    });
  }

  function fit() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }
  fit();
  window.addEventListener('resize', fit);

  function drawAt(img, sx, sy, sw, sh, ax, ay, s, dx, dy) {
    if (!img) return;
    ctx.drawImage(img, sx, sy, sw, sh, CX - ax * s + dx, CY - ay * s + dy, sw * s, sh * s);
  }
  function drawStill(name) {
    var m = A[name];
    drawAt(IMG[name], 0, 0, m.w, m.h, m.ax, m.ay, m.s || S, m.dx || 0, m.dy || 0);
  }
  function drawSheet(name, start, now) {
    var m = A[name];
    if (!IMG[name]) { state = 'sit'; return true; }
    var t = now - start, acc = 0, idx = m.n - 1;
    for (var i = 0; i < m.n; i++) {
      acc += m.ms[i];
      if (t < acc) { idx = i; break; }
    }
    var col = idx % m.cols, row = Math.floor(idx / m.cols);
    drawAt(IMG[name], col * m.fw, row * m.fh, m.fw, m.fh, m.ax, m.ay, m.s || S, m.dx || 0, m.dy || 0);
    return t >= acc;
  }

  /* ================= 原创矢量宠物绘制（玄凤鹦鹉 / 小猫 / 小乌龟 / 小狐狸 / 柴犬 / 小鱼）================= */
  function ell(x, y, rx, ry, fill) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function poly(pts, fill) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function line(x1, y1, x2, y2, color, w) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = w || 2;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  function arc(x, y, r, a1, a2, color, w) {
    ctx.beginPath();
    ctx.arc(x, y, r, a1, a2);
    ctx.strokeStyle = color;
    ctx.lineWidth = w || 2;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // 表情辅助：返回 {closed, happy, mouth, squish, tilt}
  function expr(now, elapsed) {
    var e = { closed: false, happy: false, mouth: 0, squish: 0, tilt: 0, wag: 0 };
    if (state === 'sleep') { e.closed = true; return e; }
    if (state === 'smile') { e.happy = true; e.closed = true; e.wag = 1; return e; }
    if (state === 'bonk') { e.squish = Math.max(0, 1 - elapsed / 600); e.closed = true; return e; }
    if (state === 'meow') { e.mouth = Math.sin(Math.min(1, elapsed / 900) * Math.PI) * 1; return e; }
    if (state === 'yawn') { e.mouth = Math.sin(Math.min(1, elapsed / 2400) * Math.PI) * 1.6; e.closed = true; return e; }
    if (state === 'wind') { e.tilt = Math.sin(Math.min(1, elapsed / 900) * Math.PI * 2) * 0.14; return e; }
    if (state === 'tail') { e.tilt = Math.sin(elapsed / 70) * 0.05; return e; }
    if (state === 'held') return e;
    e.closed = (blinkUntil && now < blinkUntil);
    return e;
  }

  function drawCockatiel(now, e, t) {
    var bob = Math.sin(t * 2.4) * 1.5;
    var wag = Math.sin(t * 2.2) * 0.18 + (e.wag ? Math.sin(t * 12) * 0.5 : 0);
    ell(110, 193, 34, 6, 'rgba(31,42,68,.14)');
    ctx.save();
    ctx.translate(110, 188); ctx.rotate(e.tilt); ctx.translate(-110, -188 + bob);
    // 尾羽
    ctx.save(); ctx.translate(116, 168); ctx.rotate(wag); ctx.translate(-116, -168);
    ctx.beginPath(); ctx.moveTo(108, 160); ctx.quadraticCurveTo(142, 178, 158, 190); ctx.quadraticCurveTo(140, 190, 112, 180); ctx.closePath(); ctx.fillStyle = '#8e94a8'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(112, 166); ctx.quadraticCurveTo(146, 186, 164, 192); ctx.quadraticCurveTo(144, 192, 114, 182); ctx.closePath(); ctx.fillStyle = '#a9aec0'; ctx.fill();
    ctx.restore();
    // 身体
    ell(108, 152, 31, 36, '#dfe1e9');
    ell(102, 158, 17, 27, '#c9ccd9');
    // 脚
    line(99, 184, 99, 192, '#e5a468', 3); line(117, 184, 117, 192, '#e5a468', 3);
    line(95, 192, 103, 192, '#e5a468', 3); line(113, 192, 121, 192, '#e5a468', 3);
    // 头
    var hy = 104 + (e.squish ? e.squish * 6 : 0);
    ell(108, hy, 27, 26, '#ffe178');
    // 冠羽
    ctx.save(); ctx.translate(108, hy - 22); ctx.rotate(Math.sin(t * 1.6) * 0.06 + (e.tilt || 0));
    poly([[-4, 4], [-10, -26], [2, -8]], '#ffd24d');
    poly([[0, 4], [2, -30], [10, -8]], '#ffc93a');
    poly([[4, 4], [14, -24], [16, -4]], '#ffd24d');
    ctx.restore();
    // 腮红
    ell(90, hy + 9, 7, 5, '#ff9c5b'); ell(126, hy + 9, 7, 5, '#ff9c5b');
    // 眼睛
    if (e.closed) {
      arc(96, hy + 1, 5, Math.PI * 1.1, Math.PI * 1.9, '#3a3040', 2.2);
      arc(120, hy + 1, 5, Math.PI * 1.1, Math.PI * 1.9, '#3a3040', 2.2);
    } else {
      ell(96, hy + 1, 3.6, 4.2, '#2d2a33'); ell(120, hy + 1, 3.6, 4.2, '#2d2a33');
      ell(95, hy - 0.5, 1.2, 1.4, '#fff'); ell(119, hy - 0.5, 1.2, 1.4, '#fff');
    }
    // 喙
    var open = e.mouth > 0.1;
    if (open) {
      ell(108, hy + 13 + e.mouth * 2, 4.5, 3 + e.mouth * 3.2, '#e29a5e');
    } else {
      poly([[104, hy + 10], [112, hy + 10], [108, hy + 17]], '#e8a766');
    }
    ctx.restore();
  }

  function drawCat(now, e, t) {
    var bob = Math.sin(t * 2.2) * 1.4;
    var wag = Math.sin(t * 2.6) * 0.25 + (e.wag ? Math.sin(t * 10) * 0.6 : 0);
    ell(110, 193, 40, 6, 'rgba(31,42,68,.14)');
    ctx.save();
    ctx.translate(110, 190); ctx.rotate(e.tilt); ctx.translate(-110, -190 + bob);
    // 尾巴
    ctx.save(); ctx.translate(142, 176); ctx.rotate(wag); ctx.translate(-142, -176);
    ctx.beginPath(); ctx.moveTo(138, 172); ctx.quadraticCurveTo(168, 166, 164, 136); ctx.strokeStyle = '#f3efe6'; ctx.lineWidth = 11; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(138, 172); ctx.quadraticCurveTo(168, 166, 164, 136); ctx.strokeStyle = '#e5dfd2'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();
    // 身体
    ell(110, 158, 33, 34, '#fbf8f1');
    ell(110, 166, 20, 20, '#f0eadf');
    ell(97, 186, 11, 7, '#fbf8f1'); ell(123, 186, 11, 7, '#fbf8f1');
    line(93, 187, 93, 183, '#d8d1c4', 1.6); line(99, 187, 99, 183, '#d8d1c4', 1.6);
    line(121, 187, 121, 183, '#d8d1c4', 1.6); line(127, 187, 127, 183, '#d8d1c4', 1.6);
    // 头
    var hy = 112 + (e.squish ? e.squish * 7 : 0);
    poly([[78, hy - 18], [68, hy - 48], [98, hy - 30]], '#fbf8f1');
    poly([[142, hy - 18], [152, hy - 48], [122, hy - 30]], '#fbf8f1');
    poly([[80, hy - 22], [73, hy - 41], [92, hy - 29]], '#ffc2cf');
    poly([[140, hy - 22], [147, hy - 41], [128, hy - 29]], '#ffc2cf');
    ell(110, hy, 39, 32, '#fdfbf6');
    // 眼睛
    if (e.happy) {
      arc(94, hy + 1, 6, Math.PI * 1.1, Math.PI * 1.9, '#3b4a66', 2.4);
      arc(126, hy + 1, 6, Math.PI * 1.1, Math.PI * 1.9, '#3b4a66', 2.4);
    } else if (e.closed) {
      arc(94, hy + 1, 5, 0.15 * Math.PI, 0.85 * Math.PI, '#3b4a66', 2.4);
      arc(126, hy + 1, 5, 0.15 * Math.PI, 0.85 * Math.PI, '#3b4a66', 2.4);
    } else {
      ell(94, hy + 1, 9, 10.5, '#5aa9ff'); ell(126, hy + 1, 9, 10.5, '#5aa9ff');
      ell(95, hy + 1.5, 4, 7, '#1a2030'); ell(125, hy + 1.5, 4, 7, '#1a2030');
      ell(91.5, hy - 2, 2.3, 2.5, '#fff'); ell(121.5, hy - 2, 2.3, 2.5, '#fff');
    }
    // 腮红
    ell(83, hy + 13, 6, 4, 'rgba(255,150,170,.45)'); ell(137, hy + 13, 6, 4, 'rgba(255,150,170,.45)');
    // 鼻子嘴
    poly([[106, hy + 13], [114, hy + 13], [110, hy + 18]], '#ff9aa8');
    if (e.mouth > 0.1) ell(110, hy + 24, 5, 4 + e.mouth * 3, '#ff9aa8');
    else { arc(104, hy + 20, 4, 0.1, 0.9 * Math.PI, '#8a8fa3', 1.6); arc(116, hy + 20, 4, 0.1 * Math.PI, 0.9 * Math.PI, '#8a8fa3', 1.6); }
    // 胡须
    line(72, hy + 14, 54, hy + 10, '#b9bfd0', 1.5); line(72, hy + 19, 55, hy + 21, '#b9bfd0', 1.5);
    line(148, hy + 14, 166, hy + 10, '#b9bfd0', 1.5); line(148, hy + 19, 165, hy + 21, '#b9bfd0', 1.5);
    ctx.restore();
  }

  function drawTurtle(now, e, t) {
    // 侧视图：四肢着地、头朝右（所有部件互相重叠连接，不分离）
    var step = Math.sin(t * 2.2);
    var bob = step * 1.1;
    var headBob = Math.sin(t * 1.8) * 1.8;
    var belly = 170; // 腹甲底部/腿根
    ell(110, 192, 46, 6, 'rgba(31,42,68,.14)');
    ctx.save();
    ctx.translate(110, 190); ctx.rotate(e.tilt); ctx.translate(-110, -190 + bob);
    // 尾巴（从壳后伸出，根部被腹甲盖住）
    ctx.save(); ctx.translate(63, 162); ctx.rotate(Math.sin(t * 3) * 0.22); ctx.translate(-63, -162);
    poly([[66, 154], [46, 163], [66, 168]], '#8ccb70');
    ctx.restore();
    // 远侧腿（深色，先画；上端藏在腹甲下面）
    ell(90, 178, 8.5, 13, '#6fae5c');
    ell(132, 178 + Math.max(0, -step) * 1.2, 8.5, 13, '#6fae5c');
    // 近侧腿（浅色，着地）
    ell(73, 178 + Math.max(0, step) * 1.4, 9.5, 13, '#8ccb70');
    ell(149, 178 + Math.max(0, -step) * 1.4, 9.5, 13, '#8ccb70');
    // 腿上的小脚趾
    line(69, 189, 69, 190.5, '#5f9f4d', 1.5); line(76, 189, 76, 190.5, '#5f9f4d', 1.5);
    line(145, 189, 145, 190.5, '#5f9f4d', 1.5); line(152, 189, 152, 190.5, '#5f9f4d', 1.5);
    // 脖子（粗圆角，先画，让壳和头都压住它）
    ctx.beginPath();
    ctx.moveTo(132, 148);
    ctx.quadraticCurveTo(148, 138, 156, 118 + headBob * 0.5);
    ctx.strokeStyle = '#a9dc8c'; ctx.lineWidth = 23; ctx.lineCap = 'round'; ctx.stroke();
    // 腹甲（壳底，压住腿根和脖子根）
    ell(103, 160, 47, 14, '#cfe8ad');
    // 背壳（半圆顶，底边与腹甲重叠）
    ctx.beginPath();
    ctx.moveTo(59, 160);
    ctx.bezierCurveTo(59, 108, 147, 108, 147, 160);
    ctx.quadraticCurveTo(103, 168, 59, 160);
    ctx.closePath();
    ctx.fillStyle = '#7fbf6a'; ctx.fill();
    // 壳纹
    ell(103, 140, 15, 11, '#6cae58');
    ell(80, 146, 9, 7, '#6cae58'); ell(126, 146, 9, 7, '#6cae58');
    ell(103, 131, 7, 4.5, '#5f9f4d');
    ell(84, 158, 7, 3.5, '#5b9a4a'); ell(122, 158, 7, 3.5, '#5b9a4a');
    ell(103, 145, 7.5, 4.5, '#8ccb70');
    // 头（右边，压住脖子顶端）
    var hx = 164, hy = 106 + headBob + (e.squish ? e.squish * 5 : 0);
    ell(hx, hy, 21, 19, '#a9dc8c');
    // 眼睛
    if (e.happy) {
      arc(hx + 5, hy - 1, 4.5, Math.PI * 1.1, Math.PI * 1.9, '#2f4a2a', 2.2);
    } else if (e.closed) {
      arc(hx + 5, hy - 1, 4, 0.15 * Math.PI, 0.85 * Math.PI, '#2f4a2a', 2.2);
    } else {
      ell(hx + 5, hy - 1, 3.8, 4.6, '#243a22');
      ell(hx + 4, hy - 2.2, 1.3, 1.5, '#fff');
    }
    // 腮红
    ell(hx - 5, hy + 7, 4.5, 2.8, 'rgba(255,150,150,.5)');
    // 嘴（朝右）
    if (e.mouth > 0.1) ell(hx + 15, hy + 7, 2.6 + e.mouth * 2.2, 2 + e.mouth * 2.6, '#5a8a45');
    else arc(hx + 10, hy + 4, 4.5, 0.15 * Math.PI, 0.85 * Math.PI, '#4a7a3a', 1.8);
    ctx.restore();
  }

  function drawFox(now, e, t) {
    var bob = Math.sin(t * 2.2) * 1.4;
    var wag = Math.sin(t * 2.4) * 0.22 + (e.wag ? Math.sin(t * 11) * 0.6 : 0);
    ell(110, 193, 40, 6, 'rgba(31,42,68,.14)');
    ctx.save();
    ctx.translate(110, 190); ctx.rotate(e.tilt); ctx.translate(-110, -190 + bob);
    // 大尾巴
    ctx.save(); ctx.translate(140, 176); ctx.rotate(wag); ctx.translate(-140, -176);
    ctx.beginPath(); ctx.moveTo(132, 170); ctx.quadraticCurveTo(184, 172, 178, 118); ctx.quadraticCurveTo(170, 132, 158, 146); ctx.quadraticCurveTo(148, 156, 130, 158); ctx.closePath(); ctx.fillStyle = '#ff9448'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(178, 118); ctx.quadraticCurveTo(180, 134, 166, 150); ctx.quadraticCurveTo(164, 132, 170, 122); ctx.closePath(); ctx.fillStyle = '#fff2df'; ctx.fill();
    ctx.restore();
    // 身体
    ell(110, 158, 30, 34, '#ff9448');
    ell(110, 166, 17, 22, '#fff2df');
    ell(97, 187, 10, 6, '#5b3a2a'); ell(123, 187, 10, 6, '#5b3a2a');
    // 头
    var hy = 110 + (e.squish ? e.squish * 7 : 0);
    poly([[78, hy - 16], [64, hy - 46], [98, hy - 28]], '#ff9448');
    poly([[142, hy - 16], [156, hy - 46], [122, hy - 28]], '#ff9448');
    poly([[76, hy - 22], [68, hy - 40], [90, hy - 28]], '#5b3a2a');
    poly([[144, hy - 22], [152, hy - 40], [130, hy - 28]], '#5b3a2a');
    poly([[80, hy - 19], [73, hy - 34], [91, hy - 27]], '#ffd8b8');
    poly([[140, hy - 19], [147, hy - 34], [129, hy - 27]], '#ffd8b8');
    ell(110, hy, 38, 31, '#ff9448');
    // 白脸颊
    poly([[74, hy + 2], [104, hy + 6], [104, hy + 26], [80, hy + 20]], '#fff2df');
    poly([[146, hy + 2], [116, hy + 6], [116, hy + 26], [140, hy + 20]], '#fff2df');
    ell(110, hy + 14, 19, 14, '#fff2df');
    if (e.happy) {
      arc(93, hy + 1, 5.5, Math.PI * 1.1, Math.PI * 1.9, '#3d2a20', 2.4);
      arc(127, hy + 1, 5.5, Math.PI * 1.1, Math.PI * 1.9, '#3d2a20', 2.4);
    } else if (e.closed) {
      arc(93, hy + 1, 5, 0.15 * Math.PI, 0.85 * Math.PI, '#3d2a20', 2.4);
      arc(127, hy + 1, 5, 0.15 * Math.PI, 0.85 * Math.PI, '#3d2a20', 2.4);
    } else {
      ell(93, hy + 1, 4.4, 5.2, '#3d2a20'); ell(127, hy + 1, 4.4, 5.2, '#3d2a20');
      ell(91.6, hy - 1, 1.5, 1.7, '#fff'); ell(125.6, hy - 1, 1.5, 1.7, '#fff');
    }
    ell(110, hy + 12, 4.5, 3.2, '#3d2a20');
    if (e.mouth > 0.1) ell(110, hy + 22, 4.4, 3 + e.mouth * 3, '#e06a5a');
    else { arc(105, hy + 17, 4, 0.1, 0.9 * Math.PI, '#8a6a55', 1.7); arc(115, hy + 17, 4, 0.1 * Math.PI, 0.9 * Math.PI, '#8a6a55', 1.7); }
    ctx.restore();
  }

  function drawShiba(now, e, t) {
    var bob = Math.sin(t * 2.3) * 1.4;
    var wag = Math.sin(t * 3) * 0.12 + (e.wag ? Math.sin(t * 12) * 0.35 : 0);
    ell(110, 193, 40, 6, 'rgba(31,42,68,.14)');
    ctx.save();
    ctx.translate(110, 190); ctx.rotate(e.tilt); ctx.translate(-110, -190 + bob);
    // 卷尾
    ctx.save(); ctx.translate(136, 160); ctx.rotate(wag); ctx.translate(-136, -160);
    ctx.beginPath(); ctx.arc(150, 142, 18, Math.PI * 0.9, Math.PI * 2.35); ctx.strokeStyle = '#e3a05a'; ctx.lineWidth = 13; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(150, 142, 18, Math.PI * 0.95, Math.PI * 1.75); ctx.strokeStyle = '#fff3e2'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();
    // 身体
    ell(110, 158, 32, 34, '#e3a05a');
    ell(110, 166, 20, 23, '#fff3e2');
    ell(96, 187, 11, 6.5, '#e3a05a'); ell(124, 187, 11, 6.5, '#e3a05a');
    // 头
    var hy = 110 + (e.squish ? e.squish * 7 : 0);
    poly([[80, hy - 18], [72, hy - 46], [100, hy - 30]], '#e3a05a');
    poly([[140, hy - 18], [148, hy - 46], [120, hy - 30]], '#e3a05a');
    poly([[82, hy - 22], [77, hy - 39], [94, hy - 29]], '#fff3e2');
    poly([[138, hy - 22], [143, hy - 39], [126, hy - 29]], '#fff3e2');
    ell(110, hy, 38, 31, '#e3a05a');
    // 白脸颊 + 胸毛
    ell(82, hy + 13, 15, 14, '#fff3e2'); ell(138, hy + 13, 15, 14, '#fff3e2'); ell(110, hy + 16, 24, 15, '#fff3e2');
    // 豆豆眉
    ell(91, hy - 11, 5, 3, '#fff3e2'); ell(129, hy - 11, 5, 3, '#fff3e2');
    if (e.happy) {
      arc(93, hy + 1, 5.5, Math.PI * 1.1, Math.PI * 1.9, '#3b2a20', 2.4);
      arc(127, hy + 1, 5.5, Math.PI * 1.1, Math.PI * 1.9, '#3b2a20', 2.4);
    } else if (e.closed) {
      arc(93, hy + 1, 5, 0.15 * Math.PI, 0.85 * Math.PI, '#3b2a20', 2.4);
      arc(127, hy + 1, 5, 0.15 * Math.PI, 0.85 * Math.PI, '#3b2a20', 2.4);
    } else {
      ell(93, hy + 1, 4.4, 5.2, '#3b2a20'); ell(127, hy + 1, 4.4, 5.2, '#3b2a20');
      ell(91.6, hy - 1, 1.5, 1.7, '#fff'); ell(125.6, hy - 1, 1.5, 1.7, '#fff');
    }
    ell(110, hy + 11, 5, 3.6, '#2f2620');
    if (e.mouth > 0.1) { ell(110, hy + 21, 5, 3 + e.mouth * 3, '#e06a5a'); }
    else { arc(104, hy + 16, 4.5, 0.1, 0.9 * Math.PI, '#6a503c', 1.8); arc(116, hy + 16, 4.5, 0.1 * Math.PI, 0.9 * Math.PI, '#6a503c', 1.8); }
    ctx.restore();
  }

  function drawFish(now, e, t) {
    var bob = Math.sin(t * 2.6) * 3;
    var swim = Math.sin(t * 6) * 0.28 + (e.wag ? Math.sin(t * 16) * 0.55 : 0);
    ctx.save();
    ctx.translate(110, 118 + bob); ctx.rotate(e.tilt * 0.7); ctx.translate(-110, -118);
    // 气泡
    var bub = [[40, 70, 4], [58, 50, 3], [30, 42, 2.4]];
    for (var bi = 0; bi < bub.length; bi++) {
      var by = bub[bi][1] - ((t * 14 + bi * 20) % 46);
      ctx.beginPath(); ctx.arc(bub[bi][0], by, bub[bi][2], 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(120,190,255,.28)'; ctx.fill();
      ctx.strokeStyle = 'rgba(90,160,240,.45)'; ctx.lineWidth = 1; ctx.stroke();
    }
    // 尾巴（右侧，摆动）
    ctx.save(); ctx.translate(132, 118); ctx.rotate(swim); ctx.translate(-132, -118);
    ctx.beginPath(); ctx.moveTo(128, 118); ctx.quadraticCurveTo(152, 88, 174, 90); ctx.quadraticCurveTo(160, 118, 174, 146); ctx.quadraticCurveTo(152, 148, 128, 118); ctx.closePath(); ctx.fillStyle = '#ffb27a'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(130, 118); ctx.quadraticCurveTo(150, 100, 166, 100); ctx.quadraticCurveTo(154, 118, 166, 136); ctx.quadraticCurveTo(150, 136, 130, 118); ctx.closePath(); ctx.fillStyle = '#ff9448'; ctx.fill();
    ctx.restore();
    // 背鳍
    ctx.beginPath(); ctx.moveTo(92, 98); ctx.quadraticCurveTo(108, 70, 124, 96); ctx.quadraticCurveTo(108, 92, 92, 98); ctx.closePath(); ctx.fillStyle = '#ffb27a'; ctx.fill();
    // 身体
    ell(104, 118, 36, 25, '#ff9a4d');
    ell(102, 126, 26, 15, '#ffd0a0');
    // 胸鳍
    ctx.beginPath(); ctx.moveTo(96, 122); ctx.quadraticCurveTo(86, 138, 100, 140); ctx.quadraticCurveTo(104, 130, 96, 122); ctx.closePath(); ctx.fillStyle = '#ffb27a'; ctx.fill();
    // 鳞片
    arc(110, 112, 7, Math.PI * 0.1, Math.PI * 0.9, 'rgba(255,255,255,.45)', 1.6);
    arc(122, 118, 7, Math.PI * 0.1, Math.PI * 0.9, 'rgba(255,255,255,.38)', 1.6);
    // 眼睛
    if (e.happy) arc(82, 113, 5.5, Math.PI * 1.1, Math.PI * 1.9, '#4a2a18', 2.4);
    else if (e.closed) arc(82, 113, 5, 0.15 * Math.PI, 0.85 * Math.PI, '#4a2a18', 2.4);
    else {
      ell(82, 112, 9, 9.5, '#fff');
      ell(80.5, 113, 5, 5.6, '#2a2430');
      ell(78.8, 110.8, 1.9, 2.1, '#fff');
    }
    // 嘴
    if (e.mouth > 0.1) ell(68, 123, 3.6, 2.6 + e.mouth * 3, '#d8604a');
    else arc(69, 121, 4, 0.05 * Math.PI, 0.6 * Math.PI, '#b85a3a', 1.8);
    ell(76, 124, 4.5, 2.8, 'rgba(255,150,150,.4)');
    ctx.restore();
  }

  var DRAWERS = { cockatiel: drawCockatiel, cat: drawCat, turtle: drawTurtle, fox: drawFox, shiba: drawShiba, fish: drawFish };

  function drawVector(now) {
    var elapsed = now - animStart;
    var t = now / 1000;
    var e = expr(now, elapsed);
    ctx.clearRect(0, 0, W, H);
    var fn = DRAWERS[KIND];
    if (fn) fn(now, e, t);
    else ell(110, 190, 36, 6, 'rgba(31,42,68,.14)');
  }

  // ---------- 状态机 ----------
  var state = 'sit';
  var animStart = 0;
  var lastInteract = Date.now();
  var fidgetAt = Date.now() + 7000 + Math.random() * 6000;
  var nextBlink = Date.now() + 2500 + Math.random() * 3000;
  var blinkUntil = 0;
  var nextYawnAt = Date.now() + 22000 + Math.random() * 12000;

  var lines = [META.sound, '摸摸头好舒服', '呼噜呼噜…', META.name + '陪你逛论坛', '晚风仍在 🍊', '今天也要开心呀', '别熬夜哦'];
  var headLines = ['别敲头啦～', '哎哟！', '敲笨了怎么办', META.sound];
  var tailLines = ['尾巴不能戳！', '别戳尾巴啦～', '再戳要生气啦'];
  var lineIdx = 0, clickBurst = 0, bubbleTimer = 0, heartTimer = 0;
  var lastClickAt = 0, lastClickX = 0, lastClickY = 0;

  function say(text, ms) {
    bubbleEl.textContent = text;
    bubbleEl.classList.add('show');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(function () { bubbleEl.classList.remove('show'); }, ms || 1800);
  }
  function popHeart() {
    if (heartTimer) return;
    heartTimer = setTimeout(function () { heartTimer = 0; }, 650);
    var h = document.createElement('span');
    h.className = 'wf-heart';
    h.textContent = Math.random() < 0.5 ? '❤' : '✦';
    h.style.setProperty('--dx', (Math.random() * 30 - 15).toFixed(0) + 'px');
    h.style.color = Math.random() < 0.5 ? '#ff7b8a' : '#ffb347';
    pet.appendChild(h);
    setTimeout(function () { if (h.parentNode) h.parentNode.removeChild(h); }, 950);
  }
  function wake() {
    state = 'sit';
    pet.classList.remove('sleeping');
    lastInteract = Date.now();
    nextBlink = Date.now() + 2000 + Math.random() * 2000;
    fidgetAt = Date.now() + 7000 + Math.random() * 6000;
    nextYawnAt = Date.now() + 25000 + Math.random() * 15000;
  }
  function loadLazyNow() {
    if (META.img === false || KIND !== 'xiaohei') return;
    if (lazyStarted) return;
    lazyStarted = true;
    (function next() {
      if (lazyIdx >= LAZY.length) return;
      var n = LAZY[lazyIdx++];
      loadImg(n).then(function (im) {
        IMG[n] = im;
        setTimeout(next, 100);
      });
    })();
  }
  function startAction(name, bubbleText, bubbleMs) {
    if (bubbleText) say(bubbleText, bubbleMs || 1700);
    if (KIND === 'xiaohei' && !IMG[name] && name !== 'sit') {
      loadLazyNow();
      return; // 动作素材还没加载好：先出气泡，保持坐姿
    }
    state = name;
    animStart = Date.now();
    lastInteract = Date.now();
    pet.classList.remove('sleeping');
  }
  function startMeow(bubbleText, bubbleMs) {
    popHeart();
    startAction('meow', bubbleText, bubbleMs);
  }

  function interact(e) {
    var now = Date.now();
    var rect = canvas.getBoundingClientRect();
    var px = e && e.clientX !== undefined ? e.clientX : 0;
    var py = e && e.clientY !== undefined ? e.clientY : 0;
    var relY = rect.height ? (py - rect.top) / rect.height : 0.8;
    var relX = rect.width ? (px - rect.left) / rect.width : 0.5;

    var isDouble = (now - lastClickAt < 360) && Math.abs(px - lastClickX) < 34 && Math.abs(py - lastClickY) < 40;
    if (isDouble) {
      lastClickAt = 0;
      lastInteract = now;
      pet.classList.remove('sleeping');
      popHeart();
      startAction('smile', '好舒服～', 1800);
      return;
    }
    lastClickAt = now; lastClickX = px; lastClickY = py;

    if (state === 'sleep') {
      wake();
      popHeart();
      startAction('meow', '唔…醒啦', 1700);
      return;
    }
    if (state !== 'sit') return;

    if (relX > 0.62 && relY > 0.55) {
      nextYawnAt = now + 20000 + Math.random() * 15000;
      startAction('tail', tailLines[Math.floor(Math.random() * tailLines.length)], 1300);
      return;
    }
    if (relY < 0.46) {
      nextYawnAt = now + 20000 + Math.random() * 15000;
      startAction('bonk', headLines[Math.floor(Math.random() * headLines.length)], 1300);
      return;
    }

    clickBurst++;
    lastInteract = now;
    if (clickBurst >= 5) {
      clickBurst = 0;
      startMeow('呼噜呼噜呼噜…', 2400);
    } else {
      lineIdx = (lineIdx + 1 + Math.floor(Math.random() * (lines.length - 1))) % lines.length;
      startMeow(lines[lineIdx], 1700);
    }
  }

  function clampX(x) {
    var w = pet.offsetWidth || 156;
    return Math.max(4, Math.min(window.innerWidth - w - 4, x));
  }
  function clampY(y) {
    var h = pet.offsetHeight || 146;
    return Math.max(4, Math.min(window.innerHeight - h - 4, y));
  }
  function applyX(x) {
    pet.style.left = clampX(x) + 'px';
    pet.style.right = 'auto';
  }
  function applyXY(x, y) {
    pet.style.left = clampX(x) + 'px';
    pet.style.top = clampY(y) + 'px';
    pet.style.right = 'auto';
    pet.style.bottom = 'auto';
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (pet.classList.contains('wf-hidden')) return;
    var isImg = (KIND === 'xiaohei');
    if (isImg && !IMG.sit) return;
    if (!isImg) {
      // 矢量宠物：统一状态机
      drawVector(now);
      if (state === 'sleep' || state === 'held') return;
      if (VDUR[state]) {
        if (now - animStart >= VDUR[state]) {
          state = 'sit';
          fidgetAt = now + 8000 + Math.random() * 8000;
          nextBlink = now + 2500 + Math.random() * 2500;
        }
        return;
      }
      // sit：睡觉 / 打哈欠 / 东张西望 / 眨眼
      if (now - lastInteract > 45000) {
        state = 'sleep';
        pet.classList.add('sleeping');
        say('呼…呼…', 2000);
        return;
      }
      if (now >= nextYawnAt && now - lastInteract > 14000) {
        state = 'yawn'; animStart = now;
        nextYawnAt = now + 28000 + Math.random() * 20000;
        say('哈啊～', 1300);
        return;
      }
      if (now >= fidgetAt) {
        state = 'wind'; animStart = now;
        fidgetAt = now + 10000 + Math.random() * 9000;
        nextYawnAt = now + 18000 + Math.random() * 12000;
        return;
      }
      if (now >= nextBlink && !blinkUntil) {
        blinkUntil = now + 120;
        nextBlink = now + 2800 + Math.random() * 3600;
      }
      if (blinkUntil && now >= blinkUntil) blinkUntil = 0;
      return;
    }

    ctx.clearRect(0, 0, W, H);
    if (state === 'meow' || state === 'wind' || state === 'smile' || state === 'bonk' || state === 'tail' || state === 'yawn') {
      if (drawSheet(state, animStart, now)) {
        state = 'sit';
        fidgetAt = now + 8000 + Math.random() * 8000;
        nextBlink = now + 2500 + Math.random() * 2500;
      }
      return;
    }
    if (state === 'held') { drawStill('sit'); return; }
    if (state === 'sleep') { drawStill('sleep'); return; }
    if (now - lastInteract > 45000) {
      state = 'sleep';
      pet.classList.add('sleeping');
      say('呼…呼…', 2000);
      drawStill('sleep');
      return;
    }
    if (now >= nextYawnAt && now - lastInteract > 14000) {
      state = 'yawn'; animStart = now;
      nextYawnAt = now + 28000 + Math.random() * 20000;
      say('哈啊～', 1300);
      drawSheet('yawn', animStart, now);
      return;
    }
    if (now >= fidgetAt) {
      state = 'wind'; animStart = now;
      fidgetAt = now + 10000 + Math.random() * 9000;
      nextYawnAt = now + 18000 + Math.random() * 12000;
      drawSheet('wind', animStart, now);
      return;
    }
    drawStill('sit');
    if (now >= nextBlink && !blinkUntil) {
      blinkUntil = now + 120;
      nextBlink = now + 2800 + Math.random() * 3600;
    }
    if (blinkUntil) {
      if (now < blinkUntil) drawStill('lid');
      else blinkUntil = 0;
    }
  }

  // 恢复位置 / 收起状态
  try {
    var sx = localStorage.getItem(LS_X), sy = localStorage.getItem(LS_Y);
    if (sx !== null && sy !== null && !isNaN(parseInt(sx, 10)) && !isNaN(parseInt(sy, 10))) applyXY(parseInt(sx, 10), parseInt(sy, 10));
    else if (sx !== null && !isNaN(parseInt(sx, 10))) applyX(parseInt(sx, 10));
    if (localStorage.getItem(LS_HIDE) === '1') {
      pet.classList.add('wf-hidden');
      paw.classList.add('show');
    }
  } catch (e) {}

  window.addEventListener('resize', function () {
    if (pet.style.left) {
      if (pet.style.top) applyXY(parseInt(pet.style.left, 10), parseInt(pet.style.top, 10));
      else applyX(parseInt(pet.style.left, 10));
    }
  });

  // 拖动 / 点击
  var drag = null;
  canvas.addEventListener('pointerenter', loadLazyNow);
  canvas.addEventListener('pointerdown', function (e) {
    loadLazyNow();
    if (e.button !== undefined && e.button !== 0) return;
    var r = pet.getBoundingClientRect();
    drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, origLeft: r.left, origTop: r.top, moved: false };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.startX;
    var dy = e.clientY - drag.startY;
    if (!drag.moved && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      drag.moved = true;
      pet.classList.remove('sleeping');
      state = 'held';
      pet.classList.add('dragging');
      say('放我下来～', 1400);
    }
    if (drag.moved) applyXY(drag.origLeft + dx, drag.origTop + dy);
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var moved = drag.moved;
    drag = null;
    if (moved) {
      pet.classList.remove('dragging');
      state = 'sit';
      lastInteract = Date.now();
      fidgetAt = Date.now() + 8000 + Math.random() * 8000;
      try {
        localStorage.setItem(LS_X, String(parseInt(pet.style.left, 10)));
        localStorage.setItem(LS_Y, String(parseInt(pet.style.top, 10)));
      } catch (err) {}
      say('新位置不错～', 1400);
    } else {
      interact(e);
    }
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', function (e) {
    if (drag && e.pointerId === drag.id) {
      drag = null;
      pet.classList.remove('dragging');
      if (state === 'held') state = 'sit';
    }
  });

  // 收起 / 叫出来
  pet.querySelector('.wf-close').addEventListener('click', function (e) {
    e.stopPropagation();
    pet.classList.add('wf-hidden');
    paw.classList.add('show');
    try { localStorage.setItem(LS_HIDE, '1'); } catch (err) {}
  });
  paw.addEventListener('click', function () {
    pet.classList.remove('wf-hidden', 'sleeping', 'dragging');
    paw.classList.remove('show');
    state = 'sit';
    wake();
    try { localStorage.setItem(LS_HIDE, '0'); } catch (err) {}
    say(META.name + '回来啦～', 1700);
  });

  window.WF_PET = {
    kind: KIND,
    setKind: function (k) {
      if (!PET_META[k]) k = 'xiaohei';
      try { localStorage.setItem(LS_KIND, k); } catch (e) {}
      location.reload();
    }
  };

  if (KIND === 'xiaohei') {
    Promise.all(NAMES.map(loadImg)).then(function (arr) {
      NAMES.forEach(function (n, i) { IMG[n] = arr[i]; });
      if (!IMG.sit) return;
      requestAnimationFrame(frame);
      if (!pet.classList.contains('wf-hidden')) {
        setTimeout(function () { if (!pet.classList.contains('wf-hidden') && state === 'sit') say(META.sound + '我是' + META.name, 2200); }, 1400);
      }
      setTimeout(loadLazyNow, 1800);
    });
  } else {
    drawVector(Date.now());
    requestAnimationFrame(frame);
    if (!pet.classList.contains('wf-hidden')) {
      setTimeout(function () { if (!pet.classList.contains('wf-hidden') && state === 'sit') say('我是' + META.name + '，' + META.sound, 2200); }, 1200);
    }
  }
})();
