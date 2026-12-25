// =========================================================
// DANH SÁCH SẢN PHẨM: dùng chung cho Cửa hàng và Bộ sưu tập
// (lọc, sắp xếp, tìm kiếm, xem dạng lưới hoặc giá treo 3D)
// =========================================================
const isCollectionPage = getCurrentFile() === "collection.html";
const colParams = new URLSearchParams(window.location.search);
const colParamCat = (colParams.get("cat") || "").trim();
const colParamQuery = (colParams.get("q") || "").trim();
const colParamTitle = (colParams.get("title") || "").trim();
const colParamDesc = (colParams.get("desc") || "").trim();
const colParamId = (colParams.get("id") || "").trim();

// Link cũ dạng collection.html?id=SP01 chuyển thẳng sang trang sản phẩm
if (isCollectionPage && colParamId) window.location.replace(getProductDetailUrl(colParamId));

let currentCat = "all";
let currentSort = "default";

function mountCatalog() {
    document.getElementById("catalog").innerHTML = `
        <div class="cat-bar panel">
            <div class="cat-chips" id="categoryFilterBar" role="group" aria-label="Lọc sản phẩm"></div>
            <div class="cat-tools">
                <div class="search"><i class="bi bi-search" aria-hidden="true"></i>
                    <input type="search" id="posSearchInput" class="form-control form-control-sm" placeholder="Tìm sản phẩm" aria-label="Tìm sản phẩm" oninput="renderProducts()"></div>
                <select id="posSortSelect" class="form-select form-select-sm" aria-label="Sắp xếp" onchange="onSortChange(this.value)">
                    <option value="default">Mặc định</option>
                    <option value="price_asc">Giá thấp trước</option>
                    <option value="price_desc">Giá cao trước</option>
                    <option value="rating">Đánh giá cao</option>
                    <option value="discount">Giảm nhiều</option>
                </select>
                <div class="seg" role="group" aria-label="Cách xem">
                    <button type="button" class="btn active" id="btnViewGrid" onclick="setPosViewMode('grid')"><i class="bi bi-grid"></i>Lưới</button>
                    <button type="button" class="btn" id="btnViewRail" onclick="setPosViewMode('rail')"><i class="bi bi-tag"></i>Giá treo 3D</button>
                </div>
            </div>
        </div>
        <section id="wardrobeRailSection" class="panel wardrobe d-none" aria-label="Giá treo quần áo 3D">
            <div class="panel-head">
                <div class="row-x"><h2>Giá treo 3D</h2><span class="small muted" id="wardrobeCountLabel"></span></div>
                <div class="row-x">
                    <div class="form-check form-switch mb-0">
                        <input class="form-check-input" type="checkbox" role="switch" id="wardrobeOnlyApparelToggle" checked onchange="renderProducts()">
                        <label class="form-check-label small" for="wardrobeOnlyApparelToggle">Chỉ quần áo</label>
                    </div>
                    <button type="button" class="btn btn-line btn-icon btn-sm" aria-label="Mẫu trước" onclick="stepWardrobeFocus(-1)"><i class="bi bi-chevron-left"></i></button>
                    <button type="button" class="btn btn-line btn-icon btn-sm" aria-label="Mẫu tiếp theo" onclick="stepWardrobeFocus(1)"><i class="bi bi-chevron-right"></i></button>
                </div>
            </div>
            <div class="wardrobe-stage-scroll" id="wardrobeStageScroll">
                <div class="wardrobe-stage-inner" id="wardrobeStageInner">
                    <div class="wardrobe-rail-bar"></div>
                    <div id="wardrobeItemsLayer"></div>
                </div>
            </div>
            <div class="wardrobe-caption-bar" id="wardrobeCaptionBar"></div>
        </section>
        <div class="pgrid" id="productGrid" aria-live="polite"></div>`;
}

function renderCategoryBar() {
    const db = getPitchData();
    const chip = (key, label) => `<button type="button" class="chip ${currentCat === key ? "active" : ""}" aria-pressed="${currentCat === key}" data-cat="${escapeHtml(key)}" onclick="filterCategory(this.dataset.cat)">${label}</button>`;
    let html = chip("all", "Tất cả") + chip("promo", canManage("pos") ? "Giảm giá, cần đẩy bán" : "Đang giảm giá");
    if (isCollectionPage) {
        html += chip("in_stock", "Còn hàng");
    } else {
        html += (db.categories || ["Phụ kiện"]).filter(isShopCategory).map(c => chip(c, escapeHtml(c))).join("");
    }
    if (wishlistIds.size > 0 || currentCat === "wishlist") html += chip("wishlist", `Yêu thích (${wishlistIds.size})`);
    if (canManage("pos") && !isCollectionPage) html += `<button type="button" class="chip dashed" onclick="openCategoryModal()">Sửa danh mục</button>`;
    document.getElementById("categoryFilterBar").innerHTML = html;
}

function filterCategory(cat) {
    currentCat = cat;
    renderCategoryBar();
    renderProducts();
}

function onSortChange(val) { currentSort = val; renderProducts(); }

function selectCardSize(prodId, size) {
    cardSelectedSize[prodId] = size;
    // Đồng bộ kích cỡ giữa thẻ và dải nổi bật mà không dựng lại lưới khi đang chọn.
    document.querySelectorAll(`.pcard-buy [data-id="${CSS.escape(prodId)}"], .ad-carousel-card select[data-id="${CSS.escape(prodId)}"]`).forEach(el => {
        if (el.tagName === "SELECT") el.value = size;
        else el.dataset.size = size;
    });
    updateSizeLabels(prodId);
    if (posViewMode === "rail") updateWardrobeCaption();
}

function setPosViewMode(mode, scroll = false) {
    posViewMode = mode === "rail" ? "rail" : "grid";
    document.getElementById("btnViewGrid").classList.toggle("active", posViewMode === "grid");
    document.getElementById("btnViewRail").classList.toggle("active", posViewMode === "rail");
    renderProducts();
    if (scroll) document.getElementById("catalog").scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetCatalogFilters() {
    currentCat = "all";
    currentSort = "default";
    document.getElementById("wardrobeOnlyApparelToggle").checked = false;
    document.getElementById("posSortSelect").value = "default";
    document.getElementById("posSearchInput").value = "";
    renderCategoryBar();
    renderProducts();
}

const isPromoProduct = p => bestDiscount(p) > 0 || (canManage("pos") && getProductStatus(p).needsPromo);

// Sản phẩm thuộc bộ sưu tập theo tham số trên đường dẫn (?cat=..., ?q=...)
function matchCollectionProduct(p, db) {
    const catsText = getProductCategories(p).join(" ");
    if (colParamQuery) {
        const tokens = colParamQuery.split(",").map(opNormalize).filter(Boolean);
        const hay = opNormalize(`${p.name || ""} ${catsText} ${p.promoLabel || ""}`);
        if (tokens.length > 0 && !tokens.some(tk => hay.includes(tk))) return false;
    }
    if (colParamCat && colParamCat !== "all") {
        if (colParamCat === "promo") return bestDiscount(p) > 0;
        if ((db.products || []).some(x => productHasCategory(x, colParamCat))) return productHasCategory(p, colParamCat);
        return opNormalize(`${p.name || ""} ${catsText}`).includes(opNormalize(colParamCat));
    }
    return true;
}

function renderProducts() {
    const db = getPitchData();
    const grid = document.getElementById("productGrid");
    const railSec = document.getElementById("wardrobeRailSection");
    const rawKeyword = document.getElementById("posSearchInput").value.trim();
    const keyword = opNormalize(rawKeyword);

    syncSidebarAlertBadge();
    const base = isCollectionPage ? (db.products || []).filter(p => isShopProduct(p) && matchCollectionProduct(p, db)) : (db.products || []).filter(isShopProduct);


    const list = base.filter(p => {
        if (keyword && !opNormalize(`${p.name} ${p.id} ${getProductCategories(p).join(" ")}`).includes(keyword)) return false;
        if (currentCat === "all") return true;
        if (currentCat === "promo") return isPromoProduct(p);
        if (currentCat === "wishlist") return wishlistIds.has(p.id);
        if (currentCat === "in_stock") return getSellableStock(p) > 0;
        return productHasCategory(p, currentCat);
    });
    const sorters = {
        price_asc: (a, b) => getEffectiveSellPrice(a,preferredSize(a)) - getEffectiveSellPrice(b,preferredSize(b)),
        price_desc: (a, b) => getEffectiveSellPrice(b,preferredSize(b)) - getEffectiveSellPrice(a,preferredSize(a)),
        rating: (a, b) => getProductRatingStats(b).avg - getProductRatingStats(a).avg,
        discount: (a, b) => bestDiscount(b) - bestDiscount(a)
    };
    if (sorters[currentSort]) list.sort(sorters[currentSort]);
    if (typeof window.onCatalogBase === "function") window.onCatalogBase(db, base, list.length);

    railSec.classList.toggle("d-none", posViewMode !== "rail");
    grid.classList.toggle("d-none", posViewMode === "rail");
    if (posViewMode === "rail") { renderWardrobeRail(list); return; }
    stopWardrobePhysics();

    if (list.length === 0) {
        const filtered = base.length > 0;
        const emptyPromo = !isCollectionPage && currentCat === "promo" && !rawKeyword;
        const canAdd = canManage("pos") && !filtered;
        grid.innerHTML = `<div class="empty panel full">
            <i class="bi ${currentCat === "wishlist" ? "bi-heart" : "bi-bag"}"></i>
            <strong>${rawKeyword ? `Không tìm thấy “${escapeHtml(rawKeyword)}”` : emptyPromo ? "Hiện chưa có sản phẩm giảm giá trực tiếp" : (filtered ? "Không có sản phẩm nào ở mục này" : (colParamCat === "promo" ? "Hiện chưa có sản phẩm giảm giá" : "Chưa có sản phẩm nào"))}</strong>
            ${filtered ? `<button type="button" class="btn btn-line" onclick="resetCatalogFilters()">Xem tất cả sản phẩm</button>` : ""}
            ${!filtered && isCollectionPage && !canAdd ? `<a class="btn btn-line" href="pos-products.html">Xem cả cửa hàng</a>` : ""}
            ${canAdd ? `<button type="button" class="btn btn-pitch" onclick="${isCollectionPage ? "openAddProductForThisCollection()" : "openProductFormModal()"}">Thêm sản phẩm</button>` : ""}
        </div>`;
        return;
    }
    grid.innerHTML = list.map(p => buildProductCardHtml(p)).join("");
}

function copyPageLink(doneText) {
    const url = window.location.href;
    const fallback = () => opPrompt({ title: "Sao chép đường dẫn", defaultValue: url, confirmText: "Đóng" });
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => showToast(doneText, "success")).catch(fallback);
    } else {
        fallback();
    }
}
