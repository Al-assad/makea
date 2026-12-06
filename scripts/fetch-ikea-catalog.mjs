/**
 * 采集宜家官网搜索结果供目录编辑使用。需要 Node.js 22，无第三方依赖。
 *
 *   node scripts/fetch-ikea-catalog.mjs
 *   node scripts/fetch-ikea-catalog.mjs --market us --limit 10 --categories stool,shelf
 *
 * --market cn|us          默认 cn。国区某类无有效结果时尝试美区。
 * --limit 1–100           每类最多输出的去重条数，默认 12。只请求每个关键词的首批结果。
 * --categories a,b,c      默认全部，可选 stool,table,storage,shelf,chair,desk。
 *
 * 输出为 scripts/output/ikea-catalog-raw.json。搜索结果的分类、色样和装配耗时均
 * 为初筛或估计，缺少尺寸和材质时标记为待核对。美区名称可能是英文，美元价格省略，
 * 其国区链接指向宜家中国货号搜索。网站可能调整接口或限制自动访问，遇到拦截请用
 * 浏览器手动核对官网。所有请求无有效结果时保留已有输出。
 */

import { mkdir, rename, rm, writeFile } from 'node:fs/promises';

const categories = {
  stool: { label: '凳子', cn: ['踏脚凳', '高脚凳', '凳子'], us: ['step stool', 'bar stool', 'stool'], minutes: 20, difficulty: '轻松' },
  table: { label: '桌几', cn: ['边桌', '茶几', '伸缩餐桌'], us: ['side table', 'coffee table', 'extendable table'], minutes: 35, difficulty: '适中' },
  storage: { label: '储物', cn: ['储物柜', '抽屉柜', '电视柜', '储物手推车'], us: ['storage cabinet', 'chest of drawers', 'tv bench', 'utility cart'], minutes: 55, difficulty: '进阶' },
  shelf: { label: '书架与搁架', cn: ['书架', '搁架单元'], us: ['bookcase', 'shelving unit'], minutes: 40, difficulty: '适中' },
  chair: { label: '椅子', cn: ['扶手椅', '餐椅'], us: ['armchair', 'dining chair'], minutes: 25, difficulty: '轻松' },
  desk: { label: '书桌与办公', cn: ['书桌', '升降办公桌', '电竞桌'], us: ['desk', 'sit stand desk', 'gaming desk'], minutes: 45, difficulty: '适中' },
};

const ikeaCn = 'https://www.ikea.cn';
const markets = {
  cn: { locale: 'cn/zh', language: 'zh-CN,zh;q=0.9', origin: ikeaCn },
  us: { locale: 'us/en', language: 'en-US,en;q=0.9', origin: 'https://www.ikea.com' },
};

const usage = '用法：node scripts/fetch-ikea-catalog.mjs [--market cn|us] [--limit 1–100] [--categories stool,table,storage,shelf,chair,desk]';
const requestIntervalMs = 900;
const outputDirectory = new URL('./output/', import.meta.url);
const outputFile = new URL('ikea-catalog-raw.json', outputDirectory);

function parseArgs(args) {
  const options = { market: 'cn', limit: 12, categories: Object.keys(categories) };
  for (let index = 0; index < args.length; index += 2) {
    const [flag, value] = args.slice(index, index + 2);
    if (!value || value.startsWith('--')) throw new Error(`${flag} 缺少参数值。`);
    switch (flag) {
      case '--market':
        if (!Object.hasOwn(markets, value)) throw new Error('--market 只接受 cn 或 us。');
        options.market = value;
        break;
      case '--limit':
        if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 100) {
          throw new Error('--limit 只接受 1 到 100 的整数。');
        }
        options.limit = Number(value);
        break;
      case '--categories':
        options.categories = [...new Set(value.split(',').map((entry) => entry.trim()))];
        if (options.categories.some((category) => !Object.hasOwn(categories, category))) {
          throw new Error(`未知分类，可选 ${Object.keys(categories).join('、')}。`);
        }
        break;
      default:
        throw new Error(`未知参数 ${flag}。`);
    }
  }
  return options;
}

function cleanText(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

function normalizeArticleNumber(value) {
  const article = String(value ?? '').trim().match(/^(?:S|ART[-_]?|SPR[-_]?)?(\d{3})[.\s-]?(\d{3})[.\s-]?(\d{2})$/i);
  return article ? article.slice(1).join('.') : '';
}

function getChinaLink(product, articleNumber, market) {
  if (market === 'cn' && product.pipUrl) {
    try {
      const link = new URL(product.pipUrl, ikeaCn);
      if (
        ['https://www.ikea.cn', 'https://www.ikea.com'].includes(link.origin) &&
        /^\/cn\/(?:zh|en)\/p\//.test(link.pathname)
      ) {
        return ikeaCn + link.pathname.replace(/^\/cn\/en\//, '/cn/zh/');
      }
    } catch {
      // 继续使用货号搜索。
    }
  }
  return `${ikeaCn}/cn/zh/search/?q=${articleNumber.replaceAll('.', '')}`;
}

function getSwatch(product) {
  const color = Array.isArray(product.colors) ? product.colors[0] : product.color;
  const hex = cleanText(color?.hex ?? color?.hexCode ?? product.swatchHex);
  if (/^#[\da-f]{6}$/i.test(hex)) return hex;

  const name = cleanText(color?.name ?? color ?? product.colorName);
  const swatches = [
    [/黑|\bblack\b/i, '#514C48'],
    [/白|\bwhite\b/i, '#E7E2D8'],
    [/灰|\bgr[ae]y\b/i, '#A5A29A'],
    [/绿|\bgreen\b/i, '#A1AD9E'],
    [/蓝|\bblue\b/i, '#91A5B2'],
    [/黄|\byellow\b/i, '#C8A864'],
    [/粉|红|\b(?:pink|red)\b/i, '#C1958B'],
    [/木|褐|棕|\b(?:oak|birch|brown|beech|pine)\b/i, '#C4A581'],
  ];
  return swatches.find(([pattern]) => pattern.test(name))?.[1] ?? '#C8BEAF';
}

function normalizeProduct(product, category, market) {
  const articleNumber = normalizeArticleNumber(product.articleNumber ?? product.itemNo ?? product.id);
  const name = cleanText(product.name);
  if (!articleNumber || !name) return null;

  const defaults = categories[category];
  const type = cleanText(product.typeName);
  const series = name.split(/\s*(?=[\p{Script=Han}])/u, 1)[0] || name;
  const title = cleanText(product.cnName) || [name.slice(series.length).trim() || name, type].filter(Boolean).join(' ');
  const price = product.salesPrice?.numeral ?? product.price?.amount;
  const currency = product.salesPrice?.currencyCode ?? product.price?.currency;
  return {
    id: `ikea-${articleNumber.replaceAll('.', '')}`,
    series,
    cnName: title,
    articleNumber,
    category,
    categoryLabel: defaults.label,
    dimensions: cleanText(product.itemMeasureReferenceText ?? product.dimensions) || '尺寸待核对',
    material: cleanText(product.material ?? product.materialSummary) || '材质待核对',
    ...(market === 'cn' && ['CNY', 'RMB'].includes(currency) && Number.isFinite(price) && price >= 0 ? { priceCny: price } : {}),
    difficulty: defaults.difficulty,
    estimatedMinutes: defaults.minutes,
    swatchHex: getSwatch(product),
    summary: cleanText(product.shortDescription) || `${title}，装配细节待核对。`,
    ikeaCnUrl: getChinaLink(product, articleNumber, market),
  };
}

async function search(market, keyword, limit) {
  const { locale, language, origin } = markets[market];
  const url = new URL(`https://sik.search.blue.cdtapps.com/${locale}/search-result-page`);
  url.search = new URLSearchParams({ q: keyword, size: String(limit), types: 'PRODUCT' });
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'Accept-Language': language,
      'User-Agent': 'BekvamStudioCatalog/1.0 (Node.js)',
      Origin: origin,
      Referer: `${origin}/${locale}/`,
    },
    signal: AbortSignal.timeout(12_000),
  });

  if ([401, 403, 429].includes(response.status)) {
    throw new Error(`HTTP ${response.status}，官网限制了自动访问，停止向该市场发请求。请在浏览器手动打开宜家官网核对商品。`, { cause: 'stop-market' });
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (response.headers.get('content-type')?.includes('text/html')) {
    throw new Error('接口返回网页，可能是官网拦截页面。请在浏览器手动打开宜家官网核对商品。', { cause: 'stop-market' });
  }

  const data = await response.json();
  const items = data?.searchResultPage?.products?.main?.items ?? data?.products;
  if (!Array.isArray(items)) throw new Error('接口响应缺少商品清单，返回结构可能已变更。');
  return items.map((entry) => entry?.product ?? entry).filter(Boolean);
}

async function collect(options) {
  const seen = new Map();
  const stoppedMarkets = new Set();
  let lastRequestAt = 0;
  for (const category of options.categories) {
    let added = 0;
    for (const market of options.market === 'cn' ? ['cn', 'us'] : ['us']) {
      if (stoppedMarkets.has(market)) continue;
      for (const keyword of categories[category][market]) {
        const remainingMs = requestIntervalMs - (Date.now() - lastRequestAt);
        if (remainingMs > 0) await new Promise((resolve) => setTimeout(resolve, remainingMs));
        lastRequestAt = Date.now();

        let products;
        try {
          products = await search(market, keyword, options.limit);
        } catch (error) {
          const dnsError = ['ENOTFOUND', 'EAI_AGAIN'].includes(error.cause?.code);
          const reason = dnsError ? 'DNS 无法解析宜家搜索接口域名。' : error.message;
          console.warn(`[${market}] ${keyword}：${reason}`);
          if (error.cause === 'stop-market' || dnsError) {
            stoppedMarkets.add(market);
            break;
          }
          continue;
        }

        for (const product of products) {
          const item = normalizeProduct(product, category, market);
          if (!item || seen.has(item.articleNumber)) continue;
          seen.set(item.articleNumber, item);
          if (++added >= options.limit) break;
        }
        if (added >= options.limit) break;
      }
      if (added > 0) break;
      if (market === 'cn' && !stoppedMarkets.has('us')) {
        console.warn(`[${category}] 国区无新增商品，尝试美区。`);
      }
    }
    console.log(`[${category}] 收录 ${added} 条。`);
  }
  return [...seen.values()];
}

async function main(args) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(usage);
    return;
  }

  let options;
  try {
    options = parseArgs(args);
  } catch (error) {
    console.error(`${error.message}\n${usage}`);
    process.exitCode = 2;
    return;
  }

  const items = await collect(options);
  if (!items.length) {
    console.error('未取得可用商品，保留已有输出。');
    process.exitCode = 1;
    return;
  }

  await mkdir(outputDirectory, { recursive: true });
  const tempFile = new URL(`ikea-catalog-raw.${process.pid}.tmp`, outputDirectory);
  try {
    await writeFile(tempFile, `${JSON.stringify(items, null, 2)}\n`, 'utf8');
    await rename(tempFile, outputFile);
  } finally {
    await rm(tempFile, { force: true });
  }
  console.log(`共写入 ${items.length} 条至 scripts/output/ikea-catalog-raw.json`);
}

main(process.argv.slice(2)).catch((error) => {
  console.error(`采集失败：${error.message}`);
  process.exitCode = 1;
});
