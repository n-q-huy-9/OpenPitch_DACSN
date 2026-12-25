const configModal = new bootstrap.Modal(document.getElementById('configModal'));
const scoreModal = new bootstrap.Modal(document.getElementById('scoreModal'));
const rulesModal = new bootstrap.Modal(document.getElementById('rulesModal'));

const DEFAULT_CUSTOM_RULES =
    "• Thời gian thi đấu: 2 hiệp, mỗi hiệp 25 phút (nghỉ giữa hiệp 5 phút).\n" +
    "• Quy định thẻ phạt: 2 thẻ vàng nghỉ 1 trận kế tiếp; thẻ đỏ trực tiếp nghỉ 1 trận.\n" +
    "• Các đội có mặt trước giờ bóng lăn tối thiểu 15 phút để điểm danh.";

function ensureTournamentSchema(db) {
    const t = db.tournaments || {};
    if (!t.location) t.location = "Cụm sân bóng openPitch (Sân 7A)";
    if (!t.format) t.format = (t.teams && t.teams.length >= 7) ? "group_knockout" : "round_robin";
    if (!t.groupCount) t.groupCount = 2;
    if (!t.customRules) t.customRules = DEFAULT_CUSTOM_RULES;
    if (!t.teams) t.teams = [];
    t.teams.forEach((team, idx) => {
        if (!team.group) team.group = "A";
        if (!team.seed) team.seed = idx + 1;
    });

    if (!t.groupMatches) {
        t.groupMatches = generateRoundRobinMatches(t.teams, "Chung");
    }
    if (!t.bracket) {
        t.bracket = buildKnockoutBracket(t.teams.map(x => x.id));
    }
    if (!t.awards) t.awards = {};
    for (const key of ["scorers", "assists", "goalkeepers"]) {
        if (!Array.isArray(t.awards[key])) t.awards[key] = [];
    }
    db.tournaments = t;
    return db;
}

// ==================== MỞ & SỬA BẢNG THỂ LỆ (!) ====================
function openRulesModal() {
    const db = ensureTournamentSchema(getPitchData());
    const t = db.tournaments;
    document.getElementById('rulesModalTourName').innerText = `${t.name}, ${t.location}`;
    document.getElementById('rulesModalPrize').innerText = t.prize;
    document.getElementById('customRulesView').innerText = t.customRules || DEFAULT_CUSTOM_RULES;
    document.getElementById('customRulesTextarea').value = t.customRules || DEFAULT_CUSTOM_RULES;
    document.getElementById('btnToggleEditRules').classList.toggle('d-none', !canManage('tournaments'));
    toggleEditCustomRules(false);
    rulesModal.show();
}

function toggleEditCustomRules(forceState) {
    const editBox = document.getElementById('customRulesEditBox');
    const viewBox = document.getElementById('customRulesView');
    const isEditing = forceState !== undefined ? forceState : editBox.classList.contains('d-none');
    editBox.classList.toggle('d-none', !isEditing);
    viewBox.classList.toggle('d-none', isEditing);
}

function saveCustomRules() {
    const db = getPitchData();
    db.tournaments.customRules = document.getElementById('customRulesTextarea').value.trim() || DEFAULT_CUSTOM_RULES;
    if (!savePitchData(db)) return;
    document.getElementById('customRulesView').innerText = db.tournaments.customRules;
    toggleEditCustomRules(false);
    showToast("Đã lưu quy định của giải", "success");
}

function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function generateRoundRobinMatches(teamList, groupLabel) {
    const matches = [];
    // Xoay vòng quanh một đội cố định. Số đội lẻ có một lượt nghỉ.
    const ring = teamList.map(team => team.id);
    if (ring.length % 2) ring.push(null);
    for (let round = 1; round < ring.length; round++) {
        for (let i = 0; i < ring.length / 2; i++) {
            const a = ring[i], b = ring[ring.length - 1 - i];
            if (!a || !b) continue;
            matches.push({
                id: genId('GM_'), group: groupLabel, round: 'Lượt ' + round,
                teamAId: a, teamBId: b, scoreA: null, scoreB: null, time: "", played: false
            });
        }
        ring.splice(1, 0, ring.pop());
    }
    return matches;
}

function buildKnockoutBracket(teamIds) {
    const n = teamIds.length;
    if (n < 2) return { rounds: [], championId: null };

    let size = 2;
    while (size < n) size *= 2;
    const byeCount = size - n;

    const slots = [];
    let tIdx = 0;
    for (let i = 0; i < size / 2; i++) {
        const teamA = teamIds[tIdx++] || null;
        let teamB = null;
        if (i < byeCount) {
            teamB = "BYE";
        } else {
            teamB = teamIds[tIdx++] || "BYE";
        }
        slots.push([teamA, teamB]);
    }

    const totalRounds = Math.log2(size);
    const rounds = [];

    const round1 = slots.map((pair, idx) => {
        const isBye = pair[1] === "BYE" || pair[0] === "BYE";
        const winnerId = pair[1] === "BYE" ? pair[0] : (pair[0] === "BYE" ? pair[1] : null);
        return {
            id: `KO_R0_M${idx}`,
            teamAId: pair[0],
            teamBId: pair[1],
            scoreA: null,
            scoreB: null,
            penA: null,
            penB: null,
            winnerId: isBye ? winnerId : null,
            isBye: isBye
        };
    });
    rounds.push(round1);

    for (let r = 1; r < totalRounds; r++) {
        const matchCount = size / Math.pow(2, r + 1);
        const rMatches = [];
        for (let m = 0; m < matchCount; m++) {
            rMatches.push({
                id: `KO_R${r}_M${m}`,
                teamAId: null,
                teamBId: null,
                scoreA: null,
                scoreB: null,
                penA: null,
                penB: null,
                winnerId: null,
                isBye: false
            });
        }
        rounds.push(rMatches);
    }

    const bracket = { rounds, championId: null };
    propagateBracketWinners(bracket);
    return bracket;
}

function propagateBracketWinners(bracket) {
    const rounds = bracket.rounds;
    for (let r = 0; r < rounds.length - 1; r++) {
        rounds[r].forEach((m, idx) => {
            const nextIdx = Math.floor(idx / 2);
            const isSlotA = idx % 2 === 0;
            const next = rounds[r + 1][nextIdx];
            const slot = isSlotA ? "teamAId" : "teamBId";
            if (next[slot] !== (m.winnerId || null)) {
                next[slot] = m.winnerId || null;
                next.scoreA = next.scoreB = next.penA = next.penB = next.winnerId = null;
            }
        });
    }
    const finalRound = rounds[rounds.length - 1];
    bracket.championId = (finalRound && finalRound[0]) ? finalRound[0].winnerId : null;
}

function calculateFifaStandings(teams, matches) {
    const stats = teams.map(t => ({
        ...t, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, points: 0
    }));

    matches.filter(m => m.played && m.scoreA !== null && m.scoreB !== null).forEach(m => {
        const a = stats.find(s => s.id === m.teamAId);
        const b = stats.find(s => s.id === m.teamBId);
        if (!a || !b) return;
        const sA = Number(m.scoreA);
        const sB = Number(m.scoreB);

        a.played++; b.played++;
        a.gf += sA; a.ga += sB;
        b.gf += sB; b.ga += sA;

        if (sA > sB) { a.won++; a.points += 3; b.lost++; }
        else if (sA < sB) { b.won++; b.points += 3; a.lost++; }
        else { a.drawn++; b.drawn++; a.points += 1; b.points += 1; }
    });

    stats.forEach(s => s.gd = s.gf - s.ga);

    stats.sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.gd !== a.gd) return b.gd - a.gd;
        if (b.gf !== a.gf) return b.gf - a.gf;

        const h2h = matches.find(m =>
            m.played && ((m.teamAId === a.id && m.teamBId === b.id) || (m.teamAId === b.id && m.teamBId === a.id))
        );
        if (h2h) {
            const aScore = h2h.teamAId === a.id ? h2h.scoreA : h2h.scoreB;
            const bScore = h2h.teamAId === b.id ? h2h.scoreA : h2h.scoreB;
            if (bScore !== aScore) return bScore - aScore;
        }
        return a.name.localeCompare(b.name);
    });

    return stats;
}

function getTeamName(db, id) {
    if (id === "BYE") return "Miễn đấu";
    if (!id) return "Chưa xác định";
    const t = db.tournaments.teams.find(x => x.id === id);
    return t ? t.name : "Đội bóng";
}

function renderAll() {
    const db = ensureTournamentSchema(getPitchData());
    const t = db.tournaments;

    syncSidebarAlertBadge();
    renderEntries(t);

    document.getElementById('tourNameDisplay').innerText = t.name;
    document.getElementById('tourPrizeDisplay').innerText = t.prize;
    document.getElementById('tourLocationDisplay').innerText = t.location;
    document.getElementById('tourStatusBadge').innerText = t.status;

    const formatLabels = {
        round_robin: "Đá xoay vòng",
        group_knockout: "Vòng bảng rồi loại trực tiếp",
        knockout: "Loại trực tiếp"
    };
    document.getElementById('tourFormatBadge').innerText = formatLabels[t.format] || "Giải đấu";
    document.getElementById('tourStatusBadge').className = `tag ${t.status === 'Đang diễn ra' ? 'ok live' : (t.status === 'Đang đăng ký' ? 'info' : '')}`;
    document.getElementById('statTeamCount').innerText = t.teams.length;

    const koMatchCount = (t.bracket?.rounds || []).reduce((acc, r) => acc + r.filter(m => !m.isBye).length, 0);
    document.getElementById('statMatchCount').innerText =
        t.format === 'knockout' ? koMatchCount : (t.groupMatches.length + (t.format === 'group_knockout' ? koMatchCount : 0));

    cup('btnRedrawC1').classList.toggle('d-none',!managed()||t.format!=='knockout');
    if(managed())loadPlan(t);
    else {plan=null;cup('teamSetupBody').innerHTML='';}
    renderGroupsAndMatches(db);
    renderUclBracket(db);
    renderAwards(t);
}

function confirmNewDraw() {
    return opConfirm({ title: "Tạo lại lịch đấu", message: "Lịch đấu và tỷ số hiện tại sẽ được thay thế. Bạn có muốn tiếp tục?", confirmText: "Tạo lại", danger: true });
}

// Huy hiệu màu theo tên đội
function teamHue(name) { return [...String(name)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7); }
function teamInitials(name) {
    const w = String(name).replace(/^FC\s+/i, '').trim().split(/\s+/);
    return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : (w[0] || '?').slice(0, 2)).toUpperCase();
}

function generateKnockoutFromAllTeams(){
    if(!managed()||getPitchData().tournaments.format!=='knockout')return;
    resetPlan();
    runDraw('random');
}

let poolFilter='';
function clubIcon(db,id){
    const x=db.tournaments.teams.find(team=>team.id===id);
    return x?teamMark(x):'<span class="club-missing" aria-hidden="true"><i class="bi bi-shield"></i></span>';
}
function renderGroupsAndMatches(db) {
    const t=db.tournaments, league=t.format==='round_robin', knock=t.format==='knockout';
    const matches=t.groupMatches, stale=missingFixtures(t);
    const groups=league?['Chung']:[...new Set(t.teams.map(x=>x.group))].sort();
    const btn=cup('btnAdvanceToC1');
    btn.classList.toggle('d-none',!managed()||league||knock);
    btn.disabled=stale||!matches.length||matches.some(m=>!m.played);
    btn.textContent=stale?'Cập nhật lịch sau khi thay đổi đội':btn.disabled?'Hoàn tất vòng bảng để chọn đội đi tiếp':'Đưa các đội đi tiếp vào sơ đồ';
    cup('rankingTitle').textContent=knock?'Loại trực tiếp':'Bảng xếp hạng';
    cup('rankKey').textContent=knock?'':league?'Vị trí dẫn đầu':'Hai đội đầu mỗi bảng đi tiếp';
    cup('scoreZone').hidden=knock;
    cup('tab-groups').querySelector('.round-layout').classList.toggle('ko-only',knock);
    const box=cup('groupTablesContainer');
    if(knock){
        box.innerHTML=`<div class="panel empty"><i class="bi bi-diagram-3"></i><strong>Giải đấu không có vòng bảng</strong><button class="btn btn-pitch" onclick="showTourTab('#tab-bracket')">Xem sơ đồ đấu loại</button></div>`;
        cup('groupMatchesContainer').innerHTML='';
        return;
    }
    if(!groups.includes(poolFilter))poolFilter='';
    box.innerHTML=groups.map(g=>{
        const teams=league?t.teams:t.teams.filter(x=>x.group===g);
        const games=matches.filter(m=>m.group===g);
        const played=games.filter(m=>m.played).length;
        const expected=gameCount(teams.length), complete=played===expected&&expected>0&&games.length===expected;
        const ranks=calculateFifaStandings(teams,games);
        return `<section class="pool rank-card" data-pool="${escapeHtml(g)}">
            <h3>${league?'Vòng tròn':`<b>${escapeHtml(g)}</b>Bảng ${escapeHtml(g)}`}
            <small>${complete?'<i class="bi bi-check-circle-fill"></i> ':''}${played}/${expected} trận</small></h3>
            <table aria-label="${league?'Xếp hạng chung':'Bảng '+escapeHtml(g)}"><thead><tr><th>#</th><th>Đội bóng</th><th title="Đã đá">Tr</th><th title="Thắng – Hòa – Bại">T–H–B</th><th title="Bàn thắng – Bàn thua">Bàn</th><th title="Hiệu số">HS</th><th>Đ</th></tr></thead>
            <tbody>${ranks.map((x,i)=>`<tr class="${i<(league?1:2)&&played?'in-zone':''}">
                <td><span>${i+1}</span></td><td><div>${teamMark(x)}<strong>${escapeHtml(x.name)}</strong></div></td>
                <td>${x.played}</td><td>${x.won}–${x.drawn}–${x.lost}</td><td>${x.gf}–${x.ga}</td>
                <td>${x.gd>0?'+':''}${x.gd}</td><td><b>${x.points}</b></td></tr>`).join('')}</tbody></table>
        </section>`;
    }).join('')||'<div class="panel empty">Chưa có đội đăng ký.</div>';
    if(stale)box.insertAdjacentHTML('afterbegin',`<div class="cup-alert">Danh sách đội đã đổi. Kết quả hiện tại chưa bao gồm đủ các cặp đấu.${managed()?`<button class="btn btn-line btn-sm" onclick="showTourTab('#tab-setup')">Cập nhật lịch</button>`:''}</div>`);
    cup('fixturePools').innerHTML=groups.length>1?['',...groups].map(g=>`<button type="button" data-pool="${escapeHtml(g)}">${g?'Bảng '+escapeHtml(g):'Tất cả'}</button>`).join(''):'';
    const tag=managed()?'button':'div';
    cup('groupMatchesContainer').innerHTML=matches.map(m=>{
        const a=escapeHtml(getTeamName(db,m.teamAId)),b=escapeHtml(getTeamName(db,m.teamBId));
        const win=m.played&&m.scoreA!==m.scoreB?(m.scoreA>m.scoreB?'home':'away'):'';
        return `<${tag} class="score-line ${win}" data-pool="${escapeHtml(m.group)}" data-result="${m.played?'played':'pending'}" data-id="${escapeHtml(m.id)}" ${managed()?'type="button" title="Nhập hoặc sửa tỷ số"':''}>
            <span class="score-meta"><b>${league?'Vòng tròn':'Bảng '+escapeHtml(m.group)}</b> ${escapeHtml(m.round||'')}${m.time?' · '+escapeHtml(m.time):''}<small>${m.played?'Đã đá':'Chưa đá'}</small></span>
            <span class="score-pair"><span>${a}</span>${clubIcon(db,m.teamAId)}<strong>${m.played?m.scoreA+' : '+m.scoreB:'VS'}</strong>${clubIcon(db,m.teamBId)}<span>${b}</span></span>
        </${tag}>`;
    }).join('')+`<div class="empty" id="noFixtures">${matches.length?'Không có trận phù hợp.':'Chưa có lịch thi đấu.'}</div>`;
    filterFixtures();
}
cup('fixturePools').onclick=e=>{
    const b=e.target.closest('button');
    if(b){poolFilter=b.dataset.pool;filterFixtures();}
};
cup('groupMatchesContainer').onclick=e=>{
    const b=e.target.closest('button.score-line');
    if(b)openScoreModal('group',b.dataset.id);
};
function filterFixtures(){
    const q=opNormalize(cup('matchQuery').value), status=cup('fixtureStatus').value;
    let total=0,played=0;
    for(const b of cup('fixturePools').children)b.setAttribute('aria-pressed',String(b.dataset.pool===poolFilter));
    for(const row of cup('groupMatchesContainer').querySelectorAll('.score-line')){
        row.hidden=!!((poolFilter&&poolFilter!==row.dataset.pool)||(status&&row.dataset.result!==status)||!opNormalize(row.querySelector('.score-pair').textContent).includes(q));
        if(!row.hidden){total++;if(row.dataset.result==='played')played++;}
    }
    cup('groupMatchCount').textContent='Đã đá '+played+'/'+total;
    if(cup('noFixtures'))cup('noFixtures').hidden=!!total;
}

async function advanceGroupWinnersToBracket() {
    const db = getPitchData();
    const t = db.tournaments;
    if (!managed() || missingFixtures(t) || t.format !== 'group_knockout' || !t.groupMatches.length || t.groupMatches.some(m => !m.played)) return;
    if (t.bracket.rounds.some(r => r.some(m => m.scoreA != null)) && !await confirmNewDraw()) return;
    const tables = [...new Set(t.teams.map(x => x.group))].sort().map(group =>
        calculateFifaStandings(t.teams.filter(x => x.group === group), t.groupMatches.filter(m => m.group === group)));
    if (tables.some(table => table.length < 2)) return showToast("Mỗi bảng cần đủ hai đội.", "warning");
    const crossed = [];
    // Với 3 bảng, hai đội nhất được miễn lượt đầu. Không ghép lại hai đội cùng bảng.
    if (tables.length === 3) {
        crossed.push(tables[0][0].id, tables[1][0].id, tables[2][0].id, tables[0][1].id, tables[1][1].id, tables[2][1].id);
    } else {
        tables.forEach((table, i) => crossed.push(table[0].id, tables[tables.length - 1 - i][1].id));
    }

    if (crossed.length < 2) {
        showToast("Chưa đủ đội để lập sơ đồ vòng loại!", "warning");
        return;
    }

    t.bracket = buildKnockoutBracket(crossed);
    if (!savePitchData(db)) return;
    renderAll();
    showToast(`Đã đẩy ${crossed.length} đội đi tiếp vào sơ đồ loại trực tiếp`, "success");
    showTourTab('#tab-bracket');
}

function getRoundLabel(totalRounds, rIdx) {
    const remain = totalRounds - rIdx;
    if (remain === 1) return "Chung kết";
    if (remain === 2) return "Bán kết";
    if (remain === 3) return "Tứ kết";
    if (remain === 4) return "Vòng 1/8";
    return `Vòng ${rIdx + 1}`;
}

let alternateTree=false;
const compactTree=window.matchMedia('(max-width: 980px)');
compactTree.addListener(()=>{alternateTree=false;renderUclBracket(getPitchData());});
cup('koMode').onclick=()=>{alternateTree=!alternateTree;renderUclBracket(getPitchData());};
cup('uclBracketContainer').onclick=e=>{
    const b=e.target.closest('button[data-round]');
    if(!b||!managed())return;
    const r=Number(b.dataset.round),i=Number(b.dataset.game);
    const m=getPitchData().tournaments.bracket.rounds[r]?.[i];
    if(m)openScoreModal('ko',m.id,r,i);
};
function renderMatchCardHtml(db,m,r,i){
    const ready=m.teamAId&&m.teamBId&&!m.isBye, edit=managed()&&ready;
    const row=(id,score,pen)=>{
        const name=escapeHtml(getTeamName(db,id)),win=id&&id===m.winnerId;
        return `<span class="tie-team ${win?'victor':''} ${!id||id==='BYE'?'unknown':''}">${clubIcon(db,id)}<span title="${name}">${name}</span>
            <b>${pen!=null?`<small title="Luân lưu">(${pen})</small> `:''}${score??(win?'✓':'–')}</b></span>`;
    };
    const tag=edit?'button':'div';
    return `<${tag} class="tie-card" data-round="${r}" data-game="${i}" ${edit?'type="button" title="Nhập hoặc sửa tỷ số"':''}>${row(m.teamAId,m.scoreA,m.penA)}${row(m.teamBId,m.scoreB,m.penB)}</${tag}>`;
}
function renderUclBracket(db){
    const t=db.tournaments, {rounds,championId}=t.bracket, box=cup('uclBracketContainer');
    const flat=rounds.flat().filter(x=>!x.isBye),n=rounds.length;
    const list=(compactTree.matches||n>3)!==alternateTree;
    cup('koMode').hidden=n<2;
    cup('koMode').innerHTML=list?'<i class="bi bi-diagram-3"></i> Sơ đồ':'<i class="bi bi-list-ul"></i> Theo vòng';
    cup('koProgress').textContent=flat.length?`${flat.filter(x=>x.winnerId).length}/${flat.length} trận đã đấu`:'';
    if(!n){
        const hint=t.format==='round_robin'?'Giải vòng tròn xác định nhà vô địch theo bảng xếp hạng.':t.format==='group_knockout'?'Hoàn tất vòng bảng để xác định các đội đi tiếp.':'Chờ bốc thăm các cặp đấu.';
        box.innerHTML=`<div class="tree-empty"><i class="bi bi-trophy"></i><p>${hint}</p>${t.format!=='knockout'?`<button class="btn btn-sm btn-line" onclick="showTourTab('#tab-groups')">Xem bảng xếp hạng</button>`:managed()?`<button class="btn btn-sm btn-line" onclick="showTourTab('#tab-setup')">Đội & bốc thăm</button>`:''}</div>`;
        return;
    }
    const cupArt=`<div class="cup-emblem" aria-hidden="true"><i class="bi bi-star-fill"></i><i class="bi bi-trophy-fill"></i><i class="bi bi-star-fill"></i></div>`;
    const champ=championId?`<div class="gold-winner" data-champ><small>Nhà vô địch</small><strong>${escapeHtml(getTeamName(db,championId))}</strong></div>`:'';
    if(list){
        box.innerHTML=`<div class="rounds-view">${championId?cupArt+champ:''}${rounds.map((games,r)=>`<section><h3>${getRoundLabel(n,r)}</h3><div>${games.map((m,i)=>renderMatchCardHtml(db,m,r,i)).join('')}</div></section>`).join('')}</div>`;
        return;
    }
    const side=(r,right)=>{
        const k=rounds[r].length/2,start=right?k:0;
        return `<section class="tree-col ${right?'right-side':'left-side'}" style="--slots:${k}"><h3>${getRoundLabel(n,r)}</h3>
            <div class="tree-games">${rounds[r].slice(start,start+k).map((m,i)=>`<div class="tree-slot ${k>1?'linked':''}">${renderMatchCardHtml(db,m,r,start+i)}</div>`).join('')}</div></section>`;
    };
    const sides=Array.from({length:n-1},(_,i)=>i);
    const final=`<section class="tree-col title-match"><h3>Chung kết</h3><div class="tree-games"><div class="tree-slot">${cupArt}${renderMatchCardHtml(db,rounds[n-1][0],n-1,0)}${champ}</div></div></section>`;
    box.innerHTML=`<div class="tree-scroll" tabindex="0" role="region" aria-label="Sơ đồ loại trực tiếp"><div class="cup-tree" style="min-width:${n===1?0:(n*2-1)*12.1}rem;min-height:${Math.max(22,rounds[0].length*4.6)}rem">${sides.map(r=>side(r,false)).join('')}${final}${sides.reverse().map(r=>side(r,true)).join('')}</div></div>`;
}

function openScoreModal(type, matchId, rIdx = 0, mIdx = 0) {
    if (!canManage("tournaments")) return;
    const db = getPitchData();
    let m = null;

    if (type === 'group') {
        m = db.tournaments.groupMatches.find(x => x.id === matchId);
    } else {
        m = db.tournaments.bracket.rounds[rIdx][mIdx];
        if (!m || m.isBye || !m.teamAId || !m.teamBId || m.teamAId === "BYE" || m.teamBId === "BYE") {
            showToast("Cặp đấu này chưa xác định đủ 2 đội hoặc được miễn đấu!", "info");
            return;
        }
    }
    if (!m) return;

    document.getElementById('scoreMatchType').value = type;
    document.getElementById('scoreMatchId').value = matchId;
    document.getElementById('scoreRoundIdx').value = rIdx;
    document.getElementById('scoreMatchIdx').value = mIdx;

    document.getElementById('scoreTeamAName').innerText = getTeamName(db, m.teamAId);
    document.getElementById('scoreTeamBName').innerText = getTeamName(db, m.teamBId);
    document.getElementById('scoreInputA').value = m.scoreA !== null ? m.scoreA : 0;
    document.getElementById('scoreInputB').value = m.scoreB !== null ? m.scoreB : 0;
    document.getElementById('penInputA').value = m.penA !== null ? m.penA : '';
    document.getElementById('penInputB').value = m.penB !== null ? m.penB : '';

    togglePenaltyBox();
    scoreModal.show();
}

function togglePenaltyBox() {
    const type = document.getElementById('scoreMatchType').value;
    const sA = document.getElementById('scoreInputA').value;
    const sB = document.getElementById('scoreInputB').value;
    const showPen = type === 'ko' && sA !== '' && sB !== '' && Number(sA) === Number(sB);
    document.getElementById('penaltyBox').classList.toggle('d-none', !showPen);
}

document.getElementById('scoreInputA').addEventListener('input', togglePenaltyBox);
document.getElementById('scoreInputB').addEventListener('input', togglePenaltyBox);

function getTournamentChampionId() {
    const t = getPitchData().tournaments;
    return (t && t.bracket && t.bracket.championId) || '';
}

async function saveMatchScore(e) {
    e.preventDefault();
    if (!managed()) return;
    const champBefore = getTournamentChampionId();
    const db = getPitchData();
    const type = document.getElementById('scoreMatchType').value;
    const sA = Number(document.getElementById('scoreInputA').value);
    const sB = Number(document.getElementById('scoreInputB').value);

    if (type === 'group') {
        const id = document.getElementById('scoreMatchId').value;
        const m = db.tournaments.groupMatches.find(x => x.id === id);
        if (m) {
            const t = db.tournaments;
            if (t.bracket.rounds.length && (m.scoreA !== sA || m.scoreB !== sB)) {
                if (t.bracket.rounds.some(r => r.some(x => x.scoreA != null)) &&
                    !await opConfirm({title: "Cập nhật vòng bảng", message: "Đổi kết quả sẽ xóa sơ đồ loại trực tiếp và các tỷ số của sơ đồ. Tiếp tục?", confirmText: "Cập nhật", danger: true})) return;
                t.bracket = buildKnockoutBracket([]);
            }
            m.scoreA = sA;
            m.scoreB = sB;
            m.played = true;
        }
    } else {
        const rIdx = Number(document.getElementById('scoreRoundIdx').value);
        const mIdx = Number(document.getElementById('scoreMatchIdx').value);
        const rounds = db.tournaments.bracket.rounds;
        const m = rounds[rIdx][mIdx];
        const tied = sA === sB;
        const a = document.getElementById('penInputA').value;
        const b = document.getElementById('penInputB').value;
        if (tied && (!a || !b || Number(a) === Number(b))) {
            return showToast("Vui lòng nhập tỷ số luân lưu phân thắng bại.", "warning");
        }
        const winner = (tied ? Number(a) > Number(b) : sA > sB) ? m.teamAId : m.teamBId;
        const next = rounds[rIdx + 1]?.[Math.floor(mIdx / 2)];
        if (m.winnerId && m.winnerId !== winner && next?.scoreA != null &&
            !await opConfirm({title: "Đổi đội thắng", message: "Các trận vòng sau có đội thay đổi sẽ cần nhập lại tỷ số.", confirmText: "Đổi đội thắng"})) return;
        Object.assign(m, {scoreA: sA, scoreB: sB, penA: tied ? Number(a) : null, penB: tied ? Number(b) : null, winnerId: winner});
        propagateBracketWinners(db.tournaments.bracket);
    }

    if (!savePitchData(db)) return;
    scoreModal.hide();
    renderAll();
    const champNow = getTournamentChampionId();
    if (champNow && champNow !== champBefore) opMotion.confetti();
}

const prizes={
    scorers:{title:'Vua phá lưới',unit:'bàn thắng',label:'Số bàn thắng',art:`<path d="M23 29l20 5 7 14 19 11 23 6q10 4 7 14Q63 89 9 68l2-23z"/><path fill="none" d="M10 61q55 21 89 12M32 68l18-20m-8 24 16-19M18 71v7m13-3v7m43-1v6m13-7v6M62 52l-5 7m14-3-4 7m13-5-3 7" stroke-width="4"/><path d="M18 39l9 9-7 11" fill="none"/>`},
    assists:{title:'Vua kiến tạo',unit:'kiến tạo',label:'Số kiến tạo',art:`<circle cx="64" cy="56" r="39"/><path d="M55 43l19 3 4 19-20 8-11-16zM55 43l-5-16 12-10m12 29 14-11 11 6M78 65l13 10-9 15M58 73l-4 15-10 1M47 57l-17-4-2-9" fill="none"/><path d="M10 29h24M1 48h16M10 71h11m-2 14h14" fill="none" stroke-width="4"/>`},
    goalkeepers:{title:'Thủ môn xuất sắc',unit:'trận sạch lưới',label:'Số trận sạch lưới',art:`<path d="M30 85 7 48q-2-11 9-8l14 14-6-35q-1-13 12-8l8 31-1-34q7-10 14-1l3 34 4-30q11-7 13 4l-2 31 7-21q10-6 12 5L84 72 75 85v15H30z"/><path d="M30 86h45m-46-6h50M43 57h26l-4 12H46z" fill="none"/>`}
};
const playerDialog=new bootstrap.Modal(cup('playerModal'));
let playerEdit=null;
// Chỉ cộng tỷ số trận đã đấu. Không cộng lượt sút luân lưu hoặc trận miễn đấu.
function teamGoalTotals(t){
    const totals=new Map(t.teams.map(team=>[team.id,0]));
    function addMatch(m){
        if(m.isBye || !totals.has(m.teamAId) || !totals.has(m.teamBId))return;
        if([m.scoreA,m.scoreB].some(v=>v==null||v===''||!Number.isSafeInteger(Number(v))||Number(v)<0))return;
        totals.set(m.teamAId,totals.get(m.teamAId)+Number(m.scoreA));
        totals.set(m.teamBId,totals.get(m.teamBId)+Number(m.scoreB));
    }
    if(t.format!=='knockout')for(const m of t.groupMatches)if(m.played)addMatch(m);
    if(t.format!=='round_robin')for(const round of t.bracket.rounds)round.forEach(addMatch);
    return new Map(t.teams.map(team=>[team.name,totals.get(team.id)]));
}

function allocatedStats(t,type,editId){
    const used=new Map();
    for(const row of t.awards[type]){
        if(editId && String(row.id)===editId)continue;
        used.set(row.team,(used.get(row.team)||0)+Number(row.value));
    }
    return used;
}

function updateStatLimit(t=getPitchData().tournaments){
    if(!playerEdit)return false;
    const {type,id}=playerEdit,field=cup('playerStat'),hint=cup('statHint');
    const save=cup('playerForm').querySelector('[type=submit]');
    field.setCustomValidity('');
    hint.className='small muted';
    if(type==='goalkeepers'){
        field.max=9999;
        hint.textContent='Nhập tổng thành tích của cầu thủ trong giải.';
        save.disabled=false;
        return true;
    }
    const team=cup('playerTeam').value, total=teamGoalTotals(t).get(team)??0;
    const used=allocatedStats(t,type,id).get(team)||0;
    const available=Math.max(0,total-used),unit=prizes[type].unit;
    field.max=available;
    const valid=Number.isSafeInteger(field.valueAsNumber)&&field.valueAsNumber>=1&&field.valueAsNumber<=available;
    const limit=!total?'Đội chưa ghi bàn. Hãy cập nhật tỷ số trước.':
        !available?'Đã ghi nhận đủ '+total+' '+unit+' cho đội này.':
        'Đội ghi '+total+' bàn · Cầu thủ khác có '+used+' '+unit+' · Tối đa '+available+' '+unit+'.';
    hint.textContent=limit;
    if(!valid){
        hint.className='small text-danger';
        field.setCustomValidity(available?'Nhập số nguyên từ 1 đến '+available+'.':limit);
    }
    save.disabled=!valid;
    return valid;
}
cup('playerTeam').onchange=()=>updateStatLimit();
cup('playerStat').oninput=()=>updateStatLimit();
function renderAwards(t){
    const totals=teamGoalTotals(t);
    if(cup('playerModal').classList.contains('show'))updateStatLimit(t);
    cup('prizeGrid').innerHTML=Object.entries(prizes).map(([type,prize])=>{
        const keeper=type==='goalkeepers',val=x=>Number(keeper?x.cleanSheets:x.value);
        const compare=(x,y)=>val(y)-val(x)||(keeper?x.conceded-y.conceded:0);
        const allocated=keeper?null:allocatedStats(t,type);
        // Giữ dữ liệu cũ để quản lý sửa khi tỷ số đã thay đổi.
        const overflow=x=>!keeper&&allocated.get(x.team)>(totals.get(x.team)??0);
        const players=t.awards[type].filter(x=>managed()||!overflow(x)).sort(compare);
        let rank=0;
        const rows=players.map((x,i)=>{
            if(!i||compare(x,players[i-1])!==0)rank=i+1;
            const name=escapeHtml(x.player);
            return `<li class="${rank===1?'leading':''}">
                <span class="prize-rank">${rank===1?'<i class="bi bi-trophy-fill" aria-label="Dẫn đầu"></i>':rank}</span>
                <span class="athlete"><strong>${name}</strong><small>${teamMark({name:x.team})}${escapeHtml(x.team)}</small></span>
                <span class="player-total"><b>${val(x)}</b><small>${prize.unit}${overflow(x)?'<br><span class="text-danger">Vượt tổng đội</span>':''}${keeper?`<br>${Number(x.conceded)} bàn thua`:''}</small></span>
                ${managed()?`<button class="club-action" data-player="${escapeHtml(x.id)}" aria-label="Chỉnh sửa ${name}"><i class="bi bi-pencil"></i></button>`:''}
            </li>`;
        }).join('');
        return `<section class="panel prize-card" data-type="${type}">
            <div class="prize-art">
                <div><small><i class="bi bi-star-fill"></i> Giải cá nhân</small><h2>${prize.title}</h2></div>
                <svg viewBox="0 0 110 110" aria-hidden="true"><g stroke="currentColor" stroke-width="3" fill="currentColor" fill-opacity=".19" stroke-linecap="round" stroke-linejoin="round">${prize.art}</g></svg>
            </div>
            <ol id="${type}List">${rows||`<li class="prize-empty"><i class="bi bi-person-badge"></i><strong>Chưa có thành tích</strong><small>${keeper?'Xếp theo số trận sạch lưới, sau đó ưu tiên ít bàn thua hơn.':'Xếp theo tổng số '+prize.unit+' của từng cầu thủ.'}</small></li>`}</ol>
            ${managed()?`<div class="prize-add"><button class="btn btn-line btn-sm" data-player="" ${t.teams.length?'':'disabled'}><i class="bi bi-plus-lg"></i> ${t.teams.length?'Thêm '+(keeper?'thủ môn':'cầu thủ'):'Cần đăng ký đội trước'}</button></div>`:''}
        </section>`;
    }).join('');
}
cup('prizeGrid').onclick=e=>{
    const b=e.target.closest('[data-player]');
    if(!b||!managed())return;
    const type=b.closest('[data-type]').dataset.type, id=b.dataset.player;
    const t=getPitchData().tournaments, keeper=type==='goalkeepers';
    const player=t.awards[type].find(x=>String(x.id)===id);
    playerEdit={type,id,key:getActiveTenantId()};
    cup('playerTitle').textContent=prizes[type].title;
    cup('playerName').value=player?.player||'';
    cup('playerTeam').innerHTML=t.teams.map(x=>`<option>${escapeHtml(x.name)}</option>`).join('');
    if(player)cup('playerTeam').value=player.team;
    cup('statLabel').textContent=prizes[type].label;
    cup('playerStat').min=keeper?0:1;
    cup('playerStat').value=(keeper?player?.cleanSheets:player?.value)??1;
    cup('keeperExtra').hidden=!keeper;
    cup('goalsAgainst').disabled=!keeper;
    cup('goalsAgainst').value=player?.conceded??0;
    cup('removePlayer').hidden=!player;
    updateStatLimit(t);
    playerDialog.show();
};
cup('playerForm').onsubmit=e=>{
    e.preventDefault();
    if(!managed()||playerEdit?.key!==getActiveTenantId())return;
    const {type,id}=playerEdit,db=salesCopy(),list=db.tournaments.awards[type];
    const player=cup('playerName').value.trim(),team=cup('playerTeam').value;
    if(!updateStatLimit(db.tournaments))return;
    const value=Number(cup('playerStat').value);
    if(!player||!db.tournaments.teams.some(x=>x.name===team))return showToast('Chọn đội và nhập tên cầu thủ.','warning');
    if(list.some(x=>String(x.id)!==id&&x.team===team&&x.player.trim().toLowerCase()===player.toLowerCase()))return showToast('Cầu thủ đã có trong danh sách. Chọn biểu tượng bút để sửa.','warning');
    const entry={player,team,...(type==='goalkeepers'?{cleanSheets:value,conceded:Number(cup('goalsAgainst').value)}:{value})};
    if(id){
        const item=list.find(x=>String(x.id)===id);
        if(!item)return;
        Object.assign(item,entry);
    }else list.push({id:genId('AW'),...entry});
    if(savePitchData(db)){playerDialog.hide();renderAwards(db.tournaments);}
};
cup('removePlayer').onclick=()=>{
    const {type,id,key}=playerEdit;
    cup('playerModal').addEventListener('hidden.bs.modal',async()=>{
        if(!await opConfirm({title:'Xóa thành tích',message:'Xóa cầu thủ khỏi hạng mục '+prizes[type].title+'?',confirmText:'Xóa',danger:true}))return;
        if(!managed()||key!==getActiveTenantId())return;
        const db=salesCopy(),awards=db.tournaments.awards;
        awards[type]=awards[type].filter(x=>String(x.id)!==id);
        if(savePitchData(db))renderAwards(db.tournaments);
    },{once:true});
    playerDialog.hide();
};

cup('tourTabs').addEventListener('shown.bs.tab',event=>{
    if(event.relatedTarget && cup('tourTabs').getBoundingClientRect().top<0){
        cup('tourTabs').scrollIntoView({block:'start'});
    }
});
function showTourTab(target) {
    bootstrap.Tab.getOrCreateInstance(document.querySelector(`[data-bs-target="${target}"]`)).show();
}

function deleteTeam(id) {
    const paid=getPitchData().tournaments.entries?.find(r=>r.teamId===id&&r.state==='accepted');
    if(!managed())return;
    opConfirm({
        title: "Xóa đội bóng",
        message: "Xóa "+teamsNow().find(x=>x.id===id)?.name+" cùng các trận, giải cá nhân của đội và toàn bộ sơ đồ loại trực tiếp?"+(paid?" Đội sẽ được hoàn "+formatVND(paid.fee)+".":""),
        confirmText: "Xóa đội",
        danger: true
    }).then(ok => {
        if (!ok) return;
        const db = getPitchData();
        const t = db.tournaments;
        const entry=t.entries?.find(r=>r.teamId===id&&r.state==='accepted');
        if(entry)Object.assign(entry,{state:'removed',reason:'Ban tổ chức đã xóa đội và hoàn lệ phí.',updated:formatDateTimeVN()});
        const removed = t.teams.find(team => team.id === id);
        t.teams = t.teams.filter(x => x.id !== id);
        t.groupMatches = t.groupMatches.filter(m => m.teamAId !== id && m.teamBId !== id);
        t.bracket = buildKnockoutBracket([]);
        for (const key of Object.keys(t.awards)) t.awards[key] = t.awards[key].filter(x => x.team !== removed?.name);
        if (!savePitchData(db)) return;
        renderAll();
        showToast("Đã xóa đội bóng khỏi giải đấu.", "info");
    });
}

function openConfigModal() {
    const t = getPitchData().tournaments;
    document.getElementById('cfgTourName').value = t.name;
    document.getElementById('cfgTourPrize').value = t.prize;
    document.getElementById('cfgTourLocation').value = t.location || "";
    document.getElementById('cfgTourStatus').value = t.status;
    cup('entryFee').value=t.entryFee||'';
    configModal.show();
}

function saveTournamentConfig(e) {
    e.preventDefault();
    if(!managed())return;
    const db=salesCopy(), fee=Number(cup('entryFee').value), open=cup('cfgTourStatus').value==='Đang đăng ký';
    const error=open&&!fee?'Nhập lệ phí để mở đăng ký.':!open&&db.tournaments.entries?.some(r=>r.state==='waiting')?'Duyệt hoặc từ chối hết đơn trước khi đóng đăng ký.':'';
    const field=cup(open?'entryFee':'cfgTourStatus');
    if(error){field.setCustomValidity(error);field.reportValidity();field.setCustomValidity('');return;}
    db.tournaments.entryFee=fee;
    db.tournaments.name = document.getElementById('cfgTourName').value.trim();
    db.tournaments.prize = document.getElementById('cfgTourPrize').value.trim();
    db.tournaments.location = document.getElementById('cfgTourLocation').value.trim();
    db.tournaments.status = document.getElementById('cfgTourStatus').value;
    if (!savePitchData(db)) return;
    configModal.hide();
    renderAll();
}

function applyTournamentRoleUI() {
    const isMgr = canManage('tournaments');
    document.getElementById('tourAdminHeaderBtns').classList.toggle('d-none', !isMgr);
    document.getElementById('tourTabSetupNav').classList.toggle('d-none', !isMgr);
    document.getElementById('btnRedrawC1').classList.toggle('d-none', !isMgr);
    document.querySelectorAll('.tour-admin-only').forEach(el => el.classList.toggle('d-none', !isMgr));

    if (!isMgr) showTourTab('#tab-groups');
    else if(!plan)showTourTab('#tab-setup');
    renderAll();
}

window.onAuthStateChanged = function() { applyTournamentRoleUI(); };
applyTournamentRoleUI();
