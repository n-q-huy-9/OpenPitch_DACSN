let transactions = [];
let barChartInstance = null;
let doughnutChartInstance = null;

const monthPicker = document.getElementById('dashboardMonthPicker'); // ô ẩn, giá trị YYYY-MM
monthPicker.value = getCurrentMonthISO();

function goToCurrentMonth() {
    monthPicker.value = getCurrentMonthISO();
    renderDashboard();
}

function shiftMonth(delta) {
    const [y, m] = monthPicker.value.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    monthPicker.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    renderDashboard();
}

function formatPct(p) { return Number(p).toLocaleString('vi-VN', { maximumFractionDigits: 2 }); }

// Đường doanh thu theo ngày, vẽ bằng SVG để có hiệu ứng chạy nét
function renderDailyChart(entries, y, m) {
    const days = new Date(y, m, 0).getDate();
    const sums = Array(days).fill(0);
    entries.forEach(([d, v]) => { const i = Number(String(d || '').slice(8, 10)) - 1; if (sums[i] !== undefined) sums[i] += v; });
    const max = Math.max(...sums);
    const box = document.getElementById('dailyChart');
    const peakDay = sums.indexOf(max) + 1;
    document.getElementById('dailyPeak').innerText = max > 0 ? `Cao nhất ngày ${peakDay}: ${formatVND(max)}` : '';
    if (max <= 0) { box.innerHTML = '<div class="daily-none">Chưa có doanh thu trong tháng này</div>'; return; }
    const W = 600, H = 170, x = i => (i + .5) * W / days, yy = v => H - 6 - v / max * (H - 26);
    const line = sums.map((v, i) => i === 0 ? `M${x(0)},${yy(v)}` : `C${(x(i - 1) + x(i)) / 2},${yy(sums[i - 1])} ${(x(i - 1) + x(i)) / 2},${yy(v)} ${x(i)},${yy(v)}`).join('');
    const px = (peakDay - .5) / days * 100, py = yy(max) / H * 100;
    box.innerHTML = `<div class="daily-plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Doanh thu từng ngày trong tháng ${m}/${y}, cao nhất ngày ${peakDay}">
            <defs><linearGradient id="dg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#22C55E" stop-opacity=".55"/><stop offset="1" stop-color="#22C55E" stop-opacity="0"/></linearGradient></defs>
            <path class="area" d="${line}L${x(days - 1)},${H}L${x(0)},${H}Z" fill="url(#dg)"/>
            <path class="line" d="${line}" fill="none" stroke="#4ADE80" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linecap="round"/></svg>
            <i class="peak" style="left:${px}%;top:${py}%"></i>
            ${sums.map((v, i) => `<span class="hit" style="left:${i / days * 100}%;width:${100 / days}%" data-tip="Ngày ${i + 1}: ${formatVND(v)}"></span>`).join('')}</div>
        <div class="daily-axis">${[1, 5, 10, 15, 20, 25, days].map(d => `<span style="left:${(d - .5) / days * 100}%">${d}</span>`).join('')}</div>`;
}

function formatCompactVND(val) {
    const num = Number(val) || 0;
    if (Math.abs(num) >= 1000000) return (num / 1000000).toFixed(num % 1000000 === 0 ? 0 : 1) + 'tr';
    if (Math.abs(num) >= 1000) return Math.round(num / 1000) + 'k';
    return String(num);
}

function editOpeningFund() {
    const db = getPitchData();
    opPrompt({
        title: "Quỹ đầu kỳ",
        message: "Số tiền mặt có sẵn trước khi bắt đầu dùng openPitch (đ).",
        defaultValue: db.openingCashFund || 0,
        inputType: "number",
        min: 0,
        confirmText: "Lưu số dư"
    }).then(val => {
        if (val !== null && val !== '' && !isNaN(val) && Number(val) >= 0) {
            db.openingCashFund = Number(val);
            if (!savePitchData(db)) return;
            renderDashboard();
            showToast("Đã lưu quỹ đầu kỳ", "success");
        }
    });
}

function renderDashboard() {
    const db = getPitchData();
    const selectedMonth = monthPicker.value || getCurrentMonthISO();
    const [y, m] = selectedMonth.split('-');
    document.getElementById('openingFundLabel').innerText = formatVND(db.openingCashFund || 0);

    const monthBookings = db.bookings.filter(b => (b.date || getTodayISO()).startsWith(selectedMonth));
    const monthPosOrders = db.posOrders.filter(o => (o.date || getTodayISO()).startsWith(selectedMonth));
    const monthImports = (db.inventoryLogs || []).filter(l => l.type === 'IMPORT' && (l.date || getTodayISO()).startsWith(selectedMonth));

    let pitchPaidRev = 0;
    let pitchUnpaidRev = 0;
    let pitchDepositRev = 0;
    let paidBookingCount = 0;
    const pitchByDay = [0, 0, 0, 0, 0, 0, 0];
    const salesByDay = [0, 0, 0, 0, 0, 0, 0];

    monthBookings.forEach(b => {
        const price = getBookingPrice(db, b);
        const dIdx = b.date ? getDayIndexFromISO(b.date) : (b.dayIndex ?? getTodayDayIndex());
        if (b.paid) {
            pitchPaidRev += price;
            paidBookingCount++;
            pitchByDay[dIdx] += price;
        } else {
            const dep = Math.min(price, Math.max(0, Number(b.deposit) || 0));
            pitchDepositRev += dep;
            pitchUnpaidRev += price - dep;
        }
    });

    let salesTotalRev = 0;
    let salesCOGS = 0;
    let totalPromoDiscount = 0;
    let foodDrinkRev = 0;
    let accessoryRev = 0;

    monthPosOrders.forEach(order => {
        const calc = getPosOrderTotal(db, order);
        const dIdx = order.date ? getDayIndexFromISO(order.date) : (order.dayIndex ?? getTodayDayIndex());
        salesTotalRev += calc.total;
        salesCOGS += calc.cost;
        totalPromoDiscount += calc.totalDiscount;
        foodDrinkRev += calc.foodDrink;
        accessoryRev += calc.accessory;
        salesByDay[dIdx] += calc.total;
    });

    const allEntries=(db.tournaments?.entries||[]).filter(r=>r.state==='accepted');
    const entries=allEntries.filter(r=>r.paidDate.startsWith(selectedMonth));
    const byDay=Array(7).fill(0);
    for(const r of entries)byDay[getDayIndexFromISO(r.paidDate)]+=r.fee;
    const fees=entries.reduce((s,r)=>s+r.fee,0);
    const grandTotal = pitchPaidRev + salesTotalRev + fees;
    const feePct=grandTotal?(fees*100/grandTotal).toFixed(1):0;
    document.getElementById('feeKPI').hidden=!fees;
    document.getElementById('feeKPI').textContent='Lệ phí giải · '+entries.length+' đội · '+formatVND(fees);
    document.getElementById('splitFees').hidden=!fees;
    document.getElementById('splitFees').style.width=feePct+'%';
    const grossProfit = salesTotalRev - salesCOGS;
    const completed = monthPosOrders.map(o=>[o,getPosOrderTotal(db,o)]);
    const refunds=completed.reduce((sum,[o,t])=>sum+t.refund,0);
    const summaryRows = [
        ['Niêm yết',salesTotalRev+totalPromoDiscount+refunds],
        ['Giảm sản phẩm',completed.reduce((s,[o,t])=>s+t.productDiscount,0)],
        ['Voucher',completed.reduce((s,[o,t])=>s+t.voucherDiscount,0)],
        ...(refunds?[['Đã hoàn tiền',refunds]]:[]),
        ['Doanh thu thuần',salesTotalRev],
        ['Giá vốn',salesCOGS],
        ['Lãi gộp',grossProfit]
    ];
    const queue = (db.webOrders||[]).filter(o=>o.status!=='cancelled');
    document.getElementById('salesNumbers').innerHTML=summaryRows.map(([k,v])=>`<div>${k}<b class="${v<0?'text-danger':''}">${formatVND(v)}</b></div>`).join('');
    document.getElementById('salesNote').textContent=`Biên lãi gộp ${salesTotalRev?formatPct(100*grossProfit/salesTotalRev)+'%':'chưa xác định'}. Chỉ tính hàng và nước đã thu trong tháng. Tiền sân, cọc, hao hụt và chi phí vận hành được tách khỏi lãi gộp hàng hóa.`;
    if(refunds)document.getElementById('salesNote').textContent+=' Tiền trả hàng được trừ vào tháng của đơn gốc. Chỉ hàng nhập lại kho bán mới giảm giá vốn.';
    document.getElementById('salesLinks').innerHTML=(canManage('pos')?`<a class="chip" href="orders.html">${queue.length} đơn đang xử lý · mọi tháng</a>`:'')+
        (canManage('inventory')?'<a class="chip" href="pricing.html">Tính giá khuyến mãi</a><a class="chip" href="receipts.html">Phiếu nhập</a>':'');
    document.getElementById('exportSales').onclick=()=>exportTable('Ban-hang-'+selectedMonth,[
        ['Mã đơn','Ngày','Kênh',...summaryRows.map(r=>r[0])],
        ...completed.map(([o,t])=>[o.id,o.date,o.channel,t.grossTotal,t.productDiscount,t.voucherDiscount,...(refunds?[t.refund]:[]),t.total,t.cost,t.total-t.cost]),
        ['Tổng',selectedMonth,'',...summaryRows.map(r=>r[1])]
    ]);

    const pitchPct = grandTotal > 0 ? ((pitchPaidRev / grandTotal) * 100).toFixed(1) : '0.0';
    const salesPct = grandTotal > 0 ? ((salesTotalRev / grandTotal) * 100).toFixed(1) : '0.0';
    const foodDrinkPct = grandTotal > 0 ? ((foodDrinkRev / grandTotal) * 100).toFixed(1) : '0.0';
    const accPct = grandTotal > 0 ? (100*accessoryRev/grandTotal).toFixed(1) : '0.0';

    let monthImportCost = 0;
    monthImports.forEach(log => monthImportCost += getImportLogCost(db, log));
    const monthCashIn = grandTotal + pitchDepositRev;
    const monthNetCashFlow = monthCashIn - monthImportCost;

    let monthWaste = 0;
    (db.inventoryLogs || []).forEach(l => {
        if (l.type === 'EXPORT' && l.reason === 'waste' && (l.date || '').startsWith(selectedMonth)) {
            monthWaste += l.lineCost ?? Number(l.qty || 0) * Number(l.costPrice || 0);
        }
    });

    let allTimeIn = allEntries.reduce((s,r)=>s+r.fee,0);
    db.bookings.forEach(b => { allTimeIn += getBookingCollected(db, b); });
    db.posOrders.forEach(o => { allTimeIn += getPosOrderTotal(db, o).total; });

    let allTimeOut = 0;
    (db.inventoryLogs || []).forEach(l => { allTimeOut += getImportLogCost(db, l); });

    const accumulatedFund = Number(db.openingCashFund || 0) + allTimeIn - allTimeOut;

    const setText = (id, val) => { document.getElementById(id).innerText = val; };
    const isThisMonth = selectedMonth === getCurrentMonthISO();
    setText('monthLabel', `Tháng ${Number(m)}/${y}`);
    document.getElementById('btnThisMonth').classList.toggle('d-none', isThisMonth);

    const setMoney = (id, val) => opMotion.countTo(document.getElementById(id), val, formatVND);
    setMoney('kpiGrandTotal', grandTotal);
    renderDailyChart(monthBookings.filter(b => b.paid).map(b => [b.date, getBookingPrice(db, b)])
        .concat(monthPosOrders.map(o => [o.date, getPosOrderTotal(db, o).total]),entries.map(r=>[r.paidDate,r.fee])), Number(y), Number(m));
    setText('kpiGrossProfit', formatVND(grossProfit));
    setMoney('kpiPitchRev', pitchPaidRev);
    setText('kpiPitchSub', `${paidBookingCount}/${monthBookings.length} ca đã thu, ${formatPct(pitchPct)}%`);
    setMoney('kpiSalesRev', salesTotalRev);
    setText('kpiSalesSub', `${monthPosOrders.length} đơn, ${formatPct(salesPct)}%`);
    document.getElementById('splitPitch').style.width = grandTotal > 0 ? `${pitchPct}%` : '0';
    document.getElementById('splitSales').style.width = grandTotal > 0 ? `${salesPct}%` : '0';
    const drinksUnpaid = monthBookings.filter(b => !b.paid).reduce((sum, b) => sum + getBookingDrinksTotal(b), 0);
    setText('kpiPendingNote', pitchUnpaidRev + drinksUnpaid > 0
        ? `Còn ${formatVND(pitchUnpaidRev)} tiền sân${drinksUnpaid ? ` và ${formatVND(drinksUnpaid)} tiền nước` : ''} chưa thu${pitchDepositRev > 0 ? `, đã cọc ${formatVND(pitchDepositRev)}` : ''}`
        : (monthBookings.length ? 'Đã thu đủ tiền sân' : 'Chưa có ca sân nào'));
    setText('kpiPromoDiscount', formatVND(totalPromoDiscount));
    setText('kpiWaste', formatVND(monthWaste));

    setMoney('cfMonthIn', monthCashIn);
    setMoney('cfMonthOut', monthImportCost);
    setText('cfImportCount', `${new Set(monthImports.map(l=>l.receiptId||l.id)).size} phiếu nhập kho`);
    setText('cfMonthNet', (monthNetCashFlow > 0 ? '+' : '') + formatVND(monthNetCashFlow));
    document.getElementById('cfMonthNet').classList.toggle('text-danger', monthNetCashFlow < 0);
    setMoney('cfAccumulated', accumulatedFund);
    document.getElementById('cfAccumulated').classList.toggle('text-danger', accumulatedFund < 0);

    const summary = getInventoryAlertSummary(db);
    setText('kpiLowStockSub', summary.totalAlerts
        ? `${summary.lowCount} sắp hết, ${summary.expiryCount} cận hoặc quá hạn, ${summary.slowCount} tồn lâu`
        : '');
    syncSidebarAlertBadge();

    const foodBanner = document.getElementById('dashboardFoodBanner');
    if (summary.foodUrgentItems.length > 0) {
        foodBanner.innerHTML = `<span>${urgentFoodText(summary.foodUrgentItems)}</span>
            <a href="inventory.html?filter=expiry" class="btn btn-line btn-sm">Xử lý trong kho</a>`;
        foodBanner.classList.remove('d-none');
    } else {
        foodBanner.classList.add('d-none');
    }

    const lowStockList = document.getElementById('lowStockList');
    if (summary.totalAlerts === 0) {
        lowStockList.innerHTML = `<div class="empty"><i class="bi bi-check2-circle"></i><span>Kho ổn, không có mặt hàng nào cần xử lý</span></div>`;
    } else {
        const sortedAlerts = [...summary.alertItems].sort((a, b) => {
            const sc = s => (s.isFoodUrgent ? 5 : 0) + (s.isExpired ? 4 : 0) + (s.isNearExpiry ? 3 : 0) + (s.isLowStock ? 2 : 0) + (s.isSlowMoving ? 1 : 0);
            return sc(b.st) - sc(a.st);
        });
        lowStockList.innerHTML = sortedAlerts.map(({ p, st }) => {
            const unitSafe = escapeHtml(p.unit || '');
            const promo = bestDiscount(p) > 0 ? `, ưu đãi ${discountText(p)}` : '';
            let tag, sub;
            if (st.isFoodUrgent || st.isExpired) {
                tag = `<span class="tag bad">${st.isExpired ? `Hết hạn ${st.expiredQty} ${unitSafe}` : escapeHtml(st.expiryStatusText)}</span>`;
                sub = `Hạn dùng ${formatDateVN(p.expiryDate)}${promo}`;
            } else if (st.isNearExpiry) {
                tag = `<span class="tag warn">${st.daysToExpiry === 0 ? 'Hết hạn hôm nay' : `Còn ${st.daysToExpiry} ngày`}</span>`;
                sub = `Hạn dùng ${formatDateVN(p.expiryDate)}${promo}`;
            } else if (st.isLowStock) {
                tag = `<span class="tag bad">Còn ${st.sellableStock} ${unitSafe}</span>`;
                sub = `Mức tối thiểu ${p.minStock} ${unitSafe}`;
            } else {
                tag = `<span class="tag">${p.previousSeason ? "Mùa trước" : `Tồn ${st.daysSinceSold} ngày`}</span>`;
                sub = `${p.previousSeason ? 'Xem lại giá' : 'Bán chậm'}${promo}`;
            }
            return `<a class="row-x between" href="inventory.html?q=${encodeURIComponent(p.name)}">
                <span class="grow"><span class="d-block truncate"><strong>${escapeHtml(p.name)}</strong></span><span class="small muted">${sub}</span></span>${tag}</a>`;
        }).join('');
    }

    transactions = [];
    const monthIds = new Set(monthBookings.map(b => b.id));
    monthBookings.forEach(b => {
        const pitch = db.pitches.find(p => p.id === b.pitchId);
        const pitchPrice = getBookingPrice(db, b);
        const linked = monthPosOrders.filter(o => o.bookingId === b.id);
        const goodsPrice = linked.reduce((sum, o) => sum + getPosOrderTotal(db, o).total, 0) + (b.paid ? 0 : getBookingDrinksTotal(b));
        const due = pitchPrice - getBookingCollected(db, b) + getBookingDrinksTotal(b);
        transactions.push({
            date: b.date || '', id: b.id, name: b.customer, paid: b.paid, pitchPrice, goodsPrice, bookingId: b.id, due, linked: linked.map(o => o.id).join(" "),
            sub: `${pitch ? pitch.name : 'Sân đã xóa'}, ${getBookingTimeLabel(db, b)}${(b.drinks || []).length ? `. Nước: ${getBookingDrinksText(b)}` : ''}`
        });
    });
    monthPosOrders.filter(o => !monthIds.has(o.bookingId)).forEach(o => {
        transactions.push({
            date: o.date || '', id: o.id, name: o.customer, paid: true, pitchPrice: 0, goodsPrice: getPosOrderTotal(db, o).total,
            sub: o.channel === 'online' ? 'Mua trên web'+(o.returns?.some(r=>r.status==='refunded')?' · Đã trừ tiền hoàn':'') : 'Bán tại quầy'
        });
    });
    transactions.sort((a, b) => b.date.localeCompare(a.date));
    renderTransactions();
    renderCharts(grandTotal, pitchByDay, salesByDay, pitchPaidRev, foodDrinkRev, accessoryRev, pitchPct, foodDrinkPct, accPct, fees, feePct, byDay);
}

function renderTransactions() {
    const query = opNormalize(document.getElementById('txSearch').value);
    const status = document.getElementById('txStatus').value;
    const rows = transactions.filter(r => (!status || (r.paid ? 'paid' : 'pending') === status)
        && opNormalize([r.name, r.sub, r.id, r.linked, formatDateVN(r.date)].join(' ')).includes(query));
    document.getElementById('txCount').textContent = `${rows.length} / ${transactions.length} giao dịch`;
    const txBody = document.getElementById('recentTxBody');
    txBody.innerHTML = rows.length === 0
        ? `<tr><td colspan="6"><div class="empty"><i class="bi bi-receipt"></i><span>${transactions.length ? 'Không có giao dịch khớp bộ lọc' : 'Chưa có giao dịch trong tháng này'}</span></div></td></tr>`
        : rows.map(r => `
        <tr>
            <td data-label="Ngày" class="nowrap">${formatDateVN(r.date)}</td>
            <td class="main"><strong>${escapeHtml(r.name)}</strong><div class="sub">${escapeHtml(r.sub)}</div>${!r.paid ? `<div class="small text-danger">Còn thu ${formatVND(r.due)}</div>` : ""}</td>
            <td data-label="Tiền sân" class="end">${r.pitchPrice ? formatVND(r.pitchPrice) : '–'}</td>
            <td data-label="Tiền hàng" class="end">${r.goodsPrice ? formatVND(r.goodsPrice) : '–'}</td>
            <td data-label="Tổng" class="end"><strong>${formatVND(r.pitchPrice + r.goodsPrice)}</strong></td>
            <td data-label="Trạng thái" class="end">${r.paid
                ? '<span class="tag ok">Đã thu</span>'
                : `<button type="button" class="btn btn-gold btn-sm" data-id="${escapeHtml(r.bookingId)}" onclick="markBookingPaid(this.dataset.id)">Thu tiền</button>`}</td>
        </tr>`).join('');

}

function renderCharts(grandTotal, pitchByDay, salesByDay, pitchPaidRev, foodDrinkRev, accessoryRev, pitchPct, foodDrinkPct, accPct, fees, feePct, byDay) {
    const inkColor = opCssVar('--ink-3'), gridColor = opCssVar('--line');
    Chart.defaults.font.family = '"Be Vietnam Pro", sans-serif';
    Chart.defaults.font.size = parseFloat(getComputedStyle(document.documentElement).fontSize) * .78;
    Chart.defaults.color = inkColor;

    if (barChartInstance) barChartInstance.destroy();
    barChartInstance = new Chart(document.getElementById('revenueChart'), {
        type: 'bar',
        data: {
            labels: ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'],
            datasets: [
                { label: 'Thuê sân', data: pitchByDay, backgroundColor: opCssVar('--chart-1'), borderRadius: 8, maxBarThickness: 30 },
                { label: 'Bán hàng', data: salesByDay, backgroundColor: opCssVar('--chart-2'), borderRadius: 8, maxBarThickness: 30 },
                ...(fees?[{label:'Lệ phí giải',data:byDay,backgroundColor:opCssVar('--chart-fee'),borderRadius:8,maxBarThickness:30}]:[])
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'top', align: 'end', labels: { boxWidth: 10, boxHeight: 10 } },
                tooltip: {
                    callbacks: {
                        label: ctx => `${ctx.dataset.label}: ${formatVND(ctx.parsed.y || 0)}`
                    }
                }
            },
            scales: {
                x: { grid: { display: false }, border: { color: gridColor } },
                y: {
                    beginAtZero: true,
                    border: { display: false },
                    grid: { color: gridColor },
                    ticks: { callback: val => formatCompactVND(val) }
                }
            }
        }
    });

    if (doughnutChartInstance) doughnutChartInstance.destroy();
    const hasRevData = grandTotal > 0;
    doughnutChartInstance = new Chart(document.getElementById('sourceChart'), {
        type: 'doughnut',
        data: {
            labels: hasRevData
                ? [
                    'Thuê sân',
                    'Nước uống, đồ ăn',
                    'Giày, áo, phụ kiện', ...(fees?['Lệ phí giải']:[])
                ]
                : ['Chưa có doanh thu'],
            datasets: [{
                data: hasRevData ? [pitchPaidRev, foodDrinkRev, accessoryRev,...(fees?[fees]:[])] : [1],
                backgroundColor: hasRevData ? [opCssVar('--chart-1'), opCssVar('--chart-3'), opCssVar('--chart-2'),opCssVar('--chart-fee')] : [gridColor],
                borderWidth: 2,
                borderColor: opCssVar('--surface')
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '68%',
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: ctx => hasRevData ? `${ctx.label}: ${formatVND(ctx.parsed || 0)}` : 'Chưa có dữ liệu doanh thu'
                    }
                }
            }
        }
    });

    const sources = [['--chart-1', 'Thuê sân', pitchPct, pitchPaidRev], ['--chart-3', 'Nước uống, đồ ăn', foodDrinkPct, foodDrinkRev], ['--chart-2', 'Giày, áo, phụ kiện', accPct, accessoryRev]];
    if(fees)sources.push(['--chart-fee','Lệ phí giải',feePct,fees]);
    document.getElementById('sourceSummaryText').innerHTML = hasRevData
        ? sources.map(([c, label, pct, val]) => `<li><i style="background:var(${c})"></i><span>${label}<small class="d-block muted">${formatVND(val)}</small></span><strong>${formatPct(pct)}%</strong></li>`).join('')
        : `<li class="muted">Chưa có doanh thu trong tháng này</li>`;
}

async function markBookingPaid(bookingId) {
    const db = getPitchData();
    const bk = db.bookings.find(b => b.id === bookingId);
    if (bk && !bk.paid) {
        const due = getBookingPrice(db, bk) - getBookingCollected(db, bk) + getBookingDrinksTotal(bk);
        if (!await opConfirm({title: "Xác nhận thu tiền", message: `${bk.customer} · ${formatDateVN(bk.date)} · ${getBookingTimeLabel(db, bk)}. Còn thu ${formatVND(due)} sau khi trừ cọc. Tiền nước đặt kèm đã tính trong số này.`, confirmText: "Đã thu đủ"})) return;
        bk.paid = true;
        syncBookingDrinkOrder(db, bk);
        if (!savePitchData(db)) return;
        renderDashboard();
        showToast(`Đã thu tiền lịch của ${bk.customer}`, "success");
    }
}

window.onAuthStateChanged = renderDashboard;
window.onThemeChanged = renderDashboard;
// Vẽ lại biểu đồ khi phông chữ đã sẵn sàng, tránh nhãn bị cắt
if (document.fonts) document.fonts.load('12px "Be Vietnam Pro"', 'Bán hàng').then(renderDashboard).catch(() => {});
renderDashboard();
