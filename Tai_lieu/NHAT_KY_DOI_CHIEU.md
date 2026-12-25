# Phiếu tự kiểm chứng của sinh viên

Biểu mẫu này để trống phần quan sát. Kết quả tự động trong tệp CSV là dữ liệu đối chiếu của công cụ. Chỉ điền những gì bạn thực sự quan sát, kể cả khi khác dự kiến.

**Người thử** ....................................   **Ngày** ......................   **Trình duyệt và thiết bị** ....................................

## 1. Thử lại độc lập

Tạo phiên mới trên trang diễn tập. Dùng máy tính cầm tay tính trước, rồi so với màn hình và tệp tải được. Ở tình huống 1 đến 4, giữ nguyên dữ liệu giữa các bước.

| Mục | Thao tác | Dự kiến từ phép tính độc lập | Quan sát | Đạt hoặc vấn đề |
| --- | --- | --- | --- | --- |
| 1 | Lưu nháp 10 đôi SP08, sau đó xác nhận | Trước 100, sau 110 đôi. Chi 180.000đ | | |
| 2 | Thử giảm 60% cho hai đôi rồi áp dụng 20% | Lỗ 8.000đ ở 60%. Ở 20% lãi 20.000đ | | |
| 3 | Đặt 2 đôi rồi hủy khi đang chờ | Tồn 108 rồi về 110. Thu 0đ. Đối chiếu mã lô trước và sau | | |
| 4 | Đặt lại 2 đôi và xác nhận đã giao, thu đủ | Doanh thu 56.000đ, vốn 36.000đ, lãi gộp 20.000đ. Chi nhập lớn hơn tiền thu 124.000đ | | |
| 5 | Bấm Xuất CSV, mở bằng bảng tính với UTF-8 và dấu phẩy | Có dòng đơn và tổng. Giá, giảm, vốn và lãi bằng các số ở mục 4 | | |
| 6 | Mở bản xem trước khi in của phiếu nhập và đơn hàng | Đọc đủ mã, số lượng, giá, tổng tiền. Không in thanh điều hướng | | |
| 7 | Đổi ngày sử dụng SP01 từ ngày thứ 3 sang thứ 4 | Còn 12 chai thay vì 102, thiếu 78 nếu cần 90 | | |
| 8 | Dùng bàn phím để chọn mặt hàng, kiểm tra trường bỏ trống và thử màn hình điện thoại | Thấy rõ vị trí đang chọn, hiểu thông báo và sửa được lỗi | | |

## 2. Tự đặt một trường hợp khác

Đổi số lượng SP08 thành 3 đôi và mức giảm thành 10%. Không dùng voucher. Tính giá từng đôi, doanh thu thuần, tổng giá vốn và biên lãi gộp trước khi mở kết quả. Hãy nêu vì sao số ngày chưa bán và việc xác định mẫu mùa trước cần hai biến khác nhau.

- Dự đoán của tôi và cách tính ............................................................
- Số thực tế trên màn hình ............................................................
- Nếu khác, bước đầu tiên có sai lệch ............................................................
- Cách xử lý và kết quả thử lại ............................................................

## 3. Kiểm tra các đề xuất của AI

Chọn ít nhất một nội dung bạn đã tự xem trong nguồn gốc, ví dụ cách Odoo ưu tiên lô hoặc cách Shopify tách tồn khả dụng và hàng đã giữ. Đối chiếu với trang tương ứng trong báo cáo.

| Gợi ý cần kiểm chứng | Tài liệu, mục và ngày tự đọc | Điều nguồn thực sự nói | Phần do đồ án tự chọn | Quyết định và lý do |
| --- | --- | --- | --- | --- |
| | | | | |
| | | | | |

**Gợi ý khi thuyết trình.** Mở trực tiếp một màn hình, dự đoán trước khi thao tác và nêu con số sau thao tác. Chẳng hạn, sau khi giao, còn 108 đôi vì hai đôi đã được giữ ngay khi đặt. Nếu trừ thêm lần nữa sẽ còn 106, sai với lượng đã bán.

## 4. Câu hỏi tự luyện

- Vì sao tiền thu trừ tiền chi đang âm trong khi lãi gộp dương? Hãy chỉ ra phần vốn còn nằm trong hàng tồn.
- Nếu giảm giá giúp bán hết hàng nhưng lãi giảm, cần xem thêm số lượng có thể bán trước hạn và nguy cơ xuất hủy như thế nào?
- Nếu hàng mùa cũ vừa phát sinh đơn, tín hiệu nào sẽ thay đổi? Tín hiệu nào giữ nguyên?
- Vì sao tính tiền trên từng lô cho kết quả chính xác hơn lấy đơn giá bình quân đã làm tròn nhân lại với số lượng?
- Vì sao kết quả kiểm thử tự động chưa đủ để kết luận người dùng thấy giao diện dễ sử dụng?

