const accountModal = new bootstrap.Modal(document.getElementById('accountModal'));
let currentRoleFilter = 'all';

function buildPermSwitches() {
    document.getElementById('permSwitchesGrid').innerHTML = OPENPITCH_PERMISSION_META.map(m => `
        <div class="form-check form-switch mb-0">
            <input class="form-check-input" type="checkbox" role="switch" id="perm_${m.key}" checked>
            <label class="form-check-label small" for="perm_${m.key}">${m.label}</label>
        </div>`).join('');
}

function setRoleFilter(role, btn) {
    currentRoleFilter = role;
    document.querySelectorAll('#roleFilterGroup .btn').forEach(b => b.classList.toggle('active', b === btn));
    renderAccountsTable();
}

function togglePermSection() {
    const role = document.getElementById('accRoleCode').value;
    document.getElementById('adminPermsSection').classList.toggle('d-none', role !== 'admin');
    document.getElementById('adminStoreSection').classList.toggle('d-none', role !== 'admin');
}

function toggleAllPerms(state) {
    OPENPITCH_PERMISSION_META.forEach(m => {
        const el = document.getElementById('perm_' + m.key);
        if (el) el.checked = state;
    });
}

function renderAccountsTable() {
    const list = getSystemAccounts();
    const kw = opNormalize(document.getElementById('accSearchInput').value);

    const count = code => list.filter(a => a.roleCode === code).length;
    document.getElementById('accSummary').innerText = `${list.length} tài khoản, ${count('admin')} admin cửa hàng, ${count('customer')} khách hàng`;

    const filtered = list.filter(a => {
        if (currentRoleFilter === 'locked' ? a.active !== false : currentRoleFilter !== 'all' && a.roleCode !== currentRoleFilter) return false;
        if (kw) {
            const hay = opNormalize(`${a.fullName} ${a.username} ${a.phone || ''} ${a.storeName || ''}`);
            if (!hay.includes(kw)) return false;
        }
        return true;
    });

    const tbody = document.getElementById('accountsTableBody');
    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4"><div class="empty"><i class="bi bi-people"></i><span>Không có tài khoản nào khớp</span></div></td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map(acc => {
        const isOwner = acc.roleCode === 'super_admin';
        const isAdmin = acc.roleCode === 'admin';
        const locked = acc.active === false;
        const id = escapeHtml(acc.id);
        const tid = isOwner ? 'main' : (acc.tenantId || '');

        let access = '<span class="muted">Đặt sân, mua hàng, viết đánh giá</span>';
        if (isOwner) {
            access = 'Toàn quyền, gồm cả phân quyền';
        } else if (isAdmin) {
            const on = OPENPITCH_PERMISSION_META.filter(m => acc.permissions && acc.permissions[m.key]);
            access = on.length === OPENPITCH_PERMISSION_META.length ? 'Đủ mọi mục quản lý'
                : (on.length ? on.map(m => escapeHtml(m.label)).join(', ') : '<span class="muted">Chưa được cấp quyền nào</span>');
        }
        let store = '';
        if (isOwner || isAdmin) {
            const st = getTenantQuickStats(tid);
            store = `<div>${escapeHtml(acc.storeName || (isOwner ? 'openPitch (Hệ thống chính)' : `Cửa hàng ${acc.fullName}`))}</div>
                <div class="sub">${st.pitches} sân, ${st.products} sản phẩm, ${st.bookings} lịch, ${st.orders} đơn</div>`;
        }
        return `
        <tr>
            <td class="main"><div class="row-x acc-cell"><span class="crest round" style="--h:${isOwner ? 145 : (isAdmin ? 222 : 32)}" aria-hidden="true">${escapeHtml((acc.fullName || '?').trim().split(/\s+/).pop().charAt(0).toUpperCase())}</span>
                <div><strong>${escapeHtml(acc.fullName)}</strong> ${locked ? '<span class="tag bad">Đã khóa</span>' : ''}
                <div class="sub">${escapeHtml(acc.username)}${acc.phone ? `, ${escapeHtml(acc.phone)}` : ''}</div></div></div></td>
            <td data-label="Vai trò"><div><span class="tag ${isOwner ? 'solid' : (isAdmin ? 'info' : '')}">${isOwner ? 'Chủ web' : (isAdmin ? 'Admin cửa hàng' : 'Khách hàng')}</span>${store ? `<div class="mt-1">${store}</div>` : ''}</div></td>
            <td data-label="Quyền"><div class="access">${access}</div></td>
            <td><div class="t-actions">
                ${isOwner || isAdmin ? `<button type="button" class="btn btn-line btn-sm" data-tid="${escapeHtml(tid)}" onclick="switchActiveTenant(this.dataset.tid, 'index.html')">Xem cửa hàng</button>` : ''}
                ${isOwner ? '' : `
                <button type="button" class="btn btn-line btn-sm" data-id="${id}" onclick="openAccountModal(this.dataset.id)">Sửa quyền</button>
                <button type="button" class="btn btn-ghost btn-icon btn-sm" data-id="${id}" title="${locked ? 'Mở khóa' : 'Khóa'}" aria-label="${locked ? 'Mở khóa' : 'Khóa'} ${escapeHtml(acc.fullName)}" onclick="toggleAccountLock(this.dataset.id)"><i class="bi ${locked ? 'bi-unlock' : 'bi-lock'}"></i></button>
                <button type="button" class="btn btn-ghost bad btn-icon btn-sm" data-id="${id}" title="Xóa" aria-label="Xóa ${escapeHtml(acc.fullName)}" onclick="deleteAccount(this.dataset.id)"><i class="bi bi-trash"></i></button>`}
            </div></td>
        </tr>`;
    }).join('');
}

function openAccountModal(accId = '') {
    buildPermSwitches();
    const list = getSystemAccounts();

    if (accId) {
        const acc = list.find(a => a.id === accId);
        if (!acc || acc.roleCode === 'super_admin') return;
        document.getElementById('accModalTitle').innerText = `Sửa: ${acc.fullName}`;
        document.getElementById('editAccId').value = acc.id;
        document.getElementById('accFullName').value = acc.fullName;
        document.getElementById('accRoleCode').value = acc.roleCode;
        document.getElementById('accUsername').value = acc.username;
        document.getElementById('accPhone').value = acc.phone || '';
        document.getElementById('accStoreName').value = acc.storeName || '';
        document.getElementById('accPassword').value = '';
        document.getElementById('accPassword').required = false;
        document.getElementById('accPwdLabel').textContent = 'Mật khẩu mới (để trống để giữ nguyên)';
        OPENPITCH_PERMISSION_META.forEach(m => {
            const el = document.getElementById('perm_' + m.key);
            if (el) el.checked = Boolean(acc.permissions && acc.permissions[m.key]);
        });
    } else {
        document.getElementById('accModalTitle').innerText = 'Tạo tài khoản';
        document.getElementById('editAccId').value = '';
        document.getElementById('accFullName').value = '';
        document.getElementById('accRoleCode').value = 'admin';
        document.getElementById('accUsername').value = '';
        document.getElementById('accPhone').value = '';
        document.getElementById('accStoreName').value = '';
        document.getElementById('accPwdLabel').textContent = 'Mật khẩu (ít nhất 6 ký tự)';
        document.getElementById('accPassword').value = '';
        document.getElementById('accPassword').required = true;
        toggleAllPerms(true);
    }

    togglePermSection();
    accountModal.show();
}

function saveAccountForm(e) {
    e.preventDefault();
    const list = getSystemAccounts().map(a => ({ ...a }));
    const editId = document.getElementById('editAccId').value;
    const fullName = document.getElementById('accFullName').value.trim();
    const roleCode = document.getElementById('accRoleCode').value;
    const username = document.getElementById('accUsername').value.trim().toLowerCase();
    const phone = document.getElementById('accPhone').value.trim();
    const password = document.getElementById('accPassword').value;

    const issue = accountIssue(list, fullName, username, phone, editId);
    if (issue) return showToast(issue, 'warning');
    if (editId && !list.some(a => a.id === editId && a.roleCode !== 'super_admin')) return;

    const permissions = {};
    if (roleCode === 'admin') {
        OPENPITCH_PERMISSION_META.forEach(m => {
            const el = document.getElementById('perm_' + m.key);
            permissions[m.key] = Boolean(el && el.checked);
        });
    }

    const rawStoreName = document.getElementById('accStoreName').value.trim();
    const storeName = roleCode === 'admin' ? (rawStoreName || `Cửa hàng ${fullName}`) : '';

    if (editId) {
        const target = list.find(a => a.id === editId);
        if (target) {
            target.fullName = fullName;
            target.roleCode = roleCode;
            target.role = getRoleLabel(roleCode);
            target.username = username;
            target.phone = phone;
            if (password) target.password = password;
            target.permissions = permissions;
            if (roleCode === 'admin') {
                if (!target.tenantId || target.tenantId === 'main') {
                    target.tenantId = 'store_' + genId('');
                    if (!savePitchData(buildEmptyTenantData(storeName), target.tenantId)) return;
                }
                target.storeName = storeName;
            }
        }
    } else {
        const newId = genId('ACC_');
        const newTenantId = roleCode === 'admin' ? ('store_' + genId('')) : '';
        list.push({
            id: newId,
            fullName,
            username,
            phone,
            password,
            roleCode,
            role: getRoleLabel(roleCode),
            tenantId: newTenantId,
            storeName,
            active: true,
            permissions,
            createdAt: new Date().toLocaleDateString('vi-VN')
        });
        // Khởi tạo ngay kho dữ liệu TRỐNG HOÀN TOÀN cho Admin mới
        if (roleCode === 'admin' && newTenantId) {
            if (!savePitchData(buildEmptyTenantData(storeName), newTenantId)) return;
        }
    }

    if (!saveSystemAccounts(list)) return;
    renderAppShell();
    accountModal.hide();
    renderAccountsTable();
    showToast(editId ? `Đã cập nhật phân quyền cho ${fullName}!` : `Đã tạo tài khoản ${getRoleLabel(roleCode)} cho ${fullName}!`, 'success');
}

function toggleAccountLock(accId) {
    const list = getSystemAccounts();
    const acc = list.find(a => a.id === accId);
    if (!acc || acc.roleCode === 'super_admin') return;
    acc.active = acc.active === false ? true : false;
    if (!saveSystemAccounts(list)) return;
    renderAppShell();
    renderAccountsTable();
    showToast(acc.active ? `Đã mở khóa tài khoản ${acc.fullName}.` : `Đã khóa tài khoản ${acc.fullName}.`, acc.active ? 'success' : 'warning');
}

function deleteAccount(accId) {
    const list = getSystemAccounts();
    const acc = list.find(a => a.id === accId);
    if (!acc || acc.roleCode === 'super_admin') return;
    opConfirm({
        title: 'Xóa tài khoản & cửa hàng',
        message: `Xóa vĩnh viễn tài khoản "${acc.fullName}" (${acc.username}) cùng kho dữ liệu riêng của họ?`,
        confirmText: 'Xóa vĩnh viễn',
        danger: true
    }).then(ok => {
        if (!ok) return;
        if (!saveSystemAccounts(list.filter(a => a.id !== accId))) return;
        if (acc.tenantId && acc.tenantId !== 'main') {
            try { opStore.removeItem(getTenantStorageKey(acc.tenantId)); } catch (e) {}
            try { opStore.removeItem(getCartStorageKey(acc.tenantId)); } catch (e) {}
            if (opStore.getItem('OPENPITCH_SELECTED_TENANT') === acc.tenantId) {
                opStore.setItem('OPENPITCH_SELECTED_TENANT', 'main');
            }
        }
        renderAppShell();
        renderAccountsTable();
        showToast(`Đã xóa tài khoản ${acc.fullName}.`, 'info');
    });
}

renderAccountsTable();
