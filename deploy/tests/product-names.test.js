/* product-names.test.js — v3.5.3 两行产品名规则回归测试（纯函数）。
 * 用法：node tests/product-names.test.js
 * 规则（FinanceCore.productSubName）：外汇用货币对代码；股票用代码
 * （沪深/港股带后缀）；贵金属用交易代码（XAUUSD）；加密货币用英文名
 * （≤24 字符）；指数用英文名当它够短（≤12 字符）否则用 symbol；
 * 英文名缺失或超长一律回落到代码，不编造。 */
'use strict';
const FC = require('../assets/shared/js/finance-core.js');
const catalog = require('../assets/shared/data/symbols.json');

let pass = 0, fail = 0;
function eq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + ' => ' + JSON.stringify(actual) + (ok ? '' : ' (期望 ' + JSON.stringify(expected) + ')'));
  ok ? pass++ : fail++;
}
function entry(symbol) { return catalog.find(function (e) { return e.symbol === symbol; }); }

eq('苹果 → AAPL（股票用代码，不用 Apple Inc.）', FC.productSubName(entry('AAPL')), 'AAPL');
eq('比特币 → Bitcoin（加密用英文名）', FC.productSubName(entry('bitcoin')), 'Bitcoin');
eq('以太坊 → Ethereum', FC.productSubName(entry('ethereum')), 'Ethereum');
eq('美元/人民币 → USD/CNY（外汇用货币对）', FC.productSubName(entry('USD/CNY')), 'USD/CNY');
eq('美元/泰铢 → USD/THB', FC.productSubName(entry('USD/THB')), 'USD/THB');
eq('标普500 → S&P 500（短英文名）', FC.productSubName(entry('SPX')), 'S&P 500');
eq('上证指数 → SSE（英文名太长用 symbol）', FC.productSubName(entry('SSE')), 'SSE');
eq('黄金 → XAUUSD（贵金属用交易代码）', FC.productSubName(entry('gold')), 'XAUUSD');
eq('白银 → XAGUSD', FC.productSubName(entry('silver')), 'XAGUSD');
eq('道琼斯 → DJI（英文名 29 字符太长）', FC.productSubName(entry('DJI')), 'DJI');
eq('日经225 → Nikkei 225（10 字符英文名保留）', FC.productSubName(entry('N225')), 'Nikkei 225');
eq('美元指数 → DXY（英文名 16 字符太长）', FC.productSubName(entry('DXY')), 'DXY');
eq('贵州茅台 → 600519.SS（无英文名，沪深代码带后缀）', FC.productSubName(entry('600519.SS')), '600519.SS');
eq('腾讯控股 → 0700.HK', FC.productSubName(entry('0700.HK')), '0700.HK');
eq('SpaceX → SPCX（英文名 36 字符太长）', FC.productSubName(entry('SPCX')), 'SPCX');
eq('Anthropic → ANT（股票用代码）', FC.productSubName(entry('ANT')), 'ANT');
eq('SK海力士 → SKHY', FC.productSubName(entry('SKHY')), 'SKHY');
eq('无条目 → 空字符串', FC.productSubName(null), '');
eq('无条目 undefined → 空字符串', FC.productSubName(undefined), '');
eq('合成加密无英文名 → 代码', FC.productSubName({ symbol: 'foo', assetClass: 'crypto', code: 'FOO', nameEn: '' }), 'FOO');
eq('合成加密英文名超长 → 代码', FC.productSubName({ symbol: 'foo', assetClass: 'crypto', code: 'FOO', nameEn: 'A Very Very Long Coin Name Here' }), 'FOO');
eq('合成指数英文名恰好 12 字符 → 保留英文名', FC.productSubName({ symbol: 'IDX', assetClass: 'index', code: 'IDX', nameEn: 'Abcdefghijkl' }), 'Abcdefghijkl');
eq('合成指数英文名 13 字符 → symbol', FC.productSubName({ symbol: 'IDX', assetClass: 'index', code: 'IDX', nameEn: 'Abcdefghijklm' }), 'IDX');

console.log('\n共 ' + (pass + fail) + ' 组，通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);
