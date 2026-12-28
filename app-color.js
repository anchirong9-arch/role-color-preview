/* ==========================================================================
   디스코드 꾸미기 도구 — 탭 1: 닉네임·역할 색상 미리보기
   ========================================================================== */
(function () {
  'use strict';

  var FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", Roboto, Arial, sans-serif';

  // ---------- 공통 토스트 / 다운로드 (누끼 탭과 공유) ----------
  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }
  window.decoToast = toast;

  function downloadBlob(blob, filename) {
    var a = document.createElement('a');
    var url = URL.createObjectURL(blob);
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  window.decoDownload = downloadBlob;

  function canvasBlob(canvas) {
    return new Promise(function (resolve) {
      if (canvas.toBlob) canvas.toBlob(function (b) { resolve(b); }, 'image/png');
      else resolve(dataUrlToBlob(canvas.toDataURL('image/png')));
    });
  }
  window.decoCanvasBlob = canvasBlob;

  function dataUrlToBlob(dataUrl) {
    var parts = dataUrl.split(',');
    var bin = atob(parts[1]);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: 'image/png' });
  }

  // ---------- 색 유틸 ----------
  function normHex(str) {
    if (typeof str !== 'string') return null;
    var s = str.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(s)) s = s.split('').map(function (c) { return c + c; }).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
    return '#' + s.toUpperCase();
  }
  function hexToRgb(hex) {
    var h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function rgbToHex(r, g, b) {
    function h2(n) { var s = Math.max(0, Math.min(255, Math.round(n))).toString(16).toUpperCase(); return s.length === 1 ? '0' + s : s; }
    return '#' + h2(r) + h2(g) + h2(b);
  }
  function hexToInt(hex) { return parseInt(hex.slice(1), 16); }
  function rgbaHex(hex, a) {
    var c = hexToRgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }
  function shadeHex(hex, f) {
    var c = hexToRgb(hex);
    return rgbToHex(c[0] * (1 - f), c[1] * (1 - f), c[2] * (1 - f));
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }
  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = Math.max(0, Math.min(1, s));
    l = Math.max(0, Math.min(1, l));
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    var m = l - c / 2;
    var r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }
  function srgbLin(c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function relLum(hex) {
    var c = hexToRgb(hex);
    return 0.2126 * srgbLin(c[0]) + 0.7152 * srgbLin(c[1]) + 0.0722 * srgbLin(c[2]);
  }
  function contrastRatio(a, b) {
    var la = relLum(a), lb = relLum(b);
    var hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // ---------- 상수 ----------
  var THEMES = {
    dark:   { name: '다크',   bg: '#313338', surface: '#2B2D31', text: '#DBDEE1', muted: '#949BA4', strong: '#F2F3F5', line: '#3F4147' },
    darker: { name: '어둡게', bg: '#1E1F22', surface: '#2B2D31', text: '#DBDEE1', muted: '#949BA4', strong: '#F2F3F5', line: '#35373C' },
    onyx:   { name: '오닉스', bg: '#000000', surface: '#111214', text: '#F2F3F5', muted: '#949BA4', strong: '#FFFFFF', line: '#1E1F22' },
    light:  { name: '라이트', bg: '#FFFFFF', surface: '#F2F3F5', text: '#313338', muted: '#6D6F78', strong: '#060607', line: '#E3E5E8' }
  };
  var THEME_ORDER = ['dark', 'darker', 'onyx', 'light'];

  // 디스코드 고정 홀로그래픽 색 계열을 흉내 낸 파스텔 무지개 (근사)
  var HOLO_STOPS = ['#FF9EC7', '#C6A0FF', '#8AB8FF', '#7BE8E0', '#B8F0A0', '#FFE28A', '#FF9EC7'];

  var SOLID_PRESETS = [
    { name: '포치타 주황', color: '#FF8E47', cat: '기본' },
    { name: '포치타 레드', color: '#E8384F', cat: '기본' },
    { name: '블러플', color: '#5865F2', cat: '기본' },
    { name: '디스코드 그린', color: '#57F287', cat: '기본' },
    { name: '디스코드 옐로', color: '#FEE75C', cat: '기본' },
    { name: '푸시아', color: '#EB459E', cat: '기본' },
    { name: '딸기 레드', color: '#ED4245', cat: '기본' },
    { name: '스카이 블루', color: '#3498DB', cat: '기본' },
    { name: '파스텔 핑크', color: '#FFB3C7', cat: '파스텔' },
    { name: '파스텔 블루', color: '#B8E0FF', cat: '파스텔' },
    { name: '파스텔 민트', color: '#C9F2C7', cat: '파스텔' },
    { name: '파스텔 옐로', color: '#FFF3B0', cat: '파스텔' },
    { name: '파스텔 라벤더', color: '#D8C4FF', cat: '파스텔' },
    { name: '파스텔 피치', color: '#FFD6A5', cat: '파스텔' },
    { name: '파스텔 아쿠아', color: '#B2F7EF', cat: '파스텔' },
    { name: '파스텔 로즈', color: '#F1C0E8', cat: '파스텔' },
    { name: '네온 민트', color: '#00FFC8', cat: '네온' },
    { name: '네온 마젠타', color: '#FF00E5', cat: '네온' },
    { name: '네온 라임', color: '#39FF14', cat: '네온' },
    { name: '네온 옐로', color: '#FAFF00', cat: '네온' },
    { name: '네온 시안', color: '#00E5FF', cat: '네온' },
    { name: '네온 레드', color: '#FF3131', cat: '네온' },
    { name: '네온 퍼플', color: '#B026FF', cat: '네온' },
    { name: '네온 핑크', color: '#FF6EC7', cat: '네온' },
    { name: '스틸 블루', color: '#7E94C4', cat: '어두운' },
    { name: '슬레이트', color: '#8B9EB7', cat: '어두운' },
    { name: '미드나잇', color: '#6B7A8F', cat: '어두운' },
    { name: '세이지', color: '#A3B18A', cat: '어두운' },
    { name: '더스티 로즈', color: '#B5838D', cat: '어두운' },
    { name: '모브', color: '#A26769', cat: '어두운' },
    { name: '소프트 퍼플', color: '#9D8DF1', cat: '어두운' },
    { name: '포그', color: '#5C6B73', cat: '어두운' },
    { name: '흰색', color: '#FFFFFF', cat: '기본' },
    { name: '연회색', color: '#B5BAC1', cat: '기본' },
    { name: '진회색', color: '#4E5058', cat: '기본' },
    { name: '검정', color: '#000001', cat: '기본' }
  ];

  var GRAD_PRESETS = [
    { name: '포치타 (주황→철색)', c1: '#FF8E47', c2: '#7E94C4', cat: '기본' },
    { name: '블러플→푸시아', c1: '#5865F2', c2: '#EB459E', cat: '기본' },
    { name: '옐로→오렌지', c1: '#FEE75C', c2: '#F57C00', cat: '기본' },
    { name: '그린→시안', c1: '#57F287', c2: '#00B4D8', cat: '기본' },
    { name: '레드→옐로', c1: '#ED4245', c2: '#FEE75C', cat: '기본' },
    { name: '코랄→골드', c1: '#FF6B6B', c2: '#FFD93D', cat: '기본' },
    { name: '핑크→스카이', c1: '#FFB3C7', c2: '#B8E0FF', cat: '파스텔' },
    { name: '피치→라벤더', c1: '#FFD6A5', c2: '#D8C4FF', cat: '파스텔' },
    { name: '민트→아쿠아', c1: '#C9F2C7', c2: '#B2F7EF', cat: '파스텔' },
    { name: '로즈→퍼리윙클', c1: '#F1C0E8', c2: '#BDE0FE', cat: '파스텔' },
    { name: '레몬→핑크', c1: '#FFF3B0', c2: '#FFC8DD', cat: '파스텔' },
    { name: '라일락→스카이', c1: '#CDB4DB', c2: '#A2D2FF', cat: '파스텔' },
    { name: '민트→퍼플', c1: '#00FFC8', c2: '#B026FF', cat: '네온' },
    { name: '마젠타→시안', c1: '#FF00E5', c2: '#00E5FF', cat: '네온' },
    { name: '라임→옐로', c1: '#39FF14', c2: '#FAFF00', cat: '네온' },
    { name: '레드→핑크', c1: '#FF3131', c2: '#FF6EC7', cat: '네온' },
    { name: '에메랄드→블루', c1: '#7CFFCB', c2: '#1E90FF', cat: '네온' },
    { name: '핫핑크→바이올렛', c1: '#FF0080', c2: '#7928CA', cat: '네온' },
    { name: '스틸→네이비', c1: '#7E94C4', c2: '#3B4E7A', cat: '어두운' },
    { name: '바이올렛→딥블루', c1: '#8B5CF6', c2: '#312E81', cat: '어두운' },
    { name: '로즈우드→플럼', c1: '#B5838D', c2: '#4A3F55', cat: '어두운' },
    { name: '세이지→포레스트', c1: '#A3B18A', c2: '#344E41', cat: '어두운' },
    { name: '샌드→딥틸', c1: '#F4A261', c2: '#264653', cat: '어두운' },
    { name: '테라코타→와인', c1: '#E76F51', c2: '#6D2E46', cat: '어두운' }
  ];

  var LEN_TEXTS = {
    short: '엄',
    normal: '엄준식',
    long: '엄마가 준비한 식사',
    max: '엄마가 준비한 식사는 엄준식이 아주 좋아하는 최고의 밥상이다!'.slice(0, 32)
  };
  var LEN_ROWS = [
    { key: 'short', label: '짧게', text: LEN_TEXTS.short },
    { key: 'normal', label: '보통', text: LEN_TEXTS.normal },
    { key: 'long', label: '길게', text: LEN_TEXTS.long },
    { key: 'max', label: '최대', text: LEN_TEXTS.max }
  ];

  var STATE_KEY = 'dc-deco:color:state:v3';
  var SAVED_KEY = 'dc-deco:color:saved:v1';

  var DEFAULT_STATE = {
    nickname: '엄준식',
    roleName: '화이팅',
    style: 'gradient',
    c1: '#000001',
    c2: '#FFFFFF',
    midOn: false,
    mid: '#FFFFFF',
    midPos: 50,
    angle: 90,
    pos1: 0,
    pos2: 100,
    widthMode: 'fit',
    fixedWidth: 200,
    moving: false,
    theme: 'dark',
    scene: 'chat',
    presetCat: '기본'
  };

  var state = JSON.parse(JSON.stringify(DEFAULT_STATE));

  // ---------- DOM ----------
  var previewBox = document.getElementById('previewBox');
  var previewStage = document.getElementById('previewStage');
  var miniBar = document.getElementById('miniBar');
  var miniNick = document.getElementById('miniNick');
  var nickInput = document.getElementById('nickInput');
  var roleInput = document.getElementById('roleInput');
  var nickCount = document.getElementById('nickCount');
  var colorSlots = document.getElementById('colorSlots');
  var gradOpts = document.getElementById('gradOpts');
  var holoNote = document.getElementById('holoNote');
  var pos1Range = document.getElementById('pos1Range');
  var pos2Range = document.getElementById('pos2Range');
  var pos1Val = document.getElementById('pos1Val');
  var pos2Val = document.getElementById('pos2Val');
  var posVal = document.getElementById('posVal');
  var fixedWidthWrap = document.getElementById('fixedWidthWrap');
  var fixedWidthRange = document.getElementById('fixedWidthRange');
  var fixedWidthVal = document.getElementById('fixedWidthVal');
  var midOn = document.getElementById('midOn');
  var midWrap = document.getElementById('midWrap');
  var midPosRange = document.getElementById('midPosRange');
  var midPosVal = document.getElementById('midPosVal');
  var movingChk = document.getElementById('movingChk');
  var presetCats = document.getElementById('presetCats');
  var presetGrid = document.getElementById('presetGrid');
  var randomBtn = document.getElementById('randomBtn');
  var palGrid = document.getElementById('palGrid');
  var palTargetSeg = document.getElementById('palTargetSeg');
  var palTargetVal = document.getElementById('palTargetVal');
  var palTargetKey = 'c1';
  var savedList = document.getElementById('savedList');
  var autoFixBtn = document.getElementById('autoFixBtn');
  var autoFixHint = document.getElementById('autoFixHint');
  var lengthCompare = document.getElementById('lengthCompare');
  var lengthNote = document.getElementById('lengthNote');
  var themeCompare = document.getElementById('themeCompare');
  var contrastList = document.getElementById('contrastList');
  var sceneTabs = document.getElementById('sceneTabs');

  // ---------- 저장 ----------
  function loadState() {
    try {
      var raw = localStorage.getItem(STATE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      var s = Object.assign({}, DEFAULT_STATE);
      if (typeof o.nickname === 'string') s.nickname = o.nickname.slice(0, 32);
      if (typeof o.roleName === 'string') s.roleName = o.roleName.slice(0, 32);
      if (['solid', 'gradient', 'holo'].indexOf(o.style) >= 0) s.style = o.style;
      ['c1', 'c2', 'mid'].forEach(function (k) { var h = normHex(o[k]); if (h) s[k] = h; });
      s.midOn = !!o.midOn;
      if (typeof o.midPos === 'number') s.midPos = Math.max(0, Math.min(100, Math.round(o.midPos)));
      if (typeof o.pos1 === 'number') s.pos1 = Math.max(0, Math.min(100, Math.round(o.pos1)));
      if (typeof o.pos2 === 'number') s.pos2 = Math.max(0, Math.min(100, Math.round(o.pos2)));
      if (s.pos1 > s.pos2) { var tmp = s.pos1; s.pos1 = s.pos2; s.pos2 = tmp; }
      s.midPos = Math.max(s.pos1, Math.min(s.pos2, s.midPos));
      if (o.widthMode === 'fixed' || o.widthMode === 'fit') s.widthMode = o.widthMode;
      if (typeof o.fixedWidth === 'number') s.fixedWidth = Math.max(60, Math.min(400, Math.round(o.fixedWidth / 10) * 10));
      s.moving = !!o.moving;
      if (THEMES[o.theme]) s.theme = o.theme;
      if (['chat', 'members', 'mention', 'profile'].indexOf(o.scene) >= 0) s.scene = o.scene;
      if (['전체', '기본', '파스텔', '네온', '어두운'].indexOf(o.presetCat) >= 0) s.presetCat = o.presetCat;
      s.angle = 90;
      state = s;
    } catch (e) { /* 무시 */ }
  }
  function saveState() {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (e) { /* 무시 */ }
  }
  function loadSaved() {
    try {
      var arr = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function storeSaved(arr) {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(arr)); } catch (e) { toast('저장 공간이 부족해서 저장하지 못했어'); }
  }
  function cfgOf(o) {
    return {
      style: o.style, c1: o.c1, c2: o.c2, midOn: !!o.midOn, mid: o.mid || '#FFFFFF', midPos: o.midPos == null ? 50 : o.midPos,
      angle: 90, pos1: o.pos1 == null ? 0 : o.pos1, pos2: o.pos2 == null ? 100 : o.pos2,
      widthMode: o.widthMode || 'fit', fixedWidth: o.fixedWidth == null ? 200 : o.fixedWidth, moving: !!o.moving
    };
  }

  // ---------- 스타일 계산 ----------
  function styleColors(cfg) {
    if (cfg.style === 'solid') return [cfg.c1];
    if (cfg.style === 'holo') return HOLO_STOPS.slice();
    var arr = [cfg.c1];
    if (cfg.midOn) arr.push(cfg.mid);
    arr.push(cfg.c2);
    return arr;
  }
  function minContrast(cfg, bg) {
    var b = bg || THEMES[cfg.theme || state.theme].bg;
    var cols = styleColors(cfg);
    var m = Infinity;
    for (var i = 0; i < cols.length; i++) m = Math.min(m, contrastRatio(cols[i], b));
    return m;
  }
  function badgeInfo(r) {
    if (r >= 4.5) return ['good', '잘 보임'];
    if (r >= 3) return ['mid', '큰 글씨만'];
    return ['bad', '어두움'];
  }
  function setBadge(el, r) {
    var inf = badgeInfo(r);
    el.className = 'badge ' + inf[0];
    el.textContent = inf[1];
  }
  function bannerCss(cfg) {
    if (cfg.style === 'solid') return 'linear-gradient(135deg, ' + cfg.c1 + ' 0%, ' + shadeHex(cfg.c1, 0.5) + ' 100%)';
    if (cfg.style === 'holo') return 'linear-gradient(90deg, ' + HOLO_STOPS.join(', ') + ')';
    var stops = [cfg.c1 + ' ' + cfg.pos1 + '%'];
    if (cfg.midOn) stops.push(cfg.mid + ' ' + cfg.midPos + '%');
    stops.push(cfg.c2 + ' ' + cfg.pos2 + '%');
    return 'linear-gradient(90deg, ' + stops.join(', ') + ')';
  }

  function applyCfgToEl(el, cfg) {
    el.classList.remove('solid', 'grad', 'moving', 'fit', 'fixed');
    el.style.cssText = '';
    if (cfg.style === 'solid') {
      el.classList.add('solid');
      el.style.setProperty('--c1', cfg.c1);
      return;
    }
    el.classList.add('grad');
    var stops, fallback, ang;
    if (cfg.style === 'holo') {
      var n = HOLO_STOPS.length;
      stops = HOLO_STOPS.map(function (c, i) { return c + ' ' + Math.round(i / (n - 1) * 100) + '%'; }).join(', ');
      fallback = HOLO_STOPS[n - 1];
      ang = 90;
    } else {
      var arr = [cfg.c1 + ' ' + cfg.pos1 + '%'];
      if (cfg.midOn) arr.push(cfg.mid + ' ' + cfg.midPos + '%');
      arr.push(cfg.c2 + ' ' + cfg.pos2 + '%');
      stops = arr.join(', ');
      fallback = cfg.c2;
      ang = 90;
    }
    var grad = 'linear-gradient(' + ang + 'deg, ' + stops + ')';
    var fix = cfg.style === 'gradient' && cfg.widthMode === 'fixed';
    var px = Math.round(cfg.fixedWidth);
    var image, size, pos;
    if (cfg.moving) {
      if (fix) {
        image = 'linear-gradient(110deg, rgba(255,255,255,0) 35%, rgba(255,255,255,.55) 50%, rgba(255,255,255,0) 65%), ' + grad + ', linear-gradient(' + fallback + ', ' + fallback + ')';
        size = '250% 100%, ' + px + 'px 100%, 100% 100%';
        pos = '130% 0, 0 0, 0 0';
        el.classList.add('moving', 'fixed');
      } else {
        image = grad + ', linear-gradient(' + fallback + ', ' + fallback + ')';
        size = '200% 100%, 100% 100%';
        pos = '0% 50%, 0 0';
        el.classList.add('moving', 'fit');
      }
    } else if (fix) {
      image = grad + ', linear-gradient(' + fallback + ', ' + fallback + ')';
      size = px + 'px 100%, 100% 100%';
      pos = '0 0, 0 0';
      el.classList.add('fixed');
    } else {
      image = grad + ', linear-gradient(' + fallback + ', ' + fallback + ')';
      size = '100% 100%, 100% 100%';
      pos = '0 0, 0 0';
      el.classList.add('fit');
    }
    el.style.setProperty('--bg-image', image);
    el.style.setProperty('--bg-size', size);
    el.style.setProperty('--bg-pos', pos);
  }

  function applyRoleStyles() {
    var list = document.querySelectorAll('.role-text');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.classList.contains('saved-role')) {
        try { applyCfgToEl(el, JSON.parse(el.getAttribute('data-cfg'))); } catch (e) { /* 무시 */ }
      } else {
        applyCfgToEl(el, state);
      }
    }
  }

  function applyGlobals() {
    var s = state;
    var th = THEMES[s.theme];
    previewBox.className = 'preview-box theme-' + s.theme;
    var accent = s.style === 'solid' ? s.c1 : (s.style === 'gradient' ? s.c1 : HOLO_STOPS[0]);
    previewBox.style.setProperty('--mention-bg', rgbaHex(accent, 0.14));
    previewBox.style.setProperty('--banner-bg', bannerCss(s));
    previewBox.style.setProperty('--tag-bg', rgbaHex(accent, 0.14));
    previewBox.style.setProperty('--tag-border', rgbaHex(accent, 0.45));
    previewBox.style.setProperty('--tag-dot', accent);
    document.getElementById('previewThemeName').textContent = th.name;
    var c = minContrast(s, th.bg);
    setBadge(document.getElementById('previewBadge'), c);
    document.getElementById('previewRatio').textContent = c.toFixed(2) + ':1';
    lengthCompare.className = 'length-compare theme-' + s.theme;
    miniBar.style.setProperty('--mini-bg', th.bg);
    miniBar.style.setProperty('--mini-text', th.text);
    miniBar.style.setProperty('--mini-muted', th.muted);
  }

  // ---------- 장면(미리보기 컨텍스트) ----------
  function sceneHtml() {
    var s = state;
    var nick = esc(s.nickname || '닉네임');
    var role = esc(s.roleName || '역할');
    if (s.scene === 'members') {
      return '<div class="dc-members">' +
        '<div class="dc-group">▾ ' + role + ' — 1</div>' +
        '<div class="dc-member"><span class="dc-avatar-wrap"><span class="dc-avatar sm"></span><span class="dc-status"></span></span>' +
        '<span class="name-wrap"><span class="role-text">' + nick + '</span></span></div>' +
        '<div class="dc-group">▾ 온라인 — 1</div>' +
        '<div class="dc-member"><span class="dc-avatar-wrap"><span class="dc-avatar sm alt"></span><span class="dc-status"></span></span>' +
        '<span class="name-wrap"><span class="plain-name">민수</span></span></div>' +
        '</div>';
    }
    if (s.scene === 'mention') {
      return '<div class="dc-chat">' +
        '<div class="dc-chat-head"><span class="hash">#</span>일반</div>' +
        '<div class="dc-msg"><div class="dc-avatar alt"></div><div class="dc-msg-body">' +
        '<div class="dc-msg-head"><span class="dc-plain-name">민수</span><span class="dc-time">오늘 오후 7:38</span></div>' +
        '<div class="dc-msg-text">야 <span class="dc-mention"><span class="role-text">@' + nick + '</span></span> 오늘 저녁에 뭐 해?</div>' +
        '</div></div>' +
        '<div class="dc-msg"><div class="dc-avatar alt"></div><div class="dc-msg-body">' +
        '<div class="dc-msg-head"><span class="dc-plain-name">민수</span><span class="dc-time">오늘 오후 7:39</span></div>' +
        '<div class="dc-msg-text">그리고 <span class="dc-mention"><span class="role-text">@' + role + '</span></span> 역할도 확인해 줘</div>' +
        '</div></div>' +
        '</div>';
    }
    if (s.scene === 'profile') {
      return '<div class="dc-profile">' +
        '<div class="dc-banner"></div>' +
        '<div class="dc-profile-body">' +
        '<div class="dc-avatar lg"></div>' +
        '<div class="dc-profile-name"><span class="role-text">' + nick + '</span></div>' +
        '<div class="dc-profile-sub">@anchirong · 오늘 오후 7:38</div>' +
        '<div class="dc-role-tag"><span class="tag-dot"></span><span>' + role + '</span></div>' +
        '<div class="dc-profile-msg">rocks are really old</div>' +
        '</div></div>';
    }
    return '<div class="dc-chat">' +
      '<div class="dc-chat-head"><span class="hash">#</span>일반</div>' +
      '<div class="dc-msg"><div class="dc-avatar"></div><div class="dc-msg-body">' +
      '<div class="dc-msg-head"><span class="role-text">' + nick + '</span><span class="dc-time">오늘 오후 7:38</span></div>' +
      '<div class="dc-msg-text">rocks are really old</div>' +
      '</div></div>' +
      '</div>';
  }

  function renderScene() {
    previewStage.innerHTML = sceneHtml();
    applyGlobals();
    applyRoleStyles();
  }

  // ---------- 색 슬롯 ----------
  function slotTitle(key) {
    if (key === 'c1') return { title: state.style === 'solid' ? '색' : '색 1', sub: state.style === 'solid' ? '' : '시작' };
    if (key === 'c2') return { title: '색 2', sub: '끝' };
    return { title: '중간 색', sub: '3색' };
  }
  function renderColorSlots() {
    var s = state;
    var keys = s.style === 'solid' ? ['c1'] : (s.style === 'gradient' && s.midOn ? ['c1', 'mid', 'c2'] : ['c1', 'c2']);
    colorSlots.innerHTML = keys.map(function (key) {
      var hex = s[key];
      var c = hexToRgb(hex);
      var t = slotTitle(key);
      return '<div class="color-slot" data-key="' + key + '">' +
        '<div class="slot-top"><span class="slot-title">' + t.title + '<small>' + t.sub + '</small></span>' +
        '<span class="slot-meta">RGB ' + c[0] + ', ' + c[1] + ', ' + c[2] + ' · 정수 ' + hexToInt(hex) + '</span></div>' +
        '<div class="slot-row">' +
        '<input type="color" class="swatch-input" value="' + hex.toLowerCase() + '" aria-label="' + t.title + ' 선택">' +
        '<input type="text" class="hex-input" value="' + hex + '" maxlength="7" spellcheck="false" autocomplete="off" autocapitalize="characters" aria-label="' + t.title + ' HEX">' +
        '<button type="button" class="mini-btn copy-dec" data-key="' + key + '">10진수 복사</button>' +
        '</div>' +
        '<p class="slot-err">HEX는 #RRGGBB 6자리로 넣어 줘 (예: #FF8E47)</p>' +
        '</div>';
    }).join('');
    renderPalette();
  }

  function palLabel(k) {
    if (state.style === 'solid') return '단색';
    return k === 'c1' ? '색 1 시작' : '색 2 끝';
  }
  function renderPalette() {
    if (!palGrid) return;
    var onlyOne = state.style === 'solid';
    if (onlyOne) palTargetKey = 'c1';
    palTargetSeg.style.display = onlyOne ? 'none' : '';
    Array.prototype.forEach.call(palTargetSeg.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-palkey') === palTargetKey);
    });
    palTargetVal.textContent = palLabel(palTargetKey);
    var cur = String(state[palTargetKey] || '').toUpperCase();
    palGrid.innerHTML = SOLID_PRESETS.map(function (p) {
      var on = p.color.toUpperCase() === cur ? ' on' : '';
      return '<button type="button" class="pal-sw' + on + '" data-color="' + p.color + '" aria-label="' + esc(p.name + ' ' + p.color) + '" title="' + esc(p.name + ' ' + p.color) + '"><span style="background:' + p.color + '"></span></button>';
    }).join('');
  }
  function updateSlotDom(key) {
    var slot = colorSlots.querySelector('.color-slot[data-key="' + key + '"]');
    if (!slot) return;
    var hex = state[key];
    var c = hexToRgb(hex);
    var sw = slot.querySelector('.swatch-input');
    var hx = slot.querySelector('.hex-input');
    if (sw && sw.value.toLowerCase() !== hex.toLowerCase()) sw.value = hex.toLowerCase();
    if (hx && document.activeElement !== hx) hx.value = hex;
    if (hx) { hx.classList.remove('invalid'); }
    var err = slot.querySelector('.slot-err'); if (err) err.classList.remove('show');
    var meta = slot.querySelector('.slot-meta');
    if (meta) meta.textContent = 'RGB ' + c[0] + ', ' + c[1] + ', ' + c[2] + ' · 정수 ' + hexToInt(hex);
  }

  // ---------- 그라데이션 옵션 ----------
  function setSeg(sel, attr, val) {
    var root = document.querySelector(sel);
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-' + attr) === val);
    });
  }
  function updateBlackWarn() {
    var bw = document.getElementById('blackWarn');
    if (!bw) return;
    var s = state;
    var used = s.style === 'solid' || s.style === 'gradient';
    var hasBlack = used && (s.c1 === '#000000' || (s.style !== 'solid' && (s.c2 === '#000000' || (s.midOn && s.mid === '#000000'))));
    bw.hidden = !hasBlack;
  }
  function renderOpts() {
    var s = state;
    var isGrad = s.style === 'gradient';
    var isHolo = s.style === 'holo';
    gradOpts.hidden = !isGrad;
    holoNote.hidden = !isHolo;
    updateBlackWarn();
    fixedWidthWrap.hidden = !(isGrad && s.widthMode === 'fixed');
    midWrap.hidden = !(isGrad && s.midOn);
    movingChk.closest('.opt-block').hidden = s.style === 'solid';

    pos1Range.value = s.pos1; pos2Range.value = s.pos2;
    pos1Val.textContent = s.pos1 + '%'; pos2Val.textContent = s.pos2 + '%';
    posVal.textContent = s.pos1 + '% → ' + s.pos2 + '%';
    midPosRange.min = s.pos1; midPosRange.max = s.pos2;
    midPosRange.value = s.midPos; midPosVal.textContent = s.midPos + '%';
    fixedWidthRange.value = s.fixedWidth; fixedWidthVal.textContent = s.fixedWidth + 'px';
    movingChk.checked = s.moving;
    midOn.checked = s.midOn;

    setSeg('#styleSeg', 'style', s.style);
    setSeg('#widthSeg', 'mode', s.widthMode);
    setSeg('#wandModeSeg', 'mode', 'contig');
    Array.prototype.forEach.call(document.querySelectorAll('#fixedChips .chip'), function (c) {
      c.classList.toggle('on', +c.getAttribute('data-w') === s.fixedWidth);
    });
  }

  // ---------- 테마 ----------
  function renderThemes() {
    Array.prototype.forEach.call(document.querySelectorAll('#themeGrid .theme-btn'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-theme') === state.theme);
    });
    Array.prototype.forEach.call(document.querySelectorAll('#sceneTabs button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-scene') === state.scene);
    });
  }

  // ---------- 대비 ----------
  function renderContrast() {
    var s = state;
    contrastList.innerHTML = THEME_ORDER.map(function (k) {
      var th = THEMES[k];
      var ratio = minContrast(s, th.bg);
      var inf = badgeInfo(ratio);
      return '<button type="button" class="contrast-row ' + (k === s.theme ? 'sel' : '') + '" data-theme="' + k + '">' +
        '<span class="cr-name"><span class="dot" style="background:' + th.bg + '"></span>' + th.name + (k === s.theme ? ' <small>(현재)</small>' : '') + '</span>' +
        '<span class="cr-ratio">' + ratio.toFixed(2) + ':1</span>' +
        '<span class="badge ' + inf[0] + '">' + inf[1] + '</span></button>';
    }).join('');
    if (s.style === 'holo') {
      autoFixBtn.disabled = true;
      autoFixBtn.textContent = '✨ 자동 보정 (홀로그래픽은 고정 색)';
      autoFixHint.textContent = '홀로그래픽은 고정 색이라 자동 보정 대상이 아니야.';
    } else {
      autoFixBtn.disabled = false;
      autoFixBtn.textContent = '✨ 자동 보정 — 대비 4.5:1 넘기기';
      autoFixHint.textContent = '고른 테마(' + THEMES[s.theme].name + ') 기준으로 밝기만 조정한 추천 색을 적용해. 그라데이션은 색 중 나쁜 쪽 기준이야.';
    }
  }

  function renderThemeCompare() {
    var s = state;
    var nick = esc(s.nickname || '닉네임');
    themeCompare.innerHTML = THEME_ORDER.map(function (k) {
      var th = THEMES[k];
      var ratio = minContrast(s, th.bg);
      var inf = badgeInfo(ratio);
      return '<button type="button" class="theme-compare-row theme-' + k + (k === s.theme ? ' sel' : '') + '" data-theme="' + k + '">' +
        '<span class="tc-meta">' + th.name + '<span class="badge ' + inf[0] + '">' + inf[1] + '</span><span class="tc-ratio">' + ratio.toFixed(2) + ':1</span></span>' +
        '<span class="tc-line"><span class="dc-avatar sm"></span><span class="role-text">' + nick + '</span><span class="tc-msg">rocks are really old</span></span>' +
        '</button>';
    }).join('');
    applyRoleStyles();
  }

  // ---------- 길이별 비교 ----------
  function measureLengthWidths() {
    Array.prototype.forEach.call(document.querySelectorAll('#lengthCompare .len-w'), function (el) {
      var row = el.closest('.length-row');
      var rt = row ? row.querySelector('.role-text') : null;
      if (!rt) return;
      var w = rt.getBoundingClientRect().width;
      el.textContent = w > 0 ? ('글자 폭 ' + Math.round(w) + 'px') : '—';
    });
  }
  function renderLengthCompare() {
    var s = state;
    lengthCompare.className = 'length-compare theme-' + s.theme;
    lengthCompare.innerHTML = LEN_ROWS.map(function (r) {
      return '<div class="length-row">' +
        '<div class="length-head"><b>' + r.label + '</b><span>' + Array.from(r.text).length + '자</span><span class="len-w">—</span></div>' +
        '<div class="length-line"><span class="dc-avatar sm"></span><span class="role-text">' + esc(r.text) + '</span></div>' +
        '</div>';
    }).join('');
    applyRoleStyles();
    var note;
    if (s.style === 'solid') note = '단색은 이름 길이와 상관없이 같은 색이야.';
    else if (s.style === 'holo') note = '홀로그래픽은 글자 폭 전체에 무지개가 펼쳐져서 이름이 길수록 색이 더 많이 보여.';
    else if (s.widthMode === 'fixed') note = '고정 폭 ' + s.fixedWidth + 'px 모드 — 이름 폭과 상관없이 왼쪽 ' + s.fixedWidth + 'px 구간에서 같은 색이 시작되고, 그 뒤는 끝 색(' + s.c2 + ')으로 이어져.';
    else note = '이름 길이에 맞춤 모드 — 이름이 길수록 그라데이션이 글자 폭 전체(' + s.pos1 + '%→' + s.pos2 + '%)에 늘어나서 같은 설정인데도 색 위치가 달라 보여.';
    lengthNote.textContent = note;
    requestAnimationFrame(measureLengthWidths);
  }

  // ---------- 프리셋 ----------
  function renderPresets() {
    var s = state;
    var cats = ['전체', '기본', '파스텔', '네온', '어두운'];
    presetCats.innerHTML = cats.map(function (c) {
      return '<button type="button" class="chip ' + (s.presetCat === c ? 'on' : '') + '" data-cat="' + c + '">' + c + '</button>';
    }).join('');
    randomBtn.disabled = false;
    randomBtn.textContent = '🎲 랜덤';
    if (s.style === 'solid') {
      var list = SOLID_PRESETS.filter(function (p) { return s.presetCat === '전체' || p.cat === s.presetCat; });
      presetGrid.innerHTML = list.map(function (p) {
        return '<button type="button" class="preset-btn" data-solid="' + p.color + '" title="' + esc(p.name + ' ' + p.color) + '">' +
          '<span class="preset-top"><span class="preset-dot" style="background:' + p.color + '"></span><span class="preset-name">' + esc(p.name) + '</span></span>' +
          '<span class="preset-code">' + p.color + '</span></button>';
      }).join('');
    } else {
      var glist = GRAD_PRESETS.filter(function (p) { return s.presetCat === '전체' || p.cat === s.presetCat; });
      presetGrid.innerHTML = (s.style === 'holo' ? '<p class="hint" style="grid-column:1/-1;margin:4px 0">홀로그래픽은 고정 색이야 — 색을 누르면 그라데이션으로 바뀌면서 적용돼.</p>' : '') + glist.map(function (p) {
        return '<button type="button" class="preset-btn" data-gc1="' + p.c1 + '" data-gc2="' + p.c2 + '" title="' + esc(p.name + ' ' + p.c1 + ' → ' + p.c2) + '">' +
          '<span class="preset-bar" style="background:linear-gradient(90deg, ' + p.c1 + ', ' + p.c2 + ')"></span>' +
          '<span class="preset-name">' + esc(p.name) + '</span>' +
          '<span class="preset-code">' + p.c1 + ' → ' + p.c2 + '</span></button>';
      }).join('');
    }
  }

  // ---------- 저장 목록 ----------
  function styleLabel(st) {
    return st === 'solid' ? '단색' : (st === 'holo' ? '홀로그래픽' : '그라데이션');
  }
  function describeCfg(cfg) {
    if (cfg.style === 'solid') return cfg.c1 + ' · 정수 ' + hexToInt(cfg.c1);
    if (cfg.style === 'holo') return '홀로그래픽 고정 색 (근사)' + (cfg.moving ? ' · 움직임' : '');
    var parts = [cfg.c1 + (cfg.midOn ? ' → ' + cfg.mid : '') + ' → ' + cfg.c2, cfg.pos1 + '%→' + cfg.pos2 + '%'];
    parts.push(cfg.widthMode === 'fixed' ? '고정 폭 ' + cfg.fixedWidth + 'px' : '이름 길이에 맞춤');
    if (cfg.moving) parts.push('움직임');
    return parts.join(' · ');
  }
  function renderSaved() {
    var list = loadSaved();
    if (!list.length) {
      savedList.innerHTML = '<p class="saved-empty">아직 저장한 색이 없어. ★ 이 색 저장을 눌러 저장해 봐.</p>';
      return;
    }
    var nick = esc(state.nickname || '닉네임');
    savedList.innerHTML = list.map(function (it) {
      var cfg = cfgOf(it);
      var json = JSON.stringify(cfg).replace(/'/g, '&#39;');
      var when = '';
      try { when = new Date(it.savedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { when = ''; }
      return '<div class="saved-item" data-id="' + it.id + '">' +
        '<div class="saved-swatch theme-dark"><span class="role-text saved-role" data-cfg="' + json + '">' + nick + '</span></div>' +
        '<div class="saved-info"><b>' + styleLabel(cfg.style) + '</b><span>' + esc(describeCfg(cfg)) + '</span><span>' + esc(when) + ' 저장</span></div>' +
        '<div class="saved-actions"><button type="button" class="btn primary" data-act="apply">적용</button><button type="button" class="btn ghost" data-act="del">삭제</button></div>' +
        '</div>';
    }).join('');
    applyRoleStyles();
  }

  // ---------- 복사 텍스트 ----------
  function cssCode() {
    var s = state;
    if (s.style === 'solid') return 'color: ' + s.c1 + ';';
    if (s.style === 'holo') {
      var n = HOLO_STOPS.length;
      var st = HOLO_STOPS.map(function (c, i) { return c + ' ' + Math.round(i / (n - 1) * 100) + '%'; }).join(', ');
      return 'background: linear-gradient(90deg, ' + st + ');\n-webkit-background-clip: text;\nbackground-clip: text;\ncolor: transparent;';
    }
    var stops = [s.c1 + ' ' + s.pos1 + '%'];
    if (s.midOn) stops.push(s.mid + ' ' + s.midPos + '%');
    stops.push(s.c2 + ' ' + s.pos2 + '%');
    if (s.widthMode === 'fixed') {
      return 'background: linear-gradient(90deg, ' + stops.join(', ') + '), ' + s.c2 + ';\n' +
        'background-size: ' + s.fixedWidth + 'px 100%, 100% 100%;\n' +
        'background-repeat: no-repeat;\n' +
        '-webkit-background-clip: text;\nbackground-clip: text;\ncolor: transparent;';
    }
    return 'background: linear-gradient(90deg, ' + stops.join(', ') + ');\n' +
      '-webkit-background-clip: text;\nbackground-clip: text;\ncolor: transparent;';
  }
  function hexText() {
    var s = state;
    if (s.style === 'solid') return s.c1;
    if (s.style === 'holo') return HOLO_STOPS.join(' ');
    return (s.midOn ? [s.c1, s.mid, s.c2] : [s.c1, s.c2]).join(' → ');
  }
  function intText() {
    var s = state;
    if (s.style === 'solid') return String(hexToInt(s.c1));
    if (s.style === 'holo') return '';
    return (s.midOn ? [s.c1, s.mid, s.c2] : [s.c1, s.c2]).map(hexToInt).join(' → ');
  }
  function bothText() {
    var s = state;
    if (s.style === 'solid') return s.c1;
    if (s.style === 'holo') return HOLO_STOPS.join(' ');
    return (s.midOn ? [s.c1, s.mid, s.c2] : [s.c1, s.c2]).join(' ');
  }
  function copyText(text, okMsg) {
    if (!text) { toast('복사할 값이 없어'); return; }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      toast(ok ? (okMsg || '복사했어!') : '복사에 실패했어');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || '복사했어!'); }, fallback);
    } else fallback();
  }

  // ---------- 자동 보정 ----------
  function adjustForContrast(hex, bg, target) {
    var rgb = hexToRgb(hex);
    var hsl = rgbToHsl(rgb[0], rgb[1], rgb[2]);
    var h = hsl[0], sat = hsl[1], l0 = hsl[2];
    var bgIsDark = relLum(bg) < 0.5;
    var result, i, mid;
    if (bgIsDark) {
      var lo = l0, hi = 1;
      for (i = 0; i < 30; i++) {
        mid = (lo + hi) / 2;
        if (contrastRatio(hslToHex(h, sat, mid), bg) >= target) hi = mid; else lo = mid;
      }
      result = hslToHex(h, sat, hi);
      var guard = 0;
      while (contrastRatio(result, bg) < target && guard < 80) { hi = Math.min(1, hi + 0.01); result = hslToHex(h, sat, hi); guard++; }
      if (contrastRatio(result, bg) < target) result = '#FFFFFF';
    } else {
      var lo2 = 0, hi2 = l0;
      for (i = 0; i < 30; i++) {
        mid = (lo2 + hi2) / 2;
        if (contrastRatio(hslToHex(h, sat, mid), bg) >= target) lo2 = mid; else hi2 = mid;
      }
      result = hslToHex(h, sat, lo2);
      var guard2 = 0;
      while (contrastRatio(result, bg) < target && guard2 < 80) { lo2 = Math.max(0, lo2 - 0.01); result = hslToHex(h, sat, lo2); guard2++; }
      if (contrastRatio(result, bg) < target) result = '#000000';
    }
    return result;
  }
  function autoFix() {
    var s = state;
    if (s.style === 'holo') { toast('홀로그래픽은 고정 색이라 자동 보정 대상이 아니야'); return; }
    var bg = THEMES[s.theme].bg;
    var keys = s.style === 'solid' ? ['c1'] : (s.midOn ? ['c1', 'mid', 'c2'] : ['c1', 'c2']);
    var changes = [];
    keys.forEach(function (k) {
      var orig = s[k];
      if (contrastRatio(orig, bg) >= 4.5) return;
      var fixed = adjustForContrast(orig, bg, 4.5);
      if (fixed !== orig) { s[k] = fixed; changes.push(orig + ' → ' + fixed); }
    });
    if (!changes.length) { toast('이미 대비 4.5:1 이상이라 보정할 게 없어 👍'); return; }
    renderColorSlots();
    renderOpts();
    refreshColors();
    saveState();
    toast('자동 보정: ' + changes.join(', '));
  }

  // ---------- 갱신 묶음 ----------
  function updateNickCount() {
    nickCount.textContent = Array.from(state.nickname).length + ' / 32';
  }
  function updateMini() {
    miniNick.textContent = state.nickname || '닉네임';
    applyRoleStyles();
  }
  function refreshColors() {
    updateBlackWarn();
    applyGlobals();
    applyRoleStyles();
    renderContrast();
    renderThemeCompare();
    renderLengthCompare();
    requestAnimationFrame(measureLengthWidths);
  }

  function refreshAll() {
    nickInput.value = state.nickname;
    roleInput.value = state.roleName;
    updateNickCount();
    renderThemes();
    renderScene();
    renderColorSlots();
    renderOpts();
    renderContrast();
    renderLengthCompare();
    renderPresets();
    renderSaved();
    updateMini();
    applyGlobals();
    applyRoleStyles();
  }

  // ---------- 이벤트: 장면/닉네임 ----------
  sceneTabs.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-scene]');
    if (!b) return;
    state.scene = b.getAttribute('data-scene');
    renderThemes();
    renderScene();
    saveState();
  });

  function onNickInput() {
    state.nickname = nickInput.value.slice(0, 32);
    updateNickCount();
    renderScene();
    renderThemeCompare();
    lengthCompare.className = 'length-compare theme-' + state.theme;
    var savedNicks = savedList.querySelectorAll('.saved-swatch .role-text');
    Array.prototype.forEach.call(savedNicks, function (el) { el.textContent = state.nickname || '닉네임'; });
    miniNick.textContent = state.nickname || '닉네임';
    applyRoleStyles();
    saveState();
  }
  nickInput.addEventListener('input', onNickInput);
  roleInput.addEventListener('input', function () {
    state.roleName = roleInput.value.slice(0, 32);
    renderScene();
    saveState();
  });
  document.getElementById('lenChips').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-len]');
    if (!b) return;
    var text = LEN_TEXTS[b.getAttribute('data-len')] || '';
    state.nickname = text.slice(0, 32);
    nickInput.value = state.nickname;
    onNickInput();
    toast('닉네임 ' + Array.from(state.nickname).length + '자로 바꿨어');
  });

  // ---------- 이벤트: 스타일 ----------
  document.getElementById('styleSeg').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-style]');
    if (!b) return;
    var st = b.getAttribute('data-style');
    if (state.style === st) return;
    state.style = st;
    if (st === 'holo') state.moving = state.moving; // 유지
    renderColorSlots();
    renderOpts();
    renderPresets();
    refreshColors();
    saveState();
  });

  // 색 슬롯 (위임)
  function leaveHoloForColorEdit() {
    if (state.style !== 'holo') return false;
    state.style = 'gradient';
    renderOpts();
    renderPresets();
    return true;
  }
  colorSlots.addEventListener('input', function (e) {
    var slot = e.target.closest('.color-slot');
    if (!slot) return;
    var key = slot.getAttribute('data-key');
    leaveHoloForColorEdit();
    if (e.target.classList.contains('swatch-input')) {
      var v = normHex(e.target.value);
      if (!v) return;
      state[key] = v;
      var hx = slot.querySelector('.hex-input');
      if (hx) { hx.value = v; hx.classList.remove('invalid'); }
      var err = slot.querySelector('.slot-err'); if (err) err.classList.remove('show');
      var c = hexToRgb(v);
      var meta = slot.querySelector('.slot-meta');
      if (meta) meta.textContent = 'RGB ' + c[0] + ', ' + c[1] + ', ' + c[2] + ' · 정수 ' + hexToInt(v);
      refreshColors();
      saveState();
    } else if (e.target.classList.contains('hex-input')) {
      var nv = normHex(e.target.value);
      var errEl = slot.querySelector('.slot-err');
      if (nv) {
        state[key] = nv;
        e.target.classList.remove('invalid');
        if (errEl) errEl.classList.remove('show');
        var sw = slot.querySelector('.swatch-input');
        if (sw) sw.value = nv.toLowerCase();
        var cc = hexToRgb(nv);
        var m = slot.querySelector('.slot-meta');
        if (m) m.textContent = 'RGB ' + cc[0] + ', ' + cc[1] + ', ' + cc[2] + ' · 정수 ' + hexToInt(nv);
        refreshColors();
        saveState();
      } else {
        e.target.classList.add('invalid');
        if (errEl) errEl.classList.add('show');
      }
    }
  });
  colorSlots.addEventListener('change', function (e) {
    if (!e.target.classList.contains('hex-input')) return;
    var slot = e.target.closest('.color-slot');
    var key = slot.getAttribute('data-key');
    leaveHoloForColorEdit();
    var nv = normHex(e.target.value);
    if (nv) { state[key] = nv; e.target.value = nv; e.target.classList.remove('invalid'); var err = slot.querySelector('.slot-err'); if (err) err.classList.remove('show'); }
    else { e.target.value = state[key]; e.target.classList.remove('invalid'); var err2 = slot.querySelector('.slot-err'); if (err2) err2.classList.remove('show'); }
  });
  colorSlots.addEventListener('click', function (e) {
    var b = e.target.closest('.copy-dec');
    if (!b) return;
    var key = b.getAttribute('data-key');
    copyText(String(hexToInt(state[key])), '10진수 ' + hexToInt(state[key]) + ' 복사했어!');
  });

  // 색깔 바로 찍기
  palTargetSeg.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-palkey]');
    if (!b) return;
    palTargetKey = b.getAttribute('data-palkey');
    renderPalette();
  });
  palGrid.addEventListener('click', function (e) {
    var b = e.target.closest('.pal-sw');
    if (!b) return;
    var col = b.getAttribute('data-color');
    var key = state.style === 'solid' ? 'c1' : palTargetKey;
    leaveHoloForColorEdit();
    state[key] = col;
    renderColorSlots();
    refreshColors();
    saveState();
    toast('색 ' + (key === 'c1' ? '1' : '2') + ' → ' + col);
  });

  // 그라데이션 옵션
  function syncPositions() {
    pos1Range.value = state.pos1; pos2Range.value = state.pos2;
    pos1Val.textContent = state.pos1 + '%'; pos2Val.textContent = state.pos2 + '%';
    posVal.textContent = state.pos1 + '% → ' + state.pos2 + '%';
    midPosRange.min = state.pos1; midPosRange.max = state.pos2;
    midPosRange.value = state.midPos; midPosVal.textContent = state.midPos + '%';
  }
  pos1Range.addEventListener('input', function () {
    var v = Math.round(+pos1Range.value);
    state.pos1 = Math.min(v, state.pos2);
    state.midPos = Math.max(state.pos1, Math.min(state.pos2, state.midPos));
    syncPositions();
    refreshColors();
    saveState();
  });
  pos2Range.addEventListener('input', function () {
    var v = Math.round(+pos2Range.value);
    state.pos2 = Math.max(v, state.pos1);
    state.midPos = Math.max(state.pos1, Math.min(state.pos2, state.midPos));
    syncPositions();
    refreshColors();
    saveState();
  });
  midPosRange.addEventListener('input', function () {
    var v = Math.round(+midPosRange.value);
    state.midPos = Math.max(state.pos1, Math.min(state.pos2, v));
    midPosRange.value = state.midPos;
    midPosVal.textContent = state.midPos + '%';
    refreshColors();
    saveState();
  });
  fixedWidthRange.addEventListener('input', function () {
    state.fixedWidth = Math.max(60, Math.min(400, Math.round(+fixedWidthRange.value / 10) * 10));
    fixedWidthRange.value = state.fixedWidth;
    fixedWidthVal.textContent = state.fixedWidth + 'px';
    Array.prototype.forEach.call(document.querySelectorAll('#fixedChips .chip'), function (c) {
      c.classList.toggle('on', +c.getAttribute('data-w') === state.fixedWidth);
    });
    refreshColors();
    saveState();
  });
  document.getElementById('fixedChips').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-w]');
    if (!b) return;
    state.fixedWidth = +b.getAttribute('data-w');
    renderOpts();
    refreshColors();
    saveState();
  });
  document.getElementById('widthSeg').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-mode]');
    if (!b) return;
    state.widthMode = b.getAttribute('data-mode');
    renderOpts();
    refreshColors();
    saveState();
  });
  midOn.addEventListener('change', function () {
    state.midOn = midOn.checked;
    state.midPos = Math.max(state.pos1, Math.min(state.pos2, state.midPos));
    renderColorSlots();
    renderOpts();
    refreshColors();
    saveState();
  });
  movingChk.addEventListener('change', function () {
    state.moving = movingChk.checked;
    refreshColors();
    saveState();
    if (state.moving) toast('움직임 켜짐 — 천천히 흘러가');
  });

  // ---------- 이벤트: 테마 ----------
  function setTheme(k) {
    if (!THEMES[k] || state.theme === k) return;
    state.theme = k;
    renderThemes();
    applyGlobals();
    renderContrast();
    renderThemeCompare();
    renderLengthCompare();
    saveState();
  }
  document.getElementById('themeGrid').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-theme]');
    if (b) setTheme(b.getAttribute('data-theme'));
  });
  contrastList.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-theme]');
    if (b) setTheme(b.getAttribute('data-theme'));
  });
  themeCompare.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-theme]');
    if (b) setTheme(b.getAttribute('data-theme'));
  });
  autoFixBtn.addEventListener('click', autoFix);

  // ---------- 이벤트: 프리셋 ----------
  presetCats.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-cat]');
    if (!b) return;
    state.presetCat = b.getAttribute('data-cat');
    renderPresets();
    saveState();
  });
  presetGrid.addEventListener('click', function (e) {
    var b = e.target.closest('.preset-btn');
    if (!b) return;
    leaveHoloForColorEdit();
    if (b.hasAttribute('data-solid')) {
      state.c1 = b.getAttribute('data-solid');
      renderColorSlots();
      refreshColors();
      saveState();
      toast('프리셋 적용: ' + (b.querySelector('.preset-name') || {}).textContent);
    } else {
      state.c1 = b.getAttribute('data-gc1');
      state.c2 = b.getAttribute('data-gc2');
      state.pos1 = 0; state.pos2 = 100;
      if (state.midOn) state.midPos = 50;
      renderColorSlots();
      renderOpts();
      refreshColors();
      saveState();
      toast('프리셋 적용: ' + (b.querySelector('.preset-name') || {}).textContent);
    }
  });
  randomBtn.addEventListener('click', function () {
    leaveHoloForColorEdit();
    if (state.style === 'solid') {
      var p = SOLID_PRESETS[Math.floor(Math.random() * SOLID_PRESETS.length)];
      state.c1 = p.color;
      renderColorSlots();
      refreshColors();
      saveState();
      toast('🎲 ' + p.name + ' ' + p.color);
    } else {
      var g = GRAD_PRESETS[Math.floor(Math.random() * GRAD_PRESETS.length)];
      var guard = 0;
      while (state.c1 === g.c1 && state.c2 === g.c2 && guard < 10) { g = GRAD_PRESETS[Math.floor(Math.random() * GRAD_PRESETS.length)]; guard++; }
      state.c1 = g.c1; state.c2 = g.c2; state.pos1 = 0; state.pos2 = 100;
      if (state.midOn) state.midPos = 50;
      renderColorSlots();
      renderOpts();
      refreshColors();
      saveState();
      toast('🎲 ' + g.name);
    }
  });

  // ---------- 이벤트: 복사 ----------
  Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function (btn) {
    btn.addEventListener('click', function () {
      var kind = btn.getAttribute('data-copy');
      if (kind === 'hex') copyText(hexText(), 'HEX 복사했어!');
      else if (kind === 'int') {
        var t = intText();
        if (!t) { toast('홀로그래픽은 고정 색이라 정수 값이 없어'); return; }
        copyText(t, '10진수 복사했어!');
      }
      else if (kind === 'css') copyText(cssCode(), 'CSS 복사했어!');
      else if (kind === 'both') {
        if (state.style === 'solid') { copyText(state.c1, 'HEX 복사했어!'); return; }
        copyText(bothText(), '색 한 번에 복사했어!');
      }
    });
  });

  // ---------- 이벤트: 저장 / PNG ----------
  document.getElementById('saveBtn').addEventListener('click', function () {
    var list = loadSaved();
    var cfg = cfgOf(state);
    cfg.id = Date.now();
    cfg.savedAt = new Date().toISOString();
    list.unshift(cfg);
    if (list.length > 40) list.length = 40;
    storeSaved(list);
    renderSaved();
    toast('★ 저장했어!');
  });
  savedList.addEventListener('click', function (e) {
    var item = e.target.closest('.saved-item');
    if (!item) return;
    var id = +item.getAttribute('data-id');
    var list = loadSaved();
    var idx = -1;
    for (var i = 0; i < list.length; i++) if (+list[i].id === id) { idx = i; break; }
    if (idx < 0) return;
    var act = e.target.closest('[data-act]');
    if (!act) return;
    if (act.getAttribute('data-act') === 'del') {
      list.splice(idx, 1);
      storeSaved(list);
      renderSaved();
      toast('삭제했어');
    } else if (act.getAttribute('data-act') === 'apply') {
      var cfg = cfgOf(list[idx]);
      Object.keys(cfg).forEach(function (k) { state[k] = cfg[k]; });
      if (state.pos1 > state.pos2) { var t = state.pos1; state.pos1 = state.pos2; state.pos2 = t; }
      state.midPos = Math.max(state.pos1, Math.min(state.pos2, state.midPos));
      refreshAll();
      saveState();
      toast('저장한 색을 적용했어');
    }
  });

  // ---------- PNG 내보내기 ----------
  function fitEllipsis(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    var ell = '…';
    var lo = 0, hi = text.length;
    while (lo < hi) {
      var mid = Math.ceil((lo + hi) / 2);
      if (ctx.measureText(text.slice(0, mid) + ell).width <= maxW) lo = mid; else hi = mid - 1;
    }
    return text.slice(0, Math.max(0, lo)) + ell;
  }
  function canvasGradientFill(ctx, cfg, x, y, w, h, fontPx) {
    if (cfg.style === 'solid') return cfg.c1;
    var stops, fallback, angDeg;
    if (cfg.style === 'holo') {
      var n = HOLO_STOPS.length;
      stops = HOLO_STOPS.map(function (c, i) { return [i / (n - 1), c]; });
      fallback = HOLO_STOPS[n - 1];
      angDeg = 90;
    } else {
      stops = [[cfg.pos1 / 100, cfg.c1]];
      if (cfg.midOn) stops.push([cfg.midPos / 100, cfg.mid]);
      stops.push([cfg.pos2 / 100, cfg.c2]);
      fallback = cfg.c2;
      angDeg = 90;
    }
    var boxW = w;
    if (cfg.style === 'gradient' && cfg.widthMode === 'fixed') boxW = Math.max(8, cfg.fixedWidth * (fontPx / 16));
    var rad = angDeg * Math.PI / 180;
    var vx = Math.sin(rad), vy = -Math.cos(rad);
    var L = Math.abs(boxW * vx) + Math.abs(h * vy);
    var cx = x + boxW / 2, cy = y + h / 2;
    var g = ctx.createLinearGradient(cx - vx * L / 2, cy - vy * L / 2, cx + vx * L / 2, cy + vy * L / 2);
    stops.forEach(function (st) { g.addColorStop(Math.max(0, Math.min(1, st[0])), st[1]); });
    return g;
  }
  function drawAvatar2d(ctx, x, y, d) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = '#5865F2'; ctx.fill(); ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(x + d * 0.5, y + d * 0.4, d * 0.155, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + d * 0.5, y + d * 1.02, d * 0.36, d * 0.30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function exportPng() {
    var s = state;
    var th = THEMES[s.theme];
    var W = 1080, H = 420;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    // 헤더
    ctx.fillStyle = th.muted; ctx.font = '600 26px ' + FONT; ctx.fillText('#', 56, 62);
    ctx.fillStyle = th.strong; ctx.fillText('일반', 84, 62);
    ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(56, 88); ctx.lineTo(W - 56, 88); ctx.stroke();
    // 아바타
    drawAvatar2d(ctx, 56, 126, 92);
    // 닉네임
    var nick = s.nickname || '닉네임';
    var timeStr = '오늘 오후 7:38';
    ctx.font = '500 26px ' + FONT; ctx.fillStyle = th.muted;
    var timeW = ctx.measureText(timeStr).width;
    var fontPx = 46;
    ctx.font = '700 ' + fontPx + 'px ' + FONT;
    var maxNickW = W - 168 - 56 - timeW - 24;
    var shown = fitEllipsis(ctx, nick, maxNickW);
    var tw = ctx.measureText(shown).width;
    var base = 188;
    var boxY = base - fontPx * 0.86, boxH = fontPx * 1.14;
    ctx.fillStyle = canvasGradientFill(ctx, s, 168, boxY, tw, boxH, fontPx);
    ctx.fillText(shown, 168, base);
    // 시간
    ctx.font = '500 26px ' + FONT; ctx.fillStyle = th.muted;
    ctx.fillText(timeStr, Math.min(168 + tw + 18, W - 56 - timeW), base - 8);
    // 본문
    ctx.font = '400 34px ' + FONT; ctx.fillStyle = th.text;
    ctx.fillText('rocks are really old', 168, base + 72);
    // 아래 정보
    ctx.font = '500 22px ' + FONT; ctx.fillStyle = th.muted;
    var hexLabel;
    if (s.style === 'solid') hexLabel = 'HEX ' + s.c1 + '  ·  정수 ' + hexToInt(s.c1);
    else if (s.style === 'holo') hexLabel = '홀로그래픽 (고정 색 근사)';
    else {
      hexLabel = 'HEX ' + s.c1 + (s.midOn ? ' → ' + s.mid : '') + ' → ' + s.c2 +
        (s.widthMode === 'fixed' ? '  ·  고정 폭 ' + s.fixedWidth + 'px' : '  ·  이름 길이에 맞춤');
    }
    ctx.fillText(hexLabel, 56, H - 44);
    ctx.textAlign = 'right';
    ctx.fillText('디스코드 꾸미기 도구 · 미리보기', W - 56, H - 44);
    ctx.textAlign = 'left';
    canvasBlob(c).then(function (blob) {
      if (!blob) { toast('PNG를 만들지 못했어'); return; }
      downloadBlob(blob, 'role-color-preview.png');
      toast('PNG로 저장했어 🖼');
    });
  }
  document.getElementById('pngBtn').addEventListener('click', exportPng);

  // ---------- 미니 바 ----------
  miniBar.addEventListener('click', function () {
    var card = document.querySelector('.preview-card');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      var vis = entries[0].isIntersecting;
      miniBar.classList.toggle('show', !vis);
    }, { threshold: 0.15 });
    io.observe(document.querySelector('.preview-card'));
  }

  // ---------- 탭 전환 알림 ----------
  window.addEventListener('dcdeco:tab', function (e) {
    if (e.detail && e.detail.tab === 'color') {
      requestAnimationFrame(measureLengthWidths);
    }
  });

  // ---------- 시작 ----------
  loadState();
  refreshAll();
  if (typeof window.decoColorReady === 'function') window.decoColorReady();
  window.__colorState = function () { return state; };
})();
