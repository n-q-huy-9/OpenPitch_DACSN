const priceUI = id => document.getElementById(id);
let initRate = new URLSearchParams(location.search).get('rate');
let priceId = new URLSearchParams(location.search).get('id');
function priceSignals(p) {
    const st=getProductStatus(p);
    const lot=getLotSummary(p).find(l=>l.state==='near');
    const slow=st.isSlowMoving;
    const seasonal=!!p.previousSeason;
    const proposed=Math.max(seasonal ? 20 : 0, lot ? (lot.days<=3?30:15) : 0, slow ? (st.daysSinceSold>=60?20:10) : 0);
    const notes=[];
    if(seasonal) notes.push('Mẫu mùa trước');
    if (lot) notes.push(`${lot.qty} ${p.unit} còn ${lot.days} ngày`);
    if (slow) notes.push(`${st.daysSinceSold} ngày chưa bán`);
    return {p,lot,slow,proposed,notes:notes.join(' · ') || 'Chưa có cảnh báo'};
}
function priceBoard() {
    const db=getPitchData(), q=opNormalize(priceUI('priceQuery').value), filter=priceUI('priceFilter').value;
    const rows=db.products.filter(p => (isShopProduct(p)||isDrinkProduct(p)) && getSellableStock(p)>0 && p.sellPrice>0
        && opNormalize([p.id,p.name].join(' ')).includes(q)).map(priceSignals)
        .filter(s=> !filter || (filter==='near' ? s.lot : filter==='slow'?s.slow:filter==='past'?s.p.previousSeason:bestDiscount(s.p)>0))
        .sort((a,b)=>b.proposed-a.proposed);
    const chosen=rows.find(s=>s.p.id===priceId)||rows[0];
    priceId=chosen?.p.id;
    priceUI('priceRows').innerHTML=rows.map(s=>`<button class="sale-row" aria-pressed="${s===chosen}" data-sku="${escapeHtml(s.p.id)}">
        <b>${escapeHtml(s.p.name)}</b>
        <span class="small muted">${escapeHtml(s.notes)}</span>
        <div class="row-x between wrap"><span class="tag ${s.proposed?'warn':''}">${s.proposed?'Đề xuất −'+s.proposed+'%':'Giá thường'}</span>
        <strong>${productPriceText(s.p)} ${bestDiscount(s.p)?'('+discountText(s.p)+')':''}</strong></div></button>`).join('')||'<div class="empty">Không có sản phẩm phù hợp.</div>';
    const box=priceUI('priceDetail');
    if (!chosen) {box.innerHTML='<div class="panel empty">Chỉ xét mặt hàng đang bán có giá dương và còn hàng sử dụng được.</div>';return;}
    const {p,lot,proposed,notes}=chosen;
    const sizes=p.sizes||[];
    const total=getSellableStock(p);
    const n=Math.min(lot?.qty||1,total);
    const scope=size=>!sizes.length?'sản phẩm':size?'cỡ '+size:'tất cả kích cỡ';
    box.innerHTML=`<form class="panel panel-pad stack" id="priceForm">
        <div class="row-x between wrap"><div><div class="small muted">${escapeHtml(p.id)} · ${isDrinkProduct(p)?'Nước đặt kèm sân':'Cửa hàng'} · Giá gốc ${formatVND(p.sellPrice)} · Đang bán ${productPriceText(p)}</div>
        <h2>${escapeHtml(p.name)}</h2></div><span class="tag warn">${escapeHtml(notes)}</span></div>
        ${isShopProduct(p)?`<label class="row-x"><input type="checkbox" class="form-check-input m-0" id="pastSeason" ${p.previousSeason?'checked':''}> Mẫu mùa trước · quản lý xác nhận</label>`:''}
        <div class="fields">
            <label>Giảm (%)<input class="form-control" type="number" id="rate" min="0" max="100" required value="${proposed || p.discountPercent || 0}"></label>
            <label>Số lượng dự bán<input class="form-control" id="planQty" max="${total}" type="number" min="1" required value="${n}"></label>
            ${sizes.length ? `<label>Áp dụng giảm giá cho<select class="form-select" id="planSize">
                <option value="">Tất cả kích cỡ</option>${sizes.map(s=>`<option value="${escapeHtml(s)}" ${stockFor(p,s)?'':'disabled'}>${escapeHtml(s)} · ${stockFor(p,s)?'Còn '+stockFor(p,s):'Hết hàng'}${discountFor(p,s)?' · −'+discountFor(p,s)+'%':''}</option>`).join('')}</select></label>
                <div class="align-self-end pb-2"><span class="tag ok" id="planStock"></span> <button class="btn btn-line btn-sm" type="button" id="useStock">Dùng hết tồn</button></div>`:''}
        </div>
        <div class="chips">${[...new Set([0,proposed,10,20,30])].map(r=>`<button class="chip" type="button" data-rate="${r}">${r?'−'+r+'%':'Tắt giảm'}</button>`).join('')}</div>
        <div id="pricePreview" class="stack-sm" role="status"></div>
        <div class="small muted" id="planNote"></div>
        <button class="btn btn-pitch" type="submit" id="applyRate"></button>
        <details class="small muted"><summary>Quy tắc đề xuất giảm giá</summary>Mẫu mùa trước đề xuất giảm 20%. 30–59 ngày chưa bán giảm 10%, từ 60 ngày giảm 20%. Lô còn 4–15 ngày giảm 15%, còn 0–3 ngày giảm 30%. Lấy mức cao hơn. Bán chậm là dấu hiệu cần xem lại mẫu, chưa đủ kết luận lỗi thời.</details>
    </form>
    <section class="panel panel-pad"><h3>Lịch sử điều chỉnh tại đây</h3>
    ${(db.priceChanges||[]).filter(x=>x.id===p.id).slice(0,5).map(x=>`<div class="row-x between wrap small"><span>${escapeHtml(x.at)} · ${escapeHtml(scope(x.size))}</span><b>${escapeHtml(x.old)}% → ${x.rate}%</b></div>`).join('')||'<span class="small muted">Chưa điều chỉnh.</span>'}</section>`;
    const form=priceUI('priceForm');
    if(initRate!==null) {priceUI('rate').value=Number(initRate); initRate=null;}
    if(sizes.length){
        priceUI('useStock').onclick=()=>{priceUI('planQty').value=priceUI('planQty').max;preview();};
        priceUI('planSize').onchange=preview;
    }
    form.oninput=e=>{
        if(e.target.id==='pastSeason'){
            const simulated=priceSignals({...p,previousSeason:e.target.checked});
            form.querySelector('.tag').textContent=simulated.notes;
            priceUI('rate').value=simulated.proposed;
        }
        preview();
    };
    form.onclick=e=>{const r=e.target.dataset.rate;if(r!=null){priceUI('rate').value=r;preview();}};
    function preview() {
        const rate=Number(priceUI('rate').value), qty=Number(priceUI('planQty').value), size=priceUI('planSize')?.value||'';
        const available=size?stockFor(p,size):total;
        priceUI('planQty').max=available;
        if(sizes.length)priceUI('planStock').textContent='Có thể bán '+available+' '+p.unit.toLowerCase();
        priceUI('applyRate').textContent=(rate?'Áp dụng cho ':'Tắt giảm cho ')+scope(size);
        priceUI('planNote').textContent=(size?'Chỉ đổi giá cỡ '+size+'. Các cỡ còn lại giữ nguyên giá. ':sizes.length?'Mức này thay thế mọi ưu đãi riêng theo cỡ. ':'')+
            'Số lượng chỉ dùng để dự tính theo lô, chưa trừ voucher. Đơn đã đặt giữ giá cũ.';
        const clone=JSON.parse(JSON.stringify(p));
        const sale=consumeStockFEFO(clone,qty,size?{size}:{});
        const blocked=!sale.ok||!form.checkValidity();
        priceUI('applyRate').disabled=blocked;
        if(blocked) {
            priceUI('pricePreview').textContent='Nhập mức giảm từ 0 đến 100 và số lượng nguyên từ 1 đến '+available+'.';
            return;
        }
        const unit=getEffectiveSellPrice({...p,discountPercent:rate,sizeDiscounts:null}), rev=unit*qty, profit=rev-sale.cost;
        const before=sale.consumed.reduce((sum,l)=>sum+l.qty*getEffectiveSellPrice(p,size||l.size),0)-sale.cost;
        if(!size&&p.sizeDiscounts&&sale.consumed.some(l=>!l.size))priceUI('planNote').textContent+=' Tồn chưa chia cỡ được so sánh theo giá chung hiện tại.';
        const loss=profit<0;
        const goal=profit>0 && before>0 ? Math.ceil(before*qty/profit) : null;
        priceUI('pricePreview').innerHTML=`<div class="sale-math">
            <div>Giá mới / đơn vị<b>${formatVND(unit)}</b></div><div>Thuần dự kiến<b>${formatVND(rev)}</b></div>
            <div>Giá vốn theo lô<b>${formatVND(sale.cost)}</b></div><div>Lãi gộp<b class="${loss?'text-danger':''}">${formatVND(profit)}</b></div>
        </div>
        <span class="small">Lãi theo giá đang bán ${formatVND(before)} · Biên mới ${rev?(profit*100/rev).toLocaleString('vi-VN',{maximumFractionDigits:2})+'%':'không xác định'}</span>
        <span class="small muted">Lô dự xuất · ${sale.consumed.map(l=>escapeHtml(l.lotId)+(l.size?' (cỡ '+escapeHtml(l.size)+')':'')+' × '+l.qty).join(', ')}</span>
        ${loss ? '<strong class="text-danger">Cảnh báo bán dưới giá vốn. Cần xác nhận trước khi áp dụng.</strong>' :
          goal && goal>qty ? `<span class="small">Nếu giá vốn bình quân giữ nguyên, cần bán ${goal} đơn vị để đạt lãi hiện tại của ${qty} đơn vị.</span>
          ${goal > available ? `<strong class="text-danger">Mục tiêu này vượt tồn khả dụng (${available} ${escapeHtml(p.unit)}${size?' cỡ '+escapeHtml(size):''}).</strong>` : ''}` :''}`;
        return {rate,loss,unit,size};
    }
    form.onsubmit=async e=>{
        e.preventDefault();
        const model=preview();
        if(!model) return;
        if(!await opConfirm({title:model.loss?'Xác nhận bán lỗ':'Cập nhật giá',message:`${p.name} · ${formatVND(model.unit)} cho ${scope(model.size)}.${!model.size&&p.sizeDiscounts?' Mọi mức giảm riêng theo cỡ sẽ được thay thế.':''} Áp dụng ngay?`,confirmText:'Áp dụng',danger:model.loss}))return;
        const next=salesCopy(), prod=next.products.find(x=>x.id===p.id);
        (next.priceChanges = next.priceChanges || []).unshift({id:p.id,at:formatDateTimeVN(),size:model.size,old:!model.size&&new Set(productRates(prod)).size>1?Math.min(...productRates(prod))+'–'+bestDiscount(prod):discountFor(prod,model.size||prod.sizes?.[0]),rate:model.rate});
        prod.previousSeason=!!priceUI('pastSeason')?.checked;
        if(model.size){
            prod.sizeDiscounts={...prod.sizeDiscounts,[model.size]:model.rate};
        }else{
            prod.discountPercent=model.rate;
            delete prod.sizeDiscounts;
        }
        prod.promoLabel=bestDiscount(prod) ? (lot?'Ưu đãi cận hạn':prod.previousSeason?'Ưu đãi mùa trước':'Ưu đãi sản phẩm'):'';
        if(!savePitchData(next))return;
        initRate=String(model.rate);
        priceBoard();
        if(model.size && priceId===p.id && priceUI('planSize')){
            priceUI('planSize').value=model.size;
            priceUI('planSize').dispatchEvent(new Event('change'));
        }
        showToast('Đã cập nhật giá bán.','success');
    };
    preview();
}
priceUI('priceQuery').oninput=priceBoard;
priceUI('priceFilter').onchange=priceBoard;
priceUI('priceRows').onclick=e=>{
    const btn=e.target.closest('[data-sku]');
    if(btn){priceId=btn.dataset.sku;priceBoard();if(innerWidth<992)priceUI('priceDetail').scrollIntoView();}
};
if(canManage('inventory')) priceBoard();
