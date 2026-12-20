// ===== 公共小工具 =====
(function () {
  var TOKEN_KEY = 'wf_token';

  window.WF = {
    // 本地双击打开（file://）时自动启用演示模式；线上同源部署走真实后端
    isDemo: function () {
      return location.protocol === 'file:';
    },

    // ---------- 登录状态 ----------
    getToken: function () {
      try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
    },
    setToken: function (t) {
      try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) {}
    },
    clearToken: function () { this.setToken(''); },

    // 调用后端 API
    api: async function (path, options) {
      var opt = options || {};
      var token = this.getToken();
      if (this.isDemo() && window.WF_DEMO) {
        return window.WF_DEMO.handle(path, Object.assign({}, opt, { sessionToken: token }));
      }
      var b = ((window.CONFIG && window.CONFIG.apiBase) || '').trim();
      var base = (b && b !== 'same-origin' && /^https?:\/\//.test(b)) ? b.replace(/\/+$/, '') : '';
      var headers = { 'Content-Type': 'application/json' };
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

    // 获取当前登录用户信息（没登录返回 null）
    getMe: async function () {
      if (!this.getToken()) return null;
      try {
        return await this.api('/api/auth/me');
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
          box.innerHTML = '<a class="auth-user" href="me.html">👤 ' + window.WF.esc(me.user.username) + '</a>' +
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

    // 防止 ?next= 被拿去跳到外站
    safeNext: function (next) {
      if (!next || /^(https?:)?\/\//i.test(next) || next.charAt(0) === '/') return 'index.html';
      return next;
    },

    applySite: function () {
      var c = window.CONFIG || {};
      document.querySelectorAll('[data-site-name]').forEach(function (el) { el.textContent = c.siteName || '晚风信箱'; });
      document.querySelectorAll('[data-site-slogan]').forEach(function (el) { el.textContent = c.slogan || ''; });
      document.querySelectorAll('[data-site-notice]').forEach(function (el) {
        if (c.notice) { el.textContent = c.notice; el.hidden = false; }
      });
      document.querySelectorAll('[data-site-tags]').forEach(function (el) {
        el.innerHTML = (c.tags || []).map(function (t) { return '<option>' + window.WF.esc(t) + '</option>'; }).join('');
      });
      var y = document.getElementById('year');
      if (y) y.textContent = new Date().getFullYear();
    },

    getNickname: function () {
      try { return localStorage.getItem('wf_nickname') || ''; } catch (e) { return ''; }
    },

    setNickname: function (v) {
      try { localStorage.setItem('wf_nickname', v || ''); } catch (e) {}
    }
  };
})();
