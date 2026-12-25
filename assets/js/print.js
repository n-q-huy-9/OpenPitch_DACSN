// Một bản in cho phiếu nhập và đơn đang chọn. Không đưa số liệu quản trị lên phiếu khách.
const pitchPrint = (() => {
    const esc = escapeHtml;
    const paper = document.createElement('article');
    paper.id = 'opPaper';
    document.body.appendChild(paper);
    let active;
    const settingsKey = () => 'OPENPITCH_PRINT_' + getActiveTenantId();
    function settings() {
        try { return JSON.parse(opStore.getItem(settingsKey())) || {}; }
        catch { return {}; }
    }
    function header() {
        const branch = getActiveStoreInfo(), info = settings();
        const name = info.name || (branch.isMain ? 'Cửa hàng thể thao openPitch' : branch.name);
        return `<header class="paper-head">
            <div class="paper-brand"><img src="assets/img/ui/logo.webp" alt=""><div>open<span>Pitch</span></div></div>
            <div class="paper-store"><strong>${esc(name)}</strong>
            <div>${esc(info.address || (branch.isMain ? 'Cơ sở chính' : branch.name))}</div>
            <div>${esc([info.phone,info.website].filter(Boolean).join('   •   ') || 'Dụng cụ thể thao & dịch vụ sân bóng')}</div></div>
        </header>`;
    }
    function configure(){
        if (!active || !canManage(active.inbound?'inventory':'pos')) return;
        const prefs = settings(), key = settingsKey();
        const modal = document.createElement('div');
        modal.className='modal fade';
        modal.tabIndex=-1;
        modal.setAttribute('aria-labelledby','printHeading');
        modal.innerHTML=`<div class="modal-dialog modal-dialog-centered"><form class="modal-content">
        <div class="modal-header"><h2 class="modal-title fs-4" id="printHeading">Thông tin đầu phiếu</h2>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Đóng"></button></div>
        <div class="modal-body stack-sm">
        <p class="small muted">Dùng chung cho đơn hàng và phiếu nhập của ${esc(getActiveStoreInfo().name)}. Chỉ nhập thông tin công khai.</p>
        ${[['name','Tên cửa hàng hoặc chi nhánh',80],['address','Địa chỉ',140],['phone','Điện thoại',32],['website','Website',70]].map(([key,title,max])=>
            `<label>${title}<input class="form-control mt-1" name="${key}" maxlength="${max}" value="${esc(prefs[key])}"></label>`).join('')}
        <span class="small muted">Để trống tất cả để dùng lại mẫu mặc định.</span></div>
        <div class="modal-footer"><button type="button" class="btn btn-line" data-bs-dismiss="modal">Hủy</button>
        <button type="submit" class="btn btn-pitch">Lưu đầu phiếu</button></div></form></div>`;
        document.body.appendChild(modal);
        const dialog = new bootstrap.Modal(modal);
        modal.addEventListener('hidden.bs.modal',()=>{dialog.dispose();modal.remove();},{once:true});
        modal.querySelector('form').onsubmit=e=>{
            e.preventDefault();
            if(key!==settingsKey())return dialog.hide();
            const data=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v.trim()]));
            try { opStore.setItem(key, JSON.stringify(data)); }
            catch {return showToast('Không lưu được thông tin đầu phiếu.','warning');}
            draw();
            dialog.hide();
            showToast('Đã lưu thông tin đầu phiếu.','success');
        };
        dialog.show();
    }
    // Code 39. Mỗi ký tự gồm 9 phần hẹp/rộng, bắt đầu và kết thúc bằng vạch.
    function barcode(id) {
        if(!/^[A-Z0-9.-]{1,22}$/.test(id))return '';
        const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-.*';
        const patterns=[0x034,0x121,0x061,0x160,0x031,0x130,0x070,0x025,0x124,0x064,
            0x109,0x049,0x148,0x019,0x118,0x058,0x00d,0x10c,0x04c,0x01c,
            0x103,0x043,0x142,0x013,0x112,0x052,0x007,0x106,0x046,0x016,
            0x181,0x0c1,0x1c0,0x091,0x190,0x0d0,0x085,0x184,0x094];
        let x=10,bars='';
        for (const c of '*'+id+'*') {
            const bits=patterns[alphabet.indexOf(c)];
            for(let i=8;i>=0;i--){
                const w=bits & (1<<i)?2:1;
                if(!(i%2)) bars+=`<rect x="${x}" width="${w}" height="38"/>`;
                x+=w;
            }
            x++;
        }
        return `<div class="paper-code"><svg viewBox="0 0 ${x+9} 38" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>${esc(id)}</div>`;
    }
    const pair = (k,v) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
    function draw() {
        if(!active)return;
        const {doc:o,inbound:buy}=active, db=getPitchData();
        const paid=!buy && o.paid && o.status!=='cancelled';
        const title=buy?'Phiếu nhập kho':o.status==='cancelled'?'Phiếu hủy đơn':paid?'Hóa đơn bán hàng':'Phiếu đặt hàng';
        const label=buy?'Đã nhập kho':paid?'Đã thu tiền':orderLabels[o.status]||'Chưa thu tiền';
        const type=buy?'Nhập từ nhà cung cấp':o.channel==='online'?'Trực tuyến':o.channel==='booking'?'Nước kèm sân':'Tại quầy';
        const info=buy?o.supplierInfo||db.suppliers.find(s=>s.id===o.supplierId):o.contact;
        const who=(buy?o.supplierName:info?.name||o.customer)||'Khách lẻ';
        const actor=buy?o.receivedBy:o.collectedBy;
        const list=buy?o.lines:o.items;
        const totals=buy?null:getPosOrderTotal(db,o);
        const total=buy?receiptTotal(o):totals.total;
        const cols=buy?[6,10,27,21,7,14,15]:[6,12,28,7,15,15,17];
        const rows=list.map((it,i)=>{
            const p=db.products.find(p=>p.id===it.productId);
            const price=buy?it.costPrice:it.originalPrice??p?.sellPrice??it.unitPrice??0;
            const net=buy?price:it.unitPrice??(p?getEffectiveSellPrice(p,it.size):price);
            return `<tr><td>${i+1}</td><td>${esc(it.productId)}</td>
            <td class="item-name">${esc(it.name||p?.name||it.productId)}${it.size?`<small>Cỡ ${esc(it.size)}</small>`:''}</td>
            ${buy?`<td class="lot-id">${esc(it.lotId)}${it.expiryDate?`<small>HSD ${esc(formatDateVN(it.expiryDate))}</small>`:''}</td>`:''}
            <td>${esc(it.qty)}</td><td class="amt">${formatVND(price)}</td>
            ${buy?'':`<td class="amt">${formatVND((price-net)*it.qty)}</td>`}
            <td class="amt">${formatVND(net*it.qty)}</td></tr>`;
        }).join('');
        paper.innerHTML=`${header()}<div class="paper-title">${title}</div>
        <div class="paper-meta"><div>${pair(buy?'Mã phiếu':paid?'Mã hóa đơn':'Mã đơn',o.id)}
        ${pair(buy?'Ngày nhập':paid?'Ngày bán':'Ngày đặt',(buy?o.receivedAt:o.time)||formatDateVN(o.date))}
        ${pair(buy?'Nghiệp vụ':'Kênh bán',type)}${actor?pair(buy?'Người nhập':'Người thu',actor):''}</div>${barcode(o.id)}</div>
        <div class="paper-party"><strong>${buy?'Nhà cung cấp':'Thông tin khách hàng'}</strong>
        ${pair(buy?'Đơn vị':'Họ tên',who)}${info?.phone?pair('Điện thoại',info.phone):''}
        ${info?.address?pair('Địa chỉ',info.address):''}</div>
        <table><colgroup>${cols.map(w=>`<col style="width:${w}%">`).join('')}</colgroup><thead>
        <tr><th>STT</th><th>Mã SP</th><th>Tên sản phẩm</th>${buy?'<th>Lô hàng</th>':''}<th>SL</th><th>Đơn giá</th>${buy?'':'<th>Giảm giá</th>'}<th>Thành tiền</th></tr></thead>
        <tbody>${rows}</tbody></table>
        <div class="paper-summary"><div class="paper-status"><strong>${esc(label)}</strong><div>${list.length} dòng hàng · ${list.reduce((s,it)=>s+Number(it.qty),0)} sản phẩm</div>${buy&&o.note?`<div>${esc(o.note)}</div>`:''}</div>
        <div>${buy?'':pair('Giá niêm yết',formatVND(totals.grossTotal))+pair('Giảm sản phẩm','− '+formatVND(totals.productDiscount))}
        ${totals?.voucherDiscount?pair('Mã '+(o.voucherCode||'ưu đãi'),'− '+formatVND(totals.voucherDiscount)):''}
        ${totals?.refund?pair('Đã thu ban đầu',formatVND(totals.saleTotal))+pair('Hoàn tiền','− '+formatVND(totals.refund)):''}
        ${pair(buy?'Tổng nhập':totals?.refund?'Thực thu':paid?'Đã thanh toán':o.status==='cancelled'?'Đã thu':'Cần thanh toán',formatVND(o.status==='cancelled'?0:total))}</div></div>
        ${buy?'<div class="paper-sign"><b>Người giao hàng</b><b>Người nhận hàng</b></div>':''}
        <footer>${buy?'openPitch · Quản lý kho':'Cảm ơn bạn đã chọn openPitch!'}</footer>`;
    }
    function select(doc,inbound=false) {
        active=doc?{doc,inbound}:null;
        document.body.classList.toggle('op-printable',!!active);
        if(active)draw();else paper.innerHTML='';
    }
    async function print(){
        if(!active)return;
        draw();
        await Promise.all([document.fonts.ready,paper.querySelector('img').decode().catch(()=>{})]);
        window.print();
    }
    function controls(manager) {
        return `<button type="button" class="btn btn-line" onclick="pitchPrint.print()"><i class="bi bi-printer"></i>In phiếu</button>
        ${manager?'<button type="button" class="btn btn-line" onclick="pitchPrint.configure()"><i class="bi bi-pencil"></i>Sửa đầu phiếu</button>':''}`;
    }
    return {select,controls,print,configure};
})();
