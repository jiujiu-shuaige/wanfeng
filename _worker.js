// ===== 晚风仍在 · 贴吧版 后端 v2（Cloudflare Worker + D1）=====
// 绑定：D1 数据库，变量名 DB
// Secret：ADMIN_TOKEN（管理员口令，自己定一个长一点的）
// 可选环境变量：BANNED_WORDS（额外屏蔽词，用逗号分隔）、ALLOWED_ORIGIN（默认 *）

const TAGS = ['闲聊', '悄悄话', '感谢', '祝福', '寻物', '点歌', '学习', '投票'];
// ===== 积分系统数值配置（由站长填写，改这里即可；前端会自动读取接口返回的配置）=====
const POINTS_CFG = {
  signBase: 25,           // A1 签到基础分
  signStreakStep: 10,     // A2 连续签到每多一天加几分
  signStreakMax: 50,      // A3 连续签到单日奖励上限（0 = 不封顶）
  newUserPoints: 100,     // A4 新用户初始积分
  signDailyCap: 0,        // A5 每天最多获得积分（0 = 不限制）
  titleCost: 188,         // B1 自定义称号价格
  titleMin: 1,            // B2 称号最少字数
  titleMax: 15,           // B3 称号最多字数
  titleCooldownDays: 3,   // B4 两次称号申请间隔天数（0 = 不限制）
  titleRefundOnReject: true, // B5 被驳回是否退分
  adminPoints: 99999,     // D1 管理员初始积分
  intro: '公益积分商城，每天看看就得皮肤', // D2 积分中心说明
  // 商城预留价格（皮肤/宠物系统后续使用）
  shopPrices: { skinNight: 0, skinSakura: 333, skinMint: 333, skinSea: 333, pet: 100 }
};

// 运行时读取积分配置（后台可改，存 settings.points_cfg；没改过则用上面的默认值）
async function getPointsCfg(env) {
  const def = Object.assign({}, POINTS_CFG);
  try {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'points_cfg'").first();
    if (!row || !row.value) return def;
    const o = JSON.parse(row.value);
    function num(v, min, max, dv) {
      const n = Number(v);
      if (!isFinite(n)) return dv;
      return Math.min(max, Math.max(min, Math.round(n)));
    }
    return {
      signBase: num(o.signBase, 0, 100000, def.signBase),
      signStreakStep: num(o.signStreakStep, 0, 100000, def.signStreakStep),
      signStreakMax: num(o.signStreakMax, 0, 100000, def.signStreakMax),
      newUserPoints: num(o.newUserPoints, 0, 1000000, def.newUserPoints),
      signDailyCap: num(o.signDailyCap, 0, 1000000, def.signDailyCap),
      titleCost: num(o.titleCost, 0, 1000000, def.titleCost),
      titleMin: num(o.titleMin, 1, 20, def.titleMin),
      titleMax: num(o.titleMax, 1, 30, def.titleMax),
      titleCooldownDays: num(o.titleCooldownDays, 0, 3650, def.titleCooldownDays),
      titleRefundOnReject: o.titleRefundOnReject === undefined ? def.titleRefundOnReject : !!o.titleRefundOnReject,
      adminPoints: num(o.adminPoints, 0, 10000000, def.adminPoints),
      intro: String(o.intro == null ? def.intro : o.intro).slice(0, 100),
      shopPrices: def.shopPrices
    };
  } catch (e) { return def; }
}

function cnDate(offsetDays) {
  const d = new Date(Date.now() + 8 * 3600000 + (offsetDays || 0) * 86400000);
  return d.toISOString().slice(0, 10);
}

const PET_KEYS = ['xiaohei', 'cockatiel', 'cat', 'turtle', 'fox', 'shiba', 'fish'];
const PET_ITEM_CODE = { cockatiel: 'pet_cockatiel', cat: 'pet_cat', turtle: 'pet_turtle', fox: 'pet_fox', shiba: 'pet_shiba', fish: 'pet_fish' };
const SKIN_KEYS = ['light', 'dark', 'sakura', 'mint', 'sea', 'sunset', 'grape', 'latte', 'forest', 'mono', 'gold'];
const SKIN_ITEM_CODE = { sakura: 'skin_sakura', mint: 'skin_mint', sea: 'skin_sea', sunset: 'skin_sunset', grape: 'skin_grape', latte: 'skin_latte', forest: 'skin_forest', mono: 'skin_mono', gold: 'skin_gold' };

const DEFAULT_BANNED = [
  '代写作业', '代写', '刷单', '兼职日赚', '博彩', '赌博', '约炮', '裸聊', '色情', '黄片',
  '迷药', '枪支', '毒品', '冰毒', '大麻', '出售答案', '买答案', '卖答案', '代考', '替考',
  '刷钻', '代充', '低价点券', '加我微信', '加我QQ', '加V', '刷赞', '刷粉', '外挂', '人肉', '开盒'
];

const api = {
  async fetch(request, env) {
    const url = new URL(request.url);
    let path = url.pathname.replace(/\/+$/, '');
    if (!path) path = '/';
    const h = corsHeaders(env, request);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: h });
    }

    // 限制请求体大小（九张图片 base64 约 6～8MB，上限 9MB）
    if (request.method === 'POST' || request.method === 'PUT' || request.method === 'PATCH') {
      const cl = parseInt(request.headers.get('content-length') || '0', 10) || 0;
      if (cl > 9000000) return json({ error: '提交内容太大了（图片总大小不能超过约 9MB）' }, 413, h);
    }

    try {
      const iph = await ipHash(request);
      const cip = clientIp(request);
      const now = new Date().toISOString();

      // ---------- 公开接口 ----------
      if (request.method === 'GET' && path === '/api/health') {
        return json({ ok: true, name: '晚风仍在 API', version: 3 }, 200, h);
      }

      if (request.method === 'GET' && path === '/api/tags') {
        // 分区很少变化：边缘缓存 5 分钟
        const tcache = (typeof caches !== 'undefined') ? caches.default : null;
        const tkey = new Request(url.origin + '/api/tags', { method: 'GET' });
        if (tcache) {
          try { const thit = await tcache.match(tkey); if (thit) return thit; } catch (e) {}
        }
        const tresp = json({ list: await getTags(env) }, 200, Object.assign({}, h, { 'Cache-Control': 'public, max-age=300' }));
        if (tcache) { try { await tcache.put(tkey, tresp.clone()); } catch (e) {} }
        return tresp;
      }

      // ---------- SEO：robots / sitemap / RSS ----------
      if (request.method === 'GET' && (path === '/robots.txt' || path === '/sitemap.xml' || path === '/rss.xml')) {
        const origin = url.origin;
        const xmlEsc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;'); };
        if (path === '/robots.txt') {
          return new Response('User-agent: *\nAllow: /\nDisallow: /admin.html\nDisallow: /api/admin/\nSitemap: ' + origin + '/sitemap.xml\n', { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
        }
        const rows = await env.DB.prepare("SELECT id, title, substr(content, 1, 200) AS excerpt, created_at FROM threads WHERE status = 'visible' ORDER BY id DESC LIMIT 500").all();
        const list = rows.results || [];
        if (path === '/sitemap.xml') {
          let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
          xml += '  <url><loc>' + origin + '/</loc><changefreq>hourly</changefreq><priority>1.0</priority></url>\n';
          for (const t of list) {
            xml += '  <url><loc>' + origin + '/t/' + t.id + '</loc><lastmod>' + xmlEsc(t.created_at || '') + '</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>\n';
          }
          xml += '</urlset>\n';
          return new Response(xml, { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
        }
        // RSS 2.0：最近 20 条
        let rss = '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>\n';
        rss += '<title>晚风仍在</title><link>' + origin + '/</link><description>校园树洞 · 发帖 · 回复 · 分享</description><language>zh-CN</language>\n';
        for (const t of list.slice(0, 20)) {
          const link = origin + '/t/' + t.id;
          rss += '<item><title>' + xmlEsc(t.title) + '</title><link>' + link + '</link><guid isPermaLink="true">' + link + '</guid><description>' + xmlEsc(t.excerpt || '') + '</pubDate>' + new Date(t.created_at || Date.now()).toUTCString() + '</pubDate></item>\n';
        }
        rss += '</channel></rss>\n';
        return new Response(rss, { status: 200, headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
      }

      if (request.method === 'GET' && path === '/api/posts') {
        // 黑名单过滤：登录用户有拉黑名单时不走共享边缘缓存
        let viewerBlocks = [];
        if (request.headers.get('X-Session-Token')) {
          const vme = await getAuthUser(request, env);
          if (vme) viewerBlocks = await getBlockedIds(env, vme.id);
        }
        const useCache = viewerBlocks.length === 0;
        // 边缘缓存：帖子列表 5 秒（减少 D1 回源）
        const cache = (typeof caches !== 'undefined') ? caches.default : null;
        const cacheKey = new Request(url.toString(), { method: 'GET' });
        if (cache && useCache) {
          try { const hit = await cache.match(cacheKey); if (hit) return hit; } catch (e) {}
        }
        const page = Math.min(1000, Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1));
        const limit = Math.min(30, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10) || 20));
        const tag = (url.searchParams.get('tag') || '').trim().slice(0, 16);
        const q = (url.searchParams.get('q') || '').trim().slice(0, 40);
        const offset = (page - 1) * limit;

        const conds = ["t.status = 'visible'"];
        const binds = [];
        if (viewerBlocks.length) {
          conds.push('(t.user_id IS NULL OR t.user_id NOT IN (' + viewerBlocks.map(function () { return '?'; }).join(',') + '))');
          for (const bid of viewerBlocks) binds.push(bid);
        }
        if (tag) { conds.push('t.tag = ?'); binds.push(tag); }
        if (q) {
          const like = '%' + likeEsc(q) + '%';
          conds.push("(t.title LIKE ? ESCAPE '\\' OR t.content LIKE ? ESCAPE '\\')");
          binds.push(like, like);
        }
        const where = conds.join(' AND ');

        const rows = await env.DB.prepare(
          `SELECT t.id, t.title, substr(t.content, 1, 140) AS excerpt, t.tag, t.nickname,
                  t.user_id AS author_id,
                  COALESCE(u.title, '') AS author_title, COALESCE(u.role, 'user') AS author_role,
                  t.bg_color, t.pinned, t.featured, COALESCE(t.views, 0) AS views, COALESCE(t.anonymous, 0) AS anonymous, t.created_at,
                  (SELECT COUNT(*) FROM replies r WHERE r.thread_id = t.id AND r.status = 'visible') AS reply_count,
                  (SELECT COUNT(*) FROM likes l WHERE l.thread_id = t.id) AS like_count,
                  (SELECT COUNT(*) FROM images i WHERE i.thread_id = t.id) AS image_count
           FROM threads t LEFT JOIN users u ON u.id = t.user_id WHERE ${where}
           ORDER BY t.pinned DESC, t.id DESC LIMIT ? OFFSET ?`
        ).bind(...binds, limit, offset).all();
        const totalRow = await env.DB.prepare(`SELECT COUNT(*) AS c FROM threads t WHERE ${where}`).bind(...binds).first();
        const total = (totalRow && totalRow.c) || 0;
        const list = (rows.results || []).map(function (x) {
          if (x.anonymous) { x.nickname = '匿名同学'; x.author_id = null; x.author_title = ''; x.author_role = 'user'; }
          return x;
        });
        const cacheH = Object.assign({}, h, { 'Cache-Control': 'public, max-age=15, stale-while-revalidate=60' });
        const resp = json({ list, total, page, limit, hasMore: offset + list.length < total }, 200, cacheH);
        if (cache && useCache) { try { await cache.put(cacheKey, resp.clone()); } catch (e) {} }
        return resp;
      }

      // ---------- 公开个人主页 ----------
      let pm = path.match(/^\/api\/users\/(\d+)$/);
      if (request.method === 'GET' && pm) {
        const uid = parseInt(pm[1], 10);
        const pu = await env.DB.prepare('SELECT id, username, nickname, role, title, avatar, bio, created_at FROM users WHERE id = ?').bind(uid).first();
        if (!pu) return json({ error: '用户不存在' }, 404, h);
        let profileBlocked = false;
        let pViewer = null;
        if (request.headers.get('X-Session-Token')) {
          pViewer = await getAuthUser(request, env);
          if (pViewer) {
            const blk = await env.DB.prepare('SELECT 1 AS x FROM blocks WHERE blocker_id = ? AND blocked_id = ?').bind(pViewer.id, uid).first();
            if (blk) profileBlocked = true;
          }
        }
        if (profileBlocked) return json({ error: '用户不存在' }, 404, h);
        const fwCount = await env.DB.prepare('SELECT COUNT(*) AS c FROM follows WHERE following_id = ?').bind(uid).first();
        const fgCount = await env.DB.prepare('SELECT COUNT(*) AS c FROM follows WHERE follower_id = ?').bind(uid).first();
        let iFollow = false, followsMe = false;
        if (pViewer) {
          iFollow = !!(await env.DB.prepare('SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?').bind(pViewer.id, uid).first());
          followsMe = !!(await env.DB.prepare('SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?').bind(uid, pViewer.id).first());
        }
        pu.follower_count = (fwCount && fwCount.c) || 0;
        pu.following_count = (fgCount && fgCount.c) || 0;
        pu.following = iFollow;
        pu.follows_me = followsMe;
        pu.is_me = !!(pViewer && pViewer.id === uid);
        const tc = await env.DB.prepare("SELECT COUNT(*) AS c FROM threads WHERE user_id = ? AND status = 'visible' AND COALESCE(anonymous, 0) = 0").bind(uid).first();
        const rc = await env.DB.prepare("SELECT COUNT(*) AS c FROM replies WHERE user_id = ? AND status = 'visible' AND COALESCE(anonymous, 0) = 0").bind(uid).first();
        const lc = await env.DB.prepare("SELECT COUNT(*) AS c FROM likes l JOIN threads t ON t.id = l.thread_id WHERE t.user_id = ? AND t.status = 'visible' AND COALESCE(t.anonymous, 0) = 0").bind(uid).first();
        const ths = await env.DB.prepare(
          `SELECT t.id, t.title, substr(t.content, 1, 100) AS excerpt, t.tag, t.pinned, t.featured, t.created_at,
                  (SELECT COUNT(*) FROM replies r WHERE r.thread_id = t.id AND r.status = 'visible') AS reply_count,
                  (SELECT COUNT(*) FROM likes l WHERE l.thread_id = t.id) AS like_count,
                  (SELECT COUNT(*) FROM images i WHERE i.thread_id = t.id) AS image_count
           FROM threads t WHERE t.user_id = ? AND t.status = 'visible' AND COALESCE(t.anonymous, 0) = 0 ORDER BY t.pinned DESC, t.id DESC LIMIT 50`
        ).bind(uid).all();
        const rps = await env.DB.prepare(
          `SELECT r.id, r.thread_id, r.content, r.created_at, t.title AS thread_title
           FROM replies r JOIN threads t ON t.id = r.thread_id
           WHERE r.user_id = ? AND r.status = 'visible' AND t.status = 'visible' AND COALESCE(r.anonymous, 0) = 0
           ORDER BY r.id DESC LIMIT 20`
        ).bind(uid).all();
        return json({ user: pu, threadCount: (tc && tc.c) || 0, replyCount: (rc && rc.c) || 0, likeCount: (lc && lc.c) || 0, threads: ths.results || [], replies: rps.results || [] }, 200, h);
      }

      let m = path.match(/^\/api\/posts\/(\d+)$/);
      if (request.method === 'GET' && m) {
        const id = parseInt(m[1], 10);
        const thread = await env.DB.prepare('SELECT * FROM threads WHERE id = ?').bind(id).first();
        if (!thread || thread.status !== 'visible') return json({ error: '帖子不存在或已被删除' }, 404, h);
        const viewer = request.headers.get('X-Session-Token') ? await getAuthUser(request, env) : null;
        const blockedIds = viewer ? await getBlockedIds(env, viewer.id) : [];
        if (thread.user_id && blockedIds.indexOf(thread.user_id) !== -1) return json({ error: '帖子不存在或已被删除' }, 404, h);
        const replies = await env.DB.prepare(
          "SELECT r.id, r.thread_id, r.content, r.nickname, r.reply_to, r.created_at, r.user_id AS author_id, COALESCE(r.anonymous, 0) AS anonymous, COALESCE(u.title, '') AS author_title, COALESCE(u.role, 'user') AS author_role FROM replies r LEFT JOIN users u ON u.id = r.user_id WHERE r.thread_id = ? AND r.status = 'visible' ORDER BY r.id ASC"
        ).bind(id).all();
        const likeCount = await env.DB.prepare('SELECT COUNT(*) AS c FROM likes WHERE thread_id = ?').bind(id).first();
        const liked = await env.DB.prepare('SELECT 1 AS x FROM likes WHERE thread_id = ? AND ip_hash = ?').bind(id, iph).first();
        if (thread.user_id) {
          const au = await env.DB.prepare('SELECT title, role FROM users WHERE id = ?').bind(thread.user_id).first();
          thread.author_title = (au && au.title) || '';
          thread.author_role = (au && au.role) || 'user';
        } else {
          thread.author_title = '';
          thread.author_role = 'user';
        }
        delete thread.ip_hash;
        thread.anonymous = thread.anonymous ? 1 : 0;
        thread.author_id = thread.user_id || null;
        delete thread.user_id;
        if (thread.anonymous) {
          thread.nickname = '匿名同学';
          thread.author_id = null;
          thread.author_title = '';
          thread.author_role = 'user';
        }
        thread.like_count = (likeCount && likeCount.c) || 0;
        thread.liked = !!liked;
        const favCount = await env.DB.prepare('SELECT COUNT(*) AS c FROM favorites WHERE thread_id = ?').bind(id).first();
        let favorited = false;
        if (viewer) {
          const fr = await env.DB.prepare('SELECT 1 AS x FROM favorites WHERE user_id = ? AND thread_id = ?').bind(viewer.id, id).first();
          favorited = !!fr;
        }
        thread.favorite_count = (favCount && favCount.c) || 0;
        thread.favorited = favorited;
        thread.views = thread.views || 0;
        // 浏览量 +1（同一 IP 30 分钟内重复打开只算一次）
        try {
          const tv = await env.DB.prepare('SELECT viewed_at FROM thread_views WHERE thread_id = ? AND ip_hash = ?').bind(id, iph).first();
          const lastMs = tv ? new Date(tv.viewed_at).getTime() : 0;
          if (!tv || Date.now() - lastMs > 30 * 60000) {
            await env.DB.prepare('INSERT INTO thread_views (thread_id, ip_hash, viewed_at) VALUES (?, ?, ?) ON CONFLICT(thread_id, ip_hash) DO UPDATE SET viewed_at = excluded.viewed_at').bind(id, iph, now).run();
            await env.DB.prepare('UPDATE threads SET views = COALESCE(views, 0) + 1 WHERE id = ?').bind(id).run();
            thread.views = (thread.views || 0) + 1;
          }
        } catch (e) {}
        if (viewer && thread.author_id && !blockedIds.length) { /* noop */ }
        const imgRows = await env.DB.prepare('SELECT id, reply_id FROM images WHERE thread_id = ? ORDER BY id ASC').bind(id).all();
        const allImgs = (imgRows.results || []).map(function (x) { return { id: x.id, reply_id: x.reply_id, url: '/api/images/' + x.id, thumbUrl: '/api/images/' + x.id + '?thumb=1' }; });
        thread.images = allImgs.filter(function (x) { return !x.reply_id; }).map(function (x) { return { id: x.id, url: x.url, thumbUrl: x.thumbUrl }; });
        const repList = (replies.results || []).filter(function (r) { return !r.author_id || blockedIds.indexOf(r.author_id) === -1; });
        for (let ri = 0; ri < repList.length; ri++) {
          if (repList[ri].anonymous) {
            repList[ri].nickname = '匿名同学';
            repList[ri].author_id = null;
            repList[ri].author_title = '';
            repList[ri].author_role = 'user';
          }
          repList[ri].images = allImgs.filter(function (x) { return x.reply_id === repList[ri].id; }).map(function (x) { return { id: x.id, url: x.url, thumbUrl: x.thumbUrl }; });
        }

        // 投票（如果有）
        let poll = null;
        const prow = await env.DB.prepare('SELECT id, question, ends_at, created_at FROM polls WHERE thread_id = ?').bind(id).first();
        if (prow) {
          const opts = await env.DB.prepare('SELECT id, text FROM poll_options WHERE poll_id = ? ORDER BY sort ASC, id ASC').bind(prow.id).all();
          const counts = await env.DB.prepare('SELECT option_id, COUNT(*) AS c FROM poll_votes WHERE poll_id = ? GROUP BY option_id').bind(prow.id).all();
          const cmap = {};
          let total = 0;
          (counts.results || []).forEach(function (r) { cmap[r.option_id] = r.c; total += r.c; });
          let myVote = null;
          const pme = await getAuthUser(request, env);
          if (pme) {
            const mv = await env.DB.prepare('SELECT option_id FROM poll_votes WHERE poll_id = ? AND user_id = ?').bind(prow.id, pme.id).first();
            if (mv) myVote = mv.option_id;
          }
          poll = {
            id: prow.id, question: prow.question, ends_at: prow.ends_at, created_at: prow.created_at,
            ended: !!(prow.ends_at && prow.ends_at <= now),
            total: total, votedOptionId: myVote,
            options: (opts.results || []).map(function (o) {
              var c = cmap[o.id] || 0;
              return { id: o.id, text: o.text, count: c, pct: total ? Math.round(c * 100 / total) : 0 };
            })
          };
        }
        return json({ thread, replies: repList, poll: poll }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/posts') {
        const ban = await activeBan(env, iph);
        if (ban) return json({ error: banMessage(ban) }, 403, h);

        const body = await readJson(request);
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录再发帖' }, 401, h);
        const title = clean(body.title);
        const content = clean(body.content);
        const tagList = await getTags(env);
        const reqTag = clean(body.tag);
        // 「投票」分区只由管理员通过 /api/admin/polls 创建，普通发帖不允许选它，否则会出现没有投票的“投票帖”
        if (reqTag === '投票') return json({ error: '「投票」分区只能由管理员发起投票，请选择其他分区' }, 400, h);
        const tag = tagList.includes(reqTag) ? reqTag : (tagList.includes('闲聊') ? '闲聊' : (tagList[0] || '闲聊'));
        const nickname = user.nickname || user.username;
        const anonymous = Number(body.anonymous) ? 1 : 0;

        const imgs = parseImages(body.images);
        if (imgs.error) return json({ error: imgs.error }, 400, h);

        const err = validatePost(title, content || (imgs.list.length ? '（图片）' : ''));
        if (err) return json({ error: err }, 400, h);
        if (findBanned(title + '\n' + content, env)) return json({ error: '内容包含不允许的词，请修改后再发' }, 400, h);

        const recent = await env.DB.prepare('SELECT COUNT(*) AS c FROM threads WHERE ip_hash = ? AND created_at > ?')
          .bind(iph, new Date(Date.now() - 60000).toISOString()).first('c');
        if ((recent || 0) >= 3) return json({ error: '发帖太快了，休息一分钟再来～' }, 429, h);

        const pending = await reviewOn(env);
        const status = pending ? 'pending' : 'visible';
        const res = await env.DB.prepare(
          'INSERT INTO threads (title, content, tag, nickname, ip_hash, status, created_at, user_id, anonymous) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).bind(title, content, tag, nickname, iph, status, now, user.id, anonymous).run();
        const newId = res.meta.last_row_id;
        for (let i = 0; i < imgs.list.length; i++) {
          await env.DB.prepare('INSERT INTO images (thread_id, user_id, reply_id, mime, data, thumb, created_at) VALUES (?, ?, NULL, ?, ?, ?, ?)')
            .bind(newId, user.id, imgs.list[i].mime, imgs.list[i].b64, imgs.list[i].thumb || '', now).run();
        }
        return json({ ok: true, id: newId, nickname: anonymous ? '匿名同学' : nickname, anonymous, pending, imageCount: imgs.list.length }, 201, h);
      }

      m = path.match(/^\/api\/posts\/(\d+)\/replies$/);
      if (request.method === 'POST' && m) {
        const id = parseInt(m[1], 10);
        const ban = await activeBan(env, iph);
        if (ban) return json({ error: banMessage(ban) }, 403, h);

        const thread = await env.DB.prepare('SELECT id, status, user_id, title FROM threads WHERE id = ?').bind(id).first();
        if (!thread || thread.status !== 'visible') return json({ error: '帖子不存在或已被删除' }, 404, h);

        const body = await readJson(request);
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录再回复' }, 401, h);
        if (thread.user_id && await isBlockedBetween(env, user.id, thread.user_id)) return json({ error: '无法回复该帖子' }, 403, h);
        const content = clean(body.content);
        const nickname = user.nickname || user.username;
        const anonymous = Number(body.anonymous) ? 1 : 0;
        const rimgs = parseImages(body.images);
        if (rimgs.error) return json({ error: rimgs.error }, 400, h);

        if (!content && !rimgs.list.length) return json({ error: '回复不能为空' }, 400, h);
        if (content.length > 500) return json({ error: '回复最多 500 字' }, 400, h);
        if (containsLink(content)) return json({ error: '回复里不能带网址链接' }, 400, h);
        if (findBanned(content, env)) return json({ error: '内容包含不允许的词，请修改后再发' }, 400, h);

        let replyTo = parseInt(body.replyTo, 10) || null;
        let replyTarget = null;
        if (replyTo) {
          replyTarget = await env.DB.prepare("SELECT id, user_id FROM replies WHERE id = ? AND thread_id = ? AND status = 'visible'")
            .bind(replyTo, id).first();
          if (!replyTarget) replyTo = null;
          else if (replyTarget.user_id && replyTarget.user_id !== user.id && await isBlockedBetween(env, user.id, replyTarget.user_id)) return json({ error: '无法回复该内容' }, 403, h);
        }

        const recent = await env.DB.prepare('SELECT COUNT(*) AS c FROM replies WHERE ip_hash = ? AND created_at > ?')
          .bind(iph, new Date(Date.now() - 60000).toISOString()).first('c');
        if ((recent || 0) >= 6) return json({ error: '回复太快了，歇一会儿～' }, 429, h);

        const pending = await reviewOn(env);
        const status = pending ? 'pending' : 'visible';
        const res = await env.DB.prepare(
          'INSERT INTO replies (thread_id, content, nickname, ip_hash, reply_to, status, created_at, user_id, anonymous) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).bind(id, content, nickname, iph, replyTo, status, now, user.id, anonymous).run();
        const replyId = res.meta.last_row_id;
        for (let i = 0; i < rimgs.list.length; i++) {
          await env.DB.prepare('INSERT INTO images (thread_id, user_id, reply_id, mime, data, thumb, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
            .bind(id, user.id, replyId, rimgs.list[i].mime, rimgs.list[i].b64, rimgs.list[i].thumb || '', now).run();
        }
        // 先审后发：待审核回复不提前发通知，等管理员通过后再通知
        if (status === 'visible') await notifyReply(env, replyId);
        return json({ ok: true, id: replyId, nickname: anonymous ? '匿名同学' : nickname, anonymous, pending, imageCount: rimgs.list.length }, 201, h);
      }

      m = path.match(/^\/api\/posts\/(\d+)\/like$/);
      if (request.method === 'POST' && m) {
        const id = parseInt(m[1], 10);
        const thread = await env.DB.prepare("SELECT id FROM threads WHERE id = ? AND status = 'visible'").bind(id).first();
        if (!thread) return json({ error: '帖子不存在或已被删除' }, 404, h);
        const exist = await env.DB.prepare('SELECT 1 AS x FROM likes WHERE thread_id = ? AND ip_hash = ?').bind(id, iph).first();
        if (exist) {
          await env.DB.prepare('DELETE FROM likes WHERE thread_id = ? AND ip_hash = ?').bind(id, iph).run();
        } else {
          await env.DB.prepare('INSERT INTO likes (thread_id, ip_hash, created_at) VALUES (?, ?, ?)').bind(id, iph, now).run();
        }
        const c = await env.DB.prepare('SELECT COUNT(*) AS c FROM likes WHERE thread_id = ?').bind(id).first();
        return json({ ok: true, liked: !exist, like_count: (c && c.c) || 0 }, 200, h);
      }

      // ---------- 收藏 / 取消收藏 ----------
      m = path.match(/^\/api\/posts\/(\d+)\/favorite$/);
      if (request.method === 'POST' && m) {
        const id = parseInt(m[1], 10);
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录再收藏' }, 401, h);
        const thread = await env.DB.prepare("SELECT id FROM threads WHERE id = ? AND status = 'visible'").bind(id).first();
        if (!thread) return json({ error: '帖子不存在或已被删除' }, 404, h);
        const exist = await env.DB.prepare('SELECT 1 AS x FROM favorites WHERE user_id = ? AND thread_id = ?').bind(user.id, id).first();
        if (exist) {
          await env.DB.prepare('DELETE FROM favorites WHERE user_id = ? AND thread_id = ?').bind(user.id, id).run();
        } else {
          await env.DB.prepare('INSERT OR IGNORE INTO favorites (user_id, thread_id, created_at) VALUES (?, ?, ?)').bind(user.id, id, now).run();
        }
        const c = await env.DB.prepare('SELECT COUNT(*) AS c FROM favorites WHERE thread_id = ?').bind(id).first();
        return json({ ok: true, favorited: !exist, favorite_count: (c && c.c) || 0 }, 200, h);
      }

      // ---------- 作者修改自己帖子的分区 ----------
      let tgm = path.match(/^\/api\/posts\/(\d+)\/tag$/);
      if (request.method === 'POST' && tgm) {
        const tid = parseInt(tgm[1], 10);
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const body = await readJson(request);
        const tag = clean(body.tag);
        const th = await env.DB.prepare('SELECT id, user_id, status, tag FROM threads WHERE id = ?').bind(tid).first();
        if (!th || th.status === 'deleted') return json({ error: '帖子不存在或已被删除' }, 404, h);
        if (!th.user_id || th.user_id !== user.id) return json({ error: '只能修改自己帖子的分区' }, 403, h);
        if (th.tag === '投票' || tag === '投票') return json({ error: '投票帖的分区不能修改' }, 400, h);
        const tagList = await getTags(env);
        if (!tagList.includes(tag)) return json({ error: '分区不存在' }, 400, h);
        await env.DB.prepare('UPDATE threads SET tag = ? WHERE id = ?').bind(tag, tid).run();
        return json({ ok: true, tag: tag }, 200, h);
      }

      // ---------- 投票 ----------
      let vtm = path.match(/^\/api\/posts\/(\d+)\/vote$/);
      if (request.method === 'POST' && vtm) {
        const tid = parseInt(vtm[1], 10);
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录再投票' }, 401, h);
        const th = await env.DB.prepare("SELECT id FROM threads WHERE id = ? AND status = 'visible'").bind(tid).first();
        if (!th) return json({ error: '帖子不存在或已被删除' }, 404, h);
        const pol = await env.DB.prepare('SELECT id, ends_at FROM polls WHERE thread_id = ?').bind(tid).first();
        if (!pol) return json({ error: '投票不存在' }, 404, h);
        if (pol.ends_at && pol.ends_at <= now) return json({ error: '投票已截止' }, 400, h);
        const body = await readJson(request);
        const optId = parseInt(body.optionId, 10);
        const opt = await env.DB.prepare('SELECT id FROM poll_options WHERE id = ? AND poll_id = ?').bind(optId, pol.id).first();
        if (!opt) return json({ error: '选项不对' }, 400, h);
        const vres = await env.DB.prepare('INSERT OR IGNORE INTO poll_votes (poll_id, option_id, user_id, created_at) VALUES (?, ?, ?, ?)')
          .bind(pol.id, optId, user.id, now).run();
        if (!vres.meta || !vres.meta.changes) return json({ error: '你已经投过票了' }, 400, h);
        return json({ ok: true }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/reports') {
        const ruser = await getAuthUser(request, env);
        if (!ruser) return json({ error: '请先登录再举报' }, 401, h);
        const body = await readJson(request);
        const targetType = clean(body.targetType);
        const targetId = parseInt(body.targetId, 10);
        const reason = clean(body.reason).slice(0, 200);
        if (!['thread', 'reply'].includes(targetType) || !targetId) return json({ error: '参数不对' }, 400, h);

        // 目标必须存在且可见
        const targetOk = targetType === 'thread'
          ? await env.DB.prepare("SELECT id FROM threads WHERE id = ? AND status = 'visible'").bind(targetId).first()
          : await env.DB.prepare("SELECT id FROM replies WHERE id = ? AND status = 'visible'").bind(targetId).first();
        if (!targetOk) return json({ error: '内容不存在或已被删除' }, 404, h);

        const reporter = 'u' + ruser.id;
        // 举报频率限制：同一用户每分钟最多 5 条
        const recentR = await env.DB.prepare('SELECT COUNT(*) AS c FROM reports WHERE reporter = ? AND created_at > ?')
          .bind(reporter, new Date(Date.now() - 60000).toISOString()).first();
        if ((recentR && recentR.c) >= 5) return json({ error: '举报太频繁了，休息一会儿再试～' }, 429, h);

        const ins = await env.DB.prepare('INSERT OR IGNORE INTO reports (target_type, target_id, reason, created_at, handled, reporter) VALUES (?, ?, ?, ?, 0, ?)')
          .bind(targetType, targetId, reason || '未填写原因', now, reporter).run();
        if (!ins.meta || !ins.meta.changes) return json({ ok: true, already: true, autoHidden: false }, 200, h);

        // 不同举报人达到 3 人（未处理）→ 自动隐藏，等管理员确认
        // 只统计已绑定邮箱且注册满 24 小时的账号，避免批量小号举报把正常内容刷隐藏；管理员仍可随时手动隐藏
        const eligibleBefore = new Date(Date.now() - 24 * 3600000).toISOString();
        const pendingRow = await env.DB.prepare(
          `SELECT COUNT(DISTINCT rp.reporter) AS c FROM reports rp JOIN users u ON ('u' || u.id) = rp.reporter
           WHERE rp.target_type = ? AND rp.target_id = ? AND rp.handled = 0
             AND u.email_verified_at IS NOT NULL AND u.email_verified_at <> ''
             AND u.created_at <= ?`
        ).bind(targetType, targetId, eligibleBefore).first();
        let autoHidden = false;
        if (pendingRow && pendingRow.c >= 3) {
          const upd = targetType === 'thread'
            ? await env.DB.prepare("UPDATE threads SET status = 'hidden' WHERE id = ? AND status = 'visible'").bind(targetId).run()
            : await env.DB.prepare("UPDATE replies SET status = 'hidden' WHERE id = ? AND status = 'visible'").bind(targetId).run();
          autoHidden = !!(upd.meta && upd.meta.changes > 0);
        }
        return json({ ok: true, autoHidden }, 201, h);
      }

      // ---------- 图形验证码 ----------
      if (request.method === 'GET' && path === '/api/captcha') {
        const cap = await createCaptcha(env);
        return json(cap, 200, h);
      }

      // ---------- 账号 ----------
      if (request.method === 'POST' && path === '/api/auth/register') {
        const body = await readJson(request);
        const username = clean(body.username).replace(/\s+/g, '');
        const password = String(body.password == null ? '' : body.password);
        if (!(await verifyCaptcha(env, body.captchaId, body.captchaCode))) {
          return json({ error: '图形验证码错误或已过期，请点击图片换一张重试' }, 400, h);
        }
        if (!/^[A-Za-z0-9_\u4e00-\u9fa5]{2,16}$/.test(username)) return json({ error: '用户名要 2～16 位，只能用中文、字母、数字、下划线' }, 400, h);
        if (password.length < 6 || password.length > 64) return json({ error: '密码要 6～64 位' }, 400, h);
        const exist = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
        if (exist) return json({ error: '这个用户名已经有人用了，换一个' }, 409, h);
        const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
        const hash = await pbkdf2Hash(password, salt);
        const regCfg = await getPointsCfg(env);
        const res = await env.DB.prepare('INSERT INTO users (username, password_hash, password_salt, points, created_at) VALUES (?, ?, ?, ?, ?)')
          .bind(username, hash, salt, regCfg.newUserPoints || 0, now).run();
        const userId = res.meta.last_row_id;
        const dev = getDevice(request, iph);
        const token = await createSession(env, userId, dev.id, dev.label);
        await recordLogin(env, userId, dev, iph, 1, now, cip);
        return json({ ok: true, token, user: { id: userId, username, nickname: '', role: 'user', title: '', avatar: '', bio: '' } }, 201, h);
      }

      if (request.method === 'POST' && path === '/api/auth/login') {
        const body = await readJson(request);
        const username = clean(body.username).replace(/\s+/g, '');
        const password = String(body.password == null ? '' : body.password);
        // 登录不强制人机验证（已有密码 + 连续错 10 次锁 10 分钟）；人机验证只用于注册
        const lockKey = 'ulogin_fail_' + iph + '_' + encodeURIComponent(username).slice(0, 48);
        const lockRow = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(lockKey).first();
        let rec = null;
        if (lockRow && lockRow.value) { try { rec = JSON.parse(lockRow.value); } catch (e) { rec = null; } }
        if (rec && rec.until && rec.until > now) {
          const mins = Math.max(1, Math.ceil((new Date(rec.until).getTime() - Date.now()) / 60000));
          return json({ error: '密码错误次数过多，请 ' + mins + ' 分钟后再试' }, 429, h);
        }
        const user = await env.DB.prepare('SELECT id, username, nickname, password_hash, password_salt, role, title, avatar, bio, device_lock, COALESCE(points, 0) AS points, COALESCE(pet, \'xiaohei\') AS pet, COALESCE(skin, \'\') AS skin, created_at FROM users WHERE username = ?').bind(username).first();
        let ok = false;
        if (user) {
          const hash = await pbkdf2Hash(password, user.password_salt);
          ok = (hash === user.password_hash);
        }
        if (!ok) {
          let fails = rec ? (rec.fails || 0) : 0;
          if (rec && rec.until && rec.until <= now) fails = 0;
          fails++;
          let until = null;
          if (fails >= 5) { until = new Date(Date.now() + 10 * 60000).toISOString(); fails = 0; }
          await setSetting(env, lockKey, JSON.stringify({ fails: fails, until: until }));
          return json({ error: until ? '密码连续错误 5 次，已暂停登录 10 分钟' : '用户名或密码不对' }, until ? 429 : 401, h);
        }
        if (lockRow) await env.DB.prepare('DELETE FROM settings WHERE key = ?').bind(lockKey).run();

        const dev = getDevice(request, iph);
        if (user.device_lock) {
          const allowed = await env.DB.prepare('SELECT device_id FROM allowed_devices WHERE user_id = ?').bind(user.id).all();
          const ids = (allowed.results || []).map(function (r) { return r.device_id; });
          if (ids.length === 0 || ids.indexOf(dev.id) === -1) {
            await recordLogin(env, user.id, dev, iph, 0, now, cip);
            return json({ error: '该账号已开启设备锁，当前设备未授权（设备编号 ' + dev.id.slice(0, 8) + '…）。请在已授权的设备上登录，到「个人中心 → 登录设备」或联系管理员授权这台设备。' }, 403, h);
          }
        }
        const token = await createSession(env, user.id, dev.id, dev.label);
        await recordLogin(env, user.id, dev, iph, 1, now, cip);
        return json({ ok: true, token, user: { id: user.id, username: user.username, nickname: user.nickname || '', role: user.role || 'user', title: user.title || '', avatar: user.avatar || '', bio: user.bio || '', points: user.points || 0, pet: user.pet || 'xiaohei', skin: user.skin || '', created_at: user.created_at } }, 200, h);
      }

      // ---------- 邮箱验证码登录 ----------
      if (request.method === 'POST' && path === '/api/auth/email/send') {
        const body = await readJson(request);
        const email = normEmail(body.email);
        if (!email) return json({ error: '邮箱格式不对，请检查一下' }, 400, h);
        const target = await env.DB.prepare('SELECT id, username FROM users WHERE email = ? AND email_verified_at IS NOT NULL').bind(email).first();
        const rate = await emailSendRate(env, email, 'login', cip);
        if (rate) return json({ error: rate.error }, rate.status, h);
        // 未绑定的邮箱也记一条占位记录并返回同样的成功响应，让频率限制和响应一致，避免被用来枚举邮箱
        if (!target) {
          try {
            await env.DB.prepare("INSERT INTO email_codes (email, purpose, user_id, code_hash, attempts, ip, created_at, expires_at) VALUES (?, 'login', NULL, '', 0, ?, ?, ?)")
              .bind(email, cip, now, now).run();
          } catch (e) {}
          return json({ ok: true, email: maskEmail(email), cooldown: 60, expireMinutes: 10 }, 200, h);
        }
        const code = genEmailCode();
        const exp = new Date(Date.now() + 10 * 60000).toISOString();
        const ch = await emailCodeHash(email, code, exp);
        const ins = await env.DB.prepare("INSERT INTO email_codes (email, purpose, user_id, code_hash, attempts, ip, created_at, expires_at) VALUES (?, 'login', ?, ?, 0, ?, ?, ?)")
          .bind(email, target.id, ch, cip, now, exp).run();
        const sent = await sendEmailCode(env, email, code, 'login');
        if (!sent.ok) {
          try { await env.DB.prepare('DELETE FROM email_codes WHERE id = ?').bind(ins.meta.last_row_id).run(); } catch (e) {}
          return json({ error: sent.error }, sent.status || 502, h);
        }
        return json({ ok: true, email: maskEmail(email), cooldown: 60, expireMinutes: 10 }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/auth/email/login') {
        const body = await readJson(request);
        const email = normEmail(body.email);
        const code = String(body.code == null ? '' : body.code).trim();
        if (!email) return json({ error: '邮箱格式不对，请检查一下' }, 400, h);
        if (!/^\d{6}$/.test(code)) return json({ error: '请输入 6 位数字验证码' }, 400, h);
        const user = await env.DB.prepare('SELECT id, username, nickname, role, title, avatar, bio, device_lock, COALESCE(points, 0) AS points, COALESCE(pet, \'xiaohei\') AS pet, COALESCE(skin, \'\') AS skin, email, email_verified_at, created_at FROM users WHERE email = ? AND email_verified_at IS NOT NULL').bind(email).first();
        const row = await env.DB.prepare("SELECT id, user_id, code_hash, attempts, expires_at FROM email_codes WHERE email = ? AND purpose = 'login' AND used_at IS NULL ORDER BY id DESC LIMIT 1").bind(email).first();
        // 账号不存在、验证码不存在或验证码不对统一返回同一句提示，避免枚举邮箱
        if (!user) return json({ error: '邮箱或验证码不正确，请重新获取验证码后再试' }, 400, h);
        const vr = await checkEmailCode(env, row, email, code, now);
        if (!vr.ok) return json({ error: '邮箱或验证码不正确，请重新获取验证码后再试' }, 400, h);
        const up = await env.DB.prepare('UPDATE email_codes SET used_at = ? WHERE id = ? AND used_at IS NULL').bind(now, row.id).run();
        if (!up.meta || !up.meta.changes) return json({ error: '验证码已失效，请重新获取' }, 400, h);

        const dev = getDevice(request, iph);
        if (user.device_lock) {
          const allowed = await env.DB.prepare('SELECT device_id FROM allowed_devices WHERE user_id = ?').bind(user.id).all();
          const ids = (allowed.results || []).map(function (r) { return r.device_id; });
          if (ids.length === 0 || ids.indexOf(dev.id) === -1) {
            await recordLogin(env, user.id, dev, iph, 0, now, cip);
            return json({ error: '该账号已开启设备锁，当前设备未授权（设备编号 ' + dev.id.slice(0, 8) + '…）。请在已授权的设备上登录，到「个人中心 → 登录设备」或联系管理员授权这台设备。' }, 403, h);
          }
        }
        const token = await createSession(env, user.id, dev.id, dev.label);
        await recordLogin(env, user.id, dev, iph, 1, now, cip);
        return json({ ok: true, token, user: { id: user.id, username: user.username, nickname: user.nickname || '', role: user.role || 'user', title: user.title || '', avatar: user.avatar || '', bio: user.bio || '', points: user.points || 0, pet: user.pet || 'xiaohei', skin: user.skin || '', created_at: user.created_at } }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/auth/logout') {
        const token = request.headers.get('X-Session-Token') || '';
        if (token) {
          const th = await sha256Hex(token);
          await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(th).run();
        }
        return json({ ok: true }, 200, h);
      }

      if (request.method === 'GET' && path === '/api/auth/me') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '未登录' }, 401, h);
        const tc = await env.DB.prepare('SELECT COUNT(*) AS c FROM threads WHERE user_id = ?').bind(user.id).first();
        const rc = await env.DB.prepare("SELECT COUNT(*) AS c FROM replies WHERE user_id = ? AND status = 'visible'").bind(user.id).first();
        return json({ user: { id: user.id, username: user.username, nickname: user.nickname || '', role: user.role || 'user', title: user.title || '', avatar: user.avatar || '', bio: user.bio || '', device_lock: user.device_lock ? 1 : 0, points: user.points || 0, pet: user.pet || 'xiaohei', skin: user.skin || '', email: user.email || '', email_verified_at: user.email_verified_at || '', created_at: user.created_at }, threadCount: (tc && tc.c) || 0, replyCount: (rc && rc.c) || 0 }, 200, h);
      }

      // ---------- 绑定邮箱（可选）----------
      if (request.method === 'POST' && path === '/api/me/email/send') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const body = await readJson(request);
        const email = normEmail(body.email);
        if (!email) return json({ error: '邮箱格式不对，请检查一下（例如 123456@qq.com）' }, 400, h);
        const ur = await env.DB.prepare('SELECT email, email_verified_at FROM users WHERE id = ?').bind(user.id).first();
        if (ur && ur.email === email && ur.email_verified_at) return json({ error: '你已经绑定了这个邮箱，不需要重复绑定' }, 400, h);
        const rate = await emailSendRate(env, email, 'bind', cip);
        if (rate) return json({ error: rate.error }, rate.status, h);
        const other = await env.DB.prepare('SELECT id FROM users WHERE email = ? AND id <> ?').bind(email, user.id).first();
        const code = genEmailCode();
        const exp = new Date(Date.now() + 10 * 60000).toISOString();
        const ch = await emailCodeHash(email, code, exp);
        const ins = await env.DB.prepare("INSERT INTO email_codes (email, purpose, user_id, code_hash, attempts, ip, created_at, expires_at) VALUES (?, 'bind', ?, ?, 0, ?, ?, ?)")
          .bind(email, user.id, ch, cip, now, exp).run();
        // 已被其他账号绑定的邮箱：照样记录验证码、返回同样的成功响应但不发信，避免借绑定接口探测邮箱是否被占用
        if (other) return json({ ok: true, email: maskEmail(email), cooldown: 60, expireMinutes: 10 }, 200, h);
        const sent = await sendEmailCode(env, email, code, 'bind');
        if (!sent.ok) {
          try { await env.DB.prepare('DELETE FROM email_codes WHERE id = ?').bind(ins.meta.last_row_id).run(); } catch (e) {}
          return json({ error: sent.error }, sent.status || 502, h);
        }
        return json({ ok: true, email: maskEmail(email), cooldown: 60, expireMinutes: 10 }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/me/email/verify') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const body = await readJson(request);
        const email = normEmail(body.email);
        const code = String(body.code == null ? '' : body.code).trim();
        if (!email) return json({ error: '邮箱格式不对，请检查一下' }, 400, h);
        if (!/^\d{6}$/.test(code)) return json({ error: '请输入 6 位数字验证码' }, 400, h);
        const row = await env.DB.prepare("SELECT id, user_id, code_hash, attempts, expires_at FROM email_codes WHERE email = ? AND purpose = 'bind' AND user_id = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1").bind(email, user.id).first();
        const vr = await checkEmailCode(env, row, email, code, now);
        if (!vr.ok) return json({ error: vr.error }, vr.status, h);
        const up = await env.DB.prepare('UPDATE email_codes SET used_at = ? WHERE id = ? AND used_at IS NULL').bind(now, row.id).run();
        if (!up.meta || !up.meta.changes) return json({ error: '验证码已失效，请重新获取' }, 400, h);
        const upd = await env.DB.prepare('UPDATE users SET email = ?, email_verified_at = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM users u2 WHERE u2.email = ? AND u2.id <> ?)').bind(email, now, user.id, email, user.id).run();
        if (!upd.meta || !upd.meta.changes) return json({ error: '验证码已失效或该邮箱暂不可用，请重新获取验证码' }, 400, h);
        await logSecurity(request, env, 'email_bind', 'user#' + user.id + ' -> ' + maskEmail(email));
        return json({ ok: true, email: email, email_verified_at: now }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/me/email/unbind') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const ur = await env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(user.id).first();
        if (!ur || !ur.email) return json({ error: '你还没有绑定邮箱' }, 400, h);
        const body = await readJson(request);
        if (String(body.confirm || '').trim() !== '解绑') return json({ error: '确认解绑请输入「解绑」两个字' }, 400, h);
        await env.DB.prepare('UPDATE users SET email = NULL, email_verified_at = NULL WHERE id = ?').bind(user.id).run();
        await env.DB.prepare("DELETE FROM email_codes WHERE email = ? AND user_id = ? AND purpose = 'bind'").bind(ur.email, user.id).run();
        await logSecurity(request, env, 'email_unbind', 'user#' + user.id + ' -x- ' + maskEmail(ur.email));
        return json({ ok: true }, 200, h);
      }

      if (request.method === 'GET' && path === '/api/me/threads') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '未登录' }, 401, h);
        const rows = await env.DB.prepare(
          `SELECT t.id, t.title, t.tag, t.status, COALESCE(t.anonymous, 0) AS anonymous, t.created_at,
                  (SELECT COUNT(*) FROM replies r WHERE r.thread_id = t.id AND r.status = 'visible') AS reply_count,
                  (SELECT COUNT(*) FROM likes l WHERE l.thread_id = t.id) AS like_count
           FROM threads t WHERE t.user_id = ? ORDER BY t.id DESC LIMIT 100`
        ).bind(user.id).all();
        return json({ list: rows.results || [] }, 200, h);
      }

      if (request.method === 'GET' && path === '/api/me/favorites') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '未登录' }, 401, h);
        const rows = await env.DB.prepare(
          `SELECT t.id, t.title, substr(t.content, 1, 120) AS excerpt, t.tag, t.nickname, t.pinned, t.featured, COALESCE(t.views, 0) AS views, COALESCE(t.anonymous, 0) AS anonymous, t.user_id AS author_id, t.created_at,
                  f.created_at AS fav_at,
                  (SELECT COUNT(*) FROM replies r WHERE r.thread_id = t.id AND r.status = 'visible') AS reply_count,
                  (SELECT COUNT(*) FROM likes l WHERE l.thread_id = t.id) AS like_count,
                  (SELECT COUNT(*) FROM images i WHERE i.thread_id = t.id) AS image_count
           FROM favorites f JOIN threads t ON t.id = f.thread_id
           WHERE f.user_id = ? AND t.status = 'visible'
           ORDER BY f.created_at DESC LIMIT 100`
        ).bind(user.id).all();
        const fBlocked = await getBlockedIds(env, user.id);
        const favList = (rows.results || []).filter(function (x) { return !x.author_id || fBlocked.indexOf(x.author_id) === -1; }).map(function (x) {
          if (x.anonymous) { x.nickname = '匿名同学'; x.author_id = null; }
          return x;
        });
        return json({ list: favList }, 200, h);
      }

      // ---------- 修改个人资料（头像 + 简介 + 昵称）----------
      if (request.method === 'POST' && path === '/api/me/profile') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const body = await readJson(request);
        const bio = clean(body.bio).slice(0, 100);
        if (containsLink(bio)) return json({ error: '简介里不能带网址链接' }, 400, h);
        let avatar = null;
        if (body.avatar !== undefined) {
          if (body.avatar === '' || body.avatar === null) {
            avatar = '';
          } else {
            const am = String(body.avatar).match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
            if (!am) return json({ error: '头像格式不支持（只支持 jpg / png / webp）' }, 400, h);
            if (am[2].length > 80000) return json({ error: '头像太大了（处理后不能超过约 60KB）' }, 400, h);
            avatar = String(body.avatar);
          }
        }
        // 显示昵称（可选）：留空 = 用用户名；不允许空格；允许和别人重复；不能冒充管理员/无主
        let nickname = null;
        if (body.nickname !== undefined) {
          const nk = String(body.nickname == null ? '' : body.nickname).replace(/\s+/g, '');
          if (nk) {
            if (!/^[A-Za-z0-9_\u4e00-\u9fa5]{2,12}$/.test(nk)) return json({ error: '昵称要 2～12 位，只能用中文、字母、数字、下划线，不能带空格' }, 400, h);
            if (/^(无主|管理员|站长|版主|官方|系统|admin|administrator|system)$/i.test(nk) || /(管理员|站长|版主|无主)/.test(nk)) return json({ error: '这个昵称不能用，换一个吧' }, 400, h);
            if (containsLink(nk)) return json({ error: '昵称里不能带网址链接' }, 400, h);
            if (findBanned(nk, env)) return json({ error: '昵称包含不允许的词，请修改后再试' }, 400, h);
          }
          nickname = nk;
        }
        if (avatar !== null) {
          await env.DB.prepare('UPDATE users SET avatar = ?, bio = ? WHERE id = ?').bind(avatar, bio, user.id).run();
        } else {
          await env.DB.prepare('UPDATE users SET bio = ? WHERE id = ?').bind(bio, user.id).run();
        }
        if (nickname !== null) {
          await env.DB.prepare('UPDATE users SET nickname = ? WHERE id = ?').bind(nickname, user.id).run();
          const dn = nickname || user.username;
          await env.DB.prepare('UPDATE threads SET nickname = ? WHERE user_id = ?').bind(dn, user.id).run();
          await env.DB.prepare('UPDATE replies SET nickname = ? WHERE user_id = ?').bind(dn, user.id).run();
        }
        const nu = await env.DB.prepare('SELECT id, username, nickname, role, title, avatar, bio, created_at FROM users WHERE id = ?').bind(user.id).first();
        return json({ ok: true, user: nu }, 200, h);
      }

      // ---------- 帖子图片 ----------
      let im = path.match(/^\/api\/images\/(\d+)$/);
      if (request.method === 'GET' && im) {
        const imgId = parseInt(im[1], 10);
        const row = await env.DB.prepare(
          "SELECT i.mime, i.data, i.thumb, i.reply_id FROM images i JOIN threads t ON t.id = i.thread_id LEFT JOIN replies r ON r.id = i.reply_id WHERE i.id = ? AND t.status = 'visible' AND (i.reply_id IS NULL OR i.reply_id = 0 OR r.status = 'visible')"
        ).bind(imgId).first();
        if (!row) return new Response(JSON.stringify({ error: '图片不存在' }), { status: 404, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, h) });
        const wantThumb = url.searchParams.get('thumb') === '1';
        const bin = atob((wantThumb && row.thumb) ? row.thumb : row.data);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const safeMime = ['image/jpeg', 'image/png', 'image/webp'].includes(row.mime) ? row.mime : 'application/octet-stream';
        return new Response(bytes, {
          status: 200,
          headers: {
            'Content-Type': safeMime,
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; sandbox",
            'Cache-Control': 'public, max-age=31536000, immutable',
            'Access-Control-Allow-Origin': h['Access-Control-Allow-Origin'] || '*'
          }
        });
      }

      // ---------- 我的登录设备 + 设备锁 ----------
      if (request.method === 'GET' && path === '/api/me/devices') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '未登录' }, 401, h);
        const dev = getDevice(request, iph);
        const al = await env.DB.prepare('SELECT device_id, label, added_at FROM allowed_devices WHERE user_id = ? ORDER BY added_at ASC').bind(user.id).all();
        const allowedIds = {};
        (al.results || []).forEach(function (a) { allowedIds[a.device_id] = 1; });
        const rows = await env.DB.prepare(
          'SELECT device_id, label, user_agent, first_seen, last_seen, login_count FROM devices WHERE user_id = ? ORDER BY last_seen DESC LIMIT 50'
        ).bind(user.id).all();
        const list = (rows.results || []).map(function (r) {
          return {
            device_id: r.device_id,
            short: String(r.device_id || '').slice(0, 8),
            label: r.label,
            user_agent: r.user_agent,
            first_seen: r.first_seen,
            last_seen: r.last_seen,
            login_count: r.login_count || 0,
            current: r.device_id === dev.id,
            allowed: !!allowedIds[r.device_id]
          };
        });
        const at = await env.DB.prepare(
          "SELECT device_id, MAX(device_label) AS label, MAX(created_at) AS last_at, COUNT(*) AS logins FROM login_logs WHERE user_id = ? AND success = 0 GROUP BY device_id ORDER BY last_at DESC LIMIT 20"
        ).bind(user.id).all();
        const attempts = (at.results || []).map(function (a) {
          return { device_id: a.device_id, short: String(a.device_id || '').slice(0, 8), label: a.label || '未知设备', last_at: a.last_at, logins: a.logins || 0, allowed: !!allowedIds[a.device_id] };
        });
        return json({
          current: { device_id: dev.id, short: dev.id.slice(0, 8), label: dev.label },
          device_lock: user.device_lock ? 1 : 0,
          allowed: al.results || [],
          list: list, attempts: attempts
        }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/me/device-lock') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const body = await readJson(request);
        const en = Number(body.enabled) ? 1 : 0;
        await env.DB.prepare('UPDATE users SET device_lock = ? WHERE id = ?').bind(en, user.id).run();
        if (en) {
          // 开启设备锁时始终把当前设备加入授权列表（避免在 B 设备重新开启时 B 设备反被锁在外面）
          const dev = getDevice(request, iph);
          await env.DB.prepare('INSERT OR IGNORE INTO allowed_devices (user_id, device_id, label, added_at) VALUES (?, ?, ?, ?)')
            .bind(user.id, dev.id, dev.label, now).run();
        }
        return json({ ok: true, device_lock: en }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/me/devices/add') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const body = await readJson(request);
        const did = clean(body.deviceId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
        if (!did) return json({ error: '设备编号不对' }, 400, h);
        const label = clean(body.label).slice(0, 40) || '未命名设备';
        await env.DB.prepare('INSERT OR REPLACE INTO allowed_devices (user_id, device_id, label, added_at) VALUES (?, ?, ?, ?)')
          .bind(user.id, did, label, now).run();
        return json({ ok: true }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/me/devices/remove') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const body = await readJson(request);
        const did = clean(body.deviceId).slice(0, 64);
        const curDev = getDevice(request, iph);
        if (user.device_lock && did === curDev.id) return json({ error: '不能移除当前正在使用的设备授权，请换一台设备登录后再移除' }, 400, h);
        await env.DB.prepare('DELETE FROM allowed_devices WHERE user_id = ? AND device_id = ?').bind(user.id, did).run();
        return json({ ok: true }, 200, h);
      }

      // ---------- 关注 ----------
      let fm = path.match(/^\/api\/users\/(\d+)\/follow$/);
      if (request.method === 'POST' && fm) {
        const uid = parseInt(fm[1], 10);
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        if (uid === user.id) return json({ error: '不能关注自己' }, 400, h);
        const target = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(uid).first();
        if (!target) return json({ error: '用户不存在' }, 404, h);
        const exist = await env.DB.prepare('SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?').bind(user.id, uid).first();
        if (exist) await env.DB.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').bind(user.id, uid).run();
        else {
          if (await isBlockedBetween(env, user.id, uid)) return json({ error: '无法关注该用户' }, 403, h);
          await env.DB.prepare('INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)').bind(user.id, uid, now).run();
          try {
            const dn = user.nickname || user.username;
            await addNotification(env, uid, 'system', { from_user_id: user.id, text: dn + ' 关注了你' });
          } catch (e) {}
        }
        const c = await env.DB.prepare('SELECT COUNT(*) AS c FROM follows WHERE following_id = ?').bind(uid).first();
        const mutual = await isMutualFollow(env, user.id, uid);
        return json({ ok: true, following: !exist, mutual: mutual, follower_count: (c && c.c) || 0 }, 200, h);
      }
      if (request.method === 'GET' && path === '/api/me/following') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const rows = await env.DB.prepare(
          `SELECT u.id, u.username, COALESCE(u.nickname, '') AS nickname, COALESCE(u.avatar, '') AS avatar, COALESCE(u.bio, '') AS bio, COALESCE(u.title, '') AS title, f.created_at AS followed_at,
                  CASE WHEN EXISTS (SELECT 1 FROM follows b WHERE b.follower_id = u.id AND b.following_id = ?) THEN 1 ELSE 0 END AS mutual,
                  (SELECT COUNT(*) FROM messages m WHERE m.read_at IS NULL AND m.from_id = u.id AND m.to_id = ?) AS unread
           FROM follows f JOIN users u ON u.id = f.following_id
           WHERE f.follower_id = ? ORDER BY f.created_at DESC LIMIT 200`
        ).bind(user.id, user.id, user.id).all();
        return json({ list: rows.results || [] }, 200, h);
      }

      // ---------- 个人黑名单 ----------
      let bm = path.match(/^\/api\/users\/(\d+)\/block$/);
      if (request.method === 'POST' && bm) {
        const uid = parseInt(bm[1], 10);
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        if (uid === user.id) return json({ error: '不能拉黑自己' }, 400, h);
        const target = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(uid).first();
        if (!target) return json({ error: '用户不存在' }, 404, h);
        const exist = await env.DB.prepare('SELECT 1 AS x FROM blocks WHERE blocker_id = ? AND blocked_id = ?').bind(user.id, uid).first();
        if (exist) await env.DB.prepare('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?').bind(user.id, uid).run();
        else await env.DB.prepare('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)').bind(user.id, uid, now).run();
        return json({ ok: true, blocked: !exist }, 200, h);
      }
      if (request.method === 'GET' && path === '/api/me/blocks') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const rows = await env.DB.prepare(
          `SELECT b.blocked_id AS id, b.created_at AS blocked_at, u.username, COALESCE(u.nickname, '') AS nickname, COALESCE(u.avatar, '') AS avatar, COALESCE(u.title, '') AS title
           FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = ? ORDER BY b.created_at DESC`
        ).bind(user.id).all();
        return json({ list: rows.results || [] }, 200, h);
      }

      // ---------- 私聊 ----------
      if (request.method === 'GET' && path === '/api/me/conversations') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const rows = await env.DB.prepare(
          'SELECT id, from_id, to_id, content, read_at, created_at FROM messages WHERE from_id = ? OR to_id = ? ORDER BY id DESC LIMIT 400'
        ).bind(user.id, user.id).all();
        const blockRows = await env.DB.prepare('SELECT blocker_id, blocked_id FROM blocks WHERE blocker_id = ? OR blocked_id = ?').bind(user.id, user.id).all();
        const blockedEither = {};
        (blockRows.results || []).forEach(function (b) { blockedEither[b.blocker_id === user.id ? b.blocked_id : b.blocker_id] = 1; });
        const map = {};
        for (const msg of (rows.results || [])) {
          const other = msg.from_id === user.id ? msg.to_id : msg.from_id;
          if (blockedEither[other]) continue;
          if (!map[other]) {
            if (!(await isMutualFollow(env, user.id, other))) continue;
            map[other] = { user_id: other, last_text: msg.content, last_at: msg.created_at, last_from_me: msg.from_id === user.id, unread: 0 };
          }
          if (msg.to_id === user.id && !msg.read_at) map[other].unread++;
        }
        const list = [];
        for (const k of Object.keys(map)) {
          const pid = parseInt(k, 10);
          const u = await env.DB.prepare('SELECT id, username, nickname, avatar FROM users WHERE id = ?').bind(pid).first();
          if (!u) continue;
          list.push(Object.assign(map[k], { username: u.username, nickname: u.nickname || '', avatar: u.avatar || '' }));
        }
        list.sort(function (a, b) { return String(b.last_at).localeCompare(String(a.last_at)); });
        return json({ list: list }, 200, h);
      }

      let msm = path.match(/^\/api\/messages\/(\d+)$/);
      if (request.method === 'GET' && msm) {
        const otherId = parseInt(msm[1], 10);
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const other = await env.DB.prepare('SELECT id, username, nickname, avatar FROM users WHERE id = ?').bind(otherId).first();
        if (!other) return json({ error: '用户不存在' }, 404, h);
        const blockedByMe = await getBlockedIds(env, user.id);
        const blk = await env.DB.prepare('SELECT 1 AS x FROM blocks WHERE blocker_id = ? AND blocked_id = ?').bind(otherId, user.id).first();
        const iBlocked = blockedByMe.indexOf(otherId) !== -1;
        const blockedMe = !!blk;
        const mutual = await isMutualFollow(env, user.id, otherId);
        const iFollow = !!(await env.DB.prepare('SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?').bind(user.id, otherId).first());
        const followsMe = !!(await env.DB.prepare('SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?').bind(otherId, user.id).first());
        let rows = { results: [] };
        if (!iBlocked && !blockedMe && mutual) {
          await env.DB.prepare("UPDATE messages SET read_at = ? WHERE from_id = ? AND to_id = ? AND read_at IS NULL").bind(now, otherId, user.id).run();
          rows = await env.DB.prepare(
            'SELECT id, from_id, to_id, content, read_at, created_at FROM messages WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?) ORDER BY id ASC LIMIT 300'
          ).bind(user.id, otherId, otherId, user.id).all();
        }
        const cons = await env.DB.prepare('SELECT id, consenter_id, created_at, expires_at FROM chat_consents WHERE user_a = ? AND user_b = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY id DESC LIMIT 1')
          .bind(Math.min(user.id, otherId), Math.max(user.id, otherId), now).first();
        return json({
          user: { id: other.id, username: other.username, nickname: other.nickname || '', avatar: other.avatar || '' },
          messages: rows.results || [],
          i_blocked: iBlocked, blocked_me: blockedMe,
          mutual: mutual, i_follow: iFollow, follows_me: followsMe,
          need_mutual: (!iBlocked && !blockedMe && !mutual),
          consent: cons ? { id: cons.id, by_me: cons.consenter_id === user.id, created_at: cons.created_at, expires_at: cons.expires_at } : null
        }, 200, h);
      }

      if (request.method === 'POST' && msm) {
        const otherId = parseInt(msm[1], 10);
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        if (otherId === user.id) return json({ error: '不能给自己发私聊' }, 400, h);
        const other = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(otherId).first();
        if (!other) return json({ error: '用户不存在' }, 404, h);
        const blockedByMe = await getBlockedIds(env, user.id);
        if (blockedByMe.indexOf(otherId) !== -1) return json({ error: '你已拉黑对方，取消拉黑后才能私聊' }, 403, h);
        const blk = await env.DB.prepare('SELECT 1 AS x FROM blocks WHERE blocker_id = ? AND blocked_id = ?').bind(otherId, user.id).first();
        if (blk) return json({ error: '对方已拉黑你，无法发送私聊' }, 403, h);
        if (!(await isMutualFollow(env, user.id, otherId))) {
          return json({ error: '互相关注后才能私聊，先去对方主页点个关注，等对方回关吧～' }, 403, h);
        }
        const body = await readJson(request);
        const content = clean(body.content);
        if (!content) return json({ error: '消息不能为空' }, 400, h);
        if (content.length > 300) return json({ error: '私聊消息最多 300 字' }, 400, h);
        if (containsLink(content)) return json({ error: '私聊不能发送网址链接' }, 400, h);
        if (findBanned(content, env)) return json({ error: '内容包含不允许的词，请修改后再发' }, 400, h);
        const recent = await env.DB.prepare('SELECT COUNT(*) AS c FROM messages WHERE from_id = ? AND created_at > ?').bind(user.id, new Date(Date.now() - 60000).toISOString()).first();
        if ((recent && recent.c) >= 10) return json({ error: '发消息太快了，休息一分钟再发～' }, 429, h);
        const res = await env.DB.prepare('INSERT INTO messages (from_id, to_id, content, read_at, created_at) VALUES (?, ?, ?, NULL, ?)').bind(user.id, otherId, content, now).run();
        const mid = res.meta.last_row_id;
        try {
          const dn = user.nickname || user.username;
          await addNotification(env, otherId, 'message', { from_user_id: user.id, text: dn + ' 给你发了一条私聊：' + content.replace(/\s+/g, ' ').slice(0, 40) });
        } catch (e) {}
        return json({ ok: true, id: mid, created_at: now }, 201, h);
      }

      let csm = path.match(/^\/api\/messages\/(\d+)\/consent$/);
      if (request.method === 'POST' && csm) {
        const otherId = parseInt(csm[1], 10);
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const other = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(otherId).first();
        if (!other) return json({ error: '用户不存在' }, 404, h);
        const body = await readJson(request);
        const reason = clean(body.reason).slice(0, 100);
        const a = Math.min(user.id, otherId), b = Math.max(user.id, otherId);
        const exp = new Date(Date.now() + 7 * 86400000).toISOString();
        const res = await env.DB.prepare('INSERT INTO chat_consents (user_a, user_b, consenter_id, reason, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(a, b, user.id, reason, now, exp).run();
        return json({ ok: true, id: res.meta.last_row_id, expires_at: exp }, 200, h);
      }
      let csvm = path.match(/^\/api\/messages\/(\d+)\/consent\/revoke$/);
      if (request.method === 'POST' && csvm) {
        const otherId = parseInt(csvm[1], 10);
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const a = Math.min(user.id, otherId), b = Math.max(user.id, otherId);
        await env.DB.prepare('UPDATE chat_consents SET revoked_at = ? WHERE user_a = ? AND user_b = ? AND consenter_id = ? AND revoked_at IS NULL').bind(now, a, b, user.id).run();
        return json({ ok: true }, 200, h);
      }

      // ---------- 信箱通知 ----------
      if (request.method === 'GET' && path === '/api/me/notifications') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const filter = clean(url.searchParams.get('filter'));
        // 匿名回复：通知里不暴露真实发件人（历史数据也按 replies.anonymous 兜底隐藏）；拉黑关系双方的通知互相隐藏
        const notifSelect =
          `SELECT n.id, n.type,
                  CASE WHEN n.type = 'reply' AND (COALESCE(rr.anonymous, 0) = 1 OR n.text LIKE '匿名同学 %') THEN NULL ELSE n.from_user_id END AS from_user_id,
                  n.thread_id, n.reply_id, n.gift_id, n.text, n.read_at, n.created_at,
                  CASE WHEN n.type = 'reply' AND (COALESCE(rr.anonymous, 0) = 1 OR n.text LIKE '匿名同学 %') THEN '' ELSE COALESCE(u.username, '') END AS from_username,
                  CASE WHEN n.type = 'reply' AND (COALESCE(rr.anonymous, 0) = 1 OR n.text LIKE '匿名同学 %') THEN '' ELSE COALESCE(u.nickname, '') END AS from_nickname,
                  CASE WHEN n.type = 'reply' AND (COALESCE(rr.anonymous, 0) = 1 OR n.text LIKE '匿名同学 %') THEN '' ELSE COALESCE(u.avatar, '') END AS from_avatar
           FROM notifications n
           LEFT JOIN users u ON u.id = n.from_user_id
           LEFT JOIN replies rr ON rr.id = n.reply_id`;
        const notifBlockCond =
          `(n.from_user_id IS NULL OR NOT EXISTS (
             SELECT 1 FROM blocks b
             WHERE (b.blocker_id = ? AND b.blocked_id = n.from_user_id)
                OR (b.blocker_id = n.from_user_id AND b.blocked_id = ?)
           ))`;
        let rows;
        if (filter === 'reply' || filter === 'message' || filter === 'system' || filter === 'gift') {
          rows = await env.DB.prepare(
            `${notifSelect}
             WHERE n.user_id = ? AND n.type = ? AND ${notifBlockCond}
             ORDER BY n.id DESC LIMIT 100`
          ).bind(user.id, filter, user.id, user.id).all();
        } else {
          rows = await env.DB.prepare(
            `${notifSelect}
             WHERE n.user_id = ? AND ${notifBlockCond}
             ORDER BY n.id DESC LIMIT 100`
          ).bind(user.id, user.id, user.id).all();
        }
        return json({ list: rows.results || [] }, 200, h);
      }
      if (request.method === 'POST' && path === '/api/me/notifications/read') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const body = await readJson(request);
        const nid = parseInt(body.id, 10) || 0;
        if (nid) await env.DB.prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?').bind(now, nid, user.id).run();
        else await env.DB.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').bind(now, user.id).run();
        return json({ ok: true }, 200, h);
      }
      if (request.method === 'GET' && path === '/api/me/inbox/count') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '未登录' }, 401, h);
        const nr = await env.DB.prepare(
          `SELECT COUNT(*) AS c FROM notifications n
           WHERE n.user_id = ? AND n.read_at IS NULL
             AND (n.from_user_id IS NULL OR NOT EXISTS (
               SELECT 1 FROM blocks b
               WHERE (b.blocker_id = ? AND b.blocked_id = n.from_user_id)
                  OR (b.blocker_id = n.from_user_id AND b.blocked_id = ?)
             ))`
        ).bind(user.id, user.id, user.id).first();
        // 未读私聊只统计「互关且双方没有拉黑」的会话，与消息页真正会标记已读的条件一致，避免红点永远清不掉
        const mr = await env.DB.prepare(
          `SELECT COUNT(*) AS c FROM messages m
           WHERE m.to_id = ? AND m.read_at IS NULL
             AND EXISTS (SELECT 1 FROM follows f1 WHERE f1.follower_id = ? AND f1.following_id = m.from_id)
             AND EXISTS (SELECT 1 FROM follows f2 WHERE f2.follower_id = m.from_id AND f2.following_id = ?)
             AND NOT EXISTS (
               SELECT 1 FROM blocks b
               WHERE (b.blocker_id = ? AND b.blocked_id = m.from_id)
                  OR (b.blocker_id = m.from_id AND b.blocked_id = ?)
             )`
        ).bind(user.id, user.id, user.id, user.id, user.id).first();
        const nn = (nr && nr.c) || 0, mm = (mr && mr.c) || 0;
        return json({ notifications: nn, messages: mm, total: nn + mm }, 200, h);
      }

      // ---------- 皮肤系统 / 宠物系统（积分兑换）----------
      if (request.method === 'GET' && path === '/api/shop/items') {
        const viewer = request.headers.get('X-Session-Token') ? await getAuthUser(request, env) : null;
        const rows = await env.DB.prepare('SELECT id, kind, code, name, description, price, sort FROM shop_items WHERE enabled = 1 ORDER BY kind ASC, sort ASC, id ASC').all();
        let owned = [];
        if (viewer) {
          const orow = await env.DB.prepare('SELECT si.code FROM user_items ui JOIN shop_items si ON si.id = ui.item_id WHERE ui.user_id = ?').bind(viewer.id).all();
          owned = (orow.results || []).map(function (x) { return x.code; });
        }
        return json({ items: rows.results || [], owned: owned, pet: viewer ? (viewer.pet || 'xiaohei') : '', skin: viewer ? (viewer.skin || '') : '', points: viewer ? (viewer.points || 0) : 0 }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/shop/buy') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录再兑换' }, 401, h);
        const body = await readJson(request);
        const code = clean(body.code).slice(0, 40);
        const item = await env.DB.prepare('SELECT id, kind, code, name, price FROM shop_items WHERE code = ? AND enabled = 1').bind(code).first();
        if (!item) return json({ error: '商品不存在或已下架' }, 404, h);
        const own = await env.DB.prepare('SELECT 1 AS x FROM user_items WHERE user_id = ? AND item_id = ?').bind(user.id, item.id).first();
        if (own) return json({ error: '你已经拥有这个了' }, 409, h);
        const price = Math.max(0, parseInt(item.price, 10) || 0);
        // 先原子占位拥有权，再扣积分；并发重复购买时只有一个请求能插入成功，不会重复扣分
        const ins = await env.DB.prepare('INSERT OR IGNORE INTO user_items (user_id, item_id, acquired_at) VALUES (?, ?, ?)').bind(user.id, item.id, now).run();
        if (!ins.meta || !ins.meta.changes) return json({ error: '你已经拥有这个了' }, 409, h);
        if (price > 0) {
          const ded = await env.DB.prepare('UPDATE users SET points = points - ? WHERE id = ? AND points >= ?').bind(price, user.id, price).run();
          if (!ded.meta || !ded.meta.changes) {
            await env.DB.prepare('DELETE FROM user_items WHERE user_id = ? AND item_id = ?').bind(user.id, item.id).run();
            return json({ error: '积分不够，需要 ' + price + ' 积分' }, 400, h);
          }
          await env.DB.prepare('INSERT INTO point_logs (user_id, delta, reason, created_at) VALUES (?, ?, ?, ?)').bind(user.id, -price, '兑换' + (item.kind === 'pet' ? '宠物' : '皮肤') + '「' + item.name + '」', now).run();
        }
        const ur = await env.DB.prepare('SELECT COALESCE(points, 0) AS points FROM users WHERE id = ?').bind(user.id).first();
        return json({ ok: true, code: item.code, points: (ur && ur.points) || 0 }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/me/pet') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const body = await readJson(request);
        const pet = clean(body.pet);
        if (PET_KEYS.indexOf(pet) === -1) return json({ error: '没有这只宠物' }, 400, h);
        if (pet !== 'xiaohei') {
          const code = PET_ITEM_CODE[pet];
          const own = await env.DB.prepare('SELECT si.id FROM user_items ui JOIN shop_items si ON si.id = ui.item_id WHERE ui.user_id = ? AND si.code = ?').bind(user.id, code).first();
          if (!own) return json({ error: '还没有解锁这只宠物，先到「积分中心 → 宠物系统」兑换吧' }, 403, h);
        }
        await env.DB.prepare("UPDATE users SET pet = ? WHERE id = ?").bind(pet, user.id).run();
        return json({ ok: true, pet: pet }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/me/skin') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const body = await readJson(request);
        const skin = clean(body.skin);
        if (SKIN_KEYS.indexOf(skin) === -1) return json({ error: '没有这个皮肤' }, 400, h);
        const saved = (skin === 'light' || skin === 'dark') ? '' : skin;
        if (saved) {
          const code = SKIN_ITEM_CODE[skin];
          const own = await env.DB.prepare('SELECT si.id FROM user_items ui JOIN shop_items si ON si.id = ui.item_id WHERE ui.user_id = ? AND si.code = ?').bind(user.id, code).first();
          if (!own) return json({ error: '还没有解锁这款皮肤，先到「积分中心 → 皮肤系统」兑换吧' }, 403, h);
        }
        await env.DB.prepare('UPDATE users SET skin = ? WHERE id = ?').bind(saved, user.id).run();
        return json({ ok: true, skin: skin }, 200, h);
      }

      // ---------- 积分与签到 ----------
      if (request.method === 'GET' && path === '/api/me/points') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '未登录' }, 401, h);
        const cfg = await getPointsCfg(env);
        const today = cnDate(0), yest = cnDate(-1);
        const ur = await env.DB.prepare('SELECT COALESCE(points, 0) AS points FROM users WHERE id = ?').bind(user.id).first();
        const last = await env.DB.prepare('SELECT sign_date, streak, reward FROM signins WHERE user_id = ? ORDER BY sign_date DESC LIMIT 1').bind(user.id).first();
        const signedToday = !!(last && last.sign_date === today);
        let streak = 0;
        if (last && (last.sign_date === today || last.sign_date === yest)) streak = last.streak || 1;
        const nextStreak = signedToday ? streak : ((last && last.sign_date === yest) ? streak + 1 : 1);
        let nextReward = cfg.signBase + (nextStreak - 1) * cfg.signStreakStep;
        if (cfg.signStreakMax > 0) nextReward = Math.min(cfg.signStreakMax, nextReward);
        if (nextReward < 0) nextReward = 0;
        const pending = await env.DB.prepare("SELECT id, title, cost, created_at FROM title_requests WHERE user_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 1").bind(user.id).first();
        const recent = await env.DB.prepare('SELECT id, title, cost, status, reason, created_at, handled_at FROM title_requests WHERE user_id = ? ORDER BY id DESC LIMIT 10').bind(user.id).all();
        return json({
          points: (ur && ur.points) || 0,
          signed_today: signedToday,
          streak: streak,
          next_streak: nextStreak,
          next_reward: nextReward,
          current_title: user.title || '',
          config: {
            intro: cfg.intro, signBase: cfg.signBase, signStreakStep: cfg.signStreakStep,
            signStreakMax: cfg.signStreakMax, titleCost: cfg.titleCost, titleMin: cfg.titleMin, titleMax: cfg.titleMax,
            titleRefundOnReject: cfg.titleRefundOnReject
          },
          pending_request: pending || null,
          requests: recent.results || []
        }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/me/signin') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录再签到' }, 401, h);
        const cfg = await getPointsCfg(env);
        const today = cnDate(0), yest = cnDate(-1);
        const exist = await env.DB.prepare('SELECT 1 AS x FROM signins WHERE user_id = ? AND sign_date = ?').bind(user.id, today).first();
        if (exist) return json({ error: '今天已经签到过了，明天再来～' }, 409, h);
        const last = await env.DB.prepare('SELECT sign_date, streak FROM signins WHERE user_id = ? ORDER BY sign_date DESC LIMIT 1').bind(user.id).first();
        const streak = (last && last.sign_date === yest) ? ((last.streak || 1) + 1) : 1;
        let reward = cfg.signBase + (streak - 1) * cfg.signStreakStep;
        if (cfg.signStreakMax > 0) reward = Math.min(cfg.signStreakMax, reward);
        if (cfg.signDailyCap > 0) {
          // 每日获得上限：按北京时间当天 0 点～次日 0 点换算成 UTC 时间范围统计（created_at 是 UTC ISO 字符串）
          const dayStart = new Date(cnDate(0) + 'T00:00:00+08:00').toISOString();
          const dayEnd = new Date(cnDate(1) + 'T00:00:00+08:00').toISOString();
          const dayLogs = await env.DB.prepare('SELECT COALESCE(SUM(delta), 0) AS s FROM point_logs WHERE user_id = ? AND delta > 0 AND created_at >= ? AND created_at < ?').bind(user.id, dayStart, dayEnd).first();
          const remain = Math.max(0, cfg.signDailyCap - ((dayLogs && dayLogs.s) || 0));
          reward = Math.min(reward, remain);
        }
        if (reward < 0) reward = 0;
        try {
          await env.DB.prepare('INSERT INTO signins (user_id, sign_date, reward, streak, created_at) VALUES (?, ?, ?, ?, ?)').bind(user.id, today, reward, streak, now).run();
        } catch (e) {
          return json({ error: '今天已经签到过了，明天再来～' }, 409, h);
        }
        await env.DB.prepare('UPDATE users SET points = COALESCE(points, 0) + ? WHERE id = ?').bind(reward, user.id).run();
        await env.DB.prepare('INSERT INTO point_logs (user_id, delta, reason, created_at) VALUES (?, ?, ?, ?)').bind(user.id, reward, '每日签到（连续 ' + streak + ' 天）', now).run();
        const ur = await env.DB.prepare('SELECT COALESCE(points, 0) AS points FROM users WHERE id = ?').bind(user.id).first();
        return json({ ok: true, reward: reward, streak: streak, points: (ur && ur.points) || 0 }, 200, h);
      }

      if (request.method === 'GET' && path === '/api/me/point-logs') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '未登录' }, 401, h);
        const rows = await env.DB.prepare('SELECT id, delta, reason, created_at FROM point_logs WHERE user_id = ? ORDER BY id DESC LIMIT 100').bind(user.id).all();
        return json({ list: rows.results || [] }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/me/title-request') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录' }, 401, h);
        const cfg = await getPointsCfg(env);
        const body = await readJson(request);
        const title = clean(body.title).replace(/\s+/g, '');
        if (title.length < cfg.titleMin || title.length > cfg.titleMax) return json({ error: '称号要 ' + cfg.titleMin + '～' + cfg.titleMax + ' 个字，不能带空格' }, 400, h);
        if (!/^[A-Za-z0-9_\u4e00-\u9fa5]+$/.test(title)) return json({ error: '称号只能用中文、字母、数字、下划线' }, 400, h);
        if (/^(无主|管理员|站长|版主|官方|系统|admin|administrator|system)$/i.test(title) || /(管理员|站长|版主|无主)/.test(title)) return json({ error: '这个称号不能用，换一个吧' }, 400, h);
        if (containsLink(title) || findBanned(title, env)) return json({ error: '称号包含不允许的内容' }, 400, h);
        const pend = await env.DB.prepare("SELECT id FROM title_requests WHERE user_id = ? AND status = 'pending' LIMIT 1").bind(user.id).first();
        if (pend) return json({ error: '你已有一个称号申请正在审核中，请等待处理' }, 409, h);
        if (cfg.titleCooldownDays > 0) {
          const lastReq = await env.DB.prepare('SELECT created_at FROM title_requests WHERE user_id = ? ORDER BY id DESC LIMIT 1').bind(user.id).first();
          if (lastReq && lastReq.created_at) {
            const nextOk = new Date(lastReq.created_at).getTime() + cfg.titleCooldownDays * 86400000;
            if (Date.now() < nextOk) {
              const dt = new Date(nextOk.getTime() + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
              return json({ error: '两次称号申请需间隔 ' + cfg.titleCooldownDays + ' 天，' + dt + '（北京时间）之后才能再次申请' }, 429, h);
            }
          }
        }
        const ur = await env.DB.prepare('SELECT COALESCE(points, 0) AS points FROM users WHERE id = ?').bind(user.id).first();
        const pts = (ur && ur.points) || 0;
        if (pts < cfg.titleCost) return json({ error: '积分不够，需要 ' + cfg.titleCost + ' 积分，你当前有 ' + pts + ' 积分' }, 400, h);
        // 先占位，再让 id 最小的 pending 申请胜出；避免并发请求同时通过「没有待审申请」检查后重复扣分
        const ins = await env.DB.prepare("INSERT INTO title_requests (user_id, title, cost, status, created_at) VALUES (?, ?, ?, 'pending', ?)").bind(user.id, title, cfg.titleCost, now).run();
        const reqId = ins.meta.last_row_id;
        const firstPending = await env.DB.prepare("SELECT id FROM title_requests WHERE user_id = ? AND status = 'pending' ORDER BY id ASC LIMIT 1").bind(user.id).first();
        if (!firstPending || firstPending.id !== reqId) {
          await env.DB.prepare('DELETE FROM title_requests WHERE id = ?').bind(reqId).run();
          return json({ error: '你已有一个称号申请正在审核中，请等待处理' }, 409, h);
        }
        if (cfg.titleCost > 0) {
          const ded = await env.DB.prepare('UPDATE users SET points = points - ? WHERE id = ? AND points >= ?').bind(cfg.titleCost, user.id, cfg.titleCost).run();
          if (!ded.meta || !ded.meta.changes) {
            await env.DB.prepare('DELETE FROM title_requests WHERE id = ?').bind(reqId).run();
            return json({ error: '积分不够，需要 ' + cfg.titleCost + ' 积分' }, 400, h);
          }
          await env.DB.prepare('INSERT INTO point_logs (user_id, delta, reason, created_at) VALUES (?, ?, ?, ?)').bind(user.id, -cfg.titleCost, '申请自定义称号「' + title + '」', now).run();
        }
        return json({ ok: true, message: '已提交称号申请，等待管理员审核' }, 200, h);
      }

      // ---------- 侵权 / 违法不良信息举报（公开提交，需要图形验证码）----------
      if (request.method === 'POST' && path === '/api/complaints') {
        const body = await readJson(request);
        if (!(await verifyCaptcha(env, body.captchaId, body.captchaCode))) {
          return json({ error: '图形验证码错误或已过期，请点击图片换一张重试' }, 400, h);
        }
        const type = clean(body.type).slice(0, 20) || '其他';
        if (['侵权投诉', '违法不良信息', '隐私泄露', '其他'].indexOf(type) === -1) return json({ error: '举报类型不对' }, 400, h);
        const target = clean(body.target).slice(0, 300);
        const description = clean(body.description).slice(0, 1000);
        const contact = clean(body.contact).slice(0, 100);
        if (!target) return json({ error: '请填写涉及的帖子链接、标题或用户' }, 400, h);
        if (description.length < 5) return json({ error: '请把情况写清楚一些（至少 5 个字）' }, 400, h);
        const recent = await env.DB.prepare('SELECT COUNT(*) AS c FROM complaints WHERE ip_hash = ? AND created_at > ?').bind(iph, new Date(Date.now() - 86400000).toISOString()).first();
        if ((recent && recent.c) >= 10) return json({ error: '今天提交的举报太多了，请明天再试' }, 429, h);
        const res = await env.DB.prepare('INSERT INTO complaints (type, target, description, contact, ip_hash, status, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)')
          .bind(type, target, description, contact, iph, now).run();
        return json({ ok: true, id: res.meta.last_row_id }, 201, h);
      }

      // ---------- 我的礼包 / 礼包兑换码 ----------
      if (request.method === 'GET' && path === '/api/me/gifts') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '未登录' }, 401, h);
        const rows = await env.DB.prepare(
          `SELECT g.id, g.title, g.points, g.status, g.created_at,
                  COALESCE(si.name, '') AS item_name, COALESCE(si.kind, '') AS item_kind, COALESCE(si.code, '') AS item_code
           FROM gift_packs g LEFT JOIN shop_items si ON si.id = g.item_id
           WHERE g.user_id = ? AND g.status = 'pending' ORDER BY g.id DESC LIMIT 50`
        ).bind(user.id).all();
        return json({ list: rows.results || [] }, 200, h);
      }
      let gcm = path.match(/^\/api\/me\/gifts\/(\d+)\/claim$/);
      if (request.method === 'POST' && gcm) {
        const gid = parseInt(gcm[1], 10);
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录再领取' }, 401, h);
        const gift = await env.DB.prepare('SELECT * FROM gift_packs WHERE id = ? AND user_id = ?').bind(gid, user.id).first();
        if (!gift) return json({ error: '礼包不存在' }, 404, h);
        if (gift.status !== 'pending') return json({ error: '这个礼包已经领取过了' }, 409, h);
        const up = await env.DB.prepare("UPDATE gift_packs SET status = 'claimed', claimed_at = ? WHERE id = ? AND status = 'pending'").bind(now, gid).run();
        if (!up.meta || !up.meta.changes) return json({ error: '这个礼包已经领取过了' }, 409, h);
        const res = await grantGiftContent(env, gift, user.id, now);
        await env.DB.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND gift_id = ? AND read_at IS NULL').bind(now, user.id, gid).run();
        const ur = await env.DB.prepare('SELECT COALESCE(points, 0) AS points FROM users WHERE id = ?').bind(user.id).first();
        return json({ ok: true, title: gift.title, points: (ur && ur.points) || 0, got_item: res.gotItem ? res.gotItem.name : '', note: res.note }, 200, h);
      }
      if (request.method === 'POST' && path === '/api/me/gifts/redeem') {
        const user = await getAuthUser(request, env);
        if (!user) return json({ error: '请先登录再兑换' }, 401, h);
        const body = await readJson(request);
        const code = clean(body.code).toUpperCase().replace(/\s+/g, '');
        if (!code) return json({ error: '请输入兑换码' }, 400, h);
        const gift = await env.DB.prepare('SELECT * FROM gift_packs WHERE code = ? AND user_id IS NULL').bind(code).first();
        if (!gift) return json({ error: '兑换码不存在，请检查有没有输错' }, 404, h);
        if (gift.status !== 'unused') return json({ error: '这个兑换码已经被使用过了' }, 409, h);
        if (gift.item_id) {
          const own = await env.DB.prepare('SELECT 1 AS x FROM user_items WHERE user_id = ? AND item_id = ?').bind(user.id, gift.item_id).first();
          if (own) return json({ error: '你已经拥有礼包中的商品了，无需重复兑换（未消耗兑换码）' }, 400, h);
        }
        const up = await env.DB.prepare("UPDATE gift_packs SET status = 'used', used_by = ?, claimed_at = ? WHERE id = ? AND status = 'unused'").bind(user.id, now, gift.id).run();
        if (!up.meta || !up.meta.changes) return json({ error: '这个兑换码已经被使用过了' }, 409, h);
        const res = await grantGiftContent(env, gift, user.id, now);
        const ur = await env.DB.prepare('SELECT COALESCE(points, 0) AS points FROM users WHERE id = ?').bind(user.id).first();
        return json({ ok: true, title: gift.title, points: (ur && ur.points) || 0, got_item: res.gotItem ? res.gotItem.name : '', note: res.note }, 200, h);
      }

      // ---------- 管理接口 ----------
      if (path.startsWith('/api/admin/')) {
        if (!env.ADMIN_TOKEN) return json({ error: '管理员口令未配置：请在 Worker 设置里添加 Secret：ADMIN_TOKEN' }, 503, h);
        const gate = await checkAdmin(request, env, iph);
        if (gate) return json({ error: gate.error }, gate.status, h);
      }

      if (request.method === 'GET' && path === '/api/admin/threads') {
        const rows = await env.DB.prepare(
          `SELECT t.id, t.title, t.tag, t.nickname, t.status, t.pinned, t.featured, t.bg_color, COALESCE(t.anonymous, 0) AS anonymous,
                  COALESCE((SELECT u.username FROM users u WHERE u.id = t.user_id), '') AS author_username,
                  COALESCE((SELECT u.nickname FROM users u WHERE u.id = t.user_id), '') AS author_nickname,
                  t.created_at,
                  (SELECT COUNT(*) FROM replies r WHERE r.thread_id = t.id AND r.status = 'visible') AS reply_count,
                  (SELECT COUNT(*) FROM replies r WHERE r.thread_id = t.id AND r.status = 'pending') AS pending_replies,
                  (SELECT COUNT(*) FROM reports rp WHERE rp.target_type = 'thread' AND rp.target_id = t.id AND rp.handled = 0) AS report_count
           FROM threads t ORDER BY t.id DESC LIMIT 200`
        ).all();
        return json({ list: rows.results || [] }, 200, h);
      }

      m = path.match(/^\/api\/admin\/thread\/(\d+)$/);
      if (request.method === 'GET' && m) {
        const id = parseInt(m[1], 10);
        const thread = await env.DB.prepare(
          `SELECT t.id, t.title, t.content, t.tag, t.nickname, t.status, t.pinned, t.featured, t.created_at, COALESCE(t.anonymous, 0) AS anonymous, t.user_id,
                  COALESCE(u.username, '') AS author_username, COALESCE(u.nickname, '') AS author_nickname
           FROM threads t LEFT JOIN users u ON u.id = t.user_id WHERE t.id = ?`
        ).bind(id).first();
        if (!thread) return json({ error: '帖子不存在' }, 404, h);
        const replies = await env.DB.prepare(
          `SELECT r.id, r.thread_id, r.content, r.nickname, r.reply_to, r.status, r.created_at, COALESCE(r.anonymous, 0) AS anonymous, r.user_id,
                  COALESCE(u.username, '') AS author_username, COALESCE(u.nickname, '') AS author_nickname
           FROM replies r LEFT JOIN users u ON u.id = r.user_id WHERE r.thread_id = ? ORDER BY r.id ASC`
        ).bind(id).all();
        return json({ thread, replies: replies.results || [] }, 200, h);
      }

      m = path.match(/^\/api\/admin\/thread\/(\d+)\/status$/);
      if (request.method === 'POST' && m) {
        const id = parseInt(m[1], 10);
        const body = await readJson(request);
        const status = clean(body.status);
        if (!['visible', 'hidden', 'deleted'].includes(status)) return json({ error: '状态不对' }, 400, h);
        await env.DB.prepare('UPDATE threads SET status = ? WHERE id = ?').bind(status, id).run();
        await logSecurity(request, env, 'thread_status', 'thread#' + id + ' -> ' + status);
        return json({ ok: true }, 200, h);
      }

      m = path.match(/^\/api\/admin\/thread\/(\d+)\/flags$/);
      if (request.method === 'POST' && m) {
        const id = parseInt(m[1], 10);
        const body = await readJson(request);
        if (body.pinned !== undefined) {
          await env.DB.prepare('UPDATE threads SET pinned = ? WHERE id = ?').bind(Number(body.pinned) ? 1 : 0, id).run();
        }
        if (body.featured !== undefined) {
          await env.DB.prepare('UPDATE threads SET featured = ? WHERE id = ?').bind(Number(body.featured) ? 1 : 0, id).run();
        }
        return json({ ok: true }, 200, h);
      }

      m = path.match(/^\/api\/admin\/reply\/(\d+)\/status$/);
      if (request.method === 'POST' && m) {
        const id = parseInt(m[1], 10);
        const body = await readJson(request);
        const status = clean(body.status);
        if (!['visible', 'hidden', 'deleted'].includes(status)) return json({ error: '状态不对' }, 400, h);
        const prev = await env.DB.prepare('SELECT status FROM replies WHERE id = ?').bind(id).first();
        if (!prev) return json({ error: '回复不存在' }, 404, h);
        await env.DB.prepare('UPDATE replies SET status = ? WHERE id = ?').bind(status, id).run();
        // 待审核回复通过后，再补发回复通知
        if (status === 'visible' && prev.status === 'pending') await notifyReply(env, id);
        await logSecurity(request, env, 'reply_status', 'reply#' + id + ' -> ' + status);
        return json({ ok: true }, 200, h);
      }

      if (request.method === 'GET' && path === '/api/admin/reports') {
        const rows = await env.DB.prepare(
          `SELECT rp.id, rp.target_type, rp.target_id, rp.reason, rp.created_at, rp.handled,
                  CASE WHEN rp.target_type = 'thread'
                       THEN (SELECT t.title || ' ｜ ' || substr(t.content, 1, 80) FROM threads t WHERE t.id = rp.target_id)
                       ELSE (SELECT substr(r.content, 1, 100) FROM replies r WHERE r.id = rp.target_id)
                  END AS snapshot
           FROM reports rp ORDER BY rp.handled ASC, rp.id DESC LIMIT 100`
        ).all();
        return json({ list: rows.results || [] }, 200, h);
      }

      m = path.match(/^\/api\/admin\/report\/(\d+)\/handled$/);
      if (request.method === 'POST' && m) {
        const id = parseInt(m[1], 10);
        await env.DB.prepare('UPDATE reports SET handled = 1 WHERE id = ?').bind(id).run();
        return json({ ok: true }, 200, h);
      }

      // ----- 设置：先审后发 -----
      if (request.method === 'GET' && path === '/api/admin/settings') {
        return json({ review_mode: (await reviewOn(env)) ? 'on' : 'off' }, 200, h);
      }
      if (request.method === 'POST' && path === '/api/admin/settings') {
        const body = await readJson(request);
        const v = clean(body.review_mode);
        if (!['on', 'off'].includes(v)) return json({ error: '参数不对' }, 400, h);
        await setSetting(env, 'review_mode', v);
        await logSecurity(request, env, 'settings_review', 'review_mode -> ' + v);
        return json({ ok: true, review_mode: v }, 200, h);
      }

      // ----- 积分设置（后台可改签到/称号/新用户等数值，存 settings.points_cfg）-----
      if (request.method === 'GET' && path === '/api/admin/points-cfg') {
        const cfg = await getPointsCfg(env);
        return json({ config: cfg, defaults: POINTS_CFG }, 200, h);
      }
      if (request.method === 'POST' && path === '/api/admin/points-cfg') {
        const body = await readJson(request);
        if (body.reset) {
          await env.DB.prepare("DELETE FROM settings WHERE key = 'points_cfg'").run();
          await logSecurity(request, env, 'points_cfg_reset', 'reset to defaults');
          const d = await getPointsCfg(env);
          return json({ ok: true, config: d }, 200, h);
        }
        const cur = await getPointsCfg(env);
        function pi(v, min, max, fallback) {
          if (v === undefined || v === null || v === '') return fallback;
          const n = Number(v);
          if (!isFinite(n)) return fallback;
          return Math.min(max, Math.max(min, Math.round(n)));
        }
        const next = {
          signBase: pi(body.signBase, 0, 100000, cur.signBase),
          signStreakStep: pi(body.signStreakStep, 0, 100000, cur.signStreakStep),
          signStreakMax: pi(body.signStreakMax, 0, 100000, cur.signStreakMax),
          newUserPoints: pi(body.newUserPoints, 0, 1000000, cur.newUserPoints),
          signDailyCap: pi(body.signDailyCap, 0, 1000000, cur.signDailyCap),
          titleCost: pi(body.titleCost, 0, 1000000, cur.titleCost),
          titleMin: pi(body.titleMin, 1, 20, cur.titleMin),
          titleMax: pi(body.titleMax, 1, 30, cur.titleMax),
          titleCooldownDays: pi(body.titleCooldownDays, 0, 3650, cur.titleCooldownDays),
          titleRefundOnReject: body.titleRefundOnReject === undefined ? cur.titleRefundOnReject : !!body.titleRefundOnReject,
          adminPoints: pi(body.adminPoints, 0, 10000000, cur.adminPoints),
          intro: String(body.intro === undefined ? cur.intro : body.intro).trim().slice(0, 100) || POINTS_CFG.intro
        };
        if (next.titleMin > next.titleMax) return json({ error: '称号最少字数不能大于最多字数' }, 400, h);
        await setSetting(env, 'points_cfg', JSON.stringify(next));
        await logSecurity(request, env, 'points_cfg', 'sign=' + next.signBase + '+' + next.signStreakStep + '/' + next.signStreakMax + ' new=' + next.newUserPoints + ' title=' + next.titleCost + '/' + next.titleCooldownDays + 'd');
        return json({ ok: true, config: next }, 200, h);
      }

      // ----- 封禁 -----
      if (request.method === 'POST' && path === '/api/admin/ban') {
        const body = await readJson(request);
        const targetType = clean(body.targetType);
        const targetId = parseInt(body.targetId, 10);
        if (!['thread', 'reply'].includes(targetType) || !targetId) return json({ error: '参数不对' }, 400, h);
        const row = targetType === 'thread'
          ? await env.DB.prepare('SELECT ip_hash FROM threads WHERE id = ?').bind(targetId).first()
          : await env.DB.prepare('SELECT ip_hash FROM replies WHERE id = ?').bind(targetId).first();
        if (!row) return json({ error: '找不到这条内容' }, 404, h);
        if (!row.ip_hash) return json({ error: '找不到该用户的记录' }, 400, h);

        const days = parseInt(body.days, 10);
        const until = days > 0 ? new Date(Date.now() + days * 86400000).toISOString() : null;
        const reason = clean(body.reason).slice(0, 100);
        await env.DB.prepare('INSERT INTO bans (ip_hash, until, reason, created_at) VALUES (?, ?, ?, ?)')
          .bind(row.ip_hash, until, reason, now).run();
        await logSecurity(request, env, 'ban', targetType + '#' + targetId + ' days=' + days + ' reason=' + reason);
        return json({ ok: true, until }, 201, h);
      }

      if (request.method === 'GET' && path === '/api/admin/bans') {
        const rows = await env.DB.prepare(
          'SELECT id, substr(ip_hash, 1, 8) AS ip_short, until, reason, created_at FROM bans ORDER BY id DESC LIMIT 200'
        ).all();
        return json({ list: rows.results || [] }, 200, h);
      }

      m = path.match(/^\/api\/admin\/ban\/(\d+)\/remove$/);
      if (request.method === 'POST' && m) {
        const id = parseInt(m[1], 10);
        await env.DB.prepare('DELETE FROM bans WHERE id = ?').bind(id).run();
        return json({ ok: true }, 200, h);
      }

      // ----- 私聊记录调取（仅在有至少一方同意时）-----
      if (request.method === 'GET' && path === '/api/admin/chat-consents') {
        const rows = await env.DB.prepare(
          `SELECT c.id, c.user_a, c.user_b, c.consenter_id, c.reason, c.created_at, c.expires_at, c.revoked_at, c.last_viewed_at, c.view_count,
                  ua.username AS a_username, COALESCE(ua.nickname, '') AS a_nickname, ub.username AS b_username, COALESCE(ub.nickname, '') AS b_nickname,
                  uc.username AS consenter_username, COALESCE(uc.nickname, '') AS consenter_nickname
           FROM chat_consents c
           LEFT JOIN users ua ON ua.id = c.user_a
           LEFT JOIN users ub ON ub.id = c.user_b
           LEFT JOIN users uc ON uc.id = c.consenter_id
           ORDER BY c.id DESC LIMIT 100`
        ).all();
        return json({ list: rows.results || [] }, 200, h);
      }
      if (request.method === 'GET' && path === '/api/admin/chat-log') {
        const cid = parseInt(url.searchParams.get('consentId') || '0', 10);
        if (!cid) return json({ error: '缺少同意记录编号' }, 400, h);
        const cons = await env.DB.prepare('SELECT * FROM chat_consents WHERE id = ?').bind(cid).first();
        if (!cons) return json({ error: '同意记录不存在' }, 404, h);
        if (cons.revoked_at) return json({ error: '该同意已被撤回，无法调取' }, 403, h);
        if (!cons.expires_at || cons.expires_at <= now) return json({ error: '该同意已过期，无法调取' }, 403, h);
        const ua = await env.DB.prepare('SELECT id, username, nickname, title, role FROM users WHERE id = ?').bind(cons.user_a).first();
        const ub = await env.DB.prepare('SELECT id, username, nickname, title, role FROM users WHERE id = ?').bind(cons.user_b).first();
        const msgs = await env.DB.prepare('SELECT id, from_id, to_id, content, read_at, created_at FROM messages WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?) ORDER BY id ASC LIMIT 500')
          .bind(cons.user_a, cons.user_b, cons.user_b, cons.user_a).all();
        await env.DB.prepare('UPDATE chat_consents SET last_viewed_at = ?, view_count = view_count + 1 WHERE id = ?').bind(now, cid).run();
        await logSecurity(request, env, 'chat_log_view', 'consent#' + cid + ' users ' + cons.user_a + '-' + cons.user_b + ' msgs=' + ((msgs.results || []).length));
        cons.view_count = (cons.view_count || 0) + 1;
        cons.last_viewed_at = now;
        return json({ consent: cons, user_a: ua, user_b: ub, messages: msgs.results || [] }, 200, h);
      }

      // ----- 礼包发放 / 兑换码 -----
      if (request.method === 'GET' && path === '/api/admin/gifts') {
        const rows = await env.DB.prepare(
          `SELECT g.id, g.title, g.points, g.item_id, g.code, g.user_id, g.status, g.created_at, g.claimed_at, g.used_by,
                  COALESCE(u.username, '') AS target_username, COALESCE(u.nickname, '') AS target_nickname,
                  COALESCE(si.name, '') AS item_name, COALESCE(si.kind, '') AS item_kind
           FROM gift_packs g LEFT JOIN users u ON u.id = g.user_id LEFT JOIN shop_items si ON si.id = g.item_id
           ORDER BY g.id DESC LIMIT 100`
        ).all();
        return json({ list: rows.results || [] }, 200, h);
      }
      if (request.method === 'POST' && path === '/api/admin/gifts/send') {
        const body = await readJson(request);
        const title = clean(body.title).slice(0, 30) || '礼包';
        const points = Math.max(0, parseInt(body.points, 10) || 0);
        const itemCode = clean(body.itemCode);
        if (points > 1000000) return json({ error: '积分太多啦' }, 400, h);
        let item = null;
        if (itemCode) {
          item = await env.DB.prepare('SELECT id, name FROM shop_items WHERE code = ?').bind(itemCode).first();
          if (!item) return json({ error: '附加商品不存在' }, 400, h);
        }
        if (points <= 0 && !item) return json({ error: '礼包至少要包含积分或一件商品' }, 400, h);
        const uname = clean(body.username).replace(/\s+/g, '');
        const target = uname ? await env.DB.prepare('SELECT id, username FROM users WHERE username = ?').bind(uname).first() : null;
        if (!target) return json({ error: '找不到用户「' + uname + '」' }, 404, h);
        const me = await getAuthUser(request, env);
        const res = await env.DB.prepare("INSERT INTO gift_packs (title, points, item_id, code, user_id, status, created_at, created_by) VALUES (?, ?, ?, NULL, ?, 'pending', ?, ?)")
          .bind(title, points, item ? item.id : null, target.id, now, (me && me.id) || null).run();
        const gid = res.meta.last_row_id;
        const parts = [];
        if (points > 0) parts.push(points + ' 积分');
        if (item) parts.push('「' + item.name + '」');
        await addNotification(env, target.id, 'gift', { gift_id: gid, text: '🎁 管理员送你礼包「' + title + '」：' + parts.join(' + ') + '，点我领取' });
        await logSecurity(request, env, 'gift_send', 'gift#' + gid + ' -> ' + target.username + ' ' + parts.join('+'));
        return json({ ok: true, id: gid }, 200, h);
      }
      if (request.method === 'POST' && path === '/api/admin/gifts/codes') {
        const body = await readJson(request);
        const title = clean(body.title).slice(0, 30) || '礼包';
        const points = Math.max(0, parseInt(body.points, 10) || 0);
        const count = Math.min(50, Math.max(1, parseInt(body.count, 10) || 1));
        const itemCode = clean(body.itemCode);
        if (points > 1000000) return json({ error: '积分太多啦' }, 400, h);
        let item = null;
        if (itemCode) {
          item = await env.DB.prepare('SELECT id, name FROM shop_items WHERE code = ?').bind(itemCode).first();
          if (!item) return json({ error: '附加商品不存在' }, 400, h);
        }
        if (points <= 0 && !item) return json({ error: '礼包至少要包含积分或一件商品' }, 400, h);
        const me = await getAuthUser(request, env);
        const codes = [];
        function randCode() {
          const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
          const arr = crypto.getRandomValues(new Uint8Array(8));
          let s = '';
          for (let i = 0; i < 8; i++) s += chars[arr[i] % chars.length];
          return 'WF-' + s.slice(0, 4) + '-' + s.slice(4);
        }
        for (let i = 0; i < count; i++) {
          let code = '';
          for (let t = 0; t < 5; t++) {
            code = randCode();
            const ex = await env.DB.prepare('SELECT 1 AS x FROM gift_packs WHERE code = ?').bind(code).first();
            if (!ex) break;
          }
          await env.DB.prepare("INSERT INTO gift_packs (title, points, item_id, code, user_id, status, created_at, created_by) VALUES (?, ?, ?, ?, NULL, 'unused', ?, ?)")
            .bind(title, points, item ? item.id : null, code, now, (me && me.id) || null).run();
          codes.push(code);
        }
        await logSecurity(request, env, 'gift_codes', 'count=' + codes.length + ' points=' + points + ' item=' + (item ? item.name : ''));
        return json({ ok: true, codes: codes }, 200, h);
      }
      if (request.method === 'POST' && path === '/api/admin/shop/price') {
        const body = await readJson(request);
        const code = clean(body.code).slice(0, 40);
        const price = parseInt(body.price, 10);
        if (!code || !isFinite(price) || price < 0 || price > 1000000) return json({ error: '价格要填 0～1000000 的整数' }, 400, h);
        const item = await env.DB.prepare('SELECT id, name, price FROM shop_items WHERE code = ?').bind(code).first();
        if (!item) return json({ error: '商品不存在' }, 404, h);
        await env.DB.prepare('UPDATE shop_items SET price = ? WHERE id = ?').bind(price, item.id).run();
        await logSecurity(request, env, 'shop_price', code + ' ' + item.price + ' -> ' + price);
        return json({ ok: true, code: code, price: price }, 200, h);
      }

      // ----- 称号申请审核 -----
      if (request.method === 'GET' && path === '/api/admin/title-requests') {
        const rows = await env.DB.prepare(
          `SELECT tr.id, tr.user_id, tr.title, tr.cost, tr.status, tr.reason, tr.created_at, tr.handled_at,
                  COALESCE(u.username, '') AS username, COALESCE(u.nickname, '') AS nickname, COALESCE(u.title, '') AS current_title
           FROM title_requests tr LEFT JOIN users u ON u.id = tr.user_id
           ORDER BY CASE WHEN tr.status = 'pending' THEN 0 ELSE 1 END, tr.id DESC LIMIT 200`
        ).all();
        return json({ list: rows.results || [] }, 200, h);
      }
      let trAp = path.match(/^\/api\/admin\/title-request\/(\d+)\/approve$/);
      if (request.method === 'POST' && trAp) {
        const id = parseInt(trAp[1], 10);
        const body = await readJson(request);
        const reqRow = await env.DB.prepare('SELECT * FROM title_requests WHERE id = ?').bind(id).first();
        if (!reqRow) return json({ error: '申请不存在' }, 404, h);
        if (reqRow.status !== 'pending') return json({ error: '该申请已处理过了' }, 400, h);
        const title = clean(body.title || reqRow.title).replace(/\s+/g, '').slice(0, 12);
        if (!title) return json({ error: '称号不能为空' }, 400, h);
        const me = await getAuthUser(request, env);
        const up = await env.DB.prepare("UPDATE title_requests SET status = 'approved', title = ?, reason = ?, handled_at = ?, handled_by = ? WHERE id = ? AND status = 'pending'")
          .bind(title, clean(body.reason).slice(0, 100), now, (me && me.id) || null, id).run();
        if (!up.meta || !up.meta.changes) return json({ error: '该申请已处理过了' }, 400, h);
        await env.DB.prepare('UPDATE users SET title = ? WHERE id = ?').bind(title, reqRow.user_id).run();
        await logSecurity(request, env, 'title_approve', 'req#' + id + ' user#' + reqRow.user_id + ' title=' + title);
        return json({ ok: true, title: title }, 200, h);
      }
      let trRj = path.match(/^\/api\/admin\/title-request\/(\d+)\/reject$/);
      if (request.method === 'POST' && trRj) {
        const id = parseInt(trRj[1], 10);
        const body = await readJson(request);
        const reqRow = await env.DB.prepare('SELECT * FROM title_requests WHERE id = ?').bind(id).first();
        if (!reqRow) return json({ error: '申请不存在' }, 404, h);
        if (reqRow.status !== 'pending') return json({ error: '该申请已处理过了' }, 400, h);
        const reason = clean(body.reason).slice(0, 100) || '不符合要求';
        const me = await getAuthUser(request, env);
        const up = await env.DB.prepare("UPDATE title_requests SET status = 'rejected', reason = ?, handled_at = ?, handled_by = ? WHERE id = ? AND status = 'pending'")
          .bind(reason, now, (me && me.id) || null, id).run();
        if (!up.meta || !up.meta.changes) return json({ error: '该申请已处理过了' }, 400, h);
        const cfg = await getPointsCfg(env);
        if (cfg.titleRefundOnReject) {
          await env.DB.prepare('UPDATE users SET points = COALESCE(points, 0) + ? WHERE id = ?').bind(reqRow.cost || 0, reqRow.user_id).run();
          await env.DB.prepare('INSERT INTO point_logs (user_id, delta, reason, created_at) VALUES (?, ?, ?, ?)').bind(reqRow.user_id, reqRow.cost || 0, '称号申请被驳回退款（' + reason + '）', now).run();
        }
        await logSecurity(request, env, 'title_reject', 'req#' + id + ' user#' + reqRow.user_id + ' reason=' + reason);
        return json({ ok: true }, 200, h);
      }

      // ----- 侵权/违法举报管理 -----
      if (request.method === 'GET' && path === '/api/admin/complaints') {
        const rows = await env.DB.prepare('SELECT id, type, target, description, contact, status, created_at, handled_at FROM complaints ORDER BY status ASC, id DESC LIMIT 200').all();
        return json({ list: rows.results || [] }, 200, h);
      }
      let cpm = path.match(/^\/api\/admin\/complaint\/(\d+)\/handled$/);
      if (request.method === 'POST' && cpm) {
        const id = parseInt(cpm[1], 10);
        await env.DB.prepare('UPDATE complaints SET status = 1, handled_at = ? WHERE id = ?').bind(now, id).run();
        await logSecurity(request, env, 'complaint_handled', 'complaint#' + id);
        return json({ ok: true }, 200, h);
      }

      // ----- 安全日志 -----
      if (request.method === 'GET' && path === '/api/admin/security-logs') {
        const rows = await env.DB.prepare('SELECT id, admin_id, admin_name, action, detail, ip, created_at FROM security_logs ORDER BY id DESC LIMIT 200').all();
        return json({ list: rows.results || [] }, 200, h);
      }

      // ----- 账号管理 -----
      if (request.method === 'GET' && path === '/api/admin/users') {
        const rows = await env.DB.prepare(
          `SELECT u.id, u.username, u.nickname, u.role, u.title, u.bio, u.device_lock, u.created_at,
                  CASE WHEN LENGTH(COALESCE(u.avatar, '')) > 0 THEN 1 ELSE 0 END AS has_avatar, LENGTH(COALESCE(u.avatar, '')) AS avatar_size,
                  (SELECT COUNT(*) FROM threads t WHERE t.user_id = u.id) AS thread_count,
                  (SELECT COUNT(*) FROM replies r WHERE r.user_id = u.id AND r.status = 'visible') AS reply_count,
                  (SELECT COUNT(*) FROM devices d WHERE d.user_id = u.id) AS device_count,
                  (SELECT MAX(d.last_seen) FROM devices d WHERE d.user_id = u.id) AS last_seen,
                  (SELECT d.label FROM devices d WHERE d.user_id = u.id ORDER BY d.last_seen DESC LIMIT 1) AS last_device,
                  (SELECT d.ip FROM devices d WHERE d.user_id = u.id ORDER BY d.last_seen DESC LIMIT 1) AS last_ip
           FROM users u ORDER BY u.id ASC LIMIT 500`
        ).all();
        return json({ list: rows.results || [] }, 200, h);
      }

      // 强制注销：让该账号在所有设备上立即下线（必须同时提供管理员密钥 ADMIN_TOKEN）
      let km = path.match(/^\/api\/admin\/user\/(\d+)\/kick$/);
      if (request.method === 'POST' && km) {
        const uid = parseInt(km[1], 10);
        const body = await readJson(request);
        const adminKey = String(body.adminKey || '');
        if (!env.ADMIN_TOKEN) return json({ error: '管理员口令未配置' }, 503, h);
        if (!adminKey || !safeEqual(adminKey, env.ADMIN_TOKEN)) return json({ error: '管理员密钥不对' }, 403, h);
        const target = await env.DB.prepare('SELECT id, username, role FROM users WHERE id = ?').bind(uid).first();
        if (!target) return json({ error: '账号不存在' }, 404, h);
        const me = await getAuthUser(request, env);
        if (me && me.id === uid) return json({ error: '不能强制注销当前登录的账号，请换一个管理员账号操作' }, 400, h);
        const res = await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid).run();
        const removed = res && res.meta && res.meta.changes ? res.meta.changes : 0;
        return json({ ok: true, removed: removed }, 200, h);
      }

      // 彻底注销账号：永久删除账号及其积分/投票/举报/邮箱验证码/设备/登录记录等；帖子改为隐藏、回复匿名保留（必须同时提供管理员密钥 + 输入确认词）
      let pum = path.match(/^\/api\/admin\/user\/(\d+)\/purge$/);
      if (request.method === 'POST' && pum) {
        const uid = parseInt(pum[1], 10);
        const body = await readJson(request);
        const adminKey = String(body.adminKey || '');
        if (!env.ADMIN_TOKEN) return json({ error: '管理员口令未配置' }, 503, h);
        if (!adminKey || !safeEqual(adminKey, env.ADMIN_TOKEN)) return json({ error: '管理员密钥不对' }, 403, h);
        if (clean(body.confirm) !== '彻底注销') return json({ error: '需要输入「彻底注销」确认' }, 400, h);
        const target = await env.DB.prepare('SELECT id, username, role, email FROM users WHERE id = ?').bind(uid).first();
        if (!target) return json({ error: '账号不存在' }, 404, h);
        const me = await getAuthUser(request, env);
        if (me && me.id === uid) return json({ error: '不能彻底注销当前登录的账号，请换一个管理员账号操作' }, 400, h);

        // 帖子保留：改为隐藏、作者变「无主」；回复保留并匿名
        const tRes = await env.DB.prepare("UPDATE threads SET status = 'hidden', user_id = NULL, nickname = '无主', pinned = 0, featured = 0 WHERE user_id = ?").bind(uid).run();
        const rRes = await env.DB.prepare("UPDATE replies SET user_id = NULL, nickname = '无主' WHERE user_id = ?").bind(uid).run();
        // 账号相关记录彻底清除
        await env.DB.prepare('DELETE FROM favorites WHERE user_id = ?').bind(uid).run();
        await env.DB.prepare('DELETE FROM signins WHERE user_id = ?').bind(uid).run();
        await env.DB.prepare('DELETE FROM point_logs WHERE user_id = ?').bind(uid).run();
        await env.DB.prepare('DELETE FROM title_requests WHERE user_id = ?').bind(uid).run();
        await env.DB.prepare('DELETE FROM user_items WHERE user_id = ?').bind(uid).run();
        await env.DB.prepare('DELETE FROM blocks WHERE blocker_id = ? OR blocked_id = ?').bind(uid, uid).run();
        await env.DB.prepare('DELETE FROM messages WHERE from_id = ? OR to_id = ?').bind(uid, uid).run();
        await env.DB.prepare('DELETE FROM chat_consents WHERE user_a = ? OR user_b = ?').bind(uid, uid).run();
        await env.DB.prepare('DELETE FROM notifications WHERE user_id = ? OR from_user_id = ?').bind(uid, uid).run();
        await env.DB.prepare('DELETE FROM email_codes WHERE user_id = ? OR email = ?').bind(uid, target.email || '').run();
        await env.DB.prepare('DELETE FROM poll_votes WHERE user_id = ?').bind(uid).run();
        await env.DB.prepare("DELETE FROM reports WHERE reporter = ?").bind('u' + uid).run();
        await env.DB.prepare('DELETE FROM gift_packs WHERE user_id = ? OR used_by = ?').bind(uid, uid).run();
        await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid).run();
        await env.DB.prepare('DELETE FROM devices WHERE user_id = ?').bind(uid).run();
        await env.DB.prepare('DELETE FROM login_logs WHERE user_id = ?').bind(uid).run();
        await env.DB.prepare('DELETE FROM allowed_devices WHERE user_id = ?').bind(uid).run();
        await env.DB.prepare('DELETE FROM follows WHERE follower_id = ? OR following_id = ?').bind(uid, uid).run();
        await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(uid).run();
        await logSecurity(request, env, 'user_purge', 'user#' + uid + ' ' + (target.username || '') + ' threads=' + ((tRes && tRes.meta && tRes.meta.changes) || 0));
        const hiddenCount = tRes && tRes.meta && tRes.meta.changes ? tRes.meta.changes : 0;
        const anonCount = rRes && rRes.meta && rRes.meta.changes ? rRes.meta.changes : 0;
        return json({ ok: true, threads: hiddenCount, replies: anonCount }, 200, h);
      }

      let udm = path.match(/^\/api\/admin\/user\/(\d+)\/detail$/);
      if (request.method === 'GET' && udm) {
        const uid = parseInt(udm[1], 10);
        const uu = await env.DB.prepare('SELECT id, username, nickname, role, title, avatar, bio, device_lock, created_at FROM users WHERE id = ?').bind(uid).first();
        if (!uu) return json({ error: '账号不存在' }, 404, h);
        const al = await env.DB.prepare('SELECT device_id, label, added_at FROM allowed_devices WHERE user_id = ? ORDER BY added_at ASC').bind(uid).all();
        const allowedIds = {};
        (al.results || []).forEach(function (a) { allowedIds[a.device_id] = 1; });
        const dv = await env.DB.prepare('SELECT device_id, label, user_agent, ip, first_seen, last_seen, login_count FROM devices WHERE user_id = ? ORDER BY last_seen DESC LIMIT 30').bind(uid).all();
        const devs = (dv.results || []).map(function (d) { return Object.assign({ allowed: !!allowedIds[d.device_id] }, d); });
        const at = await env.DB.prepare(
          'SELECT device_id, MAX(device_label) AS label, MAX(ip) AS ip, MAX(created_at) AS last_at, COUNT(*) AS logins FROM login_logs WHERE user_id = ? AND success = 0 GROUP BY device_id ORDER BY last_at DESC LIMIT 20'
        ).bind(uid).all();
        const attempts = (at.results || []).map(function (a) { return { device_id: a.device_id, label: a.label || '未知设备', ip: a.ip || '', last_at: a.last_at, logins: a.logins || 0, allowed: !!allowedIds[a.device_id] }; });
        const lg = await env.DB.prepare('SELECT device_id, device_label, user_agent, ip, success, created_at FROM login_logs WHERE user_id = ? ORDER BY id DESC LIMIT 30').bind(uid).all();
        return json({ user: uu, allowed: al.results || [], devices: devs, attempts: attempts, logs: lg.results || [] }, 200, h);
      }

      let um = path.match(/^\/api\/admin\/user\/(\d+)\/role$/);
      if (request.method === 'POST' && um) {
        const uid = parseInt(um[1], 10);
        const body = await readJson(request);
        const role = clean(body.role);
        if (!['admin', 'user'].includes(role)) return json({ error: '参数不对' }, 400, h);
        const target = await env.DB.prepare('SELECT id, role FROM users WHERE id = ?').bind(uid).first();
        if (!target) return json({ error: '账号不存在' }, 404, h);
        const me = await getAuthUser(request, env);
        if (role === 'user' && me && me.id === uid) return json({ error: '不能取消自己的管理员身份' }, 400, h);
        await env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(role, uid).run();
        if (role === 'user') await env.DB.prepare("UPDATE users SET title = '' WHERE id = ?").bind(uid).run();
        if (role === 'admin' && target.role !== 'admin') {
          const cfg = await getPointsCfg(env);
          if (cfg.adminPoints > 0) {
            await env.DB.prepare('UPDATE users SET points = COALESCE(points, 0) + ? WHERE id = ?').bind(cfg.adminPoints, uid).run();
            await env.DB.prepare('INSERT INTO point_logs (user_id, delta, reason, created_at) VALUES (?, ?, ?, ?)').bind(uid, cfg.adminPoints, '管理员初始积分', now).run();
          }
        }
        await logSecurity(request, env, 'user_role', 'user#' + uid + ' -> ' + role);
        return json({ ok: true }, 200, h);
      }

      um = path.match(/^\/api\/admin\/user\/(\d+)\/title$/);
      if (request.method === 'POST' && um) {
        const uid = parseInt(um[1], 10);
        const body = await readJson(request);
        const title = clean(body.title).slice(0, 12);
        const target = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(uid).first();
        if (!target) return json({ error: '账号不存在' }, 404, h);
        await env.DB.prepare('UPDATE users SET title = ? WHERE id = ?').bind(title, uid).run();
        return json({ ok: true }, 200, h);
      }

      // ----- 帖子背景色 / 彻底删除 -----
      let bgr = path.match(/^\/api\/admin\/thread\/(\d+)\/bg$/);
      if (request.method === 'POST' && bgr) {
        const tid = parseInt(bgr[1], 10);
        const body = await readJson(request);
        const color = clean(body.color);
        if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) return json({ error: '颜色格式要像 #FFE9DC' }, 400, h);
        const t = await env.DB.prepare('SELECT id FROM threads WHERE id = ?').bind(tid).first();
        if (!t) return json({ error: '帖子不存在' }, 404, h);
        await env.DB.prepare('UPDATE threads SET bg_color = ? WHERE id = ?').bind(color, tid).run();
        return json({ ok: true, bg_color: color }, 200, h);
      }

      let pgr = path.match(/^\/api\/admin\/thread\/(\d+)\/purge$/);
      if (request.method === 'POST' && pgr) {
        const tid = parseInt(pgr[1], 10);
        const body = await readJson(request);
        const t = await env.DB.prepare('SELECT id, status FROM threads WHERE id = ?').bind(tid).first();
        if (!t) return json({ error: '帖子不存在' }, 404, h);
        if (t.status !== 'deleted') return json({ error: '请先删除帖子，再彻底删除' }, 400, h);
        if (clean(body.confirm) !== '彻底删除') return json({ error: '需要输入「彻底删除」确认' }, 400, h);
        const rp = await env.DB.prepare('SELECT id FROM replies WHERE thread_id = ?').bind(tid).all();
        const rids = (rp.results || []).map(function (x) { return x.id; });
        await env.DB.prepare('DELETE FROM images WHERE thread_id = ?').bind(tid).run();
        const po = await env.DB.prepare('SELECT id FROM polls WHERE thread_id = ?').bind(tid).all();
        for (const p of (po.results || [])) {
          await env.DB.prepare('DELETE FROM poll_votes WHERE poll_id = ?').bind(p.id).run();
          await env.DB.prepare('DELETE FROM poll_options WHERE poll_id = ?').bind(p.id).run();
        }
        await env.DB.prepare('DELETE FROM polls WHERE thread_id = ?').bind(tid).run();
        await env.DB.prepare("DELETE FROM reports WHERE target_type = 'thread' AND target_id = ?").bind(tid).run();
        for (const rid of rids) {
          await env.DB.prepare("DELETE FROM reports WHERE target_type = 'reply' AND target_id = ?").bind(rid).run();
        }
        await env.DB.prepare('DELETE FROM replies WHERE thread_id = ?').bind(tid).run();
        await env.DB.prepare('DELETE FROM likes WHERE thread_id = ?').bind(tid).run();
        await env.DB.prepare('DELETE FROM threads WHERE id = ?').bind(tid).run();
        await logSecurity(request, env, 'thread_purge', 'thread#' + tid);
        return json({ ok: true }, 200, h);
      }

      // ----- 分区管理 -----
      if (request.method === 'GET' && path === '/api/admin/tags') {
        const rows = await env.DB.prepare(
          `SELECT tg.name AS name, (SELECT COUNT(*) FROM threads t WHERE t.tag = tg.name) AS post_count
           FROM tags tg ORDER BY tg.sort ASC, tg.name ASC`
        ).all();
        return json({ list: rows.results || [] }, 200, h);
      }
      if (request.method === 'POST' && path === '/api/admin/tags') {
        const body = await readJson(request);
        const name = clean(body.name).slice(0, 8);
        if (!name || /[\s\/\\]/.test(name) || containsLink(name)) return json({ error: '分区名要 1～8 个字，不能带空格或链接' }, 400, h);
        const cnt = await env.DB.prepare('SELECT COUNT(*) AS c FROM tags').first();
        if ((cnt && cnt.c) >= 30) return json({ error: '分区最多 30 个' }, 400, h);
        const ex = await env.DB.prepare('SELECT name FROM tags WHERE name = ?').bind(name).first();
        if (ex) return json({ error: '这个分区已经有了' }, 409, h);
        await env.DB.prepare('INSERT INTO tags (name, sort, created_at) VALUES (?, ?, ?)').bind(name, 100, now).run();
        return json({ ok: true }, 201, h);
      }
      if (request.method === 'POST' && path === '/api/admin/tags/delete') {
        const body = await readJson(request);
        const name = clean(body.name);
        if (name === '闲聊' || name === '投票') return json({ error: '「闲聊」和「投票」不能删除' }, 400, h);
        await env.DB.prepare('DELETE FROM tags WHERE name = ?').bind(name).run();
        return json({ ok: true }, 200, h);
      }

      // ----- 按账号控制设备锁 -----
      let dlk = path.match(/^\/api\/admin\/user\/(\d+)\/device-lock$/);
      if (request.method === 'POST' && dlk) {
        const uid = parseInt(dlk[1], 10);
        const body = await readJson(request);
        const en = Number(body.enabled) ? 1 : 0;
        const target = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(uid).first();
        if (!target) return json({ error: '账号不存在' }, 404, h);
        await env.DB.prepare('UPDATE users SET device_lock = ? WHERE id = ?').bind(en, uid).run();
        if (en) {
          // 开启设备锁时始终补上该账号最近登录的设备，避免授权列表非空但全是旧设备时把用户锁在外面
          const lastDev = await env.DB.prepare('SELECT device_id, label FROM devices WHERE user_id = ? ORDER BY last_seen DESC LIMIT 1').bind(uid).first();
          if (lastDev) {
            await env.DB.prepare('INSERT OR IGNORE INTO allowed_devices (user_id, device_id, label, added_at) VALUES (?, ?, ?, ?)')
              .bind(uid, lastDev.device_id, lastDev.label || '未知设备', now).run();
          }
        }
        return json({ ok: true, device_lock: en }, 200, h);
      }

      let adadd = path.match(/^\/api\/admin\/user\/(\d+)\/devices\/add$/);
      if (request.method === 'POST' && adadd) {
        const uid = parseInt(adadd[1], 10);
        const body = await readJson(request);
        const did = clean(body.deviceId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
        if (!did) return json({ error: '设备编号不对' }, 400, h);
        const label = clean(body.label).slice(0, 40) || '未命名设备';
        await env.DB.prepare('INSERT OR REPLACE INTO allowed_devices (user_id, device_id, label, added_at) VALUES (?, ?, ?, ?)')
          .bind(uid, did, label, now).run();
        return json({ ok: true }, 200, h);
      }

      let adrm = path.match(/^\/api\/admin\/user\/(\d+)\/devices\/remove$/);
      if (request.method === 'POST' && adrm) {
        const uid = parseInt(adrm[1], 10);
        const body = await readJson(request);
        const did = clean(body.deviceId).slice(0, 64);
        await env.DB.prepare('DELETE FROM allowed_devices WHERE user_id = ? AND device_id = ?').bind(uid, did).run();
        return json({ ok: true }, 200, h);
      }

      // ----- 投票（管理员发起）-----
      if (request.method === 'POST' && path === '/api/admin/polls') {
        const me = await getAuthUser(request, env);
        if (!me) return json({ error: '请用管理员账号登录后再发起投票' }, 401, h);
        const body = await readJson(request);
        const title = clean(body.title).slice(0, 60);
        const desc = clean(body.description).slice(0, 500);
        if (title.length < 2) return json({ error: '投票标题至少 2 个字' }, 400, h);
        const rawOpts = Array.isArray(body.options) ? body.options : [];
        const opts = rawOpts.map(function (o) { return clean(o).slice(0, 40); }).filter(function (o) { return o.length > 0; });
        if (opts.length < 2) return json({ error: '至少要有 2 个选项' }, 400, h);
        if (opts.length > 10) return json({ error: '最多 10 个选项' }, 400, h);
        const seenOpt = {};
        for (let i = 0; i < opts.length; i++) { if (seenOpt[opts[i]]) return json({ error: '选项不能重复' }, 400, h); seenOpt[opts[i]] = 1; }
        if (findBanned(title + '\n' + desc + '\n' + opts.join('\n'), env)) return json({ error: '内容包含不允许的词' }, 400, h);
        let endsAt = null;
        if (body.endsAt) {
          const t = new Date(body.endsAt);
          if (isNaN(t.getTime())) return json({ error: '截止时间格式不对' }, 400, h);
          endsAt = t.toISOString();
        }
        const res = await env.DB.prepare(
          "INSERT INTO threads (title, content, tag, nickname, ip_hash, status, created_at, user_id) VALUES (?, ?, '投票', ?, ?, 'visible', ?, ?)"
        ).bind(title, desc || '点击选项投票，欢迎在评论区讨论～', me.nickname || me.username, iph, now, me.id).run();
        const tid = res.meta.last_row_id;
        const pres = await env.DB.prepare('INSERT INTO polls (thread_id, question, ends_at, created_at) VALUES (?, ?, ?, ?)').bind(tid, title, endsAt, now).run();
        const pid = pres.meta.last_row_id;
        for (let i = 0; i < opts.length; i++) {
          await env.DB.prepare('INSERT INTO poll_options (poll_id, text, sort) VALUES (?, ?, ?)').bind(pid, opts[i], i).run();
        }
        return json({ ok: true, id: tid, pollId: pid }, 201, h);
      }

      if (request.method === 'GET' && path === '/api/admin/polls') {
        const rows = await env.DB.prepare(
          `SELECT p.id, p.thread_id, p.question, p.ends_at, p.created_at, t.status,
                  (SELECT COUNT(*) FROM poll_votes v WHERE v.poll_id = p.id) AS votes
           FROM polls p JOIN threads t ON t.id = p.thread_id ORDER BY p.id DESC LIMIT 50`
        ).all();
        return json({ list: rows.results || [] }, 200, h);
      }

      let pcl = path.match(/^\/api\/admin\/poll\/(\d+)\/close$/);
      if (request.method === 'POST' && pcl) {
        const pid = parseInt(pcl[1], 10);
        await env.DB.prepare('UPDATE polls SET ends_at = ? WHERE id = ?').bind(now, pid).run();
        return json({ ok: true }, 200, h);
      }

      // ----- 导出备份 -----
      if (request.method === 'GET' && path === '/api/admin/export') {
        const [threads, replies, reports, bans, likes, settings] = await Promise.all([
          env.DB.prepare('SELECT * FROM threads ORDER BY id ASC').all(),
          env.DB.prepare('SELECT * FROM replies ORDER BY id ASC').all(),
          env.DB.prepare('SELECT * FROM reports ORDER BY id ASC').all(),
          env.DB.prepare('SELECT * FROM bans ORDER BY id ASC').all(),
          env.DB.prepare('SELECT * FROM likes ORDER BY thread_id ASC').all(),
          env.DB.prepare('SELECT * FROM settings').all()
        ]);
        return json({
          exportedAt: now,
          threads: threads.results || [],
          replies: replies.results || [],
          reports: reports.results || [],
          bans: bans.results || [],
          likes: likes.results || [],
          settings: settings.results || []
        }, 200, h);
      }

      return json({ error: '接口不存在' }, 404, h);
    } catch (e) {
      if (e && e.statusCode) return json({ error: e.message }, e.statusCode, h);
      return json({ error: '服务器开小差了：' + (e && e.message ? e.message : String(e)) }, 500, h);
    }
  }
};

// ===== 工具函数 =====
function corsHeaders(env, request) {
  const allowList = ['https://wanfengjiu.top', 'https://www.wanfengjiu.top'];
  let origin = env.ALLOWED_ORIGIN || '';
  if (!origin) {
    const reqOrigin = (request && request.headers) ? (request.headers.get('Origin') || '') : '';
    origin = (reqOrigin && allowList.indexOf(reqOrigin) !== -1) ? reqOrigin : 'https://wanfengjiu.top';
  }
  return {
    'Access-Control-Allow-Origin': origin,
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,X-Admin-Token,X-Session-Token,X-Device-Id,X-Device-Label',
    'Access-Control-Max-Age': '86400'
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, headers || {})
  });
}

async function readJson(request) {
  let text = '';
  try { text = await request.text(); } catch (e) { return {}; }
  if (text.length > 9500000) {
    const err = new Error('提交内容太大了（图片总大小不能超过约 9MB）');
    err.statusCode = 413;
    throw err;
  }
  try {
    const data = JSON.parse(text);
    return data && typeof data === 'object' ? data : {};
  } catch (e) {
    return {};
  }
}

function clean(s) {
  return String(s == null ? '' : s)
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim();
}

function validatePost(title, content) {
  if (title.length < 2 || title.length > 60) return '标题要 2～60 个字';
  if (content.length < 1) return '内容不能为空';
  if (content.length > 2000) return '内容最多 2000 字';
  if (containsLink(title) || containsLink(content)) return '内容里不能带网址链接';
  return '';
}

function containsLink(text) {
  return /(https?:\/\/|www\.)/i.test(text);
}

// 解析帖子图片：data:image/(jpeg|png|webp);base64,... 最多 9 张，每张 base64 不超过 720000 字符
function parseImages(arr) {
  if (arr == null) return { list: [] };
  if (!Array.isArray(arr)) return { error: '图片格式不对', list: [] };
  if (arr.length > 9) return { error: '一个帖子最多只能加 9 张图片', list: [] };
  const re = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
  const list = [];
  for (let i = 0; i < arr.length; i++) {
    const it = arr[i];
    let full = '', thumb = '';
    if (it && typeof it === 'object') {
      full = String(it.full == null ? '' : it.full);
      thumb = String(it.thumb == null ? '' : it.thumb);
    } else {
      full = String(it == null ? '' : it);
    }
    const m = full.match(re);
    if (!m) return { error: '有图片格式不支持（只支持 jpg / png / webp）', list: [] };
    if (m[2].length > 720000) return { error: '有图片太大了（单张处理后不能超过约 500KB）', list: [] };
    if (!imgMagicOk(m[2], 'image/' + m[1])) return { error: '图片内容格式不对（文件已损坏或不是真正的图片）', list: [] };
    let tb64 = '';
    if (thumb) {
      const tm = thumb.match(re);
      if (tm && tm[2].length <= 120000 && imgMagicOk(tm[2], 'image/' + tm[1])) tb64 = tm[2];
    }
    list.push({ mime: 'image/' + m[1], b64: m[2], thumb: tb64 });
  }
  return { list: list };
}

// 按文件头魔数校验图片真实格式（防止把任意内容伪装成 data:image/png）
function imgMagicOk(b64, mime) {
  let bin = '';
  try { bin = atob(String(b64).slice(0, 24)); } catch (e) { return false; }
  const b = [];
  for (let i = 0; i < bin.length; i++) b.push(bin.charCodeAt(i));
  if (mime === 'image/jpeg') return b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF;
  if (mime === 'image/png') return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47 && b[4] === 0x0D && b[5] === 0x0A && b[6] === 0x1A && b[7] === 0x0A;
  if (mime === 'image/webp') return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
  return false;
}

function findBanned(text, env) {
  const extra = String(env.BANNED_WORDS || '').split(/[,，\n]/).map(function (s) { return s.trim(); }).filter(Boolean);
  const list = DEFAULT_BANNED.concat(extra);
  for (let i = 0; i < list.length; i++) {
    if (text.indexOf(list[i]) !== -1) return list[i];
  }
  return '';
}

function likeEsc(s) {
  return s.replace(/[\\%_]/g, function (ch) { return '\\' + ch; });
}

async function ipHash(request) {
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|wanfeng'));
  const bytes = Array.from(new Uint8Array(buf)).slice(0, 8);
  return bytes.map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}

// 真实 IP（仅管理后台登录设备/登录记录里展示，仅管理员可见）
function clientIp(request) {
  let ip = '';
  try { ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || ''; } catch (e) {}
  ip = String(ip || '').split(',')[0].trim().replace(/^::ffff:/, '');
  if (!/^[0-9a-fA-F:.]{2,45}$/.test(ip)) ip = '';
  return ip.slice(0, 45);
}

function defaultNickname(iph) {
  const n = parseInt(iph.slice(0, 4), 16) % 1000;
  return '晚风#' + String(n).padStart(3, '0');
}

// 管理员操作安全日志（留存备查，不随账号注销删除）
async function logSecurity(request, env, action, detail) {
  try {
    const me = await getAuthUser(request, env);
    const who = me ? (me.username || ('#' + me.id)) : 'ADMIN_TOKEN';
    await env.DB.prepare('INSERT INTO security_logs (admin_id, admin_name, action, detail, ip, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(me ? me.id : null, who, String(action || '').slice(0, 60), String(detail || '').slice(0, 300), clientIp(request), new Date().toISOString()).run();
  } catch (e) {}
}

// 是否互相关注（私聊前提）
async function isMutualFollow(env, a, b) {
  try {
    const r1 = await env.DB.prepare('SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?').bind(a, b).first();
    if (!r1) return false;
    const r2 = await env.DB.prepare('SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?').bind(b, a).first();
    return !!r2;
  } catch (e) { return false; }
}

// 我拉黑的用户 id 列表（用于过滤帖子/回复/私聊）
async function getBlockedIds(env, userId) {
  try {
    const rows = await env.DB.prepare('SELECT blocked_id FROM blocks WHERE blocker_id = ?').bind(userId).all();
    return (rows.results || []).map(function (x) { return x.blocked_id; });
  } catch (e) { return []; }
}

// 双方任意一方拉黑对方都算有拉黑关系（用于禁止回复、关注、通知等互动）
async function isBlockedBetween(env, a, b) {
  try {
    const r = await env.DB.prepare(
      'SELECT 1 AS x FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) LIMIT 1'
    ).bind(a, b, b, a).first();
    return !!r;
  } catch (e) { return false; }
}

// 给被回复的楼主 / 被回复者发通知（匿名回复不写入真实 from_user_id；待审核回复通过后再调用）
async function notifyReply(env, replyId) {
  try {
    const rep = await env.DB.prepare('SELECT id, thread_id, content, user_id, COALESCE(anonymous, 0) AS anonymous, reply_to, status FROM replies WHERE id = ?').bind(replyId).first();
    if (!rep || rep.status !== 'visible' || !rep.user_id) return;
    const th = await env.DB.prepare('SELECT id, user_id, title, status FROM threads WHERE id = ?').bind(rep.thread_id).first();
    if (!th || th.status !== 'visible') return;
    const sender = await env.DB.prepare('SELECT id, username, nickname FROM users WHERE id = ?').bind(rep.user_id).first();
    if (!sender) return;
    const anonymous = !!rep.anonymous;
    const dn = anonymous ? '匿名同学' : (sender.nickname || sender.username);
    const fromId = anonymous ? null : sender.id;
    const snip = String(rep.content || '（图片）').replace(/\s+/g, ' ').slice(0, 40);
    if (th.user_id && th.user_id !== sender.id && !(await isBlockedBetween(env, sender.id, th.user_id))) {
      await addNotification(env, th.user_id, 'reply', {
        from_user_id: fromId, thread_id: rep.thread_id, reply_id: rep.id,
        text: dn + ' 回复了你的帖子《' + String(th.title || '').slice(0, 28) + '》：' + snip
      });
    }
    if (rep.reply_to) {
      const rt = await env.DB.prepare('SELECT id, user_id FROM replies WHERE id = ?').bind(rep.reply_to).first();
      if (rt && rt.user_id && rt.user_id !== sender.id && rt.user_id !== th.user_id && !(await isBlockedBetween(env, sender.id, rt.user_id))) {
        await addNotification(env, rt.user_id, 'reply', {
          from_user_id: fromId, thread_id: rep.thread_id, reply_id: rep.id,
          text: dn + ' 回复了你的回复：' + snip
        });
      }
    }
  } catch (e) {}
}

// 写入一条信箱通知（失败不影响主流程）
async function addNotification(env, userId, type, opts) {
  try {
    const o = opts || {};
    await env.DB.prepare(
      'INSERT INTO notifications (user_id, type, from_user_id, thread_id, reply_id, gift_id, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(userId, type, o.from_user_id || null, o.thread_id || null, o.reply_id || null, o.gift_id || null, String(o.text || '').slice(0, 200), new Date().toISOString()).run();
  } catch (e) {}
}

// 发放礼包内容：积分 + 可选一件商品（已拥有则不重复发）
async function grantGiftContent(env, gift, userId, now) {
  let gotItem = null, note = '';
  if (gift.points > 0) {
    await env.DB.prepare('UPDATE users SET points = COALESCE(points, 0) + ? WHERE id = ?').bind(gift.points, userId).run();
    await env.DB.prepare('INSERT INTO point_logs (user_id, delta, reason, created_at) VALUES (?, ?, ?, ?)').bind(userId, gift.points, '礼包「' + (gift.title || '礼包') + '」', now).run();
  }
  if (gift.item_id) {
    const it = await env.DB.prepare('SELECT id, code, name, kind FROM shop_items WHERE id = ?').bind(gift.item_id).first();
    if (it) {
      const own = await env.DB.prepare('SELECT 1 AS x FROM user_items WHERE user_id = ? AND item_id = ?').bind(userId, it.id).first();
      if (!own) {
        await env.DB.prepare('INSERT OR IGNORE INTO user_items (user_id, item_id, acquired_at) VALUES (?, ?, ?)').bind(userId, it.id, now).run();
        gotItem = it;
      } else {
        note = '（已拥有「' + it.name + '」，未重复发放）';
      }
    }
  }
  return { gotItem: gotItem, note: note };
}

async function getTags(env) {
  try {
    const rows = await env.DB.prepare('SELECT name FROM tags ORDER BY sort ASC, name ASC').all();
    const list = (rows.results || []).map(function (r) { return r.name; });
    if (list.length) return list;
  } catch (e) {}
  return TAGS.slice();
}

async function reviewOn(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'review_mode'").first();
  // 默认开启先审后发：只有管理员在后台显式设置为 off 才关闭
  return !(row && row.value === 'off');
}

async function setSetting(env, key, value) {
  const exist = await env.DB.prepare('SELECT key FROM settings WHERE key = ?').bind(key).first();
  if (exist) {
    await env.DB.prepare('UPDATE settings SET value = ? WHERE key = ?').bind(value, key).run();
  } else {
    await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').bind(key, value).run();
  }
}

// ===== 人机验证（Cloudflare Turnstile）=====
async function verifyTurnstile(token, request, env) {
  if (!token) return false;
  try {
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const form = new FormData();
    form.append('secret', env.TURNSTILE_SECRET);
    form.append('response', String(token));
    if (ip) form.append('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const data = await r.json();
    return !!(data && data.success);
  } catch (e) {
    return false;
  }
}

// ===== 图形验证码（自绘 SVG，5 分钟有效，一次性）=====
function randomHex(n) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return bytesToHex(a);
}

// 5×7 点阵字库（只含验证码用到的字符），用于把字符画成 path，SVG 里不出现明文字符
const CAPTCHA_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100']
};

function captchaSvg(code) {
  const colors = ['#8a4b1c', '#1f4e79', '#2f6b3a', '#6b2d5c', '#3a3a3a'];
  const parts = ['<svg xmlns="http://www.w3.org/2000/svg" width="132" height="46" viewBox="0 0 132 46"><rect width="132" height="46" rx="8" fill="#f5f1e6"/>'];
  for (let i = 0; i < 5; i++) {
    const x1 = Math.floor(Math.random() * 132), y1 = Math.floor(Math.random() * 46);
    const x2 = Math.floor(Math.random() * 132), y2 = Math.floor(Math.random() * 46);
    parts.push('<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + colors[i % colors.length] + '" stroke-width="1.2" opacity="0.45"/>');
  }
  const scale = 4;
  for (let i = 0; i < code.length; i++) {
    const glyph = CAPTCHA_FONT[code[i]] || CAPTCHA_FONT.A;
    let d = '';
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (glyph[r].charAt(c) === '1') {
          d += 'M' + (c * scale) + ' ' + (r * scale) + 'h' + scale + 'v' + scale + 'h-' + scale + 'z';
        }
      }
    }
    const x = 12 + i * 29 + Math.floor(Math.random() * 5) - 2;
    const y = 9 + Math.floor(Math.random() * 7) - 3;
    const rot = -20 + Math.floor(Math.random() * 40);
    const cx = 5 * scale / 2, cy = 7 * scale / 2;
    parts.push('<path d="' + d + '" fill="' + colors[i % colors.length] + '" transform="translate(' + x + ' ' + y + ') rotate(' + rot + ' ' + cx + ' ' + cy + ')"/>');
  }
  for (let i = 0; i < 18; i++) {
    parts.push('<circle cx="' + Math.floor(Math.random() * 132) + '" cy="' + Math.floor(Math.random() * 46) + '" r="1.3" fill="' + colors[i % colors.length] + '" opacity="0.4"/>');
  }
  parts.push('</svg>');
  return parts.join('');
}

async function createCaptcha(env) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rnd = new Uint8Array(4);
  crypto.getRandomValues(rnd);
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[rnd[i] % chars.length];
  const id = randomHex(8);
  const now = new Date();
  const exp = new Date(now.getTime() + 5 * 60000).toISOString();
  try { await env.DB.prepare('DELETE FROM captchas WHERE expires_at < ?').bind(now.toISOString()).run(); } catch (e) {}
  await env.DB.prepare('INSERT INTO captchas (id, answer, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(id, code, exp, now.toISOString()).run();
  return { id: id, svg: captchaSvg(code) };
}

async function verifyCaptcha(env, id, input) {
  const cid = clean(id).slice(0, 32);
  const ans = clean(input).toUpperCase().slice(0, 8);
  if (!cid || !ans) return false;
  const row = await env.DB.prepare('SELECT answer, expires_at FROM captchas WHERE id = ?').bind(cid).first();
  if (!row) return false;
  await env.DB.prepare('DELETE FROM captchas WHERE id = ?').bind(cid).run();
  if (row.expires_at < new Date().toISOString()) return false;
  return String(row.answer).toUpperCase() === ans;
}

// ===== 账号相关工具 =====
function bytesToHex(bytes) {
  return Array.from(bytes).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return bytesToHex(new Uint8Array(buf));
}

async function pbkdf2Hash(password, saltHex) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: hexToBytes(saltHex), iterations: 100000, hash: 'SHA-256' }, key, 256);
  return bytesToHex(new Uint8Array(bits));
}

// ===== 邮箱验证码（绑定邮箱 / 邮箱登录）=====
function normEmail(v) {
  const s = String(v == null ? '' : v).trim().toLowerCase();
  if (!s || s.length > 100) return '';
  if (!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(s)) return '';
  return s;
}

function maskEmail(e) {
  e = String(e || '');
  const at = e.indexOf('@');
  if (at <= 0) return e;
  const name = e.slice(0, at), dom = e.slice(at);
  if (name.length <= 2) return name.charAt(0) + '***' + dom;
  return name.slice(0, 2) + '***' + dom;
}

function genEmailCode() {
  const a = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  return ('000000' + a).slice(-6);
}

async function emailCodeHash(email, code, exp) {
  return sha256Hex('wf-email|' + email + '|' + code + '|' + exp);
}

// 发送频率限制：同邮箱同用途 60 秒 1 次、同邮箱 1 小时 5 次、同 IP 1 小时 10 次
async function emailSendRate(env, email, purpose, ip) {
  const last = await env.DB.prepare('SELECT created_at FROM email_codes WHERE email = ? AND purpose = ? ORDER BY id DESC LIMIT 1').bind(email, purpose).first();
  if (last) {
    const wait = 60000 - (Date.now() - new Date(last.created_at).getTime());
    if (wait > 0) return { error: '发送太频繁，请 ' + Math.ceil(wait / 1000) + ' 秒后再试', status: 429 };
  }
  const hourAgo = new Date(Date.now() - 3600000).toISOString();
  const em = await env.DB.prepare('SELECT COUNT(*) AS c FROM email_codes WHERE email = ? AND created_at > ?').bind(email, hourAgo).first();
  if (em && em.c >= 5) return { error: '这个邮箱一小时内最多发送 5 次验证码，请稍后再试', status: 429 };
  const ipc = await env.DB.prepare('SELECT COUNT(*) AS c FROM email_codes WHERE ip = ? AND created_at > ?').bind(ip || '', hourAgo).first();
  if (ipc && ipc.c >= 10) return { error: '发送验证码太频繁了，请一小时后再试', status: 429 };
  return null;
}

async function checkEmailCode(env, row, email, code, now) {
  if (!row || row.used_at) return { ok: false, error: '验证码不存在或已失效，请重新获取', status: 400 };
  if (row.expires_at <= now) return { ok: false, error: '验证码已过期，请重新获取', status: 400 };
  if ((row.attempts || 0) >= 5) return { ok: false, error: '验证码错误次数太多，请重新获取', status: 429 };
  const h = await emailCodeHash(email, code, row.expires_at);
  if (!safeEqual(h, row.code_hash)) {
    await env.DB.prepare('UPDATE email_codes SET attempts = COALESCE(attempts, 0) + 1 WHERE id = ?').bind(row.id).run();
    return { ok: false, error: '验证码不对，请检查后重试', status: 400 };
  }
  return { ok: true };
}

async function sendEmailCode(env, to, code, purpose) {
  const key = env.RESEND_API_KEY;
  if (!key) return { ok: false, status: 503, error: '邮箱服务还没配置好（缺少 RESEND_API_KEY），请稍后再试或联系管理员' };
  const from = env.MAIL_FROM || '晚风仍在 <noreply@wanfengjiu.top>';
  const isBind = purpose === 'bind';
  const title = isBind ? '绑定邮箱验证码' : '登录验证码';
  const subject = '【晚风仍在】' + title + '：' + code;
  const html = '<div style="font-family:Microsoft YaHei,Arial,sans-serif;max-width:460px;margin:0 auto;padding:24px;background:#fff9f0;border-radius:14px;color:#24304a">' +
    '<h2 style="margin:0 0 6px;color:#ff7a45;font-size:20px">晚风仍在 · 校园树洞</h2>' +
    '<p style="margin:0 0 18px;color:#7a859c;font-size:13px">校园树洞 · 发帖 · 回复 · 分享</p>' +
    '<p style="font-size:15px;margin:0 0 10px">你正在进行「' + (isBind ? '绑定邮箱' : '邮箱验证码登录') + '」，验证码是：</p>' +
    '<p style="font-size:34px;font-weight:700;letter-spacing:8px;color:#ff7a45;margin:14px 0 18px">' + code + '</p>' +
    '<p style="font-size:13px;color:#4a5568;line-height:1.7;margin:0 0 6px">验证码 <b>10 分钟</b>内有效，只能使用一次。请勿转发给任何人。</p>' +
    '<p style="font-size:12px;color:#8a94a8;line-height:1.7;margin:0">如果不是你本人操作，忽略这封邮件即可，你的账号不会有任何变化。<br>网址：<a href="https://wanfengjiu.top" style="color:#3d8bfd">https://wanfengjiu.top</a></p></div>';
  const text = '【晚风仍在】' + title + '：' + code + '\n\n验证码 10 分钟内有效，只能使用一次，请勿转发给任何人。\n如果不是你本人操作，忽略这封邮件即可。\nhttps://wanfengjiu.top';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: from, to: [to], subject: subject, html: html, text: text })
    });
    if (!res.ok) {
      let msg = '';
      try { const j = await res.json(); msg = (j && (j.message || j.error)) || ''; } catch (e) {}
      return { ok: false, status: 502, error: '验证码邮件发送失败，请稍后再试' + (msg ? '（' + String(msg).slice(0, 60) + '）' : '') };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, status: 502, error: '验证码邮件发送失败（网络异常），请稍后再试' };
  }
}

async function getAuthUser(request, env) {
  const token = request.headers.get('X-Session-Token') || '';
  if (!token) return null;
  const th = await sha256Hex(token);
  const now = new Date().toISOString();
  const row = await env.DB.prepare(
    "SELECT u.id, u.username, u.nickname, u.role, u.title, u.avatar, u.bio, u.device_lock, COALESCE(u.points, 0) AS points, COALESCE(u.pet, 'xiaohei') AS pet, COALESCE(u.skin, '') AS skin, u.email, u.email_verified_at, u.created_at, s.device_id AS session_device FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?"
  ).bind(th, now).first();
  if (!row) return null;
  // 设备锁：每个账号单独控制（开启后只允许在已授权设备上使用）
  if (row.device_lock) {
    const allowed = await env.DB.prepare('SELECT device_id FROM allowed_devices WHERE user_id = ?').bind(row.id).all();
    const ids = (allowed.results || []).map(function (x) { return x.device_id; });
    if (ids.length === 0 || ids.indexOf(row.session_device || '') === -1) return null;
    const rawDev = (request.headers.get('X-Device-Id') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
    if (rawDev && row.session_device && rawDev !== row.session_device) return null;
  }
  delete row.session_device;
  return row;
}

// 读取请求里的设备信息（前端放在 X-Device-Id / X-Device-Label 头里）
function getDevice(request, iph) {
  let id = (request.headers.get('X-Device-Id') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  if (!id) id = 'ip-' + (iph || 'unknown');
  let label = '';
  try { label = decodeURIComponent(request.headers.get('X-Device-Label') || ''); } catch (e) { label = ''; }
  label = clean(label).slice(0, 40) || '未知设备';
  const ua = clean(request.headers.get('User-Agent') || '').slice(0, 200);
  return { id: id, label: label, ua: ua };
}

async function recordLogin(env, userId, dev, iph, success, now, ip) {
  const cip = String(ip || '').slice(0, 45);
  try {
    await env.DB.prepare(
      'INSERT INTO login_logs (user_id, device_id, device_label, user_agent, ip_hash, ip, success, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(userId, dev.id, dev.label, dev.ua, iph, cip, success ? 1 : 0, now).run();
    if (success) {
      await env.DB.prepare(
        `INSERT INTO devices (user_id, device_id, label, user_agent, ip_hash, ip, first_seen, last_seen, login_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
         ON CONFLICT(user_id, device_id) DO UPDATE SET
           label = excluded.label, user_agent = excluded.user_agent,
           last_seen = excluded.last_seen, login_count = login_count + 1, ip_hash = excluded.ip_hash, ip = excluded.ip`
      ).bind(userId, dev.id, dev.label, dev.ua, iph, cip, now, now).run();
    }
  } catch (e) { /* 设备记录失败不影响登录 */ }
}

async function createSession(env, userId, deviceId, deviceLabel) {
  const token = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
  const th = await sha256Hex(token);
  const now = new Date();
  const exp = new Date(now.getTime() + 30 * 86400000);
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, device_id, device_label, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(th, userId, deviceId || '', deviceLabel || '', now.toISOString(), exp.toISOString()).run();
  return token;
}

// 恒定时间字符串比较（避免逐字符比较泄漏时序）
function safeEqual(a, b) {
  a = String(a == null ? '' : a);
  b = String(b == null ? '' : b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// 管理员口令验证：同一 IP 连续错 5 次，暂停 10 分钟
async function checkAdmin(request, env, iph) {
  // 管理员账号登录：自动获得后台权限
  const su = await getAuthUser(request, env);
  if (su && su.role === 'admin') return null;

  const token = request.headers.get('X-Admin-Token') || '';
  const now = new Date().toISOString();
  const key = 'login_fail_' + iph;
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  let rec = null;
  if (row && row.value) { try { rec = JSON.parse(row.value); } catch (e) { rec = null; } }

  if (rec && rec.until && rec.until > now) {
    const mins = Math.max(1, Math.ceil((new Date(rec.until).getTime() - Date.now()) / 60000));
    return { status: 429, error: '口令错误次数过多，已暂停登录，请 ' + mins + ' 分钟后再试' };
  }

  if (token && safeEqual(token, env.ADMIN_TOKEN)) {
    if (row) await env.DB.prepare('DELETE FROM settings WHERE key = ?').bind(key).run();
    return null;
  }

  let fails = rec ? (rec.fails || 0) : 0;
  if (rec && rec.until && rec.until <= now) fails = 0;
  fails++;
  let until = null;
  if (fails >= 5) until = new Date(Date.now() + 10 * 60000).toISOString();
  await setSetting(env, key, JSON.stringify({ fails: fails, until: until }));
  if (until) return { status: 429, error: '口令连续错误 5 次，已暂停登录 10 分钟' };
  return { status: 401, error: '管理员口令不对（还可以试 ' + (5 - fails) + ' 次）' };
}

async function activeBan(env, iph) {
  const now = new Date().toISOString();
  return env.DB.prepare('SELECT id, until, reason FROM bans WHERE ip_hash = ? AND (until IS NULL OR until > ?) ORDER BY id DESC LIMIT 1')
    .bind(iph, now).first();
}

function banMessage(ban) {
  let msg = '你已被禁言';
  if (ban.until) {
    const d = new Date(ban.until);
    const p = function (n) { return n < 10 ? '0' + n : '' + n; };
    msg += '，解禁时间：' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  } else {
    msg += '（永久）';
  }
  if (ban.reason) msg += '。原因：' + ban.reason;
  return msg;
}

// ===== Pages Functions 入口：/api/* 走后端，SEO 路由与预渲染，其余交给静态资源 =====
function escHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

async function seoPage(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const origin = url.origin;
  if (path === '/' || path === '/index.html' || path === '/home') {
    if (url.search) return env.ASSETS.fetch(request);
    let rows = [];
    try {
      const r = await env.DB.prepare(
        "SELECT t.id, t.title, substr(t.content, 1, 140) AS excerpt, t.tag, t.nickname, COALESCE(t.anonymous, 0) AS anonymous, t.pinned, t.featured, COALESCE(t.views, 0) AS views, t.created_at, t.bg_color, " +
        "(SELECT COUNT(*) FROM replies rp WHERE rp.thread_id = t.id AND rp.status = 'visible') AS reply_count, " +
        "(SELECT COUNT(*) FROM likes l WHERE l.thread_id = t.id) AS like_count " +
        "FROM threads t WHERE t.status = 'visible' ORDER BY t.pinned DESC, t.id DESC LIMIT 20"
      ).all();
      rows = r.results || [];
    } catch (e) {}
    const res = await env.ASSETS.fetch(new Request(origin + '/index.html', { method: 'GET', headers: request.headers }));
    if (!rows.length || !res.ok) return env.ASSETS.fetch(request);
    let cards = '';
    for (const t of rows) {
      const bg = (t.bg_color && /^#[0-9a-fA-F]{6}$/.test(t.bg_color)) ? ' style="background:' + t.bg_color + ';border-color:' + t.bg_color + '"' : '';
      cards += '<a class="thread-card" href="/t/' + t.id + '"' + bg + '>'
        + '<h2 class="title">' + (t.pinned ? '<span class="badge-pin">置顶</span>' : '') + (t.featured ? '<span class="badge-feature">精华</span>' : '') + escHtml(t.title) + '</h2>'
        + '<div class="excerpt">' + escHtml(t.excerpt) + '</div>'
        + '<div class="meta"><span class="tag-pill">' + escHtml(t.tag) + '</span><span>' + escHtml(t.anonymous ? '匿名同学' : (t.nickname || '无主')) + '</span><span>' + escHtml(String(t.created_at || '').slice(0, 10)) + '</span><span>👁 ' + (t.views || 0) + '</span><span class="likes">👍 ' + (t.like_count || 0) + '</span><span class="replies">💬 ' + (t.reply_count || 0) + '</span></div></a>';
    }
    const headers1 = new Headers(res.headers);
    headers1.set('Cache-Control', 'no-store, max-age=0');
    headers1.set('CDN-Cache-Control', 'no-store');
    headers1.delete('ETag');
    headers1.delete('Last-Modified');
    const res1 = new Response(await res.text(), { status: res.status, headers: headers1 });
    return new HTMLRewriter().on('#list', {
      element(el) { el.setInnerContent(cards, { html: true }); }
    }).transform(res1);
  }
  let tidMatch = path.match(/^\/t\/(\d+)\/?$/);
  if (path === '/thread.html' || path === '/thread' || tidMatch) {
    const id = tidMatch ? parseInt(tidMatch[1], 10) : parseInt(url.searchParams.get('id') || '0', 10);
    if (!id) return env.ASSETS.fetch(request);
    let t = null, replies = [];
    try {
      t = await env.DB.prepare("SELECT id, title, content, tag, nickname, created_at, bg_color, pinned, featured, COALESCE(anonymous, 0) AS anonymous FROM threads WHERE id = ? AND status = 'visible'").bind(id).first();
      if (t) {
        const rr = await env.DB.prepare("SELECT content, nickname, created_at, COALESCE(anonymous, 0) AS anonymous FROM replies WHERE thread_id = ? AND status = 'visible' ORDER BY id ASC LIMIT 20").bind(id).all();
        replies = rr.results || [];
      }
    } catch (e) {}
    if (!t) return env.ASSETS.fetch(request);
    const res = await env.ASSETS.fetch(new Request(origin + '/thread', { method: 'GET' }));
    if (!res.ok) return env.ASSETS.fetch(request);
    const pageTitle = t.title + ' · 晚风仍在';
    const desc = String(t.content || '').replace(/\s+/g, ' ').slice(0, 120);
    const canon = origin + '/t/' + t.id;
    let ogImg = origin + '/share-cover.png';
    try {
      const imr = await env.DB.prepare('SELECT id FROM images WHERE thread_id = ? AND (reply_id IS NULL OR reply_id = 0) ORDER BY id ASC LIMIT 1').bind(t.id).first();
      if (imr && imr.id) ogImg = origin + '/api/images/' + imr.id;
    } catch (e) {}
    const headExtra = '<meta name="description" content="' + escHtml(desc) + '">'
      + '<link rel="canonical" href="' + canon + '">'
      + '<meta property="og:type" content="article">'
      + '<meta property="og:site_name" content="晚风仍在">'
      + '<meta property="og:title" content="' + escHtml(t.title) + '">'
      + '<meta property="og:description" content="' + escHtml(desc) + '">'
      + '<meta property="og:url" content="' + canon + '">'
      + '<meta property="og:image" content="' + escHtml(ogImg) + '">'
      + '<meta name="twitter:card" content="summary_large_image">'
      + '<meta name="twitter:image" content="' + escHtml(ogImg) + '">'
      + '<link rel="image_src" href="' + escHtml(ogImg) + '">'
      + '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'DiscussionForumPosting', headline: t.title, text: String(t.content || '').slice(0, 500), datePublished: t.created_at, url: canon, author: { '@type': 'Person', name: t.anonymous ? '匿名同学' : (t.nickname || '无主') } }).replace(/</g, '\\u003c') + '</script>';
    const bgStyle = (t.bg_color && /^#[0-9a-fA-F]{6}$/.test(t.bg_color)) ? ' style="background:' + t.bg_color + ';border-color:' + t.bg_color + '"' : '';
    const repliesHtml = replies.map(function (r) {
      return '<div class="reply"><div class="r-text">' + escHtml(r.content) + '</div><div class="r-meta">' + escHtml(r.anonymous ? '匿名同学' : (r.nickname || '无主')) + ' · ' + escHtml(String(r.created_at || '').slice(0, 10)) + '</div></div>';
    }).join('');
    const article = '<article class="post"' + bgStyle + '><div class="meta"><span class="tag-pill">' + escHtml(t.tag) + '</span><span>楼主：' + escHtml(t.anonymous ? '匿名同学' : (t.nickname || '无主')) + '</span><span>' + escHtml(String(t.created_at || '').slice(0, 10)) + '</span></div><h2>' + (t.pinned ? '<span class="badge-pin">置顶</span>' : '') + (t.featured ? '<span class="badge-feature">精华</span>' : '') + escHtml(t.title) + '</h2><div class="body">' + escHtml(t.content) + '</div></article><div class="reply-head"><h3>全部回复（' + replies.length + '）</h3></div><div class="replies">' + repliesHtml + '</div>';
    // 头部元信息用字符串替换（比 HTMLRewriter 的 head.append 更稳），正文用 HTMLRewriter 注入
    let html = await res.text();
    html = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>' + escHtml(pageTitle) + '</title>');
    html = html.replace(/<\/head>/i, headExtra + '</head>');
    const h2 = new Headers(res.headers);
    h2.set('Cache-Control', 'no-store, max-age=0');
    h2.set('CDN-Cache-Control', 'no-store');
    h2.delete('ETag');
    h2.delete('Last-Modified');
    h2.delete('Content-Length');
    const res2 = new Response(html, { status: res.status, headers: h2 });
    return new HTMLRewriter()
      .on('#content', { element(el) { el.setInnerContent(article, { html: true }); } })
      .transform(res2);
  }
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === '/api' || path.startsWith('/api/')) {
      return api.fetch(request, env);
    }
    if (path === '/robots.txt' || path === '/sitemap.xml' || path === '/rss.xml') {
      return api.fetch(request, env);
    }
    if (request.method === 'GET' && (path === '/' || path === '/index.html' || path === '/home' || path === '/thread.html' || path === '/thread' || /^\/t\/\d+\/?$/.test(path))) {
      try { return await seoPage(request, env); } catch (e) {}
    }
    return env.ASSETS.fetch(request);
  }
};
