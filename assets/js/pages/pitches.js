let currentFilter = 'all';
let currentTypeFilter = 'all';
let currentSearch = '';
const pitchModal = new bootstrap.Modal(document.getElementById('pitchModal'));

function updatePitchSummaryMetrics(db, today) {
    const pitches = db.pitches || [];
    const active = pitches.filter(p => p.status === 'active').length;
    const todayTotal = (db.bookings || []).filter(b => b.date === today).length;
    document.getElementById('pitchSummary').innerText = pitches.length
        ? `${pitches.length} sân, ${active} đang mở. Hôm nay có ${todayTotal} ca đặt.`
        : '';
    document.getElementById('pmCountAll').innerText = pitches.length;
    document.getElementById('pmCountActive').innerText = active;
    document.getElementById('pmCountMaint').innerText = pitches.length - active;
}

// Hình sân vẽ theo tỉ lệ thật giữa sân 5, sân 7 và sân 11
function pitchDrawing(type) {
    const [w, h] = type.includes('11') ? [158, 98] : (type.includes('7') ? [134, 84] : [112, 64]);
    const x = (200 - w) / 2, y = (110 - h) / 2, cy = 55;
    const bw = w * .16, bh = h * .52;
    return `<svg viewBox="0 0 200 110" role="img" aria-label="Sơ đồ ${escapeHtml(type.toLowerCase())}" class="pitch-svg">
        <g fill="none" stroke="#fff" stroke-width="1.5">
            <rect x="${x}" y="${y}" width="${w}" height="${h}"/>
            <path d="M100 ${y}v${h}"/><circle cx="100" cy="${cy}" r="${h * .16}"/>
            <rect x="${x}" y="${cy - bh / 2}" width="${bw}" height="${bh}"/><rect x="${x + w - bw}" y="${cy - bh / 2}" width="${bw}" height="${bh}"/>
            <rect x="${x - 4}" y="${cy - h * .1}" width="4" height="${h * .2}"/><rect x="${x + w}" y="${cy - h * .1}" width="4" height="${h * .2}"/>
        </g><circle class="ball" cx="100" cy="${cy}" r="2.75" fill="#fff" style="--bx:${w * .5 + 1}px;--by:${h * .3}px"/></svg>`;
}

function renderPitches() {
    const db = getPitchData();
    const today = getTodayISO();
    syncSidebarAlertBadge();
    updatePitchSummaryMetrics(db, today);

    const grid = document.getElementById('pitchGrid');

    const kw = opNormalize(currentSearch);
    const filtered = (db.pitches || []).filter(p => {
        if (currentFilter !== 'all' && p.status !== currentFilter) return false;
        if (currentTypeFilter !== 'all' && p.type !== currentTypeFilter) return false;
        if (kw) {
            const hay = opNormalize(`${p.name || ''} ${p.type || ''} ${p.note || ''}`);
            if (!hay.includes(kw)) return false;
        }
        return true;
    });

    if (filtered.length === 0) {
        const hasFilter = currentFilter !== 'all' || currentTypeFilter !== 'all' || kw.length > 0;
        grid.innerHTML = hasFilter
            ? `<div class="empty panel full"><i class="bi bi-funnel"></i><strong>Không có sân nào khớp bộ lọc</strong>
                <button type="button" class="btn btn-line" onclick="resetPitchFilters()">Xóa bộ lọc</button></div>`
            : `<div class="empty panel full"><i class="bi bi-grid-1x2"></i><strong>Chưa có sân bóng nào</strong>
                ${canManage('pitches') ? '<span>Thêm sân đầu tiên để bắt đầu nhận lịch đặt.</span><button type="button" class="btn btn-pitch" onclick="openPitchModal()">Thêm sân</button>' : '<span>Chọn cụm sân khác ở thanh trên cùng.</span>'}</div>`;
        return;
    }

    const isMgr = canManage('pitches');
    grid.innerHTML = filtered.map(p => {
        const isActive = p.status === 'active';
        const todayCount = (db.bookings || []).filter(b => b.pitchId === p.id && b.date === today).length;
        const note = (p.note || '').trim();
        const id = escapeHtml(p.id);
        const bookUrl = `bookings.html?pitch=${encodeURIComponent(p.id)}`;
        return `
        <article class="panel pitch ${isActive ? '' : 'is-off'}" data-in data-tilt>
            <div class="pitch-top">${pitchDrawing(p.type || '')}<span class="tag ${isActive ? 'ok live' : 'warn'}">${isActive ? 'Đang mở' : 'Bảo trì'}</span></div>
            <div class="pitch-body">
                <h2 class="truncate mb-0" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</h2>
                <div class="small muted">${escapeHtml(p.type)}${note ? `. ${escapeHtml(note)}` : ''}</div>
                <dl class="pitch-price">
                    <div><dt>Giờ thường</dt><dd class="h-num">${formatVND(p.normalPrice)}</dd></div>
                    <div class="peak"><dt>Giờ vàng (17–21h)</dt><dd class="h-num">${formatVND(p.peakPrice)}</dd></div>
                </dl>
                <div class="pitch-foot">
                    ${isMgr ? `
                    <div class="form-check form-switch mb-0">
                        <input class="form-check-input" type="checkbox" role="switch" id="switch_${id}" data-id="${id}" ${isActive ? 'checked' : ''} onchange="togglePitchStatus(this.dataset.id)">
                        <label class="form-check-label small" for="switch_${id}">Nhận lịch</label>
                    </div>
                    <a class="link small ms-auto" href="${todayCount ? "bookings.html?focus=" + encodeURIComponent(p.id) : bookUrl}" ${isActive ? '' : 'hidden'}>${todayCount ? `${todayCount} ca hôm nay` : 'Đặt sân này'}</a>
                    <button type="button" class="btn btn-ghost btn-icon btn-sm" data-id="${id}" aria-label="Sửa ${escapeHtml(p.name)}" title="Sửa" onclick="openPitchModal(this.dataset.id)"><i class="bi bi-pencil"></i></button>
                    <button type="button" class="btn btn-ghost bad btn-icon btn-sm" data-id="${id}" aria-label="Xóa ${escapeHtml(p.name)}" title="Xóa" onclick="deletePitch(this.dataset.id)"><i class="bi bi-trash"></i></button>`
                    : (isActive
                        ? `<a class="btn btn-gold w-100" href="${bookUrl}">Đặt sân này</a>`
                        : `<button type="button" class="btn btn-line w-100" disabled>Đang bảo trì</button>`)}
                </div>
            </div>
        </article>`;
    }).join('');
}

function filterPitches(status, btn) {
    currentFilter = status;
    document.querySelectorAll('#pitchStatusFilter .btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderPitches();
}

function onPitchSearch(val) {
    currentSearch = val || '';
    renderPitches();
}

function onPitchTypeFilter(val) {
    currentTypeFilter = val || 'all';
    renderPitches();
}

function resetPitchFilters() {
    currentFilter = 'all';
    currentTypeFilter = 'all';
    currentSearch = '';
    const searchEl = document.getElementById('pitchSearchInput');
    const typeEl = document.getElementById('pitchTypeFilter');
    if (searchEl) searchEl.value = '';
    if (typeEl) typeEl.value = 'all';
    const allBtn = document.querySelector('#pitchStatusFilter .btn');
    document.querySelectorAll('#pitchStatusFilter .btn').forEach(b => b.classList.remove('active'));
    if (allBtn) allBtn.classList.add('active');
    renderPitches();
}

function togglePitchStatus(pitchId) {
    const db = getPitchData();
    const pitch = db.pitches.find(p => p.id === pitchId);
    if (!pitch) return;
    pitch.status = pitch.status === 'active' ? 'maintenance' : 'active';
    if (!savePitchData(db)) return;
    renderPitches();
    showToast(
        pitch.status === 'active'
            ? `Đã mở nhận lịch lại cho ${pitch.name}!`
            : `Đã chuyển ${pitch.name} sang trạng thái Bảo trì.`,
        pitch.status === 'active' ? 'success' : 'warning'
    );
}

function openPitchModal(pitchId = '') {
    const db = getPitchData();
    if (pitchId) {
        const p = db.pitches.find(item => item.id === pitchId);
        if (!p) return;
        document.getElementById('pitchModalTitle').innerText = `Cập nhật ${p.name}`;
        document.getElementById('editPitchId').value = p.id;
        document.getElementById('pitchName').value = p.name;
        document.getElementById('pitchType').value = p.type;
        document.getElementById('pitchNormalPrice').value = p.normalPrice;
        document.getElementById('pitchPeakPrice').value = p.peakPrice;
        document.getElementById('pitchStatus').value = p.status;
        document.getElementById('pitchNote').value = p.note || '';
    } else {
        document.getElementById('pitchModalTitle').innerText = 'Thêm sân bóng mới';
        document.getElementById('editPitchId').value = '';
        document.getElementById('pitchName').value = '';
        document.getElementById('pitchType').value = 'Sân 5 người';
        document.getElementById('pitchNormalPrice').value = 250000;
        document.getElementById('pitchPeakPrice').value = 350000;
        document.getElementById('pitchStatus').value = 'active';
        document.getElementById('pitchNote').value = '';
    }
    pitchModal.show();
}

function savePitch(e) {
    e.preventDefault();
    const db = getPitchData();
    const editId = document.getElementById('editPitchId').value;

    const pitchObj = {
        id: editId || genId('S'),
        name: document.getElementById('pitchName').value.trim(),
        type: document.getElementById('pitchType').value,
        normalPrice: Number(document.getElementById('pitchNormalPrice').value),
        peakPrice: Number(document.getElementById('pitchPeakPrice').value),
        status: document.getElementById('pitchStatus').value,
        note: document.getElementById('pitchNote').value.trim()
    };

    if (!pitchObj.name || db.pitches.some(p => p.id !== editId && p.type === pitchObj.type && opNormalize(p.name) === opNormalize(pitchObj.name))) {
        showToast('Tên sân không được để trống hoặc trùng với sân khác cùng loại.', 'warning');
        return;
    }
    if (editId) {
        db.bookings.filter(b => b.pitchId === editId).forEach(b => { b.pitchPrice = getBookingPrice(db, b); });
        const idx = db.pitches.findIndex(p => p.id === editId);
        if (idx !== -1) db.pitches[idx] = pitchObj;
    } else {
        db.pitches.push(pitchObj);
    }

    if (!savePitchData(db)) return;
    pitchModal.hide();
    renderPitches();
    showToast(editId ? `Đã cập nhật thông tin ${pitchObj.name}!` : `Đã thêm ${pitchObj.name} thành công!`, 'success');
}

function deletePitch(pitchId) {
    const db = getPitchData();
    const pitch = db.pitches.find(p => p.id === pitchId);
    if (!pitch) return;

    const hasBookings = db.bookings.some(b => b.pitchId === pitchId);
    if (hasBookings) {
        showToast('Sân đã có lịch đặt. Tắt “Nhận lịch” để ngừng sử dụng và giữ lịch sử doanh thu.', 'warning');
        return;
    }
    const msg = `Bạn có chắc chắn muốn xóa "${pitch.name}"?`;

    opConfirm({
        title: 'Xóa sân bóng',
        message: msg,
        confirmText: 'Xóa sân',
        danger: true
    }).then(ok => {
        if (!ok) return;
        db.pitches = db.pitches.filter(p => p.id !== pitchId);
        if (!savePitchData(db)) return;
        renderPitches();
        showToast(`Đã xóa ${pitch.name}.`, 'info');
    });
}

function applyPitchesRoleUI() {
    const isMgr = canManage('pitches');
    document.getElementById('btnAddPitch').hidden = !isMgr;
    document.getElementById('pitchStatusFilter').setAttribute('aria-label', 'Lọc theo trạng thái sân');
    document.getElementById('pitchPageTitle').innerText = isMgr ? 'Sân bóng' : 'Sân bóng và bảng giá';
    renderPitches();
}

window.onAuthStateChanged = function() { applyPitchesRoleUI(); };
applyPitchesRoleUI();
