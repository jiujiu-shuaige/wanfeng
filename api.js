// ===== 公共小工具 =====
(function () {
  window.WF = {
    // 本地双击打开（file://）时自动启用演示模式；线上同源部署走真实后端
    isDemo: function () {
      return location.protocol === 'file:';
    },

    // 调用后端 API
    api: async function (path, options) {
      var opt = options || {};
      if (this.isDemo() && window.WF_DEMO) {
        return window.WF_DEMO.handle(path, opt);
      }
      var b = ((window.CONFIG && window.CONFIG.apiBase) || '').trim();
      var base = (b && b !== 'same-origin' && /^https?:\/\//.test(b)) ? b.replace(/\/+$/, '') : '';
      var headers = { 'Content-Type': 'application/json' };
      if (opt.adminToken) headers['X-Admin-Token'] = opt.adminToken;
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
        throw new Error((data && data.error) || ('请求失败（' + res.status + '）'));
      }
      return data || {};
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
