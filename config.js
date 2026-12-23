// ===== 晚风入五中 · 贴吧版 前端配置 =====
window.CONFIG = {
  siteName: "晚风入五中",
  slogan: "五中人的校园树洞 · 发帖 · 回复 · 分享",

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
