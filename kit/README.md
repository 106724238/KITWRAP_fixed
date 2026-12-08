# KITWRAP

## Cấu trúc (đã sửa cho Vercel)
- `public/` – web app (`index.html`) và **demo 3D** (`demo.html`, đường dẫn `/demo`)
- `api/` – Vercel functions (alert, profile, test, cancel, alerts, config)
- `lib/supabase.js`, `supabase/schema.sql`, `firmware/`, `server/` (Express cũ, chỉ chạy local)

## Triển khai
1. Supabase: chạy `supabase/schema.sql` (nếu đã có bảng từ trước, chạy 2 dòng ALTER ở cuối file).
2. Vercel: import repo, đặt env `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`. Deploy lại.
3. Telegram: tạo bot qua @BotFather; điện thoại mở bot, bấm Start; lấy chat ID qua @userinfobot.

## Kịch bản demo
1. Điện thoại: mở Telegram (đã Start bot).
2. Laptop (Chrome): mở web → đăng nhập → nhập tên + chat ID → Lưu → bấm "Mở bản demo 3D".
3. Chọn Wristband/Pendant → "Kết nối Bluetooth" → bấm lần lượt: Đo nhịp tim, Nhịp tim 165, Té ngã (5s để bấm "Tôi ổn"), Gửi GPS, SOS. Mỗi thao tác gửi tin về Telegram.
Có phần cứng thật: dùng nút "Kết nối Bluetooth" ở trang chính (Web Bluetooth, Chrome).
