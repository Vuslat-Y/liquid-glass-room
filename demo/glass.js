const toggle = document.getElementById('refraction');
const mode = document.getElementById('refraction-mode');
const status = document.getElementById('material-status');
const wallpaperDim = document.getElementById('wallpaper-dim');
const sheets = Array.from(document.querySelectorAll('.sheet[data-glass]'));
const engine = window.Hyalite;
const supportsRefraction = Boolean(engine?.supported() && window.ResizeObserver);
const baseOptions = {
  bevel: 28, thickness: 45, slope: 2.4, shape: 'squircle',
  blur: 0, dispersion: 0, shade: 0.46, rim: 1.76,
  edgeW: 3, sat: 1, edge: 0.32, light: -45, smooth: 1
};
const tallOptions = { ...baseOptions, bevel: 32, thickness: 51 };
const preferenceKey = 'room-glass-lesson-refraction';
const visibleSheets = new Set(window.IntersectionObserver ? [] : sheets);
const attachedSheets = new Set();
let wantsRefraction = true;

try {
  wantsRefraction = localStorage.getItem(preferenceKey) !== 'off';
} catch {
  // WebView 或沙盒可以禁用存储，开关仍在当前页面生效。
}

function applyMaterial() {
  for (const sheet of sheets) {
    const shouldAttach = supportsRefraction && wantsRefraction &&
      !document.hidden && visibleSheets.has(sheet);
    if (shouldAttach && !attachedSheets.has(sheet)) {
      const options = sheet.dataset.glass === 'sheet-tall' ? tallOptions : baseOptions;
      engine.attach(sheet, options);
      attachedSheets.add(sheet);
    } else if (!shouldAttach && attachedSheets.delete(sheet)) {
      engine.detach(sheet);
    }
  }
}

function describeMaterial() {
  const active = supportsRefraction && wantsRefraction;
  toggle.setAttribute('aria-checked', String(active));
  mode.textContent = active ? '液态' : '磨砂';
  if (supportsRefraction) {
    status.textContent = active ? '面板 · 可见时启用折射' : '面板 · CSS 磨砂';
    return;
  }
  const supportsBlur = window.CSS?.supports('backdrop-filter', 'blur(1px)') ||
    window.CSS?.supports('-webkit-backdrop-filter', 'blur(1px)');
  status.textContent = supportsBlur ? '面板 · 当前环境使用 CSS 磨砂' : '面板 · 当前环境使用半透明底与细边';
}

toggle.disabled = !supportsRefraction;
toggle.addEventListener('click', () => {
  wantsRefraction = !wantsRefraction;
  try {
    localStorage.setItem(preferenceKey, wantsRefraction ? 'on' : 'off');
  } catch {
    // 页面内切换独立于持久化。
  }
  applyMaterial();
  describeMaterial();
});

if (supportsRefraction && window.IntersectionObserver) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visibleSheets.add(entry.target);
      else visibleSheets.delete(entry.target);
    }
    applyMaterial();
  });
  for (const sheet of sheets) observer.observe(sheet);
}

document.addEventListener('visibilitychange', applyMaterial);

const samples = Array.from(document.querySelectorAll('[data-draggable-sample]'));
const offsets = new Map(samples.map(sample => [sample, { x: 0, y: 0 }]));
let drag = null;
let dragFrame = 0;
let topLayer = 0;

function paintSample(sample, x, y) {
  offsets.set(sample, { x, y });
  sample.style.left = x + 'px';
  sample.style.top = y + 'px';
}

function resetSample(sample) {
  offsets.set(sample, { x: 0, y: 0 });
  for (const property of ['left', 'top', 'z-index']) sample.style.removeProperty(property);
}

function measureSample(sample) {
  const rect = sample.getBoundingClientRect();
  const xKeep = Math.min(56, rect.width);
  const yKeep = Math.min(40, rect.height);
  return {
    minX: xKeep - rect.right,
    maxX: document.documentElement.clientWidth - xKeep - rect.left,
    minY: yKeep - rect.bottom,
    maxY: window.innerHeight - yKeep - rect.top
  };
}

function moveSample(sample, start, bounds, dx, dy) {
  const x = Math.min(bounds.maxX, Math.max(bounds.minX, dx));
  const y = Math.min(bounds.maxY, Math.max(bounds.minY, dy));
  paintSample(sample, start.x + x, start.y + y);
}

function paintDrag() {
  dragFrame = 0;
  if (drag?.moving) moveSample(drag.sample, drag.start, drag.bounds, drag.dx, drag.dy);
}

function finishDrag(cancelled) {
  if (!drag) return;
  if (dragFrame) cancelAnimationFrame(dragFrame);
  if (drag.moving) {
    if (cancelled) paintSample(drag.sample, drag.start.x, drag.start.y);
    else paintDrag();
    drag.sample.classList.remove('is-moving');
  }
  dragFrame = 0;
  drag = null;
}

for (const sample of samples) {
  sample.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0 ||
        event.target.closest('.room-toggle, .rs-line-slider-track')) return;
    drag = {
      sample, id: event.pointerId, start: offsets.get(sample), bounds: measureSample(sample),
      originX: event.clientX, originY: event.clientY, dx: 0, dy: 0, moving: false
    };
  });
  sample.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId && event.target === sample) finishDrag(true);
  });
  sample.addEventListener('keydown', event => {
    if (event.target !== sample) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (drag?.sample === sample) finishDrag(true);
      resetSample(sample);
      return;
    }
    const step = event.shiftKey ? 32 : 8;
    const dx = (Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')) * step;
    const dy = (Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')) * step;
    if (!dx && !dy) return;
    event.preventDefault();
    if (drag?.sample === sample) finishDrag(true);
    sample.style.zIndex = ++topLayer;
    moveSample(sample, offsets.get(sample), measureSample(sample), dx, dy);
  });
}

window.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  drag.dx = event.clientX - drag.originX;
  drag.dy = event.clientY - drag.originY;
  if (!drag.moving) {
    const horizontal = Math.abs(drag.dx);
    const vertical = Math.abs(drag.dy);
    if (Math.max(horizontal, vertical) < 4 || (event.pointerType === 'touch' && horizontal <= vertical)) return;
    drag.moving = true;
    drag.sample.setPointerCapture(event.pointerId);
    drag.sample.style.zIndex = ++topLayer;
    drag.sample.classList.add('is-moving');
  }
  event.preventDefault();
  if (!dragFrame) dragFrame = requestAnimationFrame(paintDrag);
}, { passive: false });

window.addEventListener('pointerup', event => {
  if (drag?.id !== event.pointerId) return;
  drag.dx = event.clientX - drag.originX;
  drag.dy = event.clientY - drag.originY;
  finishDrag(false);
});
window.addEventListener('pointercancel', event => {
  if (drag?.id === event.pointerId) finishDrag(true);
});

document.getElementById('reset-samples').addEventListener('click', () => {
  finishDrag(true);
  for (const sample of samples) resetSample(sample);
  topLayer = 0;
});

wallpaperDim.addEventListener('click', () => {
  const dimmed = wallpaperDim.getAttribute('aria-checked') !== 'true';
  wallpaperDim.setAttribute('aria-checked', String(dimmed));
  document.documentElement.classList.toggle('wallpaper-dim', dimmed);
});

const sliderKeyOffsets = new Map([
  ['ArrowLeft', -1], ['ArrowDown', -1], ['ArrowRight', 1], ['ArrowUp', 1], ['PageDown', -5], ['PageUp', 5]
]);

function bindMaterialSlider(sliderId, valueId, valueSuffix, paintValue) {
  const slider = document.getElementById(sliderId);
  const bead = slider.querySelector('[role="slider"]');
  const min = Number(slider.dataset.min);
  const max = Number(slider.dataset.max);
  let amount = Number(bead.getAttribute('aria-valuenow'));

  function preview(value) {
    const rounded = Math.round(value);
    paintValue(value);
    slider.toggleAttribute('data-empty', value <= min);
    bead.setAttribute('aria-valuenow', String(rounded));
    bead.setAttribute('aria-valuetext', rounded + valueSuffix);
  }

  function commit(value) {
    amount = value;
    preview(value);
  }

  const show = plLineSlider(sliderId, valueId, () => amount, commit, preview, undefined, preview);
  preview(amount);
  bead.addEventListener('keydown', event => {
    let next;
    if (event.key === 'Home') next = min;
    else if (event.key === 'End') next = max;
    else if (sliderKeyOffsets.has(event.key)) next = amount + sliderKeyOffsets.get(event.key);
    else return;
    event.preventDefault();
    commit(Math.min(max, Math.max(min, next)));
    show(amount);
  });
  if (window.ResizeObserver) {
    const relayout = new ResizeObserver(() => {
      if (!slider.dataset.dragging) show(amount);
    });
    relayout.observe(slider);
  }
}

const faceSheet = document.getElementById('face-slider').closest('.sheet');
bindMaterialSlider('face-slider', 'face-value', '%', value => {
  faceSheet.style.setProperty('--room-scrim', 'rgba(14, 12, 26, ' + value / 100 + ')');
});
bindMaterialSlider('frost-slider', 'frost-value', ' 像素', value => {
  document.documentElement.style.setProperty('--panel-blur', value + 'px');
});

applyMaterial();
describeMaterial();
