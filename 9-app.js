(function () {
    'use strict';

    var DATA_KEY = 'makhzan.data.v1';
    var THEME_KEY = 'makhzan.theme.v1';
    var APP_VER = 1;
    var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

    var root = document.getElementById('root');
    var data = load();
    var ui = {
        tab: 'stock', sheet: null, itemId: null, moveId: null, kind: 'in',
        theme: loadTheme(), search: '', toast: null, toastTimer: 0, focus: null,
        addLow: 5, addName: '', addQty: '', moveQty: 1, nameDraft: null,
        restoreText: '', confirmRestore: false, confirmDelete: false, confirmWipe: false,
        err: '', moveErr: ''
    };

    /* ---------------- small helpers ---------------- */
    function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }
    function num(v, d) { var n = Number(v); return isFinite(n) ? n : d; }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function norm(s) {
        return String(s || '')
            .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
            .replace(/[أإآٱ]/g, 'ا')
            .replace(/ى/g, 'ي')
            .replace(/ة/g, 'ه')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
    }

    /* ---------------- data ---------------- */
    function blank() {
        return {
            app: 'makhzan', version: APP_VER, savedAt: 0,
            items: [], moves: [],
            settings: { lowDefault: 5 },
            cash: null,          /* محجوز للنقدية */
            customers: null      /* محجوز للعملاء */
        };
    }

    function normalize(raw) {
        var base = blank();
        if (!raw || typeof raw !== 'object') return base;
        var out = {};
        for (var k in base) { if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k]; }
        for (var k2 in raw) { if (Object.prototype.hasOwnProperty.call(raw, k2)) out[k2] = raw[k2]; }
        out.app = 'makhzan';
        out.version = APP_VER;
        out.settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
        if (!isFinite(Number(out.settings.lowDefault))) out.settings.lowDefault = 5;
        var defLow = Math.max(0, Math.round(Number(out.settings.lowDefault)));
        out.items = (Array.isArray(raw.items) ? raw.items : []).filter(function (i) {
            return i && typeof i === 'object' && String(i.name || '').trim();
        }).map(function (i) {
            return {
                id: i.id || uid(),
                name: String(i.name).trim(),
                qty: Math.max(0, Math.round(num(i.qty, 0))),
                low: Math.max(0, Math.round(num(i.low, defLow))),
                at: num(i.at, Date.now()),
                upd: num(i.upd, num(i.at, Date.now()))
            };
        });
        out.moves = (Array.isArray(raw.moves) ? raw.moves : []).filter(function (m) {
            return m && typeof m === 'object';
        }).map(function (m) {
            return {
                id: m.id || uid(),
                itemId: m.itemId || '',
                kind: m.kind === 'out' ? 'out' : 'in',
                qty: Math.max(0, Math.round(num(m.qty, 0))),
                note: String(m.note || ''),
                at: num(m.at, Date.now())
            };
        });
        return out;
    }

    function load() {
        try { return normalize(JSON.parse(localStorage.getItem(DATA_KEY) || 'null')); }
        catch (e) { return blank(); }
    }

    function save() {
        data.savedAt = Date.now();
        try { localStorage.setItem(DATA_KEY, JSON.stringify(data)); }
        catch (e) { ui.toast = 'مش قادر أحفظ على الموبايل'; }
    }

    function loadTheme() {
        try { return localStorage.getItem(THEME_KEY) || 'auto'; } catch (e) { return 'auto'; }
    }
    function saveTheme() {
        try { localStorage.setItem(THEME_KEY, ui.theme); } catch (e) { /* ignore */ }
    }
    function isDark() {
        if (ui.theme === 'dark') return true;
        if (ui.theme === 'light') return false;
        try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; }
    }
    function applyTheme() {
        document.documentElement.setAttribute('data-theme', isDark() ? 'dark' : 'light');
    }

    /* ---------------- derived ---------------- */
    function findItem(id) {
        for (var i = 0; i < data.items.length; i++) { if (data.items[i].id === id) return data.items[i]; }
        return null;
    }
    function findMove(id) {
        for (var i = 0; i < data.moves.length; i++) { if (data.moves[i].id === id) return data.moves[i]; }
        return null;
    }
    function lowList() {
        return data.items.filter(function (i) { return i.qty <= i.low; })
            .sort(function (a, b) { return a.qty - b.qty || a.name.localeCompare(b.name, 'ar'); });
    }
    function zeroCount() {
        return data.items.filter(function (i) { return i.qty === 0; }).length;
    }
    function stockList() {
        var q = norm(ui.search);
        var list = data.items.filter(function (i) { return !q || norm(i.name).indexOf(q) !== -1; });
        return list.sort(function (a, b) {
            var la = a.qty <= a.low ? 0 : 1, lb = b.qty <= b.low ? 0 : 1;
            if (la !== lb) return la - lb;
            if (la === 0 && a.qty !== b.qty) return a.qty - b.qty;
            return a.name.localeCompare(b.name, 'ar');
        });
    }
    function itemMoves(id) {
        return data.moves.filter(function (m) { return m.itemId === id; })
            .sort(function (a, b) { return b.at - a.at; });
    }

    /* ---------------- formatting ---------------- */
    function fmtTime(ts) {
        var d = new Date(ts), h = d.getHours(), m = d.getMinutes();
        var ap = h < 12 ? 'ص' : 'م';
        h = h % 12; if (h === 0) h = 12;
        return h + ':' + (m < 10 ? '0' + m : m) + ' ' + ap;
    }
    function dayKey(ts) {
        var d = new Date(ts);
        return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
    }
    function dayLabel(ts) {
        var k = dayKey(ts);
        if (k === dayKey(Date.now())) return 'النهاردة';
        if (k === dayKey(Date.now() - 86400000)) return 'امبارح';
        var d = new Date(ts);
        return d.getDate() + ' ' + MONTHS[d.getMonth()];
    }
    function agoLabel(ts) {
        var mins = Math.round((Date.now() - ts) / 60000);
        if (mins < 1) return 'دلوقتي';
        if (mins < 60) return 'من ' + mins + ' دقيقة';
        var hrs = Math.round(mins / 60);
        if (hrs < 24) return 'من ' + hrs + ' ساعة';
        var days = Math.round(hrs / 24);
        if (days === 1) return 'من يوم';
        if (days < 30) return 'من ' + days + ' يوم';
        var months = Math.round(days / 30);
        return 'من ' + months + ' شهر';
    }

    function toast(msg) {
        ui.toast = msg;
        render();
        if (ui.toastTimer) clearTimeout(ui.toastTimer);
        ui.toastTimer = setTimeout(function () {
            var el = document.getElementById('toast');
            if (el && el.parentNode) el.parentNode.removeChild(el);
            ui.toast = null;
        }, 2600);
    }

    /* ---------------- render ---------------- */
    function render() {
        try {
            applyTheme();
            var html = '<div class="app">' + bar() + tabs() + offlineNote() + '<main class="content">' + view() + '</main>' + foot() + '</div>';
            if (ui.toast) html += '<div class="toast-wrap"><div class="toast" id="toast">' + esc(ui.toast) + '</div></div>';
            if (ui.sheet) html += sheet();
            root.innerHTML = html;
            if (ui.focus) {
                var el = document.getElementById(ui.focus);
                if (el) {
                    el.focus();
                    try { if (el.setSelectionRange && el.type !== 'number') el.setSelectionRange(el.value.length, el.value.length); } catch (e) { /* ignore */ }
                }
                ui.focus = null;
            }
        } catch (e) {
            crash(e);
        }
    }

    function crash(e) {
        var msg = 'حصل خطأ في التطبيق. البيانات اللي محفوظة على الموبايل مش اتأثرت.';
        root.innerHTML = '<div class="app"><div class="crash">' +
            '<p class="crash-title">حصل خطأ</p>' +
            '<p class="crash-text">' + esc(msg) + '</p>' +
            '<button class="crash-btn" data-act="reload">افتحه من الأول</button>' +
            '</div></div>';
        try { console.error(e); } catch (x) { /* ignore */ }
    }

    function bar() {
        var low = lowList().length;
        var sub = data.items.length
            ? (data.items.length + ' صنف · ' + (low ? low + ' قرب يخلص' : 'كله تمام'))
            : 'ابدأ بضيف أول صنف';
        return '<header class="bar">' +
            '<div class="bar-text"><h1 class="bar-title">المخزن</h1><p class="bar-sub">' + esc(sub) + '</p></div>' +
            '<div class="bar-actions">' +
            '<button class="icon-btn" data-act="menu" aria-label="زيادة">⋯</button>' +
            '<button class="add-btn" data-act="add"><span class="add-plus">+</span> صنف</button>' +
            '</div></header>';
    }

    function tabs() {
        var low = lowList().length;
        var tabs = [
            { id: 'stock', label: 'المخزون', count: data.items.length },
            { id: 'low', label: 'قرب يخلص', count: low },
            { id: 'log', label: 'الحركة', count: data.moves.length }
        ];
        var out = '<nav class="tabbar">';
        for (var i = 0; i < tabs.length; i++) {
            var t = tabs[i];
            var cls = 'tab' + (ui.tab === t.id ? ' tab-on' : '') + (t.id === 'low' && low ? ' tab-alert' : '');
            out += '<button class="' + cls + '" data-act="tab" data-tab="' + t.id + '">' + esc(t.label) +
                '<span class="tab-count">' + t.count + '</span></button>';
        }
        return out + '</nav>';
    }

    function offlineNote() {
        if (navigator.onLine !== false) return '';
        return '<div class="offline-note">مفيش نت دلوقتي — التطبيق شغال والبيانات على الموبايل.</div>';
    }

    function foot() {
        return '<footer class="foot"><p class="ver">نسخة ' + APP_VER + '</p></footer>';
    }

    function view() {
        if (ui.tab === 'low') return lowView();
        if (ui.tab === 'log') return logView();
        return stockView();
    }

    function summaryCard() {
        var low = lowList().length, zero = zeroCount();
        return '<section class="sum"><div class="sum-grid">' +
            '<div class="sum-cell"><span class="sum-num">' + data.items.length + '</span><span class="sum-label">صنف في المخزن</span></div>' +
            '<div class="sum-cell"><span class="sum-num' + (low ? ' sum-num-low' : '') + '">' + low + '</span><span class="sum-label">قرب يخلص</span></div>' +
            '<div class="sum-cell"><span class="sum-num' + (zero ? ' sum-num-zero' : '') + '">' + zero + '</span><span class="sum-label">خلص خالص</span></div>' +
            '</div></section>';
    }

    function stockView() {
        if (!data.items.length) {
            return '<div class="empty"><p class="empty-title">المخزن فاضي.<br>ضيف أول صنف وابدأ تعدّ.</p>' +
                '<button class="empty-btn" data-act="add">ضيف صنف</button></div>';
        }
        var list = stockList();
        var out = summaryCard();
        out += '<input class="search" id="q" type="search" placeholder="دوّر على صنف" value="' + esc(ui.search) + '" data-role="search">';
        if (!list.length) {
            out += '<div class="empty"><p class="empty-title">مفيش صنف بالاسم ده.</p></div>';
            return out;
        }
        out += '<ul class="list">';
        for (var i = 0; i < list.length; i++) out += rowHtml(list[i]);
        return out + '</ul>';
    }

    function lowView() {
        var list = lowList();
        if (!data.items.length) {
            return '<div class="empty"><p class="empty-title">لسه مفيش أصناف.<br>ضيف أصنافك الأول.</p>' +
                '<button class="empty-btn" data-act="add">ضيف صنف</button></div>';
        }
        if (!list.length) {
            return '<div class="empty"><p class="empty-title">مفيش حاجة قربت تخلص.<br>المخزن كله فوق حد التنبيه.</p></div>';
        }
        var out = '<ul class="list">';
        for (var i = 0; i < list.length; i++) out += rowHtml(list[i]);
        return out + '</ul>';
    }

    function rowHtml(it) {
        var zero = it.qty === 0, low = it.qty <= it.low;
        var cls = 'row' + (low ? ' row-low' : '');
        var badge = zero ? '<span class="badge badge-zero">خلص</span>'
            : (low ? '<span class="badge">قرب يخلص</span>' : '');
        var meta = 'حد التنبيه ' + it.low;
        var lastMove = itemMoves(it.id)[0];
        if (lastMove) meta += ' · آخر حركة ' + agoLabel(lastMove.at);
        var qtyCls = zero ? ' qty-num-zero' : (low ? ' qty-num-low' : '');
        return '<li class="' + cls + '" data-act="open" data-id="' + it.id + '">' +
            '<div class="row-body">' +
            '<div class="row-name"><span class="row-title">' + esc(it.name) + '</span>' + badge + '</div>' +
            '<div class="row-meta">' + esc(meta) + '</div>' +
            '</div>' +
            '<button class="mini mini-out" data-act="move" data-id="' + it.id + '" data-kind="out" aria-label="صادر">−</button>' +
            '<button class="mini mini-in" data-act="move" data-id="' + it.id + '" data-kind="in" aria-label="وارد">+</button>' +
            '<div class="qty-box"><span class="qty-num' + qtyCls + '">' + it.qty + '</span><span class="qty-lbl">علبة</span></div>' +
            '</li>';
    }

    function logView() {
        if (!data.moves.length) {
            return '<div class="empty"><p class="empty-title">مفيش حركة لسه.<br>أول ما تسجّل وارد أو صادر هتلاقيه هنا.</p></div>';
        }
        var sorted = data.moves.slice().sort(function (a, b) { return b.at - a.at; });
        var out = '', lastDay = '';
        for (var i = 0; i < sorted.length; i++) {
            var m = sorted[i];
            var k = dayKey(m.at);
            if (k !== lastDay) {
                if (lastDay) out += '</ul>';
                out += '<p class="day-head">' + esc(dayLabel(m.at)) + '</p><ul class="list">';
                lastDay = k;
            }
            var it = findItem(m.itemId);
            var name = it ? it.name : 'صنف متمسوح';
            var sign = m.kind === 'in' ? '+' : '−';
            var dcls = m.kind === 'in' ? 'delta delta-in' : 'delta delta-out';
            var kindLabel = m.kind === 'in' ? 'وارد' : 'صادر';
            var metaLine = kindLabel + ' · ' + fmtTime(m.at) + (m.note ? ' · ' + m.note : '');
            out += '<li class="row row-log" data-act="moveinfo" data-id="' + m.id + '">' +
                '<div class="row-body">' +
                '<div class="row-name"><span class="row-title">' + esc(name) + '</span></div>' +
                '<div class="row-meta">' + esc(metaLine) + '</div>' +
                '</div>' +
                '<span class="' + dcls + '">' + sign + m.qty + '</span>' +
                '</li>';
        }
        if (lastDay) out += '</ul>';
        return out;
    }

    /* ---------------- sheets ---------------- */
    function wrap(inner) {
        return '<div class="scrim" data-act="close"></div><div class="sheet"><div class="sheet-grip"></div>' + inner + '</div>';
    }

    function sheet() {
        if (ui.sheet === 'add') return addSheet();
        if (ui.sheet === 'item') return itemSheet();
        if (ui.sheet === 'move') return moveSheet();
        if (ui.sheet === 'menu') return menuSheet();
        if (ui.sheet === 'backup') return backupSheet();
        if (ui.sheet === 'restore') return restoreSheet();
        if (ui.sheet === 'about') return aboutSheet();
        if (ui.sheet === 'moveinfo') return moveInfoSheet();
        return '';
    }

    function addSheet() {
        return wrap(
            '<h2 class="sheet-title">صنف جديد</h2>' +
            '<input class="sheet-input" id="add-name" placeholder="اسم الصنف" autocomplete="off" value="' + esc(ui.addName) + '">' +
            '<input class="sheet-input" id="add-qty" type="number" inputmode="numeric" min="0" value="' + esc(ui.addQty === '' ? '0' : ui.addQty) + '" placeholder="الكمية اللي عندك دلوقتي">' +
            '<div class="field-row"><div><div class="field-label">حد التنبيه</div><div class="field-hint">لما الكمية توصل له، يظهر في «قرب يخلص»</div></div>' +
            '<div class="stepper"><button data-act="add-low-dec">−</button><b id="add-low">' + ui.addLow + '</b><button data-act="add-low-inc">+</button></div></div>' +
            (ui.err ? '<p class="err">' + esc(ui.err) + '</p>' : '') +
            '<button class="sheet-primary" data-act="save-item">ضيف للمخزن</button>' +
            '<button class="sheet-ghost" data-act="close">إلغاء</button>'
        );
    }

    function itemSheet() {
        var it = findItem(ui.itemId);
        if (!it) return '';
        var moves = itemMoves(it.id).slice(0, 5);
        var mini = '';
        if (moves.length) {
            mini = '<h3 class="mini-title">آخر الحركة</h3><ul class="moves-mini">';
            for (var i = 0; i < moves.length; i++) {
                var m = moves[i];
                var sign = m.kind === 'in' ? '+' : '−';
                mini += '<li><span>' + esc((m.kind === 'in' ? 'وارد ' : 'صادر ') + sign + m.qty + (m.note ? ' · ' + m.note : '')) +
                    '</span><span class="m-when">' + esc(dayLabel(m.at) + ' ' + fmtTime(m.at)) + '</span></li>';
            }
            mini += '</ul>';
        }
        return wrap(
            '<h2 class="sheet-title">' + esc(it.name) + '</h2>' +
            '<div class="big-qty"><b class="' + (it.qty === 0 ? 'qty-num-zero' : (it.qty <= it.low ? 'qty-num-low' : '')) + '">' + it.qty + '</b><span>علبة في المخزن</span></div>' +
            '<div class="two">' +
            '<button class="sheet-primary" data-act="move" data-id="' + it.id + '" data-kind="in">وارد +</button>' +
            '<button class="sheet-secondary" data-act="move" data-id="' + it.id + '" data-kind="out">صادر −</button>' +
            '</div>' +
            '<div class="field-row"><div><div class="field-label">حد التنبيه</div><div class="field-hint">دلوقتي: ' + (it.qty <= it.low ? 'الكمية تحت الحد' : 'الكمية فوق الحد') + '</div></div>' +
            '<div class="stepper"><button data-act="low-dec" data-id="' + it.id + '">−</button><b>' + it.low + '</b><button data-act="low-inc" data-id="' + it.id + '">+</button></div></div>' +
            mini +
            '<h3 class="mini-title">الاسم</h3>' +
            '<input class="sheet-input" id="item-name" value="' + esc(ui.nameDraft === null ? it.name : ui.nameDraft) + '" autocomplete="off">' +
            '<button class="sheet-secondary" data-act="save-name" data-id="' + it.id + '">حفظ الاسم</button>' +
            (ui.err ? '<p class="err">' + esc(ui.err) + '</p>' : '') +
            '<button class="sheet-row' + (ui.confirmDelete ? ' sheet-danger-solid' : ' sheet-danger') + '" data-act="delete-item" data-id="' + it.id + '">' +
            (ui.confirmDelete ? 'متأكد؟ امسح الصنف وحركته' : 'امسح الصنف') + '</button>' +
            '<button class="sheet-ghost" data-act="close">إغلاق</button>'
        );
    }

    function moveSheet() {
        var it = findItem(ui.itemId);
        if (!it) return '';
        var isIn = ui.kind === 'in';
        var title = (isIn ? 'وارد · ' : 'صادر · ') + it.name;
        var hint = isIn ? 'المخزن فيه دلوقتي ' + it.qty + ' علبة' : 'المتاح ' + it.qty + ' علبة بس';
        return wrap(
            '<h2 class="sheet-title">' + esc(title) + '</h2>' +
            '<p class="sheet-sub">' + esc(hint) + '</p>' +
            '<div class="qty-row">' +
            '<button data-act="q-dec">−</button>' +
            '<input class="qty-input" id="mv-qty" type="number" inputmode="numeric" min="1" value="' + esc(ui.moveQty) + '">' +
            '<button data-act="q-inc">+</button>' +
            '</div>' +
            '<div class="chips">' +
            '<button class="chip" data-act="q-set" data-v="1">1</button>' +
            '<button class="chip" data-act="q-set" data-v="5">5</button>' +
            '<button class="chip" data-act="q-set" data-v="10">10</button>' +
            '<button class="chip" data-act="q-set" data-v="20">20</button>' +
            '</div>' +
            '<input class="sheet-input" id="mv-note" placeholder="ملاحظة (مش إلزامي)" autocomplete="off">' +
            (ui.moveErr ? '<p class="err">' + esc(ui.moveErr) + '</p>' : '') +
            '<button class="sheet-primary" data-act="save-move">سجّل</button>' +
            '<button class="sheet-ghost" data-act="close">إلغاء</button>'
        );
    }

    function moveInfoSheet() {
        var m = findMove(ui.moveId);
        if (!m) return '';
        var it = findItem(m.itemId);
        var name = it ? it.name : 'صنف متمسوح';
        return wrap(
            '<h2 class="sheet-title">' + esc((m.kind === 'in' ? 'وارد ' : 'صادر ') + m.qty) + '</h2>' +
            '<p class="sheet-sub">' + esc(name) + '</p>' +
            '<div class="field-row"><span class="field-label">الوقت</span><span class="field-hint">' + esc(dayLabel(m.at) + ' ' + fmtTime(m.at)) + '</span></div>' +
            (m.note ? '<div class="field-row"><span class="field-label">ملاحظة</span><span class="field-hint">' + esc(m.note) + '</span></div>' : '') +
            (it ? '<div class="field-row"><span class="field-label">المخزن دلوقتي</span><span class="field-hint">' + it.qty + ' علبة</span></div>' : '') +
            '<button class="sheet-row sheet-danger" data-act="delete-move" data-id="' + m.id + '">امسح الحركة وارجّع الكمية</button>' +
            '<button class="sheet-ghost" data-act="close">إغلاق</button>'
        );
    }

    function menuSheet() {
        var themes = [['auto', 'زي الموبايل'], ['light', 'فاتح'], ['dark', 'غامق']];
        var chips = '';
        for (var i = 0; i < themes.length; i++) {
            chips += '<button class="chip' + (ui.theme === themes[i][0] ? ' chip-on' : '') + '" data-act="theme" data-v="' + themes[i][0] + '">' + themes[i][1] + '</button>';
        }
        return wrap(
            '<h2 class="sheet-title">زيادة</h2>' +
            '<button class="sheet-row" data-act="backup">نسخة احتياطية</button>' +
            '<button class="sheet-row" data-act="restore">رجّع من نسخة</button>' +
            '<div class="field-row"><span class="field-label">الوضع</span><div class="chips" style="margin:0">' + chips + '</div></div>' +
            '<button class="sheet-row" data-act="about">عن التطبيق</button>' +
            '<button class="sheet-row' + (ui.confirmWipe ? ' sheet-danger-solid' : ' sheet-danger') + '" data-act="wipe">' +
            (ui.confirmWipe ? 'متأكد؟ امسح كل حاجة' : 'امسح كل البيانات') + '</button>' +
            '<button class="sheet-ghost" data-act="close">إغلاق</button>'
        );
    }

    function backupText() { return JSON.stringify(data, null, 2); }

    function backupSheet() {
        return wrap(
            '<h2 class="sheet-title">نسخة احتياطية</h2>' +
            '<p class="hint">النسخة دي فيها كل الأصناف والحركة. سيبها في مكان آمن (واتساب لنفسك أو ملف على الموبايل).</p>' +
            '<textarea class="sheet-textarea sheet-textarea-sm" id="bk" readonly>' + esc(backupText()) + '</textarea>' +
            '<button class="sheet-primary" data-act="copy-backup">انسخ النسخة</button>' +
            '<button class="sheet-secondary" data-act="download-backup">نزّلها ملف</button>' +
            '<button class="sheet-ghost" data-act="close">إغلاق</button>'
        );
    }

    function restoreSheet() {
        return wrap(
            '<h2 class="sheet-title">رجّع من نسخة</h2>' +
            '<p class="hint">الصق النسخة هنا أو اختار الملف. الرجوع بيمسح اللي موجود دلوقتي ويحط مكانه اللي في النسخة.</p>' +
            '<textarea class="sheet-textarea sheet-textarea-sm" id="rs" placeholder="{ ... }">' + esc(ui.restoreText) + '</textarea>' +
            '<label class="sheet-secondary" style="display:flex;align-items:center;justify-content:center;cursor:pointer">اختار ملف' +
            '<input type="file" id="rs-file" accept=".json,application/json,text/plain" style="display:none"></label>' +
            (ui.err ? '<p class="err">' + esc(ui.err) + '</p>' : '') +
            (ui.confirmRestore
                ? '<button class="sheet-primary" data-act="restore-apply">متأكد، رجّع النسخة</button>'
                : '<button class="sheet-primary" data-act="restore-check">رجّع النسخة</button>') +
            '<button class="sheet-ghost" data-act="close">إلغاء</button>'
        );
    }

    function aboutSheet() {
        return wrap(
            '<h2 class="sheet-title">عن التطبيق</h2>' +
            '<p class="hint">مخزن الصيدلية — نسخة ' + APP_VER + '. كل حاجة بتتسجل على الموبايل نفسه، مفيش سيرفر ومفيش حساب.</p>' +
            '<p class="hint">اللي جاي في نفس التطبيق: النقدية (دخلت كام وخرج كام وقفل اليوم)، وبعدها العملاء والآجل.</p>' +
            '<p class="hint">لو مسحت بيانات المتصفح أو غيّرت الموبايل، رجّع من نسخة احتياطية.</p>' +
            '<button class="sheet-ghost" data-act="close">إغلاق</button>'
        );
    }

    /* ---------------- actions ---------------- */
    function openSheet(name) {
        ui.sheet = name;
        ui.err = '';
        ui.moveErr = '';
        render();
    }

    function bumpQty(delta) {
        var el = document.getElementById('mv-qty');
        if (!el) return;
        var v = Math.max(1, Math.round(num(el.value, 1)) + delta);
        ui.moveQty = v;
        el.value = v;
    }

    function saveItem() {
        var nameEl = document.getElementById('add-name');
        var qtyEl = document.getElementById('add-qty');
        if (nameEl) ui.addName = nameEl.value;
        if (qtyEl) ui.addQty = qtyEl.value;
        var name = (nameEl ? nameEl.value : '').trim();
        if (!name) { ui.err = 'اكتب اسم الصنف الأول.'; render(); return; }
        for (var i = 0; i < data.items.length; i++) {
            if (norm(data.items[i].name) === norm(name)) {
                ui.err = 'الصنف ده موجود بالفعل. اقفله من اللستة وزوّد كميته.';
                render();
                return;
            }
        }
        var qty = Math.max(0, Math.round(num(qtyEl ? qtyEl.value : 0, 0)));
        var now = Date.now();
        var item = { id: uid(), name: name, qty: 0, low: ui.addLow, at: now, upd: now };
        data.items.push(item);
        if (qty > 0) {
            data.moves.push({ id: uid(), itemId: item.id, kind: 'in', qty: qty, note: 'رصيد أول المدة', at: now });
            item.qty = qty;
        }
        save();
        ui.sheet = null;
        ui.err = '';
        ui.addName = '';
        ui.addQty = '';
        toast('اتضاف: ' + name);
    }

    function saveMove() {
        var it = findItem(ui.itemId);
        if (!it) { ui.sheet = null; render(); return; }
        var qtyEl = document.getElementById('mv-qty');
        var noteEl = document.getElementById('mv-note');
        if (qtyEl) ui.moveQty = num(qtyEl.value, 1);
        var q = Math.round(num(qtyEl ? qtyEl.value : 0, 0));
        if (!(q > 0)) { ui.moveErr = 'اكتب كمية أكبر من صفر.'; render(); return; }
        if (ui.kind === 'out' && q > it.qty) {
            ui.moveErr = 'المتاح ' + it.qty + ' علبة بس.';
            render();
            return;
        }
        var note = (noteEl ? noteEl.value : '').trim();
        data.moves.push({ id: uid(), itemId: it.id, kind: ui.kind, qty: q, note: note, at: Date.now() });
        it.qty = ui.kind === 'in' ? it.qty + q : it.qty - q;
        it.upd = Date.now();
        save();
        ui.sheet = null;
        ui.moveErr = '';
        toast(ui.kind === 'in' ? ('اتضاف ' + q + ' · ' + it.name) : ('اتخصم ' + q + ' · ' + it.name));
    }

    function saveName(id) {
        var it = findItem(id);
        var el = document.getElementById('item-name');
        if (!it || !el) return;
        ui.nameDraft = el.value;
        var v = el.value.trim();
        if (!v) { ui.err = 'الاسم ما ينفعش يبقى فاضي.'; render(); return; }
        for (var i = 0; i < data.items.length; i++) {
            if (data.items[i].id !== id && norm(data.items[i].name) === norm(v)) {
                ui.err = 'في صنف تاني بالاسم ده.';
                render();
                return;
            }
        }
        it.name = v;
        it.upd = Date.now();
        save();
        ui.err = '';
        ui.nameDraft = null;
        toast('اتحفظ الاسم');
    }

    function deleteItem(id) {
        if (!ui.confirmDelete) { ui.confirmDelete = true; render(); return; }
        data.items = data.items.filter(function (i) { return i.id !== id; });
        data.moves = data.moves.filter(function (m) { return m.itemId !== id; });
        save();
        ui.confirmDelete = false;
        ui.sheet = null;
        toast('اتمسح الصنف');
    }

    function deleteMove(id) {
        var m = findMove(id);
        if (!m) return;
        var it = findItem(m.itemId);
        if (it) {
            it.qty = m.kind === 'in' ? Math.max(0, it.qty - m.qty) : it.qty + m.qty;
            it.upd = Date.now();
        }
        data.moves = data.moves.filter(function (x) { return x.id !== id; });
        save();
        ui.sheet = null;
        toast('اتمسحت الحركة واترجعت الكمية');
    }

    function backupFileName() {
        var d = new Date();
        var p = function (n) { return (n < 10 ? '0' : '') + n; };
        return 'makhzan-backup-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '.json';
    }

    function downloadBackup() {
        try {
            var blob = new Blob([backupText()], { type: 'application/json' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = backupFileName();
            document.body.appendChild(a);
            a.click();
            setTimeout(function () {
                if (a.parentNode) a.parentNode.removeChild(a);
                URL.revokeObjectURL(url);
            }, 1500);
            toast('نزل الملف');
        } catch (e) {
            toast('مش قادر أنزّل الملف — انسخ النسخة');
        }
    }

    function copyBackup() {
        var text = backupText();
        var done = function () { toast('اتنسخت النسخة'); };
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(done).catch(function () { selectBackup(); });
                return;
            }
        } catch (e) { /* fall through */ }
        selectBackup();
    }

    function selectBackup() {
        var el = document.getElementById('bk');
        if (!el) return;
        try { el.removeAttribute('readonly'); el.focus(); el.select(); } catch (e) { /* ignore */ }
        toast('النسخة اتحددت — انسخها من هنا');
    }

    function restoreCheck() {
        var el = document.getElementById('rs');
        var text = (el ? el.value : ui.restoreText || '').trim();
        if (!text) { ui.err = 'الصق النسخة الأول أو اختار الملف.'; render(); return; }
        var parsed;
        try { parsed = JSON.parse(text); } catch (e) { ui.err = 'النص ده مش نسخة صالحة.'; render(); return; }
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) {
            ui.err = 'النسخة دي مش نسخة مخزن.';
            render();
            return;
        }
        ui.pendingRestore = parsed;
        ui.restoreText = text;
        ui.confirmRestore = true;
        ui.err = '';
        render();
    }

    function restoreApply() {
        if (!ui.pendingRestore) { ui.confirmRestore = false; render(); return; }
        data = normalize(ui.pendingRestore);
        save();
        ui.pendingRestore = null;
        ui.confirmRestore = false;
        ui.restoreText = '';
        ui.sheet = null;
        ui.err = '';
        toast('اترجعت النسخة');
    }

    function wipeAll() {
        if (!ui.confirmWipe) { ui.confirmWipe = true; render(); return; }
        data = blank();
        save();
        ui.confirmWipe = false;
        ui.sheet = null;
        toast('اتمسح كل حاجة');
    }

    function onFileChosen(input) {
        var file = input && input.files && input.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
            ui.restoreText = String(reader.result || '');
            ui.err = '';
            ui.confirmRestore = false;
            var el = document.getElementById('rs');
            if (el) el.value = ui.restoreText;
            toast('الملف اتقرأ — دوس رجّع النسخة');
        };
        reader.onerror = function () { ui.err = 'مش قادر أقرأ الملف.'; render(); };
        reader.readAsText(file);
    }

    function act(name, ds) {
        switch (name) {
            case 'reload': location.reload(); return;
            case 'tab': ui.tab = ds.tab; ui.sheet = null; render(); return;
            case 'add':
                ui.addLow = Math.max(0, Math.round(num(data.settings.lowDefault, 5)));
                ui.addName = '';
                ui.addQty = '';
                ui.err = '';
                ui.sheet = 'add';
                ui.focus = 'add-name';
                render();
                return;
            case 'open': {
                var openedItem = findItem(ds.id);
                ui.itemId = ds.id;
                ui.nameDraft = openedItem ? openedItem.name : null;
                ui.err = '';
                ui.confirmDelete = false;
                openSheet('item');
                return;
            }
            case 'menu': ui.confirmWipe = false; openSheet('menu'); return;
            case 'close': ui.sheet = null; ui.err = ''; ui.moveErr = ''; ui.confirmRestore = false; ui.confirmDelete = false; ui.confirmWipe = false; render(); return;
            case 'theme':
                ui.theme = ds.v;
                saveTheme();
                render();
                return;
            case 'backup': openSheet('backup'); return;
            case 'restore': ui.restoreText = ''; ui.confirmRestore = false; openSheet('restore'); return;
            case 'about': openSheet('about'); return;
            case 'wipe': wipeAll(); return;
            case 'add-low-inc':
            case 'add-low-dec': {
                var d = name === 'add-low-inc' ? 1 : -1;
                ui.addLow = Math.max(0, ui.addLow + d);
                var b = document.getElementById('add-low');
                if (b) b.textContent = ui.addLow;
                return;
            }
            case 'save-item': saveItem(); return;
            case 'move':
                ui.itemId = ds.id;
                ui.kind = ds.kind === 'out' ? 'out' : 'in';
                ui.moveQty = 1;
                ui.moveErr = '';
                openSheet('move');
                return;
            case 'moveinfo': ui.moveId = ds.id; openSheet('moveinfo'); return;
            case 'q-inc': bumpQty(1); return;
            case 'q-dec': bumpQty(-1); return;
            case 'q-set': {
                var qe = document.getElementById('mv-qty');
                ui.moveQty = num(ds.v, 1);
                if (qe) qe.value = ui.moveQty;
                return;
            }
            case 'save-move': saveMove(); return;
            case 'low-inc':
            case 'low-dec': {
                var it = findItem(ds.id);
                if (!it) return;
                it.low = Math.max(0, it.low + (name === 'low-inc' ? 1 : -1));
                it.upd = Date.now();
                save();
                render();
                return;
            }
            case 'save-name': saveName(ds.id); return;
            case 'delete-item': deleteItem(ds.id); return;
            case 'delete-move': deleteMove(ds.id); return;
            case 'copy-backup': copyBackup(); return;
            case 'download-backup': downloadBackup(); return;
            case 'restore-check': restoreCheck(); return;
            case 'restore-apply': restoreApply(); return;
            default: return;
        }
    }

    function onClick(e) {
        var el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
        if (!el) return;
        var actName = el.getAttribute('data-act');
        if (!actName) return;
        e.preventDefault();
        act(actName, {
            id: el.getAttribute('data-id'),
            kind: el.getAttribute('data-kind'),
            tab: el.getAttribute('data-tab'),
            v: el.getAttribute('data-v')
        });
    }

    function onInput(e) {
        var id = e.target && e.target.id;
        if (id === 'q') {
            ui.search = e.target.value;
            ui.focus = 'q';
            render();
            return;
        }
        if (id === 'add-name') { ui.addName = e.target.value; return; }
        if (id === 'add-qty') { ui.addQty = e.target.value; return; }
        if (id === 'item-name') { ui.nameDraft = e.target.value; return; }
        if (id === 'mv-qty') { ui.moveQty = e.target.value; return; }
    }

    function onChange(e) {
        if (e.target && e.target.id === 'rs-file') onFileChosen(e.target);
    }

    function boot() {
        document.addEventListener('click', onClick);
        document.addEventListener('input', onInput);
        document.addEventListener('change', onChange);
        try {
            window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
                if (ui.theme === 'auto') render();
            });
        } catch (e) { /* older browsers */ }
        window.addEventListener('online', function () { render(); });
        window.addEventListener('offline', function () { render(); });
        render();
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', function () {
                navigator.serviceWorker.register('sw.js').catch(function () { /* offline first load */ });
            });
        }
    }

    boot();
})();
