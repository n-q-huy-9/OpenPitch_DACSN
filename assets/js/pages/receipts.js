const rc = id => document.getElementById(id);
let draft;
function newLine(id) {
    const p = getPitchData().products.find(x=>x.id===id) || getPitchData().products[0];
    return {productId:p?.id||'',qty:1,costPrice:p?.costPrice||0,expiryDate:'',size:p?.sizes?.[0]||''};
}
function newReceipt(id) {
    draft = {id:genId('PN'), state:'draft', date:getTodayISO(), supplierId:getPitchData().products.find(p=>p.id===id)?.supplierId||getPitchData().suppliers[0]?.id||'',lines:[newLine(id)],note:''};
    renderReceipt();
    if (id===undefined) rc('receiptPaper').scrollIntoView({block:'start'});
}
function receiptList() {
    const q=opNormalize(rc('rq').value);
    rc('receiptRows').innerHTML=(getPitchData().receipts||[]).filter(r=>opNormalize([r.id,r.supplierName,r.note].join(' ')).includes(q))
        .map(r=>`<button type="button" class="sale-row" aria-pressed="${r.id===draft.id}" data-id="${escapeHtml(r.id)}">
        <div class="row-x between wrap"><b>${escapeHtml(r.id)}</b><span class="tag ${r.state==='posted'?'ok':'warn'}">${r.state==='posted'?'Đã nhập':'Nháp'}</span></div>
        <span>${escapeHtml(r.supplierName)}</span><div class="row-x between wrap"><small>${formatDateVN(r.date)}</small><b>${formatVND(receiptTotal(r))}</b></div></button>`).join('') || '<p class="small muted panel-pad">Chưa có phiếu phù hợp. Phiếu nhập lẻ nằm trong Lịch sử nhập xuất.</p>';
}
function receiptTotal(r) {
    return r.lines.reduce((n,l)=>n+l.qty*l.costPrice,0);
}
function choices(list,id) {
    return list.map(x=>`<option value="${escapeHtml(x.id)}" ${x.id===id?'selected':''}>${escapeHtml(x.name)}</option>`).join('');
}
function renderReceipt() {
    receiptList();
    const db=getPitchData(), posted=draft.state==='posted';
    const title=`<div class="row-x between wrap"><div><small class="muted">openPitch · ${formatDateVN(draft.date)}</small><h2>Phiếu ${escapeHtml(draft.id)}</h2></div>
        <span class="tag ${posted?'ok':'warn'}">${posted?'Đã nhập kho':'Nháp · chưa tăng tồn'}</span></div>`;
    pitchPrint.select(posted ? draft : null,true);
    if (posted) {
        rc('receiptPaper').innerHTML=title+`<p><b>${escapeHtml(draft.supplierName)}</b> · ${escapeHtml(draft.note||'Nhập hàng')}</p>
            <div class="sale-lines">${draft.lines.map(l=>`<div><b>${escapeHtml(l.name)} ${escapeHtml(l.size)}</b>
            <div class="small muted">${escapeHtml(l.lotId)} · ${l.expiryDate?'HSD '+formatDateVN(l.expiryDate):'Không có hạn dùng'}</div>
            <div class="row-x between wrap">${l.qty} × ${formatVND(l.costPrice)}<b>${formatVND(l.qty*l.costPrice)}</b></div></div>`).join('')}</div>
            <h3 class="my-3">Tổng nhập · ${formatVND(receiptTotal(draft))}</h3>
            <div class="row-x wrap no-print">${pitchPrint.controls(true)}</div>`;
        return;
    }
    if (!db.suppliers.length || !db.products.length) {
        rc('receiptPaper').innerHTML='<a class="link" href="inventory.html">Thêm nhà cung cấp và sản phẩm trong kho trước khi lập phiếu.</a>';
        return;
    }
    rc('receiptPaper').innerHTML=`<form class="stack" id="receiptForm">${title}
        <label>Nhà cung cấp<select class="form-select" required name="supplierId">${choices(db.suppliers,draft.supplierId)}</select></label>
        ${draft.lines.map((l,i)=>{
            const p=db.products.find(x=>x.id===l.productId);
            return `<div role="group" aria-label="Lô ${i+1}" class="sale-field" data-row="${i}"><strong class="full">Lô ${i+1}</strong>
                <label class="full">Sản phẩm<select class="form-select" name="productId">${p?'':'<option value="">Chọn lại sản phẩm</option>'}${choices(db.products,l.productId)}</select></label>
                <label>Số lượng<input name="qty" type="number" class="form-control" required min="1" max="100000" value="${l.qty}"></label>
                <label>Đơn giá nhập (đ)<input name="costPrice" type="number" class="form-control" required min="0" max="1000000000" value="${l.costPrice}"></label>
                ${p?.sizes?.length ? `<label>Kích cỡ<select name="size" class="form-select">${choices(p.sizes.map(s=>({id:s,name:s})),l.size)}</select></label>` : ''}
                <label>Hạn dùng ${p && (isDrinkProduct(p)||productHasCategory(p,'Đồ ăn'))?'*':''}<input type="date" class="form-control" name="expiryDate" value="${l.expiryDate}" min="${getTodayISO()}"></label>
                <div class="full row-x between wrap"><b data-amount>${formatVND(l.qty*l.costPrice)}</b>
                <button class="link text-danger" type="button" onclick="draft.lines.splice(${i},1);renderReceipt()" ${draft.lines.length===1?'disabled':''}>Bỏ dòng</button></div>
            </div>`;
        }).join('')}
        <button type="button" class="btn btn-soft" onclick="draft.lines.push(newLine());renderReceipt()">+ Thêm dòng</button>
        <label>Ghi chú<input class="form-control" name="note" maxlength="150" value="${escapeHtml(draft.note)}"></label>
        <div class="row-x between"><b>Tổng nhập</b><strong id="receiptSum" class="h-num fs-3">${formatVND(receiptTotal(draft))}</strong></div>
        <div class="small muted">* Bắt buộc đối với đồ ăn và nước uống khi xác nhận. Ngày nhập là ngày xác nhận phiếu.</div>
        <div class="row-x wrap"><button class="btn btn-line" value="save">Lưu nháp</button><button class="btn btn-pitch" value="post">Xác nhận nhập</button></div>
    </form>`;
    enhanceDateInputs(rc('receiptForm'));
    rc('receiptForm').oninput=e=>{
        const el=e.target,row=el.closest('[data-row]');
        if (!row) { draft[el.name]=el.value; return; }
        const i=Number(row.dataset.row);
        if (el.name==='productId') {draft.lines[i]=newLine(el.value); renderReceipt(); return;}
        const line=draft.lines[i];
        line[el.name]=el.type==='number'?Number(el.value):el.value;
        row.querySelector('[data-amount]').textContent=formatVND(line.qty*line.costPrice);
        rc('receiptSum').textContent=formatVND(receiptTotal(draft));
    };
    rc('receiptForm').onsubmit=async e=>{
        e.preventDefault();
        const post=e.submitter?.value==='post';
        try {
            if (post && !await opConfirm({title:'Xác nhận nhập hàng', message:`${draft.lines.length} lô · ${formatVND(receiptTotal(draft))}. Phiếu đã nhập không thể ghi lần hai.`,confirmText:'Nhập kho'})) return;
            draft=saveReceipt(draft,post);
            renderReceipt();
            showToast(post?'Đã ghi phiếu và cập nhật kho.':'Đã lưu nháp. Tồn kho chưa thay đổi.','success');
        } catch(err) {showToast(err.message,'warning');}
    };
}
function saveReceipt(input,post) {
    const db=salesCopy(), r=JSON.parse(JSON.stringify(input));
    const supplier=db.suppliers.find(s=>s.id===r.supplierId);
    salesAssert(canManage('inventory') && supplier && r.lines.length,'Kiểm tra nhà cung cấp và các dòng hàng.');
    const receipts=db.receipts = db.receipts || [];
    salesAssert(!receipts.some(x=>x.id===r.id && x.state==='posted'),'Phiếu đã được nhập.');
    r.supplierName=supplier.name;
    if(post) {
        r.receivedBy=getCurrentUser()?.fullName;
        r.receivedAt=formatDateTimeVN();
        r.supplierInfo={phone:supplier.phone,address:supplier.address};
    }
    r.state=post?'posted':'draft';
    r.date=getTodayISO();
    salesAssert(Number.isSafeInteger(receiptTotal(r)),'Tổng tiền vượt giới hạn.');
    for (const [idx,l] of r.lines.entries()) {
        const p=db.products.find(x=>x.id===l.productId);
        salesAssert(p && Number.isSafeInteger(l.qty) && l.qty>0 && Number.isSafeInteger(l.costPrice) && l.costPrice>=0,`Kiểm tra dòng ${idx+1}.`);
        salesAssert(p.sizes?.length ? p.sizes.includes(l.size) : !l.size,'Hãy chọn lại kích cỡ.');
        if (!post) continue;
        salesAssert(l.expiryDate ? l.expiryDate>=r.date : !(isDrinkProduct(p)||productHasCategory(p,'Đồ ăn')),`Dòng ${idx+1} thiếu hạn dùng hoặc lô đã hết hạn.`);
        const lot=addStockLot(p,{...l,supplierId:r.supplierId});
        l.name=p.name;
        l.lotId=lot.lotId;
        p.costPrice=l.costPrice;
        p.supplierId=r.supplierId;
        db.inventoryLogs.unshift({...l,id:genId('NK'),receiptId:r.id,date:r.date,time:formatDateTimeVN(),
            productName:p.name,supplierName:r.supplierName,type:'IMPORT',note:r.note});
    }
    db.receipts=[r,...receipts.filter(x=>x.id!==r.id)];
    commitSales(db);
    return r;
}
rc('rq').oninput=receiptList;
rc('receiptRows').onclick=e=>{
    const id=e.target.closest('[data-id]')?.dataset.id;
    if (!id) return;
    draft=salesCopy().receipts.find(r=>r.id===id);
    renderReceipt();
    if (innerWidth<992) rc('receiptPaper').scrollIntoView();
};
if (canManage('inventory')) {
    const sku=new URLSearchParams(location.search).get('new');
    if (!sku && getPitchData().receipts?.length) {draft=salesCopy().receipts[0];renderReceipt();}
    else newReceipt(sku);
}
