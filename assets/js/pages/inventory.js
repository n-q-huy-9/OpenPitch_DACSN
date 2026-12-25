const stockModal = new bootstrap.Modal(document.getElementById('stockModal'));
let currentFilter = 'all';

function setFilter(filter, btn) {
    currentFilter = filter;
    document.querySelectorAll('#invFilterGroup .chip').forEach(b => b.classList.toggle('active', b === btn));
    renderInventory();
}

function renderInventory() {
    const db = getPitchData();
    const tbody = document.getElementById('inventoryTableBody');
    const prodSelect = document.getElementById('stockProdSelect');
    const supSelect = document.getElementById('stockSupplierSelect');
    const supBox = document.getElementById('suppliersListContainer');
    const keyword = opNormalize(document.getElementById('invSearchInput').value);

    supSelect.innerHTML = (db.suppliers || []).length > 0
        ? db.suppliers.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('')
        : `<option value="">-- Chưa có nhà cung cấp --</option>`;

    const supCatSel = document.getElementById('supCat');
    if (supCatSel && Array.isArray(db.categories)) {
        supCatSel.innerHTML = db.categories.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    }

    supBox.innerHTML = (db.suppliers || []).length > 0
        ? db.suppliers.map(s => `
            <tr>
                <td class="main"><strong>${escapeHtml(s.name)}</strong></td>
                <td data-label="Nhóm hàng">${escapeHtml(s.category)}</td>
                <td data-label="Điện thoại" class="nowrap">${s.phone ? `<a class="link" href="tel:${escapeHtml(String(s.phone).replace(/\s/g, ''))}">${escapeHtml(s.phone)}</a>` : 'Chưa có'}</td>
                <td data-label="Địa chỉ">${escapeHtml(s.address || '–')}</td>
            </tr>`).join('')
        : `<tr><td colspan="4"><div class="empty"><i class="bi bi-truck"></i><strong>Chưa có nhà cung cấp</strong><button type="button" class="btn btn-line" data-bs-toggle="modal" data-bs-target="#supplierModal">Thêm nhà cung cấp</button></div></td></tr>`;

    const summary = getInventoryAlertSummary(db);
    syncSidebarAlertBadge();

    const setText = (id, v) => { document.getElementById(id).innerText = v; };
    setText('fltBtnAll', `Tất cả (${db.products.length})`);
    setText('fltBtnDrink', `Nước uống (${db.products.filter(isDrinkProduct).length})`);
    document.getElementById('btnAddDrink').classList.toggle('d-none', !canManage('pos'));
    setText('fltBtnLow', `Sắp hết (${summary.lowCount})`);
    setText('fltBtnExpiry', `Cận hoặc quá hạn (${summary.expiryCount})`);
    setText('fltBtnSlow', `Tồn lâu (${summary.slowCount})`);

    const foodBanner = document.getElementById('invFoodExpiryBanner');
    foodBanner.classList.toggle('d-none', summary.foodUrgentItems.length === 0);
    if (summary.foodUrgentItems.length > 0) {
        foodBanner.innerHTML = `<span>${urgentFoodText(summary.foodUrgentItems)}</span>
            <button type="button" class="btn btn-line btn-sm" onclick="setFilter('expiry', document.getElementById('fltBtnExpiry'))">Xem hàng cần xử lý</button>`;
    }

    let totalVal = 0;
    const enriched = db.products.map(p => ({ p, st: getProductStatus(p) }));
    const prodOpts = [];
    enriched.forEach(({ p }) => {
        totalVal += getProductLotsView(p).reduce((s, l) => s + Number(l.qty) * (Number(l.costPrice ?? p.costPrice ?? 0)), 0);
        prodOpts.push(`<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (Tồn: ${p.stock} ${escapeHtml(p.unit)})</option>`);
    });
    prodSelect.innerHTML = prodOpts.join('');

    const visible = enriched.filter(({ p, st }) => {
        if (keyword && !opNormalize([p.name, p.id, formatProductCategories(p)].join(' ')).includes(keyword)) return false;
        if (currentFilter === 'drink') return isDrinkProduct(p);
        if (currentFilter === 'low') return st.isLowStock;
        if (currentFilter === 'expiry') return st.isNearExpiry || st.isExpired;
        if (currentFilter === 'slow') return st.isSlowMoving;
        return true;
    }).sort((a, b) => {
        const score = s => (s.isFoodUrgent ? 5 : 0) + (s.isExpired ? 4 : 0) + (s.isNearExpiry ? 3 : 0) + (s.isLowStock ? 2 : 0) + (s.isSlowMoving ? 1 : 0);
        return score(b.st) - score(a.st);
    });

    if (visible.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5"><div class="empty"><i class="bi bi-box-seam"></i><strong>${db.products.length ? 'Không có mặt hàng nào khớp' : 'Kho đang trống'}</strong>${db.products.length ? '' : '<a class="btn btn-pitch" href="pos-products.html">Thêm sản phẩm ở mục Bán hàng</a>'}</div></td></tr>`;
    } else {
        tbody.innerHTML = visible.map(({ p, st }) => {
            const hasDisc = bestDiscount(p) > 0;
            const unit = escapeHtml(p.unit || '');
            const id = escapeHtml(p.id);
            const icon = escapeHtml(p.icon || 'bi-box-seam');
            const tags = [];
            if (st.isExpired) tags.push(`<span class="tag bad">Hết hạn ${st.expiredQty} ${unit}</span>`);
            if (st.isNearExpiry) tags.push(`<span class="tag warn">Cận hạn ${st.nearExpiryQty} ${unit}</span>`);
            if (p.previousSeason) tags.push('<span class="tag warn">Mùa trước</span>');
            if (st.isLowStock) tags.push('<span class="tag bad">Sắp hết</span>');
            if (st.isSlowMoving) tags.push(`<span class="tag">Tồn ${st.daysSinceSold} ngày</span>`);
            if (hasDisc) tags.push(`<span class="tag sale" title="${escapeHtml(p.promoLabel || '')}">${discountText(p)}</span>`);

            let promoBtn = '';
            if (hasDisc) promoBtn = `<button type="button" class="btn btn-line btn-sm" data-id="${id}" onclick="toggleQuickPromo(this.dataset.id, 0, '')">Tắt giảm giá</button>`;
            else if (!isShopProduct(p) && !isDrinkProduct(p)) promoBtn = ''; // đồ ăn không còn bán, chỉ xuất kho
            else if (st.isFoodUrgent || st.isNearExpiry) promoBtn = `<button type="button" class="btn btn-line btn-sm" data-id="${id}" onclick="toggleQuickPromo(this.dataset.id, 30, 'Xả hàng cận HSD')">Giảm 30%</button>`;
            else if (st.isSlowMoving || p.previousSeason) promoBtn = `<button type="button" class="btn btn-line btn-sm" data-id="${id}" onclick="toggleQuickPromo(this.dataset.id, 20, 'Xả mẫu cũ tồn kho')">Giảm 20%</button>`;

            const held = heldQty(db,p.id);
            return `
            <tr>
                <td class="main"><div class="row-x">
                    ${p.image
                        ? `<img src="${escapeHtml(p.image)}" alt="" class="inv-thumb" loading="lazy" onerror="handleProductImgError(this, '${icon}', true)">`
                        : `<div class="inv-thumb-fallback"><i class="bi ${icon}"></i></div>`}
                    <div class="grow">
                        ${isShopProduct(p)
                            ? `<a href="product.html?id=${encodeURIComponent(p.id)}" class="pcard-name">${escapeHtml(p.name)}</a>`
                            : `<strong class="pcard-name">${escapeHtml(p.name)}</strong>`}
                        <div class="sub">${escapeHtml(p.id)}, ${escapeHtml(getSupplierName(db, p.supplierId))}</div>
                        ${Array.isArray(p.sizes) && p.sizes.length ? `<div class="sub">Cỡ ${p.sizes.map(sz=>escapeHtml(sz)+' ('+(stockFor(p,sz)-stockFor(p,''))+')').join(' · ')}</div>` : ''}
                    </div></div></td>
                <td data-label="Giá nhập, giá bán" class="end nowrap"><div>${hasDisc ? `<del class="sub">${formatVND(p.sellPrice)}</del> ` : ''}<strong>${productPriceText(p)}</strong><div class="sub">Nhập ${formatVND(p.costPrice)}</div></div></td>
                <td data-label="Tồn kho"><div><strong class="${st.isLowStock ? 'text-danger' : ''}">${st.sellableStock} ${unit}</strong>${st.expiredQty ? '<div class="sub">Tổng trong kho ' + p.stock + ' ' + unit + '</div>' : ''} <span class="sub">tối thiểu ${p.minStock}</span>${held ? `<div class="small">Giữ đơn web · ${held}</div>` : ''}<span class="meter ${p.stock <= 0 || st.isLowStock ? 'bad' : ''}" aria-hidden="true"><i style="width:${Math.min(100, Math.round(st.sellableStock / Math.max(1, p.minStock * 4) * 100))}%"></i></span><div class="lots">${renderLotChips(p)}</div></div></td>
                <td data-label="Tình trạng"><div class="chips tight">${tags.join('') || '<span class="tag ok">Ổn</span>'}</div></td>
                <td><div class="t-actions">
                    ${st.isExpired ? `<button type="button" class="btn btn-line-bad btn-sm" data-id="${id}" onclick="disposeExpiredStock(this.dataset.id)">Hủy ${st.expiredQty} hết hạn</button>` : ''}
                    ${promoBtn}
                    ${p.sizes?.length && stockFor(p,'') ? `<button type="button" class="btn btn-line btn-sm" data-id="${id}" onclick="openSizeAllocation(this.dataset.id)">Chia size (${stockFor(p,'')})</button>` : ''}
                    <button type="button" class="btn ${st.isLowStock ? 'btn-pitch' : 'btn-line'} btn-sm" data-id="${id}" onclick="openStockModal(this.dataset.id)">Nhập kho</button>${canManage('pos') ? `
                    <button type="button" class="btn btn-ghost btn-icon btn-sm" data-id="${id}" aria-label="Sửa ${escapeHtml(p.name)}" title="Sửa tên, giá, ảnh" onclick="openProductFormModal(this.dataset.id)"><i class="bi bi-pencil"></i></button>` : ''}
                </div></td>
            </tr>`;
        }).join('');
    }

    setText('totalProductsCount', db.products.length);
    setText('totalSuppliersCount', `${(db.suppliers || []).length} nhà cung cấp`);
    setText('totalInventoryValue', formatVND(totalVal));
    setText('lowStockCardCount', summary.lowCount);
    setText('promoNeededCardCount', enriched.filter(({st}) => st.needsPromo).length);

    renderStockLogs();
}

function renderStockLogs() {
    const db = getPitchData();
    const logsBox = document.getElementById('inventoryLogsContainer');
    const kind = document.getElementById('logType').value;
    const query = opNormalize(document.getElementById('logQuery').value);
    const logs = db.inventoryLogs.filter(l => (!kind || l.type === kind || l.reason === kind)
        && opNormalize([l.id, l.receiptId, l.orderId, l.productName, l.productId, l.supplierName, l.note, formatDateVN(l.date)].join(' ')).includes(query));
    document.getElementById('logCount').textContent = logs.length + ' dòng';
    logsBox.innerHTML = logs.length === 0
        ? `<tr><td colspan="5"><div class="empty"><i class="bi bi-clock-history"></i><span>${db.inventoryLogs.length ? 'Không có phiếu phù hợp' : 'Chưa có phiếu kho nào'}</span></div></td></tr>`
        : logs.map(log => {
            const isImp = log.type === 'IMPORT';
            const cost = isImp ? getImportLogCost(db, log) : 0;
            const kindLabel = {HOLD:'Giữ', RELEASE:'Hoàn giữ',RETURN:'Nhận hàng trả',IMPORT:'Nhập',EXPORT:log.reason==='waste'?'Hủy':'Xuất'}[log.type];
            const more = [log.id, log.receiptId, log.size ? 'Cỡ '+log.size : '', log.lotId, log.supplierName, log.expiryDate ? `hạn dùng ${formatDateVN(log.expiryDate)}` : '', log.note?.replace(/^\[Demo\]\s*/i, '')].filter(Boolean).join(', ');
            return `
            <tr>
                <td data-label="Ngày" class="nowrap">${log.date ? formatDateVN(log.date) : escapeHtml(log.time || '')}</td>
                <td data-label="Loại"><span class="tag ${isImp ? 'ok' : 'info'}">${kindLabel}</span></td>
                <td class="main"><strong>${escapeHtml(log.productName)}</strong><div class="sub">${escapeHtml(more)}</div></td>
                <td data-label="Số lượng" class="end"><strong>${isImp || log.type==='RELEASE' || log.type==='RETURN' ? '+' : log.orderId && log.note?.startsWith('Giao từ') ? 'Đã giữ · ' : '−'}${log.qty}</strong></td>
                <td data-label="Tiền nhập" class="end nowrap">${cost > 0 ? formatVND(cost) : '–'}</td>
            </tr>`;
        }).join('');
}

function toggleQuickPromo(prodId, percent, label) {
    const db = getPitchData();
    const prod = db.products.find(p => p.id === prodId);
    if (!prod) return;
    if (percent>0) {
        location.href='pricing.html?id='+encodeURIComponent(prodId)+'&rate='+percent;
        return;
    }
    prod.discountPercent = percent;
    delete prod.sizeDiscounts;
    prod.promoLabel = label;
    if (!savePitchData(db)) return;
    renderInventory();
    showToast(
        percent > 0
            ? `Đã bật khuyến mãi -${percent}% cho "${prod.name}" và đồng bộ sang POS!`
            : `Đã tắt khuyến mãi cho "${prod.name}".`,
        percent > 0 ? 'success' : 'info'
    );
}

function syncModalProductInfo() {
    const db = getPitchData();
    const prod = db.products.find(p => p.id === document.getElementById('stockProdSelect').value);
    if (prod) {
        document.getElementById('stockCostPrice').value = prod.costPrice;
        const supplier = document.getElementById('stockSupplierSelect');
        supplier.value = prod.supplierId || '';
        if (supplier.selectedIndex < 0) supplier.selectedIndex = 0;
        document.getElementById('stockExpiryDate').value = '';
        document.getElementById('stockSizeField').hidden=!prod.sizes?.length;
        document.getElementById('stockSize').innerHTML=(prod.sizes||[]).map(s=>`<option>${escapeHtml(s)}</option>`).join('');
        const needExp = productHasCategory(prod, 'Đồ ăn') || isDrinkProduct(prod);
        document.getElementById('stockExpiryReq').classList.toggle('d-none', !needExp);
        document.getElementById('stockLotHint').innerHTML = renderLotHint(prod);
    }
    updateImportPreview();
}

function toggleImportSection() {
    const isImport = document.getElementById('stockType').value === 'IMPORT';
    document.getElementById('importOnlySection').classList.toggle('d-none', !isImport);
    document.getElementById('stockCostPrice').required = isImport;
    const prodSel = getPitchData().products.find(p => p.id === document.getElementById('stockProdSelect').value);
    if (prodSel) document.getElementById('stockLotHint').innerHTML = renderLotHint(prodSel);
    updateImportPreview();
}

function updateImportPreview() {
    const qty = Number(document.getElementById('stockQty').value) || 0;
    const cost = Number(document.getElementById('stockCostPrice').value) || 0;
    document.getElementById('importTotalPreview').innerText = formatVND(qty * cost);
}

function openStockModal(prodId) {
    const dbCheck = getPitchData();
    if (!dbCheck.products || dbCheck.products.length === 0) {
        showToast('Cửa hàng chưa có sản phẩm nào. Hãy sang mục Bán hàng để thêm sản phẩm trước!', 'warning');
        return;
    }
    if (prodId && !dbCheck.products.some(p => p.id === prodId)) return showToast('Mặt hàng không còn trong kho.', 'warning');
    if (prodId) document.getElementById('stockProdSelect').value = prodId;
    document.getElementById('stockNote').value = '';
    document.getElementById('stockDate').value = getTodayISO();
    document.getElementById('stockType').value = 'IMPORT';
    document.getElementById('stockQty').value = 24;
    syncModalProductInfo();
    toggleImportSection();
    stockModal.show();
}

function renderLotChips(p) {
    return getLotSummary(p).map(l => {
        const state = l.state === 'expired' ? 'bad' : (l.state === 'near' ? 'warn' : '');
        const label = l.expiryDate ? `hạn ${formatDateVN(l.expiryDate)}` : 'không có hạn dùng';
        return `<span class="lot ${state}" title="Lô ${escapeHtml(l.lotId)}, giá nhập ${formatVND(l.costPrice)}">${l.size?'Cỡ '+escapeHtml(l.size)+' · ':p.sizes?.length?'Chung · ':''}${l.qty} ${label}</span>`;
    }).join('');
}

function renderLotHint(p) {
    const lots = getLotSummary(p);
    if (lots.length === 0) return 'Chưa có lô nào còn hàng.';
    return `<strong>Các lô đang có</strong> (lô hết hạn trước được xuất trước)<ol class="mb-0 ps-3">${lots.map(l =>
        `<li>${l.qty} ${escapeHtml(p.unit)}, ${l.expiryDate ? 'hạn ' + formatDateVN(l.expiryDate) : 'không có hạn dùng'}</li>`).join('')}</ol>`;
}

function submitStockTransaction(e) {
    e.preventDefault();
    const db = getPitchData();
    const prodId = document.getElementById('stockProdSelect').value;
    const date = document.getElementById('stockDate').value || getTodayISO();
    if (date>getTodayISO()) return showToast('Chưa thể ghi phiếu cho ngày tương lai.', 'warning');
    const size = document.getElementById('stockSize').value;
    const type = document.getElementById('stockType').value;
    const qty = Math.floor(Number(document.getElementById('stockQty').value));
    const note = document.getElementById('stockNote').value.trim() || (type === 'IMPORT' ? 'Nhập hàng từ nhà cung cấp' : 'Xuất kho kiểm kê');

    const prod = db.products.find(p => p.id === prodId);
    if (!prod) return;

    if (!Number.isFinite(qty) || qty <= 0) {
        showToast('Số lượng phải là số nguyên lớn hơn 0!', 'warning');
        return;
    }

    const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    let log;

    if (type === 'IMPORT') {
        const unitCost = Number(document.getElementById('stockCostPrice').value);
        const supId = document.getElementById('stockSupplierSelect').value;
        const newExpiry = document.getElementById('stockExpiryDate').value;
        if (!Number.isFinite(unitCost) || unitCost < 0) {
            showToast('Đơn giá nhập phải lớn hơn hoặc bằng 0!', 'warning');
            return;
        }
        if ((productHasCategory(prod, 'Đồ ăn') || isDrinkProduct(prod)) && !newExpiry) {
            showToast('Cần nhập hạn dùng cho đồ ăn và nước uống.', 'warning');
            return;
        }
        if (newExpiry && newExpiry < getTodayISO()) {
            showToast('Hạn sử dụng của lô đã qua so với ngày nhập — không thể nhập lô hàng đã hết hạn!', 'danger');
            return;
        }
        const lot = addStockLot(prod, { qty, size, expiryDate: newExpiry, costPrice: unitCost, supplierId: supId, importDate: date });
        prod.costPrice = unitCost;
        if (supId) prod.supplierId = supId;
        log = {
            id: genId('NK'),
            date,
            time: `${date} ${nowTime}`,
            productId: prod.id,
            productName: prod.name,
            supplierName: getSupplierName(db, supId),
            lotId: lot.lotId,
            expiryDate: newExpiry || undefined,
            type,
            qty,
            costPrice: unitCost,
            note
        };
    } else {
        const res = consumeStockFEFO(prod, qty, { size });
        if (!res.ok) {
            showToast(`Số lượng xuất vượt tồn kho (hiện còn ${res.available} ${prod.unit})!`, 'danger');
            return;
        }
        log = {
            id: genId('XK'),
            date,
            time: `${date} ${nowTime}`,
            productId: prod.id,
            productName: prod.name,
            type,
            qty,
            costPrice: res.avgCost,
            lots: res.consumed.map(c => ({ lotId: c.lotId, qty: c.qty })),
            note
        };
    }

    log.size = size;
    db.inventoryLogs.unshift(log);
    if (!savePitchData(db)) return;
    stockModal.hide();
    document.getElementById('stockNote').value = '';
    renderInventory();
    showToast(
        type === 'IMPORT'
            ? `Đã nhập lô +${qty} ${prod.unit} ${prod.name} (chi ${formatVND(qty * log.costPrice)})!`
            : `Đã xuất -${qty} ${prod.unit} ${prod.name} theo FEFO (giá vốn ${formatVND(qty * log.costPrice)})!`,
        'success'
    );
}

function disposeExpiredStock(prodId) {
    const db = getPitchData();
    const prod = db.products.find(p => p.id === prodId);
    if (!prod) return;
    const expiredQty = getExpiredStock(prod);
    if (expiredQty <= 0) return;
    opConfirm({
        title: 'Xuất hủy hàng hết hạn',
        message: `Xuất hủy ${expiredQty} ${prod.unit} "${prod.name}" đã quá hạn sử dụng khỏi kho? Giá trị hao hụt sẽ được ghi vào nhật ký kho.`,
        confirmText: 'Xuất hủy',
        danger: true
    }).then(ok => {
        if (!ok) return;
        const res = disposeExpiredLots(prod);
        const today = getTodayISO();
        db.inventoryLogs.unshift({
            id: genId('XK'),
            date: today,
            time: `${today} ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`,
            productId: prod.id,
            productName: prod.name,
            type: 'EXPORT',
            qty: res.qty,
            costPrice: res.qty > 0 ? Math.round(res.cost / res.qty) : 0,
            lineCost: res.cost, reason: 'waste',
            note: `Xuất hủy hàng hết hạn (hao hụt ${formatVND(res.cost)})`
        });
        if (!savePitchData(db)) return;
        renderInventory();
        showToast(`Đã xuất hủy ${res.qty} ${prod.unit} "${prod.name}" — hao hụt ${formatVND(res.cost)}.`, 'info');
    });
}

function addSupplier(e) {
    e.preventDefault();
    const db = getPitchData();
    const name = document.getElementById('supName').value.trim();
    if (!name) {
        showToast('Vui lòng nhập tên nhà cung cấp!', 'warning');
        return;
    }
    if (db.suppliers.some(s => opNormalize(s.name) === opNormalize(name))) {
        return showToast('Nhà cung cấp này đã có trong danh sách.', 'warning');
    }
    db.suppliers.push({
        id: genId('NCC'),
        name,
        phone: document.getElementById('supPhone').value.trim(),
        category: document.getElementById('supCat').value,
        address: document.getElementById('supAddress').value.trim()
    });
    if (!savePitchData(db)) return;
    bootstrap.Modal.getInstance(document.getElementById('supplierModal')).hide();
    e.target.reset();
    renderInventory();
    showToast(`Đã thêm nhà cung cấp "${name}"!`, 'success');
}

window.onAuthStateChanged = renderInventory;
window.onShopDataChanged = renderInventory; // sau khi thêm, sửa sản phẩm
renderInventory();

const invParams = new URLSearchParams(window.location.search);
const importTargetId = invParams.get('import');
if (importTargetId) {
    openStockModal(importTargetId);
}

if (invParams.get('filter') === 'expiry') setFilter('expiry', document.getElementById('fltBtnExpiry'));

// Mở từ trang Doanh thu kèm tên hàng: ?q=...
const invQuery = new URLSearchParams(window.location.search).get('q');
if (invQuery) {
    document.getElementById('invSearchInput').value = invQuery;
    renderInventory();
}

// Phân bổ hàng còn sử dụng được từ các lô chưa ghi cỡ. Không tạo thêm phiếu nhập.
function openSizeAllocation(id) {
    if(!canManage('inventory')) return;
    const prod=getPitchData().products.find(p=>p.id===id);
    if(!prod?.sizes?.length)return;
    const total=stockFor(prod,'');
    if(!total)return;
    const root=document.createElement('div');
    root.className='modal fade';
    root.tabIndex=-1;
    root.setAttribute('aria-labelledby','splitTitle');
    root.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><form class="modal-content">
        <div class="modal-header"><h2 id="splitTitle" class="modal-title fs-4">Chia size</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Đóng"></button></div>
        <div class="modal-body"><b>${escapeHtml(prod.name)}</b>
        <p class="small mt-2">Nhập số lượng cho từng cỡ trong ${total} ${escapeHtml(prod.unit)} chưa chia. Tổng tồn và giá vốn giữ nguyên.</p>
        <div class="row g-3">${prod.sizes.map(size=>`<label class="col-6 col-sm-4">Cỡ ${escapeHtml(size)}
        <input class="form-control mt-1" type="number" step="1" min="0" max="${total}" value="0" required>
        <small class="muted">Đã có ${stockFor(prod,size)-total}</small></label>`).join('')}</div></div>
        <div class="modal-footer"><span class="me-auto small" role="status"></span>
        <button class="btn btn-pitch" type="submit" disabled>Lưu phân bổ</button></div></form></div>`;
    document.body.appendChild(root);
    const modal=new bootstrap.Modal(root), form=root.querySelector('form');
    root.addEventListener('hidden.bs.modal',()=>{modal.dispose();root.remove();},{once:true});
    function check(){
        const counts=[...form.querySelectorAll('input')].map(input=>input.valueAsNumber);
        const left=total-counts.reduce((n,x)=>n+x,0);
        const ok=counts.every(x=>Number.isSafeInteger(x)&&x>=0);
        const status=form.querySelector('[role=status]');
        status.textContent=!ok?'Nhập số nguyên từ 0':left>0?'Còn '+left+' chưa chia':left<0?'Vượt '+(-left)+' sản phẩm':'Đã chia đủ '+total;
        status.classList.toggle('text-danger',left<0||!ok);
        form.querySelector('[type=submit]').disabled=!ok||left!==0;
        return ok&&left===0?counts:null;
    }
    form.oninput=check;
    form.onsubmit=e=>{
        e.preventDefault();
        const counts=check();
        if(!counts || !canManage('inventory'))return;
        const next=salesCopy(), p=next.products.find(x=>x.id===id);
        if(!p || stockFor(p,'')!==total || JSON.stringify(p.sizes)!==JSON.stringify(prod.sizes)) {
            modal.hide();showToast('Kho đã thay đổi. Vui lòng mở lại.','warning');return;
        }
        const pool=sortLotsFEFO(p.lots.filter(l=>!l.size&&!isLotExpired(l)));
        let idx=0;
        for(const [i,size] of p.sizes.entries()){
            let need=counts[i];
            while(need>0){
                const source=pool[idx], qty=Math.min(need,source.qty);
                p.lots.push({...source,sourceLotId:source.lotId,lotId:genId('LOT'),size,qty});
                source.qty-=qty;
                need-=qty;
                if(!source.qty)idx++;
            }
        }
        syncProductFromLots(p);
        if(savePitchData(next)){
            modal.hide();renderInventory();showToast('Đã lưu số lượng từng cỡ.','success');
        }
    };
    check();modal.show();
}

