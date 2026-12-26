// ===== 本地演示模式（没配 apiBase 时自动启用）=====
// 数据存在浏览器 localStorage 里，只在这台电脑这个浏览器里有效，不会上传到任何地方。
// 演示用管理员口令：wanfeng-admin
(function () {
  var KEY = 'wf_demo_db_v3';
  var POINTS_CFG = { signBase: 25, signStreakStep: 10, signStreakMax: 50, newUserPoints: 100, signDailyCap: 0, titleCost: 188, titleMin: 1, titleMax: 15, titleCooldownDays: 3, titleRefundOnReject: true, adminPoints: 99999, intro: '公益积分商城，每天看看就得皮肤' };
  function demoPointsCfg(db) {
    var def = Object.assign({}, POINTS_CFG);
    var o = (db && db.settings && db.settings.points_cfg) || null;
    if (!o) return def;
    function n(v, min, max, dv) { var x = Number(v); if (!isFinite(x)) return dv; return Math.min(max, Math.max(min, Math.round(x))); }
    return {
      signBase: n(o.signBase, 0, 100000, def.signBase),
      signStreakStep: n(o.signStreakStep, 0, 100000, def.signStreakStep),
      signStreakMax: n(o.signStreakMax, 0, 100000, def.signStreakMax),
      newUserPoints: n(o.newUserPoints, 0, 1000000, def.newUserPoints),
      signDailyCap: n(o.signDailyCap, 0, 1000000, def.signDailyCap),
      titleCost: n(o.titleCost, 0, 1000000, def.titleCost),
      titleMin: n(o.titleMin, 1, 20, def.titleMin),
      titleMax: n(o.titleMax, 1, 30, def.titleMax),
      titleCooldownDays: n(o.titleCooldownDays, 0, 3650, def.titleCooldownDays),
      titleRefundOnReject: o.titleRefundOnReject === undefined ? def.titleRefundOnReject : !!o.titleRefundOnReject,
      adminPoints: n(o.adminPoints, 0, 10000000, def.adminPoints),
      intro: String(o.intro == null ? def.intro : o.intro).slice(0, 100)
    };
  }
  function cnDateStr(offset) { var d = new Date(Date.now() + 8 * 3600000 + (offset || 0) * 86400000); return d.toISOString().slice(0, 10); }
  var ADMIN = 'wanfeng-admin';
  var IPH = 'demo0ip0';           // 演示里所有人算同一个身份
  var NICK = '晚风#207';
  var TAGS = ['闲聊', '悄悄话', '感谢', '祝福', '寻物', '点歌', '学习'];
  var BANNED = ['代写作业', '刷单', '博彩', '赌博', '约炮', '裸聊'];

  function nowIso() { return new Date().toISOString(); }
  function isoAgo(ms) { return new Date(Date.now() - ms).toISOString(); }

  function seed() {
    return {
      threads: [
        { id: 1, title: '晚自习后的走廊，有人和我一样喜欢那几分钟吗', content: '灯一盏一盏灭掉，走廊一下子安静下来。白天乱糟糟的，只有那几分钟觉得一天终于慢了下来。\n\n你们有没有这种感觉？', tag: '悄悄话', nickname: '晚风#207', ip_hash: 'demo0ip0', status: 'visible', pinned: 0, featured: 1, views: 128, created_at: isoAgo(5 * 3600000) },
        { id: 2, title: '感谢上周下雨天借我伞的同学', content: '上周三晚自习后下大雨，有个同学把伞塞给我就跑了，连名字都没留。如果你看到这条，真的谢谢你！', tag: '感谢', nickname: '晚风#512', ip_hash: 'demo0ip0', status: 'visible', pinned: 0, featured: 0, views: 76, created_at: isoAgo(26 * 3600000) },
        { id: 3, title: '期末复习互助帖：一起整理易错点', content: '数学的三角函数老是记混，有没有同学有整理好的易错点？大家可以在下面互相补充，一起过期末。', tag: '学习', nickname: '晚风#104', ip_hash: 'demo0ip0', status: 'visible', pinned: 1, featured: 0, views: 205, created_at: isoAgo(50 * 3600000) }
      ],
      replies: [
        { id: 1, thread_id: 1, content: '有！我也是，那几分钟感觉整个人都松下来了。', nickname: '晚风#512', ip_hash: 'demo0ip0', reply_to: null, status: 'visible', created_at: isoAgo(4 * 3600000) },
        { id: 2, thread_id: 1, content: '同感，而且走廊的灯是声控的，走两步亮一下，特别治愈。', nickname: '晚风#104', ip_hash: 'demo0ip0', reply_to: null, status: 'visible', created_at: isoAgo(3 * 3600000) },
        { id: 3, thread_id: 1, content: '对！就是那个声控灯，啪一下亮起来的瞬间。', nickname: '晚风#207', ip_hash: 'demo0ip0', reply_to: 2, status: 'visible', created_at: isoAgo(2 * 3600000) },
        { id: 4, thread_id: 2, content: '举手之劳，不用谢～', nickname: '晚风#330', ip_hash: 'demo0ip0', reply_to: null, status: 'visible', created_at: isoAgo(20 * 3600000) },
        { id: 5, thread_id: 3, content: '我有整理的三角函数公式表，不过要等周末才能拍。', nickname: '晚风#207', ip_hash: 'demo0ip0', reply_to: null, status: 'visible', created_at: isoAgo(40 * 3600000) }
      ],
      reports: [],
      bans: [],
      likes: [
        { thread_id: 1, ip_hash: 'other1', created_at: isoAgo(3600000) },
        { thread_id: 1, ip_hash: 'other2', created_at: isoAgo(3600000) },
        { thread_id: 2, ip_hash: 'other1', created_at: isoAgo(3600000) },
        { thread_id: 3, ip_hash: 'other1', created_at: isoAgo(3600000) }
      ],
      users: [],
      sessions: {},
      devices: [],
      adminDevices: [],
      allowedDevices: [],
      polls: [],
      pollOptions: [],
      pollVotes: [],
      captchas: {},
      favorites: [],
      blocks: [],
      messages: [],
      chatConsents: [],
      notifications: [],
      follows: [],
      complaints: [],
      securityLogs: [],
      signins: [],
      pointLogs: [],
      titleRequests: [],
      shopItems: [
        { id: 1, kind: 'skin', code: 'skin_sakura', name: '樱花粉', description: '粉粉嫩嫩的樱花配色皮肤', price: 333, enabled: 1, sort: 10 },
        { id: 2, kind: 'skin', code: 'skin_mint', name: '薄荷绿', description: '清清爽爽的薄荷绿皮肤', price: 333, enabled: 1, sort: 11 },
        { id: 3, kind: 'skin', code: 'skin_sea', name: '海盐蓝', description: '通透干净的海盐蓝皮肤', price: 333, enabled: 1, sort: 12 },
        { id: 4, kind: 'pet', code: 'pet_cockatiel', name: '玄凤鹦鹉', description: '黄脸小冠，会啾啾叫', price: 100, enabled: 1, sort: 20 },
        { id: 5, kind: 'pet', code: 'pet_cat', name: '小猫', description: '蓝眼睛小白猫，软乎乎', price: 100, enabled: 1, sort: 21 },
        { id: 6, kind: 'pet', code: 'pet_turtle', name: '小乌龟', description: '四肢着地慢悠悠的小绿龟', price: 100, enabled: 1, sort: 22 },
        { id: 7, kind: 'pet', code: 'pet_fox', name: '小狐狸', description: '大尾巴带白尖的小橘狐', price: 100, enabled: 1, sort: 23 },
        { id: 8, kind: 'pet', code: 'pet_shiba', name: '柴犬', description: '卷尾巴豆豆眉的小柴', price: 100, enabled: 1, sort: 24 },
        { id: 9, kind: 'pet', code: 'pet_fish', name: '小鱼', description: '会吐泡泡的小金鱼', price: 100, enabled: 1, sort: 25 },
        { id: 10, kind: 'skin', code: 'skin_sunset', name: '落日橙', description: '暖洋洋的落日晚霞', price: 333, enabled: 1, sort: 13 },
        { id: 11, kind: 'skin', code: 'skin_grape', name: '葡萄紫', description: '梦幻紫葡萄配色', price: 333, enabled: 1, sort: 14 },
        { id: 12, kind: 'skin', code: 'skin_latte', name: '奶茶棕', description: '温柔奶茶色', price: 333, enabled: 1, sort: 15 },
        { id: 13, kind: 'skin', code: 'skin_forest', name: '森林绿', description: '清爽森林气息', price: 333, enabled: 1, sort: 16 },
        { id: 14, kind: 'skin', code: 'skin_mono', name: '极简灰', description: '高级性冷淡灰', price: 333, enabled: 1, sort: 17 },
        { id: 15, kind: 'skin', code: 'skin_gold', name: '香槟金', description: '低调香槟金', price: 333, enabled: 1, sort: 18 }
      ],
      userItems: [],
      giftPacks: [],
      emailCodes: [],
      tags: ['闲聊', '悄悄话', '感谢', '祝福', '寻物', '点歌', '学习', '投票'],
      settings: { review_mode: 'on' },
      seq: { thread: 4, reply: 6, report: 1, ban: 1, user: 1, poll: 1, pollOpt: 1, message: 1, notification: 1, consent: 1, pointLog: 1, titleReq: 1, gift: 1, emailCode: 1 }
    };
  }

  function recordDemoDevice(db, opt, uid, success) {
    if (!opt) return;
    var did = opt.deviceId || 'demo-device';
    var label = opt.deviceLabel || '演示设备';
    if (!db.devices) db.devices = [];
    var rec = db.devices.find(function (d) { return d.user_id === uid && d.device_id === did; });
    var now = nowIso();
    if (rec) {
      rec.label = label; rec.last_seen = now;
      if (success) rec.login_count = (rec.login_count || 0) + 1;
    } else {
      db.devices.push({ user_id: uid, device_id: did, label: label, user_agent: '', first_seen: now, last_seen: now, login_count: success ? 1 : 0 });
    }
  }

  function currentUser(db, opt) {
    var t = (opt && opt.sessionToken) || '';
    var uid = t && db.sessions ? db.sessions[t] : null;
    if (!uid) return null;
    return (db.users || []).find(function (u) { return u.id === uid; }) || null;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var db = JSON.parse(raw);
        if (db && db.threads && db.replies && db.seq) {
          ['favorites', 'blocks', 'messages', 'chatConsents', 'notifications', 'follows', 'complaints', 'securityLogs', 'signins', 'pointLogs', 'titleRequests', 'shopItems', 'userItems', 'giftPacks', 'emailCodes'].forEach(function (k) { if (!db[k]) db[k] = []; });
          if (db.seq.emailCode === undefined) db.seq.emailCode = 1;
          if (db.seq.message === undefined) db.seq.message = 1;
          if (db.seq.notification === undefined) db.seq.notification = 1;
          if (db.seq.consent === undefined) db.seq.consent = 1;
          if (db.seq.pointLog === undefined) db.seq.pointLog = 1;
          if (db.seq.titleReq === undefined) db.seq.titleReq = 1;
          return db;
        }
      }
    } catch (e) {}
    var d = seed();
    save(d);
    return d;
  }

  function save(db) {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
  }

  function fail(msg, status) {
    var err = new Error(msg);
    err.status = status || 400;
    throw err;
  }

  function clean(s) {
    return String(s == null ? '' : s).replace(/\r\n/g, '\n').trim();
  }

  function activeBan(db) {
    var now = nowIso();
    var list = db.bans.filter(function (b) { return b.ip_hash === IPH && (!b.until || b.until > now); });
    return list.length ? list[list.length - 1] : null;
  }

  function banMessage(ban) {
    var msg = '你已被禁言';
    if (ban.until) {
      var d = new Date(ban.until);
      var p = function (n) { return n < 10 ? '0' + n : '' + n; };
      msg += '，解禁时间：' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    } else {
      msg += '（永久）';
    }
    if (ban.reason) msg += '。原因：' + ban.reason;
    return msg;
  }

  function replyCount(db, tid) {
    return db.replies.filter(function (r) { return r.thread_id === tid && r.status === 'visible'; }).length;
  }

  function likeCount(db, tid) {
    return db.likes.filter(function (l) { return l.thread_id === tid; }).length;
  }

  function blockedIdsOf(db, uid) {
    return (db.blocks || []).filter(function (b) { return b.blocker_id === uid; }).map(function (b) { return b.blocked_id; });
  }

  function isMutualDemo(db, a, b) {
    var ab = (db.follows || []).some(function (f) { return f.follower_id === a && f.following_id === b; });
    var ba = (db.follows || []).some(function (f) { return f.follower_id === b && f.following_id === a; });
    return ab && ba;
  }

  function demoLog(db, opt, action, detail) {
    if (!db.securityLogs) db.securityLogs = [];
    var u = currentUser(db, opt);
    db.securityLogs.push({ id: db.securityLogs.length + 1, admin_id: u ? u.id : null, admin_name: u ? u.username : 'ADMIN_TOKEN', action: action, detail: String(detail || '').slice(0, 300), ip: 'demo', created_at: nowIso() });
  }

  function addDemoNotif(db, userId, type, opts) {
    if (!db.notifications) db.notifications = [];
    var o = opts || {};
    db.notifications.push({
      id: db.seq.notification++, user_id: userId, type: type, from_user_id: o.from_user_id || null,
      thread_id: o.thread_id || null, reply_id: o.reply_id || null, gift_id: o.gift_id || null, text: String(o.text || '').slice(0, 200),
      read_at: null, created_at: nowIso()
    });
  }

  function titleOf(db, userId) {
    if (!userId) return { title: '', role: 'user' };
    var u = (db.users || []).find(function (x) { return x.id === userId; });
    return u ? { title: u.title || '', role: u.role || 'user' } : { title: '', role: 'user' };
  }

  function containsLink(text) {
    return /(https?:\/\/|www\.)/i.test(text);
  }

  function parseDemoImages(arr) {
    if (arr == null) return { list: [] };
    if (!Array.isArray(arr)) return { error: '图片格式不对' };
    if (arr.length > 9) return { error: '一个帖子最多只能加 9 张图片' };
    var re = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i]; var full = '', thumb = '';
      if (it && typeof it === 'object') { full = String(it.full || ''); thumb = String(it.thumb || ''); } else full = String(it || '');
      if (!re.test(full)) return { error: '有图片格式不支持（只支持 jpg / png / webp）' };
      if (full.length > 720000) return { error: '有图片太大了（单张处理后不能超过约 500KB）' };
      if (thumb && (!re.test(thumb) || thumb.length > 120000)) thumb = '';
      out.push({ full: full, thumb: thumb });
    }
    return { list: out };
  }

  function demoImgUrl(src) {
    if (src && typeof src === 'object') return src.full;
    return src;
  }
  function demoImgThumb(src) {
    if (src && typeof src === 'object') return src.thumb || src.full;
    return src;
  }

  // 管理员口令验证：同一身份连续错 5 次，暂停 10 分钟
  function checkAdmin(db, opt) {
    var du = currentUser(db, opt);
    if (du && du.role === 'admin') return;
    var now = nowIso();
    if (!db.security) db.security = { fails: 0, until: null };
    var sec = db.security;
    if (sec.until && sec.until > now) {
      var mins = Math.max(1, Math.ceil((new Date(sec.until).getTime() - Date.now()) / 60000));
      fail('口令错误次数过多，已暂停登录，请 ' + mins + ' 分钟后再试', 429);
    }
    if (opt && opt.adminToken === ADMIN) {
      sec.fails = 0;
      sec.until = null;
      save(db);
      return;
    }
    if (sec.until && sec.until <= now) { sec.fails = 0; sec.until = null; }
    sec.fails = (sec.fails || 0) + 1;
    if (sec.fails >= 5) {
      sec.until = new Date(Date.now() + 10 * 60000).toISOString();
      sec.fails = 0;
      save(db);
      fail('口令连续错误 5 次，已暂停登录 10 分钟', 429);
    }
    save(db);
    fail('管理员口令不对（还可以试 ' + (5 - sec.fails) + ' 次）', 401);
  }

  async function handle(path, opt) {
    opt = opt || {};
    var method = (opt.method || 'GET').toUpperCase();
    var body = opt.body || {};
    var url = new URL('http://demo' + path);
    var p = url.pathname.replace(/\/+$/, '');
    var db = load();
    var m;

    // ---------- 公开 ----------
    if (method === 'GET' && p === '/api/health') return { ok: true, name: '晚风仍在 API（演示模式）', version: 2 };

    // ---------- 公开个人主页 ----------
    var upm = p.match(/^\/api\/users\/(\d+)$/);
    if (method === 'GET' && upm) {
      var puid = parseInt(upm[1], 10);
      var pu = (db.users || []).find(function (x) { return x.id === puid; });
      if (!pu) fail('用户不存在', 404);
      var pths = (db.threads || []).filter(function (t) { return t.user_id === puid && t.status === 'visible'; }).sort(function (a, b) { return ((b.pinned || 0) - (a.pinned || 0)) || (b.id - a.id); }).map(function (t) {
        return { id: t.id, title: t.title, excerpt: t.content.slice(0, 100), tag: t.tag, pinned: t.pinned || 0, featured: t.featured || 0, created_at: t.created_at, reply_count: replyCount(db, t.id), like_count: likeCount(db, t.id), image_count: (t.images || []).length };
      });
      var prps = (db.replies || []).filter(function (r) { return r.user_id === puid && r.status === 'visible'; }).sort(function (a, b) { return b.id - a.id; }).slice(0, 20).map(function (r) {
        var tt = (db.threads || []).find(function (x) { return x.id === r.thread_id && x.status === 'visible'; });
        return tt ? { id: r.id, thread_id: r.thread_id, content: r.content, created_at: r.created_at, thread_title: tt.title } : null;
      }).filter(Boolean);
      var likeTotal = (db.likes || []).filter(function (l) {
        return (db.threads || []).some(function (x) { return x.id === l.thread_id && x.status === 'visible' && x.user_id === puid; });
      }).length;
      return {
        user: { id: pu.id, username: pu.username, role: pu.role || 'user', title: pu.title || '', avatar: pu.avatar || '', bio: pu.bio || '', created_at: pu.created_at },
        threadCount: pths.length,
        replyCount: (db.replies || []).filter(function (r) { return r.user_id === puid && r.status === 'visible'; }).length,
        likeCount: likeTotal, threads: pths, replies: prps
      };
    }

    if (method === 'GET' && p === '/api/tags') {
      return { list: (db.tags && db.tags.length ? db.tags : TAGS).slice() };
    }

    // ---------- 图形验证码 ----------
    if (method === 'GET' && p === '/api/captcha') {
      if (!db.captchas) db.captchas = {};
      var capChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      var capCode0 = '';
      for (var cci = 0; cci < 4; cci++) capCode0 += capChars[Math.floor(Math.random() * capChars.length)];
      var capId0 = 'c' + Math.random().toString(36).slice(2, 10);
      db.captchas[capId0] = { answer: capCode0, expires: new Date(Date.now() + 5 * 60000).toISOString() };
      save(db);
      var capParts = ['<svg xmlns="http://www.w3.org/2000/svg" width="132" height="46" viewBox="0 0 132 46"><rect width="132" height="46" rx="8" fill="#f5f1e6"/>'];
      for (var cl = 0; cl < 4; cl++) {
        var cx0 = 15 + cl * 27 + Math.floor(Math.random() * 6), cy0 = 31 + Math.floor(Math.random() * 5), crot = -20 + Math.floor(Math.random() * 40);
        capParts.push('<text x="' + cx0 + '" y="' + cy0 + '" font-family="Arial, sans-serif" font-size="26" font-weight="700" fill="#3a3a3a" transform="rotate(' + crot + ' ' + cx0 + ' ' + cy0 + ')">' + capCode0[cl] + '</text>');
      }
      capParts.push('</svg>');
      return { id: capId0, svg: capParts.join('') };
    }

    // ---------- 账号 ----------
    if (method === 'POST' && p === '/api/auth/register') {
      var rname = clean(body.username).replace(/\s+/g, '');
      var rpwd = String(body.password == null ? '' : body.password);
      var capRec = db.captchas && db.captchas[body.captchaId];
      if (capRec) delete db.captchas[body.captchaId];
      if (!capRec || capRec.expires < nowIso() || String(capRec.answer).toUpperCase() !== clean(body.captchaCode).toUpperCase()) fail('图形验证码错误或已过期，请点击图片换一张重试', 400);
      if (!/^[A-Za-z0-9_\u4e00-\u9fa5]{2,16}$/.test(rname)) fail('用户名要 2～16 位，只能用中文、字母、数字、下划线', 400);
      if (rpwd.length < 6 || rpwd.length > 64) fail('密码要 6～64 位', 400);
      if ((db.users || []).some(function (u) { return u.username === rname; })) fail('这个用户名已经有人用了，换一个', 409);
      var nu = { id: db.seq.user++, username: rname, nickname: '', password: rpwd, role: rname === 'admin' ? 'admin' : 'user', title: rname === 'admin' ? '站长' : '', avatar: '', bio: '', device_lock: 0, points: rname === 'admin' ? (demoPointsCfg(db).adminPoints || 0) : (demoPointsCfg(db).newUserPoints || 0), pet: 'xiaohei', skin: '', email: '', email_verified_at: '', created_at: nowIso() };
      db.users.push(nu);
      var ntoken = 'demo_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      db.sessions[ntoken] = nu.id;
      recordDemoDevice(db, opt, nu.id, true);
      save(db);
      return { ok: true, token: ntoken, user: { id: nu.id, username: nu.username, nickname: '', role: nu.role, title: nu.title, avatar: '', bio: '', created_at: nu.created_at } };
    }

    if (method === 'POST' && p === '/api/auth/login') {
      var lname = clean(body.username).replace(/\s+/g, '');
      var lpwd = String(body.password == null ? '' : body.password);
      if (!db.ulock) db.ulock = { fails: 0, until: null };
      if (db.ulock.until && db.ulock.until > nowIso()) fail('密码错误次数过多，请稍后再试', 429);
      var lu = (db.users || []).find(function (u) { return u.username === lname && u.password === lpwd; });
      if (!lu) {
        if (db.ulock.until && db.ulock.until <= nowIso()) { db.ulock.fails = 0; db.ulock.until = null; }
        db.ulock.fails = (db.ulock.fails || 0) + 1;
        if (db.ulock.fails >= 5) { db.ulock.until = new Date(Date.now() + 10 * 60000).toISOString(); db.ulock.fails = 0; save(db); fail('密码连续错误 5 次，已暂停登录 10 分钟', 429); }
        save(db);
        fail('用户名或密码不对', 401);
      }
      db.ulock = { fails: 0, until: null };
      var ldid = (opt && opt.deviceId) || 'demo-device';
      var llabel = (opt && opt.deviceLabel) || '演示设备';
      if (lu.device_lock) {
        if (!db.allowedDevices) db.allowedDevices = [];
        var myAllow = db.allowedDevices.filter(function (x) { return x.user_id === lu.id; });
        if (!myAllow.length) {
          db.allowedDevices.push({ user_id: lu.id, device_id: ldid, label: llabel, added_at: nowIso() });
        } else if (!myAllow.some(function (x) { return x.device_id === ldid; })) {
          recordDemoDevice(db, opt, lu.id, false);
          save(db);
          fail('该账号已开启设备锁，当前设备未授权。请在已授权的设备上登录，到「个人中心 → 登录设备」或联系管理员授权这台设备。', 403);
        }
      }
      var ltoken = 'demo_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      db.sessions[ltoken] = lu.id;
      recordDemoDevice(db, opt, lu.id, true);
      save(db);
      return { ok: true, token: ltoken, user: { id: lu.id, username: lu.username, nickname: lu.nickname || '', role: lu.role || 'user', title: lu.title || '', avatar: lu.avatar || '', bio: lu.bio || '', created_at: lu.created_at } };
    }

    if (method === 'POST' && p === '/api/auth/logout') {
      var ot = (opt && opt.sessionToken) || '';
      if (ot && db.sessions[ot]) { delete db.sessions[ot]; save(db); }
      return { ok: true };
    }

    if (method === 'GET' && p === '/api/auth/me') {
      var mu = currentUser(db, opt);
      if (!mu) fail('未登录', 401);
      var myThreads = (db.threads || []).filter(function (t) { return t.user_id === mu.id; }).length;
      var myReplies = (db.replies || []).filter(function (r) { return r.user_id === mu.id && r.status === 'visible'; }).length;
      return { user: { id: mu.id, username: mu.username, nickname: mu.nickname || '', role: mu.role || 'user', title: mu.title || '', avatar: mu.avatar || '', bio: mu.bio || '', device_lock: mu.device_lock ? 1 : 0, points: mu.points || 0, pet: mu.pet || 'xiaohei', skin: mu.skin || '', email: mu.email || '', email_verified_at: mu.email_verified_at || '', created_at: mu.created_at }, threadCount: myThreads, replyCount: myReplies };
    }

    // ---------- 邮箱（演示：验证码直接返回在 demoCode 里，不真的发邮件）----------
    function demoNormEmail(v) {
      var s = clean(v).toLowerCase();
      if (!s || s.length > 100 || !/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(s)) return '';
      return s;
    }
    function demoMaskEmail(e) {
      var at = e.indexOf('@'); if (at <= 0) return e;
      var name = e.slice(0, at), dom = e.slice(at);
      return (name.length <= 2 ? name.charAt(0) : name.slice(0, 2)) + '***' + dom;
    }
    function demoEmailRate(email, purpose) {
      var list = (db.emailCodes || []).filter(function (c) { return c.email === email && c.purpose === purpose; }).sort(function (a, b) { return b.id - a.id; });
      if (list.length) {
        var wait = 60000 - (Date.now() - new Date(list[0].created_at).getTime());
        if (wait > 0) fail('发送太频繁，请 ' + Math.ceil(wait / 1000) + ' 秒后再试', 429);
      }
      var hourAgo = isoAgo(3600000);
      if ((db.emailCodes || []).filter(function (c) { return c.email === email && c.created_at > hourAgo; }).length >= 5) fail('这个邮箱一小时内最多发送 5 次验证码，请稍后再试', 429);
      if ((db.emailCodes || []).filter(function (c) { return c.created_at > hourAgo; }).length >= 10) fail('发送验证码太频繁了，请一小时后再试', 429);
    }
    function demoNewEmailCode(email, purpose, userId) {
      var code = ('000000' + (Math.floor(Math.random() * 1000000))).slice(-6);
      var rec = { id: db.seq.emailCode++, email: email, purpose: purpose, user_id: userId, code: code, attempts: 0, created_at: nowIso(), expires_at: new Date(Date.now() + 10 * 60000).toISOString(), used_at: null };
      db.emailCodes.push(rec);
      return rec;
    }
    function demoCheckEmailCode(rec, email, code) {
      if (!rec || rec.used_at) fail('验证码不存在或已失效，请重新获取', 400);
      if (rec.expires_at <= nowIso()) fail('验证码已过期，请重新获取', 400);
      if ((rec.attempts || 0) >= 5) fail('验证码错误次数太多，请重新获取', 429);
      if (String(rec.code) !== String(code || '').trim()) {
        rec.attempts = (rec.attempts || 0) + 1; save(db);
        fail('验证码不对，请检查后重试', 400);
      }
    }
    function demoEmailLoginFinish(user) {
      var ldid = (opt && opt.deviceId) || 'demo-device';
      var llabel = (opt && opt.deviceLabel) || '演示设备';
      if (user.device_lock) {
        if (!db.allowedDevices) db.allowedDevices = [];
        var myAllow = db.allowedDevices.filter(function (x) { return x.user_id === user.id; });
        if (!myAllow.length) {
          db.allowedDevices.push({ user_id: user.id, device_id: ldid, label: llabel, added_at: nowIso() });
        } else if (!myAllow.some(function (x) { return x.device_id === ldid; })) {
          recordDemoDevice(db, opt, user.id, false); save(db);
          fail('该账号已开启设备锁，当前设备未授权。请在已授权的设备上登录，到「个人中心 → 登录设备」或联系管理员授权这台设备。', 403);
        }
      }
      var ltoken = 'demo_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      db.sessions[ltoken] = user.id;
      recordDemoDevice(db, opt, user.id, true);
      save(db);
      return { ok: true, token: ltoken, user: { id: user.id, username: user.username, nickname: user.nickname || '', role: user.role || 'user', title: user.title || '', avatar: user.avatar || '', bio: user.bio || '', created_at: user.created_at, email: user.email || '' } };
    }

    if (method === 'POST' && p === '/api/auth/email/send') {
      var esEmail = demoNormEmail(body.email);
      if (!esEmail) fail('邮箱格式不对，请检查一下', 400);
      var esUser = (db.users || []).find(function (u) { return u.email === esEmail && u.email_verified_at; });
      if (!esUser) fail('这个邮箱还没有绑定账号。请先用账号密码登录，到「个人中心 → 邮箱绑定」绑定后再用邮箱登录', 404);
      demoEmailRate(esEmail, 'login');
      var esRec = demoNewEmailCode(esEmail, 'login', esUser.id);
      save(db);
      return { ok: true, email: demoMaskEmail(esEmail), cooldown: 60, expireMinutes: 10, demoCode: esRec.code };
    }
    if (method === 'POST' && p === '/api/auth/email/login') {
      var elEmail = demoNormEmail(body.email);
      var elCode = clean(body.code);
      if (!elEmail) fail('邮箱格式不对，请检查一下', 400);
      if (!/^\d{6}$/.test(elCode)) fail('请输入 6 位数字验证码', 400);
      var elUser = (db.users || []).find(function (u) { return u.email === elEmail && u.email_verified_at; });
      if (!elUser) fail('这个邮箱还没有绑定账号', 404);
      var elList = (db.emailCodes || []).filter(function (c) { return c.email === elEmail && c.purpose === 'login' && !c.used_at; }).sort(function (a, b) { return b.id - a.id; });
      var elRec = elList[0];
      demoCheckEmailCode(elRec, elEmail, elCode);
      elRec.used_at = nowIso(); save(db);
      return demoEmailLoginFinish(elUser);
    }

    // ---------- 绑定邮箱（演示）----------
    if (method === 'POST' && p === '/api/me/email/send') {
      var ebMe = currentUser(db, opt);
      if (!ebMe) fail('请先登录', 401);
      var ebEmail = demoNormEmail(body.email);
      if (!ebEmail) fail('邮箱格式不对，请检查一下（例如 123456@qq.com）', 400);
      if (ebMe.email === ebEmail && ebMe.email_verified_at) fail('你已经绑定了这个邮箱，不需要重复绑定', 400);
      if ((db.users || []).some(function (u) { return u.email === ebEmail && u.id !== ebMe.id; })) fail('这个邮箱已经绑定了其他账号，请换一个邮箱', 409);
      demoEmailRate(ebEmail, 'bind');
      var ebRec = demoNewEmailCode(ebEmail, 'bind', ebMe.id);
      save(db);
      return { ok: true, email: demoMaskEmail(ebEmail), cooldown: 60, expireMinutes: 10, demoCode: ebRec.code };
    }
    if (method === 'POST' && p === '/api/me/email/verify') {
      var evMe = currentUser(db, opt);
      if (!evMe) fail('请先登录', 401);
      var evEmail = demoNormEmail(body.email);
      var evCode = clean(body.code);
      if (!evEmail) fail('邮箱格式不对，请检查一下', 400);
      if (!/^\d{6}$/.test(evCode)) fail('请输入 6 位数字验证码', 400);
      if ((db.users || []).some(function (u) { return u.email === evEmail && u.id !== evMe.id; })) fail('这个邮箱已经绑定了其他账号，请换一个邮箱', 409);
      var evList = (db.emailCodes || []).filter(function (c) { return c.email === evEmail && c.purpose === 'bind' && c.user_id === evMe.id && !c.used_at; }).sort(function (a, b) { return b.id - a.id; });
      var evRec = evList[0];
      demoCheckEmailCode(evRec, evEmail, evCode);
      evRec.used_at = nowIso();
      evMe.email = evEmail; evMe.email_verified_at = nowIso();
      demoLog(db, opt, 'email_bind', 'user#' + evMe.id + ' -> ' + demoMaskEmail(evEmail));
      save(db);
      return { ok: true, email: evEmail, email_verified_at: evMe.email_verified_at };
    }
    if (method === 'POST' && p === '/api/me/email/unbind') {
      var euMe = currentUser(db, opt);
      if (!euMe) fail('请先登录', 401);
      if (!euMe.email) fail('你还没有绑定邮箱', 400);
      if (clean(body.confirm) !== '解绑') fail('确认解绑请输入「解绑」两个字', 400);
      var oldEm = euMe.email;
      euMe.email = ''; euMe.email_verified_at = '';
      db.emailCodes = (db.emailCodes || []).filter(function (c) { return !(c.email === oldEm && c.user_id === euMe.id && c.purpose === 'bind'); });
      demoLog(db, opt, 'email_unbind', 'user#' + euMe.id + ' -x- ' + demoMaskEmail(oldEm));
      save(db);
      return { ok: true };
    }

    if (method === 'GET' && p === '/api/me/threads') {
      var mu2 = currentUser(db, opt);
      if (!mu2) fail('未登录', 401);
      return {
        list: (db.threads || []).filter(function (t) { return t.user_id === mu2.id; }).sort(function (a, b) { return b.id - a.id; }).map(function (t) {
          return { id: t.id, title: t.title, tag: t.tag, status: t.status, anonymous: t.anonymous ? 1 : 0, created_at: t.created_at, reply_count: replyCount(db, t.id), like_count: likeCount(db, t.id) };
        })
      };
    }

    if (method === 'GET' && p === '/api/posts') {
      var page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
      var limit = Math.min(30, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10) || 20));
      var tag = (url.searchParams.get('tag') || '').trim();
      var q = (url.searchParams.get('q') || '').trim().toLowerCase();

      var vBlocks = [];
      var vCur = currentUser(db, opt);
      if (vCur) vBlocks = blockedIdsOf(db, vCur.id);
      var list = db.threads.filter(function (t) {
        if (t.status !== 'visible') return false;
        if (t.user_id && vBlocks.indexOf(t.user_id) !== -1) return false;
        if (tag && t.tag !== tag) return false;
        if (q && (t.title + '\n' + t.content).toLowerCase().indexOf(q) === -1) return false;
        return true;
      }).sort(function (a, b) {
        if ((b.pinned || 0) !== (a.pinned || 0)) return (b.pinned || 0) - (a.pinned || 0);
        return b.id - a.id;
      });
      var total = list.length;
      var slice = list.slice((page - 1) * limit, page * limit).map(function (t) {
        var au = titleOf(db, t.user_id);
        var anon = !!t.anonymous;
        return {
          id: t.id, title: t.title, excerpt: t.content.slice(0, 140), tag: t.tag, nickname: anon ? '匿名同学' : t.nickname,
          author_title: anon ? '' : au.title, author_role: anon ? 'user' : au.role, author_id: anon ? null : (t.user_id || null),
          anonymous: anon ? 1 : 0,
          pinned: t.pinned || 0, featured: t.featured || 0, bg_color: t.bg_color || '', views: t.views || 0, created_at: t.created_at,
          reply_count: replyCount(db, t.id), like_count: likeCount(db, t.id),
          image_count: (t.images || []).length
        };
      });
      return { list: slice, total: total, page: page, limit: limit, hasMore: (page - 1) * limit + slice.length < total };
    }

    m = p.match(/^\/api\/posts\/(\d+)$/);
    if (method === 'GET' && m) {
      var id = parseInt(m[1], 10);
      var t = db.threads.find(function (x) { return x.id === id; });
      if (!t || t.status !== 'visible') fail('帖子不存在或已被删除', 404);
      var tvCur = currentUser(db, opt);
      var tvBlocks = tvCur ? blockedIdsOf(db, tvCur.id) : [];
      if (t.user_id && tvBlocks.indexOf(t.user_id) !== -1) fail('帖子不存在或已被删除', 404);
      t.views = (t.views || 0) + 1;
      save(db);
      var thread = Object.assign({}, t);
      delete thread.ip_hash;
      thread.views = t.views;
      var tau = titleOf(db, t.user_id);
      thread.anonymous = t.anonymous ? 1 : 0;
      thread.author_title = thread.anonymous ? '' : tau.title;
      thread.author_role = thread.anonymous ? 'user' : tau.role;
      thread.author_id = thread.anonymous ? null : (t.user_id || null);
      if (thread.anonymous) thread.nickname = '匿名同学';
      thread.images = (t.images || []).map(function (src, i) { return { id: i + 1, url: demoImgUrl(src), thumbUrl: demoImgThumb(src) }; });
      thread.like_count = likeCount(db, id);
      thread.liked = db.likes.some(function (l) { return l.thread_id === id && l.ip_hash === IPH; });
      thread.favorite_count = (db.favorites || []).filter(function (f) { return f.thread_id === id; }).length;
      var favCur = currentUser(db, opt);
      thread.favorited = !!(favCur && (db.favorites || []).some(function (f) { return f.thread_id === id && f.user_id === favCur.id; }));
      var reps = db.replies.filter(function (r) { return r.thread_id === id && r.status === 'visible' && !(r.user_id && tvBlocks.indexOf(r.user_id) !== -1); }).map(function (r) {
        var rau = titleOf(db, r.user_id);
        var ranon = !!r.anonymous;
        return { id: r.id, thread_id: r.thread_id, content: r.content, nickname: ranon ? '匿名同学' : r.nickname, author_id: ranon ? null : (r.user_id || null), author_title: ranon ? '' : rau.title, author_role: ranon ? 'user' : rau.role, reply_to: r.reply_to || null, created_at: r.created_at, anonymous: ranon ? 1 : 0, images: (r.images || []).map(function (src, i) { return { id: i + 1, url: demoImgUrl(src), thumbUrl: demoImgThumb(src) }; }) };
      });
      var poll = null;
      var prow = (db.polls || []).find(function (p) { return p.thread_id === id; });
      if (prow) {
        var popts = (db.pollOptions || []).filter(function (o) { return o.poll_id === prow.id; }).sort(function (a, b) { return (a.sort || 0) - (b.sort || 0) || a.id - b.id; });
        var votes = (db.pollVotes || []).filter(function (v) { return v.poll_id === prow.id; });
        var pme = currentUser(db, opt);
        var mvote = pme ? votes.find(function (v) { return v.user_id === pme.id; }) : null;
        poll = {
          id: prow.id, question: prow.question, ends_at: prow.ends_at, created_at: prow.created_at,
          ended: !!(prow.ends_at && prow.ends_at <= nowIso()), total: votes.length, votedOptionId: mvote ? mvote.option_id : null,
          options: popts.map(function (o) {
            var c = votes.filter(function (v) { return v.option_id === o.id; }).length;
            return { id: o.id, text: o.text, count: c, pct: votes.length ? Math.round(c * 100 / votes.length) : 0 };
          })
        };
      }
      return { thread: thread, replies: reps, poll: poll };
    }

    if (method === 'POST' && p === '/api/posts') {
      var ban = activeBan(db);
      if (ban) fail(banMessage(ban), 403);
      var title = clean(body.title);
      var content = clean(body.content);
      var imgsParsed = parseDemoImages(body.images);
      if (imgsParsed.error) fail(imgsParsed.error);
      var imgsIn = imgsParsed.list;
      if (title.length < 2 || title.length > 60) fail('标题要 2～60 个字');
      if (!content && !imgsIn.length) fail('内容不能为空');
      if (content.length > 2000) fail('内容最多 2000 字');
      if (containsLink(title) || containsLink(content)) fail('内容里不能带网址链接');
      if (BANNED.some(function (w) { return (title + content).indexOf(w) !== -1; })) fail('内容包含不允许的词，请修改后再发');
      var puser = currentUser(db, opt);
      if (!puser) fail('请先登录再发帖', 401);
      var pending = db.settings.review_mode === 'on';
      var pAnon = Number(body.anonymous) ? 1 : 0;
      var nt = {
        id: db.seq.thread++, title: title, content: content, tag: (db.tags || TAGS).indexOf(clean(body.tag)) !== -1 ? clean(body.tag) : '闲聊',
        nickname: puser.nickname || puser.username, user_id: puser.id, ip_hash: IPH, status: pending ? 'pending' : 'visible',
        pinned: 0, featured: 0, views: 0, anonymous: pAnon, created_at: nowIso(), images: imgsIn.slice()
      };
      db.threads.push(nt);
      save(db);
      return { ok: true, id: nt.id, nickname: pAnon ? '匿名同学' : nt.nickname, anonymous: pAnon, pending: pending };
    }

    m = p.match(/^\/api\/posts\/(\d+)\/replies$/);
    if (method === 'POST' && m) {
      var tid = parseInt(m[1], 10);
      var ban2 = activeBan(db);
      if (ban2) fail(banMessage(ban2), 403);
      var tt = db.threads.find(function (x) { return x.id === tid && x.status === 'visible'; });
      if (!tt) fail('帖子不存在或已被删除', 404);
      var rc = clean(body.content);
      var rParsed = parseDemoImages(body.images);
      if (rParsed.error) fail(rParsed.error);
      var rImgs = rParsed.list;
      if (!rc && !rImgs.length) fail('回复不能为空');
      if (rc.length > 500) fail('回复最多 500 字');
      if (containsLink(rc)) fail('回复里不能带网址链接');
      if (BANNED.some(function (w) { return rc.indexOf(w) !== -1; })) fail('内容包含不允许的词，请修改后再发');
      var replyTo = parseInt(body.replyTo, 10) || null;
      var targetReply = null;
      if (replyTo) {
        targetReply = db.replies.find(function (r) { return r.id === replyTo && r.thread_id === tid && r.status === 'visible'; });
        if (!targetReply) replyTo = null;
      }
      var ruser = currentUser(db, opt);
      if (!ruser) fail('请先登录再回复', 401);
      var pending2 = db.settings.review_mode === 'on';
      var rAnon = Number(body.anonymous) ? 1 : 0;
      var nr = {
        id: db.seq.reply++, thread_id: tid, content: rc,
        nickname: ruser.nickname || ruser.username, user_id: ruser.id, ip_hash: IPH, reply_to: replyTo,
        status: pending2 ? 'pending' : 'visible', anonymous: rAnon, created_at: nowIso(), images: rImgs.slice()
      };
      db.replies.push(nr);
      var rdn = rAnon ? '匿名同学' : (ruser.nickname || ruser.username);
      var rsnip = String(rc || '（图片）').replace(/\s+/g, ' ').slice(0, 40);
      if (tt.user_id && tt.user_id !== ruser.id) {
        addDemoNotif(db, tt.user_id, 'reply', { from_user_id: ruser.id, thread_id: tid, reply_id: nr.id, text: rdn + ' 回复了你的帖子《' + String(tt.title || '').slice(0, 28) + '》：' + rsnip });
      }
      if (targetReply && targetReply.user_id && targetReply.user_id !== ruser.id && targetReply.user_id !== tt.user_id) {
        addDemoNotif(db, targetReply.user_id, 'reply', { from_user_id: ruser.id, thread_id: tid, reply_id: nr.id, text: rdn + ' 回复了你的回复：' + rsnip });
      }
      save(db);
      return { ok: true, id: nr.id, nickname: rAnon ? '匿名同学' : nr.nickname, anonymous: rAnon, pending: pending2 };
    }

    m = p.match(/^\/api\/posts\/(\d+)\/like$/);
    if (method === 'POST' && m) {
      var lid = parseInt(m[1], 10);
      var lt = db.threads.find(function (x) { return x.id === lid && x.status === 'visible'; });
      if (!lt) fail('帖子不存在或已被删除', 404);
      var idx = db.likes.findIndex(function (l) { return l.thread_id === lid && l.ip_hash === IPH; });
      var liked;
      if (idx !== -1) { db.likes.splice(idx, 1); liked = false; }
      else { db.likes.push({ thread_id: lid, ip_hash: IPH, created_at: nowIso() }); liked = true; }
      save(db);
      return { ok: true, liked: liked, like_count: likeCount(db, lid) };
    }

    m = p.match(/^\/api\/posts\/(\d+)\/favorite$/);
    if (method === 'POST' && m) {
      var fid = parseInt(m[1], 10);
      var fUser = currentUser(db, opt);
      if (!fUser) fail('请先登录再收藏', 401);
      var fTh = (db.threads || []).find(function (x) { return x.id === fid && x.status === 'visible'; });
      if (!fTh) fail('帖子不存在或已被删除', 404);
      if (!db.favorites) db.favorites = [];
      var fIdx = db.favorites.findIndex(function (f) { return f.user_id === fUser.id && f.thread_id === fid; });
      var favorited;
      if (fIdx !== -1) { db.favorites.splice(fIdx, 1); favorited = false; }
      else { db.favorites.push({ user_id: fUser.id, thread_id: fid, created_at: nowIso() }); favorited = true; }
      save(db);
      var fCount = db.favorites.filter(function (f) { return f.thread_id === fid; }).length;
      return { ok: true, favorited: favorited, favorite_count: fCount };
    }

    var tgm = p.match(/^\/api\/posts\/(\d+)\/tag$/);
    if (method === 'POST' && tgm) {
      var tgTid = parseInt(tgm[1], 10);
      var tgUser = currentUser(db, opt);
      if (!tgUser) fail('请先登录', 401);
      var tgTh = (db.threads || []).find(function (x) { return x.id === tgTid; });
      if (!tgTh || tgTh.status === 'deleted') fail('帖子不存在或已被删除', 404);
      if (!tgTh.user_id || tgTh.user_id !== tgUser.id) fail('只能修改自己帖子的分区', 403);
      var tgName = clean(body.tag);
      if (tgTh.tag === '投票' || tgName === '投票') fail('投票帖的分区不能修改', 400);
      if ((db.tags || TAGS).indexOf(tgName) === -1) fail('分区不存在', 400);
      tgTh.tag = tgName;
      save(db);
      return { ok: true, tag: tgName };
    }

    var vtm = p.match(/^\/api\/posts\/(\d+)\/vote$/);
    if (method === 'POST' && vtm) {
      var vtid = parseInt(vtm[1], 10);
      var vuser = currentUser(db, opt);
      if (!vuser) fail('请先登录再投票', 401);
      var vthread = (db.threads || []).find(function (x) { return x.id === vtid && x.status === 'visible'; });
      if (!vthread) fail('帖子不存在或已被删除', 404);
      var vpoll = (db.polls || []).find(function (p) { return p.thread_id === vtid; });
      if (!vpoll) fail('投票不存在', 404);
      if (vpoll.ends_at && vpoll.ends_at <= nowIso()) fail('投票已截止', 400);
      var voptId = parseInt(body.optionId, 10);
      var vopt = (db.pollOptions || []).find(function (o) { return o.id === voptId && o.poll_id === vpoll.id; });
      if (!vopt) fail('选项不对', 400);
      if ((db.pollVotes || []).some(function (v) { return v.poll_id === vpoll.id && v.user_id === vuser.id; })) fail('你已经投过票了', 400);
      db.pollVotes.push({ poll_id: vpoll.id, option_id: voptId, user_id: vuser.id, created_at: nowIso() });
      save(db);
      return { ok: true };
    }

    if (method === 'POST' && p === '/api/reports') {
      var rUser = currentUser(db, opt);
      if (!rUser) fail('请先登录再举报', 401);
      var rType = clean(body.targetType);
      var rId = parseInt(body.targetId, 10);
      if (['thread', 'reply'].indexOf(rType) === -1 || !rId) fail('参数不对', 400);
      var tgt = rType === 'thread' ? (db.threads || []).find(function (x) { return x.id === rId && x.status === 'visible'; }) : (db.replies || []).find(function (x) { return x.id === rId && x.status === 'visible'; });
      if (!tgt) fail('内容不存在或已被删除', 404);
      var reporter = 'u' + rUser.id;
      var dup = (db.reports || []).some(function (r) { return r.target_type === rType && r.target_id === rId && r.reporter === reporter && !r.handled; });
      if (dup) return { ok: true, already: true, autoHidden: false };
      db.reports.push({ id: db.seq.report++, target_type: rType, target_id: rId, reporter: reporter, reason: clean(body.reason).slice(0, 200) || '未填写原因', created_at: nowIso(), handled: 0 });
      // 不同举报人达到 3 人（未处理）→ 自动隐藏
      var rpSet = {};
      (db.reports || []).forEach(function (r) { if (r.target_type === rType && r.target_id === rId && !r.handled) rpSet[r.reporter || ('legacy-' + r.id)] = 1; });
      var autoHidden = false;
      if (Object.keys(rpSet).length >= 3) {
        if (rType === 'thread') {
          if (tgt.status === 'visible') { tgt.status = 'hidden'; autoHidden = true; }
        } else if (tgt.status === 'visible') { tgt.status = 'hidden'; autoHidden = true; }
      }
      save(db);
      return { ok: true, autoHidden: autoHidden };
    }

    if (method === 'GET' && p === '/api/me/favorites') {
      var favU = currentUser(db, opt);
      if (!favU) fail('未登录', 401);
      var favList = (db.favorites || []).filter(function (f) { return f.user_id === favU.id; }).sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); }).map(function (f) {
        var ft = (db.threads || []).find(function (x) { return x.id === f.thread_id; });
        if (!ft || ft.status !== 'visible') return null;
        if (ft.user_id && blockedIdsOf(db, favU.id).indexOf(ft.user_id) !== -1) return null;
        return { id: ft.id, title: ft.title, excerpt: ft.content.slice(0, 120), tag: ft.tag, nickname: ft.anonymous ? '匿名同学' : ft.nickname, author_id: ft.anonymous ? null : (ft.user_id || null), anonymous: ft.anonymous ? 1 : 0, pinned: ft.pinned || 0, featured: ft.featured || 0, views: ft.views || 0, created_at: ft.created_at, fav_at: f.created_at, reply_count: replyCount(db, ft.id), like_count: likeCount(db, ft.id), image_count: (ft.images || []).length };
      }).filter(function (x) { return !!x; });
      return { list: favList };
    }

    if (method === 'POST' && p === '/api/me/profile') {
      var pfu = currentUser(db, opt);
      if (!pfu) fail('请先登录', 401);
      var pfbio = clean(body.bio).slice(0, 100);
      if (containsLink(pfbio)) fail('简介里不能带网址链接', 400);
      if (body.avatar !== undefined) {
        if (body.avatar === '' || body.avatar === null) {
          pfu.avatar = '';
        } else {
          var avs = String(body.avatar);
          var avm = avs.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
          if (!avm) fail('头像格式不支持（只支持 jpg / png / webp）', 400);
          if (avm[2].length > 80000) fail('头像太大了（处理后不能超过约 60KB）', 400);
          pfu.avatar = avs;
        }
      }
      pfu.bio = pfbio;
      if (body.nickname !== undefined) {
        var pfNick = String(body.nickname == null ? '' : body.nickname).replace(/\s+/g, '');
        if (pfNick) {
          if (!/^[A-Za-z0-9_\u4e00-\u9fa5]{2,12}$/.test(pfNick)) fail('昵称要 2～12 位，只能用中文、字母、数字、下划线，不能带空格', 400);
          if (/^(无主|管理员|站长|版主|官方|系统|admin|administrator|system)$/i.test(pfNick) || /(管理员|站长|版主|无主)/.test(pfNick)) fail('这个昵称不能用，换一个吧', 400);
          if (containsLink(pfNick)) fail('昵称里不能带网址链接', 400);
        }
        pfu.nickname = pfNick;
        var pfDn = pfNick || pfu.username;
        (db.threads || []).forEach(function (t) { if (t.user_id === pfu.id) t.nickname = pfDn; });
        (db.replies || []).forEach(function (r) { if (r.user_id === pfu.id) r.nickname = pfDn; });
      }
      save(db);
      return { ok: true, user: { id: pfu.id, username: pfu.username, nickname: pfu.nickname || '', role: pfu.role || 'user', title: pfu.title || '', avatar: pfu.avatar || '', bio: pfu.bio || '', created_at: pfu.created_at } };
    }

    if (method === 'GET' && p === '/api/me/devices') {
      var du0 = currentUser(db, opt);
      if (!du0) fail('未登录', 401);
      var cdid = (opt && opt.deviceId) || 'demo-device';
      var al0 = (db.allowedDevices || []).filter(function (a) { return a.user_id === du0.id; });
      var allowIds = {};
      al0.forEach(function (a) { allowIds[a.device_id] = 1; });
      var dlist = (db.devices || []).filter(function (d) { return d.user_id === du0.id; }).sort(function (a, b) { return String(b.last_seen).localeCompare(String(a.last_seen)); }).map(function (d) {
        return { device_id: d.device_id, short: d.device_id.slice(0, 8), label: d.label, user_agent: d.user_agent || '', first_seen: d.first_seen, last_seen: d.last_seen, login_count: d.login_count || 0, current: d.device_id === cdid, allowed: !!allowIds[d.device_id] };
      });
      return { current: { device_id: cdid, short: cdid.slice(0, 8), label: (opt && opt.deviceLabel) || '演示设备' }, device_lock: du0.device_lock ? 1 : 0, allowed: al0, list: dlist, attempts: [] };
    }

    if (method === 'POST' && p === '/api/me/device-lock') {
      var dlu = currentUser(db, opt);
      if (!dlu) fail('请先登录', 401);
      var dlen = Number(body.enabled) ? 1 : 0;
      dlu.device_lock = dlen;
      if (dlen) {
        if (!db.allowedDevices) db.allowedDevices = [];
        if (!db.allowedDevices.some(function (a) { return a.user_id === dlu.id; })) {
          var dldid = (opt && opt.deviceId) || 'demo-device';
          db.allowedDevices.push({ user_id: dlu.id, device_id: dldid, label: (opt && opt.deviceLabel) || '演示设备', added_at: nowIso() });
        }
      }
      save(db);
      return { ok: true, device_lock: dlen };
    }

    if (method === 'POST' && p === '/api/me/devices/add') {
      var aau = currentUser(db, opt);
      if (!aau) fail('请先登录', 401);
      var aaId = clean(body.deviceId).slice(0, 64);
      if (!aaId) fail('设备编号不对', 400);
      if (!db.allowedDevices) db.allowedDevices = [];
      if (!db.allowedDevices.some(function (a) { return a.user_id === aau.id && a.device_id === aaId; })) {
        db.allowedDevices.push({ user_id: aau.id, device_id: aaId, label: clean(body.label).slice(0, 40) || '未命名设备', added_at: nowIso() });
      }
      save(db);
      return { ok: true };
    }

    if (method === 'POST' && p === '/api/me/devices/remove') {
      var aru = currentUser(db, opt);
      if (!aru) fail('请先登录', 401);
      var arId = clean(body.deviceId).slice(0, 64);
      db.allowedDevices = (db.allowedDevices || []).filter(function (a) { return !(a.user_id === aru.id && a.device_id === arId); });
      save(db);
      return { ok: true };
    }

    // ---------- 管理 ----------
    // ---------- 关注（演示） ----------
    var flm = p.match(/^\/api\/users\/(\d+)\/follow$/);
    if (method === 'POST' && flm) {
      var flUid = parseInt(flm[1], 10);
      var flMe = currentUser(db, opt);
      if (!flMe) fail('请先登录', 401);
      if (flUid === flMe.id) fail('不能关注自己', 400);
      if (!(db.users || []).some(function (x) { return x.id === flUid; })) fail('用户不存在', 404);
      if (!db.follows) db.follows = [];
      var flIdx = db.follows.findIndex(function (f) { return f.follower_id === flMe.id && f.following_id === flUid; });
      var flNow = false;
      if (flIdx !== -1) db.follows.splice(flIdx, 1);
      else {
        db.follows.push({ follower_id: flMe.id, following_id: flUid, created_at: nowIso() });
        flNow = true;
        addDemoNotif(db, flUid, 'system', { from_user_id: flMe.id, text: (flMe.nickname || flMe.username) + ' 关注了你' });
      }
      save(db);
      return { ok: true, following: flNow, mutual: isMutualDemo(db, flMe.id, flUid), follower_count: db.follows.filter(function (f) { return f.following_id === flUid; }).length };
    }
    if (method === 'GET' && p === '/api/me/following') {
      var fgMe = currentUser(db, opt);
      if (!fgMe) fail('请先登录', 401);
      var fgList = (db.follows || []).filter(function (f) { return f.follower_id === fgMe.id; }).sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); }).map(function (f) {
        var u = (db.users || []).find(function (x) { return x.id === f.following_id; });
        if (!u) return null;
        return { id: u.id, username: u.username, nickname: u.nickname || '', avatar: u.avatar || '', bio: u.bio || '', title: u.title || '', followed_at: f.created_at, mutual: (db.follows || []).some(function (x) { return x.follower_id === u.id && x.following_id === fgMe.id; }) ? 1 : 0, unread: (db.messages || []).filter(function (m) { return m.from_id === u.id && m.to_id === fgMe.id && !m.read_at; }).length };
      }).filter(Boolean);
      return { list: fgList };
    }

    // ---------- 个人黑名单（演示） ----------
    var bkm = p.match(/^\/api\/users\/(\d+)\/block$/);
    if (method === 'POST' && bkm) {
      var bkUid = parseInt(bkm[1], 10);
      var bkMe = currentUser(db, opt);
      if (!bkMe) fail('请先登录', 401);
      if (bkUid === bkMe.id) fail('不能拉黑自己', 400);
      if (!(db.users || []).some(function (x) { return x.id === bkUid; })) fail('用户不存在', 404);
      if (!db.blocks) db.blocks = [];
      var bkIdx = db.blocks.findIndex(function (b) { return b.blocker_id === bkMe.id && b.blocked_id === bkUid; });
      var bkNow = false;
      if (bkIdx !== -1) db.blocks.splice(bkIdx, 1); else { db.blocks.push({ blocker_id: bkMe.id, blocked_id: bkUid, created_at: nowIso() }); bkNow = true; }
      save(db);
      return { ok: true, blocked: bkNow };
    }
    if (method === 'GET' && p === '/api/me/blocks') {
      var blMe = currentUser(db, opt);
      if (!blMe) fail('请先登录', 401);
      var blList = (db.blocks || []).filter(function (b) { return b.blocker_id === blMe.id; }).map(function (b) {
        var bu = (db.users || []).find(function (x) { return x.id === b.blocked_id; }) || {};
        return { id: b.blocked_id, blocked_at: b.created_at, username: bu.username || '', nickname: bu.nickname || '', avatar: bu.avatar || '', title: bu.title || '' };
      });
      return { list: blList };
    }

    // ---------- 私聊（演示） ----------
    if (method === 'GET' && p === '/api/me/conversations') {
      var cvMe = currentUser(db, opt);
      if (!cvMe) fail('请先登录', 401);
      var cvBlocked = blockedIdsOf(db, cvMe.id);
      var cvMap = {};
      (db.messages || []).slice().sort(function (a, b) { return b.id - a.id; }).forEach(function (msg) {
        var other = msg.from_id === cvMe.id ? msg.to_id : msg.from_id;
        if (cvBlocked.indexOf(other) !== -1) return;
        if (!cvMap[other]) {
          if (!isMutualDemo(db, cvMe.id, other)) return;
          cvMap[other] = { user_id: other, last_text: msg.content, last_at: msg.created_at, last_from_me: msg.from_id === cvMe.id, unread: 0 };
        }
        if (msg.to_id === cvMe.id && !msg.read_at) cvMap[other].unread++;
      });
      var cvList = Object.keys(cvMap).map(function (k) {
        var u = (db.users || []).find(function (x) { return x.id === parseInt(k, 10); }) || {};
        return Object.assign(cvMap[k], { username: u.username || '', nickname: u.nickname || '', avatar: u.avatar || '' });
      }).sort(function (a, b) { return String(b.last_at).localeCompare(String(a.last_at)); });
      return { list: cvList };
    }
    var msmD = p.match(/^\/api\/messages\/(\d+)$/);
    if (method === 'GET' && msmD) {
      var mdOther = parseInt(msmD[1], 10);
      var mdMe = currentUser(db, opt);
      if (!mdMe) fail('请先登录', 401);
      var mdU = (db.users || []).find(function (x) { return x.id === mdOther; });
      if (!mdU) fail('用户不存在', 404);
      var mdIBlocked = blockedIdsOf(db, mdMe.id).indexOf(mdOther) !== -1;
      var mdBlockedMe = (db.blocks || []).some(function (b) { return b.blocker_id === mdOther && b.blocked_id === mdMe.id; });
      var mdMutual = isMutualDemo(db, mdMe.id, mdOther);
      var mdIFollow = (db.follows || []).some(function (f) { return f.follower_id === mdMe.id && f.following_id === mdOther; });
      var mdFollowsMe = (db.follows || []).some(function (f) { return f.follower_id === mdOther && f.following_id === mdMe.id; });
      var mdMsgs = [];
      if (!mdIBlocked && !mdBlockedMe && mdMutual) {
        (db.messages || []).forEach(function (msg) {
          if (msg.from_id === mdOther && msg.to_id === mdMe.id && !msg.read_at) msg.read_at = nowIso();
          if ((msg.from_id === mdMe.id && msg.to_id === mdOther) || (msg.from_id === mdOther && msg.to_id === mdMe.id)) mdMsgs.push({ id: msg.id, from_id: msg.from_id, to_id: msg.to_id, content: msg.content, read_at: msg.read_at, created_at: msg.created_at });
        });
        save(db);
      }
      var pairA = Math.min(mdMe.id, mdOther), pairB = Math.max(mdMe.id, mdOther);
      var mdCons = (db.chatConsents || []).filter(function (c) { return c.user_a === pairA && c.user_b === pairB && !c.revoked_at && c.expires_at > nowIso(); }).sort(function (a, b) { return b.id - a.id; })[0];
      return {
        user: { id: mdU.id, username: mdU.username, nickname: mdU.nickname || '', avatar: mdU.avatar || '' },
        messages: mdMsgs, i_blocked: mdIBlocked, blocked_me: mdBlockedMe,
        mutual: mdMutual, i_follow: mdIFollow, follows_me: mdFollowsMe,
        need_mutual: (!mdIBlocked && !mdBlockedMe && !mdMutual),
        consent: mdCons ? { id: mdCons.id, by_me: mdCons.consenter_id === mdMe.id, created_at: mdCons.created_at, expires_at: mdCons.expires_at } : null
      };
    }
    if (method === 'POST' && msmD) {
      var msOther = parseInt(msmD[1], 10);
      var msMe = currentUser(db, opt);
      if (!msMe) fail('请先登录', 401);
      if (msOther === msMe.id) fail('不能给自己发私聊', 400);
      var msU = (db.users || []).find(function (x) { return x.id === msOther; });
      if (!msU) fail('用户不存在', 404);
      if (blockedIdsOf(db, msMe.id).indexOf(msOther) !== -1) fail('你已拉黑对方，取消拉黑后才能私聊', 403);
      if ((db.blocks || []).some(function (b) { return b.blocker_id === msOther && b.blocked_id === msMe.id; })) fail('对方已拉黑你，无法发送私聊', 403);
      if (!isMutualDemo(db, msMe.id, msOther)) fail('互相关注后才能私聊，先去对方主页点个关注，等对方回关吧～', 403);
      var msContent = clean(body.content);
      if (!msContent) fail('消息不能为空', 400);
      if (msContent.length > 300) fail('私聊消息最多 300 字', 400);
      if (containsLink(msContent)) fail('私聊不能发送网址链接', 400);
      if (BANNED.some(function (w) { return msContent.indexOf(w) !== -1; })) fail('内容包含不允许的词，请修改后再发', 400);
      var msRecent = (db.messages || []).filter(function (x) { return x.from_id === msMe.id && (Date.now() - new Date(x.created_at).getTime()) < 60000; }).length;
      if (msRecent >= 10) fail('发消息太快了，休息一分钟再发～', 429);
      if (!db.messages) db.messages = [];
      var msNow = nowIso();
      db.messages.push({ id: db.seq.message++, from_id: msMe.id, to_id: msOther, content: msContent, read_at: null, created_at: msNow });
      addDemoNotif(db, msOther, 'message', { from_user_id: msMe.id, text: (msMe.nickname || msMe.username) + ' 给你发了一条私聊：' + msContent.replace(/\s+/g, ' ').slice(0, 40) });
      save(db);
      return { ok: true, id: db.seq.message - 1, created_at: msNow };
    }
    var csD = p.match(/^\/api\/messages\/(\d+)\/consent$/);
    if (method === 'POST' && csD) {
      var csOther = parseInt(csD[1], 10);
      var csMe = currentUser(db, opt);
      if (!csMe) fail('请先登录', 401);
      if (!(db.users || []).some(function (x) { return x.id === csOther; })) fail('用户不存在', 404);
      if (!db.chatConsents) db.chatConsents = [];
      var csNow = nowIso();
      var csExp = new Date(Date.now() + 7 * 86400000).toISOString();
      var csRec = { id: db.seq.consent++, user_a: Math.min(csMe.id, csOther), user_b: Math.max(csMe.id, csOther), consenter_id: csMe.id, reason: clean(body.reason).slice(0, 100), created_at: csNow, expires_at: csExp, revoked_at: null, last_viewed_at: null, view_count: 0 };
      db.chatConsents.push(csRec);
      save(db);
      return { ok: true, id: csRec.id, expires_at: csExp };
    }
    var csvD = p.match(/^\/api\/messages\/(\d+)\/consent\/revoke$/);
    if (method === 'POST' && csvD) {
      var crOther = parseInt(csvD[1], 10);
      var crMe = currentUser(db, opt);
      if (!crMe) fail('请先登录', 401);
      var crA = Math.min(crMe.id, crOther), crB = Math.max(crMe.id, crOther);
      (db.chatConsents || []).forEach(function (c) { if (c.user_a === crA && c.user_b === crB && c.consenter_id === crMe.id && !c.revoked_at) c.revoked_at = nowIso(); });
      save(db);
      return { ok: true };
    }

    // ---------- 信箱通知（演示） ----------
    if (method === 'GET' && p === '/api/me/notifications') {
      var nfMe = currentUser(db, opt);
      if (!nfMe) fail('请先登录', 401);
      var nfFilter = clean(url.searchParams.get('filter'));
      var nfList = (db.notifications || []).filter(function (n) { return n.user_id === nfMe.id && (!nfFilter || nfFilter === 'all' || n.type === nfFilter); }).slice().sort(function (a, b) { return b.id - a.id; }).map(function (n) {
        var fu = n.from_user_id ? (db.users || []).find(function (x) { return x.id === n.from_user_id; }) : null;
        return { id: n.id, type: n.type, from_user_id: n.from_user_id, thread_id: n.thread_id, reply_id: n.reply_id, gift_id: n.gift_id || null, text: n.text, read_at: n.read_at, created_at: n.created_at, from_username: fu ? fu.username : '', from_nickname: fu ? (fu.nickname || '') : '', from_avatar: fu ? (fu.avatar || '') : '' };
      });
      return { list: nfList };
    }
    if (method === 'POST' && p === '/api/me/notifications/read') {
      var nrMe = currentUser(db, opt);
      if (!nrMe) fail('请先登录', 401);
      var nrId = parseInt(body.id, 10) || 0;
      (db.notifications || []).forEach(function (n) {
        if (n.user_id !== nrMe.id) return;
        if (nrId ? n.id === nrId : !n.read_at) n.read_at = nowIso();
      });
      save(db);
      return { ok: true };
    }
    if (method === 'GET' && p === '/api/me/inbox/count') {
      var icMe = currentUser(db, opt);
      if (!icMe) fail('未登录', 401);
      var icN = (db.notifications || []).filter(function (n) { return n.user_id === icMe.id && !n.read_at; }).length;
      var icM = (db.messages || []).filter(function (m) { return m.to_id === icMe.id && !m.read_at; }).length;
      return { notifications: icN, messages: icM, total: icN + icM };
    }

    // ---------- 皮肤系统 / 宠物系统（演示） ----------
    if (method === 'GET' && p === '/api/shop/items') {
      var siU = currentUser(db, opt);
      var ownedCodes = [];
      if (siU) {
        (db.userItems || []).forEach(function (ui) {
          if (ui.user_id !== siU.id) return;
          var it = (db.shopItems || []).find(function (x) { return x.id === ui.item_id; });
          if (it) ownedCodes.push(it.code);
        });
      }
      var siItems = (db.shopItems || []).filter(function (x) { return x.enabled; }).slice().sort(function (a, b) { return (a.kind === b.kind ? (a.sort - b.sort) : (a.kind < b.kind ? -1 : 1)); });
      return { items: siItems, owned: ownedCodes, pet: siU ? (siU.pet || 'xiaohei') : '', skin: siU ? (siU.skin || '') : '', points: siU ? (siU.points || 0) : 0 };
    }
    if (method === 'POST' && p === '/api/shop/buy') {
      var byMe = currentUser(db, opt);
      if (!byMe) fail('请先登录再兑换', 401);
      var byCode = clean(body.code).slice(0, 40);
      var byItem = (db.shopItems || []).find(function (x) { return x.code === byCode && x.enabled; });
      if (!byItem) fail('商品不存在或已下架', 404);
      if ((db.userItems || []).some(function (ui) { return ui.user_id === byMe.id && ui.item_id === byItem.id; })) fail('你已经拥有这个了', 409);
      var byPrice = Math.max(0, parseInt(byItem.price, 10) || 0);
      if ((byMe.points || 0) < byPrice) fail('积分不够，需要 ' + byPrice + ' 积分', 400);
      byMe.points = (byMe.points || 0) - byPrice;
      if (!db.userItems) db.userItems = [];
      db.userItems.push({ user_id: byMe.id, item_id: byItem.id, acquired_at: nowIso() });
      if (byPrice > 0) db.pointLogs.push({ id: db.seq.pointLog++, user_id: byMe.id, delta: -byPrice, reason: '兑换' + (byItem.kind === 'pet' ? '宠物' : '皮肤') + '「' + byItem.name + '」', created_at: nowIso() });
      save(db);
      return { ok: true, code: byItem.code, points: byMe.points };
    }
    if (method === 'POST' && p === '/api/me/pet') {
      var ptU = currentUser(db, opt);
      if (!ptU) fail('请先登录', 401);
      var petKey = clean(body.pet);
      var PET_ITEM_MAP = { cockatiel: 'pet_cockatiel', cat: 'pet_cat', turtle: 'pet_turtle', fox: 'pet_fox', shiba: 'pet_shiba', fish: 'pet_fish' };
      if (['xiaohei', 'cockatiel', 'cat', 'turtle', 'fox', 'shiba', 'fish'].indexOf(petKey) === -1) fail('没有这只宠物', 400);
      if (petKey !== 'xiaohei') {
        var pcode = PET_ITEM_MAP[petKey];
        var pitem = (db.shopItems || []).find(function (x) { return x.code === pcode; });
        var pown = pitem && (db.userItems || []).some(function (ui) { return ui.user_id === ptU.id && ui.item_id === pitem.id; });
        if (!pown) fail('还没有解锁这只宠物，先到「积分中心 → 宠物系统」兑换吧', 403);
      }
      ptU.pet = petKey;
      save(db);
      return { ok: true, pet: petKey };
    }
    if (method === 'POST' && p === '/api/me/skin') {
      var skU = currentUser(db, opt);
      if (!skU) fail('请先登录', 401);
      var skKey = clean(body.skin);
      var SKIN_ITEM_MAP = { sakura: 'skin_sakura', mint: 'skin_mint', sea: 'skin_sea', sunset: 'skin_sunset', grape: 'skin_grape', latte: 'skin_latte', forest: 'skin_forest', mono: 'skin_mono', gold: 'skin_gold' };
      if (['light', 'dark', 'sakura', 'mint', 'sea', 'sunset', 'grape', 'latte', 'forest', 'mono', 'gold'].indexOf(skKey) === -1) fail('没有这个皮肤', 400);
      var savedSkin = (skKey === 'light' || skKey === 'dark') ? '' : skKey;
      if (savedSkin) {
        var scode = SKIN_ITEM_MAP[skKey];
        var sitem = (db.shopItems || []).find(function (x) { return x.code === scode; });
        var sown = sitem && (db.userItems || []).some(function (ui) { return ui.user_id === skU.id && ui.item_id === sitem.id; });
        if (!sown) fail('还没有解锁这款皮肤，先到「积分中心 → 皮肤系统」兑换吧', 403);
      }
      skU.skin = savedSkin;
      save(db);
      return { ok: true, skin: skKey };
    }

    // ---------- 积分与签到（演示） ----------
    if (method === 'GET' && p === '/api/me/points') {
      var ptMe = currentUser(db, opt);
      if (!ptMe) fail('未登录', 401);
      var todayS = cnDateStr(0), yestS = cnDateStr(-1);
      var mySigns = (db.signins || []).filter(function (s) { return s.user_id === ptMe.id; }).sort(function (a, b) { return String(b.sign_date).localeCompare(String(a.sign_date)); });
      var lastS = mySigns[0] || null;
      var signedToday = !!(lastS && lastS.sign_date === todayS);
      var streakS = 0;
      if (lastS && (lastS.sign_date === todayS || lastS.sign_date === yestS)) streakS = lastS.streak || 1;
      var nextStreakS = signedToday ? streakS : ((lastS && lastS.sign_date === yestS) ? streakS + 1 : 1);
      var nextRewardS = demoPointsCfg(db).signBase + (nextStreakS - 1) * demoPointsCfg(db).signStreakStep;
      if (demoPointsCfg(db).signStreakMax > 0) nextRewardS = Math.min(demoPointsCfg(db).signStreakMax, nextRewardS);
      if (nextRewardS < 0) nextRewardS = 0;
      var myReqs = (db.titleRequests || []).filter(function (r) { return r.user_id === ptMe.id; }).sort(function (a, b) { return b.id - a.id; });
      var pendReq = myReqs.filter(function (r) { return r.status === 'pending'; })[0] || null;
      return {
        points: ptMe.points || 0, signed_today: signedToday, streak: streakS, next_streak: nextStreakS, next_reward: nextRewardS,
        current_title: ptMe.title || '',
        config: { intro: demoPointsCfg(db).intro, signBase: demoPointsCfg(db).signBase, signStreakStep: demoPointsCfg(db).signStreakStep, signStreakMax: demoPointsCfg(db).signStreakMax, titleCost: demoPointsCfg(db).titleCost, titleMin: demoPointsCfg(db).titleMin, titleMax: demoPointsCfg(db).titleMax, titleRefundOnReject: demoPointsCfg(db).titleRefundOnReject },
        pending_request: pendReq ? { id: pendReq.id, title: pendReq.title, cost: pendReq.cost, created_at: pendReq.created_at } : null,
        requests: myReqs.slice(0, 10)
      };
    }
    if (method === 'POST' && p === '/api/me/signin') {
      var sgMe = currentUser(db, opt);
      if (!sgMe) fail('请先登录再签到', 401);
      var sgToday = cnDateStr(0), sgYest = cnDateStr(-1);
      if ((db.signins || []).some(function (s) { return s.user_id === sgMe.id && s.sign_date === sgToday; })) fail('今天已经签到过了，明天再来～', 409);
      var sgLast = (db.signins || []).filter(function (s) { return s.user_id === sgMe.id; }).sort(function (a, b) { return String(b.sign_date).localeCompare(String(a.sign_date)); })[0] || null;
      var sgStreak = (sgLast && sgLast.sign_date === sgYest) ? ((sgLast.streak || 1) + 1) : 1;
      var sgReward = demoPointsCfg(db).signBase + (sgStreak - 1) * demoPointsCfg(db).signStreakStep;
      if (demoPointsCfg(db).signStreakMax > 0) sgReward = Math.min(demoPointsCfg(db).signStreakMax, sgReward);
      if (sgReward < 0) sgReward = 0;
      if (!db.signins) db.signins = [];
      db.signins.push({ user_id: sgMe.id, sign_date: sgToday, reward: sgReward, streak: sgStreak, created_at: nowIso() });
      sgMe.points = (sgMe.points || 0) + sgReward;
      db.pointLogs.push({ id: db.seq.pointLog++, user_id: sgMe.id, delta: sgReward, reason: '每日签到（连续 ' + sgStreak + ' 天）', created_at: nowIso() });
      save(db);
      return { ok: true, reward: sgReward, streak: sgStreak, points: sgMe.points };
    }
    if (method === 'GET' && p === '/api/me/point-logs') {
      var plMe = currentUser(db, opt);
      if (!plMe) fail('未登录', 401);
      return { list: (db.pointLogs || []).filter(function (x) { return x.user_id === plMe.id; }).sort(function (a, b) { return b.id - a.id; }).slice(0, 100) };
    }
    if (method === 'POST' && p === '/api/me/title-request') {
      var tqMe = currentUser(db, opt);
      if (!tqMe) fail('请先登录', 401);
      var tqTitle = clean(body.title).replace(/\s+/g, '');
      if (tqTitle.length < demoPointsCfg(db).titleMin || tqTitle.length > demoPointsCfg(db).titleMax) fail('称号要 ' + demoPointsCfg(db).titleMin + '～' + demoPointsCfg(db).titleMax + ' 个字，不能带空格', 400);
      if (!/^[A-Za-z0-9_\u4e00-\u9fa5]+$/.test(tqTitle)) fail('称号只能用中文、字母、数字、下划线', 400);
      if (/^(无主|管理员|站长|版主|官方|系统|admin|administrator|system)$/i.test(tqTitle) || /(管理员|站长|版主|无主)/.test(tqTitle)) fail('这个称号不能用，换一个吧', 400);
      if (containsLink(tqTitle) || BANNED.some(function (w) { return tqTitle.indexOf(w) !== -1; })) fail('称号包含不允许的内容', 400);
      if ((db.titleRequests || []).some(function (r) { return r.user_id === tqMe.id && r.status === 'pending'; })) fail('你已有一个称号申请正在审核中，请等待处理', 409);
      if (demoPointsCfg(db).titleCooldownDays > 0) {
        var lr = (db.titleRequests || []).filter(function (r) { return r.user_id === tqMe.id; }).sort(function (a, b) { return b.id - a.id; })[0];
        if (lr && lr.created_at && Date.now() < new Date(lr.created_at).getTime() + demoPointsCfg(db).titleCooldownDays * 86400000) fail('两次称号申请需间隔 ' + demoPointsCfg(db).titleCooldownDays + ' 天，请稍后再试', 429);
      }
      if ((tqMe.points || 0) < demoPointsCfg(db).titleCost) fail('积分不够，需要 ' + demoPointsCfg(db).titleCost + ' 积分，你当前有 ' + (tqMe.points || 0) + ' 积分', 400);
      tqMe.points = (tqMe.points || 0) - demoPointsCfg(db).titleCost;
      if (!db.titleRequests) db.titleRequests = [];
      var tqNow = nowIso();
      db.titleRequests.push({ id: db.seq.titleReq++, user_id: tqMe.id, title: tqTitle, cost: demoPointsCfg(db).titleCost, status: 'pending', reason: '', created_at: tqNow, handled_at: null, handled_by: null });
      db.pointLogs.push({ id: db.seq.pointLog++, user_id: tqMe.id, delta: -demoPointsCfg(db).titleCost, reason: '申请自定义称号「' + tqTitle + '」', created_at: tqNow });
      save(db);
      return { ok: true, message: '已提交称号申请，等待管理员审核' };
    }

    // ---------- 侵权 / 违法不良信息举报（公开提交，演示） ----------
    if (method === 'POST' && p === '/api/complaints') {
      var ctype = clean(body.type).slice(0, 20) || '其他';
      if (['侵权投诉', '违法不良信息', '隐私泄露', '其他'].indexOf(ctype) === -1) fail('举报类型不对', 400);
      var ccap = db.captchas && db.captchas[body.captchaId];
      if (ccap) delete db.captchas[body.captchaId];
      if (!ccap || ccap.expires < nowIso() || String(ccap.answer).toUpperCase() !== clean(body.captchaCode).toUpperCase()) fail('图形验证码错误或已过期，请点击图片换一张重试', 400);
      var ctarget = clean(body.target).slice(0, 300), cdesc = clean(body.description).slice(0, 1000), ccontact = clean(body.contact).slice(0, 100);
      if (!ctarget) fail('请填写涉及的帖子链接、标题或用户', 400);
      if (cdesc.length < 5) fail('请把情况写清楚一些（至少 5 个字）', 400);
      var crecent = (db.complaints || []).filter(function (c) { return Date.now() - new Date(c.created_at).getTime() < 86400000; }).length;
      if (crecent >= 10) fail('今天提交的举报太多了，请明天再试', 429);
      if (!db.complaints) db.complaints = [];
      var cid = db.complaints.length ? (db.complaints[db.complaints.length - 1].id + 1) : 1;
      db.complaints.push({ id: cid, type: ctype, target: ctarget, description: cdesc, contact: ccontact, ip_hash: IPH, status: 0, created_at: nowIso(), handled_at: null });
      save(db);
      return { ok: true, id: cid };
    }

    // ---------- 我的礼包 / 兑换码（演示） ----------
    function demoGrantGift(db, gift, userId) {
      var gotItem = null, note = '';
      var u = (db.users || []).find(function (x) { return x.id === userId; });
      if (!u) return { gotItem: null, note: '' };
      if (gift.points > 0) {
        u.points = (u.points || 0) + gift.points;
        db.pointLogs.push({ id: db.seq.pointLog++, user_id: userId, delta: gift.points, reason: '礼包「' + (gift.title || '礼包') + '」', created_at: nowIso() });
      }
      if (gift.item_id) {
        var it = (db.shopItems || []).find(function (x) { return x.id === gift.item_id; });
        if (it) {
          var own = (db.userItems || []).some(function (ui) { return ui.user_id === userId && ui.item_id === it.id; });
          if (!own) { db.userItems.push({ user_id: userId, item_id: it.id, acquired_at: nowIso() }); gotItem = it; }
          else note = '（已拥有「' + it.name + '」，未重复发放）';
        }
      }
      return { gotItem: gotItem, note: note };
    }
    if (method === 'GET' && p === '/api/me/gifts') {
      var gmU = currentUser(db, opt);
      if (!gmU) fail('未登录', 401);
      var gmList = (db.giftPacks || []).filter(function (g) { return g.user_id === gmU.id && g.status === 'pending'; }).sort(function (a, b) { return b.id - a.id; }).map(function (g) {
        var it = g.item_id ? (db.shopItems || []).find(function (x) { return x.id === g.item_id; }) : null;
        return { id: g.id, title: g.title, points: g.points, status: g.status, created_at: g.created_at, item_name: it ? it.name : '', item_kind: it ? it.kind : '', item_code: it ? it.code : '' };
      });
      return { list: gmList };
    }
    var gclD = p.match(/^\/api\/me\/gifts\/(\d+)\/claim$/);
    if (method === 'POST' && gclD) {
      var gcMe = currentUser(db, opt);
      if (!gcMe) fail('请先登录再领取', 401);
      var gcId = parseInt(gclD[1], 10);
      var gcGift = (db.giftPacks || []).find(function (g) { return g.id === gcId && g.user_id === gcMe.id; });
      if (!gcGift) fail('礼包不存在', 404);
      if (gcGift.status !== 'pending') fail('这个礼包已经领取过了', 409);
      gcGift.status = 'claimed'; gcGift.claimed_at = nowIso();
      var gcRes = demoGrantGift(db, gcGift, gcMe.id);
      (db.notifications || []).forEach(function (n) { if (n.user_id === gcMe.id && n.gift_id === gcId && !n.read_at) n.read_at = nowIso(); });
      save(db);
      return { ok: true, title: gcGift.title, points: gcMe.points || 0, got_item: gcRes.gotItem ? gcRes.gotItem.name : '', note: gcRes.note };
    }
    if (method === 'POST' && p === '/api/me/gifts/redeem') {
      var grMe = currentUser(db, opt);
      if (!grMe) fail('请先登录再兑换', 401);
      var grCode = clean(body.code).toUpperCase().replace(/\s+/g, '');
      if (!grCode) fail('请输入兑换码', 400);
      var grGift = (db.giftPacks || []).find(function (g) { return g.code === grCode && !g.user_id; });
      if (!grGift) fail('兑换码不存在，请检查有没有输错', 404);
      if (grGift.status !== 'unused') fail('这个兑换码已经被使用过了', 409);
      if (grGift.item_id && (db.userItems || []).some(function (ui) { return ui.user_id === grMe.id && ui.item_id === grGift.item_id; })) fail('你已经拥有礼包中的商品了，无需重复兑换（未消耗兑换码）', 400);
      grGift.status = 'used'; grGift.used_by = grMe.id; grGift.claimed_at = nowIso();
      var grRes = demoGrantGift(db, grGift, grMe.id);
      save(db);
      return { ok: true, title: grGift.title, points: grMe.points || 0, got_item: grRes.gotItem ? grRes.gotItem.name : '', note: grRes.note };
    }

    if (p.indexOf('/api/admin/') === 0) checkAdmin(db, opt);

    // ---------- 管理员礼包 / 调价（演示） ----------
    if (method === 'GET' && p === '/api/admin/gifts') {
      var agList = (db.giftPacks || []).slice().sort(function (a, b) { return b.id - a.id; }).map(function (g) {
        var tu = g.user_id ? (db.users || []).find(function (x) { return x.id === g.user_id; }) : null;
        var it = g.item_id ? (db.shopItems || []).find(function (x) { return x.id === g.item_id; }) : null;
        return Object.assign({}, g, { target_username: tu ? tu.username : '', target_nickname: tu ? (tu.nickname || '') : '', item_name: it ? it.name : '', item_kind: it ? it.kind : '' });
      });
      return { list: agList };
    }
    if (method === 'POST' && p === '/api/admin/gifts/send') {
      var asTitle = clean(body.title).slice(0, 30) || '礼包';
      var asPoints = Math.max(0, parseInt(body.points, 10) || 0);
      if (asPoints > 1000000) fail('积分太多啦', 400);
      var asItem = clean(body.itemCode) ? (db.shopItems || []).find(function (x) { return x.code === clean(body.itemCode); }) : null;
      if (clean(body.itemCode) && !asItem) fail('附加商品不存在', 400);
      if (asPoints <= 0 && !asItem) fail('礼包至少要包含积分或一件商品', 400);
      var asName = clean(body.username).replace(/\s+/g, '');
      var asTarget = asName ? (db.users || []).find(function (x) { return x.username === asName; }) : null;
      if (!asTarget) fail('找不到用户「' + asName + '」', 404);
      var asParts = []; if (asPoints > 0) asParts.push(asPoints + ' 积分'); if (asItem) asParts.push('「' + asItem.name + '」');
      var asGift = { id: db.seq.gift++, title: asTitle, points: asPoints, item_id: asItem ? asItem.id : null, code: null, user_id: asTarget.id, status: 'pending', created_at: nowIso(), claimed_at: null, used_by: null, created_by: null };
      if (!db.giftPacks) db.giftPacks = [];
      db.giftPacks.push(asGift);
      addDemoNotif(db, asTarget.id, 'gift', { gift_id: asGift.id, text: '🎁 管理员送你礼包「' + asTitle + '」：' + asParts.join(' + ') + '，点我领取' });
      demoLog(db, opt, 'gift_send', 'gift#' + asGift.id + ' -> ' + asTarget.username + ' ' + asParts.join('+'));
      save(db);
      return { ok: true, id: asGift.id };
    }
    if (method === 'POST' && p === '/api/admin/gifts/codes') {
      var acTitle = clean(body.title).slice(0, 30) || '礼包';
      var acPoints = Math.max(0, parseInt(body.points, 10) || 0);
      var acCount = Math.min(50, Math.max(1, parseInt(body.count, 10) || 1));
      var acItem = clean(body.itemCode) ? (db.shopItems || []).find(function (x) { return x.code === clean(body.itemCode); }) : null;
      if (clean(body.itemCode) && !acItem) fail('附加商品不存在', 400);
      if (acPoints <= 0 && !acItem) fail('礼包至少要包含积分或一件商品', 400);
      var acCodes = [];
      function demoRandCode() {
        var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
        for (var i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
        return 'WF-' + s.slice(0, 4) + '-' + s.slice(4);
      }
      for (var ci = 0; ci < acCount; ci++) {
        var codeV = demoRandCode();
        while ((db.giftPacks || []).some(function (g) { return g.code === codeV; })) codeV = demoRandCode();
        db.giftPacks.push({ id: db.seq.gift++, title: acTitle, points: acPoints, item_id: acItem ? acItem.id : null, code: codeV, user_id: null, status: 'unused', created_at: nowIso(), claimed_at: null, used_by: null, created_by: null });
        acCodes.push(codeV);
      }
      demoLog(db, opt, 'gift_codes', 'count=' + acCodes.length + ' points=' + acPoints);
      save(db);
      return { ok: true, codes: acCodes };
    }
    if (method === 'POST' && p === '/api/admin/shop/price') {
      var apCode = clean(body.code).slice(0, 40);
      var apPrice = parseInt(body.price, 10);
      if (!apCode || !isFinite(apPrice) || apPrice < 0 || apPrice > 1000000) fail('价格要填 0～1000000 的整数', 400);
      var apItem = (db.shopItems || []).find(function (x) { return x.code === apCode; });
      if (!apItem) fail('商品不存在', 404);
      var oldP = apItem.price; apItem.price = apPrice;
      demoLog(db, opt, 'shop_price', apCode + ' ' + oldP + ' -> ' + apPrice);
      save(db);
      return { ok: true, code: apCode, price: apPrice };
    }

    if (method === 'GET' && p === '/api/admin/title-requests') {
      var trl = (db.titleRequests || []).slice().sort(function (a, b) {
        var pa = a.status === 'pending' ? 0 : 1, pb = b.status === 'pending' ? 0 : 1;
        return (pa - pb) || (b.id - a.id);
      }).map(function (r) {
        var u = (db.users || []).find(function (x) { return x.id === r.user_id; }) || {};
        return Object.assign({ username: u.username || '', nickname: u.nickname || '', current_title: u.title || '' }, r);
      });
      return { list: trl };
    }
    var trApD = p.match(/^\/api\/admin\/title-request\/(\d+)\/approve$/);
    if (method === 'POST' && trApD) {
      var trAId = parseInt(trApD[1], 10);
      var trA = (db.titleRequests || []).find(function (r) { return r.id === trAId; });
      if (!trA) fail('申请不存在', 404);
      if (trA.status !== 'pending') fail('该申请已处理过了', 400);
      var trATitle = clean(body.title || trA.title).replace(/\s+/g, '').slice(0, 12);
      if (!trATitle) fail('称号不能为空', 400);
      var trAUser = (db.users || []).find(function (u) { return u.id === trA.user_id; });
      if (!trAUser) fail('用户不存在', 404);
      trA.status = 'approved'; trA.title = trATitle; trA.reason = clean(body.reason).slice(0, 100); trA.handled_at = nowIso();
      trAUser.title = trATitle;
      demoLog(db, opt, 'title_approve', 'req#' + trAId + ' user#' + trA.user_id + ' title=' + trATitle);
      save(db);
      return { ok: true, title: trATitle };
    }
    var trRjD = p.match(/^\/api\/admin\/title-request\/(\d+)\/reject$/);
    if (method === 'POST' && trRjD) {
      var trRId = parseInt(trRjD[1], 10);
      var trR = (db.titleRequests || []).find(function (r) { return r.id === trRId; });
      if (!trR) fail('申请不存在', 404);
      if (trR.status !== 'pending') fail('该申请已处理过了', 400);
      var trRReason = clean(body.reason).slice(0, 100) || '不符合要求';
      trR.status = 'rejected'; trR.reason = trRReason; trR.handled_at = nowIso();
      if (demoPointsCfg(db).titleRefundOnReject) {
        var trRUser = (db.users || []).find(function (u) { return u.id === trR.user_id; });
        if (trRUser) trRUser.points = (trRUser.points || 0) + (trR.cost || 0);
        db.pointLogs.push({ id: db.seq.pointLog++, user_id: trR.user_id, delta: trR.cost || 0, reason: '称号申请被驳回退款（' + trRReason + '）', created_at: nowIso() });
      }
      demoLog(db, opt, 'title_reject', 'req#' + trRId + ' reason=' + trRReason);
      save(db);
      return { ok: true };
    }

    if (method === 'GET' && p === '/api/admin/complaints') {
      var acpl = (db.complaints || []).slice().sort(function (a, b) { return (a.status - b.status) || (b.id - a.id); });
      return { list: acpl };
    }
    var cphm = p.match(/^\/api\/admin\/complaint\/(\d+)\/handled$/);
    if (method === 'POST' && cphm) {
      var cphId = parseInt(cphm[1], 10);
      var cph = (db.complaints || []).find(function (c) { return c.id === cphId; });
      if (cph) { cph.status = 1; cph.handled_at = nowIso(); demoLog(db, opt, 'complaint_handled', 'complaint#' + cphId); save(db); }
      return { ok: true };
    }
    if (method === 'GET' && p === '/api/admin/security-logs') {
      return { list: (db.securityLogs || []).slice().reverse() };
    }

    // ---------- 管理员调取私聊记录（演示）----------
    if (method === 'GET' && p === '/api/admin/chat-consents') {
      var acList = (db.chatConsents || []).slice().sort(function (a, b) { return b.id - a.id; }).map(function (c) {
        function uname(id) { var u = (db.users || []).find(function (x) { return x.id === id; }) || {}; return u; }
        var ua = uname(c.user_a), ub = uname(c.user_b), uc = uname(c.consenter_id);
        return Object.assign({}, c, { a_username: ua.username || '', a_nickname: ua.nickname || '', b_username: ub.username || '', b_nickname: ub.nickname || '', consenter_username: uc.username || '', consenter_nickname: uc.nickname || '' });
      });
      return { list: acList };
    }
    if (method === 'GET' && p === '/api/admin/chat-log') {
      var acId = parseInt(url.searchParams.get('consentId') || '0', 10);
      var acC = (db.chatConsents || []).find(function (c) { return c.id === acId; });
      if (!acC) fail('同意记录不存在', 404);
      if (acC.revoked_at) fail('该同意已被撤回，无法调取', 403);
      if (!acC.expires_at || acC.expires_at <= nowIso()) fail('该同意已过期，无法调取', 403);
      var acMsgs = (db.messages || []).filter(function (m) { return (m.from_id === acC.user_a && m.to_id === acC.user_b) || (m.from_id === acC.user_b && m.to_id === acC.user_a); }).sort(function (a, b) { return a.id - b.id; });
      acC.last_viewed_at = nowIso(); acC.view_count = (acC.view_count || 0) + 1;
      demoLog(db, opt, 'chat_log_view', 'consent#' + acC.id + ' msgs=' + acMsgs.length);
      save(db);
      return { consent: acC, user_a: (db.users || []).find(function (x) { return x.id === acC.user_a; }), user_b: (db.users || []).find(function (x) { return x.id === acC.user_b; }), messages: acMsgs };
    }

    var bgm = p.match(/^\/api\/admin\/thread\/(\d+)\/bg$/);
    if (method === 'POST' && bgm) {
      var bgTid = parseInt(bgm[1], 10);
      var bgColor = clean(body.color);
      if (bgColor && !/^#[0-9a-fA-F]{6}$/.test(bgColor)) fail('颜色格式要像 #FFE9DC', 400);
      var bgT = (db.threads || []).find(function (x) { return x.id === bgTid; });
      if (!bgT) fail('帖子不存在', 404);
      bgT.bg_color = bgColor;
      save(db);
      return { ok: true, bg_color: bgColor };
    }
    var pgm = p.match(/^\/api\/admin\/thread\/(\d+)\/purge$/);
    if (method === 'POST' && pgm) {
      var pgTid = parseInt(pgm[1], 10);
      var pgT = (db.threads || []).find(function (x) { return x.id === pgTid; });
      if (!pgT) fail('帖子不存在', 404);
      if (pgT.status !== 'deleted') fail('请先删除帖子，再彻底删除', 400);
      if (clean(body.confirm) !== '彻底删除') fail('需要输入「彻底删除」确认', 400);
      var pgRids = (db.replies || []).filter(function (r) { return r.thread_id === pgTid; }).map(function (r) { return r.id; });
      db.threads = (db.threads || []).filter(function (x) { return x.id !== pgTid; });
      db.replies = (db.replies || []).filter(function (r) { return r.thread_id !== pgTid; });
      db.likes = (db.likes || []).filter(function (l) { return l.thread_id !== pgTid; });
      var pgPids = (db.polls || []).filter(function (p) { return p.thread_id === pgTid; }).map(function (p) { return p.id; });
      db.polls = (db.polls || []).filter(function (p) { return p.thread_id !== pgTid; });
      db.pollOptions = (db.pollOptions || []).filter(function (o) { return pgPids.indexOf(o.poll_id) === -1; });
      db.pollVotes = (db.pollVotes || []).filter(function (v) { return pgPids.indexOf(v.poll_id) === -1; });
      db.reports = (db.reports || []).filter(function (r) {
        if (r.target_type === 'thread' && r.target_id === pgTid) return false;
        if (r.target_type === 'reply' && pgRids.indexOf(r.target_id) !== -1) return false;
        return true;
      });
      save(db);
      return { ok: true };
    }
    if (method === 'GET' && p === '/api/admin/tags') {
      return { list: (db.tags || TAGS).map(function (name) { return { name: name, post_count: (db.threads || []).filter(function (t) { return t.tag === name; }).length }; }) };
    }
    if (method === 'POST' && p === '/api/admin/tags') {
      var ntName = clean(body.name).slice(0, 8);
      if (!ntName || /[\s\/\\]/.test(ntName) || containsLink(ntName)) fail('分区名要 1～8 个字，不能带空格或链接', 400);
      if (!db.tags) db.tags = TAGS.slice();
      if (db.tags.length >= 30) fail('分区最多 30 个', 400);
      if (db.tags.indexOf(ntName) !== -1) fail('这个分区已经有了', 409);
      db.tags.push(ntName);
      save(db);
      return { ok: true };
    }
    if (method === 'POST' && p === '/api/admin/tags/delete') {
      var dtName = clean(body.name);
      if (dtName === '闲聊' || dtName === '投票') fail('「闲聊」和「投票」不能删除', 400);
      db.tags = (db.tags || TAGS).filter(function (x) { return x !== dtName; });
      save(db);
      return { ok: true };
    }

    if (method === 'GET' && p === '/api/admin/users') {
      var ulist = (db.users || []).map(function (u) {
        var dvs = (db.devices || []).filter(function (d) { return d.user_id === u.id; }).sort(function (a, b) { return String(b.last_seen).localeCompare(String(a.last_seen)); });
        return {
          id: u.id, username: u.username, nickname: u.nickname || '', role: u.role || 'user', title: u.title || '', bio: u.bio || '', device_lock: u.device_lock ? 1 : 0,
          has_avatar: u.avatar ? 1 : 0, avatar_size: u.avatar ? u.avatar.length : 0, created_at: u.created_at,
          thread_count: (db.threads || []).filter(function (t) { return t.user_id === u.id; }).length,
          reply_count: (db.replies || []).filter(function (r) { return r.user_id === u.id && r.status === 'visible'; }).length,
          device_count: dvs.length,
          last_seen: dvs.length ? dvs[0].last_seen : null,
          last_device: dvs.length ? dvs[0].label : null
        };
      });
      return { list: ulist };
    }
    var umm = p.match(/^\/api\/admin\/user\/(\d+)\/role$/);
    if (method === 'POST' && umm) {
      var uidR = parseInt(umm[1], 10);
      var roleV = clean(body.role);
      if (['admin', 'user'].indexOf(roleV) === -1) fail('参数不对', 400);
      var tu = (db.users || []).find(function (x) { return x.id === uidR; });
      if (!tu) fail('账号不存在', 404);
      var meU = currentUser(db, opt);
      if (roleV === 'user' && meU && meU.id === uidR) fail('不能取消自己的管理员身份', 400);
      var wasAdmin = tu.role === 'admin';
      tu.role = roleV;
      if (roleV === 'user') tu.title = '';
      if (roleV === 'admin' && !wasAdmin && demoPointsCfg(db).adminPoints > 0) {
        tu.points = (tu.points || 0) + demoPointsCfg(db).adminPoints;
        db.pointLogs.push({ id: db.seq.pointLog++, user_id: tu.id, delta: demoPointsCfg(db).adminPoints, reason: '管理员初始积分', created_at: nowIso() });
      }
      save(db);
      return { ok: true };
    }
    var umt = p.match(/^\/api\/admin\/user\/(\d+)\/title$/);
    if (method === 'POST' && umt) {
      var uidT = parseInt(umt[1], 10);
      var ttu = (db.users || []).find(function (x) { return x.id === uidT; });
      if (!ttu) fail('账号不存在', 404);
      ttu.title = clean(body.title).slice(0, 12);
      save(db);
      return { ok: true };
    }

    var kkm = p.match(/^\/api\/admin\/user\/(\d+)\/kick$/);
    if (method === 'POST' && kkm) {
      var kUid = parseInt(kkm[1], 10);
      if (clean(body.adminKey) !== ADMIN) fail('管理员密钥不对', 403);
      var kT = (db.users || []).find(function (x) { return x.id === kUid; });
      if (!kT) fail('账号不存在', 404);
      var kMe = currentUser(db, opt);
      if (kMe && kMe.id === kUid) fail('不能强制注销当前登录的账号，请换一个管理员账号操作', 400);
      var kRemoved = 0;
      Object.keys(db.sessions || {}).forEach(function (tk) {
        if (db.sessions[tk] === kUid) { delete db.sessions[tk]; kRemoved++; }
      });
      save(db);
      return { ok: true, removed: kRemoved };
    }

    var pum = p.match(/^\/api\/admin\/user\/(\d+)\/purge$/);
    if (method === 'POST' && pum) {
      var pUid = parseInt(pum[1], 10);
      if (clean(body.adminKey) !== ADMIN) fail('管理员密钥不对', 403);
      if (clean(body.confirm) !== '彻底注销') fail('需要输入「彻底注销」确认', 400);
      var pT = (db.users || []).find(function (x) { return x.id === pUid; });
      if (!pT) fail('账号不存在', 404);
      var pMe = currentUser(db, opt);
      if (pMe && pMe.id === pUid) fail('不能彻底注销当前登录的账号，请换一个管理员账号操作', 400);
      // 帖子保留：改为隐藏、作者变「无主」；回复保留并匿名
      var pThreads = 0, pReplies = 0;
      (db.threads || []).forEach(function (t) {
        if (t.user_id === pUid) {
          t.status = 'hidden'; t.user_id = null; t.nickname = '无主'; t.pinned = 0; t.featured = 0;
          pThreads++;
        }
      });
      (db.replies || []).forEach(function (r) {
        if (r.user_id === pUid) { r.user_id = null; r.nickname = '无主'; pReplies++; }
      });
      db.favorites = (db.favorites || []).filter(function (f) { return f.user_id !== pUid; });
      db.signins = (db.signins || []).filter(function (s) { return s.user_id !== pUid; });
      db.pointLogs = (db.pointLogs || []).filter(function (l) { return l.user_id !== pUid; });
      db.titleRequests = (db.titleRequests || []).filter(function (r) { return r.user_id !== pUid; });
      db.userItems = (db.userItems || []).filter(function (i) { return i.user_id !== pUid; });
      db.blocks = (db.blocks || []).filter(function (b) { return b.blocker_id !== pUid && b.blocked_id !== pUid; });
      db.messages = (db.messages || []).filter(function (m) { return m.from_id !== pUid && m.to_id !== pUid; });
      db.chatConsents = (db.chatConsents || []).filter(function (c) { return c.user_a !== pUid && c.user_b !== pUid; });
      db.notifications = (db.notifications || []).filter(function (n) { return n.user_id !== pUid && n.from_user_id !== pUid; });
      db.allowedDevices = (db.allowedDevices || []).filter(function (a) { return a.user_id !== pUid; });
      db.devices = (db.devices || []).filter(function (d) { return d.user_id !== pUid; });
      Object.keys(db.sessions || {}).forEach(function (tk) { if (db.sessions[tk] === pUid) delete db.sessions[tk]; });
      db.users = (db.users || []).filter(function (x) { return x.id !== pUid; });
      save(db);
      return { ok: true, threads: pThreads, replies: pReplies };
    }

    var udm = p.match(/^\/api\/admin\/user\/(\d+)\/detail$/);
    if (method === 'GET' && udm) {
      var duid = parseInt(udm[1], 10);
      var duu = (db.users || []).find(function (x) { return x.id === duid; });
      if (!duu) fail('账号不存在', 404);
      var alD = (db.allowedDevices || []).filter(function (a) { return a.user_id === duid; });
      var allowD = {};
      alD.forEach(function (a) { allowD[a.device_id] = 1; });
      var ddev = (db.devices || []).filter(function (d) { return d.user_id === duid; }).sort(function (a, b) { return String(b.last_seen).localeCompare(String(a.last_seen)); }).map(function (d) {
        return { device_id: d.device_id, label: d.label, user_agent: d.user_agent || '', first_seen: d.first_seen, last_seen: d.last_seen, login_count: d.login_count || 0, allowed: !!allowD[d.device_id] };
      });
      return {
        user: { id: duu.id, username: duu.username, nickname: duu.nickname || '', role: duu.role || 'user', title: duu.title || '', avatar: duu.avatar || '', bio: duu.bio || '', device_lock: duu.device_lock ? 1 : 0, created_at: duu.created_at },
        allowed: alD, devices: ddev, attempts: [], logs: []
      };
    }

    // ----- 按账号控制设备锁（演示）-----
    var dlkm = p.match(/^\/api\/admin\/user\/(\d+)\/device-lock$/);
    if (method === 'POST' && dlkm) {
      var dlUid = parseInt(dlkm[1], 10);
      var dlT = (db.users || []).find(function (x) { return x.id === dlUid; });
      if (!dlT) fail('账号不存在', 404);
      var dlEn = Number(body.enabled) ? 1 : 0;
      dlT.device_lock = dlEn;
      if (dlEn) {
        if (!db.allowedDevices) db.allowedDevices = [];
        if (!db.allowedDevices.some(function (a) { return a.user_id === dlUid; })) {
          var lastD = (db.devices || []).filter(function (d) { return d.user_id === dlUid; }).sort(function (a, b) { return String(b.last_seen).localeCompare(String(a.last_seen)); })[0];
          if (lastD) db.allowedDevices.push({ user_id: dlUid, device_id: lastD.device_id, label: lastD.label || '未知设备', added_at: nowIso() });
        }
      }
      save(db);
      return { ok: true, device_lock: dlEn };
    }
    var adAddM = p.match(/^\/api\/admin\/user\/(\d+)\/devices\/add$/);
    if (method === 'POST' && adAddM) {
      var adUid = parseInt(adAddM[1], 10);
      var adId = clean(body.deviceId).slice(0, 64);
      if (!adId) fail('设备编号不对', 400);
      if (!db.allowedDevices) db.allowedDevices = [];
      if (!db.allowedDevices.some(function (a) { return a.user_id === adUid && a.device_id === adId; })) {
        db.allowedDevices.push({ user_id: adUid, device_id: adId, label: clean(body.label).slice(0, 40) || '未命名设备', added_at: nowIso() });
      }
      save(db);
      return { ok: true };
    }
    var adRmM = p.match(/^\/api\/admin\/user\/(\d+)\/devices\/remove$/);
    if (method === 'POST' && adRmM) {
      var adRUid = parseInt(adRmM[1], 10);
      var adRId = clean(body.deviceId).slice(0, 64);
      db.allowedDevices = (db.allowedDevices || []).filter(function (a) { return !(a.user_id === adRUid && a.device_id === adRId); });
      save(db);
      return { ok: true };
    }

    // ----- 投票（演示）-----
    if (method === 'POST' && p === '/api/admin/polls') {
      var pme0 = currentUser(db, opt);
      if (!pme0) fail('请用管理员账号登录后再发起投票', 401);
      var pTitle = clean(body.title).slice(0, 60);
      var pDesc = clean(body.description).slice(0, 500);
      if (pTitle.length < 2) fail('投票标题至少 2 个字', 400);
      var pOpts = (Array.isArray(body.options) ? body.options : []).map(function (o) { return clean(o).slice(0, 40); }).filter(function (o) { return o.length > 0; });
      if (pOpts.length < 2) fail('至少要有 2 个选项', 400);
      if (pOpts.length > 10) fail('最多 10 个选项', 400);
      var pEnds = null;
      if (body.endsAt) { var pd = new Date(body.endsAt); if (isNaN(pd.getTime())) fail('截止时间格式不对', 400); pEnds = pd.toISOString(); }
      if (!db.polls) db.polls = [];
      if (!db.pollOptions) db.pollOptions = [];
      if (!db.pollVotes) db.pollVotes = [];
      if (!db.seq.poll) db.seq.poll = 1;
      if (!db.seq.pollOpt) db.seq.pollOpt = 1;
      var nt2 = { id: db.seq.thread++, title: pTitle, content: pDesc || '点击选项投票，欢迎在评论区讨论～', tag: '投票', nickname: pme0.nickname || pme0.username, user_id: pme0.id, ip_hash: IPH, status: 'visible', pinned: 0, featured: 0, created_at: nowIso(), images: [] };
      db.threads.push(nt2);
      var np = { id: db.seq.poll++, thread_id: nt2.id, question: pTitle, ends_at: pEnds, created_at: nowIso() };
      db.polls.push(np);
      pOpts.forEach(function (o, i) { db.pollOptions.push({ id: db.seq.pollOpt++, poll_id: np.id, text: o, sort: i }); });
      save(db);
      return { ok: true, id: nt2.id, pollId: np.id };
    }
    if (method === 'GET' && p === '/api/admin/polls') {
      var plist = (db.polls || []).slice().sort(function (a, b) { return b.id - a.id; }).map(function (p) {
        var t = (db.threads || []).find(function (x) { return x.id === p.thread_id; });
        return { id: p.id, thread_id: p.thread_id, question: p.question, ends_at: p.ends_at, created_at: p.created_at, status: t ? t.status : 'deleted', votes: (db.pollVotes || []).filter(function (v) { return v.poll_id === p.id; }).length };
      });
      return { list: plist };
    }
    var pclm = p.match(/^\/api\/admin\/poll\/(\d+)\/close$/);
    if (method === 'POST' && pclm) {
      var pclId = parseInt(pclm[1], 10);
      var pclP = (db.polls || []).find(function (x) { return x.id === pclId; });
      if (pclP) pclP.ends_at = nowIso();
      save(db);
      return { ok: true };
    }

    if (method === 'GET' && p === '/api/admin/threads') {
      return {
        list: db.threads.slice().sort(function (a, b) { return b.id - a.id; }).map(function (t) {
          return {
            id: t.id, title: t.title, tag: t.tag, nickname: t.nickname, status: t.status, bg_color: t.bg_color || '',
            anonymous: t.anonymous ? 1 : 0,
            author_username: ((db.users || []).find(function (u) { return u.id === t.user_id; }) || {}).username || '',
            pinned: t.pinned || 0, featured: t.featured || 0, created_at: t.created_at,
            reply_count: replyCount(db, t.id),
            pending_replies: db.replies.filter(function (r) { return r.thread_id === t.id && r.status === 'pending'; }).length,
            report_count: db.reports.filter(function (r) { return r.target_type === 'thread' && r.target_id === t.id && !r.handled; }).length
          };
        })
      };
    }

    m = p.match(/^\/api\/admin\/thread\/(\d+)$/);
    if (method === 'GET' && m) {
      var aid = parseInt(m[1], 10);
      var at = db.threads.find(function (x) { return x.id === aid; });
      if (!at) fail('帖子不存在', 404);
      return {
        thread: { id: at.id, title: at.title, content: at.content, tag: at.tag, nickname: at.nickname, status: at.status, anonymous: at.anonymous ? 1 : 0, author_username: ((db.users || []).find(function (u) { return u.id === at.user_id; }) || {}).username || '', pinned: at.pinned || 0, featured: at.featured || 0, created_at: at.created_at },
        replies: db.replies.filter(function (r) { return r.thread_id === aid; }).map(function (r) {
          return { id: r.id, thread_id: r.thread_id, content: r.content, nickname: r.nickname, anonymous: r.anonymous ? 1 : 0, author_username: ((db.users || []).find(function (u) { return u.id === r.user_id; }) || {}).username || '', reply_to: r.reply_to || null, status: r.status, created_at: r.created_at };
        })
      };
    }

    m = p.match(/^\/api\/admin\/thread\/(\d+)\/status$/);
    if (method === 'POST' && m) {
      var s1 = clean(body.status);
      if (['visible', 'hidden', 'deleted'].indexOf(s1) === -1) fail('状态不对');
      var t1 = db.threads.find(function (x) { return x.id === parseInt(m[1], 10); });
      if (!t1) fail('帖子不存在', 404);
      t1.status = s1; save(db);
      return { ok: true };
    }

    m = p.match(/^\/api\/admin\/thread\/(\d+)\/flags$/);
    if (method === 'POST' && m) {
      var t2 = db.threads.find(function (x) { return x.id === parseInt(m[1], 10); });
      if (!t2) fail('帖子不存在', 404);
      if (body.pinned !== undefined) t2.pinned = Number(body.pinned) ? 1 : 0;
      if (body.featured !== undefined) t2.featured = Number(body.featured) ? 1 : 0;
      save(db);
      return { ok: true };
    }

    m = p.match(/^\/api\/admin\/reply\/(\d+)\/status$/);
    if (method === 'POST' && m) {
      var s2 = clean(body.status);
      if (['visible', 'hidden', 'deleted'].indexOf(s2) === -1) fail('状态不对');
      var r2 = db.replies.find(function (x) { return x.id === parseInt(m[1], 10); });
      if (!r2) fail('回复不存在', 404);
      r2.status = s2; save(db);
      return { ok: true };
    }

    if (method === 'GET' && p === '/api/admin/reports') {
      return {
        list: db.reports.slice().sort(function (a, b) { return (a.handled - b.handled) || (b.id - a.id); }).map(function (r) {
          var snap = '';
          if (r.target_type === 'thread') {
            var rt = db.threads.find(function (x) { return x.id === r.target_id; });
            snap = rt ? rt.title + ' ｜ ' + rt.content.slice(0, 80) : '';
          } else {
            var rr = db.replies.find(function (x) { return x.id === r.target_id; });
            snap = rr ? rr.content.slice(0, 100) : '';
          }
          return { id: r.id, target_type: r.target_type, target_id: r.target_id, reason: r.reason, created_at: r.created_at, handled: r.handled, snapshot: snap };
        })
      };
    }

    m = p.match(/^\/api\/admin\/report\/(\d+)\/handled$/);
    if (method === 'POST' && m) {
      var rp = db.reports.find(function (x) { return x.id === parseInt(m[1], 10); });
      if (rp) rp.handled = 1;
      save(db);
      return { ok: true };
    }

    if (method === 'GET' && p === '/api/admin/points-cfg') {
      return { config: demoPointsCfg(db), defaults: POINTS_CFG };
    }
    if (method === 'POST' && p === '/api/admin/points-cfg') {
      if (body.reset) {
        delete db.settings.points_cfg;
        demoLog(db, opt, 'points_cfg_reset', 'reset to defaults');
        save(db);
        return { ok: true, config: demoPointsCfg(db) };
      }
      var pcur = demoPointsCfg(db);
      function pnum(v, min, max, dv) { if (v === undefined || v === null || v === '') return dv; var x = Number(v); if (!isFinite(x)) return dv; return Math.min(max, Math.max(min, Math.round(x))); }
      var pnext = {
        signBase: pnum(body.signBase, 0, 100000, pcur.signBase),
        signStreakStep: pnum(body.signStreakStep, 0, 100000, pcur.signStreakStep),
        signStreakMax: pnum(body.signStreakMax, 0, 100000, pcur.signStreakMax),
        newUserPoints: pnum(body.newUserPoints, 0, 1000000, pcur.newUserPoints),
        signDailyCap: pnum(body.signDailyCap, 0, 1000000, pcur.signDailyCap),
        titleCost: pnum(body.titleCost, 0, 1000000, pcur.titleCost),
        titleMin: pnum(body.titleMin, 1, 20, pcur.titleMin),
        titleMax: pnum(body.titleMax, 1, 30, pcur.titleMax),
        titleCooldownDays: pnum(body.titleCooldownDays, 0, 3650, pcur.titleCooldownDays),
        titleRefundOnReject: body.titleRefundOnReject === undefined ? pcur.titleRefundOnReject : !!body.titleRefundOnReject,
        adminPoints: pnum(body.adminPoints, 0, 10000000, pcur.adminPoints),
        intro: String(body.intro === undefined ? pcur.intro : body.intro).trim().slice(0, 100) || demoPointsCfg(db).intro
      };
      if (pnext.titleMin > pnext.titleMax) fail('称号最少字数不能大于最多字数', 400);
      if (!db.settings) db.settings = {};
      db.settings.points_cfg = pnext;
      demoLog(db, opt, 'points_cfg', 'updated');
      save(db);
      return { ok: true, config: pnext };
    }

    if (method === 'GET' && p === '/api/admin/settings') {
      return { review_mode: db.settings.review_mode === 'on' ? 'on' : 'off' };
    }
    if (method === 'POST' && p === '/api/admin/settings') {
      if (['on', 'off'].indexOf(clean(body.review_mode)) === -1) fail('参数不对');
      db.settings.review_mode = clean(body.review_mode);
      save(db);
      return { ok: true, review_mode: db.settings.review_mode };
    }

    if (method === 'POST' && p === '/api/admin/ban') {
      var tt2 = clean(body.targetType);
      var id2 = parseInt(body.targetId, 10);
      var iph = null;
      if (tt2 === 'thread') {
        var bt = db.threads.find(function (x) { return x.id === id2; });
        if (!bt) fail('找不到这条内容', 404);
        iph = bt.ip_hash;
      } else if (tt2 === 'reply') {
        var br = db.replies.find(function (x) { return x.id === id2; });
        if (!br) fail('找不到这条内容', 404);
        iph = br.ip_hash;
      } else fail('参数不对');
      if (!iph) fail('找不到该用户的记录');
      var days = parseInt(body.days, 10);
      var until = days > 0 ? new Date(Date.now() + days * 86400000).toISOString() : null;
      db.bans.push({ id: db.seq.ban++, ip_hash: iph, until: until, reason: clean(body.reason).slice(0, 100), created_at: nowIso() });
      save(db);
      return { ok: true, until: until };
    }

    if (method === 'GET' && p === '/api/admin/bans') {
      return {
        list: db.bans.slice().reverse().map(function (b) {
          return { id: b.id, ip_short: b.ip_hash.slice(0, 8), until: b.until, reason: b.reason, created_at: b.created_at };
        })
      };
    }
    m = p.match(/^\/api\/admin\/ban\/(\d+)\/remove$/);
    if (method === 'POST' && m) {
      var bi = db.bans.findIndex(function (x) { return x.id === parseInt(m[1], 10); });
      if (bi !== -1) db.bans.splice(bi, 1);
      save(db);
      return { ok: true };
    }

    if (method === 'GET' && p === '/api/admin/export') {
      return {
        exportedAt: nowIso(), mode: 'demo',
        threads: db.threads, replies: db.replies, reports: db.reports,
        bans: db.bans, likes: db.likes, settings: db.settings
      };
    }

    fail('接口不存在', 404);
  }

  window.WF_DEMO = {
    handle: handle,
    adminToken: ADMIN,
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} }
  };
})();
