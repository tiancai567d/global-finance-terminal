/* config.js — 所有币种 / 标的 / API 端点集中配置。改这里即可改全站，不动业务逻辑。 */
window.GFT_CONFIG = {
  appName: 'Global Finance Terminal',
  refreshIntervalMs: 60000,
  fetchTimeoutMs: 8000,

  currencies: ['USD','EUR','GBP','CNY','HKD','JPY','THB','AUD','CAD','SGD','KRW'],
  defaultFrom: 'USD',
  defaultTo: 'CNY',

  // 汇率：主 Frankfurter (ECB)，备用 open.er-api.com
  fx: {
    primary: 'https://api.frankfurter.dev/v1/latest',
    fallback: 'https://open.er-api.com/v6/latest/USD'
  },

  // 加密货币：CoinGecko 免费免 Key；失败时用 Binance 公开价备用（仅下列 6 个币，无 24h 涨跌）
  crypto: {
    priceUrl: 'https://api.coingecko.com/api/v3/simple/price',
    marketsUrl: 'https://api.coingecko.com/api/v3/coins/markets',
    ids: ['bitcoin','ethereum','solana','binancecoin','ripple','dogecoin'],
    vsCurrency: 'usd',
    fallbackBinance: {
      baseUrl: 'https://api.binance.com/api/v3/ticker/price',
      map: { bitcoin:'BTCUSDT', ethereum:'ETHUSDT', solana:'SOLUSDT', binancecoin:'BNBUSDT', ripple:'XRPUSDT', dogecoin:'DOGEUSDT' }
    }
  },

  // 新鲜度 / 过期规则（与 shared/specs/finance-terminal-v1.md 第 4 条一致）
  // fx：Frankfurter 为 ECB 日更汇率，非实时，36 小时过期；crypto：近实时，5 分钟过期；
  // metal：近实时，10 分钟过期；tv：实时/延迟以 TradingView 为准
  freshness: {
    fx: { label:'日更', maxAgeMs: 36*60*60*1000 },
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

  storageKeys: { watchlist:'gft.watchlist.v1', holdings:'gft.holdings.v1', alerts:'gft.alerts.v1' }
};
