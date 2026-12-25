const orderUI = id => document.getElementById(id);
let selectedOrder = new URLSearchParams(location.search).get('id');
let orderFilter = '';
function showOrder(o,key,staff){
    if(key==='messages')return unreadCount(o,staff)>0;
    if(key==='returns')return !!o.returns?.length;
    if(key==='attention')return orderNeedsAttention(o,staff);
    return !key || o.status===key;
}
const orderClass = state => ({pending:'warn',confirmed:'info',shipping:'info',done:'ok',cancelled:'bad'})[state] || '';
function displayOrderState(o,staff){
    if(missingOrder(o))return '<span class="tag bad">Cần kiểm tra giao hàng</span>';
    if(receivedOrder(o)&&o.status==='shipping')return '<span class="tag info">'+(staff?'Chờ thu tiền':'Đã nhận hàng')+'</span>';
    return `<span class="tag ${orderClass(o.status)}">${orderLabels[o.status]}</span>`;
}
function orderPage() {
    const u = getCurrentUser(), db = getPitchData(), staff = canManage('pos');
    orderUI('pageTitle').textContent = staff ? 'Đơn hàng' : 'Đơn của tôi';
    orderUI('pageLead').textContent = staff ? 'Xác nhận, giao hàng, thu tiền và in phiếu theo từng đơn.' : 'Theo dõi đơn tại cửa hàng đang chọn và xem lại các sản phẩm đã mua.';
    orderUI('orderTools').hidden = orderUI('orderBrowse').hidden = !u;
    orderUI('invoice').parentElement.classList.toggle('d-block', !u);
    if (!u) {
        pitchPrint.select(null);
        orderUI('invoice').innerHTML = '<div class="empty"><i class="bi bi-box"></i><strong>Đăng nhập để xem đơn hàng của bạn</strong><button class="btn btn-pitch" onclick="openQuickLoginModal()">Đăng nhập</button></div>';
        return;
    }
    const orders = [...(db.webOrders || []),...db.posOrders].filter(o => orderVisible(o,u,staff))
        .map(o => ({...o,status:o.status || 'done'}));
    const q = opNormalize(orderUI('orderQuery').value);
    const matches = orders.filter(o => opNormalize([o.id,o.customer,o.contact?.phone,...o.items.map(i=>i.name || db.products.find(p=>p.id===i.productId)?.name)].join(' ')).includes(q));
    const rows = matches.filter(o=>showOrder(o,orderFilter,staff));
    const current = rows.find(o=>o.id===selectedOrder) || rows[0];
    selectedOrder = current?.id;
    pitchPrint.select(current);
    orderUI('orderChips').innerHTML = Object.entries({'':'Tất cả',attention:staff?'Cần xử lý':'Cần xem',messages:'Tin mới',returns:'Trả hàng',...orderLabels}).map(([key,label])=>`
        <button class="chip ${key===orderFilter?'active':''}" aria-pressed="${key===orderFilter}" data-filter="${key}">${label} (${matches.filter(o=>showOrder(o,key,staff)).length})</button>`).join('');
    orderUI('orderCount').textContent = rows.length + ' đơn';
    orderUI('orderRows').innerHTML = rows.map(o=>`<button type="button" class="sale-row" data-id="${escapeHtml(o.id)}" aria-pressed="${o===current}">
        <div class="row-x between wrap"><b>${escapeHtml(o.id)}</b>${displayOrderState(o,staff)}</div>
        <div class="truncate">${escapeHtml(o.customer)}</div>
        ${careBadges(o,staff)}
        <div class="row-x between wrap"><span class="small muted">${formatDateVN(o.date)}</span><b>${formatVND(getPosOrderTotal(db,o).total)}</b></div></button>`).join('') || '<div class="empty">Không có đơn phù hợp.</div>';
    orderUI('invoice').innerHTML = current ? invoiceHtml(db,current,staff) : '<div class="empty"><i class="bi bi-bag"></i><strong>Chưa có đơn để xem</strong><a class="btn btn-soft" href="collection.html">Xem sản phẩm</a></div>';
}
function invoiceHtml(db,o,staff) {
    const t = getPosOrderTotal(db,o);
    const next = orderNext[o.status], cancel = o.status==='pending' || (staff && o.status==='confirmed');
    const labels = {confirmed:'Xác nhận đơn', shipping:'Bắt đầu giao', done:'Đã giao và thu tiền'};
    const channel = o.channel === 'online' ? 'Đơn trực tuyến' : o.channel === 'booking' ? 'Nước kèm sân' : 'Tại quầy';
    return `<div class="row-x between wrap"><div><div class="small muted">openPitch · ${channel} · ${formatDateVN(o.date)}</div>
        <h2 class="mb-0 mt-1">#${escapeHtml(o.id)}</h2></div>
        ${displayOrderState(o,staff)}</div>
        <div><b>${escapeHtml(o.customer)}</b> ${o.contact ? ' · '+escapeHtml(o.contact.phone)+'<div>'+escapeHtml(o.contact.address)+'</div>' : ''}
        <div class="small muted">${o.paid ? 'Đã thu tiền' : o.status==='cancelled' ? 'Đã hoàn kho · Không thu tiền' : 'Thu khi giao hàng · Đã giữ hàng, chưa ghi doanh thu'}</div></div>
        ${carePanel(db,o,staff)}
        <div class="sale-lines">${o.items.map((i,index)=>{
            const p=db.products.find(x=>x.id===i.productId);
            const name=escapeHtml(i.name||p?.name||i.productId);
            const image=o.channel==='online'&&isShopProduct(p)&&(p.images?.[0]||p.image);
            const thumb=image?`<a class="order-thumb no-print" href="product.html?id=${encodeURIComponent(p.id)}" aria-label="Xem ${name}"><img loading="lazy" src="${escapeHtml(image)}" alt=""></a>`:'';
            return `<div class="bill-item${thumb?' with-thumb':''}">${thumb}<div><div class="row-x between wrap"><strong>${name} ${escapeHtml(i.size || '')}</strong>
                <b>${formatVND(i.unitPrice*i.qty)}</b></div>
                <div class="small muted">${i.qty} × ${formatVND(i.unitPrice)} ${i.originalPrice>i.unitPrice ? ' · Giá gốc '+formatVND(i.originalPrice):''}</div>
                ${staff && i.lots?.length ? `<div class="small muted no-print">Lô ${i.lots.map(l=>escapeHtml(l.lotId)+' × '+l.qty).join(', ')}</div>`:''}
                ${itemActions(o,p,index,staff)}</div></div>`;
        }).join('')}</div>
        <div class="stack-sm">
            <div class="row-x between"><span>Giá niêm yết</span><span>${formatVND(t.grossTotal)}</span></div>
            <div class="row-x between"><span>Giảm sản phẩm</span><span>−${formatVND(t.productDiscount)}</span></div>
            ${t.voucherDiscount?`<div class="row-x between"><span>Mã ${escapeHtml(o.voucherCode)}</span><span>−${formatVND(t.voucherDiscount)}</span></div>`:''}
            <div class="row-x between"><b>Giá trị đơn</b><strong class="h-num fs-3">${formatVND(t.saleTotal)}</strong></div>
            ${t.refund?`<div class="row-x between"><span>Đã hoàn tiền</span><b>−${formatVND(t.refund)}</b></div><div class="row-x between"><b>Thực thu</b><b>${formatVND(t.total)}</b></div>`:''}
            ${staff && o.paid ? `<div class="small muted no-print">Giá vốn ${formatVND(t.cost)} · Lãi gộp ${formatVND(t.total-t.cost)}</div>` : ''}
        </div>
        <div class="sale-history">${(o.history || []).map(h=>`<div><b>${escapeHtml(orderLabels[h.state]||serviceHistory[h.state]||h.state)}</b> · ${escapeHtml(h.at)} ${escapeHtml(h.reason)}</div>`).join('')}</div>
        <div class="row-x wrap no-print">
            ${staff && next && !(next==='done'&&missingOrder(o)) && !receivedOrder(o) ? `<button class="btn btn-pitch" data-next="${next}">${labels[next]}</button>`:''}
            ${cancel ? '<button class="btn btn-line-bad" data-next="cancelled">Hủy đơn</button>':''}
            ${pitchPrint.controls(staff)}
        </div>`;
}
orderUI('orderQuery').oninput=orderPage;
orderUI('orderChips').onclick=e=>{
    const btn=e.target.closest('[data-filter]');
    if (btn) { orderFilter=btn.dataset.filter; orderPage(); }
};
orderUI('orderRows').onclick=e=>{
    const btn=e.target.closest('[data-id]');
    if (!btn) return;
    selectedOrder=btn.dataset.id;
    orderPage();
    orderUI('invoice').focus({preventScroll:true});
    if(innerWidth<992) orderUI('invoice').scrollIntoView({block:'start'});
};
orderUI('invoice').onclick=async e=>{
    const next=e.target.closest('[data-next]')?.dataset.next, id=selectedOrder;
    if (!next) return;
    let reason='';
    if (next==='cancelled') {
        reason=await opPrompt({title:'Lý do hủy đơn',message:'Số lượng đã giữ sẽ trở về đúng lô trong kho.',confirmText:'Hủy và hoàn kho'});
        if (!reason) return;
    } else if (!await opConfirm({title:orderLabels[next],message:next==='done'?'Xác nhận khách đã nhận hàng và trả đủ tiền? Doanh thu sẽ được ghi một lần.':'Cập nhật trạng thái đơn '+id+'?',confirmText:'Xác nhận'})) return;
    try {
        advanceSale(id,next,reason);
        orderFilter='';
        orderPage();
        showToast(orderLabels[next],'success');
    } catch (err) {showToast(err.message,'warning');}
};

