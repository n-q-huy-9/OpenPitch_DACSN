// Phương án chia bảng tách biệt với lịch đã công bố.
const cup = id => document.getElementById(id);
const drawDialog = new bootstrap.Modal(cup('drawPreview'));
const teamEditor = new bootstrap.Modal(cup('addTeamModal'));
const letters = ['A','B','C','D'];
let plan = null, preview = null, editing = null, board = true;
const managed = () => canManage('tournaments');
const standingsMode = () => plan.format==='group_knockout';
const chosenGroups = () => standingsMode() ? letters.slice(0,plan.count) : [];
const teamsNow = () => getPitchData().tournaments.teams;
const gameCount = n => n*(n-1)/2;
function leastPopulated(groups,picks){
    return groups.reduce((a,b)=>picks.filter(g=>g===b).length<picks.filter(g=>g===a).length?b:a);
}
function resetPlan(){
    plan=null;
    loadPlan(getPitchData().tournaments);
}
function loadPlan(t){
    const key=getActiveTenantId();
    if(!plan || plan.key!==key){
        plan={key, format:t.format, count:Math.max(2,Math.min(4,Number(t.groupCount)||2)), picks:new Map()};
        cup('teamQuery').value='';
        cup('groupFilter').value='';
        board=true;
    }
    const groups=letters.slice(0,plan.count);
    const picks=new Map();
    for(const team of t.teams){
        const g=plan.picks.get(team.id) || team.group;
        if(groups.includes(g))picks.set(team.id,g);
    }
    for(const team of t.teams)if(!picks.has(team.id))picks.set(team.id,leastPopulated(groups,[...picks.values()]));
    plan.picks=picks;
    cup('formatSelect').value=plan.format;
    const old=cup('groupFilter').value;
    cup('groupFilter').innerHTML='<option value="">Tất cả bảng</option>'+groups.map(g=>`<option value="${g}">Bảng ${g}</option>`).join('');
    if(groups.includes(old))cup('groupFilter').value=old;
    ['groupCountWrapper','groupFilter','teamViews'].forEach(id=>cup(id).hidden=!standingsMode());
    for(const btn of cup('groupCountSelect').children) btn.setAttribute('aria-pressed',String(Number(btn.value)===plan.count));
    renderPlan();
}
function updateFormatUI(){
    plan.format=cup('formatSelect').value;
    loadPlan(getPitchData().tournaments);
}
cup('groupCountSelect').onclick=e=>{
    const btn=e.target.closest('button');
    if(!btn||plan.count===Number(btn.value))return;
    plan.count=Number(btn.value);
    plan.picks=new Map(teamsNow().map((x,i)=>[x.id,letters[i%plan.count]]));
    cup('groupFilter').value='';
    updateFormatUI();
};
function planChanged(t){
    return plan.format!==t.format || (standingsMode() && (plan.count!==Number(t.groupCount)||t.teams.some(x=>plan.picks.get(x.id)!==x.group)));
}
function renderPlan(){
    const t=getPitchData().tournaments, n=t.teams.length, groups=chosenGroups();
    const counts=groups.map(g=>t.teams.filter(x=>plan.picks.get(x.id)===g).length);
    const required=groups.length?2*groups.length:2;
    const ko=plan.format==='knockout';
    const matches=groups.length?counts.reduce((s,x)=>s+gameCount(x),0):ko?Math.max(n-1,0):gameCount(n);
    const invalid=counts.filter(x=>x<2).length;
    cup('drawNumbers').textContent=n+' đội  ·  '+matches+(groups.length?' trận vòng bảng':' trận dự kiến');
    const note=n<required?'Thêm '+(required-n)+' đội để tạo lịch.':invalid?'Mỗi bảng cần ít nhất 2 đội. Chuyển đội hoặc bốc thăm lại.':
        groups.length?`Hai đội đầu mỗi bảng đi tiếp. Vòng loại trực tiếp có ${groups.length*2-1} trận.`:
        ko?'Đội thắng đi tiếp. Trận hòa được phân định bằng luân lưu.':'Mỗi đội gặp các đội còn lại một lần. Đội đứng đầu vô địch.';
    cup('drawInfo').innerHTML=`<div class="cup-rule ${invalid||n<required?'cup-alert':''}"><i class="bi bi-info-circle"></i><span>${note}</span></div>`;
    cup('drawRandom').disabled=n<required;
    cup('drawManual').disabled=n<required||!!invalid;
    cup('drawManual').innerHTML='<i class="bi bi-calendar3"></i>'+(groups.length?'Tạo lịch theo bảng':'Tạo lịch theo thứ tự');
    cup('draftState').hidden=!planChanged(t);
    renderRoster();
}
function filteredTeams(){
    const q=opNormalize(cup('teamQuery').value);
    const group=standingsMode()?cup('groupFilter').value:'';
    return teamsNow().filter(x=>(!group||plan.picks.get(x.id)===group)&&opNormalize([x.name,x.captain,x.phone].join(' ')).includes(q));
}
function teamMark(team){
    const hue=teamHue(team.name);
    return `<span class="club-mark" style="--h:${hue}" aria-hidden="true">${escapeHtml(teamInitials(team.name))}</span>`;
}
function teamRow(x,compact){
    const id=escapeHtml(x.id), name=escapeHtml(x.name), group=plan.picks.get(x.id);
    const groups=chosenGroups();
    const captain=escapeHtml(x.captain||'Chưa cập nhật');
    return `<div class="club-row">
        ${teamMark(x)}<div class="club-text"><strong>${name}</strong>${compact?`<small>${captain}</small>`:''}</div>
        ${compact?'':`<div class="club-contact">${captain}<small>${escapeHtml(x.phone)}</small></div>`}
        ${groups.length?`<select aria-label="Bảng của ${name}" class="club-select form-select" data-id="${id}" data-group="${group}">${groups.map(g=>`<option value="${g}" ${group===g?'selected':''}>${compact?'':'Bảng '}${g}</option>`).join('')}</select>`:''}
        <button class="club-action" data-edit="${id}" title="Sửa đội" aria-label="Sửa ${name}"><i class="bi bi-pencil"></i></button>
        ${compact?'':`<button class="club-action remove" data-remove="${id}" title="Xóa đội" aria-label="Xóa ${name}"><i class="bi bi-trash3"></i></button>`}
    </div>`;
}
function renderRoster(){
    const teams=teamsNow(), shown=filteredTeams(), groups=chosenGroups();
    const box=cup('teamSetupBody'), compact=board&&groups.length;
    cup('teamListCount').textContent=shown.length===teams.length?teams.length:shown.length+'/'+teams.length;
    cup('teamExport').disabled=!shown.length;
    cup('boardBtn').setAttribute('aria-pressed',String(board));
    cup('listBtn').setAttribute('aria-pressed',String(!board));
    const state=getPitchData().tournaments;
    const pending=missingFixtures(state);
    cup('rosterNotice').hidden=!pending;
    cup('rosterNotice').textContent=pending?'Danh sách đội đã thay đổi. Hãy xem trước lịch mới để cập nhật các cặp đấu.':'';
    box.className=compact?'club-grid':'club-list'+(groups.length?'':' no-groups');
    if(!shown.length){
        box.innerHTML=`<div class="empty"><i class="bi bi-people"></i><strong>${teams.length?'Không tìm thấy đội phù hợp':'Chưa có đội đăng ký'}</strong><button class="btn btn-line btn-sm" onclick="${teams.length?'clearTeamFilters()':'openTeamEditor()'}">${teams.length?'Xóa bộ lọc':'Thêm đội'}</button></div>`;
    }else if(compact){
        box.innerHTML=groups.map(g=>{
            const rows=shown.filter(x=>plan.picks.get(x.id)===g);
            const n=teams.filter(x=>plan.picks.get(x.id)===g).length;
            if((cup('groupFilter').value&&cup('groupFilter').value!==g)||(!rows.length&&cup('teamQuery').value.trim()))return '';
            return `<section class="pool" data-pool="${g}"><h3><b>${g}</b>Bảng ${g}<small>${n} đội · ${gameCount(n)} trận</small></h3>
            ${rows.map(x=>teamRow(x,true)).join('')||'<p class="small muted p-3">Chưa có đội trong bảng này</p>'}</section>`;
        }).join('');
    }else{
        box.innerHTML=`<div class="club-head"><span>Đội bóng</span><span>Đội trưởng</span>${groups.length?'<span>Bảng</span>':''}<span>Thao tác</span></div>`+shown.map(x=>teamRow(x,false)).join('');
    }
}
function missingFixtures(t){
    if(t.format==='knockout')return t.bracket.rounds.length>0&&t.teams.some(x=>!t.bracket.rounds[0].some(m=>[m.teamAId,m.teamBId].includes(x.id)));
    if(!t.groupMatches.length)return false;
    const counts=Array.from({length:Number(t.groupCount)},(_,i)=>t.teams.filter(x=>x.group===letters[i]).length);
    return t.format==='round_robin'?gameCount(t.teams.length)!==t.groupMatches.length:
        counts.some(n=>n<2)||counts.reduce((s,n)=>s+gameCount(n),0)!==t.groupMatches.length;
}
function clearTeamFilters(){
    cup('teamQuery').value='';cup('groupFilter').value='';renderRoster();
}
cup('teamQuery').oninput=renderRoster;
cup('groupFilter').onchange=renderRoster;
cup('boardBtn').onclick=()=>{board=true;renderRoster();};
cup('listBtn').onclick=()=>{board=false;renderRoster();};
cup('teamSetupBody').onchange=e=>{
    if(!managed()||!e.target.matches('select')||!chosenGroups().includes(e.target.value))return;
    const id=e.target.dataset.id;
    plan.picks.set(id,e.target.value);
    renderPlan();
    const target=[...cup('teamSetupBody').querySelectorAll('select')].find(x=>x.dataset.id===id);
    if(target)target.focus({preventScroll:true});
    else cup('groupFilter').focus({preventScroll:true});
};
cup('teamSetupBody').onclick=e=>{
    const b=e.target.closest('button');
    if(b?.dataset.edit)openTeamEditor(b.dataset.edit);
    if(b?.dataset.remove)deleteTeam(b.dataset.remove);
};
cup('teamExport').onclick=()=>{
    if(!managed())return;
    const rows=filteredTeams().map(x=>[x.name,x.captain,x.phone,standingsMode()?plan.picks.get(x.id):'']);
    exportTable('Danh-sach-doi'+(planChanged(getPitchData().tournaments)?'-nhap':''),[['Đội bóng','Đội trưởng','Điện thoại','Bảng'],...rows]);
};
function openTeamEditor(id=null){
    if(!managed())return;
    const x=teamsNow().find(t=>t.id===id);
    editing=x?.id||null;
    cup('addTeamTitle').textContent=x?'Thông tin đội bóng':'Thêm đội';
    cup('newTeamName').value=x?.name||'';
    cup('newTeamCaptain').value=x?.captain||'';
    cup('newTeamPhone').value=x?.phone||'';
    cup('saveTeamBtn').textContent=x?'Lưu thay đổi':'Thêm đội';
    cup('removeTeamBtn').hidden=!x;
    teamEditor.show();
}
cup('removeTeamBtn').onclick=()=>{
    const id=editing;
    cup('addTeamModal').addEventListener('hidden.bs.modal',()=>deleteTeam(id),{once:true});
    teamEditor.hide();
};
function addTeam(event){
    event.preventDefault();
    if(!managed())return;
    const db=salesCopy(), t=db.tournaments;
    const name=cup('newTeamName').value.trim(), captain=cup('newTeamCaptain').value.trim(), phone=cup('newTeamPhone').value.trim();
    if(!name||!captain||!phone)return showToast('Nhập đủ thông tin đội bóng.','warning');
    if(t.teams.some(x=>x.id!==editing&&opNormalize(x.name)===opNormalize(name)))return showToast('Tên đội đã tồn tại.','warning');
    if(t.entries?.some(r=>r.state==='waiting'&&entryKey(r.name)===entryKey(name)))return showToast('Đội đang chờ duyệt đăng ký.','warning');
    const team=t.teams.find(x=>x.id===editing);
    const entry=t.entries?.find(r=>r.teamId===editing&&r.state==='accepted');
    if(entry)Object.assign(entry,{name,captain,phone});
    if(team){
        for(const list of Object.values(t.awards))for(const entry of list)if(entry.team===team.name)entry.team=name;
        Object.assign(team,{name,captain,phone});
    }else{
        const group=t.format==='group_knockout'?leastPopulated(letters.slice(0,t.groupCount),t.teams.map(x=>x.group)):'Chung';
        t.teams.push({id:genId('T'),name,captain,phone,group,seed:t.teams.length+1});
    }
    if(!savePitchData(db))return;
    teamEditor.hide();
    cup('teamQuery').value='';cup('groupFilter').value='';
    renderAll();
    showToast(team?'Đã cập nhật đội bóng.':'Đã thêm đội bóng.','success');
}

function runDraw(mode){
    if(!managed())return;
    const t=getPitchData().tournaments;
    const {format,count}=plan;
    const source=t.teams;
    const groups=format==='group_knockout'?letters.slice(0,count):[], random=mode==='random';
    if(source.length<Math.max(2,groups.length*2))return showToast('Chưa đủ đội để tạo lịch.','warning');
    const teams=(random?shuffleArray(source):source).map((x,i)=>({...x,
        group:groups.length?(random?groups[i%groups.length]:plan.picks.get(x.id)):'Chung'}));
    const ko=format==='knockout';
    const pools=(groups.length?groups:['Chung']).map(g=>({g,teams:teams.filter(x=>x.group===g)}));
    if(pools.some(pool=>pool.teams.length<2))return showToast('Mỗi bảng cần ít nhất hai đội.','warning');
    const keepBracket=!random && format===t.format && t.bracket.rounds.length>0 &&
        !missingFixtures(t) && !planChanged(t) && (ko||t.groupMatches.every(m=>m.played));
    const bracket=keepBracket?t.bracket:buildKnockoutBracket(ko?teams.map(x=>x.id):[]);
    const groupMatches=ko?[]:pools.flatMap(pool=>generateRoundRobinMatches(pool.teams,pool.g));
    // Khi lập lại lịch thủ công, giữ nguyên cặp đấu cùng bảng, kể cả thứ tự sân nhà và sân khách.
    let kept=0;
    if(!random&&t.format===format){
        const key=m=>JSON.stringify([m.group,...[m.teamAId,m.teamBId].sort()]);
        const old=new Map(t.groupMatches.map(m=>[key(m),m]));
        for(const m of groupMatches){
            const before=old.get(key(m));
            if(!before)continue;
            Object.assign(m,before,{round:m.round});
            if(m.played)kept++;
        }
    }
    const oldScores=t.bracket.rounds.flat().filter(m=>!m.isBye&&m.scoreA!=null).length;
    if(keepBracket)kept+=oldScores;
    const lost=t.groupMatches.filter(m=>m.played).length+oldScores-kept;
    const confirmRequired=lost>0;
    preview={key:plan.key,format,count,teams,bracket,groupMatches,lost,confirmRequired,base:JSON.stringify(t)};
    cup('previewTitle').textContent=random?'Kết quả bốc thăm dự kiến':'Xem trước lịch đấu';
    cup('previewMeta').textContent=teams.length+' đội · '+(ko?(teams.length-1)+' trận loại trực tiếp':groupMatches.length+(groups.length?' trận vòng bảng':' trận vòng tròn'));
    const line=x=>`<div>${teamMark(x)}${escapeHtml(x.name)}</div>`;
    const teamName=id=>id==='BYE'?'Miễn đấu':escapeHtml(teams.find(x=>x.id===id)?.name);
    const pair=m=>`<li>${m.round?escapeHtml(m.round)+' · ':''}${teamName(m.teamAId)} <b>–</b> ${teamName(m.teamBId)}${m.played||m.scoreA!=null?' ('+m.scoreA+'–'+m.scoreB+')':''}</li>`;
    cup('previewTeams').innerHTML=ko?`<h3>Vòng đầu</h3><ol>${bracket.rounds[0].map(pair).join('')}</ol>`:
        pools.map(pool=>`<section class="pool" data-pool="${pool.g}"><h3>${pool.g==='Chung'?'Vòng tròn':'Bảng '+pool.g}<small>${pool.teams.length} đội</small></h3>
        ${pool.teams.map(line).join('')}<details><summary>Xem ${gameCount(pool.teams.length)} trận</summary><ol>${groupMatches.filter(m=>m.group===pool.g).map(pair).join('')}</ol></details></section>`).join('');
    cup('previewTeams').className=groups.length?'club-grid':'';
    cup('shuffleAgain').hidden=!random;
    const warning=`Tôi đồng ý xóa ${lost} tỷ số cũ khi áp dụng lịch này.`;
    cup('previewWarning').innerHTML=`<div class="small muted">Lịch mới chỉ được lưu khi bạn xác nhận.${kept?' Giữ lại '+kept+' tỷ số.':''}${t.bracket.rounds.length&&!keepBracket?' Sơ đồ loại trực tiếp cũ sẽ được thay thế.':''}</div>`+
        (confirmRequired?`<label class="cup-alert mt-2"><input id="confirmLoss" type="checkbox" class="form-check-input me-2">${warning}</label>`:'');
    cup('acceptDraw').disabled=confirmRequired;
    if(confirmRequired)cup('confirmLoss').onchange=e=>cup('acceptDraw').disabled=!e.target.checked;
    if(!cup('drawPreview').classList.contains('show'))drawDialog.show();
    cup('drawPreview').querySelector('.modal-body').scrollTop=0;
}
cup('shuffleAgain').onclick=()=>{if(preview)runDraw('random');};
cup('drawPreview').addEventListener('hidden.bs.modal',()=>{preview=null;});
cup('acceptDraw').onclick=()=>{
    if(!preview||!managed()||preview.key!==getActiveTenantId()||(preview.confirmRequired&&!cup('confirmLoss')?.checked))return;
    const db=salesCopy();
    if(JSON.stringify(db.tournaments)!==preview.base)return showToast('Dữ liệu giải đã đổi. Hãy xem lại lịch.','warning');
    const {format,count,teams,bracket,groupMatches}=preview;
    Object.assign(db.tournaments,{format,groupCount:count,teams,bracket,groupMatches});
    if(!savePitchData(db))return;
    preview=null;plan=null;poolFilter='';
    drawDialog.hide();
    renderAll();
    cup('matchQuery').value='';cup('fixtureStatus').value='';
    if(groupMatches.length)filterFixtures();
    showTourTab(format==='knockout'?'#tab-bracket':'#tab-groups');
    showToast('Đã áp dụng lịch thi đấu.','success');
};

