/* 晚风入五中 · 网页小黑桌宠（精简网页版，真·小黑素材）
   保留：坐着眨眼 / 点一下喵喵叫 / 偶尔东张西望 / 拖着走（被拎起来）/ 久了睡觉 / 收起再叫出来
   素材已转为 WebP，全部在 pet/ 目录，总计约 200KB，按需只加载一次。 */
(function () {
  if (window.__wfPetLoaded) return;
  window.__wfPetLoaded = true;
  if (document.getElementById('wfPet')) return;

  var script = document.currentScript;
  var base = (script && script.src ? script.src : 'pet.js').replace(/[^\/]*$/, '') + 'pet/';

  var LS_X = 'wf_pet_x_v1', LS_HIDE = 'wf_pet_hidden_v1';

  var css = ''
    + '#wfPet{position:fixed;right:14px;bottom:10px;width:156px;height:146px;z-index:45;user-select:none;-webkit-user-select:none;touch-action:none;filter:drop-shadow(0 5px 8px rgba(31,42,68,.14));transition:opacity .25s}'
    + '#wfPet.wf-hidden{display:none}'
    + '#wfPet canvas{width:100%;height:100%;display:block;cursor:grab}'
    + '#wfPet canvas:active{cursor:grabbing}'
    + '#wfPet.dragging canvas{transform:rotate(-4deg)}'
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
    + '@media (max-width:700px){#wfPet,#wfPetPaw{display:none!important}}'
    + '@media (prefers-reduced-motion:reduce){#wfPet *{animation:none!important}}';

  var style = document.createElement('style');
  style.id = 'wf-pet-style';
  style.textContent = css;
  document.head.appendChild(style);

  var pet = document.createElement('div');
  pet.id = 'wfPet';
  pet.innerHTML = '<canvas width="220" height="205" aria-label="小黑桌宠" role="img"></canvas>'
    + '<div class="wf-bubble"></div><div class="wf-zzz">Z z</div>'
    + '<button type="button" class="wf-close" title="收起小黑" aria-label="收起小黑">–</button>';
  document.body.appendChild(pet);

  var paw = document.createElement('button');
  paw.id = 'wfPetPaw';
  paw.type = 'button';
  paw.title = '叫小黑出来';
  paw.setAttribute('aria-label', '叫小黑出来');
  paw.textContent = '🐾';
  document.body.appendChild(paw);

  var canvas = pet.querySelector('canvas');
  var ctx = canvas.getContext('2d');
  var bubbleEl = pet.querySelector('.wf-bubble');

  var W = 220, H = 205, CX = 110, CY = 192, S = 0.5;

  // 素材尺寸与锚点（来自原版 rig.json / anim.json）
  var A = {
    sit: { w: 247, h: 300, ax: 123.5, ay: 296 },
    lid: { w: 247, h: 300, ax: 123.5, ay: 296 },
    sleep: { w: 384, h: 208, ax: 212.5, ay: 203 },
    held: { w: 287, h: 309, ax: 133.5, ay: 304 },
    meow: { fw: 255, fh: 318, cols: 9, n: 9, ms: [100, 100, 100, 100, 100, 100, 100, 100, 100], ax: 127.5, ay: 312 },
    wind: { fw: 320, fh: 320, cols: 4, n: 4, ms: [150, 130, 180, 180], ax: 150, ay: 312 }
  };
  var IMG = {};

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

  function drawAt(img, meta, sx, sy, sw, sh, ax, ay) {
    if (!img) return;
    ctx.drawImage(img, sx, sy, sw, sh, CX - ax * S, CY - ay * S, sw * S, sh * S);
  }
  function drawStill(name) {
    var m = A[name];
    drawAt(IMG[name], m, 0, 0, m.w, m.h, m.ax, m.ay);
  }
  function drawSheet(name, start, now) {
    var m = A[name];
    var t = now - start, acc = 0, idx = m.n - 1;
    for (var i = 0; i < m.n; i++) {
      acc += m.ms[i];
      if (t < acc) { idx = i; break; }
    }
    var col = idx % m.cols, row = Math.floor(idx / m.cols);
    drawAt(IMG[name], m, col * m.fw, row * m.fh, m.fw, m.fh, m.ax, m.ay);
    return t >= acc;
  }

  // ---------- 状态机 ----------
  var state = 'sit';
  var animStart = 0;
  var lastInteract = Date.now();
  var fidgetAt = Date.now() + 7000 + Math.random() * 6000;
  var nextBlink = Date.now() + 2500 + Math.random() * 3000;
  var blinkUntil = 0;

  var lines = ['喵～', '摸摸头好舒服', '呼噜呼噜…', '小黑陪你逛论坛', '晚风入五中 🍊', '今天也要开心呀', '喵呜！', '别熬夜哦'];
  var lineIdx = 0, clickBurst = 0, bubbleTimer = 0, heartTimer = 0;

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
  }
  function startMeow(bubbleText) {
    state = 'meow';
    animStart = Date.now();
    lastInteract = Date.now();
    pet.classList.remove('sleeping');
    popHeart();
    if (bubbleText) say(bubbleText, 1700);
  }
  function interact() {
    lastInteract = Date.now();
    if (state === 'sleep') { wake(); startMeow('唔…醒啦'); return; }
    if (state !== 'sit') return;
    clickBurst++;
    if (clickBurst >= 5) {
      clickBurst = 0;
      startMeow('呼噜呼噜呼噜…');
      bubbleTimer && clearTimeout(bubbleTimer);
      setTimeout(function () { bubbleEl.classList.add('show'); }, 10);
      bubbleTimer = setTimeout(function () { bubbleEl.classList.remove('show'); }, 2300);
    } else {
      lineIdx = (lineIdx + 1 + Math.floor(Math.random() * (lines.length - 1))) % lines.length;
      startMeow(lines[lineIdx]);
    }
  }

  function clampX(x) {
    var w = pet.offsetWidth || 156;
    return Math.max(4, Math.min(window.innerWidth - w - 4, x));
  }
  function applyX(x) {
    pet.style.left = clampX(x) + 'px';
    pet.style.right = 'auto';
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (pet.classList.contains('wf-hidden') || !IMG.sit) return;
    ctx.clearRect(0, 0, W, H);

    if (state === 'meow') {
      if (drawSheet('meow', animStart, now)) {
        state = 'sit';
        fidgetAt = now + 8000 + Math.random() * 8000;
        nextBlink = now + 2500 + Math.random() * 2500;
      }
      return;
    }
    if (state === 'wind') {
      if (drawSheet('wind', animStart, now)) {
        state = 'sit';
        nextBlink = now + 2200 + Math.random() * 2500;
      }
      return;
    }
    if (state === 'held') {
      drawStill('held');
      return;
    }
    if (state === 'sleep') {
      drawStill('sleep');
      return;
    }
    // sit
    if (now - lastInteract > 45000) {
      state = 'sleep';
      pet.classList.add('sleeping');
      say('呼…呼…', 2000);
      drawStill('sleep');
      return;
    }
    if (now >= fidgetAt) {
      state = 'wind';
      animStart = now;
      fidgetAt = now + 10000 + Math.random() * 9000;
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
    var sx = localStorage.getItem(LS_X);
    if (sx !== null && !isNaN(parseInt(sx, 10))) applyX(parseInt(sx, 10));
    if (localStorage.getItem(LS_HIDE) === '1') {
      pet.classList.add('wf-hidden');
      paw.classList.add('show');
    }
  } catch (e) {}

  window.addEventListener('resize', function () {
    if (pet.style.left) applyX(parseInt(pet.style.left, 10));
  });

  // 拖动 / 点击
  var drag = null;
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    drag = { id: e.pointerId, startX: e.clientX, origLeft: pet.getBoundingClientRect().left, moved: false };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 5) {
      drag.moved = true;
      if (state === 'meow' || state === 'wind' || state === 'sleep') state = 'sit';
      pet.classList.remove('sleeping');
      state = 'held';
      pet.classList.add('dragging');
    }
    if (drag.moved) applyX(drag.origLeft + dx);
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var moved = drag.moved;
    drag = null;
    if (moved) {
      pet.classList.remove('dragging');
      state = 'sit';
      lastInteract = Date.now();
      try { localStorage.setItem(LS_X, String(parseInt(pet.style.left, 10))); } catch (err) {}
    } else {
      interact();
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
    say('小黑回来啦～', 1700);
  });

  // 加载素材后启动
  Promise.all([loadImg('sit'), loadImg('lid'), loadImg('sleep'), loadImg('held'), loadImg('meow'), loadImg('wind')]).then(function (arr) {
    IMG.sit = arr[0]; IMG.lid = arr[1]; IMG.sleep = arr[2]; IMG.held = arr[3]; IMG.meow = arr[4]; IMG.wind = arr[5];
    if (!IMG.sit) return;
    requestAnimationFrame(frame);
    if (!pet.classList.contains('wf-hidden')) {
      setTimeout(function () { if (!pet.classList.contains('wf-hidden') && state === 'sit') say('喵～我是小黑', 2200); }, 1400);
    }
  });
})();
