// =========================================================
// OPENPITCH SHARED SHOP ENGINE (MODULAR E-COMMERCE CORE)
// Dùng chung 1 nguồn code duy nhất cho:
//   - pos-products.html (Flagship Store & POS)
//   - collection.html (Trang Bộ Sưu Tập riêng)
//   - product.html (Trang Chi Tiết Sản Phẩm riêng)
// Tính năng: Giỏ hàng đồng bộ xuyên trang (localStorage),
// Giá treo 3D lò xo, Album Lightbox, CRUD Sản phẩm, Khuyến mãi,
// Voucher, Đánh giá sao vàng & Ngăn kéo giỏ hàng trượt ngang.
// =========================================================

const APPAREL_SIZES = ["S", "M", "L", "XL", "XXL", "XXXL"];
const SHOE_SIZES = ["38", "39", "40", "41", "42", "43", "44", "45"];
const DEFAULT_SHOE_SELECTED = ["40", "41", "42", "43", "44", "45"];

const STAR_LABELS = {
    1: "1 sao — Rất không hài lòng",
    2: "2 sao — Chưa hài lòng",
    3: "3 sao — Bình thường",
    4: "4 sao — Hài lòng",
    5: "5 sao — Tuyệt vời!"
};

// State dùng chung
let cart = [];
let cardSelectedSize = {};
let selectedPromoIds = new Set();
let wishlistIds = new Set();

try {
    wishlistIds = new Set(JSON.parse(localStorage.getItem("OPENPITCH_WISHLIST") || "[]"));
} catch (e) {}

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

function escapeHtml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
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
    <!-- MODAL 1: ALBUM ẢNH XEM NHANH -->
    <div class="modal fade" id="productAlbumModal" tabindex="-1">
        <div class="modal-dialog modal-lg modal-dialog-centered">
            <div class="modal-content overflow-hidden">
                <div class="modal-header bg-dark text-white py-2 px-3">
                    <div class="d-flex align-items-center gap-2 text-truncate">
                        <i class="bi bi-images"></i>
                        <h6 class="modal-title fw-bold mb-0 text-truncate" id="albumProdTitle">Album ảnh sản phẩm</h6>
                    </div>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body p-3">
                    <div class="row g-3">
                        <div class="col-md-7">
                            <div class="album-stage mb-2">
                                <div id="albumMainDisplay" class="w-100 h-100 d-flex align-items-center justify-content-center"></div>
                                <button type="button" class="album-nav-btn album-nav-prev" id="albumPrevBtn" onclick="stepAlbum(-1)" title="Ảnh trước">
                                    <i class="bi bi-chevron-left"></i>
                                </button>
                                <button type="button" class="album-nav-btn album-nav-next" id="albumNextBtn" onclick="stepAlbum(1)" title="Ảnh tiếp theo">
                                    <i class="bi bi-chevron-right"></i>
                                </button>
                                <span class="album-counter" id="albumCounter">1 / 1</span>
                            </div>
                            <div class="album-thumb-strip mb-2" id="albumThumbStrip"></div>
                            <div class="d-flex flex-wrap gap-2" id="albumAdminTools">
                                <button type="button" class="btn btn-outline-dark btn-sm" onclick="triggerAddAlbumImages()">
                                    <i class="bi bi-plus-circle me-1"></i> Thêm ảnh
                                </button>
                                <button type="button" class="btn btn-outline-dark btn-sm" id="btnSetCoverImg" onclick="setCurrentAsCover()">
                                    <i class="bi bi-star me-1"></i> Đặt ảnh chính
                                </button>
                                <button type="button" class="btn btn-outline-danger btn-sm ms-auto" id="btnDeleteAlbumImg" onclick="deleteCurrentAlbumImage()">
                                    <i class="bi bi-trash"></i>
                                </button>
                            </div>
                        </div>

                        <div class="col-md-5 d-flex flex-column">
                            <div class="mb-2 d-flex flex-wrap gap-1 align-items-center" id="albumBadges"></div>
                            <h5 class="fw-bold mb-1" id="albumInfoName"></h5>
                            <div class="small text-muted mb-2" id="albumInfoMeta"></div>
                            <div id="albumRatingSummary" class="mb-2"></div>

                            <div class="p-3 bg-light border mb-3">
                                <div class="small text-muted">Giá bán tại sân:</div>
                                <div id="albumPriceBlock" class="d-flex align-items-baseline gap-2 flex-wrap"></div>
                            </div>

                            <div id="albumSizeSection" class="mb-3 d-none">
                                <label class="form-label small fw-bold mb-2">Chọn Size sản phẩm:</label>
                                <div class="d-flex flex-wrap gap-2" id="albumSizePills"></div>
                            </div>

                            <div class="mt-auto d-grid gap-2">
                                <button type="button" class="btn btn-pitch py-2" onclick="addFromAlbumToCart()">
                                    <i class="bi bi-cart-plus-fill me-1"></i> Thêm vào giỏ hàng
                                </button>
                                <a href="#" id="albumDetailPageLink" class="btn btn-outline-dark btn-sm">
                                    <i class="bi bi-box-arrow-up-right me-1"></i> Xem trang chi tiết sản phẩm
                                </a>
                                <button type="button" class="btn btn-outline-secondary btn-sm" id="albumEditProdBtn" onclick="editProductFromAlbum()">
                                    <i class="bi bi-pencil-square me-1"></i> Chỉnh sửa thông tin / Size
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- MODAL 2: QUẢN LÝ DANH MỤC -->
    <div class="modal fade" id="categoryModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header bg-dark text-white py-2 px-3">
                    <h6 class="modal-title fw-bold mb-0"><i class="bi bi-folder-plus me-2"></i>Thêm &amp; Quản lý Danh mục</h6>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <form class="input-group mb-2" onsubmit="addNewCategory(event)">
                        <input type="text" id="newCatNameInput" class="form-control" placeholder="VD: Giày bóng đá, Áo đấu, Găng tay..." required>
                        <button type="submit" class="btn btn-pitch px-3">+ Thêm thanh</button>
                    </form>
                    <div class="mb-3">
                        <div class="text-muted mb-1" style="font-size: 0.74rem;">Gợi ý tạo nhanh:</div>
                        <div class="d-flex flex-wrap gap-1">
                            <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" onclick="quickAddCategory('Giày bóng đá')">+ Giày bóng đá</button>
                            <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" onclick="quickAddCategory('Áo đấu')">+ Áo đấu</button>
                            <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" onclick="quickAddCategory('Găng tay thủ môn')">+ Găng tay thủ môn</button>
                            <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" onclick="quickAddCategory('Bóng thi đấu')">+ Bóng thi đấu</button>
                        </div>
                    </div>
                    <div class="small fw-semibold mb-2">Các thanh danh mục hiện có:</div>
                    <div id="categoryManageList" class="border overflow-hidden"></div>
                </div>
            </div>
        </div>
    </div>

    <!-- MODAL 3: THÊM / SỬA SẢN PHẨM -->
    <div class="modal fade" id="productFormModal" tabindex="-1">
        <div class="modal-dialog modal-lg modal-dialog-centered">
            <form class="modal-content" onsubmit="saveProductForm(event)">
                <div class="modal-header bg-dark text-white py-2 px-3">
                    <h6 class="modal-title fw-bold mb-0" id="prodFormTitle">Thêm hàng hóa kinh doanh mới</h6>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <input type="hidden" id="editProdId">
                    <div class="row g-3">
                        <div class="col-md-7">
                            <div class="mb-3">
                                <label class="form-label small fw-semibold">Tên sản phẩm</label>
                                <input type="text" id="prodFormName" class="form-control" placeholder="VD: Giày Messi Tango 2026 / Áo Argentina / Nước suối" required>
                            </div>
                            <div class="mb-3 p-2 px-3 bg-light border">
                                <div class="d-flex justify-content-between align-items-center mb-1">
                                    <label class="form-label small fw-bold mb-0">
                                        <i class="bi bi-tags me-1"></i>Danh mục (Chọn 1 hoặc nhiều thanh trưng bày)
                                    </label>
                                    <span class="badge bg-dark text-white" id="prodFormCatCount" style="font-size: 0.68rem;">0 đã chọn</span>
                                </div>
                                <div class="text-muted mb-2" style="font-size: 0.72rem;">Bấm chọn nhiều mục (VD: vừa chọn <strong>Giày</strong> vừa chọn <strong>Lionel Messi</strong> để hiện ở cả 2 bên):</div>
                                <div id="prodFormCatChips" class="d-flex flex-wrap gap-1 mb-2"></div>
                                <div class="input-group input-group-sm">
                                    <input type="text" id="prodFormQuickCatInput" class="form-control" placeholder="Tạo nhanh danh mục mới (VD: Giày, Áo đấu...)">
                                    <button type="button" class="btn btn-outline-dark" onclick="addQuickCategoryInProductForm()">+ Thêm</button>
                                </div>
                            </div>
                            <div class="row g-2 mb-3">
                                <div class="col-6">
                                    <label class="form-label small fw-semibold">Đơn vị tính</label>
                                    <input type="text" id="prodFormUnit" class="form-control" value="Chai" placeholder="Chai, Đôi, Cái..." required>
                                </div>
                                <div class="col-6">
                                    <label class="form-label small fw-semibold" id="prodFormExpiryLabel">HSD lô nhập đầu tiên</label>
                                    <input type="date" id="prodFormExpiry" class="form-control">
                                </div>
                            </div>
                            <div class="row g-2 mb-3">
                                <div class="col-6">
                                    <label class="form-label small fw-semibold">Giá nhập vốn (VNĐ)</label>
                                    <input type="number" id="prodFormCost" class="form-control" value="6000" step="1000" min="0" oninput="updateInitialStockCostPreview()" required>
                                </div>
                                <div class="col-6">
                                    <label class="form-label small fw-semibold">Giá bán tại sân (VNĐ)</label>
                                    <input type="number" id="prodFormPrice" class="form-control" value="12000" step="1000" min="0" required>
                                </div>
                            </div>
                            <div class="row g-2 mb-2">
                                <div class="col-4">
                                    <label class="form-label small fw-semibold">
                                        Số lượng tồn kho <i id="stockLockIcon" class="bi bi-lock-fill d-none" title="Đã khóa để bảo vệ Sổ quỹ"></i>
                                    </label>
                                    <input type="number" id="prodFormStock" class="form-control" value="0" min="0" oninput="updateInitialStockCostPreview()" required>
                                </div>
                                <div class="col-4">
                                    <label class="form-label small fw-semibold">Cảnh báo sắp hết</label>
                                    <input type="number" id="prodFormMin" class="form-control" value="10" min="0" required>
                                </div>
                                <div class="col-4">
                                    <label class="form-label small fw-semibold">Nhà cung cấp</label>
                                    <select id="prodFormSupplier" class="form-select"></select>
                                </div>
                            </div>
                            <div id="stockLockedNotice" class="alert alert-warning py-2 px-3 small mb-2 d-none">
                                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                                    <span><i class="bi bi-shield-lock-fill me-1"></i><strong>Tồn kho đã khóa</strong> để không lệch Sổ quỹ tháng. Muốn nhập/xuất hàng:</span>
                                    <a id="stockGoInventoryLink" href="inventory.html" class="btn btn-warning btn-sm py-0 px-2">Nhập / Xuất kho &rarr;</a>
                                </div>
                            </div>
                            <div id="initialImportNotice" class="alert alert-danger py-2 px-3 small mb-2 d-none">
                                <div class="form-check mb-0">
                                    <input class="form-check-input" type="checkbox" id="prodFormCreateImport" checked>
                                    <label class="form-check-label" for="prodFormCreateImport">
                                        Tự động lập <strong>Phiếu Nhập kho</strong> &amp; trừ <strong id="initialImportCostText">0đ</strong> vào Sổ quỹ tháng này
                                        <span class="d-block text-muted" style="font-size: 0.72rem;">(Bỏ chọn nếu đây là hàng tồn cũ có sẵn từ trước)</span>
                                    </label>
                                </div>
                            </div>
                        </div>

                        <div class="col-md-5">
                            <div class="p-3 bg-light border mb-3">
                                <label class="form-label small fw-bold mb-2"><i class="bi bi-rulers me-1"></i> Thông tin Size sản phẩm</label>
                                <div class="btn-group btn-group-sm w-100 mb-2" role="group">
                                    <input type="radio" class="btn-check" name="sizeMode" id="sizeModeNone" value="none" checked onchange="onSizeModeChange()">
                                    <label class="btn btn-outline-secondary" for="sizeModeNone">Không size</label>
                                    <input type="radio" class="btn-check" name="sizeMode" id="sizeModeApparel" value="apparel" onchange="onSizeModeChange()">
                                    <label class="btn btn-outline-dark" for="sizeModeApparel">Quần áo (S–XXXL)</label>
                                    <input type="radio" class="btn-check" name="sizeMode" id="sizeModeShoe" value="shoe" onchange="onSizeModeChange()">
                                    <label class="btn btn-outline-dark" for="sizeModeShoe">Giày (38–45)</label>
                                </div>
                                <div id="sizePickerBox" class="d-none">
                                    <div class="text-muted mb-1" style="font-size: 0.72rem;">Bấm chọn các size đang có hàng:</div>
                                    <div id="sizeFormPills" class="d-flex flex-wrap gap-1 mb-2"></div>
                                    <div class="input-group input-group-sm">
                                        <input type="text" id="customSizeInput" class="form-control" placeholder="Thêm size khác (VD: 46, Free)">
                                        <button type="button" class="btn btn-outline-secondary" onclick="addCustomSizeToForm()">+ Thêm</button>
                                    </div>
                                </div>
                            </div>
                            <div class="p-3 bg-light border">
                                <label class="form-label small fw-bold mb-1"><i class="bi bi-images me-1"></i> Album ảnh sản phẩm</label>
                                <div class="text-muted mb-2" style="font-size: 0.72rem;">Chọn 1 hoặc nhiều ảnh cùng lúc để khách lướt xem album.</div>
                                <div class="input-group input-group-sm mb-1">
                                    <input type="text" id="prodFormImagePath" class="form-control" placeholder="assets/img/products/ten-anh.jpg" onkeydown="if(event.key==='Enter'){event.preventDefault();addFormImagePath();}">
                                    <button type="button" class="btn btn-dark" onclick="addFormImagePath()">+ Dùng đường dẫn</button>
                                </div>
                                <div class="text-muted mb-2" style="font-size: 0.7rem;">Khuyến nghị: chép ảnh vào thư mục <strong>assets/img/products/</strong> rồi nhập đường dẫn tương đối — ảnh không chiếm bộ nhớ trình duyệt (~5MB). Tải ảnh trực tiếp bên dưới chỉ nên dùng thử vài ảnh nhỏ.</div>
                                <input type="file" id="prodFormImageFiles" class="form-control form-control-sm mb-2" accept="image/*" multiple onchange="handleFormImageFiles(event)">
                                <div id="prodFormImagePreview" class="d-flex flex-wrap gap-2"></div>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="modal-footer d-flex justify-content-between">
                    <button type="button" id="btnDeleteProdInForm" class="btn btn-outline-danger btn-sm d-none" onclick="deleteProductInForm()">
                        <i class="bi bi-trash me-1"></i> Xóa sản phẩm
                    </button>
                    <div class="ms-auto d-flex gap-2">
                        <button type="button" class="btn btn-light" data-bs-dismiss="modal">Hủy</button>
                        <button type="submit" class="btn btn-pitch px-4">Lưu sản phẩm</button>
                    </div>
                </div>
            </form>
        </div>
    </div>

    <!-- MODAL 4: CHỌN MÓN KHUYẾN MÃI -->
    <div class="modal fade" id="itemPromoModal" tabindex="-1">
        <div class="modal-dialog modal-lg modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <div>
                        <h5 class="modal-title fw-bold mb-0"><i class="bi bi-tags-fill me-2"></i>Chọn Món Khuyến Mãi</h5>
                        <small class="text-muted">Tick chọn một hoặc nhiều sản phẩm để áp dụng giảm giá đẩy bán</small>
                    </div>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <div class="d-flex flex-wrap gap-1">
                            <button type="button" class="btn btn-outline-danger btn-sm" onclick="quickSelectPromoItems('foodUrgent')">
                                <i class="bi bi-alarm me-1"></i>Đồ ăn sắp hết hạn (≤1n)
                            </button>
                            <button type="button" class="btn btn-outline-dark btn-sm" onclick="quickSelectPromoItems('needsPromo')">
                                Cận HSD / Tồn lâu
                            </button>
                            <button type="button" class="btn btn-outline-secondary btn-sm" onclick="quickSelectPromoItems('none')">
                                Bỏ chọn hết
                            </button>
                        </div>
                        <input type="text" id="promoModalSearch" class="form-control form-control-sm" style="max-width: 200px;" placeholder="Tìm món..." oninput="renderItemPromoChecklist()">
                    </div>
                    <div class="table-responsive border mb-3" style="max-height: 270px; overflow-y: auto;">
                        <table class="table table-sm table-hover align-middle small mb-0">
                            <thead class="table-light sticky-top">
                                <tr>
                                    <th style="width: 36px;" class="text-center">Chọn</th>
                                    <th>Tên sản phẩm</th>
                                    <th>Giá gốc</th>
                                    <th>Hạn sử dụng</th>
                                    <th>Trạng thái KM</th>
                                </tr>
                            </thead>
                            <tbody id="promoChecklistBody"></tbody>
                        </table>
                    </div>
                    <div class="p-3 bg-light border">
                        <div class="row g-2 align-items-end">
                            <div class="col-md-5">
                                <label class="form-label small fw-semibold mb-1">Mức giảm giá (%)</label>
                                <div class="input-group input-group-sm">
                                    <input type="number" id="bulkPromoPercent" class="form-control fw-bold" min="0" max="90" value="30">
                                    <button type="button" class="btn btn-outline-secondary" onclick="setBulkPercent(10)">10%</button>
                                    <button type="button" class="btn btn-outline-secondary" onclick="setBulkPercent(20)">20%</button>
                                    <button type="button" class="btn btn-outline-secondary" onclick="setBulkPercent(30)">30%</button>
                                    <button type="button" class="btn btn-outline-secondary" onclick="setBulkPercent(50)">50%</button>
                                </div>
                            </div>
                            <div class="col-md-7">
                                <label class="form-label small fw-semibold mb-1">Nhãn chương trình khuyến mãi</label>
                                <input type="text" id="bulkPromoLabel" class="form-control form-control-sm" value="Khuyến mãi đẩy bán" placeholder="VD: Giảm giá đồ ăn cuối ngày...">
                            </div>
                        </div>
                    </div>
                </div>
                <div class="modal-footer d-flex justify-content-between">
                    <button type="button" class="btn btn-outline-secondary btn-sm" onclick="applySelectedItemsPromo(true)">
                        <i class="bi bi-x-circle me-1"></i> Tắt KM các món đã chọn
                    </button>
                    <div class="d-flex gap-2">
                        <button type="button" class="btn btn-light btn-sm" data-bs-dismiss="modal">Đóng</button>
                        <button type="button" class="btn btn-pitch btn-sm px-3" onclick="applySelectedItemsPromo(false)">
                            <i class="bi bi-check-lg me-1"></i> Áp dụng (<span id="selectedPromoCount">0</span> món)
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- MODAL 5: TẠO VOUCHER HÓA ĐƠN -->
    <div class="modal fade" id="promoModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
            <form class="modal-content" onsubmit="addPromotion(event)">
                <div class="modal-header bg-dark text-white py-2 px-3">
                    <h6 class="modal-title fw-bold mb-0">Tạo Voucher Khuyến mãi Hóa đơn</h6>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <div class="row g-2 mb-3">
                        <div class="col-5">
                            <label class="form-label small fw-semibold">Mã Voucher</label>
                            <input type="text" id="promoCode" class="form-control text-uppercase" placeholder="VD: SALE15" required>
                        </div>
                        <div class="col-7">
                            <label class="form-label small fw-semibold">Tên chương trình</label>
                            <input type="text" id="promoName" class="form-control" placeholder="VD: Giảm 15% cho đội đặt giải" required>
                        </div>
                    </div>
                    <div class="row g-2 mb-2">
                        <div class="col-4">
                            <label class="form-label small fw-semibold">Loại giảm</label>
                            <select id="promoType" class="form-select">
                                <option value="percent">Theo %</option>
                                <option value="fixed">Tiền mặt (VNĐ)</option>
                            </select>
                        </div>
                        <div class="col-4">
                            <label class="form-label small fw-semibold">Giá trị giảm</label>
                            <input type="number" id="promoValue" class="form-control" min="1" value="15" required>
                        </div>
                        <div class="col-4">
                            <label class="form-label small fw-semibold">Đơn tối thiểu</label>
                            <input type="number" id="promoMinOrder" class="form-control" min="0" step="10000" value="100000" required>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-light" data-bs-dismiss="modal">Hủy</button>
                    <button type="submit" class="btn btn-pitch">Lưu mã Voucher</button>
                </div>
            </form>
        </div>
    </div>

    <!-- MODAL 6: ĐÁNH GIÁ SẢN PHẨM SAU KHI MUA ONLINE -->
    <div class="modal fade" id="postPurchaseReviewModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
            <form class="modal-content overflow-hidden" onsubmit="submitProductReview(event)">
                <div class="modal-header bg-dark text-white">
                    <div>
                        <h5 class="modal-title fw-bold mb-0">
                            <i class="bi bi-star-fill pdp-star-gold me-2"></i>Đánh Giá Sản Phẩm Vừa Mua
                        </h5>
                        <small class="opacity-75" id="reviewOrderSubtitle">Đơn hàng mua Online trên Web</small>
                    </div>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body p-4">
                    <div id="reviewOrderItemsWrapper" class="mb-3 d-none">
                        <div class="small fw-semibold text-muted mb-2">Chọn sản phẩm trong đơn để đánh giá:</div>
                        <div class="d-flex flex-wrap gap-2" id="reviewOrderItemsPills"></div>
                    </div>
                    <div class="d-flex align-items-center gap-3 p-2 px-3 bg-light border mb-3" id="reviewCurrentProductBox"></div>
                    <div class="text-center mb-3 p-3 border bg-warning bg-opacity-10">
                        <div class="small fw-semibold text-dark mb-1">Mức độ hài lòng của bạn</div>
                        <div class="star-picker" id="reviewStarPicker" onmouseleave="resetStarHover()">
                            <button type="button" class="star-picker-btn" data-star="1" onmouseenter="hoverStar(1)" onclick="selectReviewStar(1)"><i class="bi bi-star-fill"></i></button>
                            <button type="button" class="star-picker-btn" data-star="2" onmouseenter="hoverStar(2)" onclick="selectReviewStar(2)"><i class="bi bi-star-fill"></i></button>
                            <button type="button" class="star-picker-btn" data-star="3" onmouseenter="hoverStar(3)" onclick="selectReviewStar(3)"><i class="bi bi-star-fill"></i></button>
                            <button type="button" class="star-picker-btn" data-star="4" onmouseenter="hoverStar(4)" onclick="selectReviewStar(4)"><i class="bi bi-star-fill"></i></button>
                            <button type="button" class="star-picker-btn" data-star="5" onmouseenter="hoverStar(5)" onclick="selectReviewStar(5)"><i class="bi bi-star-fill"></i></button>
                        </div>
                        <div class="fw-bold small mt-1" id="reviewStarLabel">5 sao — Tuyệt vời!</div>
                    </div>
                    <div class="mb-3">
                        <label class="form-label small fw-semibold mb-2">Thông tin người đánh giá:</label>
                        <div class="btn-group btn-group-sm w-100 mb-2" role="group">
                            <input type="radio" class="btn-check" name="reviewIdentityMode" id="reviewModeNamed" value="named" checked onchange="toggleReviewIdentityMode()">
                            <label class="btn btn-outline-dark" for="reviewModeNamed"><i class="bi bi-person-fill me-1"></i> Nhập tên hiển thị</label>
                            <input type="radio" class="btn-check" name="reviewIdentityMode" id="reviewModeAnon" value="anonymous" onchange="toggleReviewIdentityMode()">
                            <label class="btn btn-outline-secondary" for="reviewModeAnon"><i class="bi bi-incognito me-1"></i> Đánh giá ẩn danh</label>
                        </div>
                        <div id="reviewNameInputWrap">
                            <input type="text" id="reviewAuthorName" class="form-control form-control-sm" placeholder="Nhập tên của bạn (VD: Minh Quân)...">
                        </div>
                        <div id="reviewAnonNotice" class="small text-muted bg-light border px-3 py-2 d-none">
                            <i class="bi bi-incognito me-1"></i> Đánh giá sẽ hiển thị dưới tên <strong>Người dùng ẩn danh</strong>.
                        </div>
                    </div>
                    <div class="mb-3">
                        <label class="form-label small fw-semibold">Bình luận về sản phẩm:</label>
                        <textarea id="reviewComment" class="form-control form-control-sm mb-2" rows="3" placeholder="Chia sẻ cảm nhận thực tế về chất lượng, form dáng, độ bền..."></textarea>
                        <div class="d-flex flex-wrap gap-1">
                            <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" style="font-size: 0.72rem;" onclick="appendReviewTag('Sản phẩm đẹp, đúng mô tả')">+ Đúng mô tả</button>
                            <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" style="font-size: 0.72rem;" onclick="appendReviewTag('Chất lượng rất tốt')">+ Chất lượng tốt</button>
                            <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" style="font-size: 0.72rem;" onclick="appendReviewTag('Đáng tiền, sẽ ủng hộ tiếp')">+ Đáng tiền</button>
                        </div>
                    </div>
                    <div class="d-flex justify-content-between align-items-center small text-muted border-top pt-2">
                        <span><i class="bi bi-clock me-1"></i> Thời gian ghi nhận:</span>
                        <strong id="reviewLiveTimestamp"></strong>
                    </div>
                </div>
                <div class="modal-footer bg-light py-2">
                    <button type="button" class="btn btn-light btn-sm" data-bs-dismiss="modal">Để sau</button>
                    <button type="submit" class="btn btn-pitch btn-sm px-4" id="btnSubmitReview">
                        <i class="bi bi-send-fill me-1"></i> Gửi đánh giá
                    </button>
                </div>
            </form>
        </div>
    </div>

    <!-- MODAL 7: XEM DANH SÁCH ĐÁNH GIÁ & TỈ LỆ SAO -->
    <div class="modal fade" id="productReviewsModal" tabindex="-1">
        <div class="modal-dialog modal-lg modal-dialog-centered">
            <div class="modal-content overflow-hidden">
                <div class="modal-header bg-dark text-white py-2 px-3">
                    <div class="d-flex align-items-center gap-2 text-truncate">
                        <i class="bi bi-star-half pdp-star-gold"></i>
                        <h6 class="modal-title fw-bold mb-0 text-truncate" id="reviewsModalTitle">Đánh giá sản phẩm</h6>
                    </div>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body p-4">
                    <div class="row g-3 align-items-center p-3 bg-light border mb-3">
                        <div class="col-md-4 text-center border-end">
                            <div class="display-6 fw-bold mb-0" id="revSummaryAvg">0.0</div>
                            <div class="mb-1" id="revSummaryStars"></div>
                            <div class="small text-muted" id="revSummaryCount">0 lượt đánh giá</div>
                        </div>
                        <div class="col-md-8" id="revBreakdownBars"></div>
                    </div>
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <div class="d-flex flex-wrap gap-1" id="revStarFilterGroup"></div>
                        <div id="revWriteActionSlot"></div>
                    </div>
                    <div id="reviewsListContainer" style="max-height: 360px; overflow-y: auto;"></div>
                </div>
                <div class="modal-footer bg-light py-2">
                    <button type="button" class="btn btn-outline-dark btn-sm px-4" data-bs-dismiss="modal">Đóng</button>
                </div>
            </div>
        </div>
    </div>`;

    document.body.insertAdjacentHTML("beforeend", modalsHtml);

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
function buildProductCardHtml(p, options = {}) {
    const colClass = options.colClass || "col-md-4 col-sm-6";
    const st = getProductStatus(p);
    const hasDisc = Number(p.discountPercent || 0) > 0;
    const effPrice = getEffectiveSellPrice(p);
    const imgs = getProductImages(p);
    const coverSrc = imgs[0] || "";
    const sizes = Array.isArray(p.sizes) ? p.sizes : [];
    const detailUrl = getProductDetailUrl(p.id);
    const isPosMgr = canManage("pos");
    const wished = wishlistIds.has(p.id);

    if (sizes.length > 0 && (!cardSelectedSize[p.id] || !sizes.includes(cardSelectedSize[p.id]))) {
        cardSelectedSize[p.id] = sizes[0];
    }
    const activeSize = cardSelectedSize[p.id] || "";

    let expiryHtml = "";
    if (p.expiryDate) {
        if (st.isFoodUrgent) {
            expiryHtml = `<span class="badge badge-food-urgent"><i class="bi bi-alarm-fill me-1"></i>${st.expiryStatusText}</span>`;
        } else if (st.isExpired) {
            expiryHtml = `<span class="badge bg-dark">Hết hạn</span>`;
        } else if (st.isNearExpiry) {
            expiryHtml = `<span class="badge badge-near-exp">HSD: ${formatDateVN(p.expiryDate)}</span>`;
        } else if (st.isFood) {
            expiryHtml = `<span class="text-muted" style="font-size: 0.72rem;"><i class="bi bi-calendar-event me-1"></i>${formatDateVN(p.expiryDate)}</span>`;
        }
    }

    const imgHtml = coverSrc
        ? `<img src="${coverSrc}" alt="${escapeHtml(p.name)}" loading="lazy" onerror="handleProductImgError(this, '${p.icon || "bi-box-seam"}', false)">`
        : `<div class="product-img-fallback"><i class="bi ${p.icon || "bi-box-seam"}"></i></div>`;

    const sizesHtml = sizes.length > 0
        ? `<div class="size-chip-group">
               ${sizes.map(sz => `
                   <button type="button" class="size-chip ${activeSize === sz ? "active" : ""}"
                       onclick="selectCardSize('${p.id}', '${sz.replace(/'/g, "\\'")}')">${escapeHtml(sz)}</button>
               `).join("")}
           </div>`
        : "";

    const rt = getProductRatingStats(p);
    const ratingHtml = rt.count > 0
        ? `<div class="product-rating-row" onclick="openProductReviewsModal('${p.id}')" title="Xem tất cả bình luận & đánh giá">
               <div class="d-flex align-items-center gap-1">
                   ${renderStarsHtml(rt.avg)}
                   <strong class="text-dark">${rt.avgDisplay}</strong>
               </div>
               <span class="text-muted">${rt.count} đánh giá</span>
           </div>`
        : `<div class="product-rating-row no-review" onclick="openProductReviewsModal('${p.id}')" title="Xem mục đánh giá sản phẩm">
               <span><i class="bi bi-star me-1"></i>Chưa có đánh giá</span>
               <span style="font-size: 0.7rem;">Xem</span>
           </div>`;

    return `
        <div class="${colClass}">
            <div class="card product-card ${hasDisc ? "is-promo" : ""} ${st.isFoodUrgent ? "is-food-urgent" : ""} h-100 d-flex flex-column overflow-hidden">
                <div class="product-img-wrap" onclick="window.location.href='${detailUrl}'" title="Bấm để xem trang chi tiết sản phẩm">
                    ${imgHtml}
                    ${hasDisc ? `<span class="badge bg-danger product-promo-ribbon"><i class="bi bi-fire me-1"></i>-${p.discountPercent}%</span>` : ""}
                    <span class="badge product-stock-pill ${st.isLowStock ? "bg-danger" : ""}">
                        ${getSellableStock(p) > 0 ? `Kho: ${getSellableStock(p)} ${escapeHtml(p.unit)}` : "Hết hàng"}
                    </span>
                    <button type="button" class="product-album-pill border-0" style="pointer-events:auto; cursor:pointer;"
                        onclick="event.stopPropagation(); openProductAlbum('${p.id}')" title="Xem nhanh album ảnh">
                        <i class="bi bi-images"></i> ${imgs.length > 1 ? imgs.length + " ảnh" : "Xem nhanh"}
                    </button>
                    <button type="button" class="ad-wish-btn ${wished ? "is-wished" : ""}" style="top:auto; bottom:8px; right:${isPosMgr ? "74px" : "8px"}; width:26px; height:26px;"
                        title="Yêu thích" onclick="toggleWishlist('${p.id}', event)">
                        <i class="bi ${wished ? "bi-heart-fill" : "bi-heart"}" style="font-size:0.78rem;"></i>
                    </button>
                    ${isPosMgr ? `<button type="button" class="btn-change-img" title="Thêm / Đổi ảnh nhanh"
                        onclick="event.stopPropagation(); triggerChangeProductImage('${p.id}')">
                        <i class="bi bi-camera-fill me-1"></i>Ảnh
                    </button>` : ""}
                </div>

                <div class="p-3 d-flex flex-column flex-grow-1">
                    <div class="d-flex justify-content-between align-items-center gap-1 mb-1 flex-wrap">
                        <div class="d-flex flex-wrap gap-1">${getProductCategories(p).map(c => `<a href="${getCollectionUrl(c, c.toUpperCase())}" class="badge bg-light text-secondary border text-decoration-none" style="font-size: 0.68rem;">${escapeHtml(c)}</a>`).join("")}</div>
                        ${isPosMgr || st.isFood ? expiryHtml : ""}
                    </div>

                    ${hasDisc && p.promoLabel ? `<div class="text-danger fw-semibold mb-1" style="font-size: 0.72rem;"><i class="bi bi-tag-fill me-1"></i>${escapeHtml(p.promoLabel)}</div>` : ""}
                    ${isPosMgr && st.isSlowMoving ? `<div class="text-dark fw-semibold mb-1" style="font-size: 0.72rem;"><i class="bi bi-clock-history me-1"></i>Tồn lâu ${st.daysSinceSold} ngày</div>` : ""}

                    <div class="product-title-clamp" title="${escapeHtml(p.name)}">
                        <a href="${detailUrl}" class="product-title-link">${escapeHtml(p.name)}</a>
                    </div>

                    ${ratingHtml}
                    ${sizesHtml}

                    <div class="mt-auto">
                        <div class="product-price-row">
                            ${hasDisc
                                ? `<span class="product-price-main text-danger">${formatVND(effPrice)}</span>
                                   <del class="text-muted small">${formatVND(p.sellPrice)}</del>`
                                : `<span class="product-price-main text-dark">${formatVND(p.sellPrice)}</span>`
                            }
                        </div>

                        <div class="d-flex gap-2">
                            ${isPosMgr ? `<button type="button" class="btn btn-outline-secondary btn-sm px-2 text-nowrap" title="Sửa sản phẩm"
                                onclick="openProductFormModal('${p.id}')">
                                <i class="bi bi-pencil-square"></i>
                            </button>` : ""}
                            <button type="button" class="btn btn-pitch btn-sm flex-grow-1 text-nowrap" ${getSellableStock(p) <= 0 ? "disabled" : ""}
                                onclick="addToCart('${p.id}', '${activeSize.replace(/'/g, "\\'")}')">
                                <i class="bi ${isPosMgr ? "bi-plus-lg" : "bi-cart-plus"} me-1"></i>${getSellableStock(p) <= 0 ? "Hết hàng" : (isPosMgr ? "Chọn mua" : "Thêm vào giỏ")}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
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
        if (countLabel) countLabel.innerText = "0 sản phẩm trên thanh treo";
        stageInner.style.width = "100%";
        layer.innerHTML = `
            <div class="d-flex flex-column align-items-center justify-content-center h-100 pt-5 text-center text-muted px-3">
                <i class="bi bi-stars fs-1 mb-2 opacity-50"></i>
                <div class="fw-semibold mb-1 text-dark">Chưa có mẫu quần áo nào trong danh mục này để treo lên giá!</div>
                <div class="small mb-3">Bạn có thể tắt nút <strong>"Chỉ treo quần áo"</strong> ở góc trên để treo mọi sản phẩm.</div>
                <div class="d-flex flex-wrap justify-content-center gap-2">
                    <button type="button" class="btn btn-outline-dark btn-sm" onclick="document.getElementById('wardrobeOnlyApparelToggle').checked=false; refreshShopViews();">
                        Treo tất cả sản phẩm đang lọc
                    </button>
                    ${canManage("pos") ? `<button type="button" class="btn btn-pitch btn-sm" onclick="openProductFormModal()">+ Thêm mẫu áo mới</button>` : ""}
                </div>
            </div>`;
        if (captionBar) captionBar.innerHTML = `<div class="small text-muted">Chọn danh mục có quần áo để trải nghiệm giá treo 3D.</div>`;
        return;
    }

    wardrobeLastRenderedList = railList;
    if (countLabel) countLabel.innerText = `${railList.length} mẫu đang treo trên thanh`;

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
        const hasDisc = Number(p.discountPercent || 0) > 0;
        const effPrice = getEffectiveSellPrice(p);
        const sizes = Array.isArray(p.sizes) ? p.sizes : [];
        if (sizes.length > 0 && (!cardSelectedSize[p.id] || !sizes.includes(cardSelectedSize[p.id]))) {
            cardSelectedSize[p.id] = sizes[0];
        }

        const el = document.createElement("div");
        el.className = "wardrobe-item";
        el.dataset.idx = idx;

        const imgSideMarkup = coverSrc
            ? `<img src="${coverSrc}" alt="${escapeHtml(p.name)}" draggable="false" onerror="handleProductImgError(this, '${p.icon || "bi-box-seam"}', false)">`
            : `<div class="product-img-fallback"><i class="bi ${p.icon || "bi-person-badge"}"></i></div>`;

        const imgFrontMarkup = coverSrc
            ? `<img src="${coverSrc}" alt="${escapeHtml(p.name)}" draggable="false" onerror="handleProductImgError(this, '${p.icon || "bi-box-seam"}', false)">`
            : `<div class="product-img-fallback border" style="width:160px;height:190px;"><i class="bi ${p.icon || "bi-person-badge"}"></i></div>`;

        const shortPrice = effPrice >= 1000000
            ? (effPrice / 1000000).toFixed(effPrice % 1000000 === 0 ? 0 : 1) + "tr"
            : (effPrice >= 1000 ? Math.round(effPrice / 1000) + "k" : effPrice + "đ");

        el.innerHTML = `
            <div class="wardrobe-hanger-pivot">
                ${getHangerSvgMarkup(idx)}
                <div class="wardrobe-tag">
                    <span class="wardrobe-tag-price ${hasDisc ? "is-promo" : ""}">${shortPrice}</span>
                    ${hasDisc ? `<span class="wardrobe-tag-badge">-${p.discountPercent}%</span>` : ""}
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

    const initialFocus = railList.length >= 3 ? Math.min(2, Math.floor(railList.length / 2)) : 0;
    wardrobeActiveIdx = initialFocus;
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
        scrollWrap.scrollTo({ left: Math.max(0, activeItem.baseX - scrollWrap.clientWidth / 2), behavior: "smooth" });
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

function selectWardrobeSize(prodId, size) {
    cardSelectedSize[prodId] = size;
    updateWardrobeCaption();
}

function updateWardrobeCaption() {
    const bar = document.getElementById("wardrobeCaptionBar");
    if (!bar) return;
    const it = wardrobeItemsState[wardrobeActiveIdx];
    if (!it || !it.prod) {
        bar.innerHTML = `
            <div class="fw-semibold text-dark small mb-1">Giá treo quần áo tương tác openPitch</div>
            <div class="text-muted" style="font-size: 0.78rem;">Di chuột vào mẫu áo để xoay mặt trước · Bấm vào áo để hạ xuống xem chi tiết &amp; mua hàng</div>`;
        return;
    }

    const p = it.prod;
    const hasDisc = Number(p.discountPercent || 0) > 0;
    const effPrice = getEffectiveSellPrice(p);
    const rt = getProductRatingStats(p);
    const sizes = Array.isArray(p.sizes) ? p.sizes : [];
    const activeSize = cardSelectedSize[p.id] || (sizes[0] || "");

    const sizesHtml = sizes.length > 0
        ? `<div class="d-inline-flex flex-wrap align-items-center justify-content-center gap-1 ms-2">
               ${sizes.map(sz => `<button type="button" class="size-chip ${activeSize === sz ? "active" : ""}" onclick="selectWardrobeSize('${p.id}', '${sz.replace(/'/g, "\\'")}')">${escapeHtml(sz)}</button>`).join("")}
           </div>`
        : "";

    bar.innerHTML = `
        <div class="d-flex flex-wrap align-items-center justify-content-center gap-2 mb-1">
            <a href="${getProductDetailUrl(p.id)}" class="fw-bold text-dark fs-6 text-decoration-none">${escapeHtml(p.name)}</a>
            <span class="text-muted">•</span>
            ${hasDisc
                ? `<span class="fw-bold text-danger fs-6">${formatVND(effPrice)}</span><del class="text-muted small">${formatVND(p.sellPrice)}</del>`
                : `<span class="fw-bold text-dark fs-6">${formatVND(p.sellPrice)}</span>`
            }
            ${rt.count > 0 ? `<span class="badge bg-light text-dark border">${renderStarsHtml(rt.avg)} ${rt.avgDisplay} (${rt.count})</span>` : ""}
        </div>
        <div class="text-muted mb-2" style="font-size: 0.76rem;">
            Di chuột vào áo để xoay mặt trước · Bấm trực tiếp vào áo để hạ xuống xem album (${getProductImages(p).length} ảnh)
            ${sizesHtml}
        </div>
        <div class="d-flex flex-wrap justify-content-center gap-2">
            <a href="${getProductDetailUrl(p.id)}" class="btn btn-outline-dark btn-sm px-3">
                <i class="bi bi-box-arrow-up-right me-1"></i> Trang chi tiết
            </a>
            <button type="button" class="btn btn-outline-secondary btn-sm px-3" onclick="openProductAlbum('${p.id}')">
                <i class="bi bi-images me-1"></i> Xem Album
            </button>
            <button type="button" class="btn btn-pitch btn-sm px-3" onclick="addToCart('${p.id}', '${activeSize.replace(/'/g, "\\'")}')">
                <i class="bi bi-cart-plus-fill me-1"></i> Thêm vào giỏ ${activeSize ? "(Size " + escapeHtml(activeSize) + ")" : ""}
            </button>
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
    const hasDisc = Number(prod.discountPercent || 0) > 0;
    const effPrice = getEffectiveSellPrice(prod);
    const sizes = Array.isArray(prod.sizes) ? prod.sizes : [];
    if (sizes.length > 0 && (!cardSelectedSize[prod.id] || !sizes.includes(cardSelectedSize[prod.id]))) {
        cardSelectedSize[prod.id] = sizes[0];
    }

    document.getElementById("albumProdTitle").innerText = `Album ảnh • ${prod.name}`;
    document.getElementById("albumInfoName").innerText = prod.name;
    document.getElementById("albumInfoMeta").innerHTML =
        `Mã: <strong>${prod.id}</strong> • Danh mục: <strong>${escapeHtml(formatProductCategories(prod, ", "))}</strong> • Tồn kho: <strong>${prod.stock} ${escapeHtml(prod.unit)}</strong>` +
        (prod.expiryDate ? ` • HSD: <strong>${formatDateVN(prod.expiryDate)}</strong>` : "");

    const detailLink = document.getElementById("albumDetailPageLink");
    if (detailLink) detailLink.href = getProductDetailUrl(prod.id);

    let bHtml = getProductCategories(prod).map(c => `<span class="badge bg-light text-dark border">${escapeHtml(c)}</span>`).join("");
    if (hasDisc) bHtml += `<span class="badge bg-danger">-${prod.discountPercent}% ${escapeHtml(prod.promoLabel || "KM")}</span>`;
    if (st.isFoodUrgent) bHtml += `<span class="badge bg-danger">${st.expiryStatusText}</span>`;
    document.getElementById("albumBadges").innerHTML = bHtml;

    const rt = getProductRatingStats(prod);
    document.getElementById("albumRatingSummary").innerHTML = rt.count > 0
        ? `<div class="d-flex align-items-center justify-content-between bg-warning bg-opacity-10 border px-2 py-1 small">
               <div class="d-flex align-items-center gap-1">${renderStarsHtml(rt.avg)}<strong class="text-dark">${rt.avgDisplay}/5</strong><span class="text-muted">(${rt.count})</span></div>
               <button type="button" class="btn btn-link btn-sm p-0 text-dark text-decoration-none fw-semibold" onclick="openReviewsFromAlbum()">Xem đánh giá &rarr;</button>
           </div>`
        : `<div class="d-flex align-items-center justify-content-between bg-light border px-2 py-1 small text-muted">
               <span><i class="bi bi-star me-1"></i>Chưa có đánh giá</span>
               <button type="button" class="btn btn-link btn-sm p-0 text-dark text-decoration-none" onclick="openReviewsFromAlbum()">Chi tiết &rarr;</button>
           </div>`;

    document.getElementById("albumPriceBlock").innerHTML = hasDisc
        ? `<span class="fs-4 fw-bold text-danger">${formatVND(effPrice)}</span><del class="text-muted">${formatVND(prod.sellPrice)}</del>`
        : `<span class="fs-4 fw-bold text-dark">${formatVND(prod.sellPrice)}</span>`;

    const stage = document.getElementById("albumMainDisplay");
    if (imgs.length > 0) {
        stage.innerHTML = `<img src="${imgs[activeAlbumIdx]}" alt="${escapeHtml(prod.name)}" onerror="handleProductImgError(this, '${prod.icon || "bi-box-seam"}', false)">`;
    } else {
        stage.innerHTML = `<div class="text-secondary text-center p-4"><i class="bi bi-image fs-1 d-block mb-2"></i>Chưa có ảnh nào.</div>`;
    }

    document.getElementById("albumCounter").innerText = imgs.length > 0 ? `${activeAlbumIdx + 1} / ${imgs.length}` : "0 / 0";
    document.getElementById("albumPrevBtn").classList.toggle("d-none", imgs.length <= 1);
    document.getElementById("albumNextBtn").classList.toggle("d-none", imgs.length <= 1);

    const isPosMgr = canManage("pos");
    document.getElementById("albumAdminTools").classList.toggle("d-none", !isPosMgr);
    document.getElementById("albumEditProdBtn").classList.toggle("d-none", !isPosMgr);
    document.getElementById("btnSetCoverImg").disabled = imgs.length <= 1 || activeAlbumIdx === 0;
    document.getElementById("btnDeleteAlbumImg").disabled = imgs.length === 0;

    document.getElementById("albumThumbStrip").innerHTML = imgs.map((src, idx) => `
        <div class="album-thumb ${idx === activeAlbumIdx ? "active" : ""}" onclick="jumpToAlbumImage(${idx})">
            <img src="${src}" alt="Ảnh ${idx + 1}">
        </div>`).join("");

    const sizeSec = document.getElementById("albumSizeSection");
    const sizeBox = document.getElementById("albumSizePills");
    if (sizes.length > 0) {
        sizeSec.classList.remove("d-none");
        const curSz = cardSelectedSize[prod.id];
        sizeBox.innerHTML = sizes.map(sz => `
            <button type="button" class="size-chip size-chip-lg ${curSz === sz ? "active" : ""}"
                onclick="selectAlbumSize('${prod.id}', '${sz.replace(/'/g, "\\'")}')">${escapeHtml(sz)}</button>`).join("");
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
    addToCart(activeAlbumProdId, cardSelectedSize[activeAlbumProdId] || "");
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
        const escaped = cat.replace(/'/g, "\\'");
        return `
            <div class="d-flex justify-content-between align-items-center px-3 py-2 border-bottom small bg-white">
                <div>
                    <strong class="text-dark">${escapeHtml(cat)}</strong>
                    <span class="badge bg-light text-secondary border ms-1">${count} sản phẩm</span>
                </div>
                ${isCore
                    ? `<span class="text-muted" style="font-size: 0.72rem;">Mặc định</span>`
                    : `<button type="button" class="btn btn-outline-danger btn-sm py-0 px-2" onclick="deleteCategory('${escaped}')"><i class="bi bi-trash"></i></button>`
                }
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
    const allCats = [...new Set([...(db.categories || ["Nước uống", "Đồ ăn", "Phụ kiện"]), ...formSelectedCategories])];
    const box = document.getElementById("prodFormCatChips");
    const countEl = document.getElementById("prodFormCatCount");
    if (!box) return;
    box.innerHTML = allCats.map(cat => {
        const isSel = formSelectedCategories.some(c => c.toLowerCase() === cat.toLowerCase());
        const escaped = cat.replace(/'/g, "\\'");
        return `
            <button type="button" class="size-chip size-chip-lg ${isSel ? "active" : ""}"
                onclick="toggleFormCategory('${escaped}')">
                ${isSel ? '<i class="bi bi-check2 me-1"></i>' : ""}${escapeHtml(cat)}
            </button>`;
    }).join("");
    if (countEl) countEl.innerText = `${formSelectedCategories.length} đã chọn`;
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
        document.getElementById("prodFormTitle").innerText = `Chỉnh sửa: ${p.name}`;
        document.getElementById("editProdId").value = p.id;
        document.getElementById("prodFormName").value = p.name;
        formSelectedCategories = [...getProductCategories(p)];
        document.getElementById("prodFormUnit").value = p.unit;
        const expInEdit = document.getElementById("prodFormExpiry");
        expInEdit.value = p.expiryDate || "";
        expInEdit.disabled = true;
        expInEdit.title = "HSD được quản lý theo từng lô hàng tại trang Kho hàng & NCC";
        document.getElementById("prodFormExpiryLabel").innerText = "HSD lô gần nhất (theo Kho)";
        document.getElementById("prodFormCost").value = p.costPrice;
        document.getElementById("prodFormPrice").value = p.sellPrice;
        stockInput.value = p.stock;
        stockInput.disabled = true;
        stockInput.classList.add("bg-light", "text-muted", "fw-bold");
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
        document.getElementById("prodFormTitle").innerText = "Thêm hàng hóa kinh doanh mới";
        document.getElementById("editProdId").value = "";
        document.getElementById("prodFormName").value = "";
        formSelectedCategories = (defaultCat && cats.includes(defaultCat)) ? [defaultCat] : [cats[0] || 'Phụ kiện'];
        document.getElementById("prodFormUnit").value = "Cái";
        const expInNew = document.getElementById("prodFormExpiry");
        expInNew.value = "";
        expInNew.disabled = false;
        expInNew.title = "";
        document.getElementById("prodFormExpiryLabel").innerText = "HSD lô nhập đầu tiên";
        document.getElementById("prodFormCost").value = 10000;
        document.getElementById("prodFormPrice").value = 20000;
        stockInput.value = 0;
        stockInput.disabled = false;
        stockInput.classList.remove("bg-light", "text-muted", "fw-bold");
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
        return `<button type="button" class="size-chip size-chip-lg ${active ? "active" : ""}" onclick="toggleFormSize('${sz.replace(/'/g, "\\'")}')">${escapeHtml(sz)}</button>`;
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
    if (formImagesTemp.length === 0) {
        box.innerHTML = `<span class="text-muted" style="font-size: 0.74rem;">Chưa có ảnh nào được chọn.</span>`;
        return;
    }
    box.innerHTML = formImagesTemp.map((src, i) => `
        <div class="position-relative" style="width: 58px; height: 48px;">
            <img src="${src}" class="w-100 h-100 border" style="object-fit: cover;">
            <button type="button" class="btn btn-danger btn-sm p-0 position-absolute top-0 end-0 d-flex align-items-center justify-content-center"
                style="width: 18px; height: 18px; font-size: 0.65rem;" onclick="removeFormTempImage(${i})">&times;</button>
        </div>`).join("");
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
            Object.assign(prod, basePayload);
            cart.forEach(c => {
                if (c.id === editId) {
                    c.name = prod.name;
                    c.originalPrice = prod.sellPrice;
                    c.price = getEffectiveSellPrice(prod);
                }
            });
            persistSharedShopCart();
        }
        toastMsg = `Đã cập nhật thông tin "${basePayload.name}"!`;
    } else {
        const initStock = Math.max(0, Math.floor(Number(document.getElementById("prodFormStock").value) || 0));
        const shouldLogImport = document.getElementById("prodFormCreateImport").checked;
        const isFoodNew = selectedCats.some(c => String(c).toLowerCase() === "đồ ăn");
        if (initStock > 0 && isFoodNew && !formExpiry) {
            showToast("Đồ ăn có tồn đầu kỳ bắt buộc nhập HSD để hệ thống cảnh báo trước 1 ngày!", "warning");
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
        db.products.forEach(p => { if (Number(p.discountPercent || 0) > 0) selectedPromoIds.add(p.id); });
    }
    renderItemPromoChecklist();
    itemPromoModal.show();
}

function renderItemPromoChecklist() {
    const db = getPitchData();
    const kw = (document.getElementById("promoModalSearch").value || "").trim().toLowerCase();
    const tbody = document.getElementById("promoChecklistBody");
    const filtered = db.products.filter(p => !kw || p.name.toLowerCase().includes(kw) || formatProductCategories(p, " ").toLowerCase().includes(kw));
    tbody.innerHTML = filtered.map(p => {
        const st = getProductStatus(p);
        const checked = selectedPromoIds.has(p.id) ? "checked" : "";
        const hasDisc = Number(p.discountPercent || 0) > 0;
        return `
            <tr class="${st.isFoodUrgent ? "table-danger bg-opacity-10" : ""}" style="cursor:pointer;" onclick="togglePromoCheckbox('${p.id}')">
                <td class="text-center" onclick="event.stopPropagation()">
                    <input type="checkbox" class="form-check-input" id="chk_promo_${p.id}" ${checked} onchange="togglePromoCheckbox('${p.id}', this.checked)">
                </td>
                <td>
                    <div class="fw-semibold">${escapeHtml(p.name)}</div>
                    <span class="text-muted" style="font-size:0.72rem;">${escapeHtml(formatProductCategories(p, ", "))} • Tồn: ${p.stock} ${escapeHtml(p.unit)}</span>
                </td>
                <td>${formatVND(p.sellPrice)}</td>
                <td>${p.expiryDate ? `<span class="${st.isFoodUrgent || st.isExpired ? "text-danger fw-bold" : "text-muted"}">${formatDateVN(p.expiryDate)}</span>` : "--"}</td>
                <td>${hasDisc ? `<span class="badge bg-danger">-${p.discountPercent}% (${escapeHtml(p.promoLabel || "KM")})</span>` : `<span class="text-muted">Chưa KM</span>`}</td>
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
        db.products.forEach(p => { if (getProductStatus(p).needsPromo) selectedPromoIds.add(p.id); });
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
    db.promotions.push({
        id: genId("KM"),
        code,
        name: document.getElementById("promoName").value.trim(),
        type: document.getElementById("promoType").value,
        value: Number(document.getElementById("promoValue").value),
        minOrder: Number(document.getElementById("promoMinOrder").value),
        active: true
    });
    savePitchData(db);
    bootstrap.Modal.getInstance(document.getElementById("promoModal")).hide();
    e.target.reset();
    renderCustomerAndVoucherOptions();
    showToast(`Đã tạo mã Voucher "${code}" thành công!`, "success");
}

// =========================================================
// GIỎ HÀNG ĐỒNG BỘ XUYÊN TRANG & THANH TOÁN POS
// =========================================================
function renderCustomerAndVoucherOptions() {
    const db = getPitchData();
    const select = document.getElementById("posCustomerSelect");
    if (select) {
        select.innerHTML = `<option value="">Khách mua lẻ tại quầy</option>`;
        db.bookings.forEach(b => {
            const pitch = db.pitches.find(p => p.id === b.pitchId);
            const label = `${pitch ? pitch.name : b.pitchId} - ${b.customer} (${getBookingTimeLabel(db, b)})`;
            select.innerHTML += `<option value="${b.id}">${escapeHtml(label)}</option>`;
        });
    }

    const vSel = document.getElementById("posVoucherSelect");
    if (vSel) {
        const prevVal = vSel.value;
        vSel.innerHTML = `<option value="">-- Không áp dụng Voucher --</option>`;
        (db.promotions || []).filter(pm => pm.active).forEach(pm => {
            const desc = pm.type === "percent" ? `-${pm.value}%` : `-${formatVND(pm.value)}`;
            vSel.innerHTML += `<option value="${pm.code}">${pm.code} (${desc} • Đơn từ ${formatVND(pm.minOrder)})</option>`;
        });
        if (prevVal) vSel.value = prevVal;
    }
}

function getCartTotalQtyForProd(prodId) {
    return cart.filter(c => c.id === prodId).reduce((sum, c) => sum + c.qty, 0);
}

function addToCart(prodId, size = "", qtyToAdd = 1) {
    const db = getPitchData();
    const prod = db.products.find(p => p.id === prodId);
    if (!prod || getSellableStock(prod) <= 0) {
        showToast(prod && getExpiredStock(prod) > 0
            ? "Sản phẩm chỉ còn lô đã hết hạn sử dụng nên không thể bán!"
            : "Sản phẩm này đã hết hàng trong kho!", "danger");
        return false;
    }
    const addCount = Math.max(1, Number(qtyToAdd) || 1);
    const chosenSize = size || (Array.isArray(prod.sizes) && prod.sizes.length > 0 ? prod.sizes[0] : "");
    const totalInCart = getCartTotalQtyForProd(prodId);
    if (totalInCart + addCount > getSellableStock(prod)) {
        showToast(`Chỉ còn ${getSellableStock(prod) - totalInCart} ${prod.unit} còn hạn khả dụng trong kho!`, "warning");
        return false;
    }

    const effPrice = getEffectiveSellPrice(prod);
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
    showToast(`Đã thêm ${addCount}× ${prod.name}${chosenSize ? " (Size " + chosenSize + ")" : ""} vào giỏ!`, "success");
    return true;
}

function changeQty(itemKey, delta) {
    const db = getPitchData();
    const item = cart.find(c => c.key === itemKey);
    if (!item) return;
    const prod = db.products.find(p => p.id === item.id);
    if (delta > 0 && prod && getCartTotalQtyForProd(item.id) >= getSellableStock(prod)) {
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
    const warnEl = document.getElementById("voucherWarningHint");
    if (!container) {
        updateNavBadges(false);
        return;
    }

    if (cart.length === 0) {
        container.innerHTML = `<div class="text-center text-muted py-4 small"><i class="bi bi-bag fs-3 d-block mb-1 opacity-50"></i>Chưa có mặt hàng nào trong giỏ</div>`;
        const gEl = document.getElementById("cartGrossAmount");
        const dEl = document.getElementById("cartDiscountAmount");
        const tEl = document.getElementById("cartTotalAmount");
        if (gEl) gEl.innerText = "0đ";
        if (dEl) dEl.innerText = "-0đ";
        if (tEl) tEl.innerText = "0đ";
        if (warnEl) warnEl.classList.add("d-none");
        updateNavBadges(false);
        return;
    }

    container.innerHTML = cart.map(item => `
        <div class="d-flex justify-content-between align-items-center py-2 border-bottom small">
            <div style="max-width: 62%;">
                <a href="${getProductDetailUrl(item.id)}" class="fw-semibold text-dark text-decoration-none text-truncate d-block" title="${escapeHtml(item.name)}">
                    ${escapeHtml(item.name)}
                    ${item.size ? `<span class="badge bg-light text-dark border ms-1">Size ${escapeHtml(item.size)}</span>` : ""}
                </a>
                <span class="text-muted">
                    ${item.price < item.originalPrice ? `<del class="me-1">${formatVND(item.originalPrice)}</del>` : ""}
                    <strong class="${item.price < item.originalPrice ? "text-danger" : "text-dark"}">${formatVND(item.price)}</strong> / ${escapeHtml(item.unit)}
                </span>
            </div>
            <div class="d-flex align-items-center gap-1">
                <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" onclick="changeQty('${item.key.replace(/'/g, "\\'")}', -1)">-</button>
                <span class="fw-bold px-1">${item.qty}</span>
                <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" onclick="changeQty('${item.key.replace(/'/g, "\\'")}', 1)">+</button>
            </div>
        </div>`).join("");

    const calc = computeCartTotals();
    document.getElementById("cartGrossAmount").innerText = formatVND(calc.gross);
    document.getElementById("cartDiscountAmount").innerText = `-${formatVND(calc.totalDiscount)}`;
    document.getElementById("cartTotalAmount").innerText = formatVND(calc.finalTotal);

    if (warnEl) {
        if (calc.voucherWarning) {
            warnEl.innerHTML = `<i class="bi bi-info-circle me-1"></i>${calc.voucherWarning}`;
            warnEl.classList.remove("d-none");
        } else {
            warnEl.classList.add("d-none");
        }
    }
    updateNavBadges(false);
}

function checkoutPOS() {
    if (cart.length === 0) {
        showToast("Vui lòng chọn ít nhất 1 sản phẩm để thanh toán!", "warning");
        return;
    }
    if (!getCurrentUser()) {
        requireLoginForAction("đặt mua & thanh toán đơn hàng", () => checkoutPOS());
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
        const newPrice = getEffectiveSellPrice(pr);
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

    const orderId = genId("POS");
    const today = getTodayISO();
    const nowStr = formatDateTimeVN(new Date());
    const calc = computeCartTotals();

    const purchasedForReview = [];
    const seenIds = new Set();
    cart.forEach(item => {
        if (!seenIds.has(item.id)) {
            seenIds.add(item.id);
            purchasedForReview.push({ productId: item.id, size: item.size || "", reviewed: false });
        }
    });

    // 3) Trừ kho theo FEFO (hết hạn trước xuất trước) và ghi giá vốn thực tế của từng lô vào đơn
    const orderItems = [];
    const exportLogs = [];
    for (const item of cart) {
        const prodRef = db.products.find(p => p.id === item.id);
        const res = consumeStockFEFO(prodRef, item.qty);
        if (!res.ok) {
            window.__OPENPITCH_MEM_DBS = {};   // bỏ thay đổi dở dang trong RAM, nạp lại từ bộ nhớ
            showToast(`Không thể xuất kho "${item.name}" (còn ${res.available} ${item.unit} còn hạn). Vui lòng thử lại!`, "danger");
            return;
        }
        prodRef.lastSoldDate = today;
        orderItems.push({
            productId: item.id,
            size: item.size || "",
            qty: item.qty,
            costPrice: res.avgCost,
            originalPrice: item.originalPrice,
            unitPrice: item.price,
            lots: res.consumed.map(c => ({ lotId: c.lotId, qty: c.qty }))
        });
        const sizeNote = item.size ? ` [Size ${item.size}]` : "";
        const channelTag = orderChannel === "online" ? " [Online Web]" : " [Tại quầy]";
        exportLogs.push({
            id: genId("XK"),
            date: today,
            time: nowStr,
            productId: prodRef.id,
            productName: prodRef.name,
            type: "EXPORT",
            qty: item.qty,
            costPrice: res.avgCost,
            lots: res.consumed.map(c => ({ lotId: c.lotId, qty: c.qty })),
            note: `Bán hàng POS${channelTag}${sizeNote}: ${customerLabel}${item.price < item.originalPrice ? " (Áp giá KM)" : ""}`
        });
    }

    db.posOrders.unshift({
        id: orderId,
        date: today,
        customer: customerLabel,
        bookingId: selectedBookingId,
        channel: orderChannel,
        dayIndex: getTodayDayIndex(),
        paid: true,
        time: nowStr,
        voucherCode: calc.voucherCode,
        voucherDiscount: calc.voucherDiscount,
        items: orderItems
    });
    exportLogs.reverse().forEach(l => db.inventoryLogs.unshift(l));

    if (!savePitchData(db)) {
        window.__OPENPITCH_MEM_DBS = {};   // lưu thất bại (đầy bộ nhớ): không để RAM lệch so với dữ liệu đã lưu
        showToast("Không lưu được đơn hàng do bộ nhớ trình duyệt đầy. Đơn chưa được ghi nhận!", "danger");
        return;
    }
    clearCart();
    if (cartOffcanvasInstance) cartOffcanvasInstance.hide();
    refreshShopViews();
    showToast(`Thanh toán thành công ${formatVND(calc.finalTotal)}! Tồn kho & doanh thu đã cập nhật.`, "success");

    if (orderChannel === "online" && purchasedForReview.length > 0) {
        const defaultName = !isPosMgr ? (user.fullName || "") : (selectedBookingId ? customerLabel.split(" - ")[1]?.split(" (")[0] || "" : "");
        openPostPurchaseReviewModal(orderId, purchasedForReview, defaultName);
    }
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
    try { localStorage.setItem("OPENPITCH_WISHLIST", JSON.stringify([...wishlistIds])); } catch (e) {}
    updateNavBadges(true);
    refreshShopViews();
}

function updateNavBadges(animate = false) {
    const cartQty = cart.reduce((s, it) => s + Number(it.qty || 0), 0);
    const cEl = document.getElementById("navCartCount");
    const wEl = document.getElementById("navWishCount");
    if (cEl) {
        cEl.innerText = cartQty;
        if (animate) {
            cEl.classList.remove("op-badge-pop");
            void cEl.offsetWidth;
            cEl.classList.add("op-badge-pop");
        }
    }
    if (wEl) wEl.innerText = wishlistIds.size;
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
        orderId ? `Đơn hàng #${orderId} • Mua Online trên Web` : "Đánh giá sản phẩm đã mua trên Web";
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
            return `
                <button type="button" class="order-review-item-pill ${idx === reviewSession.activeIdx ? "active" : ""} ${it.reviewed ? "done" : ""}" onclick="switchReviewItem(${idx})">
                    ${it.reviewed ? '<i class="bi bi-check-circle-fill"></i>' : '<i class="bi bi-star"></i>'}
                    <span class="text-truncate" style="max-width: 150px;">${escapeHtml(name)}</span>
                </button>`;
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
        const rt = getProductRatingStats(prod);
        prodBox.innerHTML = `
            ${thumbHtml}
            <div class="flex-grow-1 text-truncate">
                <div class="fw-bold text-truncate">${escapeHtml(prod.name)}</div>
                <div class="small text-muted">
                    ${activeItem.size ? `<span class="badge bg-light text-dark border me-1">Size ${escapeHtml(activeItem.size)}</span>` : ""}
                    ${rt.count > 0 ? `Hiện tại: <strong>${rt.avgDisplay}★</strong> (${rt.count} đánh giá)` : "Hãy là người đầu tiên đánh giá sản phẩm này"}
                </div>
            </div>`;
    }

    selectReviewStar(5);
    document.getElementById("reviewComment").value = "";
    document.getElementById("reviewLiveTimestamp").innerText = formatDateTimeVN(new Date());
    document.getElementById("btnSubmitReview").innerHTML = activeItem && activeItem.reviewed
        ? '<i class="bi bi-check2-circle me-1"></i> Gửi thêm đánh giá'
        : '<i class="bi bi-send-fill me-1"></i> Gửi đánh giá';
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
    if (!activeItem) return;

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
    if (!prod) return;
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

    savePitchData(db);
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
    let matchedOrderId = "";
    let matchedSize = "";
    for (const o of (db.posOrders || [])) {
        if (o.channel === "online") {
            const foundIt = (o.items || []).find(it => it.productId === prodId);
            if (foundIt) {
                matchedOrderId = o.id;
                matchedSize = foundIt.size || "";
                break;
            }
        }
    }
    if (productReviewsModal) productReviewsModal.hide();
    setTimeout(() => {
        openPostPurchaseReviewModal(matchedOrderId, [{ productId: prodId, size: matchedSize, reviewed: false }], getCurrentUser()?.fullName || "");
    }, 200);
}

function renderProductReviewsModal() {
    const db = getPitchData();
    const prod = db.products.find(p => p.id === viewingReviewsProdId);
    if (!prod) return;

    const rt = getProductRatingStats(prod);
    const reviews = Array.isArray(prod.reviews) ? prod.reviews : [];

    document.getElementById("reviewsModalTitle").innerText = `Đánh giá sản phẩm • ${prod.name}`;
    document.getElementById("revSummaryAvg").innerText = rt.count > 0 ? rt.avgDisplay : "0.0";
    document.getElementById("revSummaryStars").innerHTML = renderStarsHtml(rt.avg, "fs-5");
    document.getElementById("revSummaryCount").innerText = `${rt.count} lượt đánh giá`;

    let barsHtml = "";
    for (let s = 5; s >= 1; s--) {
        const cnt = rt.breakdown[s] || 0;
        const pct = rt.count > 0 ? Math.round((cnt / rt.count) * 100) : 0;
        barsHtml += `
            <div class="d-flex align-items-center gap-2 small mb-1">
                <span class="fw-semibold text-nowrap" style="width: 44px;">${s} <i class="bi bi-star-fill"></i></span>
                <div class="rating-bar-track"><div class="rating-bar-fill" style="width: ${pct}%;"></div></div>
                <span class="text-muted text-end" style="width: 68px; font-size: 0.74rem;">${cnt} (${pct}%)</span>
            </div>`;
    }
    document.getElementById("revBreakdownBars").innerHTML = barsHtml;

    const filterChips = [
        { star: 0, label: `Tất cả (${rt.count})` },
        { star: 5, label: `5★ (${rt.breakdown[5]})` },
        { star: 4, label: `4★ (${rt.breakdown[4]})` },
        { star: 3, label: `3★ (${rt.breakdown[3]})` },
        { star: 2, label: `2★ (${rt.breakdown[2]})` },
        { star: 1, label: `1★ (${rt.breakdown[1]})` }
    ];
    document.getElementById("revStarFilterGroup").innerHTML = filterChips.map(c => `
        <button type="button" class="btn btn-sm ${viewingReviewsStarFilter === c.star ? "btn-pitch" : "btn-outline-secondary"}"
            style="font-size: 0.74rem;" onclick="setReviewsStarFilter(${c.star})">${c.label}</button>`).join("");

    const boughtOnline = hasOnlinePurchase(db, prod.id);
    document.getElementById("revWriteActionSlot").innerHTML = boughtOnline
        ? `<button type="button" class="btn btn-pitch btn-sm" onclick="writeReviewFromListModal('${prod.id}')"><i class="bi bi-pencil-square me-1"></i> Viết đánh giá</button>`
        : `<span class="badge bg-light text-muted border fw-normal"><i class="bi bi-bag-check me-1"></i>Mua Online trên web để đánh giá</span>`;

    const listBox = document.getElementById("reviewsListContainer");
    const filtered = viewingReviewsStarFilter === 0 ? reviews : reviews.filter(r => Math.round(Number(r.rating)) === viewingReviewsStarFilter);

    if (filtered.length === 0) {
        listBox.innerHTML = `<div class="text-center text-muted py-4 small"><i class="bi bi-chat-square-text fs-2 d-block mb-2 opacity-50"></i>${rt.count === 0 ? "Chưa có đánh giá nào cho sản phẩm này." : `Không có đánh giá ${viewingReviewsStarFilter} sao nào.`}</div>`;
        return;
    }

    listBox.innerHTML = filtered.map(r => {
        const isAnon = Boolean(r.isAnonymous);
        const displayName = isAnon ? "Người dùng ẩn danh" : escapeHtml(r.author || "Khách hàng");
        const avatarInner = isAnon ? '<i class="bi bi-incognito"></i>' : escapeHtml((r.author || "K").trim().charAt(0).toUpperCase());
        return `
            <div class="review-card">
                <div class="d-flex gap-3">
                    <div class="review-avatar ${isAnon ? "is-anon" : ""}">${avatarInner}</div>
                    <div class="flex-grow-1">
                        <div class="d-flex flex-wrap justify-content-between align-items-center gap-1 mb-1">
                            <div class="d-flex align-items-center flex-wrap gap-2">
                                <strong class="small text-dark">${displayName}</strong>
                                <span class="badge bg-light text-dark border" style="font-size: 0.68rem;"><i class="bi bi-patch-check-fill me-1"></i>Đã mua trên Web</span>
                                ${r.size ? `<span class="badge bg-light text-secondary border" style="font-size: 0.68rem;">Size ${escapeHtml(r.size)}</span>` : ""}
                            </div>
                            <span class="text-muted" style="font-size: 0.74rem;"><i class="bi bi-clock me-1"></i>${escapeHtml(r.createdAt || "")}</span>
                        </div>
                        <div class="mb-1">${renderStarsHtml(r.rating, "small")} <span class="small fw-semibold ms-1">${r.rating}/5</span></div>
                        <div class="small text-secondary" style="white-space: pre-line;">${escapeHtml(r.comment)}</div>
                    </div>
                </div>
            </div>`;
    }).join("");
}

// Gọi callback render lại trang hiện tại (mỗi trang đăng ký window.onShopDataChanged)
function refreshShopViews() {
    if (typeof window.onShopDataChanged === "function") {
        window.onShopDataChanged();
    }
    renderCart();
}

// =========================================================
// SLIDE-OVER CART DRAWER (DÙNG CHO TRANG CHI TIẾT PRODUCT.HTML)
// =========================================================
function ensureCartDrawer() {
    if (document.getElementById("opCartDrawer")) return;
    const html = `
    <div class="offcanvas offcanvas-end op-cart-offcanvas" tabindex="-1" id="opCartDrawer">
        <div class="offcanvas-header">
            <h6 class="offcanvas-title fw-bold mb-0" id="posBillTitle"><i class="bi bi-bag-check-fill me-2"></i>GIỎ HÀNG CỦA BẠN</h6>
            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="offcanvas"></button>
        </div>
        <div class="offcanvas-body d-flex flex-column p-3">
            <div class="d-flex justify-content-between align-items-center pb-2 mb-2 border-bottom">
                <span class="small text-muted">Đồng bộ tự động trên toàn cửa hàng</span>
                <button type="button" class="btn btn-link btn-sm text-danger text-decoration-none p-0" onclick="clearCart()">Xóa hết</button>
            </div>
            <div id="posStaffOrderControls" class="d-none">
                <div class="mb-2">
                    <label class="form-label small fw-semibold">Khách hàng / Gắn vào sân:</label>
                    <select id="posCustomerSelect" class="form-select form-select-sm"></select>
                </div>
                <div class="mb-3">
                    <label class="form-label small fw-semibold">Hình thức mua hàng:</label>
                    <select id="posChannelSelect" class="form-select form-select-sm">
                        <option value="online">Mua Online trên Web (Có đánh giá)</option>
                        <option value="counter">Mua trực tiếp tại quầy</option>
                    </select>
                </div>
            </div>
            <div id="posCustomerBuyerBox" class="mb-3 p-2 px-3 bg-light border small d-none"></div>
            <div id="cartItemsContainer" class="flex-grow-1 overflow-auto mb-3"></div>
            <div class="mb-3 pt-2 border-top">
                <label class="form-label small fw-semibold"><i class="bi bi-ticket-perforated me-1"></i> Voucher giảm giá:</label>
                <select id="posVoucherSelect" class="form-select form-select-sm" onchange="renderCart()"></select>
                <div id="voucherWarningHint" class="text-danger small mt-1 d-none" style="font-size: 0.76rem;"></div>
            </div>
            <div class="border-top pt-2 small">
                <div class="d-flex justify-content-between text-muted mb-1"><span>Tạm tính:</span><span id="cartGrossAmount">0đ</span></div>
                <div class="d-flex justify-content-between text-danger mb-1"><span>Giảm giá KM:</span><span id="cartDiscountAmount">-0đ</span></div>
                <div class="d-flex justify-content-between align-items-center mb-3 pt-2 border-top">
                    <span class="fw-bold fs-6">Thực thu:</span>
                    <h4 class="fw-bold text-dark mb-0" id="cartTotalAmount">0đ</h4>
                </div>
                <button type="button" class="btn btn-pitch w-100 py-2" id="posCheckoutBtn" onclick="checkoutPOS()">
                    <i class="bi bi-bag-check me-1"></i> Đặt mua &amp; Thanh toán
                </button>
            </div>
        </div>
    </div>`;
    document.body.insertAdjacentHTML("beforeend", html);
    cartOffcanvasInstance = new bootstrap.Offcanvas(document.getElementById("opCartDrawer"));
}

function openCartDrawer() {
    ensureCartDrawer();
    syncCartPanelRoleUI();
    renderCustomerAndVoucherOptions();
    renderCart();
    cartOffcanvasInstance.show();
}

function syncCartPanelRoleUI() {
    const isPosMgr = canManage("pos");
    const user = getCurrentUser();
    const staffControls = document.getElementById("posStaffOrderControls");
    const buyerBox = document.getElementById("posCustomerBuyerBox");
    const billTitle = document.getElementById("posBillTitle");
    const checkoutBtn = document.getElementById("posCheckoutBtn");

    if (staffControls) staffControls.classList.toggle("d-none", !isPosMgr);
    if (buyerBox) buyerBox.classList.toggle("d-none", isPosMgr);

    if (isPosMgr) {
        if (billTitle) billTitle.innerHTML = '<i class="bi bi-receipt-cutoff me-1"></i> Hóa đơn bán hàng';
        if (checkoutBtn) checkoutBtn.innerHTML = '<i class="bi bi-check2-circle me-1"></i> Thanh toán &amp; Xuất kho';
    } else {
        if (billTitle) billTitle.innerHTML = '<i class="bi bi-bag-check-fill me-1"></i> Giỏ hàng của bạn';
        if (checkoutBtn) checkoutBtn.innerHTML = user
            ? '<i class="bi bi-bag-check me-1"></i> Đặt mua &amp; Thanh toán Online'
            : '<i class="bi bi-box-arrow-in-right me-1"></i> Đăng nhập để Đặt mua';
        if (buyerBox) {
            buyerBox.innerHTML = user
                ? `<div class="d-flex justify-content-between align-items-center">
                       <span><i class="bi bi-person-check-fill me-1"></i>Người mua: <strong>${escapeHtml(user.fullName)}</strong></span>
                       <span class="badge bg-light text-dark border">Mua Online</span>
                   </div>`
                : `<div class="d-flex justify-content-between align-items-center">
                       <span class="text-muted"><i class="bi bi-info-circle me-1"></i>Bạn đang xem tự do</span>
                       <button type="button" class="btn btn-outline-dark btn-sm py-0 px-2" style="font-size: 0.72rem;" onclick="openQuickLoginModal('Đăng nhập để đặt mua hàng nhanh chóng')">Đăng nhập</button>
                   </div>`;
        }
    }
}

// Khởi tạo giỏ hàng bền ngay khi nạp script
initSharedShopCart();