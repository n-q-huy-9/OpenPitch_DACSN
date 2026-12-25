

function showAlert(msg, type = "danger") {
    const box = document.getElementById("loginAlert");
    box.className = `notice compact ${type === "success" ? "info" : ""}`;
    box.textContent = msg;
}

function togglePasswordVisibility() {
    const input = document.getElementById("loginPassword");
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    document.getElementById("togglePwdIcon").className = show ? "bi bi-eye-slash" : "bi bi-eye";
    document.getElementById("togglePwdBtn").setAttribute("aria-label", show ? "Ẩn mật khẩu" : "Hiện mật khẩu");
}

function continueAsGuest() {
    opStore.removeItem("OPENPITCH_SESSION");
    window.location.href = "pos-products.html";
}

function handleLogin(e) {
    e.preventDefault();
    const inputUser = document.getElementById("loginUsername").value.trim().toLowerCase();
    const inputPwd = document.getElementById("loginPassword").value;
    const remember = document.getElementById("rememberMe").checked;

    const accounts = getSystemAccounts();
    const found = accounts.find(a =>
        matchesLogin(a, inputUser) &&
        a.password === inputPwd
    );

    if (!found) {
        showAlert("Sai tài khoản hoặc mật khẩu. Kiểm tra lại email, số điện thoại và mật khẩu.", "danger");
        return;
    }
    if (found.active === false) {
        showAlert("Tài khoản này đã bị Chủ web tạm khóa. Vui lòng liên hệ quản trị viên.", "danger");
        return;
    }

    setUserSession(found);

    if (remember) {
        opStore.setItem("OPENPITCH_REMEMBER_USER", found.username);
    } else {
        opStore.removeItem("OPENPITCH_REMEMBER_USER");
    }

    const targetUrl = getDefaultHomeForUser(found);
    showAlert(`Xin chào ${found.fullName}. Đang mở trang của bạn...`, "success");
    setTimeout(() => {
        window.location.href = targetUrl;
    }, 400);
}

function handleRegister(e) {
    e.preventDefault();
    const accounts = getSystemAccounts();
    const fullName = document.getElementById("regFullName").value.trim();
    const username = document.getElementById("regUsername").value.trim().toLowerCase();
    const phone = document.getElementById("regPhone").value.trim();
    const password = document.getElementById("regPassword").value;
    const ra = document.getElementById("regModalAlert");

    const issue = accountIssue(accounts, fullName, username, phone);
    if (issue) {
        ra.textContent = issue;
        ra.classList.remove("d-none");
        return;
    }

    const newAcc = {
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
    accounts.push(newAcc);
    if (!saveSystemAccounts(accounts)) return;

    document.getElementById("loginUsername").value = username;
    document.getElementById("loginPassword").value = password;
    ra.classList.add("d-none");
    bootstrap.Modal.getInstance(document.getElementById("registerModal")).hide();
    e.target.reset();
    showAlert("Đã tạo tài khoản. Bấm Đăng nhập để bắt đầu.", "success");
}

function handleResetPassword(e) {
    e.preventDefault();
    const accounts = getSystemAccounts();
    const target = document.getElementById("forgotUsername").value.trim().toLowerCase();
    const newPwd = document.getElementById("forgotNewPwd").value;
    const fa = document.getElementById("forgotModalAlert");

    const acc = accounts.find(a => matchesLogin(a, target));
    if (!acc || acc.active === false || acc.password !== document.getElementById("currentPwd").value) {
        fa.innerText = "Tài khoản hoặc mật khẩu hiện tại không đúng.";
        fa.classList.remove("d-none");
        return;
    }

    acc.password = newPwd;
    document.getElementById("loginPassword").value = "";
    if (!saveSystemAccounts(accounts)) return;

    fa.classList.add("d-none");
    bootstrap.Modal.getInstance(document.getElementById("forgotModal")).hide();
    e.target.reset();
    showAlert("Đã đổi mật khẩu. Đăng nhập bằng mật khẩu mới.", "success");
}

// Xóa thông báo lỗi cũ mỗi khi đóng/mở lại modal
document.getElementById("registerModal").addEventListener("show.bs.modal", () => {
    document.getElementById("regModalAlert").classList.add("d-none");
});
document.getElementById("forgotModal").addEventListener("show.bs.modal", () => {
    document.getElementById("currentPwd").value = "";
    document.getElementById("forgotNewPwd").value = "";
    document.getElementById("forgotUsername").value = document.getElementById("loginUsername").value;
    document.getElementById("forgotModalAlert").classList.add("d-none");
});

document.getElementById("loginBrand").insertAdjacentHTML("afterbegin", getBrandLogoHtml());
updateGlobalThemeButtonUI();

const params = new URLSearchParams(window.location.search);
if (params.get("locked") === "1") {
    showAlert("Tài khoản của bạn đã bị Chủ web tạm khóa.", "danger");
}

const remembered = opStore.getItem("OPENPITCH_REMEMBER_USER");
if (remembered) {
    document.getElementById("loginUsername").value = remembered;
}
