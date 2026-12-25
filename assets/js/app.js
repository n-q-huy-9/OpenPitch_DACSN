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
            const hasLocalAcc = Boolean(opStore.getItem("OPENPITCH_ACCOUNTS"));
            const syncedVer = opStore.getItem("OPENPITCH_ACCOUNTS_VERSION");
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
                opStore.setItem("OPENPITCH_ACCOUNTS", JSON.stringify(clonedAccs));
                opStore.setItem("OPENPITCH_ACCOUNTS_VERSION", window.OPENPITCH_SAVED_VERSION);
            } catch (e) {}
            return clonedAccs;
        }
    }

    let list = null;
    try {
        const raw = opStore.getItem("OPENPITCH_ACCOUNTS");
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

    // Không tạo lại tài khoản đã được đổi tên hoặc xóa.
    if (!list.some(a => a.roleCode === "super_admin")) {
        list.unshift(JSON.parse(JSON.stringify(OPENPITCH_DEFAULT_ACCOUNTS[0])));
        migrated = true;
    }
    if (migrated) saveSystemAccounts(list);
    return list;
}

function saveSystemAccounts(list) {
    try {
        opStore.setItem("OPENPITCH_ACCOUNTS", JSON.stringify(list));
        window.__OPENPITCH_MEM_ACCOUNTS = list;
        return true;
    } catch (e) {
        window.__OPENPITCH_MEM_ACCOUNTS = null;
        showToast("Không lưu được tài khoản. Kiểm tra bộ nhớ trình duyệt.", "danger");
        return false;
    }
}

function phoneKey(value) {
    return String(value || "").replace(/[\s.()-]/g, "").replace(/^\+84/, "0");
}

function matchesLogin(account, input) {
    return account.username.toLowerCase() === input || Boolean(account.phone && phoneKey(account.phone) === phoneKey(input));
}

function accountIssue(list, fullName, username, phone, editId = "") {
    if (!fullName || !username) return "Nhập họ tên và email đăng nhập.";
    if (phone && !/^0\d{9,10}$/.test(phoneKey(phone))) return "Số điện thoại chưa đúng định dạng.";
    if (list.some(a => a.id !== editId && (a.username.toLowerCase() === username || (phone && phoneKey(a.phone) === phoneKey(phone))))) {
        return "Email hoặc số điện thoại đã được sử dụng.";
    }
    return "";
}

function getCurrentUser() {
    let sess = null;
    try {
        sess = JSON.parse(opStore.getItem("OPENPITCH_SESSION") || "null");
    } catch (e) {}
    if (!sess || !sess.username) return null;

    const accounts = getSystemAccounts();
    const live = accounts.find(a => a.username.toLowerCase() === String(sess.username).toLowerCase());
    if (!live) {
        try { opStore.removeItem("OPENPITCH_SESSION"); } catch (e) {}
        return null;
    }
    if (live.active === false) {
        try { opStore.removeItem("OPENPITCH_SESSION"); } catch (e) {}
        if (!window.location.pathname.endsWith("login.html")) {
            window.location.href = "login.html?locked=1";
        }
        return null;
    }
    return live;
}

function setUserSession(account) {
    try {
        opStore.setItem("OPENPITCH_SESSION", JSON.stringify({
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
            opStore.setItem("OPENPITCH_SELECTED_TENANT", account.tenantId);
        } else if (account.roleCode === "super_admin") {
            opStore.setItem("OPENPITCH_SELECTED_TENANT", "main");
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
        selected = opStore.getItem("OPENPITCH_SELECTED_TENANT") || "main";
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
        opStore.setItem("OPENPITCH_SELECTED_TENANT", tenantId || "main");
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
    if (!user || user.roleCode === "customer") return "pos-products.html";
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

    if (["inventory.html","receipts.html","pricing.html"].includes(file)) {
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
    document.body.insertAdjacentHTML("beforeend", `
    <div class="modal fade" id="quickAuthModal" tabindex="-1" aria-labelledby="quickAuthTitle" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered modal-sm">
            <div class="modal-content">
                <div class="modal-header">
                    <div>
                        <h2 class="modal-title" id="quickAuthTitle">Đăng nhập để tiếp tục</h2>
                        <div class="small muted" id="quickAuthReason"></div>
                    </div>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Đóng"></button>
                </div>
                <div class="modal-body">
                    <div class="tabs nav" role="tablist">
                        <button type="button" class="nav-link active" role="tab" data-bs-toggle="tab" data-bs-target="#qaLoginPane">Đăng nhập</button>
                        <button type="button" class="nav-link" role="tab" data-bs-toggle="tab" data-bs-target="#qaRegPane">Tạo tài khoản</button>
                    </div>
                    <div id="qaAlert" class="notice compact d-none mb-3" role="alert"></div>
                    <div class="tab-content">
                        <div class="tab-pane show active" id="qaLoginPane" role="tabpanel">
                            <form class="stack" onsubmit="handleQuickLogin(event)">
                                <div>
                                    <label class="form-label" for="qaLoginUser">Email hoặc số điện thoại</label>
                                    <input type="text" id="qaLoginUser" class="form-control" autocomplete="username" required>
                                </div>
                                <div>
                                    <label class="form-label" for="qaLoginPwd">Mật khẩu</label>
                                    <input type="password" id="qaLoginPwd" class="form-control" autocomplete="current-password" required>
                                </div>
                                <button type="submit" class="btn btn-gold">Đăng nhập</button>
                            </form>
                        </div>
                        <div class="tab-pane" id="qaRegPane" role="tabpanel">
                            <form class="stack" onsubmit="handleQuickRegister(event)">
                                <div>
                                    <label class="form-label" for="qaRegName">Họ và tên</label>
                                    <input type="text" id="qaRegName" class="form-control" autocomplete="name" required>
                                </div>
                                <div>
                                    <label class="form-label" for="qaRegPhone">Số điện thoại</label>
                                    <input type="tel" id="qaRegPhone" class="form-control" placeholder="0905123456" autocomplete="tel" required>
                                </div>
                                <div>
                                    <label class="form-label" for="qaRegUser">Email đăng nhập</label>
                                    <input type="email" id="qaRegUser" class="form-control" autocomplete="email" required>
                                </div>
                                <div>
                                    <label class="form-label" for="qaRegPwd">Mật khẩu (ít nhất 6 ký tự)</label>
                                    <input type="password" id="qaRegPwd" class="form-control" minlength="6" autocomplete="new-password" required>
                                </div>
                                <button type="submit" class="btn btn-gold">Tạo tài khoản</button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>`);
}

function showQuickAuthAlert(msg, type = "danger") {
    const el = document.getElementById("qaAlert");
    if (!el) return;
    el.className = `notice compact mb-3 ${type === "success" ? "info" : ""}`;
    el.textContent = msg;
}

function openQuickLoginModal(reasonText = "Đăng nhập để đặt sân, mua hàng và đánh giá sản phẩm", onSuccess = null) {
    ensureQuickAuthModal();
    bootstrap.Tab.getOrCreateInstance(document.querySelector('[data-bs-target="#qaLoginPane"]')).show();
    _pendingAuthAction = typeof onSuccess === "function" ? onSuccess : null;
    const reasonEl = document.getElementById("quickAuthReason");
    if (reasonEl) reasonEl.innerText = reasonText;
    const alertEl = document.getElementById("qaAlert");
    if (alertEl) alertEl.className = "notice compact d-none mb-3";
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
    openQuickLoginModal(`Đăng nhập hoặc tạo tài khoản để ${actionLabel}`, callback);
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
    renderAppShell();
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
        matchesLogin(a, u) && a.password === p
    );
    if (!found) {
        showQuickAuthAlert("Sai tài khoản hoặc mật khẩu. Vui lòng kiểm tra lại thông tin đăng nhập.");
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

    const issue = accountIssue(accounts, fullName, username, phone);
    if (issue) return showQuickAuthAlert(issue);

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
    if (!saveSystemAccounts(accounts)) return;
    e.target.reset();
    finishQuickAuth(newCust);
}

// =========================================================
// KHUNG GIAO DIỆN DÙNG CHUNG: THANH TRÊN, THANH DƯỚI (ĐIỆN THOẠI), CHÂN TRANG
// Mỗi trang chỉ cần <header id="appBar"></header>; phần còn lại dựng ở đây.
// =========================================================
const OPENPITCH_DEFAULT_SVG_LOGO = `
<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="openPitch">
  <rect width="64" height="64" rx="10" fill="#79BDEA"/>
  <path d="M12 0h12v64H12zM40 0h12v64H40z" fill="#fff"/>
</svg>`;

const OPENPITCH_SHOP_PAGES = ["pos-products.html", "collection.html", "product.html"];

function getCurrentFile() {
    return (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
}

function getNavItems() {
    const role = getCurrentRole();
    if (role !== "super_admin" && role !== "admin") {
        return [
            { href: "bookings.html", icon: "bi-calendar2-check", label: "Đặt sân" },
            { href: "pitches.html", icon: "bi-grid-1x2", label: "Sân bóng" },
            { href: "pos-products.html", icon: "bi-bag-heart-fill", label: "Cửa hàng" },
            { href: "orders.html", icon: "bi-box-seam", label: "Đơn hàng" },
            { href: "tournaments.html", icon: "bi-trophy", label: "Giải đấu" }
        ];
    }
    // Cùng thứ tự, tên và biểu tượng với thanh menu của trang Hàng hóa
    const items = [
        { key: "dashboard", href: "index.html", icon: "bi-bar-chart-line-fill", label: "Doanh thu" },
        { key: "bookings", href: "bookings.html", icon: "bi-calendar2-week", label: "Lịch sân" },
        { key: "pitches", href: "pitches.html", icon: "bi-grid-1x2", label: "Sân bóng" },
        { key: "pos", href: "pos-products.html", icon: "bi-cup-straw", label: "Hàng hóa" },
        { key: "pos", href: "orders.html", icon: "bi-receipt", label: "Đơn hàng" },
        { key: "inventory", href: "inventory.html", icon: "bi-box-seam", label: "Kho hàng" },
        { key: "tournaments", href: "tournaments.html", icon: "bi-trophy", label: "Giải đấu" }
    ].filter(it => canManage(it.key));
    if (role === "super_admin") items.push({ key: "users", href: "users.html", icon: "bi-shield-lock-fill", label: "Tài khoản" });
    return items;
}

function getBrandLogoHtml() {
    const custom = opStore.getItem("OPENPITCH_CUSTOM_LOGO") || window.OPENPITCH_SAVED_LOGO || "";
    return `<img src="${opEsc(custom || "assets/img/ui/logo.webp")}" alt="" width="36" height="36" onerror="this.outerHTML=OPENPITCH_DEFAULT_SVG_LOGO">`;
}

function renderAppShell() {
    const bar = document.getElementById("appBar");
    if (!bar) return;

    const user = getCurrentUser();
    const role = user ? user.roleCode : "guest";
    const staff = isStaff();
    const file = getCurrentFile();
    const items = getNavItems();
    const isActive = (it) => file === it.href || (it.href==="inventory.html" && ["pricing.html","receipts.html"].includes(file)) || (it.href === "pos-products.html" && OPENPITCH_SHOP_PAGES.includes(file));
    const store = getActiveStoreInfo();
    const badge = it => {
        const key = it.href.split('.')[0];
        return ['bookings','pitches','orders','inventory','tournaments'].includes(key)
            ? `<span class="nav-count" aria-hidden="true" data-nav-count="${key}" data-nav-label="${it.label}" hidden></span>` : '';
    };

    let storeHtml;
    if (role === "admin") {
        storeHtml = `<div class="store-name" title="Cửa hàng của bạn"><span class="truncate">${opEsc(store.name)}</span></div>`;
    } else {
        const stores = role === "super_admin" ? getAllStores() : getAllStores().filter(s => s.active);
        storeHtml = `<select aria-label="${staff ? "Cửa hàng đang xem" : "Chọn cụm sân"}" onchange="switchActiveTenant(this.value)">
            ${stores.map(s => `<option value="${opEsc(s.tenantId)}" ${s.tenantId === store.tenantId ? "selected" : ""}>${opEsc(s.name)}${s.active ? "" : " (đã khóa)"}</option>`).join("")}
        </select>`;
    }

    const userHtml = user
        ? `<div class="dropdown">
            <button type="button" class="bar-user" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Tài khoản ${opEsc(user.fullName)}">
                <span class="avatar" aria-hidden="true">${opEsc((user.fullName || "?").trim().split(/\s+/).pop().charAt(0).toUpperCase())}</span>
                <span class="name truncate">${opEsc(user.fullName)}</span>
                <i class="bi bi-chevron-down small u-caret" aria-hidden="true"></i>
            </button>
            <div class="dropdown-menu dropdown-menu-end">
                <div class="dropdown-head">
                    <strong>${opEsc(user.fullName)}</strong>
                    <div class="small muted">${opEsc(getRoleLabel(user.roleCode))}</div>
                </div>
                ${role === "super_admin" ? `
                <button type="button" class="dropdown-item" onclick="exportSavedDataForGithub()" title="Tải file dữ liệu mới nhất để chép vào dự án trước khi git push"><i class="bi bi-download"></i>Xuất dữ liệu</button>
                <button type="button" class="dropdown-item" onclick="openLogoUploader()"><i class="bi bi-image"></i>Đổi logo</button>` : ""}
                <button type="button" class="dropdown-item" onclick="logoutSystem()"><i class="bi bi-box-arrow-right"></i>Đăng xuất</button>
            </div>
        </div>`
        : `<button type="button" class="btn btn-gold btn-sm" onclick="openQuickLoginModal()">Đăng nhập</button>`;

    const showCart = !staff || OPENPITCH_SHOP_PAGES.includes(file);

    bar.className = "app-bar";
    bar.innerHTML = `
        <div class="shell">
            <a class="brand" href="${getDefaultHomeForUser(user)}" aria-label="openPitch, về trang chính">${getBrandLogoHtml()}<span class="d-none d-xl-inline">openPitch</span></a>
            <nav class="bar-nav d-none d-lg-flex" aria-label="Điều hướng chính">
                ${items.map(it => `<a href="${it.href}" class="${isActive(it) ? "active" : ""}" ${isActive(it) ? 'aria-current="page"' : ""}><i class="bi ${it.icon}" aria-hidden="true"></i>${it.label}${badge(it)}</a>`).join("")}
            </nav>
            <div class="bar-tools">
                <div class="bar-store">${storeHtml}</div>
                <button type="button" class="bar-btn" id="btnGlobalThemeToggle" onclick="toggleOpenPitchTheme()"></button>
                ${showCart ? `<button type="button" class="bar-btn" onclick="openCartFromBar()" aria-label="Mở giỏ hàng"><i class="bi bi-bag"></i><span class="count js-cart-count" hidden></span></button>` : ""}
                ${userHtml}
            </div>
        </div>`;

    renderMobileNav(items, isActive, badge);
    renderAppFooter(staff);
    updateGlobalThemeButtonUI();
    syncCartBadges();
    syncSidebarAlertBadge();
}
// Giữ tên cũ để các hàm nghiệp vụ gọi lại sau khi đăng nhập / đổi vai trò
function applyRoleBasedSidebar() { renderAppShell(); }

function renderMobileNav(items, isActive, badge) {
    let nav = document.getElementById("opMobileBottomNav");
    if (!nav) {
        nav = document.createElement("nav");
        nav.id = "opMobileBottomNav";
        nav.className = "mobile-nav";
        nav.setAttribute("aria-label", "Điều hướng trên điện thoại");
        document.body.appendChild(nav);
        document.body.classList.add("has-mobile-nav");
    }
    const main = items.length > 5 ? items.slice(0, 4) : items;
    const rest = items.slice(main.length);
    const restActive = rest.some(isActive);
    nav.innerHTML = main.map(it => `
        <a href="${it.href}" class="${isActive(it) ? "active" : ""}" ${isActive(it) ? 'aria-current="page"' : ""}><i class="bi ${it.icon}" aria-hidden="true"></i><span>${it.label}</span>${badge(it)}</a>`).join("") +
        (rest.length ? `
        <div class="dropup">
            <button type="button" class="${restActive ? "active" : ""}" data-bs-toggle="dropdown" aria-expanded="false"><i class="bi bi-three-dots" aria-hidden="true"></i><span>Thêm</span><span class="nav-count" aria-hidden="true" data-nav-count="${rest.map(it => it.href.split('.')[0]).join(' ')}" data-nav-label="Thêm" hidden></span></button>
            <div class="dropdown-menu dropdown-menu-end">${rest.map(it => `<a class="dropdown-item" href="${it.href}"><i class="bi ${it.icon}"></i>${it.label}${badge(it)}</a>`).join("")}</div>
        </div>` : "");
}

// Chân trang chỉ dành cho khách; trang quản trị không cần
function renderAppFooter(staff) {
    if (document.querySelector("footer[data-store-footer]")) return;
    let foot = document.getElementById("appFoot");
    if (staff) { if (foot) foot.remove(); return; }
    if (!foot) {
        foot = document.createElement("footer");
        foot.id = "appFoot";
        foot.className = "app-foot";
        (document.querySelector("main") || document.body.lastElementChild).insertAdjacentElement("afterend", foot);
    }
    foot.innerHTML = `
        <div class="shell">
            <div>Hotline đặt sân <a href="tel:0905123456"><strong>0905 123 456</strong></a>, mở cửa 04:00–23:00</div>
            <nav aria-label="Liên kết nhanh">
                <a href="bookings.html">Đặt sân</a>
                <a href="pitches.html">Bảng giá</a>
                <a href="collection.html?cat=promo">Khuyến mãi</a>
                <a href="tournaments.html">Giải đấu</a>
                ${getCurrentUser() ? "" : `<button type="button" onclick="openQuickLoginModal('Tạo tài khoản miễn phí để đặt sân, mua hàng và đánh giá sản phẩm')">Đăng ký hội viên</button>`}
            </nav>
        </div>`;
}

function openCartFromBar() {
    if (typeof openCartDrawer === "function") openCartDrawer();
    else window.location.href = "pos-products.html#posBillCard";
}

function syncCartBadges() {
    if (typeof getSharedCartCount !== "function") return;
    const c = getSharedCartCount();
    document.querySelectorAll(".js-cart-count").forEach(el => { el.innerText = c; el.hidden = c <= 0; });
}
window.addEventListener("openpitch:cart-updated", syncCartBadges);

function syncSidebarUserSession() { /* tên người dùng đã nằm trong renderAppShell */ }

// Mỗi đơn chỉ tính một lần, dù có nhiều lý do cần xử lý.
function orderNeedsAttention(o, staff) {
    if (o.channel !== 'online' || o.status === 'cancelled') return false;
    if (o.messages?.some(m => !m.read && m.staff !== staff)) return true;
    if (!staff) {
        return (['shipping','done'].includes(o.status) && !o.receipt?.status)
            || !!o.returns?.some(r => r.status === 'approved');
    }
    return ['pending','confirmed','shipping'].includes(o.status)
        || o.receipt?.status === 'missing'
        || !!o.returns?.some(r => r.status === 'requested' || r.status === 'approved');
}

function orderVisible(o, u, staff = canManage('pos')) {
    if (staff) return true;
    if (!u) return false;
    if (o.buyerId != null) return o.buyerId === u.id;
    return o.channel === 'online' && u.phone && o.customer === `${u.fullName} (${u.phone})`;
}

function bookingDue(db, b) {
    if (b.paid || b.status === 'cancelled') return 0;
    return Math.max(0, getBookingPrice(db,b) - getBookingCollected(db,b) + getBookingDrinksTotal(b));
}

function pendingGames(t) {
    if (t?.status !== 'Đang diễn ra') return 0;
    const ready = m => m.teamAId && m.teamBId && !m.isBye && m.teamAId !== 'BYE' && m.teamBId !== 'BYE';
    const groups = t.format === 'knockout' ? [] : t.groupMatches || [];
    const bracket = t.format === 'round_robin' ? [] : (t.bracket?.rounds || []).flat();
    return groups.filter(m => ready(m) && !m.played).length
        + bracket.filter(m => ready(m) && !m.winnerId).length;
}

function navigationAlerts(db, user) {
    const result = {};
    if (!user) return result;
    const staff = canManage('pos');
    if (staff || user.roleCode === 'customer') {
        const orders = [...(db.webOrders || []), ...(db.posOrders || [])];
        const count = orders.filter(o => orderVisible(o,user,staff) && orderNeedsAttention(o,staff)).length;
        result.orders = [count, staff ? 'đơn đang xử lý hoặc cần phản hồi' : 'đơn có tin mới, cần xác nhận hoặc gửi trả'];
    }
    if (canManage('bookings')) result.bookings = [(db.bookings || []).filter(b => bookingDue(db,b) > 0).length, 'ca chưa thu đủ tiền'];
    if (canManage('pitches')) result.pitches = [(db.pitches || []).filter(p => p.status === 'maintenance').length, 'sân đang bảo trì'];
    if (canManage('inventory')) result.inventory = [getInventoryAlertSummary(db).totalAlerts, 'mặt hàng cần xử lý'];
    if (canManage('tournaments')) {
        const pending=db.tournaments?.entries?.filter(r=>r.state==='waiting').length || 0;
        result.tournaments = pending ? [pending,'đội đang chờ duyệt'] : [pendingGames(db.tournaments),'trận đã có đủ hai đội, chưa có kết quả'];
    }
    return result;
}

// Thanh trên, thanh dưới và mục Thêm dùng chung số liệu của cửa hàng đang xem.
function syncSidebarAlertBadge() {
    const badges = document.querySelectorAll('[data-nav-count]');
    if (!badges.length) return;
    const user = getCurrentUser();
    const alerts = user ? navigationAlerts(getPitchData(), user) : {};
    for (const badge of badges) {
        const entries = badge.dataset.navCount.split(' ').map(k => alerts[k]).filter(a => a?.[0] > 0);
        const total = entries.reduce((sum, a) => sum + a[0], 0);
        const link = badge.parentElement;
        badge.hidden = total === 0;
        badge.textContent = total > 99 ? '99+' : total ? String(total) : '';
        const detail = entries.map(([n,label]) => n + ' ' + label).join(' · ');
        if (total) {
            link.title = detail;
            link.setAttribute('aria-label', badge.dataset.navLabel + ', ' + detail);
        } else {
            link.removeAttribute('title');
            link.removeAttribute('aria-label');
        }
    }
}

window.addEventListener('openpitch:saved', e => {
    if (e.detail === getActiveTenantId()) syncSidebarAlertBadge();
});
window.addEventListener('storage', e => {
    if (e.storageArea !== localStorage || !document.getElementById('appBar')) return;
    if (!e.key || ['OPENPITCH_SESSION','OPENPITCH_SELECTED_TENANT'].includes(e.key)) {
        location.reload();
        return;
    }
    const tenant = getActiveTenantId();
    if (e.key !== getTenantStorageKey(tenant)) return;
    if (window.__OPENPITCH_MEM_DBS) delete window.__OPENPITCH_MEM_DBS[tenant];
    syncSidebarAlertBadge();
    window.dispatchEvent(new Event('openpitch:store-updated'));
});


// Ô chọn ngày luôn hiện dd/mm/yyyy, không phụ thuộc ngôn ngữ của trình duyệt
function enhanceDateInputs(root = document) {
    const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    root.querySelectorAll('input[type="date"]:not([data-op-date])').forEach(el => {
        el.dataset.opDate = "1";
        const box = document.createElement("span");
        box.className = "op-date" + (el.classList.contains("form-control-sm") ? " sm" : "");
        el.parentNode.insertBefore(box, el);
        box.appendChild(el);
        const sync = () => {
            const v = native.get.call(el);
            box.dataset.text = v ? v.split("-").reverse().join("/") : "Chọn ngày";
            box.classList.toggle("empty-date", !v);
            box.classList.toggle("off", el.disabled);
        };
        Object.defineProperty(el, "value", { configurable: true, get: () => native.get.call(el), set: (v) => { native.set.call(el, v); sync(); } });
        el.addEventListener("input", sync);
        el.addEventListener("change", sync);
        el.addEventListener("click", () => { try { el.showPicker(); } catch (e) {} });
        if (el.form) el.form.addEventListener("reset", () => setTimeout(sync));
        new MutationObserver(sync).observe(el, { attributes: true, attributeFilter: ["disabled"] });
        sync();
    });
}

// Danh sách giờ cách nhau 15 phút, dạng 24 giờ; giữ được cả giờ lẻ đã lưu trước đó
function fillTimeSelect(sel, value) {
    if (!sel.options.length) {
        sel.innerHTML = Array.from({ length: 96 }, (_, i) => {
            const t = `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`;
            return `<option value="${t}">${t}</option>`;
        }).slice(16, 93).join("");
    }
    if (value && ![...sel.options].some(o => o.value === value)) sel.add(new Option(value, value));
    if (value) sel.value = value;
}

document.addEventListener("DOMContentLoaded", () => {
    enhanceDateInputs();
    window.__LAST_TENANT_ID = getActiveTenantId();
    renderAppShell();
    initBackToTopButton();
});

// Câu cảnh báo đồ ăn sắp/đã hết hạn, dùng chung cho Doanh thu, Bán hàng và Kho
function urgentFoodText(items) {
    return `<i class="bi bi-exclamation-triangle-fill me-1" aria-hidden="true"></i>` + items.map(({ p, st }) => {
        const text = st.expiryStatusText.replace("!", "");
        return `<strong>${escapeHtml(p.name)}</strong> ${escapeHtml(text.charAt(0).toLowerCase() + text.slice(1))}`;
    }).join("; ");
}

// Chữ thường, bỏ dấu, bỏ cách thừa: dùng cho mọi ô tìm kiếm
function opNormalize(str) {
    return String(str || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").trim().replace(/\s+/g, " ");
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
                            opStore.setItem("OPENPITCH_CUSTOM_LOGO", dataUrl);
                            return true;
                        } catch (err) {
                            showToast("Bộ nhớ trình duyệt đã đầy, không thể lưu logo mới!", "danger");
                            return false;
                        }
                    })();
                if (saved) {
                    renderAppShell();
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

function showToast(message, type = "success") {
    let container = document.getElementById("openPitchToastContainer");
    if (!container) {
        container = document.createElement("div");
        container.id = "openPitchToastContainer";
        container.setAttribute("role", "status");
        container.setAttribute("aria-live", "polite");
        document.body.appendChild(container);
    }
    const icons = { success: "bi-check-circle-fill", danger: "bi-x-circle-fill", warning: "bi-exclamation-triangle-fill", info: "bi-info-circle-fill" };
    const toast = document.createElement("div");
    toast.className = `op-toast ${icons[type] ? type : "info"}`;
    toast.innerHTML = `<i class="bi ${icons[type] || icons.info}" aria-hidden="true"></i><span></span>`;
    toast.lastElementChild.textContent = message;
    while (container.children.length >= 3) container.firstElementChild.remove();
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = "0";
        setTimeout(() => toast.remove(), 260);
    }, 3600);
}

function logoutSystem() {
    opConfirm({
        title: "Đăng xuất khỏi openPitch?",
        message: "Bạn sẽ cần đăng nhập lại để quản lý hoặc đặt sân.",
        confirmText: "Đăng xuất"
    }).then(ok => {
        if (!ok) return;
        opStore.removeItem("OPENPITCH_SESSION");
        window.location.href = "login.html";
    });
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
        JSZipLib = await loadScriptOnce("assets/vendor/jszip/jszip.min.js", "JSZip");
    } catch (err) {
        showToast("Không nạp được thư viện nén ZIP (assets/vendor/jszip). Tải lại trang rồi thử lại.", "danger");
        return;
    }

    const version = new Date().toISOString();
    const accounts = JSON.parse(JSON.stringify(getSystemAccounts()));
    // Dùng bản sao sâu: tuyệt đối không sửa dữ liệu đang chạy của trang
    const mainDb = JSON.parse(JSON.stringify(
        typeof getPitchData === "function" ? getPitchData("main") : JSON.parse(opStore.getItem("OPENPITCH_DB") || "null")
    ));

    const tenantDbs = {};
    accounts.forEach(acc => {
        if (acc.roleCode === "admin" && acc.tenantId && acc.tenantId !== "main") {
            const key = `OPENPITCH_DB_${acc.tenantId}`;
            let raw = null;
            try { raw = opStore.getItem(key); } catch (e) {}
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

    let customLogo = opStore.getItem("OPENPITCH_CUSTOM_LOGO") || window.OPENPITCH_SAVED_LOGO || "";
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

// =========================================================
// HỘP THOẠI XÁC NHẬN & NHẬP LIỆU (THAY CONFIRM / PROMPT CỦA TRÌNH DUYỆT)
// =========================================================
function ensureOpDialogModal() {
    if (document.getElementById("opDialogModal")) return;
    document.body.insertAdjacentHTML("beforeend", `
    <div class="modal fade" id="opDialogModal" tabindex="-1" aria-labelledby="opDialogTitle" aria-hidden="true" style="z-index:1080">
        <div class="modal-dialog modal-dialog-centered modal-sm">
            <div class="modal-content">
                <div class="modal-body stack-sm">
                    <h2 class="modal-title" id="opDialogTitle">Xác nhận</h2>
                    <p class="muted mb-0" id="opDialogMessage"></p>
                    <div id="opDialogInputWrap" class="d-none">
                        <input type="text" id="opDialogInput" class="form-control" aria-labelledby="opDialogTitle">
                        <div id="opDialogInputErr" class="op-field-error d-none"></div>
                    </div>
                </div>
                <div class="modal-footer border-0 pt-0">
                    <button type="button" class="btn btn-line" id="opDialogCancelBtn" data-bs-dismiss="modal">Hủy</button>
                    <button type="button" class="btn btn-pitch" id="opDialogOkBtn">Xác nhận</button>
                </div>
            </div>
        </div>
    </div>`);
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
        okBtn.className = danger ? "btn btn-danger" : "btn btn-pitch";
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
        okBtn.className = "btn btn-pitch";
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

function initBackToTopButton() {
    if (document.getElementById("opBackToTop") || !document.getElementById("appBar")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "opBackToTop";
    btn.className = "op-back-top";
    btn.setAttribute("aria-label", "Lên đầu trang");
    btn.innerHTML = `<i class="bi bi-arrow-up"></i>`;
    btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    document.body.appendChild(btn);
    const onScroll = () => btn.classList.toggle("is-visible", window.scrollY > 900);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
}

// =========================================================
// CHẾ ĐỘ SÁNG / TỐI (màu khai báo bằng biến trong assets/css/app.css)
// =========================================================
const OP_THEME_STORAGE_KEY = "openpitch_theme_v1";

function getSavedOpenPitchTheme() {
    try {
        return opStore.getItem(OP_THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
    } catch (e) {
        return "light";
    }
}

function updateGlobalThemeButtonUI() {
    const btn = document.getElementById("btnGlobalThemeToggle");
    if (!btn) return;
    const isDark = getSavedOpenPitchTheme() === "dark";
    const label = isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn.innerHTML = `<i class="bi ${isDark ? "bi-sun" : "bi-moon"}"></i>`;
}

function opCssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function applyOpenPitchTheme(theme) {
    const normalized = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-bs-theme", normalized);
    try { opStore.setItem(OP_THEME_STORAGE_KEY, normalized); } catch (e) {}
    updateGlobalThemeButtonUI();
    if (typeof window.onThemeChanged === "function") window.onThemeChanged(normalized);
}

function toggleOpenPitchTheme() {
    applyOpenPitchTheme(getSavedOpenPitchTheme() === "dark" ? "light" : "dark");
}

applyOpenPitchTheme(getSavedOpenPitchTheme());
