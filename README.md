# Cat Block

Block puzzle trên web: xếp block, giải cứu mèo, hạ Quái Băng, Lửa và Cây.
Thiết kế game: Tran Ngoc Phuong Nhi, 2026.

## Chạy trên máy

```bash
python3 -m http.server 8000
```

Mở http://localhost:8000. Không cần cài thêm gì, không cần build.

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `index.html`, `style.css` | Khung màn hình và giao diện |
| `engine.js` | Luật chơi, công thức quái, nhịp level |
| `game.js` | Màn hình, thao tác, hiệu ứng, lưu game |
| `art.js` | Vẽ block, icon, hạt hiệu ứng |
| `audio.js` | Nhạc và âm thanh, tạo bằng Web Audio |
| `village.js` | Làng mèo, đang ẩn |
| `fonts.css` | Cherry Bomb One, Averia Libre (SIL Open Font License) |
| `img/` | Hình dùng trong game |

Quảng cáo trong game là bản mẫu. Tiến trình lưu trong trình duyệt đang chơi.
