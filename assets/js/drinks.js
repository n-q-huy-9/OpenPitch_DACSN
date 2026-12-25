// =========================================================
// NƯỚC UỐNG ĐẶT KÈM SÂN
// Cửa hàng chỉ còn bán đồ thể thao; nước uống được chọn ngay trong form đặt sân.
// Lịch lưu nước ở booking.drinks và giữ hàng trong kho từ lúc đặt;
// tiền nước vào doanh thu khi lịch được đánh dấu đã thu.
// =========================================================
const DRINK_CATEGORY = "Nước uống";
const FOOD_CATEGORY = "Đồ ăn";

function isDrinkProduct(p) { return Boolean(p) && productHasCategory(p, DRINK_CATEGORY); }
function isShopCategory(cat) {
    return ![DRINK_CATEGORY, FOOD_CATEGORY].some(c => c.toLowerCase() === String(cat || "").trim().toLowerCase());
}
// Hàng được bày bán trong Cửa hàng: có ít nhất một danh mục ngoài đồ ăn, nước uống
function isShopProduct(p) { return Boolean(p) && getProductCategories(p).some(isShopCategory); }

// Giỏ hàng cũ có thể còn đồ ăn, nước uống từ trước: bỏ ra
(function dropCanteenFromCart() {
    const cart = loadSharedCart();
    if (cart.length === 0) return;
    const products = getPitchData().products || [];
    const kept = cart.filter(it => {
        const p = products.find(x => x.id === it.id);
        return !p || isShopProduct(p);
    });
    if (kept.length !== cart.length) saveSharedCart(kept);
})();

// ---------- Kho: chỉ lấy lô còn hạn tới ngày đá ----------
function isLotGoodOn(lot, dateISO) {
    const day = dateISO && dateISO > getTodayISO() ? dateISO : getTodayISO();
    return Number(lot.qty) > 0 && (!lot.expiryDate || lot.expiryDate >= day);
}
function getDrinkStockOn(p, dateISO) {
    return getProductLotsView(p).filter(l => isLotGoodOn(l, dateISO)).reduce((sum, l) => sum + Number(l.qty), 0);
}

// Trả lại kho toàn bộ nước mà một lịch đang giữ
function releaseBookingDrinks(db, booking, editing = false) {
    (booking && booking.drinks || []).forEach(d => {
        const p = db.products.find(x => x.id === d.productId);
        if (!p) return;
        ensureProductLots(p);
        (d.lots || []).forEach(l => {
            const lot = p.lots.find(x => x.lotId === l.lotId);
            if (lot) lot.qty = Number(lot.qty) + Number(l.qty);
            else p.lots.push({ lotId: l.lotId, qty: Number(l.qty), expiryDate: l.expiryDate || "", costPrice: Number(l.costPrice) || 0, importDate: l.importDate || "", supplierId: l.supplierId || "" });
        });
        syncProductFromLots(p);
    });
    if (booking) {
        booking.drinks = [];
        db.inventoryLogs = (db.inventoryLogs || []).filter(l => l.drinkBookingId !== booking.id);
        if (!editing) db.posOrders = (db.posOrders || []).filter(o => o.drinkBookingId !== booking.id);
    }
}

// Kiểm tra đủ hàng trước khi ghi; nước mà chính lịch này đang giữ được tính là còn
function findDrinkShortage(db, picks, dateISO, oldBooking) {
    for (const [productId, qty] of Object.entries(picks)) {
        const p = db.products.find(x => x.id === productId);
        if (!p) return { name: "Món này", unit: "", left: 0 };
        const held = getHeldDrinkQty(oldBooking, productId, dateISO);
        const left = getDrinkStockOn(p, dateISO) + held;
        if (qty > left) return { name: p.name, unit: p.unit, left };
    }
    return null;
}
function getHeldDrinkQty(booking, productId, dateISO) {
    const line = (booking && booking.drinks || []).find(d => d.productId === productId);
    return line ? (line.lots || []).filter(l => isLotGoodOn(l, dateISO)).reduce((sum, l) => sum + Number(l.qty), 0) : 0;
}

// Giữ nước cho lịch. Giá đã chốt lúc đặt trước đó được giữ nguyên khi sửa lịch.
function reserveBookingDrinks(db, booking, picks, oldLines = []) {
    booking.drinks = Object.entries(picks).filter(([, qty]) => qty > 0).map(([productId, qty]) => {
        const p = db.products.find(x => x.id === productId);
        ensureProductLots(p);
        const old = oldLines.find(d => d.productId === productId);
        let need = qty, cost = 0;
        const lots = [];
        sortLotsFEFO(p.lots).filter(l => isLotGoodOn(l, booking.date)).forEach(l => {
            const take = Math.min(need, Number(l.qty));
            if (take <= 0) return;
            l.qty = Number(l.qty) - take;
            need -= take;
            cost += take * (Number(l.costPrice) || 0);
            lots.push({ lotId: l.lotId, qty: take, expiryDate: l.expiryDate || "", costPrice: Number(l.costPrice) || 0, importDate: l.importDate || "", supplierId: l.supplierId || "" });
        });
        syncProductFromLots(p);
        p.lastSoldDate = getTodayISO();
        const line = {
            productId, name: p.name, unit: p.unit, qty, lots,
            lineCost: cost, costPrice: Math.round(cost / qty),
            originalPrice: old ? old.originalPrice : Number(p.sellPrice),
            unitPrice: old ? old.unitPrice : getEffectiveSellPrice(p)
        };
        db.inventoryLogs.unshift({
            id: genId("XK"), drinkBookingId: booking.id, date: getTodayISO(), time: formatDateTimeVN(new Date()),
            productId, productName: p.name, type: "EXPORT", qty, costPrice: line.costPrice,
            lots: lots.map(l => ({ lotId: l.lotId, qty: l.qty })),
            note: `Nước đặt kèm sân: ${booking.customer}, ngày ${formatDateVN(booking.date)}`
        });
        return line;
    });
}

function getBookingDrinksTotal(booking) {
    return (booking && booking.drinks || []).reduce((sum, d) => sum + Number(d.unitPrice) * Number(d.qty), 0);
}
function getBookingDrinksText(booking) {
    return (booking && booking.drinks || []).map(d => `${d.qty} ${d.name}`).join(", ");
}

// Lịch đã thu tiền thì tiền nước thành một đơn bán hàng gắn với lịch; bỏ dấu đã thu thì rút đơn lại
function syncBookingDrinkOrder(db, booking) {
    const previous = (db.posOrders || []).find(o => o.drinkBookingId === booking.id);
    db.posOrders = (db.posOrders || []).filter(o => o.drinkBookingId !== booking.id);
    if (!booking.paid || !(booking.drinks || []).length) return;
    db.posOrders.unshift({
        id: previous?.id || genId("NU"), drinkBookingId: booking.id, bookingId: booking.id,
        date: booking.date, dayIndex: getDayIndexFromISO(booking.date), time: previous?.time || formatDateTimeVN(new Date()),
        customer: booking.customer, channel: "booking", paid: true, voucherCode: "", voucherDiscount: 0,
        items: booking.drinks.map(d => ({ productId: d.productId, size: "", qty: d.qty, lineCost: d.lineCost, costPrice: d.costPrice, originalPrice: d.originalPrice, unitPrice: d.unitPrice }))
    });
}
