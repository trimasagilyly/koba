# Hướng dẫn cho chủ dự án

## Bạn đang có gì

PoliSim là một phòng thí nghiệm mô phỏng thị trường chứng khoán, chạy trên máy của bạn và lưu lại đầy đủ từng thí nghiệm.

**Chưa có bằng chứng nào cho thấy mô hình giống thị trường thật, dù là Việt Nam hay nơi khác.** Bạn có thể dùng nó để nghiên cứu cơ chế và giảng dạy. Bạn không thể dùng nó để kết luận T+0 sẽ tác động thế nào đến thị trường Việt Nam.

## Cài đặt và khởi động

Cài Node.js 22 và Python 3.11 trở lên. Sau đó, trong thư mục dự án, chạy một lần:

```bash
npm install
```

```bash
python3 -m venv .venv && .venv/bin/pip install -r research/requirements.txt
```

```bash
npm run build
```

Mỗi lần sử dụng:

```bash
npm start
```

Mở http://localhost:3000. Giao diện dùng tiếng Anh.

## Các bước chính

1. **Nhập dữ liệu** (Data explorer, Import data). Ghi rõ nguồn và giấy phép, rồi ghép tên cột. Nếu giá tính bằng nghìn đồng, đặt đơn vị giá là 1000. Đọc báo cáo chất lượng: phần mềm chỉ ra lỗi chứ không tự sửa.
2. **Cấu hình thị trường** (Market laboratory cho quy tắc, Agent laboratory cho nhà đầu tư). Nút Run simulation chỉ chạy một ví dụ.
3. **Chạy thí nghiệm** (Experiment studio). Viết giả thuyết, chọn yếu tố khác nhau giữa các nhóm, bấm Run. Mỗi nhóm được lặp lại nhiều lần.
4. **Đọc kết quả** (Results workbench). Xem mức chênh lệch và khoảng tin cậy 95% trước. Khoảng này chỉ phản ánh sai số mô phỏng, không phản ánh việc mô hình có đúng hay không. "Synthetic" nghĩa là chứng khoán giả định.
5. **Xuất kết quả** (Research export, Build package). Tệp ZIP cho phép người khác lặp lại toàn bộ nghiên cứu.

## Mức độ tin cậy

| Tình trạng | Nội dung |
|---|---|
| Đã kiểm thử | Khớp lệnh, thanh toán, sổ sách, khả năng lặp lại, thiết kế thí nghiệm, thống kê, kiểm tra dữ liệu, xuất kết quả |
| Còn thử nghiệm | Hành vi nhà đầu tư và mọi tham số mặc định, bán khống, ký quỹ, tạm ngừng giao dịch |
| Đã thử và không đạt | Khớp với lợi suất ngày thực tế. VN-Index: đạt 3 trong 6 tiêu chí trên dữ liệu chưa từng thấy, nhưng xét tổng thể vẫn bị bác bỏ. S&P 500: kém hơn cả bước ngẫu nhiên |
| Cần dữ liệu của bạn | Mọi kết luận về từng cổ phiếu Việt Nam, chênh lệch giá mua bán và sổ lệnh thật |
| Cần bạn xác minh | Quy tắc giao dịch: lấy từ báo chí và công ty chứng khoán, chưa đối chiếu văn bản gốc. Biên độ và bước giá khớp với giá trần, giá sàn thực tế của 18 cổ phiếu HOSE; thứ tự ưu tiên ATO/ATC chưa được xác minh |

T+0 và T+1 trong phần mềm là **giả định**, không phải quy định hiện hành.

## Nghiên cứu đầu tiên cho thấy gì

Trong thị trường mô phỏng, chuyển từ T+2 sang T+0 làm độ sâu sổ lệnh tăng khoảng 7%, biến động giảm khoảng 5%, chênh lệch giá mua bán giảm chưa đến 1%. Bất bình đẳng tài sản gần như không đổi. Tác động nhỏ dần khi mô phỏng dài hơn.

Nếu giả định thêm rằng nhà đầu tư giao dịch nhiều hơn, điều mà phiên bản cũ ngầm làm, tác động lớn hơn nhiều lần. Vì vậy kết luận cũ chủ yếu đến từ giả định ẩn đó.

## Việc cần bạn quyết định hoặc cung cấp

1. Dữ liệu giá cổ phiếu Việt Nam có giấy phép, gồm sự kiện doanh nghiệp và công ty đã hủy niêm yết. Phần mềm có thể tải lịch sử giá từ dịch vụ biểu đồ của VNDIRECT (nút Download history), nhưng điều khoản sử dụng chưa được xác minh. Hãy kiểm tra trước khi công bố.
2. Văn bản quy định gốc để xác nhận quy tắc.
3. Có gộp nhánh `feature/research-workbench` vào `main` hay không. `main` chưa bị thay đổi.
4. Tệp `data/sample/legacy_stocks.json` không rõ nguồn và giấy phép. Nên cân nhắc xóa trước khi công khai dự án.

## Lưu ý

- Kết quả nằm trong thư mục `workspace`, không được lưu vào git. Hãy sao lưu.
- Không đưa phần mềm lên internet vì không có đăng nhập.
