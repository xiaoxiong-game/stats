/* 小熊饼干 · 作品统计采集 v1（正式候选，未发布）
 * 只记录事实：界面键、控件键、游戏进度键、时间、窗口关系、加载耗时、脚本错误。
 * 名称、分组、口径全部在后台登记，不随本文件发布；以后改报表不需要再改游戏。
 * 不记录：输入框内容、网址查询参数、地址栏第一段之后的内容、鼠标轨迹、按键内容、剪贴板。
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
  var G = B.g, URL_ = B.u || ENDPOINT[ED] || '', BUILD = String(B.b || '').slice(0, 24);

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
  function autoKey(hash) {
    if (hash == null) hash = location.hash;
    var k = FILE, q = B.idq && /^(game|read)\.html$/.test(FILE) ? (location.search.match(/[?&]id=([\w-]{1,32})/) || [])[1] : '';
    if (q) k += '?' + q;
    var h = route(hash);
    return h ? k + '#' + h : k;
  }
  function view(k, t) {
    k = String(k || '').replace(/[\s"]/g, '').slice(0, 48);
    if (!k || k === SCR) return;
    SCR = k; B.scr = k; push('v', t, k);
  }

  /* ---------- 控件键 ---------- */
  var SEL = 'a,button,summary,label,[role=button],input[type=button],input[type=submit],input[type=checkbox],input[type=radio],[data-open],[data-go],[data-act],[data-file],[data-pad],[data-chen],[data-opt],[data-copy],[data-wxadd],[data-remember],[data-zoom],[data-id],.lockscreen,.wx-row,.wx-item,.episode,.leaf';
  var ATT = ['data-id', 'data-open', 'data-go', 'data-act', 'data-file', 'data-pad', 'data-chen', 'data-opt', 'data-copy', 'data-wxadd', 'data-remember', 'data-zoom', 'data-num'];
  var TYPING = 'input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable]';
  var idOk = function (s) { return /^[A-Za-z][\w-]{0,31}$/.test(s || ''); };
  var clean = function (v) { return String(v).split(/[?#]/)[0].replace(/[\s"]/g, '').slice(0, 32); };
  function key(el) {
    if (idOk(el.id)) return '#' + el.id;
    for (var i = 0; i < ATT.length; i++) if (el.hasAttribute(ATT[i])) {
      var av = el.getAttribute(ATT[i]);
      // 冬夜流星微博搜索历史：标记里带着玩家搜过的词，只记「点了一条搜索历史」
      if (/^wbq:/.test(av)) return '@' + ATT[i].slice(5) + '=wbq';
      return '@' + ATT[i].slice(5) + '=' + clean(av);
    }
    if (el.tagName === 'A' && el.getAttribute('href')) {
      var u = new URL(el.href, location.href);
      if (u.origin !== location.origin) return 'out:' + u.hostname.slice(0, 40);
      var h = route(u.hash), lf = u.pathname.split('/').pop() || 'index.html';
      var lq = B.idq && /^(game|read)\.html$/.test(lf) ? (u.search.match(/[?&]id=([\w-]{1,32})/) || [])[1] : '';
      return 'a:' + lf + (lq ? '?' + lq : '') + (h ? '#' + h : '');
    }
    var c = '', cls = typeof el.className === 'string' ? el.className.split(/\s+/) : [];
    for (var j = 0; j < cls.length; j++) if (/^[A-Za-z][\w-]{1,24}$/.test(cls[j])) { c = '.' + cls[j]; break; }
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
    return el.tagName.toLowerCase() + c + ':' + n + anc;
  }
  function onClick(target, t) {
    if (!target || !target.closest) return;
    var el = target.closest(SEL);
    if (!el || target.closest(TYPING) && !el.matches('input[type=button],input[type=submit],input[type=checkbox],input[type=radio]')) return;
    // 河灯拼音板的每个键不记：按顺序能拼出玩家的答案
    if (el.hasAttribute('data-pad')) return;
    push('c', t, key(el));
    // 同站新标签页：留一条 10 秒内有效的交接记录，新页面据此知道自己从哪里打开
    if (el.tagName === 'A' && el.target === '_blank') {
      var u = new URL(el.href, location.href);
      if (u.origin === location.origin) put(ls, 'bear.h', { w: WIN.i, s: SCR, p: u.pathname.split('/').pop() || 'index.html', t: Date.now() });
    }
  }
  function tryKey(el) {
    var k = key(el);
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
    if (type === 'reset') { flush(false); newRun('reset', t); }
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
    if (it[1] === 'screen') view(it[2], t);
    else if (it[1] === 'h') { sawHash = true; if (!explicit) view(autoKey(it[2]), t); }
    else if (it[1] === 'p') fact(it[2], it[3], it[4], t);
    else if (it[1] === 'init') init(it[2], t);
    else if (it[1] === 'c') onClick(it[2], t);
    else if (it[1] === 's' && it[2]) push('try', t, tryKey(it[2]));
    else if (it[1] === 'k' && it[2] && !it[2].form) push('try', t, tryKey(it[2]));
    else if (it[1] === 'e') errLog(it[2], it[3], it[4], t);
  }
  if (!explicit) view(autoKey(), sawHash ? null : 0);
  B.live = 1;
  B.p = timed('p', function (type, k, n) { fact(type, k, n); });
  B.screen = timed('screen', function (k) { explicit = true; view(k); });
  B.init = timed('init', function (o) { init(o); });
  B.off = function () { try { ss.setItem('bear.x', '1'); } catch (e) {} dead = true; Q = []; };
  put(ss, 'bear.w', WIN);

  /* ---------- 监听（全部被动、捕获阶段，只读） ---------- */
  var opt = { capture: true, passive: true };
  d.addEventListener('click', timed('click', function (e) { onClick(e.target); }), opt);
  d.addEventListener('submit', timed('try', function (e) { if (e.target) push('try', null, tryKey(e.target)); }), opt);
  d.addEventListener('keydown', timed('try', function (e) {
    if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
    var t = e.target;
    if (!t || !/^(INPUT|TEXTAREA)$/.test(t.tagName) || t.form || /^(button|submit|checkbox|radio)$/.test(t.type)) return;
    push('try', null, tryKey(t));
  }), opt);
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
