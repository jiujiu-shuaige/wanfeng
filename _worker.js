// ===== 晚风信箱 · 贴吧版 后端 v2（Cloudflare Worker + D1）=====
// 绑定：D1 数据库，变量名 DB
// Secret：ADMIN_TOKEN（管理员口令，自己定一个长一点的）
// 可选环境变量：BANNED_WORDS（额外屏蔽词，用逗号分隔）、ALLOWED_ORIGIN（默认 *）

const TAGS = ['闲聊', '悄悄话', '感谢', '祝福', '寻物', '点歌', '学习'];
const DEFAULT_BANNED = ['代写作业', '刷单', '博彩', '赌博', '约炮', '裸聊'];

const api = {
  async fetch(request, env) {
    const url = new URL(request.url);
    let path = url.pathname.replace(/\/+$/, '');
    if (!path) path = '/';
    const h = corsHeaders(env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: h });
    }

    try {
      const iph = await ipHash(request);
      const now = new Date().toISOString();

      // ---------- 公开接口 ----------
      if (request.method === 'GET' && path === '/api/health') {
        return json({ ok: true, name: '晚风信箱 API', version: 2 }, 200, h);
      }

      if (request.method === 'GET' && path === '/api/posts') {
        const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
        const limit = Math.min(30, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10) || 20));
        const tag = (url.searchParams.get('tag') || '').trim();
        const q = (url.searchParams.get('q') || '').trim().slice(0, 40);
        const offset = (page - 1) * limit;

        const conds = ["t.status = 'visible'"];
        const binds = [];
        if (tag && TAGS.includes(tag)) { conds.push('t.tag = ?'); binds.push(tag); }
        if (q) {
          const like = '%' + likeEsc(q) + '%';
          conds.push("(t.title LIKE ? ESCAPE '\\' OR t.content LIKE ? ESCAPE '\\')");
          binds.push(like, like);
        }
        const where = conds.join(' AND ');

        const rows = await env.DB.prepare(
          `SELECT t.id, t.title, substr(t.content, 1, 140) AS excerpt, t.tag, t.nickname,
                  t.pinned, t.featured, t.created_at,
                  (SELECT COUNT(*) FROM replies r WHERE r.thread_id = t.id AND r.status = 'visible') AS reply_count,
                  (SELECT COUNT(*) FROM likes l WHERE l.thread_id = t.id) AS like_count
           FROM threads t WHERE ${where}
           ORDER BY t.pinned DESC, t.id DESC LIMIT ? OFFSET ?`
        ).bind(...binds, limit, offset).all();
        const totalRow = await env.DB.prepare(`SELECT COUNT(*) AS c FROM threads t WHERE ${where}`).bind(...binds).first();
        const total = (totalRow && totalRow.c) || 0;
        const list = rows.results || [];
        return json({ list, total, page, limit, hasMore: offset + list.length < total }, 200, h);
      }

      let m = path.match(/^\/api\/posts\/(\d+)$/);
      if (request.method === 'GET' && m) {
        const id = parseInt(m[1], 10);
        const thread = await env.DB.prepare('SELECT * FROM threads WHERE id = ?').bind(id).first();
        if (!thread || thread.status !== 'visible') return json({ error: '帖子不存在或已被删除' }, 404, h);
        const replies = await env.DB.prepare(
          "SELECT id, thread_id, content, nickname, reply_to, created_at FROM replies WHERE thread_id = ? AND status = 'visible' ORDER BY id ASC"
        ).bind(id).all();
        const likeCount = await env.DB.prepare('SELECT COUNT(*) AS c FROM likes WHERE thread_id = ?').bind(id).first();
        const liked = await env.DB.prepare('SELECT 1 AS x FROM likes WHERE thread_id = ? AND ip_hash = ?').bind(id, iph).first();
        delete thread.ip_hash;
        thread.like_count = (likeCount && likeCount.c) || 0;
        thread.liked = !!liked;
        return json({ thread, replies: replies.results || [] }, 200, h);
      }

      if (request.method === 'POST' && path === '/api/posts') {
        const ban = await activeBan(env, iph);
        if (ban) return json({ error: banMessage(ban) }, 403, h);

        const body = await readJson(request);
        const title = clean(body.title);
        const content = clean(body.content);
        const tag = TAGS.includes(clean(body.tag)) ? clean(body.tag) : '闲聊';
        const nickname = clean(body.nickname).slice(0, 12) || defaultNickname(iph);

        const err = validatePost(title, content);
        if (err) return json({ error: err }, 400, h);
        if (findBanned(title + '\n' + content, env)) return json({ error: '内容包含不允许的词，请修改后再发' }, 400, h);

        const recent = await env.DB.prepare('SELECT COUNT(*) AS c FROM threads WHERE ip_hash = ? AND created_at > ?')
          .bind(iph, new Date(Date.now() - 60000).toISOString()).first('c');
        if ((recent || 0) >= 3) return json({ error: '发帖太快了，休息一分钟再来～' }, 429, h);

        const pending = await reviewOn(env);
        const status = pending ? 'pending' : 'visible';
        const res = await env.DB.prepare(
          'INSERT INTO threads (title, content, tag, nickname, ip_hash, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).bind(title, content, tag, nickname, iph, status, now).run();
        return json({ ok: true, id: res.meta.last_row_id, nickname, pending }, 201, h);
      }

      m = path.match(/^\/api\/posts\/(\d+)\/replies$/);
      if (request.method === 'POST' && m) {
        const id = parseInt(m[1], 10);
        const ban = await activeBan(env, iph);
        if (ban) return json({ error: banMessage(ban) }, 403, h);

        const thread = await env.DB.prepare('SELECT id, status FROM threads WHERE id = ?').bind(id).first();
        if (!thread || thread.status !== 'visible') return json({ error: '帖子不存在或已被删除' }, 404, h);

        const body = await readJson(request);
        const content = clean(body.content);
        const nickname = clean(body.nickname).slice(0, 12) || defaultNickname(iph);

        if (!content) return json({ error: '回复不能为空' }, 400, h);
        if (content.length > 500) return json({ error: '回复最多 500 字' }, 400, h);
        if (findBanned(content, env)) return json({ error: '内容包含不允许的词，请修改后再发' }, 400, h);

        let replyTo = parseInt(body.replyTo, 10) || null;
        if (replyTo) {
          const target = await env.DB.prepare("SELECT id FROM replies WHERE id = ? AND thread_id = ? AND status = 'visible'")
            .bind(replyTo, id).first();
          if (!target) replyTo = null;
        }

        const recent = await env.DB.prepare('SELECT COUNT(*) AS c FROM replies WHERE ip_hash = ? AND created_at > ?')
          .bind(iph, new Date(Date.now() - 60000).toISOString()).first('c');
        if ((recent || 0) >= 6) return json({ error: '回复太快了，歇一会儿～' }, 429, h);

        const pending = await reviewOn(env);
        const status = pending ? 'pending' : 'visible';
        const res = await env.DB.prepare(
          'INSERT INTO replies (thread_id, content, nickname, ip_hash, reply_to, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).bind(id, content, nickname, iph, replyTo, status, now).run();
        return json({ ok: true, id: res.meta.last_row_id, nickname, pending }, 201, h);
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

      if (request.method === 'POST' && path === '/api/reports') {
        const body = await readJson(request);
        const targetType = clean(body.targetType);
        const targetId = parseInt(body.targetId, 10);
        const reason = clean(body.reason).slice(0, 200);
        if (!['thread', 'reply'].includes(targetType) || !targetId) return json({ error: '参数不对' }, 400, h);
        await env.DB.prepare('INSERT INTO reports (target_type, target_id, reason, created_at, handled) VALUES (?, ?, ?, ?, 0)')
          .bind(targetType, targetId, reason || '未填写原因', now).run();
        return json({ ok: true }, 201, h);
      }

      // ---------- 管理接口 ----------
      if (path.startsWith('/api/admin/')) {
        if (!env.ADMIN_TOKEN) return json({ error: '管理员口令未配置：请在 Worker 设置里添加 Secret：ADMIN_TOKEN' }, 503, h);
        const token = request.headers.get('X-Admin-Token') || '';
        if (token !== env.ADMIN_TOKEN) return json({ error: '管理员口令不对' }, 401, h);
      }

      if (request.method === 'GET' && path === '/api/admin/threads') {
        const rows = await env.DB.prepare(
          `SELECT t.id, t.title, t.tag, t.nickname, t.status, t.pinned, t.featured, t.created_at,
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
        const thread = await env.DB.prepare('SELECT id, title, content, tag, nickname, status, pinned, featured, created_at FROM threads WHERE id = ?').bind(id).first();
        if (!thread) return json({ error: '帖子不存在' }, 404, h);
        const replies = await env.DB.prepare(
          'SELECT id, thread_id, content, nickname, reply_to, status, created_at FROM replies WHERE thread_id = ? ORDER BY id ASC'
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
        await env.DB.prepare('UPDATE replies SET status = ? WHERE id = ?').bind(status, id).run();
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
        return json({ ok: true, review_mode: v }, 200, h);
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
      return json({ error: '服务器开小差了：' + (e && e.message ? e.message : String(e)) }, 500, h);
    }
  }
};

// ===== 工具函数 =====
function corsHeaders(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,X-Admin-Token',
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
  try {
    const data = await request.json();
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
  return '';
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

function defaultNickname(iph) {
  const n = parseInt(iph.slice(0, 4), 16) % 1000;
  return '晚风#' + String(n).padStart(3, '0');
}

async function reviewOn(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'review_mode'").first();
  return !!(row && row.value === 'on');
}

async function setSetting(env, key, value) {
  const exist = await env.DB.prepare('SELECT key FROM settings WHERE key = ?').bind(key).first();
  if (exist) {
    await env.DB.prepare('UPDATE settings SET value = ? WHERE key = ?').bind(value, key).run();
  } else {
    await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').bind(key, value).run();
  }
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

// ===== Pages Functions 入口：/api/* 走后端，其余交给静态资源 =====
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return api.fetch(request, env);
    }
    return env.ASSETS.fetch(request);
  }
};