let selectedDate = getTodayISO();
let currentPeriod = 'all';
let currentPitchType = 'all';
const bookingModal = new bootstrap.Modal(document.getElementById('bookingModal'));
const matchBoardModal = new bootstrap.Modal(document.getElementById('matchBoardModal'));
const joinMatchModal = new bootstrap.Modal(document.getElementById('joinMatchModal'));

document.getElementById('bookingDatePicker').value = selectedDate;

function onDateChange() {
    setDate(document.getElementById('bookingDatePicker').value || getTodayISO());
}

function shiftDate(days) {
    setDate(shiftISO(selectedDate, days));
}

function goToToday() { setDate(getTodayISO()); }

function filterPeriod(period, btn) {
    currentPeriod = period;
    document.querySelectorAll('#periodFilterGroup .btn').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', b === btn); });
    renderSchedule();
}

function filterPitchType(type, btn) {
    currentPitchType = type;
    document.querySelectorAll('#pitchTypeFilterGroup .btn').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', b === btn); });
    renderSchedule();
}

function minutesToTimeStr(totalMin) {
    const clamped = Math.max(0, Math.min(23 * 60 + 45, totalMin));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function isBookingPast(b) {
    const today = getTodayISO();
    if (!b || !b.date) return false;
    if (b.date < today) return true;
    if (b.date > today) return false;
    const nowD = new Date();
    const nowMin = nowD.getHours() * 60 + nowD.getMinutes();
    return timeToMinutes(b.endTime || b.startTime || '00:00') <= nowMin;
}

function updateOpenMatchCounter(db) {
    const today = getTodayISO();
    const openCount = (db.bookings || []).filter(b =>
        b.match && b.match.enabled && b.match.status === 'open' && (b.date || '') >= today && !isBookingPast(b)
    ).length;
    const el = document.getElementById('openMatchCount');
    el.innerText = openCount;
    el.hidden = openCount === 0;
}

// Cùng điều kiện với thông báo Lịch sân, kể cả các ngày ngoài tuần đang xem.
const dueDialog = document.getElementById('dueModal');
const dueModal = new bootstrap.Modal(dueDialog);
const dueButton = document.getElementById('dueBookings');
function renderDueBookings(db) {
    const rows = canManage('bookings') ? db.bookings.filter(b => bookingDue(db,b) > 0) : [];
    dueButton.hidden = !rows.length;
    document.getElementById('dueCount').textContent = rows.length;
    const list = document.getElementById('dueList');
    list.textContent = '';
    if (!rows.length) {
        dueModal.hide();
        return;
    }
    rows.sort((a,b) => (a.date+a.startTime).localeCompare(b.date+b.startTime));
    const sum = rows.reduce((n,b) => n+bookingDue(db,b),0);
    document.getElementById('dueSummary').textContent = `${rows.length} ca · Còn thu ${formatVND(sum)} · Tất cả các ngày`;
    for (const b of rows) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const pitch = db.pitches.find(p => p.id === b.pitchId)?.name || b.pitchId;
        btn.innerHTML = `<span><strong>${escapeHtml(b.customer)}</strong>
            <small>${escapeHtml(pitch)} · ${formatDateVN(b.date)} · ${escapeHtml(getBookingTimeLabel(db,b))}</small></span>
            <b>${formatVND(bookingDue(db,b))}</b><i class="bi bi-chevron-right" aria-hidden="true"></i>`;
        btn.onclick = () => {
            dueDialog.addEventListener('hidden.bs.modal', () => {
                if (!canManage('bookings')) return;
                setDate(b.date);
                openEditBookingModal(b.id);
            }, {once:true});
            dueModal.hide();
        };
        list.appendChild(btn);
    }
}
dueButton.onclick = () => {
    renderDueBookings(getPitchData());
    if (!dueButton.hidden) dueModal.show();
};
window.addEventListener('openpitch:store-updated', () => renderSchedule());


function toggleBookingMatchFields() {
    const enabled = document.getElementById('bkMatchEnabled').checked;
    document.getElementById('bkMatchFieldsWrap').classList.toggle('d-none', !enabled);
}

const WEEKDAYS_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const WEEKDAYS_LONG = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];

function shiftISO(iso, days) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d + days);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function setDate(iso) {
    scheduleSlide = iso === selectedDate ? '' : (iso > selectedDate ? 'from-right' : 'from-left');
    selectedDate = iso;
    document.getElementById('bookingDatePicker').value = iso;
    renderSchedule(true);
}

// Dải 7 ngày: chọn ngày bằng một chạm, thấy luôn ngày nào đông
function renderWeekStrip(db) {
    const monday = shiftISO(selectedDate, -getDayIndexFromISO(selectedDate));
    const today = getTodayISO();
    document.getElementById('weekStrip').innerHTML = WEEKDAYS_SHORT.map((label, i) => {
        const iso = shiftISO(monday, i);
        const count = db.bookings.filter(b => b.date === iso).length;
        const active = iso === selectedDate;
        return `<button type="button" class="day ${active ? 'active' : ''} ${iso === today ? 'today' : ''}" ${active ? 'aria-current="date"' : ''}
            aria-label="${WEEKDAYS_LONG[i]} ${formatDateVN(iso)}, ${count} ca đã đặt" onclick="setDate('${iso}')">
            <span class="d-name">${iso === today ? `<span class="d-none d-md-inline">Hôm nay</span><span class="d-md-none">${label}</span>` : label}</span>
            <span class="d-num">${Number(iso.slice(8))}</span>
            <span class="d-count">${count ? `${count} ca` : '–'}</span>
        </button>`;
    }).join('');
}

function getBookingLook(b) {
    const match = b.match && b.match.enabled ? b.match : null;
    if (match && match.status === 'open') return { cls: 'is-open', label: 'Tìm đối', icon: 'bi-megaphone-fill' };
    if (match && match.status === 'matched') return { cls: 'is-matched', label: 'Đã chốt kèo', icon: 'bi-people-fill' };
    if (b.status === 'playing') return { cls: 'is-playing', label: 'Đang đá', icon: 'bi-play-fill' };
    if (b.status === 'tournament') return { cls: 'is-tour', label: 'Giải đấu', icon: 'bi-trophy-fill' };
    return { cls: 'is-booked', label: 'Đã đặt', icon: 'bi-check-circle-fill' };
}

function buildBookingBlock(db, b, top, height, isBkMgr, curUser) {
    const username = curUser ? curUser.username.toLowerCase() : '';
    const match = b.match && b.match.enabled ? b.match : null;
    const isMine = Boolean(username && b.bookedBy && b.bookedBy.toLowerCase() === username);
    const isMyJoined = Boolean(username && match && match.status === 'matched' && match.opponentBy && match.opponentBy.toLowerCase() === username);
    const isOpen = Boolean(match && match.status === 'open');
    const look = getBookingLook(b);
    const id = escapeHtml(String(b.id));
    const time = `${escapeHtml(b.startTime)}–${escapeHtml(b.endTime)}`;
    const vs = match && match.status === 'matched' && match.opponentName ? ` – ${escapeHtml(match.opponentName)}` : '';
    const pos = `style="--top:${top};--len:${height}"`;
    const size = height < .5 ? 'xs quarter' : height < 1 ? 'xs' : (height < 1.5 ? 'sm' : '');

    if (isBkMgr || isMine) {
        const amount=getBookingPrice(db,b);
        const fullPrice=formatVND(amount);
        const shortPrice=amount % 1000 === 0 ? (amount/1000).toLocaleString('vi-VN')+'k' : fullPrice;
        return `<button type="button" class="block ${look.cls} ${size}" ${pos} data-id="${id}" onclick="openEditBookingModal(this.dataset.id)"
            title="${escapeHtml(b.customer)}, ${time}, ${escapeHtml(b.phone || '')}${(b.drinks || []).length ? `. Nước: ${escapeHtml(getBookingDrinksText(b))}` : ''}">
            <span class="b-name"><i class="bi ${look.icon}" aria-hidden="true"></i>${escapeHtml(b.customer)}${vs}</span>
            <span class="b-meta">${time} <span class="b-price" title="${fullPrice}"><span class="price-full">${fullPrice}</span><span class="price-short">${shortPrice}</span></span>${(b.drinks || []).length ? `<span class="b-drink" aria-label="nước uống"><i class="bi bi-cup-straw" aria-hidden="true"></i>${b.drinks.reduce((s, d) => s + d.qty, 0)}</span>` : ''}</span>
            <span class="b-foot"><span class="b-label">${isMine && !isBkMgr ? 'Lịch của bạn' : look.label}</span>${b.paid ? '<span class="b-paid">Đã thu</span>' : '<span class="b-unpaid">Chưa thu</span>'}</span>
            ${b.phone ? `<span class="b-extra">${escapeHtml(b.phone)}</span>` : ''}
        </button>`;
    }
    if (isOpen || isMyJoined) {
        return `<button type="button" class="block ${look.cls} ${size}" ${pos} data-id="${id}" onclick="openJoinMatchModal(this.dataset.id)"
            title="${isOpen ? 'Bấm để nhận kèo' : 'Bấm để xem hoặc hủy kèo'}">
            <span class="b-name"><i class="bi ${look.icon}" aria-hidden="true"></i>${escapeHtml(b.customer)}${vs}</span>
            <span class="b-meta">${time}</span>
            <span class="b-foot">${isOpen ? 'Nhận kèo' : 'Kèo bạn nhận'}</span>
            ${isOpen ? `<span class="b-extra">${escapeHtml(match.level || 'Trung bình')}, chia ${escapeHtml(match.splitType || '50 - 50')}</span>` : ''}
        </button>`;
    }
    return `<div class="block is-taken ${size}" ${pos}>
        <span class="b-name"><i class="bi bi-lock-fill" aria-hidden="true"></i>Đã kín</span><span class="b-meta">${time}</span>
    </div>`;
}

// Tóm tắt trong ngày: số ca, khung giờ vàng còn trống, mức lấp đầy
function renderDayStats(dayBookings, pitches, slots, nowMin) {
    let total = 0, used = 0, free = 0, freePeak = 0;
    pitches.filter(p => p.status !== 'maintenance').forEach(p => slots.forEach(sl => {
        const a = timeToMinutes(sl.start), c = timeToMinutes(sl.end);
        total++;
        const busy = dayBookings.some(b => b.pitchId === p.id && timeToMinutes(b.startTime) < c && timeToMinutes(b.endTime) > a);
        if (busy) used++;
        if (!busy && a > nowMin) { free++; if (sl.isPeak) freePeak++; }
    }));
    const pct = total ? Math.min(100, Math.round(used / total * 100)) : 0;
    document.getElementById('dayStats').innerHTML = `
        <span class="day-total"><strong>${dayBookings.length}</strong>Ca đã đặt</span>
        <span class="day-total ${freePeak?'hot':'vacant'}"><strong>${freePeak||free}</strong>${freePeak?'Giờ vàng trống':'Khung trống'}</span>
        <span class="ring" style="--p:${pct}" role="img" title="Tỷ lệ lấp đầy" aria-label="Lấp đầy ${pct}%"><b>${pct}%</b></span>`;
}

// Rê tới ô nào thì giờ và tên sân tương ứng sáng lên
function initScheduleCrosshair() {
    const box = document.getElementById('schedule');
    const clear = () => box.querySelectorAll('.hl').forEach(el => el.classList.remove('hl'));
    const highlight = e => {
        const cell = e.target.closest('button.free, .block');
        clear();
        if (!cell) return;
        const col = cell.parentElement;
        const colIdx = [...box.querySelectorAll('.s-col')].indexOf(col);
        const heads = box.querySelectorAll('.s-head');
        if (heads[colIdx]) heads[colIdx].classList.add('hl');
        const row = Math.floor(parseFloat(cell.style.getPropertyValue('--top')) + .001);
        const time = box.querySelectorAll('.s-time')[row];
        if (time) time.classList.add('hl');
    };
    box.addEventListener('pointerover',highlight);
    box.addEventListener('focusin',highlight);
    box.addEventListener('focusout',clear);
    box.addEventListener('pointerleave',clear);
}

const rowHeight = box => box.querySelector('.s-time').offsetHeight;
let scheduleSlide = '';
let justBookedId = '';

function renderSchedule(scrollToNow = false) {
    const db = getPitchData();
    syncSidebarAlertBadge();
    updateOpenMatchCounter(db);
    renderDueBookings(db);
    renderWeekStrip(db);

    const dayBookings = db.bookings.filter(b => b.date === selectedDate && b.startTime && b.endTime);
    document.getElementById('selectedDateSummary').innerText =
        `${WEEKDAYS_LONG[getDayIndexFromISO(selectedDate)]}, ${formatDateVN(selectedDate)}`;

    const box = document.getElementById('schedule');
    const pitches = db.pitches.filter(p => currentPitchType === 'all' || p.type === currentPitchType);
    const slots = db.timeSlots.filter(s => currentPeriod === 'all' || s.period === currentPeriod);

    if (pitches.length === 0 || slots.length === 0) {
        document.getElementById('dayStats').textContent = '';
        box.className = '';
        box.innerHTML = db.pitches.length === 0
            ? `<div class="empty"><i class="bi bi-grid-1x2"></i><strong>Cụm sân này chưa có sân bóng</strong>
                ${canManage('pitches') ? '<a class="btn btn-pitch" href="pitches.html">Thêm sân đầu tiên</a>' : '<span>Chọn cụm sân khác ở thanh trên cùng để đặt.</span>'}</div>`
            : `<div class="empty"><i class="bi bi-funnel"></i><strong>Không có ${escapeHtml(currentPitchType.toLowerCase())}</strong>
                <button type="button" class="btn btn-line" onclick="document.querySelector('#pitchTypeFilterGroup .btn').click()">Xem mọi loại sân</button></div>`;
        return;
    }

    const user = getCurrentUser();
    const isBkMgr = canManage('bookings');
    const isToday = selectedDate === getTodayISO();
    const isPastDay = selectedDate < getTodayISO();
    const nowD = new Date();
    const nowMin = nowD.getHours() * 60 + nowD.getMinutes();
    const dayStart = timeToMinutes(slots[0].start);
    const dayEnd = timeToMinutes(slots[slots.length - 1].end);
    const toRow = min => +((min - dayStart) / 60).toFixed(4);

    const visibleBookings = dayBookings.filter(b => pitches.some(p => p.id === b.pitchId && p.status !== 'maintenance')
        && timeToMinutes(b.startTime) < dayEnd && timeToMinutes(b.endTime) > dayStart);
    renderDayStats(visibleBookings, pitches, slots, isToday ? nowMin : (isPastDay ? 1440 : -1));

    const showNow=isToday && nowMin>=dayStart && nowMin<dayEnd;
    const pitchIcon=`<svg class="pitch-glyph" viewBox="0 0 36 26" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <rect x="1" y="1" width="34" height="24" rx="3"/><path d="M18 1v24M1 7h6v12H1M35 7h-6v12h6"/>
        <circle cx="18" cy="13" r="4.5"/></svg>`;
    const headHtml=`<div class="s-corner">${showNow?
        `<span class="time-live" aria-label="Hiện tại ${minutesToTimeStr(nowMin)}">${minutesToTimeStr(nowMin)}</span>`:
        '<i class="bi bi-clock" aria-hidden="true"></i> Giờ'}</div>`+pitches.map(p=>{
        const locked=p.status==='maintenance';
        const parts=p.name.match(/^(.+?)\s+\(([^()]+)\)$/);
        const name=parts&&!locked?parts[1]:p.name;
        const subtitle=p.type.replace(/^Sân /,'')+(parts?' · '+parts[2]:'');
        return `<div class="s-head ${locked?'maintenance':''}" title="${escapeHtml(p.name+' · '+p.type)}">
            ${locked?'<i class="bi bi-tools" aria-hidden="true"></i>':pitchIcon}
            <div><strong class="truncate">${escapeHtml(name)}</strong>
            <span>${locked?'Bảo trì':escapeHtml(subtitle)}</span></div></div>`;
    }).join('');
    const timeHtml=`<div class="s-times">${slots.map(s=>`<div class="s-time ${s.isPeak?'peak':''}" ${s.isPeak?'title="Giờ vàng"':''}>
        ${s.isPeak?'<i class="bi bi-lightning-charge-fill" aria-label="Giờ vàng"></i>':''}<span>${escapeHtml(s.start)}</span></div>`).join('')}</div>`;
    
    const colsHtml = pitches.map((p, colIdx) => {
        const list = dayBookings
            .filter(b => b.pitchId === p.id)
            .map(b => ({ b, s: timeToMinutes(b.startTime), e: timeToMinutes(b.endTime) }))
            .filter(x => x.s < dayEnd && x.e > dayStart)
            .sort((x, y) => x.s - y.s);
        const locked = p.status === 'maintenance';
        const pid = escapeHtml(p.id);
        let html = '';

        // Khoảng trống trong từng khung giờ = khung giờ trừ đi các ca đã đặt
        if (!locked) slots.forEach(slot => {
            const slotS = timeToMinutes(slot.start), slotE = timeToMinutes(slot.end);
            let gaps = [[slotS, slotE]];
            list.forEach(x => {
                gaps = gaps.flatMap(([a, c]) => (x.e <= a || x.s >= c) ? [[a, c]] : [[a, Math.max(a, x.s)], [Math.min(c, x.e), c]]).filter(([a, c]) => c - a >= 15);
            });
            const rate = slot.isPeak ? p.peakPrice : p.normalPrice;
            gaps.forEach(([a, c]) => {
                const past = isPastDay || (isToday && a <= nowMin);
                const from = minutesToTimeStr(a), to = minutesToTimeStr(c);
                const pos = `style="--top:${toRow(a)};--len:${(c - a) / 60}"`;
                html += past && !isBkMgr
                    ? `<div class="free is-past" ${pos} aria-label="Đã qua">–</div>`
                    : `<button type="button" class="free ${past ? 'is-past' : ''} ${c - a < 30 ? 'thin' : ''}" ${pos} data-pitch="${pid}" aria-label="Đặt ${escapeHtml(p.name)} ${from} đến ${to}, ${formatVND(rate)} một giờ"
                        title="${escapeHtml(p.name)} · ${from}–${to} · ${formatVND(rate)}/giờ"
                        onclick="openNewBookingModal(this.dataset.pitch, '${from}', '${to}')"><span class="f-price">${formatCompact(rate)}</span><span class="f-add" aria-hidden="true"><i class="bi bi-plus-lg"></i><span>${from}</span></span></button>`;
            });
        });

        list.forEach(x => {
            const s = Math.max(x.s, dayStart), e = Math.min(x.e, dayEnd);
            html += buildBookingBlock(db, x.b, toRow(s), (e - s) / 60, isBkMgr, user);
        });
        if (locked) html += `<div class="s-locked"><i class="bi bi-tools" aria-hidden="true"></i>Đang bảo trì</div>`;
        return `<div class="s-col ${colIdx % 2 === 0 ? 'stripe' : ''}" style="--i:${colIdx}">${html}</div>`;
    }).join('');

    const nowHtml = showNow ? `<div class="s-nowline" aria-hidden="true" style="--top:${toRow(nowMin)}"></div>` : '';

    const prevScroll = { top: box.scrollTop, left: box.scrollLeft };
    box.className = 'sched';
    box.style.setProperty('--n', pitches.length);
    box.style.setProperty('--rows', slots.length);
    box.innerHTML = `<div class="s-grid ${scrollToNow ? `enter ${scheduleSlide}` : ''}">${headHtml}${timeHtml}${colsHtml}${nowHtml}</div>`;

    scheduleSlide = '';
    if (justBookedId) {
        const el = box.querySelector(`.block[data-id="${CSS.escape(justBookedId)}"]`);
        if (el) { el.classList.add('is-new'); box.scrollTop = Math.max(0, el.offsetTop - rowHeight(box)); box.scrollLeft = Math.max(0, el.parentElement.offsetLeft - box.clientWidth / 3); }
        justBookedId = '';
        return;
    }
    if (scrollToNow) {
        const rowH = box.querySelector('.s-time').offsetHeight;
        const firstBooked = Math.min(...dayBookings.map(b => timeToMinutes(b.startTime)), 17 * 60);
        const target = isToday ? nowMin : firstBooked;
        box.scrollTop = Math.max(0, (Math.floor(toRow(target)) - 1) * rowH);
    } else {
        box.scrollTop = prevScroll.top;
        box.scrollLeft = prevScroll.left;
    }
}

function formatCompact(v) {
    const n = Number(v) || 0;
    if (n >= 1000000) return (n / 1000000).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + 'tr';
    return Math.round(n / 1000) + 'k';
}

function populatePitchSelect(selectedPitchId, includeMaintenanceId = '') {
    const db = getPitchData();
    const sel = document.getElementById('bkPitchId');
    const available = (db.pitches || []).filter(
        p => p.status !== 'maintenance' || (includeMaintenanceId && p.id === includeMaintenanceId)
    );

    if (available.length === 0) {
        sel.innerHTML = `<option value="">-- Không có sân nào đang mở --</option>`;
        return;
    }

    sel.innerHTML = available.map(p => {
        const suffix = p.status === 'maintenance' ? ' - Đang bảo trì' : '';
        return `<option value="${escapeHtml(p.id)}" ${p.id === selectedPitchId ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.type)}${suffix})</option>`;
    }).join('');
}

function bookingQuote(db, pitchId, start, end) {
    const old = db.bookings.find(b => b.id === document.getElementById('bkId').value);
    const same = old && old.pitchId === pitchId && old.startTime === start && old.endTime === end
        && old.date === document.getElementById('bkDate').value;
    return same ? getBookingPrice(db, old) : quotePitch(db, pitchId, start, end);
}

function updateModalPricePreview() {
    const db = getPitchData();
    const pitchId = document.getElementById('bkPitchId').value;
    const startTime = document.getElementById('bkStartTime').value;
    const endTime = document.getElementById('bkEndTime').value;
    const durBadge = document.getElementById('bkDurationBadge');

    if (!pitchId || !startTime || !endTime || timeToMinutes(endTime) <= timeToMinutes(startTime)) {
        document.getElementById('bkPricePreview').innerText = '0đ';
        bkPitchPrice = 0;
        syncDrinkUI();
        if (durBadge) durBadge.classList.add('d-none');
        return;
    }
    const diffMin = timeToMinutes(endTime) - timeToMinutes(startTime);
    const hrs = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    if (durBadge) {
        durBadge.innerText = hrs > 0 ? (mins > 0 ? `${hrs}g ${mins}p` : `${hrs} giờ`) : `${mins} phút`;
        durBadge.classList.remove('d-none');
    }
    const price = bookingQuote(db, pitchId, startTime, endTime);
    bkPitchPrice = price;
    document.getElementById('bkPricePreview').innerText = formatVND(price);
    syncDrinkUI();
}

/* =========================================================
   NƯỚC UỐNG ĐẶT KÈM
   ========================================================= */
let drinkPicks = {};      // { mã nước: số lượng }
let drinkEditing = null;  // lịch đang sửa, để giữ giá và lượng nước đã giữ trước đó

function resetDrinkPicks(booking = null) {
    drinkEditing = booking;
    drinkPicks = {};
    (booking && booking.drinks || []).forEach(d => { drinkPicks[d.productId] = d.qty; });
    toggleDrinkPanel(false);
}

function getDrinkPrice(p) {
    const old = (drinkEditing && drinkEditing.drinks || []).find(d => d.productId === p.id);
    return old ? Number(old.unitPrice) : getEffectiveSellPrice(p);
}

function toggleDrinkPanel(open) {
    const toggle = document.getElementById('bkDrinkToggle');
    const show = open === undefined ? toggle.getAttribute('aria-expanded') !== 'true' : open;
    let panel = document.getElementById('bkDrinkPanel');
    if (!panel) {
        panel = document.createElement('section');
        panel.id = 'bkDrinkPanel';
        panel.className = 'drinks';
        panel.setAttribute('aria-label', 'Danh sách nước uống');
    }
    // Máy tính: bảng nước mở bên phải form. Điện thoại: mở ngay dưới nút.
    const wide = window.matchMedia('(min-width: 992px)').matches;
    document.getElementById(wide ? 'bkDrinkSide' : 'bkDrinkInline').appendChild(panel);
    panel.hidden = !show;
    toggle.setAttribute('aria-expanded', String(show));
    document.getElementById('bkDialog').classList.toggle('with-side', show && wide);
    renderDrinkPanel();
    if (show && !wide) toggle.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderDrinkPanel() {
    const panel = document.getElementById('bkDrinkPanel');
    if (!panel) return;
    const db = getPitchData();
    const date = document.getElementById('bkDate').value || selectedDate;
    const drinks = db.products.filter(isDrinkProduct);
    panel.innerHTML = `
        <div class="drinks-head"><h3>Chọn nước uống</h3><button type="button" class="link small" id="bkDrinkClear" onclick="clearDrinks()">Bỏ chọn hết</button></div>
        ${drinks.length === 0 ? '<div class="empty"><i class="bi bi-cup-straw"></i><span>Cụm sân này chưa có nước uống</span></div>' : `
        <ul class="drinks-list">${drinks.map(p => {
            const left = getDrinkStockOn(p, date) + getHeldDrinkQty(drinkEditing, p.id, date);
            const price = getDrinkPrice(p);
            const name = escapeHtml(p.name), id = escapeHtml(p.id);
            return `<li data-id="${id}" data-left="${left}">
                ${p.image ? `<img class="inv-thumb" src="${escapeHtml(p.image)}" alt="" onerror="handleProductImgError(this, 'bi-cup-straw', true)">` : '<span class="inv-thumb-fallback"><i class="bi bi-cup-straw"></i></span>'}
                <span class="grow"><strong class="d-name">${name}</strong>
                    <span class="small muted d-block"><b class="h-num">${price > 0 ? formatVND(price) : 'Miễn phí'}</b> ${price > 0 ? `mỗi ${escapeHtml((p.unit || '').toLowerCase())}` : ''}${left <= 0 ? ', <span class="text-danger">tạm hết</span>' : (left <= 24 ? `, còn ${left}` : '')}</span></span>
                <span class="qty" role="group" aria-label="Số lượng ${name}">
                    <button type="button" class="dq-minus" onclick="stepDrink(this, -1)" aria-label="Bớt ${name}"><i class="bi bi-dash"></i></button>
                    <input type="number" inputmode="numeric" min="0" max="${left}" value="0" aria-label="Số lượng ${name}" onchange="setDrink(this)" onfocus="this.select()">
                    <button type="button" class="dq-plus" onclick="stepDrink(this, 1)" aria-label="Thêm ${name}"><i class="bi bi-plus"></i></button>
                </span></li>`;
        }).join('')}</ul>`}`;
    syncDrinkUI();
}

function setDrinkQty(li, qty) {
    const left = Number(li.dataset.left);
    const next = Math.max(0, Math.min(left, Math.floor(Number(qty) || 0)));
    if (Number(qty) > left) showToast(left > 0 ? `Chỉ còn ${left} phần dùng được vào ngày này.` : 'Món này đang tạm hết.', 'warning');
    if (next > 0) drinkPicks[li.dataset.id] = next; else delete drinkPicks[li.dataset.id];
    syncDrinkUI();
}
function stepDrink(btn, delta) {
    const li = btn.closest('li');
    setDrinkQty(li, (drinkPicks[li.dataset.id] || 0) + delta);
}
function setDrink(input) { setDrinkQty(input.closest('li'), input.value); }
function clearDrinks() { drinkPicks = {}; syncDrinkUI(); }

// Cập nhật số lượng, dòng tóm tắt và tổng tiền mà không vẽ lại danh sách (giữ tiêu điểm bàn phím)
function syncDrinkUI() {
    const db = getPitchData();
    let total = 0, count = 0;
    const names = [];
    Object.entries(drinkPicks).forEach(([pid, qty]) => {
        const p = db.products.find(x => x.id === pid);
        if (!p) { delete drinkPicks[pid]; return; }
        total += getDrinkPrice(p) * qty;
        count += qty;
        names.push(`${qty} ${p.name}`);
    });
    document.querySelectorAll('#bkDrinkPanel .drinks-list > li').forEach(li => {
        const qty = drinkPicks[li.dataset.id] || 0;
        li.classList.toggle('on', qty > 0);
        li.classList.toggle('out', Number(li.dataset.left) <= 0);
        li.querySelector('input').value = qty;
        li.querySelector('input').disabled = Number(li.dataset.left) <= 0;
        li.querySelector('.dq-minus').disabled = qty <= 0;
        li.querySelector('.dq-plus').disabled = qty >= Number(li.dataset.left);
    });
    const clear = document.getElementById('bkDrinkClear');
    if (clear) clear.hidden = count === 0;
    document.getElementById('bkDrinkToggle').classList.toggle('has', count > 0);
    document.getElementById('bkDrinkSummary').innerText = count ? names.join(', ') : 'Có sẵn tại sân khi đội tới, chọn món và số lượng';
    document.getElementById('bkDrinkLine').classList.toggle('d-none', count === 0);
    document.getElementById('bkSumLine').classList.toggle('d-none', count === 0);
    document.getElementById('bkDrinkTotal').innerText = formatVND(total);
    opMotion.countTo(document.getElementById('bkSumTotal'), total + bkPitchPrice, formatVND);
    updateBalance(total);
}

function updateBalance(drinkTotal) {
    const box = document.getElementById('bkBalance');
    const dep = Number(document.getElementById('bkDeposit').value) || 0;
    box.hidden = !canManage('bookings') || !dep;
    if (box.hidden) return;
    if (drinkTotal === undefined) { syncDrinkUI(); return; }
    const paid = document.getElementById('bkPaid').checked;
    box.textContent = dep > bkPitchPrice ? 'Tiền cọc không được vượt tiền sân.'
        : paid ? 'Đã thu đủ, gồm cả tiền cọc.' : 'Còn thu sau cọc · ' + formatVND(bkPitchPrice + drinkTotal - dep);
}

let bkPitchPrice = 0;

function openNewBookingModal(pitchId = '', startTime = '17:00', endTime = '18:00', defaultEnableMatch = false) {
    if (!getCurrentUser()) {
        requireLoginForAction('đặt lịch sân bóng', () => openNewBookingModal(pitchId, startTime, endTime, defaultEnableMatch));
        return;
    }
    const db = getPitchData();
    if (!db.pitches.some(p => p.status !== 'maintenance')) return showToast('Hiện chưa có sân mở nhận lịch.', 'info');
    if (pitchId) {
        const targetPitch = (db.pitches || []).find(p => p.id === pitchId);
        if (targetPitch && targetPitch.status === 'maintenance') {
            showToast(`Sân "${targetPitch.name}" đang tạm khóa bảo trì, vui lòng chọn sân khác!`, 'warning');
            return;
        }
    }

    const user = getCurrentUser();
    const isBkMgr = canManage('bookings');

    document.getElementById('bookingModalTitle').innerText = defaultEnableMatch
        ? 'Đặt sân và đăng kèo'
        : 'Đặt sân';
    document.getElementById('bkId').value = '';
    document.getElementById('bkDate').value = selectedDate;
    populatePitchSelect(pitchId);
    fillTimeSelect(document.getElementById('bkStartTime'), startTime);
    fillTimeSelect(document.getElementById('bkEndTime'), endTime);
    document.getElementById('bkCustomer').value = isBkMgr ? '' : (user.fullName || '');
    document.getElementById('bkPhone').value = isBkMgr ? '' : (user.phone || '');
    document.getElementById('bkStatus').value = 'booked';
    document.getElementById('bkDeposit').value = 0;
    document.getElementById('bkNote').value = '';
    document.getElementById('bkPaid').checked = false;
    resetDrinkPicks();

    document.getElementById('bkMatchEnabled').checked = Boolean(defaultEnableMatch);
    document.getElementById('bkMatchLevel').value = 'Trung bình';
    document.getElementById('bkMatchSplit').value = '50 - 50';
    document.getElementById('bkMatchNote').value = '';
    document.getElementById('bkMatchOpponentBox').classList.add('d-none');
    document.getElementById('bkMatchOpponentInfo').innerHTML = '';
    toggleBookingMatchFields();

    document.getElementById('bkStaffOnlyFields').classList.toggle('d-none', !isBkMgr);
    document.getElementById('bkStaffPaidSwitch').classList.toggle('d-none', !isBkMgr);
    document.getElementById('btnDeleteBooking').classList.add('d-none');
    updateModalPricePreview();
    bookingModal.show();
}

function openEditBookingModal(bookingId) {
    const db = getPitchData();
    const b = db.bookings.find(item => item.id === bookingId);
    if (!b) return;

    const user = getCurrentUser();
    const isBkMgr = canManage('bookings');
    const isMyBooking = Boolean(user && b.bookedBy && b.bookedBy.toLowerCase() === user.username.toLowerCase());
    if (!isBkMgr && !isMyBooking) {
        showToast('Bạn chỉ có thể xem hoặc hủy lịch đặt của chính mình.', 'warning');
        return;
    }
    if (!isBkMgr && b.paid) {
        showToast('Lịch này đã thanh toán, vui lòng liên hệ chủ sân nếu cần thay đổi.', 'info');
        return;
    }

    document.getElementById('bkStaffOnlyFields').classList.toggle('d-none', !isBkMgr);
    document.getElementById('bkStaffPaidSwitch').classList.toggle('d-none', !isBkMgr);
    document.getElementById('bookingModalTitle').innerText = isBkMgr ? `Lịch #${b.id}` : `Lịch của bạn #${b.id}`;
    document.getElementById('bkId').value = b.id;
    document.getElementById('bkDate').value = b.date || selectedDate;
    populatePitchSelect(b.pitchId, b.pitchId);
    fillTimeSelect(document.getElementById('bkStartTime'), b.startTime || '17:00');
    fillTimeSelect(document.getElementById('bkEndTime'), b.endTime || '18:00');
    document.getElementById('bkCustomer').value = b.customer;
    document.getElementById('bkPhone').value = b.phone;
    document.getElementById('bkStatus').value = b.status;
    document.getElementById('bkDeposit').value = b.deposit || 0;
    document.getElementById('bkNote').value = b.note || '';
    document.getElementById('bkPaid').checked = Boolean(b.paid);
    resetDrinkPicks(b);

    const match = b.match && b.match.enabled ? b.match : null;
    document.getElementById('bkMatchEnabled').checked = Boolean(match);
    document.getElementById('bkMatchLevel').value = (match && match.level) || 'Trung bình';
    document.getElementById('bkMatchSplit').value = (match && match.splitType) || '50 - 50';
    document.getElementById('bkMatchNote').value = (match && match.note) || '';
    toggleBookingMatchFields();

    const oppBox = document.getElementById('bkMatchOpponentBox');
    const oppInfo = document.getElementById('bkMatchOpponentInfo');
    if (match && match.status === 'matched' && match.opponentName) {
        oppInfo.innerHTML = `
            <strong>Đã chốt đối: ${escapeHtml(match.opponentName)}</strong>
            <div>SĐT: <strong>${escapeHtml(match.opponentPhone || 'Chưa có')}</strong>${match.opponentNote ? `, ${escapeHtml(match.opponentNote)}` : ''}</div>
        `;
        oppBox.classList.remove('d-none');
    } else {
        oppInfo.innerHTML = '';
        oppBox.classList.add('d-none');
    }

    document.getElementById('btnDeleteBooking').classList.remove('d-none');
    updateModalPricePreview();
    bookingModal.show();
}

function clearMatchOpponentFromModal() {
    const id = document.getElementById('bkId').value;
    if (!id) return;
    opConfirm({
        title: 'Hủy đối thủ đã cáp kèo',
        message: 'Bạn muốn hủy đội đối thủ hiện tại và mở lại trạng thái Đang tìm đối?',
        confirmText: 'Mở tìm đối lại',
        danger: true
    }).then(ok => {
        if (!ok) return;
        const db = getPitchData();
        const b = db.bookings.find(item => item.id === id);
        if (!b || !b.match) return;
        b.match.status = 'open';
        delete b.match.opponentName;
        delete b.match.opponentPhone;
        delete b.match.opponentNote;
        delete b.match.opponentBy;
        delete b.match.matchedAt;
        if (!savePitchData(db)) return;
        document.getElementById('bkMatchOpponentBox').classList.add('d-none');
        document.getElementById('bkMatchOpponentInfo').innerHTML = '';
        renderSchedule();
        showToast('Đã hủy đối thủ cũ và mở tìm đối lại!', 'info');
    });
}

function saveBooking(e) {
    e.preventDefault();
    const db = getPitchData();
    const id = document.getElementById('bkId').value;
    const date = document.getElementById('bkDate').value;
    const pitchId = document.getElementById('bkPitchId').value;
    const startTime = document.getElementById('bkStartTime').value;
    const endTime = document.getElementById('bkEndTime').value;

    if (!pitchId) {
        showToast('Vui lòng chọn sân bóng đang mở nhận lịch!', 'warning');
        return;
    }

    const startMin = timeToMinutes(startTime);
    const endMin = timeToMinutes(endTime);
    if (endMin <= startMin) {
        showToast('Giờ kết thúc phải lớn hơn giờ bắt đầu!', 'warning');
        return;
    }

    const conflict = db.bookings.find(b =>
        b.id !== id &&
        b.date === date &&
        b.pitchId === pitchId &&
        b.startTime && b.endTime &&
        startMin < timeToMinutes(b.endTime) &&
        endMin > timeToMinutes(b.startTime)
    );

    if (conflict) {
        showToast(`Trùng lịch${canManage('bookings') ? " với " + conflict.customer : ""} (${conflict.startTime} - ${conflict.endTime}) ngày ${formatDateVN(date)}!`, 'danger');
        return;
    }

    const user = getCurrentUser();
    const isBkMgr = canManage('bookings');
    const existingBk = id ? db.bookings.find(b => b.id === id) : null;

    const custName = document.getElementById('bkCustomer').value.trim();
    const custPhone = document.getElementById('bkPhone').value.trim();
    if (!custName) {
        showToast('Vui lòng nhập tên người đặt sân!', 'warning');
        return;
    }
    if (custPhone && !/^(\+84|0)\d{9,10}$/.test(custPhone.replace(/[\s.-]/g, ''))) {
        showToast('Số điện thoại chưa đúng định dạng (VD: 0905123456).', 'warning');
        return;
    }
    if (!isBkMgr) {
        const nowD = new Date();
        const nowMin = nowD.getHours() * 60 + nowD.getMinutes();
        if (date < getTodayISO() || (date === getTodayISO() && startMin <= nowMin)) {
            showToast('Không thể đặt sân vào khung giờ đã qua. Vui lòng chọn giờ khác!', 'warning');
            return;
        }
    }

    const pitch = db.pitches.find(p => p.id === pitchId);
    if (!user || (id && !existingBk) || (!isBkMgr && existingBk && (existingBk.bookedBy !== user.username || existingBk.paid))) {
        return showToast('Không thể thay đổi lịch này. Vui lòng kiểm tra lại tài khoản.', 'warning');
    }
    if (!pitch || (pitch.status === 'maintenance' && !(existingBk && existingBk.pitchId === pitchId && existingBk.date === date
        && existingBk.startTime === startTime && existingBk.endTime === endTime))) {
        return showToast('Sân không nhận lịch vào thời gian này.', 'warning');
    }
    const pitchPrice = bookingQuote(db, pitchId, startTime, endTime);
    const deposit = isBkMgr ? Number(document.getElementById('bkDeposit').value) || 0 : Number(existingBk?.deposit || 0);
    if (deposit < 0 || deposit > pitchPrice) return showToast('Tiền cọc phải từ 0đ đến ' + formatVND(pitchPrice) + '.', 'warning');
    const shortage = findDrinkShortage(db, drinkPicks, date, existingBk);
    if (shortage) {
        showToast(`${shortage.name} chỉ còn ${shortage.left} ${shortage.unit} dùng được vào ngày ${formatDateVN(date)}.`, 'warning');
        toggleDrinkPanel(true);
        return;
    }

    const matchEnabled = document.getElementById('bkMatchEnabled').checked;
    let matchObj = null;
    if (matchEnabled) {
        const prevMatch = existingBk && existingBk.match ? existingBk.match : null;
        const keepMatched = Boolean(prevMatch && prevMatch.status === 'matched' && prevMatch.opponentName);
        matchObj = {
            enabled: true,
            status: keepMatched ? 'matched' : 'open',
            level: document.getElementById('bkMatchLevel').value,
            splitType: document.getElementById('bkMatchSplit').value,
            note: document.getElementById('bkMatchNote').value.trim()
        };
        if (keepMatched) {
            matchObj.opponentName = prevMatch.opponentName;
            matchObj.opponentPhone = prevMatch.opponentPhone || '';
            matchObj.opponentNote = prevMatch.opponentNote || '';
            matchObj.opponentBy = prevMatch.opponentBy || '';
            matchObj.matchedAt = prevMatch.matchedAt || '';
        }
    }

    const bookingObj = {
        id: id || genId('HD'),
        date,
        pitchId,
        startTime,
        endTime,
        customer: custName,
        phone: custPhone,
        status: isBkMgr ? document.getElementById('bkStatus').value : ((existingBk && existingBk.status) || 'booked'),
        deposit, pitchPrice,
        note: document.getElementById('bkNote').value.trim(),
        paid: isBkMgr ? document.getElementById('bkPaid').checked : Boolean(existingBk && existingBk.paid),
        bookedBy: existingBk ? (existingBk.bookedBy || '') : (user ? user.username : ''),
        dayIndex: getDayIndexFromISO(date),
        match: matchObj
    };

    if (id) {
        const idx = db.bookings.findIndex(b => b.id === id);
        if (idx !== -1) db.bookings[idx] = bookingObj;
    } else {
        db.bookings.unshift(bookingObj);
    }

    // Trả nước của lần lưu trước về kho rồi giữ lại theo lựa chọn mới
    const oldDrinks = existingBk ? [...(existingBk.drinks || [])] : [];
    if (existingBk) releaseBookingDrinks(db, existingBk, true);
    reserveBookingDrinks(db, bookingObj, drinkPicks, oldDrinks);
    syncBookingDrinkOrder(db, bookingObj);

    if (!savePitchData(db)) return;
    justBookedId = bookingObj.id;
    bookingModal.hide();
    setDate(date);
    if (!id) opMotion.confetti();
    showToast(
        id
            ? `Đã cập nhật lịch #${id}!`
            : (matchObj ? `Đã đặt sân & đăng kèo tìm đối cho ${bookingObj.customer}!` : `Đã đặt sân thành công cho ${bookingObj.customer}!`),
        'success'
    );
}

function deleteBooking() {
    const id = document.getElementById('bkId').value;
    if (!id) return;
    const booking = getPitchData().bookings.find(b => b.id === id);
    const user = getCurrentUser();
    if (!booking || !user || (!canManage('bookings') && (booking.bookedBy !== user.username || booking.paid))) {
        return showToast('Bạn không thể hủy lịch này.', 'warning');
    }
    if (!canManage('bookings') && booking.deposit > 0) {
        return showToast('Lịch đã có tiền cọc. Vui lòng liên hệ sân để hủy và xử lý tiền cọc.', 'info');
    }
    opConfirm({
        title: 'Hủy lịch đặt sân',
        message: `Bạn chắc chắn muốn hủy lịch đặt sân #${id}?${drinkEditing && (drinkEditing.drinks || []).length ? ' Nước đặt kèm cũng được hủy.' : ''}`,
        confirmText: 'Hủy lịch',
        danger: true
    }).then(ok => {
        if (!ok) return;
        const db = getPitchData();
        releaseBookingDrinks(db, db.bookings.find(b => b.id === id)); // nước đã giữ quay về kho
        db.bookings = db.bookings.filter(b => b.id !== id);
        if (!savePitchData(db)) return;
        bookingModal.hide();
        renderSchedule();
        showToast(`Đã hủy lịch đặt #${id}.`, 'info');
    });
}

/* =========================================================
   CHỨC NĂNG SÀN CÁP KÈO & NHẬN KÈO GIAO HỮU
   ========================================================= */
function openMatchBoardModal() {
    renderMatchBoard();
    matchBoardModal.show();
}

function openNewMatchBooking() {
    matchBoardModal.hide();
    suggestBooking('', true);
}

function jumpToMatchDate(dateISO) {
    matchBoardModal.hide();
    setDate(dateISO);
}

function renderMatchBoard() {
    const db = getPitchData();
    const statusFilter = document.getElementById('matchFilterStatus').value;
    const scopeFilter = document.getElementById('matchFilterScope').value;
    const pitchTypeFilter = document.getElementById('matchFilterPitchType').value;
    const today = getTodayISO();
    const curUser = getCurrentUser();
    const isBkMgr = canManage('bookings');

    const pitchMap = {};
    (db.pitches || []).forEach(p => { pitchMap[p.id] = p; });

    const list = (db.bookings || [])
        .filter(b => b.match && b.match.enabled)
        .filter(b => statusFilter === 'all' || b.match.status === statusFilter)
        .filter(b => {
            if (scopeFilter === 'selectedDate') return b.date === selectedDate;
            if (scopeFilter === 'upcoming') return (b.date || '') >= today;
            return true;
        })
        .filter(b => {
            if (pitchTypeFilter === 'all') return true;
            const p = pitchMap[b.pitchId];
            return p && p.type === pitchTypeFilter;
        })
        .sort((a, b) => {
            const dCmp = (a.date || '').localeCompare(b.date || '');
            if (dCmp !== 0) return dCmp;
            return timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
        });

    document.getElementById('matchBoardSummary').innerText =
        list.length ? `${list.length} kèo phù hợp` : "";

    const container = document.getElementById('matchBoardList');
    if (list.length === 0) {
        container.innerHTML = `<div class="empty"><i class="bi bi-people"></i><strong>Chưa có kèo nào khớp bộ lọc</strong><span>Đăng kèo mới để đặt sân và tìm đội đá cùng.</span></div>`;
        return;
    }

    container.innerHTML = list.map(b => {
        const p = pitchMap[b.pitchId] || { name: b.pitchId, type: '' };
        const price = getBookingPrice(db, b);
        const m = b.match;
        const isOpen = m.status === 'open';
        const isPast = isBookingPast(b);
        const isMyBooking = Boolean(curUser && b.bookedBy && b.bookedBy.toLowerCase() === curUser.username.toLowerCase());
        const isMyJoined = Boolean(curUser && !isOpen && m.opponentBy && m.opponentBy.toLowerCase() === curUser.username.toLowerCase());
        const jsBkId = String(b.id).replace(/'/g, "\\'");
        const halfPriceHtml = m.splitType === '50 - 50'
            ? `, khoảng ${formatVND(Math.round(price / 2))} mỗi đội`
            : '';

        let actionBtn = '';
        if (isOpen) {
            if (isPast && !isBkMgr) {
                actionBtn = `<span class="tag">Đã quá giờ</span>`;
            } else if (isMyBooking && !isBkMgr) {
                actionBtn = `<button type="button" class="btn btn-line btn-sm" onclick="matchBoardModal.hide(); openEditBookingModal('${jsBkId}')">Sửa kèo</button>`;
            } else {
                actionBtn = `<button type="button" class="btn btn-gold btn-sm" onclick="openJoinMatchModal('${jsBkId}')">${isBkMgr ? 'Ghép đối' : 'Nhận kèo ngay'}</button>`;
            }
        } else {
            if (isBkMgr || isMyBooking) {
                actionBtn = `<button type="button" class="btn btn-line btn-sm" onclick="matchBoardModal.hide(); openEditBookingModal('${jsBkId}')">Quản lý kèo</button>`;
            } else if (isMyJoined) {
                actionBtn = `<button type="button" class="btn btn-line-bad btn-sm" onclick="openJoinMatchModal('${jsBkId}')">Xem hoặc hủy kèo</button>`;
            } else {
                actionBtn = `<span class="tag info">Đã đủ 2 đội</span>`;
            }
        }

        const contactLine = (isOpen || isBkMgr || isMyBooking || isMyJoined)
            ? `<div class="small">Liên hệ chủ kèo: <strong>${escapeHtml(b.phone)}</strong></div>`
            : '';

        return `
            <article class="deal">
                <div class="grow stack-sm">
                    <div class="row-x wrap">
                        <strong class="k-title">${escapeHtml(b.customer)}${!isOpen && m.opponentName ? ` – ${escapeHtml(m.opponentName)}` : ''}</strong>
                        <span class="tag ${isOpen ? 'bad' : 'info'}">${isOpen ? 'Đang tìm đối' : 'Đã chốt kèo'}</span>
                    </div>
                    <div>${escapeHtml(formatDateVN(b.date))}, ${escapeHtml(b.startTime)}–${escapeHtml(b.endTime)} tại ${escapeHtml(p.name)} (${escapeHtml(p.type)})</div>
                    <div class="small muted">Trình độ ${escapeHtml((m.level || 'Trung bình').toLowerCase())}. Chia tiền sân: ${escapeHtml(m.splitType || '50 - 50')}${halfPriceHtml}</div>
                    ${m.note ? `<div class="small">“${escapeHtml(m.note)}”</div>` : ''}
                    ${contactLine}
                    ${!isOpen && (isBkMgr || isMyBooking || isMyJoined) && m.opponentPhone ? `<div class="small">Đội nhận kèo: <strong>${escapeHtml(m.opponentPhone)}</strong>${m.opponentNote ? `, ${escapeHtml(m.opponentNote)}` : ''}</div>` : ''}
                </div>
                <div class="k-actions">
                    ${actionBtn}
                    <button type="button" class="link small" data-date="${escapeHtml(b.date || '')}" onclick="jumpToMatchDate(this.dataset.date)">Xem trên lịch</button>
                </div>
            </article>`;
    }).join('');
}

function openJoinMatchModal(bookingId) {
    if (!getCurrentUser()) {
        requireLoginForAction('nhận kèo giao hữu', () => openJoinMatchModal(bookingId));
        return;
    }
    const db = getPitchData();
    const b = db.bookings.find(item => item.id === bookingId);
    if (!b || !b.match || !b.match.enabled) {
        showToast('Kèo này không còn tồn tại.', 'warning');
        return;
    }

    const user = getCurrentUser();
    const isBkMgr = canManage('bookings');
    const isMyBooking = Boolean(user && b.bookedBy && b.bookedBy.toLowerCase() === user.username.toLowerCase());
    const isMyJoined = Boolean(user && b.match.opponentBy && b.match.opponentBy.toLowerCase() === user.username.toLowerCase());

    if (b.match.status === 'open' && isMyBooking && !isBkMgr) {
        showToast('Đây là kèo do chính bạn đăng. Bạn có thể bấm vào ô lịch để chỉnh sửa.', 'info');
        return;
    }
    if (b.match.status === 'open' && isBookingPast(b) && !isBkMgr) {
        showToast('Kèo này đã quá khung giờ thi đấu!', 'warning');
        return;
    }

    const pitch = (db.pitches || []).find(p => p.id === b.pitchId) || { name: b.pitchId, type: '' };
    const price = getBookingPrice(db, b);
    const m = b.match;

    document.getElementById('jmBookingId').value = b.id;
    document.getElementById('jmMatchSummary').innerHTML = `
        <div class="row-x between"><strong>${escapeHtml(b.customer)}</strong><span class="tag ${m.status === 'open' ? 'bad' : 'info'}">${m.status === 'open' ? 'Đang tìm đối' : 'Đã chốt kèo'}</span></div>
        <dl class="facts">
            <dt>Thời gian</dt><dd>${escapeHtml(formatDateVN(b.date))}, ${escapeHtml(b.startTime)}–${escapeHtml(b.endTime)}</dd>
            <dt>Sân</dt><dd>${escapeHtml(pitch.name)} (${escapeHtml(pitch.type)})</dd>
            <dt>Trình độ</dt><dd>${escapeHtml(m.level || 'Trung bình')}</dd>
            <dt>Chia tiền sân</dt><dd>${escapeHtml(m.splitType || '50 - 50')}, tổng ${formatVND(price)}</dd>
            <dt>Liên hệ</dt><dd>${escapeHtml(b.phone)}</dd>
            ${m.note ? `<dt>Ghi chú</dt><dd>${escapeHtml(m.note)}</dd>` : ''}
        </dl>`;

    const formWrap = document.getElementById('jmFormWrap');
    const matchedInfo = document.getElementById('jmMatchedInfo');
    const submitBtn = document.getElementById('jmSubmitBtn');
    const cancelBtn = document.getElementById('jmCancelJoinBtn');

    if (m.status === 'open') {
        document.getElementById('joinMatchModalTitle').innerText = isBkMgr ? 'Ghép đối thủ vào kèo' : 'Nhận kèo giao hữu';
        document.getElementById('jmTeamName').value = isBkMgr ? '' : (user.fullName || '');
        document.getElementById('jmPhone').value = isBkMgr ? '' : (user.phone || '');
        document.getElementById('jmNote').value = '';
        formWrap.classList.remove('d-none');
        matchedInfo.classList.add('d-none');
        submitBtn.classList.remove('d-none');
        cancelBtn.classList.add('d-none');
    } else {
        document.getElementById('joinMatchModalTitle').innerText = 'Chi tiết kèo đã chốt';
        formWrap.classList.add('d-none');
        matchedInfo.innerHTML = `
            <strong>Đội nhận kèo: ${escapeHtml(m.opponentName || '')}</strong>
            <div>SĐT liên hệ: <strong>${escapeHtml(m.opponentPhone || '')}</strong></div>
            ${m.opponentNote ? `<div>Ghi chú: ${escapeHtml(m.opponentNote)}</div>` : ''}
        `;
        matchedInfo.classList.remove('d-none');
        submitBtn.classList.add('d-none');
        cancelBtn.classList.toggle('d-none', !(isMyJoined || isBkMgr || isMyBooking) || (!isBkMgr && b.paid));
    }

    matchBoardModal.hide();
    joinMatchModal.show();
}

function submitJoinMatch(e) {
    e.preventDefault();
    const bookingId = document.getElementById('jmBookingId').value;
    const teamName = document.getElementById('jmTeamName').value.trim();
    const phone = document.getElementById('jmPhone').value.trim();
    const note = document.getElementById('jmNote').value.trim();

    if (!teamName) {
        showToast('Vui lòng nhập tên đội nhận kèo!', 'warning');
        return;
    }
    if (!phone || !/^(\+84|0)\d{9,10}$/.test(phone.replace(/[\s.-]/g, ''))) {
        showToast('Số điện thoại chưa đúng định dạng (VD: 0905123456).', 'warning');
        return;
    }

    const db = getPitchData();
    const b = db.bookings.find(item => item.id === bookingId);
    if (!b || !b.match || !b.match.enabled || b.match.status !== 'open') {
        showToast('Kèo này đã được đội khác nhận hoặc đã đóng!', 'warning');
        joinMatchModal.hide();
        renderSchedule();
        return;
    }

    const user = getCurrentUser();
    b.match.status = 'matched';
    b.match.opponentName = teamName;
    b.match.opponentPhone = phone;
    b.match.opponentNote = note;
    b.match.opponentBy = user ? user.username : '';
    b.match.matchedAt = new Date().toISOString();

    if (!savePitchData(db)) return;
    justBookedId = b.id;
    joinMatchModal.hide();
    setDate(b.date || selectedDate);
    opMotion.confetti();
    showToast(`Chốt kèo thành công: ${b.customer} vs ${teamName}!`, 'success');
}

function cancelJoinedMatch() {
    const bookingId = document.getElementById('jmBookingId').value;
    if (!bookingId) return;
    opConfirm({
        title: 'Hủy nhận kèo giao hữu',
        message: 'Bạn chắc chắn muốn hủy nhận kèo này? Ca sân sẽ mở lại trạng thái Đang tìm đối.',
        confirmText: 'Hủy nhận kèo',
        danger: true
    }).then(ok => {
        if (!ok) return;
        const db = getPitchData();
        const b = db.bookings.find(item => item.id === bookingId);
        if (!b || !b.match) return;
        b.match.status = 'open';
        delete b.match.opponentName;
        delete b.match.opponentPhone;
        delete b.match.opponentNote;
        delete b.match.opponentBy;
        delete b.match.matchedAt;
        if (!savePitchData(db)) return;
        joinMatchModal.hide();
        renderSchedule();
        showToast('Đã hủy nhận kèo và mở lại tìm đối.', 'info');
    });
}

function applyBookingsRoleUI() {
    document.getElementById('bkPageTitle').innerText = canManage('bookings') ? 'Lịch sân' : 'Đặt sân';
    renderSchedule(true);
}

window.onAuthStateChanged = function () {
    applyBookingsRoleUI();
};

initScheduleCrosshair();
applyBookingsRoleUI();

// Chọn một giờ trống thật, ưu tiên 17h rồi xét các giờ còn lại trong ngày.
function suggestBooking(pitchId = '', match = false) {
    const db = getPitchData();
    const available = db.pitches.filter(p => p.status !== 'maintenance' && (pitchId ? p.id === pitchId : currentPitchType === 'all' || p.type === currentPitchType));
    if (!available.length) return showToast('Không có sân phù hợp đang nhận lịch.', 'info');
    const now = new Date();
    const today = getTodayISO();
    const date = selectedDate < today && !canManage('bookings') ? today : selectedDate;
    const booked = db.bookings.filter(b => b.date === date && b.startTime && b.endTime);
    const slots = db.timeSlots.filter(s => currentPeriod === 'all' || s.period === currentPeriod);
    const starts = slots.flatMap(s => [0, 15, 30, 45].map(delta => timeToMinutes(s.start) + delta));
    starts.sort((a, b) => Number(a < 1020) - Number(b < 1020) || a - b);
    for (const start of starts) {
        if (start + 60 > timeToMinutes(slots[slots.length - 1].end) || (date === today && start <= now.getHours() * 60 + now.getMinutes())) continue;
        const pitch = available.find(p => !booked.some(b => b.pitchId === p.id && timeToMinutes(b.startTime) < start + 60 && timeToMinutes(b.endTime) > start));
        if (!pitch) continue;
        if (date !== selectedDate) setDate(date);
        return openNewBookingModal(pitch.id, minutesToTimeStr(start), minutesToTimeStr(start + 60), match);
    }
    showToast('Không còn khung trống đủ 1 giờ. Chọn ca ngắn hơn trên lịch hoặc đổi ngày.', 'info');
}

const bkParams = new URLSearchParams(window.location.search);
const prePitch = bkParams.get('pitch');
if (prePitch) {
    suggestBooking(prePitch);
} else if (bkParams.has('focus')) {
    const index = getPitchData().pitches.findIndex(p => p.id === bkParams.get('focus'));
    const col = document.querySelectorAll('.s-col')[index];
    if (col) {
        col.classList.add('pitch-focus');
        document.getElementById('schedule').scrollLeft = Math.max(0, col.offsetLeft - 75);
    }
} else if (bkParams.get('match') === '1') {
    openMatchBoardModal();
}
