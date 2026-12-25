/* 小熊饼干 · 作品统计采集 v2（本机候选，未发布；12-25 按四部作品的埋点方案改）
 * 只记录事实：界面键、控件键、游戏进度键、时间、窗口关系、加载耗时、脚本错误。
 * 名称、分组、口径全部在后台登记，不随本文件发布；以后改报表不需要再改游戏。
 * 不记录：输入框内容、网址查询参数、玩家输进地址里的内容（搜索词、答案、地址栏输入）、鼠标轨迹、按键内容、剪贴板、按钮上的文字。
 * v2 比 v1 多记的（都只看页面结构和游戏写好的标记，不读文字）：
 *   · 地址里「哪一篇」：只认下面 DEEP 里列出的路由（游戏自己的链接生成的编号），搜索、地址栏输入这类路由一律只记第一段；
 *   · 同一个编号的按钮：加上它自己的标签和样式名、所在区块，必要时再加「第几个」；
 *   · 弹出的东西（大图、名片、阅读弹窗）里的按钮：带上弹出的是什么（里面第一张图的文件名，或打开它的那一下）；
 *   · 折叠按页面上第几个记；图片按文件名记；表单提交带上当前是哪一步（表单里最后一个输入框的编号，不记内容）；
 *   · 勾选框记游戏写好的选项值；河灯拼音板只记按的是声母、韵母还是声调，不记是哪个键（连起来就是玩家的答案）；
 *   · 同一个地址、不同画面的页（登录页、问题页、各个结局）按页面上的标记或游戏报的结局分开。
 * 作者定为不记的（三部游戏的通知卡片）不上报。
 * 页面先放占位接口 window.bearStats（见 stub.html），本文件在页面加载完成后再载入。
 */
(function () {
  'use strict';
  var w = window, d = document, B = w.bearStats;
  if (!B || B.live) return;
  var perf = w.performance, ls, ss;
  try { ls = w.localStorage; ss = w.sessionStorage; } catch (e) { ls = ss = null; }
  var H = { drop: 0, fail: 0, err: 0 };
  var DBG = B.dbg;                                   // 仅本机测试时由页面打开，用来量取本脚本耗时
  function timed(name, f) {
    return function () {
      var s = DBG ? perf.now() : 0;
      try { return f.apply(this, arguments); } catch (e) { H.err++; }
      finally { if (DBG) DBG.push([name, perf.now() - s]); }
    };
  }
  function get(st, k) { try { return st ? JSON.parse(st.getItem(k)) : null; } catch (e) { return null; } }
  function put(st, k, v) { try { if (st) st.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function rid(n) {
    var a = new Uint8Array(9), c = w.crypto || w.msCrypto;
    if (c && c.getRandomValues) c.getRandomValues(a); else for (var i = 0; i < 9; i++) a[i] = Math.random() * 256 | 0;
    return btoa(String.fromCharCode.apply(null, a)).replace(/\+/g, '-').replace(/\//g, '_').slice(0, n || 12);
  }
  var now = function () { return Math.round(perf.now()); };
  var host = location.hostname;
  var ED = /\.github\.io$/.test(host) ? 'gh' : /(^|\.)qdplay\.games$/.test(host) ? 'qd' : /^(127\.0\.0\.1|localhost)$/.test(host) ? 'dev' : 'x';
  // 接收地址只写在这里，以后换地址不用改游戏页面。GitHub 版从统计专用仓库加载这份文件；千岛包自带一份完全相同的副本，
  // 所以两个版本填同一个地址，由接收端按请求来源区分版本。正式部署时填写；留空即不发送；不认识的网址（例如别人转载）一律不发送。
  var ENDPOINT = { gh: 'https://bear-stats-4506c3ee.azurewebsites.net/api/e', qd: '' };
  // 版本号：游戏页里占位代码给的发行号后面加上本文件的版本，后台据此分开新旧两种编号
  var G = B.g, URL_ = B.u || ENDPOINT[ED] || '', BUILD = (String(B.b || '').slice(0, 20) + '+c3').slice(0, 24);

  /* ---------- 各作品的结构配置（只写页面结构和游戏写好的编号，不含文字） ----------
   * deep：地址 # 后面认到第几段（正则，从头匹配，匹配到的部分就是界面编号的路由）；不在这里的路由只记第一段。
   * vary：同一个地址、不同画面：[文件, 选择器, 后缀]，页面上出现这个元素时界面编号加后缀（画面变了会重新判断）。
   * fact：[文件, 进度类型]：进这个文件时，界面编号带上游戏最近报的这类进度（河灯的结局页）。
   * ctx：弹出层、阅读区；里面没有自己编号的按钮带上「弹出的是什么」。idf：从图片文件名里取哪一段当作「是什么」。
   * skip：作者定为不记的（通知卡片）。extra：游戏用普通方块做的、要记的东西。 */
  var CFGS = {
    liulin: {
      deep: {
        'wechat.html': '(chat|article)/\\w+|album/[^/]{1,16}',
        'ding.html': 'chat/\\w+',
        'qc.html': 'vol/\\d+|doc/\\w+',
        'web.html': 'bbs/(u|b)/[^/]{1,16}|weibo/u2/[^/]{1,16}|weibo/u/songmama(/\\w+)?|weibo/hot|portal/(a|doc)/\\w+|history/other|mp/notice|(news|a|bbs|portal|qzone|qzw|cloud|jwt|oajwt|pdf)/\\w+'
      },
      // QQ 窗口地址不变：登录页、找回密码、登录后的面板（宋晴的号有三组好友，X 的号有两组）各算一页
      vary: [['wechat.html', '.wxlogin2', '~login'], ['qc.html', '.qc-login', '~login'], ['qq.html', '#qqf', '~login'], ['qq.html', '#qqr', '~forgot'], ['qq.html', '.qq-main .qq-grp + .qq-grp + .qq-grp', '~song'], ['qq.html', '.qq-main', '~x']],
      ctx: '.bm-box', skip: '.toast11'
    },
    xiaoming: {
      deep: {
        'phone.html': '(chat|info|profile)/\\w+|album/\\d+',
        'tieba.html': '(p|u|old)/\\w+',
        'news.html': 'a/\\d+',
        'miao.html': 'fangdeng/(gongshi|ihsgnog|chedeng)|minsu/\\w+',
        'zupu.html': 'p/\\w+',
        'blog.html': 'p/\\w+',
        'mirror.html': 'xuhe06/bailudu-zupu/(commits|commit/\\w+|tree/\\w+|blob/[\\w.-]+(/[\\w.-]+)*)|xuhe06(/bailudu-zupu)?',
        'space.html': '28150906(/\\w+){0,2}',
        'rescue.html': 'log/BLD-0713-XUHE'
      },
      vary: [['space.html', '.panel.gate', '~gate']],
      fact: ['ending.html', 'end'],
      ctx: '.xm-lightbox', skip: 'a.notice', extra: '.bubble.voice'
    },
    // 冬夜流星的大图能左右翻：「是什么」看当前显示的那张图，不看打开它的那一下
    // 冬夜流星的界面编号是游戏自己报的；同一个编号下换成「找回密码」表单时（警务通），编号后面加 ~forgot
    liuxing: { ctx: '.ph-lightbox,.e3-modal', ctximg: '.ph-lightbox', skip: '#v2-toasts', extra: '.e3-book', svary: [['form[data-secq]', '~forgot']] },
    // 个人站小剧场：「是哪一集」看目录里当前选中的那一集（选集按钮上游戏写好的序号）
    portfolio: { ctx: '#theater,dialog.codebox', idf: '^(\\d+)-', ctxid: { '#theater': ['#theater .episode[aria-pressed=true]', 'data-num'] } }
  };
  var CFG = CFGS[G] || {};

  function disable() {
    B.live = 1; B.q = [];
    B.p = B.screen = B.init = B.off = function () {};
  }
  // 停止条件：服务端叫停、浏览器开启「全局隐私控制」、本标签页被游戏要求停止（开发者模式、作者预览）
  var stopUntil = get(ls, 'bear.off');
  if (!G || !URL_ || (stopUntil && stopUntil > Date.now()) || navigator.globalPrivacyControl === true || (ss && ss.getItem('bear.x'))) { disable(); return; }
  for (var qi = 0; qi < B.q.length; qi++) if (B.q[qi][1] === 'off') { try { ss.setItem('bear.x', '1'); } catch (e) {} disable(); return; }

  /* ---------- 编号 ---------- */
  var VI = ls && ls.getItem('bear.v');
  if (!/^[\w-]{12}$/.test(VI || '')) { VI = rid(12); try { ls.setItem('bear.v', VI); } catch (e) {} }
  var DOC = rid(8), SEQ = 0;
  var FILE = (location.pathname.split('/').pop() || 'index.html').slice(0, 32);
  var navType = ((perf.getEntriesByType && perf.getEntriesByType('navigation')[0]) || {}).type || '';
  // 来源：只取引荐网址的域名；同一网站内跳转只取第一段路径（例如 =portfolio）；另取链接里约定的 from 参数（例如 ?from=miyeji）。不记录完整网址。
  var REF = '', FROM = '';
  try {
    if (d.referrer) { var ru = new URL(d.referrer); REF = ru.origin === location.origin ? '=' + (ru.pathname.split('/')[1] || '').replace(/[^\w-]/g, '').slice(0, 24) : ru.hostname.slice(0, 60); }
    FROM = (location.search.match(/[?&]from=([\w-]{1,24})/) || [])[1] || '';
  } catch (e) {}
  // 窗口编号：同一标签页内跨页面不变。每个页面启动时把记录标为「使用中」，离开时取消标记。
  // 新标签页若复制到一条仍在使用中的记录，说明是从别的窗口打开的，换新编号；地址栏 # 的变化不影响判断。
  var WIN = get(ss, 'bear.w'), parent = '', how = '';
  if (!WIN || !WIN.i || WIN.alive) {
    // 先问打开它的窗口；河灯的链接禁止取开窗方，改读点击时留下的交接记录；最后才用复制来的旧记录
    try { var o = w.opener && w.opener.bearStats; if (o && o.win) { parent = o.win + '|' + (o.scr || ''); how = 'opener'; } } catch (e) {}
    if (!how) {
      var hd = get(ls, 'bear.h');
      if (hd && Date.now() - hd.t < 10000 && hd.p === FILE) { parent = hd.w + '|' + hd.s; how = 'link'; try { ls.removeItem('bear.h'); } catch (e) {} }
    }
    if (!how && WIN && WIN.i) { parent = WIN.i + '|' + (WIN.s || ''); how = 'copy'; }
    if (!how) how = 'new';
    WIN = { i: rid(8), s: '' };
  }
  WIN.alive = 1;
  put(ss, 'bear.w', WIN);
  B.win = WIN.i;

  /* ---------- 队列与发送 ---------- */
  var Q = [], timer = 0, backoff = 0, dead = false, MARK = { hid: 1, vis: 1 };
  function push(type, t, a, b) {
    if (dead) return;
    if (Q.length >= 200) { H.drop++; return; }
    var e = [++SEQ, t == null ? now() : Math.max(0, t), type];
    if (a != null && a !== '') e.push(String(a).slice(0, 600));
    if (b != null && b !== '') { if (e.length === 3) e.push(''); e.push(String(b).slice(0, 120)); }
    Q.push(e);
    if (!MARK[type]) {
      // 攒满 40 条或 30 秒发一批；切到后台、离开页面时立即发。连续游玩 1 小时约 120 个小请求。
      if (Q.length >= 40) { clearTimeout(timer); timer = setTimeout(flushNow, 0); }
      else if (!timer) timer = setTimeout(flushNow, 30000);
    }
  }
  function session() {
    var k = 'bear.s.' + G, s = get(ls, k), n = Date.now();
    if (!s || !s.i || n - s.l > 1800000) s = { i: rid(10), l: n };
    s.l = n; put(ls, k, s); return s.i;
  }
  function runId() { var r = get(ls, 'bear.r.' + G); return r && r.i ? r.i : ''; }
  function flush(leaving) {
    clearTimeout(timer); timer = 0;
    if (dead || !Q.length) return;
    if (!leaving && backoff > Date.now()) { timer = setTimeout(flushNow, backoff - Date.now()); return; }
    var s = session(), r = runId();
    WIN.s = SCR; put(ss, 'bear.w', WIN);
    while (Q.length) {
      var batch = { v: 1, g: G, e: ED, b: BUILD, vi: VI, s: s, r: r, w: WIN.i, d: DOC, f: FILE, at: now(), ev: Q.splice(0, 40) };
      if (H.drop || H.fail || H.err) { batch.h = H; H = { drop: 0, fail: 0, err: 0 }; }
      send(JSON.stringify(batch), leaving, 0);
    }
  }
  var flushNow = timed('flush', function () { flush(false); });
  function send(body, leaving, retry) {
    if (leaving && navigator.sendBeacon) { try { if (navigator.sendBeacon(URL_, body)) return; } catch (e) {} }
    try {
      fetch(URL_, { method: 'POST', body: body, keepalive: body.length < 60000, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain' } })
        .then(function (res) {
          if (res.status === 410) stop(7);
          // 被限速：1 分钟内不再发新批次，这一批 1 分钟后重发一次，不丢弃
          else if (res.status === 429) { backoff = Date.now() + 60000; if (!retry) setTimeout(function () { send(body, false, 1); }, 60000); }
          else if (res.status >= 500 && !retry) setTimeout(function () { send(body, false, 1); }, 5000);
        }, function () { H.fail++; if (!retry) setTimeout(function () { send(body, false, 1); }, 5000); });
    } catch (e) { H.fail++; }
  }
  function stop(days) { dead = true; Q = []; put(ls, 'bear.off', Date.now() + days * 86400000); }

  /* ---------- 界面 ---------- */
  var SCR = '', explicit = false;
  function route(hash) {
    // 只取地址栏 # 后第一段，而且必须像编号；搜索词、谜题答案等玩家输入都在后面几段，一律不取
    var seg = String(hash || '').replace(/^#\/?/, '').split(/[\/?&]/)[0];
    return /^[A-Za-z][\w-]{0,23}$/.test(seg) ? seg : '';
  }
  // 地址里「哪一篇」：只对 DEEP 里列出的路由多取几段（游戏自己的链接生成的编号）；匹配不上的照旧只取第一段
  var DEEP = {};
  (function () { var D0 = CFG.deep || {}; for (var f in D0) if (D0.hasOwnProperty(f)) { try { DEEP[f] = new RegExp('^(?:' + D0[f] + ')'); } catch (e) {} } })();
  function deepRoute(hash, file) {
    var re = DEEP[file];
    if (re) {
      var p = String(hash || '').replace(/^#\/?/, '');
      try { p = decodeURIComponent(p); } catch (e) { p = ''; }
      var m = re.exec(p);
      if (m && m[0] && (m[0].length === p.length || /^[\/?#&]/.test(p.charAt(m[0].length)))) return m[0].replace(/[\s"<>|^~+]/g, '').slice(0, 64);
    }
    return route(hash);
  }
  // 同一个地址、不同画面：登录页、问题页（看页面上有没有那个元素）；河灯的结局页（看游戏最近报的结局）
  var VARY = [];
  (CFG.vary || []).forEach(function (v) { if (v[0] === FILE) VARY.push(v); });
  var FACTV = CFG.fact && CFG.fact[0] === FILE ? CFG.fact[1] : '';
  function variant() {
    var s = '';
    for (var i = 0; i < VARY.length; i++) { try { if (d.querySelector(VARY[i][1])) { s = VARY[i][2]; break; } } catch (e) {} }
    if (FACTV) { var fv = get(ls, 'bear.f.' + G); if (fv && fv[FACTV]) s += '~' + fv[FACTV]; }
    return s;
  }
  // 游戏自己报的界面编号，按 svary 再分（页面上出现某个结构时加后缀）
  var XK = '', SVARY = CFG.svary || [];
  function svar(k) { for (var i = 0; i < SVARY.length; i++) { try { if (d.querySelector(SVARY[i][0])) return k + SVARY[i][1]; } catch (e) {} } return k; }
  function autoKey(hash) {
    if (hash == null) hash = location.hash;
    var k = FILE, q = B.idq && /^(game|read)\.html$/.test(FILE) ? (location.search.match(/[?&]id=([\w-]{1,32})/) || [])[1] : '';
    if (q) k += '?' + q;
    var h = deepRoute(hash, FILE);
    return (h ? k + '#' + h : k) + variant();
  }
  function view(k, t) {
    k = String(k || '').replace(/[\s"]/g, '').slice(0, 96);
    if (!k || k === SCR) return;
    SCR = k; B.scr = k; push('v', t, k);
  }

  /* ---------- 控件键 ---------- */
  // SEL0：本身能点的东西；SEL 再加上图片（外面没有能点的东西时按文件名记）。各作品用普通方块做的、要记的东西在 extra 里。
  var SEL0 = 'a,button,summary,label,[role=button],input[type=button],input[type=submit],input[type=checkbox],input[type=radio],[data-open],[data-go],[data-act],[data-file],[data-pad],[data-chen],[data-opt],[data-copy],[data-wxadd],[data-remember],[data-zoom],[data-id],[data-url],[data-card],[data-photo],[data-zimg],[data-acc],.lockscreen,.wx-row,.wx-item,.episode,.leaf' + (CFG.extra ? ',' + CFG.extra : '');
  var SEL = SEL0 + ',img';
  var ATT = ['data-id', 'data-open', 'data-go', 'data-act', 'data-file', 'data-pad', 'data-chen', 'data-opt', 'data-copy', 'data-wxadd', 'data-remember', 'data-zoom', 'data-num', 'data-url', 'data-card', 'data-photo', 'data-zimg', 'data-acc'];
  // 这几种标记的值可能是网址或图片：网址按地址的规矩取（文件名 + 认得的路由），图片只取文件名
  var URLATT = { 'data-open': 1, 'data-go': 1, 'data-url': 1, 'data-file': 1, 'data-zimg': 1, 'data-zoom': 1 };
  var TYPING = 'input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable]';
  var idOk = function (s) { return /^[A-Za-z][\w-]{0,31}$/.test(s || ''); };
  var clean = function (v) { return String(v).split(/[?#]/)[0].replace(/[\s"]/g, '').slice(0, 32); };
  var safe = function (v, n) { return String(v == null ? '' : v).replace(/[\s"<>|^~+]/g, '').slice(0, n || 40); };
  var fileName = function (u) { return safe(String(u || '').split(/[?#]/)[0].split('/').pop(), 48); };
  // 样式名里表示状态的（选中、打开、隐藏……）不算，只取表示「是什么」的那个
  var STATE = /^(on|active|sel|selected|cur|current|open|opened|hide|hidden|show|shown|pin|pinned|new|unread|dim|disabled|in|is-[\w-]+|has-[\w-]+)$/;
  function cls1(el) {
    var c = typeof el.className === 'string' ? el.className.split(/\s+/) : [];
    for (var j = 0; j < c.length; j++) if (/^[A-Za-z][\w-]{0,24}$/.test(c[j]) && !STATE.test(c[j])) return c[j];
    return '';
  }
  // 所在区块：往上 6 层里最近的带编号的元素，或（隔一层以上的）带样式名的元素
  function area(el) {
    for (var a = el.parentElement, k = 0; a && a !== d.body && k < 6; a = a.parentElement, k++) {
      if (idOk(a.id)) return '#' + a.id;
      var c = cls1(a); if (c && k >= 1) return '.' + c;
    }
    return '';
  }
  // 自己的标签和样式名 + 所在区块 + 直接上级的标签（同一块里一个在标题里、一个在导航里的两个链接靠它分开）
  function where(el) { var c = cls1(el), p = el.parentElement; return '|' + el.tagName.toLowerCase() + (c ? '.' + c : '') + '<' + area(el) + '/' + (p ? p.tagName.toLowerCase() : ''); }
  // 站内地址：文件名 + 认得的路由；站外地址：域名 + 路径前两段
  function urlKey(href) {
    var u = new URL(href, location.href);
    if (u.origin !== location.origin) { var p = u.pathname.split('/').filter(Boolean).slice(0, 2).join('/').replace(/[^\w.\/-]/g, ''); return 'out:' + u.hostname.slice(0, 40) + (p ? '/' + p.slice(0, 40) : ''); }
    var lf = u.pathname.split('/').pop() || 'index.html', h = deepRoute(u.hash, lf);
    var lq = B.idq && /^(game|read)\.html$/.test(lf) ? (u.search.match(/[?&]id=([\w-]{1,32})/) || [])[1] : '';
    return 'a:' + lf + (lq ? '?' + lq : '') + (h ? '#' + h : '');
  }
  function attrVal(n, v, el) {
    v = String(v == null ? '' : v);
    // 冬夜流星微博搜索历史：标记里带着玩家搜过的词，只记「点了一条搜索历史」
    if (/^wbq:/.test(v)) return 'wbq';
    // 河灯拼音板：只记按的是声母、韵母还是声调，不记是哪个键（连起来就是玩家的答案）
    if (n === 'data-pad') return v.split(':')[0].replace(/[^\w]/g, '').slice(0, 4);
    if (URLATT[n] && /\.html?([#?]|$)/.test(v)) { var k = urlKey(v); return k.slice(k.indexOf(':') + 1); }
    if (URLATT[n] && /\.(png|jpe?g|webp|gif|svg)([#?]|$)/i.test(v)) return fileName(v);
    // 河灯的大图标记是空的：用图片文件名
    if (!v && el.tagName === 'IMG') return fileName(el.getAttribute('src'));
    return safe(v, 40);
  }
  // 编号的主体和种类：id 编号 / 勾选框 / 标记 / 站内链接 / 站外链接 / 图片 / 折叠 / 按位置
  function base(el) {
    if (idOk(el.id)) return ['#' + el.id, 'id'];
    var tag = el.tagName;
    if (tag === 'INPUT' && /^(checkbox|radio)$/.test(el.type)) return ['chk:' + (/^[\w-]{1,20}$/.test(el.name || '') ? el.name : '') + '=' + safe(el.value, 16), 'chk'];
    for (var i = 0; i < ATT.length; i++) if (el.hasAttribute(ATT[i])) return ['@' + ATT[i].slice(5) + '=' + attrVal(ATT[i], el.getAttribute(ATT[i]), el), 'att', ATT[i]];
    if (tag === 'A' && el.getAttribute('href')) { var uk = urlKey(el.href); return [uk, uk.charAt(0) === 'o' ? 'out' : 'link']; }
    if (tag === 'IMG') return ['img:' + fileName(el.getAttribute('src')), 'img'];
    if (tag === 'SUMMARY') { var all = d.getElementsByTagName('summary'); for (var s = 0; s < all.length; s++) if (all[s] === el) return ['summary@' + s, 'sum']; }
    var c = cls1(el);
    // 没有编号的按钮只按位置区分（同一父元素下第几个同类元素），绝不读取按钮上的文字，以免记下搜索历史等玩家输入
    var n = 0, sib = el.parentElement ? el.parentElement.children : [];
    for (var k = 0; k < sib.length && sib[k] !== el; k++) if (sib[k].tagName === el.tagName) n++;
    // 再加上最近的「有编号或有数据属性」的上级，区分不同表单里同样位置的按钮（例如地址栏的「前往」和登录表单的「登录」）。
    // 数据属性只取结构性的短值；名字像输入内容的（url、q、value、text、answer）跳过。
    var anc = '';
    for (var a = el.parentElement, dep = 0; a && !anc; a = a.parentElement, dep++) {
      if (idOk(a.id)) { anc = '<#' + a.id; break; }
      if (dep < 6 && a.attributes) for (var ai = 0; ai < a.attributes.length; ai++) {
        var at = a.attributes[ai];
        if (/^data-[\w-]{1,20}$/.test(at.name) && !/^data-(url|href|q|query|v|value|text|answer|input|name)$/.test(at.name) && /^[\w:.>=-]{1,32}$/.test(at.value)) { anc = '<@' + at.name.slice(5) + '=' + at.value; break; }
      }
    }
    return [tag.toLowerCase() + (c ? '.' + c : '') + ':' + n + anc, 'pos'];
  }
  // 同一组里（同一个上级下面）编号、样式、区块都一样的几个东西（例如导航里指向同一页的几个链接），再加上是第几个。
  // 只比同一个上级下面的：聊天里每条消息旁的同一个头像这类「重复出现的同一个东西」不分开。
  function dup(el, k0, b) {
    try {
      var an = b[1] === 'att' ? b[2] : b[1] === 'img' ? 'src' : 'href', v = el.getAttribute(an), par = el.parentElement;
      if (!par) return '';
      var list = par.children, n = 0, me = -1;
      for (var i = 0; i < list.length; i++) {
        var c = list[i]; if (c.getAttribute(an) !== v) continue;
        if (base(c)[0] + where(c) !== k0) continue;
        if (c === el) me = n; n++;
      }
      return n > 1 && me >= 0 ? '~' + me : '';
    } catch (e) { return ''; }
  }
  // 弹出层、阅读区里只按位置编号的按钮（关闭、翻页、放大）：带上弹出的是什么。
  var CTXB = typeof WeakMap === 'function' ? new WeakMap() : null, LAST = null, IDF = null;
  try { if (CFG.idf) IDF = new RegExp(CFG.idf); } catch (e) {}
  function ctxBox(el) { if (!CFG.ctx) return null; try { return el.closest(CFG.ctx); } catch (e) { return null; } }
  function ctxOf(el) {
    var c = ctxBox(el); if (!c) return '';
    var id = '', CI = CFG.ctxid || {};
    for (var cs in CI) if (CI.hasOwnProperty(cs)) { try { if (c.matches(cs)) { var se = d.querySelector(CI[cs][0]); id = se ? safe(se.getAttribute(CI[cs][1]), 24) : ''; if (id) return '^' + id; } } catch (e) {} }
    var im = c.querySelector('img[src]'), imgId = im ? fileName(im.getAttribute('src')) : '';
    if (imgId && IDF) { var m = IDF.exec(imgId); if (m) imgId = m[1] || m[0]; }
    // 能左右翻的大图（冬夜流星）：看当前显示的那张图
    try { if (CFG.ctximg && imgId && c.matches(CFG.ctximg)) return '^' + imgId; } catch (e) {}
    // 其余的先认打开它的那一下（同一张图从不同地方点开，说明文字不同，算不同的东西）：上一下是在它外面点的，就说明是刚打开的；
    // 同一个弹出层被反复用来显示不同的东西（例如名片）时也靠这个重新认。没有打开的那一下（自己弹出来的），用里面第一张图的文件名。
    if (CTXB) { if (LAST && LAST.c !== c) CTXB.set(c, LAST.k); id = CTXB.get(c) || ''; }
    if (!id) id = imgId;
    return id ? '^' + safe(id, 120) : '';
  }
  // 表单提交：带上表单里最后一个输入框的编号（只是编号，不记内容），分开同一个表单的前后两步
  function step(el) {
    var f = el.tagName === 'FORM' ? el : el.type === 'submit' ? el.form : null; if (!f) return '';
    var ins = f.querySelectorAll('input,textarea'), id = '';
    for (var i = 0; i < ins.length; i++) if (!/^(button|submit|checkbox|radio|hidden|reset|image)$/.test(ins[i].type) && idOk(ins[i].id)) id = ins[i].id;
    return id ? '+' + id : '';
  }
  function hasAtt(el) { for (var i = 0; i < ATT.length; i++) if (el.hasAttribute(ATT[i])) return true; return false; }
  // 真正记的是哪个元素：标签里套着勾选框，记勾选框；图片（自己没有游戏标记的）在能点的东西里面，记外面那个
  function resolve(el) {
    if (el.tagName === 'LABEL' && el.control && /^(checkbox|radio)$/.test(el.control.type)) return el.control;
    if (el.tagName === 'IMG' && el.parentElement && !hasAtt(el)) { var up = el.parentElement.closest(SEL0); if (up) return up; }
    return el;
  }
  function key(el) {
    el = resolve(el);
    // 作者定为不记的（通知卡片）
    if (CFG.skip) { try { if (el.closest(CFG.skip)) return null; } catch (e) {} }
    var b = base(el), k = b[0];
    if (b[1] === 'att' || b[1] === 'link' || b[1] === 'out' || b[1] === 'img') { k += where(el); if (b[2] !== 'data-pad') k += dup(el, k, b); }
    if (b[1] === 'pos') k += ctxOf(el);
    if (b[1] === 'pos' || b[1] === 'id') k += step(el);
    return k.slice(0, 240);
  }
  function onClick(target, t) {
    if (!target || !target.closest) return;
    var el = target.closest(SEL);
    if (!el || target.closest(TYPING) && !el.matches('input[type=button],input[type=submit],input[type=checkbox],input[type=radio]')) return;
    // 点标签：浏览器接着会再点一下里面的勾选框，那一下才记，这一下不记
    if (el.tagName === 'LABEL' && el.control && /^(checkbox|radio)$/.test(el.control.type)) return;
    var k = key(el);
    if (!k) return;
    push('c', t, k);
    var r = resolve(el);
    LAST = { k: k.split('^')[0], c: ctxBox(r) };
    // 同站新标签页：留一条 10 秒内有效的交接记录，新页面据此知道自己从哪里打开
    if (r.tagName === 'A' && r.target === '_blank') {
      var u = new URL(r.href, location.href);
      if (u.origin === location.origin) put(ls, 'bear.h', { w: WIN.i, s: SCR, p: u.pathname.split('/').pop() || 'index.html', t: Date.now() });
    }
  }
  function tryKey(el) {
    var k = key(el);
    if (!k) return null;
    if (k.charAt(0) === '#' || k.charAt(0) === '@') return k;
    for (var i = 0; el.attributes && i < el.attributes.length; i++) {
      var a = el.attributes[i];
      if (/^data-[\w-]{1,20}$/.test(a.name)) return '@' + a.name.slice(5) + '=' + clean(a.value);
    }
    return k;
  }

  /* ---------- 报错 ---------- */
  var errs = 0;
  function fileOf(u) { return String(u || '').split(/[?#]/)[0].split('/').pop().slice(0, 40); }
  function errLog(kind, where, msg, t) {
    if (errs >= 20 || !/^(js|load|promise)$/.test(kind || '')) return;
    errs++;
    push('err', t, (kind + ':' + String(where || '')).slice(0, 60), String(msg == null ? '' : msg).replace(/https?:\/\/\S+/g, '<url>').slice(0, 100));
  }

  /* ---------- 游戏上报的进度事实 ---------- */
  var lastRead = null;
  function fact(type, k, n, t) {
    type = String(type || '').slice(0, 12); k = k == null ? '' : String(k).replace(/[\s"|]/g, '').slice(0, 48);
    if (!/^[a-z]{2,12}$/.test(type)) return;
    if (type === 'read' && lastRead && Q[Q.length - 1] === lastRead && (t == null ? now() : t) - lastRead[1] < 300 && lastRead[3].length < 560) { lastRead[3] += '|' + k; return; }
    push('p', t, type + ':' + k, n == null ? '' : n);
    lastRead = type === 'read' ? Q[Q.length - 1] : null;
    // 河灯的结局页地址都一样：记下游戏最近报的结局，进结局页时界面编号带上它
    if (CFG.fact && type === CFG.fact[1] && /^[\w-]{1,16}$/.test(k)) { var fv = get(ls, 'bear.f.' + G) || {}; fv[type] = k; put(ls, 'bear.f.' + G, fv); }
    if (type === 'reset') { try { ls.removeItem('bear.f.' + G); } catch (e) {} flush(false); newRun('reset', t); }
    else if (type === 'end') { clearTimeout(timer); timer = setTimeout(flushNow, 0); }
  }
  function newRun(origin, t) {
    put(ls, 'bear.r.' + G, { i: rid(10), o: origin, t: Date.now() });
    push('run', t, origin);
  }
  function init(o, t) {
    if (B.inited) return; B.inited = 1;
    var r = get(ls, 'bear.r.' + G);
    if (!r || !r.i) newRun(o && o.save ? 'legacy' : 'fresh', t);
  }

  /* ---------- 启动：先补录占位接口里排队的调用 ---------- */
  var t0 = Date.now(), p0 = perf.now();
  var tOf = function (ts) { return Math.round(p0 - (t0 - ts)); };
  push('doc', 0, navType, REF + (FROM ? '|' + FROM : ''));
  if (how) push('win', 0, how, parent);
  var queued = B.q; B.q = [];
  for (var j = 0; j < queued.length; j++) if (queued[j][1] === 'screen') explicit = true;
  var sawHash = false;
  for (var i = 0; i < queued.length; i++) {
    var it = queued[i], t = tOf(it[0]);
    if (it[1] === 'screen') { XK = String(it[2] || ''); view(XK, t); }
    else if (it[1] === 'h') { sawHash = true; if (!explicit) view(autoKey(it[2]), t); }
    else if (it[1] === 'p') fact(it[2], it[3], it[4], t);
    else if (it[1] === 'init') init(it[2], t);
    else if (it[1] === 'c') onClick(it[2], t);
    else if (it[1] === 's' && it[2]) { var tk1 = tryKey(it[2]); if (tk1) push('try', t, tk1); }
    else if (it[1] === 'k' && it[2] && !it[2].form) { var tk2 = tryKey(it[2]); if (tk2) push('try', t, tk2); }
    else if (it[1] === 'e') errLog(it[2], it[3], it[4], t);
  }
  if (!explicit) view(autoKey(), sawHash ? null : 0);
  else if (XK) view(svar(XK));
  B.live = 1;
  B.p = timed('p', function (type, k, n) { fact(type, k, n); });
  B.screen = timed('screen', function (k) { explicit = true; XK = String(k || ''); view(svar(XK)); });
  B.init = timed('init', function (o) { init(o); });
  B.off = function () { try { ss.setItem('bear.x', '1'); } catch (e) {} dead = true; Q = []; };
  put(ss, 'bear.w', WIN);

  /* ---------- 监听（全部被动、捕获阶段，只读） ---------- */
  var opt = { capture: true, passive: true };
  d.addEventListener('click', timed('click', function (e) { onClick(e.target); }), opt);
  d.addEventListener('submit', timed('try', function (e) { var k = e.target && tryKey(e.target); if (k) push('try', null, k); }), opt);
  d.addEventListener('keydown', timed('try', function (e) {
    if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
    var t = e.target;
    if (!t || !/^(INPUT|TEXTAREA)$/.test(t.tagName) || t.form || /^(button|submit|checkbox|radio)$/.test(t.type)) return;
    var k = tryKey(t); if (k) push('try', null, k);
  }), opt);
  // 同一个地址、不同画面（登录页、问题页）：画面换了但地址没变时，重新判断一次界面编号（只在配置了的页面上看）
  if ((VARY.length || SVARY.length) && w.MutationObserver && d.body) {
    var mo2 = new MutationObserver(timed('vary', function () { if (!explicit) view(autoKey()); else if (XK) view(svar(XK)); }));
    mo2.observe(d.body, { childList: true, subtree: true });
  }
  w.addEventListener('hashchange', timed('hash', function () { if (!explicit) view(autoKey()); }), opt);
  d.addEventListener('visibilitychange', timed('vis', function () {
    if (d.visibilityState === 'hidden') {
      push('hid');
      for (var i = 0, real = 0; i < Q.length; i++) if (!MARK[Q[i][2]]) real++;
      // 只切后台、没有实际操作时不发送，切换记录跟着下一批一起走；离开页面时一定发送
      if (real) flush(true);
    } else push('vis');
  }), opt);
  w.addEventListener('pagehide', timed('out', function (e) { push('out', null, e.persisted ? 'bf' : ''); WIN.alive = 0; flush(true); put(ss, 'bear.w', WIN); }), opt);
  w.addEventListener('pageshow', timed('bf', function (e) { if (e.persisted) { WIN.alive = 1; put(ss, 'bear.w', WIN); push('bf'); } }), opt);
  // 报错：代码报错（js）、没人处理的报错（promise）、文件加载失败（load）。占位代码在本脚本到达前先存着，
  // 这里接着记；每个页面合计最多 20 条。只记文件名和行号，网址换成 <url>，玩家看不到任何提示。
  w.addEventListener('error', timed('err', function (e) {
    var tg = e && e.target;
    if (tg && tg !== w && tg.tagName && (tg.src || tg.href)) errLog('load', tg.tagName.toLowerCase(), fileOf(tg.src || tg.href));
    else if (e) errLog('js', fileOf(e.filename) + ':' + (e.lineno || 0), e.message);
  }), { capture: true, passive: true });
  w.addEventListener('unhandledrejection', timed('err', function (e) {
    var r = e && e.reason; errLog('promise', '', r && r.message ? r.message : r);
  }), opt);
  if (d.visibilityState === 'hidden') push('hid');

  // 加载耗时（每个页面一次）
  setTimeout(timed('ld', function () {
    var n = perf.getEntriesByType ? perf.getEntriesByType('navigation')[0] : null;
    var fcp = perf.getEntriesByName ? perf.getEntriesByName('first-contentful-paint')[0] : null;
    var r = function (x) { return x == null ? -1 : Math.round(x); };
    var cn = navigator.connection || {};
    push('ld', null, [n ? r(n.responseStart) : -1, n ? r(n.domInteractive) : -1, n ? r(n.loadEventEnd) : -1, fcp ? r(fcp.startTime) : -1].join(','),
      [Math.round(innerWidth / 50) * 50, Math.round(innerHeight / 50) * 50, Math.round((w.devicePixelRatio || 1) * 10) / 10, cn.effectiveType || ''].join(','));
  }), 0);

  /* ---------- 个人站：栏目曝光、漫画格可见（由占位接口配置，游戏不开启） ---------- */
  if ((B.sec || B.img) && w.IntersectionObserver) {
    var seen = {}, io = new IntersectionObserver(timed('io', function (list) {
      for (var i = 0; i < list.length; i++) {
        var en = list[i], el = en.target;
        if (!en.isIntersecting || d.visibilityState === 'hidden') continue;
        var cover = Math.max(en.intersectionRatio, en.intersectionRect.height / Math.max(1, innerHeight));
        if (el.tagName === 'IMG') {
          if (en.intersectionRatio < 0.5 || !el.complete || !el.naturalWidth) continue;
          var area = el.closest('dialog') ? 'z' : el.closest('#content') ? 'r' : 'p';
          var src = clean((el.getAttribute('src') || '').split('/').pop()), k1 = src + '/' + area;
          if (!seen[k1]) { seen[k1] = 1; push('pv', null, src, area); }
          io.unobserve(el);
        } else if (cover >= 0.4 && !seen['#' + el.id]) { seen['#' + el.id] = 1; push('sec', null, el.id); io.unobserve(el); }
      }
    }), { threshold: [0, 0.25, 0.5, 0.75, 1] });
    (B.sec || []).forEach(function (id) { var el = d.getElementById(id); if (el) io.observe(el); });
    if (B.img) {
      var watched = typeof WeakSet === 'function' ? new WeakSet() : null, pending = false;
      var scan = timed('scan', function () {
        pending = false;
        var list = d.querySelectorAll(B.img);
        for (var i = 0; i < list.length; i++) if (!watched || !watched.has(list[i])) { if (watched) watched.add(list[i]); io.observe(list[i]); }
      });
      scan();
      if (w.MutationObserver) {
        var mo = new MutationObserver(function () { if (!pending) { pending = true; setTimeout(scan, 0); } });
        (B.imgRoot || []).forEach(function (s) { var el = d.querySelector(s); if (el) mo.observe(el, { childList: true, subtree: true }); });
      }
      d.addEventListener('load', function (e) {
        var t = e.target;
        if (!t || t.tagName !== 'IMG' || !t.matches(B.img)) return;
        try { io.unobserve(t); io.observe(t); } catch (er) {}
        if (watched) watched.add(t);
      }, true);
    }
  }
})();
