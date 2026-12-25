function getCollectionTitle() {
    if (colParamTitle) return colParamTitle;
    if (colParamCat === "promo") return "Đang giảm giá";
    if (colParamCat && colParamCat !== "all") return colParamCat;
    if (colParamQuery) return colParamQuery;
    return "Tất cả sản phẩm";
}

window.onCatalogBase = function (db, base, count) {
    document.getElementById("colSummary").hidden = posViewMode === "rail" ||
        (currentCat === "all" && !document.getElementById("posSearchInput").value.trim() && currentSort === "default");
    document.getElementById("colResults").textContent = `Hiển thị ${count} / ${base.length} sản phẩm`;
    const title = getCollectionTitle();
    document.title = `${title} - openPitch`;
    document.getElementById("colTitle").innerText = title;
    document.getElementById("colCrumb").innerText = title;
    document.getElementById("colDesc").innerText = colParamDesc || `${base.length} sản phẩm`;
    document.getElementById("colAddBtn").classList.toggle("d-none", !canManage("pos"));

    // Link cũ tới nước uống, đồ ăn: chỉ đường sang đặt sân
    if (colParamCat && !isShopCategory(colParamCat)) document.getElementById("colDesc").innerHTML = `Nước uống được chọn ngay khi đặt sân. <a class="link" href="bookings.html">Đặt sân</a>`;

    // Vài mẫu nổi bật xòe ra ở đầu trang
    document.getElementById("colFan").innerHTML = base.map(p => getProductImages(p)[0]).filter(Boolean).slice(0, 3)
        .map(src => `<img src="${escapeHtml(src)}" alt="" onerror="this.remove()">`).join("");

    const others = [["promo", "Đang giảm giá"], ...(db.categories || []).filter(isShopCategory).map(c => [c, c])]
        .filter(([key]) => key.toLowerCase() !== colParamCat.toLowerCase());
    document.getElementById("otherCollections").innerHTML = others.map(([key, label]) =>
        `<a class="chip" href="${getCollectionUrl(key)}">${escapeHtml(label)}</a>`).join("");
};

function openAddProductForThisCollection() {
    const db = getPitchData();
    let targetCat = "";
    if (colParamCat && colParamCat !== "all" && colParamCat !== "promo") {
        if (!db.categories) db.categories = ["Phụ kiện"];
        targetCat = db.categories.find(c => c.toLowerCase() === colParamCat.toLowerCase()) || "";
    }
    openProductFormModal("", targetCat);
}

function applyCollectionRoleUI() {
    syncCartPanelRoleUI();
    renderCategoryBar();
    renderCustomerAndVoucherOptions();
    renderProducts();
    renderCart();
}

window.onShopDataChanged = () => { renderCategoryBar(); renderProducts(); };
window.onAuthStateChanged = applyCollectionRoleUI;

mountCatalog();
document.querySelector("#catalog .cat-bar").appendChild(document.getElementById("colSummary"));
ensureShopModals();
if (colParams.get("view") === "rail") posViewMode = "rail";
applyCollectionRoleUI();
if (posViewMode === "rail") setPosViewMode("rail");
