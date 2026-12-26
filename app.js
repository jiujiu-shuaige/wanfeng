// ===== 晚风仍在 · 贴吧版 前端配置 =====
window.CONFIG = {
  siteName: "晚风仍在",
  slogan: "校园树洞 · 发帖 · 回复 · 分享",

  // "same-origin" = 线上部署时前端和后端在同一个域名下（走 /api/...，不用改）
  // 如果你以后把后端单独放在别的地址（比如 https://api.example.com），就把这里改成那个地址
  // 本地双击 index.html 打开时（file://）会自动进入演示模式，不受这里影响
  apiBase: "same-origin",

  // 人机验证（Cloudflare Turnstile）：在 Cloudflare 控制台 → Turnstile 创建站点后，
  // 把「站点密钥 / Site Key」填到这里；Secret Key 填到 Cloudflare 项目的 TURNSTILE_SECRET 机密里。
  // 留空 = 不启用
  turnstileSiteKey: "0x4AAAAAAG4o5oqTU4wYhDsu",

  notice: "发帖即表示同意：不发布真实姓名、照片、联系方式，不辱骂、不造谣。违规内容会被删除，多次违规会被屏蔽。本站会记录登录 IP 与设备信息，仅用于账号安全与违规处理，不对外公开。",

  tags: ["闲聊", "悄悄话", "感谢", "祝福", "寻物", "点歌", "学习", "投票"]
};

// ===== 公共小工具 =====
(function () {
  // Service Worker：只缓存静态资源（app.js/style.css/pet.js/pet 图片），加速回访；file:// 演示模式不注册
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () {
      try { navigator.serviceWorker.register('sw.js').catch(function () {}); } catch (e) {}
    });
  }
  var TOKEN_KEY = 'wf_token';
  var DEVICE_KEY = 'wf_device_id';

  function makeDeviceId() {
    try {
      var v = localStorage.getItem(DEVICE_KEY);
      if (v) return v;
      var arr = new Uint8Array(12);
      (window.crypto || window.msCrypto).getRandomValues(arr);
      v = 'd_' + Array.prototype.map.call(arr, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      localStorage.setItem(DEVICE_KEY, v);
      return v;
    } catch (e) { return 'd_unknown'; }
  }

  function makeDeviceLabel() {
    var ua = navigator.userAgent || '';
    var os = /Windows/i.test(ua) ? 'Windows' : /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Mac OS X|Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : '未知系统';
    var br = /MicroMessenger/i.test(ua) ? '微信' : /Edg\//i.test(ua) ? 'Edge' : /OPR\//i.test(ua) ? 'Opera' : /Firefox\//i.test(ua) ? 'Firefox' : /Chrome\//i.test(ua) ? 'Chrome' : /Safari\//i.test(ua) ? 'Safari' : '浏览器';
    return os + ' · ' + br;
  }

  window.WF = {
    // 本地双击打开（file://）时自动启用演示模式；线上同源部署走真实后端
    isDemo: function () {
      return location.protocol === 'file:';
    },

    getDeviceId: function () { return makeDeviceId(); },
    getDeviceLabel: function () { return makeDeviceLabel(); },

    // ---------- 登录状态 ----------
    getToken: function () {
      try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
    },
    setToken: function (t) {
      try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) {}
      this.invalidateMe();
    },
    clearToken: function () { this.setToken(''); },
    invalidateMe: function () { try { sessionStorage.removeItem('wf_me'); } catch (e) {} },

    // 调用后端 API
    api: async function (path, options) {
      var opt = options || {};
      var token = this.getToken();
      var devId = this.getDeviceId();
      var devLabel = this.getDeviceLabel();
      if (this.isDemo() && window.WF_DEMO) {
        return window.WF_DEMO.handle(path, Object.assign({}, opt, { sessionToken: token, deviceId: devId, deviceLabel: devLabel }));
      }
      var b = ((window.CONFIG && window.CONFIG.apiBase) || '').trim();
      var base = (b && b !== 'same-origin' && /^https?:\/\//.test(b)) ? b.replace(/\/+$/, '') : '';
      var headers = { 'Content-Type': 'application/json', 'X-Device-Id': devId, 'X-Device-Label': encodeURIComponent(devLabel) };
      if (opt.adminToken) headers['X-Admin-Token'] = opt.adminToken;
      if (token) headers['X-Session-Token'] = token;
      var res;
      try {
        res = await fetch(base + path, {
          method: opt.method || 'GET',
          headers: headers,
          body: opt.body ? JSON.stringify(opt.body) : undefined
        });
      } catch (e) {
        throw new Error('连不上服务器：检查网络，或确认 config.js 里的 apiBase 填对了');
      }
      var data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok) {
        var err = new Error((data && data.error) || ('请求失败（' + res.status + '）'));
        err.status = res.status;
        throw err;
      }
      return data || {};
    },

    // 获取当前登录用户信息（30 秒本地缓存，减少请求）
    getMe: async function (force) {
      var token = this.getToken();
      if (!token) return null;
      try {
        if (!force) {
          var raw = sessionStorage.getItem('wf_me');
          if (raw) {
            var c = JSON.parse(raw);
            if (c && c.t === token && Date.now() - c.at < 30000) return c.d;
          }
        }
      } catch (e) {}
      try {
        var d = await this.api('/api/auth/me');
        try { sessionStorage.setItem('wf_me', JSON.stringify({ t: token, at: Date.now(), d: d })); } catch (e2) {}
        // 新设备同步：本地还没选过宠物/皮肤时，用账号里保存的宠物/皮肤
        try {
          if (d && d.user && d.user.pet && !localStorage.getItem('wf_pet_kind_v1')) localStorage.setItem('wf_pet_kind_v1', d.user.pet);
        } catch (e3) {}
        try {
          if (d && d.user && d.user.skin && !localStorage.getItem('wf_theme')) {
            localStorage.setItem('wf_theme', d.user.skin);
            document.documentElement.setAttribute('data-theme', d.user.skin);
          }
        } catch (e4) {}
        return d;
      } catch (e) {
        if (e.status === 401) { this.clearToken(); return null; }
        return null;
      }
    },

    logout: async function () {
      try { await this.api('/api/auth/logout', { method: 'POST' }); } catch (e) {}
      this.clearToken();
      location.href = 'index.html';
    },

    // 填充页面上的 [data-auth-box]（顶部导航里的登录状态）
    renderAuthBox: async function () {
      var boxes = document.querySelectorAll('[data-auth-box]');
      if (!boxes.length) return null;
      var me = await this.getMe();
      boxes.forEach(function (box) {
        if (me && me.user) {
          var tb = me.user.title ? '<span class="title-badge">' + window.WF.esc(me.user.title) + '</span>' : '';
          box.innerHTML = '<a class="auth-user" href="me.html">👤 ' + window.WF.esc(me.user.username) + '</a>' + tb +
            '<button class="auth-link" data-wf-logout>退出</button>';
        } else {
          var next = encodeURIComponent(location.pathname.split('/').pop() + location.search);
          box.innerHTML = '<a class="auth-link primary" href="login.html?next=' + next + '">登录 / 注册</a>';
        }
      });
      boxes.forEach(function (box) {
        var btn = box.querySelector('[data-wf-logout]');
        if (btn) btn.addEventListener('click', function () { window.WF.logout(); });
      });
      return me;
    },

    esc: function (s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    fmtTime: function (iso) {
      if (!iso) return '';
      var d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso).slice(0, 16).replace('T', ' ');
      var p = function (n) { return n < 10 ? '0' + n : '' + n; };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    },

    param: function (name) {
      return new URLSearchParams(location.search).get(name) || '';
    },

    // 防止 ?next= 被拿去跳到外站或 javascript: 等危险地址（白名单）
    safeNext: function (next) {
      if (!next) return 'index.html';
      if (/^(index\.html|me\.html|admin\.html|points\.html|inbox\.html)$/.test(next)) return next;
      if (/^inbox\.html\?chat=\d+$/.test(next)) return next;
      if (/^(thread|user)\.html\?id=\d+$/.test(next)) return next;
      return 'index.html';
    },

    applySite: function () {
      var c = window.CONFIG || {};
      document.querySelectorAll('[data-site-name]').forEach(function (el) { el.textContent = c.siteName || '晚风仍在'; });
      document.querySelectorAll('[data-site-slogan]').forEach(function (el) { el.textContent = c.slogan || ''; });
      document.querySelectorAll('[data-site-notice]').forEach(function (el) {
        if (c.notice) { el.textContent = c.notice; el.hidden = false; }
      });
      document.querySelectorAll('[data-site-tags]').forEach(function (el) {
        el.innerHTML = (c.tags || []).filter(function (t) { return t !== '投票'; }).map(function (t) { return '<option>' + window.WF.esc(t) + '</option>'; }).join('');
      });
      var y = document.getElementById('year');
      if (y) y.textContent = new Date().getFullYear();
      if (window.WF && window.WF.injectThemeToggle) window.WF.injectThemeToggle();
      if (window.WF && window.WF.injectNavExtras) window.WF.injectNavExtras();
      if (window.WF && window.WF.injectFooterLinks) window.WF.injectFooterLinks();
      if (window.WF && window.WF.injectMobileNav) window.WF.injectMobileNav();
      if (window.WF && window.WF.injectDashedFx) window.WF.injectDashedFx();
    },

    // Dashed 风格外观钩子：顶部滚动进度条 + CRT 扫描线开关（本地持久化）
    injectDashedFx: function () {
      // 1) 顶部滚动进度条
      if (!document.getElementById('scrollbar')) {
        var bar = document.createElement('div');
        bar.id = 'scrollbar';
        bar.setAttribute('aria-hidden', 'true');
        document.body.appendChild(bar);
      }
      function updateBar() {
        var bar = document.getElementById('scrollbar');
        if (!bar) return;
        var doc = document.documentElement;
        var max = (doc.scrollHeight || document.body.scrollHeight) - window.innerHeight;
        var pct = max > 0 ? (window.pageYOffset || doc.scrollTop || 0) / max * 100 : 0;
        bar.style.width = Math.max(0, Math.min(100, pct)) + '%';
      }
      if (!window.__wfBarBound) {
        window.__wfBarBound = true;
        window.addEventListener('scroll', updateBar, { passive: true });
        window.addEventListener('resize', updateBar);
        window.addEventListener('load', updateBar);
      }

      // 2) CRT 扫描线开关：默认开启；按系统减弱动效偏好时默认关闭
      function getCrtPref() {
        try {
          var v = localStorage.getItem('wf_crt');
          if (v === 'off' || v === 'on') return v;
        } catch (e) {}
        var reduced = false;
        try { reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e2) {}
        return reduced ? 'off' : 'on';
      }
      function applyCrt() {
        var on = getCrtPref() === 'on';
        document.body.classList.toggle('crt-off', !on);
        var btns = document.querySelectorAll('.crt-toggle');
        for (var i = 0; i < btns.length; i++) {
          btns[i].textContent = on ? 'CRT: ON' : 'CRT: OFF';
          btns[i].classList.toggle('off', !on);
          btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
          btns[i].title = on ? '关闭 CRT 扫描线效果' : '开启 CRT 扫描线效果';
        }
      }
      var nav = document.querySelector('.topbar .nav');
      if (nav && !document.getElementById('crtToggle')) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'crtToggle';
        btn.className = 'crt-toggle';
        btn.addEventListener('click', function () {
          var next = getCrtPref() === 'on' ? 'off' : 'on';
          try { localStorage.setItem('wf_crt', next); } catch (e) {}
          applyCrt();
        });
        nav.appendChild(btn);
      }
      applyCrt();
      updateBar();
    },

    // 每个页面底部统一加：隐私政策 / 用户协议 / 投诉举报 / 帮助中心
    injectFooterLinks: function () {
      var footers = document.querySelectorAll('footer');
      if (!footers.length) return;
      for (var i = 0; i < footers.length; i++) {
        if (footers[i].querySelector('.footer-links')) continue;
        var div = document.createElement('div');
        div.className = 'footer-links';
        div.innerHTML = '<a href="privacy.html">隐私政策与未成年人保护</a> · <a href="terms.html">用户协议与免责声明</a> · <a href="report.html">投诉与举报</a> · <a href="help.html">帮助中心</a>';
        footers[i].appendChild(div);
      }
    },

    // 顶栏加「消息」「帮助」入口，并刷新未读红点
    injectNavExtras: function () {
      var nav = document.querySelector('.topbar .nav');
      if (nav) {
        var authBox = nav.querySelector('.auth-box');
        var msg = document.getElementById('wfInboxLink') || nav.querySelector('a[href="inbox.html"]');
        if (!msg) {
          msg = document.createElement('a');
          msg.href = 'inbox.html';
          if (authBox) nav.insertBefore(msg, authBox); else nav.appendChild(msg);
        }
        msg.id = 'wfInboxLink';
        msg.innerHTML = '💬 消息<span class="nav-badge" id="wfInboxBadge" hidden></span>';
        var pts = document.getElementById('wfPointsLink') || nav.querySelector('a[href="points.html"]');
        if (!pts) {
          pts = document.createElement('a');
          pts.href = 'points.html';
          pts.id = 'wfPointsLink';
          pts.textContent = '🏅 积分';
          if (authBox) nav.insertBefore(pts, authBox); else nav.appendChild(pts);
        }
        var help = document.getElementById('wfHelpLink') || nav.querySelector('a[href="help.html"]');
        if (!help) {
          help = document.createElement('a');
          help.href = 'help.html';
          help.id = 'wfHelpLink';
          help.textContent = '帮助';
          if (authBox) nav.insertBefore(help, authBox); else nav.appendChild(help);
        }
      }
      window.WF.refreshInboxBadge();
    },

    refreshInboxBadge: function () {
      var token = window.WF.getToken();
      var badge = document.getElementById('wfInboxBadge');
      if (!badge) return;
      if (!token) { badge.hidden = true; return; }
      window.WF.api('/api/me/inbox/count').then(function (d) {
        var n = (d && d.total) || 0;
        if (n > 0) { badge.textContent = n > 99 ? '99+' : String(n); badge.hidden = false; }
        else { badge.hidden = true; }
        var mb = document.getElementById('wfMobBadge');
        if (mb) { if (n > 0) { mb.textContent = n > 99 ? '99+' : String(n); mb.hidden = false; } else mb.hidden = true; }
      }).catch(function () {});
    },

    // 顶栏夜间模式开关
    injectThemeToggle: function () {
      if (document.getElementById('wfThemeBtn')) return;
      var nav = document.querySelector('.topbar .nav');
      if (!nav) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.id = 'wfThemeBtn';
      b.className = 'theme-toggle';
      function sync() {
        var dark = document.documentElement.getAttribute('data-theme') === 'dark';
        b.textContent = dark ? '☀️' : '🌙';
        b.title = dark ? '切换到白天模式' : '切换到夜间模式';
        b.setAttribute('aria-label', b.title);
      }
      sync();
      b.addEventListener('click', function () {
        var cur = document.documentElement.getAttribute('data-theme') || 'light';
        var next;
        if (cur === 'dark') {
          // 从夜间切回之前用的皮肤（没有就用默认白天）
          var prev = 'light';
          try { prev = localStorage.getItem('wf_theme_prev') || 'light'; } catch (e) {}
          if (!prev || prev === 'dark') prev = 'light';
          next = prev;
        } else {
          // 进入夜间前记住当前皮肤，再点一次可以切回来
          try { if (cur && cur !== 'light') localStorage.setItem('wf_theme_prev', cur); } catch (e) {}
          next = 'dark';
        }
        if (next === 'light') document.documentElement.removeAttribute('data-theme');
        else document.documentElement.setAttribute('data-theme', next);
        try { localStorage.setItem('wf_theme', next); } catch (e) {}
        sync();
      });
      nav.appendChild(b);
    },

    // 手机端底部导航：一键回首页 / 上一步 / 个人中心
    injectMobileNav: function () {
      if (document.getElementById('wfMobileNav')) return;
      var nav = document.createElement('nav');
      nav.id = 'wfMobileNav';
      nav.className = 'mobile-nav';
      var here = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
      function navCls(page) { return here === page ? ' class="active"' : ''; }
      nav.innerHTML = '<button type="button" data-nav="home"' + navCls('index.html') + '>🏠 首页</button><button type="button" data-nav="inbox"' + navCls('inbox.html') + '>💬 消息<span class="nav-badge mob" id="wfMobBadge" hidden></span></button><button type="button" data-nav="points"' + navCls('points.html') + '>🏅 积分</button><button type="button" data-nav="back">← 上一步</button><button type="button" data-nav="me"' + navCls('me.html') + '>👤 我的</button>';
      document.body.appendChild(nav);
      nav.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-nav]');
        if (!b) return;
        var k = b.getAttribute('data-nav');
        if (k === 'home') location.href = 'index.html';
        else if (k === 'inbox') location.href = window.WF.getToken() ? 'inbox.html' : 'login.html?next=inbox.html';
        else if (k === 'points') location.href = window.WF.getToken() ? 'points.html' : 'login.html?next=points.html';
        else if (k === 'me') location.href = window.WF.getToken() ? 'me.html' : 'login.html?next=me.html';
        else { if (history.length > 1) history.back(); else location.href = 'index.html'; }
      });
    },

    getNickname: function () {
      try { return localStorage.getItem('wf_nickname') || ''; } catch (e) { return ''; }
    },

    setNickname: function (v) {
      try { localStorage.setItem('wf_nickname', v || ''); } catch (e) {}
    }
  };
})();
