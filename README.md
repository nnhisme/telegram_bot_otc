# GlobalCryptos.Trade — Telegram OTC Crypto Bot

> 🌍 Your secure OTC trading gateway for fast and structured crypto transactions. From region selection to order confirmation, every step is streamlined with transparent calculations and reliable processing.

## ✨ Tính năng chính

- 🌍 **10 quốc gia** — JP, KR, VN, US, CA, SG, MY, ID, PK, AE (có chọn thành phố)
- 🌐 **Đa ngôn ngữ** — Tiếng Anh 🇬🇧, Tiếng Việt 🇻🇳, Tiếng Nhật 🇯🇵
- 💱 **Mua / Bán** USDT, BTC, ETH
- 📈 **Tỷ giá động** — CoinGecko (Crypto → USD) + ExchangeRate-API (USD → Fiat)
- 💸 **Phí linh hoạt** — Ưu tiên: thành phố → quốc gia → mặc định
- 🏦 **Thanh toán** — Chuyển khoản ngân hàng hoặc tiền mặt
- 💾 **MongoDB** — Lưu trữ đơn hàng
- 🔄 **Redis** — Quản lý session (TTL 24 giờ)
- 📱 **Admin** — Đơn hàng tự động chuyển đến Admin Group
- 🐳 **Docker** — Triển khai nhanh với Docker Compose

## 📐 Kiến trúc tính toán tài chính

Bot tuân thủ nghiêm ngặt các quy tắc tính toán tài chính:

### Hai nguồn dữ liệu động bắt buộc

| #   | API                  | Chức năng                     | Cache   |
| --- | -------------------- | ----------------------------- | ------- |
| 1   | **CoinGecko**        | Crypto → USD (BTC, ETH, USDT) | 2 phút  |
| 2   | **ExchangeRate-API** | USD → Fiat                    | 30 phút |

### Công thức tính giá

**BUY (Case B)** — User nhập số tiền fiat, nhận crypto:

```
1. Validate: fiatAmount (TRƯỚC phí) vs min/max
2. feeUsd      = fiatAmount × feePercent / 100
3. netUsd      = fiatAmount − feeUsd
4. cryptoAmount = netUsd / cryptoUsdRate
5. Làm tròn xuống (floor) cuối cùng → CRYPTO_PRECISION
```

**SELL (Case A)** — User nhập số crypto, nhận fiat:

```
1. usdValue  = cryptoAmount × cryptoUsdRate
2. Validate: usdValue (TRƯỚC phí) vs min/max
3. feeUsd    = usdValue × feePercent / 100
4. finalUsd  = usdValue − feeUsd
5. finalFiat = finalUsd × usdToFiatRate
6. Làm tròn xuống (floor) cuối cùng → 2 chữ số thập phân
```

### Quy tắc chống bug

- ❌ KHÔNG BAO GIỜ làm tròn trước bước cuối cùng
- ❌ KHÔNG BAO GIỜ trừ phí trước khi validate limits
- ❌ KHÔNG BAO GIỜ giả định USDT = 1 USD (luôn lấy giá từ CoinGecko)
- ❌ Nếu rate không hợp lệ → throw `RateUnavailableError`

### Độ chính xác (Crypto Precision)

| Crypto | Số thập phân |
| ------ | ------------ |
| USDT   | 6            |
| BTC    | 8            |
| ETH    | 6            |

## 🗂️ Cấu trúc thư mục

```
vietprodev-telegram-bot/
├── src/
│   ├── bot.js                    # Entry point — khởi tạo bot, middleware, error handler
│   ├── config/
│   │   ├── config.js             # Environment variables (BOT_TOKEN, REDIS, MONGO, API keys)
│   │   ├── constants.js          # Countries, Cryptos, Fee Rules, helpers (formatCurrency, formatRate)
│   │   └── index.js              # Re-export config + constants
│   ├── handlers/
│   │   ├── admin.handler.js      # Admin commands (/stats, /find), order management
│   │   ├── command.handler.js    # User commands (/start, /cancel, /help, /order)
│   │   ├── order.handler.js      # Order flow 6 bước (country → city → type → crypto → amount → confirm)
│   │   └── index.js              # Re-export handlers
│   ├── locales/
│   │   ├── en.json               # English translations
│   │   ├── vi.json               # Vietnamese translations
│   │   └── ja.json               # Japanese translations
│   ├── middleware/
│   │   └── admin.js              # Admin authentication middleware
│   ├── services/
│   │   ├── exchangeRate.js       # Dual API: CoinGecko + ExchangeRate-API, cache, RateUnavailableError
│   │   ├── mongodb.js            # MongoDB connection, CRUD operations
│   │   └── index.js              # Re-export services
│   ├── types/
│   │   ├── session.js            # Session schema, Redis adapter
│   │   └── index.js              # Re-export types
│   └── utils/
│       ├── calculator.js         # Financial engine (BUY/SELL), floorFiat, floorCrypto, validateAmount
│       ├── generator.js          # Order code, deposit code, timestamp formatter
│       ├── i18n.js               # i18next initialization & translation helper
│       ├── logger.js             # Logging utility
│       └── index.js              # Re-export utils
├── .env.example                  # Mẫu biến môi trường
├── docker-compose.yml            # Redis + MongoDB + Bot
├── Dockerfile                    # Node.js 18 Alpine
├── package.json
└── README.md
```

## 🚀 Cài đặt & Chạy

### Yêu cầu hệ thống

- **Node.js** >= 18.x
- **Redis** >= 6.x
- **MongoDB** >= 5.x

### 1. Clone repository

```bash
git clone <repository-url>
cd vietprodev-telegram-bot
```

### 2. Cài đặt dependencies

```bash
npm install
```

### 3. Cấu hình môi trường

Sao chép file `.env.example` thành `.env` và cập nhật các giá trị:

```env
# Telegram Bot Configuration
BOT_TOKEN=your_telegram_bot_token_here

# Redis Configuration
REDIS_URL=redis://localhost:6379

# MongoDB Configuration
MONGODB_URI=mongodb://localhost:27017/otc_bot

# Admin User IDs (comma-separated Telegram user IDs)
ADMIN_IDS=815612315

# Admin Group ID (để forward đơn hàng)
ADMIN_GROUP_ID=-1001234567890

# ExchangeRate-API Key (https://www.exchangerate-api.com/)
EXCHANGERATE_API_KEY=your_exchangerate_api_key_here

# Environment
NODE_ENV=development
```

> 💡 **Lấy EXCHANGERATE_API_KEY**: Đăng ký miễn phí tại [exchangerate-api.com](https://www.exchangerate-api.com/) — Free plan: 1,500 requests/tháng.

### 4. Chạy bot

```bash
# Development mode (auto-reload với nodemon)
npm run dev

# Production mode
npm start

# Production mode với PM2
npm run start:pm2
```

## 🐳 Docker Deployment

### Chạy toàn bộ stack với Docker Compose

```bash
# Build và khởi động tất cả services
docker-compose up -d --build

# Xem logs
docker-compose logs -f bot

# Dừng tất cả
docker-compose down
```

Docker Compose bao gồm 3 services:

| Service   | Image               | Port  |
| --------- | ------------------- | ----- |
| **redis** | `redis:7-alpine`    | 6379  |
| **mongo** | `mongo:latest`      | 27017 |
| **bot**   | Build từ Dockerfile | —     |

> ⚠️ Khi chạy với Docker Compose, `REDIS_URL` và `MONGODB_URL` sẽ được tự động override bằng `redis://redis:6379` và `mongodb://mongo:27017/telegram_bot_otc`.

## 🤖 Lệnh Bot

### Lệnh người dùng

| Lệnh            | Mô tả                                               |
| --------------- | --------------------------------------------------- |
| `/start`        | Bắt đầu giao dịch mới (chọn ngôn ngữ → flow 6 bước) |
| `/cancel`       | Hủy giao dịch hiện tại                              |
| `/help`         | Hiển thị hướng dẫn sử dụng                          |
| `/order`        | Xem 5 đơn hàng gần nhất                             |
| `/order <code>` | Xem chi tiết đơn hàng theo mã                       |

### Lệnh Admin

| Lệnh                   | Mô tả                                              |
| ---------------------- | -------------------------------------------------- |
| `/admin_stats`         | Thống kê & danh sách đơn hàng trong 24 giờ qua     |
| `/admin_pending`       | Xem tất cả đơn đang chờ duyệt (mọi ngày)           |
| `/find_order <mã_đơn>` | Tìm và xem chi tiết đơn hàng theo mã               |
| `/admin_dashboard`     | Bảng tổng kê: giá crypto, phí, quốc gia, thành phố |

## � Hướng dẫn truy cập quyền Admin

### Bước 1: Lấy Telegram User ID

Mỗi tài khoản Telegram có một **User ID** duy nhất (dạng số). Để lấy User ID:

1. Mở Telegram, tìm bot **@userinfobot** hoặc **@raw_data_bot**
2. Gửi tin nhắn bất kỳ → bot sẽ trả về User ID của bạn
3. Hoặc sử dụng bot chính: khi user gửi `/start`, ID sẽ hiển thị trong console log

### Bước 2: Cấu hình Admin trong `.env`

Thêm User ID vào biến `ADMIN_IDS` trong file `.env`:

```env
# Một admin
ADMIN_IDS=123456789

# Nhiều admin (phân cách bằng dấu phẩy)
ADMIN_IDS=123456789,987654321,555555555
```

### Bước 3: Cấu hình Admin Group

Tạo một **Group** hoặc **Supergroup** trên Telegram để nhận thông báo đơn hàng:

1. Tạo group mới trên Telegram
2. Thêm bot vào group (mời bot bằng username)
3. Lấy **Group ID**:
   - Thêm bot **@raw_data_bot** vào group
   - Gửi tin nhắn bất kỳ trong group → bot trả về `chat.id` (dạng số âm, ví dụ: `-1001234567890`)
4. Cập nhật `.env`:

```env
ADMIN_GROUP_ID=-1001234567890
```

### Bước 4: Khởi động lại bot

```bash
# Nếu chạy trực tiếp
npm run dev   # hoặc npm start

# Nếu chạy Docker
docker-compose restart bot
```

### Lệnh Admin

Chỉ user có ID nằm trong `ADMIN_IDS` mới sử dụng được:

| Lệnh                   | Mô tả                                                                             |
| ---------------------- | --------------------------------------------------------------------------------- |
| `/admin_stats`         | Thống kê 24h gần nhất: tổng đơn, doanh thu, phí + danh sách đơn trong 24h         |
| `/admin_pending`       | Toàn bộ đơn đang chờ duyệt ở mọi ngày, nhóm theo ngày, tối đa 200 đơn             |
| `/find_order <mã_đơn>` | Chi tiết đầy đủ một đơn hàng: khách hàng, ví/ngân hàng, tài chính + nút duyệt/hủy |
| `/admin_dashboard`     | Bảng tổng kê hệ thống: giá CoinGecko, bảng phí, 10 quốc gia, mạng crypto          |

### Xử lý đơn hàng trong Admin Group

Khi user xác nhận đơn hàng, bot sẽ tự động gửi thông báo đến Admin Group với đầy đủ thông tin:

```
🔔 ĐƠN HÀNG MỚI!
━━━━━━━━━━━━━━━━━━
🔖 Mã đơn: #OTC-XXXXXXXX
👤 Khách hàng: @username
💱 Loại: 🟢 MUA / 🔴 BÁN
💰 Crypto: USDT/BTC/ETH
💵 Tổng: $XX,XXX USD
━━━━━━━━━━━━━━━━━━
[✅ Duyệt]  [❌ Hủy]
```

Admin nhấn nút:

- **✅ Duyệt** → Đơn chuyển sang `COMPLETED`, user nhận thông báo đơn đã được duyệt
- **❌ Hủy** → Đơn chuyển sang `CANCELLED`, user nhận thông báo đơn bị hủy

### Phân quyền & Bảo mật

| Tính năng              | Mô tả                                                    |
| ---------------------- | -------------------------------------------------------- |
| **Xác thực**           | So khớp `ctx.from.id` với danh sách `ADMIN_IDS`          |
| **Middleware**         | `requireAdmin()` chặn user không có quyền                |
| **Nút Approve/Reject** | Kiểm tra quyền admin trước khi xử lý callback            |
| **Thông báo 2 chiều**  | Admin duyệt/hủy → User nhận thông báo tự động            |
| **Chống xử lý trùng**  | Kiểm tra `order.status !== 'PENDING'` trước khi cập nhật |

## �📋 Quy trình giao dịch (6 bước)

```
Step 0: Chọn ngôn ngữ (EN / VI / JA)
  │
Step 1: Chọn quốc gia
  │
Step 1.1: Chọn thành phố
  │
Step 2: Chọn loại giao dịch (BUY / SELL)
  │
Step 3: Chọn crypto (USDT / BTC / ETH)
  │
Step 4: Nhập số lượng
  │     BUY → nhập fiat amount
  │     SELL → nhập crypto amount
  │
Step 5: Chọn phương thức thanh toán
  │     BANK → nhập wallet/bank info
  │     CASH → nhập contact info + deposit code
  │
Step 6: Xác nhận đơn hàng → Gửi Admin Group
```

## 💸 Bảng phí (Fee Rules)

Phí được tính theo tỷ lệ phần trăm, ưu tiên: **thành phố > quốc gia > mặc định**.

| Phạm vi              | BUY | SELL |
| -------------------- | --- | ---- |
| **Mặc định**         | 3%  | 3%   |
| **US** (cả nước)     | 5%  | 3%   |
| **JP** (cả nước)     | 5%  | 5%   |
| **US:NY** (New York) | 8%  | 3%   |

## 🌍 Quốc gia hỗ trợ

| Quốc gia         | Fiat | Min     | Max      | Thành phố                       |
| ---------------- | ---- | ------- | -------- | ------------------------------- |
| 🇯🇵 Japan         | USD  | $2,000  | $100,000 | Tokyo                           |
| 🇰🇷 South Korea   | USD  | $2,000  | $100,000 | Seoul                           |
| 🇻🇳 Vietnam       | USD  | $2,000  | $100,000 | HCM, Da Nang, Hanoi             |
| 🇺🇸 United States | USD  | $10,000 | $500,000 | California, LA, Westminster, NY |
| 🇨🇦 Canada        | USD  | $2,000  | $100,000 | Toronto                         |
| 🇸🇬 Singapore     | USD  | $2,000  | $100,000 | Singapore                       |
| 🇲🇾 Malaysia      | USD  | $2,000  | $100,000 | Penang, Kuala Lumpur            |
| 🇮🇩 Indonesia     | USD  | $2,000  | $100,000 | Jakarta, Bali                   |
| 🇵🇰 Pakistan      | USD  | $2,000  | $100,000 | Pakistan                        |
| 🇦🇪 UAE           | USD  | $2,000  | $100,000 | Dubai                           |

## 💰 Crypto hỗ trợ

| Crypto               | Networks                           |
| -------------------- | ---------------------------------- |
| 💵 **USDT** (Tether) | TRC20, ERC20, BEP20                |
| ₿ **BTC** (Bitcoin)  | Bitcoin Network, Lightning Network |
| ⟠ **ETH** (Ethereum) | Ethereum Network, Arbitrum One     |

## 🗄️ MongoDB Schema

### Collection: `orders`

```javascript
{
  orderCode: String,        // Mã đơn hàng (unique)
  userId: Number,           // Telegram User ID
  username: String,         // Telegram username
  firstName: String,
  lastName: String,
  country: String,          // Mã quốc gia (e.g. "VN")
  location: String,         // Mã thành phố (e.g. "HCM")
  fiat: String,             // Đơn vị tiền tệ (e.g. "USD")
  txType: String,           // "BUY" | "SELL"
  crypto: String,           // "USDT" | "BTC" | "ETH"
  amount: Number,           // Số tiền fiat (BUY) hoặc USD value (SELL)
  exchangeRate: Number,     // Tỷ giá tại thời điểm giao dịch (1 crypto = X fiat)
  feePercent: Number,       // Phần trăm phí
  feeAmount: Number,        // Số tiền phí (USD)
  cryptoAmount: Number,     // Số lượng crypto
  totalFiat: Number,        // Tổng tiền fiat
  paymentMethod: String,    // "BANK" | "CASH"
  network: String,          // Mạng blockchain (nếu BUY)
  walletAddress: String,    // Địa chỉ ví (nếu BUY)
  bankInfo: {               // Thông tin ngân hàng (nếu SELL + BANK)
    bankName: String,
    accountNumber: String,
    accountHolder: String
  },
  contactInfo: {            // Thông tin liên hệ (nếu CASH)
    contact: String
  },
  depositCode: String,      // Mã đặt cọc (nếu CASH)
  status: String,           // "PENDING" | "COMPLETED" | "CANCELLED"
  createdAt: Date,
  updatedAt: Date,
  submittedAt: Date
}
```

### Indexes

```javascript
{
  orderCode: 1;
} // unique
{
  userId: 1;
} // query by user
{
  createdAt: -1;
} // sort by date
{
  status: 1;
} // filter by status
```

## 🛠️ Tech Stack

| Thành phần          | Công nghệ                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------- |
| **Runtime**         | Node.js 18                                                                               |
| **Bot Framework**   | [grammY](https://grammy.dev/)                                                            |
| **Session Storage** | Redis + [@grammyjs/storage-redis](https://www.npmjs.com/package/@grammyjs/storage-redis) |
| **Database**        | MongoDB + [mongodb driver](https://www.npmjs.com/package/mongodb)                        |
| **HTTP Client**     | [axios](https://www.npmjs.com/package/axios)                                             |
| **i18n**            | [i18next](https://www.i18next.com/)                                                      |
| **Crypto Prices**   | [CoinGecko API](https://www.coingecko.com/en/api) (Free)                                 |
| **Fiat Rates**      | [ExchangeRate-API](https://www.exchangerate-api.com/) (Free)                             |
| **Container**       | Docker + Docker Compose                                                                  |

## 🔧 Troubleshooting

### Lỗi kết nối Redis

```
❌ Redis Client Error: connect ECONNREFUSED
```

**Giải pháp:** Đảm bảo Redis đang chạy trên port 6379.

```bash
# Kiểm tra Redis
redis-cli ping
# Expected: PONG
```

### Lỗi kết nối MongoDB

```
❌ MongoDB connection error
```

**Giải pháp:** Đảm bảo MongoDB đang chạy và `MONGODB_URI` trong `.env` đúng.

### Lỗi tỷ giá (RateUnavailableError)

```
❌ Exchange rate unavailable!
```

**Giải pháp:**

- Kiểm tra kết nối internet
- Kiểm tra CoinGecko API status: https://status.coingecko.com/
- Kiểm tra `EXCHANGERATE_API_KEY` trong `.env` có hợp lệ không
- Bot sẽ tự động dùng cache cũ nếu API tạm thời lỗi. Chỉ báo lỗi khi không có cache nào.

### Bot không phản hồi

**Giải pháp:**

- Kiểm tra `BOT_TOKEN` trong `.env`
- Đảm bảo bot chưa chạy ở instance khác (chỉ 1 instance/token)
- Kiểm tra logs: `docker-compose logs -f bot`

## 📄 License

MIT

## 👤 Author

**nnhisme**
