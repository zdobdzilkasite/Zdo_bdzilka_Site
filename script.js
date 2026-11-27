/* =========================================================
   ЗДО «Бджілка» — логіка сайту (спільна для index.html і video.html)
   Звичайному редактору цей файл змінювати НЕ потрібно.
   Усі відео додаються у файл videos.txt (див. TUTORIAL.md).
   ========================================================= */
(function () {
  'use strict';

  /* ---------- Налаштування ---------- */
  var CONFIG = {
    videosFile: 'videos.txt',  // назва файлу зі списком відео
    latestCount: 9,            // скільки останніх виступів показувати на головній
    relatedCount: 3            // скільки «інших виступів» показувати під плеєром
  };
  var STORAGE_KEY = 'bdzhilka:listUrl';

  /* ---------- Іконки (SVG) ---------- */
  var ICONS = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
    bee: '<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="22" cy="20" rx="11" ry="8" fill="#fff" stroke="#3A2C1E" stroke-width="2.5" transform="rotate(-25 22 20)"/><ellipse cx="40" cy="19" rx="11" ry="8" fill="#fff" stroke="#3A2C1E" stroke-width="2.5" transform="rotate(25 40 19)"/><ellipse cx="32" cy="38" rx="17" ry="14" fill="#F6B800" stroke="#3A2C1E" stroke-width="2.5"/><path d="M25 26.5v23M33 24.5v27M41 27v22" stroke="#3A2C1E" stroke-width="4" stroke-linecap="round"/><circle cx="49" cy="35" r="2" fill="#3A2C1E"/></svg>'
  };

  /* ---------- Дати ---------- */
  var MONTH_STEMS = [
    ['січ', 0], ['лют', 1], ['берез', 2], ['квіт', 3], ['трав', 4], ['черв', 5],
    ['лип', 6], ['серп', 7], ['верес', 8], ['жовт', 9], ['листоп', 10], ['груд', 11]
  ];
  var MONTHS_GEN = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
    'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function toISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fromISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    return m ? makeDate(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function makeDate(y, m, d) {
    var dt = new Date(y, m, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m || dt.getDate() !== d) return null; // напр. 31 лютого
    return dt;
  }
  // Якщо рік не вказано: беремо поточний; якщо така дата ще не настала — минулий рік
  function guessYear(m, d) {
    var t = today(), y = t.getFullYear();
    var dt = makeDate(y, m, d);
    if (dt && dt > t) dt = makeDate(y - 1, m, d);
    return dt;
  }
  function monthFromWord(word) {
    var w = word.toLowerCase().replace(/[.'’ʼ]/g, '');
    for (var i = 0; i < MONTH_STEMS.length; i++) {
      if (w.indexOf(MONTH_STEMS[i][0]) === 0) return MONTH_STEMS[i][1];
    }
    return -1;
  }
  /**
   * Розуміє: 2026-10-31, 2026.10.31, 31.10.2026, 31/10/2026, 31.10,
   *          «31 жовтня 2026», «31 жовтня 2026 р.», «31 жовтня», «31 жовт.»
   */
  function parseDate(raw) {
    if (!raw) return null;
    var s = String(raw).trim().toLowerCase()
      .replace(/(\d)\s*(р\.?|року|рік)$/, '$1')
      .replace(/\s+/g, ' ');
    var m;
    if ((m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/.exec(s))) return makeDate(+m[1], +m[2] - 1, +m[3]);
    if ((m = /^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/.exec(s))) return makeDate(+m[3], +m[2] - 1, +m[1]);
    if ((m = /^(\d{1,2})[./](\d{1,2})$/.exec(s))) return guessYear(+m[2] - 1, +m[1]);
    if ((m = /^(\d{1,2})\s+([^\s\d]+)(?:\s+(\d{4}))?$/.exec(s))) {
      var month = monthFromWord(m[2]);
      if (month < 0) return null;
      return m[3] ? makeDate(+m[3], month, +m[1]) : guessYear(month, +m[1]);
    }
    return null;
  }
  function formatDate(d) {
    return d ? d.getDate() + ' ' + MONTHS_GEN[d.getMonth()] + ' ' + d.getFullYear() + ' р.' : 'Дату не вказано';
  }

  /* ---------- YouTube ---------- */
  var ID_RE = /^[A-Za-z0-9_-]{11}$/;
  function parseYouTubeId(raw) {
    var s = String(raw || '').trim();
    if (!s) return null;
    if (ID_RE.test(s)) return s;
    try {
      var u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
      var host = u.hostname.replace(/^(www\.|m\.|music\.)/, '');
      var id = null;
      if (host === 'youtu.be') {
        id = u.pathname.split('/')[1];
      } else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
        id = u.searchParams.get('v');
        if (!id) {
          var p = u.pathname.split('/').filter(Boolean);
          if (['embed', 'shorts', 'live', 'v'].indexOf(p[0]) !== -1) id = p[1];
        }
      }
      if (id && ID_RE.test(id)) return id;
    } catch (e) { /* не посилання */ }
    return null;
  }
  function thumbUrl(id, quality) { return 'https://img.youtube.com/vi/' + id + '/' + (quality || 'hqdefault') + '.jpg'; }

  /* ---------- Читання videos.txt ---------- */
  function parseVideos(text) {
    var videos = [], warnings = [];
    var lines = text.replace(/^﻿/, '').split(/\r?\n/);
    lines.forEach(function (line, i) {
      var t = line.trim();
      if (!t || t.charAt(0) === '#' || t.indexOf('//') === 0) return; // порожні рядки та коментарі
      var parts = t.split('|').map(function (p) { return p.trim(); });
      var n = i + 1;
      if (parts.length < 3) {
        warnings.push('Рядок ' + n + ': потрібно щонайменше 3 частини через «|» (назва | дата | посилання).');
        return;
      }
      var title = parts[0], dateRaw = parts[1], linkRaw = parts[2];
      var id = parseYouTubeId(linkRaw);
      if (!id) {
        warnings.push('Рядок ' + n + ' («' + title + '»): не вдалося розпізнати посилання YouTube — «' + linkRaw + '».');
        return;
      }
      var date = parseDate(dateRaw);
      if (!date && dateRaw) warnings.push('Рядок ' + n + ' («' + title + '»): не вдалося розпізнати дату «' + dateRaw + '». Виступ показано без дати.');
      var tags = (parts[4] || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      videos.push({
        id: id,
        title: title || 'Без назви',
        date: date,
        dateLabel: formatDate(date),
        group: parts[3] || '',
        tags: tags,
        order: videos.length
      });
    });
    return { videos: videos, warnings: warnings };
  }

  function loadVideos() {
    return fetch(CONFIG.videosFile, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) { var err = new Error('HTTP ' + r.status); err.status = r.status; throw err; }
      return r.text();
    }).then(parseVideos);
  }

  /* ---------- Допоміжне ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) { return String(s).toLowerCase().replace(/ё/g, 'е').replace(/['’ʼ`]/g, '').replace(/\s+/g, ' ').trim(); }
  function storageGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function storageSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* ігноруємо */ } }

  // Запасні зображення, якщо logo.png або main_photo.png ще не додані
  function setupImageFallbacks() {
    document.querySelectorAll('img[data-fallback]').forEach(function (img) {
      var target = document.getElementById(img.getAttribute('data-fallback'));
      function fail() { img.hidden = true; if (target) target.removeAttribute('hidden'); }
      if (img.complete && img.naturalWidth === 0) fail();
      else img.addEventListener('error', fail);
    });
  }

  function errorNotice(err) {
    if (location.protocol === 'file:') {
      return '<div class="notice error" role="alert"><h3>Сайт відкрито як файл — список відео не завантажився</h3>' +
        '<p>Браузер з міркувань безпеки не дозволяє сторінці читати <code>videos.txt</code>, коли її відкрито подвійним кліком (адреса починається з <code>file://</code>).</p>' +
        '<p><b>Що зробити:</b></p>' +
        '<p>1) Завантажте файли на GitHub Pages — там усе працює автоматично;</p>' +
        '<p>2) або запустіть локальний сервер у папці з сайтом і відкрийте <code>http://localhost:8000</code>:</p>' +
        '<pre>python -m http.server 8000</pre>' +
        '<p>Детальніше — у файлі <code>TUTORIAL.md</code>.</p></div>';
    }
    if (err && err.status === 404) {
      return '<div class="notice error" role="alert"><h3>Файл videos.txt не знайдено</h3>' +
        '<p>Переконайтеся, що файл <code>videos.txt</code> лежить у тій самій папці, що й <code>index.html</code>, і назва написана саме так (малими латинськими літерами).</p></div>';
    }
    return '<div class="notice error" role="alert"><h3>Не вдалося завантажити список відео</h3>' +
      '<p>Перевірте інтернет-з’єднання та оновіть сторінку.</p></div>';
  }

  function warningsHtml(warnings) {
    if (!warnings.length) return '';
    return '<details class="warnings"><summary>У файлі videos.txt є рядки з помилками (' + warnings.length + ')</summary><ul>' +
      warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></details>';
  }

  function cardHtml(v) {
    var badges = '';
    if (v.group || v.tags.length) {
      badges = '<div class="badges">' +
        (v.group ? '<span class="badge">' + esc(v.group) + '</span>' : '') +
        v.tags.map(function (t) { return '<span class="badge tag">#' + esc(t) + '</span>'; }).join('') + '</div>';
    }
    return '<a class="card" href="video.html?v=' + encodeURIComponent(v.id) + '" aria-label="Переглянути: ' + esc(v.title) + '">' +
      '<div class="thumb"><img loading="lazy" alt="" data-yt="' + v.id + '" src="' + thumbUrl(v.id) + '">' +
      '<div class="thumb-fallback" hidden></div>' +
      '<span class="play-badge">' + ICONS.play + '</span></div>' +
      '<div class="card-body"><h3 class="card-title">' + esc(v.title) + '</h3>' +
      '<div class="card-date">' + ICONS.calendar + '<span>' + esc(v.dateLabel) + '</span></div>' + badges + '</div></a>';
  }

  // Обкладинки: якщо hqdefault немає — пробуємо mqdefault, потім показуємо бджілку
  function wireThumbs(root) {
    root.querySelectorAll('img[data-yt]').forEach(function (img) {
      var tries = ['mqdefault'];
      function fallback() {
        var next = tries.shift();
        if (next) { img.src = thumbUrl(img.getAttribute('data-yt'), next); return; }
        img.hidden = true;
        var fb = img.parentNode.querySelector('.thumb-fallback');
        if (fb) fb.hidden = false;
      }
      img.addEventListener('error', fallback);
      // YouTube для неіснуючих відео віддає сіру заглушку 120×90
      img.addEventListener('load', function () { if (img.naturalWidth <= 120) fallback(); });
    });
  }

  function sortVideos(list, mode) {
    var arr = list.slice();
    var time = function (v) { return v.date ? v.date.getTime() : null; };
    arr.sort(function (a, b) {
      if (mode === 'title') return a.title.localeCompare(b.title, 'uk');
      var ta = time(a), tb = time(b);
      if (ta === null && tb === null) return a.order - b.order;
      if (ta === null) return 1;   // без дати — в кінці
      if (tb === null) return -1;
      return mode === 'old' ? ta - tb : tb - ta;
    });
    return arr;
  }

  /* =========================================================
     ГОЛОВНА СТОРІНКА
     ========================================================= */
  function initIndex() {
    var els = {
      q: $('#q'), date: $('#f-date'), from: $('#f-from'), to: $('#f-to'),
      sort: $('#f-sort'), group: $('#f-group'), groupField: $('#group-field'),
      reset: $('#reset'), presets: $('#presets'), grid: $('#grid'),
      info: $('#results-info'), more: $('#more'), messages: $('#messages'), filters: $('#filters')
    };
    var all = [], showAll = false, preset = '';

    // Швидкі пресети
    function presetRange(key) {
      var t = today(), y = t.getFullYear(), m = t.getMonth();
      switch (key) {
        case '7d': return [addDays(t, -6), t];
        case '30d': return [addDays(t, -29), t];
        case 'year': return [new Date(y, 0, 1), new Date(y, 11, 31)];
        case 'season': {
          // Зима: груд–лют, Весна: бер–трав, Літо: черв–серп, Осінь: вер–лист
          var s;
          if (m === 11) s = new Date(y, 11, 1);          // грудень → зима цього року
          else if (m <= 1) s = new Date(y - 1, 11, 1);   // січень, лютий → зима, що почалась торік
          else s = new Date(y, m - ((m - 2) % 3), 1);    // березень / червень / вересень
          return [s, new Date(s.getFullYear(), s.getMonth() + 3, 0)];
        }
        case 'school': {
          var sy2 = m >= 8 ? y : y - 1;
          return [new Date(sy2, 8, 1), new Date(sy2 + 1, 7, 31)];
        }
      }
      return null;
    }

    function readState() {
      return {
        q: els.q.value.trim(), date: els.date.value, from: els.from.value, to: els.to.value,
        sort: els.sort.value, group: els.group.value, preset: preset
      };
    }
    function isFiltering(s) { return !!(s.q || s.date || s.from || s.to || s.group); }

    function syncUrl(s) {
      var p = new URLSearchParams();
      ['q', 'date', 'from', 'to', 'group', 'preset'].forEach(function (k) { if (s[k]) p.set(k, s[k]); });
      if (s.sort && s.sort !== 'new') p.set('sort', s.sort);
      if (showAll) p.set('all', '1');
      var qs = p.toString();
      var url = location.pathname + (qs ? '?' + qs : '');
      try { history.replaceState(null, '', url + location.hash); } catch (e) { /* ігноруємо */ }
      storageSet(STORAGE_KEY, url);
    }

    function setPresetButtons() {
      els.presets.querySelectorAll('[data-preset]').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-preset') === preset));
      });
    }

    function render() {
      var s = readState();
      var filtering = isFiltering(s);
      var words = norm(s.q).split(' ').filter(Boolean);
      var exact = fromISO(s.date), from = fromISO(s.from), to = fromISO(s.to);
      if (from && to && from > to) { var tmp = from; from = to; to = tmp; } // якщо переплутали місцями

      var list = all.filter(function (v) {
        if (words.length) {
          var hay = norm([v.title, v.group, v.tags.join(' '), v.dateLabel].join(' '));
          for (var i = 0; i < words.length; i++) if (hay.indexOf(words[i]) === -1) return false;
        }
        if (s.group && v.group !== s.group) return false;
        if (exact) return !!v.date && v.date.getTime() === exact.getTime();
        if (from && (!v.date || v.date < from)) return false;
        if (to && (!v.date || v.date > to)) return false;
        return true;
      });
      list = sortVideos(list, s.sort);

      var shown = list;
      var limited = !filtering && !showAll && list.length > CONFIG.latestCount;
      if (limited) shown = list.slice(0, CONFIG.latestCount);

      if (!all.length) {
        els.info.textContent = '';
        els.grid.innerHTML = '<div class="empty" style="grid-column:1/-1">' + ICONS.bee +
          '<strong>Поки що відео немає</strong>Додайте перший виступ у файл videos.txt.</div>';
      } else if (!list.length) {
        els.info.textContent = 'Нічого не знайдено';
        els.grid.innerHTML = '<div class="empty" style="grid-column:1/-1">' + ICONS.bee +
          '<strong>Виступів за цими умовами не знайдено</strong>Спробуйте змінити запит або натисніть «Скинути».</div>';
      } else {
        if (filtering) els.info.textContent = 'Знайдено виступів: ' + list.length;
        else if (limited) els.info.textContent = 'Останні виступи (' + shown.length + ' з ' + list.length + ')';
        else els.info.textContent = 'Усі виступи: ' + list.length;
        els.grid.innerHTML = shown.map(cardHtml).join('');
        wireThumbs(els.grid);
      }
      els.more.hidden = !limited;
      els.more.textContent = 'Показати всі виступи (' + list.length + ')';
      setPresetButtons();
      syncUrl(s);
    }

    // Події
    var timer;
    els.q.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(render, 150); });
    els.date.addEventListener('change', function () {
      if (els.date.value) { els.from.value = ''; els.to.value = ''; preset = ''; }
      render();
    });
    [els.from, els.to].forEach(function (el) {
      el.addEventListener('change', function () { preset = ''; if (el.value) els.date.value = ''; render(); });
    });
    els.sort.addEventListener('change', render);
    els.group.addEventListener('change', render);
    els.presets.addEventListener('click', function (e) {
      var b = e.target.closest('[data-preset]');
      if (!b) return;
      var key = b.getAttribute('data-preset');
      if (preset === key || key === 'all') { // повторний клік вимикає пресет
        preset = ''; els.from.value = ''; els.to.value = '';
      } else {
        var r = presetRange(key);
        preset = key; els.date.value = '';
        els.from.value = toISO(r[0]); els.to.value = toISO(r[1]);
      }
      render();
    });
    els.reset.addEventListener('click', function () {
      els.q.value = ''; els.date.value = ''; els.from.value = ''; els.to.value = '';
      els.sort.value = 'new'; els.group.value = ''; preset = ''; showAll = false;
      render();
    });
    els.more.addEventListener('click', function () { showAll = true; render(); });
    els.filters.addEventListener('submit', function (e) { e.preventDefault(); render(); });

    // Відновлюємо фільтри з адреси сторінки (щоб «Назад до списку» повертав той самий пошук)
    function restoreFromUrl() {
      var p = new URLSearchParams(location.search);
      els.q.value = p.get('q') || '';
      els.date.value = p.get('date') || '';
      els.from.value = p.get('from') || '';
      els.to.value = p.get('to') || '';
      if (p.get('sort')) els.sort.value = p.get('sort');
      showAll = p.get('all') === '1';
      preset = p.get('preset') || '';
      if (preset && presetRange(preset)) { // перераховуємо пресет на сьогоднішню дату
        var r = presetRange(preset);
        els.from.value = toISO(r[0]); els.to.value = toISO(r[1]);
      } else preset = '';
      return p.get('group') || '';
    }
    var wantedGroup = restoreFromUrl();

    els.grid.innerHTML = new Array(6).join('<div class="skeleton"></div>');

    loadVideos().then(function (res) {
      all = res.videos;
      els.messages.innerHTML = warningsHtml(res.warnings);
      var groups = [];
      all.forEach(function (v) { if (v.group && groups.indexOf(v.group) === -1) groups.push(v.group); });
      groups.sort(function (a, b) { return a.localeCompare(b, 'uk'); });
      if (groups.length) {
        els.group.innerHTML = '<option value="">Усі групи</option>' +
          groups.map(function (g) { return '<option>' + esc(g) + '</option>'; }).join('');
        els.group.value = groups.indexOf(wantedGroup) !== -1 ? wantedGroup : '';
        els.groupField.hidden = false;
      }
      render();
    }).catch(function (err) {
      els.grid.innerHTML = '';
      els.info.textContent = '';
      els.messages.innerHTML = errorNotice(err);
    });
  }

  /* =========================================================
     СТОРІНКА ПЕРЕГЛЯДУ ВІДЕО
     ========================================================= */
  function initWatch() {
    var root = $('#watch-root');
    var back = $('#back-link');
    var saved = storageGet(STORAGE_KEY);
    back.href = (saved || 'index.html') + '#videos';

    var p = new URLSearchParams(location.search);
    var wanted = parseYouTubeId(p.get('v') || p.get('id') || '');

    loadVideos().then(function (res) {
      var video = null;
      for (var i = 0; i < res.videos.length; i++) if (res.videos[i].id === wanted) { video = res.videos[i]; break; }

      if (!video) {
        document.title = 'Виступ не знайдено — ЗДО «Бджілка»';
        root.innerHTML = '<div class="watch-head"><h1 class="watch-title">Виступ не знайдено</h1>' +
          '<p class="watch-date">Можливо, посилання застаріло або відео прибрали зі списку.</p></div>' +
          '<div class="watch-actions"><a class="btn btn-primary" href="index.html#videos">До всіх виступів</a></div>';
        return;
      }

      document.title = video.title + ' — ЗДО «Бджілка»';
      var badges = video.group ? '<div class="watch-meta"><span class="badge">' + esc(video.group) + '</span></div>' : '';
      root.innerHTML =
        '<header class="watch-head"><h1 class="watch-title">' + esc(video.title) + '</h1>' +
        '<p class="watch-date">' + esc(video.dateLabel) + '</p>' + badges + '</header>' +
        '<div class="player" id="player">' +
        '<button class="player-poster" type="button" aria-label="Відтворити відео: ' + esc(video.title) + '">' +
        '<span class="player-play">' + ICONS.play + '</span></button></div>' +
        '<div class="watch-actions">' +
        '<a class="btn btn-ghost" href="' + esc(back.href) + '">← Назад до списку</a>' +
        '<a class="btn btn-ghost" href="https://www.youtube.com/watch?v=' + video.id + '" target="_blank" rel="noopener">Відкрити на YouTube</a>' +
        '</div>';

      // Обкладинка плеєра: спершу максимальна якість, інакше — hqdefault
      var poster = $('.player-poster', root);
      var hi = new Image();
      hi.onload = function () { poster.style.backgroundImage = 'url("' + (hi.naturalWidth > 120 ? hi.src : thumbUrl(video.id)) + '")'; };
      hi.onerror = function () { poster.style.backgroundImage = 'url("' + thumbUrl(video.id) + '")'; };
      hi.src = thumbUrl(video.id, 'maxresdefault');

      // Плеєр YouTube завантажується лише після натискання — сторінка відкривається швидше
      poster.addEventListener('click', function () {
        var iframe = document.createElement('iframe');
        iframe.src = 'https://www.youtube-nocookie.com/embed/' + video.id + '?autoplay=1&rel=0&modestbranding=1&playsinline=1';
        iframe.title = video.title;
        iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
        iframe.allowFullscreen = true;
        iframe.referrerPolicy = 'strict-origin-when-cross-origin';
        $('#player').replaceChildren(iframe);
      });

      // Інші виступи
      var others = sortVideos(res.videos.filter(function (v) { return v.id !== video.id; }), 'new').slice(0, CONFIG.relatedCount);
      if (others.length) {
        var rel = document.createElement('section');
        rel.className = 'related';
        rel.innerHTML = '<h2>Інші виступи</h2><div class="grid">' + others.map(cardHtml).join('') + '</div>';
        root.appendChild(rel);
        wireThumbs(rel);
      }
    }).catch(function (err) {
      root.innerHTML = errorNotice(err);
    });
  }

  /* ---------- Запуск ---------- */
  function start() {
    setupImageFallbacks();
    var y = $('#year'); if (y) y.textContent = new Date().getFullYear();
    if (document.body.getAttribute('data-page') === 'index') initIndex();
    if (document.body.getAttribute('data-page') === 'watch') initWatch();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  // Для перевірки (не використовується на сторінці)
  window.Bdzhilka = { parseDate: parseDate, parseYouTubeId: parseYouTubeId, parseVideos: parseVideos };
})();
