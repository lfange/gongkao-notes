/**
 * image-zoom.js —— 纯原生图片灯箱缩放插件（零依赖）
 * 功能：点击正文图片 → 全屏查看；滚轮/按钮缩放、拖拽平移、旋转、
 *       双击复位、ESC 关闭、←/→ 切换同页图片。
 */
(function () {
  'use strict';

  var CSS = `
.img-zoom-overlay{position:fixed;inset:0;background:rgba(0,0,0,.82);z-index:9999;display:none;align-items:center;justify-content:center;overflow:hidden;touch-action:none;}
.img-zoom-overlay.is-open{display:flex;}
.img-zoom-stage{position:absolute;inset:0;}
.img-zoom-img{position:absolute;left:50%;top:50%;max-width:none;max-height:none;cursor:grab;user-select:none;-webkit-user-drag:none;transition:transform .12s ease-out;transform-origin:center center;will-change:transform;}
.img-zoom-img.is-dragging{cursor:grabbing;transition:none;}
.img-zoom-bar{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);display:flex;gap:8px;background:rgba(0,0,0,.55);padding:6px 10px;border-radius:999px;z-index:10001;backdrop-filter:blur(6px);}
.img-zoom-btn{appearance:none;border:0;background:transparent;color:#fff;font-size:20px;line-height:1;width:38px;height:38px;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;}
.img-zoom-btn:hover{background:rgba(255,255,255,.18);}
.img-zoom-btn:disabled{opacity:.35;cursor:default;}
.img-zoom-count{position:fixed;top:16px;right:20px;color:rgba(255,255,255,.75);font-size:14px;z-index:10001;}
.img-zoom-hint{position:fixed;top:16px;left:20px;color:rgba(255,255,255,.6);font-size:13px;z-index:10001;}
.img-zoom-nav{position:fixed;top:50%;transform:translateY(-50%);width:48px;height:48px;border-radius:50%;border:0;background:rgba(0,0,0,.4);color:#fff;font-size:26px;cursor:pointer;z-index:10001;display:flex;align-items:center;justify-content:center;}
.img-zoom-nav:hover{background:rgba(255,255,255,.2);}
.img-zoom-nav:disabled{opacity:0;pointer-events:none;}
.img-zoom-prev{left:18px;}
.img-zoom-next{right:18px;}
@media (max-width:600px){.img-zoom-hint{display:none;}.img-zoom-nav{width:40px;height:40px;font-size:22px;}}
.content img{cursor:zoom-in;}
.content a img{cursor:pointer;}
`;

  var MIN_SCALE = 0.2;
  var MAX_SCALE = 8;

  var overlay, stage, bigImg, bar, countEl, prevBtn, nextBtn;
  var imgs = [];
  var index = -1;
  var scale = 1;
  var rotate = 0;
  var tx = 0;
  var ty = 0;
  var dragging = false;
  var startX = 0;
  var startY = 0;
  var startTx = 0;
  var startTy = 0;

  function injectStyle() {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  function buildDom() {
    overlay = document.createElement('div');
    overlay.className = 'img-zoom-overlay';
    overlay.innerHTML =
      '<div class="img-zoom-hint">滚轮缩放 · 拖动平移 · 双击复位 · ESC 关闭</div>' +
      '<div class="img-zoom-count"></div>' +
      '<button class="img-zoom-nav img-zoom-prev" type="button" aria-label="上一张">‹</button>' +
      '<button class="img-zoom-nav img-zoom-next" type="button" aria-label="下一张">›</button>' +
      '<div class="img-zoom-stage"></div>' +
      '<div class="img-zoom-bar">' +
      '<button class="img-zoom-btn" data-act="out" type="button" aria-label="缩小" title="缩小">－</button>' +
      '<button class="img-zoom-btn" data-act="reset" type="button" aria-label="复位" title="复位（适应窗口）">⤢</button>' +
      '<button class="img-zoom-btn" data-act="in" type="button" aria-label="放大" title="放大">＋</button>' +
      '<button class="img-zoom-btn" data-act="rotate" type="button" aria-label="旋转" title="顺时针旋转">↻</button>' +
      '<button class="img-zoom-btn" data-act="close" type="button" aria-label="关闭" title="关闭（ESC）">✕</button>' +
      '</div>';
    document.body.appendChild(overlay);

    stage = overlay.querySelector('.img-zoom-stage');
    bigImg = document.createElement('img');
    bigImg.className = 'img-zoom-img';
    stage.appendChild(bigImg);
    bar = overlay.querySelector('.img-zoom-bar');
    countEl = overlay.querySelector('.img-zoom-count');
    prevBtn = overlay.querySelector('.img-zoom-prev');
    nextBtn = overlay.querySelector('.img-zoom-next');

    bar.addEventListener('click', function (e) {
      var btn = e.target.closest('.img-zoom-btn');
      if (!btn) return;
      switch (btn.dataset.act) {
        case 'in':
          zoomAt(scale * 1.25);
          break;
        case 'out':
          zoomAt(scale / 1.25);
          break;
        case 'reset':
          fit();
          break;
        case 'rotate':
          rotate = (rotate + 90) % 360;
          fit();
          break;
        case 'close':
          close();
          break;
      }
    });

    prevBtn.addEventListener('click', function () {
      show(index - 1);
    });
    nextBtn.addEventListener('click', function () {
      show(index + 1);
    });

    // 滚轮：以鼠标位置为中心缩放
    overlay.addEventListener(
      'wheel',
      function (e) {
        if (!overlay.classList.contains('is-open')) return;
        e.preventDefault();
        var factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        zoomAt(scale * factor, e.clientX, e.clientY);
      },
      { passive: false }
    );

    // 拖拽平移（指针事件，同时兼容鼠标/触摸）
    bigImg.addEventListener('pointerdown', function (e) {
      dragging = true;
      bigImg.classList.add('is-dragging');
      bigImg.setPointerCapture(e.pointerId);
      startX = e.clientX;
      startY = e.clientY;
      startTx = tx;
      startTy = ty;
    });
    bigImg.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      tx = startTx + (e.clientX - startX);
      ty = startTy + (e.clientY - startY);
      apply();
    });
    bigImg.addEventListener('pointerup', endDrag);
    bigImg.addEventListener('pointercancel', endDrag);

    bigImg.addEventListener('dblclick', fit);

    // 点击空白处关闭
    overlay.addEventListener('click', function (e) {
      if (e.target === stage || e.target === overlay) close();
    });

    document.addEventListener('keydown', function (e) {
      if (!overlay.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') show(index - 1);
      else if (e.key === 'ArrowRight') show(index + 1);
      else if (e.key === '+' || e.key === '=') zoomAt(scale * 1.25);
      else if (e.key === '-') zoomAt(scale / 1.25);
    });

    // 移动端双指捏合缩放
    var pinchStartDist = 0;
    var pinchStartScale = 1;
    overlay.addEventListener(
      'touchstart',
      function (e) {
        if (e.touches.length === 2) {
          dragging = false;
          pinchStartDist = touchDist(e);
          pinchStartScale = scale;
        }
      },
      { passive: true }
    );
    overlay.addEventListener(
      'touchmove',
      function (e) {
        if (e.touches.length === 2 && pinchStartDist) {
          e.preventDefault();
          zoomAt(pinchStartScale * (touchDist(e) / pinchStartDist));
        }
      },
      { passive: false }
    );
    overlay.addEventListener('touchend', function (e) {
      if (e.touches.length < 2) pinchStartDist = 0;
    });
  }

  function endDrag() {
    dragging = false;
    bigImg.classList.remove('is-dragging');
  }

  function touchDist(e) {
    var dx = e.touches[0].clientX - e.touches[1].clientX;
    var dy = e.touches[0].clientY - e.touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function apply() {
    bigImg.style.transform =
      'translate(-50%,-50%) translate(' +
      tx + 'px,' +
      ty + 'px) scale(' +
      scale +
      ') rotate(' +
      rotate + 'deg)';
  }

  var svgDimCache = {};

  // 取图片基准尺寸；只有 viewBox 的 SVG 用 fetch 解析 viewBox
  function resolveDims(cb) {
    if (bigImg.naturalWidth) {
      cb(bigImg.naturalWidth, bigImg.naturalHeight);
      return;
    }
    var src = bigImg.src;
    if (svgDimCache[src]) {
      cb(svgDimCache[src][0], svgDimCache[src][1]);
      return;
    }
    if (/\.svg(\?|#|$)/i.test(src.split('#')[0].split('?')[0])) {
      fetch(src)
        .then(function (r) {
          return r.text();
        })
        .then(function (t) {
          var m = /viewBox=["']?([-\d.\s]+)["']?/i.exec(t);
          var p = m ? m[1].trim().split(/\s+/).map(Number) : null;
          var d = p && p.length === 4 ? [p[2], p[3]] : [window.innerWidth * 0.8, window.innerHeight * 0.6];
          svgDimCache[src] = d;
          cb(d[0], d[1]);
        })
        .catch(function () {
          cb(window.innerWidth * 0.8, window.innerHeight * 0.6);
        });
    } else {
      cb(bigImg.width || window.innerWidth * 0.8, bigImg.height || window.innerHeight * 0.6);
    }
  }

  var baseW = 0;
  var baseH = 0;

  // 适应窗口（保持 1:1 像素优先，窗口装不下才缩小）
  function fit() {
    resolveDims(function (w, h) {
      baseW = w;
      baseH = h;
      bigImg.style.width = w + 'px';
      bigImg.style.height = h + 'px';
      var vw = window.innerWidth - 80;
      var vh = window.innerHeight - 120;
      var rotated = rotate % 180 !== 0;
      var dw = rotated ? vh : vw;
      var dh = rotated ? vw : vh;
      scale = Math.min(1, dw / w, dh / h);
      tx = 0;
      ty = 0;
      apply();
    });
  }

  function zoomAt(next, cx, cy) {
    next = clamp(next, MIN_SCALE, MAX_SCALE);
    if (cx === undefined) {
      cx = window.innerWidth / 2;
      cy = window.innerHeight / 2;
    }
    // 以 (cx,cy) 为不动点缩放：调整平移量
    var ratio = next / scale;
    tx = cx - (cx - tx) * ratio - (window.innerWidth / 2) * (1 - ratio);
    ty = cy - (cy - ty) * ratio - (window.innerHeight / 2) * (1 - ratio);
    scale = next;
    apply();
  }

  function collectImages() {
    var content = document.querySelector('.content') || document.body;
    return Array.prototype.slice
      .call(content.querySelectorAll('img'))
      .filter(function (img) {
        // 排除：链接内图片、灯箱自身（SVG 等无固有尺寸的图片也保留）
        return !img.closest('a') && !img.closest('.img-zoom-overlay');
      });
  }

  function show(i) {
    if (!imgs.length) return;
    index = (i + imgs.length) % imgs.length;
    var src = imgs[index].currentSrc || imgs[index].src;
    rotate = 0;
    bigImg.onload = function () {
      fit();
    };
    bigImg.src = src;
    bigImg.alt = imgs[index].alt || '';
    countEl.textContent = imgs.length > 1 ? index + 1 + ' / ' + imgs.length : '';
    prevBtn.disabled = imgs.length <= 1;
    nextBtn.disabled = imgs.length <= 1;
    fit();
  }

  function open(img) {
    imgs = collectImages();
    index = imgs.indexOf(img);
    if (index === -1) index = 0;
    overlay.classList.add('is-open');
    show(index);
    document.body.style.overflow = 'hidden';
  }

  function close() {
    overlay.classList.remove('is-open');
    document.body.style.overflow = '';
    endDrag();
  }

  function init() {
    injectStyle();
    buildDom();

    // 事件委托：对 docsify 动态加载的页面同样生效
    document.addEventListener('click', function (e) {
      var img = e.target.closest && e.target.closest('img');
      if (!img) return;
      if (img.closest('a') || img.closest('.img-zoom-overlay')) return;
      var content = document.querySelector('.content');
      if (!content || !content.contains(img)) return;
      e.preventDefault();
      open(img);
    });

    window.addEventListener('resize', function () {
      if (overlay.classList.contains('is-open')) fit();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
