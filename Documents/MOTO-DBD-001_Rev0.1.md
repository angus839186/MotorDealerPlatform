# MOTO-DBD-001 — 資料庫設計與資料字典

| 文件項目 | 內容 |
|---|---|
| 版本 | Rev. 0.1 |
| 日期 | 2026-12-26 |
| 狀態 | 提案草案，待 G0 設計基準核准 |
| 依據 | MOTO-SRS-001 Rev. 0.1、MOTO-SDD-001 Rev. 0.1 |
| 資料庫 | PostgreSQL / Supabase |
| 用途 | 指導 SQL migrations、DB/RLS 測試與模組實作 |

> 本文件為概念與邏輯設計，不是已部署的 migration。表名、型別及約束是建議基準；不得將尚未確認的業務政策視為正式批准。尤其 DEC-01（敏感欄位用戶端加密）若採用，必須重設部分欄位、查詢、匯出與金鑰管理，本版不得直接承諾平台無法讀取明文。

## 1. 資料庫原則與命名

1. 一車一檔：vehicles 代表一次收購入庫的商品個體，不是全球唯一的實體車籍。
2. 一個共用資料庫支援多家店，所有營運資料均有直接或可強制驗證的店家歸屬。
3. 業務規則受 DB constraints、交易函式及權限保護，不能只依賴 UI。
4. 真實資料來源：收購在 acquisitions；直接支出在 expenses；售價於 vehicles；成交在 sales；收退款在 payments。毛利、收款餘額、庫齡即時計算，避免多處重複修改。
5. UUID 為內部 ID；店內 stock_code 給人閱讀。不可使用可猜測的流水號當授權機制。
6. 金額 MVP 使用 bigint（新台幣整元），非浮點；0 與 NULL 有不同意義。任何應允許的小數金額、退款/折讓規則須在未來修改共用金額型別。TypeScript 傳輸需考慮 bigint/JSON 精度，接受整數字串或驗證安全整數，避免默默截位。
7. 時間以 timestamptz 儲存；業務日期採 date（Asia/Taipei）。系統事件時間與業務生效日分開。庫齡及報表日期邊界以台灣時間計算。
8. 表及欄位 snake_case；enum/check 為固定業務狀態；費用分類為資料表可配置。
9. 永久刪除非預設業務操作。依合約與保留政策做授權清除；重要更正、作廢與狀態變動需留痕。
10. 建議內部表置於不對匿名端開放的 schema 或等效 Data API 設定。所有 API 暴露的租戶表均開 RLS，並檢查 grants。公開 schema 不是「可以給所有人讀內部資料」。
11. 下文 PK=主鍵、FK=外鍵、UQ=唯一、NN=NOT NULL。共用欄位略列在 §2，欄位清單須與實際 migration 及 generated types 保持一致。

## 2. 共用欄位、關聯與資料分類

租戶營運表（除複合 PK 或以 vehicle_id/tenant_id 作為 PK 的特殊表）：

| 欄位 | 型別 | 約束 |
|---|---|---|
| id | uuid | PK，系統產生 |
| tenant_id | uuid | NN，FK tenants.id |
| created_at | timestamptz | NN，DB 產生 |
| created_by | uuid nullable | FK auth.users/profiles，系統動作可空但有 actor_type |
| updated_at | timestamptz | NN；異動更新 |
| updated_by | uuid nullable | 授權使用者或系統 |

純追加表（payments、status_logs、price_histories、audit_logs）不開放一般 UPDATE/DELETE，可省 updated_at/by。關鍵表的歷史與資料交還不應因成員刪除而被 cascade 刪除；停用成員採狀態，歷史 actor 保留。

**複合租戶關聯**：父表除了 PK(id)，提供 UQ(tenant_id,id)。子表用 FK(tenant_id,parent_id) → parent(tenant_id,id)，而非只 FK(parent_id)。此規則同時用於 vehicle、sale、category、photo、showroom 等租戶子項。租戶欄位不可由客戶端擅自更換。

分類：P = 可公開但必須發布核准；I = 內部個體資料；S = 敏感（成本、車籍、客戶、收退款）；A = 平台管理資料。訪客只能讀公開投影，不能讀 P 欄位所在的整張內部表。

## 3. ERD

```mermaid
erDiagram
    TENANTS ||--o{ TENANT_MEMBERS : membership
    PROFILES ||--o{ TENANT_MEMBERS : user
    TENANTS ||--o{ SUBSCRIPTIONS : entitlement
    TENANTS ||--o{ VEHICLES : stock
    VEHICLES ||--|| VEHICLE_ACQUISITIONS : acquisition
    VEHICLES ||--o{ VEHICLE_EXPENSES : expenses
    COST_CATEGORIES ||--o{ VEHICLE_EXPENSES : category
    VEHICLES ||--o{ VEHICLE_PHOTOS : photos
    VEHICLES ||--o{ PRICE_HISTORIES : prices
    VEHICLES ||--o{ VEHICLE_STATUS_LOGS : status
    VEHICLES ||--o{ SALES : deals
    SALES ||--o{ PAYMENTS : payments
    TENANTS ||--o| SHOWROOMS : showroom
    SHOWROOMS ||--o{ VEHICLE_LISTINGS : publications
    VEHICLES ||--o| VEHICLE_LISTINGS : listing
    TENANTS ||--o{ AUDIT_LOGS : logs
    PROFILES ||--o| PLATFORM_ADMINS : administration
```

Public listing snapshot 可有車輛關聯，但訪客投影不能傳出內部 vehicle_id、tenant_id、storage key、任何成本或個資。圖示未畫出所有 created_by、歷史、複合外鍵及支援關聯。

## 4. 身分／租戶／訂閱

### 4.1 tenants (A/I)

| 欄位 | 型別 | 規則 |
|---|---|---|
| id | uuid | PK |
| name | text | NN，店家名稱 |
| status | enum | active / suspended / closed |
| aging_alert_days | integer | NN，>0；門檻可設定 |
| created_at, updated_at | timestamptz | NN |

展示名稱與聯絡方式在 showrooms；租戶管理資料禁止公開。

### 4.2 profiles (I)

| 欄位 | 型別 | 規則 |
|---|---|---|
| user_id | uuid | PK，FK auth.users.id |
| display_name | text | NN |
| created_at, updated_at | timestamptz | NN |

密碼與登入資訊由 Auth 管理；不可自行存密碼或重複保存 Auth token。使用者只能查看必要的本人資訊及同店授權的成員基本名稱。

### 4.3 tenant_members (I)

| 欄位 | 型別 | 規則 |
|---|---|---|
| tenant_id | uuid | FK tenants |
| user_id | uuid | FK profiles |
| role | enum | owner / sales_staff / prep_staff |
| status | enum | invited / active / revoked |
| can_view_cost | boolean | 預設 false（owner 擁有全部租戶能力） |
| can_manage_expenses | boolean | 預設依角色 |
| can_confirm_sales | boolean | 預設 false |
| can_cancel_sales | boolean | 預設 false |
| can_manage_payments | boolean | 預設 false |
| can_view_reports | boolean | 預設 false |
| can_publish_listings | boolean | 預設 false |
| joined_at, revoked_at | timestamptz nullable | 歷程 |

PK(tenant_id,user_id)。一人可加入多家店；權限按租戶查驗。最後一位有效 owner 不可被不當撤銷（以交易保護）。邀請未註冊者的實際 Auth 邀請流程待驗證；不得接受客戶端製造 member/owner 身分。撤權後立即拒絕新的私有讀寫；已發出的檔案簽名連結生命週期另設限制。

### 4.4 subscriptions (A)

| 欄位 | 型別 | 規則 |
|---|---|---|
| id | uuid | PK |
| tenant_id | uuid | FK tenants |
| plan_code | text | trial / basic 或核准方案 |
| kind | enum | trial / paid |
| valid_from, valid_until | timestamptz | NN，until > from |
| revoked_at | timestamptz nullable | 手動停用某期間 |
| reason | text nullable | 管理員備註 |
| created_by, created_at | uuid, timestamptz | 特權操作留痕 |

以目前有效期間與 tenant.status 判斷試用/有效/到期/停用，避免依賴可能過期的手動 status 字串。重疊期間規則：MVP 建議管理命令鎖定 tenant，延長原期限或建立不重疊期間；到期不刪除資料。到期可讀範圍、匯出期限與公開展示政策待 DEC-05 確認。未核准不能預設永久刪除。

### 4.5 platform_admins (A)

| 欄位 | 型別 | 規則 |
|---|---|---|
| user_id | uuid | PK FK profiles |
| active | boolean | NN |
| created_at | timestamptz | NN |

平台管理員可管理 tenant/subscription，不因此自然取得租戶私密資料存取權。緊急維護特權不等於此一般角色，另訂限時授權、雙方確認及稽核程序。不可允許使用者自己建立 platform_admins。

## 5. 車輛／庫存

### 5.1 vehicles (I/S)

含 §2 共用欄位。描述一次取得及庫存生命週期。

| 欄位 | 型別 | 規則 |
|---|---|---|
| stock_code | text | NN；UQ(tenant_id, stock_code) |
| vehicle_type | enum | motorcycle / car；MVP 預設 motorcycle |
| brand | text | NN，trim 非空 |
| model | text | NN，trim 非空 |
| manufacture_year | smallint nullable | 有效範圍經確認 |
| displacement_cc | integer nullable | >=0 |
| color | text nullable | |
| mileage_km | integer nullable | >=0；未知保持 NULL |
| plate_number | text nullable | S，禁止公開 |
| chassis_number | text nullable | S，禁止公開 |
| condition_description | text nullable | 可能公開，但須核准與清理 |
| internal_note | text nullable | S，禁止公開 |
| status | enum | acquired/preparing/available/reserved/sold |
| asking_price | bigint nullable | >=0 |
| archived_at | timestamptz nullable | 封存標記，非庫存狀態 |
| previous_vehicle_id | uuid nullable | 選配，同租戶 FK；再次收購可連結 |
| version | integer | NN default 1，必要時 optimistic concurrency |

車型暫用文字，避免強制維護完整型錄；未來正規化 model catalog 可另立需求。汽車專屬規格先不增加大量 nullable 欄位，依車種需求開擴充資料表。車牌/車身碼可能變更、未知、再次收購，故不使用全球唯一約束。匯入時同租戶同車身/車牌重複警示，而非硬阻合法重收購；內部 stock_code 唯一。

車籍/內部備註禁止匿名且按租戶授權。若業者需要員工只看基本車型、不讀車籍，將 S 欄拆至獨立 restricted 表或限制欄位/DTO；不能只在 UI 隱藏。

### 5.2 vehicle_acquisitions (S)

| 欄位 | 型別 | 規則 |
|---|---|---|
| vehicle_id | uuid | PK；與 tenant_id 複合 FK vehicle |
| tenant_id | uuid | NN |
| acquired_date | date | NN |
| acquisition_price | bigint nullable | >=0；未知 NULL |
| source | text nullable | S |
| cost_status | enum | incomplete / complete；預設 incomplete |
| confirmed_at | timestamptz nullable | 完整確認時間 |
| confirmed_by | uuid nullable | 確認人 |
| created_at/by, updated_at/by | 共用 | 重要異動留痕 |

同一 vehicle 只可有一筆 acquisition；收購入庫命令同交易建立，以確保一車一收購。acquired_date 雖非金額，仍需供庫存列表與庫齡查詢使用；透過安全 DTO/RPC 僅返回日期，不因此開放 acquisition_price/source。complete 必須已有明確 acquisition_price；若新增/更正費用，依 DEC-04 確認是否自動回 incomplete（建議已知且核准的追加有效費用保留 complete、重算並留痕；疑似未結費用可重新標 incomplete）。

### 5.3 vehicle_photos (I/S)

共用欄位 +：

| 欄位 | 型別 | 規則 |
|---|---|---|
| vehicle_id | uuid | NN 複合 FK |
| private_object_key | text | NN，私有 bucket key，非可公開 URL |
| processing_status | enum | pending / ready / failed |
| mime_type | text | NN，受白名單限制 |
| size_bytes | bigint | >=0 |
| sort_order | integer | >=0 |
| is_cover | boolean | NN |
| deleted_at | timestamptz nullable | 先撤除引用再依保留政策刪檔 |

同一車僅一張有效封面（部分唯一索引）；排序同時異動時走 transaction。照片實際 bytes 不在 PostgreSQL，備份時需包含 private/public objects 及其 metadata/manifest。已核准公開照片衍生資料在 listing 的公開欄位中保存安全引用，不能暴露 private_object_key。

### 5.4 vehicle_status_logs (I)

| 欄位 | 型別 | 規則 |
|---|---|---|
| id, tenant_id, vehicle_id | uuid | PK，複合 FK |
| from_status | enum nullable | 初次收購入庫為 NULL |
| to_status | enum | NN |
| reason | text nullable | 取消/異常變更必要 |
| related_sale_id | uuid nullable | 同租戶 FK |
| occurred_at | timestamptz | NN |
| actor_user_id | uuid nullable | 系統可空但須 actor_type |
| actor_type | enum | user / system |

只追加、不讓一般使用者刪改。重要狀態與相關 sales ID 需一致。

### 5.5 price_histories (I)

| 欄位 | 型別 | 規則 |
|---|---|---|
| id, tenant_id, vehicle_id | uuid | PK，複合 FK |
| old_price | bigint nullable | >=0 |
| new_price | bigint nullable | >=0 |
| reason | text nullable | |
| changed_at | timestamptz | NN |
| changed_by | uuid nullable | 變更人 |

更改 vehicles.asking_price 時同交易追加變更記錄。內部底價不屬 SRS 強制欄位；若日後加入，必須列為 S 且禁止公開。

## 6. 成本及整備

### 6.1 cost_categories (I)

共用欄位 +：

| 欄位 | 型別 | 規則 |
|---|---|---|
| code | text | NN；UQ(tenant_id, code) |
| name | text | NN |
| active | boolean | NN |
| is_builtin | boolean | NN |

每租戶提供預設 C02 維修、C03 零件、C04 美容、C05 運輸、C06 過戶及行政、C99 其他。C01 僅由 acquisition 生成，不允許同時寫 expense。分類停用不破壞歷史；改名是否影響舊報表可先保留名稱快照或留稽核。

### 6.2 vehicle_expenses (S)

共用欄位 +：

| 欄位 | 型別 | 規則 |
|---|---|---|
| vehicle_id | uuid | NN 同租戶複合 FK |
| category_id | uuid | NN 同租戶複合 FK |
| description | text nullable | |
| amount | bigint | NN >=0 |
| incurred_date | date | NN |
| status | enum | active / voided |
| replaces_expense_id | uuid nullable | 同租戶、同車，修正關聯 |
| voided_at/by | timestamptz / uuid nullable | 作廢需時間與人 |
| void_reason | text nullable | 作廢必填 |

費用不能由直通 API 改金額或跨車輛搬移。更正使用作廢＋替代紀錄（同 transaction），分類/金額/日期/理由均留痕；原 active 費用被取代後不再計入。必要時限制同一 expense 只可有一份有效替代，避免重複計入；不允許循環更正。員工「只能新增費用」不等同「可以查看所有費用與總成本」；用例可回傳新增結果之必要識別碼，不能回傳完整成本。

## 7. 銷售與收退款

### 7.1 sales (I/S)

共用欄位 +：

| 欄位 | 型別 | 規則 |
|---|---|---|
| vehicle_id | uuid | NN，與 tenant_id 複合 FK |
| status | enum | reserved / confirmed / cancelled |
| reserved_date | date nullable | 預訂日 |
| sold_date | date nullable | confirmed 時必須存在 |
| sold_at | timestamptz nullable | 確認操作時間 |
| sale_price | bigint nullable | >=0；confirmed 必須存在 |
| customer_reference | text nullable | S，最少必要 |
| transfer_status | enum | pending / completed |
| transfer_completed_at | timestamptz nullable | completed 必填 |
| delivery_status | enum | pending / completed |
| delivery_completed_at | timestamptz nullable | completed 必填 |
| remarks | text nullable | S |
| cancelled_at | timestamptz nullable | cancelled 必填 |
| cancellation_reason | text nullable | cancelled 必填 |
| confirmed_by / cancelled_by | uuid nullable | 操作人 |
| request_key | uuid nullable | 交易命令重複防護，視命令設計 |

部分唯一索引 UQ(tenant_id,vehicle_id) WHERE status IN ('reserved','confirmed')；取消交易保留，允許後續重新交易。reserved 預訂可轉 confirmed，只是同筆交易的狀態轉換。直接成交可建立 confirmed。先不建立完整 customer master 或訂單/發票模型。

需明確定義「已取消且有待退款」不是一筆有效成交，也不是普通應收；若已交車/過戶，必須依核准的撤銷流程才能回庫，不可只改資料列 status。

### 7.2 payments (S)

| 欄位 | 型別 | 規則 |
|---|---|---|
| id, tenant_id, sale_id | uuid | PK，複合 FK |
| direction | enum | receipt / refund |
| category | enum | deposit / installment / balance / other |
| amount | bigint | NN > 0；符號由 direction 決定 |
| payment_date | date | NN |
| method | text nullable | 現金、轉帳等記錄；非實際代收款 |
| note | text nullable | S |
| reverses_payment_id | uuid nullable | 同租戶、同交易；更正或退款關聯 |
| request_key | uuid | NN；UQ(tenant_id,request_key) |
| created_at/by | timestamptz / uuid | NN 時間 |

只追加；金額方向及退款規則以交易函式驗證。退款不可超過可退餘額（或須依 DEC-02 正式核准例外）。收款是否允許超收、折讓、訂金沒收需決策；MVP 默認拒絕超收／超退、無折讓沒收。對原付款的帳務更正使用反向紀錄及新正確紀錄，不直接刪除；款項既可退款也可更正，audit 應標示操作原因。

### 7.3 查詢口徑

- receipts = SUM(receipt.amount)
- refunds = SUM(refund.amount)
- net_received = receipts − refunds
- confirmed: outstanding = sale_price − net_received（若規則禁止超收，必 ≥ 0）；未確認：預訂資訊不能列為已成交應收。
- cancelled: outstanding = 不適用；refund_due = net_received（預設全部可退；若訂金沒收政策核准則另制定應退款規則）。
- 銷售、收款、過戶、交車是不同狀態；狀態「sold」不表示全額收訖。
- 金額查詢需通過 can_manage_payments / can_view_cost / can_view_reports 與租戶授權。

## 8. 公開展示

### 8.1 showrooms (I/P)

通常每個租戶一筆（UQ tenant_id），含共用欄位：

| 欄位 | 型別 | 規則 |
|---|---|---|
| slug | text | UQ，安全 URL 格式、保留字限制 |
| display_name | text | NN |
| contact_method | text | NN 或依發布檢查 |
| description | text nullable | 公開資訊，過濾不可信內容 |
| enabled | boolean | NN |

商店公開資料與私人 tenant 資料不混在同一投影。停用展示時用公開查詢拒絕返回，而非只移除頁面按鈕。

### 8.2 vehicle_listings (I/P)

共用欄位 +：

| 欄位 | 型別 | 規則 |
|---|---|---|
| showroom_id | uuid | 同租戶 FK |
| vehicle_id | uuid | 同租戶 FK；UQ(tenant_id,vehicle_id) |
| slug | text | UQ(showroom_id,slug)；可分享用 |
| publish_status | enum | draft / published / unpublished / sold |
| public_brand | text | 已核准 |
| public_model | text | 已核准 |
| public_year | smallint nullable | 已核准 |
| public_displacement_cc | integer nullable | 已核准 |
| public_color | text nullable | 已核准 |
| public_mileage_km | integer nullable | 已核准 |
| public_price | bigint nullable | 已核准 |
| public_condition | text nullable | 已核准、禁止不必要個資 |
| public_images | jsonb | 有序公開衍生圖引用；不得含私人 key 或 unrestricted raw JSON |
| published_at / approved_by | timestamptz / uuid nullable | published 必須有核准時間及人 |
| version | integer | 更新時遞增 |

公開圖片 JSON 結構須固定，例如每項只接受 public_image_id、核准公開 object key/對應安全 URL、alt、sort_order 等白名單，後端驗證，不直接回傳一般照片資料列。若後續需要每張圖的發布稽核或版本，應正規化為 listing_images 子表。

公開查詢只回傳 slug 與白名單公開欄位/聯絡方式，不回傳 tenant_id、vehicle_id、approved_by 或私有 key。以發布狀態＋showroom.enabled＋店家/訂閱已核准的有效政策決定可瀏覽；成交時停止可售、是否保留售出標示待 DEC-09。

## 9. 稽核與生命週期

### 9.1 audit_logs (A/I/S)

| 欄位 | 型別 | 規則 |
|---|---|---|
| id | uuid | PK |
| tenant_id | uuid nullable | tenant-scoped 活動必填；平台事件可空 |
| actor_user_id | uuid nullable | 具名操作或系統事件 |
| actor_type | enum | user / system / platform_admin |
| action | text | 如 sale.confirm, expense.void |
| entity_type | text | 事件類型 |
| entity_id | uuid nullable | 關聯 ID（多型關聯無一般 FK，需程式驗證） |
| request_id | text nullable | 關聯請求 |
| changed_fields | jsonb | 欄位名稱、必要非敏感摘要 |
| protected_change_ref | text nullable | 重要敏感修改的受權限控制修訂紀錄參照 |
| reason | text nullable | 取消、特權存取、更正必填 |
| created_at | timestamptz | NN |

一般使用者不允許 INSERT 任意假稽核、UPDATE、DELETE。重要異動由受控命令／trigger 自動建立。敏感歷史若需保留前後值，使用獨立受權限保護的修訂表/受保護資料區；一般 audit_logs 僅保留必要摘要，禁止把敏感 payload 全量明文寫入監控與公共 log。費用更正及 payment reversal 保留原紀錄；車輛/收購敏感欄位變更的歷史保存格式在 DEC-01/04/06 確認後定案。正式 migration 需將 protected revision 表納入，不能只留下無法解析的參照。

### 9.2 封存與資料交還

封存不可遺失歷史或掩蓋未售庫存。關閉租戶不採隨意 cascade drop；先停用寫入，再依保留、匯出、照片復原與合法清除政策處理。帳號撤權不可刪掉 created_by 關聯證據。保留與清除期限待 DEC-05/09。

## 10. 不變條件、索引與交易函式

### 10.1 必要約束

| 約束 | 建議實作 |
|---|---|
| 每車唯一 ID | UUID PK |
| 每店內部編號唯一 | UQ(tenant_id,stock_code) |
| 子項同租戶 | 複合 FK(tenant_id,parent_id) |
| 收購一對一 | acquisition.vehicle_id PK；收購交易命令建立主檔與收購 |
| 無重複有效成交 | sales partial unique |
| 有效封面最多一張 | vehicle_photos partial unique |
| 付款重複請求 | payments UQ(tenant_id,request_key)；安全 idempotency |
| 金額有效 | CHECK >=0 / >0；未知允許 null 的欄位單獨處理 |
| 無無痕歷史變更 | 權限／交易函式／audit；追加式歷史 |
| 成交及公開下架一致 | 同 DB transaction |
| 完整成本必有收購價 | CHECK 或授權函式（同表/跨表一致性） |
| 確認／取消的必填日期與理由 | CHECK + 命令層驗證 |
| 跨列狀態及退款餘額 | lock + transaction；不是以單列 CHECK 假裝可保證 |

約束示意（非完整 migration；正式使用真實 schema/enum、鍵及角色）：

```sql
-- 父表 PK(id) 之外提供複合唯一關聯
ALTER TABLE vehicles ADD CONSTRAINT vehicles_tenant_id_id_uq
    UNIQUE (tenant_id, id);

ALTER TABLE vehicle_expenses ADD CONSTRAINT expenses_vehicle_tenant_fk
    FOREIGN KEY (tenant_id, vehicle_id)
    REFERENCES vehicles (tenant_id, id);

CREATE UNIQUE INDEX sales_one_active_per_vehicle
    ON sales (tenant_id, vehicle_id)
    WHERE status IN ('reserved', 'confirmed');

CREATE UNIQUE INDEX photos_one_cover_per_vehicle
    ON vehicle_photos (tenant_id, vehicle_id)
    WHERE deleted_at IS NULL AND is_cover = true;
```

### 10.2 查詢索引初稿

| 表 | 索引 |
|---|---|
| tenant_members | (user_id, status, tenant_id)，PK(tenant_id,user_id) |
| subscriptions | (tenant_id, valid_from, valid_until) |
| vehicles | (tenant_id,status,archived_at)，(tenant_id,brand,model)，(tenant_id,stock_code) unique |
| vehicle_acquisitions | (tenant_id, acquired_date)，(tenant_id,cost_status) |
| vehicle_expenses | (tenant_id,vehicle_id,status)，(tenant_id,incurred_date) |
| vehicle_photos | (tenant_id,vehicle_id,sort_order) |
| vehicle_status_logs | (tenant_id,vehicle_id,occurred_at DESC) |
| price_histories | (tenant_id,vehicle_id,changed_at DESC) |
| sales | (tenant_id,status,sold_date)，(tenant_id,vehicle_id)，部分唯一索引 |
| payments | (tenant_id,sale_id,payment_date)，(tenant_id,request_key) unique |
| vehicle_listings | (showroom_id,publish_status,published_at DESC)，slug unique |
| audit_logs | (tenant_id,created_at DESC)，(entity_type,entity_id,created_at DESC) |

品牌、車型、車牌搜尋方式根據真實查詢及權限選擇；需要模糊搜尋才評估 pg_trgm 或正規化索引，避免未測量即設過多索引。P95 目標以核准測試負載驗證，不是單靠列索引即可承諾。

### 10.3 核心 DB commands（偽碼，不是可執行 SQL）

```text
confirm_sale(tenant_id, vehicle_id, sale_id?, amount, sold_date, request_key):
  verify authenticated session and active membership
  verify confirm_sale permission and subscription write access
  begin transaction
    lock stock row by tenant_id+vehicle_id
    validate status and existing active deal
    resolve idempotency and verify request identity
    insert/update sales confirmed, sold_date, sale_price
    set vehicles.status = sold
    append vehicle_status_logs
    update vehicle_listings -> sold (if exists)
    append audit log
  commit
  return minimal authorized response
```

```text
record_payment(sale_id, direction, amount, payment_date, request_key):
  verify permissions and tenant subscription
  transaction: lock matching sale row in consistent lock order
    deduplicate request
    calculate effective receipts, refunds and valid bounds
    verify permitted transaction/payment status
    insert append-only payment
    append audit
  return permitted payment summary
```

```text
cancel_sale(sale_id, reason):
  verify cancel permission and cancellation eligibility
  transaction: acquire vehicle lock then sale lock consistently
    verify status, delivery/transfer and return conditions
    mark sale cancelled, record reason/time
    restore approved vehicle status if eligible
    stop or reset listing per policy (do not auto-republish unauthorized photo)
    log cancellation and status transition
    record/refund due policy (actual refund only when actually recorded)
  return minimal result
```

同類交易使用一致的 lock order；必要命令採 request-key 唯一及內容一致性檢查，不能將不同 payload 的相同 request-key 當成成功。取消若涉及真實退款未完成，保留退款待辦，不捏造付款紀錄。實際 SQL function 一律按 DB/RLS 權限模型實作並測試。

## 11. RLS、欄位權限及 API 邊界

設計用假想 helper 名稱描述，不代表可執行 policy。helper 必須由 DB 根據 auth.uid()、membership、租戶狀態及有效訂閱取得資料，不信任用戶端傳入的角色旗標。

- is_tenant_member(target_tenant_id)
- has_tenant_permission(target_tenant_id, required_permission)
- tenant_can_write(target_tenant_id)
- tenant_can_read/export(target_tenant_id)（依 DEC-05）
- is_platform_admin()

| 表/資源 | 一般讀取 | 寫入 |
|---|---|---|
| tenants / memberships | 本店必要資料；平台管理資料受權限 | 成員管理/平台命令，禁止自我升權 |
| subscriptions | owner 訂閱期限；平台管理員 | 平台專用命令 |
| vehicles | 同租戶、基本權限、適當安全欄位投影 | 入庫、編輯與狀態命令；禁止直接任意改成交 |
| acquisitions | 收購日必要投影；敏感資料限 can_view_cost | 收購入庫／更正命令 |
| expenses | 同租戶、成本檢視權限 | 費用新增/更正命令，權限可獨立於查看 |
| sales / payments | 交易、客戶、收退款及毛利依相應權限 | 專用確認/取消/記錄收退款函式 |
| status/price histories | 同租戶、相關欄位權限 | 內部命令追加 |
| photos (private) | 同租戶照片權限，必要簽名期限 | 驗證路徑歸屬及檔案狀態 |
| showrooms / listings | 租戶管理讀；訪客白名單 | publish/unpublish 命令與成交同步 |
| audit | 許可查詢；敏感更正與平台特權分級 | 受控內部追加，無普通 UPDATE/DELETE |
| platform_admins | 僅管理認證用必要資訊 | 初始化/安全管理，不允許自我升權 |

安全 SQL 函式優先 security invoker；若必須用 security definer 以實現受限交易命令，嚴格固定 search_path、完整限定表名、檢查 auth.uid/租戶/權限/訂閱，撤除 PUBLIC/anon 執行權，只 grant 必要角色；絕不把 definer 當成不用 RLS 的捷徑。檢查函式所有回傳資料及可呼叫者。普通 API 不提供直接跨表寫入的權限，若可直接讀持有成本欄位的資料，必須相應限制 table/column grants 或分表、受控函式投影。

RLS 的 SELECT/INSERT/UPDATE/DELETE 及 WITH CHECK 須逐個驗證。檢查 tenant_id 篡改、跨租戶 FK、URL 猜測、RPC、Storage key、報表查詢、CSV 匯出、錯誤訊息及公開投影。檔案權限要以實際 membership 而非「路徑剛好寫了 tenant」決定。公開快取不得包含內部 DTO。

## 12. 報表／計算字典

所有 View/RPC 必須保留 RLS/授權，不以未檢查的 definer view 預設提供完整資料。數字欄位至少提供資料口徑與成本缺漏標記。

| DTO / query | 計算規則 |
|---|---|
| vehicleCostSummary | 已知 acquisition_price + SUM(active expense.amount)；acquisition 未知不假設為零；回傳 cost_status/is_incomplete |
| estimatedProfit | cost_status complete、asking_price 已知時：asking_price − total_cost |
| realizedProfit | 有 confirmed sale 且 cost complete：sale_price − total_cost；最新有效成本口徑 |
| margin | profit / 對應價格 × 100；價格 0 或任一要件未知為 NULL |
| inventoryAge | 未售 = Taiwan today − acquired_date；已售 = sold_date − acquired_date；非正常延遲日期須驗證 |
| inventoryCount | acquired/preparing/available/reserved，依封存規則排除已終止個體；available_count 只計 available |
| inventoryValue | 未售已知直接成本的合計，另報成本未知/未完整數與缺漏，不能稱為完整加總 |
| salesSummary | 指定台灣業務日期內 confirmed；取消不算，預訂不算 |
| grossProfitSummary | 期間 confirmed 且 cost complete 的毛利合計，另報未完整成交筆數；不是帳務淨利 |
| receivableSummary | confirmed: 應收餘額；cancelled: 待退款按政策獨立列；預訂收款獨立 |
| agingDistribution | 依可配置區間及門檻，計未售在庫車、各區已知成本及缺漏 |

期段採 start_date 包含 / end_date 不包含（UI 若填包含某日，轉下一日上界），有效成交使用 sold_date。庫齡負值預設拒絕資料並顯示錯誤；收購日與成交日不可矛盾。若需要歷史某時點庫存和鎖定報表，需另定 as-of/snapshot 規則，不在本 MVP 假裝支援完整會計帳。

## 13. Import / Export / Storage & backup

- CSV/Excel 匯入先 parse/validate/dry run，逐列顯示錯誤；stock_code 唯一衝突不可默默覆蓋。資料庫寫入以小批次或每列原子建立；每批成功/失敗狀態須可辨認。匯入報告不得外流其他租戶車牌資訊。
- 匯出 owner 專用（成本、交易依權限）；缺漏值保持空白；格式附日期、幣別、欄位名稱與匯出時間。防止可控文字作為試算表公式執行。
- 私有照片 object key 提案：tenants/{tenant_id}/vehicles/{vehicle_id}/{photo_id}/original；上傳 MIME/內容/大小、RLS 驗證；公開衍生物 key 不含私人原始路徑；清除 EXIF 及敏感內容核准。
- 物件上傳/刪除的非原子性以 processing_status、重試、引用檢查、清理任務解決。下架 DB 列與檔案可達性須分開考量。
- 備份包括 DB、schema/migrations、必要 Auth 及設定復原流程、Storage bytes、照片清單/校驗與權限。每日備份、30 日、RPO/RTO 依 SRS；驗證實際方案、份數與保留，復原至隔離環境核對租戶與圖片。保留敏感資料只在受控儲存，禁止把 production dump 放入 Git。

## 14. Migration 建議順序

| Migration 群 | 範圍 | 驗證點 |
|---|---|---|
| 001_foundation | 共用型別、tenants、profiles、membership、subscription、admin | 帳號/租戶索引；owner 不可自升 |
| 002_vehicle | vehicles、acquisitions、photos、status/price history | 同租戶 FK、庫存/收購一致 |
| 003_costs | categories、expenses、成本狀態、歷史 | 費用金額、修正與 null |
| 004_sales | sales、payments、索引、成交與取消函式 | 平行成交、付款與退款 |
| 005_showroom | showrooms、listings、公開白名單、發布流程 | 權限及成交停售 |
| 006_audit_reporting | audit/受保護修訂、查詢函式、必要索引 | 敏感欄位、報表對帳 |
| 007_policies_and_test | grants/RLS/RPC/Storage、測試、seed | 全面跨租戶及權限測試 |

安全政策不是到最後才追加：每一群在建立租戶表時立即啟用 RLS 並先拒絕未授權存取；007 是完整測試及收斂。每次 migration 只使用測試假資料驗證，CI 測試新建庫及從前版 upgrade。需要破壞性更改時先設備份與衍生資料遷移。

## 15. 最小資料庫驗收案例（搭配 SRS AT）

| ID | 情境 | 預期 |
|---|---|---|
| DB-01 | 同店相同 stock_code | 唯一約束拒絕 |
| DB-02 | 不同店相同 stock_code | 可成立；互不可見 |
| DB-03 | A 費用指向 B 車輛/API 偽造 tenant_id | RLS/複合 FK 拒絕 |
| DB-04 | A 請求 B 車輛/交易/私有照片/匯出 | 拒絕，不洩漏資源存在性 |
| DB-05 | 無成本權員工查主檔、報表或直接 query | 不回傳成本、毛利、敏感費用 |
| DB-06 | 未填 acquisition_price 或成本 incomplete | 毛利 NULL/未完整；不能以 0 補 |
| DB-07 | 售價 0 | 毛利率 NULL |
| DB-08 | 收購 30,000、費用 2,000+300+1,500；成交 45,000 | 成本 33,800；毛利 11,200；毛利率 24.888…% |
| DB-09 | 同車兩個並行 confirm | 恰好一筆有效確認成交；不可重複扣庫存 |
| DB-10 | confirm 中途失敗 | sale、vehicle、status log、listing 同步回滾 |
| DB-11 | 預訂、取消預訂、再預訂 | 保留原歷史，僅一筆有效交易 |
| DB-12 | 訂金 5,000、尾款 40,000；重送同 request key | 只收 45,000 一次 |
| DB-13 | 成交後追加有效費用 500 | 最新毛利降 500，留修訂紀錄（成本確認規則依 DEC-04） |
| DB-14 | 合法取消成交並退款 | 原交易保留，退款真實入帳，庫存依規則一致，報表不列有效成交 |
| DB-15 | 取消交易尚未全額退款 | 顯示待退款而非應收；不捏造付款 |
| DB-16 | 公開查詢及猜測內部 ID/照片 key | 只允許核准公開資料 |
| DB-17 | 車輛成交後訪客瀏覽 | 不再顯示可售（依 DEC-09 呈現） |
| DB-18 | 到期/停用 | DB/API 寫入受限；資料不自動刪除；依核准規則可匯出 |
| DB-19 | 匯入重複/不合法資料 | 正確錯誤列；不覆蓋、不產生孤兒 |
| DB-20 | DB 及照片備份復原 | 核對關聯、照片可讀、租戶隔離、歷史有效 |

以上皆為計畫，沒有執行結果。需展開對應 SRS 全部需求及邊界案例。

## 16. G0 待決策

依 SDD DEC-01～10。資料庫尤其等待：用戶端加密與權限/敏感歷史保留、訂金與退款政策、取消交付及過戶後是否回庫、成本完整與月報重算、到期只讀與資料保留/展示、未售封存、重複匯入、照片公開與保留。
如採用附錄 A.2 用戶端加密，收購/費用/銷售/收退款/客戶資料、可查詢性及毛利計算責任須重新定義，不能以本明文業務欄位 schema 直接承諾端到端保密。

## 17. 實作參考

- PostgreSQL Partial Indexes: https://www.postgresql.org/docs/current/indexes-partial.html
- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase Database Functions: https://supabase.com/docs/guides/database/functions
- Supabase Storage Buckets: https://supabase.com/docs/guides/storage/buckets/fundamentals
- Supabase Database Backups: https://supabase.com/docs/guides/platform/backups
