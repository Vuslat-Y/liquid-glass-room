/* Original js/sliders.js:231-396 at 1f54c48. plLineSlider as used by the room. */

// ========== 横杆滑杆（全站唯一实现：右边栏 / 语音 / 通话背景）==========
// 手指只认珠子（槽只显示，横滑让给翻页、竖滑让给滚页）、走相对位移、一帧只画一次；松手才 setter，拖动中的反馈走 onLive
function plLineSlider(wrapId, valueId, getter, setter, onLive, format, onCancel) {
  const wrap = document.getElementById(wrapId);
  const valEl = document.getElementById(valueId);
  if (!wrap || !valEl) return null;

  const fill = wrap.querySelector('.rs-line-slider-fill');
  const handle = wrap.querySelector('.rs-line-slider-handle');
  const track = wrap.querySelector('.rs-line-slider-track');
  if (!fill || !handle || !track) return null;

  const min = wrap.dataset.min !== undefined ? parseFloat(wrap.dataset.min) : 0;
  const max = wrap.dataset.max !== undefined ? parseFloat(wrap.dataset.max) : 1;
  const fmt = wrap.dataset.format || 'float';
  const step = Math.abs(parseFloat(wrap.dataset.step)) || 0;
  const range = (max - min) || 1;

  function formatVal(v) {
    if (format) return format(v);
    if (fmt === 'int') return String(Math.round(v));
    if (fmt === 'px') return Math.round(v) + 'px';
    if (fmt === 'percent') return Math.round(v) + '%';
    return v.toFixed(2);
  }

  // 拖动中保持连续，松手才按 data-step 吸附；浮点保留两位，去掉二进制尾数
  function tidy(v) {
    const snapped = step > 0 ? min + Math.round((v - min) / step) * step : v;
    if (fmt === 'int' || fmt === 'px' || fmt === 'percent') return Math.round(snapped);
    return Math.round(snapped * 100) / 100;
  }

  // --rs-handle-inset：坐标左右各缩进几像素，0% / 100% 时珠子正好与槽两端的圆头同心（桌面那条没有 → 0）。
  // ★ 必须每次现读：滑杆开机时还住在隐藏弹层里（那时还没这个变量），搬进房间后由 plRsSlidersRefresh 重新按一次
  function handleInsetOf() {
    return parseFloat(getComputedStyle(track).getPropertyValue('--rs-handle-inset')) || 0;
  }

  // 几何量一次就够（重画时量）。★ 拖动中每帧再读 clientWidth / offsetWidth 就是每帧强制重排
  function measure() {
    const inset = handleInsetOf();
    if (!inset || track.clientWidth <= 0) return null;
    return { inset, span: Math.max(0, track.clientWidth - inset * 2), half: handle.offsetWidth / 2 };
  }

  function updateDisplay(v, geo) {
    let pct = ((v - min) / range) * 100;
    pct = Math.max(0, Math.min(100, pct));
    const g = geo || measure();
    if (g && g.span > 0) {
      const x = g.inset + g.span * pct / 100;
      // 底下那截亮色要一直铺到珠子的**外缘**（停在圆心的话，半透明的珠子里会看见一条
      // 半圆的接缝）；滑到最小时干脆没有亮色——槽是空的
      fill.style.width = pct <= 0 ? '0px' : (x + g.half).toFixed(1) + 'px';
      handle.style.left = x.toFixed(1) + 'px';
    } else {
      fill.style.width = pct + '%';
      handle.style.left = pct + '%';
    }
    const txt = formatVal(v);
    if (valEl.textContent !== txt) valEl.textContent = txt;
  }

  updateDisplay(getter());

  let drag = null;      // { id, abs, startX, startY, startVal, rect, geo, x, raf, live }
  let pendingVal = null;

  function commit() {
    if (pendingVal === null) return;
    const v = tidy(pendingVal);
    pendingVal = null;
    setter(v);
    // 按刚提交的值重画、不读 getter：语音那两根的 setter 异步落库，此刻 getter 还没跟上（数字会弹回去）
    updateDisplay(v);
  }

  function paint(x) {
    const d = drag;
    if (!d) return;
    // 鼠标＝指哪儿打哪儿（桌面惯例）；手指＝相对位移
    const v = d.abs
      ? min + ((x - d.rect.left) / Math.max(1, d.rect.width)) * range
      : d.startVal + ((x - d.startX) / Math.max(1, d.geo ? d.geo.span : d.rect.width)) * range;
    const clamped = Math.max(min, Math.min(max, v));
    pendingVal = clamped;
    updateDisplay(clamped, d.geo);
    if (onLive) onLive(clamped);
  }

  function startDrag(e) {
    drag = {
      id: e.pointerId,
      abs: e.pointerType === 'mouse' && !wrap.dataset.handleOnly,
      startX: e.clientX,
      startY: e.clientY,
      startVal: getter(),
      rect: track.getBoundingClientRect(),
      geo: measure(),
      x: e.clientX,
      raf: 0,
      live: false
    };
    try { track.setPointerCapture(e.pointerId); } catch (err) { }
    if (drag.abs) {
      e.preventDefault();          // 鼠标：别顺手把旁边的字选中
      drag.live = true;
      wrap.dataset.dragging = '1';
      paint(e.clientX);
    }
  }

  function onDown(e) {
    if (drag) return;                                   // 第二根手指不理
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startDrag(e);
  }

  function onMove(e) {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    d.x = e.clientX;
    if (!d.live) {
      // 手指先走 4px 才认：竖向（滚页面）不接管，横向才接管
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (Math.abs(dx) < 4 || Math.abs(dx) <= Math.abs(dy)) return;
      d.live = true;
      wrap.dataset.dragging = '1';
    }
    if (d.raf) return;
    d.raf = requestAnimationFrame(() => {
      d.raf = 0;
      if (drag === d) paint(d.x);
    });
  }

  function onUp(e) {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    const cancelled = e.type === 'pointercancel' && onCancel;
    if (d.raf) {
      cancelAnimationFrame(d.raf);
      d.raf = 0;
      if (d.live && !cancelled) paint(d.x);
    }
    drag = null;
    delete wrap.dataset.dragging;
    try { track.releasePointerCapture(e.pointerId); } catch (err) { }
    if (cancelled) {
      pendingVal = null;
      if (d.live) onCancel(d.startVal);
      updateDisplay(d.startVal);
    } else commit();
  }

  // 鼠标：槽上任何位置按下＝跳到那儿再拖（桌面惯例）；手指：只有珠子接拖动
  track.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && !wrap.dataset.handleOnly) onDown(e); });
  handle.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || wrap.dataset.handleOnly) onDown(e); });
  track.addEventListener('pointermove', onMove);
  track.addEventListener('pointerup', onUp);
  track.addEventListener('pointercancel', onUp);

  return (v) => updateDisplay(v);   // 外部改了值（读库 / 进页 / 换声音）时重画用
}
