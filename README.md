# Bó Hoa Kết Từ Hàng Vạn Chữ Thư + Bướm Xanh Phát Sáng (Python + WebGL Shader)

Ứng dụng web viết bằng **Python** (`Starlette` + `Uvicorn` + `NumPy` + `Pillow` + `Jinja2`) kết hợp **WebGL GLSL Shaders** chạy mượt 60 FPS trực tiếp trên trình duyệt điện thoại và máy tính.

Người yêu **không cần tải hay cài đặt bất kỳ thứ gì** — chỉ cần nhấn vào link gửi qua Zalo/Messenger là bó hoa tự xoay xoáy từ dưới lên trên và nở rộ ngay trước mắt!

## Điểm đặc biệt

- **35.000+ hạt chữ `"Thư"` phát sáng** được Python (`bouquet_engine.py`) trích xuất từ bức hoa mẫu độ phân giải cao (hoa Ly Stargazer hồng viền trắng, hoa hồng phấn & hoa hồng kem sâm-panh, giấy gói hồng hình nón và nơ lụa trắng) trên nền đen tuyền tinh tế.
- **Chú bướm xanh phát sáng vỗ cánh 3D** cũng được kết từ hơn 2.500 nét chữ `"Thư"`, bay lượn quanh bó hoa kèm vệt bụi tiên ánh xanh và bay tới nơi người ấy chạm tay.
- **Tương tác cực mượt trên cả điện thoại lẫn máy tính**:
  - Vuốt / kéo để xoay nghiêng bó hoa 3D, lướt ngón tay làm gợn sóng các hạt chữ sáng.
  - Phóng to bằng 2 ngón tay, lăn chuột hoặc bấm **`Soi chữ Thư`** để phóng cận cảnh thấy hàng vạn chữ **`Thư`** sắc nét dệt nên từng cánh hoa và nếp giấy.
  - Chạm vào các đóa Ly / Hồng để mở **lời nhắn bí mật**, chạm vào **chiếc nơ lụa trắng** (hoặc nút **Thiệp tay**) để mở bức thư tay niêm phong sáp.
  - Bật **Nhạc dịu** (hộp nhạc Web Audio API) và **Lưu ảnh** sắc nét.
  - Bấm **Tạo link** để đổi tên vẽ hoa, chọn 4 sắc màu ánh sáng, sửa lời chúc và sao chép link ngắn `/g/...` gửi người yêu.

## Cách 1: Lấy link công khai gửi ngay cho người yêu (3 giây, không cần cài thêm gì)

Nháy đúp file **`mo_link_gui_ngiu.bat`** hoặc chạy lệnh:

```powershell
python share_public.py
```

Terminal sẽ tự in ra một đường link công khai `https://xxxxx.lhr.life`. Gửi link đó qua Zalo/Messenger — người yêu nhấn vào là chạy ngay trên điện thoại! *(Giữ cửa sổ terminal mở trong lúc người ấy xem hoa.)*

## Cách 2: Đưa lên mạng cố định 24/7 miễn phí (tắt máy tính vẫn mở được)

Dự án đã chuẩn bị sẵn `requirements.txt`, `render.yaml`, `Procfile` và `Dockerfile`:

1. Đẩy thư mục `bo-hoa-thu` lên GitHub.
2. Đăng nhập [render.com](https://render.com) → **New +** → **Blueprint** → chọn repo.
3. Render sẽ tự đọc `render.yaml` và tạo link vĩnh viễn miễn phí dạng `https://bo-hoa-thu.onrender.com`.
   *(Hoặc tạo **Hugging Face Space** loại Docker và tải thư mục này lên — hệ thống tự chạy bằng `Dockerfile`.)*
