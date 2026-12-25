// =========================================================
// CHUYỂN ĐỘNG DÙNG CHUNG (không phụ thuộc thư viện ngoài)
// Tôn trọng thiết lập "giảm chuyển động" của hệ điều hành.
// =========================================================
(function () {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!calm) document.documentElement.classList.add("js-motion");

    // 1. Hiện dần khi cuộn tới: thêm thuộc tính data-in vào phần tử
    const seen = typeof IntersectionObserver === "function" && !calm
        ? new IntersectionObserver(entries => {
            entries.filter(e => e.isIntersecting).forEach((e, i) => {
                e.target.style.setProperty("--d", `${Math.min(i, 8) * 55}ms`);
                e.target.classList.add("in");
                seen.unobserve(e.target);
            });
        }, { rootMargin: "0px 0px -5% 0px" })
        : null;
    function reveal(root = document) {
        root.querySelectorAll("[data-in]:not(.in)").forEach(el => seen ? seen.observe(el) : el.classList.add("in"));
    }

    // 2. Nền trượt theo lựa chọn trong nhóm nút (.seg) và tab (.tabs)
    function glide(box) {
        const on = box.querySelector(".btn.active, .nav-link.active, .btn-check:checked + .btn");
        if (!on || !on.offsetWidth || getComputedStyle(box).display === "grid") { if (box.classList.contains("glide")) box.classList.remove("glide"); return; }
        box.style.setProperty("--x", `${on.offsetLeft}px`);
        box.style.setProperty("--w", `${on.offsetWidth}px`);
        // Chỉ thêm khi chưa có: gọi lại classList.add cũng phát sinh thay đổi và làm observer chạy vô tận
        if (!box.classList.contains("glide")) box.classList.add("glide");
        if (box.scrollWidth > box.clientWidth + 2) box.scrollTo({ left: on.offsetLeft - box.clientWidth / 2 + on.offsetWidth / 2, behavior: "smooth" });
    }
    const boxes = new WeakSet();
    function initGlides(root = document) {
        root.querySelectorAll(".seg, .tabs").forEach(box => {
            if (boxes.has(box)) return;
            boxes.add(box);
            glide(box);
            new MutationObserver(() => glide(box)).observe(box, { subtree: true, attributes: true, attributeFilter: ["class"], characterData: true, childList: true });
            box.addEventListener("change", () => glide(box));
            if (typeof ResizeObserver === "function") new ResizeObserver(() => glide(box)).observe(box);
        });
    }

    // 3. Số chạy từ giá trị cũ tới giá trị mới
    const running = new WeakMap();
    function countTo(el, value, format = v => String(Math.round(v))) {
        if (!el) return;
        const from = Number(el.dataset.now || 0);
        el.dataset.now = value;
        cancelAnimationFrame(running.get(el));
        if (calm || document.hidden || from === value) { el.textContent = format(value); return; }
        const t0 = performance.now(), dur = 900;
        const tick = t => {
            const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 4);
            el.textContent = format(p < 1 ? Math.round(from + (value - from) * e) : value);
            if (p < 1) running.set(el, requestAnimationFrame(tick));
        };
        running.set(el, requestAnimationFrame(tick));
        // Dù trình duyệt tạm dừng khung hình, con số cuối vẫn phải đúng
        setTimeout(() => { if (Number(el.dataset.now) === value) el.textContent = format(value); }, dur + 150);
    }

    // 4. Ảnh sản phẩm bay vào giỏ
    function flyToCart(img) {
        const target = [...document.querySelectorAll(".bar-btn .js-cart-count")].map(c => c.closest(".bar-btn")).find(b => b && b.offsetWidth);
        if (!target) return;
        const land = () => { target.classList.remove("bump"); void target.offsetWidth; target.classList.add("bump"); };
        if (calm || !img || !img.offsetWidth || !img.animate) { land(); return; }
        const a = img.getBoundingClientRect(), b = target.getBoundingClientRect();
        const size = Math.min(a.width, 200);
        const x0 = a.left + (a.width - size) / 2, y0 = a.top + (a.height - size) / 2;
        const dx = b.left + b.width / 2 - (x0 + size / 2), dy = b.top + b.height / 2 - (y0 + size / 2);
        const ghost = img.cloneNode();
        ghost.removeAttribute("onerror");
        ghost.className = "fly";
        Object.assign(ghost.style, { left: `${x0}px`, top: `${y0}px`, width: `${size}px`, height: `${size}px` });
        document.body.appendChild(ghost);
        const flight = ghost.animate([
            { transform: "none", opacity: 1 },
            { transform: `translate(${dx * .45}px, ${Math.min(dy * .45, 0) - 60}px) scale(.6) rotate(8deg)`, opacity: .95, offset: .45 },
            { transform: `translate(${dx}px, ${dy}px) scale(.08) rotate(24deg)`, opacity: .3 }
        ], { duration: 750, easing: "cubic-bezier(.5, 0, .3, 1)" });
        const finish = () => { ghost.remove(); land(); };
        flight.onfinish = finish;
        flight.oncancel = finish;
    }

    // 5. Pháo giấy khi đặt sân thành công hoặc có nhà vô địch
    function confetti() {
        if (calm || document.getElementById("opConfetti")) return;
        const cv = document.createElement("canvas");
        cv.id = "opConfetti";
        cv.width = innerWidth; cv.height = innerHeight;
        document.body.appendChild(cv);
        const g = cv.getContext("2d");
        const colors = ["#22C55E", "#FFFFFF", "#FBBF24", "#60A5FA", "#15803D"];
        const bits = Array.from({ length: 130 }, (_, i) => {
            const left = i % 2 === 0, k = innerHeight * .02;
            return { x: left ? -10 : cv.width + 10, y: cv.height * .72, vx: (left ? 1 : -1) * (4 + Math.random() * 11), vy: -(k * .55 + Math.random() * k * .75), r: Math.random() * 6, vr: (Math.random() - .5) * .35, w: 6 + Math.random() * 7, c: colors[i % colors.length] };
        });
        const t0 = performance.now();
        const tick = t => {
            const life = (t - t0) / 2600;
            g.clearRect(0, 0, cv.width, cv.height);
            g.globalAlpha = Math.max(0, Math.min(1, (1 - life) * 3));
            bits.forEach(b => {
                b.vy += .32; b.vx *= .985; b.x += b.vx; b.y += b.vy; b.r += b.vr;
                g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(b.r * 2));
                g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.w / 4, b.w, b.w / 2); g.restore();
            });
            if (life < 1) requestAnimationFrame(tick); else cv.remove();
        };
        requestAnimationFrame(tick);
        setTimeout(() => cv.remove(), 4000);
    }

    // 6. Thẻ nghiêng 3D và quầng sáng theo con trỏ (thêm thuộc tính data-tilt)
    function initTilt() {
        if (calm || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
        let cur = null;
        const clear = () => { if (cur) { cur.style.removeProperty("--rx"); cur.style.removeProperty("--ry"); cur = null; } };
        document.addEventListener("pointermove", e => {
            const el = e.target.closest ? e.target.closest("[data-tilt]") : null;
            if (el !== cur) { clear(); cur = el; }
            if (!el) return;
            const q = el.getBoundingClientRect(), x = (e.clientX - q.left) / q.width, y = (e.clientY - q.top) / q.height;
            el.style.setProperty("--ry", `${((x - .5) * 7).toFixed(2)}deg`);
            el.style.setProperty("--rx", `${((.5 - y) * 6).toFixed(2)}deg`);
            el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
            el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
        }, { passive: true });
        document.addEventListener("pointerleave", clear);
    }

    // Chuyển trang: trình duyệt có thể hủy hiệu ứng giữa chừng, khi đó chỉ bỏ qua hiệu ứng
    ["pageswap", "pagereveal"].forEach(type => addEventListener(type, e => {
        const vt = e.viewTransition;
        if (vt) [vt.ready, vt.finished, vt.updateCallbackDone].forEach(pr => pr && pr.catch(() => {}));
    }));

    document.addEventListener("DOMContentLoaded", () => {
        reveal();
        initGlides();
        initTilt();
        const bar = document.getElementById("appBar");
        if (bar) {
            const stuck = () => bar.classList.toggle("is-stuck", scrollY > 8);
            addEventListener("scroll", stuck, { passive: true });
            stuck();
        }
        if (document.fonts) document.fonts.ready.then(() => document.querySelectorAll(".seg, .tabs").forEach(glide));
        let timer;
        new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(() => { reveal(); initGlides(); }, 30); })
            .observe(document.body, { childList: true, subtree: true });
    });

    window.opMotion = { reveal, countTo, flyToCart, confetti, calm };
})();
