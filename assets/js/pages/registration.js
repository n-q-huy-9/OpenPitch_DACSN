// Phí được giữ khi gửi đơn. Chỉ đơn được duyệt mới ghi nhận vào báo cáo.
const entryDialog = new bootstrap.Modal(cup('entryDialog'));
const entryLabels = {waiting:'Chờ duyệt', accepted:'Đã tham gia', declined:'Đã từ chối', cancelled:'Đã rút', removed:'Đã hủy suất'};
const entryOpen = t => t.status==='Đang đăng ký' && Number.isSafeInteger(t.entryFee) && t.entryFee>0;
const liveEntry = r => ['waiting','accepted'].includes(r.state);
const entryKey = s => opNormalize(s.trim().replace(/\s+/g,' '));
const entryContext = () => JSON.stringify([getActiveTenantId(),getCurrentUser()?.id,getPitchData().tournaments.name,getPitchData().tournaments.entryFee]);
let entrySnapshot;
function renderEntries(t) {
    const host=cup('entryPanel'), u=getCurrentUser(), admin=managed();
    const rows=(t.entries||[]).filter(r=>admin || (u && r.userId===u.id));
    const waiting=rows.filter(r=>r.state==='waiting'), accepted=rows.filter(r=>r.state==='accepted');
    const opened=entryOpen(t), active=rows.some(liveEntry);
    const price=t.entryFee?formatVND(t.entryFee)+' / đội':'Chưa thiết lập lệ phí';
    const hint=opened?'Đang nhận đội.':admin?'Chọn “Đang đăng ký” và đặt phí trong thông tin giải.':'Chưa mở đăng ký.';
    const action=(key,label,cls='line')=>`<button type="button" class="btn btn-sm btn-${cls}" data-entry="${key}">${label}</button>`;
    const controls=admin?action('config','Thiết lập lệ phí')+(rows.length?action('csv','Xuất CSV'):''):
        opened&&!active&&(!u||u.roleCode==='customer')?action('join',u?'Đăng ký đội':'Đăng nhập để đăng ký','pitch'):'';
    const card=r=>`<article data-request="${escapeHtml(r.id)}">
        <div><strong>${escapeHtml(r.name)}</strong> <span class="tag ${r.state==='waiting'?'warn':r.state==='accepted'?'ok':''}">${entryLabels[r.state]}</span>
        <small>${escapeHtml(r.captain)} · ${escapeHtml(r.phone)} · ${escapeHtml(r.at)}</small>
        <small>${escapeHtml(r.id)} · ${r.state==='waiting'?'Đã tạm thu':r.state==='accepted'?'Đã thu':'Đã hoàn'} ${formatVND(r.fee)}${r.updated?' · '+escapeHtml(r.updated):''}</small>
        ${r.reason?'<small>'+escapeHtml(r.reason)+'</small>':''}</div>
        <div class="actions">${r.state==='waiting'?(admin?action('accept','Duyệt đội','pitch')+action('decline','Từ chối','line-bad'):action('cancel','Rút đăng ký')):''}</div>
    </article>`;
    host.innerHTML=`<div class="entry-top"><div class="entry-heading"><i class="bi bi-shield-check"></i><div>
        <strong>${admin?'Đăng ký dự giải':'Tham gia giải đấu'} · ${price}</strong><small>${hint}</small>
        </div></div><div class="actions">${controls}</div></div>
        ${admin&&rows.length?`<details ${waiting.length?'open':''}><summary>${waiting.length} chờ duyệt · ${accepted.length} đã duyệt · Thực thu ${formatVND(accepted.reduce((s,r)=>s+r.fee,0))}</summary>
        ${[...waiting,...rows.filter(r=>r.state!=='waiting')].map(card).join('')}</details>`:rows.map(card).join('')}`;
}
function submitEntry(form){
    const user=getCurrentUser(), db=salesCopy(), t=db.tournaments;
    salesAssert(user?.roleCode==='customer' && entryOpen(t) && entrySnapshot===entryContext(),'Giải, tài khoản hoặc phí đã đổi. Hãy mở lại đăng ký.');
    const name=form.teamName.value.trim(), captain=form.captain.value.trim(), phone=form.phone.value.trim().replace(/[\s.-]/g,'');
    salesAssert(name&&captain&&/^(0|\+84)\d{9}$/.test(phone),'Nhập tên đội, đội trưởng và số điện thoại Việt Nam hợp lệ.');
    salesAssert(form.consent.checked,'Hãy xác nhận lệ phí.');
    const rows=t.entries=t.entries||[];
    salesAssert(!rows.some(r=>liveEntry(r)&&r.userId===user.id),'Bạn đã đăng ký đội cho giải này.');
    salesAssert(![...t.teams,...rows.filter(liveEntry)].some(x=>entryKey(x.name)===entryKey(name)),'Tên đội đã được đăng ký.');
    rows.unshift({id:genId('DK'),name,captain,phone,userId:user.id,at:formatDateTimeVN(),fee:t.entryFee,state:'waiting'});
    commitSales(db);
}
cup('entryForm').onsubmit=e=>{
    e.preventDefault();
    try{
        submitEntry(e.target);
        entryDialog.hide();
        renderEntries(getPitchData().tournaments);
        showToast('Đã gửi đăng ký. Đội đang chờ duyệt.','success');
    }catch(err){cup('entryError').textContent=err.message;}
};
function resolveEntry(id,action,reason=''){
    const db=salesCopy(), t=db.tournaments, user=getCurrentUser();
    const r=t.entries?.find(x=>x.id===id);
    salesAssert(r?.state==='waiting'&&user,'Đơn đã xử lý hoặc không tồn tại.');
    if(action==='cancel'){
        salesAssert(user.roleCode==='customer'&&user.id===r.userId,'Bạn không thể rút đơn của đội khác.');
        r.state='cancelled';
    }else{
        salesAssert(managed(),'Chỉ ban tổ chức được duyệt đội.');
        if(action==='accept'){
            salesAssert(entryOpen(t)&&!t.teams.some(x=>entryKey(x.name)===entryKey(r.name)),'Giải đang đóng hoặc trùng tên đội.');
            const group=t.format==='group_knockout'?leastPopulated(letters.slice(0,t.groupCount),t.teams.map(x=>x.group)):'Chung';
            r.teamId=genId('T');
            t.teams.push({id:r.teamId,name:r.name,captain:r.captain,phone:r.phone,seed:t.teams.length+1,group});
            r.state='accepted';
            r.paidDate=getTodayISO();
        }else{
            salesAssert(action==='decline'&&reason.trim(),'Cần ghi lý do từ chối.');
            r.reason=reason.trim();
            r.state='declined';
        }
    }
    r.updated=formatDateTimeVN();
    commitSales(db);
}
cup('entryPanel').onclick=async e=>{
    const btn=e.target.closest('[data-entry]');
    if(!btn)return;
    const action=btn.dataset.entry, t=getPitchData().tournaments, u=getCurrentUser();
    if(action==='config'&&managed())return openConfigModal();
    if(action==='csv'&&managed())return exportTable('Le-phi-giai',[
        ['Mã','Đội','Ngày gửi','Trạng thái','Lệ phí','Thực thu','Ngày duyệt','Ngày cập nhật'],
        ...t.entries.map(r=>[r.id,r.name,r.at,entryLabels[r.state],r.fee,r.state==='accepted'?r.fee:0,r.paidDate||'',r.updated||''])]);
    if(action==='join'){
        if(!u)return openQuickLoginModal();
        if(!entryOpen(t)||u.roleCode!=='customer')return;
        entrySnapshot=entryContext();
        const f=cup('entryForm');f.reset();
        f.captain.value=u.fullName||'';f.phone.value=u.phone||'';
        cup('entryAmount').textContent=formatVND(t.entryFee);
        cup('entryError').textContent='';
        return entryDialog.show();
    }
    const id=btn.closest('[data-request]')?.dataset.request,r=t.entries?.find(x=>x.id===id);
    if(!r)return;
    const ctx=entryContext(), accept=action==='accept', title=btn.textContent+' · '+r.name;
    const message=accept?'Xác nhận đã thu '+formatVND(r.fee)+' và thêm đội vào danh sách? Cần cập nhật lịch sau khi chốt đội.':'Hoàn lại '+formatVND(r.fee)+'.';
    let reason='';
    if(action==='decline'){
        reason=await opPrompt({title,message:message+' Nhập lý do từ chối.'});
        if(reason==null)return;
    }else if(!await opConfirm({title,message,confirmText:btn.textContent}))return;
    try{
        salesAssert(ctx===entryContext(),'Dữ liệu đã thay đổi, vui lòng kiểm tra lại.');
        resolveEntry(id,action,reason);
        if(managed()){cup('teamQuery').value='';cup('groupFilter').value='';}
        renderAll();
        showToast(accept?'Đã duyệt đội. Cập nhật lịch khi chốt danh sách.':'Đã ghi nhận hoàn phí.','success');
    }catch(err){showToast(err.message,'warning');}
};
window.addEventListener('openpitch:store-updated',()=>renderAll());
