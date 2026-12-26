# MOTO-SDD-001 — 中古車商營運管理系統：系統設計說明

| 文件項目 | 內容 |
|---|---|
| 版本 | Rev. 0.1 |
| 日期 | 2026-12-26 |
| 狀態 | 技術設計草案（待共同創辦人核准） |
| 依據 | MOTO-SRS-001 Rev. 0.1，19 頁 |
| 配套文件 | MOTO-DBD-001 Rev. 0.1（資料庫設計） |
| 目標 | 可營運、可維護、可擴充的多租戶 SaaS MVP |

> 本文件是技術提案，不是已核准規格或完成的實作。原 SRS 的強制需求不能因本文件的建議而自動取消。P0 待決策事項確認後才凍結設計；涉及隱私、交易及訂閱的規則尤其如此。

## 1. 系統目標與範圍

- 以單次收購的車輛庫存個體為核心，管理收購、整備、庫存、銷售、收退款、交車與過戶。
- 將每台車的直接成本、預估及實際毛利、持有天數及交易歷程集中管理。
- 提供店家公開展示頁及固定模板文案，不直接參與交易。
- 支援小型車商（1–5 人、10–100 台常態庫存），保留日後擴充汽車的能力。
- 第一版不納入完整會計、原生 App、零件庫存、派工、完整 CRM、社群自動刊登、第三方交易平台串接、AI 預測、政府介接、多門市調度、自動訂閱扣款及車輛線上代收付款（SRS §2.3）。

產品分成三個入口：

| 入口 | 使用者 | 主要用途 |
|---|---|---|
| Dealer Portal | 車商老闆、員工 | 庫存、成本、交易、報表、展示管理 |
| Platform Admin | 平台營運人員 | 建立店家、訂閱、停用、服務管理 |
| Public Showroom | 訪客、購車者 | 查看核准發布的車輛、聯絡方式 |

## 2. 技術選擇與架構原則

| 領域 | 提案 | 決策理由 |
|---|---|---|
| Web / BFF | Next.js App Router + TypeScript | 同一專案提供後台及公開頁，減少跨服務部署 |
| UI | Tailwind CSS、shadcn/ui | 統一 RWD 元件 |
| 資料驗證 | Zod、React Hook Form | 表單便捷、後端重新驗證 |
| 資料庫 | PostgreSQL（Supabase） | 關聯式資料、交易、約束、SQL 統計 |
| 身分 | Supabase Auth | 不自行保存密碼 |
| 檔案 | Supabase Storage | 私有照片、核准發布的展示照片 |
| 部署 | Vercel（待確認方案與成本） | 初期簡化部署 |
| 版本 | GitHub + SQL migrations | 可重現資料庫結構與部署 |
| 自動測試 | Vitest、Playwright、SQL/RLS tests | 單元、整合、E2E、隔離檢查 |
| 監控 | Sentry 或等效服務 | 錯誤追蹤，禁止傳送敏感 payload |

採用**模組化單體（Modular Monolith）**：一個主要 Web 應用、一個 PostgreSQL 資料庫，管理入口、租戶入口、公開入口以路由及授權區隔。無需先拆微服務、使用 Kubernetes、建立通用事件溯源框架或 Redis。日後以實測瓶頸決定是否擴充。

### 2.1 架構示意

```mermaid
flowchart TD
    D[車商後台] --> N[Next.js Web / BFF]
    A[平台後台] --> N
    P[公開展示] --> N
    N --> UI[Pages / Components / Forms]
    UI --> AP[Server actions / route handlers]
    AP --> S[Application services / use cases]
    S --> DAL[Data access / repositories / DTO]
    DAL --> PG[(PostgreSQL: RLS / constraints / RPC)]
    DAL --> AUTH[Supabase Auth]
    DAL --> ST[Private / published storage]
    PG --> LOG[Audit and operational logs]
```

### 2.2 責任邊界

- **Presentation**：表單、互動、分頁、顯示狀態；不負責最終權限與交易規則。
- **Application**：用例、授權入口、輸入驗證、協調資料與檔案操作。
- **Domain rules**：狀態轉換、成本、金額及交易不變條件；以純函式或小型服務表達，避免全域 Manager。
- **DAL**：server-only；以使用者身分存取資料，回傳最小 DTO，不將完整資料列或秘密金鑰回傳瀏覽器。
- **Database**：租戶隔離、關聯完整性、唯一約束、交易原子性、重要不變條件的最後防線。
- 一般獨立 CRUD 可採簡單 repository；不得為每個 CRUD 人為製造三、四層介面。
- 跨表關鍵寫入（收購、成交、取消、退款、發布）走受授權限制的資料庫函式或等效單一 DB transaction。拒絕允許從一般 Data API 直接寫入並繞過流程。
- Auth 使用者與店家成員分離；不信任前端送來的 role、tenant_id、金額計算、訂閱狀態。
- 特權 DB/Storage 金鑰限於必要管理、背景任務；不可進入瀏覽器、一般使用者請求路徑或日誌。
- 所有邏輯在伺服器／資料庫取得授權後執行；RLS 不可取代欄位權限與業務流程。

## 3. 專案結構與模組介面

```text
src/
  app/
    (auth)/
    (dealer)/
    (admin)/
    showroom/
    api/                    # 僅必要的 HTTP 接口
  modules/
    tenant/                 # 店家及成員
    subscription/           # 試用、到期及使用權
    vehicle/                # 車輛主資料、照片
    acquisition/            # 收購入庫
    inventory/              # 庫存狀態、庫齡
    expense/                # 費用及成本確認
    sales/                  # 預訂、成交、取消
    payment/                # 收退款
    reporting/              # 查詢彙總 DTO
    showroom/               # 發布／下架、固定文案
    audit/                  # 關鍵操作留痕
  shared/
    components/
    validation/
    types/
    utils/
  infrastructure/
    supabase/
    storage/
    monitoring/
supabase/
  migrations/
  seed.sql                  # 僅假資料
  tests/
tests/
  e2e/
docs/
```

模組內依需要使用 `*.types.ts`、`*.schema.ts`、`*.service.ts`、`*.repository.ts`、`*.actions.ts`、`components/`、`*.test.ts`。服務之間呼叫明確用例；不要從另一個模組的 UI 或 repository 隨意寫資料。跨模組關鍵狀態以資料庫交易實現，商業邏輯的最終真實來源由資料庫函式與約束維護。

### 3.1 API / 用例清單（命名示例，不固定 HTTP 格式）

| 模組 | 查詢 | 關鍵命令 |
|---|---|---|
| Tenant | getMembership, listMembers | createTenant, inviteMember, changeMemberPermission, revokeMember |
| Subscription | getEntitlement | grantTrial, extendSubscription, suspendTenant |
| Vehicle | listVehicles, getVehicle | updateVehicleDetails, uploadPhoto, reorderPhotos, archiveVehicle |
| Acquisition | getAcquisition | createAcquiredVehicle, correctAcquisition |
| Inventory | listStock, getAging | changeInventoryStatus |
| Expense | listExpenses, getCostSummary | createExpense, correctExpense, confirmCostComplete |
| Sales | listTransactions, getSale | reserveVehicle, cancelReservation, confirmSale, cancelSale |
| Payment | listPayments, getReceivable | recordReceipt, recordRefund |
| Showroom | listPublicListings, getPublicListing | publishListing, updateApprovedListing, unpublishListing |
| Reporting | getDashboard, exportInventory, exportCostSales | 無直接寫入營運資料 |
| Audit | getAuthorizedAuditTrail | 由重要命令自動記錄，不提供任意編輯 |

命令接受必要 ID、經驗證 payload；具副作用的重試操作（成交、收退款）應設計 idempotency key 或其他明確重複防護。錯誤採一致類別：INVALID_INPUT、UNAUTHENTICATED、FORBIDDEN、NOT_FOUND、SUBSCRIPTION_RESTRICTED、CONFLICT、INTERNAL_ERROR；不回傳跨租戶資料是否存在等敏感訊息。

## 4. UI 路由與工作流程

| 路由示例 | 頁面 | 要點 |
|---|---|---|
| /login, /reset-password | 登入及密碼重設 | Auth |
| /dealer/dashboard | 營運總覽 | 店家授權、日期篩選、成本缺漏提示 |
| /dealer/vehicles | 庫存列表 | 狀態、搜尋、排序、庫齡、匯出 |
| /dealer/vehicles/new | 快速收購入庫 | 品牌、型號、收購日；其他可稍後補 |
| /dealer/vehicles/[id] | 單車工作台 | 基本資料、照片、成本、狀態、歷史、交易 |
| /dealer/expenses | 整備費用 | 快速新增、篩選、成本完整狀態 |
| /dealer/sales | 銷售清單 | 預訂、成交、收退款、過戶、交車 |
| /dealer/reports | 營運分析 | 毛利、庫齡、資金、未收款 |
| /dealer/showroom | 展示管理 | 核准欄位、照片、文案、發布／下架 |
| /dealer/settings | 店家設定 | 店家資訊、成員、分類、提醒門檻 |
| /admin/tenants | 平台店家管理 | 建立、停用、訂閱；不含營運敏感資料 |
| /showroom/[shopSlug] | 車商公開展示 | 僅發布資料 |
| /showroom/[shopSlug]/[listingSlug] | 公開商品頁 | 僅發布資料；已成交按政策停止可售展示 |

手機端應可完成基本入庫、上傳照片、登記費用、更新狀態、成交與收款。桌面端優先強化列表篩選及報表。60 秒建檔目標依共識測試條件實測，不以擴增必填欄位犧牲速度。

## 5. 核心商業流程

### 5.1 車輛庫存狀態

```mermaid
stateDiagram-v2
    [*] --> acquired
    acquired --> preparing
    acquired --> available
    preparing --> available
    available --> preparing
    available --> reserved
    available --> sold
    reserved --> sold
    reserved --> available: cancel reservation
    sold --> available: authorized cancellation if eligible
```

提案規則：
- acquired/preparing/available/reserved 屬未售庫存；available 才算可自由銷售。
- sold 不計入可售及未售庫存。
- 封存以 archived_at 管理，與業務狀態分離；先限制為已結束個體或明確的資料更正程序，未售報廢／退回需重新確認是否列為 MVP 狀態。
- 每次變更保存原狀態、新狀態、操作人、時間、原因、關聯操作。
- 車輛重收購建立新庫存個體，保留原歷史；MVP 不依車身號碼做跨租戶追蹤。

### 5.2 收購入庫

同一 DB transaction：建立 vehicle + acquisition + initial status log + audit。收購日期必填，成本可暫缺。內部辨識 UUID 不可重複；店內編號限制同租戶唯一。

### 5.3 費用與毛利

- 收購費用由 acquisition 取得，不重複計入 expense 的 C01；C01 在介面／匯出形成單一收購項。
- 其他直接費用逐筆保存，分類 C02–C06/C99；店家可管理允許的分類。
- 收購成本 null 與 0 不同；成本完整狀態由使用者確認。確認前不顯示無條件的毛利數值，提示缺漏。
- 毛利 = 對應售價－收購成本－有效直接費用；毛利率在售價 > 0 時計算。共同營運費用及稅務不納入。
- 成交後追加或更正車輛直接費用依 SRS AT-018 重算毛利並留痕。MVP 提案為「最新有效成本口徑」，不是封存會計月報；歷史月份報表可能變動，須告知業者並確認。
- 成本費用以更正／作廢和稽核形成可追蹤歷程，不可直接無痕刪除。

### 5.4 銷售、收款、取消

庫存狀態和交易、付款、過戶、交車各自獨立。提案用 sales.status = reserved / confirmed / cancelled 同時覆蓋保留及交易；真正成交日期於 confirmed 才存在。付款以交易的多筆 receipt/refund 得出淨收款，不另存可漂移的已收款欄位。

成交：
1. 驗證登入、租戶、confirm_sale 權限及訂閱。
2. 使用同一 DB transaction 鎖定車輛和必要交易。
3. 檢查 available/reserved，與預訂資料一致，且沒有第二筆有效交易。
4. 確認 sale、更新 vehicle.status = sold、記錄 status log 與 audit。
5. 停止可售展示；更新公開資料狀態。
6. 任何步驟失敗則 rollback；重複請求不能重複成交。

取消成交（草案）：授權者提供原因；已交車／已過戶須先符合核准的退車、過戶回轉規則，不可只改 sale.status。記錄取消原因、收退款及庫存復原；取消後不再算有效成交及應收帳款，若原收款未全退，顯示待退款金額。退車與退款完成先後規則為 P0 決策，未決前先不開啟該功能的正式環境執行入口。

### 5.5 營運分析

- 指定期間使用 Asia/Taipei 業務日期；以成交日統計有效成交、成交金額與毛利。
- 庫齡以收購日到當日（未售）或有效成交日（已售）計算；取消回庫按原收購日計算。
- 毛利只計入成本完整且成交有效的車輛；另顯示缺漏筆數與已知金額，避免低估成本或假裝總數完整。
- 未售資金為未售庫存的已知直接成本，缺漏車輛明確可見。
- 應收/退款餘額由有效收退款計算；已取消交易不得顯示成原交易再應收。
- 先以 SQL/安全 query/RPC 及索引實作，達到 NFR-P04 前不預設快取或物化報表。

### 5.6 公開展示及照片

- 先由車商明確核准欄位與照片，建立公開 listing snapshot，只保存白名單欄位。
- 資料主檔變更是否自動同步公開欄位須在 UI 明示；預設重新核准發布。成交、停用、依到期政策下架應自動生效。
- 不直接以公用 URL 讀取車輛主檔、內部費用及私人原圖。
- 原圖使用 private bucket，僅授權店家可讀；展示圖使用核准、移除敏感資訊及 metadata 的衍生檔。公開圖若採可快取 URL，須說明過期/下架不可保證已下載資料收回。公開展示 DB 權限不可授權讀取內部資料。
- 文件、照片與資料庫寫入不一定能位於同一交易；檔案流程應有 ready/pending/failed 狀態、重試、孤兒檔清理與發布完成檢查。
- 公開頁只產生固定模板文案與分享連結；不含 AI API 或自動刊登。

### 5.7 CSV / Excel

- 車輛批次匯入：欄位映射、預覽、驗證、重複辨識、錯誤列摘要；預設不覆蓋既有資料。
- 每批設定最大列數與照片策略（基礎資料匯入不夾帶圖檔）；每列收購／車輛建立保持一致。
- 匯出依租戶、角色及敏感欄位授權；注意 CSV 公式注入、日期/金額格式及大量資料輸出。
- 車商終止服務的資料交還包含有效歷史、成本、交易、支付與照片/清單之約定格式。

## 6. 權限及訂閱

| 能力 | 平台管理 | 老闆 | 銷售員工 | 整備員工 | 訪客 |
|---|---|---|---|---|---|
| 租戶及訂閱管理 | 是 | 否 | 否 | 否 | 否 |
| 成員管理 | 否 | 是 | 否 | 否 | 否 |
| 車輛基本操作 | 不預設 | 是 | 授權 | 授權 | 否 |
| 檢視收購及成本 | 不預設 | 是 | 可選權限 | 可選權限 | 否 |
| 進行整備費用登記 | 不預設 | 是 | 可選權限 | 是 | 否 |
| 確認／取消成交 | 不預設 | 是 | 可選權限 | 否 | 否 |
| 收退款管理 | 不預設 | 是 | 可選權限 | 否 | 否 |
| 報表與匯出 | 不預設 | 是 | 依授權/匯出預設否 | 否 | 否 |
| 公開資料瀏覽 | 是 | 是 | 是 | 是 | 是 |

角色模板為產品提案；可選權限以少量 permission flags 限制，不做通用角色編輯器。平台管理員與租戶成員權限獨立；常態管理業務不能使用繞過 RLS 的秘密金鑰查閱車商成本。例外維護須議定授權、限時、稽核與事件處理。

訂閱以試用、有效、到期、停用呈現。第一版由平台管理員手動延長，不串自動金流。到期由服務層及資料庫寫入權限判斷（不能只隱藏 UI）；資料保留與匯出不受自動刪除影響。提案到期改唯讀且老闆限期可匯出；是否保持公開展示、保留期間與復權規則待確認。

## 7. 資安、隱私及營運

- 每一內部營運資料及私有照片都受到 tenant ownership、membership、功能權限限制。RLS、關聯約束、必要函式授權與測試共同執行。
- RLS 不是欄位級保密：成本資料以獨立授權表/安全投影控制；對公開端設明確白名單。
- 任何不受信任的瀏覽器輸入須驗證；採 HTTPS、合理的速率限制、錯誤遮罩、檔案大小/類型/內容檢查、必要的安全 headers。
- 日誌不記錄密碼、token、完整車籍、客戶個資或敏感費用明文；稽核內容依資料敏感度限制查看。
- 檢查敏感欄位搜尋、匯出、報表、圖片與快取均不能形成繞過授權的管道。
- SRS 附錄 A.2 用戶端加密是待決策而非已納入 Rev.0.1 強制項。若採用，先另立 PRV 需求、威脅模型、密鑰分配/復原/撤權，重設敏感報表、匯入匯出、備份及測試；不得在現有 DB 模型中只加一個 encrypted 欄位就承諾不可存取。Web 發布者控制前端程式的殘餘風險必須披露。
- 共同創辦人共同控制組織、網域、資料庫、部署帳號；開發／測試／正式環境隔離，正式資料不得直接進入開發測試。

### 7.1 非功能需求與驗收計畫

| SRS 基準 | 驗證策略 |
|---|---|
| 100 家帳號、50 同時在線、10,000 車輛（P01–P03） | 假資料與經核准 workload；區分主檔、歷史量及照片量 |
| 一般 API p95 ≤ 2 秒（P04） | 指定環境測量 CPU、DB query、延遲；排除照片與外部網路 |
| 照片壓縮（P05） | 手機上傳測試，測尺寸及處理失敗 |
| 可用性目標 99.5%（A01） | 確認產品/供應商方案、監控及故障應對，不先承諾 SLA |
| 每日備份、保留 30 天、RPO ≤24h、RTO ≤8h（A02–A06） | 資料庫加上獨立照片備份／清單，核對供應商保留限制，實作一次完整復原演練 |
| RWD、繁中、快速建檔（U01–U07） | 桌機／手機主流程、輸入提示、基本建檔 60 秒測試 |
| Git、部署、環境、migration、監控、移交（M01–M07） | 必須以共同控制帳號和文件重現，不能依賴某創辦人私人秘密 |

注意：托管資料庫的備份不代表物件照片也被備份；兩者須分別規劃、核對清單及抽樣可讀性。

## 8. 需求追溯與驗證索引

| 原需求群 | 實作模組 | 驗證案例（初步） |
|---|---|---|
| VEH-001–006 | Vehicle/Photo/Audit | AT-001、車輛欄位/排序/封存測試 |
| INV-001–008 | Inventory/Status/Export | AT-004、005、014、019、庫齡與篩選 |
| CST-001–008 | Acquisition/Expense/Reporting | AT-002、003、018、020 |
| SLS-001–009 | Sales/Payment | AT-005、006、007、019、過戶交車獨立狀態 |
| DSH-001–009 | Reporting | 對帳固定資料集、期間邊界、缺漏成本 |
| PUB-001–009 | Showroom | AT-008–010、敏感欄位及照片測試 |
| ACC-001–008 | Auth/Tenant/Subscription | AT-013、登入重設、到期復權 |
| DAT-001–007 | DAL/DB/Storage/Import/Export | AT-011、012、014、015、匯入及交還 |
| NFR-P/S/A/U/M | Infra/All modules | AT-011–017、資安/效能/復原/環境驗證 |
| IPO-001–009 | Handover/Git/COTS | 帳號、來源、授權、交接清單 |

以上只是追溯矩陣的設計索引，正式 DEL-010 應逐一列出每個需求 ID、實作位置、測試 ID、測試結果、證據連結。正式商用版依 SRS §12 驗收，不以 demo 或功能看似可操作代替實測。

## 9. 迭代與完成標準

| 里程碑 | 範圍 | Exit criteria |
|---|---|---|
| G0 設計基準 | SRS、SDD、DBD、P0、角色與隱私確認 | 共同創辦人核准規則、資料字典及試用範圍 |
| Sprint 0 | Git、Next.js、Supabase dev/staging、migrations、seed、CI | 可重現建置與隔離環境 |
| Sprint 1 | Auth、店家及成員、權限、手動訂閱 | 兩店測試，跨租戶拒絕 |
| Sprint 2 | 收購、車輛、查詢、照片、狀態 | 可快速建檔與列表，照片隔離 |
| Sprint 3 | 成本、費用、完整狀態、利潤算法 | 固定成本測試、缺漏與修正 |
| Sprint 4 | 預訂、成交、收退款、過戶、交車 | 重複成交拒絕，狀態一致 |
| Sprint 5 | 報表、匯入匯出、公開展示 | 報表對帳、公開白名單、成交停止可售 |
| G3–G5 | 手機流程、試用、效能/資安/復原、正式部署 | 經議定之全部強制需求通過、文件與帳號交接 |

Sprint 代表依賴順序，不是已承諾週數或預算。儘早在假資料原型與試用店家驗證操作動線；正式試用若使用真實車商資料，須先具備必要安全和備份。

## 10. 設計決策清單（在 G0 討論，不擅自定案）

| ID | 優先 | 待決策 | 本文件暫定建議 |
|---|---|---|---|
| DEC-01 | P0 | 平台是否不得讀取敏感欄位明文 | 常態隔離與特權稽核；若硬性零知悉要求，另立加密設計並重新估算 |
| DEC-02 | P0 | 訂金是否可在保留階段、部分付款及退款規則 | reserved 交易可收訂金；confirmed 才計成交 |
| DEC-03 | P0 | 已交車／過戶的取消、退款完成順序 | 需確認退回流程與結算，原交易不可刪除 |
| DEC-04 | P0 | 成本確認完整與修改後的報表 | 明確完整狀態；重算且留痕、標註報表口徑 |
| DEC-05 | P0 | 訂閱到期、匯出、公開展示及保留 | 唯讀＋老闆限期匯出；展示下架政策待核准 |
| DEC-06 | P0 | 員工敏感欄位、建立費用及確認成交權限 | 預設角色＋少量個別權限，不做完整自訂角色 |
| DEC-07 | P1 | 庫存未售報廢、退回、調撥以及封存 | 封存不能掩蓋在庫車；非正常出庫另確認 |
| DEC-08 | P1 | 重收購、匯入重複判定、品牌車型欄位 | 一次收購一筆；同租戶內部編號唯一，其他相似資料警示 |
| DEC-09 | P1 | 公開照片遮蔽、保存、已成交 URL 行為 | 私有原圖＋核准衍生圖；成交不顯示可售 |
| DEC-10 | P1 | SRS 容量、服務方案與備份預算 | 依試用量、照片大小/累積/流量估費並確認基準 |

## 11. Codex 開發指引

依序讀 SRS、SDD、DBD；任何未核准 P0 決策涉及的正式功能不得自行推定。先建立小型垂直切片（兩租戶 + 入庫 + 成本 + 成交），再加其他功能。
每次開發一個明確需求群：
1. 列出影響的需求 ID、資料表、介面及權限；
2. 提出 migration / test plan；
3. 實作含有效驗證、RLS、關聯完整性及錯誤處理；
4. 用模擬資料執行單元及整合測試；
5. 更新追溯矩陣與文件，不能把未執行測試報為通過；
6. 不在 production 使用測試密碼、真實私密資料或超權限憑證；未經核准不變更業務規則。

## 12. 技術資料參考（用於後續實作驗證）

- Next.js Data Security: https://nextjs.org/docs/app/guides/data-security
- Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase Database Functions: https://supabase.com/docs/guides/database/functions
- Supabase Storage Buckets: https://supabase.com/docs/guides/storage/buckets/fundamentals
- Supabase Database Backups: https://supabase.com/docs/guides/platform/backups
- PostgreSQL Partial Indexes: https://www.postgresql.org/docs/current/indexes-partial.html
