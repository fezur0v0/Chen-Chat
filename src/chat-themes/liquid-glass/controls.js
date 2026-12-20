// Tactile liquid-glass control enhancers (isolated inside liquid-glass theme):
// - Switch ([role="switch"]): official bilalgursen/liquid-glass Switch.tsx physics —
//   supports tap, drag, flick, and damped-spring travel while the knob swells 1.55x
//   into a real WebGL2 magnifying waterdrop lens, settling back into a pure white pill.
// - Range Slider (input[type="range"]): solid white pill at rest (no track bleed-through),
//   morphing into a real WebGL2 magnifying waterdrop lens while pressed/dragged.
// - Segmented Tabs (.expression-tabs & .gallery-capsule[role="tablist"]):
//   pure resting pill that morphs into a spring-gliding WebGL2 magnifying waterdrop
//   when tapped or dragged across tabs (survives full DOM re-renders cleanly).

const TABLIST_SELECTOR = '.expression-tabs[role="tablist"], .gallery-capsule[role="tablist"]';

function tablistSelectorFor(list) {
  if (list.classList.contains('expression-tabs')) return '.expression-tabs[role="tablist"]';
  if (list.classList.contains('gallery-capsule')) return '.gallery-capsule[role="tablist"]';
  return '';
}

function rectBox(el) {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

function rangeRatio(input) {
  const min = parseFloat(input.min);
  const max = parseFloat(input.max);
  const val = parseFloat(input.value);
  const lo = Number.isFinite(min) ? min : 0;
  const hi = Number.isFinite(max) ? max : 100;
  const v = Number.isFinite(val) ? val : lo;
  if (hi <= lo) return 0;
  return Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
}

function isVisualRange(el) {
  return Boolean(el && el.matches('input[type="range"]') && !el.closest('.voice-seek'));
}

function stepSpring(s, target, omega, zeta, dt) {
  const d = s.x - target;
  if (zeta > 0.9995) {
    const b = s.v + omega * d;
    const e = Math.exp(-omega * dt);
    s.x = target + (d + b * dt) * e;
    s.v = (s.v - omega * b * dt) * e;
  } else {
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const b = (s.v + zeta * omega * d) / wd;
    const e = Math.exp(-zeta * omega * dt);
    const cos = Math.cos(wd * dt);
    const sin = Math.sin(wd * dt);
    const x = (d * cos + b * sin) * e;
    s.x = target + x;
    s.v = e * wd * (b * cos - d * sin) - zeta * omega * x;
  }
  const settled = Math.abs(s.x - target) < 0.002 && Math.abs(s.v) < 0.01;
  if (settled) { s.x = target; s.v = 0; }
  return !settled;
}

function switchGeometry(sw) {
  const r = sw.getBoundingClientRect();
  const isLib = sw.classList.contains('library-switch');
  if (isLib) {
    // .library-switch is a 44x44 hit box with a 38x22 centered track & 20x16 knob.
    const trackW = 38, trackH = 22, knobW = 20, knobH = 16, pad = 3;
    return {
      cx0: r.left + r.width / 2 - trackW / 2 + pad + knobW / 2,
      cy: r.top + r.height / 2,
      travel: trackW - knobW - pad * 2,
      lensW: Math.round(knobW * 1.55),
      lensH: Math.round(knobH * 1.55),
    };
  }
  // .toggle is 48x28 track with 26x22 oblong pill knob.
  const knobW = 26, knobH = 22, pad = 3;
  return {
    cx0: r.left + pad + knobW / 2,
    cy: r.top + r.height / 2,
    travel: Math.max(12, r.width - knobW - pad * 2),
    lensW: Math.round(knobW * 1.52),
    lensH: Math.round(knobH * 1.52),
  };
}

export function createLiquidControls({ onLensChange }) {
  let root = null;
  let activeRange = null;
  let activeSw = null; // { el, id, startX, startPos, moved, dragPos, trail, posSpring, pressSpring, target, settling }
  let activeTab = null; // { listSelector, id, startX, fromBox, targetBox, moved, dragX, xSpring, wSpring, pressSpring, settling, switched }
  let swallowClickUntil = 0;
  let lensEl = null;
  let hideTimer = 0;
  let swRaf = 0;
  let swLastTime = 0;
  let tabRaf = 0;
  let tabLastTime = 0;

  function syncFill(input) {
    const pct = (rangeRatio(input) * 100).toFixed(2) + '%';
    input.style.setProperty('--range-fill', pct);
  }

  function ensureLens(w, h) {
    clearTimeout(hideTimer);
    if (!lensEl) {
      lensEl = document.createElement('div');
      lensEl.className = 'lg-thumb-lens';
      lensEl.setAttribute('aria-hidden', 'true');
      document.body.append(lensEl);
    } else if (lensEl.parentElement !== document.body) {
      lensEl.classList.remove('is-tab-lens');
      document.body.append(lensEl);
    }
    lensEl.classList.remove('is-leaving');
    lensEl.style.width = `${w}px`;
    lensEl.style.height = `${h}px`;
    return lensEl;
  }

  function removeLensSoon(delay = 160) {
    if (!lensEl) return;
    lensEl.classList.add('is-leaving');
    const target = lensEl;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (lensEl === target) {
        lensEl.remove();
        lensEl = null;
        onLensChange();
      }
    }, delay);
  }

  function positionRangeLens(input) {
    if (!lensEl || !input?.isConnected) return;
    const r = input.getBoundingClientRect();
    const ratio = rangeRatio(input);
    const thumbHalf = 15;
    const usable = Math.max(0, r.width - thumbHalf * 2);
    const cx = r.left + thumbHalf + ratio * usable;
    const cy = r.top + r.height / 2;
    lensEl.style.left = `${(cx - 24).toFixed(1)}px`;
    lensEl.style.top = `${(cy - 16).toFixed(1)}px`;
    onLensChange();
  }

  function paintSwitchLens(sw) {
    if (!lensEl || !sw.el.isConnected) return;
    const g = switchGeometry(sw.el);
    const cx = g.cx0 + sw.posSpring.x * g.travel;
    const cy = g.cy;
    const scale = 0.72 + Math.max(0, Math.min(1.15, sw.pressSpring.x)) * 0.28;
    lensEl.style.left = `${(cx - g.lensW / 2).toFixed(1)}px`;
    lensEl.style.top = `${(cy - g.lensH / 2).toFixed(1)}px`;
    lensEl.style.transform = `scale(${scale.toFixed(3)})`;
    onLensChange();
  }

  function tickSwitch(now) {
    swRaf = 0;
    const sw = activeSw;
    if (!sw) return;
    if (!sw.el.isConnected) {
      activeSw = null;
      removeLensSoon(0);
      return;
    }
    const dt = Math.min(0.04, Math.max(0.004, (now - swLastTime) / 1000));
    swLastTime = now;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const goal = sw.dragPos !== null ? sw.dragPos : sw.target;
    if (reduced) {
      sw.posSpring.x = goal; sw.posSpring.v = 0;
      sw.pressSpring.x = sw.settling ? 0 : 1; sw.pressSpring.v = 0;
      paintSwitchLens(sw);
      if (sw.settling) {
        sw.el.removeAttribute('data-lg-dragging');
        activeSw = null;
        removeLensSoon(0);
      }
      return;
    }

    // Official bilalgursen/liquid-glass Switch spring physics (omega=15, zeta=0.70; PRESS omega=16, zeta=0.6).
    const movingPos = sw.dragPos !== null
      ? stepSpring(sw.posSpring, goal, 40, 1, dt)
      : stepSpring(sw.posSpring, goal, 15, 0.70, dt);
    const travelling = sw.dragPos === null && Math.abs(sw.posSpring.x - goal) > 0.08;
    const pressGoal = !sw.settling || travelling ? 1 : 0;
    const movingPress = stepSpring(sw.pressSpring, pressGoal, 16, 0.6, dt);

    paintSwitchLens(sw);

    if (movingPos || movingPress || !sw.settling) {
      swRaf = requestAnimationFrame(tickSwitch);
    } else {
      sw.el.removeAttribute('data-lg-dragging');
      activeSw = null;
      removeLensSoon(60);
    }
  }

  function wakeSwitch() {
    if (!swRaf && activeSw) {
      swLastTime = performance.now();
      swRaf = requestAnimationFrame(tickSwitch);
    }
  }

  function clearTabMoving(listSelector) {
    if (!root || !listSelector) return;
    root.querySelector(listSelector)?.removeAttribute('data-lg-tab-moving');
  }

  function paintTabLens(tab, liveList) {
    if (!lensEl || !liveList) return;
    if (lensEl.parentElement !== liveList) {
      lensEl.classList.add('is-tab-lens');
      liveList.prepend(lensEl);
    }
    const lr = liveList.getBoundingClientRect();
    const w = Math.max(24, tab.wSpring.x);
    const h = Math.max(24, tab.targetBox.height);
    const swell = 1 + Math.max(0, Math.min(1.15, tab.pressSpring.x)) * 0.10;
    lensEl.style.width = `${w.toFixed(1)}px`;
    lensEl.style.height = `${h.toFixed(1)}px`;
    lensEl.style.left = `${(tab.xSpring.x - w / 2 - lr.left).toFixed(1)}px`;
    lensEl.style.top = `${(tab.targetBox.top - lr.top).toFixed(1)}px`;
    lensEl.style.transform = `scale(${swell.toFixed(3)})`;
    onLensChange();
  }

  function tickTab(now) {
    tabRaf = 0;
    const tab = activeTab;
    if (!tab) return;
    const liveList = root?.querySelector(tab.listSelector);
    if (!liveList) {
      activeTab = null;
      removeLensSoon(0);
      return;
    }
    liveList.setAttribute('data-lg-tab-moving', '');
    if (tab.settling && tab.switched) {
      const sel = liveList.querySelector('[role="tab"][aria-selected="true"]');
      if (sel) tab.targetBox = rectBox(sel);
    }
    const dt = Math.min(0.04, Math.max(0.004, (now - tabLastTime) / 1000));
    tabLastTime = now;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const goalX = tab.dragX !== null ? tab.dragX : tab.targetBox.left + tab.targetBox.width / 2;
    const goalW = tab.targetBox.width;

    if (reduced) {
      tab.xSpring.x = goalX; tab.xSpring.v = 0;
      tab.wSpring.x = goalW; tab.wSpring.v = 0;
      tab.pressSpring.x = 0; tab.pressSpring.v = 0;
      clearTabMoving(tab.listSelector);
      activeTab = null;
      removeLensSoon(0);
      return;
    }

    const movingX = tab.dragX !== null
      ? stepSpring(tab.xSpring, goalX, 38, 1, dt)
      : stepSpring(tab.xSpring, goalX, 18, 0.72, dt);
    const movingW = stepSpring(tab.wSpring, goalW, 20, 0.78, dt);
    const travelling = tab.dragX === null && Math.abs(tab.xSpring.x - goalX) > 3;
    const pressGoal = !tab.settling || travelling ? 1 : 0;
    const movingPress = stepSpring(tab.pressSpring, pressGoal, 16, 0.65, dt);

    paintTabLens(tab, liveList);

    if (movingX || movingW || movingPress || !tab.settling) {
      tabRaf = requestAnimationFrame(tickTab);
    } else {
      clearTabMoving(tab.listSelector);
      activeTab = null;
      removeLensSoon(70);
    }
  }

  function wakeTab() {
    if (!tabRaf && activeTab) {
      tabLastTime = performance.now();
      tabRaf = requestAnimationFrame(tickTab);
    }
  }

  const onPointerDown = e => {
    if (e.button !== 0) return;
    const swEl = e.target?.closest?.('[role="switch"]');
    if (swEl && !swEl.disabled) {
      if (activeSw) {
        activeSw.el.removeAttribute('data-lg-dragging');
        if (swRaf) { cancelAnimationFrame(swRaf); swRaf = 0; }
      }
      const checked = swEl.getAttribute('aria-checked') === 'true';
      const g = switchGeometry(swEl);
      ensureLens(g.lensW, g.lensH);
      swEl.setAttribute('data-lg-dragging', '');
      activeSw = {
        el: swEl,
        id: e.pointerId,
        startX: e.clientX,
        startPos: checked ? 1 : 0,
        moved: false,
        dragPos: null,
        trail: [{ x: e.clientX, t: e.timeStamp }],
        posSpring: { x: checked ? 1 : 0, v: 0 },
        pressSpring: { x: 0.25, v: 0 },
        target: checked ? 1 : 0,
        settling: false,
      };
      paintSwitchLens(activeSw);
      wakeSwitch();
      return;
    }
    const tabBtn = e.target?.closest?.('[role="tab"]');
    const tabList = tabBtn?.closest?.(TABLIST_SELECTOR);
    if (tabBtn && tabList && !tabBtn.disabled) {
      const listSelector = tablistSelectorFor(tabList);
      const selectedBtn = tabList.querySelector('[role="tab"][aria-selected="true"]') || tabBtn;
      if (listSelector) {
        if (activeTab) {
          clearTabMoving(activeTab.listSelector);
          if (tabRaf) { cancelAnimationFrame(tabRaf); tabRaf = 0; }
        }
        const fromBox = rectBox(selectedBtn);
        const pressedBox = rectBox(tabBtn);
        const listBox = rectBox(tabList);
        activeTab = {
          listSelector,
          id: e.pointerId,
          startX: e.clientX,
          listLeft: listBox.left + 4,
          listRight: listBox.left + listBox.width - 4,
          fromSelected: selectedBtn,
          pressedBtn: tabBtn,
          fromBox,
          targetBox: pressedBox,
          moved: false,
          dragX: null,
          xSpring: { x: fromBox.left + fromBox.width / 2, v: 0 },
          wSpring: { x: fromBox.width, v: 0 },
          pressSpring: { x: 0.15, v: 0 },
          settling: false,
          switched: false,
        };
      }
      return;
    }
    const range = e.target?.closest?.('input[type="range"]');
    if (isVisualRange(range) && !range.disabled) {
      activeRange = range;
      syncFill(range);
      ensureLens(48, 32);
      lensEl.style.transform = '';
      range.setAttribute('data-lg-dragging', '');
      positionRangeLens(range);
    }
  };

  const onPointerMove = e => {
    const sw = activeSw;
    if (sw && !sw.settling && e.pointerId === sw.id) {
      sw.trail.push({ x: e.clientX, t: e.timeStamp });
      while (sw.trail.length > 2 && e.timeStamp - sw.trail[0].t > 80) sw.trail.shift();
      const dx = e.clientX - sw.startX;
      if (!sw.moved && Math.abs(dx) < 3) return;
      sw.moved = true;
      const g = switchGeometry(sw.el);
      sw.dragPos = Math.max(0, Math.min(1, sw.startPos + dx / g.travel));
      wakeSwitch();
      return;
    }
    const tab = activeTab;
    if (tab && !tab.settling && e.pointerId === tab.id) {
      const dx = e.clientX - tab.startX;
      if (!tab.moved && Math.abs(dx) < 4) return;
      if (!tab.moved) {
        tab.moved = true;
        ensureLens(tab.fromBox.width, tab.fromBox.height);
        root?.querySelector(tab.listSelector)?.setAttribute('data-lg-tab-moving', '');
      }
      const halfW = tab.wSpring.x / 2;
      const minX = tab.listLeft + halfW;
      const maxX = Math.max(minX, tab.listRight - halfW);
      tab.dragX = Math.max(minX, Math.min(maxX, tab.fromBox.left + tab.fromBox.width / 2 + dx));
      wakeTab();
    }
  };

  const onInput = e => {
    const range = e.target;
    if (!isVisualRange(range)) return;
    syncFill(range);
    if (activeRange === range) positionRangeLens(range);
  };

  const onPointerUp = e => {
    if (activeSw && !activeSw.settling && (e.pointerId === activeSw.id || e.type === 'pointercancel')) {
      const sw = activeSw;
      sw.settling = true;
      if (e.type === 'pointercancel') {
        sw.dragPos = null;
        wakeSwitch();
        return;
      }
      const first = sw.trail[0];
      const span = e.timeStamp - first.t;
      const speed = span > 0 && span <= 160 ? (e.clientX - first.x) / span : 0;
      const wasOn = sw.startPos > 0.5;
      const nextOn = !sw.moved ? !wasOn : Math.abs(speed) >= 0.11 ? speed > 0 : (sw.dragPos ?? sw.startPos) > 0.5;
      sw.dragPos = null;
      sw.target = nextOn ? 1 : 0;
      if (sw.moved) {
        // Prevent the browser's synthetic click after a drag from double-toggling.
        swallowClickUntil = performance.now() + 260;
        if (nextOn !== wasOn) {
          // Trigger the app's existing switch click handler cleanly once.
          sw.el.dataset.lgSynthetic = '1';
          sw.el.click();
          delete sw.el.dataset.lgSynthetic;
        }
      }
      wakeSwitch();
      return;
    }
    if (activeTab && !activeTab.settling && (e.pointerId === activeTab.id || e.type === 'pointercancel')) {
      const tab = activeTab;
      if (e.type === 'pointercancel') {
        if (tab.moved) {
          tab.settling = true;
          tab.dragX = null;
          tab.targetBox = tab.fromBox;
          wakeTab();
        } else {
          activeTab = null;
        }
        return;
      }
      if (tab.moved) {
        const liveList = root?.querySelector(tab.listSelector);
        const tabs = liveList ? [...liveList.querySelectorAll('[role="tab"]')] : [];
        let nearest = null;
        let bestDist = Infinity;
        const cx = tab.dragX ?? tab.xSpring.x;
        for (const t of tabs) {
          const r = t.getBoundingClientRect();
          const d = Math.abs(r.left + r.width / 2 - cx);
          if (d < bestDist) { bestDist = d; nearest = t; }
        }
        tab.settling = true;
        tab.dragX = null;
        if (nearest) {
          tab.targetBox = rectBox(nearest);
          if (nearest.getAttribute('aria-selected') !== 'true') {
            swallowClickUntil = performance.now() + 260;
            nearest.dataset.lgSynthetic = '1';
            nearest.click();
            delete nearest.dataset.lgSynthetic;
            tab.switched = true;
          }
        } else {
          tab.targetBox = tab.fromBox;
        }
        wakeTab();
        return;
      }
      // Simple tap on a different tab: launch spring-gliding waterdrop across the DOM swap.
      if (tab.pressedBtn !== tab.fromSelected && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        tab.settling = true;
        tab.switched = true;
        const liveList = root?.querySelector(tab.listSelector);
        ensureLens(tab.fromBox.width, tab.fromBox.height);
        liveList?.setAttribute('data-lg-tab-moving', '');
        paintTabLens(tab, liveList);
        wakeTab();
      } else {
        activeTab = null;
      }
      return;
    }
    if (activeRange) {
      activeRange.removeAttribute('data-lg-dragging');
      activeRange = null;
      removeLensSoon(150);
    }
  };

  const onClickCapture = e => {
    if (performance.now() < swallowClickUntil) {
      const ctrl = e.target?.closest?.('[role="switch"], [role="tab"]');
      if (ctrl && !ctrl.dataset.lgSynthetic) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
  };

  return {
    attach(appRoot) {
      if (root !== appRoot) {
        this.detach();
        root = appRoot;
        root?.addEventListener('pointerdown', onPointerDown, { passive: true });
        root?.addEventListener('input', onInput, { passive: true });
        root?.addEventListener('click', onClickCapture, true);
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerup', onPointerUp, { passive: true });
        window.addEventListener('pointercancel', onPointerUp, { passive: true });
      }
      if (root) {
        for (const range of root.querySelectorAll('input[type="range"]')) {
          if (isVisualRange(range)) syncFill(range);
        }
      }
    },
    detach() {
      if (swRaf) { cancelAnimationFrame(swRaf); swRaf = 0; }
      if (tabRaf) { cancelAnimationFrame(tabRaf); tabRaf = 0; }
      root?.removeEventListener('pointerdown', onPointerDown);
      root?.removeEventListener('input', onInput);
      root?.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      if (activeSw) {
        activeSw.el.removeAttribute('data-lg-dragging');
        activeSw = null;
      }
      if (activeTab) {
        clearTabMoving(activeTab.listSelector);
        activeTab = null;
      }
      if (activeRange) {
        activeRange.removeAttribute('data-lg-dragging');
        activeRange = null;
      }
      clearTimeout(hideTimer);
      lensEl?.remove();
      lensEl = null;
      root = null;
    },
  };
}
