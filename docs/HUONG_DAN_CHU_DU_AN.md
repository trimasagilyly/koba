# Hướng dẫn cho chủ dự án

English: [OWNER_HANDOFF.md](../OWNER_HANDOFF.md)

## Bạn đang có gì

PoliSim là một phòng thí nghiệm mô phỏng thị trường chứng khoán, chạy trên máy của bạn và lưu lại đầy đủ từng thí nghiệm.

**Chưa có bằng chứng nào cho thấy mô hình giống thị trường thật, dù là Việt Nam hay nơi khác.** Trong giai đoạn II, mô hình cải tiến được kiểm tra trên dữ liệu VN-Index và S&P 500 chưa từng dùng, mỗi bộ một lần. Mô hình không đạt với VN-Index và chỉ đạt sát ngưỡng với S&P 500. Bạn có thể dùng PoliSim để nghiên cứu cơ chế và giảng dạy. Bạn không thể dùng nó để kết luận T+0 sẽ tác động thế nào đến thị trường Việt Nam.

## Cài đặt và khởi động

**Windows.** Cài Node.js (bản LTS, từ 22.18) và Python từ 3.11 (đánh dấu ô "Add python.exe to PATH"). Sau đó bấm đúp vào `PoliSim.cmd` trong thư mục dự án. Lần đầu mất vài phút và cần internet. Đóng cửa sổ màu đen để dừng.

**Hệ điều hành khác**, hoặc dùng cửa sổ dòng lệnh trên Windows. Chạy một lần:

```bash
node cli/app.ts setup
```

Mỗi lần sử dụng:

```bash
node cli/app.ts start
```

Nếu thiếu gì đó, lệnh sau cho biết thiếu gì và cách khắc phục:

```bash
node cli/app.ts doctor
```

Giao diện dùng tiếng Anh.

## Các bước chính

1. **Đọc tình trạng mô hình** (Model validation, khung đầu tiên): được phép kết luận gì, không được kết luận gì, dữ liệu nào đã dùng hết.
2. **Cấu hình thị trường** (Market laboratory cho quy tắc, Agent laboratory cho nhà đầu tư). Nút Run simulation chỉ chạy một ví dụ.
3. **Chạy thí nghiệm** (Experiment studio). Viết giả thuyết, chọn điểm khác nhau giữa các nhóm, đặt giai đoạn khởi động (warm-up) ít nhất 20 ngày, bấm Run.
4. **Đọc kết quả** (Results workbench). Xem mức chênh lệch và khoảng tin cậy trước. Khoảng này chỉ phản ánh sai số mô phỏng, không phản ánh việc mô hình có đúng hay không. "Synthetic" nghĩa là chứng khoán giả định.
5. **Xuất kết quả** (Research export, Build package). Tệp ZIP cho phép người khác lặp lại toàn bộ nghiên cứu.

## Giai đoạn II cho thấy gì

- **Biến động theo cụm.** Thị trường thật có lúc êm, có lúc mạnh; mô hình cũ không có điều này. Tám biến thể đã được so sánh. Chỉ những biến thể nhận *tin tức* có độ lớn thay đổi mới thể hiện được. Cả bốn cách để *giao dịch* tự tạo ra hiện tượng này đều không thành công. Mô hình nay thể hiện được hiện tượng, nhưng không giải thích được nó.
- **Kiểm tra cuối cùng: một lần không đạt, một lần đạt sát ngưỡng.** Với VN-Index 2013 đến 2017, mô hình tái hiện đúng tính cụm nhưng dao động quá mạnh (1,4% mỗi ngày, thực tế là 1,0%). Hai mô hình thống kê đơn giản, không có nhà đầu tư nào, lại đạt. Với S&P 500 từ 2019 đến 2026, đây là mô hình duy nhất không bị bác bỏ, nhưng rất sát ngưỡng. Đạt một trong hai lần không có nghĩa là mô hình đã được kiểm chứng. Toàn bộ kết quả: [INDEPENDENT_VALIDATION_V2.md](INDEPENDENT_VALIDATION_V2.md).
- **Rút lại kết quả cũ về thanh toán.** Kết luận "T+0 làm độ sâu tăng khoảng 7%" chủ yếu đến từ những ngày đầu không tự nhiên của mỗi lần mô phỏng. Khi có giai đoạn khởi động, con số chỉ khoảng 1%.
- **Điều còn lại.** Trong các thị trường mô phỏng, T+0 làm biến động giảm hoặc không đổi, từ 0% đến 23% tùy thị trường. Giờ chứng khoán về tài khoản quan trọng hơn số ngày.
- **Nhà tạo lập thị trường** thua lỗ vì giá tiếp tục đi ngược vị thế của họ, không phải vì phí. Khi họ tự bảo vệ, thị trường mỏng hơn và biến động mạnh hơn.
- **Quy định.** Đã đọc sáu văn bản pháp luật. Cải cách năm 2022 không rút ngắn từ T+3 xuống T+2, mà chuyển giờ thanh toán từ sau khi đóng cửa sang trước buổi trưa cùng ngày.
- **Tác động của cải cách 2022** không đo được bằng dữ liệu ngày. Lý do và dữ liệu cần có: [EMPIRICAL_REFORM_FEASIBILITY.md](EMPIRICAL_REFORM_FEASIBILITY.md).

## Mức độ tin cậy

| Tình trạng | Nội dung |
|---|---|
| Đã kiểm thử trên Linux và Windows | Khớp lệnh, thanh toán, sổ sách, khả năng lặp lại, thiết kế thí nghiệm, thống kê, kiểm tra dữ liệu, xuất kết quả, mọi màn hình |
| Còn thử nghiệm | Hành vi nhà đầu tư và mọi tham số mặc định, bán khống, ký quỹ, tạm ngừng giao dịch, các cơ chế mới |
| Đã thử và không đạt | Khớp với lợi suất ngày thực tế, ở cả giai đoạn I và II |
| Cần dữ liệu của bạn | Mọi kết luận về từng cổ phiếu Việt Nam, chênh lệch giá mua bán và sổ lệnh thật |
| Cần bạn xác minh | Quy chế thanh toán áp dụng từ tháng 5/2025 và một số ngày hiệu lực, được đánh dấu trong [PRIMARY_RULES_VERIFICATION.md](PRIMARY_RULES_VERIFICATION.md) |

T+0 và T+1 trong phần mềm là **giả định**, không phải quy định hiện hành.

## Việc cần bạn quyết định hoặc cung cấp

1. **Danh sách cổ phiếu cũ vẫn còn công khai.** Tệp này không rõ nguồn và giấy phép. Nó không chỉ nằm trong các commit cũ mà còn có trong phiên bản hiện tại của `main` và ba nhánh cũ, với tên `app/data/stocks_data.json`; chương trình cũ trên `main` cần tệp này để chạy. Nhánh này không còn dùng nó, nhưng có chung phần lịch sử đầu với `main`. Muốn xóa hẳn thì phải viết lại cả `main` và mọi nhánh. Chuyển kho mã sang chế độ riêng tư là cách đơn giản hơn.

   Tệp thứ hai, từ đó có thể tính ngược lại lợi suất ngày của chỉ số, đã được xóa khỏi lịch sử của nhánh này ngày 23/12/2026. Mã số các commit của giai đoạn II vì vậy đã thay đổi: [REWRITTEN_COMMITS.md](REWRITTEN_COMMITS.md). GitHub có thể vẫn giữ các commit cũ, truy cập được bằng mã số, cho đến khi bộ phận hỗ trợ của họ xóa.
2. **Dữ liệu.** Lịch sử giá cổ phiếu Việt Nam có giấy phép, gồm sự kiện doanh nghiệp và công ty đã hủy niêm yết, hoặc dữ liệu giao dịch trong ngày. Dữ liệu chỉ số dùng ở đây lấy từ nguồn không chính thức, chỉ cho mục đích cá nhân; hãy kiểm tra điều khoản trước khi công bố.
3. **Có gộp nhánh hay không.** Mọi thay đổi nằm ở nhánh `feature/research-workbench`. `main` chưa bị thay đổi và chưa có pull request nào. Giai đoạn I kết thúc ở commit `f567225`.
4. **Vercel.** Tài khoản của bạn tự tạo một bản xem trước công khai sau mỗi lần đẩy mã. Phần mềm từ chối mọi yêu cầu từ ngoài máy của bạn nên các bản này không dùng được. Bạn có thể tắt chúng.

Danh sách đầy đủ các hạn chế: [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md). Tự đánh giá: [ASSESSMENT_V2.md](ASSESSMENT_V2.md).

## Lưu ý

- Kết quả nằm trong thư mục `workspace`, không được lưu vào Git. Hãy sao lưu:

```bash
node cli/polisim.ts backup my-backup.zip
```

- Không đưa phần mềm lên internet vì không có đăng nhập.
