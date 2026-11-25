/* config.js — 所有币种 / 标的 / API 端点集中配置。改这里即可改全站，不动业务逻辑。 */
window.GFT_CONFIG = {
  appName: 'Global Finance Terminal',
  refreshIntervalMs: 60000,
  fetchTimeoutMs: 8000,

  currencies: ['USD','EUR','GBP','CNY','HKD','JPY','THB','AUD','CAD','SGD','KRW','MYR','IDR','PHP','INR'],
  defaultFrom: 'USD',
  defaultTo: 'CNY',

  // 汇率（v3.1）：主源 Yahoo Finance 日内价（每次刷新重新请求），
  // 失败回落 Frankfurter (ECB)，再失败回落 open.er-api.com；后两者均为日更。
  fx: {
    primary: 'https://api.frankfurter.dev/v1/latest',
    fallback: 'https://open.er-api.com/v6/latest/USD',
    yahoo: {
      baseUrl: 'https://query1.finance.yahoo.com/v8/finance/chart',
      // 键为货币对，值为 Yahoo 代码。核心对缺一不可（见 finance-core YAHOO_CORE_PAIRS）
      pairs: {
        'USD/CNY': 'USDCNY=X', 'USD/THB': 'USDTHB=X', 'USD/HKD': 'USDHKD=X',
        'USD/JPY': 'USDJPY=X', 'USD/SGD': 'USDSGD=X', 'USD/CAD': 'USDCAD=X',
        'USD/KRW': 'USDKRW=X', 'EUR/USD': 'EURUSD=X', 'GBP/USD': 'GBPUSD=X',
        'AUD/USD': 'AUDUSD=X',
        'USD/MYR': 'USDMYR=X', 'USD/IDR': 'USDIDR=X', 'USD/PHP': 'USDPHP=X',
        'USD/INR': 'USDINR=X'
      }
    }
  },

  // 加密货币：CoinGecko 免费免 Key；失败时用 Binance 公开价备用（仅下列 12 个币，无 24h 涨跌）
  crypto: {
    priceUrl: 'https://api.coingecko.com/api/v3/simple/price',
    marketsUrl: 'https://api.coingecko.com/api/v3/coins/markets',
    ids: ['bitcoin','ethereum','solana','binancecoin','ripple','dogecoin',
      'cardano','chainlink','avalanche','polkadot','litecoin','tron'],
    vsCurrency: 'usd',
    fallbackBinance: {
      baseUrl: 'https://api.binance.com/api/v3/ticker/price',
      map: { bitcoin:'BTCUSDT', ethereum:'ETHUSDT', solana:'SOLUSDT', binancecoin:'BNBUSDT', ripple:'XRPUSDT', dogecoin:'DOGEUSDT',
        cardano:'ADAUSDT', chainlink:'LINKUSDT', avalanche:'AVAXUSDT', polkadot:'DOTUSDT', litecoin:'LTCUSDT', tron:'TRXUSDT' }
    }
  },

  // 排行榜 Yahoo 日内价源（v3.4）：指数与精选股票用 Yahoo chart 取现价与上一收盘价
  // 算涨跌幅。A50 与恒生科技无可靠 Yahoo 代码，不进榜、不编造。股票代码即 Yahoo 代码
  // （美股/港股/沪深代码原样）；指数需映射。每次刷新最多取 5 分钟缓存一次。
  yahooQuotes: {
    cacheMs: 5*60*1000,
    concurrency: 6,
    // 目录 symbol → Yahoo 代码（仅实测通过的；A50/HSTECH 无可靠代码，未列入）
    indexTickers: {
      'SPX':'^GSPC', 'NDX':'^NDX', 'DJI':'^DJI', 'DXY':'DX-Y.NYB', 'HSI':'^HSI',
      'SSE':'000001.SS', 'SZI':'399001.SZ', 'GEM':'399006.SZ', 'N225':'^N225',
      'FTSE':'^FTSE', 'DAX':'^GDAXI', 'CAC':'^FCHI', 'HSCEI':'^HSCE',
      'CSI300':'000300.SS', 'VIX':'^VIX', 'USOIL':'CL=F', 'UKOIL':'BZ=F'
    },
    // 精选股票（每类 12 只，流动性最好的一批；Yahoo 代码即目录 symbol）
    rankStocks: [
      'AAPL','MSFT','NVDA','TSLA','AMZN','GOOGL','META','AMD','PLTR','COIN','NFLX','BABA',
      '600519.SS','300750.SZ','002594.SZ','000858.SZ','600036.SS','601318.SS','000333.SZ','300059.SZ','000001.SZ','601899.SS','600276.SS','002415.SZ',
      '0700.HK','9988.HK','3690.HK','1810.HK','9618.HK','1299.HK','0388.HK','1211.HK','2318.HK','0941.HK','0005.HK','2015.HK'
    ]
  },

  // 新鲜度 / 过期规则（规范 v2 §8 + v3.1）
  // intraday：Yahoo Finance 日内价，刷新后更新，按源更新时间算，36 小时过期（周末容忍）；
  // fx：Frankfurter / er-api 为日更汇率，非实时，36 小时过期；crypto：近实时，5 分钟过期；
  // metal：近实时，10 分钟过期；tv：实时/延迟以 TradingView 为准
  freshness: {
    fx: { label:'日更', maxAgeMs: 36*60*60*1000 },
    intraday: { label:'刷新后更新', maxAgeMs: 36*60*60*1000 },
    crypto: { label:'近实时', maxAgeMs: 5*60*1000 },
    metal: { label:'近实时', maxAgeMs: 10*60*1000 },
    tv: { label:'实时/延迟以 TradingView 为准', maxAgeMs: null }
  },

  // 贵金属：gold-api.com 免费免 Key；失败即显示不可用，绝不编造
  metals: {
    goldUrl: 'https://api.gold-api.com/price/XAU',
    silverUrl: 'https://api.gold-api.com/price/XAG'
  },

  // 首页优先展示的标的（顺序即展示顺序）
  featured: [
    { id:'fx-usd-cny', kind:'fx', label:'USD / CNY', symbol:'USD/CNY' },
    { id:'gold', kind:'metal', label:'黄金 XAU', symbol:'XAU/USD' },
    { id:'bitcoin', kind:'crypto', label:'BTC', symbol:'BTC/USD' },
    { id:'ethereum', kind:'crypto', label:'ETH', symbol:'ETH/USD' },
    { id:'sp500', kind:'tv', label:'标普 500', symbol:'SP:SPX' },
    { id:'nasdaq', kind:'tv', label:'纳斯达克 100', symbol:'NASDAQ:NDX' },
    { id:'dxy', kind:'tv', label:'美元指数 DXY', symbol:'TVC:DXY' }
  ],

  // TradingView 免费 embed 标的（美股/指数/原油无免费免 Key 直连 API，故用 widget 展示实时/延迟行情）
  tradingView: {
    tape: [
      { proName:'SP:SPX', title:'S&P 500' },
      { proName:'NASDAQ:NDX', title:'Nasdaq 100' },
      { proName:'TVC:DXY', title:'美元指数' },
      { proName:'OANDA:XAUUSD', title:'黄金' },
      { proName:'BITSTAMP:BTCUSD', title:'BTC/USD' },
      { proName:'BITSTAMP:ETHUSD', title:'ETH/USD' },
      { proName:'TVC:USOIL', title:'WTI 原油' },
      { proName:'TVC:UKOIL', title:'布伦特原油' }
    ],
    chartDefault: 'BITSTAMP:BTCUSD',
    chartOptions: [
      { value:'BITSTAMP:BTCUSD', label:'BTC/USD' },
      { value:'BITSTAMP:ETHUSD', label:'ETH/USD' },
      { value:'OANDA:XAUUSD', label:'黄金 XAU/USD' },
      { value:'OANDA:XAGUSD', label:'白银 XAG/USD' },
      { value:'SP:SPX', label:'标普 500' },
      { value:'NASDAQ:NDX', label:'纳斯达克 100' },
      { value:'TVC:DXY', label:'美元指数 DXY' },
      { value:'TVC:USOIL', label:'WTI 原油' },
      { value:'TVC:UKOIL', label:'布伦特原油' },
      { value:'FX:EURUSD', label:'EUR/USD' },
      { value:'FX:USDJPY', label:'USD/JPY' },
      { value:'FX:USDCNY', label:'USD/CNY' }
    ],
    overview: ['SP:SPX','NASDAQ:NDX','TVC:DXY','OANDA:XAUUSD','TVC:USOIL','TVC:UKOIL']
  },

  // 全球市场时钟：按交易所常规交易时间粗算（已标注规则，节假日/夏令时未计入）
  markets: [
    { name:'纽约 NYSE', tz:'America/New_York', open:'09:30', close:'16:00', days:[1,2,3,4,5] },
    { name:'伦敦 LSE', tz:'Europe/London', open:'08:00', close:'16:30', days:[1,2,3,4,5] },
    { name:'东京 TSE', tz:'Asia/Tokyo', open:'09:00', close:'15:00', days:[1,2,3,4,5] },
    { name:'香港 HKEX', tz:'Asia/Hong_Kong', open:'09:30', close:'16:00', days:[1,2,3,4,5] },
    { name:'上海 SSE', tz:'Asia/Shanghai', open:'09:30', close:'15:00', days:[1,2,3,4,5] },
    { name:'新加坡 SGX', tz:'Asia/Singapore', open:'09:00', close:'17:00', days:[1,2,3,4,5] }
  ],

  // v3 默认自选（仅当浏览器里从未存过自选时使用；已有自选一律保留不覆盖）
  defaultWatchlist: [
    { symbol:'SPX', category:'index', favorite:false, order:0 },
    { symbol:'NDX', category:'index', favorite:false, order:1 },
    { symbol:'DXY', category:'index', favorite:false, order:2 },
    { symbol:'USD/CNY', category:'fx', favorite:false, order:0 },
    { symbol:'USD/THB', category:'fx', favorite:false, order:1 },
    { symbol:'EUR/USD', category:'fx', favorite:false, order:2 },
    { symbol:'AAPL', category:'us-stock', favorite:false, order:0 },
    { symbol:'NVDA', category:'us-stock', favorite:false, order:1 },
    { symbol:'600519.SS', category:'cn-stock', favorite:false, order:0 },
    { symbol:'0700.HK', category:'hk-stock', favorite:false, order:0 },
    { symbol:'bitcoin', category:'crypto', favorite:false, order:0 },
    { symbol:'ethereum', category:'crypto', favorite:false, order:1 },
    { symbol:'gold', category:'metal', favorite:false, order:0 }
  ],

  // v3：7 分类（规范 v2 §1）。原油在 index 分类下“商品”小节，不新增第 8 分类。
  categories: [
    { id:'index', label:'指数', defaultCollapsed:false, kind:'tv', source:'TradingView' },
    { id:'fx', label:'外汇', defaultCollapsed:false, kind:'fx', source:'Yahoo Finance（刷新后更新）' },
    { id:'us-stock', label:'美股', defaultCollapsed:true, kind:'tv', source:'TradingView' },
    { id:'cn-stock', label:'中国股票', defaultCollapsed:true, kind:'tv', source:'TradingView' },
    { id:'hk-stock', label:'香港股票', defaultCollapsed:true, kind:'tv', source:'TradingView' },
    { id:'crypto', label:'加密货币', defaultCollapsed:false, kind:'crypto', source:'CoinGecko' },
    { id:'metal', label:'贵金属', defaultCollapsed:false, kind:'metal', source:'gold-api.com' }
  ],
  categoryOrderDefault: ['index','fx','us-stock','cn-stock','hk-stock','crypto','metal'],
  collapsedDefault: ['us-stock','cn-stock','hk-stock'],
  productSortDefault: 'change',
  // 产品目录：共享文件（Space 与便携版共用）；加载失败时回退到包内副本
  catalog: {
    primary: 'assets/shared/data/symbols.json',
    fallback: 'assets/data/symbols.json'
  },
  // 详情页图表时间范围 → TradingView interval 映射
  chartRanges: [
    { id:'1D', label:'1D', interval:'15' },
    { id:'1W', label:'1W', interval:'60' },
    { id:'1M', label:'1M', interval:'D' },
    { id:'1Y', label:'1Y', interval:'W' },
    { id:'5Y', label:'5Y', interval:'M' },
    { id:'ALL', label:'ALL', interval:'M' }
  ],

  storageKeys: { watchlist:'gft.watchlist.v1', holdings:'gft.holdings.v1', alerts:'gft.alerts.v1', settings:'gft.settings.v1', fxCache:'gft.fx-cache.v1' }
};
