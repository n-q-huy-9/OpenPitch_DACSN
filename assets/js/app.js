// =========================================================
// HỆ THỐNG PHÂN QUYỀN 3 CẤP (RBAC) & TIỆN ÍCH OPENPITCH
// - Chủ web (super_admin): Toàn quyền + Phân quyền Admin khác
// - Admin (admin): Quyền chủ cửa hàng theo từng phân hệ được cấp
// - Khách hàng (customer): Đặt sân, mua hàng online, đánh giá sao
// - Khách vãng lai (guest): Xem thoải mái, yêu cầu đăng nhập khi đặt/mua
// =========================================================

const OPENPITCH_ALL_PERMISSIONS = {
    dashboard: true,
    bookings: true,
    pitches: true,
    pos: true,
    inventory: true,
    tournaments: true
};

const OPENPITCH_PERMISSION_META = [
    { key: "dashboard",   label: "Doanh thu & Sổ quỹ", href: "index.html",        icon: "bi-bar-chart-line-fill" },
    { key: "bookings",    label: "Lịch đặt sân",       href: "bookings.html",     icon: "bi-calendar2-week" },
    { key: "pitches",     label: "Sân bóng",           href: "pitches.html",      icon: "bi-grid-1x2" },
    { key: "pos",         label: "Hàng hóa (POS)",     href: "pos-products.html", icon: "bi-cup-straw" },
    { key: "inventory",   label: "Kho hàng & NCC",     href: "inventory.html",    icon: "bi-box-seam" },
    { key: "tournaments", label: "Giải đấu",           href: "tournaments.html",  icon: "bi-trophy" }
];

const OPENPITCH_DEFAULT_ACCOUNTS = [
    {
        id: "ACC_OWNER",
        fullName: "Chủ web Quốc Huy",
        username: "quochuy@openpitch.vn",
        phone: "0905123456",
        password: "123456",
        roleCode: "super_admin",
        role: "Chủ web (Super Admin)",
        tenantId: "main",
        storeName: "openPitch (Hệ thống chính)",
        active: true,
        permissions: { ...OPENPITCH_ALL_PERMISSIONS },
        createdAt: "01/01/2026"
    },
    {
        id: "ACC_ADMIN1",
        fullName: "Admin Cửa hàng",
        username: "admin@openpitch.vn",
        phone: "0912345678",
        password: "123456",
        roleCode: "admin",
        role: "Admin (Chủ cửa hàng)",
        tenantId: "store_admin1",
        storeName: "Cửa hàng Admin 01",
        active: true,
        permissions: { ...OPENPITCH_ALL_PERMISSIONS },
        createdAt: "01/01/2026"
    },
    {
        id: "ACC_CUST1",
        fullName: "Khách hàng Minh Quân",
        username: "khachhang@openpitch.vn",
        phone: "0935000111",
        password: "123456",
        roleCode: "customer",
        role: "Khách hàng",
        active: true,
        permissions: {},
        createdAt: "01/01/2026"
    }
];

// ID duy nhất (cùng thuật toán với data.js) để login.html — trang không nạp data.js — cũng dùng được
if (typeof genId !== "function") {
    let seq = 0;
    window.genId = function (prefix = "ID") {
        return `${prefix}${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}${(++seq).toString(36).toUpperCase()}`;
    };
}

// Escape HTML dùng được cả ở trang không nạp data.js (vd: login.html)
const opEsc = (s) => (typeof escapeHtml === "function"
    ? escapeHtml(s)
    : String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));

function getRoleLabel(roleCode) {
    if (roleCode === "super_admin") return "Chủ web (Super Admin)";
    if (roleCode === "admin") return "Admin (Chủ cửa hàng)";
    if (roleCode === "customer") return "Khách hàng";
    return "Khách vãng lai";
}

function getSystemAccounts() {
    if (window.__OPENPITCH_MEM_ACCOUNTS) return window.__OPENPITCH_MEM_ACCOUNTS;

    // Đồng bộ danh sách tài khoản & phân quyền từ saved-data.js khi mở trên GitHub Pages / thiết bị khác
    if (Array.isArray(window.OPENPITCH_SAVED_ACCOUNTS) && window.OPENPITCH_SAVED_ACCOUNTS.length > 0 && window.OPENPITCH_SAVED_VERSION) {
        let needAccSync = true;
        try {
            const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
            const hasLocalAcc = Boolean(localStorage.getItem("OPENPITCH_ACCOUNTS"));
            const syncedVer = localStorage.getItem("OPENPITCH_ACCOUNTS_VERSION");
            if (isLocal && hasLocalAcc) {
                needAccSync = false;
            } else {
                needAccSync = syncedVer !== window.OPENPITCH_SAVED_VERSION;
            }
        } catch (e) {}

        if (needAccSync) {
            const clonedAccs = JSON.parse(JSON.stringify(window.OPENPITCH_SAVED_ACCOUNTS));
            window.__OPENPITCH_MEM_ACCOUNTS = clonedAccs;
            try {
                localStorage.setItem("OPENPITCH_ACCOUNTS", JSON.stringify(clonedAccs));
                localStorage.setItem("OPENPITCH_ACCOUNTS_VERSION", window.OPENPITCH_SAVED_VERSION);
            } catch (e) {}
            return clonedAccs;
        }
    }

    let list = null;
    try {
        const raw = localStorage.getItem("OPENPITCH_ACCOUNTS");
        if (raw) list = JSON.parse(raw);
    } catch (e) {}

    if (!Array.isArray(list) || list.length === 0) {
        const fresh = JSON.parse(JSON.stringify(OPENPITCH_DEFAULT_ACCOUNTS));
        saveSystemAccounts(fresh);
        return fresh;
    }

    let migrated = false;
    list.forEach((acc, idx) => {
        if (!acc.id) { acc.id = "ACC_" + (idx + 1); migrated = true; }
        if (acc.active === undefined) { acc.active = true; migrated = true; }
        if (!acc.roleCode) {
            if (acc.username === "quochuy@openpitch.vn" || acc.role === "Chủ sân") {
                acc.roleCode = "super_admin";
                acc.role = getRoleLabel("super_admin");
                acc.permissions = { ...OPENPITCH_ALL_PERMISSIONS };
            } else if (acc.role && acc.role.toLowerCase().includes("nhân viên")) {
                acc.roleCode = "admin";
                acc.role = getRoleLabel("admin");
                acc.permissions = { ...OPENPITCH_ALL_PERMISSIONS };
            } else {
                acc.roleCode = "customer";
                acc.role = getRoleLabel("customer");
                acc.permissions = {};
            }
            migrated = true;
        }
        if (acc.roleCode === "super_admin") {
            acc.permissions = { ...OPENPITCH_ALL_PERMISSIONS };
            acc.active = true;
            if (!acc.tenantId) { acc.tenantId = "main"; migrated = true; }
            if (!acc.storeName) { acc.storeName = "openPitch (Hệ thống chính)"; migrated = true; }
        } else if (acc.roleCode === "admin") {
            if (!acc.permissions) { acc.permissions = { ...OPENPITCH_ALL_PERMISSIONS }; migrated = true; }
            if (!acc.tenantId || acc.tenantId === "main") {
                acc.tenantId = acc.username === "admin@openpitch.vn"
                    ? "store_admin1"
                    : ("store_" + String(acc.id || idx).toLowerCase().replace(/[^a-z0-9]/g, ""));
                migrated = true;
            }
            if (!acc.storeName) {
                acc.storeName = `Cửa hàng ${acc.fullName}`;
                migrated = true;
            }
        } else if (acc.roleCode === "customer" && !acc.permissions) {
            acc.permissions = {};
            migrated = true;
        }
        if (!acc.createdAt) { acc.createdAt = "2026"; migrated = true; }
    });

    // Đảm bảo luôn có ít nhất 1 Chủ web + 1 Admin mẫu + 1 Khách hàng mẫu để test
    if (!list.some(a => a.roleCode === "super_admin")) {
        list.unshift(JSON.parse(JSON.stringify(OPENPITCH_DEFAULT_ACCOUNTS[0])));
        migrated = true;
    }
    if (!list.some(a => a.username === "admin@openpitch.vn")) {
        list.push(JSON.parse(JSON.stringify(OPENPITCH_DEFAULT_ACCOUNTS[1])));
        migrated = true;
    }
    if (!list.some(a => a.username === "khachhang@openpitch.vn")) {
        list.push(JSON.parse(JSON.stringify(OPENPITCH_DEFAULT_ACCOUNTS[2])));
        migrated = true;
    }

    if (migrated) saveSystemAccounts(list);
    return list;
}

function saveSystemAccounts(list) {
    window.__OPENPITCH_MEM_ACCOUNTS = list;
    if (typeof safeSetLocalStorage === "function") {
        safeSetLocalStorage("OPENPITCH_ACCOUNTS", list);
        return;
    }
    try {
        localStorage.setItem("OPENPITCH_ACCOUNTS", JSON.stringify(list));
    } catch (e) {}
}

// Lấy thông tin người dùng hiện tại (luôn đồng bộ quyền mới nhất từ OPENPITCH_ACCOUNTS)
function getCurrentUser() {
    let sess = null;
    try {
        sess = JSON.parse(localStorage.getItem("OPENPITCH_SESSION") || "null");
    } catch (e) {}
    if (!sess || !sess.username) return null;

    const accounts = getSystemAccounts();
    const live = accounts.find(a => a.username.toLowerCase() === String(sess.username).toLowerCase());
    if (!live) {
        try { localStorage.removeItem("OPENPITCH_SESSION"); } catch (e) {}
        return null;
    }
    if (live.active === false) {
        try { localStorage.removeItem("OPENPITCH_SESSION"); } catch (e) {}
        if (!window.location.pathname.endsWith("login.html")) {
            window.location.href = "login.html?locked=1";
        }
        return null;
    }
    return live;
}

function setUserSession(account) {
    try {
        localStorage.setItem("OPENPITCH_SESSION", JSON.stringify({
            id: account.id,
            fullName: account.fullName,
            username: account.username,
            phone: account.phone || "",
            roleCode: account.roleCode,
            role: getRoleLabel(account.roleCode),
            tenantId: account.tenantId || (account.roleCode === "super_admin" ? "main" : ""),
            storeName: account.storeName || "",
            loggedInAt: new Date().toLocaleString("vi-VN")
        }));
        // Đồng bộ cửa hàng đang xem theo vai trò vừa đăng nhập
        if (account.roleCode === "admin" && account.tenantId) {
            localStorage.setItem("OPENPITCH_SELECTED_TENANT", account.tenantId);
        } else if (account.roleCode === "super_admin") {
            localStorage.setItem("OPENPITCH_SELECTED_TENANT", "main");
        }
        window.__OPENPITCH_MEM_DBS = {};
    } catch (e) {}
}

// ==================== ĐA CỬA HÀNG / MULTI-TENANT ====================
function getAllStores() {
    const accounts = getSystemAccounts();
    const stores = [
        {
            tenantId: "main",
            name: "openPitch (Hệ thống chính)",
            ownerName: "Chủ web Quốc Huy",
            active: true,
            isMain: true
        }
    ];
    accounts.forEach(acc => {
        if (acc.roleCode === "admin" && acc.tenantId && acc.tenantId !== "main") {
            stores.push({
                tenantId: acc.tenantId,
                name: acc.storeName || `Cửa hàng ${acc.fullName}`,
                ownerName: acc.fullName,
                active: acc.active !== false,
                isMain: false
            });
        }
    });
    return stores;
}

function getActiveTenantId() {
    const user = getCurrentUser();
    // Admin luôn bị khóa cứng vào đúng cửa hàng độc lập của mình
    if (user && user.roleCode === "admin") {
        return user.tenantId || "store_admin1";
    }
    // Chủ web & Khách hàng có thể chọn xem Web chính hoặc cửa hàng của bất kỳ Admin nào
    let selected = "main";
    try {
        selected = localStorage.getItem("OPENPITCH_SELECTED_TENANT") || "main";
    } catch (e) {}
    const stores = getAllStores();
    const found = stores.find(s => s.tenantId === selected && (isSuperAdmin() || s.active));
    return found ? found.tenantId : "main";
}

function getActiveStoreInfo(forceTenantId = null) {
    const tid = forceTenantId || getActiveTenantId();
    const stores = getAllStores();
    return stores.find(s => s.tenantId === tid) || stores[0];
}

function switchActiveTenant(tenantId, redirectUrl = null) {
    if (getCurrentRole() === "admin") return; // Admin không thể chuyển sang kho dữ liệu của người khác
    try {
        localStorage.setItem("OPENPITCH_SELECTED_TENANT", tenantId || "main");
    } catch (e) {}
    window.__OPENPITCH_MEM_DBS = {};
    if (redirectUrl) {
        window.location.href = redirectUrl;
    } else {
        window.location.reload();
    }
}

function getCurrentRole() {
    const u = getCurrentUser();
    return u ? u.roleCode : "guest";
}

function isSuperAdmin() {
    return getCurrentRole() === "super_admin";
}

function isStaff() {
    const r = getCurrentRole();
    return r === "super_admin" || r === "admin";
}

function canManage(moduleKey) {
    const u = getCurrentUser();
    if (!u) return false;
    if (u.roleCode === "super_admin") return true;
    if (u.roleCode === "admin") {
        if (moduleKey === "users") return false;
        return Boolean(u.permissions && u.permissions[moduleKey]);
    }
    return false;
}

function getDefaultHomeForUser(user) {
    if (!user || user.roleCode === "customer") return "bookings.html";
    if (user.roleCode === "super_admin") return "index.html";
    if (user.roleCode === "admin") {
        for (const m of OPENPITCH_PERMISSION_META) {
            if (user.permissions && user.permissions[m.key]) return m.href;
        }
        return "bookings.html";
    }
    return "bookings.html";
}

// Tự động bảo vệ các trang nội bộ (index.html, inventory.html, users.html) ngay lập tức
(function runEarlyAccessGuard() {
    const path = (window.location.pathname || "").toLowerCase();
    const file = path.split("/").pop() || "index.html";
    if (file === "login.html") return;

    const user = getCurrentUser();

    if (file === "users.html") {
        if (!user || user.roleCode !== "super_admin") {
            window.location.replace(getDefaultHomeForUser(user));
        }
        return;
    }

    if (file === "index.html" || file === "") {
        if (!canManage("dashboard")) {
            window.location.replace(getDefaultHomeForUser(user));
        }
        return;
    }

    if (file === "inventory.html") {
        if (!canManage("inventory")) {
            window.location.replace(getDefaultHomeForUser(user));
        }
        return;
    }
})();

// =========================================================
// MODAL ĐĂNG NHẬP / ĐĂNG KÝ NHANH KHI KHÁCH VÃNG LAI BẤM ĐẶT / MUA
// =========================================================
let _pendingAuthAction = null;

function ensureQuickAuthModal() {
    if (document.getElementById("quickAuthModal")) return;
    const modalHtml = `
    <div class="modal fade" id="quickAuthModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content border-0 shadow-lg overflow-hidden">
                <div class="modal-header text-white" style="background: #000000;">
                    <div>
                        <h6 class="modal-title fw-bold mb-0"><i class="bi bi-person-lock text-warning me-2"></i>Đăng nhập để tiếp tục</h6>
                        <small class="opacity-75" id="quickAuthReason">Vui lòng đăng nhập hoặc tạo tài khoản Khách hàng</small>
                    </div>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body p-4">
                    <ul class="nav nav-pills nav-fill mb-3 small" role="tablist">
                        <li class="nav-item">
                            <button type="button" class="nav-link active fw-semibold py-2" data-bs-toggle="pill" data-bs-target="#qaLoginPane">Đăng nhập</button>
                        </li>
                        <li class="nav-item">
                            <button type="button" class="nav-link fw-semibold py-2" data-bs-toggle="pill" data-bs-target="#qaRegPane">Đăng ký Khách hàng</button>
                        </li>
                    </ul>

                    <div id="qaAlert" class="alert d-none py-2 px-3 small mb-3"></div>

                    <div class="tab-content">
                        <!-- TAB ĐĂNG NHẬP -->
                        <div class="tab-pane fade show active" id="qaLoginPane">
                            <form onsubmit="handleQuickLogin(event)">
                                <div class="mb-3">
                                    <label class="form-label small fw-semibold">Email hoặc Số điện thoại</label>
                                    <input type="text" id="qaLoginUser" class="form-control form-control-sm" placeholder="khachhang@openpitch.vn" required>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label small fw-semibold">Mật khẩu</label>
                                    <input type="password" id="qaLoginPwd" class="form-control form-control-sm" placeholder="Nhập mật khẩu..." required>
                                </div>
                                <button type="submit" class="btn btn-pitch w-100 py-2 fw-semibold mb-2">
                                    <i class="bi bi-box-arrow-in-right me-1"></i> Đăng nhập ngay
                                </button>
                            </form>
                            <div class="d-flex flex-wrap justify-content-between align-items-center pt-2 border-top small">
                                <span class="text-muted" style="font-size: 0.74rem;">Thử nhanh:</span>
                                <div class="d-flex gap-1">
                                    <button type="button" class="btn btn-outline-success btn-sm py-0 px-2" style="font-size: 0.72rem;" onclick="quickFillAuth('khachhang@openpitch.vn','123456')">Khách hàng</button>
                                    <button type="button" class="btn btn-outline-primary btn-sm py-0 px-2" style="font-size: 0.72rem;" onclick="quickFillAuth('admin@openpitch.vn','123456')">Admin</button>
                                    <button type="button" class="btn btn-outline-dark btn-sm py-0 px-2" style="font-size: 0.72rem;" onclick="quickFillAuth('quochuy@openpitch.vn','123456')">Chủ web</button>
                                </div>
                            </div>
                        </div>

                        <!-- TAB ĐĂNG KÝ KHÁCH HÀNG -->
                        <div class="tab-pane fade" id="qaRegPane">
                            <form onsubmit="handleQuickRegister(event)">
                                <div class="mb-2">
                                    <label class="form-label small fw-semibold">Họ và tên</label>
                                    <input type="text" id="qaRegName" class="form-control form-control-sm" placeholder="VD: Nguyễn Văn Nam" required>
                                </div>
                                <div class="row g-2 mb-2">
                                    <div class="col-6">
                                        <label class="form-label small fw-semibold">Số điện thoại</label>
                                        <input type="text" id="qaRegPhone" class="form-control form-control-sm" placeholder="0905xxxxxx" required>
                                    </div>
                                    <div class="col-6">
                                        <label class="form-label small fw-semibold">Email đăng nhập</label>
                                        <input type="text" id="qaRegUser" class="form-control form-control-sm" placeholder="nam@gmail.com" required>
                                    </div>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label small fw-semibold">Mật khẩu (tối thiểu 6 ký tự)</label>
                                    <input type="password" id="qaRegPwd" class="form-control form-control-sm" minlength="6" required>
                                </div>
                                <button type="submit" class="btn btn-pitch w-100 py-2 fw-semibold">
                                    <i class="bi bi-person-plus-fill me-1"></i> Tạo tài khoản &amp; Tiếp tục
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>`;
    document.body.insertAdjacentHTML("beforeend", modalHtml);
}

function quickFillAuth(u, p) {
    document.getElementById("qaLoginUser").value = u;
    document.getElementById("qaLoginPwd").value = p;
}

function showQuickAuthAlert(msg, type = "danger") {
    const el = document.getElementById("qaAlert");
    if (!el) return;
    el.className = `alert alert-${type} py-2 px-3 small mb-3`;
    el.innerHTML = `<i class="bi ${type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-circle-fill'} me-1"></i>${msg}`;
}

function openQuickLoginModal(reasonText = "Đăng nhập để đặt sân, mua hàng và đánh giá sản phẩm", onSuccess = null) {
    ensureQuickAuthModal();
    _pendingAuthAction = typeof onSuccess === "function" ? onSuccess : null;
    const reasonEl = document.getElementById("quickAuthReason");
    if (reasonEl) reasonEl.innerText = reasonText;
    const alertEl = document.getElementById("qaAlert");
    if (alertEl) alertEl.className = "alert d-none";
    const modal = bootstrap.Modal.getOrCreateInstance(document.getElementById("quickAuthModal"));
    modal.show();
}

// Cổng kiểm tra đăng nhập cho các hành động tương tác của Khách (Đặt sân, Mua hàng, Đánh giá)
function requireLoginForAction(actionLabel, callback) {
    const user = getCurrentUser();
    if (user) {
        if (typeof callback === "function") callback(user);
        return true;
    }
    openQuickLoginModal(`Vui lòng đăng nhập hoặc đăng ký để ${actionLabel}`, callback);
    return false;
}

function finishQuickAuth(account) {
    setUserSession(account);
    const modalEl = document.getElementById("quickAuthModal");
    if (modalEl) {
        const inst = bootstrap.Modal.getInstance(modalEl);
        if (inst) inst.hide();
    }
    const prevTenant = window.__LAST_TENANT_ID || "main";
    const nextTenant = getActiveTenantId();
    window.__LAST_TENANT_ID = nextTenant;
    if (prevTenant !== nextTenant && !_pendingAuthAction) {
        window.location.href = getDefaultHomeForUser(account);
        return;
    }
    applyRoleBasedSidebar();
    syncSidebarUserSession();
    syncSidebarAlertBadge();
    if (typeof window.onAuthStateChanged === "function") {
        window.onAuthStateChanged(account);
    }
    showToast(`Xin chào ${account.fullName} (${getRoleLabel(account.roleCode)})!`, "success");

    const cb = _pendingAuthAction;
    _pendingAuthAction = null;
    if (typeof cb === "function") {
        setTimeout(() => cb(account), 180);
    }
}

function handleQuickLogin(e) {
    e.preventDefault();
    const u = document.getElementById("qaLoginUser").value.trim().toLowerCase();
    const p = document.getElementById("qaLoginPwd").value;
    const accounts = getSystemAccounts();
    const found = accounts.find(a =>
        (a.username.toLowerCase() === u || (a.phone && a.phone === u)) && a.password === p
    );
    if (!found) {
        showQuickAuthAlert("Sai tài khoản hoặc mật khẩu. Bạn có thể bấm nút Thử nhanh bên dưới.");
        return;
    }
    if (found.active === false) {
        showQuickAuthAlert("Tài khoản này đã bị Chủ web tạm khóa.");
        return;
    }
    finishQuickAuth(found);
}

function handleQuickRegister(e) {
    e.preventDefault();
    const accounts = getSystemAccounts();
    const fullName = document.getElementById("qaRegName").value.trim();
    const phone = document.getElementById("qaRegPhone").value.trim();
    const username = document.getElementById("qaRegUser").value.trim().toLowerCase();
    const password = document.getElementById("qaRegPwd").value;

    if (accounts.some(a => a.username.toLowerCase() === username || (phone && a.phone === phone))) {
        showQuickAuthAlert("Email hoặc Số điện thoại này đã được đăng ký!");
        return;
    }

    const newCust = {
        id: genId("ACC_"),
        fullName,
        username,
        phone,
        password,
        roleCode: "customer",
        role: getRoleLabel("customer"),
        active: true,
        permissions: {},
        createdAt: new Date().toLocaleDateString("vi-VN")
    };
    accounts.push(newCust);
    saveSystemAccounts(accounts);
    e.target.reset();
    finishQuickAuth(newCust);
}

// =========================================================
// LOGO, SIDEBAR ĐỘNG THEO VAI TRÒ & MOBILE MENU
// =========================================================
const OPENPITCH_DEFAULT_SVG_LOGO = `
<svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="openPitch Logo">
  <rect width="64" height="64" fill="#000000"/>
  <g fill="#FFFFFF">
    <polygon points="14,48 22,48 29,34 21,34"/>
    <polygon points="26,48 34,48 45,25 37,25"/>
    <polygon points="38,48 46,48 59,16 51,16"/>
  </g>
</svg>`;

document.addEventListener("DOMContentLoaded", () => {
    window.__LAST_TENANT_ID = getActiveTenantId();
    try { initAdidasAnnouncementBar(); } catch (e) {}
    try { initResponsiveSidebar(); } catch (e) {}
    try { applyRoleBasedSidebar(); } catch (e) {}
    try { syncBrandLogo(); } catch (e) {}
    try { syncSidebarUserSession(); } catch (e) {}
    try { syncSidebarAlertBadge(); } catch (e) {}
    try { initUniversalHorizontalScroll(); } catch (e) {}
    try { initBackToTopButton(); } catch (e) {}
    try { initScrollReveal(); } catch (e) {}
    try { initMobileBottomNav(); } catch (e) {}
});

function applyRoleBasedSidebar() {
    const sidebar = document.querySelector(".sidebar");
    if (!sidebar) return;

    const user = getCurrentUser();
    const role = user ? user.roleCode : "guest";
    const currentFile = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();

    // Đổi link logo theo vai trò
    const brandLink = sidebar.querySelector(":scope > a");
    if (brandLink) {
        brandLink.setAttribute("href", getDefaultHomeForUser(user));
    }

    const navList = sidebar.querySelector("ul.nav");
    if (navList) {
        const items = [];
        if (role === "super_admin" || role === "admin") {
            if (canManage("dashboard")) {
                items.push({ href: "index.html", icon: "bi-bar-chart-line-fill", label: "Quản lý doanh thu" });
            }
            if (canManage("bookings")) {
                items.push({ href: "bookings.html", icon: "bi-calendar2-week", label: "Quản lý lịch đặt sân" });
            }
            if (canManage("pitches")) {
                items.push({ href: "pitches.html", icon: "bi-grid-1x2", label: "Quản lý sân bóng" });
            }
            if (canManage("pos")) {
                items.push({ href: "pos-products.html", icon: "bi-cup-straw", label: "Quản lý hàng hóa (POS)" });
            }
            if (canManage("inventory")) {
                items.push({ href: "inventory.html", icon: "bi-box-seam", label: "Quản lý kho hàng", hasBadge: true });
            }
            if (canManage("tournaments")) {
                items.push({ href: "tournaments.html", icon: "bi-trophy", label: "Quản lý giải đấu" });
            }
            if (role === "super_admin") {
                items.push({ href: "users.html", icon: "bi-shield-lock-fill", label: "Phân quyền & Tài khoản" });
            }
        } else {
            // Menu sạch & thân thiện dành riêng cho Khách hàng & Khách vãng lai
            items.push({ href: "bookings.html", icon: "bi-calendar2-check", label: "Xem & Đặt lịch sân" });
            items.push({ href: "pitches.html", icon: "bi-grid-1x2", label: "Danh sách sân bóng" });
            items.push({ href: "pos-products.html", icon: "bi-bag-heart-fill", label: "Cửa hàng (Mua sắm)" });
            items.push({ href: "tournaments.html", icon: "bi-trophy", label: "Giải đấu phong trào" });
        }

        // Hiển thị hộp Cửa hàng / Bộ chuyển cửa hàng trên Sidebar
        const existingStoreBox = sidebar.querySelector("#sidebarStoreBox");
        if (existingStoreBox) existingStoreBox.remove();

        const activeStore = getActiveStoreInfo();
        const allStores = getAllStores();
        const storeBox = document.createElement("div");
        storeBox.id = "sidebarStoreBox";
        storeBox.className = "px-2 py-2 mb-3 rounded-3";
        storeBox.style.cssText = "background: rgba(255,255,255,0.07); border: 1px solid rgba(255,255,255,0.1);";

        if (role === "admin") {
            storeBox.innerHTML = `
                <div class="text-secondary" style="font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.5px;">
                    <i class="bi bi-shop text-success me-1"></i>Cửa hàng của bạn (Dữ liệu riêng)
                </div>
                <div class="text-white fw-bold small text-truncate mt-1" title="${opEsc(activeStore.name)}">${opEsc(activeStore.name)}</div>
            `;
        } else {
            const visibleStores = role === "super_admin" ? allStores : allStores.filter(s => s.active);
            const labelTxt = role === "super_admin" ? "Không gian dữ liệu đang xem" : "Chọn Cụm sân / Cửa hàng";
            storeBox.innerHTML = `
                <label class="text-secondary d-block mb-1" style="font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.5px;">
                    <i class="bi bi-buildings text-success me-1"></i>${labelTxt}
                </label>
                <select class="form-select form-select-sm bg-dark text-white border-secondary" style="font-size: 0.78rem;" onchange="switchActiveTenant(this.value)">
                    ${visibleStores.map(s => `<option value="${s.tenantId}" ${s.tenantId === activeStore.tenantId ? 'selected' : ''}>${s.isMain ? '★ ' : '🏪 '}${opEsc(s.name)}${!s.active ? ' (Đã khóa)' : ''}</option>`).join("")}
                </select>
            `;
        }

        if (brandLink && brandLink.parentNode === sidebar) {
            brandLink.insertAdjacentElement("afterend", storeBox);
        }

        navList.innerHTML = items.map(it => {
            const isShopSubpage = (currentFile === "collection.html" || currentFile === "product.html") && it.href === "pos-products.html";
            const act = (currentFile === it.href || isShopSubpage) ? " active" : "";
            if (it.hasBadge) {
                return `
                    <li class="nav-item">
                        <a href="${it.href}" class="nav-link${act} d-flex justify-content-between align-items-center">
                            <span><i class="bi ${it.icon} me-2"></i> ${it.label}</span>
                            <span class="badge bg-danger rounded-pill" id="sidebarAlertCount">0</span>
                        </a>
                    </li>`;
            }
            return `<li class="nav-item"><a href="${it.href}" class="nav-link${act}"><i class="bi ${it.icon}"></i> ${it.label}</a></li>`;
        }).join("");
    }

    // Nút 1-chạm "Xuất dữ liệu Push GitHub" cho Chủ web (không cần mở F12 Console)
    const oldExportBtn = sidebar.querySelector("#btnExportGithubData");
    if (oldExportBtn) oldExportBtn.remove();
    if (role === "super_admin") {
        const exportBtn = document.createElement("button");
        exportBtn.type = "button";
        exportBtn.id = "btnExportGithubData";
        exportBtn.className = "btn btn-outline-warning btn-sm w-100 mb-2";
        exportBtn.title = "Tải file saved-data.js mới nhất (gồm Web chính + các Admin + Tài khoản) để chép vào assets/js/ trước khi git push";
        exportBtn.innerHTML = `<i class="bi bi-cloud-arrow-up-fill me-1"></i> Xuất dữ liệu Push GitHub`;
        exportBtn.setAttribute("onclick", "exportSavedDataForGithub()");
        const userCard = sidebar.querySelector(".mt-auto");
        if (userCard) {
            userCard.insertAdjacentElement("beforebegin", exportBtn);
        }
    }

    // Cập nhật nút Đăng nhập / Đăng xuất ở chân Sidebar
    const existingAuthBtn = sidebar.querySelector("button[onclick*='logoutSystem'], button[onclick*='openQuickLoginModal'], a[href='login.html'].btn");
    if (existingAuthBtn) {
        if (!user) {
            const loginBtn = document.createElement("button");
            loginBtn.type = "button";
            loginBtn.className = "btn btn-pitch btn-sm w-100";
            loginBtn.innerHTML = `<i class="bi bi-box-arrow-in-right me-1"></i> Đăng nhập / Đăng ký`;
            loginBtn.setAttribute("onclick", "openQuickLoginModal()");
            existingAuthBtn.replaceWith(loginBtn);
        } else {
            const logoutBtn = document.createElement("button");
            logoutBtn.type = "button";
            logoutBtn.className = "btn btn-outline-danger btn-sm w-100";
            logoutBtn.innerHTML = `<i class="bi bi-box-arrow-right me-1"></i> Đăng xuất`;
            logoutBtn.setAttribute("onclick", "logoutSystem()");
            existingAuthBtn.replaceWith(logoutBtn);
        }
    }
}

function syncBrandLogo() {
    const brandLinks = document.querySelectorAll(".sidebar > a");
    const customLogo = localStorage.getItem("OPENPITCH_CUSTOM_LOGO") || window.OPENPITCH_SAVED_LOGO || null;

    brandLinks.forEach(link => {
        const iconBox = link.querySelector(".bg-success, .brand-logo-box");
        if (!iconBox) return;

        link.classList.add("brand-logo-wrap");
        iconBox.className = "brand-logo-box";
        iconBox.innerHTML = "";

        const img = document.createElement("img");
        img.alt = "openPitch Logo";

        if (customLogo) {
            img.src = customLogo;
            img.onerror = () => { iconBox.innerHTML = OPENPITCH_DEFAULT_SVG_LOGO; };
        } else {
            img.src = "assets/img/logo.jpg";
            img.dataset.triedPng = "0";
            img.onerror = function () {
                if (this.dataset.triedPng === "0") {
                    this.dataset.triedPng = "1";
                    this.src = "assets/img/logo.png";
                } else {
                    iconBox.innerHTML = OPENPITCH_DEFAULT_SVG_LOGO;
                }
            };
        }
        iconBox.appendChild(img);

        // Chỉ Chủ web (super_admin) mới được bấm đổi logo hệ thống
        if (isSuperAdmin() && !link.querySelector(".brand-logo-edit-btn")) {
            const editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "brand-logo-edit-btn";
            editBtn.title = "Đổi logo openPitch";
            editBtn.innerHTML = `<i class="bi bi-camera-fill"></i>`;
            editBtn.addEventListener("click", (e) => {
                e.preventDefault();
                e.stopPropagation();
                openLogoUploader();
            });
            iconBox.appendChild(editBtn);
        }
    });
}

function openLogoUploader() {
    if (!isSuperAdmin()) return;
    let input = document.getElementById("openPitchLogoInput");
    if (!input) {
        input = document.createElement("input");
        input.type = "file";
        input.id = "openPitchLogoInput";
        input.accept = "image/*";
        input.style.display = "none";
        input.addEventListener("change", (e) => {
            const file = e.target.files[0];
            if (!file) return;
            compressImageToDataURL(file, 256, 0.82, (dataUrl) => {
                const saved = typeof safeSetLocalStorage === "function"
                    ? safeSetLocalStorage("OPENPITCH_CUSTOM_LOGO", dataUrl)
                    : (() => {
                        try {
                            localStorage.setItem("OPENPITCH_CUSTOM_LOGO", dataUrl);
                            return true;
                        } catch (err) {
                            showToast("Bộ nhớ trình duyệt đã đầy, không thể lưu logo mới!", "danger");
                            return false;
                        }
                    })();
                if (saved) {
                    syncBrandLogo();
                    showToast("Đã cập nhật logo openPitch mới cho toàn bộ hệ thống!", "success");
                }
            });
            e.target.value = "";
        });
        document.body.appendChild(input);
    }
    input.click();
}

function handleProductImgError(imgEl, iconClass, isThumb = false) {
    const src = imgEl.getAttribute("src") || "";
    if (!imgEl.dataset.triedPng && src.endsWith(".jpg")) {
        imgEl.dataset.triedPng = "1";
        imgEl.src = src.replace(/\.jpg$/, ".png");
        return;
    }
    const fallback = document.createElement("div");
    fallback.className = isThumb ? "inv-thumb-fallback" : "product-img-fallback";
    fallback.innerHTML = `<i class="bi ${iconClass || 'bi-box-seam'}"></i>`;
    imgEl.replaceWith(fallback);
}

// Nén ảnh tối ưu dung lượng (ưu tiên WebP, tự fallback về JPEG nền trắng)
function compressImageToDataURL(file, maxWidth = 640, quality = 0.75, callback) {
    if (typeof compressImageForStorage === "function") {
        compressImageForStorage(file, maxWidth, quality)
            .then(dataUrl => {
                if (typeof callback === "function") callback(dataUrl);
            })
            .catch(() => {
                showToast("Không thể đọc tệp ảnh này, vui lòng chọn file ảnh hợp lệ!", "danger");
            });
        return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) {
            h = Math.round((h * maxWidth) / w);
            w = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);

        let dataUrl = canvas.toDataURL("image/webp", quality);
        if (!dataUrl || !dataUrl.startsWith("data:image/webp")) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            dataUrl = canvas.toDataURL("image/jpeg", quality);
        }
        if (typeof callback === "function") callback(dataUrl);
    };
    img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        showToast("Không thể đọc tệp ảnh này, vui lòng chọn file ảnh hợp lệ!", "danger");
    };
    img.src = objectUrl;
}

function syncSidebarUserSession() {
    const user = getCurrentUser();
    const nameEl = document.getElementById("sidebarUserName");
    const roleEl = document.getElementById("sidebarUserRole");
    if (!user) {
        if (nameEl) nameEl.innerText = "Khách vãng lai";
        if (roleEl) roleEl.innerText = "Chế độ xem tự do";
        return;
    }
    if (nameEl) nameEl.innerText = user.fullName;
    if (roleEl) roleEl.innerText = getRoleLabel(user.roleCode);
}

function syncSidebarAlertBadge() {
    if (!canManage("inventory")) return;
    if (typeof getPitchData !== "function" || typeof getInventoryAlertSummary !== "function") return;
    const db = getPitchData();
    const summary = getInventoryAlertSummary(db);
    const badge = document.getElementById("sidebarAlertCount") || document.getElementById("lowStockBadge");
    if (badge) {
        badge.innerText = summary.totalAlerts;
        badge.style.display = summary.totalAlerts > 0 ? "inline-block" : "none";
    }
}

function initResponsiveSidebar() {
    const sidebar = document.querySelector(".sidebar");
    const topbar = document.querySelector(".topbar");
    if (!sidebar || !topbar) return;
    if (topbar.querySelector(".btn-mobile-menu")) return;

    const backdrop = document.createElement("div");
    backdrop.className = "sidebar-backdrop";
    backdrop.addEventListener("click", () => {
        sidebar.classList.remove("show");
        backdrop.classList.remove("show");
    });
    document.body.appendChild(backdrop);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-outline-secondary btn-sm btn-mobile-menu me-2";
    btn.title = "Mở menu điều hướng";
    btn.innerHTML = `<i class="bi bi-list fs-5"></i>`;
    btn.addEventListener("click", () => {
        sidebar.classList.toggle("show");
        backdrop.classList.toggle("show");
    });

    const firstChild = topbar.firstElementChild;
    if (firstChild) {
        const wrapper = document.createElement("div");
        wrapper.className = "d-flex align-items-center";
        topbar.insertBefore(wrapper, firstChild);
        wrapper.appendChild(btn);
        wrapper.appendChild(firstChild);
    }
}

function showToast(message, type = "success") {
    let container = document.getElementById("openPitchToastContainer");
    if (!container) {
        container = document.createElement("div");
        container.id = "openPitchToastContainer";
        document.body.appendChild(container);
    }

    const styles = {
        success: { cls: "op-toast-success", icon: "bi-check-lg" },
        danger:  { cls: "op-toast-danger",  icon: "bi-exclamation-octagon-fill" },
        warning: { cls: "op-toast-warning", icon: "bi-exclamation-triangle-fill" },
        info:    { cls: "op-toast-info",    icon: "bi-info-circle-fill" }
    };
    const cfg = styles[type] || styles.info;

    const toast = document.createElement("div");
    toast.className = `op-toast ${cfg.cls}`;
    toast.innerHTML = `<i class="bi ${cfg.icon} fs-5"></i><span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.transition = "opacity 0.25s ease, transform 0.25s ease";
        toast.style.opacity = "0";
        toast.style.transform = "translateY(10px)";
        setTimeout(() => toast.remove(), 260);
    }, 3200);
}

function logoutSystem() {
    opConfirm({
        title: "Đăng xuất hệ thống",
        message: "Bạn có chắc chắn muốn đăng xuất khỏi phiên làm việc openPitch hiện tại?",
        confirmText: "Đăng xuất",
        danger: true
    }).then(ok => {
        if (!ok) return;
        localStorage.removeItem("OPENPITCH_SESSION");
        window.location.href = "login.html";
    });
}

// =========================================================
// THANH KÉO SANG NGANG ĐỒNG BỘ CHO MỌI TRANG
// =========================================================
const _opScrollRegistry = new Set();

function attachHorizontalScrollBar(targetEl) {
    if (!targetEl || targetEl.dataset.opHscrollBound === "1") return;
    targetEl.dataset.opHscrollBound = "1";

    const isDark = targetEl.classList.contains("ucl-arena") || Boolean(targetEl.closest(".ucl-arena"));

    const bar = document.createElement("div");
    bar.className = "op-hscroll-bar" + (isDark ? " op-hscroll-dark" : "");
    bar.innerHTML = `
        <button type="button" class="op-hscroll-btn op-hscroll-left" title="Kéo sang trái">
            <i class="bi bi-chevron-left"></i>
        </button>
        <div class="op-hscroll-track">
            <div class="op-hscroll-spacer"></div>
        </div>
        <button type="button" class="op-hscroll-btn op-hscroll-right" title="Kéo sang phải">
            <i class="bi bi-chevron-right"></i>
        </button>
        <span class="op-hscroll-hint d-none d-sm-inline">Kéo ngang để xem hết</span>
    `;

    targetEl.parentNode.insertBefore(bar, targetEl);

    const track = bar.querySelector(".op-hscroll-track");
    const spacer = bar.querySelector(".op-hscroll-spacer");
    const btnLeft = bar.querySelector(".op-hscroll-left");
    const btnRight = bar.querySelector(".op-hscroll-right");

    let syncingFromTrack = false;
    let syncingFromTarget = false;

    const refresh = () => {
        const sw = targetEl.scrollWidth;
        const cw = targetEl.clientWidth;
        const needsScroll = sw > cw + 3;
        bar.classList.toggle("is-visible", needsScroll);
        if (needsScroll) {
            const trackWidth = track.clientWidth || cw;
            spacer.style.width = Math.max(trackWidth + 20, Math.round((sw / Math.max(1, cw)) * trackWidth)) + "px";
            const maxTarget = Math.max(1, sw - cw);
            const maxTrack = Math.max(1, track.scrollWidth - track.clientWidth);
            track.scrollLeft = Math.round((targetEl.scrollLeft / maxTarget) * maxTrack);
        }
    };

    track.addEventListener("scroll", () => {
        if (syncingFromTarget) return;
        syncingFromTrack = true;
        const maxTrack = Math.max(1, track.scrollWidth - track.clientWidth);
        const maxTarget = Math.max(1, targetEl.scrollWidth - targetEl.clientWidth);
        targetEl.scrollLeft = Math.round((track.scrollLeft / maxTrack) * maxTarget);
        requestAnimationFrame(() => { syncingFromTrack = false; });
    });

    targetEl.addEventListener("scroll", () => {
        if (syncingFromTrack) return;
        syncingFromTarget = true;
        const maxTarget = Math.max(1, targetEl.scrollWidth - targetEl.clientWidth);
        const maxTrack = Math.max(1, track.scrollWidth - track.clientWidth);
        track.scrollLeft = Math.round((targetEl.scrollLeft / maxTarget) * maxTrack);
        requestAnimationFrame(() => { syncingFromTarget = false; });
    });

    btnLeft.addEventListener("click", () => targetEl.scrollBy({ left: -260, behavior: "smooth" }));
    btnRight.addEventListener("click", () => targetEl.scrollBy({ left: 260, behavior: "smooth" }));

    targetEl.addEventListener("wheel", (e) => {
        if (e.shiftKey && targetEl.scrollWidth > targetEl.clientWidth + 3) {
            e.preventDefault();
            targetEl.scrollLeft += e.deltaY;
        }
    }, { passive: false });

    if (typeof ResizeObserver === "function") {
        const ro = new ResizeObserver(refresh);
        ro.observe(targetEl);
        if (targetEl.firstElementChild) ro.observe(targetEl.firstElementChild);
    }

    _opScrollRegistry.add(refresh);
    refresh();
}

function refreshAllHorizontalScrollBars() {
    document.querySelectorAll(".table-responsive, .ucl-arena").forEach(el => {
        attachHorizontalScrollBar(el);
    });
    _opScrollRegistry.forEach(fn => fn());
}

function initUniversalHorizontalScroll() {
    refreshAllHorizontalScrollBars();

    let timer = null;
    const scheduleRefresh = () => {
        clearTimeout(timer);
        timer = setTimeout(refreshAllHorizontalScrollBars, 80);
    };

    window.addEventListener("resize", scheduleRefresh);
    document.addEventListener("shown.bs.tab", scheduleRefresh);
    document.addEventListener("shown.bs.modal", scheduleRefresh);

    const observer = new MutationObserver(scheduleRefresh);
    observer.observe(document.body, { childList: true, subtree: true });
}

// =========================================================
// XUẤT TOÀN BỘ DỮ LIỆU (WEB CHÍNH + TẤT CẢ ADMIN + TÀI KHOẢN + LOGO)
// THÀNH FILE saved-data.js CHỈ BẰNG 1 CLICK ĐỂ PUSH LÊN GITHUB
// =========================================================
// Nạp thư viện nén ZIP khi cần (chỉ dùng cho nút xuất dữ liệu)
function loadScriptOnce(src, globalName) {
    return new Promise((resolve, reject) => {
        if (window[globalName]) return resolve(window[globalName]);
        const s = document.createElement("script");
        s.src = src;
        s.onload = () => (window[globalName] ? resolve(window[globalName]) : reject(new Error("Thiếu " + globalName)));
        s.onerror = () => reject(new Error("Không tải được " + src));
        document.head.appendChild(s);
    });
}

function quickHashString(str) {
    let h1 = 5381, h2 = 52711;
    for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        h1 = (h1 * 33) ^ c;
        h2 = (h2 * 33) ^ c;
    }
    return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + str.length.toString(36);
}

// Tách ảnh Base64 thành file thật: tránh saved-data.js nặng hàng MB và tràn localStorage ~5MB
function createImageExtractor(zipFolderFiles) {
    const seen = new Map();
    const EXT = { jpeg: "jpg", jpg: "jpg", png: "png", webp: "webp", gif: "gif" };
    return function extract(dataUrl, baseName, folder = "assets/img/products") {
        if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) return dataUrl;
        const m = /^data:image\/([\w+.-]+);base64,([\s\S]*)$/.exec(dataUrl);
        if (!m) return dataUrl;
        const key = quickHashString(m[2]);
        if (seen.has(key)) return seen.get(key);
        const ext = EXT[m[1].toLowerCase()] || "jpg";
        const rel = `${folder}/${baseName}.${ext}`;
        zipFolderFiles.push({ path: rel, base64: m[2] });
        seen.set(key, rel);
        return rel;
    };
}

function relocateStoreImages(store, prefix, extract) {
    (store.products || []).forEach(p => {
        const pid = String(p.id || "sp").replace(/[^A-Za-z0-9_-]/g, "").toLowerCase();
        const album = Array.isArray(p.images) && p.images.length > 0 ? p.images : (p.image ? [p.image] : []);
        const coverOld = p.image;
        const mapped = {};
        const next = [];
        album.forEach((u, i) => {
            const nu = extract(u, `${prefix}${pid}-${i + 1}`);
            mapped[u] = nu;
            if (!next.includes(nu)) next.push(nu);
        });
        p.images = next;
        p.image = (coverOld && mapped[coverOld]) || next[0] || "";
    });
}

// =========================================================
// XUẤT TOÀN BỘ DỮ LIỆU (WEB CHÍNH + TẤT CẢ ADMIN + TÀI KHOẢN + LOGO)
// THÀNH 1 FILE ZIP: assets/js/saved-data.js + assets/img/products/* (ảnh tách khỏi Base64)
// =========================================================
async function exportSavedDataForGithub() {
    if (!isSuperAdmin()) {
        showToast("Chỉ Chủ web mới có quyền xuất gói dữ liệu hệ thống!", "warning");
        return;
    }

    let JSZipLib;
    try {
        JSZipLib = await loadScriptOnce("https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js", "JSZip");
    } catch (err) {
        showToast("Cần kết nối Internet để tải thư viện nén ZIP rồi thử lại.", "danger");
        return;
    }

    const version = new Date().toISOString();
    const accounts = JSON.parse(JSON.stringify(getSystemAccounts()));
    // Dùng bản sao sâu: tuyệt đối không sửa dữ liệu đang chạy của trang
    const mainDb = JSON.parse(JSON.stringify(
        typeof getPitchData === "function" ? getPitchData("main") : JSON.parse(localStorage.getItem("OPENPITCH_DB") || "null")
    ));

    const tenantDbs = {};
    accounts.forEach(acc => {
        if (acc.roleCode === "admin" && acc.tenantId && acc.tenantId !== "main") {
            const key = `OPENPITCH_DB_${acc.tenantId}`;
            let raw = null;
            try { raw = localStorage.getItem(key); } catch (e) {}
            if (raw) {
                try { tenantDbs[acc.tenantId] = JSON.parse(raw); } catch (e) {}
            } else if (typeof getPitchData === "function") {
                tenantDbs[acc.tenantId] = JSON.parse(JSON.stringify(getPitchData(acc.tenantId)));
            }
        }
    });

    const imageFiles = [];
    const extract = createImageExtractor(imageFiles);
    relocateStoreImages(mainDb, "", extract);
    Object.keys(tenantDbs).forEach(tid => relocateStoreImages(tenantDbs[tid], tid.replace(/^store_/, "") + "-", extract));

    let customLogo = localStorage.getItem("OPENPITCH_CUSTOM_LOGO") || window.OPENPITCH_SAVED_LOGO || "";
    customLogo = extract(customLogo, "logo-custom", "assets/img");

    const lines = [
        "// File dữ liệu đồng bộ tự động từ openPitch (VS Code -> GitHub Pages)",
        "// Ảnh sản phẩm lưu ở assets/img/products/ (đường dẫn tương đối), KHÔNG nhúng Base64.",
        `window.OPENPITCH_SAVED_VERSION = ${JSON.stringify(version)};`,
        `window.OPENPITCH_SAVED_DB = ${JSON.stringify(mainDb)};`,
        `window.OPENPITCH_SAVED_TENANT_DBS = ${JSON.stringify(tenantDbs)};`,
        `window.OPENPITCH_SAVED_ACCOUNTS = ${JSON.stringify(accounts)};`,
        `window.OPENPITCH_SAVED_LOGO = ${JSON.stringify(customLogo)};`
    ];

    const zip = new JSZipLib();
    zip.file("assets/js/saved-data.js", lines.join("\n") + "\n");
    imageFiles.forEach(f => zip.file(f.path, f.base64, { base64: true }));

    const blob = await zip.generateAsync({ type: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "openpitch-export.zip";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
    }, 800);

    const storeCount = 1 + Object.keys(tenantDbs).length;
    showToast(`Đã tải openpitch-export.zip (${storeCount} cửa hàng, ${accounts.length} tài khoản, ${imageFiles.length} ảnh). Giải nén vào thư mục dự án (ghi đè) rồi git push.`, "success");
}

function initAdidasAnnouncementBar() {
    const main = document.querySelector(".main-content");
    if (!main || main.querySelector(".ad-announcement-bar")) return;
    const store = getActiveStoreInfo();
    const bar = document.createElement("div");
    bar.className = "ad-announcement-bar";
    bar.innerHTML = `
        <span class="ad-three-stripes" aria-hidden="true"><i></i><i></i><i></i></span>
        <span>${(store && store.name ? store.name : "OPENPITCH").toUpperCase()} &nbsp;•&nbsp; ĐẶT SÂN NHANH &nbsp;•&nbsp; CỬA HÀNG THỂ THAO CHÍNH HÃNG</span>
        <span class="ad-three-stripes d-none d-md-inline-flex" aria-hidden="true"><i></i><i></i><i></i></span>
    `;
    main.insertBefore(bar, main.firstChild);
}

// =========================================================
// HỘP THOẠI XÁC NHẬN & NHẬP LIỆU CHUẨN ADIDAS (THAY CONFIRM/PROMPT)
// =========================================================
function ensureOpDialogModal() {
    if (document.getElementById("opDialogModal")) return;
    const html = `
    <div class="modal fade" id="opDialogModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered modal-sm">
            <div class="modal-content">
                <div class="modal-header bg-dark text-white py-2 px-3">
                    <h6 class="modal-title fw-bold mb-0" id="opDialogTitle">Xác nhận</h6>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body p-3">
                    <p class="small text-secondary mb-2" id="opDialogMessage"></p>
                    <div id="opDialogInputWrap" class="d-none">
                        <input type="text" id="opDialogInput" class="form-control form-control-sm">
                        <div id="opDialogInputErr" class="op-field-error d-none"></div>
                    </div>
                </div>
                <div class="modal-footer py-2 px-3 bg-light">
                    <button type="button" class="btn btn-light btn-sm" id="opDialogCancelBtn" data-bs-dismiss="modal">Hủy</button>
                    <button type="button" class="btn btn-pitch btn-sm px-3" id="opDialogOkBtn">Xác nhận</button>
                </div>
            </div>
        </div>
    </div>`;
    document.body.insertAdjacentHTML("beforeend", html);
}

function opConfirm({ title = "Xác nhận thao tác", message = "Bạn có chắc chắn muốn tiếp tục?", confirmText = "Xác nhận", cancelText = "Hủy", danger = false } = {}) {
    if (typeof bootstrap === "undefined") {
        return Promise.resolve(window.confirm(message));
    }
    ensureOpDialogModal();
    return new Promise(resolve => {
        const modalEl = document.getElementById("opDialogModal");
        const titleEl = document.getElementById("opDialogTitle");
        const msgEl = document.getElementById("opDialogMessage");
        const inputWrap = document.getElementById("opDialogInputWrap");
        const okBtn = document.getElementById("opDialogOkBtn");
        const cancelBtn = document.getElementById("opDialogCancelBtn");

        titleEl.innerText = title;
        msgEl.innerText = message;
        inputWrap.classList.add("d-none");
        okBtn.innerText = confirmText;
        okBtn.className = danger ? "btn btn-danger btn-sm px-3" : "btn btn-pitch btn-sm px-3";
        cancelBtn.innerText = cancelText;

        let settled = false;
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        const cleanup = () => {
            okBtn.onclick = null;
            modalEl.removeEventListener("hidden.bs.modal", onHidden);
        };
        const onHidden = () => {
            cleanup();
            if (!settled) { settled = true; resolve(false); }
        };
        okBtn.onclick = () => {
            settled = true;
            cleanup();
            modal.hide();
            resolve(true);
        };
        modalEl.addEventListener("hidden.bs.modal", onHidden, { once: true });
        modal.show();
    });
}

function opPrompt({ title = "Nhập thông tin", message = "", defaultValue = "", placeholder = "", inputType = "text", min = null, confirmText = "Lưu thay đổi" } = {}) {
    if (typeof bootstrap === "undefined") {
        return Promise.resolve(window.prompt(message, defaultValue));
    }
    ensureOpDialogModal();
    return new Promise(resolve => {
        const modalEl = document.getElementById("opDialogModal");
        const titleEl = document.getElementById("opDialogTitle");
        const msgEl = document.getElementById("opDialogMessage");
        const inputWrap = document.getElementById("opDialogInputWrap");
        const inputEl = document.getElementById("opDialogInput");
        const errEl = document.getElementById("opDialogInputErr");
        const okBtn = document.getElementById("opDialogOkBtn");
        const cancelBtn = document.getElementById("opDialogCancelBtn");

        titleEl.innerText = title;
        msgEl.innerText = message;
        inputWrap.classList.remove("d-none");
        inputEl.type = inputType;
        inputEl.value = defaultValue !== undefined && defaultValue !== null ? String(defaultValue) : "";
        inputEl.placeholder = placeholder;
        inputEl.classList.remove("is-invalid");
        errEl.classList.add("d-none");
        okBtn.innerText = confirmText;
        okBtn.className = "btn btn-pitch btn-sm px-3";
        cancelBtn.innerText = "Hủy";

        let settled = false;
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        const submitVal = () => {
            const val = inputEl.value.trim();
            if (inputType === "number") {
                if (val === "" || isNaN(val) || (min !== null && Number(val) < min)) {
                    inputEl.classList.add("is-invalid");
                    errEl.innerText = min !== null ? `Vui lòng nhập số hợp lệ (≥ ${min}).` : "Vui lòng nhập số hợp lệ.";
                    errEl.classList.remove("d-none");
                    inputEl.focus();
                    return;
                }
            }
            settled = true;
            cleanup();
            modal.hide();
            resolve(val);
        };

        const onKey = (ev) => {
            if (ev.key === "Enter") { ev.preventDefault(); submitVal(); }
        };
        const cleanup = () => {
            okBtn.onclick = null;
            inputEl.removeEventListener("keydown", onKey);
            modalEl.removeEventListener("hidden.bs.modal", onHidden);
        };
        const onHidden = () => {
            cleanup();
            if (!settled) { settled = true; resolve(null); }
        };

        okBtn.onclick = submitVal;
        inputEl.addEventListener("keydown", onKey);
        modalEl.addEventListener("hidden.bs.modal", onHidden, { once: true });
        modal.show();
        setTimeout(() => { inputEl.focus(); inputEl.select(); }, 220);
    });
}

// =========================================================
// SCROLL REVEAL, BACK-TO-TOP & MOBILE BOTTOM NAVIGATION
// =========================================================
function initBackToTopButton() {
    if (document.querySelector(".login-panel") || document.getElementById("opBackToTop")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "opBackToTop";
    btn.className = "op-back-top";
    btn.title = "Lên đầu trang";
    btn.setAttribute("aria-label", "Lên đầu trang");
    btn.innerHTML = `<i class="bi bi-arrow-up"></i>`;
    btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    document.body.appendChild(btn);

    const onScroll = () => btn.classList.toggle("is-visible", window.scrollY > 340);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
}

function initScrollReveal() {
    if (typeof IntersectionObserver !== "function") return;
    const targets = document.querySelectorAll(".card-custom, .ad-bf-cat-card, .ad-ed-card, .ad-spot-item, .pitch-card");
    if (targets.length === 0) return;

    const io = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add("is-revealed");
                io.unobserve(entry.target);
            }
        });
    }, { threshold: 0.06, rootMargin: "0px 0px -24px 0px" });

    targets.forEach(el => {
        if (!el.classList.contains("op-reveal")) {
            el.classList.add("op-reveal");
            io.observe(el);
        }
    });
}

function initMobileBottomNav() {
    if (!document.querySelector(".sidebar") || document.getElementById("opMobileBottomNav")) return;
    document.body.classList.add("has-mobile-nav");
    const file = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
    const cartCount = typeof getSharedCartCount === "function" ? getSharedCartCount() : 0;

    const nav = document.createElement("nav");
    nav.id = "opMobileBottomNav";
    nav.className = "op-mobile-bottom-nav";
    nav.setAttribute("aria-label", "Điều hướng nhanh trên di động");

    const homeHref = canManage("dashboard") ? "index.html" : "pitches.html";
    const homeLabel = canManage("dashboard") ? "Doanh thu" : "Sân bóng";
    const homeIcon = canManage("dashboard") ? "bi-bar-chart-line-fill" : "bi-grid-1x2";
    const isShopActive = ["pos-products.html", "collection.html", "product.html"].includes(file);

    nav.innerHTML = `
        <a href="${homeHref}" class="op-mbn-item ${file === homeHref ? 'active' : ''}">
            <i class="bi ${homeIcon}"></i><span>${homeLabel}</span>
        </a>
        <a href="bookings.html" class="op-mbn-item ${file === 'bookings.html' ? 'active' : ''}">
            <i class="bi bi-calendar2-week"></i><span>Lịch sân</span>
        </a>
        <a href="pos-products.html" class="op-mbn-item ${isShopActive ? 'active' : ''}">
            <i class="bi bi-bag-heart"></i><span>Cửa hàng</span>
            <span class="op-mbn-badge ${cartCount > 0 ? '' : 'd-none'}" id="mbnCartBadge">${cartCount}</span>
        </a>
        <a href="tournaments.html" class="op-mbn-item ${file === 'tournaments.html' ? 'active' : ''}">
            <i class="bi bi-trophy"></i><span>Giải đấu</span>
        </a>
    `;
    document.body.appendChild(nav);

    window.addEventListener("openpitch:cart-updated", () => {
        const badge = document.getElementById("mbnCartBadge");
        if (!badge || typeof getSharedCartCount !== "function") return;
        const c = getSharedCartCount();
        badge.innerText = c;
        badge.classList.toggle("d-none", c <= 0);
    });
}