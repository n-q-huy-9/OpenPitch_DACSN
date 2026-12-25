// =========================================================
// KHO DỮ LIỆU & NGHIỆP VỤ KINH DOANH HỆ THỐNG OPENPITCH
// (Nhà cung cấp, Kho FEFO/HSD đồ ăn báo trước 1 ngày,
//  Khuyến mãi chọn món & Voucher, Doanh thu, Lợi nhuận, Sổ quỹ)
// =========================================================

function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function addDaysISO(days) {
    const dt = new Date();
    dt.setDate(dt.getDate() + days);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function formatDateTimeVN(dateObj = new Date()) {
    const dt = dateObj instanceof Date ? dateObj : new Date(dateObj);
    const d = String(dt.getDate()).padStart(2, "0");
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const y = dt.getFullYear();
    const hh = String(dt.getHours()).padStart(2, "0");
    const mm = String(dt.getMinutes()).padStart(2, "0");
    return `${d}/${m}/${y} ${hh}:${mm}`;
}

// Tính thống kê đánh giá sao chuẩn xác (VD: 4 và 5 sao -> (4 + 5) / 2 = 4.5)
function getProductRatingStats(product) {
    const reviews = Array.isArray(product && product.reviews) ? product.reviews : [];
    const count = reviews.length;
    const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    if (count === 0) {
        return { count: 0, avg: 0, avgDisplay: "0.0", breakdown };
    }
    let sum = 0;
    reviews.forEach(r => {
        const s = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5)));
        sum += s;
        breakdown[s]++;
    });
    const avg = sum / count;
    const avgRounded = Math.round(avg * 10) / 10;
    const avgDisplay = Number.isInteger(avgRounded) ? `${avgRounded}.0` : String(avgRounded);
    return { count, avg: avgRounded, avgDisplay, breakdown };
}

// Render 5 ngôi sao đầy / nửa / rỗng theo điểm trung bình
function renderStarsHtml(rating, extraClass = "") {
    const val = Number(rating || 0);
    let html = `<span class="op-stars ${extraClass}">`;
    for (let i = 1; i <= 5; i++) {
        if (val >= i - 0.25) {
            html += `<i class="bi bi-star-fill text-warning"></i>`;
        } else if (val >= i - 0.75) {
            html += `<i class="bi bi-star-half text-warning"></i>`;
        } else {
            html += `<i class="bi bi-star text-warning opacity-50"></i>`;
        }
    }
    html += `</span>`;
    return html;
}

// Mỗi mặt hàng được đánh giá một lần trên mỗi đơn của người mua.
// Đơn cũ chưa có buyerId chỉ đối chiếu khi có cả họ tên và số điện thoại.
function findReviewOrder(db, prod, orderId = "", includeReviewed = false) {
    const user = getCurrentUser();
    if (!user || !prod) return null;
    return [...(db.webOrders || []),...(db.posOrders || [])].find(order =>
        order.channel === "online" && order.receipt?.status==='received' && ['shipping','done'].includes(order.status||'done') && (!orderId || order.id === orderId) &&
        (order.buyerId != null ? order.buyerId === user.id :
            user.phone && order.customer === `${user.fullName} (${user.phone})`) &&
        (order.items || []).some(item => item.productId === prod.id) &&
        (includeReviewed || !(prod.reviews || []).some(review => review.orderId === order.id))
    );
}

function formatDateVN(isoDate) {
    if (!isoDate || typeof isoDate !== "string") return "";
    const parts = isoDate.split("-");
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getCurrentMonthISO() {
    return getTodayISO().slice(0, 7);
}

function getDayIndexFromISO(isoDate) {
    if (!isoDate) return getTodayDayIndex();
    const [y, m, d] = isoDate.split("-").map(Number);
    const day = new Date(y, m - 1, d).getDay();
    return day === 0 ? 6 : day - 1;
}

function getTodayDayIndex() {
    const d = new Date().getDay();
    return d === 0 ? 6 : d - 1;
}

function timeToMinutes(hhmm) {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
}

function getDaysUntil(isoDate) {
    if (!isoDate) return null;
    const today = new Date(getTodayISO() + "T00:00:00");
    const target = new Date(isoDate + "T00:00:00");
    return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function getDaysSince(isoDate) {
    if (!isoDate) return 0;
    const today = new Date(getTodayISO() + "T00:00:00");
    const past = new Date(isoDate + "T00:00:00");
    return Math.max(0, Math.round((today - past) / (1000 * 60 * 60 * 24)));
}

// ==================== TIỆN ÍCH DÙNG CHUNG (ID DUY NHẤT, CHỐNG HTML INJECTION) ====================
// ID cũ dạng "NK" + 3 số cuối của Date.now() rất dễ trùng (chỉ 1000 giá trị) -> findIndex/filter nhầm bản ghi.
let __opIdSeq = 0;   // bộ đếm theo phiên: đảm bảo không trùng dù sinh nhiều ID trong cùng 1 mili-giây
function genId(prefix = "ID") {
    const t = Date.now().toString(36).toUpperCase();
    const r = Math.random().toString(36).slice(2, 6).toUpperCase();
    const s = (++__opIdSeq).toString(36).toUpperCase();
    return `${prefix}${t}${r}${s}`;
}

function escapeHtml(str) {
    return String(str === null || str === undefined ? "" : str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// ==================== LÔ HÀNG & NGUYÊN TẮC FEFO (HẾT HẠN TRƯỚC - XUẤT TRƯỚC) ====================
// Mỗi sản phẩm có mảng lots: { lotId, qty, expiryDate, costPrice, importDate, supplierId }
// - product.stock       = tổng qty các lô (luôn đồng bộ, các trang cũ vẫn đọc stock như bình thường)
// - product.expiryDate  = HSD của lô còn hàng gần hết hạn nhất (dùng để hiển thị)
// - Lô không có HSD (expiryDate = "") luôn được xuất sau cùng.
function isLotExpired(lot) {
    return Boolean(lot && lot.expiryDate) && getDaysUntil(lot.expiryDate) < 0;
}

function sortLotsFEFO(lots) {
    return [...(lots || [])].sort((a, b) => {
        const ea = a.expiryDate || "9999-12-31";
        const eb = b.expiryDate || "9999-12-31";
        if (ea !== eb) return ea < eb ? -1 : 1;
        const ia = a.importDate || "";
        const ib = b.importDate || "";
        if (ia !== ib) return ia < ib ? -1 : 1;
        return String(a.lotId).localeCompare(String(b.lotId));
    });
}

// Dữ liệu cũ chưa có lô: tạo "lô tồn đầu kỳ" từ tồn kho + HSD hiện có (không bịa lịch sử lô)
function buildLegacyLots(p) {
    const q = Math.max(0, Math.floor(Number(p && p.stock) || 0));
    if (q <= 0) return [];
    return [{
        lotId: "LOT-OPEN-" + p.id,
        qty: q,
        expiryDate: p.expiryDate || "",
        costPrice: Number(p.costPrice) || 0,
        importDate: "",
        supplierId: p.supplierId || ""
    }];
}

// Chỉ đọc (không ghi vào sản phẩm) - dùng cho getProductStatus / hiển thị
function getProductLotsView(p) {
    if (p && Array.isArray(p.lots)) return p.lots;
    return buildLegacyLots(p);
}

function syncProductFromLots(p) {
    p.lots = (p.lots || []).filter(l => Number(l.qty) > 0);
    p.stock = p.lots.reduce((s, l) => s + Number(l.qty), 0);
    const withExp = sortLotsFEFO(p.lots).filter(l => l.expiryDate);
    p.expiryDate = withExp.length > 0 ? withExp[0].expiryDate : "";
    return p;
}

function ensureProductLots(p) {
    if (!p) return [];
    if (!Array.isArray(p.lots)) {
        p.lots = buildLegacyLots(p);
        syncProductFromLots(p);
    }
    return p.lots;
}

// Đối soát: nếu ai đó sửa p.stock trực tiếp (code cũ) thì ép lô khớp lại để không lệch số liệu
function reconcileProductLots(p) {
    if (!Array.isArray(p.lots)) return false;
    const sum = p.lots.reduce((s, l) => s + Math.max(0, Number(l.qty) || 0), 0);
    const stock = Math.max(0, Math.floor(Number(p.stock) || 0));
    if (sum === stock) return false;
    if (stock > sum) {
        p.lots.push({ lotId: "LOT-ADJ-" + Date.now().toString(36).toUpperCase(), qty: stock - sum, expiryDate: "", costPrice: Number(p.costPrice) || 0, importDate: getTodayISO(), supplierId: p.supplierId || "" });
    } else {
        let over = sum - stock;
        sortLotsFEFO(p.lots).reverse().forEach(l => {
            if (over <= 0) return;
            const cut = Math.min(l.qty, over);
            l.qty -= cut;
            over -= cut;
        });
    }
    syncProductFromLots(p);
    return true;
}

function migrateDbLots(db) {
    let changed = false;
    (db.products || []).forEach(p => {
        if (!Array.isArray(p.lots)) { ensureProductLots(p); changed = true; }
        else if (reconcileProductLots(p)) changed = true;
    });
    return changed;
}

function getSellableStock(p) {
    return getProductLotsView(p)
        .filter(l => Number(l.qty) > 0 && !isLotExpired(l))
        .reduce((s, l) => s + Number(l.qty), 0);
}

function getExpiredStock(p) {
    return getProductLotsView(p)
        .filter(l => Number(l.qty) > 0 && isLotExpired(l))
        .reduce((s, l) => s + Number(l.qty), 0);
}

// Nhập thêm 1 lô mới (không ghi đè HSD của các lô cũ)
function addStockLot(p, { qty, expiryDate = "", costPrice = 0, supplierId = "", importDate = null, lotId = null, size = "" }) {
    ensureProductLots(p);
    const lot = {
        lotId: lotId || genId("LOT"), size,
        qty: Math.max(0, Math.floor(Number(qty) || 0)),
        expiryDate: expiryDate || "",
        costPrice: Number(costPrice) || 0,
        importDate: importDate || getTodayISO(),
        supplierId: supplierId || ""
    };
    p.lots.push(lot);
    syncProductFromLots(p);
    return lot;
}

// Xuất kho theo FEFO. Mặc định chỉ lấy lô CÒN HẠN (bán hàng); includeExpired=true khi xuất hủy / kiểm kê.
function consumeStockFEFO(p, qty, opts = {}) {
    const need0 = Math.floor(Number(qty) || 0);
    ensureProductLots(p);
    const pool = sortLotsFEFO(p.lots).filter(l => Number(l.qty) > 0 && (opts.includeExpired || !isLotExpired(l))
        && (opts.size === undefined || !l.size || l.size === opts.size));
    // Với lô có cỡ, chỉ dùng phần chưa chia cỡ sau khi hết phần đúng cỡ.
    if (opts.size) pool.sort((a,b) => Number(!!b.size) - Number(!!a.size));
    const available = pool.reduce((s, l) => s + Number(l.qty), 0);
    if (need0 <= 0) return { ok: false, reason: "qty", available, consumed: [], cost: 0, avgCost: 0 };
    if (available < need0) return { ok: false, reason: "insufficient", available, consumed: [], cost: 0, avgCost: 0 };

    let need = need0;
    const consumed = [];
    for (const lot of pool) {
        if (need <= 0) break;
        const take = Math.min(Number(lot.qty), need);
        lot.qty = Number(lot.qty) - take;
        need -= take;
        consumed.push({ ...lot, qty: take, expiryDate: lot.expiryDate || "", costPrice: Number(lot.costPrice) || 0 });
    }
    syncProductFromLots(p);
    const cost = consumed.reduce((s, c) => s + c.qty * c.costPrice, 0);
    return { ok: true, consumed, cost, avgCost: Math.round(cost / need0) };
}

// Xuất hủy toàn bộ lô đã hết hạn của 1 sản phẩm -> trả về số lượng + giá trị hao hụt
function disposeExpiredLots(p) {
    ensureProductLots(p);
    let qty = 0;
    let cost = 0;
    p.lots.forEach(l => {
        if (Number(l.qty) > 0 && isLotExpired(l)) {
            qty += Number(l.qty);
            cost += Number(l.qty) * (Number(l.costPrice) || 0);
            l.qty = 0;
        }
    });
    syncProductFromLots(p);
    return { qty, cost };
}

// Mô tả lô để hiển thị: [{ lotId, qty, expiryDate, days, state: 'expired'|'near'|'ok'|'noexp' }]
function getLotSummary(p) {
    const isFood = productHasCategory(p, "Đồ ăn");
    const threshold = isFood ? 1 : 15;
    return sortLotsFEFO(getProductLotsView(p)).filter(l => Number(l.qty) > 0).map(l => {
        if (!l.expiryDate) return { ...l, days: null, state: "noexp" };
        const d = getDaysUntil(l.expiryDate);
        return { ...l, days: d, state: d < 0 ? "expired" : (d <= threshold ? "near" : "ok") };
    });
}

// ==================== HỖ TRỢ ĐA DANH MỤC (MULTI-CATEGORY) ====================
function getProductCategories(product) {
    if (!product) return [];
    const raw = [];
    if (Array.isArray(product.categories) && product.categories.length > 0) {
        product.categories.forEach(c => {
            const s = String(c || "").trim();
            if (s && !raw.some(x => x.toLowerCase() === s.toLowerCase())) raw.push(s);
        });
    }
    if (raw.length === 0 && product.category) {
        const s = String(product.category).trim();
        if (s) raw.push(s);
    }
    return raw.length > 0 ? raw : ["Phụ kiện"];
}

function productHasCategory(product, catName) {
    const target = String(catName || "").trim().toLowerCase();
    if (!target) return false;
    return getProductCategories(product).some(c => c.toLowerCase() === target);
}

function formatProductCategories(product, sep = " • ") {
    return getProductCategories(product).join(sep);
}

// Đánh giá 3 cấp độ cảnh báo tồn kho:
// - Đồ ăn: cảnh báo trước 1 ngày hết hạn (daysToExpiry <= 1)
// - Nước uống / hàng khác có HSD: cảnh báo trước 15 ngày (daysToExpiry <= 15)
// - Hàng tồn lâu / sắp lỗi thời: >= 30 ngày không phát sinh lượt bán
function getProductStatus(product) {
    const stock = Number(product.stock || 0);
    const isFood = productHasCategory(product, "Đồ ăn");
    const sellableStock = getSellableStock(product);
    const isLowStock = sellableStock <= Number(product.minStock || 0);
    const expiryThreshold = isFood ? 1 : 15;

    // Xét HSD theo từng lô (FEFO): lô gần hết hạn nhất quyết định cảnh báo
    const lots = getProductLotsView(product).filter(l => Number(l.qty) > 0);
    let expiredQty = 0;
    let nearExpiryQty = 0;
    let daysToExpiry = null;
    let nearestLot = null;
    lots.forEach(l => {
        if (!l.expiryDate) return;
        const d = getDaysUntil(l.expiryDate);
        if (daysToExpiry === null || d < daysToExpiry) { daysToExpiry = d; nearestLot = l; }
        if (d < 0) expiredQty += Number(l.qty);
        else if (d <= expiryThreshold) nearExpiryQty += Number(l.qty);
    });

    const isExpired = expiredQty > 0;
    const isNearExpiry = nearExpiryQty > 0;
    const isFoodUrgent = isFood && (isNearExpiry || isExpired);

    // Hàng chưa từng bán: tính từ ngày nhập lô cũ nhất để vẫn bị cảnh báo "tồn lâu"
    let lastSold = product.lastSoldDate || "";
    if (!lastSold) {
        const imported = lots.map(l => l.importDate).filter(Boolean).sort();
        lastSold = imported[0] || "";
    }
    const daysSinceSold = lastSold ? getDaysSince(lastSold) : 0;
    const isSlowMoving = daysSinceSold >= 30 && stock > 0;

    let expiryStatusText = "";
    if (daysToExpiry !== null) {
        const unit = product.unit || "";
        if (daysToExpiry < 0) expiryStatusText = `Đã hết hạn ${Math.abs(daysToExpiry)} ngày (${expiredQty} ${unit})!`;
        else if (daysToExpiry === 0) expiryStatusText = "Hết hạn hôm nay!";
        else if (daysToExpiry === 1) expiryStatusText = "Hết hạn ngày mai (còn 1 ngày)!";
        else expiryStatusText = `Còn ${daysToExpiry} ngày`;
    }

    return {
        isFood,
        isLowStock,
        isExpired,
        isNearExpiry,
        isFoodUrgent,
        isSlowMoving,
        daysToExpiry,
        daysSinceSold,
        expiryStatusText,
        expiredQty,
        nearExpiryQty,
        sellableStock,
        nearestLot,
        needsPromo: isNearExpiry || isSlowMoving || isExpired || !!product.previousSeason
    };
}

// Tổng hợp cảnh báo kho dùng chung cho toàn bộ 6 trang (đảm bảo badge Sidebar khớp 100%)
function getInventoryAlertSummary(db) {
    const enriched = (db.products || []).map(p => ({ p, st: getProductStatus(p) }));
    const lowItems = enriched.filter(x => x.st.isLowStock);
    const expiryItems = enriched.filter(x => x.st.isNearExpiry || x.st.isExpired);
    const foodUrgentItems = enriched.filter(x => x.st.isFoodUrgent);
    const slowItems = enriched.filter(x => x.st.isSlowMoving);
    const alertItems = enriched.filter(x => x.st.isLowStock || x.st.needsPromo);

    return {
        totalAlerts: alertItems.length,
        lowCount: lowItems.length,
        expiryCount: expiryItems.length,
        foodUrgentCount: foodUrgentItems.length,
        expiredCount: enriched.filter(x => x.st.isExpired).length,
        slowCount: slowItems.length,
        foodUrgentItems,
        alertItems
    };
}

// Giá chung của sản phẩm được giữ để đọc dữ liệu cũ. Cỡ có mức riêng có thể giảm 0%.
function discountFor(product, size) {
    const value = (size && product.sizeDiscounts && Object.prototype.hasOwnProperty.call(product.sizeDiscounts,size))
        ? product.sizeDiscounts[size] : product.discountPercent;
    return Math.min(100, Math.max(0, Number(value) || 0));
}
function productRates(p) {
    return p.sizes?.length ? p.sizes.map(s=>discountFor(p,s)) : [discountFor(p)];
}
function bestDiscount(p) { return Math.max(...productRates(p)); }
function discountText(p) {
    const rates=productRates(p);
    return (Math.min(...rates)===Math.max(...rates)?'−':'Đến −')+Math.max(...rates)+'%';
}
function productPriceText(p) {
    const prices=p.sizes?.length?p.sizes.map(s=>getEffectiveSellPrice(p,s)):[getEffectiveSellPrice(p)];
    return (Math.max(...prices)>Math.min(...prices)?'Từ ':'')+formatVND(Math.min(...prices));
}
function getEffectiveSellPrice(product, size) {
    return Math.round(Number(product.sellPrice || 0) * (1 - discountFor(product,size) / 100));
}

function getSupplierName(db, supplierId) {
    if (!supplierId || !db.suppliers) return "Chưa rõ NCC";
    const s = db.suppliers.find(x => x.id === supplierId);
    return s ? s.name : "Chưa rõ NCC";
}

function buildDefaultData() {
    const today = getTodayISO();
    const todayIdx = getDayIndexFromISO(today);

    return {
        openingCashFund: 0,

        categories: ["Nước uống", "Đồ ăn", "Phụ kiện"],

        suppliers: [
            { id: "NCC01", name: "NPP Nước giải khát Miền Trung", phone: "0236 388 1122", category: "Nước uống", address: "KCN Hòa Khánh, Đà Nẵng" },
            { id: "NCC02", name: "Cơ sở Thực phẩm Nhanh Hòa Phát", phone: "0236 399 4455", category: "Đồ ăn", address: "Quận Hải Châu, Đà Nẵng" },
            { id: "NCC03", name: "Xưởng Phụ kiện Thể thao SportVN", phone: "0905 778 899", category: "Phụ kiện", address: "Quận Thanh Khê, Đà Nẵng" }
        ],

        promotions: [
            { id: "KM01", code: "KHUNGVANG10", name: "Giảm 10% đơn POS khung giờ vàng", type: "percent", value: 10, minOrder: 100000, active: true },
            { id: "KM02", code: "XAKHO20K", name: "Giảm 20.000đ đơn từ 150.000đ", type: "fixed", value: 20000, minOrder: 150000, active: true }
        ],

        pitches: [
            { id: "S5A", name: "Sân 5A", type: "Sân 5 người", normalPrice: 250000, peakPrice: 350000, status: "active", note: "Cỏ nhân tạo mới thay" },
            { id: "S5B", name: "Sân 5B", type: "Sân 5 người", normalPrice: 250000, peakPrice: 350000, status: "active", note: "Gần căng-tin, đèn LED mới" },
            { id: "S5C", name: "Sân 5C", type: "Sân 5 người", normalPrice: 230000, peakPrice: 320000, status: "active", note: "Lưới chắn mới thay" },
            { id: "S7A", name: "Sân 7A (Sân chính)", type: "Sân 7 người", normalPrice: 500000, peakPrice: 650000, status: "active", note: "Có khán đài mini tổ chức giải" }
        ],

        timeSlots: [
            { id: "H04", start: "04:00", end: "05:00", label: "04:00 - 05:00", isPeak: false, period: "morning" },
            { id: "H05", start: "05:00", end: "06:00", label: "05:00 - 06:00", isPeak: false, period: "morning" },
            { id: "H06", start: "06:00", end: "07:00", label: "06:00 - 07:00", isPeak: false, period: "morning" },
            { id: "H07", start: "07:00", end: "08:00", label: "07:00 - 08:00", isPeak: false, period: "morning" },
            { id: "H08", start: "08:00", end: "09:00", label: "08:00 - 09:00", isPeak: false, period: "morning" },
            { id: "H09", start: "09:00", end: "10:00", label: "09:00 - 10:00", isPeak: false, period: "morning" },
            { id: "H10", start: "10:00", end: "11:00", label: "10:00 - 11:00", isPeak: false, period: "morning" },
            { id: "H11", start: "11:00", end: "12:00", label: "11:00 - 12:00", isPeak: false, period: "morning" },
            { id: "H12", start: "12:00", end: "13:00", label: "12:00 - 13:00", isPeak: false, period: "afternoon" },
            { id: "H13", start: "13:00", end: "14:00", label: "13:00 - 14:00", isPeak: false, period: "afternoon" },
            { id: "H14", start: "14:00", end: "15:00", label: "14:00 - 15:00", isPeak: false, period: "afternoon" },
            { id: "H15", start: "15:00", end: "16:00", label: "15:00 - 16:00", isPeak: false, period: "afternoon" },
            { id: "H16", start: "16:00", end: "17:00", label: "16:00 - 17:00", isPeak: false, period: "afternoon" },
            { id: "H17", start: "17:00", end: "18:00", label: "17:00 - 18:00", isPeak: true,  period: "evening" },
            { id: "H18", start: "18:00", end: "19:00", label: "18:00 - 19:00", isPeak: true,  period: "evening" },
            { id: "H19", start: "19:00", end: "20:00", label: "19:00 - 20:00", isPeak: true,  period: "evening" },
            { id: "H20", start: "20:00", end: "21:00", label: "20:00 - 21:00", isPeak: true,  period: "evening" },
            { id: "H21", start: "21:00", end: "22:00", label: "21:00 - 22:00", isPeak: false, period: "evening" },
            { id: "H22", start: "22:00", end: "23:00", label: "22:00 - 23:00", isPeak: false, period: "evening" }
        ],

        bookings: [
            { id: "HD108", date: today, pitchId: "S5A", startTime: "17:00", endTime: "18:00", customer: "Anh Tuấn (FC IT)", phone: "0905123456", status: "playing", paid: true, dayIndex: todayIdx, deposit: 100000, note: "Khách quen" },
            { id: "HD107", date: today, pitchId: "S5C", startTime: "17:00", endTime: "18:00", customer: "HuyFC", phone: "0987654321", status: "booked", paid: false, dayIndex: todayIdx, deposit: 100000, note: "10 áo Bib" },
            { id: "HD106", date: today, pitchId: "S5B", startTime: "18:00", endTime: "19:00", customer: "Anh Hoàng", phone: "0918888999", status: "playing", paid: false, dayIndex: todayIdx, deposit: 0, note: "Thu tiền sau trận" },
            { id: "HD105", date: today, pitchId: "S7A", startTime: "19:00", endTime: "20:00", customer: "FC Bình Minh", phone: "0987654321", status: "tournament", paid: true, dayIndex: todayIdx, deposit: 650000, note: "Giải Tứ Hùng" }
        ],

        products: [
            { id: "SP01", name: "Nước bù khoáng Revive Chanh Muối", category: "Nước uống", unit: "Chai", supplierId: "NCC01", costPrice: 7500, sellPrice: 12000, stock: 6, minStock: 24, expiryDate: addDaysISO(65), lastSoldDate: today, discountPercent: 0, promoLabel: "", image: "assets/img/sp01.jpg", images: ["assets/img/sp01.jpg"], sizeType: "none", sizes: [], reviews: [], icon: "bi-cup-straw" },
            { id: "SP02", name: "Nước tăng lực RedBull (Bò húc)", category: "Nước uống", unit: "Lon", supplierId: "NCC01", costPrice: 10000, sellPrice: 15000, stock: 8, minStock: 24, expiryDate: addDaysISO(12), lastSoldDate: today, discountPercent: 0, promoLabel: "", image: "assets/img/sp02.jpg", images: ["assets/img/sp02.jpg"], sizeType: "none", sizes: [], reviews: [], icon: "bi-lightning-charge-fill" },
            { id: "SP03", name: "Nước suối Aquafina 500ml", category: "Nước uống", unit: "Chai", supplierId: "NCC01", costPrice: 4000, sellPrice: 8000, stock: 65, minStock: 30, expiryDate: addDaysISO(120), lastSoldDate: today, discountPercent: 0, promoLabel: "", image: "assets/img/sp03.jpg", images: ["assets/img/sp03.jpg"], sizeType: "none", sizes: [], reviews: [], icon: "bi-droplet-fill" },
            { id: "SP04", name: "Trà đá ca lớn (Phục vụ tại sân)", category: "Nước uống", unit: "Ca", supplierId: "NCC01", costPrice: 3000, sellPrice: 15000, stock: 50, minStock: 10, expiryDate: "", lastSoldDate: today, discountPercent: 0, promoLabel: "", image: "assets/img/sp04.jpg", images: ["assets/img/sp04.jpg"], sizeType: "none", sizes: [], reviews: [], icon: "bi-cup-hot" },
            { id: "SP05", name: "Mì tôm trứng xúc xích", category: "Đồ ăn", unit: "Tô", supplierId: "NCC02", costPrice: 12000, sellPrice: 25000, stock: 35, minStock: 10, expiryDate: addDaysISO(10), lastSoldDate: addDaysISO(-2), discountPercent: 0, promoLabel: "", image: "assets/img/sp05.jpg", images: ["assets/img/sp05.jpg"], sizeType: "none", sizes: [], reviews: [], icon: "bi-egg-fried" },
            { id: "SP06", name: "Bánh mì ngọt / Xúc xích nướng", category: "Đồ ăn", unit: "Cái", supplierId: "NCC02", costPrice: 8000, sellPrice: 15000, stock: 18, minStock: 10, expiryDate: addDaysISO(1), lastSoldDate: addDaysISO(-1), discountPercent: 30, promoLabel: "Xả đồ ăn cận HSD", image: "assets/img/sp06.jpg", images: ["assets/img/sp06.jpg"], sizeType: "none", sizes: [], reviews: [], icon: "bi-bag-heart" },
            { id: "SP07", name: "Băng keo thể thao cuốn cổ chân", category: "Phụ kiện", unit: "Cuộn", supplierId: "NCC03", costPrice: 8000, sellPrice: 15000, stock: 4, minStock: 10, expiryDate: "", lastSoldDate: addDaysISO(-3), discountPercent: 0, promoLabel: "", image: "assets/img/sp07.jpg", images: ["assets/img/sp07.jpg"], sizeType: "none", sizes: [], reviews: [], icon: "bi-bandaid" },
            { id: "SP08", name: "Tất dệt kim chống trượt (Mẫu 2025)", category: "Phụ kiện", unit: "Đôi", supplierId: "NCC03", costPrice: 18000, sellPrice: 35000, stock: 22, minStock: 10, expiryDate: "", lastSoldDate: addDaysISO(-45), discountPercent: 20, promoLabel: "Xả mẫu cũ tồn kho", image: "assets/img/sp08.jpg", images: ["assets/img/sp08.jpg"], sizeType: "none", sizes: [], reviews: [], icon: "bi-universal-access" },
            { id: "SP09", name: "Thuê Áo Bib chia đội (10 áo/bộ)", category: "Phụ kiện", unit: "Bộ", supplierId: "NCC03", costPrice: 0, sellPrice: 30000, stock: 12, minStock: 3, expiryDate: "", lastSoldDate: today, discountPercent: 0, promoLabel: "", image: "assets/img/sp09.jpg", images: ["assets/img/sp09.jpg"], sizeType: "none", sizes: [], reviews: [], icon: "bi-person-badge" }
        ],

        posOrders: [
            {
                id: "POS01",
                date: today,
                customer: "Anh Tuấn (Sân 5A)",
                bookingId: "HD108",
                dayIndex: todayIdx,
                paid: true,
                time: `${today} 17:45`,
                voucherCode: "",
                voucherDiscount: 0,
                items: [
                    { productId: "SP01", qty: 6, originalPrice: 12000, unitPrice: 12000 },
                    { productId: "SP03", qty: 4, originalPrice: 8000, unitPrice: 8000 }
                ]
            },
            {
                id: "POS02",
                date: today,
                customer: "FC Bình Minh (Sân 7A)",
                bookingId: "HD105",
                dayIndex: todayIdx,
                paid: true,
                time: `${today} 19:30`,
                voucherCode: "KHUNGVANG10",
                voucherDiscount: 18000,
                items: [
                    { productId: "SP02", qty: 8, originalPrice: 15000, unitPrice: 15000 },
                    { productId: "SP09", qty: 2, originalPrice: 30000, unitPrice: 30000 }
                ]
            }
        ],

        inventoryLogs: [
            { id: "NK01", date: today, time: `${today} 08:30`, productName: "Nước suối Aquafina 500ml", supplierName: "NPP Nước giải khát Miền Trung", expiryDate: addDaysISO(120), type: "IMPORT", qty: 48, costPrice: 4000, note: "Nhập 2 thùng từ nhà cung cấp" },
            { id: "XK01", date: today, time: `${today} 17:45`, productName: "Nước bù khoáng Revive Chanh Muối", type: "EXPORT", qty: 6, note: "Bán hàng POS: Anh Tuấn (Sân 5A)" }
        ],

        tournaments: {
            name: "Giải Bóng Đá Phong Trào Tứ Hùng Mở Rộng - 2026",
            prize: "5.000.000đ + Cúp Vô Địch",
            location: "Cụm sân bóng openPitch (Sân 7A)",
            status: "Đang diễn ra",
            teams: [
                { id: "T01", name: "FC IT Đà Nẵng", captain: "Anh Tuấn", phone: "0905123456", group: "A" },
                { id: "T02", name: "FC Bình Minh", captain: "Anh Hải", phone: "0987654321", group: "A" },
                { id: "T03", name: "FC Ngân Hàng", captain: "Anh Nam", phone: "0912333444", group: "A" },
                { id: "T04", name: "FC Xây Dựng Trẻ", captain: "Anh Long", phone: "0935666777", group: "A" }
            ],
            matches: []
        }
    };
}

// Khởi tạo dữ liệu TRỐNG HOÀN TOÀN cho mỗi cửa hàng / cụm sân Admin mới tạo
function buildEmptyTenantData(storeName = "Cửa hàng mới") {
    const template = buildDefaultData();
    return {
        openingCashFund: 0,
        categories: ["Nước uống", "Đồ ăn", "Phụ kiện"],
        suppliers: [],
        promotions: [],
        pitches: [],
        timeSlots: template.timeSlots,
        bookings: [],
        products: [],
        posOrders: [],
        inventoryLogs: [],
        tournaments: {
            name: `Giải Bóng Đá ${storeName}`,
            prize: "Chưa cấu hình giải thưởng",
            location: storeName,
            status: "Đang đăng ký",
            format: "round_robin",
            groupCount: 2,
            teams: [],
            groupMatches: [],
            bracket: { rounds: [], championId: null },
            awards: { scorers: [], assists: [], goalkeepers: [] }
        }
    };
}

// Xác định mã cửa hàng (tenantId) đang hoạt động
function resolveActiveTenantId() {
    if (typeof getActiveTenantId === "function") {
        return getActiveTenantId();
    }
    try {
        const sess = JSON.parse(opStore.getItem("OPENPITCH_SESSION") || "null");
        if (sess && sess.roleCode === "admin" && sess.tenantId) {
            return sess.tenantId;
        }
        return opStore.getItem("OPENPITCH_SELECTED_TENANT") || "main";
    } catch (e) {
        return "main";
    }
}

function getTenantStorageKey(tenantId) {
    return (!tenantId || tenantId === "main") ? "OPENPITCH_DB" : `OPENPITCH_DB_${tenantId}`;
}

function getActiveStoreNameSafe(tenantId) {
    if (typeof getActiveStoreInfo === "function") {
        const info = getActiveStoreInfo(tenantId);
        if (info && info.name) return info.name;
    }
    return tenantId === "main" ? "openPitch (Hệ thống chính)" : "Cửa hàng mới";
}

// ==================== TIỆN ÍCH NÉN ẢNH & BẢO VỆ LOCALSTORAGE ====================
function getLocalStorageUsageKB() {
    try {
        let totalBytes = 0;
        for (let i = 0; i < opStore.length; i++) {
            const k = opStore.key(i) || "";
            const v = opStore.getItem(k) || "";
            totalBytes += (k.length + v.length) * 2;
        }
        return Math.round(totalBytes / 1024);
    } catch (e) {
        return 0;
    }
}

/**
 * Lưu dữ liệu an toàn vào localStorage, cảnh báo sớm khi gần đầy và bắt QuotaExceededError
 */
function safeSetLocalStorage(key, value, options = {}) {
    const warnThresholdKB = options.warnThresholdKB || 4096;
    const silent = Boolean(options.silent);

    try {
        const serialized = typeof value === "string" ? value : JSON.stringify(value);
        const itemSizeKB = Math.round(new Blob([serialized]).size / 1024);

        opStore.setItem(key, serialized);

        const totalUsageKB = getLocalStorageUsageKB();
        if (!silent && (itemSizeKB > warnThresholdKB || totalUsageKB > warnThresholdKB)) {
            console.warn(`[openPitch] Dung lượng localStorage đang cao (~${totalUsageKB} KB / ~5120 KB).`);
            if (!window.__OPENPITCH_QUOTA_WARNED && typeof showToast === "function") {
                window.__OPENPITCH_QUOTA_WARNED = true;
                showToast(
                    `Bộ nhớ trình duyệt đang cao (~${totalUsageKB} KB / 5MB). Nên dùng ảnh tĩnh (assets/img/...) để tránh đầy bộ nhớ.`,
                    "warning"
                );
            }
        }
        return true;
    } catch (err) {
        const isQuotaError = Boolean(
            err &&
            (err.name === "QuotaExceededError" ||
                err.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
                err.code === 22 ||
                err.code === 1014)
        );

        if (!silent) {
            if (isQuotaError) {
                const msg = options.quotaMessage ||
                    "Bộ nhớ trình duyệt (localStorage ~5MB) đã đầy nên không thể lưu thêm dữ liệu/ảnh.\n" +
                    "Hãy dùng ảnh đường dẫn tĩnh (assets/img/...) hoặc xóa bớt ảnh nặng rồi thử lại.";
                if (typeof showToast === "function") {
                    showToast("Bộ nhớ trình duyệt (~5MB) đã đầy! Hãy dùng ảnh trong assets/img/ hoặc xóa bớt ảnh nặng.", "danger");
                }
                alert(msg);
            } else {
                console.error("[openPitch] Lỗi lưu dữ liệu:", err);
            }
        }
        return false;
    }
}

/**
 * Nén và thu gọn ảnh bằng <canvas> trước khi lưu localStorage
 * Ưu tiên WebP, tự động fallback về JPEG nền trắng nếu trình duyệt không hỗ trợ xuất WebP
 */
function compressImageForStorage(file, maxWidth = 800, quality = 0.75) {
    return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();

        img.onload = () => {
            URL.revokeObjectURL(objectUrl);

            let width = img.width;
            let height = img.height;
            if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
            }

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, width, height);

            // Ưu tiên WebP để dung lượng nhẹ nhất
            let dataUrl = canvas.toDataURL("image/webp", quality);

            // Fallback về JPEG nếu trình duyệt không hỗ trợ xuất WebP từ canvas
            if (!dataUrl || !dataUrl.startsWith("data:image/webp")) {
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);
                dataUrl = canvas.toDataURL("image/jpeg", quality);
            }

            resolve(dataUrl);
        };

        img.onerror = (err) => {
            URL.revokeObjectURL(objectUrl);
            reject(err);
        };

        img.src = objectUrl;
    });
}

function getPitchData(forceTenantId = null) {
    const tenantId = forceTenantId || resolveActiveTenantId();
    const isMain = tenantId === "main";
    const storageKey = getTenantStorageKey(tenantId);

    if (!window.__OPENPITCH_MEM_DBS) window.__OPENPITCH_MEM_DBS = {};
    if (window.__OPENPITCH_MEM_DBS[tenantId]) {
        return window.__OPENPITCH_MEM_DBS[tenantId];
    }

    // Lấy bản snapshot từ saved-data.js cho đúng cửa hàng (Web chính hoặc cửa hàng Admin)
    const savedSnapshot = isMain
        ? (window.OPENPITCH_SAVED_DB || null)
        : ((window.OPENPITCH_SAVED_TENANT_DBS && window.OPENPITCH_SAVED_TENANT_DBS[tenantId]) || null);

    if (savedSnapshot && window.OPENPITCH_SAVED_VERSION) {
        let needSync = true;
        const verKey = isMain ? "OPENPITCH_DB_VERSION" : `OPENPITCH_DB_VERSION_${tenantId}`;
        try {
            const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
            const hasLocalDb = Boolean(opStore.getItem(storageKey));
            const savedVer = opStore.getItem(verKey);
            if (isLocal && hasLocalDb) {
                // Trên VS Code Live Server: luôn ưu tiên dữ liệu bạn đang làm trong localStorage
                needSync = false;
            } else {
                needSync = savedVer !== window.OPENPITCH_SAVED_VERSION;
            }
        } catch (e) {}

        if (needSync) {
            const cloned = JSON.parse(JSON.stringify(savedSnapshot));
            migrateDbLots(cloned);
            if(isMain && !opStore.getItem(storageKey)) seedSizeExamples(cloned);
            window.__OPENPITCH_MEM_DBS[tenantId] = cloned;
            try {
                opStore.setItem(storageKey, JSON.stringify(cloned));
                opStore.setItem(verKey, window.OPENPITCH_SAVED_VERSION);
            } catch (err) {
                // Safari điện thoại đầy 5MB -> vẫn chạy mượt từ RAM
            }
            return cloned;
        }
    }

    let raw = null;
    try { raw = opStore.getItem(storageKey); } catch (e) {}

    if (!raw) {
        let fresh;
        if (savedSnapshot) {
            fresh = JSON.parse(JSON.stringify(savedSnapshot));
        } else if (isMain) {
            fresh = buildDefaultData();
        } else {
            fresh = buildEmptyTenantData(getActiveStoreNameSafe(tenantId));
        }
        migrateDbLots(fresh);
        if(isMain && savedSnapshot)seedSizeExamples(fresh);
        window.__OPENPITCH_MEM_DBS[tenantId] = fresh;
        safeSetLocalStorage(storageKey, fresh, { silent: true });
        return fresh;
    }

    const parsed = JSON.parse(raw);
    const defaultRef = buildDefaultData();
    let migrated = false;

    if (parsed.openingCashFund === undefined) { parsed.openingCashFund = 0; migrated = true; }
    if (!Array.isArray(parsed.categories) || parsed.categories.length === 0) {
        parsed.categories = ["Nước uống", "Đồ ăn", "Phụ kiện"];
        migrated = true;
    }
    if (!Array.isArray(parsed.pitches)) {
        parsed.pitches = isMain ? defaultRef.pitches : [];
        migrated = true;
    } else if (isMain && parsed.pitches.length === 0) {
        parsed.pitches = defaultRef.pitches;
        migrated = true;
    }
    if (!Array.isArray(parsed.suppliers)) {
        parsed.suppliers = isMain ? defaultRef.suppliers : [];
        migrated = true;
    } else if (isMain && parsed.suppliers.length === 0) {
        parsed.suppliers = defaultRef.suppliers;
        migrated = true;
    }
    if (!Array.isArray(parsed.promotions)) {
        parsed.promotions = isMain ? defaultRef.promotions : [];
        migrated = true;
    }
    if (!Array.isArray(parsed.products)) {
        parsed.products = isMain ? defaultRef.products : [];
        migrated = true;
    }
    if (!Array.isArray(parsed.bookings)) {
        parsed.bookings = isMain ? defaultRef.bookings : [];
        migrated = true;
    }
    if (!Array.isArray(parsed.posOrders)) {
        parsed.posOrders = isMain ? defaultRef.posOrders : [];
        migrated = true;
    }
    if (!Array.isArray(parsed.inventoryLogs)) {
        parsed.inventoryLogs = isMain ? defaultRef.inventoryLogs : [];
        migrated = true;
    }
    if (!parsed.timeSlots || !parsed.timeSlots[0] || !parsed.timeSlots[0].start) {
        parsed.timeSlots = defaultRef.timeSlots;
        migrated = true;
    }

    (parsed.products || []).forEach(p => {
        const ref = isMain ? defaultRef.products.find(x => x.id === p.id) : null;
        if (p.supplierId === undefined) { p.supplierId = ref ? ref.supplierId : ""; migrated = true; }
        if (p.expiryDate === undefined) { p.expiryDate = ref ? ref.expiryDate : ""; migrated = true; }
        if (p.lastSoldDate === undefined) { p.lastSoldDate = ref ? ref.lastSoldDate : getTodayISO(); migrated = true; }
        if (p.discountPercent === undefined) { p.discountPercent = ref ? ref.discountPercent : 0; migrated = true; }
        if (p.promoLabel === undefined) { p.promoLabel = ref ? ref.promoLabel : ""; migrated = true; }
        if (!p.image) { p.image = ref ? ref.image : ""; migrated = true; }
        if (!Array.isArray(p.images)) {
            p.images = p.image ? [p.image] : [];
            migrated = true;
        } else if (p.image && !p.images.includes(p.image)) {
            p.images.unshift(p.image);
            migrated = true;
        }
        if (!p.image && p.images.length > 0) { p.image = p.images[0]; migrated = true; }
        if (!Array.isArray(p.sizes)) { p.sizes = []; migrated = true; }
        if (!Array.isArray(p.reviews)) { p.reviews = []; migrated = true; }
        if (!p.sizeType) { p.sizeType = p.sizes.length > 0 ? "custom" : "none"; migrated = true; }
        if (!Array.isArray(p.categories) || p.categories.length === 0) {
            p.categories = p.category ? [String(p.category).trim()] : ["Phụ kiện"];
            migrated = true;
        } else {
            const cleanedCats = [];
            p.categories.forEach(c => {
                const s = String(c || "").trim();
                if (s && !cleanedCats.some(x => x.toLowerCase() === s.toLowerCase())) cleanedCats.push(s);
            });
            if (cleanedCats.length === 0) cleanedCats.push(p.category || "Phụ kiện");
            if (cleanedCats.length !== p.categories.length) { p.categories = cleanedCats; migrated = true; }
        }
        if (p.category !== p.categories[0]) {
            p.category = p.categories[0];
            migrated = true;
        }
        p.categories.forEach(c => {
            if (c && !parsed.categories.includes(c)) {
                parsed.categories.push(c);
                migrated = true;
            }
        });
    });

    if (migrateDbLots(parsed)) migrated = true;
    window.__OPENPITCH_MEM_DBS[tenantId] = parsed;
    if (migrated) {
        safeSetLocalStorage(storageKey, parsed, { silent: true });
    }
    return parsed;
}

function savePitchData(data, forceTenantId = null) {
    const tenantId = forceTenantId || resolveActiveTenantId();
    const storageKey = getTenantStorageKey(tenantId);
    if (!window.__OPENPITCH_MEM_DBS) window.__OPENPITCH_MEM_DBS = {};
    window.__OPENPITCH_MEM_DBS[tenantId] = data;

    const saved = safeSetLocalStorage(storageKey, data, {
        warnThresholdKB: 4096,
        quotaMessage:
            "Bộ nhớ trình duyệt (localStorage ~5MB) đã đầy nên không thể lưu thêm dữ liệu/ảnh.\n" +
            "Hãy chuyển ảnh sang thư mục assets/img/... hoặc xóa bớt ảnh nặng rồi thử lại."
    });
    if (!saved) delete window.__OPENPITCH_MEM_DBS[tenantId];
    else window.dispatchEvent(new CustomEvent('openpitch:saved', {detail:tenantId}));
    return saved;
}

// Đọc nhanh thống kê quy mô của 1 cửa hàng bất kỳ (hiển thị trong bảng quản lý của Chủ web)
function getTenantQuickStats(tenantId) {
    const storageKey = getTenantStorageKey(tenantId);
    let raw = null;
    try { raw = opStore.getItem(storageKey); } catch (e) {}
    if (!raw) {
        const snap = tenantId === "main"
            ? getPitchData("main")
            : ((window.OPENPITCH_SAVED_TENANT_DBS && window.OPENPITCH_SAVED_TENANT_DBS[tenantId]) || null);
        if (snap) {
            return {
                pitches: (snap.pitches || []).length,
                products: (snap.products || []).length,
                bookings: (snap.bookings || []).length,
                orders: (snap.posOrders || []).length
            };
        }
        return { pitches: 0, products: 0, bookings: 0, orders: 0 };
    }
    try {
        const d = JSON.parse(raw);
        return {
            pitches: (d.pitches || []).length,
            products: (d.products || []).length,
            bookings: (d.bookings || []).length,
            orders: (d.posOrders || []).length
        };
    } catch (e) {
        return { pitches: 0, products: 0, bookings: 0, orders: 0 };
    }
}

// Bảng giá mới chỉ áp dụng khi đặt mới hoặc đổi sân/ngày/giờ.
function quotePitch(db, pitchId, startTime, endTime) {
    const p = db.pitches.find(p => p.id === pitchId);
    if (!p) return 0;
    const start = timeToMinutes(startTime), end = timeToMinutes(endTime);
    if (!(end > start)) return 0;
    const peak = Math.max(0, Math.min(end, 21 * 60) - Math.max(start, 17 * 60));
    return Math.round((peak * p.peakPrice + (end - start - peak) * p.normalPrice) / 60);
}

function getBookingPrice(db, booking) {
    if (Number.isFinite(booking.pitchPrice)) return booking.pitchPrice;
    // Lịch cũ đã chốt theo giá giờ bắt đầu. Giữ nguyên số tiền từng ghi nhận.
    const pitch = db.pitches.find(p => p.id === booking.pitchId);
    if (!pitch) return 0;

    if (booking.startTime && booking.endTime) {
        const startMin = timeToMinutes(booking.startTime);
        const endMin = timeToMinutes(booking.endTime);
        const durationHours = Math.max(0.5, (endMin - startMin) / 60);
        const isPeak = startMin >= 17 * 60 && startMin < 21 * 60;
        const hourlyRate = isPeak ? Number(pitch.peakPrice) : Number(pitch.normalPrice);
        return Math.round(hourlyRate * durationHours);
    }

    const slot = db.timeSlots.find(s => s.id === booking.slotId);
    return (slot && slot.isPeak) ? Number(pitch.peakPrice) : Number(pitch.normalPrice);
}

// Tiền thực thu của 1 lịch sân: đã thanh toán = toàn bộ; chưa thanh toán = tiền đặt cọc (tối đa bằng giá ca)
function getBookingCollected(db, booking) {
    const price = getBookingPrice(db, booking);
    if (booking.paid) return price;
    return Math.min(price, Math.max(0, Number(booking.deposit) || 0));
}

function getBookingTimeLabel(db, booking) {
    if (booking.startTime && booking.endTime) {
        return `${booking.startTime} - ${booking.endTime}`;
    }
    const slot = db.timeSlots.find(s => s.id === booking.slotId);
    return slot ? slot.label : "";
}

// Tính doanh thu thực thu, giá vốn (COGS), khuyến mãi và phân bổ Voucher chuẩn 100% cho biểu đồ
function getPosOrderTotal(db, order) {
    let grossTotal = 0;
    let netItemsTotal = 0;
    let cost = 0;
    let rawFoodDrink = 0;
    let rawAccessory = 0;

    (order.items || []).forEach(it => {
        const prod = db.products.find(p => p.id === it.productId);
        const origPrice = it.originalPrice !== undefined
            ? Number(it.originalPrice)
            : (prod ? Number(prod.sellPrice) : Number(it.unitPrice || 0));
        const finalPrice = it.unitPrice !== undefined
            ? Number(it.unitPrice)
            : (prod ? getEffectiveSellPrice(prod,it.size) : origPrice);
        const costPrice = it.costPrice !== undefined
            ? Number(it.costPrice)
            : (prod ? Number(prod.costPrice) : 0);
        const qty = Number(it.qty || 0);

        grossTotal += origPrice * qty;
        const subNet = finalPrice * qty;
        netItemsTotal += subNet;
        cost += it.lineCost ?? (costPrice * qty);

        if (prod && (productHasCategory(prod, "Nước uống") || productHasCategory(prod, "Đồ ăn"))) rawFoodDrink += subNet;
        else rawAccessory += subNet;
    });

    const productDiscount = Math.max(0, grossTotal - netItemsTotal);
    const voucherDiscount = Math.min(netItemsTotal, Number(order.voucherDiscount || 0));
    const total = Math.max(0, netItemsTotal - voucherDiscount);
    const totalDiscount = productDiscount + voucherDiscount;

    // Phân bổ voucherDiscount theo đúng tỷ lệ vào foodDrink và accessory để tổng luôn khớp 100%
    let foodDrink = rawFoodDrink;
    let accessory = rawAccessory;
    if (voucherDiscount > 0 && netItemsTotal > 0) {
        const fdVoucher = Math.round(voucherDiscount * (rawFoodDrink / netItemsTotal));
        const accVoucher = voucherDiscount - fdVoucher;
        foodDrink = Math.max(0, rawFoodDrink - fdVoucher);
        accessory = Math.max(0, rawAccessory - accVoucher);
    }

    // Báo cáo mô phỏng điều chỉnh trên kỳ của đơn gốc, chỉ sau bước xác nhận hoàn tiền.
    const settled=(order.returns||[]).filter(r=>r.status==='refunded');
    const refund=settled.reduce((sum,r)=>sum+r.amount,0);
    const returnedCost=settled.flatMap(r=>r.lines).reduce((sum,line)=>sum+(line.restock?line.cost:0),0);
    const drinkRefund=settled.flatMap(r=>r.lines).reduce((sum,line)=>{
        const p=db.products.find(x=>x.id===order.items[line.index].productId);
        return sum+(p&&(productHasCategory(p,"Nước uống")||productHasCategory(p,"Đồ ăn"))?line.amount:0);
    },0);
    const net=Math.max(0,total-refund);
    foodDrink=Math.min(net,Math.max(0,foodDrink-drinkRefund));
    accessory=net-foodDrink;
    return {grossTotal,productDiscount,voucherDiscount,totalDiscount,saleTotal:total,refund,returnedCost,
        total:net,cost:Math.max(0,cost-returnedCost),foodDrink,accessory};
}

function getImportLogCost(db, log) {
    if (log.type !== "IMPORT") return 0;
    const prod = db.products.find(p => (log.productId && p.id === log.productId) || p.name === log.productName);
    const unitCost = log.costPrice !== undefined
        ? Number(log.costPrice)
        : (prod ? Number(prod.costPrice) : 0);
    return unitCost * Number(log.qty || 0);
}

function formatVND(amount) {
    return Number(amount || 0).toLocaleString("vi-VN") + "đ";
}

// ==================== HELPER ĐƯỜNG DẪN SẢN PHẨM & GIỎ HÀNG ĐỒNG BỘ ====================
function getProductDetailUrl(productId) {
    return `product.html?id=${encodeURIComponent(productId)}`;
}

function getCollectionUrl(cat, title = "", view = "") {
    const params = new URLSearchParams();
    if (cat) params.set("cat", cat);
    if (title) params.set("title", title);
    if (view) params.set("view", view);
    return `collection.html?${params.toString()}`;
}

function getRelatedProducts(db, product, limit = 4) {
    if (!db || !product) return [];
    const all = (db.products || []).filter(p => p.id !== product.id);
    const targetCats = getProductCategories(product).map(c => c.toLowerCase());
    const sharesCat = (p) => getProductCategories(p).some(c => targetCats.includes(c.toLowerCase()));
    const sameCat = all.filter(sharesCat);
    const others = all.filter(p => !sharesCat(p));
    return [...sameCat, ...others].slice(0, limit);
}

// Giỏ hàng dùng chung toàn hệ thống (lưu bền theo từng cửa hàng tenantId)
function getCartStorageKey(forceTenantId = null) {
    const tid = forceTenantId || resolveActiveTenantId();
    return (!tid || tid === "main") ? "OPENPITCH_CART_main" : `OPENPITCH_CART_${tid}`;
}

function loadSharedCart(forceTenantId = null) {
    try {
        const raw = opStore.getItem(getCartStorageKey(forceTenantId));
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function saveSharedCart(cartList, forceTenantId = null) {
    safeSetLocalStorage(getCartStorageKey(forceTenantId), cartList || [], { silent: true });
    window.dispatchEvent(new CustomEvent("openpitch:cart-updated", { detail: { cart: cartList || [] } }));
}

function getSharedCartCount(forceTenantId = null) {
    return loadSharedCart(forceTenantId).reduce((sum, it) => sum + Number(it.qty || 0), 0);
}
// Cơ cấu cỡ minh họa cho dữ liệu khởi tạo. Không áp lên kho đã lưu.
function seedSizeExamples(db) {
    const examples={
        SP707:{38:1,39:2,40:20,41:4,42:3,43:2,44:1,45:1},
        SP161:{40:1,41:2}, SP950:{40:2,42:1},
        SP485:{S:2,M:5,L:4,XL:2,XXL:1}, SP581:{S:3,M:6,L:4,XL:3,XXL:1,XXXL:1},
        SP547:{S:4,M:8,L:6,XL:4,XXL:2,XXXL:1}, SP765:{S:2,M:5,L:4,XL:3,XXL:1,XXXL:1}
    };
    for (const p of db.products||[]) {
        const plan=examples[p.id], lot=p.lots?.[0];
        if(!plan || p.lots?.length!==1 || lot.size || lot.lotId!=='LOT-OPEN-'+p.id ||
           Object.keys(plan).some(size=>!p.sizes?.includes(size)) ||
           Object.values(plan).reduce((a,b)=>a+b,0)!==Number(lot.qty)) continue;
        p.lots=Object.entries(plan).map(([size,qty])=>({...lot,lotId:lot.lotId+'-'+size,size,qty}));
        syncProductFromLots(p);
    }
}

