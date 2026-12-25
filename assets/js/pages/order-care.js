// Giao diện chăm sóc theo từng đơn trực tuyến
const careModal=new bootstrap.Modal(orderUI('careDialog'));
let care=null;
const careBtn=(key,label,icon,style='line',extra='')=>`<button class="btn btn-${style} btn-sm" type="button" data-care="${key}" ${extra}><i class="bi bi-${icon}" aria-hidden="true"></i>${label}</button>`;
function careBadges(o,staff){
    if(o.channel!=='online'||o.status==='cancelled')return '';
    const count=unreadCount(o,staff),r=pendingReturn(o)||o.returns?.[0];
    const tags=[];
    if(count)tags.push(`<span class="tag info">${count} tin mới</span>`);
    if(missingOrder(o))tags.push('<span class="tag bad">Chưa nhận hàng</span>');
    if(r)tags.push(`<span class="tag ${pendingReturn(o)?'warn':'info'}">${returnNames[r.status]}</span>`);
    else if(receivedOrder(o)&&(staff||o.status!=='shipping'))tags.push(`<span class="tag ok">${staff?'Khách đã nhận':'Đã nhận hàng'}</span>`);
    else if(o.status==='done'&&!missingOrder(o)&&o.buyerId)tags.push('<span class="tag">Chờ khách xác nhận</span>');
    return tags.length?`<div class="care-actions">${tags.join('')}</div>`:'';
}
function itemActions(o,p,index,staff){
    if(!isShopProduct(p)||o.channel!=='online')return '';
    const url='product.html?id='+encodeURIComponent(p.id);
    const review=p.reviews?.find(r=>r.orderId===o.id);
    const eligible=receivedOrder(o)&&!staff&&!review;
    return `<div class="item-tools no-print">
        <a class="link small" href="${url}">Xem sản phẩm <i class="bi bi-arrow-up-right"></i></a>
        ${review?`<a class="small link" href="${url}#pdpReviewsSection">${renderStarsHtml(review.rating)} Xem đánh giá</a>`:''}
        ${eligible?careBtn('review','Đánh giá','star','soft',`data-index="${index}"`):''}</div>`;
}
const itemLabel=item=>escapeHtml((item.name||item.productId)+(item.size?' · Cỡ '+item.size:''));
function returnCard(o,r,staff){
    const canRefund=o.paid&&o.status==='done';
    const live=r.status==='requested'||r.status==='approved';
    const buttons=[];
    if(staff&&live){
        if(r.status==='requested')buttons.push(careBtn('approved','Duyệt trả hàng','check2','pitch'));
        else if(canRefund)buttons.push(careBtn('refunded','Nhận hàng trả & hoàn tiền','box-arrow-in-down','pitch'));
        buttons.push(careBtn('rejected','Từ chối','x-lg','line-bad'));
    }else if(!staff&&r.status==='requested')buttons.push(careBtn('withdrawn','Rút yêu cầu','arrow-counterclockwise'));
    return `<article class="return-card" data-return="${escapeHtml(r.id)}">
        <div class="care-title"><b>${returnNames[r.status]}</b><strong>${formatVND(r.amount)}</strong></div>
        <small class="muted">${escapeHtml(r.id)} · ${escapeHtml(r.updated||r.at)}</small>
        ${r.lines.map(l=>`<div class="care-title"><span>${itemLabel(o.items[l.index])} × ${l.qty}</span><b>${formatVND(l.amount)}</b></div>
        ${staff&&r.status==='refunded'?`<small class="muted">${l.restock?'Đã nhập lại kho bán':'Không nhập lại kho bán'}</small>`:''}`).join('')}
        <div class="care-text"><b>${escapeHtml(r.reason)}</b>${r.note?' · '+escapeHtml(r.note):''}</div>
        ${r.instructions?`<div class="care-text"><b>Hướng dẫn gửi trả</b><br>${escapeHtml(r.instructions)}</div>`:''}
        ${r.refusal?`<div class="care-text"><b>Lý do từ chối</b><br>${escapeHtml(r.refusal)}</div>`:''}
        ${staff&&r.status==='approved'&&!canRefund?'<small>Chỉ hoàn tiền sau khi đã ghi nhận thu tiền đơn gốc.</small>':''}
        ${r.status==='refunded'?'<small class="muted">Đã ghi nhận hoàn tiền. Hệ thống không tự chuyển khoản.</small>':''}
        ${buttons.length?`<div class="care-actions">${buttons.join('')}</div>`:''}
    </article>`;
}
function carePanel(db,o,staff){
    if(o.channel!=='online'||o.status==='cancelled')return '';
    const received=receivedOrder(o),missing=missingOrder(o),ready=canTrack(o);
    const unread=unreadCount(o,staff);
    const decisions=[];
    let title=staff?'Hỗ trợ khách hàng':'Hỗ trợ đơn hàng';
    let hint=staff?'Trao đổi với khách về đơn này.':'Bạn có thể nhắn cho cửa hàng về đơn này.';
    if(received){
        title=staff?'Khách đã nhận hàng':'Bạn đã nhận hàng';
        hint=o.receipt.at+' · '+(staff?(o.paid?'Đã ghi nhận thu tiền.':'Chỉ xác nhận thu tiền khi đã nhận đủ tiền từ đơn vị giao hàng.'):'Bạn có thể đánh giá từng sản phẩm bên dưới.');
        if(staff&&o.status==='shipping')decisions.push('<button type="button" class="btn btn-pitch btn-sm" data-next="done"><i class="bi bi-wallet2"></i>Xác nhận thu tiền</button>');
        if(!staff&&!pendingReturn(o)&&o.items.some((x,i)=>remainingQty(o,i)>0))decisions.push(careBtn('requested','Yêu cầu trả hàng','arrow-return-left'));
    }else if(ready){
        title=missing?(staff?'Khách báo chưa nhận hàng':'Đã báo chưa nhận hàng'):(staff?'Chờ khách xác nhận':'Bạn đã nhận được hàng chưa?');
        hint=missing?(staff?'Kiểm tra với bên giao hàng và phản hồi cho khách qua chat.':'Cửa hàng đã nhận thông báo. Bạn có thể nhắn thêm hoặc xác nhận khi nhận được hàng.'):(staff?(o.paid?'Đã thu tiền. Khách chưa xác nhận đã nhận hàng.':'Đơn đang giao. Khách có thể xác nhận bên tài khoản của mình.'):'Xác nhận khi hàng đã đến tay bạn để đánh giá hoặc yêu cầu trả hàng.');
        if(!staff){
            decisions.push(careBtn('received','Đã nhận được hàng','check2-circle','pitch'));
            if(!missing)decisions.push(careBtn('missing','Chưa nhận được hàng','truck'));
        }
    }
    decisions.push(careBtn('chat',(staff?'Chat với khách':'Chat với cửa hàng')+(unread?' ('+unread+')':''),'chat-dots',unread?'pitch':'line'));
    const last=o.messages?.[o.messages.length-1];
    return `<section class="care-panel no-print ${missing?'problem':''}">
        <div class="care-heading"><span class="care-symbol"><i class="bi bi-${missing?'exclamation-circle':received?'box-seam':'truck'}"></i></span>
        <div><h3>${title}</h3><p>${escapeHtml(hint)}</p></div></div>
        <div class="care-actions">${decisions.join('')}</div>
        ${last?`<button type="button" class="last-message" data-care="chat"><b>${last.staff?'Cửa hàng':'Khách hàng'}</b> · ${escapeHtml(last.body)}</button>`:''}
        ${(o.returns||[]).map((r,i)=>i?`<details><summary>${returnNames[r.status]} · ${formatVND(r.amount)}</summary>${returnCard(o,r,staff)}</details>`:returnCard(o,r,staff)).join('')}
    </section>`;
}
function careContext(){
    salesAssert(care && care.tenant===getActiveTenantId()&&care.user===getCurrentUser()?.id&&care.staff===canManage('pos'),'Tài khoản hoặc cửa hàng đã thay đổi. Mở lại đơn để tiếp tục.');
    return orderAccess(getPitchData(),care.id).o;
}
function refreshInvoice(id){
    selectedOrder=id;
    if(!orderUI('orderRows').querySelector('[aria-pressed=true]')||['messages','attention'].includes(orderFilter))orderFilter='';
    orderPage();
}
function drawConversation(){
    const o=careContext(), box=orderUI('careMessages');
    box.innerHTML=(o.messages||[]).map(m=>`<div class="bubble ${care.staff===m.staff?'mine':''}">
        <small>${m.staff?'Cửa hàng':'Khách hàng'} · ${escapeHtml(m.at)}</small><div>${escapeHtml(m.body)}</div></div>`).join('')||
        '<div class="empty"><i class="bi bi-chat-dots"></i><span>Chưa có tin nhắn. Bắt đầu trao đổi về đơn này.</span></div>';
    box.scrollTop=box.scrollHeight;
}
const noteField=(label,required=true)=>`<label class="care-field">${label}<textarea id="careNote" class="form-control" rows="3" maxlength="1000" ${required?'required':''}></textarea></label>`;
function returnForm(o){
    return `<fieldset><legend>Chọn số lượng cần trả</legend>
        ${o.items.map((item,i)=>{
            const n=remainingQty(o,i);
            return n?`<label class="return-qty"><span>${itemLabel(item)}<small>Có thể trả tối đa ${n}</small></span><input type="number" data-line="${i}" class="form-control" min="0" max="${n}" value="0" required></label>`:'';
        }).join('')}</fieldset>
        <div class="care-total"><span>Dự kiến hoàn</span><strong id="returnQuote">0đ</strong></div>
        <small class="muted">Đã tính giảm giá và phân bổ voucher theo giá trị từng món.</small>
        <label class="care-field">Lý do trả hàng<select class="form-select" id="returnReason" required><option value="">Chọn lý do</option>${returnReasons.map(r=>`<option>${r}</option>`).join('')}</select></label>
        ${noteField('Mô tả thêm',false)}<small class="muted">Bắt buộc mô tả khi chọn “Lý do khác”.</small>`;
}
function quantities(){
    const vals={};
    for(const input of orderUI('careForm').querySelectorAll('[data-line]'))vals[input.dataset.line]=Number(input.value);
    return vals;
}
function refundForm(o,r){
    return `<div class="care-total">Số tiền hoàn<strong>${formatVND(r.amount)}</strong></div>
        <p>Chỉ tích những món còn bán được để nhập về lô gốc. Hàng lỗi hoặc chưa kiểm tra sẽ không tăng tồn bán.</p>
        ${r.lines.map(l=>{
            const item=o.items[l.index], ok=canRestockLine(getPitchData(),item,l);
            return `<label class="care-choice"><input type="checkbox" class="form-check-input" data-restock="${l.index}" ${ok?'':'disabled'}><span>${itemLabel(item)} × ${l.qty}<small>${ok?'Nhập lại kho bán':'Không thể nhập lại do thiếu lô phù hợp hoặc hàng hết hạn'}</small></span></label>`;
        }).join('')}
        <label class="care-choice"><input class="form-check-input" type="checkbox" id="inspected" required><span>Tôi đã nhận và kiểm tra đủ hàng trả, đồng ý ghi nhận hoàn tiền.</span></label>`;
}
function reviewForm(o,index){
    return `<strong>${itemLabel(o.items[index])}</strong><fieldset><legend>Trải nghiệm của bạn</legend>
        <div class="order-stars">${[1,2,3,4,5].map(n=>`<label><input type="radio" class="visually-hidden" value="${n}" name="rating" required aria-label="${n} sao"><i class="bi bi-star"></i></label>`).join('')}</div>
        <small class="muted" id="starHint">Chọn từ 1 đến 5 sao</small></fieldset>
        ${noteField('Nhận xét về sản phẩm')}
        <label class="care-choice"><input type="checkbox" class="form-check-input" id="anonymous"><span>Hiển thị ẩn danh</span></label>
        <small class="muted">Nhận xét sẽ hiển thị trên trang sản phẩm. Mỗi sản phẩm được đánh giá một lần trong đơn này.</small>`;
}

const forms={
    chat:['Trao đổi về đơn hàng','Gửi tin nhắn',()=>`<div class="chat-log" id="careMessages" role="log"></div>
        <label class="care-field">Tin nhắn<textarea rows="2" id="careNote" class="form-control" maxlength="1000" required placeholder="Nhập tin nhắn…"></textarea></label>
        <small class="muted">Tin nhắn được lưu trên trình duyệt này. Enter để gửi, Shift + Enter để xuống dòng.</small>`],
    received:['Xác nhận đã nhận hàng','Đã nhận hàng',()=>'<p>Bạn đã nhận được đơn hàng này? Sau khi xác nhận, bạn có thể đánh giá và yêu cầu trả hàng. Cửa hàng sẽ ghi nhận việc thu tiền riêng.</p>'],
    requested:['Yêu cầu trả hàng','Gửi yêu cầu',o=>returnForm(o)],
    withdrawn:['Rút yêu cầu trả hàng','Xác nhận rút',()=>'<p>Cửa hàng sẽ không xử lý yêu cầu này nữa. Bạn vẫn có thể gửi yêu cầu mới.</p>'],
    approved:['Duyệt trả hàng','Duyệt & gửi hướng dẫn',()=>noteField('Hướng dẫn gửi trả cho khách')],
    rejected:['Từ chối trả hàng','Gửi phản hồi',()=>noteField('Giải thích lý do cho khách')],
    refunded:['Kiểm tra hàng trả','Xác nhận hoàn tiền',refundForm],
    review:['Đánh giá sản phẩm','Gửi đánh giá',o=>reviewForm(o,care.index)]
};
orderUI('invoice').addEventListener('click',e=>{
    const b=e.target.closest('[data-care]');
    if(!b)return;
    try{
        const id=selectedOrder, staff=canManage('pos');
        let action=b.dataset.care;
        care={id,staff,user:getCurrentUser()?.id,tenant:getActiveTenantId(),index:Number(b.dataset.index),returnId:b.closest('[data-return]')?.dataset.return};
        careContext();
        if(action==='missing'){
            processOrderSupport(id,'missing');
            action='chat';
        }
        care.action=action;
        if(action==='chat'){
            processOrderSupport(id,'read');
            refreshInvoice(id);
        }
        const o=careContext(),[title,label,body]=forms[action];
        orderUI('careTitle').textContent=title;
        orderUI('careRef').textContent='#'+id;
        orderUI('careError').textContent='';
        orderUI('careSubmit').textContent=label;
        orderUI('careBody').innerHTML=body(o,pendingReturn(o));
        if(action==='chat')drawConversation();
        const notices = document.getElementById('openPitchToastContainer');
        if (notices) notices.textContent = '';
        careModal.show();
    }catch(err){showToast(err.message,'warning');}
});
orderUI('careDialog').addEventListener('shown.bs.modal',()=>{
    if(care?.action==='chat'){drawConversation();orderUI('careNote').focus();}
});
orderUI('careDialog').addEventListener('hidden.bs.modal',()=>{care=null;orderUI('careBody').innerHTML='';});
orderUI('careForm').oninput=e=>{
    orderUI('careError').textContent='';
    if(e.target.matches('[data-line]')){
        try{orderUI('returnQuote').textContent=formatVND(quoteReturn(getPitchData(),careContext(),quantities()).amount);}
        catch(err){orderUI('returnQuote').textContent='—';orderUI('careError').textContent=err.message;}
    }
    if(e.target.name==='rating'){
        const rating=Number(e.target.value);
        for(const el of orderUI('careBody').querySelectorAll('[name=rating]'))el.nextElementSibling.className=Number(el.value)<=rating?'bi bi-star-fill':'bi bi-star';
        orderUI('starHint').textContent=rating+' sao · '+['Rất tệ','Chưa hài lòng','Bình thường','Hài lòng','Rất hài lòng'][rating-1];
    }
};
orderUI('careForm').onkeydown=e=>{
    if(care?.action==='chat'&&e.target.id==='careNote'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
        e.preventDefault();
        orderUI('careSubmit').click();
    }
};
orderUI('careForm').onsubmit=e=>{
    e.preventDefault();
    try{
        careContext();
        const {id,action,index,returnId}=care;
        processOrderSupport(id,action,{index,returnId,text:orderUI('careNote')?.value,reason:orderUI('returnReason')?.value,
            quantities:quantities(),rating:Number(e.target.elements.rating?.value),anonymous:orderUI('anonymous')?.checked,
            inspected:orderUI('inspected')?.checked,restock:[...e.target.querySelectorAll('[data-restock]:checked')].map(x=>Number(x.dataset.restock))});
        refreshInvoice(id);
        if(action==='chat'){
            drawConversation();
            orderUI('careNote').value='';
            orderUI('careNote').focus();
        }else{
            careModal.hide();
            showToast(action==='review'?'Đã đăng đánh giá trên trang sản phẩm.':serviceHistory[action],'success');
        }
    }catch(err){orderUI('careError').textContent=err.message;}
};
window.onAuthStateChanged=()=>{
    if(care)careModal.hide();
    orderFilter='';orderUI('orderQuery').value='';orderPage();
};
window.addEventListener('openpitch:store-updated',()=>{
    if(care?.action==='chat'){
        try{careContext();processOrderSupport(care.id,'read');drawConversation();}
        catch{careModal.hide();}
    }else if(care){careModal.hide();showToast('Dữ liệu đã thay đổi. Mở lại thao tác để kiểm tra.','info');}
    orderPage();
});
orderPage();
if(location.search && selectedOrder && innerWidth<992)orderUI('invoice').scrollIntoView();

