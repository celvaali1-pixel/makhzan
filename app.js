(function () {
    'use strict';

    var DATA_KEY = 'makhzan.data.v1';
    var THEME_KEY = 'makhzan.theme.v1';
    var APP_VER = 58;
    var BUILT_AT = 1797275544426;
    function buildStamp() {
        var d = new Date(BUILT_AT);
        var p2 = function (n) { return n < 10 ? '0' + n : '' + n; };
        return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + ' · ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
    }
    var BUILD = buildStamp();
    var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

    var root = document.getElementById('root');
    var data = blank();
    var db = null;
    var saveTimer = 0;
    var ui = {
        tab: 'sell', sheet: null, itemId: null, moveId: null, kind: 'in',
        theme: loadTheme(), search: '', toast: null, toastTimer: 0, focus: null,
        addLow: 5, addName: '', addQty: '', addUnit: '', addPrice: '', addExp: '', moveQty: 1,
        nameDraft: null, unitDraft: null, priceDraft: null, expDraft: null, flash: null,
        restoreText: '', confirmRestore: false, confirmDelete: false, confirmWipe: false,
        cashKind: 'out', cashAmount: '', cashReason: '',
        err: '', moveErr: '',
        sellLines: [], sellSearch: '', sellCustomer: '', lineId: null, linePrice: '',
        stockFilter: 'all', stockSort: 'name', catFilter: '', catDraft: '',
        custId: null, custName: '', custPhone: '', custNewFor: '', payAmt: '', invId: null, addCat: '', impDone: 0, impTotal: 0,
        moveExp: '', moveCost: '', moveNo: '',
        pinv: null, plId: null, plQty: '', plBonus: '', plCost: '', plExp: '', plNo: '',
        limit: 40, impRows: null, impHead: 0, impHeadRow: [], impMap: null, impCount: 0,
        impPreview: null, impFile: '', impBusy: false, impErr: '',
        retInv: null, retQty: {}, retMode: 'restock', srBatch: null, srQty: 1, needText: '', adjDir: 'debit', adjAmt: '', adjWhy: '', confirmCustDel: false, altFrom: null, altSearch: '', closeCounted: '', payMethod: 'cash'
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
            items: [], moves: [], invoices: [], customers: [], payments: [], adjustments: [], altLinks: [], closes: [], batches: [], purchases: [], returns: [], supplierReturns: [],
            settings: { lowDefault: 5 },
            cashMoves: [],
            cash: null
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
                qty: Math.round(num(i.qty, 0)),
                low: Math.max(0, Math.round(num(i.low, defLow))),
                unit: String(i.unit == null || i.unit === '' ? 'علبة' : i.unit).slice(0, 14),
                packUnit: String(i.packUnit || '').slice(0, 14),
                packSize: Math.max(1, Math.round(num(i.packSize, 1))),
                splittable: i.splittable === true,
                price: Math.max(0, num(i.price, 0)),
                exp: /^\d{4}-\d{2}-\d{2}$/.test(String(i.exp || '')) ? String(i.exp) : '',
                cat: String(i.cat || '').slice(0, 20) || classifyName(String(i.name || '')),
                catManual: i.catManual === true,
                nameEn: String(i.nameEn || '').slice(0, 60),
                ing: String(i.ing || '').slice(0, 60),
                form: String(i.form || '').slice(0, 20),
                pack: String(i.pack || '').slice(0, 24),
                supplier: String(i.supplier || '').slice(0, 40),
                tracked: i.tracked === true || num(i.qty, 0) !== 0,
                lastCost: Math.max(0, num(i.lastCost, 0)),
                overSold: Math.max(0, num(i.overSold, 0)),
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
                qty: Math.abs(Math.round(num(m.qty, 0))),
                note: String(m.note || ''),
                inv: String(m.inv || ''),
                at: num(m.at, Date.now()),
                upd: num(m.upd, num(m.at, 0)),
                _r: Number(m._r) || 0
            };
        });
        out.invoices = (Array.isArray(raw.invoices) ? raw.invoices : []).filter(function (v) {
            return v && typeof v === 'object';
        }).map(function (v) {
            var lines = (Array.isArray(v.lines) ? v.lines : []).filter(function (l) {
                return l && typeof l === 'object' && String(l.name || '').trim();
            }).map(function (l) {
                return {
                    lid: l.lid || uid(),
                    itemId: String(l.itemId || ''),
                    name: String(l.name).trim(),
                    qty: Math.max(1, Math.round(num(l.qty, 1))),
                    per: Math.max(1, Math.round(num(l.per, 1))),
                    price: Math.max(0, num(l.price, 0)),
                    cost: Math.max(0, num(l.cost, 0)),
                    over: Math.max(0, num(l.over, 0))
                };
            });
            var total = 0;
            for (var li = 0; li < lines.length; li++) total += lines[li].qty * lines[li].price;
            return {
                id: v.id || uid(),
                at: num(v.at, Date.now()),
                upd: num(v.upd, num(v.at, 0)),
                _r: Number(v._r) || 0,
                lines: lines,
                total: Math.round((isFinite(num(v.total, NaN)) ? num(v.total, total) : total) * 100) / 100,
                customerId: String(v.customerId || ''),
                paid: v.paid !== false,
                oversell: Math.max(0, Math.round(num(v.oversell, 0))),
                demo: v.demo === true
            };
        });
        out.cashMoves = (Array.isArray(raw.cashMoves) ? raw.cashMoves : []).filter(function (m) {
            return m && typeof m === 'object';
        }).map(function (m) {
            return {
                id: m.id || uid(), at: num(m.at, Date.now()),
                upd: num(m.upd, num(m.at, 0)),
                _r: Number(m._r) || 0,
                kind: m.kind === 'in' ? 'in' : 'out',
                amount: Math.round(Math.max(0, num(m.amount, 0)) * 100) / 100,
                reason: String(m.reason || '').slice(0, 40)
            };
        });
        out.customers = (Array.isArray(raw.customers) ? raw.customers : []).filter(function (c) {
            return c && typeof c === 'object' && String(c.name || '').trim();
        }).map(function (c) {
            return {
                id: c.id || uid(),
                name: String(c.name).trim().slice(0, 40),
                phone: String(c.phone || '').slice(0, 20),
                balance: num(c.balance, 0),
                at: num(c.at, Date.now()),
                upd: num(c.upd, Date.now()),
                demo: c.demo === true
            };
        });
        out.purchases = (Array.isArray(raw.purchases) ? raw.purchases : []).filter(function (v) {
            return v && typeof v === 'object';
        }).map(function (v) {
            return {
                id: v.id || uid(), at: num(v.at, Date.now()),
                upd: num(v.upd, num(v.at, 0)),
                _r: Number(v._r) || 0,
                supplier: String(v.supplier || '').slice(0, 40),
                no: String(v.no || '').slice(0, 24),
                total: Math.round(num(v.total, 0) * 100) / 100,
                paid: v.paid !== false,
                lines: (Array.isArray(v.lines) ? v.lines : []).length
            };
        });
        out.batches = (Array.isArray(raw.batches) ? raw.batches : []).filter(function (b) {
            return b && typeof b === 'object' && b.itemId;
        }).map(function (b) {
            return {
                id: b.id || uid(),
                itemId: String(b.itemId),
                qty: Math.round(num(b.qty, 0)),
                exp: /^\d{4}-\d{2}-\d{2}$/.test(String(b.exp || '')) ? String(b.exp) : '',
                cost: Math.max(0, num(b.cost, 0)),
                no: String(b.no || '').slice(0, 20),
                at: num(b.at, Date.now()),
                upd: num(b.upd, num(b.at, 0)),
                _r: Number(b._r) || 0
            };
        });
        out.payments = (Array.isArray(raw.payments) ? raw.payments : []).filter(function (p) {
            return p && typeof p === 'object';
        }).map(function (p) {
            return {
                id: p.id || uid(),
                customerId: String(p.customerId || ''),
                amount: Math.max(0, num(p.amount, 0)),
                note: String(p.note || ''),
                at: num(p.at, Date.now()),
                upd: num(p.upd, num(p.at, 0)),
                _r: Number(p._r) || 0
            };
        });
        return out;
    }

    function idbOpen(cb) {
        if (!window.indexedDB) { cb(false); return; }
        try {
            var req = indexedDB.open('makhzan', 1);
            req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
            req.onsuccess = function () { db = req.result; cb(true); };
            req.onerror = function () { db = null; cb(false); };
        } catch (e) { db = null; cb(false); }
    }

    function idbGet(key, cb) {
        if (!db) { cb(null); return; }
        try {
            var tx = db.transaction('kv', 'readonly');
            var rq = tx.objectStore('kv').get(key);
            rq.onsuccess = function () { cb(rq.result || null); };
            rq.onerror = function () { cb(null); };
        } catch (e) { cb(null); }
    }

    function idbPut(key, value, cb) {
        if (!db) { if (cb) cb(false); return; }
        try {
            var tx = db.transaction('kv', 'readwrite');
            tx.objectStore('kv').put(value, key);
            tx.oncomplete = function () { if (cb) cb(true); };
            tx.onerror = function () { if (cb) cb(false); };
        } catch (e) { if (cb) cb(false); }
    }

    function loadLocal() {
        try { return JSON.parse(localStorage.getItem(DATA_KEY) || 'null'); } catch (e) { return null; }
    }

    /* ---------------- store: union by id + per-record guard ----------------
       كل سجل ليه id ثابت ونسخة (_r) ووقت تعديل. الحفظ بقى اتحاد (union) بالسجل،
       مش استبدال للستور كله، فتاب قديم مستحيل يمسح سجل مش شايفه. */
    var REC_KINDS = ['items', 'moves', 'invoices', 'customers', 'payments', 'adjustments', 'altLinks', 'closes', 'batches', 'purchases', 'returns', 'supplierReturns', 'cashMoves'];
    var PING_KEY = 'makhzan.ping.v1';

    function storeRev(d) { return Number(d && d.rev) || 0; }
    /* أي تعديل على سجل موجود لازم يبصم نسخته، وإلا الدمج بيرجّع النسخة القديمة ويكتب فوق التعديل */
    function touch(rec) {
        if (!rec || typeof rec !== 'object') return rec;
        rec.upd = Date.now();
        rec._r = (Number(rec._r) || 0) + 1;
        return rec;
    }
    function recRev(r) { return Number(r && r._r) || 0; }
    function recTime(r) { return Number(r && (r.upd || r.at)) || 0; }
    function recNewer(a, b) {
        var ta = recTime(a), tb = recTime(b);
        if (ta !== tb) return ta > tb;
        return recRev(a) > recRev(b);
    }

    function mergeStore(primary, secondary) {
        var out = primary, added = { moves: [], invoices: [], payments: [] };
        if (!out) return { store: secondary, added: added };
        if (!secondary) return { store: out, added: added };
        /* استرجاع نسخة أو مسح: النسخة الأحدث بعلامة wipe بتاخد مكانها كاملة */
        if (Number(secondary.wipe || 0) > Number(out.wipe || 0)) {
            return { store: secondary, added: added };
        }
        for (var k = 0; k < REC_KINDS.length; k++) {
            var key = REC_KINDS[k];
            var p = Array.isArray(out[key]) ? out[key] : [];
            var s = Array.isArray(secondary[key]) ? secondary[key] : [];
            if (!s.length) { out[key] = p; continue; }
            var byId = {}, order = [], loose = [], i, r, rid;
            for (i = 0; i < p.length; i++) {
                r = p[i];
                rid = r && r.id ? String(r.id) : '';
                if (rid) { byId[rid] = r; order.push(rid); } else { loose.push(r); }
            }
            for (i = 0; i < s.length; i++) {
                r = s[i];
                rid = r && r.id ? String(r.id) : '';
                if (!rid) { loose.push(r); continue; }
                if (!byId[rid]) {
                    byId[rid] = r; order.push(rid);
                    if (key === 'moves' || key === 'invoices' || key === 'payments') added[key].push(r);
                } else if (recNewer(r, byId[rid])) {
                    byId[rid] = r;
                }
            }
            var merged = [];
            for (i = 0; i < order.length; i++) merged.push(byId[order[i]]);
            for (i = 0; i < loose.length; i++) merged.push(loose[i]);
            out[key] = merged;
        }
        return { store: out, added: added };
    }

    /* الأرقام المشتقة بتتحسب من السجلات، مش بتتنقل كرقم مستقل */
    function recomputeBatches(store) {
        var initByBatch = {}, useByBatch = {}, i;
        var moves = Array.isArray(store.moves) ? store.moves : [];
        for (i = 0; i < moves.length; i++) {
            var m = moves[i];
            if (!m) continue;
            if (m.batchId && m.kind === 'in') initByBatch[m.batchId] = (initByBatch[m.batchId] || 0) + (Number(m.qty) || 0);
            if (Array.isArray(m.batchUse)) {
                for (var j = 0; j < m.batchUse.length; j++) {
                    var u = m.batchUse[j];
                    if (u && u.id) useByBatch[u.id] = (useByBatch[u.id] || 0) + (Number(u.qty) || 0);
                }
            }
        }
        var bs = Array.isArray(store.batches) ? store.batches : [];
        var sumByItem = {};
        for (i = 0; i < bs.length; i++) {
            var b = bs[i];
            if (!b || !b.id) continue;
            if (initByBatch[b.id] != null) {
                b.qty = Math.max(0, Math.round((initByBatch[b.id] - (useByBatch[b.id] || 0)) * 1000) / 1000);
            }
            sumByItem[b.itemId] = (sumByItem[b.itemId] || 0) + (Number(b.qty) || 0);
        }
        /* رصيد كل صنف بيتحسب من الدفتر، وتلات حالات بس:
           1) ليه دفعات  -> مجموع دفعاته (والدفعات نفسها متحسبة من الحركة)
           2) مفيش دفعات بس ليه حركة -> الداخل ناقص الخارج من الحركة
           3) مفيش دفعات ومفيش حركة (صنف مستورد لسه مااتحركش) -> سايبه زي ما الاستيراد كتبه */
        var inByItem = {}, outByItem = {}, movedItems = {};
        for (i = 0; i < moves.length; i++) {
            var mv = moves[i];
            if (!mv || !mv.itemId) continue;
            movedItems[mv.itemId] = true;
            var qv = Number(mv.qty) || 0;
            if (mv.kind === 'in') inByItem[mv.itemId] = (inByItem[mv.itemId] || 0) + qv;
            else outByItem[mv.itemId] = (outByItem[mv.itemId] || 0) + qv;
        }
        for (i = 0; i < store.items.length; i++) {
            var itm = store.items[i];
            if (!itm || !itm.id) continue;
            if (movedItems[itm.id]) {
                /* الحركة هي الحقيقة: كل بيع وشراء ومرتجع بيسيب حركة، والدفعات تفصيلة جواها */
                itm.qty = Math.round(((inByItem[itm.id] || 0) - (outByItem[itm.id] || 0)) * 1000) / 1000;
                itm.stockSrc = 'ledger';
            } else if (Object.prototype.hasOwnProperty.call(sumByItem, itm.id)) {
                itm.qty = Math.round(sumByItem[itm.id] * 1000) / 1000;
                itm.stockSrc = 'batches';
            }
            /* الحالة التالتة: مفيش دفعات ومفيش حركة — الرقم بتاع الاستيراد بيفضل مكانه */
        }
        /* الدفعات بتظبط نفسها: أي فرق بين مجموع الدفعات ورصيد الدفتر بيتحمّل على أقدم دفعة،
           فالدفعات القديمة اللي اتسجلت قبل ما نربطها بالحركة بتصلّح نفسها أول ما البرنامج يفتح */
        var byItem = {};
        for (i = 0; i < bs.length; i++) {
            var bb = bs[i];
            if (!bb || !bb.id || !bb.itemId) continue;
            if (!byItem[bb.itemId]) byItem[bb.itemId] = [];
            byItem[bb.itemId].push(bb);
        }
        var healed = 0;
        for (var iid in byItem) {
            if (!Object.prototype.hasOwnProperty.call(byItem, iid)) continue;
            var list = byItem[iid], target = null;
            for (i = 0; i < store.items.length; i++) {
                if (store.items[i] && store.items[i].id === iid) { target = Number(store.items[i].qty) || 0; break; }
            }
            if (target === null) continue;
            list.sort(function (a, b) {
                var ea = a.exp || '9999-12-31', eb = b.exp || '9999-12-31';
                if (ea !== eb) return ea < eb ? -1 : 1;
                return (a.at || 0) - (b.at || 0);
            });
            var sum = 0, k;
            for (k = 0; k < list.length; k++) sum += Number(list[k].qty) || 0;
            var diff = Math.round((target - sum) * 1000) / 1000;
            if (Math.abs(diff) < 0.001) continue;
            healed++;
            if (diff > 0) {
                list[0].qty = Math.round(((Number(list[0].qty) || 0) + diff) * 1000) / 1000;
                list[0].healed = true;
            } else {
                var left = -diff;
                for (k = 0; k < list.length && left > 0; k++) {
                    var take = Math.min(Number(list[k].qty) || 0, left);
                    if (take <= 0) continue;
                    list[k].qty = Math.round(((Number(list[k].qty) || 0) - take) * 1000) / 1000;
                    list[k].healed = true;
                    left = Math.round((left - take) * 1000) / 1000;
                }
            }
        }
        store.batchesHealed = healed;
        return store;
    }

    function applyAdded(store, added) {
        var i, it;
        var byItem = {};
        for (i = 0; i < store.items.length; i++) { it = store.items[i]; if (it && it.id) byItem[it.id] = it; }
        for (i = 0; i < added.moves.length; i++) {
            var m = added.moves[i];
            var target = byItem[m.itemId];
            if (!target) continue;
            var q = Number(m.qty) || 0;
            target.qty = Math.round(((Number(target.qty) || 0) + (m.kind === 'in' ? q : -q)) * 1000) / 1000;
        }
        var byCust = {};
        for (i = 0; i < store.customers.length; i++) { var c = store.customers[i]; if (c && c.id) byCust[c.id] = c; }
        /* الأرصدة مش بتتعدّل هنا — بتتحسب من السجلات في recomputeBalances */
        return store;
    }

    function reconcile(primary, secondary) {
        var res = mergeStore(primary, secondary);
        var store = res.store;
        store = applyAdded(store, res.added);
        store = migrateDayKeys(store);
        store = recomputeBalances(store);
        store = recomputeBatches(store);
        /* القيم المفردة اللي مش سجلات: بناخد الأحدث منها، مش الأقدم */
        store.lastBackup = Math.max(Number(store.lastBackup) || 0, Number(secondary && secondary.lastBackup) || 0);
        store.rev = Math.max(storeRev(primary), storeRev(secondary)) + 1;
        return store;
    }

    /* كتابة نهائية: للاسترجاع والمسح فقط — بتستبدل الستور ومش بتعمل اتحاد */
    function commitReplace(cb) {
        data.rev = storeRev(data) + 1;
        data.savedAt = Date.now();
        data.wipe = Date.now();
        persistLocal();
        if (!db) { pingTabs(); if (cb) cb(true); return; }
        idbPut('data', data, function (ok) { pingTabs(); if (cb) cb(ok); });
    }

    /* رصيد العميل = مجموع السجلات: فواتير آجلة − دفعات + تسويات − مرتجعات */
    function recomputeBalances(store) {
        var bal = {};
        var i, j;
        var custs = Array.isArray(store.customers) ? store.customers : [];
        for (i = 0; i < custs.length; i++) if (custs[i] && custs[i].id) bal[custs[i].id] = 0;
        var invs = Array.isArray(store.invoices) ? store.invoices : [];
        for (i = 0; i < invs.length; i++) {
            var v = invs[i];
            if (!v || !v.customerId || v.paid === true) continue;
            if (!Object.prototype.hasOwnProperty.call(bal, v.customerId)) continue;
            bal[v.customerId] += num(v.total, 0);
        }
        var pays = Array.isArray(store.payments) ? store.payments : [];
        for (i = 0; i < pays.length; i++) {
            var p = pays[i];
            if (!p || !p.customerId || !Object.prototype.hasOwnProperty.call(bal, p.customerId)) continue;
            bal[p.customerId] -= num(p.amount, 0);
        }
        var adjs = Array.isArray(store.adjustments) ? store.adjustments : [];
        for (i = 0; i < adjs.length; i++) {
            var a = adjs[i];
            if (!a || !a.customerId || !Object.prototype.hasOwnProperty.call(bal, a.customerId)) continue;
            bal[a.customerId] += num(a.amount, 0);
        }
        var rets = Array.isArray(store.returns) ? store.returns : [];
        for (i = 0; i < rets.length; i++) {
            var r = rets[i];
            if (!r || !r.customerId || !Object.prototype.hasOwnProperty.call(bal, r.customerId)) continue;
            if (r.value == null) continue;
            bal[r.customerId] -= num(r.value, 0);
        }
        for (i = 0; i < custs.length; i++) {
            var c = custs[i];
            if (!c || !c.id) continue;
            var v2 = Math.round(bal[c.id] * 100) / 100;
            if (Math.abs((Number(c.balance) || 0) - v2) > 0.001) c.balance = v2;
        }
        return store;
    }

    function persistLocal() {
        try { localStorage.setItem(DATA_KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
    }

    function pingTabs() {
        try { localStorage.setItem(PING_KEY, String(Date.now())); } catch (e) { /* ignore */ }
    }

    function ensureReturns() { if (!Array.isArray(data.returns)) data.returns = []; }

    /* الحفظ: اتحاد مع اللي متخزن + كتابة واحدة، مش استبدال أعمى */
    function commit(cb) {
        data.savedAt = Date.now();
        data.draft = { lines: ui.sellLines || [], customer: ui.sellCustomer || '', at: Date.now() };
        if (!db) { persistLocal(); pingTabs(); if (cb) cb(true); return; }
        idbGet('data', function (stored) {
            var base = stored && typeof stored === 'object' ? normalize(stored) : null;
            if (base) { data = reconcile(base, data); } else { data.rev = storeRev(data) + 1; }
            idbPut('data', data, function (ok) {
                if (!ok) { if (!persistLocal()) ui.toast = 'مش قادر أحفظ على الموبايل'; }
                pingTabs();
                if (cb) cb(ok);
            });
        });
    }

    function save() {
        data.savedAt = Date.now();
        data.draft = { lines: ui.sellLines || [], customer: ui.sellCustomer || '', at: Date.now() };
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(function () {
            saveTimer = 0;
            commit();
        }, 250);
    }

    /* لو الشاشة اتقفلت أو الصفحة اتقفلت قبل ما الحفظ المؤجل يخلص، احفظ حالاً */
    function flushSave() {
        if (!saveTimer) return;
        clearTimeout(saveTimer);
        saveTimer = 0;
        /* localStorage مكتوب فورًا (متزامن) عشان يخلص قبل ما الصفحة تتقفل، والـIDB بيتبعه */
        persistLocal();
        commit();
    }
    var pulling = false;
    function pullOtherTabs() {
        if (pulling || !db) return;
        pulling = true;
        idbGet('data', function (stored) {
            pulling = false;
            if (!stored || typeof stored !== 'object') return;
            if (storeRev(stored) <= storeRev(data)) return;
            data = reconcile(normalize(stored), data);
            idbPut('data', data, function () { /* ignore */ });
            restoreDraft();
            render();
        });
    }
    window.addEventListener('storage', function (e) {
        if (!e || (e.key !== PING_KEY && e.key !== DATA_KEY)) return;
        pullOtherTabs();
    });
    window.addEventListener('pagehide', flushSave);
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') { flushSave(); return; }
        pullOtherTabs();
    });

    /* حفظ فوري متزامن: بيتكتب قبل ما الواجهة تأكد العملية، فالضياع = صفر */
    function saveNow() {
        data.savedAt = Date.now();
        data.draft = { lines: ui.sellLines || [], customer: ui.sellCustomer || '', at: Date.now() };
        var ok = persistLocal();
        if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
        commit();
        return ok;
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

    function batchesOf(itemId) {
        return data.batches.filter(function (b) { return b.itemId === itemId; })
            .sort(function (a, b) {
                var ea = a.exp || '9999-12-31', eb = b.exp || '9999-12-31';
                if (ea !== eb) return ea < eb ? -1 : 1;
                return a.at - b.at;
            });
    }
    function todayStr() { return dayKey(Date.now()); }
    function availableQty(it) {
        if (!it) return 0;
        var bs = batchesOf(it.id);
        if (!bs.length) return it.qty;
        var n = 0, t = todayStr();
        for (var i = 0; i < bs.length; i++) {
            if (bs[i].exp && bs[i].exp < t) continue;
            n += bs[i].qty;
        }
        /* المتاح مايزيدش عن رصيد الدفتر، لو الدفعات فيها رقم قديم مش متسجل في الحركة */
        return Math.min(n, Number(it.qty) || 0);
    }
    function expiredQty(it) {
        if (!it) return 0;
        var bs = batchesOf(it.id), n = 0, t = todayStr();
        for (var i = 0; i < bs.length; i++) if (bs[i].exp && bs[i].exp < t) n += bs[i].qty;
        return n;
    }
    function nearestExp(it) {
        var bs = batchesOf(it.id), t = todayStr();
        for (var i = 0; i < bs.length; i++) {
            if (bs[i].qty > 0 && (!bs[i].exp || bs[i].exp >= t)) return bs[i].exp || '';
        }
        return '';
    }
    function consumeFefo(itemId, take, at) {
        var bs = batchesOf(itemId), left = take, t = dayKey(at), costSum = 0, used = [];
        for (var i = 0; i < bs.length && left > 0; i++) {
            var b = bs[i];
            if (b.exp && b.exp < t) continue;
            var q = Math.min(b.qty, left);
            if (q <= 0) continue;
            b.qty -= q;
            left -= q;
            costSum += q * (b.cost || 0);
            used.push({ id: b.id, no: b.no, exp: b.exp, qty: q, cost: b.cost || 0 });
        }
        if (left > 0) used.push({ no: '', exp: '', qty: left, cost: 0 });
        return { used: used, cost: take ? costSum / take : 0 };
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
        return data.items.filter(function (i) { return i.tracked && i.qty <= i.low; })
            .sort(function (a, b) { return a.qty - b.qty || a.name.localeCompare(b.name, 'ar'); });
    }
    function zeroCount() {
        return data.items.filter(function (i) { return i.tracked && i.qty === 0; }).length;
    }
    function stockList() {
        var q = norm(ui.search), cat = ui.catFilter || '';
        var list = data.items.filter(function (i) {
            if (q && (norm(i.name) + ' ' + norm(i.nameEn || '') + ' ' + norm(i.ing || '')).indexOf(q) === -1) return false;
            if (cat && i.cat !== cat) return false;
            if (ui.stockFilter === 'low') return i.qty <= i.low;
            if (ui.stockFilter === 'zero') return i.qty <= 0;
            if (ui.stockFilter === 'neg') return i.qty < 0;
            if (ui.stockFilter === 'need') return i.tracked && i.qty <= i.low;
            if (ui.stockFilter === 'exp') {
                var e = expInfo(i.exp);
                return !!e && (e.past || e.near);
            }
            return true;
        });
        var byName = function (a, b) { return a.name.localeCompare(b.name, 'ar'); };
        if (q) return rankBy(list, q, soldCounts());
        if (ui.stockSort === 'name') return list.sort(byName);
        if (ui.stockSort === 'low') return list.sort(function (a, b) {
            var la = a.qty <= a.low ? 0 : 1, lb = b.qty <= b.low ? 0 : 1;
            if (la !== lb) return la - lb;
            if (la === 0 && a.qty !== b.qty) return a.qty - b.qty;
            return byName(a, b);
        });
        if (ui.stockSort === 'qty') return list.sort(function (a, b) { return b.qty - a.qty || byName(a, b); });
        if (ui.stockSort === 'new') return list.sort(function (a, b) { return b.at - a.at; });
        if (ui.stockSort === 'exp') {
            return list.sort(function (a, b) {
                var ea = expInfo(a.exp), eb = expInfo(b.exp);
                if (!ea && !eb) return byName(a, b);
                if (!ea) return 1;
                if (!eb) return -1;
                return ea.days - eb.days;
            });
        }
        return list.sort(byName);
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
        var m = d.getMonth() + 1, day = d.getDate();
        /* YYYY-MM-DD بالسالب مش موجود، والتاريخ متباعد بأصفار عشان المقارنة النصية مع تواريخ الصلاحية تبقى صح */
        return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
    }

    /* ترحيل مفاتيح الأيام القديمة (كانت من غير +1 للشهر ومن غير أصفار) */
    function migrateDayKeys(store) {
        if (Number(store.dayKeys) >= 2) return store;
        var list = Array.isArray(store.closes) ? store.closes : [];
        for (var i = 0; i < list.length; i++) {
            var d = String(list[i] && list[i].day || '');
            var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(d);
            if (!m) continue;
            var mm = Number(m[2]) + 1, dd = Number(m[3]);
            list[i].day = m[1] + '-' + (mm < 10 ? '0' + mm : mm) + '-' + (dd < 10 ? '0' + dd : dd);
        }
        store.closes = list;
        store.dayKeys = 2;
        return store;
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
        if (n === 1) return one + (/[ةه]$/.test(one) ? ' واحدة' : ' واحد');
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
    /* ---- splash + status bar colour (icon/brand lives in one place: the icon-*.png files) ---- */
    function killSplash() {
        var sp = document.getElementById('splash');
        if (sp && !sp.getAttribute('data-off')) {
            sp.setAttribute('data-off', '1');
            sp.className = 'gone';
            setTimeout(function () { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 340);
        }
        var meta = document.querySelector('meta[name="theme-color"]');
        var dark = document.documentElement.getAttribute('data-theme') === 'dark';
        if (meta) meta.setAttribute('content', dark ? '#18191A' : '#F0F2F5');
    }

    function render() {
        try { killSplash(); } catch (e) {}
        try {
            applyTheme();
            var hasCart = ui.tab === 'sell' && ui.sellLines.length > 0;
            var html = '<div class="app' + (hasCart ? ' has-cart' : '') + '">' + bar() + demoStrip() + tabs() + offlineNote() + '<main class="content">' + view() + '</main>' + foot() + '</div>';
            html += cartBar();
            if (ui.toast) html += '<div class="toast-wrap"><div class="toast" id="toast">' + esc(ui.toast) + '</div></div>';
            if (ui.sheet) html += sheet();
            root.innerHTML = html;
            try {
                var navEl = root.querySelector('.nav');
                if (navEl) document.documentElement.style.setProperty('--nav-h', navEl.offsetHeight + 'px');
            } catch (e2) { /* ignore */ }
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
        var title = 'المخزن', sub = '';
        if (ui.tab === 'purchase') {
            return '<header class="topbar">' +
                '<div class="topbar-text">' +
                '<h1 class="topbar-title">فاتورة شراء</h1>' +
                '<p class="topbar-sub">' + esc(pinvLines().length ? (arCount(pinvLines().length, 'صنف', 'صنفين', 'أصناف') + ' · ' + fmtMoney(pinvTotal())) : 'من غير بنود') + '</p>' +
                '</div>' +
                '<div class="topbar-actions">' +
                '<button class="icon-btn" data-act="back" aria-label="رجوع">‹</button>' +
                '</div></header>';
        }
        if (ui.tab === 'sell') {
            title = 'البيع';
            sub = cartCount() ? (arCount(cartCount(), 'صنف', 'صنفين', 'أصناف') + ' · ' + fmtMoney(cartTotal())) : 'فاتورة جديدة';
        } else if (ui.tab === 'customers') {
            title = 'العملاء';
            sub = data.customers.length ? (arCount(data.customers.length, 'عميل', 'عميلين', 'عملاء') + ' · ' + fmtMoney(owingTotal()) + ' عليهم') : 'لسه مفيش عملاء';
        } else if (ui.tab === 'cash') {
            title = 'الصندوق';
            sub = dayLabel(Date.now());
        } else if (ui.tab === 'reports') {
            title = 'التقارير';
            sub = dayLabel(Date.now());
        } else {
            sub = data.items.length ? (arCount(data.items.length, 'صنف', 'صنفين', 'أصناف') + ' في المخزن') : 'لسه فاضي';
        }
        return '<header class="topbar">' +
            '<div class="topbar-text">' +
            '<h1 class="topbar-title">' + esc(title) + '</h1>' +
            '<p class="topbar-sub">' + esc(sub) + '</p>' +
            '</div>' +
            '<div class="topbar-actions">' +
            '<button class="icon-btn" data-act="menu" aria-label="زيادة">⋯</button>' +
            (ui.tab === 'stock' ? '<button class="icon-btn" data-act="purchase" aria-label="فاتورة شراء">↓</button>' : '') +
            (ui.tab === 'stock' ? '<button class="add-btn" data-act="add" aria-label="صنف جديد">+</button>' : '') +
            '</div></header>';
    }

    var ICON = {
        stock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.2 12 4l9 4.2v7.6L12 20l-9-4.2z"/><path d="M3 8.2 12 12.4l9-4.2"/><path d="M12 12.4V20"/></svg>',
        sell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z"/><path d="M9.2 9h5.6"/><path d="M9.2 13h5.6"/></svg>',
        people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.2" r="3.4"/><path d="M4.8 19.6c1.5-3.3 4.1-5.1 7.2-5.1s5.7 1.8 7.2 5.1"/></svg>',
        cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="12" rx="2.5"/><path d="M3 10.5h18"/><circle cx="16.5" cy="14.5" r="1.4"/></svg>',
        report: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5h16"/><path d="M7.5 19.5V12"/><path d="M12 19.5V5.5"/><path d="M16.5 19.5v-4.8"/></svg>'
    };

    function tabs() {
        var cart = cartCount();
        var items = [
            { id: 'sell', label: 'بيع', icon: 'sell', count: cart },
            { id: 'stock', label: 'مخزن', icon: 'stock', count: 0 },
            { id: 'customers', label: 'عملاء', icon: 'people', count: 0 },
            { id: 'cash', label: 'صندوق', icon: 'cash', count: 0 },
            { id: 'reports', label: 'تقارير', icon: 'report', count: 0 }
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
        if (ui.tab === 'purchase') return purchaseView();
        if (ui.tab === 'sell') return sellView();
        if (ui.tab === 'customers') return customersView();
        if (ui.tab === 'cash') return cashView();
        if (ui.tab === 'reports') return reportsView();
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

    var SEED_CATS = ['مضادات حيوية', 'مسكنات', 'مضادات حيوية', 'برد وسعال', 'مسكنات', 'معدة وهضم', 'معدة وهضم', 'أدوية', 'مضادات حيوية', 'مضادات حيوية', 'مسكنات', 'مسكنات', 'برد وسعال', 'جلد', 'جلد', 'عيون وأنف', 'مستلزمات', 'مستلزمات', 'مستلزمات', 'مستلزمات', 'مستلزمات', 'مستلزمات', 'فيتامينات', 'فيتامينات', 'فيتامينات', 'فيتامينات', 'معدة وهضم', 'جلد', 'جلد', 'مستلزمات'];

    function seedDemo() {
        var now = Date.now();
        for (var i = 0; i < SEED.length; i++) {
            var r = SEED[i], id = uid(), at = now - (SEED.length - i) * 60000;
            data.items.push({
                id: id, name: r[0], qty: r[1], low: r[2], unit: r[3],
                price: r[4], exp: r[5], cat: SEED_CATS[i] || '', at: at, upd: at, demo: true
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
            return '<button class="alert alert-bad" data-act="filter" data-v="zero">' +
                '<span class="alert-dot"></span>' +
                '<span class="alert-text">' + arStatus(zero, 'صنف', 'صنفين', 'أصناف', 'خلص', 'خلصوا', ' من المخزن') + '</span>' +
                '<svg class="alert-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6 9 12l5.5 6"/></svg></button>';
        }
        if (low.length) {
            return '<button class="alert alert-warn" data-act="filter" data-v="low">' +
                '<span class="alert-dot"></span>' +
                '<span class="alert-text">' + arStatus(low.length, 'صنف', 'صنفين', 'أصناف', 'محتاج طلب', 'محتاجين طلب', '') + '</span>' +
                '<svg class="alert-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6 9 12l5.5 6"/></svg></button>';
        }
        return '<div class="alert alert-ok">' +
            '<span class="alert-dot"></span>' +
            '<span class="alert-text">كل الأصناف فوق حد الطلب</span></div>';
    }

    function cardHtml(it) {
        var neg = it.qty < 0;
        var zero = it.qty === 0 && it.tracked, low = it.tracked && it.qty <= it.low;
        var cls = 'card' + (low ? ' card-low' : '');
        var chip = neg ? '<span class="chip-zero">مخزن سالب</span>' : (zero ? '<span class="chip-zero">خلص</span>' : (low ? '<span class="chip-low">قرب يخلص</span>' : ''));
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
            '<span class="qty-unit">' + esc(it.unit) + '</span>' +
            ((it.packSize || 1) > 1 ? '<span class="qty-pack">' + esc(Math.floor(it.qty / it.packSize) + ' ' + (it.packUnit || 'عبوة')) + '</span>' : '') +
            '</div>' +
            '</div>' +
            '<div class="level"><span class="level-fill" style="width:' + pct + '%"></span><span class="level-tick" style="inset-inline-start:' + tick + '%"></span></div>' +
            '<div class="card-actions">' +
            '<button class="act act-in" data-act="move" data-id="' + it.id + '" data-kind="in">وارد</button>' +
            '<button class="act" data-act="move" data-id="' + it.id + '" data-kind="out">صادر</button>' +
            '</div>' +
            '</li>';
    }


    /* ---------------- what to order, grouped by supplier ---------------- */
    function supplierOf(it) { return String(it.supplier || '').trim() || 'من غير مورد'; }
    function needGroups() {
        var list = data.items.filter(function (i) { return i.tracked && i.qty <= i.low; });
        list.sort(function (a, b) {
            var sa = supplierOf(a), sb = supplierOf(b);
            if (sa !== sb) return sa.localeCompare(sb, 'ar');
            if (a.qty !== b.qty) return a.qty - b.qty;
            return a.name.localeCompare(b.name, 'ar');
        });
        var groups = [], cur = null;
        for (var i = 0; i < list.length; i++) {
            var s = supplierOf(list[i]);
            if (!cur || cur.name !== s) { cur = { name: s, items: [] }; groups.push(cur); }
            cur.items.push(list[i]);
        }
        return groups;
    }
    function needText() {
        var groups = needGroups(), lines = [];
        for (var g = 0; g < groups.length; g++) {
            lines.push(groups[g].name);
            for (var i = 0; i < groups[g].items.length; i++) {
                var it = groups[g].items[i];
                lines.push('- ' + it.name + ' — عندي ' + it.qty + ' / حد ' + it.low + ' ' + (it.unit || ''));
            }
            lines.push('');
        }
        return lines.join('\n').trim();
    }
    function needView(list) {
        var groups = needGroups();
        if (!groups.length) {
            return '<div class="empty"><p class="empty-title">مفيش حاجة محتاجة طلب</p>' +
                '<p class="empty-text">كل الأصناف فوق حد الطلب.</p></div>';
        }
        var out = '<div class="need-sum"><b>' + esc(arCount(list.length, 'صنف', 'صنفين', 'أصناف')) + '</b>' +
            '<span>' + esc(arCount(groups.length, 'مورد', 'موردين', 'موردين') + ' تطلب منهم') + '</span></div>';
        for (var g = 0; g < groups.length; g++) {
            out += '<div class="need-head"><span>' + esc(groups[g].name) + '</span>' +
                '<span class="need-count">' + esc(arCount(groups[g].items.length, 'صنف', 'صنفين', 'أصناف')) + '</span></div>';
            out += '<ul class="list">';
            for (var i = 0; i < groups[g].items.length; i++) {
                var it = groups[g].items[i];
                out += '<li class="need-row" data-act="open" data-id="' + it.id + '">' +
                    '<span class="need-name">' + esc(it.name) + '</span>' +
                    '<span class="need-qty">' + (it.qty <= 0 ? 'خلص' : it.qty + ' من ' + it.low) + '</span></li>';
            }
            out += '</ul>';
        }
        out += '<button class="sheet-primary need-copy" data-act="copy-need">انسخ القائمة وابعتها للمورد</button>';
        return out;
    }

    function stockView() {
        if (!data.items.length) return emptyState();
        var list = stockList();
        var out = backupNudge() + alertRow();
        var negN = data.items.filter(function (i) { return i.qty < 0; }).length;
        var segs = [['all', 'الكل'], ['need', 'محتاج طلب'], ['zero', 'خلص'], ['neg', 'مخزن سالب' + (negN ? ' ' + negN : '')], ['exp', 'صلاحية قربت']];
        out += '<div class="seg">';
        for (var s = 0; s < segs.length; s++) {
            out += '<button class="' + (ui.stockFilter === segs[s][0] ? 'on' : '') + '" data-act="filter" data-v="' + segs[s][0] + '">' + esc(segs[s][1]) + '</button>';
        }
        out += '</div>';
        var cats = catList();
        if (cats.length) {
            var cc = catCounts();
            out += '<div class="cat-row">';
            out += '<button class="cat' + (ui.catFilter ? '' : ' on') + '" data-act="cat" data-v="">الكل ' + data.items.length + '</button>';
            for (var c = 0; c < cats.length; c++) {
                out += '<button class="cat' + (ui.catFilter === cats[c] ? ' on' : '') + '" data-act="cat" data-v="' + esc(cats[c]) + '">' + esc(cats[c]) + ' ' + (cc[cats[c]] || 0) + '</button>';
            }
            out += '</div>';
        }
        out += '<div class="search-wrap"><svg class="search-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
            '<input class="search" id="q" type="search" placeholder="دوّر على صنف" value="' + esc(ui.search) + '" data-role="search"></div>';
        out += '<div class="list-sort"><span>' + esc(arCount(list.length, 'صنف', 'صنفين', 'أصناف')) + '</span>' +
            '<button data-act="sort-sheet">' + esc(sortLabel()) + '</button></div>';
        if (ui.stockFilter === 'need' && !ui.search) {
            return out + needView(list);
        }
        if (!list.length) {
            return out + '<div class="empty"><p class="empty-title">مفيش صنف بالشروط دي</p><p class="empty-text">جرّب فلتر تاني، أو امسح البحث.</p></div>';
        }
        out += '<ul class="list">';
        var shown = list.slice(0, ui.limit);
        for (var i = 0; i < shown.length; i++) out += cardHtml(shown[i]);
        out += '</ul>';
        if (list.length > shown.length) {
            out += '<button class="more-btn" data-act="more">عرض ' + Math.min(40, list.length - shown.length) + ' كمان</button>';
        }
        out += '<button class="link-row" data-act="import-sheet">استيراد قائمة أصناف من ملف</button>';
        return out;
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

    /* ---------------- money + selling ---------------- */
    function fmtMoney(v) {
        var n = Math.round(num(v, 0) * 100) / 100;
        var s = (n % 1 === 0) ? String(n) : n.toFixed(2);
        return s + ' ج.م';
    }
    function cartCount() { return ui.sellLines.length; }
    function cartTotal() {
        var t = 0;
        for (var i = 0; i < ui.sellLines.length; i++) t += ui.sellLines[i].qty * ui.sellLines[i].price;
        return Math.round(t * 100) / 100;
    }
    function lineFor(itemId) {
        for (var i = 0; i < ui.sellLines.length; i++) if (ui.sellLines[i].itemId === itemId) return ui.sellLines[i];
        return null;
    }
    function addToCart(itemId) {
        var it = findItem(itemId);
        if (!it) return;
        var line = lineFor(itemId);
        if (line) { line.qty += 1; }
        else {
            var ps = Math.max(1, it.packSize || 1);
            ui.sellLines.push({ lid: uid(), itemId: it.id, name: it.name, qty: 1, per: ps, price: Math.max(0, num(it.price, 0)) });
        }
        ui.sellSearch = '';
        ui.focus = 'sq';
        save();
        render();
    }
    function bumpLine(lid, d) {
        for (var i = 0; i < ui.sellLines.length; i++) {
            if (ui.sellLines[i].lid === lid) {
                var q = ui.sellLines[i].qty + d;
                if (q <= 0) { ui.sellLines.splice(i, 1); }
                else { ui.sellLines[i].qty = q; }
                save();
                render();
                return;
            }
        }
    }
    function removeLine(lid) {
        ui.sellLines = ui.sellLines.filter(function (l) { return l.lid !== lid; });
        save();
        render();
    }
    function soldCounts() {
        var map = {};
        for (var i = 0; i < data.invoices.length; i++) {
            var v = data.invoices[i];
            if (Date.now() - v.at > 45 * 86400000) continue;
            for (var j = 0; j < v.lines.length; j++) {
                var id = v.lines[j].itemId;
                if (!id) continue;
                map[id] = (map[id] || 0) + v.lines[j].qty;
            }
        }
        return map;
    }
    function topItems() {
        var counts = soldCounts();
        var list = data.items.slice().sort(function (a, b) {
            var ca = counts[a.id] || 0, cb = counts[b.id] || 0;
            if (ca !== cb) return cb - ca;
            return b.upd - a.upd;
        });
        return list.slice(0, 6);
    }
    function lineHtml(l) {
        var it = findItem(l.itemId);
        var stock = it ? it.qty : 0;
        var per = l.per || 1;
        var need = l.qty * per;
        var short = need > stock;
        var ps = it ? Math.max(1, it.packSize || 1) : 1;
        var toggle = (ps > 1 && it && it.splittable)
            ? '<button class="per-btn" data-act="line-per" data-id="' + l.lid + '">' + esc(per > 1 ? 'عبوة' : (it.unit || 'وحدة')) + '</button>'
            : '';
        return '<li class="line">' +
            '<div class="line-main">' +
            '<p class="line-name">' + esc(l.name) + toggle + '</p>' +
            '<p class="line-meta">' + (short
                ? '<span class="line-short">المخزن ' + esc(arUnit(Math.max(0, stock), it ? it.unit : 'علبة')) + ' بس</span>'
                : esc(fmtMoney(l.price) + ' × ' + l.qty)) + '</p>' +
            '</div>' +
            '<div class="line-qty">' +
            '<button data-act="line-dec" data-id="' + l.lid + '" aria-label="أنقص">−</button>' +
            '<b>' + l.qty + '</b>' +
            '<button data-act="line-inc" data-id="' + l.lid + '" aria-label="زوّد">+</button>' +
            '</div>' +
            '<button class="line-price" data-act="line-price" data-id="' + l.lid + '">' + esc(fmtMoney(l.qty * l.price)) + '</button>' +
            '</li>';
    }
    function cartBar() {
        if (!ui.sellLines.length || ui.tab !== 'sell') return '';
        var short = false;
        for (var i = 0; i < ui.sellLines.length; i++) {
            var it = findItem(ui.sellLines[i].itemId);
            if (!it || ui.sellLines[i].qty > it.qty) short = true;
        }
        return '<div class="cart-bar"><div class="cart-inner">' +
            '<div class="cart-text"><span>الإجمالي</span><b>' + esc(fmtMoney(cartTotal())) + '</b></div>' +
            '<button class="cart-btn" data-act="confirm-sale">تم البيع' + (short ? ' · رصيد مش كفاية' : '') + '</button>' +
            '</div></div>';
    }
    function sellItemRow(it, counts) {
        var avail = availableQty(it);
        var zero = avail <= 0, low = it.tracked && avail <= it.low;
        var price = it.price ? fmtMoney(it.price) : 'من غير سعر';
        var sold = counts[it.id] || 0;
        var stockTxt = (avail < 0) ? ('<span class="sr-zero">ناقص ' + Math.abs(avail) + '</span>')
            : (zero && !it.tracked) ? '<span class="sr-untracked">لسه مش متسجل</span>'
            : zero ? '<span class="sr-zero">خلص</span>'
            : (low ? '<span class="sr-low">' + esc(arUnit(avail, it.unit)) + ' بس</span>' : esc(arUnit(avail, it.unit)));
        var ne = nearestExp(it) || it.exp;
        if (ne) stockTxt += ' · <span class="sr-exp">صلاحية ' + esc(ne.slice(5, 7) + '/' + ne.slice(0, 4)) + '</span>';
        return '<li class="sell-row" data-act="sell-pick" data-id="' + it.id + '">' +
            '<span class="avatar tint-' + tintOf(it.name) + '">' + esc(String(it.name).trim().charAt(0) || '؟') + '</span>' +
            '<div class="sr-main">' +
            '<p class="sr-name">' + esc(it.name) + '</p>' +
            '<p class="sr-meta">' + stockTxt + (sold ? ' · اتباع ' + sold : '') + '</p>' +
            '</div>' +
            '<span class="sr-price">' + esc(price) + '</span>' +
            '<span class="sr-add">+</span>' +
            '</li>';
    }
    function lastSoldItems() {
        var seen = {}, out = [];
        var invs = data.invoices.slice().sort(function (a, b) { return b.at - a.at; });
        for (var i = 0; i < invs.length && out.length < 5; i++) {
            for (var j = invs[i].lines.length - 1; j >= 0 && out.length < 5; j--) {
                var id = invs[i].lines[j].itemId;
                if (!id || seen[id]) continue;
                var it = findItem(id);
                if (!it) continue;
                seen[id] = 1;
                out.push(it);
            }
        }
        return out;
    }

    function sellView() {
        if (!data.items.length) {
            return '<div class="empty"><div class="empty-art">' + ICON.sell + '</div>' +
                '<p class="empty-title">مفيش أصناف تتبيع</p>' +
                '<p class="empty-text">ضيف أصناف في المخزن الأول، وبعدها ترجع هنا تبيع.</p>' +
                '<button class="empty-btn" data-act="tab" data-tab="stock">افتح المخزن</button></div>';
        }
        var counts = soldCounts();
        var q = norm(ui.sellSearch);
        var out = '<div class="search-wrap"><svg class="search-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
            '<input class="search" id="sq" type="search" placeholder="اكتب اسم الصنف" value="' + esc(ui.sellSearch) + '" autocomplete="off"></div>';
        if (q) {
            var list = sellList();
            if (!list.length) {
                return out + '<div class="empty"><p class="empty-title">مفيش صنف بالاسم ده</p><p class="empty-text">جرّب حروف أقل.</p></div>';
            }
            out += '<ul class="list">';
            var shownS = list.slice(0, ui.limit);
            for (var a = 0; a < shownS.length; a++) out += sellItemRow(shownS[a], counts);
            out += '</ul>';
            if (list.length > shownS.length) out += '<button class="more-btn" data-act="more">عرض ' + Math.min(40, list.length - shownS.length) + ' كمان</button>';
            return out;
        }
        if (!ui.sellLines.length) {
            out += '<div class="sale-empty"><div class="sale-empty-art">' + ICON.sell + '</div>' +
                '<p class="sale-empty-title">ابحث عن الصنف وابدأ البيع</p>' +
                '<p class="sale-empty-text">اكتب أول حروف الاسم، ولمّا يظهر دوس عليه.</p></div>';
            if (ui.focus === 'sq') {
                var last = lastSoldItems();
                if (last.length) {
                    out += '<p class="mini-title">آخر اللي بعته</p><ul class="list' + (ui.soldNow && (Date.now() - ui.soldNow) < 1200 ? ' sold-now' : '') + '">';
                    for (var lz = 0; lz < last.length; lz++) out += sellItemRow(last[lz], counts);
                    out += '</ul>';
                }
            }
            return out;
        }
        out += '<button class="cust-pick" data-act="pick-customer">' +
            '<span class="cp-label">الفاتورة لـ</span>' +
            '<span class="cp-value' + (ui.sellCustomer ? ' cp-on' : '') + '">' + esc(ui.sellCustomer ? custName(ui.sellCustomer) : 'نقدي') + '</span>' +
            '<svg class="alert-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6 9 12l5.5 6"/></svg>' +
            '</button>';
        out += '<ul class="lines">';
        for (var i = 0; i < ui.sellLines.length; i++) out += lineHtml(ui.sellLines[i]);
        out += '</ul>';
        out += '<div class="total-row"><span>الإجمالي</span><b>' + esc(fmtMoney(cartTotal())) + '</b></div>';
        return out;
    }

    function matchesQuery(i, q) {
        if (!q) return true;
        return (norm(i.name) + ' ' + norm(i.nameEn || '') + ' ' + norm(i.ing || '')).indexOf(q) !== -1;
    }

    function rankBy(items, q, counts) {
        return items.sort(function (a, b) {
            var pa = norm(a.name).indexOf(q) === 0 ? 0 : 1;
            var pb = norm(b.name).indexOf(q) === 0 ? 0 : 1;
            if (pa !== pb) return pa - pb;
            var ca = counts ? (counts[a.id] || 0) : 0;
            var cb = counts ? (counts[b.id] || 0) : 0;
            if (ca !== cb) return cb - ca;
            return a.name.localeCompare(b.name, 'ar');
        });
    }

    function sellList() {
        var q = norm(ui.sellSearch);
        var hits = data.items.filter(function (i) { return matchesQuery(i, q); });
        if (!q) return hits.sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
        return rankBy(hits, q, soldCounts());
    }
    function findCustomer(id) {
        for (var i = 0; i < data.customers.length; i++) { if (data.customers[i].id === id) return data.customers[i]; }
        return null;
    }
    function owingTotal() {
        var t = 0;
        for (var i = 0; i < data.customers.length; i++) if (data.customers[i].balance > 0) t += data.customers[i].balance;
        return Math.round(t * 100) / 100;
    }
    function owesCount() {
        var n = 0;
        for (var i = 0; i < data.customers.length; i++) if (data.customers[i].balance > 0) n++;
        return n;
    }
    function custList() {
        return data.customers.slice().sort(function (a, b) {
            var pa = a.balance > 0 ? 1 : 0, pb = b.balance > 0 ? 1 : 0;
            if (pa !== pb) return pb - pa;
            if (b.balance !== a.balance) return b.balance - a.balance;
            return a.name.localeCompare(b.name, 'ar');
        });
    }
    function custInvoices(id) {
        return data.invoices.filter(function (v) { return v.customerId === id; })
            .sort(function (a, b) { return b.at - a.at; });
    }
    function custPayments(id) {
        return data.payments.filter(function (p) { return p.customerId === id; })
            .sort(function (a, b) { return b.at - a.at; });
    }
    function custAdjustments(id) {
        var list = Array.isArray(data.adjustments) ? data.adjustments : [];
        return list.filter(function (a) { return a.customerId === id; })
            .sort(function (a, b) { return b.at - a.at; });
    }
    function balPhrase(b) {
        var v = Math.round(num(b, 0) * 100) / 100;
        if (Math.abs(v) < 0.005) return 'الحساب مظبوط';
        return v > 0 ? ('عليه ' + fmtMoney(v)) : ('ليه ' + fmtMoney(-v));
    }
    function custStatement(id) {
        var out = [], i;
        var invs = custInvoices(id);
        for (i = 0; i < invs.length; i++) {
            out.push({ at: invs[i].at, kind: 'inv', title: 'فاتورة', amount: num(invs[i].total, 0), id: invs[i].id, paid: invs[i].paid === true });
        }
        var pays = custPayments(id);
        for (i = 0; i < pays.length; i++) {
            out.push({ at: pays[i].at, kind: 'pay', title: 'دفعة', amount: -num(pays[i].amount, 0) });
        }
        var adjs = custAdjustments(id);
        for (i = 0; i < adjs.length; i++) {
            out.push({ at: adjs[i].at, kind: 'adj', title: 'تسوية · ' + String(adjs[i].reason || ''), amount: num(adjs[i].amount, 0) });
        }
        out.sort(function (a, b) { return b.at - a.at; });
        return out;
    }

    /* ---------------- categories ---------------- */
    var CATS = ['أقراص', 'كبسول', 'شراب', 'أكياس وفوار', 'نقط', 'كريم ومرهم', 'لبوس', 'بخاخ', 'حقن', 'لبن وأطفال', 'مكملات', 'تجميل وعناية', 'مستلزمات'];
    var CAT_OTHER = 'غير مصنّف';
    var CAT_RULES = [
        ['لبن وأطفال', ['لبن', 'حليب', 'رضاع', 'حفاض', 'بامبرز', 'مولفيكس', 'سيميلاك', 'بيبي', 'اطفال', 'مصاصه', 'ببرونه', 'تيتينا', 'بونيه', 'ابتاميل', 'بيلاكت', 'بريما', 'نيوتري', 'بريماتيور', 'نان']],
        ['حقن', ['حقن', 'حقنه', 'امبول', 'فيال', 'سرنجه', 'ابره', 'كارتج', 'كارترج', 'قلم', 'انجكشن', 'تطعيم', 'فاكسين']],
        ['بخاخ', ['بخاخ', 'سبراي', 'سبري', 'spray', 'استنشاق', 'انف', 'انبوبه']],
        ['نقط', ['نقط', 'قطره', 'قطرات', 'دروب', 'eyedrop']],
        ['لبوس', ['لبوس', 'تحاميل', 'اقماع', 'قمع', 'شمع']],
        ['أكياس وفوار', ['كيس', 'اكياس', 'ساشيه', 'ساشيت', 'فوار', 'فواره', 'جرانول']],
        ['كريم ومرهم', ['كريم', 'مرهم', 'دهان', 'لوشن', 'جيل', 'جل', 'فازلين', 'بالم', 'مرطب']],
        ['شراب', ['شراب', 'سيرب', 'معلق', 'سائل', 'شرب', 'محلول']],
        ['كبسول', ['كبسول', 'كابسول', 'كبس']],
        ['أقراص', ['قرص', 'اقراص', 'تاب', 'تابلت', 'لسانه', 'استحلاب', 'مضغ']],
        ['تجميل وعناية', ['سيرم', 'تونر', 'تونير', 'كلينسر', 'كلينزر', 'ديودرانت', 'فاونديشن', 'كونسيلر', 'ميسيلار', 'سكرين', 'بلوك', 'رول', 'سكراب', 'مقشر', 'ماسك', 'شامبو', 'بلسم', 'صابون', 'غسول', 'مزيل', 'عطر', 'برفيوم', 'كحل', 'ماسكارا', 'روج', 'بادي', 'بودي', 'ملمع', 'زيت', 'مشط', 'فرشاه', 'ليف', 'اسفنجه', 'للبشره', 'للشعر', 'للجسم', 'ووتر', 'ستيلنج', 'توبكال', 'سكين', 'نضاره', 'ترطيب']],
        ['مكملات', ['مكمل', 'فيتامين', 'فايتمين', 'اوميجا', 'كولاجين', 'زنك', 'حديد', 'كالسيوم', 'بروبيوتيك', 'بروتين', 'مالتي', 'فوليك', 'بيوتين']],
        ['مستلزمات', ['شاش', 'قطن', 'ضماده', 'لاصق', 'كمامه', 'كحول', 'مطهر', 'ترمومتر', 'جهاز', 'شرايط', 'قفاز', 'معجون', 'محرار', 'عصا', 'ميزان', 'مناديل', 'كلور', 'حلاوه', 'واكس', 'شفره', 'مرايا', 'عكاز', 'شريط']]
    ];

    function catTokens(s) {
        var t = norm(s);
        t = t.replace(/([\u0600-\u06FF])(?=[0-9])/g, '$1 ');
        t = t.replace(/([0-9])(?=[\u0600-\u06FF])/g, '$1 ');
        return t.split(' ').filter(function (x) { return !!x; });
    }

    function classifyName(name) {
        var toks = catTokens(name), flat = toks.join(' ');
        for (var c = 0; c < CAT_RULES.length; c++) {
            var cat = CAT_RULES[c][0], kws = CAT_RULES[c][1];
            for (var k = 0; k < kws.length; k++) {
                var kw = kws[k];
                if (kw.indexOf(' ') > -1) {
                    if (flat.indexOf(kw) > -1) return cat;
                } else if (kw.length <= 3) {
                    if (toks.indexOf(kw) > -1) return cat;
                } else {
                    for (var i = 0; i < toks.length; i++) if (toks[i].indexOf(kw) === 0) return cat;
                }
            }
        }
        return CAT_OTHER;
    }

    function catCounts() {
        var map = {};
        for (var i = 0; i < data.items.length; i++) {
            var c = data.items[i].cat || CAT_OTHER;
            map[c] = (map[c] || 0) + 1;
        }
        return map;
    }

    function catList() {
        var counts = catCounts(), out = [], i;
        for (i = 0; i < CATS.length; i++) if (counts[CATS[i]]) out.push(CATS[i]);
        var extra = [];
        for (var k in counts) {
            if (!Object.prototype.hasOwnProperty.call(counts, k)) continue;
            if (CATS.indexOf(k) > -1) continue;
            if (k === CAT_OTHER) continue;
            extra.push(k);
        }
        extra.sort(function (a, b) { return a.localeCompare(b, 'ar'); });
        out = out.concat(extra);
        if (counts[CAT_OTHER]) out.push(CAT_OTHER);
        return out;
    }
    function sortLabel() {
        var m = { low: 'الأقرب للخلاص', name: 'الاسم أ–ي', qty: 'الأكثر رصيداً', exp: 'الأقرب صلاحية', new: 'الأحدث' };
        return m[ui.stockSort] || m.name;
    }
    function todayInvoices() {
        var k = dayKey(Date.now());
        return data.invoices.filter(function (v) { return dayKey(v.at) === k; })
            .sort(function (a, b) { return b.at - a.at; });
    }
    function stockValue() {
        var t = 0;
        for (var i = 0; i < data.items.length; i++) t += Math.max(0, data.items[i].qty) * data.items[i].price;
        return Math.round(t * 100) / 100;
    }
    function expiringSoon() {
        return data.items.filter(function (i) {
            var e = expInfo(i.exp);
            return !!e && (e.past || e.near);
        }).sort(function (a, b) {
            var ea = expInfo(a.exp), eb = expInfo(b.exp);
            return (ea ? ea.days : 9999) - (eb ? eb.days : 9999);
        });
    }
    function custName(id) {
        var c = findCustomer(id);
        return c ? c.name : '';
    }




    /* ---------------- purchase invoice ---------------- */
    function pinv() {
        if (!ui.pinv) ui.pinv = { supplier: '', no: '', discount: '', paid: true, method: 'cash', lines: [], search: '' };
        return ui.pinv;
    }
    function pinvLines() { return pinv().lines; }
    function pinvTotal() {
        var p = pinv(), t = 0;
        for (var i = 0; i < p.lines.length; i++) t += p.lines[i].qty * p.lines[i].cost;
        t = t - Math.max(0, num(p.discount, 0));
        return Math.round(t * 100) / 100;
    }
    function purchaseView() {
        var p = pinv();
        var out = '<div class="grid2">' +
            '<label class="fld"><span class="fld-label">المورد</span>' +
            '<input class="sheet-input" id="pv-supplier" value="' + esc(p.supplier) + '" placeholder="اسم الشركة"></label>' +
            '<label class="fld"><span class="fld-label">رقم الفاتورة</span>' +
            '<input class="sheet-input" id="pv-no" value="' + esc(p.no) + '" placeholder="اختياري"></label>' +
            '</div>';
        out += '<div class="search-wrap"><svg class="search-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
            '<input class="search" id="pv-q" type="search" placeholder="ضيف صنف للفاتورة" value="' + esc(p.search) + '"></div>';
        var q = norm(p.search);
        if (q) {
            var hits = data.items.filter(function (i) { return matchesQuery(i, q); }).slice(0, 12);
            if (!hits.length) out += '<p class="hint">مفيش صنف بالاسم ده.</p>';
            else {
                out += '<ul class="list">';
                for (var h = 0; h < hits.length; h++) {
                    out += '<li class="sell-row" data-act="pl-pick" data-id="' + hits[h].id + '">' +
                        '<div class="sr-main"><p class="sr-name">' + esc(hits[h].name) + '</p>' +
                        '<p class="sr-meta">' + esc(hits[h].price ? fmtMoney(hits[h].price) : 'من غير سعر') + '</p></div>' +
                        '<span class="sr-add">+</span></li>';
                }
                out += '</ul>';
            }
        }
        if (p.lines.length) {
            out += '<h3 class="mini-title">بنود الفاتورة</h3><ul class="list">';
            for (var i = 0; i < p.lines.length; i++) {
                var l = p.lines[i];
                out += '<li class="line">' +
                    '<div class="line-main">' +
                    '<p class="line-name">' + esc(l.name) + '</p>' +
                    '<p class="line-meta">' + esc(l.qty + (l.bonus ? ' + ' + l.bonus + ' بونص' : '') + ' × ' + fmtMoney(l.cost)) +
                    (l.exp ? ' · ' + esc(l.exp) : '') + (l.batch ? ' · ' + esc(l.batch) : '') + '</p>' +
                    '</div>' +
                    '<button class="line-price" data-act="pl-rm" data-id="' + l.lid + '">' + esc(fmtMoney(l.qty * l.cost)) + '</button>' +
                    '</li>';
            }
            out += '</ul>';
        }
        out += '<div class="grid2">' +
            '<label class="fld"><span class="fld-label">خصم الفاتورة</span>' +
            '<input class="sheet-input" id="pv-discount" type="number" inputmode="decimal" min="0" step="0.5" value="' + esc(p.discount) + '" placeholder="0"></label>' +
            '<div class="fld"><span class="fld-label">الدفع</span><div class="chips" style="margin:0">' +
            '<button class="chip' + (p.paid && (p.method || 'cash') === 'cash' ? ' chip-on' : '') + '" data-act="pv-method" data-v="cash">نقدي</button>' +
            '<button class="chip' + (p.paid && p.method === 'wallet' ? ' chip-on' : '') + '" data-act="pv-method" data-v="wallet">محفظة</button>' +
            '<button class="chip' + (p.paid && p.method === 'instapay' ? ' chip-on' : '') + '" data-act="pv-method" data-v="instapay">انستاباي</button>' +
            '<button class="chip' + (p.paid ? '' : ' chip-on') + '" data-act="pv-paid" data-v="0">على الحساب</button>' +
            '</div></div></div>';
        out += '<div class="total-row"><span>إجمالي التكلفة</span><b>' + esc(fmtMoney(pinvTotal())) + '</b></div>';
        if (p.lines.length) out += '<button class="sheet-primary" data-act="pv-save">حفظ الفاتورة وإضافة الرصيد</button>';
        return out;
    }

    function plSheet() {
        var it = findItem(ui.plId);
        if (!it) return '';
        return wrap(
            '<h2 class="sheet-title">' + esc(it.name) + '</h2>' +
            '<p class="sheet-sub">الرصيد الحالي ' + esc(arUnit(it.qty, it.unit)) + '</p>' +
            '<div class="grid2">' +
            '<label class="fld"><span class="fld-label">الكمية</span>' +
            '<input class="sheet-input" id="pl-qty" type="number" inputmode="numeric" min="1" value="' + esc(ui.plQty || '1') + '"></label>' +
            '<label class="fld"><span class="fld-label">بونص</span>' +
            '<input class="sheet-input" id="pl-bonus" type="number" inputmode="numeric" min="0" value="' + esc(ui.plBonus || '0') + '"></label>' +
            '<label class="fld"><span class="fld-label">سعر التكلفة</span>' +
            '<input class="sheet-input" id="pl-cost" type="number" inputmode="decimal" min="0" step="0.25" value="' + esc(ui.plCost) + '" placeholder="0.00"></label>' +
            '<label class="fld"><span class="fld-label">الصلاحية</span>' +
            '<input class="sheet-input" id="pl-exp" type="date" value="' + esc(ui.plExp || it.exp || '') + '"></label>' +
            '</div>' +
            '<input class="sheet-input" id="pl-no" placeholder="رقم التشغيلة (مش إلزامي)" value="' + esc(ui.plNo) + '">' +
            (ui.err ? '<p class="err">' + esc(ui.err) + '</p>' : '') +
            '<button class="sheet-primary" data-act="pl-add">ضيف للفاتورة</button>' +
            '<button class="sheet-ghost" data-act="close">إلغاء</button>'
        );
    }

    function plAdd() {
        var it = findItem(ui.plId);
        if (!it) return;
        var qtyEl = document.getElementById('pl-qty');
        var bonusEl = document.getElementById('pl-bonus');
        var costEl = document.getElementById('pl-cost');
        var expEl = document.getElementById('pl-exp');
        var noEl = document.getElementById('pl-no');
        if (qtyEl) ui.plQty = qtyEl.value;
        if (bonusEl) ui.plBonus = bonusEl.value;
        if (costEl) ui.plCost = costEl.value;
        if (expEl) ui.plExp = expEl.value;
        if (noEl) ui.plNo = noEl.value;
        var qty = Math.max(0, Math.round(num(ui.plQty, 0)));
        var bonus = Math.max(0, Math.round(num(ui.plBonus, 0)));
        if (!qty) { ui.err = 'اكتب الكمية.'; render(); return; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(ui.plExp || '')) { ui.err = 'الوارد لازم يكون له تاريخ صلاحية.'; render(); return; }
        pinv().lines.push({
            lid: uid(), itemId: it.id, name: it.name, qty: qty, bonus: bonus,
            cost: Math.max(0, num(ui.plCost, 0)), exp: ui.plExp, batch: String(ui.plNo || '').trim().slice(0, 20)
        });
        ui.plId = null; ui.plQty = ''; ui.plBonus = ''; ui.plCost = ''; ui.plExp = ''; ui.plNo = '';
        ui.err = '';
        ui.sheet = null;
        pinv().search = '';
        ui.focus = 'pv-q';
        render();
    }

    function savePurchase() {
        var p = pinv();
        if (!p.lines.length) return;
        var at = Date.now(), total = 0;
        for (var i = 0; i < p.lines.length; i++) {
            var l = p.lines[i];
            var it = findItem(l.itemId);
            var units = l.qty + l.bonus;
            var unitCost = units > 0 ? Math.round((l.qty * l.cost / units) * 100) / 100 : 0;
            var batch = { id: uid(), itemId: l.itemId, qty: units, exp: l.exp, cost: unitCost, no: l.batch, at: at };
            data.batches.push(batch);
            if (it) {
                it.qty += units;
                it.tracked = true;
                it.upd = at;
                /* آخر سعر شراء للمرجع بس — مش بيدخل في حساب المكسب */
                if (num(l.cost, 0) > 0) it.lastCost = Math.round(num(l.cost, 0) * 100) / 100;
                if (!it.exp || (l.exp && l.exp < it.exp)) it.exp = l.exp;
            }
            data.moves.push({
                id: uid(), itemId: l.itemId, kind: 'in', qty: units,
                note: 'شراء' + (p.supplier ? ' · ' + p.supplier : ''), at: at, batchId: batch.id
            });
            total += l.qty * l.cost;
        }
        var disc = Math.max(0, num(p.discount, 0));
        data.purchases.push({
            id: uid(), at: at, supplier: p.supplier.trim().slice(0, 40), no: p.no.trim().slice(0, 24),
            total: Math.round((total - disc) * 100) / 100, paid: p.paid,
            method: p.paid ? (p.method || 'cash') : '', lines: p.lines.length
        });
        saveNow();
        save();
        var n = p.lines.length;
        ui.pinv = null;
        ui.tab = 'stock';
        ui.stockFilter = 'all';
        ui.stockSort = 'name';
        ui.search = '';
        toast('اتسجلت فاتورة شراء · ' + arCount(n, 'صنف', 'صنفين', 'أصناف'));
    }

    function customersView() {
        var out = '<div class="stat-grid">' +
            '<div class="stat"><b>' + esc(fmtMoney(owingTotal())) + '</b><span>اللي ليك عند الناس</span></div>' +
            '<div class="stat"><b>' + owesCount() + '</b><span>' + esc(owesCount() === 1 ? 'عميل عليه فلوس' : 'عملاء عليهم فلوس') + '</span></div>' +
            '</div>';
        out += '<button class="add-row" data-act="cust-new">+ عميل جديد</button>';
        var list = custList();
        if (!list.length) {
            return out + '<div class="empty"><div class="empty-art">' + ICON.people + '</div>' +
                '<p class="empty-title">لسه مفيش عملاء</p>' +
                '<p class="empty-text">ضيف عميل بالاسم والتليفون، وتبيع له آجل، وتابع اللي عليه في مكان واحد.</p></div>';
        }
        out += '<ul class="list">';
        for (var i = 0; i < list.length; i++) {
            var c = list[i], bal = c.balance;
            var btxt = bal > 0 ? ('عليه ' + fmtMoney(bal)) : (bal < 0 ? ('ليه ' + fmtMoney(-bal)) : '—');
            var bcls = bal > 0 ? ' cust-bal' : (bal < 0 ? ' cust-credit' : '');
            var meta = c.phone || (bal < 0 ? 'ليه عندك' : 'من غير تليفون');
            out += '<li class="cust-row" data-act="cust-open" data-id="' + c.id + '">' +
                '<span class="avatar tint-' + tintOf(c.name) + '">' + esc(String(c.name).trim().charAt(0) || '؟') + '</span>' +
                '<div class="sr-main">' +
                '<p class="sr-name">' + esc(c.name) + '</p>' +
                '<p class="sr-meta">' + esc(meta) + '</p>' +
                '</div>' +
                '<span class="cust-bal-num' + bcls + '">' + esc(btxt) + '</span>' +
                '</li>';
        }
        return out + '</ul>';
    }

    /* ---------------- profit ---------------- */
    function dayProfit(day) {
        var rev = 0, cost = 0, retVal = 0, retCost = 0, revNoCost = 0, retNoCost = 0;
        var ncByLid = {};
        var i, j;
        for (i = 0; i < data.invoices.length; i++) {
            var v = data.invoices[i];
            if (dayKey(v.at) !== day) continue;
            for (j = 0; j < v.lines.length; j++) {
                var l = v.lines[j];
                rev += num(l.qty, 0) * num(l.price, 0);
                var unitCost = num(l.cost, 0);
                cost += num(l.qty, 0) * Math.max(1, num(l.per, 1)) * unitCost;
                if (!(unitCost > 0)) {
                    var ncv = num(l.qty, 0) * num(l.price, 0);
                    revNoCost += ncv;
                    ncByLid[l.lid] = (ncByLid[l.lid] || 0) + ncv;
                }
            }
        }
        var rs = Array.isArray(data.returns) ? data.returns : [];
        for (i = 0; i < rs.length; i++) {
            var r = rs[i];
            if (dayKey(r.at) !== day) continue;
            retVal += num(r.value, 0);
            var inv = findInvoice(r.invoiceId);
            var rline = null;
            if (inv) {
                for (j = 0; j < inv.lines.length; j++) {
                    if (inv.lines[j].lid === r.lid) { rline = inv.lines[j]; break; }
                }
            }
            /* مرتجع مش لاقي سطره أو سطره من غير تكلفة: مايتحسبش عليه مكسب */
            if (!rline || !(num(rline.cost, 0) > 0)) {
                retNoCost += num(r.value, 0);
                ncByLid[r.lid] = (ncByLid[r.lid] || 0) - num(r.value, 0);
            }
            if (!rline || r.mode !== 'restock') continue;
            retCost += num(r.qty, 0) * Math.max(1, num(rline.per, 1)) * num(rline.cost, 0);
        }
        var ncNet = 0, ncCount = 0;
        for (var ncKey in ncByLid) {
            if (!Object.prototype.hasOwnProperty.call(ncByLid, ncKey)) continue;
            var ncv2 = Math.round(ncByLid[ncKey] * 100) / 100;
            ncNet += ncv2;
            if (ncv2 > 0) ncCount++;
        }
        ncNet = Math.round(ncNet * 100) / 100;
        /* المكسب بيتحسب على البضاعة اللي ليها تكلفة مسجلة بس */
        var profit = Math.round(((rev - revNoCost) - (retVal - retNoCost) - cost + retCost) * 100) / 100;
        return {
            day: day,
            gross: Math.round(rev * 100) / 100,
            revenue: Math.round((rev - retVal) * 100) / 100,
            grossCost: Math.round(cost * 100) / 100,
            noCostValue: ncNet,
            noCostLines: ncCount,
            cost: Math.round((cost - retCost) * 100) / 100,
            returns: Math.round(retVal * 100) / 100,
            profit: profit
        };
    }

    /* ---------------- day close ---------------- */
    function closes() { return Array.isArray(data.closes) ? data.closes : []; }
    function closeFor(day) {
        var list = closes();
        for (var i = 0; i < list.length; i++) if (list[i].day === day) return list[i];
        return null;
    }
    function dayCash(day) {
        var cashSales = 0, creditSales = 0, payIns = 0, cashBuys = 0, creditBuys = 0;
        var invCount = 0;
        var i;
        for (i = 0; i < data.invoices.length; i++) {
            var v = data.invoices[i];
            if (dayKey(v.at) !== day) continue;
            invCount++;
            if (v.paid) cashSales += num(v.total, 0); else creditSales += num(v.total, 0);
        }
        var otherIns = 0;
        for (i = 0; i < data.payments.length; i++) {
            var p = data.payments[i];
            if (dayKey(p.at) !== day) continue;
            if ((p.method || 'cash') === 'cash') payIns += num(p.amount, 0);
            else otherIns += num(p.amount, 0);
        }
        var buys = Array.isArray(data.purchases) ? data.purchases : [];
        var otherBuys = 0;
        for (i = 0; i < buys.length; i++) {
            var b = buys[i];
            if (dayKey(b.at) !== day) continue;
            if (!b.paid) { creditBuys += num(b.total, 0); continue; }
            if ((b.method || 'cash') === 'cash') cashBuys += num(b.total, 0);
            else otherBuys += num(b.total, 0);
        }
        var manualIn = 0, manualOut = 0;
        var cms = Array.isArray(data.cashMoves) ? data.cashMoves : [];
        for (i = 0; i < cms.length; i++) {
            var cm = cms[i];
            if (!cm || dayKey(cm.at) !== day) continue;
            if (cm.kind === 'in') manualIn += num(cm.amount, 0);
            else manualOut += num(cm.amount, 0);
        }
        manualIn = Math.round(manualIn * 100) / 100;
        manualOut = Math.round(manualOut * 100) / 100;
        var expected = Math.round((cashSales + payIns + manualIn - cashBuys - manualOut) * 100) / 100;
        return {
            day: day, invCount: invCount,
            cashSales: Math.round(cashSales * 100) / 100,
            creditSales: Math.round(creditSales * 100) / 100,
            payIns: Math.round(payIns * 100) / 100,
            otherIns: Math.round(otherIns * 100) / 100,
            cashBuys: Math.round(cashBuys * 100) / 100,
            otherBuys: Math.round(otherBuys * 100) / 100,
            manualIn: manualIn,
            manualOut: manualOut,
            creditBuys: Math.round(creditBuys * 100) / 100,
            expected: expected
        };
    }
    function diffPhrase(d) {
        var v = Math.round(num(d, 0) * 100) / 100;
        if (Math.abs(v) < 0.005) return 'مظبوط زي ما هو';
        return v > 0 ? ('زيادة ' + fmtMoney(v)) : ('ناقص ' + fmtMoney(-v));
    }
    function closePreview() {
        var c = dayCash(todayStr());
        var amt = num(ui.closeCounted, 0);
        if (!String(ui.closeCounted || '').trim()) return 'اكتب اللي عدّيته في الدرج';
        return diffPhrase(amt - c.expected);
    }
    function noCostSheet() {
        var day = todayStr(), rows = [], seen = {};
        for (var i = 0; i < data.invoices.length; i++) {
            var v = data.invoices[i];
            if (dayKey(v.at) !== day) continue;
            for (var j = 0; j < v.lines.length; j++) {
                var l = v.lines[j];
                if (!l || !l.itemId || seen[l.itemId]) continue;
                if (num(l.cost, 0) > 0) continue;
                seen[l.itemId] = 1;
                rows.push(l);
            }
        }
        if (!rows.length) {
            return wrap('<h2 class="sheet-title">كله له تكلفة</h2><p class="sheet-sub">مفيش بيع النهاردة من غير تكلفة مسجلة.</p>' +
                '<button class="sheet-ghost" data-act="close">تمام</button>');
        }
        var out = '<h2 class="sheet-title">تكلفة اللي اتباع من غير تكلفة</h2>' +
            '<p class="sheet-sub">اكتب سعر الشراء للوحدة، وهيتحسب على بيع النهاردة ويتسجل كآخر سعر شراء.</p>';
        for (var k = 0; k < rows.length; k++) {
            var it = findItem(rows[k].itemId);
            out += '<label class="fld"><span class="fld-label">' + esc(rows[k].name) + (it && it.lastCost ? ' · آخر شراء ' + esc(fmtMoney(it.lastCost)) : '') + '</span>' +
                '<input class="sheet-input" id="nc-' + esc(rows[k].itemId) + '" type="number" inputmode="decimal" min="0" step="0.25" placeholder="0.00" value="' + esc(it && it.lastCost ? it.lastCost : '') + '"></label>';
        }
        out += '<button class="sheet-primary" data-act="nc-save">حفظ التكلفة</button>' +
            '<button class="sheet-ghost" data-act="close">إلغاء</button>';
        return wrap(out);
    }

    function saveNoCost() {
        var day = todayStr(), n = 0;
        for (var i = 0; i < data.invoices.length; i++) {
            var v = data.invoices[i];
            if (dayKey(v.at) !== day) continue;
            for (var j = 0; j < v.lines.length; j++) {
                var l = v.lines[j];
                if (!l || !l.itemId) continue;
                var el = document.getElementById('nc-' + l.itemId);
                if (!el || !String(el.value).trim()) continue;
                var c = Math.round(Math.max(0, num(el.value, 0)) * 100) / 100;
                if (!(c > 0)) continue;
                if (!(num(l.cost, 0) > 0)) { l.cost = c; n++; touch(v); }
                var it = findItem(l.itemId);
                if (it) { it.lastCost = c; it.upd = Date.now(); }
            }
        }
        if (!n) { ui.err = 'مفيش تكلفة جديدة اتكتبت.'; render(); return; }
        ui.sheet = null; ui.err = '';
        saveNow(); save();
        toast('اتسجلت تكلفة ' + n + ' صنف');
    }

    function cashView() {
        var c = dayCash(todayStr());
        var ins = Math.round((c.cashSales + c.payIns + c.manualIn) * 100) / 100;
        var outs = Math.round((c.cashBuys + c.manualOut) * 100) / 100;
        var bal = Math.round((ins - outs) * 100) / 100;
        var out = '<ul class="list">' +
            '<li class="row row-log"><div class="row-body"><div class="row-name"><span class="row-title">داخل النهاردة</span></div>' +
            '<div class="row-meta">' + esc('بيع نقدي ' + fmtMoney(c.cashSales) + (c.payIns ? ' · دفعات عملاء ' + fmtMoney(c.payIns) : '') + (c.manualIn ? ' · كاش دخل ' + fmtMoney(c.manualIn) : '')) + '</div></div>' +
            '<span class="delta">' + esc(fmtMoney(ins)) + '</span></li>' +
            '<li class="row row-log"><div class="row-body"><div class="row-name"><span class="row-title">خارج النهاردة</span></div>' +
            '<div class="row-meta">' + esc('مشتريات نقدي ' + fmtMoney(c.cashBuys) + (c.manualOut ? ' · كاش خرج ' + fmtMoney(c.manualOut) : '')) + '</div></div>' +
            '<span class="delta delta-out">' + esc(fmtMoney(outs)) + '</span></li>' +
            '</ul>' +
            '<div class="total-row"><span>المفروض في الدرج</span><b>' + esc(fmtMoney(bal)) + '</b></div>' +
            '<div class="two"><button class="sheet-primary" data-act="cash-open">حركة كاش</button>' +
            '<button class="sheet-secondary" data-act="close-open">اقفل اليوم</button></div>';
        var moves = (Array.isArray(data.cashMoves) ? data.cashMoves : []).filter(function (m) { return dayKey(m.at) === todayStr(); })
            .sort(function (a, b) { return b.at - a.at; });
        out += '<h3 class="mini-title">حركة الكاش النهاردة</h3>';
        if (!moves.length) {
            out += '<p class="hint">لسه مفيش حركة كاش متسجلة. البيع النقدي والمشتريات بتتحسب لوحدها.</p>';
        } else {
            out += '<ul class="list">';
            for (var i = 0; i < moves.length; i++) {
                var m = moves[i];
                out += '<li class="row row-log"><div class="row-body"><div class="row-name"><span class="row-title">' + esc(m.reason || (m.kind === 'in' ? 'كاش دخل' : 'كاش خرج')) + '</span></div>' +
                    '<div class="row-meta">' + esc(fmtTime(m.at)) + '</div></div>' +
                    '<span class="delta' + (m.kind === 'in' ? '' : ' delta-out') + '">' + esc((m.kind === 'in' ? '+' : '−') + fmtMoney(m.amount)) + '</span></li>';
            }
            out += '</ul>';
        }
        return out;
    }

    function cashSheet() {
        return wrap(
            '<h2 class="sheet-title">حركة كاش</h2>' +
            '<p class="sheet-sub">فلوس دخلت الدرج أو خرجت منه، غير البيع والمشتريات.</p>' +
            '<div class="chips" style="margin:0 0 10px">' +
            '<button class="chip' + (ui.cashKind === 'in' ? ' chip-on' : '') + '" data-act="cash-kind" data-v="in">دخل</button>' +
            '<button class="chip' + (ui.cashKind === 'out' ? ' chip-on' : '') + '" data-act="cash-kind" data-v="out">خرج</button></div>' +
            '<label class="fld"><span class="fld-label">المبلغ</span>' +
            '<input class="sheet-input" id="cash-amount" type="number" inputmode="decimal" min="0" step="0.25" placeholder="0.00" value="' + esc(ui.cashAmount || '') + '"></label>' +
            '<label class="fld"><span class="fld-label">السبب</span>' +
            '<input class="sheet-input" id="cash-reason" placeholder="مثلاً: سلفة، فكة، مصاريف" value="' + esc(ui.cashReason || '') + '"></label>' +
            (ui.err ? '<p class="err">' + esc(ui.err) + '</p>' : '') +
            '<button class="sheet-primary" data-act="cash-save">حفظ الحركة</button>' +
            '<button class="sheet-ghost" data-act="close">إلغاء</button>'
        );
    }

    function saveCashMove() {
        var amtEl = document.getElementById('cash-amount'), rsEl = document.getElementById('cash-reason');
        if (amtEl) ui.cashAmount = amtEl.value;
        if (rsEl) ui.cashReason = rsEl.value;
        var amt = Math.round(num(ui.cashAmount, 0) * 100) / 100;
        if (!(amt > 0)) { ui.err = 'اكتب مبلغ أكبر من صفر.'; render(); return; }
        data.cashMoves = Array.isArray(data.cashMoves) ? data.cashMoves : [];
        data.cashMoves.push({
            id: uid(), at: Date.now(), kind: ui.cashKind === 'in' ? 'in' : 'out',
            amount: amt, reason: String(ui.cashReason || '').trim().slice(0, 40)
        });
        ui.cashAmount = ''; ui.cashReason = ''; ui.cashKind = 'out'; ui.err = '';
        ui.sheet = null;
        saveNow(); save();
        toast('اتسجلت حركة كاش · ' + fmtMoney(amt));
    }

    function closeSheet() {
        var c = dayCash(todayStr());
        var done = closeFor(c.day);
        var out = '<h2 class="sheet-title">تقفيل اليوم</h2>' +
            '<p class="sheet-sub">' + esc(dayLabel(Date.now())) + '</p>';
        out += '<ul class="moves-mini">' +
            '<li><span>بيع نقدي</span><span class="m-when">' + esc(fmtMoney(c.cashSales)) + '</span></li>' +
            '<li><span>دفعات من العملاء</span><span class="m-when">' + esc(fmtMoney(c.payIns)) + '</span></li>' +
            '<li><span>مشتريات مدفوعة</span><span class="m-when">−' + esc(fmtMoney(c.cashBuys)) + '</span></li>' +
            '<li><span><b>المفروض في الدرج</b></span><span class="m-when"><b>' + esc(fmtMoney(c.expected)) + '</b></span></li>' +
            '</ul>';
        out += '<p class="hint">' + esc('آجل النهاردة ' + fmtMoney(c.creditSales) +
            (c.otherIns ? ' · دفعات محفظة/انستاباي ' + fmtMoney(c.otherIns) : '') +
            (c.otherBuys ? ' · مشتريات محفظة/انستاباي ' + fmtMoney(c.otherBuys) : '') +
            ' · مشتريات على الحساب ' + fmtMoney(c.creditBuys) + ' — مش من الدرج.') + '</p>';
        if (done) {
            out += '<ul class="moves-mini">' +
                '<li><span>عدّيت</span><span class="m-when">' + esc(fmtMoney(done.counted)) + '</span></li>' +
                '<li><span>الفرق</span><span class="m-when">' + esc(diffPhrase(done.diff)) + '</span></li>' +
                '</ul>' +
                '<p class="hint">' + esc('اتقفل الساعة ' + fmtTime(done.at) + ' · لو غلطت عدّل العدّ من تحت.') + '</p>';
        }
        out += '<input class="sheet-input" id="close-counted" type="number" inputmode="decimal" min="0" step="0.01" placeholder="اللي عدّيته في الدرج" value="' + esc(ui.closeCounted || '') + '">' +
            '<p class="hint" id="close-prev">' + esc('الفرق: ' + closePreview()) + '</p>' +
            (ui.err ? '<p class="err">' + esc(ui.err) + '</p>' : '') +
            '<button class="sheet-primary" data-act="close-save">' + esc(done ? 'حدّث التقفيل' : 'اقفل اليوم') + '</button>' +
            '<button class="sheet-ghost" data-act="close">إلغاء</button>';
        return wrap(out);
    }
    function saveClose() {
        var c = dayCash(todayStr());
        var el = document.getElementById('close-counted');
        if (el) ui.closeCounted = el.value;
        var amt = num(ui.closeCounted, 0);
        if (!String(ui.closeCounted || '').trim()) { ui.err = 'اكتب اللي عدّيته في الدرج.'; render(); return; }
        data.closes = closes();
        var done = closeFor(c.day);
        var diff = Math.round((amt - c.expected) * 100) / 100;
        if (done) {
            done.counted = Math.round(amt * 100) / 100;
            done.diff = diff;
            done.expected = c.expected;
            done.at = Date.now();
            done.upd = Date.now();
        } else {
            data.closes.push({
                id: uid(), day: c.day, at: Date.now(), counted: Math.round(amt * 100) / 100,
                expected: c.expected, diff: diff, cashSales: c.cashSales, payIns: c.payIns,
                cashBuys: c.cashBuys, creditSales: c.creditSales, creditBuys: c.creditBuys
            });
        }
        saveNow();
        save();
        ui.err = '';
        ui.closeCounted = '';
        ui.sheet = null;
        toast('اتقفل اليوم · ' + diffPhrase(diff));
    }

    function reportsView() {
        var todays = todayInvoices();
        var total = 0, credit = 0;
        for (var i = 0; i < todays.length; i++) {
            total += todays[i].total;
            if (!todays[i].paid) credit += todays[i].total;
        }
        var low = lowList(), zero = zeroCount(), exp = expiringSoon();
        var out = '<div class="stat-grid">' +
            '<div class="stat"><b>' + esc(fmtMoney(total)) + '</b><span>بيع النهاردة</span></div>' +
            '<div class="stat"><b>' + todays.length + '</b><span>' + esc(todays.length === 1 ? 'فاتورة النهاردة' : 'فواتير النهاردة') + '</span></div>' +
            '<div class="stat"><b>' + esc(fmtMoney(credit)) + '</b><span>منها آجل</span></div>' +
            '<div class="stat"><b>' + esc(fmtMoney(stockValue())) + '</b><span>قيمة المخزن</span></div>' +
            '</div>';
        var pf = dayProfit(dayKey(Date.now()));
        out += '<div class="profit-card">' +
            '<div class="profit-main"><span>' + esc(pf.noCostValue > 0 ? 'مكسب على اللي ليه تكلفة' : 'مكسب النهاردة') + '</span><b class="' + (pf.profit < 0 ? 'qty-num-low' : '') + '">' + esc(fmtMoney(pf.profit)) + '</b></div>' +
            '<p class="profit-sub">' + esc('بيع ' + fmtMoney(pf.gross) + ' · تكلفة البضاعة ' + fmtMoney(pf.grossCost) +
                (pf.returns ? ' · مرتجعات ' + fmtMoney(pf.returns) : '')) + '</p>' +
            (pf.noCostValue > 0
                ? '<button class="profit-nocost" data-act="nc-open" style="border:0;width:100%;text-align:inherit;font:inherit;cursor:pointer">' + esc('بيع ' + fmtMoney(pf.noCostValue) + ' من غير تكلفة مسجلة — المكسب مش محسوب عليه · دوس تسجّل التكلفة') + '</button>'
                : '') +
            '</div>';
        var dc = dayCash(todayStr()), dclosed = closeFor(dc.day);
        out += '<h3 class="mini-title">تقفيل اليوم</h3><ul class="list">' +
            '<li class="row row-log" data-act="close-open"><div class="row-body">' +
            '<div class="row-name"><span class="row-title">' + esc(dclosed ? ('اتقفل · ' + diffPhrase(dclosed.diff)) : ('المفروض في الدرج ' + fmtMoney(dc.expected))) + '</span></div>' +
            '<div class="row-meta">' + esc(dclosed ? ('عدّيت ' + fmtMoney(dclosed.counted) + ' · ' + fmtTime(dclosed.at)) : 'اقفل اليوم وطابق الدرج') + '</div></div>' +
            '<span class="delta">' + (dclosed ? '✓' : '›') + '</span></li></ul>';
        out += '<h3 class="mini-title">محتاج انتباهك</h3><ul class="list">';
        out += '<li class="row row-log" data-act="filter-go" data-v="zero"><div class="row-body"><div class="row-name"><span class="row-title">خلص من المخزن</span></div><div class="row-meta">أصناف رصيدها صفر</div></div><span class="delta delta-out">' + zero + '</span></li>';
        out += '<li class="row row-log" data-act="filter-go" data-v="low"><div class="row-body"><div class="row-name"><span class="row-title">قرب يخلص</span></div><div class="row-meta">رصيدها تحت حد الطلب</div></div><span class="delta">' + low.length + '</span></li>';
        out += '<li class="row row-log" data-act="filter-go" data-v="exp"><div class="row-body"><div class="row-name"><span class="row-title">صلاحية قربت</span></div><div class="row-meta">بتخلص خلال ٣ شهور أو منتهية</div></div><span class="delta">' + exp.length + '</span></li>';
        out += '</ul>';
        out += '<h3 class="mini-title">آخر الفواتير</h3>';
        var invs = data.invoices.slice().sort(function (a, b) { return b.at - a.at; }).slice(0, 8);
        if (!invs.length) {
            out += '<p class="hint">لسه مفيش فواتير. أول ما تبيع هتلاقيها هنا.</p>';
        } else {
            out += '<ul class="list">';
            for (var v = 0; v < invs.length; v++) {
                var inv = invs[v];
                var who = inv.customerId ? custName(inv.customerId) : 'نقدي';
                out += '<li class="row row-log" data-act="inv-open" data-id="' + inv.id + '">' +
                    '<div class="row-body"><div class="row-name"><span class="row-title">' + esc(fmtMoney(inv.total)) + '</span>' +
                    (inv.paid ? '' : '<span class="chip-low">آجل</span>') + '</div>' +
                    '<div class="row-meta">' + esc(dayLabel(inv.at) + ' ' + fmtTime(inv.at) + ' · ' + who + ' · ' + arCount(inv.lines.length, 'صنف', 'صنفين', 'أصناف')) + '</div></div>' +
                    '<span class="delta delta-out">' + inv.lines.length + '</span></li>';
            }
            out += '</ul>';
        }
        out += '<h3 class="mini-title">حركة المخزن</h3>' + logView();
        return out;
    }

    /* ---------------- sheets ---------------- */
    /* ---------------- returns ---------------- */
    function findInvoice(id) {
        for (var i = 0; i < data.invoices.length; i++) if (data.invoices[i].id === id) return data.invoices[i];
        return null;
    }
    function retQtyOf(lid) { return ui.retQty[lid] || 0; }
    function returnedBefore(invId, lid) {
        var n = 0;
        var rs = Array.isArray(data.returns) ? data.returns : [];
        for (var i = 0; i < rs.length; i++) {
            if (rs[i].invoiceId === invId && rs[i].lid === lid) n += num(rs[i].qty, 0);
        }
        return n;
    }
    function returnableQty(inv, l) {
        return Math.max(0, num(l.qty, 0) - returnedBefore(inv.id, l.lid));
    }
    function retTotal() {
        var inv = findInvoice(ui.retInv);
        if (!inv) return 0;
        var t = 0;
        for (var i = 0; i < inv.lines.length; i++) {
            var l = inv.lines[i];
            t += retQtyOf(l.lid) * l.price;
        }
        return Math.round(t * 100) / 100;
    }
    function returnSheet() {
        var inv = findInvoice(ui.retInv);
        if (!inv) return '';
        var out = '<h2 class="sheet-title">مرتجع من الفاتورة</h2>' +
            '<p class="sheet-sub">' + esc(dayLabel(inv.at) + ' ' + fmtTime(inv.at) + ' · ' + fmtMoney(inv.total)) + '</p>';
        out += '<div class="chips"><button class="chip' + (ui.retMode === 'restock' ? ' chip-on' : '') + '" data-act="ret-mode" data-v="restock">يرجع للمخزن</button>' +
            '<button class="chip' + (ui.retMode === 'damaged' ? ' chip-on' : '') + '" data-act="ret-mode" data-v="damaged">تالف</button></div>';
        out += '<ul class="list">';
        for (var i = 0; i < inv.lines.length; i++) {
            var l = inv.lines[i];
            var q = retQtyOf(l.lid);
            var before = returnedBefore(inv.id, l.lid);
            var left = returnableQty(inv, l);
            out += '<li class="line">' +
                '<div class="line-main"><p class="line-name">' + esc(l.name) + '</p>' +
                '<p class="line-meta">' + esc('اتبيع ' + l.qty + ' × ' + fmtMoney(l.price) + ' = ' + fmtMoney(l.qty * l.price)) + '</p>' +
                (before ? '<p class="line-meta">' + esc('رجّع قبل كده ' + before + ' · فاضل ' + left) + '</p>' : '') + '</div>' +
                '<div class="line-qty">' +
                '<button data-act="ret-dec" data-id="' + l.lid + '">−</button><b>' + q + '</b>' +
                '<button data-act="ret-inc" data-id="' + l.lid + '">+</button></div>' +
                '</li>';
        }
        out += '</ul>';
        out += '<div class="total-row"><span>قيمة المرتجع</span><b>' + esc(fmtMoney(retTotal())) + '</b></div>';
        out += '<p class="hint">' + esc(ui.retMode === 'restock' ? 'الكمية هترجع للمخزن على نفس التشغيلة.' : 'الكمية مش هترجع للمخزن، وبتتسجل كتالف.') + '</p>';
        if (ui.err) out += '<p class="err">' + esc(ui.err) + '</p>';
        out += '<button class="sheet-primary" data-act="ret-save">سجّل المرتجع</button>';
        out += '<button class="sheet-ghost" data-act="close">إلغاء</button>';
        return wrap(out);
    }

    function saveReturn() {
        data.returns = Array.isArray(data.returns) ? data.returns : [];
        var inv = findInvoice(ui.retInv);
        if (!inv) return;
        var at = Date.now(), any = 0, totalValue = 0;
        for (var i = 0; i < inv.lines.length; i++) {
            var l = inv.lines[i];
            var left = returnableQty(inv, l);
            var q = Math.min(retQtyOf(l.lid), left);
            if (!q) continue;
            any++;
            var value = Math.round(q * l.price * 100) / 100;
            totalValue += value;
            var it = findItem(l.itemId);
            if (ui.retMode === 'restock') {
                var per = l.per || 1;
                var back = q * per;
                var restored = 0;
                for (var m = 0; m < data.moves.length; m++) {
                    var mv = data.moves[m];
                    if (mv.inv !== inv.id || mv.itemId !== l.itemId || mv.kind !== 'out') continue;
                    var use = mv.batchUse || [];
                    for (var u = 0; u < use.length && restored < back; u++) {
                        for (var b = 0; b < data.batches.length; b++) {
                            if (data.batches[b].id !== use[u].id) continue;
                            var add = Math.min(use[u].qty, back - restored);
                            data.batches[b].qty += add;
                            restored += add;
                        }
                    }
                    break;
                }
                if (it) { it.qty += back; it.tracked = true; it.upd = at; }
            }
            data.returns.push({
                id: uid(), at: at, invoiceId: inv.id, customerId: inv.customerId || '',
                itemId: l.itemId, lid: l.lid, name: l.name, qty: q, per: l.per || 1, price: l.price,
                value: value, mode: ui.retMode
            });
            data.moves.push({
                id: uid(), itemId: l.itemId, kind: 'in',
                qty: ui.retMode === 'restock' ? q * (l.per || 1) : 0,
                note: ui.retMode === 'restock' ? 'مرتجع' : 'تالف', at: at
            });
        }
        if (!any) { ui.err = 'اختار كمية ترجعها.'; render(); return; }
        if (inv.customerId && !inv.paid) {
            var c = findCustomer(inv.customerId);
            if (c) { c.balance = Math.round((c.balance - totalValue) * 100) / 100; touch(c); }
        }
        saveNow();
        save();
        ui.sheet = null;
        ui.retInv = null;
        ui.retQty = {};
        toast('اتسجل مرتجع · ' + fmtMoney(totalValue));
    }

    /* ---------------- supplier return ---------------- */
    /* ---------------- alternatives ---------------- */
    function altLinks() { return Array.isArray(data.altLinks) ? data.altLinks : []; }
    function altsOf(itemId) {
        var out = [];
        var links = altLinks();
        for (var i = 0; i < links.length; i++) {
            if (links[i].fromId !== itemId) continue;
            var it = findItem(links[i].toId);
            if (it) out.push(it);
        }
        return out;
    }
    function isLinked(fromId, toId) {
        var links = altLinks();
        for (var i = 0; i < links.length; i++) {
            if (links[i].fromId === fromId && links[i].toId === toId) return true;
        }
        return false;
    }
    function altSuggestions(item) {
        if (!item) return [];
        var linked = {};
        var mine = altsOf(item.id);
        for (var l = 0; l < mine.length; l++) linked[mine[l].id] = 1;
        var ing = norm(item.ing || '');
        var first = catTokens(item.name)[0] || '';
        var key = first.length >= 4 ? first : '';
        if (!ing && !key) return [];
        var out = [];
        for (var i = 0; i < data.items.length && out.length < 4; i++) {
            var it = data.items[i];
            if (it.id === item.id || linked[it.id]) continue;
            if (ing && norm(it.ing || '') === ing) { out.push(it); continue; }
            if (!key) continue;
            var toks = catTokens(it.name);
            for (var t = 0; t < toks.length; t++) {
                if (toks[t].indexOf(key) === 0) { out.push(it); break; }
            }
        }
        return out;
    }
    function linkAlt(fromId, toId) {
        if (!fromId || !toId || fromId === toId) return;
        if (isLinked(fromId, toId)) return;
        data.altLinks = altLinks();
        data.altLinks.push({ id: uid(), fromId: fromId, toId: toId, at: Date.now() });
        save();
        toast('اتربط كبديل');
    }
    function unlinkAlt(fromId, toId) {
        data.altLinks = altLinks().filter(function (l) { return !(l.fromId === fromId && l.toId === toId); });
        save();
        toast('اتشال البديل');
    }

    function findBatch(id) {
        for (var i = 0; i < data.batches.length; i++) if (data.batches[i].id === id) return data.batches[i];
        return null;
    }
    function supplierReturnSheet() {
        var b = findBatch(ui.srBatch);
        if (!b) return '';
        var it = findItem(b.itemId);
        if (!it) return '';
        var q = Math.max(1, Math.min(b.qty, ui.srQty || 1));
        var sup = it.supplier || 'مورد غير محدد';
        var out = '<h2 class="sheet-title">مرتجع للمورد</h2>' +
            '<p class="sheet-sub">' + esc(it.name + ' · ' + sup) + '</p>';
        out += '<div class="field-row"><div><div class="field-label">التشغيلة</div>' +
            '<div class="field-hint">' + esc((b.exp ? 'صلاحية ' + b.exp : 'من غير صلاحية') + (b.no ? ' · ' + b.no : '')) + '</div></div>' +
            '<div class="field-hint">' + esc('متاح ' + b.qty) + '</div></div>';
        out += '<div class="field-row"><div><div class="field-label">الكمية الراجعة</div>' +
            '<div class="field-hint">' + esc(fmtMoney(q * (b.cost || 0)) + ' قيمة بضاعة') + '</div></div>' +
            '<div class="stepper"><button data-act="sr-dec">−</button><b>' + q + '</b><button data-act="sr-inc">+</button></div></div>';
        out += '<p class="hint">' + esc('الكمية هتخرج من المخزن، وبتتسجل عندك مستحقة على ' + sup + '.') + '</p>';
        out += '<button class="sheet-primary" data-act="sr-save">سجّل المرتجع</button>';
        out += '<button class="sheet-ghost" data-act="close">إلغاء</button>';
        return wrap(out);
    }
    function saveSupplierReturn() {
        data.supplierReturns = Array.isArray(data.supplierReturns) ? data.supplierReturns : [];
        var b = findBatch(ui.srBatch);
        if (!b) return;
        var it = findItem(b.itemId);
        var q = Math.max(1, Math.min(b.qty, ui.srQty || 1));
        if (!q || b.qty <= 0) { ui.err = 'مفيش كمية ترجعها.'; render(); return; }
        var at = Date.now();
        b.qty -= q;
        if (it) { it.qty = Math.max(0, it.qty - q); it.upd = at; }
        var value = Math.round(q * (b.cost || 0) * 100) / 100;
        data.supplierReturns.push({
            id: uid(), at: at, itemId: b.itemId, batchId: b.id, name: it ? it.name : '',
            qty: q, cost: b.cost || 0, value: value, supplier: (it && it.supplier) || ''
        });
        data.moves.push({ id: uid(), itemId: b.itemId, kind: 'out', qty: q, note: 'مرتجع للمورد', at: at });
        saveNow();
        save();
        ui.sheet = null;
        ui.srBatch = null;
        toast('اتسجل مرتجع للمورد · ' + fmtMoney(value));
    }


    function needTextSheet() {
        return wrap('<h2 class="sheet-title">قائمة الطلب</h2>' +
            '<p class="sheet-sub">' + esc('حدد الكلام وانسخه') + '</p>' +
            '<textarea class="sheet-input need-ta" readonly rows="12">' + esc(ui.needText || '') + '</textarea>' +
            '<button class="sheet-ghost" data-act="close">إغلاق</button>');
    }

    function wrap(inner) {
        return '<div class="scrim" data-act="close"></div><div class="sheet"><div class="sheet-grip"></div>' + inner + '</div>';
    }

    function sheet() {
        if (ui.sheet === 'pl') return plSheet();
        if (ui.sheet === 'import') return importSheet();
        if (ui.sheet === 'lineprice') return lineSheet();
        if (ui.sheet === 'saleconfirm') return saleConfirmSheet();
        if (ui.sheet === 'cash') return cashSheet();
        if (ui.sheet === 'nocost') return noCostSheet();
        if (ui.sheet === 'invoice') return invoiceSheet();
        if (ui.sheet === 'return') return returnSheet();
        if (ui.sheet === 'sret') return supplierReturnSheet();
        if (ui.sheet === 'needtext') return needTextSheet();
        if (ui.sheet === 'pickcust') return pickCustomerSheet();
        if (ui.sheet === 'custnew') return custNewSheet();
        if (ui.sheet === 'cust') return custSheet();
        if (ui.sheet === 'pay') return paySheet();
        if (ui.sheet === 'adj') return adjSheet();
        if (ui.sheet === 'altpick') return altPickSheet();
        if (ui.sheet === 'close') return closeSheet();
        if (ui.sheet === 'sort') return sortSheet();
        if (ui.sheet === 'cat') return catSheet();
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

    function catChips(actName, current) {
        var out = '';
        for (var i = 0; i < CATS.length; i++) {
            out += '<button class="chip' + (current === CATS[i] ? ' chip-on' : '') + '" data-act="' + actName + '" data-v="' + esc(CATS[i]) + '">' + esc(CATS[i]) + '</button>';
        }
        return out;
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
            '<div class="field-row"><span class="field-label">التصنيف</span><span class="field-hint">' + esc(ui.addCat || 'بدون تصنيف') + '</span></div>' +
            '<div class="chips chips-wrap">' + catChips('add-cat-set', ui.addCat) + '</div>' +
            '<div class="field-row"><div><div class="field-label">حد الطلب</div><div class="field-hint">لما الرصيد يوصل له يظهر في «قرب يخلص»</div></div>' +
            '<div class="stepper"><button data-act="add-low-dec">−</button><b id="add-low">' + ui.addLow + '</b><button data-act="add-low-inc">+</button></div></div>' +
            (ui.err ? '<p class="err">' + esc(ui.err) + '</p>' : '') +
            '<button class="sheet-primary" data-act="save-item">ضيف للمخزن</button>' +
            '<button class="sheet-ghost" data-act="close">إلغاء</button>'
        );
    }

    function batchHtml(it) {
        var bs = batchesOf(it.id);
        if (!bs.length) return '';
        var t = todayStr(), out = '<h3 class="mini-title">التشغيلات</h3><ul class="moves-mini">';
        for (var i = 0; i < bs.length && i < 6; i++) {
            var b = bs[i];
            if (b.qty <= 0) continue;
            var past = b.exp && b.exp < t;
            out += '<li><span class="' + (past ? 'line-short' : '') + '">' +
                (b.exp ? esc(b.exp) : 'من غير صلاحية') +
                (b.no ? ' · ' + esc(b.no) : '') + '</span>' +
                '<span class="m-when">' + b.qty + (b.cost ? ' · ' + esc(fmtMoney(b.cost)) : '') +
                ' <button class="field-btn" data-act="sret-open" data-id="' + b.id + '">رجّع</button></span></li>';
        }
        var exp = expiredQty(it);
        if (exp) out += '<li><span class="line-short">منتهي ومتحجّز</span><span class="m-when">' + exp + '</span></li>';
        return out + '</ul>';
    }

    function altHtml(it) {
        var mine = altsOf(it.id);
        var out = '<h3 class="mini-title">بدائل</h3>';
        if (mine.length) {
            out += '<ul class="moves-mini">';
            for (var i = 0; i < mine.length; i++) {
                out += '<li><span>' + esc(mine[i].name) + '</span>' +
                    '<span class="m-when"><button class="field-btn" data-act="open" data-id="' + mine[i].id + '">افتح</button> ' +
                    '<button class="field-btn" data-act="alt-unlink" data-id="' + it.id + '" data-v="' + mine[i].id + '">شيل</button></span></li>';
            }
            out += '</ul>';
        } else {
            out += '<p class="hint">' + esc('مفيش بديل مربوط. اربط اللي بيتباع مكانه عشان تلاقيه بسرعة وقت النقص.') + '</p>';
        }
        out += '<button class="sheet-row" data-act="alt-open" data-id="' + it.id + '">+ اربط بديل</button>';
        return out;
    }

    function altPickSheet() {
        var from = findItem(ui.altFrom);
        if (!from) return '';
        var q = norm(ui.altSearch);
        var out = '<h2 class="sheet-title">بديل لـ ' + esc(from.name) + '</h2>' +
            '<div class="search-wrap"><svg class="search-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
            '<input class="search" id="alt-q" type="search" placeholder="دوّر على البديل" value="' + esc(ui.altSearch) + '"></div>';
        var list = [];
        if (q) {
            list = data.items.filter(function (i) { return i.id !== from.id && matchesQuery(i, q); });
            list = rankBy(list, q, soldCounts()).slice(0, ui.limit);
        } else {
            list = altSuggestions(from);
            if (list.length) out += '<p class="mini-title">مقترح من الاسم — مش بديل مؤكد، راجعه بنفسك</p>';
        }
        if (!list.length) {
            return wrap(out + '<div class="empty"><p class="empty-title">' + esc(q ? 'مفيش صنف بالاسم ده' : 'مفيش اقتراح') + '</p>' +
                '<p class="empty-text">' + esc('اكتب اسم البديل اللي بتستخدمه مكانه.') + '</p></div>' +
                '<button class="sheet-ghost" data-act="close">إلغاء</button>');
        }
        out += '<ul class="list">';
        for (var i = 0; i < list.length; i++) {
            var it = list[i];
            var linked = isLinked(from.id, it.id);
            out += '<li class="sell-row"' + (linked ? '' : ' data-act="alt-link" data-id="' + from.id + '" data-v="' + it.id + '"') + '>' +
                '<span class="avatar tint-' + tintOf(it.name) + '">' + esc(String(it.name).trim().charAt(0) || '؟') + '</span>' +
                '<div class="sr-main"><p class="sr-name">' + esc(it.name) + '</p>' +
                '<p class="sr-meta">' + esc(it.qty > 0 ? (it.qty + ' ' + (it.unit || '')) : 'خلص') + '</p></div>' +
                '<span class="sr-add">' + (linked ? '✓' : '+') + '</span></li>';
        }
        out += '</ul><button class="sheet-ghost" data-act="close">إلغاء</button>';
        return wrap(out);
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
            '<div class="big-qty"><b class="' + (it.qty < 0 ? 'qty-num-zero' : (zero ? 'qty-num-zero' : (low ? 'qty-num-low' : ''))) + '">' + it.qty + '</b><span>الرصيد الحالي</span></div>' +
            (it.qty < 0 ? ('<div class="alert alert-bad" style="margin:0 0 12px"><span class="alert-dot"></span><span class="alert-text">الرصيد بالسالب — اتباع أكتر من المسجل' + (it.overSold ? ' (' + it.overSold + ' زيادة)' : '') + '. سجّل الوارد الناقص من «عدّل الرصيد».</span></div>' +
                '<button class="sheet-secondary" data-act="move" data-id="' + it.id + '" data-kind="in" style="margin-bottom:10px">عدّل الرصيد</button>') : '') +
            '<div class="level level-lg"><span class="level-fill" style="width:' + pct + '%"></span><span class="level-tick" style="inset-inline-start:' + tick + '%"></span></div>' +
            '<div class="two"><button class="sheet-primary" data-act="move" data-id="' + it.id + '" data-kind="in">وارد +</button>' +
            '<button class="sheet-secondary" data-act="move" data-id="' + it.id + '" data-kind="out">صادر −</button></div>' +
            '<div class="field-row"><div><div class="field-label">حد الطلب</div><div class="field-hint">' + (low ? 'الرصيد تحت الحد' : 'الرصيد فوق الحد') + '</div></div>' +
            '<div class="stepper"><button data-act="low-dec" data-id="' + it.id + '">−</button><b>' + it.low + '</b><button data-act="low-inc" data-id="' + it.id + '">+</button></div></div>' +
            (it.lastCost ? '<div class="field-row"><div><div class="field-label">آخر سعر شراء</div><div class="field-hint">للمرجع بس — مش بيدخل في حساب المكسب</div></div><b>' + esc(fmtMoney(it.lastCost)) + '</b></div>' : '') +
            batchHtml(it) +
            altHtml(it) +
            mini +
            '<div class="field-row"><div><div class="field-label">التصنيف</div><div class="field-hint">' + esc(it.cat || 'بدون تصنيف') + '</div></div>' +
            '<button class="field-btn" data-act="cat-open" data-id="' + it.id + '">غيّر</button></div>' +
            '<h3 class="mini-title">التفاصيل</h3>' +
            '<input class="sheet-input" id="item-name" value="' + esc(ui.nameDraft === null ? it.name : ui.nameDraft) + '" placeholder="اسم الصنف" autocomplete="off">' +
            '<div class="grid2">' +
            '<label class="fld"><span class="fld-label">الوحدة</span>' +
            '<input class="sheet-input" id="item-unit" value="' + esc(ui.unitDraft === null ? it.unit : ui.unitDraft) + '" placeholder="علبة"></label>' +
            '<label class="fld"><span class="fld-label">سعر البيع</span>' +
            '<input class="sheet-input" id="item-price" type="number" inputmode="decimal" min="0" step="0.01" value="' + esc(ui.priceDraft === null ? (it.price || '') : ui.priceDraft) + '" placeholder="0.00"></label>' +
            '<label class="fld fld-wide"><span class="fld-label">تاريخ الصلاحية</span>' +
            '<input class="sheet-input" id="item-exp" type="date" value="' + esc(ui.expDraft === null ? it.exp : ui.expDraft) + '"></label>' +
            '<label class="fld"><span class="fld-label">العبوة</span>' +
            '<input class="sheet-input" id="item-packunit" value="' + esc(it.packUnit || '') + '" placeholder="شريط / علبة"></label>' +
            '<label class="fld"><span class="fld-label">الوحدات في العبوة</span>' +
            '<input class="sheet-input" id="item-packsize" type="number" inputmode="numeric" min="1" value="' + (it.packSize || 1) + '"></label>' +
            '</div>' +
            '<button class="field-row split-row' + (it.splittable ? ' on' : '') + '" data-act="toggle-split" data-id="' + it.id + '">' +
            '<span class="field-label">يتقسم</span>' +
            '<span class="field-hint">' + (it.splittable ? 'ينفع تبيع منه وحدات' : 'بيتبيع عبوة كاملة بس') + '</span></button>' +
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
            (isIn
                ? '<div class="grid2">' +
                  '<label class="fld"><span class="fld-label">الصلاحية</span>' +
                  '<input class="sheet-input" id="mv-exp" type="date" value="' + esc(ui.moveExp || '') + '"></label>' +
                  '<label class="fld"><span class="fld-label">سعر التكلفة</span>' +
                  '<input class="sheet-input" id="mv-cost" type="number" inputmode="decimal" min="0" step="0.25" value="' + esc(ui.moveCost || '') + '" placeholder="0.00"></label>' +
                  '</div>' +
                  '<input class="sheet-input" id="mv-no" placeholder="رقم التشغيلة (مش إلزامي)" autocomplete="off" value="' + esc(ui.moveNo || '') + '">'
                : '') +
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

    function lineSheet() {
        var l = null;
        for (var i = 0; i < ui.sellLines.length; i++) if (ui.sellLines[i].lid === ui.lineId) l = ui.sellLines[i];
        if (!l) return '';
        var it = findItem(l.itemId);
        return wrap(
            '<h2 class="sheet-title">سعر ' + esc(l.name) + '</h2>' +
            '<p class="sheet-sub">السعر اللي في المخزن ' + esc(it ? fmtMoney(it.price) : '—') + ' — غيّره للفاتورة دي بس.</p>' +
            '<input class="sheet-input" id="lp-price" type="number" inputmode="decimal" min="0" step="0.25" value="' + esc(ui.linePrice) + '">' +
            '<button class="sheet-primary" data-act="save-line-price">حفظ</button>' +
            '<button class="sheet-ghost" data-act="close">إلغاء</button>'
        );
    }

    function saleConfirmSheet() {
        var rows = '';
        for (var i = 0; i < ui.sellLines.length; i++) {
            var l = ui.sellLines[i];
            var it = findItem(l.itemId);
            var stock = it ? it.qty : 0;
            if (l.qty > stock) {
                rows += '<li>' + esc(l.name) + ' <span class="line-short">— طلبت ' + l.qty + ' والمخزن ' + Math.max(0, stock) + '</span></li>';
            }
        }
        return wrap(
            '<h2 class="sheet-title">البيع أكتر من المسجل</h2>' +
            '<p class="sheet-sub">لو كمّلت، البيع هيتسجل عادي والرصيد هينزل تحت الصفر، وهيتحسب إنه اتباع أكتر من المسجل — وتقدر تظبطه بعدين.</p>' +
            '<ul class="warn-list">' + rows + '</ul>' +
            '<button class="sheet-primary" data-act="do-sale">كمّل البيع والرصيد هيبقى سالب</button>' +
            '<button class="sheet-ghost" data-act="close">رجوع</button>'
        );
    }

    function invoiceSheet() {
        var inv = null;
        for (var i = 0; i < data.invoices.length; i++) if (data.invoices[i].id === ui.invId) inv = data.invoices[i];
        if (!inv) return '';
        var rows = '';
        for (var j = 0; j < inv.lines.length; j++) {
            var l = inv.lines[j];
            rows += '<li><span>' + esc(l.name) + '</span><span class="inv-sum">' + esc(l.qty + ' × ' + fmtMoney(l.price)) + '</span></li>';
        }
        var who = inv.customerId ? custName(inv.customerId) : 'نقدي';
        return wrap(
            '<h2 class="sheet-title">فاتورة ' + esc(fmtMoney(inv.total)) + '</h2>' +
            '<p class="sheet-sub">' + esc(dayLabel(inv.at) + ' ' + fmtTime(inv.at) + ' · ' + who + (inv.paid ? '' : ' · آجل')) + '</p>' +
            '<ul class="inv-list">' + rows + '</ul>' +
            '<div class="total-row"><span>الإجمالي</span><b>' + esc(fmtMoney(inv.total)) + '</b></div>' +
            '<button class="sheet-row" data-act="ret-open" data-id="' + inv.id + '">مرتجع من الفاتورة</button>' +
            '<button class="sheet-ghost" data-act="close">إغلاق</button>'
        );
    }

    function pickCustomerSheet() {
        var out = '<h2 class="sheet-title">الفاتورة لـ</h2>' +
            '<button class="sheet-row' + (ui.sellCustomer ? '' : ' row-on') + '" data-act="set-customer" data-id="">نقدي</button>';
        var list = custList();
        for (var i = 0; i < list.length; i++) {
            var c = list[i];
            out += '<button class="sheet-row' + (ui.sellCustomer === c.id ? ' row-on' : '') + '" data-act="set-customer" data-id="' + c.id + '">' +
                esc(c.name) + (c.balance > 0 ? ' — عليه ' + esc(fmtMoney(c.balance)) : '') + '</button>';
        }
        out += '<button class="sheet-row" data-act="cust-new">+ عميل جديد</button>';
        out += '<button class="sheet-ghost" data-act="close">إلغاء</button>';
        return wrap(out);
    }

    function custNewSheet() {
        return wrap(
            '<h2 class="sheet-title">عميل جديد</h2>' +
            '<input class="sheet-input" id="cust-name" placeholder="اسم العميل" autocomplete="off" value="' + esc(ui.custName) + '">' +
            '<input class="sheet-input" id="cust-phone" type="tel" inputmode="tel" placeholder="التليفون (مش إلزامي)" value="' + esc(ui.custPhone) + '">' +
            (ui.err ? '<p class="err">' + esc(ui.err) + '</p>' : '') +
            '<button class="sheet-primary" data-act="cust-save">حفظ العميل</button>' +
            '<button class="sheet-ghost" data-act="close">إلغاء</button>'
        );
    }

    function custSheet() {
        var c = findCustomer(ui.custId);
        if (!c) return '';
        var stmt = custStatement(c.id);
        var balTxt = c.balance > 0 ? fmtMoney(c.balance) : (c.balance < 0 ? fmtMoney(-c.balance) : '٠');
        var balLbl = c.balance > 0 ? 'عليه' : (c.balance < 0 ? 'ليه عندك' : 'الحساب مظبوط');
        var rows = '';
        for (var s = 0; s < stmt.length && s < 10; s++) {
            var line = stmt[s];
            var plus = line.amount > 0;
            rows += '<li class="row row-log"' + (line.kind === 'inv' ? ' data-act="inv-open" data-id="' + line.id + '"' : '') + '>' +
                '<div class="row-body"><div class="row-name"><span class="row-title">' + esc(line.title) + '</span>' +
                (line.kind === 'inv' && !line.paid ? '<span class="chip-low">آجل</span>' : '') + '</div>' +
                '<div class="row-meta">' + esc(dayLabel(line.at) + ' ' + fmtTime(line.at)) + '</div></div>' +
                '<span class="delta ' + (plus ? 'delta-out' : 'delta-in') + '">' + (plus ? '+' : '−') + esc(fmtMoney(Math.abs(line.amount))) + '</span></li>';
        }
        var moreCount = stmt.length > 10 ? stmt.length - 10 : 0;
        return wrap(
            '<div class="sheet-head">' +
            '<span class="avatar avatar-lg tint-' + tintOf(c.name) + '">' + esc(String(c.name).trim().charAt(0) || '؟') + '</span>' +
            '<div class="sheet-head-text">' +
            '<h2 class="sheet-title">' + esc(c.name) + '</h2>' +
            '<p class="sheet-sub">' + esc(c.phone || 'من غير تليفون') + '</p>' +
            '</div></div>' +
            '<div class="big-qty"><b class="' + (c.balance > 0 ? 'qty-num-low' : '') + '">' + esc(balTxt) + '</b><span>' + esc(balLbl) + '</span></div>' +
            '<div class="two">' +
            '<button class="sheet-primary" data-act="sell-to" data-id="' + c.id + '">بيع آجل</button>' +
            '<button class="sheet-secondary" data-act="pay-open" data-id="' + c.id + '">سجّل دفعة</button>' +
            '</div>' +
            '<button class="sheet-row" data-act="adj-open" data-id="' + c.id + '">عدّل الحساب (مدين / دائن)</button>' +
            (rows ? '<h3 class="mini-title">كشف الحساب</h3><ul class="list">' + rows + '</ul>' : '') +
            (moreCount ? '<p class="hint">' + esc('وفيه ' + moreCount + ' حركة أقدم') + '</p>' : '') +
            '<h3 class="mini-title">بيانات العميل</h3>' +
            '<input class="sheet-input" id="cust-edit-name" placeholder="اسم العميل" autocomplete="off" value="' + esc(c.name) + '">' +
            '<input class="sheet-input" id="cust-edit-phone" type="tel" inputmode="tel" placeholder="التليفون (مش إلزامي)" value="' + esc(c.phone || '') + '">' +
            (ui.err ? '<p class="err">' + esc(ui.err) + '</p>' : '') +
            '<button class="sheet-primary" data-act="cust-edit-save">حفظ التعديل</button>' +
            (ui.confirmCustDel
                ? '<button class="sheet-ghost sheet-danger" data-act="cust-del-ok">متأكد؟ امسح العميل</button>'
                : '<button class="sheet-ghost" data-act="cust-del">امسح العميل</button>') +
            '<button class="sheet-ghost" data-act="close">إغلاق</button>'
        );
    }

    function saveCustomerEdit() {
        var c = findCustomer(ui.custId);
        if (!c) return;
        var nameEl = document.getElementById('cust-edit-name');
        var phoneEl = document.getElementById('cust-edit-phone');
        var name = ((nameEl ? nameEl.value : '') || '').trim();
        var phone = ((phoneEl ? phoneEl.value : '') || '').trim();
        if (!name) { ui.err = 'اكتب اسم العميل.'; render(); return; }
        for (var i = 0; i < data.customers.length; i++) {
            var o = data.customers[i];
            if (o.id !== c.id && norm(o.name) === norm(name)) {
                ui.err = 'في عميل تاني بنفس الاسم. غيّر الاسم شوية.';
                render();
                return;
            }
        }
        c.name = name.slice(0, 40);
        c.phone = phone.slice(0, 20);
        c.upd = Date.now();
        ui.err = '';
        save();
        toast('اتحفظت بيانات العميل');
    }

    function customerHistory(c) {
        var invs = custInvoices(c.id), pays = custPayments(c.id);
        var parts = [];
        if (invs.length) parts.push(arCount(invs.length, 'فاتورة', 'فاتورتين', 'فواتير'));
        if (pays.length) parts.push(arCount(pays.length, 'دفعة', 'دفعتين', 'دفعات'));
        if (Math.abs(num(c.balance, 0)) > 0.001) parts.push('رصيد ' + fmtMoney(Math.abs(c.balance)));
        return { invs: invs.length, pays: pays.length, balance: num(c.balance, 0), parts: parts };
    }

    function joinParts(parts) {
        if (!parts.length) return '';
        if (parts.length === 1) return parts[0];
        return parts.slice(0, -1).join('، ') + ' و' + parts[parts.length - 1];
    }

    function tryDeleteCustomer() {
        var c = findCustomer(ui.custId);
        if (!c) return;
        var h = customerHistory(c);
        if (h.invs || h.pays || Math.abs(h.balance) > 0.001) {
            ui.err = 'مش هينفع أمسحه: عنده ' + joinParts(h.parts) + '. الحساب ده لازم يفضل زي ما هو.';
            ui.confirmCustDel = false;
            render();
            return;
        }
        ui.confirmCustDel = true;
        ui.err = '';
        render();
    }

    function deleteCustomer() {
        var c = findCustomer(ui.custId);
        if (!c) return;
        var h = customerHistory(c);
        if (h.invs || h.pays || Math.abs(h.balance) > 0.001) {
            ui.err = 'مش هينفع أمسحه: عنده ' + joinParts(h.parts) + '.';
            ui.confirmCustDel = false;
            render();
            return;
        }
        data.customers = data.customers.filter(function (x) { return x.id !== c.id; });
        if (ui.sellCustomer === c.id) ui.sellCustomer = '';
        save();
        ui.sheet = null;
        ui.custId = null;
        ui.confirmCustDel = false;
        ui.err = '';
        toast('اتمسح العميل');
    }

    function adjPreview() {
        var c = findCustomer(ui.custId);
        if (!c) return '';
        var el = document.getElementById('adj-amt');
        var amt = Math.abs(num(el ? el.value : ui.adjAmt, 0));
        if (!amt) return 'اكتب المبلغ';
        var after = Math.round((num(c.balance, 0) + (ui.adjDir === 'credit' ? -amt : amt)) * 100) / 100;
        return balPhrase(after);
    }

    function adjSheet() {
        var c = findCustomer(ui.custId);
        if (!c) return '';
        var out = '<h2 class="sheet-title">عدّل حساب ' + esc(c.name) + '</h2>' +
            '<p class="sheet-sub">' + esc('دلوقتي ' + balPhrase(c.balance)) + '</p>' +
            '<div class="chips">' +
            '<button class="chip' + (ui.adjDir === 'debit' ? ' chip-on' : '') + '" data-act="adj-dir" data-v="debit">عليه (مدين)</button>' +
            '<button class="chip' + (ui.adjDir === 'credit' ? ' chip-on' : '') + '" data-act="adj-dir" data-v="credit">ليه (دائن)</button>' +
            '</div>' +
            '<input class="sheet-input" id="adj-amt" type="number" inputmode="decimal" min="0" step="0.01" placeholder="المبلغ" value="' + esc(ui.adjAmt || '') + '">' +
            '<input class="sheet-input" id="adj-why" placeholder="سبب التسوية (إلزامي)" autocomplete="off" value="' + esc(ui.adjWhy || '') + '">' +
            '<p class="hint" id="adj-prev">' + esc('بعد التسوية: ' + adjPreview()) + '</p>' +
            (ui.err ? '<p class="err">' + esc(ui.err) + '</p>' : '') +
            '<button class="sheet-primary" data-act="adj-save">سجّل التسوية</button>' +
            '<button class="sheet-ghost" data-act="close">إلغاء</button>';
        return wrap(out);
    }

    function saveAdjustment() {
        var c = findCustomer(ui.custId);
        if (!c) return;
        var amtEl = document.getElementById('adj-amt');
        var whyEl = document.getElementById('adj-why');
        var amt = Math.abs(num(amtEl ? amtEl.value : ui.adjAmt, 0));
        var why = ((whyEl ? whyEl.value : ui.adjWhy) || '').trim();
        ui.adjAmt = amtEl ? amtEl.value : ui.adjAmt;
        ui.adjWhy = why;
        if (!amt) { ui.err = 'اكتب المبلغ.'; render(); return; }
        if (why.length < 2) { ui.err = 'اكتب سبب التسوية.'; render(); return; }
        data.adjustments = Array.isArray(data.adjustments) ? data.adjustments : [];
        var before = num(c.balance, 0);
        var signed = ui.adjDir === 'credit' ? -amt : amt;
        var after = Math.round((before + signed) * 100) / 100;
        c.balance = after;
        c.upd = Date.now();
        data.adjustments.push({
            id: uid(), customerId: c.id, at: Date.now(), amount: signed,
            reason: why.slice(0, 60), before: before, after: after
        });
        saveNow();
        save();
        ui.err = '';
        ui.adjAmt = '';
        ui.adjWhy = '';
        ui.sheet = null;
        toast('اتسجلت تسوية · ' + balPhrase(after));
    }

    function paySheet() {
        var c = findCustomer(ui.custId);
        if (!c) return '';
        return wrap(
            '<h2 class="sheet-title">دفعة من ' + esc(c.name) + '</h2>' +
            '<p class="sheet-sub">عليه دلوقتي ' + esc(fmtMoney(Math.max(0, c.balance))) + '</p>' +
            '<input class="sheet-input" id="pay-amt" type="number" inputmode="decimal" min="0" step="0.5" placeholder="المبلغ" value="' + esc(ui.payAmt) + '">' +
            '<div class="chips">' +
            '<button class="chip' + (ui.payMethod === 'cash' ? ' chip-on' : '') + '" data-act="pay-method" data-v="cash">نقدي</button>' +
            '<button class="chip' + (ui.payMethod === 'wallet' ? ' chip-on' : '') + '" data-act="pay-method" data-v="wallet">محفظة</button>' +
            '<button class="chip' + (ui.payMethod === 'instapay' ? ' chip-on' : '') + '" data-act="pay-method" data-v="instapay">انستاباي</button>' +
            '</div>' +
            '<p class="hint">' + esc(ui.payMethod === 'cash' ? 'النقدي بيتحسب في درج التقفيل.' : 'المحفظة والانستاباي مش من الدرج، بيتسجلوا لوحدهم.') + '</p>' +
            (ui.err ? '<p class="err">' + esc(ui.err) + '</p>' : '') +
            '<button class="sheet-primary" data-act="pay-save">سجّل الدفعة</button>' +
            '<button class="sheet-ghost" data-act="close">إلغاء</button>'
        );
    }

    function sortSheet() {
        var opts = [['low', 'الأقرب للخلاص'], ['name', 'الاسم أ–ي'], ['qty', 'الأكثر رصيداً'], ['exp', 'الأقرب صلاحية'], ['new', 'الأحدث']];
        var out = '<h2 class="sheet-title">ترتيب المخزن</h2>';
        for (var i = 0; i < opts.length; i++) {
            out += '<button class="sheet-row' + (ui.stockSort === opts[i][0] ? ' row-on' : '') + '" data-act="sort" data-v="' + opts[i][0] + '">' + esc(opts[i][1]) + '</button>';
        }
        out += '<button class="sheet-ghost" data-act="close">إلغاء</button>';
        return wrap(out);
    }

    function catSheet() {
        var cats = CATS.concat([CAT_OTHER]);
        var out = '<h2 class="sheet-title">تصنيف الصنف</h2><div class="chips">';
        for (var i = 0; i < cats.length; i++) {
            out += '<button class="chip' + (ui.catDraft === cats[i] ? ' chip-on' : '') + '" data-act="cat-set" data-v="' + esc(cats[i]) + '">' + esc(cats[i]) + '</button>';
        }
        out += '</div><button class="sheet-ghost" data-act="close">إلغاء</button>';
        return wrap(out);
    }

    /* ---------------- import catalogue ---------------- */
    var MAP_KEYS = [
        ['name', 'اسم الصنف'], ['en', 'الاسم الإنجليزي'], ['ing', 'المادة الفعالة'],
        ['form', 'الشكل'], ['pack', 'الحجم / العبوة'], ['price', 'السعر'], ['supplier', 'المورد']
    ];
    var HEAD_WORDS = {
        name: ['اسم', 'الصنف', 'صنف', 'الدواء', 'المنتج', 'البيان', 'name', 'item'],
        en: ['english', 'انجل', 'لانجل', 'latin', 'trade', 'brand'],
        ing: ['ماده', 'فعال', 'active', 'ingredient', 'composition'],
        form: ['شكل', 'form', 'نوع', 'type'],
        pack: ['حجم', 'عبوه', 'pack', 'size', 'كميه', 'count'],
        supplier: ['شرك', 'مورد', 'supplier', 'company'],
        price: ['سعر', 'price', 'جمهور', 'بيع']
    };

    function ensureXlsx(cb) {
        if (window.XLSX) { cb(); return; }
        var s = document.createElement('script');
        s.src = 'xlsx.full.min.js';
        s.onload = function () { cb(); };
        s.onerror = function () { ui.impBusy = false; ui.impErr = 'مش قادر أحمّل قارئ الملفات. جرّب والنت شغال.'; render(); };
        document.head.appendChild(s);
    }

    function onImportFile(input) {
        var f = input && input.files && input.files[0];
        if (!f) return;
        ui.impFile = f.name;
        ui.impErr = '';
        ui.impBusy = true;
        ui.impRows = null;
        render();
        ensureXlsx(function () {
            var r = new FileReader();
            r.onload = function () {
                try {
                    var wb = XLSX.read(new Uint8Array(r.result), { type: 'array' });
                    var ws = wb.Sheets[wb.SheetNames[0]];
                    var rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
                    buildImport(rows);
                } catch (e) {
                    ui.impBusy = false;
                    ui.impErr = 'مش قادر أقرأ الملف ده. جرّب ملف تاني.';
                    render();
                }
            };
            r.onerror = function () { ui.impBusy = false; ui.impErr = 'مش قادر أفتح الملف.'; render(); };
            r.readAsArrayBuffer(f);
        });
    }

    function buildImport(rows) {
        rows = (rows || []).filter(function (r) { return r && r.length; });
        if (!rows.length) { ui.impBusy = false; ui.impErr = 'الملف فاضي.'; render(); return; }
        var headIdx = -1, best = 0;
        var limit = Math.min(rows.length, 25);
        for (var i = 0; i < limit; i++) {
            var hits = 0;
            for (var c = 0; c < rows[i].length; c++) {
                var cell = norm(rows[i][c]);
                if (!cell) continue;
                for (var k in HEAD_WORDS) {
                    for (var w = 0; w < HEAD_WORDS[k].length; w++) {
                        if (cell.indexOf(norm(HEAD_WORDS[k][w])) !== -1) { hits++; break; }
                    }
                }
            }
            if (hits > best) { best = hits; headIdx = i; }
        }
        if (headIdx < 0 || best < 1) headIdx = 0;
        var head = rows[headIdx] || [];
        var map = { name: -1, en: -1, ing: -1, form: -1, pack: -1, price: -1, supplier: -1 };
        for (var col = 0; col < head.length; col++) {
            var h = norm(head[col]);
            if (!h) continue;
            for (var key in HEAD_WORDS) {
                if (map[key] !== -1) continue;
                for (var wi = 0; wi < HEAD_WORDS[key].length; wi++) {
                    if (h.indexOf(norm(HEAD_WORDS[key][wi])) !== -1) { map[key] = col; break; }
                }
            }
        }
        if (map.name === -1) {
            var bestCol = 0, bestLen = 0;
            for (var c2 = 0; c2 < head.length; c2++) {
                var len = 0;
                for (var r2 = headIdx + 1; r2 < Math.min(rows.length, headIdx + 12); r2++) {
                    var v = String((rows[r2] || [])[c2] || '');
                    if (/[a-zA-Z\u0600-\u06FF]/.test(v) && v.length > len) len = v.length;
                }
                if (len > bestLen) { bestLen = len; bestCol = c2; }
            }
            map.name = bestCol;
        }
        ui.impRows = rows;
        ui.impHead = headIdx;
        ui.impHeadRow = head.slice(0, 40);
        ui.impMap = map;
        ui.impBusy = false;
        ui.impErr = '';
        ui.impPreview = importPreview(rows, headIdx, map, 6);
        ui.impCount = importCount(rows, headIdx, map);
        render();
    }

    function importCount(rows, headIdx, map) {
        var n = 0;
        for (var i = headIdx + 1; i < rows.length; i++) {
            var v = String((rows[i] || [])[map.name] || '').trim();
            if (v) n++;
        }
        return n;
    }

    function importPreview(rows, headIdx, map, take) {
        var out = [];
        for (var i = headIdx + 1; i < rows.length && out.length < take; i++) {
            var row = rows[i] || [];
            var name = String(row[map.name] || '').trim();
            if (!name) continue;
            out.push({
                name: name,
                ing: map.ing >= 0 ? String(row[map.ing] || '').trim() : '',
                price: map.price >= 0 ? num(row[map.price], 0) : 0
            });
        }
        return out;
    }

    function runImport() {
        if (!ui.impRows || ui.impBusy) return;
        var map = ui.impMap, rows = ui.impRows, headIdx = ui.impHead;
        var byName = {};
        for (var i = 0; i < data.items.length; i++) byName[norm(data.items[i].name)] = data.items[i];
        var r = headIdx + 1, added = 0, updated = 0, now = Date.now();
        ui.impBusy = true;
        ui.impDone = 0;
        ui.impTotal = ui.impCount;
        render();

        function finishImport(addN, updN) {
            save();
            ui.impBusy = false;
            ui.impRows = null;
            ui.impPreview = null;
            ui.sheet = null;
            ui.limit = 40;
            ui.stockFilter = 'all';
            ui.stockSort = 'name';
            ui.catFilter = '';
            ui.search = '';
            toast('اتضاف ' + addN + ' · اتحدّث ' + updN);
        }

        function rowStep() {
            var stop = Math.min(r + 400, rows.length);
            for (; r < stop; r++) {
                var row = rows[r] || [];
                var name = String(row[map.name] || '').trim();
                if (!name || name.length < 2) continue;
                var price = map.price >= 0 ? Math.max(0, num(row[map.price], 0)) : 0;
                var en = map.en >= 0 ? String(row[map.en] || '').trim().slice(0, 60) : '';
                var ing = map.ing >= 0 ? String(row[map.ing] || '').trim().slice(0, 60) : '';
                var form = map.form >= 0 ? String(row[map.form] || '').trim().slice(0, 20) : '';
                var pack = map.pack >= 0 ? String(row[map.pack] || '').trim().slice(0, 24) : '';
                var sup = map.supplier >= 0 ? String(row[map.supplier] || '').trim().slice(0, 40) : '';
                var key = norm(name);
                var ex = byName[key];
                if (ex) {
                    if (price) ex.price = price;
                    if (en && !ex.nameEn) ex.nameEn = en;
                    if (ing && !ex.ing) ex.ing = ing;
                    if (form && !ex.form) ex.form = form;
                    if (pack && !ex.pack) ex.pack = pack;
                    if (sup && !ex.supplier) ex.supplier = sup;
                    if (ex.catManual !== true) ex.cat = classifyName(name);
                    ex.upd = now;
                    updated++;
                } else {
                    var it = {
                        id: uid(), name: name.slice(0, 80), qty: 0,
                        low: Math.max(0, Math.round(num(data.settings.lowDefault, 5))),
                        unit: 'علبة', price: price, exp: '', cat: classifyName(name), catManual: false,
                        nameEn: en, ing: ing, form: form, pack: pack, supplier: sup,
                        tracked: false, demo: false, at: now, upd: now
                    };
                    data.items.push(it);
                    byName[key] = it;
                    added++;
                }
            }
            ui.impDone = Math.max(0, r - headIdx - 1);
            if (r < rows.length) {
                render();
                setTimeout(rowStep, 0);
                return;
            }
            finishImport(added, updated);
        }

        rowStep();
    }

    function importSheet() {
        var out = '<h2 class="sheet-title">استيراد قائمة الأدوية</h2>';
        if (ui.impBusy && ui.impTotal) {
            out += '<h2 class="sheet-title">بستورد الأصناف</h2>';
            out += '<p class="sheet-sub">' + esc(ui.impDone + ' من ' + ui.impTotal) + '</p>';
            out += '<p class="hint">سيب التطبيق مفتوح لحد ما يخلص.</p>';
            return wrap(out);
        }
        if (ui.impBusy) {
            out += '<p class="hint">بقرأ الملف…</p>';
            out += '<button class="sheet-ghost" data-act="close">إلغاء</button>';
            return wrap(out);
        }
        if (ui.impErr) out += '<p class="err">' + esc(ui.impErr) + '</p>';
        if (!ui.impRows) {
            out += '<p class="hint">اختار ملف الأصناف (Excel أو CSV). التطبيق بيقرأ الاسم والسعر والمادة الفعالة، وبعدها بتشوف معاينة قبل الحفظ. الأصناف اللي عندها رصيد مش هتتغير.</p>' +
                '<label class="sheet-primary pick-file">اختار الملف<input type="file" id="imp-file" accept=".xlsx,.xls,.csv,text/csv" style="display:none"></label>' +
                (ui.impFile ? '<p class="hint">آخر ملف: ' + esc(ui.impFile) + '</p>' : '') +
                '<button class="sheet-ghost" data-act="close">إلغاء</button>';
            return wrap(out);
        }
        out += '<p class="sheet-sub">' + esc(arCount(ui.impCount, 'صنف', 'صنفين', 'أصناف') + ' في الملف') + '</p>';
        out += '<div class="map-grid">';
        for (var i = 0; i < MAP_KEYS.length; i++) {
            var key = MAP_KEYS[i][0];
            out += '<label class="map-row"><span>' + esc(MAP_KEYS[i][1]) + '</span><select class="map-sel" data-map="' + key + '">';
            out += '<option value="-1"' + (ui.impMap[key] === -1 ? ' selected' : '') + '>—</option>';
            for (var c = 0; c < ui.impHeadRow.length; c++) {
                var label = String(ui.impHeadRow[c] || '').trim() || ('عمود ' + (c + 1));
                out += '<option value="' + c + '"' + (ui.impMap[key] === c ? ' selected' : '') + '>' + esc(label.slice(0, 24)) + '</option>';
            }
            out += '</select></label>';
        }
        out += '</div>';
        out += '<h3 class="mini-title">معاينة</h3><ul class="inv-list">';
        for (var p = 0; p < ui.impPreview.length; p++) {
            var pv = ui.impPreview[p];
            out += '<li><span>' + esc(pv.name) + (pv.ing ? ' <span class="imp-ing">' + esc(pv.ing) + '</span>' : '') + '</span><span class="inv-sum">' + esc(pv.price ? fmtMoney(pv.price) : '—') + '</span></li>';
        }
        out += '</ul>';
        out += '<button class="sheet-primary" data-act="run-import">استورد ' + ui.impCount + ' صنف</button>';
        out += '<label class="sheet-secondary pick-file">ملف تاني<input type="file" id="imp-file" accept=".xlsx,.xls,.csv,text/csv" style="display:none"></label>';
        out += '<button class="sheet-ghost" data-act="close">إلغاء</button>';
        return wrap(out);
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
            '<button class="sheet-row" data-act="import-sheet">استيراد قائمة أصناف</button>' +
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
            '<button class="sheet-primary" data-act="share-backup">شارك النسخة</button>' +
            '<button class="sheet-secondary" data-act="download-backup">نزّلها ملف</button>' +
            '<button class="sheet-secondary" data-act="copy-backup">انسخ النسخة</button>' +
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
            cat: ui.addCat || '',
            tracked: true,
            at: now,
            upd: now
        };
        data.items.push(item);
        if (qty > 0) {
            data.moves.push({ id: uid(), itemId: item.id, kind: 'in', qty: qty, note: 'رصيد أول المدة', at: now });
            item.qty = qty;
        }
        saveNow();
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
        var expEl = document.getElementById('mv-exp');
        var costEl = document.getElementById('mv-cost');
        var noEl = document.getElementById('mv-no');
        if (qtyEl) ui.moveQty = num(qtyEl.value, 1);
        if (expEl) ui.moveExp = expEl.value;
        if (costEl) ui.moveCost = costEl.value;
        if (noEl) ui.moveNo = noEl.value;
        var q = Math.round(num(qtyEl ? qtyEl.value : 0, 0));
        if (!(q > 0)) { ui.moveErr = 'اكتب كمية أكبر من صفر.'; render(); return; }
        var at = Date.now();
        if (ui.kind === 'in') {
            var exp = /^\d{4}-\d{2}-\d{2}$/.test(ui.moveExp || '') ? ui.moveExp : '';
            if (!exp) { ui.moveErr = 'الوارد لازم يكون له تاريخ صلاحية.'; render(); return; }
            var newBatch = {
                id: uid(), itemId: it.id, qty: q, exp: exp,
                cost: Math.max(0, num(ui.moveCost, 0)),
                no: String(ui.moveNo || '').trim().slice(0, 20), at: at
            };
            data.batches.push(newBatch);
            it.exp = nearestExp(it) || exp;
        } else {
            if (q > availableQty(it)) {
                ui.moveErr = 'المتاح ' + arUnit(availableQty(it), it.unit) + ' بس.';
                render();
                return;
            }
            var picked = consumeFefo(it.id, q, at);
            var lastUse = picked.used.filter(function (u) { return u.id; }).map(function (u) { return { id: u.id, qty: u.qty }; });
        }
        var note = (noteEl ? noteEl.value : '').trim();
        data.moves.push({ id: uid(), itemId: it.id, kind: ui.kind, qty: q, note: note, at: at, batchId: ui.kind === 'in' ? newBatch.id : '', batchUse: ui.kind === 'out' ? lastUse : [] });
        it.qty = ui.kind === 'in' ? it.qty + q : it.qty - q;
        it.tracked = true;
        it.upd = at;
        saveNow();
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
        var puEl = document.getElementById('item-packunit');
        var psEl = document.getElementById('item-packsize');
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
        it.packUnit = puEl ? puEl.value.trim().slice(0, 14) : (it.packUnit || '');
        it.packSize = Math.max(1, Math.round(num(psEl ? psEl.value : it.packSize, 1)));
        if (it.packSize < 2) it.splittable = false;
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
            if (m.kind === 'in') {
                if (m.batchId) {
                    data.batches = data.batches.filter(function (b) { return b.id !== m.batchId; });
                }
                it.qty = it.qty - m.qty;
            } else {
                var use = m.batchUse || [];
                for (var i = 0; i < use.length; i++) {
                    for (var j = 0; j < data.batches.length; j++) {
                        if (data.batches[j].id === use[i].id) {
                            data.batches[j].qty += use[i].qty;
                            break;
                        }
                    }
                }
                it.qty = it.qty + m.qty;
            }
            if (batchesOf(it.id).length) {
                var sum = 0;
                var bs = batchesOf(it.id);
                for (var k = 0; k < bs.length; k++) sum += bs[k].qty;
                it.qty = sum;
            }
            it.tracked = it.qty !== 0 || it.tracked;
            it.upd = Date.now();
        }
        if (m.inv) {
            var inv = null;
            for (var v = 0; v < data.invoices.length; v++) if (data.invoices[v].id === m.inv) inv = data.invoices[v];
            if (inv) {
                var removed = 0;
                inv.lines = inv.lines.filter(function (l) {
                    if (l.itemId === m.itemId && !removed) {
                        removed = (l.qty || 1) * (l.per || 1);
                        return false;
                    }
                    return true;
                });
                if (!inv.lines.length) {
                    if (inv.customerId && !inv.paid) {
                        var c = findCustomer(inv.customerId);
                        if (c) { c.balance = Math.round((c.balance - inv.total) * 100) / 100; touch(c); }
                    }
                    touch(inv);
                    data.invoices = data.invoices.filter(function (x) { return x.id !== inv.id; });
                } else {
                    var tot = 0;
                    for (var q2 = 0; q2 < inv.lines.length; q2++) tot += inv.lines[q2].qty * inv.lines[q2].price;
                    var diff = inv.total - Math.round(tot * 100) / 100;
                    inv.total = Math.round(tot * 100) / 100;
                    if (inv.customerId && !inv.paid) {
                        var c2 = findCustomer(inv.customerId);
                        if (c2) { c2.balance = Math.round((c2.balance - diff) * 100) / 100; touch(c2); }
                    }
                    touch(inv);
                }
            }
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

    function shareBackup() {
        var text = backupText();
        markBackupDone();
        try {
            var file = new File([text], backupFileName(), { type: 'application/json' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                navigator.share({
                    files: [file],
                    title: 'نسخة مخزن الصيدلية',
                    text: 'نسخة احتياطية · ' + dayLabel(Date.now())
                }).then(function () {
                    toast('اتشارت النسخة');
                }).catch(function () { /* he cancelled */ });
                return;
            }
        } catch (e) { /* fall through */ }
        downloadBackup();
    }

    function downloadBackup() {
        markBackupDone();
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
        var done = function () { markBackupDone(); toast('اتنسخت النسخة'); };
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(done).catch(function () { selectBackup(); });
                return;
            }
        } catch (e) { /* fall through */ }
        selectBackup();
    }

    function markBackupDone() {
        data.lastBackup = Date.now();
        /* متزامن: لو المتصفح فتح شاشة المشاركة، الصفحة بتتوقف والحفظ المؤجل ما بيلحقش */
        saveNow();
    }

    /* تذكير هادي: سطر واحد بس، وبيختفي أول ما ياخد نسخة، ومابيظهرش وفي الفاتورة سطور */
    function backupNudge() {
        var week = 7 * 24 * 60 * 60 * 1000;
        var last = Number(data.lastBackup) || 0;
        if (last && (Date.now() - last) < week) return '';
        if (ui.sellLines && ui.sellLines.length) return '';
        if (ui.sheet) return '';
        /* 30 صنف تجريبي مش حاجة يتاخد عليها نسخة */
        if (hasDemo()) return '';
        var line = last
            ? ('آخر نسخة احتياطية من ' + Math.max(1, Math.floor((Date.now() - last) / 86400000)) + ' يوم.')
            : 'لسه ماخدتش نسخة احتياطية.';
        return '<div class="alert alert-warn" style="cursor:default">' +
            '<span class="alert-dot"></span>' +
            '<span class="alert-text">' + esc(line + ' خد نسخة دلوقتي — ملف واحد فيه كل حاجة.') + '</span>' +
            '<button class="field-btn" data-act="share-backup">خد نسخة</button></div>';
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
        commitReplace();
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
        commitReplace();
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

    function saleShort() {
        for (var i = 0; i < ui.sellLines.length; i++) {
            var l = ui.sellLines[i];
            var it = findItem(l.itemId);
            if (!it || l.qty * (l.per || 1) > availableQty(it)) return true;
        }
        return false;
    }

    function doSale(allowOver) {
        if (!ui.sellLines.length) return;
        /* مفيش قصّ صامت: لو الطلب أكتر من المتاح، البيع مايحصلش والتاجر يشوف المتاح كام */
        var k;
        for (k = 0; k < ui.sellLines.length; k++) {
            var lk = ui.sellLines[k];
            var itk = findItem(lk.itemId);
            if (!itk) continue;
            var perK = Math.max(1, lk.per || 1);
            var availPacks = Math.floor(availableQty(itk) / perK);
            if (lk.qty > availPacks && !allowOver) {
                ui.err = availPacks <= 0
                    ? ('«' + itk.name + '» مفيش منه في المخزن دلوقتي. زوّد الرصيد الأول، أو شيله من الفاتورة.')
                    : ('«' + itk.name + '» المتاح منه ' + availPacks + ' بس، وإنت طالب ' + lk.qty + '. ظبّط الكمية.');
                render();
                return;
            }
        }
        var at = Date.now(), total = 0;
        /* المتاح قبل البيع — بيتقاس عليه اللي اتباع أكتر من المسجل */
        var preAvail = {};
        for (var pk = 0; pk < ui.sellLines.length; pk++) {
            var pitem = findItem(ui.sellLines[pk].itemId);
            if (pitem) preAvail[pitem.id] = availableQty(pitem);
        }
        var inv = { id: uid(), at: at, lines: [], total: 0, customerId: ui.sellCustomer || '', paid: !ui.sellCustomer, demo: false };
        for (var i = 0; i < ui.sellLines.length; i++) {
            var l = ui.sellLines[i];
            var it = findItem(l.itemId);
            var per = l.per || 1;
            var take = l.qty * per;
            var pick = consumeFefo(l.itemId, take, at);
            inv.lines.push({ lid: l.lid, itemId: l.itemId, name: l.name, qty: l.qty, per: per, price: l.price, cost: Math.round(pick.cost * 100) / 100 });
            total += l.qty * l.price;
            if (it) { it.qty = it.qty - take; it.tracked = true; it.upd = at; }
            data.moves.push({ id: uid(), itemId: l.itemId, kind: 'out', qty: take, note: 'بيع', inv: inv.id, at: at, batchUse: pick.used.filter(function (u) { return u.id; }).map(function (u) { return { id: u.id, qty: u.qty }; }) });
        }
        inv.total = Math.round(total * 100) / 100;
        /* بيع أكتر من المسجل: بيتسجل صريح على الفاتورة وعلى الصنف */
        var overLines = [];
        for (var ok = 0; ok < inv.lines.length; ok++) {
            var lo = inv.lines[ok], ito = findItem(lo.itemId);
            if (!ito) continue;
            var overUnits = lo.qty * (lo.per || 1) - (Number(preAvail[lo.itemId]) || 0);
            if (overUnits > 0) {
                lo.over = overUnits;
                ito.overSold = Math.round(((Number(ito.overSold) || 0) + overUnits) * 1000) / 1000;
                overLines.push(lo.itemId);
            }
        }
        if (overLines.length) inv.oversell = overLines.length;
        data.invoices.push(inv);
        if (ui.sellCustomer) {
            var c = findCustomer(ui.sellCustomer);
            if (c) { c.balance = Math.round((c.balance + inv.total) * 100) / 100; c.upd = at; }
        }
        ui.sellLines = [];
        ui.sellCustomer = '';
        saveNow();
        save();
        ui.sheet = null;
        ui.focus = 'sq';
        ui.soldNow = at;
        toast('✓ تم البيع · ' + fmtMoney(inv.total));
    }

    function saveCustomer() {
        var nameEl = document.getElementById('cust-name');
        var phoneEl = document.getElementById('cust-phone');
        var name = ((nameEl ? nameEl.value : ui.custName) || '').trim();
        var phone = ((phoneEl ? phoneEl.value : ui.custPhone) || '').trim();
        ui.custName = name;
        ui.custPhone = phone;
        if (!name) { ui.err = 'اكتب اسم العميل.'; render(); return; }
        for (var i = 0; i < data.customers.length; i++) {
            if (norm(data.customers[i].name) === norm(name)) {
                ui.err = 'في عميل بنفس الاسم. افتحه من القائمة.';
                render();
                return;
            }
        }
        var id = uid();
        data.customers.push({ id: id, name: name.slice(0, 40), phone: phone.slice(0, 20), balance: 0, at: Date.now(), upd: Date.now(), demo: false });
        save();
        ui.err = '';
        ui.custName = '';
        ui.custPhone = '';
        if (ui.custNewFor === 'sell') {
            ui.sellCustomer = id;
            ui.custNewFor = '';
            ui.sheet = null;
            ui.focus = 'sq';
            toast('اتضاف ' + name + ' للفاتورة');
        } else {
            ui.custNewFor = '';
            ui.custId = id;
            openSheet('cust');
        }
    }

    function savePayment() {
        var c = findCustomer(ui.custId);
        if (!c) return;
        var el = document.getElementById('pay-amt');
        var amt = Math.max(0, num(el ? el.value : ui.payAmt, 0));
        ui.payAmt = el ? el.value : ui.payAmt;
        if (!amt) { ui.err = 'اكتب المبلغ.'; render(); return; }
        c.balance = Math.round((c.balance - amt) * 100) / 100;
        c.upd = Date.now();
        data.payments.push({ id: uid(), customerId: c.id, amount: amt, note: '', method: ui.payMethod || 'cash', at: Date.now() });
        saveNow();
        save();
        ui.err = '';
        ui.payAmt = '';
        ui.sheet = null;
        toast('اتسجلت دفعة ' + fmtMoney(amt));
    }

    function act(name, ds) {
        switch (name) {
            case 'copy-need': {
                var txt = needText();
                var done = function () { toast('اتنسخت · ابعتاها للمورد'); };
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(txt).then(done, function () { ui.sheet = 'needtext'; ui.needText = txt; render(); });
                } else {
                    ui.sheet = 'needtext'; ui.needText = txt; render();
                }
                return;
            }
            case 'filter': ui.stockFilter = ds.v || 'all'; ui.tab = 'stock'; ui.sheet = null; render(); return;
            case 'filter-go': ui.stockFilter = ds.v || 'all'; ui.tab = 'stock'; ui.sheet = null; render(); return;
            case 'cat': ui.catFilter = ds.v || ''; render(); return;
            case 'sort-sheet': openSheet('sort'); return;
            case 'sort': ui.stockSort = ds.v || 'low'; ui.sheet = null; render(); return;
            case 'sell-pick': addToCart(ds.id); return;
            case 'line-per': {
                for (var lp = 0; lp < ui.sellLines.length; lp++) {
                    if (ui.sellLines[lp].lid !== ds.id) continue;
                    var ln = ui.sellLines[lp];
                    var itm = findItem(ln.itemId);
                    var psz = itm ? Math.max(1, itm.packSize || 1) : 1;
                    if (psz <= 1) return;
                    var packPrice = Math.max(0, num(itm.price, 0));
                    if ((ln.per || 1) > 1) {
                        ln.per = 1;
                        ln.price = Math.round((packPrice / psz) * 100) / 100;
                    } else {
                        ln.per = psz;
                        ln.price = packPrice;
                    }
                    render();
                    return;
                }
                return;
            }
            case 'line-inc': bumpLine(ds.id, 1); return;
            case 'line-dec': bumpLine(ds.id, -1); return;
            case 'line-price': {
                ui.lineId = ds.id;
                ui.linePrice = '';
                for (var li = 0; li < ui.sellLines.length; li++) {
                    if (ui.sellLines[li].lid === ds.id) ui.linePrice = String(ui.sellLines[li].price);
                }
                openSheet('lineprice');
                return;
            }
            case 'save-line-price': {
                var el = document.getElementById('lp-price');
                var p = Math.max(0, num(el ? el.value : ui.linePrice, 0));
                for (var lj = 0; lj < ui.sellLines.length; lj++) {
                    if (ui.sellLines[lj].lid === ui.lineId) ui.sellLines[lj].price = p;
                }
                ui.sheet = null;
                render();
                return;
            }
            case 'confirm-sale':
                if (saleShort()) { openSheet('saleconfirm'); return; }
                doSale();
                return;
            case 'do-sale': doSale(true); return;
            case 'pick-customer': openSheet('pickcust'); return;
            case 'set-customer': ui.sellCustomer = ds.id || ''; ui.sheet = null; ui.focus = 'sq'; save(); render(); return;
            case 'cust-new': ui.custNewFor = (ui.sheet === 'pickcust' ? 'sell' : 'list'); ui.custName = ''; ui.custPhone = ''; ui.err = ''; openSheet('custnew'); ui.focus = 'cust-name'; return;
            case 'cust-save': saveCustomer(); return;
            case 'cust-open': ui.custId = ds.id; ui.confirmCustDel = false; ui.err = ''; openSheet('cust'); return;
            case 'cust-edit-save': saveCustomerEdit(); return;
            case 'close-open': ui.closeCounted = ''; ui.err = ''; openSheet('close'); return;
            case 'cash-open': ui.cashAmount = ''; ui.cashReason = ''; ui.cashKind = 'out'; ui.err = ''; openSheet('cash'); ui.focus = 'cash-amount'; return;
            case 'cash-save': saveCashMove(); return;
            case 'cash-kind': ui.cashKind = ds.v; render(); return;
            case 'nc-open': ui.err = ''; openSheet('nocost'); return;
            case 'nc-save': saveNoCost(); return;
            case 'pay-method': ui.payMethod = ds.v === 'wallet' || ds.v === 'instapay' ? ds.v : 'cash'; render(); return;
            case 'close-save': saveClose(); return;
            case 'alt-open': ui.altFrom = ds.id; ui.altSearch = ''; ui.focus = 'alt-q'; openSheet('altpick'); return;
            case 'alt-link': linkAlt(ds.id, ds.v); render(); return;
            case 'alt-unlink': unlinkAlt(ds.id, ds.v); render(); return;
            case 'adj-open': ui.adjDir = 'debit'; ui.adjAmt = ''; ui.adjWhy = ''; ui.err = ''; ui.custId = ds.id; openSheet('adj'); return;
            case 'adj-dir': ui.adjDir = ds.v === 'credit' ? 'credit' : 'debit'; render(); return;
            case 'adj-save': saveAdjustment(); return;
            case 'cust-del': tryDeleteCustomer(); return;
            case 'cust-del-ok': deleteCustomer(); return;
            case 'sell-to': ui.sellCustomer = ds.id; ui.tab = 'sell'; ui.sheet = null; ui.focus = 'sq'; render(); return;
            case 'pay-open': ui.custId = ds.id || ui.custId; ui.payAmt = ''; ui.payMethod = 'cash'; ui.err = ''; openSheet('pay'); ui.focus = 'pay-amt'; return;
            case 'pay-save': savePayment(); return;
            case 'inv-open': ui.invId = ds.id; openSheet('invoice'); return;
            case 'purchase': ui.tab = 'purchase'; ui.pinv = null; ui.err = ''; pinv(); render(); return;
            case 'back': ui.tab = 'stock'; ui.pinv = null; ui.sheet = null; render(); return;
            case 'pl-pick': ui.plId = ds.id; ui.plQty = '1'; ui.plBonus = '0'; ui.plCost = ''; ui.plNo = ''; ui.err = ''; openSheet('pl'); ui.focus = 'pl-qty'; return;
            case 'pl-add': plAdd(); return;
            case 'pl-rm': {
                var pv = pinv();
                pv.lines = pv.lines.filter(function (l) { return l.lid !== ds.id; });
                render();
                return;
            }
            case 'pv-paid': pinv().paid = ds.v === '1'; render(); return;
            case 'pv-method': {
                var _p = pinv();
                _p.method = ds.v === 'wallet' || ds.v === 'instapay' ? ds.v : 'cash';
                _p.paid = true;
                render();
                return;
            }
            case 'pv-save': savePurchase(); return;
            case 'import-sheet': ui.impErr = ''; ui.impRows = null; ui.impBusy = false; openSheet('import'); return;
            case 'run-import': runImport(); return;
            case 'more': ui.limit += 40; render(); return;
            case 'add-cat-set': ui.addCat = ds.v || ''; render(); return;
            case 'cat-open': ui.itemId = ds.id; openSheet('cat'); return;
            case 'cat-set': {
                var ci = findItem(ui.itemId);
                if (ci) { ci.cat = ds.v || ''; ci.catManual = true; ci.upd = Date.now(); save(); }
                ui.sheet = null;
                render();
                return;
            }
            case 'reload': location.reload(); return;
            case 'tab': ui.tab = ds.tab; ui.sheet = null; if (ds.tab === 'sell') ui.focus = 'sq'; render(); return;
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
            case 'sret-open': ui.srBatch = ds.id; ui.srQty = 1; ui.err = ''; openSheet('sret'); return;
            case 'sr-inc': { var _b = findBatch(ui.srBatch); if (_b) ui.srQty = Math.min(_b.qty, (ui.srQty || 1) + 1); render(); return; }
            case 'sr-dec': ui.srQty = Math.max(1, (ui.srQty || 1) - 1); render(); return;
            case 'sr-save': saveSupplierReturn(); return;
            case 'ret-open':
                ui.retInv = ds.id; ui.retQty = {}; ui.retMode = 'restock'; ui.err = '';
                openSheet('return'); return;
            case 'ret-mode': ui.retMode = ds.v; render(); return;
            case 'ret-inc': {
                var _inv = findInvoice(ui.retInv); if (!_inv) return;
                for (var _i = 0; _i < _inv.lines.length; _i++) {
                    if (_inv.lines[_i].lid === ds.id) {
                        ui.retQty[ds.id] = Math.min(returnableQty(_inv, _inv.lines[_i]), retQtyOf(ds.id) + 1);
                    }
                }
                render(); return;
            }
            case 'ret-dec': ui.retQty[ds.id] = Math.max(0, retQtyOf(ds.id) - 1); render(); return;
            case 'ret-save': saveReturn(); return;
            case 'close': ui.sheet = null; ui.confirmCustDel = false; ui.err = ''; ui.moveErr = ''; ui.confirmRestore = false; ui.confirmDelete = false; ui.confirmWipe = false; render(); return;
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
            case 'move': {
                var mvIt = findItem(ds.id);
                ui.itemId = ds.id;
                ui.kind = ds.kind === 'out' ? 'out' : 'in';
                ui.moveQty = 1;
                ui.moveErr = '';
                ui.moveExp = mvIt && mvIt.exp ? mvIt.exp : '';
                ui.moveCost = '';
                ui.moveNo = '';
                openSheet('move');
                return;
            }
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
            case 'toggle-split': {
                var ts = findItem(ds.id);
                if (ts) {
                    if (!ts.splittable && (ts.packSize || 1) < 2) {
                        toast('حدد الوحدات في العبوة الأول');
                        return;
                    }
                    ts.splittable = !ts.splittable;
                    ts.upd = Date.now();
                    save();
                    render();
                }
                return;
            }
            case 'save-details': saveDetails(ds.id); return;
            case 'delete-item': deleteItem(ds.id); return;
            case 'delete-move': deleteMove(ds.id); return;
            case 'copy-backup': copyBackup(); return;
            case 'download-backup': downloadBackup(); return;
            case 'share-backup': shareBackup(); return;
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
        if (id === 'mv-exp') { ui.moveExp = e.target.value; return; }
        if (id === 'mv-cost') { ui.moveCost = e.target.value; return; }
        if (id === 'mv-no') { ui.moveNo = e.target.value; return; }
        if (id === 'sq') { ui.sellSearch = e.target.value; ui.focus = 'sq'; render(); return; }
        if (id === 'alt-q') { ui.altSearch = e.target.value; ui.focus = 'alt-q'; render(); return; }
        if (id === 'close-counted') {
            ui.closeCounted = e.target.value;
            var cp = document.getElementById('close-prev');
            if (cp) cp.textContent = 'الفرق: ' + closePreview();
            return;
        }
        if (id === 'adj-amt' || id === 'adj-why') {
            if (id === 'adj-amt') ui.adjAmt = e.target.value; else ui.adjWhy = e.target.value;
            var prev = document.getElementById('adj-prev');
            if (prev) prev.textContent = 'بعد التسوية: ' + adjPreview();
            return;
        }
        if (id === 'pv-supplier') { pinv().supplier = e.target.value; return; }
        if (id === 'pv-no') { pinv().no = e.target.value; return; }
        if (id === 'pv-discount') { pinv().discount = e.target.value; render(); return; }
        if (id === 'pv-q') { pinv().search = e.target.value; ui.focus = 'pv-q'; render(); return; }
        if (id === 'pl-qty') { ui.plQty = e.target.value; return; }
        if (id === 'pl-bonus') { ui.plBonus = e.target.value; return; }
        if (id === 'pl-cost') { ui.plCost = e.target.value; return; }
        if (id === 'pl-exp') { ui.plExp = e.target.value; return; }
        if (id === 'pl-no') { ui.plNo = e.target.value; return; }
        if (id === 'lp-price') { ui.linePrice = e.target.value; return; }
        if (id === 'cust-name') { ui.custName = e.target.value; return; }
        if (id === 'cust-phone') { ui.custPhone = e.target.value; return; }
        if (id === 'pay-amt') { ui.payAmt = e.target.value; return; }
    }

    function onChange(e) {
        var el = e.target;
        if (!el) return;
        if (el.id === 'rs-file') { onFileChosen(el); return; }
        if (el.id === 'imp-file') { onImportFile(el); return; }
        if (el.getAttribute && el.getAttribute('data-map')) {
            var key = el.getAttribute('data-map');
            if (ui.impMap) ui.impMap[key] = parseInt(el.value, 10);
            ui.impPreview = importPreview(ui.impRows, ui.impHead, ui.impMap, 6);
            ui.impCount = importCount(ui.impRows, ui.impHead, ui.impMap);
            render();
        }
    }

    function restoreDraft() {
        var d = data.draft;
        if (!d || !Array.isArray(d.lines) || !d.lines.length) return;
        var keep = [];
        for (var i = 0; i < d.lines.length; i++) {
            var l = d.lines[i];
            if (!l || !l.itemId) continue;
            var it0 = findItem(l.itemId);
            if (!it0) continue;
            /* سطر رصيده خلص مايرجعش للفاتورة، وإلا بيمنع أي بيع برسالة «رصيد مش كفاية» */
            if (availableQty(it0) <= 0) continue;
            keep.push({ lid: l.lid || uid(), itemId: l.itemId, name: l.name, qty: Math.max(1, num(l.qty, 1)), per: Math.max(1, num(l.per, 1)), price: Math.max(0, num(l.price, 0)) });
        }
        if (keep.length) {
            ui.sellLines = keep;
            ui.sellCustomer = d.customer || '';
        }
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
        idbOpen(function (ok) {
            if (!ok) {
                var ls = loadLocal();
                data = ls ? normalize(ls) : blank();
                if (!ls || !data.items.length) seedDemo();
                restoreDraft();
                render();
                return;
            }
            idbGet('data', function (stored) {
                var lsNow = loadLocal();
                var base = stored && typeof stored === 'object' ? normalize(stored) : null;
                var local = lsNow ? normalize(lsNow) : null;
                if (base && local) {
                    /* اتحاد النسختين: أي سجل اتكتب في أي تاب أو وقت القفل بيفضل موجود */
                    data = reconcile(base, local);
                } else if (local) {
                    data = local;
                    data.rev = storeRev(local) + 1;
                } else if (base) {
                    data = base;
                } else {
                    data = blank();
                }
                data = migrateDayKeys(data);
                data = recomputeBatches(data);
                data = recomputeBalances(data);
                if (!data.items.length) seedDemo();
                idbPut('data', data, function (ok2) {
                    if (ok2) { try { localStorage.removeItem(DATA_KEY); } catch (e3) { /* ignore */ } }
                });
                restoreDraft();
                render();
            });
        });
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
