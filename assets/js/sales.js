// Chỉ ghi bản sao sau khi tất cả các dòng đều hợp lệ.
const orderLabels = { pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', shipping: 'Đang giao', done: 'Hoàn thành', cancelled: 'Đã hủy' };
const orderNext = { pending: 'confirmed', confirmed: 'shipping', shipping: 'done' };

function salesCopy() {
    return JSON.parse(JSON.stringify(getPitchData()));
}
function salesAssert(valid, reason) {
    if (!valid) throw new Error(reason);
}
function commitSales(db) {
    salesAssert(savePitchData(db), 'Không lưu được thay đổi. Hãy kiểm tra dung lượng trình duyệt.');
}
function stockFor(p, size) {
    return getProductLotsView(p).reduce((n,l) =>
        n + (!isLotExpired(l) && (!l.size || l.size === size) ? Number(l.qty) : 0), 0);
}
// Lô cũ chưa chia cỡ là quỹ chung. Tính phần đã dùng của quỹ trước khi thêm.
function cartRoom(p, size, basket) {
    const exact = new Map();
    let common = 0;
    for (const lot of getProductLotsView(p)) {
        if (isLotExpired(lot)) continue;
        if (lot.size) exact.set(lot.size, (exact.get(lot.size) || 0) + Number(lot.qty));
        else common += Number(lot.qty);
    }
    for (const line of basket.filter(i => i.id === p.id)) {
        const own = exact.get(line.size) || 0;
        common -= Math.max(0, line.qty - own);
        exact.set(line.size, Math.max(0, own - line.qty));
    }
    return Math.max(0, common + (exact.get(size) || 0));
}
function heldQty(db,id) {
    return (db.webOrders || []).filter(o => o.status !== 'cancelled')
        .reduce((n,o) => n + o.items.reduce((k,i) => k + (i.productId === id ? i.qty : 0),0),0);
}
function lineLog(o,i,type,reason) {
    return {
        id: genId(type === 'EXPORT' ? 'XK' : 'GH'), orderId:o.id, date:getTodayISO(),
        time:formatDateTimeVN(), productId:i.productId, productName:i.name, type, qty:i.qty,
        costPrice:i.costPrice, lineCost:i.lineCost, lots:i.lots,
        note:`${reason} #${o.id}${i.size ? ' · Cỡ '+i.size : ''}`
    };
}
function placeSale(basket, calc, contact, label, bookingId, channel) {
    const db = salesCopy(), online = channel === 'online', user = getCurrentUser();
    salesAssert(user && basket.length, 'Giỏ hàng trống hoặc phiên đã hết hạn.');
    salesAssert(online || canManage('pos'), 'Chỉ quản lý mới có thể thu tiền tại quầy.');
    const o = {
        id:genId(online ? 'DH' : 'POS'), date:getTodayISO(), time:formatDateTimeVN(),
        dayIndex:getTodayDayIndex(), customer:label, contact,
        buyerId:canManage('pos') ? '' : user.id, bookingId, channel, paid:!online,
        status:online ? 'pending' : 'done', voucherCode:calc.voucherCode,
        voucherDiscount:calc.voucherDiscount, items:[], history:[]
    };
    if (!online) o.collectedBy=user.fullName;
    o.history.push({ state:o.status, at:o.time });
    for (const line of basket) {
        const p = db.products.find(x => x.id === line.id);
        salesAssert(isShopProduct(p) && Number.isSafeInteger(line.qty) && line.qty > 0, 'Mặt hàng không hợp lệ.');
        salesAssert(p.sizes?.length ? p.sizes.includes(line.size) : !line.size, 'Cỡ đã thay đổi. Vui lòng chọn lại sản phẩm.');
        salesAssert(line.price === getEffectiveSellPrice(p,line.size), 'Giá đã thay đổi. Hãy kiểm tra giỏ hàng.');
        const res = consumeStockFEFO(p,line.qty,{size:line.size || ''});
        salesAssert(res.ok, `${p.name} ${line.size} chỉ còn ${res.available}. Chưa ghi đơn.`);
        const item = {
            productId:p.id, name:p.name, size:line.size, qty:line.qty, unitPrice:line.price,
            originalPrice:line.originalPrice, lineCost:res.cost, costPrice:res.avgCost, lots:res.consumed
        };
        o.items.push(item);
        if (!online) p.lastSoldDate = o.date;
        db.inventoryLogs.unshift(lineLog(o,item,online ? 'HOLD' : 'EXPORT',online ? 'Giữ cho đơn' : 'Bán tại quầy'));
    }
    if (online) (db.webOrders = db.webOrders || []).unshift(o);
    else db.posOrders.unshift(o);
    commitSales(db);
    return o;
}
function advanceSale(id, next, reason = '') {
    const db = salesCopy(), active = db.webOrders || [];
    const o = active.find(x => x.id === id);
    salesAssert(o && orderNext[o.status], 'Đơn đã xử lý hoặc không tồn tại.');
    const staff = canManage('pos'), cancel = next === 'cancelled';
    if (cancel) {
        salesAssert((staff && o.status !== 'shipping') ||
            (o.status === 'pending' && o.buyerId && o.buyerId === getCurrentUser()?.id), 'Đơn này không thể hủy.');
        salesAssert(reason.trim(), 'Cần ghi lý do hủy.');
    } else salesAssert(staff && orderNext[o.status] === next, 'Thao tác không phù hợp với trạng thái hiện tại.');
    if(next==='done')salesAssert(o.receipt?.status!=='missing','Khách báo chưa nhận hàng. Hãy trao đổi và chờ khách xác nhận đã nhận.');
    for (const item of o.items) {
        const p = db.products.find(x => x.id === item.productId);
        salesAssert(p, 'Không tìm thấy sản phẩm trong kho.');
        if (cancel) {
            for (const lot of item.lots) {
                const back = p.lots.find(l => l.lotId === lot.lotId);
                if (back) back.qty = Number(back.qty) + lot.qty;
                else p.lots.push({...lot});
            }
            syncProductFromLots(p);
            db.inventoryLogs.unshift(lineLog(o,item,'RELEASE','Trả hàng đã giữ'));
        } else if (next === 'done') {
            p.lastSoldDate = getTodayISO();
            db.inventoryLogs.unshift(lineLog(o,item,'EXPORT','Giao từ hàng đã giữ'));
        } else {
            salesAssert(!item.lots.some(isLotExpired), 'Lô giữ đã hết hạn. Hủy đơn để trả hàng về kho và xuất hủy.');
        }
    }
    o.status = next;
    o.history.push({state:next, at:formatDateTimeVN(), reason:reason.trim()});
    if (next === 'done') {
        o.placedDate = o.date;
        o.date = getTodayISO();
        o.dayIndex = getTodayDayIndex();
        o.time = formatDateTimeVN();
        o.paid = true;
        o.collectedBy=getCurrentUser()?.fullName;
        db.webOrders = active.filter(x => x.id !== id);
        db.posOrders.unshift(o);
    }
    commitSales(db);
    return o;
}
// Báo cáo và tệp bảng tính dùng chung một phép tính.
function exportTable(name, rows) {
    const csv = rows.map(row => row.map(cell => {
        let s = String(cell ?? '');
        if (typeof cell === 'string' && /^\s*[=+@-]/.test(s)) s = "'" + s;
        return '"' + s.split('"').join('""') + '"';
    }).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
    a.download = name + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),2000);
}
