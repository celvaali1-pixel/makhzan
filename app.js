(function () {
    'use strict';

    var DATA_KEY = 'makhzan.data.v1';
    var THEME_KEY = 'makhzan.theme.v1';
    var APP_VER = 5;
    var BUILD = '13/12 · 21:00';
    var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

    var root = document.getElementById('root');
    var data = load();
    var ui = {
        tab: 'stock', sheet: null, itemId: null, moveId: null, kind: 'in',
        theme: loadTheme(), search: '', toast: null, toastTimer: 0, focus: null,
        addLow: 5, addName: '', addQty: '', addUnit: '', addPrice: '', addExp: '', moveQty: 1,
        nameDraft: null, unitDraft: null, priceDraft: null, expDraft: null, flash: null,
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
                unit: String(i.unit == null || i.unit === '' ? 'علبة' : i.unit).slice(0, 14),
                price: Math.max(0, num(i.price, 0)),
                exp: /^\d{4}-\d{2}-\d{2}$/.test(String(i.exp || '')) ? String(i.exp) : '',
                demo: i.demo === true,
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

    var UNIT_FORMS = {
        'علبة': ['علبة', 'علبتين', 'علب'],
        'كرتونة': ['كرتونة', 'كرتونتين', 'كراتين'],
        'زجاجة': ['زجاجة', 'زجاجتين', 'زجاجات'],
        'أنبوبة': ['أنبوبة', 'أنبوبتين', 'أنابيب'],
        'لفة': ['لفة', 'لفتين', 'لفات'],
        'كيس': ['كيس', 'كيسين', 'أكياس'],
        'بخاخ': ['بخاخ', 'بخاختين', 'بخاخات']
    };

    function arUnit(n, unit) {
        var f = UNIT_FORMS[unit] || [unit, unit, unit];
        if (n === 1) return '1 ' + f[0];
        if (n === 2) return f[1];
        if (n >= 3 && n <= 10) return n + ' ' + f[2];
        return n + ' ' + f[0];
    }

    function arCount(n, one, two, few) {
        if (n === 1) return one;
        if (n === 2) return two;
        if (n >= 3 && n <= 10) return n + ' ' + few;
        return n + ' ' + one;
    }

    function arStatus(n, one, two, few, v1, vp, tail) {
        if (n === 1) return one + ' ' + v1 + tail;
        if (n === 2) return two + ' ' + vp + tail;
        if (n >= 3 && n <= 10) return n + ' ' + few + ' ' + vp + tail;
        return n + ' ' + one + ' ' + vp + tail;
    }

    function fmtPrice(v) {
        var n = num(v, 0);
        if (!n) return '';
        return (Math.round(n * 100) / 100) + ' ج.م';
    }

    function expInfo(exp) {
        if (!exp) return null;
        var t = Date.parse(exp + 'T00:00:00');
        if (!isFinite(t)) return null;
        var d = new Date(t);
        var days = Math.floor((t - Date.now()) / 86400000);
        return {
            label: ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(),
            days: days,
            near: days <= 90,
            past: days < 0
        };
    }

    function flashItem(id) {
        ui.flash = id;
        setTimeout(function () { if (ui.flash === id) ui.flash = null; }, 900);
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
            var html = '<div class="app">' + bar() + demoStrip() + tabs() + offlineNote() + '<main class="content">' + view() + '</main>' + foot() + '</div>';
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
        var sub = data.items.length
            ? arCount(data.items.length, 'صنف', 'صنفين', 'أصناف') + ' في المخزن'
            : 'لسه فاضي';
        return '<header class="topbar">' +
            '<div class="topbar-text">' +
            '<h1 class="topbar-title">المخزن</h1>' +
            '<p class="topbar-sub">' + esc(sub) + '</p>' +
            '</div>' +
            '<div class="topbar-actions">' +
            '<button class="icon-btn" data-act="menu" aria-label="زيادة">⋯</button>' +
            '<button class="add-btn" data-act="add" aria-label="صنف جديد">+</button>' +
            '</div></header>';
    }

    var ICON = {
        stock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.2 12 4l9 4.2v7.6L12 20l-9-4.2z"/><path d="M3 8.2 12 12.4l9-4.2"/><path d="M12 12.4V20"/></svg>',
        low: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4.2 21 20H3z"/><path d="M12 10v4.2"/><path d="M12 17.1h.01"/></svg>',
        log: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5h16"/><path d="M4 12h16"/><path d="M4 17.5h10"/></svg>'
    };

    function tabs() {
        var low = lowList().length;
        var items = [
            { id: 'stock', label: 'المخزون', icon: 'stock', count: 0 },
            { id: 'low', label: 'قرب يخلص', icon: 'low', count: low },
            { id: 'log', label: 'الحركة', icon: 'log', count: 0 }
        ];
        var out = '<nav class="nav">';
        for (var i = 0; i < items.length; i++) {
            var t = items[i];
            var on = ui.tab === t.id;
            out += '<button class="nav-item' + (on ? ' nav-on' : '') + '" data-act="tab" data-tab="' + t.id + '">' +
                '<span class="nav-ic">' + ICON[t.icon] + (t.count ? '<span class="nav-badge">' + t.count + '</span>' : '') + '</span>' +
                '<span class="nav-label">' + esc(t.label) + '</span>' +
                '</button>';
        }
        return out + '</nav>';
    }

    function demoStrip() {
        if (!hasDemo()) return '';
        return '<div class="demo-strip"><span>دي أصناف تجريبية للتجربة</span>' +
            '<button data-act="clear-demo">امسحها</button></div>';
    }

    function offlineNote() {
        if (navigator.onLine !== false) return '';
        return '<div class="offline-note">مفيش نت دلوقتي — التطبيق شغال والبيانات على الموبايل.</div>';
    }

    function foot() {
        return '<footer class="foot"><p class="ver">نسخة ' + APP_VER + ' · ' + BUILD + '</p></footer>';
    }

    function view() {
        if (ui.tab === 'low') return lowView();
        if (ui.tab === 'log') return logView();
        return stockView();
    }

    var TINTS = ['mint', 'sand', 'clay', 'lilac', 'sky'];

    function tintOf(name) {
        var h = 0, t = String(name || '');
        for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 9973;
        return TINTS[h % TINTS.length];
    }

    var SEED = [
        ['أوموكسيسيلين 500 مجم كبسولات', 48, 10, 'علبة', 27.5, '2027-09-30'],
        ['باراسيتامول 500 مجم أقراص', 120, 20, 'علبة', 12, '2028-03-31'],
        ['أوجمنتين 1 جم أقراص', 22, 8, 'علبة', 96, '2027-05-31'],
        ['كونجستال أقراص', 64, 12, 'علبة', 18.5, '2027-11-30'],
        ['فولتارين 50 مجم أقراص', 35, 10, 'علبة', 34, '2027-07-31'],
        ['لوسك 20 مجم كبسولات', 18, 8, 'علبة', 78, '2027-02-28'],
        ['نيكسيوم 40 مجم أقراص', 41, 10, 'علبة', 145, '2027-08-31'],
        ['جلوكوفاج 500 مجم أقراص', 88, 15, 'علبة', 26, '2028-01-31'],
        ['أموكسيل 500 مجم كبسولات', 9, 10, 'علبة', 31, '2027-04-30'],
        ['زيثروماكس 500 مجم أقراص', 14, 6, 'علبة', 112, '2027-10-31'],
        ['كيتوفان 50 مجم أقراص', 0, 8, 'علبة', 29, '2027-06-30'],
        ['بروفين 400 مجم أقراص', 52, 12, 'علبة', 21, '2028-02-29'],
        ['فنتولين بخاخ', 26, 6, 'بخاخ', 58, '2027-12-31'],
        ['بيتادين محلول 120 مل', 17, 5, 'زجاجة', 42, '2028-05-31'],
        ['فيوسيدين مرهم 15 جم', 33, 8, 'أنبوبة', 36, '2027-03-31'],
        ['توبيكس قطرة عين', 7, 6, 'زجاجة', 64, '2027-01-31'],
        ['كمامات طبية 3 طبقات', 14, 5, 'كرتونة', 120, '2028-06-30'],
        ['سرنجات 5 سم', 96, 20, 'علبة', 45, '2029-01-31'],
        ['شرايط قياس سكر', 11, 6, 'علبة', 175, '2027-09-30'],
        ['قفازات لاتكس مقاس M', 23, 8, 'علبة', 88, '2028-04-30'],
        ['شاش طبي 10 سم', 44, 10, 'لفة', 16, '2028-08-31'],
        ['لاصق جروح مقاوم للماء', 60, 12, 'علبة', 22, '2028-07-31'],
        ['فيتامين د 50000 وحدة', 30, 8, 'علبة', 95, '2027-05-31'],
        ['فيروجلوبين كبسولات', 24, 8, 'علبة', 68, '2027-11-30'],
        ['أوميجا 3 كبسولات', 19, 6, 'علبة', 130, '2027-10-31'],
        ['زنك 50 مجم أقراص', 37, 10, 'علبة', 44, '2028-03-31'],
        ['أورال ريهيدرال أكياس', 55, 15, 'كيس', 9, '2027-06-30'],
        ['بيتاميثازون كريم', 13, 6, 'أنبوبة', 33, '2026-12-31'],
        ['كالاميل لوشن', 8, 5, 'زجاجة', 39, '2027-02-28'],
        ['ماسك أكسجين طبي', 0, 4, 'علبة', 210, '2027-04-30']
    ];

    function seedDemo() {
        var now = Date.now();
        for (var i = 0; i < SEED.length; i++) {
            var r = SEED[i], id = uid(), at = now - (SEED.length - i) * 60000;
            data.items.push({
                id: id, name: r[0], qty: r[1], low: r[2], unit: r[3],
                price: r[4], exp: r[5], at: at, upd: at, demo: true
            });
            if (r[1] > 0) {
                data.moves.push({ id: uid(), itemId: id, kind: 'in', qty: r[1], note: 'رصيد أول المدة', at: at });
            }
        }
        save();
    }

    function hasDemo() {
        for (var i = 0; i < data.items.length; i++) if (data.items[i].demo) return true;
        return false;
    }

    function clearDemo() {
        var keep = {};
        data.items = data.items.filter(function (i) { if (i.demo) return false; keep[i.id] = 1; return true; });
        data.moves = data.moves.filter(function (m) { return keep[m.itemId]; });
        save();
        ui.sheet = null;
        toast('اتمسحت الأصناف التجريبية');
    }

    function alertRow() {
        if (!data.items.length) return '';
        var low = lowList(), zero = zeroCount();
        if (zero) {
            return '<button class="alert alert-bad" data-act="tab" data-tab="low">' +
                '<span class="alert-dot"></span>' +
                '<span class="alert-text">' + arStatus(zero, 'صنف', 'صنفين', 'أصناف', 'خلص', 'خلصوا', ' من المخزن') + '</span>' +
                '<svg class="alert-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6 9 12l5.5 6"/></svg></button>';
        }
        if (low.length) {
            return '<button class="alert alert-warn" data-act="tab" data-tab="low">' +
                '<span class="alert-dot"></span>' +
                '<span class="alert-text">' + arStatus(low.length, 'صنف', 'صنفين', 'أصناف', 'محتاج طلب', 'محتاجين طلب', '') + '</span>' +
                '<svg class="alert-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6 9 12l5.5 6"/></svg></button>';
        }
        return '<div class="alert alert-ok">' +
            '<span class="alert-dot"></span>' +
            '<span class="alert-text">كل الأصناف فوق حد الطلب</span></div>';
    }

    function cardHtml(it) {
        var zero = it.qty === 0, low = it.qty <= it.low;
        var cls = 'card' + (low ? ' card-low' : '');
        var chip = zero ? '<span class="chip-zero">خلص</span>' : (low ? '<span class="chip-low">قرب يخلص</span>' : '');
        var span = Math.max(1, it.low * 2);
        var pct = Math.max(0, Math.min(100, Math.round((it.qty / span) * 100)));
        var tick = Math.max(2, Math.min(98, Math.round((it.low / span) * 100)));
        var flash = ui.flash === it.id ? ' qty-flash' : '';
        var letter = String(it.name).trim().charAt(0) || '؟';
        var price = fmtPrice(it.price);
        var e = expInfo(it.exp);
        var expHtml = '';
        if (e) {
            var ecls = e.past ? ' exp-past' : (e.near ? ' exp-near' : '');
            expHtml = '<span class="card-exp' + ecls + '">' + (e.past ? 'منتهي ' : 'صلاحية ') + esc(e.label) + '</span>';
        }
        var meta = (price ? '<span>' + esc(price) + '</span>' : '') + expHtml + chip;
        return '<li class="' + cls + '" data-act="open" data-id="' + it.id + '">' +
            '<div class="card-top">' +
            '<span class="avatar tint-' + tintOf(it.name) + '">' + esc(letter) + '</span>' +
            '<div class="card-mid">' +
            '<p class="card-name">' + esc(it.name) + '</p>' +
            '<p class="card-meta">' + meta + '</p>' +
            '</div>' +
            '<div class="card-qty"><b class="qty-num' + (zero ? ' qty-zero' : '') + flash + '">' + it.qty + '</b>' +
            '<span class="qty-unit">' + esc(it.unit) + '</span></div>' +
            '</div>' +
            '<div class="level"><span class="level-fill" style="width:' + pct + '%"></span><span class="level-tick" style="inset-inline-start:' + tick + '%"></span></div>' +
            '<div class="card-actions">' +
            '<button class="act act-in" data-act="move" data-id="' + it.id + '" data-kind="in">وارد</button>' +
            '<button class="act" data-act="move" data-id="' + it.id + '" data-kind="out">صادر</button>' +
            '</div>' +
            '</li>';
    }

    function stockView() {
        if (!data.items.length) return emptyState();
        var list = stockList();
        var out = alertRow();
        out += '<div class="search-wrap"><svg class="search-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
            '<input class="search" id="q" type="search" placeholder="دوّر على صنف" value="' + esc(ui.search) + '" data-role="search"></div>';
        if (!list.length) {
            return out + '<div class="empty"><p class="empty-title">مفيش صنف بالاسم ده</p><p class="empty-text">جرّب حروف أقل، أو امسح البحث.</p></div>';
        }
        out += '<ul class="list">';
        for (var i = 0; i < list.length; i++) out += cardHtml(list[i]);
        return out + '</ul>';
    }

    function lowView() {
        if (!data.items.length) return emptyState();
        var list = lowList();
        if (!list.length) {
            return '<div class="empty"><div class="empty-art">✓</div>' +
                '<p class="empty-title">مفيش حاجة محتاجة طلب</p>' +
                '<p class="empty-text">كل الأصناف فوق حد التنبيه. أول ما حاجة تنزل تحته هتلاقيها هنا.</p></div>';
        }
        var out = '<ul class="list">';
        for (var i = 0; i < list.length; i++) out += cardHtml(list[i]);
        return out + '</ul>';
    }

    function emptyState() {
        return '<div class="empty">' +
            '<div class="empty-art">' +
            '<svg viewBox="0 0 64 64" aria-hidden="true">' +
            '<rect x="9" y="31" width="46" height="24" rx="6" fill="none" stroke="currentColor" stroke-width="3"/>' +
            '<path d="M9 40h46" stroke="currentColor" stroke-width="3"/>' +
            '<path d="M32 9v13" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>' +
            '<path d="M25 16l7 8 7-8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</svg></div>' +
            '<p class="empty-title">المخزن فاضي لسه</p>' +
            '<p class="empty-text">ضيف أول صنف: اكتب اسمه والعدد اللي عندك. بعدها كل وارد وصادر بيتسجل لوحده.</p>' +
            '<button class="empty-btn" data-act="add">ضيف أول صنف</button>' +
            '</div>';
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
            '<div class="grid2">' +
            '<label class="fld"><span class="fld-label">الرصيد</span>' +
            '<input class="sheet-input" id="add-qty" type="number" inputmode="numeric" min="0" value="' + esc(ui.addQty === '' ? '0' : ui.addQty) + '"></label>' +
            '<label class="fld"><span class="fld-label">الوحدة</span>' +
            '<input class="sheet-input" id="add-unit" value="' + esc(ui.addUnit === '' ? 'علبة' : ui.addUnit) + '" placeholder="علبة"></label>' +
            '<label class="fld"><span class="fld-label">سعر البيع</span>' +
            '<input class="sheet-input" id="add-price" type="number" inputmode="decimal" min="0" step="0.01" value="' + esc(ui.addPrice) + '" placeholder="0.00"></label>' +
            '<label class="fld"><span class="fld-label">تاريخ الصلاحية</span>' +
            '<input class="sheet-input" id="add-exp" type="date" value="' + esc(ui.addExp) + '"></label>' +
            '</div>' +
            '<div class="field-row"><div><div class="field-label">حد الطلب</div><div class="field-hint">لما الرصيد يوصل له يظهر في «قرب يخلص»</div></div>' +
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
        var zero = it.qty === 0, low = it.qty <= it.low;
        var span = Math.max(1, it.low * 2);
        var pct = Math.max(0, Math.min(100, Math.round((it.qty / span) * 100)));
        var tick = Math.max(2, Math.min(98, Math.round((it.low / span) * 100)));
        var price = fmtPrice(it.price);
        var letter = String(it.name).trim().charAt(0) || '؟';
        return wrap(
            '<div class="sheet-head">' +
            '<span class="avatar avatar-lg tint-' + tintOf(it.name) + '">' + esc(letter) + '</span>' +
            '<div class="sheet-head-text">' +
            '<h2 class="sheet-title">' + esc(it.name) + '</h2>' +
            '<p class="sheet-sub">' + esc(it.unit) + (price ? ' · ' + esc(price) : '') + '</p>' +
            '</div></div>' +
            '<div class="big-qty"><b class="' + (zero ? 'qty-num-zero' : (low ? 'qty-num-low' : '')) + '">' + it.qty + '</b><span>الرصيد الحالي</span></div>' +
            '<div class="level level-lg"><span class="level-fill" style="width:' + pct + '%"></span><span class="level-tick" style="inset-inline-start:' + tick + '%"></span></div>' +
            '<div class="two"><button class="sheet-primary" data-act="move" data-id="' + it.id + '" data-kind="in">وارد +</button>' +
            '<button class="sheet-secondary" data-act="move" data-id="' + it.id + '" data-kind="out">صادر −</button></div>' +
            '<div class="field-row"><div><div class="field-label">حد الطلب</div><div class="field-hint">' + (low ? 'الرصيد تحت الحد' : 'الرصيد فوق الحد') + '</div></div>' +
            '<div class="stepper"><button data-act="low-dec" data-id="' + it.id + '">−</button><b>' + it.low + '</b><button data-act="low-inc" data-id="' + it.id + '">+</button></div></div>' +
            mini +
            '<h3 class="mini-title">التفاصيل</h3>' +
            '<input class="sheet-input" id="item-name" value="' + esc(ui.nameDraft === null ? it.name : ui.nameDraft) + '" placeholder="اسم الصنف" autocomplete="off">' +
            '<div class="grid2">' +
            '<label class="fld"><span class="fld-label">الوحدة</span>' +
            '<input class="sheet-input" id="item-unit" value="' + esc(ui.unitDraft === null ? it.unit : ui.unitDraft) + '" placeholder="علبة"></label>' +
            '<label class="fld"><span class="fld-label">سعر البيع</span>' +
            '<input class="sheet-input" id="item-price" type="number" inputmode="decimal" min="0" step="0.01" value="' + esc(ui.priceDraft === null ? (it.price || '') : ui.priceDraft) + '" placeholder="0.00"></label>' +
            '<label class="fld fld-wide"><span class="fld-label">تاريخ الصلاحية</span>' +
            '<input class="sheet-input" id="item-exp" type="date" value="' + esc(ui.expDraft === null ? it.exp : ui.expDraft) + '"></label>' +
            '</div>' +
            '<button class="sheet-secondary" data-act="save-details" data-id="' + it.id + '">حفظ التفاصيل</button>' +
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
        var hint = isIn ? 'المخزن فيه دلوقتي ' + arUnit(it.qty, it.unit) : 'المتاح ' + arUnit(it.qty, it.unit) + ' بس';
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
            (hasDemo()
                ? '<button class="sheet-row" data-act="clear-demo">امسح الأصناف التجريبية</button>'
                : '<button class="sheet-row" data-act="seed-demo">املأ التطبيق بأصناف تجريبية</button>') +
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
            '<p class="hint">مخزن الصيدلية — نسخة ' + APP_VER + ' · بناء ' + BUILD + '.</p>' +
            '<p class="hint">كل حاجة بتتسجل على الموبايل نفسه، مفيش سيرفر ومفيش حساب.</p>' +
            '<p class="hint">لو حسيت إن الشكل قديم، دوس «حدّث التطبيق» — بيمسح النسخة المخزّنة ويجيب اللي على النت. بياناتك مش هتتأثر.</p>' +
            '<button class="sheet-secondary" data-act="force-update">حدّث التطبيق</button>' +
            '<p class="hint">اللي جاي: الكاشير والنقدية، وبعدهم العملاء والآجل.</p>' +
            '<button class="sheet-ghost" data-act="close">إغلاق</button>'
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
        var unitEl = document.getElementById('add-unit');
        var priceEl = document.getElementById('add-price');
        var expEl = document.getElementById('add-exp');
        if (nameEl) ui.addName = nameEl.value;
        if (qtyEl) ui.addQty = qtyEl.value;
        if (unitEl) ui.addUnit = unitEl.value;
        if (priceEl) ui.addPrice = priceEl.value;
        if (expEl) ui.addExp = expEl.value;
        var name = (nameEl ? nameEl.value : '').trim();
        if (!name) { ui.err = 'اكتب اسم الصنف الأول.'; render(); return; }
        for (var i = 0; i < data.items.length; i++) {
            if (norm(data.items[i].name) === norm(name)) {
                ui.err = 'الصنف ده موجود بالفعل. اقفله من اللستة وزوّد رصيده.';
                render();
                return;
            }
        }
        var qty = Math.max(0, Math.round(num(qtyEl ? qtyEl.value : 0, 0)));
        var now = Date.now();
        var item = {
            id: uid(),
            name: name,
            qty: 0,
            low: ui.addLow,
            unit: (unitEl && unitEl.value.trim()) ? unitEl.value.trim().slice(0, 14) : 'علبة',
            price: Math.max(0, num(priceEl ? priceEl.value : 0, 0)),
            exp: /^\d{4}-\d{2}-\d{2}$/.test(expEl ? expEl.value : '') ? expEl.value : '',
            at: now,
            upd: now
        };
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
        ui.addUnit = '';
        ui.addPrice = '';
        ui.addExp = '';
        flashItem(item.id);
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
            ui.moveErr = 'المتاح ' + arUnit(it.qty, it.unit) + ' بس.';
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
        flashItem(it.id);
        toast(ui.kind === 'in' ? ('اتضاف ' + q + ' · ' + it.name) : ('اتخصم ' + q + ' · ' + it.name));
    }

    function saveDetails(id) {
        var it = findItem(id);
        if (!it) return;
        var nameEl = document.getElementById('item-name');
        var unitEl = document.getElementById('item-unit');
        var priceEl = document.getElementById('item-price');
        var expEl = document.getElementById('item-exp');
        if (nameEl) ui.nameDraft = nameEl.value;
        if (unitEl) ui.unitDraft = unitEl.value;
        if (priceEl) ui.priceDraft = priceEl.value;
        if (expEl) ui.expDraft = expEl.value;
        var v = (nameEl ? nameEl.value : '').trim();
        if (!v) { ui.err = 'الاسم ما ينفعش يبقى فاضي.'; render(); return; }
        for (var i = 0; i < data.items.length; i++) {
            if (data.items[i].id !== id && norm(data.items[i].name) === norm(v)) {
                ui.err = 'في صنف تاني بالاسم ده.';
                render();
                return;
            }
        }
        it.name = v;
        it.unit = (unitEl && unitEl.value.trim()) ? unitEl.value.trim().slice(0, 14) : 'علبة';
        it.price = Math.max(0, num(priceEl ? priceEl.value : 0, 0));
        it.exp = /^\d{4}-\d{2}-\d{2}$/.test(expEl ? expEl.value : '') ? expEl.value : '';
        it.upd = Date.now();
        save();
        ui.err = '';
        ui.nameDraft = null;
        ui.unitDraft = null;
        ui.priceDraft = null;
        ui.expDraft = null;
        toast('اتحفظت التفاصيل');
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

    function forceUpdate() {
        var done = function () { location.reload(); };
        try {
            if (window.caches && caches.keys) {
                caches.keys().then(function (keys) {
                    return Promise.all(keys.map(function (k) { return caches.delete(k); }));
                }).then(function () {
                    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
                        return navigator.serviceWorker.getRegistrations().then(function (rs) {
                            return Promise.all(rs.map(function (r) { return r.unregister(); }));
                        });
                    }
                }).then(done).catch(done);
                return;
            }
        } catch (e) { /* fall through */ }
        done();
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
                ui.addUnit = '';
                ui.addPrice = '';
                ui.addExp = '';
                ui.err = '';
                ui.sheet = 'add';
                ui.focus = 'add-name';
                render();
                return;
            case 'open': {
                var openedItem = findItem(ds.id);
                ui.itemId = ds.id;
                ui.nameDraft = null;
                ui.unitDraft = null;
                ui.priceDraft = null;
                ui.expDraft = null;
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
            case 'force-update': forceUpdate(); return;
            case 'seed-demo': seedDemo(); ui.sheet = null; toast('اتضافت أصناف تجريبية'); return;
            case 'clear-demo': clearDemo(); return;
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
            case 'save-details': saveDetails(ds.id); return;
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
        if (id === 'add-unit') { ui.addUnit = e.target.value; return; }
        if (id === 'add-price') { ui.addPrice = e.target.value; return; }
        if (id === 'add-exp') { ui.addExp = e.target.value; return; }
        if (id === 'item-name') { ui.nameDraft = e.target.value; return; }
        if (id === 'item-unit') { ui.unitDraft = e.target.value; return; }
        if (id === 'item-price') { ui.priceDraft = e.target.value; return; }
        if (id === 'item-exp') { ui.expDraft = e.target.value; return; }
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
        var fresh = false;
        try { fresh = !localStorage.getItem(DATA_KEY); } catch (e) { fresh = false; }
        if (fresh && !data.items.length) seedDemo();
        window.addEventListener('online', function () { render(); });
        window.addEventListener('offline', function () { render(); });
        render();
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', function () {
                navigator.serviceWorker.register('sw.js').then(function (reg) {
                    if (reg && reg.update) reg.update().catch(function () { /* ignore */ });
                }).catch(function () { /* offline first load */ });
            });
            var reloaded = false;
            navigator.serviceWorker.addEventListener('controllerchange', function () {
                if (reloaded) return;
                reloaded = true;
                try { if (sessionStorage.getItem('makhzan.reloaded') === '1') return; sessionStorage.setItem('makhzan.reloaded', '1'); } catch (e) { /* ignore */ }
                setTimeout(function () { location.reload(); }, 300);
            });
        }
    }

    boot();
})();
