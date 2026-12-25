// Hậu mãi theo mã đơn. Không tạo thêm giao dịch bán khi khách xác nhận nhận hàng.
const returnReasons = ['Sai sản phẩm hoặc kích cỡ','Sản phẩm bị lỗi, hư hỏng','Không đúng mô tả','Không vừa kích cỡ','Giao thiếu phụ kiện','Lý do khác'];
const returnNames = {requested:'Chờ duyệt trả hàng',approved:'Chờ cửa hàng nhận lại',rejected:'Từ chối trả hàng',refunded:'Đã hoàn tiền',withdrawn:'Đã rút yêu cầu'};
const serviceHistory = {received:'Khách đã nhận hàng',missing:'Khách báo chưa nhận hàng',requested:'Khách yêu cầu trả hàng',approved:'Đã duyệt trả hàng',rejected:'Đã từ chối trả hàng',refunded:'Đã nhận lại và hoàn tiền',withdrawn:'Khách rút yêu cầu'};
const pendingReturn = o => (o.returns||[]).find(r=>['requested','approved'].includes(r.status));
const unreadCount = (o,staff) => o.status==='cancelled'?0:(o.messages||[]).filter(m=>!m.read && m.staff!==staff).length;
const receivedOrder = o => o.receipt?.status==='received';
const missingOrder = o => o.receipt?.status==='missing';
const canTrack = o => o.channel==='online' && ['shipping','done'].includes(o.status||'done');
const refundedCount = (o,index) => (o.returns||[]).filter(r=>r.status==='refunded')
    .reduce((sum,r)=>sum+(r.lines.find(l=>l.index===index)?.qty||0),0);
const remainingQty = (o,index) => Number(o.items[index].qty)-refundedCount(o,index);

function orderAccess(db,id){
    const user=getCurrentUser(),staff=canManage('pos');
    const o=[...(db.webOrders||[]),...db.posOrders].find(x=>x.id===id);
    salesAssert(user && o && o.channel==='online' && orderVisible(o,user) && o.status!=='cancelled','Không thể thao tác trên đơn này.');
    return {o,user,staff};
}

// Tách số lượng trả theo đúng các lô đã xuất. Dòng hàng cũ thiếu thông tin lô không tự nhập lại.
function returnLots(item,skip,qty){
    const lots=[];
    for(const lot of item.lots||[]){
        const offset=Math.min(skip,lot.qty);
        skip-=offset;
        const take=Math.min(qty,lot.qty-offset);
        if(take>0)lots.push({...lot,qty:take});
        qty-=take;
        if(!qty)break;
    }
    return qty?[]:lots;
}
function canRestockLine(db,item,line){
    const p=db.products.find(x=>x.id===item.productId);
    return !!p && (!item.size||p.sizes?.includes(item.size)) && !!line.lots.length && line.lots.every(lot=>{
        if(!lot.lotId||isLotExpired(lot))return false;
        const old=p.lots?.find(x=>x.lotId===lot.lotId);
        return !old||((old.size||'')===(lot.size||'') && Number(old.costPrice)===Number(lot.costPrice) && (old.expiryDate||'')===(lot.expiryDate||''));
    });
}
// Phân bổ voucher theo giá khách đã mua. Lấy chênh lệch lũy kế để phần lẻ không bị hoàn hai lần.
function quoteReturn(db,o,quantities){
    const t=getPosOrderTotal(db,o), base=t.grossTotal-t.productDiscount;
    const paidThrough=value=>base?Math.round(value/base*t.saleTotal):0;
    let prefix=0;
    const lines=[];
    o.items.forEach((item,index)=>{
        const qty=Number(quantities[index]??0), prior=refundedCount(o,index);
        salesAssert(Number.isSafeInteger(qty)&&qty>=0&&qty<=remainingQty(o,index),'Kiểm tra lại số lượng trả.');
        const unit=Number(item.unitPrice);
        if(qty){
            const amount=paidThrough(prefix+(prior+qty)*unit)-paidThrough(prefix+prior*unit);
            const lots=returnLots(item,prior,qty);
            const cost=lots.reduce((s,l)=>s+l.qty*Number(l.costPrice||0),0);
            lines.push({index,qty,lots,amount,cost});
        }
        prefix+=item.qty*unit;
    });
    return {lines,amount:lines.reduce((s,x)=>s+x.amount,0)};
}
function processOrderSupport(id,action,input={}){
    const db=salesCopy(), {o,user,staff}=orderAccess(db,id);
    const at=formatDateTimeVN(), text=String(input.text||'').trim();
    const event=(state,reason='')=>(o.history=o.history||[]).push({state,reason,at});
    const message=body=>(o.messages=o.messages||[]).push({staff,body,at,read:false});
    const active=pendingReturn(o);
    salesAssert(text.length<=1000,'Nội dung quá dài.');
    if(action==='read'){
        if(!unreadCount(o,staff))return;
        for(const m of o.messages)if(m.staff!==staff)m.read=true;
    }else if(action==='chat'){
        salesAssert(text,'Hãy nhập tin nhắn.');
        message(text);
    }else{
        salesAssert(canTrack(o),'Chỉ thao tác khi đơn đang giao hoặc đã giao.');
        if(action==='received'||action==='missing'){
            salesAssert(!staff&&!receivedOrder(o)&&!(action==='missing'&&missingOrder(o)),'Trạng thái nhận hàng đã thay đổi.');
            const wasMissing=missingOrder(o);
            o.receipt={status:action,at};
            event(action);
            if(action==='missing')message('Mình chưa nhận được hàng. Cửa hàng kiểm tra giúp mình tình trạng giao đơn này nhé.');
            if(wasMissing)message('Mình đã nhận được hàng rồi. Cảm ơn cửa hàng!');
        }else{
            salesAssert(receivedOrder(o),'Khách chưa xác nhận nhận hàng.');
            if(action==='review'){
                const item=o.items[input.index],p=db.products.find(x=>x.id===item?.productId);
                salesAssert(!staff&&p&&isShopProduct(p)&&findReviewOrder(db,p,id),'Sản phẩm đã được đánh giá hoặc không thuộc đơn của bạn.');
                salesAssert(text && Number.isInteger(input.rating)&&input.rating>=1&&input.rating<=5,'Chọn số sao và viết nhận xét.');
                (p.reviews=p.reviews||[]).unshift({id:genId('RV'),orderId:id,author:input.anonymous?'Người dùng ẩn danh':user.fullName,
                    isAnonymous:!!input.anonymous,rating:input.rating,comment:text,size:item.size||'',channel:'online',createdAt:at,timestamp:new Date().toISOString()});
            }else if(action==='requested'){
                salesAssert(!staff&&!active&&returnReasons.includes(input.reason),'Kiểm tra lý do hoặc yêu cầu đang mở.');
                salesAssert(input.reason!==returnReasons[returnReasons.length-1]||text,'Vui lòng ghi lý do trả hàng.');
                const quote=quoteReturn(db,o,input.quantities||[]);
                salesAssert(quote.lines.length,'Chọn ít nhất một sản phẩm muốn trả.');
                (o.returns=o.returns||[]).unshift({id:genId('TH'),status:action,at,reason:input.reason,note:text,...quote});
                event(action,input.reason);
            }else{
                salesAssert(active&&active.id===input.returnId,'Yêu cầu này đã thay đổi hoặc đã xử lý.');
                if(action==='withdrawn'){
                    salesAssert(!staff&&active.status==='requested','Không thể rút yêu cầu này.');
                }else{
                    salesAssert(staff,'Chỉ cửa hàng được xử lý yêu cầu.');
                    if(action==='approved'){
                        salesAssert(active.status==='requested'&&text,'Nhập hướng dẫn gửi trả hàng cho khách.');
                        active.instructions=text;
                    }else if(action==='rejected'){
                        salesAssert(text,'Cần ghi lý do từ chối.');
                        active.refusal=text;
                    }else if(action==='refunded'){
                        salesAssert(active.status==='approved'&&o.paid&&(o.status||'done')==='done','Hãy xác nhận đã thu tiền trước khi hoàn.');
                        salesAssert(input.inspected===true,'Cần xác nhận đã nhận và kiểm tra hàng.');
                        salesAssert(active.amount<=getPosOrderTotal(db,o).total,'Tiền hoàn vượt số tiền còn lại của đơn.');
                        for(const line of active.lines){
                            const item=o.items[line.index];
                            line.restock=!!input.restock?.includes(line.index);
                            if(!line.restock)continue;
                            salesAssert(canRestockLine(db,item,line),'Lô không còn phù hợp. Bỏ chọn nhập lại kho bán.');
                            const p=db.products.find(x=>x.id===item.productId);
                            ensureProductLots(p);
                            for(const lot of line.lots){
                                const old=p.lots.find(x=>x.lotId===lot.lotId);
                                if(old)old.qty=Number(old.qty)+lot.qty;
                                else p.lots.push({...lot});
                            }
                            syncProductFromLots(p);
                            db.inventoryLogs.unshift(lineLog(o,{...item,qty:line.qty,lots:line.lots,lineCost:line.cost},'RETURN','Nhận lại hàng trả'));
                        }
                        active.refundDate=getTodayISO();
                    }else throw Error('Thao tác không hợp lệ.');
                    active.handler=user.fullName;
                }
                active.status=action;
                active.updated=at;
                event(action,action==='refunded'?formatVND(active.amount):'');
            }
        }
    }
    commitSales(db);
}

