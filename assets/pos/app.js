// Trang cửa hàng dùng cùng danh mục và giỏ với collection.html và product.html.
const posSearch = document.getElementById("flagshipSearchSync");
const archiveTrack = document.getElementById("archiveCarouselTrack");
let activeArchiveTab = "all";
let offerCategory = "all";
const scrollBehavior = opMotion.calm ? "instant" : "smooth";

function scrollToCatalog() {
    document.getElementById("shopCatalogSection").scrollIntoView({ behavior: scrollBehavior });
}

function startCounterSale() {
    document.getElementById("posChannelSelect").value = "counter";
    jumpToCatalogFilter("all");
}

function jumpToCatalogFilter(cat) {
    currentCat = cat;
    document.getElementById("posSearchInput").value = "";
    renderCategoryBar();
    setPosViewMode("grid");
    scrollToCatalog();
}

function jumpToWardrobe3D() {
    currentCat = "all";
    document.getElementById("posSearchInput").value = "";
    document.getElementById("wardrobeOnlyApparelToggle").checked = true;
    renderCategoryBar();
    setPosViewMode("rail");
    scrollToCatalog();
}

function focusCatalogSearch() {
    scrollToCatalog();
    document.getElementById("posSearchInput").focus({ preventScroll: true });
}

document.getElementById("flagshipQuickNav").addEventListener("click", event => {
    const key = event.target.closest("[data-nav]")?.dataset.nav;
    if (key === "rail") jumpToWardrobe3D();
    else if (key) jumpToCatalogFilter(key);
});

posSearch.addEventListener("input", () => {
    document.getElementById("posSearchInput").value = posSearch.value;
    renderProducts();
    const top = document.getElementById("shopCatalogSection").getBoundingClientRect().top;
    if (top > innerHeight / 2 || top < 0) scrollToCatalog();
});
posSearch.addEventListener("keydown", e => { if (e.key === "Enter") scrollToCatalog(); });

// Lọc từ danh mục bên dưới cũng phải đổi trạng thái thanh điều hướng phía trên.
window.onCatalogBase = () => {
    const keyword = document.getElementById("posSearchInput").value;
    if (posSearch.value !== keyword) posSearch.value = keyword;
    document.getElementById("posVouchers").hidden = currentCat !== "promo";
    const active = posViewMode === "rail" ? "rail" : currentCat;
    document.querySelectorAll("#flagshipQuickNav [data-nav]").forEach(btn => {
        const selected = btn.dataset.nav === active;
        btn.classList.toggle("active", selected);
        btn.setAttribute("aria-pressed", selected);
    });
    document.getElementById("navWishBtn").setAttribute("aria-pressed", currentCat === "wishlist");
    document.getElementById("navWishCount").hidden = !wishlistIds.size;
};

function renderStoreOffer(db, products) {
    const peak = products.reduce((max, p) => Math.max(max, bestDiscount(p)), 0);
    const vouchers = (db.promotions || []).filter(v => v.active && v.value > 0 && (v.type !== "percent" || v.value <= 100));
    const featuredVoucher = peak ? null : vouchers.find(v => v.type === "percent");
    offerCategory = peak || featuredVoucher ? "promo" : "all";
    document.getElementById("posVouchers").innerHTML = vouchers.map(v => {
        const discount = v.type === "percent" ? v.value + "%" : formatVND(v.value);
        return `<div class="notice mb-2"><span><strong>${escapeHtml(v.code)}</strong> · Giảm ${discount} cho đơn từ ${formatVND(v.minOrder)}</span>
            <button class="btn btn-line btn-sm" type="button" data-code="${escapeHtml(v.code)}" onclick="chooseVoucher(this.dataset.code)">Chọn mã</button></div>`;
    }).join("");
    const amount = peak || featuredVoucher?.value;
    const set = (id, text) => { document.getElementById(id).textContent = text; };
    set("offerTitle", peak ? "Ưu đãi sân cỏ\nGiảm đến " + peak + "%" : amount ? "Ưu đãi sân cỏ\nGiảm " + amount + "%" : "Cửa hàng\nthể thao");
    set("offerDesc", featuredVoucher
        ? `Chọn mã ${featuredVoucher.code} trong giỏ hàng để giảm ${amount}% cho đơn từ ${formatVND(featuredVoucher.minOrder)}.`
        : peak ? "Xem các mẫu đang giảm giá. Giá ưu đãi đã được áp dụng trên từng sản phẩm." : "Khám phá giày sân cỏ, áo đấu và phụ kiện dành cho đội bóng của bạn.");
    set("offerAction", peak ? "Xem ưu đãi" : featuredVoucher ? "Xem voucher" : "Mua ngay");
    set("offerLabel", amount ? "Giảm" : "Bộ sưu tập");
    set("offerValue", amount ? amount + "%" : "Sân cỏ");
    set("offerCaption", peak ? "Ưu đãi sản phẩm" : featuredVoucher ? "Mã " + featuredVoucher.code : "Thời trang bóng đá");
    set("archiveCount", products.length + " sản phẩm");
}

function showStoreOffer() {
    jumpToCatalogFilter(offerCategory);
}

function chooseVoucher(code) {
    document.getElementById("posVoucherSelect").value = code;
    renderCart();
    if (cart.length) openCartDrawer();
    else {
        jumpToCatalogFilter("all");
        showToast("Đã chọn mã " + code + ". Hãy thêm sản phẩm vào giỏ.", "success");
    }
}

function setArchiveTab(tab, btn) {
    activeArchiveTab = tab;
    document.querySelectorAll("#archiveFilterTabs button").forEach(b => {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-pressed", b === btn);
    });
    archiveTrack.scrollLeft = 0;
    renderArchiveCarousel();
}

function scrollToArchiveCarousel() {
    document.getElementById("archiveCarouselSection").scrollIntoView({ behavior: scrollBehavior });
}

function scrollArchiveCarousel(direction) {
    const card = archiveTrack.querySelector(".ad-carousel-card");
    if (card) archiveTrack.scrollBy({ left: direction * (card.offsetWidth + 12), behavior: scrollBehavior });
}

function updateArchiveArrows() {
    const max = archiveTrack.scrollWidth - archiveTrack.clientWidth;
    archiveTrack.previousElementSibling.hidden = archiveTrack.scrollLeft <= 1;
    archiveTrack.nextElementSibling.hidden = archiveTrack.scrollLeft >= max - 1;
}
archiveTrack.addEventListener("scroll", updateArchiveArrows, { passive: true });
window.addEventListener("resize", updateArchiveArrows);

function renderArchiveCarousel() {
    const db = getPitchData();
    const products = db.products.filter(isShopProduct);
    renderStoreOffer(db, products);
    let list = products;
    if (activeArchiveTab === "promo") list = list.filter(p => bestDiscount(p) > 0);
    if (activeArchiveTab === "gear") list = list.filter(p => productHasCategory(p, "Giày") || productHasCategory(p, "Áo đấu") || /giày|áo/i.test(p.name));
    archiveTrack.innerHTML = list.map(p => {
        const id = escapeHtml(p.id);
        const name = escapeHtml(p.name);
        const url = getProductDetailUrl(p.id);
        const cover = getProductImages(p)[0];
        const wished = wishlistIds.has(p.id);
        const sizes = p.sizes || [];
        const selected = preferredSize(p);
        const stock = sizes.length ? cartRoom(p,selected,cart) : getSellableStock(p);
        const sale = discountFor(p,selected) > 0;
        return `<article class="ad-carousel-card">
            <div class="ad-carousel-img-box">
                <a href="${url}" tabindex="-1" aria-hidden="true">${cover
                    ? `<img src="${escapeHtml(cover)}" alt="" loading="lazy" onerror="handleProductImgError(this, 'bi-box-seam')">`
                    : '<span class="product-img-fallback"><i class="bi bi-box-seam"></i></span>'}</a>
                <button type="button" class="ad-wish-btn ${wished ? "is-wished" : ""}" aria-label="Yêu thích ${name}" aria-pressed="${wished}" data-id="${id}" onclick="toggleWishlist(this.dataset.id, event)">
                    <i class="bi ${wished ? "bi-heart-fill" : "bi-heart"}"></i>
                </button>
            </div>
            <div class="ad-carousel-body">
                <div class="${sale ? "ad-c-price-sale" : "ad-c-price-reg"}">${formatVND(getEffectiveSellPrice(p,selected))}</div>
                ${sale ? `<div class="ad-c-orig"><del>${formatVND(p.sellPrice)}</del> · -${discountFor(p,selected)}%</div>` : ""}
                <a class="ad-c-name" href="${url}">${name}</a>
                <div class="ad-c-cat mb-2">${escapeHtml(formatProductCategories(p))} · ${sizes.length?sizeLabel(p,selected):`Còn ${stock}`}</div>
                <div class="row-x mt-auto">
                    ${sizes.length ? `<select class="form-select form-select-sm" aria-label="Size ${name}" data-id="${id}" onchange="selectCardSize(this.dataset.id, this.value)">
                        ${sizes.map(size => `<option ${stockFor(p,size) ? "" : "disabled"} ${size === cardSelectedSize[p.id] ? "selected" : ""}>${escapeHtml(size)}</option>`).join("")}</select>` : ""}
                    <button type="button" class="btn btn-outline-light btn-sm grow" data-id="${id}" ${stock ? "" : "disabled"}
                        onclick="addToCart(this.dataset.id, this.parentElement.querySelector('select')?.value, 1, this.closest('article').querySelector('img'))">
                        ${stock ? "+ Thêm vào giỏ" : getSellableStock(p) ? "Đã đủ" : "Hết hàng"}</button>
                </div>
            </div>
        </article>`;
    }).join("") || `<p class="my-3 small">${activeArchiveTab === "promo" ? "Hiện chưa có sản phẩm giảm giá. Bạn có thể xem voucher trong giỏ hàng." : "Chưa có sản phẩm trong nhóm này."}</p>`;
    updateArchiveArrows();
}

function handleMemberBannerClick() {
    if (getCurrentUser()) return openCartDrawer();
    openQuickLoginModal("Tạo tài khoản để đặt sân, mua hàng và đánh giá sản phẩm.");
    bootstrap.Tab.getOrCreateInstance(document.querySelector('[data-bs-target="#qaRegPane"]')).show();
}

function refreshStore() {
    const db = getPitchData();
    if (!["all", "wishlist", "promo"].includes(currentCat) && !(db.categories || []).includes(currentCat)) currentCat = "all";
    renderCategoryBar();
    renderProducts();
    renderArchiveCarousel();
}

function applyPosRoleUI() {
    const staff = canManage("pos");
    const signedIn = Boolean(getCurrentUser());
    document.getElementById("posAdminActions").classList.toggle("d-none", !staff);
    document.querySelector(".ad-member-banner").hidden = staff;
    document.getElementById("memberTitle").textContent = signedIn ? "Mua sắm cùng openPitch" : "Trở thành hội viên openPitch";
    document.getElementById("memberAction").textContent = signedIn ? "Xem giỏ hàng" : "Đăng ký miễn phí";
    syncCartPanelRoleUI();
    renderCustomerAndVoucherOptions();
    refreshStore();
    renderCart();
}

window.onAuthStateChanged = applyPosRoleUI;
window.onShopDataChanged = refreshStore;
mountCatalog();
document.querySelector("#catalog .cat-bar").insertAdjacentHTML("afterend", '<div id="posVouchers" hidden></div>');
ensureShopModals();
applyPosRoleUI();
if (colParams.get("view") === "rail") jumpToWardrobe3D();
document.addEventListener("DOMContentLoaded", () => {
    // Đặt nút lên đầu trang cạnh thanh tìm kiếm để không che nút thanh toán.
    document.querySelector(".ad-nav-tools").prepend(document.getElementById("opBackToTop"));
});
if (location.hash === "#posBillCard") {
    openCartDrawer();
    history.replaceState(null, "", location.href.split("#")[0]);
}
