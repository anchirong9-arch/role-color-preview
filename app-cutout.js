/* ==========================================================================
   디스코드 꾸미기 도구 — 탭 2: 이모지 누끼 (100% 브라우저 canvas 처리)
   ========================================================================== */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function toast(m) { if (window.decoToast) window.decoToast(m); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function hexToRgb(hex) {
    var h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function rgbToHex(r, g, b) {
    function h2(n) { var s = Math.max(0, Math.min(255, Math.round(n))).toString(16).toUpperCase(); return s.length === 1 ? '0' + s : s; }
    return '#' + h2(r) + h2(g) + h2(b);
  }
  function rgbaHex(hex, a) {
    var c = hexToRgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }

  var PREF_KEY = 'dc-deco:cutout:prefs:v1';
  var LIMITS = { emoji: 256 * 1024, sticker: 512 * 1024, custom: 512 * 1024 };
  var MAX_DIST = Math.sqrt(441.67 * 441.67 + 127.5 * 127.5);

  // ---------- DOM ----------
  var dropZone = $('dropZone');
  var fileInput = $('fileInput');
  var fileInfo = $('fileInfo');
  var editorEmpty = $('editorEmpty');
  var editorBox = $('editorBox');
  var editorWrap = $('editorWrap');
  var editCanvas = $('editCanvas');
  var cropOverlay = $('cropOverlay');
  var cropBox = $('cropBox');
  var cropHandle = $('cropHandle');
  var cropSizeLabel = $('cropSizeLabel');
  var toolRow = $('toolRow');
  var undoBtn = $('undoBtn');
  var resetBtn = $('resetBtn');
  var optsWand = $('optsWand');
  var optsBrush = $('optsBrush');
  var optsCrop = $('optsCrop');
  var brushHint = $('brushHint');
  var tolRange = $('tolRange');
  var tolVal = $('tolVal');
  var wandModeSeg = $('wandModeSeg');
  var autoEdgeBtn = $('autoEdgeBtn');
  var brushRange = $('brushRange');
  var brushVal = $('brushVal');
  var centerCropBtn = $('centerCropBtn');
  var edgeCard = $('edgeCard');
  var featherRange = $('featherRange');
  var featherVal = $('featherVal');
  var deconChk = $('deconChk');
  var bgColorChip = $('bgColorChip');
  var sizeCard = $('sizeCard');
  var presetSeg = $('presetSeg');
  var presetHint = $('presetHint');
  var customSizeRow = $('customSizeRow');
  var customSizeInput = $('customSizeInput');
  var padRange = $('padRange');
  var padVal = $('padVal');
  var resultCard = $('resultCard');
  var resChecker = $('resChecker');
  var resDark = $('resDark');
  var resLight = $('resLight');
  var sizeBadge = $('sizeBadge');
  var fitNote = $('fitNote');
  var downloadBtn = $('downloadBtn');

  // ---------- 상태 ----------
  var C = {
    hasImage: false,
    W: 0, H: 0,
    origCanvas: null,
    workCtx: null,
    procCanvas: null, procCtx: null,
    undoStack: [],
    bgColor: null,
    tool: 'wand',
    tolerance: 18,
    wandMode: 'contig',
    brushSize: 80,
    feather: 1,
    decon: true,
    pad: 0,
    preset: 'emoji',
    customSize: 256,
    crop: { x: 0, y: 0, size: 0 },
    out: null,
    outSeq: 0,
    fileName: ''
  };
  window.__cutState = function () { return C; };

  // ---------- 설정 저장 ----------
  function loadPrefs() {
    try {
      var o = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
      if (!o || typeof o !== 'object') return;
      if (typeof o.tolerance === 'number') C.tolerance = clamp(Math.round(o.tolerance), 0, 100);
      if (o.wandMode === 'global' || o.wandMode === 'contig') C.wandMode = o.wandMode;
      if (typeof o.brushSize === 'number') C.brushSize = clamp(Math.round(o.brushSize), 10, 200);
      if (typeof o.feather === 'number') C.feather = clamp(o.feather, 0, 4);
      if (typeof o.decon === 'boolean') C.decon = o.decon;
      if (typeof o.pad === 'number') C.pad = clamp(Math.round(o.pad), 0, 40);
      if (o.preset === 'emoji' || o.preset === 'sticker' || o.preset === 'custom') C.preset = o.preset;
      if (typeof o.customSize === 'number') C.customSize = clamp(Math.round(o.customSize), 16, 512);
    } catch (e) { /* 무시 */ }
  }
  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({
        tolerance: C.tolerance, wandMode: C.wandMode, brushSize: C.brushSize,
        feather: C.feather, decon: C.decon, pad: C.pad, preset: C.preset, customSize: C.customSize
      }));
    } catch (e) { /* 무시 */ }
  }

  // ---------- 이미지 불러오기 ----------
  function loadFile(file) {
    if (!file) return;
    if (file.type && file.type.indexOf('image/') !== 0) { toast('이미지 파일만 불러올 수 있어'); return; }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(url);
      setupImage(img, file);
      toast('이미지를 불러왔어 — 배경을 콕 찍어 지워 봐');
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('이미지를 읽지 못했어'); };
    img.src = url;
  }

  function computeCornerAvg(octx, W, H) {
    var pts = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]];
    var r = 0, g = 0, b = 0, n = 0;
    for (var i = 0; i < pts.length; i++) {
      var d = octx.getImageData(pts[i][0], pts[i][1], 1, 1).data;
      if (d[3] > 0) { r += d[0]; g += d[1]; b += d[2]; n++; }
    }
    return n ? rgbToHex(r / n, g / n, b / n) : null;
  }

  function centerSquare(W, H) {
    var s = Math.min(W, H);
    return { x: Math.round((W - s) / 2), y: Math.round((H - s) / 2), size: s };
  }

  function setupImage(img, file) {
    var nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
    if (!nw || !nh) { toast('이미지 크기를 읽지 못했어'); return; }
    var scale = Math.min(1, 1024 / Math.max(nw, nh));
    var W = Math.max(1, Math.round(nw * scale)), H = Math.max(1, Math.round(nh * scale));
    C.W = W; C.H = H;

    var oc = document.createElement('canvas'); oc.width = W; oc.height = H;
    var octx = oc.getContext('2d', { willReadFrequently: true });
    octx.imageSmoothingEnabled = true; octx.imageSmoothingQuality = 'high';
    octx.drawImage(img, 0, 0, W, H);
    C.origCanvas = oc;

    editCanvas.width = W; editCanvas.height = H;
    var ectx = editCanvas.getContext('2d', { willReadFrequently: true });
    ectx.clearRect(0, 0, W, H);
    ectx.drawImage(oc, 0, 0);
    C.workCtx = ectx;

    C.undoStack = [];
    C.hasImage = true;
    C.fileName = (file && file.name) ? file.name : '';
    C.crop = centerSquare(W, H);
    C.bgColor = computeCornerAvg(octx, W, H);
    C.out = null;
    C.outSeq++;

    fileInfo.textContent = (C.fileName ? C.fileName + ' · ' : '') + nw + '×' + nh +
      (scale < 1 ? ' → ' + W + '×' + H + ' (1024px로 축소)' : ' (' + W + '×' + H + ')');
    editorEmpty.hidden = true;
    editorBox.hidden = false;
    edgeCard.hidden = false;
    sizeCard.hidden = false;
    resultCard.hidden = false;

    setTool('wand');
    updateCropOverlay();
    updateBgHint();
    updateUndoSync();
    clearResult();
    scheduleOutput(30);
  }

  // ---------- 도구 ----------
  function setTool(t) {
    C.tool = t;
    Array.prototype.forEach.call(toolRow.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-tool') === t);
    });
    optsWand.hidden = t !== 'wand';
    optsBrush.hidden = !(t === 'eraser' || t === 'restore');
    optsCrop.hidden = t !== 'crop';
    cropOverlay.hidden = t !== 'crop';
    editCanvas.style.touchAction = t === 'crop' ? 'auto' : 'none';
    editCanvas.style.cursor = t === 'wand' ? 'crosshair' : (t === 'crop' ? 'default' : 'none');
    if (t === 'restore') brushHint.textContent = '손가락으로 문질러 지운 부분을 원본 색으로 되살려.';
    else if (t === 'eraser') brushHint.textContent = '캔버스를 손가락으로 문질러 지워.';
    if (t === 'crop') updateCropOverlay();
  }

  // ---------- 되돌리기 ----------
  function pushUndo() {
    if (!C.hasImage) return;
    try {
      var snap = C.workCtx.getImageData(0, 0, C.W, C.H);
      C.undoStack.push(snap);
      var maxSteps = (C.W * C.H > 512 * 512) ? 5 : 10;
      while (C.undoStack.length > maxSteps) C.undoStack.shift();
      updateUndoSync();
    } catch (e) { /* 무시 */ }
  }
  function updateUndoSync() {
    undoBtn.disabled = C.undoStack.length === 0;
    undoBtn.textContent = '↩ 되돌리기' + (C.undoStack.length ? ' (' + C.undoStack.length + ')' : '');
  }
  function undo() {
    if (!C.hasImage || !C.undoStack.length) return;
    var snap = C.undoStack.pop();
    C.workCtx.putImageData(snap, 0, 0);
    updateUndoSync();
    scheduleOutput(0);
    toast('되돌렸어');
  }
  function resetToOriginal() {
    if (!C.hasImage) return;
    pushUndo();
    var ctx = C.workCtx;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, C.W, C.H);
    ctx.drawImage(C.origCanvas, 0, 0, C.W, C.H);
    ctx.restore();
    scheduleOutput(0);
    toast('원본으로 되돌렸어');
  }

  // ---------- 마술봉 ----------
  function canvasPos(e) {
    var rect = editCanvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (C.W / rect.width),
      y: (e.clientY - rect.top) * (C.H / rect.height)
    };
  }

  function similarFn(d, sr, sg, sb, sa, tol) {
    return function (i) {
      var a = d[i + 3];
      if (a === 0) return true;
      var dr = d[i] - sr, dg = d[i + 1] - sg, db = d[i + 2] - sb, da = (a - sa) * 0.5;
      return Math.sqrt(dr * dr + dg * dg + db * db + da * da) / MAX_DIST * 100 <= tol + 0.0001;
    };
  }

  function removeWithWand(sx, sy) {
    var W = C.W, H = C.H;
    var img = C.workCtx.getImageData(0, 0, W, H);
    var d = img.data;
    var x0 = Math.floor(sx), y0 = Math.floor(sy);
    if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= H) return false;
    var i0 = (y0 * W + x0) * 4;
    if (d[i0 + 3] === 0) { toast('이미 투명한 곳이야 — 다른 배경을 찍어 봐'); return false; }
    var sr = d[i0], sg = d[i0 + 1], sb = d[i0 + 2], sa = d[i0 + 3];
    C.bgColor = rgbToHex(sr, sg, sb);
    var sim = similarFn(d, sr, sg, sb, sa, C.tolerance);

    if (C.wandMode === 'global') {
      for (var i = 0; i < d.length; i += 4) {
        if (d[i + 3] !== 0 && sim(i)) { d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0; }
      }
    } else {
      var visited = new Uint8Array(W * H);
      var stack = [y0 * W + x0];
      visited[y0 * W + x0] = 1;
      while (stack.length) {
        var p = stack.pop();
        var py = Math.floor(p / W);
        var px = p - py * W;
        var row = py * W;
        var lx = px, rx = px;
        while (lx > 0 && !visited[row + lx - 1] && sim((row + lx - 1) * 4)) lx--;
        while (rx < W - 1 && !visited[row + rx + 1] && sim((row + rx + 1) * 4)) rx++;
        for (var xx = lx; xx <= rx; xx++) {
          var pi = row + xx;
          visited[pi] = 1;
          var ii = pi * 4;
          d[ii] = 0; d[ii + 1] = 0; d[ii + 2] = 0; d[ii + 3] = 0;
          if (py > 0) { var up = pi - W; if (!visited[up] && sim(up * 4)) { visited[up] = 1; stack.push(up); } }
          if (py < H - 1) { var dn = pi + W; if (!visited[dn] && sim(dn * 4)) { visited[dn] = 1; stack.push(dn); } }
        }
      }
    }
    C.workCtx.putImageData(img, 0, 0);
    updateBgHint();
    return true;
  }

  function autoRemoveEdges() {
    if (!C.hasImage) return;
    pushUndo();
    var W = C.W, H = C.H;
    var img = C.workCtx.getImageData(0, 0, W, H);
    var d = img.data;
    var corners = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]];
    var seeds = [];
    for (var ci = 0; ci < corners.length; ci++) {
      var cx = corners[ci][0], cy = corners[ci][1];
      var i = (cy * W + cx) * 4;
      if (d[i + 3] === 0) continue;
      var dup = false;
      for (var k = 0; k < seeds.length; k++) {
        var s = seeds[k];
        if (Math.abs(d[i] - s.r) + Math.abs(d[i + 1] - s.g) + Math.abs(d[i + 2] - s.b) < 12) { dup = true; break; }
      }
      if (!dup) seeds.push({ x: cx, y: cy, r: d[i], g: d[i + 1], b: d[i + 2], a: d[i + 3] });
    }
    if (!seeds.length) {
      C.undoStack.pop(); updateUndoSync();
      toast('지울 배경이 없어 — 모서리가 이미 투명해');
      return;
    }
    var bgR = 0, bgG = 0, bgB = 0;
    for (var s2 = 0; s2 < seeds.length; s2++) { bgR += seeds[s2].r; bgG += seeds[s2].g; bgB += seeds[s2].b; }
    C.bgColor = rgbToHex(bgR / seeds.length, bgG / seeds.length, bgB / seeds.length);

    var visited = new Uint8Array(W * H);
    var any = false;
    var tol = C.tolerance;
    for (var si = 0; si < seeds.length; si++) {
      var sd = seeds[si];
      var sim = similarFn(d, sd.r, sd.g, sd.b, sd.a, tol);
      var start = sd.y * W + sd.x;
      if (visited[start]) continue;
      var stack = [start];
      visited[start] = 1;
      while (stack.length) {
        var p = stack.pop();
        var py = Math.floor(p / W);
        var px = p - py * W;
        var row = py * W;
        var lx = px, rx = px;
        while (lx > 0 && !visited[row + lx - 1] && sim((row + lx - 1) * 4)) lx--;
        while (rx < W - 1 && !visited[row + rx + 1] && sim((row + rx + 1) * 4)) rx++;
        for (var xx = lx; xx <= rx; xx++) {
          var pi = row + xx;
          visited[pi] = 1;
          var ii = pi * 4;
          d[ii] = 0; d[ii + 1] = 0; d[ii + 2] = 0; d[ii + 3] = 0; any = true;
          if (py > 0) { var up = pi - W; if (!visited[up] && sim(up * 4)) { visited[up] = 1; stack.push(up); } }
          if (py < H - 1) { var dn = pi + W; if (!visited[dn] && sim(dn * 4)) { visited[dn] = 1; stack.push(dn); } }
        }
      }
    }
    C.workCtx.putImageData(img, 0, 0);
    updateBgHint();
    scheduleOutput(0);
    toast(any ? '가장자리 배경을 지웠어 — 남은 부분은 마술봉·지우개로 다듬어' : '지운 부분이 없어 — 허용 오차를 올려 봐');
  }

  // ---------- 브러시 ----------
  var drawing = false, lastPt = null;

  function dab(x, y) {
    var r = C.brushSize / 2;
    var ctx = C.workCtx;
    ctx.save();
    if (C.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    } else if (C.tool === 'restore') {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(C.origCanvas, 0, 0, C.W, C.H, 0, 0, C.W, C.H);
    }
    ctx.restore();
  }
  function strokeTo(p) {
    var steps = Math.max(1, Math.ceil(Math.hypot(p.x - lastPt.x, p.y - lastPt.y) / Math.max(1, C.brushSize * 0.25)));
    for (var i = 1; i <= steps; i++) {
      var t = i / steps;
      dab(lastPt.x + (p.x - lastPt.x) * t, lastPt.y + (p.y - lastPt.y) * t);
    }
    lastPt = p;
  }

  editCanvas.addEventListener('pointerdown', function (e) {
    if (!C.hasImage || C.tool === 'crop') return;
    e.preventDefault();
    var p = canvasPos(e);
    if (C.tool === 'wand') {
      pushUndo();
      var did = removeWithWand(p.x, p.y);
      if (!did) { C.undoStack.pop(); updateUndoSync(); return; }
      scheduleOutput(0);
      return;
    }
    pushUndo();
    drawing = true;
    lastPt = p;
    try { editCanvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    dab(p.x, p.y);
  });
  editCanvas.addEventListener('pointermove', function (e) {
    if (!drawing) return;
    e.preventDefault();
    strokeTo(canvasPos(e));
  });
  function endStroke(e) {
    if (!drawing) return;
    drawing = false;
    try { editCanvas.releasePointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    scheduleOutput(60);
  }
  editCanvas.addEventListener('pointerup', endStroke);
  editCanvas.addEventListener('pointercancel', endStroke);

  // ---------- 정사각 크롭 오버레이 ----------
  function updateCropOverlay() {
    if (!C.hasImage) return;
    var cr = C.crop;
    cropBox.style.left = (cr.x / C.W * 100) + '%';
    cropBox.style.top = (cr.y / C.H * 100) + '%';
    cropBox.style.width = (cr.size / C.W * 100) + '%';
    cropBox.style.height = (cr.size / C.H * 100) + '%';
    cropSizeLabel.textContent = Math.round(cr.size) + 'px';
  }

  var cropDrag = null;
  cropOverlay.addEventListener('pointerdown', function (e) {
    if (!C.hasImage || C.tool !== 'crop') return;
    e.preventDefault();
    var rect = editCanvas.getBoundingClientRect();
    var px = (e.clientX - rect.left) * (C.W / rect.width);
    var py = (e.clientY - rect.top) * (C.H / rect.height);
    var scale = C.W / rect.width;
    var cr = C.crop;
    var rightGap = (cr.x + cr.size) - px;
    var bottomGap = (cr.y + cr.size) - py;
    var thresh = 30 * scale;
    var nearCorner = rightGap >= -6 * scale && rightGap <= thresh && bottomGap >= -6 * scale && bottomGap <= thresh;
    var isHandle = !!e.target.closest('#cropHandle') || nearCorner;
    if (isHandle) {
      cropDrag = { mode: 'resize', startX: px, startY: py, size0: cr.size };
    } else if (px >= cr.x && px <= cr.x + cr.size && py >= cr.y && py <= cr.y + cr.size) {
      cropDrag = { mode: 'move', dx: px - cr.x, dy: py - cr.y };
    } else {
      cr.x = clamp(px - cr.size / 2, 0, C.W - cr.size);
      cr.y = clamp(py - cr.size / 2, 0, C.H - cr.size);
      cropDrag = { mode: 'move', dx: px - cr.x, dy: py - cr.y };
      updateCropOverlay();
      scheduleOutput(120);
    }
    try { cropOverlay.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
  });
  cropOverlay.addEventListener('pointermove', function (e) {
    if (!cropDrag) return;
    e.preventDefault();
    var rect = editCanvas.getBoundingClientRect();
    var px = (e.clientX - rect.left) * (C.W / rect.width);
    var py = (e.clientY - rect.top) * (C.H / rect.height);
    var cr = C.crop;
    if (cropDrag.mode === 'move') {
      cr.x = clamp(px - cropDrag.dx, 0, C.W - cr.size);
      cr.y = clamp(py - cropDrag.dy, 0, C.H - cr.size);
    } else {
      var d = Math.max(px - cropDrag.startX, py - cropDrag.startY);
      var maxS = Math.min(C.W - cr.x, C.H - cr.y);
      cr.size = clamp(Math.round(cropDrag.size0 + d), 24, maxS);
    }
    updateCropOverlay();
    scheduleOutput(150);
  });
  function endCropDrag(e) {
    if (!cropDrag) return;
    cropDrag = null;
    try { cropOverlay.releasePointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    scheduleOutput(0);
  }
  cropOverlay.addEventListener('pointerup', endCropDrag);
  cropOverlay.addEventListener('pointercancel', endCropDrag);

  // ---------- 후처리(페더 · 번짐 제거) ----------
  function ensureProc() {
    if (!C.procCanvas) {
      C.procCanvas = document.createElement('canvas');
      C.procCtx = C.procCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (C.procCanvas.width !== C.W || C.procCanvas.height !== C.H) {
      C.procCanvas.width = C.W; C.procCanvas.height = C.H;
    }
  }

  function buildProcessed() {
    ensureProc();
    var W = C.W, H = C.H, pctx = C.procCtx;
    pctx.clearRect(0, 0, W, H);
    pctx.drawImage(editCanvas, 0, 0);
    var img = pctx.getImageData(0, 0, W, H);
    var d = img.data;
    var f = C.feather;
    var n = W * H;
    var bg = C.bgColor ? hexToRgb(C.bgColor) : null;

    if (f > 0) {
      var r = Math.max(1, Math.round(f));
      var a0 = new Float32Array(n);
      for (var i = 0, j = 3; i < n; i++, j += 4) a0[i] = d[j];
      var tmp = new Float32Array(n);
      var out = new Float32Array(n);
      var win = 2 * r + 1;
      var x, y, k, sum;
      for (y = 0; y < H; y++) {
        var row = y * W;
        sum = 0;
        for (k = -r; k <= r; k++) { var kk = k < 0 ? 0 : (k >= W ? W - 1 : k); sum += a0[row + kk]; }
        for (x = 0; x < W; x++) {
          tmp[row + x] = sum / win;
          var addI = x + r + 1; if (addI > W - 1) addI = W - 1;
          var subI = x - r; if (subI < 0) subI = 0;
          sum += a0[row + addI] - a0[row + subI];
        }
      }
      for (x = 0; x < W; x++) {
        sum = 0;
        for (k = -r; k <= r; k++) { var kk2 = k < 0 ? 0 : (k >= H ? H - 1 : k); sum += tmp[kk2 * W + x]; }
        for (y = 0; y < H; y++) {
          out[y * W + x] = sum / win;
          var addY = y + r + 1; if (addY > H - 1) addY = H - 1;
          var subY = y - r; if (subY < 0) subY = 0;
          sum += tmp[addY * W + x] - tmp[subY * W + x];
        }
      }
      for (var p = 0; p < n; p++) {
        var idx = p * 4 + 3;
        var v = out[p];
        d[idx] = v < 0 ? 0 : (v > 255 ? 255 : v);
      }
    }

    if (C.decon && bg) {
      if (f > 0) {
        // 반투명 경계 픽셀에서 배경색 성분 제거: F = (C - (1-a)B) / a
        for (var p2 = 0; p2 < n; p2++) {
          var a = d[p2 * 4 + 3] / 255;
          if (a > 0.08 && a < 0.985) {
            for (var ch = 0; ch < 3; ch++) {
              var val = (d[p2 * 4 + ch] - (1 - a) * bg[ch]) / a;
              d[p2 * 4 + ch] = val < 0 ? 0 : (val > 255 ? 255 : val);
            }
          }
        }
      } else {
        // 하드 엣지: 투명 픽셀과 맞닿은 불투명 테두리 픽셀을 안쪽 색으로 물들임
        var snapA = new Uint8Array(n);
        for (var p3 = 0; p3 < n; p3++) snapA[p3] = d[p3 * 4 + 3];
        var ring = new Uint8Array(n);
        for (var y3 = 0; y3 < H; y3++) {
          for (var x3 = 0; x3 < W; x3++) {
            var p4 = y3 * W + x3;
            if (snapA[p4] < 200) continue;
            var edge = (x3 > 0 && snapA[p4 - 1] < 64) || (x3 < W - 1 && snapA[p4 + 1] < 64) ||
              (y3 > 0 && snapA[p4 - W] < 64) || (y3 < H - 1 && snapA[p4 + W] < 64);
            if (edge) ring[p4] = 1;
          }
        }
        for (var y4 = 1; y4 < H - 1; y4++) {
          for (var x4 = 1; x4 < W - 1; x4++) {
            var p5 = y4 * W + x4;
            if (!ring[p5]) continue;
            var rr = 0, gg = 0, bbv = 0, cnt = 0;
            for (var dy = -1; dy <= 1; dy++) {
              for (var dx = -1; dx <= 1; dx++) {
                if (!dx && !dy) continue;
                var q = p5 + dy * W + dx;
                if (snapA[q] >= 200 && !ring[q]) { rr += d[q * 4]; gg += d[q * 4 + 1]; bbv += d[q * 4 + 2]; cnt++; }
              }
            }
            if (cnt) {
              var i5 = p5 * 4;
              d[i5] = d[i5] * 0.4 + (rr / cnt) * 0.6;
              d[i5 + 1] = d[i5 + 1] * 0.4 + (gg / cnt) * 0.6;
              d[i5 + 2] = d[i5 + 2] * 0.4 + (bbv / cnt) * 0.6;
            }
          }
        }
      }
    }
    pctx.putImageData(img, 0, 0);
  }

  // ---------- 출력 그리기 ----------
  function outSize() {
    if (C.preset === 'emoji') return 128;
    if (C.preset === 'sticker') return 320;
    return clamp(Math.round(C.customSize) || 256, 16, 512);
  }
  function outLimit() { return LIMITS[C.preset] || LIMITS.custom; }
  function fmtKB(bytes) { return (bytes / 1024).toFixed(1) + 'KB'; }

  function drawOutput(size) {
    var c = document.createElement('canvas');
    c.width = size; c.height = size;
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    var cr = C.crop;
    var side = cr.size * (1 + C.pad / 100);
    var cx = cr.x + cr.size / 2, cy = cr.y + cr.size / 2;
    var sx = cx - side / 2, sy = cy - side / 2;
    ctx.drawImage(C.procCanvas, sx, sy, side, side, 0, 0, size, size);
    return c;
  }

  // ---------- 색 수 줄이기 (median cut) ----------
  function medianCutPalette(entries, nColors) {
    var items = entries.map(function (e) { return { r: (e[0] >> 16) & 255, g: (e[0] >> 8) & 255, b: e[0] & 255, n: e[1] }; });
    var boxes = [items];
    function rangesOf(box) {
      var rmin = 255, rmax = 0, gmin = 255, gmax = 0, bmin = 255, bmax = 0;
      for (var i = 0; i < box.length; i++) {
        var it = box[i];
        if (it.r < rmin) rmin = it.r; if (it.r > rmax) rmax = it.r;
        if (it.g < gmin) gmin = it.g; if (it.g > gmax) gmax = it.g;
        if (it.b < bmin) bmin = it.b; if (it.b > bmax) bmax = it.b;
      }
      return [rmax - rmin, gmax - gmin, bmax - bmin];
    }
    while (boxes.length < nColors) {
      var bi = -1, bestScore = -1, bestCh = 0;
      for (var i = 0; i < boxes.length; i++) {
        var bx = boxes[i];
        if (bx.length < 2) continue;
        var rg = rangesOf(bx);
        var m = Math.max(rg[0], rg[1], rg[2]);
        var score = m * Math.log(2 + bx.length);
        if (score > bestScore) {
          bestScore = score; bi = i;
          bestCh = (rg[0] >= rg[1] && rg[0] >= rg[2]) ? 0 : (rg[1] >= rg[2] ? 1 : 2);
        }
      }
      if (bi < 0) break;
      var box = boxes[bi];
      box.sort(function (a, b) { return bestCh === 0 ? a.r - b.r : (bestCh === 1 ? a.g - b.g : a.b - b.b); });
      var total = 0;
      for (var k = 0; k < box.length; k++) total += box[k].n;
      var acc = 0, split = box.length - 1;
      for (var k2 = 0; k2 < box.length; k2++) { acc += box[k2].n; if (acc >= total / 2) { split = k2 + 1; break; } }
      if (split >= box.length) split = box.length - 1;
      if (split < 1) split = 1;
      boxes.splice(bi, 1, box.slice(0, split), box.slice(split));
    }
    return boxes.map(function (b) {
      var r = 0, g = 0, bl = 0, t = 0;
      for (var i = 0; i < b.length; i++) { var it = b[i]; r += it.r * it.n; g += it.g * it.n; bl += it.b * it.n; t += it.n; }
      if (!t) return [0, 0, 0];
      return [Math.round(r / t), Math.round(g / t), Math.round(bl / t)];
    });
  }

  function quantizeCanvas(src, nColors) {
    var w = src.width, h = src.height;
    var out = document.createElement('canvas');
    out.width = w; out.height = h;
    var ctx = out.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(src, 0, 0);
    var img = ctx.getImageData(0, 0, w, h);
    var d = img.data;
    var map = new Map();
    var i;
    for (i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      var key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      map.set(key, (map.get(key) || 0) + 1);
    }
    if (map.size <= nColors) return out;
    var entries = [];
    map.forEach(function (v, k) { entries.push([k, v]); });
    var palette = medianCutPalette(entries, nColors);
    var cache = new Map();
    for (i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      var k2 = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      var col = cache.get(k2);
      if (!col) {
        var r = d[i], g = d[i + 1], b = d[i + 2];
        var bi = 0, bd = Infinity;
        for (var pi = 0; pi < palette.length; pi++) {
          var pr = palette[pi][0] - r, pg = palette[pi][1] - g, pb = palette[pi][2] - b;
          var dd = pr * pr + pg * pg + pb * pb;
          if (dd < bd) { bd = dd; bi = pi; }
        }
        col = palette[bi];
        cache.set(k2, col);
      }
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2];
    }
    ctx.putImageData(img, 0, 0);
    return out;
  }

  function autoFit(base, limit) {
    var levels = [128, 96, 64, 48, 32, 24, 16, 12, 8];
    var chain = Promise.resolve(null);
    levels.forEach(function (n) {
      chain = chain.then(function (found) {
        if (found) return found;
        var q = quantizeCanvas(base, n);
        return window.decoCanvasBlob(q).then(function (b) {
          if (b.size <= limit) {
            return { canvas: q, blob: b, note: '색 ' + n + '색으로 줄여 ' + fmtKB(b.size) + '로 맞췄어 (한도 ' + fmtKB(limit) + ').' };
          }
          return null;
        });
      });
    });
    return chain.then(function (found) {
      if (found) return found;
      // 크기를 단계적으로 줄이기
      var scale = 0.85;
      var sizes = [];
      var cs = base.width;
      while (cs > 48) { cs = Math.max(48, Math.floor(cs * scale)); sizes.push(cs); if (cs === 48) break; }
      var chain2 = Promise.resolve(null);
      sizes.forEach(function (ns) {
        chain2 = chain2.then(function (ok) {
          if (ok) return ok;
          var small = document.createElement('canvas');
          small.width = ns; small.height = ns;
          var sctx = small.getContext('2d');
          sctx.imageSmoothingEnabled = true; sctx.imageSmoothingQuality = 'high';
          sctx.drawImage(base, 0, 0, ns, ns);
          var lv = [64, 32, 16, 8];
          var chain3 = Promise.resolve(null);
          lv.forEach(function (n) {
            chain3 = chain3.then(function (ok2) {
              if (ok2) return ok2;
              var q2 = quantizeCanvas(small, n);
              return window.decoCanvasBlob(q2).then(function (b2) {
                if (b2.size <= limit) {
                  return { canvas: q2, blob: b2, note: ns + 'px로 줄이고 색 ' + n + '색으로 맞춰 ' + fmtKB(b2.size) + '로 저장해 (한도 ' + fmtKB(limit) + ').' };
                }
                return null;
              });
            });
          });
          return chain3;
        });
      });
      return chain2.then(function (ok) {
        if (ok) return ok;
        var last = quantizeCanvas(base, 8);
        return window.decoCanvasBlob(last).then(function (lb) {
          return { canvas: last, blob: lb, note: '한도에 맞추지 못했어 (' + fmtKB(lb.size) + ' / 한도 ' + fmtKB(limit) + ') — 크기를 더 줄여 봐.' };
        });
      });
    });
  }

  // ---------- 결과 계산 ----------
  var outTimer = null;
  function scheduleOutput(delay) {
    if (!C.hasImage) return;
    clearTimeout(outTimer);
    outTimer = setTimeout(function () { recomputeOutput(); }, delay == null ? 100 : delay);
  }

  function clearResult() {
    C.out = null;
    [resChecker, resDark, resLight].forEach(function (cv) {
      cv.width = 1; cv.height = 1;
      cv.style.width = ''; cv.style.height = '';
    });
    sizeBadge.className = 'size-badge';
    sizeBadge.textContent = '계산 중…';
    fitNote.textContent = '';
    downloadBtn.disabled = true;
  }

  function drawToTile(cv, src) {
    cv.width = src.width; cv.height = src.height;
    var ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, src.width, src.height);
    ctx.drawImage(src, 0, 0);
  }

  function renderResult() {
    var o = C.out;
    if (!o) return;
    drawToTile(resChecker, o.canvas);
    drawToTile(resDark, o.canvas);
    drawToTile(resLight, o.canvas);
    var ok = o.blob.size <= o.limit;
    sizeBadge.className = 'size-badge ' + (ok ? 'ok' : 'over');
    sizeBadge.innerHTML = fmtKB(o.blob.size) + ' / ' + fmtKB(o.limit) + ' ' + (ok ? '✅' : '❌') +
      (o.size !== o.requestedSize ? ' <small>(' + o.requestedSize + 'px → ' + o.size + 'px)</small>' : '');
    fitNote.textContent = o.note + ' · 실제 저장 크기 ' + o.size + '×' + o.size + ' 투명 PNG';
    downloadBtn.disabled = false;
  }

  function recomputeOutput() {
    if (!C.hasImage) return;
    var seq = ++C.outSeq;
    buildProcessed();
    var size = outSize();
    var limit = outLimit();
    var base = drawOutput(size);
    return window.decoCanvasBlob(base).then(function (blob) {
      if (seq !== C.outSeq) return;
      if (blob.size > limit) {
        return autoFit(base, limit).then(function (fit) {
          if (seq !== C.outSeq) return;
          C.out = { blob: fit.blob, canvas: fit.canvas, size: fit.canvas.width, limit: limit, note: fit.note, requestedSize: size };
          renderResult();
        });
      }
      C.out = { blob: blob, canvas: base, size: size, limit: limit, note: '한도 안에 들어와서 그대로 저장돼.', requestedSize: size };
      renderResult();
    });
  }

  // ---------- 다운로드 ----------
  function outFileName() {
    if (C.preset === 'emoji') return 'emoji_128.png';
    if (C.preset === 'sticker') return 'sticker_320.png';
    return 'emoji_' + (C.out ? C.out.size : outSize()) + '.png';
  }
  downloadBtn.addEventListener('click', function () {
    if (!C.out || !C.out.blob) return;
    window.decoDownload(C.out.blob, outFileName());
    toast('투명 PNG로 저장했어 — ' + fmtKB(C.out.blob.size));
  });

  // ---------- UI 갱신 ----------
  function updateBgHint() {
    if (!C.bgColor) { bgColorChip.textContent = '—'; bgColorChip.style.background = ''; return; }
    bgColorChip.textContent = C.bgColor;
    bgColorChip.style.background = rgbaHex(C.bgColor, 0.25);
  }
  function presetHintText() {
    if (C.preset === 'emoji') return '디스코드 이모지 권장: 128×128 · 256KB 이하 · PNG/GIF 투명 배경';
    if (C.preset === 'sticker') return '디스코드 스티커: 320×320 · 512KB 이하 · PNG/GIF';
    return '직접 크기 — 16~512px 정사각 · 512KB 한도에 자동 맞춤';
  }
  function setSegState(root, attr, val) {
    Array.prototype.forEach.call(root.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', b.getAttribute(attr) === val);
    });
  }

  // ---------- 이벤트: 불러오기 ----------
  fileInput.addEventListener('change', function () {
    var f = fileInput.files && fileInput.files[0];
    if (f) loadFile(f);
    fileInput.value = '';
  });
  ['dragenter', 'dragover'].forEach(function (ev) {
    dropZone.addEventListener(ev, function (e) { e.preventDefault(); dropZone.classList.add('dragover'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    dropZone.addEventListener(ev, function (e) { e.preventDefault(); dropZone.classList.remove('dragover'); });
  });
  document.addEventListener('dragover', function (e) { e.preventDefault(); });
  document.addEventListener('drop', function (e) {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) loadFile(f);
  });

  // ---------- 이벤트: 도구 ----------
  toolRow.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-tool]');
    if (!b) return;
    setTool(b.getAttribute('data-tool'));
  });
  undoBtn.addEventListener('click', undo);
  resetBtn.addEventListener('click', resetToOriginal);
  centerCropBtn.addEventListener('click', function () {
    if (!C.hasImage) return;
    C.crop = centerSquare(C.W, C.H);
    updateCropOverlay();
    scheduleOutput(0);
    toast('가운데 정사각으로 맞췄어');
  });

  tolRange.addEventListener('input', function () {
    C.tolerance = clamp(Math.round(+tolRange.value), 0, 100);
    tolVal.textContent = C.tolerance;
    savePrefs();
  });
  wandModeSeg.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-mode]');
    if (!b) return;
    C.wandMode = b.getAttribute('data-mode');
    setSegState(wandModeSeg, 'data-mode', C.wandMode);
    savePrefs();
    toast(C.wandMode === 'global' ? '같은 색 전부 지우기' : '연결된 곳만 지우기');
  });
  autoEdgeBtn.addEventListener('click', autoRemoveEdges);
  brushRange.addEventListener('input', function () {
    C.brushSize = clamp(Math.round(+brushRange.value), 10, 200);
    brushVal.textContent = C.brushSize + 'px';
    savePrefs();
  });

  featherRange.addEventListener('input', function () {
    C.feather = clamp(+featherRange.value, 0, 4);
    featherVal.textContent = C.feather + 'px';
    scheduleOutput(160);
    savePrefs();
  });
  deconChk.addEventListener('change', function () {
    C.decon = deconChk.checked;
    scheduleOutput(0);
    savePrefs();
  });

  presetSeg.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-preset]');
    if (!b) return;
    C.preset = b.getAttribute('data-preset');
    setSegState(presetSeg, 'data-preset', C.preset);
    customSizeRow.hidden = C.preset !== 'custom';
    presetHint.textContent = presetHintText();
    savePrefs();
    if (C.hasImage) { clearResult(); scheduleOutput(0); }
  });
  customSizeInput.addEventListener('input', function () {
    var v = parseInt(customSizeInput.value, 10);
    if (!isNaN(v)) {
      C.customSize = clamp(v, 16, 512);
      savePrefs();
      if (C.preset === 'custom' && C.hasImage) { clearResult(); scheduleOutput(260); }
    }
  });
  customSizeInput.addEventListener('change', function () {
    var v = parseInt(customSizeInput.value, 10);
    if (isNaN(v)) v = 256;
    C.customSize = clamp(v, 16, 512);
    customSizeInput.value = C.customSize;
    savePrefs();
    if (C.preset === 'custom' && C.hasImage) { clearResult(); scheduleOutput(0); }
  });
  padRange.addEventListener('input', function () {
    C.pad = clamp(Math.round(+padRange.value), 0, 40);
    padVal.textContent = C.pad + '%';
    scheduleOutput(140);
    savePrefs();
  });

  // ---------- 시작 ----------
  function init() {
    loadPrefs();
    tolRange.value = C.tolerance; tolVal.textContent = C.tolerance;
    setSegState(wandModeSeg, 'data-mode', C.wandMode);
    brushRange.value = C.brushSize; brushVal.textContent = C.brushSize + 'px';
    featherRange.value = C.feather; featherVal.textContent = C.feather + 'px';
    deconChk.checked = C.decon;
    padRange.value = C.pad; padVal.textContent = C.pad + '%';
    setSegState(presetSeg, 'data-preset', C.preset);
    customSizeInput.value = C.customSize;
    customSizeRow.hidden = C.preset !== 'custom';
    presetHint.textContent = presetHintText();
    setTool('wand');
    updateUndoSync();
    updateBgHint();
  }
  init();
})();
