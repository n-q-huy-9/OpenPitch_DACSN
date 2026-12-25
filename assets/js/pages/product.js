function copyProductLink() {
    const url = window.location.href;
    const fallback = () => opPrompt({ title: 'Sao chép đường dẫn', defaultValue: url, confirmText: 'Đóng' });
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => showToast('Đã sao chép link sản phẩm', 'success')).catch(fallback);
    } else {
        fallback();
    }
}

const pdpParams = new URLSearchParams(window.location.search);
const pdpProdId = (pdpParams.get('id') || '').trim();

let pdpImgIdx = 0;
let pdpQty = 1;
let pdpRevFilter = 0;

function renderProductDetailPage() {
    const db = getPitchData();
    const prod = (db.products || []).find(p => p.id === pdpProdId);

    if (!isShopProduct(prod)) {
        if (prod) document.getElementById('pdpNotFoundText').innerText = `${prod.name} không bán riêng nữa. Nước uống được chọn ngay khi đặt sân.`;
        document.getElementById('pdpNotFoundState').classList.remove('d-none');
        document.getElementById('pdpContentWrap').classList.add('d-none');
        updateNavBadges(false);
        return;
    }

    document.getElementById('pdpNotFoundState').classList.add('d-none');
    document.getElementById('pdpContentWrap').classList.remove('d-none');

    document.title = `${prod.name} - openPitch`;
    const prodCats = getProductCategories(prod);
    const catEl = document.getElementById('pdpBreadcrumbCat');
    catEl.innerText = prodCats[0];
    catEl.href = getCollectionUrl(prodCats[0]);
    document.getElementById('pdpBreadcrumbName').innerText = prod.name;

    // Gallery
    const imgs = getProductImages(prod);
    if (pdpImgIdx >= imgs.length) pdpImgIdx = Math.max(0, imgs.length - 1);

    renderPdpPhoto(prod, imgs);
    document.getElementById('pdpThumbGrid').innerHTML = imgs.map((src, i) => `
        <button type="button" aria-pressed="${i === pdpImgIdx}" class="${i === pdpImgIdx ? 'active' : ''}" onclick="setPdpImg(${i})" aria-label="Xem ảnh ${i + 1}"><img src="${escapeHtml(src)}" alt="" onerror="handleProductImgError(this, '${prod.icon || 'bi-box-seam'}', false)"></button>`).join('');

    // Badges & Meta
    const st = getProductStatus(prod);
    const sellable = getSellableStock(prod);
    const expired = getExpiredStock(prod);
    const hasDisc = discountFor(prod,preferredSize(prod)) > 0;
    const effPrice = getEffectiveSellPrice(prod,preferredSize(prod));

    const badges = prodCats.map(c => `<a class="tag" href="${getCollectionUrl(c)}">${escapeHtml(c)}</a>`);
    if (hasDisc) badges.push(`<span class="tag sale">-${discountFor(prod,preferredSize(prod))}%</span>`);
    if (st.isFoodUrgent) badges.push(`<span class="tag bad">${escapeHtml(st.expiryStatusText)}</span>`);
    document.getElementById('pdpBadges').innerHTML = badges.join('');
    document.getElementById('pdpTitle').innerText = prod.name;

    const rt = getProductRatingStats(prod);
    document.getElementById('pdpRatingRow').innerHTML = rt.count > 0
        ? `<a class="link small" href="#pdpReviewsSection">${renderStarsHtml(rt.avg)} ${rt.avgDisplay} (${rt.count} đánh giá)</a>`
        : `<a class="link small" href="#pdpReviewsSection">Chưa có đánh giá</a>`;

    document.getElementById('pdpPriceArea').innerHTML =
        `<strong class="h-num ${hasDisc ? 'text-danger' : ''}">${formatVND(effPrice)}</strong>${hasDisc ? `<del>${formatVND(prod.sellPrice)}</del><span class="small">${escapeHtml(prod.promoLabel || 'Khuyến mãi')}</span>` : ''}`;
    document.getElementById('pdpStockMeta').innerHTML =
        (prod.sizes?.length ? sizeLabel(prod,preferredSize(prod)) : `<span class="${sellable > 0 && !st.isLowStock ? '' : 'text-danger'}">${sellable > 0 ? `Còn ${sellable} ${escapeHtml(prod.unit)}` : 'Tạm hết hàng'}</span>`) +
        (prod.expiryDate ? `, hạn dùng ${formatDateVN(prod.expiryDate)}` : '') + `. Mã ${escapeHtml(prod.id)}` +
        (expired > 0 && canManage('pos') ? `<span class="d-block text-danger">${expired} ${escapeHtml(prod.unit)} đã hết hạn, hệ thống tự khóa bán.</span>` : '');

    // Sizes
    const sizes = Array.isArray(prod.sizes) ? prod.sizes : [];
    const sizeSec = document.getElementById('pdpSizeSection');
    if (sizes.length > 0) {
        sizeSec.classList.remove('d-none');
        if (!cardSelectedSize[prod.id] || !sizes.includes(cardSelectedSize[prod.id])) {
            cardSelectedSize[prod.id] = sizes.find(s => stockFor(prod,s)) || sizes[0];
        }
        const curSz = cardSelectedSize[prod.id];
        document.getElementById('pdpSizePills').innerHTML = sizes.map(sz => `
            <button type="button" class="size-chip ${curSz === sz ? 'active' : ''}" aria-pressed="${curSz === sz}" ${stockFor(prod,sz) ? '' : 'disabled'} data-size="${escapeHtml(sz)}" onclick="selectPdpSize(this.dataset.size)">${escapeHtml(sz)}</button>`).join('');
    } else {
        sizeSec.classList.add('d-none');
    }

    syncPdpQuantity(prod);

    // Wish button & Staff Edit button
    const wished = wishlistIds.has(prod.id);
    const wishBtn = document.getElementById('pdpWishBtn');
    wishBtn.innerHTML = `<i class="bi ${wished ? 'bi-heart-fill text-danger' : 'bi-heart'}"></i>`;
    wishBtn.setAttribute('aria-pressed', String(wished));
    wishBtn.setAttribute('aria-label', wished ? 'Bỏ yêu thích' : 'Lưu yêu thích');
    document.getElementById('pdpEditBtn').classList.toggle('d-none', !canManage('pos'));

    // Reviews Section
    renderPdpReviews(db, prod);

    // Related Products
    const related = getRelatedProducts({ products: (db.products || []).filter(isShopProduct) }, prod, 4);
    const relGrid = document.getElementById('pdpRelatedGrid');
    if (related.length === 0) {
        document.getElementById('pdpRelatedSection').classList.add('d-none');
    } else {
        document.getElementById('pdpRelatedSection').classList.remove('d-none');
        relGrid.innerHTML = related.map(rp => buildProductCardHtml(rp)).join('');
    }

    updateNavBadges(false);
    syncSidebarAlertBadge();
}

function renderPdpReviews(db, prod) {
    const rt = getProductRatingStats(prod);
    const reviews = Array.isArray(prod.reviews) ? prod.reviews : [];
    document.getElementById('pdpRevAvg').innerText = rt.avgDisplay;
    document.getElementById('pdpRevStars').innerHTML = renderStarsHtml(rt.avg);
    document.getElementById('pdpRevCount').innerText = `${rt.count} đánh giá`;
    document.getElementById('pdpRevBars').innerHTML = ratingBarsHtml(rt);
    document.getElementById('pdpWriteReviewSlot').innerHTML = writeReviewSlotHtml(db, prod);
    document.getElementById('pdpRevFilters').innerHTML = ratingFilterChipsHtml(rt, pdpRevFilter, 'setPdpRevFilter');
    document.getElementById('pdpRevList').innerHTML = reviewListHtml(reviews, pdpRevFilter);
}

function renderPdpPhoto(prod, imgs) {
    const mainSlot = document.getElementById('pdpMainImgSlot');
    if (imgs.length > 0) {
        mainSlot.innerHTML = `<img src="${escapeHtml(imgs[pdpImgIdx])}" alt="${escapeHtml(prod.name)}" onerror="handleProductImgError(this, '${prod.icon || 'bi-box-seam'}', false)">`;
    } else {
        mainSlot.innerHTML = `<div class="product-img-fallback"><i class="bi ${prod.icon || 'bi-box-seam'}"></i></div>`;
    }

    document.getElementById('pdpImgCounter').innerText = imgs.length > 0 ? `${pdpImgIdx + 1} / ${imgs.length}` : '0 / 0';
    document.getElementById('pdpPrevBtn').classList.toggle('d-none', imgs.length <= 1);
    document.getElementById('pdpNextBtn').classList.toggle('d-none', imgs.length <= 1);
}
function setPdpImg(idx) {
    const prod = getPitchData().products.find(p => p.id === pdpProdId);
    if (!prod) return;
    const imgs = getProductImages(prod);
    if (imgs.length <= 1) return;
    pdpImgIdx = (idx + imgs.length) % imgs.length;
    renderPdpPhoto(prod, imgs);
    const strip = document.getElementById('pdpThumbGrid');
    [...strip.children].forEach((button, i) => {
        button.classList.toggle('active', i === pdpImgIdx);
        button.setAttribute('aria-pressed', String(i === pdpImgIdx));
    });
    const active = strip.children[pdpImgIdx];
    if (!active) return;
    const box = strip.getBoundingClientRect(), rect = active.getBoundingClientRect();
    if (rect.left < box.left || rect.right > box.right) strip.scrollLeft += rect.left - box.left - (box.width - rect.width) / 2;
    if (rect.top < box.top || rect.bottom > box.bottom) strip.scrollTop += rect.top - box.top - (box.height - rect.height) / 2;
}
function stepPdpImg(delta) { setPdpImg(pdpImgIdx + delta); }
function openCurrentPdpLightbox() { if (pdpProdId) openProductAlbum(pdpProdId, pdpImgIdx); }
function selectPdpSize(sz) {
    cardSelectedSize[pdpProdId] = sz;
    renderProductDetailPage();
}
function selectCardSize(prodId, sz) { cardSelectedSize[prodId] = sz; renderProductDetailPage(); }
function syncPdpQuantity(prod = getPitchData().products.find(p => p.id === pdpProdId)) {
    if (!prod) return 0;
    const stock = getSellableStock(prod);
    const size = preferredSize(prod);
    const inCart = cart.filter(it=>it.id===prod.id && it.size===size).reduce((n,it)=>n+it.qty,0);
    if(size) updateSizeLabels(prod.id);
    const available = cartRoom(prod,size,cart);
    pdpQty = Math.min(available, Math.max(1, pdpQty));
    document.getElementById('pdpQtyVal').textContent = pdpQty;
    document.getElementById('pdpQtyDown').disabled = pdpQty <= 1;
    document.getElementById('pdpQtyUp').disabled = pdpQty >= available;
    const hint = document.getElementById('pdpCartHint');
    hint.hidden = !inCart;
    hint.textContent = `Trong giỏ có ${inCart} ${size ? "cỡ " + size : prod.unit}. Có thể thêm ${available}.`;
    const add = document.getElementById('pdpAddToCartBtn');
    const buy = document.getElementById('pdpBuyNowBtn');
    add.disabled = !available;
    add.textContent = !stock ? 'Tạm hết hàng' : !available ? 'Đã đủ số lượng' : 'Thêm vào giỏ';
    buy.disabled = !available && !inCart;
    buy.textContent = !available && inCart ? 'Xem giỏ hàng' : 'Mua ngay';
    return available;
}
window.addEventListener('openpitch:cart-updated', () => syncPdpQuantity());
function adjustPdpQty(delta) {
    pdpQty += delta;
    syncPdpQuantity();
}
function handlePdpAddToCart(buyNow) {
    if (!syncPdpQuantity()) {
        if (buyNow && getCartTotalQtyForProd(pdpProdId)) openCartDrawer();
        return;
    }
    const ok = addToCart(pdpProdId, cardSelectedSize[pdpProdId] || '', pdpQty);
    if (ok && buyNow) openCartDrawer();
}
function toggleCurrentPdpWish() { toggleWishlist(pdpProdId); }
function editCurrentPdpProduct() { openProductFormModal(pdpProdId); }
function setPdpRevFilter(star) { pdpRevFilter = star; renderProductDetailPage(); }

// Bấm phím mũi tên Trái/Phải để lướt ảnh sản phẩm
document.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('.modal.show, .offcanvas.show')) return;
    if (e.key === 'ArrowLeft') stepPdpImg(-1);
    else if (e.key === 'ArrowRight') stepPdpImg(1);
});

window.onShopDataChanged = renderProductDetailPage;
window.onAuthStateChanged = () => { renderProductDetailPage(); syncCartPanelRoleUI(); renderCart(); };

ensureShopModals();
syncCartPanelRoleUI();
renderCustomerAndVoucherOptions();
renderCart();
renderProductDetailPage();
