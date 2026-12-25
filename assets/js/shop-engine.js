// =========================================================
// OPENPITCH SHARED SHOP ENGINE (MODULAR E-COMMERCE CORE)
// Dùng chung 1 nguồn code duy nhất cho:
//   - pos-products.html (Flagship Store & POS)
//   - collection.html (Trang Bộ Sưu Tập riêng)
//   - product.html (Trang Chi Tiết Sản Phẩm riêng)
// Tính năng: Giỏ hàng đồng bộ xuyên trang (localStorage),
// Giá treo 3D lò xo, Album Lightbox, CRUD Sản phẩm, Khuyến mãi,
// Voucher, đánh giá sao & Ngăn kéo giỏ hàng trượt ngang.
// =========================================================

const APPAREL_SIZES = ["S", "M", "L", "XL", "XXL", "XXXL"];
const SHOE_SIZES = ["38", "39", "40", "41", "42", "43", "44", "45"];
const DEFAULT_SHOE_SELECTED = ["40", "41", "42", "43", "44", "45"];

const STAR_LABELS = {
    1: "1 sao, Rất không hài lòng",
    2: "2 sao, Chưa hài lòng",
    3: "3 sao, Bình thường",
    4: "4 sao, Hài lòng",
    5: "5 sao, Tuyệt vời!"
};

// State dùng chung
let cart = [];
let cardSelectedSize = {};
let selectedPromoIds = new Set();
let wishlistIds = loadWishlist();

function loadWishlist() {
    try {
        return new Set(JSON.parse(opStore.getItem("OPENPITCH_WISHLIST") || "[]"));
    } catch (e) {
        return new Set();
    }
}

// State cho Giá treo 3D
let posViewMode = "grid";
let wardrobeItemsState = [];
let wardrobeActiveIdx = -1;
let wardrobeRafId = null;
let wardrobeLastRenderedList = [];

// State cho Album Lightbox
let activeAlbumProdId = null;
let activeAlbumIdx = 0;

// State cho Form Thêm / Sửa sản phẩm
let formSelectedCategories = [];
let formSelectedSizes = [];
let formSizePool = [];
let formImagesTemp = [];
let editingImageProdId = null;

// State cho Đánh giá sao
let reviewSession = { orderId: "", customerHint: "", items: [], activeIdx: 0 };
let currentReviewStar = 5;
let viewingReviewsProdId = null;
let viewingReviewsStarFilter = 0;

// Bootstrap modal instances (khởi tạo sau khi inject DOM)
let itemPromoModal = null;
let productAlbumModal = null;
let productFormModal = null;
let categoryModal = null;
let postPurchaseReviewModal = null;
let productReviewsModal = null;
let cartOffcanvasInstance = null;

function initSharedShopCart() {
    cart = typeof loadSharedCart === "function" ? loadSharedCart() : [];
}

function persistSharedShopCart() {
    if (typeof saveSharedCart === "function") {
        saveSharedCart(cart);
    }
    updateNavBadges(true);
}

function getProductImages(p) {
    if (!p) return [];
    if (Array.isArray(p.images) && p.images.length > 0) return p.images.filter(Boolean);
    return p.image ? [p.image] : [];
}

function isApparelProduct(p) {
    if (!p) return false;
    if (p.sizeType === "apparel") return true;
    if (Array.isArray(p.sizes) && p.sizes.some(s => /^(XS|S|M|L|XL|XXL|XXXL)$/i.test(String(s).trim()))) return true;
    const hay = `${p.name || ""} ${getProductCategories(p).join(" ")}`.toLowerCase();
    return /(áo|quần|jersey|shirt|hoodie|khoác|thun|bộ|bib|kit|đồng phục|trang phục|đồ đá)/.test(hay);
}

// =========================================================
// INJECT CÁC MODAL DÙNG CHUNG (KHÔNG CẦN COPY-PASTE VÀO 3 FILE HTML)
// =========================================================
function ensureShopModals() {
    if (document.getElementById("productAlbumModal")) return;
    const modalsHtml = `
    <!-- Xem nhanh sản phẩm + album ảnh -->
    <div class="modal fade" id="productAlbumModal" tabindex="-1" aria-labelledby="albumInfoName" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered">
            <div class="modal-content">
                <button type="button" class="btn-close quick-close" data-bs-dismiss="modal" aria-label="Đóng"></button>
                <div class="quick">
                    <div>
                        <div class="gallery-main">
                            <div id="albumMainDisplay"></div>
                            <button type="button" class="gal-nav prev" id="albumPrevBtn" onclick="stepAlbum(-1)" aria-label="Ảnh trước"><i class="bi bi-chevron-left"></i></button>
                            <button type="button" class="gal-nav next" id="albumNextBtn" onclick="stepAlbum(1)" aria-label="Ảnh tiếp theo"><i class="bi bi-chevron-right"></i></button>
                            <span class="gal-count" id="albumCounter">1 / 1</span>
                        </div>
                        <div class="thumbs" id="albumThumbStrip"></div>
                        <div class="row-x wrap mt-2" id="albumAdminTools">
                            <button type="button" class="btn btn-line btn-sm" onclick="triggerAddAlbumImages()"><i class="bi bi-plus-lg"></i>Thêm ảnh</button>
                            <button type="button" class="btn btn-line btn-sm" id="btnSetCoverImg" onclick="setCurrentAsCover()">Đặt làm ảnh chính</button>
                            <button type="button" class="btn btn-ghost bad btn-sm" id="btnDeleteAlbumImg" onclick="deleteCurrentAlbumImage()">Xóa ảnh này</button>
                        </div>
                    </div>
                    <div class="stack">
                        <div class="row-x wrap" id="albumBadges"></div>
                        <h2 class="quick-title" id="albumInfoName"></h2>
                        <div id="albumPriceBlock" class="price-row"></div>
                        <div id="albumRatingSummary"></div>
                        <div class="small muted" id="albumInfoMeta"></div>
                        <div id="albumSizeSection" class="d-none">
                            <div class="form-label">Chọn size</div>
                            <div class="sizes" id="albumSizePills"></div>
                        </div>
                        <button type="button" class="btn btn-gold btn-lg" id="albumAddBtn" onclick="addFromAlbumToCart()">Thêm vào giỏ</button>
                        <div class="row-x">
                            <a href="#" id="albumDetailPageLink" class="btn btn-line grow">Xem chi tiết</a>
                            <button type="button" class="btn btn-line grow" id="albumEditProdBtn" onclick="editProductFromAlbum()">Sửa sản phẩm</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- Danh mục -->
    <div class="modal fade" id="categoryModal" tabindex="-1" aria-labelledby="categoryModalTitle" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-sm">
            <div class="modal-content">
                <div class="modal-header">
                    <h2 class="modal-title" id="categoryModalTitle">Danh mục sản phẩm</h2>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Đóng"></button>
                </div>
                <div class="modal-body stack">
                    <form class="field-group" onsubmit="addNewCategory(event)">
                        <input type="text" id="newCatNameInput" class="form-control" placeholder="Tên danh mục mới" aria-label="Tên danh mục mới" required>
                        <button type="submit" class="btn btn-pitch">Thêm</button>
                    </form>
                    <div class="chips">
                        ${["Giày bóng đá", "Áo đấu", "Găng tay thủ môn", "Bóng thi đấu"].map(c => `<button type="button" class="chip dashed" onclick="quickAddCategory('${c}')">+ ${c}</button>`).join("")}
                    </div>
                    <div id="categoryManageList" class="panel list"></div>
                </div>
            </div>
        </div>
    </div>

    <!-- Thêm / sửa sản phẩm -->
    <div class="modal fade" id="productFormModal" tabindex="-1" aria-labelledby="prodFormTitle" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <form class="modal-content" onsubmit="saveProductForm(event)">
                <div class="modal-header">
                    <h2 class="modal-title" id="prodFormTitle">Thêm sản phẩm</h2>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Đóng"></button>
                </div>
                <div class="modal-body prod-form">
                    <input type="hidden" id="editProdId">
                    <div class="stack">
                        <div><label class="form-label" for="prodFormName">Tên sản phẩm</label>
                            <input type="text" id="prodFormName" class="form-control" required></div>
                        <div>
                            <div class="form-label">Danh mục <span class="muted" id="prodFormCatCount"></span></div>
                            <div id="prodFormCatChips" class="chips mb-2"></div>
                            <div class="field-group">
                                <input type="text" id="prodFormQuickCatInput" class="form-control form-control-sm" placeholder="Danh mục mới" aria-label="Danh mục mới">
                                <button type="button" class="btn btn-line btn-sm" onclick="addQuickCategoryInProductForm()">Thêm</button>
                            </div>
                        </div>
                        <div class="fields">
                            <div><label class="form-label" for="prodFormCost">Giá nhập (đ)</label>
                                <input type="number" id="prodFormCost" class="form-control" value="6000" step="1000" min="0" oninput="updateInitialStockCostPreview()" required></div>
                            <div><label class="form-label" for="prodFormPrice">Giá bán (đ)</label>
                                <input type="number" id="prodFormPrice" class="form-control" value="12000" step="1000" min="0" required></div>
                            <div><label class="form-label" for="prodFormUnit">Đơn vị</label>
                                <input type="text" id="prodFormUnit" class="form-control" value="Chai" placeholder="Chai, Đôi, Cái" required></div>
                            <div><label class="form-label" for="prodFormExpiry" id="prodFormExpiryLabel">Hạn dùng lô đầu</label>
                                <input type="date" id="prodFormExpiry" class="form-control"></div>
                        </div>
                        <div class="fields three">
                            <div><label class="form-label" for="prodFormStock">Tồn kho <i id="stockLockIcon" class="bi bi-lock-fill d-none"></i></label>
                                <input type="number" id="prodFormStock" class="form-control" value="0" min="0" oninput="updateInitialStockCostPreview()" required></div>
                            <div><label class="form-label" for="prodFormMin">Báo khi còn</label>
                                <input type="number" id="prodFormMin" class="form-control" value="10" min="0" required></div>
                            <div><label class="form-label" for="prodFormSupplier">Nhà cung cấp</label>
                                <select id="prodFormSupplier" class="form-select"></select></div>
                        </div>
                        <div id="stockLockedNotice" class="notice info compact d-none">
                            <span>Tồn kho chỉ đổi qua phiếu kho để sổ quỹ luôn khớp.</span>
                            <a id="stockGoInventoryLink" href="inventory.html" class="link">Lập phiếu nhập/xuất</a>
                        </div>
                        <div id="initialImportNotice" class="switch-box d-none">
                            <div class="form-check mb-0">
                                <input class="form-check-input" type="checkbox" id="prodFormCreateImport" checked>
                                <label class="form-check-label" for="prodFormCreateImport">Lập phiếu nhập kho và ghi chi <strong id="initialImportCostText">0đ</strong> vào sổ quỹ tháng này
                                    <span class="small muted d-block">Bỏ chọn nếu đây là hàng tồn có sẵn từ trước</span></label>
                            </div>
                        </div>
                    </div>
                    <div class="stack">
                        <div>
                            <div class="form-label">Size</div>
                            <div class="seg size-seg" role="group" aria-label="Kiểu size">
                                <input type="radio" class="btn-check" name="sizeMode" id="sizeModeNone" value="none" checked onchange="onSizeModeChange()">
                                <label class="btn" for="sizeModeNone">Không có</label>
                                <input type="radio" class="btn-check" name="sizeMode" id="sizeModeApparel" value="apparel" onchange="onSizeModeChange()">
                                <label class="btn" for="sizeModeApparel">Quần áo</label>
                                <input type="radio" class="btn-check" name="sizeMode" id="sizeModeShoe" value="shoe" onchange="onSizeModeChange()">
                                <label class="btn" for="sizeModeShoe">Giày</label>
                            </div>
                            <div id="sizePickerBox" class="d-none stack-sm mt-2">
                                <div id="sizeFormPills" class="sizes"></div>
                                <div class="field-group">
                                    <input type="text" id="customSizeInput" class="form-control form-control-sm" placeholder="Size khác, VD: 46" aria-label="Size khác">
                                    <button type="button" class="btn btn-line btn-sm" onclick="addCustomSizeToForm()">Thêm</button>
                                </div>
                            </div>
                        </div>
                        <div>
                            <label class="form-label" for="prodFormImageFiles">Ảnh sản phẩm</label>
                            <div id="prodFormImagePreview" class="form-imgs mb-2"></div>
                            <input type="file" id="prodFormImageFiles" class="form-control form-control-sm mb-2" accept="image/*" multiple onchange="handleFormImageFiles(event)">
                            <div class="field-group">
                                <input type="text" id="prodFormImagePath" class="form-control form-control-sm" placeholder="assets/img/products/ten-anh.jpg" aria-label="Đường dẫn ảnh" onkeydown="if(event.key==='Enter'){event.preventDefault();addFormImagePath();}">
                                <button type="button" class="btn btn-line btn-sm" onclick="addFormImagePath()">Thêm</button>
                            </div>
                            <div class="form-hint">Ảnh tải lên chiếm bộ nhớ trình duyệt (khoảng 5 MB). Nếu có nhiều ảnh, chép vào assets/img/products rồi nhập đường dẫn.</div>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" id="btnDeleteProdInForm" class="btn btn-ghost bad d-none me-auto" onclick="deleteProductInForm()">Xóa sản phẩm</button>
                    <button type="button" class="btn btn-line" data-bs-dismiss="modal">Hủy</button>
                    <button type="submit" class="btn btn-pitch">Lưu sản phẩm</button>
                </div>
            </form>
        </div>
    </div>

    <!-- Giảm giá theo món -->
    <div class="modal fade" id="itemPromoModal" tabindex="-1" aria-labelledby="itemPromoTitle" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div class="modal-content">
                <div class="modal-header">
                    <h2 class="modal-title" id="itemPromoTitle">Giảm giá sản phẩm</h2>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Đóng"></button>
                </div>
                <div class="modal-body stack">
                    <div class="row-x wrap between">
                        <div class="chips">
                            <button type="button" class="chip" onclick="quickSelectPromoItems('needsPromo')">Chọn hàng cận hạn, tồn lâu</button>
                            <button type="button" class="chip" onclick="quickSelectPromoItems('none')">Bỏ chọn hết</button>
                        </div>
                        <div class="search"><i class="bi bi-search" aria-hidden="true"></i><input type="search" id="promoModalSearch" class="form-control form-control-sm" placeholder="Tìm sản phẩm" aria-label="Tìm sản phẩm" oninput="renderItemPromoChecklist()"></div>
                    </div>
                    <div class="panel table-scroll scroll-y promo-scroll">
                        <table class="t">
                            <thead><tr><th><span class="visually-hidden">Chọn</span></th><th>Sản phẩm</th><th class="end">Giá gốc</th><th>Hạn dùng</th><th>Đang giảm</th></tr></thead>
                            <tbody id="promoChecklistBody"></tbody>
                        </table>
                    </div>
                    <div class="fields">
                        <div><label class="form-label" for="bulkPromoPercent">Mức giảm (%)</label>
                            <div class="row-x">
                                <input type="number" id="bulkPromoPercent" class="form-control" min="0" max="90" value="30">
                                ${[10, 20, 30, 50].map(v => `<button type="button" class="btn btn-line" onclick="setBulkPercent(${v})">${v}</button>`).join("")}
                            </div></div>
                        <div><label class="form-label" for="bulkPromoLabel">Tên khuyến mãi</label>
                            <input type="text" id="bulkPromoLabel" class="form-control" value="Khuyến mãi đẩy bán"></div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-ghost bad me-auto" onclick="applySelectedItemsPromo(true)">Tắt giảm giá</button>
                    <button type="button" class="btn btn-line" data-bs-dismiss="modal">Đóng</button>
                    <button type="button" class="btn btn-pitch" onclick="applySelectedItemsPromo(false)">Áp dụng cho <span id="selectedPromoCount">0</span> món</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Voucher hóa đơn -->
    <div class="modal fade" id="promoModal" tabindex="-1" aria-labelledby="promoModalTitle" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <form class="modal-content" onsubmit="addPromotion(event)">
                <div class="modal-header">
                    <h2 class="modal-title" id="promoModalTitle">Tạo voucher hóa đơn</h2>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Đóng"></button>
                </div>
                <div class="modal-body stack">
                    <div class="fields">
                        <div><label class="form-label" for="promoCode">Mã voucher</label>
                            <input type="text" id="promoCode" class="form-control text-uppercase" placeholder="SALE15" required></div>
                        <div><label class="form-label" for="promoName">Tên chương trình</label>
                            <input type="text" id="promoName" class="form-control" placeholder="Giảm 15% cho đội đặt giải" required></div>
                    </div>
                    <div class="fields three">
                        <div><label class="form-label" for="promoType">Kiểu giảm</label>
                            <select id="promoType" class="form-select"><option value="percent">Theo %</option><option value="fixed">Số tiền (đ)</option></select></div>
                        <div><label class="form-label" for="promoValue">Giảm bao nhiêu</label>
                            <input type="number" id="promoValue" class="form-control" min="1" value="15" required></div>
                        <div><label class="form-label" for="promoMinOrder">Đơn từ (đ)</label>
                            <input type="number" id="promoMinOrder" class="form-control" min="0" step="10000" value="100000" required></div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-line" data-bs-dismiss="modal">Hủy</button>
                    <button type="submit" class="btn btn-pitch">Lưu voucher</button>
                </div>
            </form>
        </div>
    </div>

    <!-- Viết đánh giá -->
    <div class="modal fade" id="postPurchaseReviewModal" tabindex="-1" aria-labelledby="reviewFormTitle" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
            <form class="modal-content" onsubmit="submitProductReview(event)">
                <div class="modal-header">
                    <div><h2 class="modal-title" id="reviewFormTitle">Đánh giá sản phẩm</h2>
                        <div class="small muted" id="reviewOrderSubtitle"></div></div>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Đóng"></button>
                </div>
                <div class="modal-body stack">
                    <div id="reviewOrderItemsWrapper" class="d-none"><div class="chips" id="reviewOrderItemsPills"></div></div>
                    <div class="row-x" id="reviewCurrentProductBox"></div>
                    <div class="star-box">
                        <div id="reviewStarPicker" role="group" aria-label="Số sao" onmouseleave="resetStarHover()">
                            ${[1, 2, 3, 4, 5].map(s => `<button type="button" class="star-picker-btn" data-star="${s}" aria-label="${s} sao" onmouseenter="hoverStar(${s})" onclick="selectReviewStar(${s})"><i class="bi bi-star-fill"></i></button>`).join("")}
                        </div>
                        <strong id="reviewStarLabel"></strong>
                    </div>
                    <div>
                        <label class="form-label" for="reviewComment">Nhận xét</label>
                        <textarea id="reviewComment" class="form-control" rows="3" placeholder="Chất lượng, form dáng, độ bền..."></textarea>
                        <div class="chips mt-2">
                            <button type="button" class="chip" onclick="appendReviewTag('Sản phẩm đẹp, đúng mô tả')">Đúng mô tả</button>
                            <button type="button" class="chip" onclick="appendReviewTag('Chất lượng rất tốt')">Chất lượng tốt</button>
                            <button type="button" class="chip" onclick="appendReviewTag('Đáng tiền, sẽ ủng hộ tiếp')">Đáng tiền</button>
                        </div>
                    </div>
                    <div>
                        <div class="form-label">Hiển thị tên</div>
                        <div class="seg size-seg mb-2" role="group" aria-label="Cách hiển thị tên">
                            <input type="radio" class="btn-check" name="reviewIdentityMode" id="reviewModeNamed" value="named" checked onchange="toggleReviewIdentityMode()">
                            <label class="btn" for="reviewModeNamed">Dùng tên</label>
                            <input type="radio" class="btn-check" name="reviewIdentityMode" id="reviewModeAnon" value="anonymous" onchange="toggleReviewIdentityMode()">
                            <label class="btn" for="reviewModeAnon">Ẩn danh</label>
                        </div>
                        <div id="reviewNameInputWrap"><input type="text" id="reviewAuthorName" class="form-control" placeholder="Tên của bạn" aria-label="Tên của bạn"></div>
                        <div id="reviewAnonNotice" class="form-hint d-none">Đánh giá hiện dưới tên “Người dùng ẩn danh”.</div>
                    </div>
                    <div class="small muted">Ghi nhận lúc <span id="reviewLiveTimestamp"></span></div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-line" data-bs-dismiss="modal">Để sau</button>
                    <button type="submit" class="btn btn-pitch" id="btnSubmitReview">Gửi đánh giá</button>
                </div>
            </form>
        </div>
    </div>

    <!-- Danh sách đánh giá -->
    <div class="modal fade" id="productReviewsModal" tabindex="-1" aria-labelledby="reviewsModalTitle" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div class="modal-content">
                <div class="modal-header">
                    <h2 class="modal-title truncate" id="reviewsModalTitle">Đánh giá</h2>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Đóng"></button>
                </div>
                <div class="modal-body stack">
                    <div class="rev-summary">
                        <div class="rev-avg"><div class="h-num" id="revSummaryAvg">0.0</div><div id="revSummaryStars"></div><div class="small muted" id="revSummaryCount"></div></div>
                        <div id="revBreakdownBars"></div>
                    </div>
                    <div class="row-x wrap between"><div class="chips" id="revStarFilterGroup"></div><div id="revWriteActionSlot"></div></div>
                    <div id="reviewsListContainer"></div>
                </div>
            </div>
        </div>
    </div>`;
    document.body.insertAdjacentHTML("beforeend", modalsHtml);
    enhanceDateInputs();

    itemPromoModal = new bootstrap.Modal(document.getElementById("itemPromoModal"));
    productAlbumModal = new bootstrap.Modal(document.getElementById("productAlbumModal"));
    productFormModal = new bootstrap.Modal(document.getElementById("productFormModal"));
    categoryModal = new bootstrap.Modal(document.getElementById("categoryModal"));
    postPurchaseReviewModal = new bootstrap.Modal(document.getElementById("postPurchaseReviewModal"));
    productReviewsModal = new bootstrap.Modal(document.getElementById("productReviewsModal"));
}

// =========================================================
// COMPONENT THẺ SẢN PHẨM THỐNG NHẤT (LINK SANG PRODUCT.HTML)
// =========================================================
// Theo dõi số còn thêm được, tách riêng hàng chưa phân cỡ.
function preferredSize(p) {
    const sizes=p.sizes||[];
    if (!sizes.length) return "";
    const current=cardSelectedSize[p.id];
    if (sizes.includes(current) && (stockFor(p,current) || !getSellableStock(p))) return current;
    const ranked=sizes.slice().sort((a,b)=>discountFor(p,b)-discountFor(p,a));
    return cardSelectedSize[p.id]=ranked.find(s=>cartRoom(p,s,cart)>0) || sizes.find(s=>stockFor(p,s)) || sizes[0];
}
function sizeMessage(p,size) {
    const free=cartRoom(p,size,cart);
    const exact=getProductLotsView(p).reduce((n,l)=>n+(l.size===size&&!isLotExpired(l)?Number(l.qty):0),0);
    const used=cart.reduce((n,it)=>n+(it.id===p.id && it.size===size?it.qty:0),0);
    const own=Math.max(0,exact-used);
    const prefix='Cỡ '+size+' · ';
    if(!free)return prefix+(stockFor(p,size)?'Đã đủ trong giỏ':'Hết hàng');
    if(free>own)return prefix+(own?own+' riêng + ':'')+(free-own)+' chưa chia cỡ';
    return prefix+'Còn '+free+' '+String(p.unit||'cái').toLowerCase();
}
function sizeLabel(p,size) {
    return `<span class="size-available ${cartRoom(p,size,cart)?'':'text-danger'}" data-stock-id="${escapeHtml(p.id)}" role="status" aria-live="polite">${escapeHtml(sizeMessage(p,size))}</span>`;
}
function syncCardPrice(card,p,size) {
    const rate=discountFor(p,size), amount=formatVND(getEffectiveSellPrice(p,size));
    const was=rate?`<del>${formatVND(p.sellPrice)}</del>`:'';
    const row=card.querySelector('.price-row');
    if(row)row.innerHTML=`<strong class="h-num ${rate?'text-danger':''}">${amount}</strong>${was}`;
    const box=card.querySelector('.pcard-img');
    if(box){
        let tags=box.querySelector('.pcard-tags');
        if(!tags && rate){
            tags=document.createElement('div');
            tags.className='pcard-tags';box.append(tags);
        }
        tags?.querySelector('.sale')?.remove();
        if(rate)tags.insertAdjacentHTML('afterbegin',`<span class="tag sale">-${rate}%</span>`);
    }
    const price=card.querySelector('.ad-c-price-reg,.ad-c-price-sale');
    if(price){
        price.className=rate?'ad-c-price-sale':'ad-c-price-reg';
        price.textContent=amount;
        card.querySelector('.ad-c-orig')?.remove();
        if(rate)price.insertAdjacentHTML('afterend',`<div class="ad-c-orig">${was} · -${rate}%</div>`);
    }
}
function updateSizeLabels(id) {
    const products=getPitchData().products;
    for(const el of document.querySelectorAll('[data-stock-id]')){
        if(id && id!==el.dataset.stockId) continue;
        const p=products.find(x=>x.id===el.dataset.stockId);
        if(!p)continue;
        const size=preferredSize(p), room=cartRoom(p,size,cart);
        const text=sizeMessage(p,size);
        if(el.textContent!==text)el.textContent=text;
        el.classList.toggle('text-danger',!room);
        const card=el.closest('.pcard,.ad-carousel-card,#wardrobeCaptionBar');
        if(!card)continue;
        if(p.sizeDiscounts)syncCardPrice(card,p,size);
        const select=card.querySelector('select');
        if(select)select.value=size;
        const button=card.querySelector('button[onclick^="addToCart"]');
        if(button){
            button.dataset.size=size;
            button.disabled=!room;
            button.textContent=room?(card.matches('.ad-carousel-card')?'+ ':'')+'Thêm vào giỏ':stockFor(p,size)?'Đã đủ':'Hết hàng';
        }
    }
}
window.addEventListener('openpitch:cart-updated',()=>updateSizeLabels());


function buildProductCardHtml(p) {
    const st = getProductStatus(p);
    const hasDisc = discountFor(p,preferredSize(p)) > 0;
    const [cover = "", second = ""] = getProductImages(p);
    const sizes = Array.isArray(p.sizes) ? p.sizes : [];
    const detailUrl = getProductDetailUrl(p.id);
    const isPosMgr = canManage("pos");
    const wished = wishlistIds.has(p.id);
    const sellable = getSellableStock(p);
    const id = escapeHtml(p.id);
    const icon = escapeHtml(p.icon || "bi-box-seam");
    const name = escapeHtml(p.name);

    if (sizes.length > 0 && (!cardSelectedSize[p.id] || !sizes.includes(cardSelectedSize[p.id]))) {
        cardSelectedSize[p.id] = sizes.find(s => stockFor(p,s)) || sizes[0];
    }
    const activeSize = preferredSize(p);
    const room = sizes.length ? cartRoom(p,activeSize,cart) : sellable;

    // Nhãn chỉ hiện khi có điều cần chú ý
    const tags = [];
    if (hasDisc) tags.push(`<span class="tag sale" title="${escapeHtml(p.promoLabel || "Khuyến mãi")}">-${discountFor(p,preferredSize(p))}%</span>`);
    if (st.isExpired && isPosMgr) tags.push(`<span class="tag bad">Hết hạn ${st.expiredQty}</span>`);
    else if (st.isNearExpiry) tags.push(`<span class="tag warn">Hạn ${formatDateVN(p.expiryDate)}</span>`);
    if (isPosMgr && st.isSlowMoving) tags.push(`<span class="tag">Tồn ${st.daysSinceSold} ngày</span>`);

    const rt = getProductRatingStats(p);
    const stockText = sellable <= 0 ? "Hết hàng" : (isPosMgr || st.isLowStock ? `Còn ${sellable} ${escapeHtml(p.unit)}` : "");

    return `
    <article class="pcard ${isPosMgr ? "is-pos" : ""} ${sellable <= 0 ? "is-out" : ""}" data-in>
        <div class="pcard-img">
            <a href="${detailUrl}" tabindex="-1" aria-hidden="true">${cover
                ? `<img src="${escapeHtml(cover)}" alt="" loading="lazy" onerror="handleProductImgError(this, '${icon}', false)">${second ? `<img class="alt" src="${escapeHtml(second)}" alt="" loading="lazy" onerror="this.remove()">` : ""}`
                : `<span class="product-img-fallback"><i class="bi ${icon}"></i></span>`}</a>
            ${tags.length ? `<div class="pcard-tags">${tags.join("")}</div>` : ""}
            <div class="pcard-tools">
                <button type="button" class="${wished ? "on" : ""}" aria-label="${wished ? "Bỏ yêu thích" : "Lưu yêu thích"}" title="${wished ? "Bỏ yêu thích" : "Lưu yêu thích"}" data-id="${id}" onclick="toggleWishlist(this.dataset.id, event)"><i class="bi ${wished ? "bi-heart-fill" : "bi-heart"}"></i></button>
                <button type="button" aria-label="Xem nhanh" title="Xem nhanh" data-id="${id}" onclick="openProductAlbum(this.dataset.id)"><i class="bi bi-eye"></i></button>
                ${isPosMgr ? `
                <button type="button" aria-label="Sửa sản phẩm" title="Sửa sản phẩm" data-id="${id}" onclick="openProductFormModal(this.dataset.id)"><i class="bi bi-pencil"></i></button>
                <button type="button" aria-label="Thêm ảnh" title="Thêm ảnh" data-id="${id}" onclick="triggerChangeProductImage(this.dataset.id)"><i class="bi bi-camera"></i></button>` : ""}
            </div>
        </div>
        <div class="pcard-body">
            <a href="${detailUrl}" class="pcard-name" title="${name}">${name}</a>
            <div class="pcard-meta">
                ${rt.count > 0
                    ? `<button type="button" data-id="${id}" onclick="openProductReviewsModal(this.dataset.id)" aria-label="${rt.avgDisplay} sao, xem ${rt.count} đánh giá"><i class="bi bi-star-fill"></i>${rt.avgDisplay} (${rt.count})</button>`
                    : ""}
                ${sizes.length ? sizeLabel(p,activeSize) : stockText ? `<span class="${sellable <= 0 || st.isLowStock ? "text-danger" : ""}">${stockText}</span>` : ""}
            </div>
            <div class="price-row">
                <strong class="h-num ${hasDisc ? "text-danger" : ""}">${formatVND(getEffectiveSellPrice(p,preferredSize(p)))}</strong>
                ${hasDisc ? `<del>${formatVND(p.sellPrice)}</del>` : ""}
            </div>
            <div class="pcard-buy">
                ${sizes.length ? `<select class="form-select form-select-sm" aria-label="Size ${name}" data-id="${id}" onchange="selectCardSize(this.dataset.id, this.value)">
                    ${sizes.map(sz => `<option value="${escapeHtml(sz)}" ${stockFor(p,sz) ? "" : "disabled"} ${sz === activeSize ? "selected" : ""}>${escapeHtml(sz)}</option>`).join("")}</select>` : ""}
                <button type="button" class="btn btn-soft btn-sm grow" ${room <= 0 ? "disabled" : ""} data-id="${id}" data-size="${escapeHtml(activeSize)}"
                    onclick="addToCart(this.dataset.id, this.dataset.size)">${room ? "Thêm vào giỏ" : sellable ? "Đã đủ" : "Hết hàng"}</button>
            </div>
        </div>
    </article>`;
}

// =========================================================
// GIÁ TREO QUẦN ÁO 3D TƯƠNG TÁC (SPRING PHYSICS)
// =========================================================
function opClamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function opSmooth(edge0, edge1, x) {
    const t = opClamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
}
function stopWardrobePhysics() {
    if (wardrobeRafId) {
        cancelAnimationFrame(wardrobeRafId);
        wardrobeRafId = null;
    }
}

function getHangerSvgMarkup(uid = 0) {
    return `
        <svg class="wardrobe-hanger-svg" viewBox="0 0 120 56" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M56 17 C56 9 60 5 64 5 C69 5 72 9 72 13 C72 17 68 20 60 22 L60 27" stroke="#525252" stroke-width="2.6" stroke-linecap="round"/>
            <path d="M60 26 L14 48 C10 50 11 54 16 54 L104 54 C109 54 110 50 106 48 L60 26 Z" fill="url(#woodGrad_${uid})" stroke="#78350F" stroke-opacity="0.35" stroke-width="1.2"/>
            <path d="M22 48 L98 48" stroke="#FDE68A" stroke-opacity="0.45" stroke-width="1.2"/>
            <defs>
                <linearGradient id="woodGrad_${uid}" x1="14" y1="26" x2="106" y2="54" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#D9A066"/>
                    <stop offset="50%" stop-color="#C68642"/>
                    <stop offset="100%" stop-color="#A66B2E"/>
                </linearGradient>
            </defs>
        </svg>`;
}

function renderWardrobeRail(filteredList) {
    stopWardrobePhysics();
    const previousId = wardrobeItemsState[wardrobeActiveIdx]?.prod.id;
    const onlyApparel = document.getElementById("wardrobeOnlyApparelToggle")?.checked;
    const railList = onlyApparel ? filteredList.filter(isApparelProduct) : [...filteredList];

    const layer = document.getElementById("wardrobeItemsLayer");
    const stageInner = document.getElementById("wardrobeStageInner");
    const countLabel = document.getElementById("wardrobeCountLabel");
    const captionBar = document.getElementById("wardrobeCaptionBar");
    if (!layer || !stageInner) return;

    if (railList.length === 0) {
        wardrobeItemsState = [];
        wardrobeLastRenderedList = [];
        wardrobeActiveIdx = -1;
        if (countLabel) countLabel.innerText = "";
        stageInner.style.width = "100%";
        layer.innerHTML = `
            <div class="empty">
                <i class="bi bi-tag"></i><strong>${filteredList.length ? "Không có quần áo trong mục này" : "Không có sản phẩm phù hợp"}</strong>
                ${filteredList.length
                    ? `<button type="button" class="btn btn-line" onclick="document.getElementById('wardrobeOnlyApparelToggle').checked=false; refreshShopViews();">Treo tất cả sản phẩm</button>`
                    : `<button type="button" class="btn btn-line" onclick="setPosViewMode('grid')">Xem dạng lưới</button>`}
            </div>`;
        if (captionBar) captionBar.innerHTML = "";
        return;
    }

    wardrobeLastRenderedList = railList;
    if (countLabel) countLabel.innerText = `${railList.length} mẫu`;

    const baseSlotGap = 86;
    const stageScroll = document.getElementById("wardrobeStageScroll");
    const availableW = Math.max(580, stageScroll ? stageScroll.clientWidth - 52 : 760);
    const neededW = Math.max(availableW, railList.length * baseSlotGap + 240);
    stageInner.style.width = neededW + "px";

    layer.innerHTML = "";
    wardrobeItemsState = [];

    const totalRestingSpan = (railList.length - 1) * baseSlotGap;
    const startX = (neededW - totalRestingSpan) / 2;

    railList.forEach((p, idx) => {
        const imgs = getProductImages(p);
        const coverSrc = imgs[0] || "";
        const hasDisc = discountFor(p,preferredSize(p)) > 0;
        const effPrice = getEffectiveSellPrice(p,preferredSize(p));
        const sizes = Array.isArray(p.sizes) ? p.sizes : [];
        if (sizes.length > 0 && (!cardSelectedSize[p.id] || !sizes.includes(cardSelectedSize[p.id]))) {
            cardSelectedSize[p.id] = sizes.find(s => stockFor(p,s)) || sizes[0];
        }

        const el = document.createElement("div");
        el.className = "wardrobe-item";
        el.dataset.idx = idx;

        const imgSideMarkup = coverSrc
            ? `<img src="${coverSrc}" alt="${escapeHtml(p.name)}" draggable="false" onerror="handleProductImgError(this, '${p.icon || "bi-box-seam"}', false)">`
            : `<div class="product-img-fallback"><i class="bi ${p.icon || "bi-person-badge"}"></i></div>`;

        const imgFrontMarkup = coverSrc
            ? `<img src="${coverSrc}" alt="${escapeHtml(p.name)}" draggable="false" onerror="handleProductImgError(this, '${p.icon || "bi-box-seam"}', false)">`
            : `<div class="product-img-fallback"><i class="bi ${p.icon || "bi-person-badge"}"></i></div>`;

        const shortPrice = shortShopPrice(effPrice);

        el.innerHTML = `
            <div class="wardrobe-hanger-pivot">
                ${getHangerSvgMarkup(idx)}
                <div class="wardrobe-tag">
                    <span class="wardrobe-tag-price ${hasDisc ? "is-promo" : ""}">${shortPrice}</span>
                    ${hasDisc ? `<span class="wardrobe-tag-badge">-${discountFor(p,preferredSize(p))}%</span>` : ""}
                </div>
                <div class="wardrobe-garment-box">
                    <div class="wardrobe-side">${imgSideMarkup}</div>
                    <div class="wardrobe-front">${imgFrontMarkup}</div>
                </div>
                <div class="wardrobe-floor-shadow"></div>
            </div>`;

        el.addEventListener("mouseenter", () => focusWardrobeItem(idx));
        el.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (wardrobeActiveIdx !== idx) focusWardrobeItem(idx);
            else takeDownWardrobeItem(idx);
        });

        layer.appendChild(el);
        const baseX = startX + idx * baseSlotGap;
        wardrobeItemsState.push({
            idx, prod: p, el,
            pivot: el.querySelector(".wardrobe-hanger-pivot"),
            tag: el.querySelector(".wardrobe-tag"),
            side: el.querySelector(".wardrobe-side"),
            front: el.querySelector(".wardrobe-front"),
            shadow: el.querySelector(".wardrobe-floor-shadow"),
            baseX, x: baseX, xv: 0, p: 0, pv: 0, sway: 0, swayV: 0
        });
    });

    stageInner.onclick = () => {
        wardrobeActiveIdx = -1;
        updateWardrobeCaption();
        ensureWardrobeLoop();
    };

    const previousIndex = railList.findIndex(p => p.id === previousId);
    wardrobeActiveIdx = previousIndex >= 0 ? previousIndex : Math.min(2, Math.floor(railList.length / 2));
    if (stageScroll) {
        const center = wardrobeItemsState[wardrobeActiveIdx].baseX + stageInner.offsetLeft;
        stageScroll.scrollLeft = center - stageScroll.clientWidth / 2;
    }
    wardrobeItemsState.forEach((it, i) => it.el.classList.toggle("is-active", i === wardrobeActiveIdx));
    updateWardrobeCaption();
    ensureWardrobeLoop();
}

function focusWardrobeItem(idx) {
    if (idx < 0 || idx >= wardrobeItemsState.length) return;
    const prevIdx = wardrobeActiveIdx;
    wardrobeActiveIdx = idx;
    wardrobeItemsState.forEach((it, i) => {
        it.el.classList.toggle("is-active", i === idx);
        if (i === idx && prevIdx !== idx) it.swayV += (prevIdx < idx ? -1.8 : 1.8);
    });
    const scrollWrap = document.getElementById("wardrobeStageScroll");
    const activeItem = wardrobeItemsState[idx];
    if (scrollWrap && activeItem && scrollWrap.scrollWidth > scrollWrap.clientWidth + 10) {
        scrollWrap.scrollTo({ left: Math.max(0, activeItem.baseX + document.getElementById("wardrobeStageInner").offsetLeft - scrollWrap.clientWidth / 2), behavior: opMotion.calm ? "instant" : "smooth" });
    }
    updateWardrobeCaption();
    ensureWardrobeLoop();
}

function stepWardrobeFocus(delta) {
    if (wardrobeItemsState.length === 0) return;
    const next = wardrobeActiveIdx === -1 ? 0 : (wardrobeActiveIdx + delta + wardrobeItemsState.length) % wardrobeItemsState.length;
    focusWardrobeItem(next);
}

function takeDownWardrobeItem(idx) {
    const it = wardrobeItemsState[idx];
    if (!it || !it.prod) return;
    it.el.classList.add("is-taking-down");
    it.pivot.style.transform = "translateY(16px) scale(1.04)";
    setTimeout(() => {
        it.el.classList.remove("is-taking-down");
        openProductAlbum(it.prod.id);
        ensureWardrobeLoop();
    }, 200);
}

function shortShopPrice(effPrice) {
    return effPrice >= 1000000
            ? (effPrice / 1000000).toFixed(effPrice % 1000000 === 0 ? 0 : 1) + "tr"
            : (effPrice >= 1000 ? Math.round(effPrice / 1000) + "k" : effPrice + "đ");
}
function selectWardrobeSize(prodId, size) {
    selectCardSize(prodId, size);
}

function updateWardrobeCaption() {
    const bar = document.getElementById("wardrobeCaptionBar");
    if (!bar) return;
    const it = wardrobeItemsState[wardrobeActiveIdx];
    if (!it || !it.prod) {
        bar.innerHTML = `<span class="muted">Rê chuột hoặc chạm vào một mẫu để xoay ra mặt trước.</span>`;
        return;
    }
    const p = it.prod;
    const rate = discountFor(p,preferredSize(p));
    const hasDisc = rate > 0;
    const sticker=it.el.querySelector('.wardrobe-tag');
    if(sticker && p.sizeDiscounts){
        const price=shortShopPrice(getEffectiveSellPrice(p,preferredSize(p)));
        sticker.innerHTML=`<span class="wardrobe-tag-price ${hasDisc?'is-promo':''}">${price}</span>${rate?`<span class="wardrobe-tag-badge">-${rate}%</span>`:''}`;
    }
    const sizes = Array.isArray(p.sizes) ? p.sizes : [];
    const activeSize = preferredSize(p);
    const id = escapeHtml(p.id);
    bar.innerHTML = `
        <div class="grow">
            <a href="${getProductDetailUrl(p.id)}" class="pcard-name">${escapeHtml(p.name)}</a>
            ${sizes.length?sizeLabel(p,activeSize):""}
            <div class="price-row"><strong class="h-num ${hasDisc ? "text-danger" : ""}">${formatVND(getEffectiveSellPrice(p,preferredSize(p)))}</strong>${hasDisc ? `<del>${formatVND(p.sellPrice)}</del>` : ""}</div>
        </div>
        ${sizes.length ? `<div class="sizes">${sizes.map(sz => `<button type="button" class="size-chip ${activeSize === sz ? "active" : ""}" data-id="${id}" data-size="${escapeHtml(sz)}" ${stockFor(p,sz)?"":"disabled"} onclick="selectWardrobeSize(this.dataset.id, this.dataset.size)">${escapeHtml(sz)}</button>`).join("")}</div>` : ""}
        <div class="row-x">
            <button type="button" class="btn btn-line" data-id="${id}" onclick="openProductAlbum(this.dataset.id)">Xem ảnh</button>
            <button type="button" class="btn btn-pitch" ${!cartRoom(p,activeSize,cart) ? "disabled" : ""} data-id="${id}" data-size="${escapeHtml(activeSize)}" onclick="addToCart(this.dataset.id, this.dataset.size)">Thêm vào giỏ</button>
        </div>`;
}

function turnWardrobeItem(it, target) {
    it.pv = (it.pv + (target - it.p) * 0.08) * 0.72;
    it.p += it.pv;
    const e = opClamp(it.p, 0, 1);
    const fade = opSmooth(0.18, 0.72, e);

    let pushOffset = 0;
    if (wardrobeActiveIdx !== -1 && it.idx !== wardrobeActiveIdx) {
        const activeItem = wardrobeItemsState[wardrobeActiveIdx];
        const expand = activeItem ? opClamp(activeItem.p, 0, 1) * 76 : 0;
        pushOffset = it.idx < wardrobeActiveIdx ? -expand : expand;
    }
    const targetX = it.baseX + pushOffset;
    const prevX = it.x;
    it.xv = (it.xv + (targetX - it.x) * 0.1) * 0.74;
    it.x += it.xv;

    const dx = it.x - prevX;
    it.swayV = (it.swayV + (-dx * 0.22 - it.sway * 0.12)) * 0.82;
    it.sway = opClamp(it.sway + it.swayV, -11, 11);

    it.el.style.transform = `translate3d(${it.x.toFixed(2)}px, 0, 0)`;
    it.pivot.style.transform = `rotateZ(${it.sway.toFixed(2)}deg)`;
    it.side.style.transform = `rotateY(${(e * 78).toFixed(2)}deg) scaleX(${(1 - e * 0.22).toFixed(3)})`;
    it.side.style.opacity = (1 - fade).toFixed(3);
    it.front.style.transform = `rotateY(${((1 - e) * -78).toFixed(2)}deg) scale(${(0.88 + e * 0.12).toFixed(3)})`;
    it.front.style.opacity = fade.toFixed(3);
    it.tag.style.transform = `translateX(${(e * 56).toFixed(1)}px) rotateZ(${opClamp(it.sway * 1.45 - it.pv * 18, -18, 18).toFixed(2)}deg)`;
    it.shadow.style.width = `${Math.round(46 + e * 108)}px`;
    it.shadow.style.opacity = (0.45 + e * 0.45).toFixed(2);

    return (
        Math.abs(target - it.p) > 0.001 || Math.abs(it.pv) > 0.001 ||
        Math.abs(targetX - it.x) > 0.2 || Math.abs(it.xv) > 0.1 ||
        Math.abs(it.sway) > 0.05 || Math.abs(it.swayV) > 0.05
    );
}

function ensureWardrobeLoop() {
    if (wardrobeRafId) return;
    const tick = () => {
        let moving = false;
        for (let i = 0; i < wardrobeItemsState.length; i++) {
            if (turnWardrobeItem(wardrobeItemsState[i], i === wardrobeActiveIdx ? 1 : 0)) moving = true;
        }
        if (moving && posViewMode === "rail") wardrobeRafId = requestAnimationFrame(tick);
        else wardrobeRafId = null;
    };
    wardrobeRafId = requestAnimationFrame(tick);
}

window.addEventListener("resize", () => {
    if (posViewMode === "rail" && wardrobeLastRenderedList.length > 0) {
        renderWardrobeRail(wardrobeLastRenderedList);
    }
});

// =========================================================
// ALBUM LIGHTBOX
// =========================================================
function openProductAlbum(prodId, startIdx = 0) {
    ensureShopModals();
    const db = getPitchData();
    const prod = db.products.find(p => p.id === prodId);
    if (!prod) return;
    activeAlbumProdId = prodId;
    const imgs = getProductImages(prod);
    activeAlbumIdx = Math.max(0, Math.min(startIdx, Math.max(0, imgs.length - 1)));
    renderAlbumModal();
    productAlbumModal.show();
}

function renderAlbumModal() {
    const db = getPitchData();
    const prod = db.products.find(p => p.id === activeAlbumProdId);
    if (!prod) return;

    const imgs = getProductImages(prod);
    if (activeAlbumIdx >= imgs.length) activeAlbumIdx = Math.max(0, imgs.length - 1);

    const st = getProductStatus(prod);
    const hasDisc = discountFor(prod,preferredSize(prod)) > 0;
    const effPrice = getEffectiveSellPrice(prod,preferredSize(prod));
    const sizes = Array.isArray(prod.sizes) ? prod.sizes : [];
    if (sizes.length > 0 && (!cardSelectedSize[prod.id] || !sizes.includes(cardSelectedSize[prod.id]))) {
        cardSelectedSize[prod.id] = preferredSize(prod);
    }

    document.getElementById("albumInfoName").innerText = prod.name;
    document.getElementById("albumInfoMeta").innerText =
        `${formatProductCategories(prod, ", ")}. ${sizes.length ? sizeMessage(prod,preferredSize(prod)) : getSellableStock(prod) > 0 ? `Còn ${getSellableStock(prod)} ${prod.unit}` : "Hết hàng"}` +
        (prod.expiryDate ? `, hạn dùng ${formatDateVN(prod.expiryDate)}` : "") + `. Mã ${prod.id}`;
    const detailLink = document.getElementById("albumDetailPageLink");
    if (detailLink) detailLink.href = getProductDetailUrl(prod.id);

    const badges = [];
    if (hasDisc) badges.push(`<span class="tag sale">-${discountFor(prod,preferredSize(prod))}%</span><span class="small muted">${escapeHtml(prod.promoLabel || "")}</span>`);
    if (st.isFoodUrgent) badges.push(`<span class="tag bad">${escapeHtml(st.expiryStatusText)}</span>`);
    document.getElementById("albumBadges").innerHTML = badges.join("");
    document.getElementById("albumBadges").classList.toggle("d-none", badges.length === 0);

    const rt = getProductRatingStats(prod);
    document.getElementById("albumRatingSummary").innerHTML = rt.count > 0
        ? `<button type="button" class="link small" onclick="openReviewsFromAlbum()">${renderStarsHtml(rt.avg)} ${rt.avgDisplay} (${rt.count} đánh giá)</button>`
        : `<button type="button" class="link small" onclick="openReviewsFromAlbum()">Chưa có đánh giá</button>`;

    document.getElementById("albumPriceBlock").innerHTML =
        `<strong class="h-num ${hasDisc ? "text-danger" : ""}">${formatVND(effPrice)}</strong>${hasDisc ? `<del>${formatVND(prod.sellPrice)}</del>` : ""}`;

    const stage = document.getElementById("albumMainDisplay");
    if (imgs.length > 0) {
        stage.innerHTML = `<img src="${imgs[activeAlbumIdx]}" alt="${escapeHtml(prod.name)}" onerror="handleProductImgError(this, '${prod.icon || "bi-box-seam"}', false)">`;
    } else {
        stage.innerHTML = `<div class="product-img-fallback"><i class="bi ${prod.icon || "bi-image"}"></i></div>`;
    }

    document.getElementById("albumCounter").innerText = imgs.length > 0 ? `${activeAlbumIdx + 1} / ${imgs.length}` : "0 / 0";
    document.getElementById("albumPrevBtn").classList.toggle("d-none", imgs.length <= 1);
    document.getElementById("albumNextBtn").classList.toggle("d-none", imgs.length <= 1);

    const isPosMgr = canManage("pos");
    document.getElementById("albumAdminTools").classList.toggle("d-none", !isPosMgr);
    document.getElementById("albumEditProdBtn").classList.toggle("d-none", !isPosMgr);
    document.getElementById("btnSetCoverImg").disabled = imgs.length <= 1 || activeAlbumIdx === 0;
    document.getElementById("btnDeleteAlbumImg").disabled = imgs.length === 0;

    document.getElementById("albumThumbStrip").innerHTML = imgs.map((src, idx) => `<button type="button" class="${idx === activeAlbumIdx ? "active" : ""}" aria-label="Ảnh ${idx + 1}" onclick="jumpToAlbumImage(${idx})"><img src="${src}" alt="" loading="lazy"></button>`).join("");

    document.getElementById("albumAddBtn").disabled = !cartRoom(prod,preferredSize(prod),cart);
    const sizeSec = document.getElementById("albumSizeSection");
    const sizeBox = document.getElementById("albumSizePills");
    if (sizes.length > 0) {
        sizeSec.classList.remove("d-none");
        const curSz = cardSelectedSize[prod.id];
        sizeBox.innerHTML = sizes.map(sz => `
            <button type="button" class="size-chip ${curSz === sz ? "active" : ""}"
                data-id="${escapeHtml(prod.id)}" data-size="${escapeHtml(sz)}" ${stockFor(prod,sz)?"":"disabled"} onclick="selectAlbumSize(this.dataset.id,this.dataset.size)">${escapeHtml(sz)}</button>`).join("");
    } else {
        sizeSec.classList.add("d-none");
    }
}

function stepAlbum(delta) {
    const db = getPitchData();
    const prod = db.products.find(p => p.id === activeAlbumProdId);
    if (!prod) return;
    const imgs = getProductImages(prod);
    if (imgs.length <= 1) return;
    activeAlbumIdx = (activeAlbumIdx + delta + imgs.length) % imgs.length;
    renderAlbumModal();
}

function jumpToAlbumImage(idx) { activeAlbumIdx = idx; renderAlbumModal(); }

function selectAlbumSize(prodId, size) {
    cardSelectedSize[prodId] = size;
    renderAlbumModal();
    refreshShopViews();
}

function triggerAddAlbumImages() {
    let input = document.getElementById("albumMultiUploadInput");
    if (!input) {
        input = document.createElement("input");
        input.type = "file";
        input.id = "albumMultiUploadInput";
        input.accept = "image/*";
        input.multiple = true;
        input.style.display = "none";
        input.addEventListener("change", (ev) => {
            const files = Array.from(ev.target.files || []);
            if (files.length === 0 || !activeAlbumProdId) return;
            let processed = 0;
            const newUrls = [];
            files.forEach(file => {
                compressImageToDataURL(file, 640, 0.78, (dataUrl) => {
                    newUrls.push(dataUrl);
                    processed++;
                    if (processed === files.length) {
                        const db = getPitchData();
                        const prod = db.products.find(x => x.id === activeAlbumProdId);
                        if (prod) {
                            prod.images = [...getProductImages(prod), ...newUrls];
                            prod.image = prod.images[0];
                            if (savePitchData(db)) {
                                activeAlbumIdx = prod.images.length - 1;
                                renderAlbumModal();
                                refreshShopViews();
                                showToast(`Đã thêm ${newUrls.length} ảnh mới vào album của "${prod.name}"!`, "success");
                            }
                        }
                    }
                });
            });
            ev.target.value = "";
        });
        document.body.appendChild(input);
    }
    input.click();
}

function setCurrentAsCover() {
    const db = getPitchData();
    const prod = db.products.find(p => p.id === activeAlbumProdId);
    if (!prod) return;
    const imgs = getProductImages(prod);
    if (activeAlbumIdx <= 0 || activeAlbumIdx >= imgs.length) return;
    const [picked] = imgs.splice(activeAlbumIdx, 1);
    imgs.unshift(picked);
    prod.images = imgs;
    prod.image = imgs[0];
    savePitchData(db);
    activeAlbumIdx = 0;
    renderAlbumModal();
    refreshShopViews();
    showToast("Đã đặt làm ảnh đại diện chính!", "success");
}

function deleteCurrentAlbumImage() {
    opConfirm({
        title: "Xóa ảnh khỏi album",
        message: "Bạn có chắc chắn muốn xóa ảnh này khỏi album sản phẩm?",
        confirmText: "Xóa ảnh",
        danger: true
    }).then(ok => {
        if (!ok) return;
        const db = getPitchData();
        const prod = db.products.find(p => p.id === activeAlbumProdId);
        if (!prod) return;
        const imgs = getProductImages(prod);
        imgs.splice(activeAlbumIdx, 1);
        prod.images = imgs;
        prod.image = imgs[0] || "";
        savePitchData(db);
        activeAlbumIdx = Math.max(0, activeAlbumIdx - 1);
        renderAlbumModal();
        refreshShopViews();
        showToast("Đã xóa ảnh khỏi album.", "info");
    });
}

function addFromAlbumToCart() {
    if (!activeAlbumProdId) return;
    if(!addToCart(activeAlbumProdId, cardSelectedSize[activeAlbumProdId] || ""))return;
    productAlbumModal.hide();
}

function editProductFromAlbum() {
    const pid = activeAlbumProdId;
    productAlbumModal.hide();
    setTimeout(() => openProductFormModal(pid), 200);
}

document.addEventListener("keydown", (e) => {
    const modalEl = document.getElementById("productAlbumModal");
    if (!modalEl || !modalEl.classList.contains("show")) return;
    if (e.key === "ArrowLeft") stepAlbum(-1);
    if (e.key === "ArrowRight") stepAlbum(1);
});

// =========================================================
// QUẢN LÝ DANH MỤC
// =========================================================
function openCategoryModal() {
    ensureShopModals();
    renderCategoryManageList();
    categoryModal.show();
}

function renderCategoryManageList() {
    const db = getPitchData();
    const cats = db.categories || [];
    const box = document.getElementById("categoryManageList");
    if (!box) return;
    box.innerHTML = cats.map(cat => {
        const count = db.products.filter(p => productHasCategory(p, cat)).length;
        const isCore = ["Nước uống", "Đồ ăn", "Phụ kiện"].includes(cat);
        return `
            <div class="row-x between">
                <span><strong>${escapeHtml(cat)}</strong> <span class="small muted">${count} sản phẩm</span></span>
                ${isCore ? `<span class="small muted">Mặc định</span>`
                    : `<button type="button" class="btn btn-ghost bad btn-icon btn-sm" aria-label="Xóa danh mục ${escapeHtml(cat)}" data-cat="${escapeHtml(cat)}" onclick="deleteCategory(this.dataset.cat)"><i class="bi bi-trash"></i></button>`}
            </div>`;
    }).join("");
}

function addNewCategory(e) {
    e.preventDefault();
    const input = document.getElementById("newCatNameInput");
    const name = input.value.trim();
    if (!name) return;
    quickAddCategory(name);
    input.value = "";
}

function quickAddCategory(name) {
    const db = getPitchData();
    if (!db.categories) db.categories = ["Nước uống", "Đồ ăn", "Phụ kiện"];
    if (db.categories.some(c => c.toLowerCase() === name.toLowerCase())) {
        showToast(`Danh mục "${name}" đã tồn tại!`, "warning");
        return;
    }
    db.categories.push(name);
    savePitchData(db);
    renderCategoryManageList();
    refreshShopViews();
    showToast(`Đã tạo thêm danh mục "${name}"!`, "success");
}

function deleteCategory(name) {
    opConfirm({
        title: "Xóa thanh danh mục",
        message: `Xóa danh mục "${name}"? Các sản phẩm thuộc danh mục này sẽ được chuyển về "Phụ kiện".`,
        confirmText: "Xóa danh mục",
        danger: true
    }).then(ok => {
        if (!ok) return;
        const db = getPitchData();
        db.categories = (db.categories || []).filter(c => c !== name);
        db.products.forEach(p => {
            const remaining = getProductCategories(p).filter(c => c.toLowerCase() !== name.toLowerCase());
            p.categories = remaining.length > 0 ? remaining : ["Phụ kiện"];
            p.category = p.categories[0];
        });
        savePitchData(db);
        renderCategoryManageList();
        refreshShopViews();
        showToast(`Đã xóa danh mục "${name}".`, "info");
    });
}

// =========================================================
// FORM THÊM / SỬA SẢN PHẨM + UPLOAD ẢNH NHANH
// =========================================================
function updateInitialStockCostPreview() {
    const isEdit = Boolean(document.getElementById("editProdId")?.value);
    const box = document.getElementById("initialImportNotice");
    if (!box) return;
    if (isEdit) { box.classList.add("d-none"); return; }
    const qty = Number(document.getElementById("prodFormStock").value) || 0;
    const cost = Number(document.getElementById("prodFormCost").value) || 0;
    if (qty > 0 && cost > 0) {
        document.getElementById("initialImportCostText").innerText = `-${formatVND(qty * cost)}`;
        box.classList.remove("d-none");
    } else {
        box.classList.add("d-none");
    }
}

function renderFormCategoryPicker() {
    const db = getPitchData();
    // Trang Kho quản lý cả nước uống; trong Cửa hàng chỉ có đồ thể thao
    const usable = c => isShopCategory(c) || (c === DRINK_CATEGORY && getCurrentFile() === "inventory.html");
    const allCats = [...new Set([...(db.categories || ["Phụ kiện"]).filter(usable), ...formSelectedCategories])];
    const box = document.getElementById("prodFormCatChips");
    const countEl = document.getElementById("prodFormCatCount");
    if (!box) return;
    box.innerHTML = allCats.map(cat => {
        const isSel = formSelectedCategories.some(c => c.toLowerCase() === cat.toLowerCase());
        return `<button type="button" class="chip ${isSel ? "active" : ""}" aria-pressed="${isSel}" data-cat="${escapeHtml(cat)}" onclick="toggleFormCategory(this.dataset.cat)">${escapeHtml(cat)}</button>`;
    }).join("");
    if (countEl) countEl.innerText = formSelectedCategories.length ? `(đã chọn ${formSelectedCategories.length})` : "(chọn ít nhất 1)";
}

function toggleFormCategory(cat) {
    const idx = formSelectedCategories.findIndex(c => c.toLowerCase() === cat.toLowerCase());
    if (idx !== -1) {
        formSelectedCategories.splice(idx, 1);
    } else {
        formSelectedCategories.push(cat);
    }
    renderFormCategoryPicker();
}

function addQuickCategoryInProductForm() {
    const input = document.getElementById("prodFormQuickCatInput");
    if (!input) return;
    const name = input.value.trim();
    if (!name) return;
    const db = getPitchData();
    if (!db.categories) db.categories = ["Nước uống", "Đồ ăn", "Phụ kiện"];
    const existing = db.categories.find(c => c.toLowerCase() === name.toLowerCase());
    const finalName = existing || name;
    if (!existing) {
        db.categories.push(finalName);
        savePitchData(db);
        refreshShopViews();
    }
    if (!formSelectedCategories.some(c => c.toLowerCase() === finalName.toLowerCase())) {
        formSelectedCategories.push(finalName);
    }
    input.value = "";
    renderFormCategoryPicker();
    showToast(`Đã chọn danh mục "${finalName}"!`, "success");
}

function openProductFormModal(prodId = "", defaultCat = "") {
    ensureShopModals();
    const db = getPitchData();
    const cats = db.categories || ["Nước uống", "Đồ ăn", "Phụ kiện"];
    const quickCatIn = document.getElementById("prodFormQuickCatInput");
    if (quickCatIn) quickCatIn.value = "";

    document.getElementById("prodFormImageFiles").value = "";
    const supSel = document.getElementById("prodFormSupplier");
    supSel.innerHTML = (db.suppliers || []).length > 0
        ? db.suppliers.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join("")
        : `<option value="">-- Chưa có nhà cung cấp --</option>`;

    const stockInput = document.getElementById("prodFormStock");
    const stockLockIcon = document.getElementById("stockLockIcon");
    const stockLockedNotice = document.getElementById("stockLockedNotice");

    if (prodId) {
        const p = db.products.find(x => x.id === prodId);
        if (!p) return;
        document.getElementById("prodFormTitle").innerText = `Sửa: ${p.name}`;
        document.getElementById("editProdId").value = p.id;
        document.getElementById("prodFormName").value = p.name;
        formSelectedCategories = [...getProductCategories(p)];
        document.getElementById("prodFormUnit").value = p.unit;
        const expInEdit = document.getElementById("prodFormExpiry");
        expInEdit.value = p.expiryDate || "";
        expInEdit.disabled = true;
        expInEdit.title = "HSD được quản lý theo từng lô hàng tại trang Kho hàng & NCC";
        document.getElementById("prodFormExpiryLabel").innerText = "Hạn dùng gần nhất";
        document.getElementById("prodFormCost").value = p.costPrice;
        document.getElementById("prodFormPrice").value = p.sellPrice;
        stockInput.value = p.stock;
        stockInput.disabled = true;
        stockLockIcon.classList.remove("d-none");
        stockLockedNotice.classList.remove("d-none");
        document.getElementById("stockGoInventoryLink").href = `inventory.html?import=${encodeURIComponent(p.id)}`;
        document.getElementById("prodFormMin").value = p.minStock;
        if (p.supplierId) supSel.value = p.supplierId;
        document.getElementById("btnDeleteProdInForm").classList.remove("d-none");

        formImagesTemp = [...getProductImages(p)];
        const existingSizes = Array.isArray(p.sizes) ? [...p.sizes] : [];
        let mode = "none";
        if (existingSizes.length > 0) mode = existingSizes.some(s => /^\d+$/.test(s)) ? "shoe" : "apparel";
        document.getElementById(mode === "none" ? "sizeModeNone" : (mode === "apparel" ? "sizeModeApparel" : "sizeModeShoe")).checked = true;
        formSizePool = mode === "apparel" ? [...new Set([...APPAREL_SIZES, ...existingSizes])] : (mode === "shoe" ? [...new Set([...SHOE_SIZES, ...existingSizes])] : []);
        formSelectedSizes = existingSizes;
    } else {
        document.getElementById("prodFormTitle").innerText = "Thêm sản phẩm";
        document.getElementById("editProdId").value = "";
        document.getElementById("prodFormName").value = "";
        formSelectedCategories = (defaultCat && cats.includes(defaultCat)) ? [defaultCat] : [cats.find(isShopCategory) || 'Phụ kiện'];
        document.getElementById("prodFormUnit").value = "Cái";
        const expInNew = document.getElementById("prodFormExpiry");
        expInNew.value = "";
        expInNew.disabled = false;
        expInNew.title = "";
        document.getElementById("prodFormExpiryLabel").innerText = "Hạn dùng lô đầu";
        document.getElementById("prodFormCost").value = 10000;
        document.getElementById("prodFormPrice").value = 20000;
        stockInput.value = 0;
        stockInput.disabled = false;
        stockLockIcon.classList.add("d-none");
        stockLockedNotice.classList.add("d-none");
        document.getElementById("prodFormCreateImport").checked = true;
        document.getElementById("prodFormMin").value = 5;
        document.getElementById("btnDeleteProdInForm").classList.add("d-none");
        formImagesTemp = [];
        document.getElementById("sizeModeNone").checked = true;
        formSizePool = [];
        formSelectedSizes = [];
    }

    renderFormCategoryPicker();
    renderFormSizePicker();
    renderFormImagePreview();
    updateInitialStockCostPreview();
    productFormModal.show();
}

function onSizeModeChange() {
    const mode = document.querySelector('input[name="sizeMode"]:checked').value;
    if (mode === "none") { formSizePool = []; formSelectedSizes = []; }
    else if (mode === "apparel") { formSizePool = [...APPAREL_SIZES]; formSelectedSizes = [...APPAREL_SIZES]; }
    else { formSizePool = [...SHOE_SIZES]; formSelectedSizes = [...DEFAULT_SHOE_SELECTED]; }
    renderFormSizePicker();
}

function renderFormSizePicker() {
    const mode = document.querySelector('input[name="sizeMode"]:checked').value;
    const box = document.getElementById("sizePickerBox");
    const pills = document.getElementById("sizeFormPills");
    if (mode === "none") { box.classList.add("d-none"); return; }
    box.classList.remove("d-none");
    pills.innerHTML = formSizePool.map(sz => {
        const active = formSelectedSizes.includes(sz);
        return `<button type="button" class="size-chip ${active ? "active" : ""}" onclick="toggleFormSize('${sz.replace(/'/g, "\\'")}')">${escapeHtml(sz)}</button>`;
    }).join("");
}

function toggleFormSize(sz) {
    if (formSelectedSizes.includes(sz)) formSelectedSizes = formSelectedSizes.filter(x => x !== sz);
    else formSelectedSizes.push(sz);
    renderFormSizePicker();
}

function addCustomSizeToForm() {
    const input = document.getElementById("customSizeInput");
    const val = input.value.trim().toUpperCase();
    if (!val) return;
    if (!formSizePool.includes(val)) formSizePool.push(val);
    if (!formSelectedSizes.includes(val)) formSelectedSizes.push(val);
    input.value = "";
    renderFormSizePicker();
}

const MAX_IMAGES_PER_PRODUCT = 8;
const LOCAL_STORAGE_SOFT_LIMIT_KB = 3600;   // chừa chỗ trống dưới trần ~5MB của trình duyệt

// Thêm ảnh bằng đường dẫn tương đối (không tốn localStorage)
function addFormImagePath() {
    const input = document.getElementById("prodFormImagePath");
    const val = (input.value || "").trim().replace(/^\.?\//, "");
    if (!val) return;
    if (!/^assets\/img\/[\w\-./%]+\.(jpe?g|png|webp|avif|gif|svg)$/i.test(val) || val.includes("..")) {
        showToast("Đường dẫn phải có dạng assets/img/ten-thu-muc/ten-anh.jpg (jpg, png, webp, avif, gif, svg).", "warning");
        return;
    }
    if (formImagesTemp.length >= MAX_IMAGES_PER_PRODUCT) {
        showToast(`Mỗi sản phẩm tối đa ${MAX_IMAGES_PER_PRODUCT} ảnh.`, "warning");
        return;
    }
    if (formImagesTemp.includes(val)) {
        showToast("Ảnh này đã có trong album.", "info");
        return;
    }
    formImagesTemp.push(val);
    input.value = "";
    renderFormImagePreview();
}

function handleFormImageFiles(e) {
    let files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    const usage = typeof getLocalStorageUsageKB === "function" ? getLocalStorageUsageKB() : 0;
    if (usage > LOCAL_STORAGE_SOFT_LIMIT_KB) {
        showToast(`Bộ nhớ trình duyệt đã dùng ~${usage} KB — hãy dùng đường dẫn ảnh assets/img/... thay vì tải ảnh trực tiếp.`, "danger");
        return;
    }
    const room = MAX_IMAGES_PER_PRODUCT - formImagesTemp.length;
    if (room <= 0) {
        showToast(`Mỗi sản phẩm tối đa ${MAX_IMAGES_PER_PRODUCT} ảnh.`, "warning");
        return;
    }
    if (files.length > room) {
        showToast(`Chỉ nhận thêm ${room} ảnh (tối đa ${MAX_IMAGES_PER_PRODUCT}/sản phẩm).`, "info");
        files = files.slice(0, room);
    }
    let done = 0;
    files.forEach(file => {
        // Nén mạnh hơn (560px, chất lượng 0.7) để mỗi ảnh chỉ vài chục KB
        compressImageToDataURL(file, 560, 0.7, (dataUrl) => {
            formImagesTemp.push(dataUrl);
            done++;
            if (done === files.length) {
                renderFormImagePreview();
                const kb = Math.round(files.length ? dataUrl.length / 1024 : 0);
                showToast(`Đã thêm ${files.length} ảnh (≈${kb} KB/ảnh, lưu trong trình duyệt). Nên chép ảnh vào assets/img/ để nhẹ hơn.`, "info");
            }
        });
    });
}

function removeFormTempImage(idx) {
    formImagesTemp.splice(idx, 1);
    renderFormImagePreview();
}

function renderFormImagePreview() {
    const box = document.getElementById("prodFormImagePreview");
    box.innerHTML = formImagesTemp.map((src, i) => `
        <div><img src="${escapeHtml(src)}" alt="Ảnh ${i + 1}">
            <button type="button" aria-label="Bỏ ảnh ${i + 1}" onclick="removeFormTempImage(${i})"><i class="bi bi-x"></i></button></div>`).join("");
}

function saveProductForm(e) {
    e.preventDefault();
    const db = getPitchData();
    const editId = document.getElementById("editProdId").value;
    if (!Array.isArray(formSelectedCategories) || formSelectedCategories.length === 0) {
        showToast("Vui lòng chọn ít nhất 1 danh mục cho sản phẩm!", "warning");
        return;
    }
    const selectedCats = [...formSelectedCategories];
    const cat = selectedCats[0];
    const sizeMode = document.querySelector('input[name="sizeMode"]:checked').value;
    const iconMap = { "Nước uống": "bi-cup-straw", "Đồ ăn": "bi-egg-fried", "Phụ kiện": "bi-universal-access" };
    const supId = document.getElementById("prodFormSupplier").value || ((db.suppliers && db.suppliers[0]) ? db.suppliers[0].id : "");

    const sellPrice = Number(document.getElementById("prodFormPrice").value);
    const costPrice = Number(document.getElementById("prodFormCost").value);
    if (sellPrice < 0 || costPrice < 0) {
        showToast("Giá nhập và giá bán phải lớn hơn hoặc bằng 0!", "warning");
        return;
    }

    // Đảm bảo tất cả danh mục đã chọn đều có trong danh sách thanh danh mục
    if (!Array.isArray(db.categories)) db.categories = ["Nước uống", "Đồ ăn", "Phụ kiện"];
    selectedCats.forEach(c => {
        if (c && !db.categories.includes(c)) db.categories.push(c);
    });

    const basePayload = {
        name: document.getElementById("prodFormName").value.trim(),
        category: cat,
        categories: selectedCats,
        unit: document.getElementById("prodFormUnit").value.trim(),
        supplierId: supId,
        costPrice,
        sellPrice,
        minStock: Number(document.getElementById("prodFormMin").value),
        sizeType: sizeMode,
        sizes: sizeMode === "none" ? [] : [...formSelectedSizes],
        images: [...formImagesTemp],
        image: formImagesTemp[0] || ""
    };

    if (!basePayload.name) {
        showToast("Vui lòng nhập tên sản phẩm!", "warning");
        return;
    }
    const dupName = db.products.find(x => x.id !== editId && String(x.name).trim().toLowerCase() === basePayload.name.toLowerCase());
    if (dupName) {
        showToast(`Đã có sản phẩm tên "${dupName.name}" (${dupName.id}). Hãy dùng tên khác hoặc nhập thêm lô ở trang Kho.`, "warning");
        return;
    }
    if (!Number.isFinite(basePayload.minStock) || basePayload.minStock < 0) {
        showToast("Định mức tồn tối thiểu phải lớn hơn hoặc bằng 0!", "warning");
        return;
    }
    const formExpiry = document.getElementById("prodFormExpiry").value || "";

    let toastMsg = "";
    if (editId) {
        const prod = db.products.find(x => x.id === editId);
        if (prod) {
            const lockedSizes = [...prod.lots, ...(db.webOrders || []).filter(o => o.status !== 'cancelled')
                .flatMap(o => o.items.filter(i => i.productId === editId))];
            if (lockedSizes.some(l => l.size && !basePayload.sizes.includes(l.size))) {
                return showToast("Cỡ này còn tồn kho hoặc có đơn đang xử lý.", "warning");
            }
            Object.assign(prod, basePayload);
            cart.forEach(c => {
                if (c.id === editId) {
                    c.name = prod.name;
                    c.originalPrice = prod.sellPrice;
                    c.price = getEffectiveSellPrice(prod,c.size);
                }
            });
            persistSharedShopCart();
        }
        toastMsg = `Đã cập nhật thông tin "${basePayload.name}"!`;
    } else {
        const initStock = Math.max(0, Math.floor(Number(document.getElementById("prodFormStock").value) || 0));
        const shouldLogImport = document.getElementById("prodFormCreateImport").checked;
        const isFoodNew = selectedCats.some(c => String(c).toLowerCase() === "đồ ăn");
        if (initStock > 0 && (isFoodNew || selectedCats.includes('Nước uống')) && !formExpiry) {
            showToast("Lô đồ ăn hoặc nước uống cần có hạn dùng.", "warning");
            return;
        }
        if (initStock > 0 && formExpiry && formExpiry < getTodayISO()) {
            showToast("HSD của lô đầu tiên đã qua — không thể nhập lô hàng hết hạn!", "danger");
            return;
        }
        const newProd = {
            id: genId("SP"),
            lastSoldDate: getTodayISO(),
            discountPercent: 0,
            promoLabel: "",
            reviews: [],
            icon: iconMap[cat] || "bi-box-seam",
            stock: 0,
            lots: [],
            expiryDate: "",
            ...basePayload
        };
        db.products.push(newProd);

        let firstLot = null;
        if (initStock > 0) {
            firstLot = addStockLot(newProd, { qty: initStock, expiryDate: formExpiry, costPrice: newProd.costPrice, supplierId: supId });
        }

        if (initStock > 0 && shouldLogImport) {
            const today = getTodayISO();
            const nowTime = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
            db.inventoryLogs.unshift({
                id: genId("NK"),
                date: today,
                time: `${today} ${nowTime}`,
                productId: newProd.id,
                productName: newProd.name,
                supplierName: getSupplierName(db, supId),
                lotId: firstLot ? firstLot.lotId : undefined,
                expiryDate: formExpiry || undefined,
                type: "IMPORT",
                qty: initStock,
                costPrice: newProd.costPrice,
                note: "Nhập lô hàng đầu tiên khi tạo sản phẩm mới"
            });
            toastMsg = `Đã thêm "${newProd.name}" & lập phiếu nhập kho (-${formatVND(initStock * newProd.costPrice)})!`;
        } else {
            toastMsg = `Đã thêm "${newProd.name}" vào danh mục ${selectedCats.join(", ")}!`;
        }
    }

    if (savePitchData(db)) {
        productFormModal.hide();
        refreshShopViews();
        showToast(toastMsg, "success");
    }
}

function deleteProductInForm() {
    const editId = document.getElementById("editProdId").value;
    if (!editId) return;
    const store = getPitchData();
    if (store.products.some(p => p.id === editId && p.stock > 0) ||
        heldQty(store, editId) || store.bookings.some(b => b.drinks?.some(d => d.productId === editId))) {
        return showToast("Sản phẩm còn tồn, có đơn giữ hàng hoặc gắn với lịch sân.", "warning");
    }
    opConfirm({
        title: "Xóa sản phẩm",
        message: "Bạn có chắc chắn muốn xóa sản phẩm này khỏi danh mục cửa hàng?",
        confirmText: "Xóa vĩnh viễn",
        danger: true
    }).then(ok => {
        if (!ok) return;
        const db = getPitchData();
        db.products = db.products.filter(p => p.id !== editId);
        savePitchData(db);
        cart = cart.filter(c => c.id !== editId);
        persistSharedShopCart();
        productFormModal.hide();
        showToast("Đã xóa sản phẩm.", "info");
        if (window.location.pathname.toLowerCase().endsWith("product.html")) {
            window.location.href = "pos-products.html";
        } else {
            refreshShopViews();
        }
    });
}

function triggerChangeProductImage(prodId) {
    editingImageProdId = prodId;
    let input = document.getElementById("quickProdImageInput");
    if (!input) {
        input = document.createElement("input");
        input.type = "file";
        input.id = "quickProdImageInput";
        input.accept = "image/*";
        input.multiple = true;
        input.style.display = "none";
        input.addEventListener("change", (ev) => {
            const files = Array.from(ev.target.files || []);
            if (files.length === 0 || !editingImageProdId) return;
            let done = 0;
            const newUrls = [];
            files.forEach(file => {
                compressImageToDataURL(file, 640, 0.78, (dataUrl) => {
                    newUrls.push(dataUrl);
                    done++;
                    if (done === files.length) {
                        const db = getPitchData();
                        const prod = db.products.find(x => x.id === editingImageProdId);
                        if (prod) {
                            prod.images = [...newUrls, ...getProductImages(prod)];
                            prod.image = prod.images[0];
                            if (savePitchData(db)) {
                                refreshShopViews();
                                showToast(`Đã cập nhật ${newUrls.length} ảnh mới cho "${prod.name}"!`, "success");
                            }
                        }
                    }
                });
            });
            ev.target.value = "";
        });
        document.body.appendChild(input);
    }
    input.click();
}

// =========================================================
// CHỌN MÓN KHUYẾN MÃI & VOUCHER
// =========================================================
function openItemPromoModal(preset = "") {
    ensureShopModals();
    selectedPromoIds.clear();
    document.getElementById("promoModalSearch").value = "";
    const db = getPitchData();
    if (preset === "foodUrgent") {
        db.products.forEach(p => { if (getProductStatus(p).isFoodUrgent) selectedPromoIds.add(p.id); });
        document.getElementById("bulkPromoPercent").value = 30;
        document.getElementById("bulkPromoLabel").value = "Xả đồ ăn sắp hết hạn";
    } else {
        db.products.filter(isShopProduct).forEach(p => { if (bestDiscount(p) > 0) selectedPromoIds.add(p.id); });
    }
    renderItemPromoChecklist();
    itemPromoModal.show();
}

function renderItemPromoChecklist() {
    const db = getPitchData();
    const kw = opNormalize(document.getElementById("promoModalSearch").value || "");
    const tbody = document.getElementById("promoChecklistBody");
    const filtered = db.products.filter(isShopProduct).filter(p => !kw || opNormalize(`${p.name} ${formatProductCategories(p, " ")}`).includes(kw));
    filtered.sort((a, b) => selectedPromoIds.has(b.id) - selectedPromoIds.has(a.id));
    tbody.innerHTML = filtered.map(p => {
        const st = getProductStatus(p);
        const checked = selectedPromoIds.has(p.id) ? "checked" : "";
        const hasDisc = bestDiscount(p) > 0;
        const id = escapeHtml(p.id);
        return `
            <tr data-id="${id}" onclick="togglePromoCheckbox(this.dataset.id)">
                <td onclick="event.stopPropagation()"><input type="checkbox" class="form-check-input" id="chk_promo_${id}" aria-label="Chọn ${escapeHtml(p.name)}" ${checked} data-id="${id}" onchange="togglePromoCheckbox(this.dataset.id, this.checked)"></td>
                <td><strong>${escapeHtml(p.name)}</strong><div class="sub">${escapeHtml(formatProductCategories(p, ", "))}, tồn ${p.stock} ${escapeHtml(p.unit)}</div></td>
                <td class="end">${formatVND(p.sellPrice)}</td>
                <td>${p.expiryDate ? `<span class="${st.isNearExpiry || st.isExpired ? "text-danger" : ""}">${formatDateVN(p.expiryDate)}</span>` : "–"}</td>
                <td>${hasDisc ? `<span class="tag sale">${discountText(p)}</span>` : "–"}</td>
            </tr>`;
    }).join("");
    document.getElementById("selectedPromoCount").innerText = selectedPromoIds.size;
}

function togglePromoCheckbox(prodId, explicitState) {
    const shouldCheck = explicitState !== undefined ? explicitState : !selectedPromoIds.has(prodId);
    if (shouldCheck) selectedPromoIds.add(prodId);
    else selectedPromoIds.delete(prodId);
    const el = document.getElementById("chk_promo_" + prodId);
    if (el) el.checked = shouldCheck;
    document.getElementById("selectedPromoCount").innerText = selectedPromoIds.size;
}

function quickSelectPromoItems(mode) {
    const db = getPitchData();
    selectedPromoIds.clear();
    if (mode === "foodUrgent") {
        db.products.forEach(p => { if (getProductStatus(p).isFoodUrgent) selectedPromoIds.add(p.id); });
        document.getElementById("bulkPromoPercent").value = 30;
        document.getElementById("bulkPromoLabel").value = "Xả đồ ăn sắp hết hạn";
    } else if (mode === "needsPromo") {
        db.products.filter(isShopProduct).forEach(p => { if (getProductStatus(p).needsPromo) selectedPromoIds.add(p.id); });
        document.getElementById("bulkPromoPercent").value = 25;
        document.getElementById("bulkPromoLabel").value = "Xả hàng cận HSD / tồn kho";
    }
    renderItemPromoChecklist();
}

function setBulkPercent(val) { document.getElementById("bulkPromoPercent").value = val; }

function applySelectedItemsPromo(turnOff) {
    if (selectedPromoIds.size === 0) {
        showToast("Vui lòng tick chọn ít nhất 1 món hàng!", "warning");
        return;
    }
    const db = getPitchData();
    const pct = turnOff ? 0 : Math.min(90, Math.max(0, Number(document.getElementById("bulkPromoPercent").value) || 0));
    const label = turnOff ? "" : (document.getElementById("bulkPromoLabel").value.trim() || "Khuyến mãi");
    if (!turnOff && pct <= 0) {
        showToast("Mức giảm giá phải lớn hơn 0%!", "warning");
        return;
    }

    let updatedCount = 0;
    db.products.forEach(p => {
        if (selectedPromoIds.has(p.id)) {
            p.discountPercent = pct;
            delete p.sizeDiscounts;
            p.promoLabel = label;
            updatedCount++;
            cart.forEach(c => { if (c.id === p.id) c.price = getEffectiveSellPrice(p); });
        }
    });
    savePitchData(db);
    persistSharedShopCart();
    itemPromoModal.hide();
    refreshShopViews();
    showToast(turnOff ? `Đã tắt khuyến mãi cho ${updatedCount} món.` : `Đã áp dụng khuyến mãi -${pct}% cho ${updatedCount} món!`, "success");
}

function addPromotion(e) {
    e.preventDefault();
    const db = getPitchData();
    const code = document.getElementById("promoCode").value.trim().toUpperCase();
    if ((db.promotions || []).some(x => x.code === code)) {
        showToast(`Mã Voucher "${code}" đã tồn tại!`, "warning");
        return;
    }
    const value = Number(document.getElementById("promoValue").value);
    const type = document.getElementById("promoType").value;
    if (!code || (type === "percent" && value > 100)) {
        showToast(!code ? "Vui lòng nhập mã voucher." : "Mức giảm không được vượt quá 100%.", "warning");
        return;
    }
    db.promotions.push({
        id: genId("KM"),
        code,
        name: document.getElementById("promoName").value.trim(),
        type, value,
        minOrder: Number(document.getElementById("promoMinOrder").value),
        active: true
    });
    if (!savePitchData(db)) {
        db.promotions.pop();
        return;
    }
    bootstrap.Modal.getInstance(document.getElementById("promoModal")).hide();
    e.target.reset();
    renderCustomerAndVoucherOptions();
    refreshShopViews();
    showToast(`Đã tạo mã Voucher "${code}" thành công!`, "success");
}

// =========================================================
// GIỎ HÀNG ĐỒNG BỘ XUYÊN TRANG & THANH TOÁN POS
// =========================================================
function renderCustomerAndVoucherOptions() {
    const db = getPitchData();
    const select = document.getElementById("posCustomerSelect");
    if (select) {
        const prevBooking = select.value;
        select.innerHTML = `<option value="">Khách mua lẻ tại quầy</option>`;
        db.bookings.forEach(b => {
            const pitch = db.pitches.find(p => p.id === b.pitchId);
            const label = `${pitch ? pitch.name : b.pitchId} - ${b.customer} (${getBookingTimeLabel(db, b)})`;
            select.innerHTML += `<option value="${b.id}">${escapeHtml(label)}</option>`;
        });
        if (prevBooking && db.bookings.some(b => b.id === prevBooking)) select.value = prevBooking;
    }

    const vSel = document.getElementById("posVoucherSelect");
    if (vSel) {
        const prevVal = vSel.value;
        vSel.innerHTML = `<option value="">Không dùng voucher</option>`;
        (db.promotions || []).filter(pm => pm.active).forEach(pm => {
            const desc = pm.type === "percent" ? `-${pm.value}%` : `-${formatVND(pm.value)}`;
            vSel.innerHTML += `<option value="${escapeHtml(pm.code)}">${escapeHtml(pm.code)}: ${desc}, đơn từ ${formatVND(pm.minOrder)}</option>`;
        });
        if (prevVal && [...vSel.options].some(o => o.value === prevVal)) vSel.value = prevVal;
    }
}

function getCartTotalQtyForProd(prodId) {
    return cart.filter(c => c.id === prodId).reduce((sum, c) => sum + c.qty, 0);
}

function addToCart(prodId, size = "", qtyToAdd = 1, sourceImage = null) {
    const db = getPitchData();
    const prod = db.products.find(p => p.id === prodId);
    if (prod && !isShopProduct(prod)) {
        showToast("Nước uống được chọn ngay khi đặt sân.", "info");
        return false;
    }
    if (!prod || getSellableStock(prod) <= 0) {
        showToast(prod && getExpiredStock(prod) > 0
            ? "Sản phẩm chỉ còn lô đã hết hạn sử dụng nên không thể bán!"
            : "Sản phẩm này đã hết hàng trong kho!", "danger");
        return false;
    }
    const addCount = Math.max(1, Math.floor(Number(qtyToAdd) || 1));
    const sizes = prod.sizes || [];
    const chosenSize = sizes.includes(size) ? size : (sizes[0] || "");
    const room = cartRoom(prod,chosenSize,cart);
    if (addCount > room) {
        showToast(`Chỉ có thể thêm ${room} ${prod.unit} ${chosenSize ? "cỡ " + chosenSize : ""}.`, "warning");
        return false;
    }

    const effPrice = getEffectiveSellPrice(prod,chosenSize);
    const key = `${prod.id}__${chosenSize}`;
    const item = cart.find(c => c.key === key);
    if (item) item.qty += addCount;
    else {
        cart.push({
            key,
            id: prod.id,
            name: prod.name,
            size: chosenSize,
            originalPrice: Number(prod.sellPrice),
            price: effPrice,
            qty: addCount,
            unit: prod.unit
        });
    }
    persistSharedShopCart();
    renderCart();
    const card = document.querySelector(`.pcard [data-id="${CSS.escape(prodId)}"]`);
    opMotion.flyToCart(sourceImage || (card ? card.closest(".pcard").querySelector("img") : document.querySelector(".gallery-main img")));
    showToast(`Đã thêm ${addCount}× ${prod.name}${chosenSize ? " (Size " + chosenSize + ")" : ""} vào giỏ!`, "success");
    return true;
}

function changeQty(itemKey, delta) {
    const db = getPitchData();
    const item = cart.find(c => c.key === itemKey);
    if (!item) return;
    const prod = db.products.find(p => p.id === item.id);
    if (delta > 0 && prod && delta > cartRoom(prod,item.size,cart)) {
        showToast("Số lượng chọn vượt quá tồn kho hiện tại!", "warning");
        return;
    }
    item.qty += delta;
    if (item.qty <= 0) cart = cart.filter(c => c.key !== itemKey);
    persistSharedShopCart();
    renderCart();
}

function clearCart() {
    cart = [];
    persistSharedShopCart();
    renderCart();
}

function computeCartTotals() {
    const db = getPitchData();
    let gross = 0;
    let netItems = 0;
    cart.forEach(item => {
        gross += item.originalPrice * item.qty;
        netItems += item.price * item.qty;
    });
    const productDiscount = Math.max(0, gross - netItems);

    let voucherDiscount = 0;
    let voucherWarning = "";
    const vSel = document.getElementById("posVoucherSelect");
    const voucherCode = vSel ? vSel.value : "";
    if (voucherCode) {
        const pm = (db.promotions || []).find(x => x.code === voucherCode && x.active !== false);
        if (pm) {
            const minOrd = Number(pm.minOrder || 0);
            if (netItems >= minOrd) {
                voucherDiscount = pm.type === "percent"
                    ? Math.round(netItems * (Number(pm.value) / 100))
                    : Math.min(netItems, Number(pm.value));
            } else if (cart.length > 0) {
                voucherWarning = `Cần mua thêm ${formatVND(minOrd - netItems)} để dùng mã ${pm.code} (tối thiểu ${formatVND(minOrd)}).`;
            }
        }
    }
    return {
        gross,
        productDiscount,
        voucherCode: voucherDiscount > 0 ? voucherCode : "",
        voucherDiscount,
        voucherWarning,
        totalDiscount: productDiscount + voucherDiscount,
        finalTotal: Math.max(0, netItems - voucherDiscount)
    };
}

function renderCart() {
    const container = document.getElementById("cartItemsContainer");
    updateNavBadges(false);
    if (!container) return;

    const calc = computeCartTotals();
    document.getElementById("cartGrossAmount").innerText = formatVND(calc.gross);
    document.getElementById("cartDiscountAmount").innerText = calc.totalDiscount ? `-${formatVND(calc.totalDiscount)}` : "0đ";
    document.getElementById("cartTotalAmount").innerText = formatVND(calc.finalTotal);
    document.getElementById("cartMiniTotal").innerText = formatVND(calc.finalTotal);
    document.getElementById("cartMini").hidden = cart.length === 0 || isCartInColumn();
    document.getElementById("cartClearBtn").classList.toggle("d-none", cart.length === 0);
    document.getElementById("posCheckoutBtn").disabled = cart.length === 0;
    const warnEl = document.getElementById("voucherWarningHint");
    warnEl.innerText = calc.voucherWarning;
    warnEl.classList.toggle("d-none", !calc.voucherWarning);

    if (cart.length === 0) {
        container.innerHTML = `<div class="empty"><i class="bi bi-bag"></i><span>Chưa có sản phẩm nào</span></div>`;
        return;
    }
    const products = getPitchData().products || [];
    container.innerHTML = cart.map(item => {
        const prod = products.find(p => p.id === item.id);
        const img = prod ? getProductImages(prod)[0] : "";
        const icon = escapeHtml((prod && prod.icon) || "bi-box-seam");
        const key = escapeHtml(item.key);
        return `
        <div class="cart-item">
            ${img ? `<img src="${escapeHtml(img)}" alt="" class="inv-thumb" onerror="handleProductImgError(this, '${icon}', true)">` : `<div class="inv-thumb-fallback"><i class="bi ${icon}"></i></div>`}
            <div class="grow">
                <a href="${getProductDetailUrl(item.id)}" class="truncate d-block" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</a>
                <div class="small muted">${item.size ? `Size ${escapeHtml(item.size)}, ` : ""}${formatVND(item.price)}${item.price < item.originalPrice ? ` <del>${formatVND(item.originalPrice)}</del>` : ""}</div>
            </div>
            <div class="qty">
                <button type="button" aria-label="Bớt một" data-key="${key}" onclick="changeQty(this.dataset.key, -1)"><i class="bi ${item.qty > 1 ? "bi-dash" : "bi-trash"}"></i></button>
                <span>${item.qty}</span>
                <button type="button" aria-label="Thêm một" data-key="${key}" onclick="changeQty(this.dataset.key, 1)"><i class="bi bi-plus"></i></button>
            </div>
        </div>`;
    }).join("");
}

function checkoutPOS(contact = null) {
    if (cart.length === 0) {
        showToast("Vui lòng chọn ít nhất 1 sản phẩm để thanh toán!", "warning");
        return;
    }
    if (!getCurrentUser()) {
        if (cartOffcanvasInstance) cartOffcanvasInstance.hide();
        const store = getActiveTenantId();
        requireLoginForAction("đặt mua", () => {
            // Không ghi đơn hoặc trừ kho từ giỏ của cửa hàng trước khi đăng nhập.
            if (store !== getActiveTenantId()) {
                location.reload();
                return;
            }
            checkoutPOS();
        });
        return;
    }

    const db = getPitchData();
    const user = getCurrentUser();
    const isPosMgr = canManage("pos");
    let selectedBookingId = null;
    let customerLabel = user.fullName;
    let orderChannel = "online";

    if (isPosMgr && document.getElementById("posCustomerSelect")) {
        const select = document.getElementById("posCustomerSelect");
        selectedBookingId = select.value || null;
        customerLabel = select.options[select.selectedIndex].text;
        orderChannel = document.getElementById("posChannelSelect")?.value || "online";
    } else {
        customerLabel = `${user.fullName}${user.phone ? " (" + user.phone + ")" : ""}`;
        orderChannel = "online";
    }

    // 1) Giá / khuyến mãi có thể đã đổi từ lúc thêm vào giỏ -> cập nhật và yêu cầu khách xác nhận lại
    let priceChanged = false;
    cart.forEach(it => {
        const pr = db.products.find(p => p.id === it.id);
        if (!pr) return;
        const newPrice = getEffectiveSellPrice(pr,it.size);
        const newOrig = Number(pr.sellPrice);
        if (newPrice !== it.price || newOrig !== it.originalPrice) {
            it.price = newPrice;
            it.originalPrice = newOrig;
            priceChanged = true;
        }
    });
    if (priceChanged) {
        persistSharedShopCart();
        renderCart();
        showToast("Giá hoặc khuyến mãi của một số sản phẩm vừa thay đổi. Vui lòng kiểm tra lại giỏ rồi bấm thanh toán lần nữa.", "warning");
        return;
    }

    // 2) Kiểm tra tồn kho lần cuối: chỉ tính lô CÒN HẠN, cộng gộp các size của cùng 1 sản phẩm
    const needByProd = {};
    cart.forEach(it => { needByProd[it.id] = (needByProd[it.id] || 0) + Number(it.qty); });
    for (const pid of Object.keys(needByProd)) {
        const prod = db.products.find(p => p.id === pid);
        if (!prod) {
            showToast("Có sản phẩm trong giỏ không còn trong danh mục, vui lòng xóa khỏi giỏ!", "danger");
            return;
        }
        const sellable = getSellableStock(prod);
        if (sellable < needByProd[pid]) {
            const expired = getExpiredStock(prod);
            showToast(`"${prod.name}" chỉ còn ${sellable} ${prod.unit} còn hạn${expired > 0 ? ` (${expired} ${prod.unit} đã hết hạn, không được bán)` : ""}!`, "danger");
            return;
        }
    }

    // Xác nhận lần cuối bằng giá và mã hiện hành.
    const calc = computeCartTotals();
    const online = orderChannel === 'online';
    if (online && !contact) return requestDelivery(calc, isPosMgr ? null : user);
    if (contact && (contact.total !== calc.finalTotal || contact.store !== getActiveTenantId() || contact.actor !== user.id)) {
        bootstrap.Modal.getInstance(document.getElementById('deliveryModal'))?.hide();
        return showToast('Đơn đã thay đổi. Vui lòng kiểm tra lại giỏ.', 'warning');
    }
    try {
        const delivery = online ? {name:contact.name, phone:contact.phone, address:contact.address} : null;
        const sale = placeSale(cart,calc,delivery,online ? contact.name : customerLabel,online ? null : selectedBookingId,orderChannel);
        clearCart();
        if (online) {
            location.assign('orders.html?id=' + encodeURIComponent(sale.id));
            return;
        }
        cartOffcanvasInstance?.hide();
        refreshShopViews();
        showToast(`Đã thu ${formatVND(calc.finalTotal)}. Xem phiếu tại Đơn hàng.`,"success");
    } catch (err) {
        showToast(err.message,'danger');
    }
}

function requestDelivery(calc,user) {
    const drawer = document.getElementById("opCartDrawer");
    if (drawer.classList.contains('show') || drawer.classList.contains('showing')) {
        drawer.addEventListener('hidden.bs.offcanvas', () => requestDelivery(calc,user), {once:true});
        cartOffcanvasInstance.hide();
        return;
    }
    document.getElementById('deliveryModal')?.remove();
    document.body.insertAdjacentHTML('beforeend',`
        <div class="modal fade" id="deliveryModal" tabindex="-1" aria-labelledby="deliveryTitle">
          <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
            <form class="modal-content">
              <div class="modal-header"><h2 class="modal-title" id="deliveryTitle">Xác nhận đơn hàng</h2>
               <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Đóng"></button></div>
              <div class="modal-body stack">
               <div class="small muted">Thanh toán khi nhận hàng · Miễn phí giao hàng</div>
               <div class="list">${cart.map(x => `<div class="row-x between"><span>${escapeHtml(x.name)} ${escapeHtml(x.size)} × ${x.qty}</span><b>${formatVND(x.price*x.qty)}</b></div>`).join('')}</div>
               ${calc.voucherDiscount ? `<div class="row-x between"><span>Voucher ${escapeHtml(calc.voucherCode)}</span><b>−${formatVND(calc.voucherDiscount)}</b></div>` : ''}
               <label>Người nhận<input class="form-control" name="recipient" required maxlength="80" value="${escapeHtml(user?.fullName)}"></label>
               <label>Điện thoại<input class="form-control" type="tel" name="phone" required maxlength="18" value="${escapeHtml(user?.phone)}"></label>
               <label>Địa chỉ nhận hàng<textarea name="address" class="form-control" rows="2" maxlength="180" required></textarea></label>
               <div role="alert" class="text-danger small"></div>
              </div>
              <div class="modal-footer"><button class="btn btn-line" type="button" data-bs-dismiss="modal">Quay lại</button>
              <button type="submit" class="btn btn-pitch">Đặt đơn · ${formatVND(calc.finalTotal)}</button></div>
            </form>
          </div>
        </div>`);
    const el = document.getElementById('deliveryModal');
    const actor = getCurrentUser().id, store = getActiveTenantId();
    el.querySelector('form').onsubmit = e => {
        e.preventDefault();
        const f = e.target.elements;
        const name = f.recipient.value.trim(), address = f.address.value.trim(), phone = phoneKey(f.phone.value);
        if (!name || address.length < 5 || !/^0[0-9]{9,10}$/.test(phone)) {
            el.querySelector('[role=alert]').textContent = 'Kiểm tra người nhận, điện thoại (10–11 số) và địa chỉ (ít nhất 5 ký tự).';
            return;
        }
        checkoutPOS({name,address,phone,total:calc.finalTotal,store,actor});
    };
    el.addEventListener('hidden.bs.modal', () => { if (!isCartInColumn()) openCartDrawer(); }, {once:true});
    new bootstrap.Modal(el).show();
}

// =========================================================
// WISHLIST & BADGE SYNC
// =========================================================
function toggleWishlist(prodId, ev) {
    if (ev) ev.stopPropagation();
    if (wishlistIds.has(prodId)) {
        wishlistIds.delete(prodId);
        showToast("Đã bỏ khỏi danh sách yêu thích.", "info");
    } else {
        wishlistIds.add(prodId);
        showToast("Đã lưu vào danh sách yêu thích!", "success");
    }
    try { opStore.setItem("OPENPITCH_WISHLIST", JSON.stringify([...wishlistIds])); } catch (e) {}
    updateNavBadges(true);
    refreshShopViews();
}

function updateNavBadges() {
    syncCartBadges();
    document.querySelectorAll(".js-wish-count").forEach(el => { el.innerText = wishlistIds.size; });
}

// =========================================================
// HỆ THỐNG ĐÁNH GIÁ SAO VÀNG & BÌNH LUẬN
// =========================================================
function openReviewsFromAlbum() {
    const pid = activeAlbumProdId;
    productAlbumModal.hide();
    setTimeout(() => openProductReviewsModal(pid), 200);
}

function openPostPurchaseReviewModal(orderId, items, customerHint = "") {
    ensureShopModals();
    reviewSession = {
        orderId: orderId || "",
        customerHint: customerHint || "",
        items: items.map(it => ({ ...it, reviewed: Boolean(it.reviewed) })),
        activeIdx: 0
    };
    document.getElementById("reviewOrderSubtitle").innerText =
        orderId ? `Đơn ${orderId}` : "";
    document.getElementById("reviewModeNamed").checked = true;
    document.getElementById("reviewAuthorName").value = customerHint || (getCurrentUser()?.fullName || "");
    toggleReviewIdentityMode();
    renderReviewModalItem();
    postPurchaseReviewModal.show();
}

function renderReviewModalItem() {
    const db = getPitchData();
    const wrap = document.getElementById("reviewOrderItemsWrapper");
    const pillsBox = document.getElementById("reviewOrderItemsPills");

    if (reviewSession.items.length > 1) {
        wrap.classList.remove("d-none");
        pillsBox.innerHTML = reviewSession.items.map((it, idx) => {
            const p = db.products.find(x => x.id === it.productId);
            const name = p ? p.name : it.productId;
            return `<button type="button" class="chip ${idx === reviewSession.activeIdx ? "active" : ""}" onclick="switchReviewItem(${idx})">${it.reviewed ? '<i class="bi bi-check-lg"></i>' : ""}<span class="truncate" style="max-width:10rem">${escapeHtml(name)}</span></button>`;
        }).join("");
    } else {
        wrap.classList.add("d-none");
    }

    const activeItem = reviewSession.items[reviewSession.activeIdx];
    const prod = activeItem ? db.products.find(x => x.id === activeItem.productId) : null;
    const prodBox = document.getElementById("reviewCurrentProductBox");

    if (prod) {
        const imgs = getProductImages(prod);
        const thumbHtml = imgs[0]
            ? `<img src="${imgs[0]}" class="inv-thumb" alt="${escapeHtml(prod.name)}" onerror="handleProductImgError(this, '${prod.icon || "bi-box-seam"}', true)">`
            : `<div class="inv-thumb-fallback"><i class="bi ${prod.icon || "bi-box-seam"}"></i></div>`;
        prodBox.innerHTML = `${thumbHtml}<div class="grow"><strong class="truncate d-block">${escapeHtml(prod.name)}</strong>${activeItem.size ? `<span class="small muted">Size ${escapeHtml(activeItem.size)}</span>` : ""}</div>`;
    }

    selectReviewStar(5);
    document.getElementById("reviewComment").value = "";
    document.getElementById("reviewLiveTimestamp").innerText = formatDateTimeVN(new Date());
    const submit = document.getElementById("btnSubmitReview");
    submit.disabled = !activeItem || activeItem.reviewed;
    submit.innerText = submit.disabled ? "Đã đánh giá" : "Gửi đánh giá";
}

function switchReviewItem(idx) { reviewSession.activeIdx = idx; renderReviewModalItem(); }
function selectReviewStar(star) { currentReviewStar = star; updateStarPickerUI(star); }
function hoverStar(star) { updateStarPickerUI(star, true); }
function resetStarHover() { updateStarPickerUI(currentReviewStar, false); }

function updateStarPickerUI(starVal, isHover = false) {
    document.querySelectorAll("#reviewStarPicker .star-picker-btn").forEach(btn => {
        const s = Number(btn.dataset.star);
        btn.classList.toggle("active", !isHover && s <= starVal);
        btn.classList.toggle("hovered", isHover && s <= starVal);
    });
    document.getElementById("reviewStarLabel").innerText = STAR_LABELS[starVal] || `${starVal} sao`;
}

function toggleReviewIdentityMode() {
    const isAnon = document.getElementById("reviewModeAnon").checked;
    document.getElementById("reviewNameInputWrap").classList.toggle("d-none", isAnon);
    document.getElementById("reviewAnonNotice").classList.toggle("d-none", !isAnon);
}

function appendReviewTag(text) {
    const ta = document.getElementById("reviewComment");
    const cur = ta.value.trim();
    if (!cur) ta.value = text;
    else if (!cur.includes(text)) ta.value = `${cur}. ${text}`;
    ta.focus();
}

function submitProductReview(e) {
    e.preventDefault();
    const activeItem = reviewSession.items[reviewSession.activeIdx];
    if (!activeItem || activeItem.reviewed) return;

    const isAnon = document.getElementById("reviewModeAnon").checked;
    const rawName = document.getElementById("reviewAuthorName").value.trim();
    if (!isAnon && !rawName) {
        showToast('Vui lòng nhập tên hiển thị hoặc chọn "Đánh giá ẩn danh"!', "warning");
        document.getElementById("reviewAuthorName").focus();
        return;
    }

    const comment = document.getElementById("reviewComment").value.trim();
    if (!comment) {
        showToast("Vui lòng nhập bình luận cảm nhận về sản phẩm!", "warning");
        document.getElementById("reviewComment").focus();
        return;
    }

    const db = getPitchData();
    const prod = db.products.find(p => p.id === activeItem.productId);
    if (!reviewSession.orderId || !findReviewOrder(db, prod, reviewSession.orderId)) {
        showToast("Đơn hàng không hợp lệ hoặc sản phẩm đã được đánh giá.", "warning");
        return;
    }
    if (!Array.isArray(prod.reviews)) prod.reviews = [];

    const now = new Date();
    prod.reviews.unshift({
        id: genId("RV"),
        orderId: reviewSession.orderId || "",
        author: isAnon ? "Người dùng ẩn danh" : rawName,
        isAnonymous: isAnon,
        rating: currentReviewStar,
        comment,
        size: activeItem.size || "",
        channel: "online",
        createdAt: formatDateTimeVN(now),
        timestamp: now.toISOString()
    });

    if (!savePitchData(db)) return;
    activeItem.reviewed = true;
    const rt = getProductRatingStats(prod);
    refreshShopViews();
    showToast(`Cảm ơn bạn đã đánh giá ${currentReviewStar}★ cho "${prod.name}" (TB: ${rt.avgDisplay}★)!`, "success");

    const nextPending = reviewSession.items.findIndex(it => !it.reviewed);
    if (nextPending !== -1) {
        reviewSession.activeIdx = nextPending;
        renderReviewModalItem();
    } else {
        postPurchaseReviewModal.hide();
        if (viewingReviewsProdId === prod.id && document.getElementById("productReviewsModal").classList.contains("show")) {
            renderProductReviewsModal();
        }
    }
}

function openProductReviewsModal(prodId) {
    ensureShopModals();
    viewingReviewsProdId = prodId;
    viewingReviewsStarFilter = 0;
    renderProductReviewsModal();
    productReviewsModal.show();
}

function setReviewsStarFilter(star) {
    viewingReviewsStarFilter = star;
    renderProductReviewsModal();
}

function writeReviewFromListModal(prodId) {
    if (!getCurrentUser()) {
        if (productReviewsModal) productReviewsModal.hide();
        requireLoginForAction("viết đánh giá sản phẩm", () => writeReviewFromListModal(prodId));
        return;
    }
    const db = getPitchData();
    const order = findReviewOrder(db, db.products.find(p => p.id === prodId));
    if (!order) return showToast("Không có đơn hàng phù hợp để đánh giá.", "info");
    const matchedOrderId = order.id;
    const matchedSize = order.items.find(it => it.productId === prodId).size || "";
    if (productReviewsModal) productReviewsModal.hide();
    setTimeout(() => {
        openPostPurchaseReviewModal(matchedOrderId, [{ productId: prodId, size: matchedSize, reviewed: false }], getCurrentUser()?.fullName || "");
    }, 200);
}

// Các khối đánh giá dùng chung cho trang sản phẩm và hộp thoại đánh giá
function ratingBarsHtml(rt) {
    return [5, 4, 3, 2, 1].map(s => {
        const cnt = rt.breakdown[s] || 0;
        const pct = rt.count > 0 ? Math.round((cnt / rt.count) * 100) : 0;
        return `<div class="rev-bar"><span>${s} sao</span><span class="track"><i style="width:${pct}%"></i></span><span>${cnt}</span></div>`;
    }).join("");
}

function ratingFilterChipsHtml(rt, active, fnName) {
    return [0, 5, 4, 3, 2, 1].map(s =>
        `<button type="button" class="chip ${active === s ? "active" : ""}" onclick="${fnName}(${s})">${s === 0 ? `Tất cả (${rt.count})` : `${s} sao (${rt.breakdown[s]})`}</button>`).join("");
}

function reviewListHtml(reviews, star) {
    const filtered = star === 0 ? reviews : reviews.filter(r => Math.round(Number(r.rating)) === star);
    if (filtered.length === 0) {
        return `<div class="empty"><i class="bi bi-chat-square-text"></i><span>${reviews.length === 0 ? "Chưa có đánh giá nào" : `Chưa có đánh giá ${star} sao`}</span></div>`;
    }
    return filtered.map(r => {
        const name = r.isAnonymous ? "Người dùng ẩn danh" : (r.author || "Khách hàng");
        return `
        <article class="review">
            <span class="avatar" aria-hidden="true">${r.isAnonymous ? '<i class="bi bi-person"></i>' : escapeHtml(name.trim().charAt(0).toUpperCase())}</span>
            <div class="grow">
                <div class="row-x wrap between"><strong>${escapeHtml(name)}</strong><span class="small muted">${escapeHtml(r.createdAt || "")}</span></div>
                <div class="row-x wrap small muted">${renderStarsHtml(r.rating)}<span>Đã mua trên web${r.size ? `, size ${escapeHtml(r.size)}` : ""}</span></div>
                <p>${escapeHtml(r.comment)}</p>
            </div>
        </article>`;
    }).join("");
}

function writeReviewSlotHtml(db, prod) {
    if (findReviewOrder(db, prod, "", true) && !findReviewOrder(db, prod))
        return '<span class="small muted">Bạn đã đánh giá sản phẩm này</span>';
    return findReviewOrder(db, prod)
        ? `<button type="button" class="btn btn-line btn-sm" data-id="${escapeHtml(prod.id)}" onclick="writeReviewFromListModal(this.dataset.id)">Viết đánh giá</button>`
        : `<span class="small muted">Xác nhận đã nhận hàng trong Đơn hàng để viết đánh giá</span>`;
}

function renderProductReviewsModal() {
    const db = getPitchData();
    const prod = db.products.find(p => p.id === viewingReviewsProdId);
    if (!prod) return;
    const rt = getProductRatingStats(prod);
    const reviews = Array.isArray(prod.reviews) ? prod.reviews : [];
    document.getElementById("reviewsModalTitle").innerText = prod.name;
    document.getElementById("revSummaryAvg").innerText = rt.avgDisplay;
    document.getElementById("revSummaryStars").innerHTML = renderStarsHtml(rt.avg);
    document.getElementById("revSummaryCount").innerText = `${rt.count} đánh giá`;
    document.getElementById("revBreakdownBars").innerHTML = ratingBarsHtml(rt);
    document.getElementById("revStarFilterGroup").innerHTML = ratingFilterChipsHtml(rt, viewingReviewsStarFilter, "setReviewsStarFilter");
    document.getElementById("revWriteActionSlot").innerHTML = writeReviewSlotHtml(db, prod);
    document.getElementById("reviewsListContainer").innerHTML = reviewListHtml(reviews, viewingReviewsStarFilter);
}

// Gọi callback render lại trang hiện tại (mỗi trang đăng ký window.onShopDataChanged)
function refreshShopViews() {
    if (typeof window.onShopDataChanged === "function") {
        window.onShopDataChanged();
    }
    renderCart();
}

// =========================================================
// GIỎ HÀNG: MỘT KHỐI DUY NHẤT
// - Quản lý bán hàng trên máy tính: nằm cố định ở cột phải (#cartColumn)
// - Khách hàng và điện thoại: nằm trong ngăn kéo mở từ biểu tượng giỏ
// =========================================================
const cartColumnQuery = window.matchMedia("(min-width: 992px)");

function ensureCartDrawer() {
    if (document.getElementById("opCartDrawer")) return;
    document.body.insertAdjacentHTML("beforeend", `
    <div class="offcanvas offcanvas-end" tabindex="-1" id="opCartDrawer" aria-label="Giỏ hàng"></div>
    <button type="button" class="cart-mini" id="cartMini" onclick="openCartDrawer()" hidden>
        <span><span class="count js-cart-count"></span> trong giỏ</span><strong class="h-num" id="cartMiniTotal"></strong><span>Xem giỏ</span>
    </button>`);
    const panel = document.createElement("section");
    panel.id = "cartPanel";
    panel.className = "cart-panel";
    panel.setAttribute("aria-label", "Giỏ hàng");
    panel.innerHTML = `
        <div class="cart-head">
            <h2 id="posBillTitle">Giỏ hàng</h2>
            <button type="button" class="link small" id="cartClearBtn" onclick="clearCart()">Xóa hết</button>
            <button type="button" class="btn-close" data-bs-dismiss="offcanvas" data-bs-target="#opCartDrawer" aria-label="Đóng giỏ hàng"></button>
        </div>
        <div id="cartItemsContainer" class="cart-items scroll-y"></div>
        <div class="cart-foot">
            <div id="posStaffOrderControls" class="fields">
                <div><label class="form-label" for="posCustomerSelect">Khách hoặc sân</label><select id="posCustomerSelect" class="form-select form-select-sm"></select></div>
                <div><label class="form-label" for="posChannelSelect">Hình thức</label><select id="posChannelSelect" onchange="document.getElementById('posCustomerSelect').disabled=this.value==='online';document.getElementById('posCheckoutBtn').textContent=this.value==='online'?'Nhập địa chỉ':'Thanh toán'" class="form-select form-select-sm">
                    <option value="counter">Tại quầy</option><option value="online">Giao hàng</option></select></div>
            </div>
            <div id="posCustomerBuyerBox" class="small"></div>
            <div>
                <label class="form-label" for="posVoucherSelect">Voucher</label>
                <select id="posVoucherSelect" class="form-select form-select-sm" onchange="renderCart()"></select>
                <div id="voucherWarningHint" class="op-field-error d-none"></div>
            </div>
            <dl class="cart-sum">
                <div><dt>Tạm tính</dt><dd id="cartGrossAmount">0đ</dd></div>
                <div><dt>Giảm giá</dt><dd id="cartDiscountAmount">0đ</dd></div>
                <div class="total"><dt>Thành tiền</dt><dd class="h-num" id="cartTotalAmount">0đ</dd></div>
            </dl>
            <button type="button" class="btn btn-gold btn-lg w-100" id="posCheckoutBtn" onclick="checkoutPOS()">Thanh toán</button>
        </div>`;
    document.getElementById("opCartDrawer").appendChild(panel);
    cartOffcanvasInstance = new bootstrap.Offcanvas(document.getElementById("opCartDrawer"));
    cartColumnQuery.addEventListener("change", () => {
        placeCartPanel();
        renderCart();
    });
}

function isCartInColumn() {
    return Boolean(document.getElementById("cartColumn")) && canManage("pos") && cartColumnQuery.matches;
}

function placeCartPanel() {
    ensureCartDrawer();
    const column = document.getElementById("cartColumn");
    const inColumn = isCartInColumn();
    const target = inColumn ? column : document.getElementById("opCartDrawer");
    const panel = document.getElementById("cartPanel");
    if (panel.parentElement !== target) target.appendChild(panel);
    if (column) {
        column.hidden = !inColumn;
        document.body.classList.toggle("has-cart-column", inColumn);
        column.parentElement.classList.toggle("with-cart", inColumn);
    }
    if (inColumn) cartOffcanvasInstance.hide();
}

function openCartDrawer() {
    syncCartPanelRoleUI();
    renderCustomerAndVoucherOptions();
    renderCart();
    if (isCartInColumn()) {
        const panel = document.getElementById("cartPanel");
        const rect = panel.getBoundingClientRect();
        if (rect.top >= innerHeight || rect.bottom > innerHeight || rect.top < 0) {
            panel.scrollIntoView({ block: "start", behavior: opMotion.calm ? "instant" : "smooth" });
        }
        panel.classList.remove("nudge");
        void panel.offsetWidth;
        panel.classList.add("nudge");
    } else {
        cartOffcanvasInstance.show();
    }
}

function syncCartPanelRoleUI() {
    placeCartPanel();
    const isPosMgr = canManage("pos");
    const user = getCurrentUser();
    const buyerBox = document.getElementById("posCustomerBuyerBox");
    document.getElementById("posStaffOrderControls").classList.toggle("d-none", !isPosMgr);
    buyerBox.classList.toggle("d-none", isPosMgr);
    document.getElementById("posBillTitle").innerText = isPosMgr ? "Hóa đơn" : "Giỏ hàng";
    document.getElementById("posCheckoutBtn").innerText = isPosMgr ? "Thanh toán" : (user ? "Đặt mua" : "Đăng nhập để đặt mua");
    buyerBox.innerHTML = user ? `Người mua: <strong>${escapeHtml(user.fullName)}</strong>` : "";
}

// Khởi tạo giỏ hàng bền ngay khi nạp script
initSharedShopCart();

// Khi quay lại từ trang chi tiết, trình duyệt có thể phục hồi nguyên trang cũ.
window.addEventListener("pageshow", event => {
    if (!event.persisted || !OPENPITCH_SHOP_PAGES.includes(getCurrentFile())) return;
    window.__OPENPITCH_MEM_DBS = {};
    window.__OPENPITCH_MEM_ACCOUNTS = null;
    initSharedShopCart();
    wishlistIds = loadWishlist();
    applyOpenPitchTheme(getSavedOpenPitchTheme());
    renderAppShell();
    if (typeof window.onAuthStateChanged === "function") window.onAuthStateChanged();
});
