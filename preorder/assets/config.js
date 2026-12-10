// ==================== 修改區 ====================
// 畢業領巾預購頁和我的訂單頁要改的文字、連線設定都在這一個檔案。
// 價格、運費、門檻、預購起訖、付款期限這些「規則」不在這裡：它們存在資料庫的 settings，
// 由後台改，頁面會自動讀；這樣頁面顯示的數字和實際計算一定一致。
// 「待補」的地方是資料還沒有，不要自己編；確定後把 null 換成文字即可。
// ================================================

window.GS_CONFIG = {
  // ---------- 連線 ----------
  // 'test'：測試環境。資料只存在這台裝置的瀏覽器（PGlite，跑的是和正式資料庫一模一樣的 SQL），不會送到任何伺服器。
  // 'supabase'：正式環境（要等會長同意、資料庫建好後才改）。
  backend: 'supabase',
  supabase: {
    url: 'https://elcphnjrswnclggxjlbd.supabase.co',  // nccu-graduation-scarf
    anonKey: 'sb_publishable_kULscWLJwcFp4rNsN-0YVg_bp7OLCRK',  // Supabase 公開金鑰（本來就會出現在網頁上；真正的保護靠資料庫權限）
    orderFunction: 'https://elcphnjrswnclggxjlbd.supabase.co/functions/v1/gs-order',  // 建立訂單的 Edge Function（gs-order），它會先驗證 Turnstile
  },
  turnstileSiteKey: '', // Cloudflare Turnstile 的 site key（正式上線時填；沒填就不顯示驗證）
  siteUrl: 'https://nccusa.tw/scarf/preorder/',  // 信件裡的訂單連結會用到

  // ---------- 幹部用 Google 登入（後台和掃描頁；2026-12-10 開始試用，另一個對話加的）----------
  // clientId：Google Cloud「政大學生會幹部登入」的網頁用戶端編號（本來就會出現在網頁上，不是密碼）。沒填就不顯示按鈕。
  // pilot: true → 只有網址加過 ?google=1 的那台裝置看得到按鈕（加 ?google=0 關掉）；測好改成 false 就給所有人用（等會長決定）。
  // 只有已經有幹部帳號的人能用（同一個信箱會接到原本的帳號）；原本的 Email＋密碼登入一直保留。說明見 assets/google-login.js。
  googleLogin: { clientId: '1022079593950-e914avq2iv5u5a687ira7oa6s7a2e2kg.apps.googleusercontent.com', pilot: true },

  // ---------- 首屏 ----------
  // 畢業領巾實驗室調查的結果（Supabase responses 資料表，2026-12-06 查詢；調查 11/30 截止）
  survey: { responses: 1240, navyPct: 70.1, whitePct: 77.6, circEnPct: 68.5, calliPct: 82.7 },
  tagline: '1,240 份問卷選出來的這一條，現在開放預購。',

  // ---------- 商品資訊（頁面上的商品資訊是契約的一部分，改之前先確認）----------
  product: {
    name: null,        // 待補：正式品名（例如「國立政治大學美式畢業領巾」）
    style: '品牌藍底、白色刺繡；左邊是英文圓形校徽，右邊是直式書法校名「國立政治大學」',
    styleNote: '畢業領巾實驗室調查票數最高的組合',
    size: '單邊寬 13 公分、長 85 公分（待廠商確認）',
    material: null,    // 待補（待廠商提供）
    embroidery: null,  // 待補：刺繡方式
    origin: null,      // 待補：產地
    care: null,        // 待補：洗滌與保養
    license: '使用政大官方標誌，已取得學校授權',
    imageNote: '頁面上的領巾圖都是依設計稿做的示意圖（平面合成圖和 3D 渲染圖）。底色、校徽、校名書法、版面位置和尺寸會跟示意圖相同；布料光澤、繡線質感和顏色深淺，會因為螢幕和拍攝光線略有不同。結單前會放上廠商打樣的實物照片。',
  },

  // ---------- 市價（商品區價格最上面一列，給同學比較用）----------
  // 12/8 會長：要寫市價多少、我們多少，才看得出有競爭力；但不寫是跟哪家比、不加「便宜多少」標籤。
  // 依據（2026-12-08 查）：臺大酷樂網「NTU美式畢業領巾」$550、陽明交大酷樂網「NYCU美式畢業領巾_2027年份款」$550；
  //   College Collection 的 NYCU／NTHU／NCKU 美式畢業領巾 $450。
  // 12/8 20:21 會長決定：寫「市價 $550」並劃線（strike: true）。Claude 已提醒：這條領巾沒用 $550 賣過、市面上也有 $450，
  //   劃線容易被看成「原本賣 $550」，有被檢舉價格標示引人錯誤的風險（公平交易法第 21 條）。
  //   改回不劃線的範圍：{ price: '$450–550', note: '市售同類美式畢業領巾' }。開賣前再查一次；設成 null 就不顯示。
  //   這些現在寫在下面 texts 的 marketPrice、marketNote、marketStrike，後台也能改。

  // ---------- 價格區和表單的文字（12/8 23:03 會長：要可以在後台調整）----------
  // 後台「頁面內容 → 價格區和表單的文字」填了就蓋過這裡（留空＝用這裡的預設；填「無」＝不顯示那一段）。文字裡可以放：
  //   {優惠價}、{會費優惠價}＝兩種價格的叫法；{優惠價金額}、{會費優惠價金額}、{運費}＝後台設定的金額。
  // general：390 在頁面上叫什麼（後台和資料庫還是叫「一般價」）；member：340 叫什麼。
  // 12/8 會長：390 叫「優惠價」；340 叫「會費優惠價」（依章程全校在校生都是會員，不能叫「會員價」，頁面上也不用「會員」指有繳會費的人）。
  texts: {
    general: '預購價',
    member: '會費優惠價',
    marketLabel: '市價',
    marketPrice: '$550',            // 後台填「無」就不顯示市價那一列
    marketNote: '市售同類美式畢業領巾',
    marketStrike: '是',             // 「是」＝金額劃線，其他＝不劃線
    generalNote: '7-11 寄送每筆加運費 {運費}',
    memberNote: '有繳會費的同學每人 1 條，填學號和姓名就好',
    heroMemberNote: '每人 1 條',     // 第一屏價格旁邊的小字（手機版自動加括號）
    formMember: '有繳會費的同學每人 1 條，到辦公室領或寄送都可以。',
    formMemberInfoLabel: '怎麼算有繳會費：',   // 後面接後台填的「怎麼算有繳會費」（還沒填時顯示灰色的待公布）
    formMemberRule: '有繳會費才填，學號和姓名都要填。看摘要時會比對會費名單，對得上就是{會費優惠價}，對不到算{預購價}。',
    formNoMember: '這次不提供{會費優惠價}，每條 {預購價金額}。',
  },

  // ---------- 賣方資訊（消保法第 18 條）----------
  seller: {
    name: '國立政治大學學生會',
    representative: null,  // 待補：代表人（會長決定要不要寫本名）
    address: null,         // 待補：會辦搬遷中，地址確定後補上
    email: 'nccusa.info@gmail.com',
    instagram: '@nccu_sa',
    instagramUrl: 'https://www.instagram.com/nccu_sa/',
    phone: null,           // 待補
  },

  // ---------- 預購規則裡還沒定的值 ----------
  pending: {
    resultDays: null,         // 待補：預購截止後幾天內公布成團結果
    latestDelivery: null,     // 待補：最晚交貨日（建議 2027 年 3 月 31 日）；到這天還沒交貨可以取消、全額退款
    refundFeeNote: '轉帳退款的手續費由學生會負擔',  // 待會長決定（先寫對同學最有利的版本）
    retentionDays: null,      // 待決定：個資在全部交付後保存幾天（建議 30 天）
    exchangeMethod: null,     // 待補：瑕疵品換貨方式（待和廠商確認）
  },

  // 7-11 門市查詢（同學找店號用）
  storeLookupUrl: 'https://emap.pcsc.com.tw/',
};
