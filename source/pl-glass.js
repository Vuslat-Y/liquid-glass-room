/** 液态玻璃闸门：hyalite 的参数（索引板两档）+ 一个总开关。参数与量测 → docs/arch/frontend.md §4.8 */

const PLGlass = (function () {
  const STORE_KEY = 'pl_glass_off';

  /** 索引板（一整块玻璃上摆字，作者的写法）：参数照他母版 772×300 的比例放大；slope > 1 折叠 → 单趟位移、自带液态边。
   *  白边参数只有 edgeW（他 8px 在大卡上是细线，368px 的板上显粗，收到 3）；light 决定亮哪两颗对角（-45 是左上 + 右下） */
  const SHEET = { bevel: 28, thickness: 45, slope: 2.4, shape: 'squircle', blur: 0, dispersion: 0,
                  shade: 0.46, rim: 1.76, edgeW: 3, sat: 1, edge: 0.32, light: -45, smooth: 1 };
  /** 高板（≥4 行）：倒角要按短边比例放大——28px 落在 394 高的板上只占 7%，整块读起来是「四条窄边」不是一块玻璃；
   *  48 太猛（板几乎占满屏宽，竖边两侧未折射的画面本来就少，加粗也感知不到），定 32，厚度按 45/28 跟到 51 */
  const SHEET_TALL = Object.assign({}, SHEET, { bevel: 32, thickness: 51 });
  const SETS = {
    sheet: SHEET,
    'sheet-tall': SHEET_TALL
  };
  /** 换材质的三拍：旧玻璃淡出 → 单帧换（挂/摘折射）→ 新玻璃浮上来，全程约 1s；opacity 走 linear（匀速化开 = 水被擦去、霜浮上来），位移走缓出。
   *  ★ 只给「浮上来」这一程加逐块延迟（同一页里从上往下一块接一块）；退场一律一起退，不然像排队关灯 */
  const SWAP_OUT = 360;
  const SWAP_IN = 640;
  const SWAP_LIFT = 10;    // 沉下去 / 浮上来的位移（px）
  const SWAP_STAGGER = 80; // 相邻两块之间的间隔（ms）
  /** 别处要「玻璃一块块出现」也走这同一套数（详情层的开场） */
  const MOTION = { out: SWAP_OUT, in: SWAP_IN, lift: SWAP_LIFT, stagger: SWAP_STAGGER };

  let enabled = true;
  let watchers = [];
  let host = null;
  let _gen = 0;      // 开关的代次：连点两下时，旧那一趟的收尾不许动新一趟已经摆好的样式

  const engine = () => (typeof Hyalite !== 'undefined' ? Hyalite : null);
  const ok = () => !!(engine() && engine().supported());
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const dur = (ms, ease, delay) => 'opacity ' + (ms / 1000) + 's linear ' + (delay || 0) + 'ms, transform '
    + (ms / 1000) + 's ' + ease + ' ' + (delay || 0) + 'ms';

  /** 依次浮上来（从上到下、逐块错开），返回跑完就 resolve 的 Promise；退场一起退，不排队 */
  function rise(els) {
    const list = (els || []).filter(Boolean);
    if (!list.length || reduced()) return Promise.resolve();
    list.forEach((el) => {
      el.style.transition = 'none';
      el.style.opacity = '0';
      el.style.transform = 'translateY(' + MOTION.lift + 'px)';
    });
    void list[0].offsetWidth;   // 先把「透明 + 沉下去」落一帧，否则看不出是从底下浮进来的
    list.forEach((el, i) => {
      el.style.transition = dur(MOTION.in, 'cubic-bezier(0.22, 0.61, 0.36, 1)', i * MOTION.stagger);
      el.style.opacity = '';
      el.style.transform = '';
    });
    return new Promise((resolve) => {
      setTimeout(() => {
        list.forEach((el) => { el.style.transition = ''; el.style.opacity = ''; el.style.transform = ''; });
        resolve();
      }, MOTION.in + (list.length - 1) * MOTION.stagger + 40);
    });
  }

  /** 一起淡下去（关层前那一程），返回跑完就 resolve 的 Promise */
  function sink(els) {
    const list = (els || []).filter(Boolean);
    if (!list.length || reduced()) return Promise.resolve();
    list.forEach((el) => {
      el.style.transition = dur(MOTION.out, 'cubic-bezier(0.4, 0, 0.6, 1)');
      el.style.opacity = '0';
    });
    return new Promise((resolve) => {
      setTimeout(() => {
        list.forEach((el) => { el.style.transition = ''; el.style.opacity = ''; });
        resolve();
      }, MOTION.out + 40);
    });
  }

  /** 这块板在自己那一页里排第几（按从上到下）；跨页不算，别的页各自从 0 起 */
  function rankOf(el, all) {
    const page = el.closest('.ur-page');
    const list = page ? page.querySelectorAll('[data-glass]') : all;
    const i = Array.prototype.indexOf.call(list, el);
    return i < 0 ? 0 : i;
  }

  function load() {
    try { if (localStorage.getItem(STORE_KEY) === '1') enabled = false; } catch (e) { }
  }

  /** 挂玻璃：host 里带 data-glass="sheet|sheet-tall" 的元素各按自己那套参数挂上 */
  function on(el) {
    host = el || host;
    off();
    if (!host || !enabled || !ok()) return;
    Object.keys(SETS).forEach((kind) => {
      const sel = '[data-glass="' + kind + '"]';
      watchers.push(engine().watch(host, sel, SETS[kind]));
    });
  }

  function off() {
    watchers.forEach((w) => { try { w.stop(); } catch (e) { } });
    watchers = [];
  }

  /** 控制台临时改参（不落盘）：PLGlass.tune('sheet', { rim: 2 }) */
  function tune(kind, patch) {
    if (!SETS[kind]) return null;
    Object.assign(SETS[kind], patch || {});
    return SETS[kind];
  }

  /** 掉帧时的退路：关掉整套折射，全走 CSS 的 blur 兜底（存本机，重载后仍然关）。
   *  ★ 材质在「全透明那一帧」换掉，动的只有 opacity / transform；别退回逐帧改 SVG 滤镜参数那套（每帧重建位移贴图，主线程占满 → 珠子卡） */
  function setEnabled(v) {
    enabled = !!v;
    try { localStorage.setItem(STORE_KEY, enabled ? '0' : '1'); } catch (e) { }
    const gen = ++_gen;
    const apply = () => { if (enabled) on(host); else off(); };
    const els = host ? Array.prototype.slice.call(host.querySelectorAll('[data-glass]')) : [];
    if (!els.length || reduced()) { apply(); return; }
    els.forEach((el) => {
      el.style.transition = dur(SWAP_OUT, 'cubic-bezier(0.4, 0, 0.6, 1)');
      el.style.opacity = '0';
      el.style.transform = 'translateY(' + SWAP_LIFT + 'px)';
    });
    setTimeout(() => {
      if (gen !== _gen) return;
      apply();
      let last = 0;
      els.forEach((el) => {
        const delay = rankOf(el, els) * SWAP_STAGGER;
        last = Math.max(last, delay);
        el.style.transition = dur(SWAP_IN, 'cubic-bezier(0.22, 0.61, 0.36, 1)', delay);
        el.style.opacity = '';
        el.style.transform = '';
      });
      setTimeout(() => {
        if (gen !== _gen) return;
        els.forEach((el) => { el.style.transition = ''; el.style.opacity = ''; el.style.transform = ''; });
      }, SWAP_IN + last + 40);
    }, SWAP_OUT + 10);
  }

  load();

  return {
    SETS: SETS,
    MOTION: MOTION,
    on: on,
    off: off,
    tune: tune,
    rise: rise,
    sink: sink,
    supported: ok,
    /** 用户「想不想要」——开关看这个（enabled() 把「想不想」和「这台机器支不支持」混在一起了） */
    want: () => enabled,
    enabled: () => enabled && ok(),
    setEnabled: setEnabled
  };
})();
