/* 美国电商数据分析作品集：ECharts 图表逻辑 */
const PALETTE = ["#4E79A7", "#F28E2B", "#E15759", "#76B7B2", "#59A14F",
  "#EDC948", "#B07AA1", "#FF9DA7", "#9C755F", "#BAB0AC",
  "#86BCB6", "#D37295", "#A0CBE8", "#FFBE7D", "#8CD17D", "#B6992D"];

// 固定语义色：同一品类在所有图中颜色一致
const CATEGORY_COLORS = {
  electronics: "#4E79A7", furniture: "#F28E2B", fashion: "#E15759",
  home_goods: "#76B7B2", auto: "#59A14F", toys: "#EDC948", books: "#B07AA1"
};

// RFM 分层的阶段色：深色=重要，浅色=一般；色系=价值/保持/发展/挽留
const RFM_COLORS = {
  "重要价值": "#1F4E79", "一般价值": "#7FB3D5",
  "重要保持": "#117A65", "一般保持": "#76D7C4",
  "重要发展": "#1E8449", "一般发展": "#82E0AA",
  "重要挽留": "#B9770E", "一般挽留": "#F5B041"
};

// 下单次数用独立的紫色渐变：颜色越深表示下单次数越多
function freqColor(n) {
  if (n <= 1) return "#D9C9EA";
  if (n <= 3) return "#B497D6";
  if (n <= 6) return "#8E6BBF";
  if (n <= 10) return "#6A3D9A";
  return "#47215F";
}

const fmt = n => Number(n).toLocaleString("en-US");
const charts = [];

function chart(id, option) {
  const el = document.getElementById(id);
  if (!el) return;
  const c = echarts.init(el);
  c.setOption(option);
  charts.push(c);
}

const axisCommon = {
  axisLine: { lineStyle: { color: "#cbd5e1" } },
  axisLabel: { color: "#64748b", fontSize: 11 },
  splitLine: { lineStyle: { color: "#eef2f7" } }
};

const tooltipCommon = {
  trigger: "axis",
  backgroundColor: "rgba(20,33,61,0.92)",
  borderWidth: 0,
  textStyle: { color: "#fff", fontSize: 12 }
};

async function loadJSON(name) {
  const res = await fetch("data/" + name + ".json");
  if (!res.ok) throw new Error(name + " 加载失败");
  return res.json();
}

async function main() {
  const names = ["kpi", "monthly", "yearly", "category", "brand", "top_products",
    "price_band", "margin", "status", "adv_rfm", "adv_order_freq", "adv_sellers",
    "adv_geo", "adv_payment", "adv_installments", "adv_installments_card", "adv_delivery_buckets",
    "adv_delivery_stages", "adv_late", "adv_review_scores", "adv_late_review"];
  let data;
  try {
    const arr = await Promise.all(names.map(loadJSON));
    data = {};
    names.forEach((n, i) => data[n] = arr[i]);
  } catch (e) {
    document.body.insertAdjacentHTML("afterbegin",
      '<div style="padding:16px 24px;background:#fee2e2;color:#991b1b;font-size:14px">' +
      '数据加载失败：请用本地服务器打开（在 site 目录运行 python -m http.server 8000，再访问 http://localhost:8000）。' +
      '</div>');
    throw e;
  }

  renderKPI(data.kpi);
  renderModel();
  renderStages(data["adv_delivery_stages"]);
  renderCharts(data);
  initNav();
}

function renderKPI(k) {
  const cards = [
    ["GMV", (k.gmv / 1e8).toFixed(2), "亿元 · 商品成交额"],
    ["订单数", (k.orders / 1e4).toFixed(1), "万单 · 已送达"],
    ["客户数", (k.customers / 1e4).toFixed(1), "万人 · unique_id"],
    ["客单价", Number(k.aov).toFixed(2), "元 / 单"],
    ["取消率", (k.cancel_rate * 100).toFixed(2) + "%", "取消订单占比"],
    ["延迟率", (k.late_rate * 100).toFixed(2) + "%", "送达晚于预计"],
    ["平均配送", Number(k.avg_delivery_days).toFixed(2), "天"],
    ["平均评分", Number(k.avg_review).toFixed(2), "分 · 1–5 星"]
  ];
  document.getElementById("kpi-grid").innerHTML = cards.map(c =>
    `<div class="kpi">
       <div class="kpi-label">${c[0]}</div>
       <div class="kpi-value">${c[1]}</div>
       <div class="kpi-note">${c[2]}</div>
     </div>`).join("");
}

function renderModel() {
  const tables = [
    ["customers", "1,000,000", "订单级客户快照"],
    ["orders", "1,000,000", "订单生命周期"],
    ["order_items", "2,199,819", "订单 × 商品明细"],
    ["products", "2,000", "产品目录"],
    ["sellers", "500", "卖家主数据"],
    ["order_payments", "1,149,371", "支付明细（一单可多笔）"],
    ["order_reviews", "933,748", "评价（一单一条）"],
    ["geolocation", "11,500", "ZIP 地理坐标"],
    ["fact_order_items", "2,054,087", "已送达明细事实表"],
    ["fact_orders", "933,748", "已送达订单事实表"]
  ];
  document.getElementById("model-grid").innerHTML = tables.map(t =>
    `<div class="model-card ${t[0].startsWith("fact") ? "fact" : ""}">
       <div class="name">${t[0]}</div>
       <div class="rows">${t[1]} 行</div>
       <div class="desc">${t[2]}</div>
     </div>`).join("");
}

function renderStages(s) {
  const el1 = document.getElementById("stageApprove");
  const el2 = document.getElementById("stageCarrier");
  const el3 = document.getElementById("stageTransport");
  if (el1) el1.textContent = `${Number(s.approve_days).toFixed(2)} 天`;
  if (el2) el2.textContent = `${Number(s.carrier_days).toFixed(2)} 天`;
  if (el3) el3.textContent = `${Number(s.transport_days).toFixed(2)} 天`;
}

function renderCharts(d) {
  // 1. 订单状态
  chart("chartStatus", {
    color: ["#4E79A7", "#E15759"],
    tooltip: { trigger: "item", formatter: p => `${p.name}<br/>${fmt(p.value)} 单（${p.percent}%）` },
    legend: { bottom: 0, textStyle: { fontSize: 12 } },
    series: [{
      type: "pie", radius: ["48%", "72%"], center: ["50%", "46%"],
      label: { formatter: "{b}\n{d}%", fontSize: 12 },
      data: d.status.map(x => ({ name: x.order_status, value: x.orders }))
    }]
  });

  // 2. 总览品类占比
  const cat = [...d.category].sort((a, b) => b.gmv - a.gmv);
  chart("chartOverviewCategory", {
    tooltip: { ...tooltipCommon, valueFormatter: v => Number(v).toFixed(2) + " 亿元" },
    grid: { left: 10, right: 30, top: 14, bottom: 10, containLabel: true },
    xAxis: { type: "value", ...axisCommon },
    yAxis: { type: "category", data: cat.map(x => x.category).reverse(), ...axisCommon, axisLabel: { interval: 0, color: "#64748b", fontSize: 11 } },
    series: [{
      type: "bar", barWidth: 16,
      data: cat.map(x => ({ value: x.gmv / 1e8, itemStyle: { color: CATEGORY_COLORS[x.category] || "#4E79A7" } })).reverse(),
      itemStyle: { borderRadius: [0, 5, 5, 0] },
      label: { show: true, position: "right", formatter: p => Number(p.value).toFixed(1) }
    }]
  });

  // 3. 月度趋势
  const months = d.monthly.map(x => x.purchase_month);
  chart("chartMonthly", {
    color: ["#2f6fb3", "#e15759"],
    tooltip: tooltipCommon,
    legend: { top: 0, textStyle: { fontSize: 12 } },
    grid: { left: 55, right: 60, top: 58, bottom: 40, containLabel: true },
    xAxis: { type: "category", data: months, ...axisCommon, axisLabel: { color: "#64748b", fontSize: 10, interval: (i, v) => String(v).endsWith("-01") } },
    yAxis: [
      { type: "value", name: "GMV（亿元）", ...axisCommon },
      { type: "value", name: "订单数（万单）", ...axisCommon, splitLine: { show: false } }
    ],
    series: [
      { name: "GMV（亿元）", type: "line", smooth: true, symbol: "none", lineStyle: { width: 2.2 }, data: d.monthly.map(x => (x.gmv / 1e8).toFixed(3)), yAxisIndex: 0 },
      { name: "订单数（万单）", type: "line", smooth: true, symbol: "none", lineStyle: { width: 1.6, type: "dashed" }, data: d.monthly.map(x => (x.orders / 1e4).toFixed(2)), yAxisIndex: 1 }
    ]
  });

  // 4. 年度 GMV
  chart("chartYearly", {
    tooltip: tooltipCommon,
    legend: { top: 0, textStyle: { fontSize: 12 } },
    grid: { left: 55, right: 60, top: 64, bottom: 40, containLabel: true },
    xAxis: { type: "category", data: d.yearly.map(x => x.year), ...axisCommon, axisLabel: { interval: 0, color: "#64748b", fontSize: 11 } },
    yAxis: [
      { type: "value", name: "GMV（亿元）", ...axisCommon },
      { type: "value", name: "客单价（元）", ...axisCommon, min: 900, max: 1020, splitLine: { show: false } }
    ],
    series: [
      {
        name: "GMV（亿元）", type: "bar", barWidth: 30,
        data: d.yearly.map(x => (x.gmv / 1e8).toFixed(2)),
        itemStyle: { color: p => PALETTE[p.dataIndex % PALETTE.length], borderRadius: [5, 5, 0, 0] },
        label: { show: true, position: "top", fontSize: 10 }
      },
      { name: "客单价（元）", type: "line", yAxisIndex: 1, symbol: "circle", symbolSize: 6, data: d.yearly.map(x => x.aov), lineStyle: { color: "#333", width: 1.6 }, itemStyle: { color: "#333" } }
    ]
  });

  // 5. 品类 Pareto
  chart("chartCategory", {
    tooltip: tooltipCommon,
    legend: { top: 0, textStyle: { fontSize: 12 } },
    grid: { left: 55, right: 60, top: 64, bottom: 85, containLabel: true },
    xAxis: { type: "category", data: cat.map(x => x.category), ...axisCommon, axisLabel: { interval: 0, fontSize: 10, rotate: 25, color: "#64748b" } },
    yAxis: [
      { type: "value", name: "GMV（亿元）", ...axisCommon },
      { type: "value", name: "累计占比（%）", max: 100, ...axisCommon, splitLine: { show: false } }
    ],
    series: [
      {
        name: "GMV（亿元）", type: "bar", barWidth: 28,
        data: cat.map(x => ({ value: (x.gmv / 1e8).toFixed(2), itemStyle: { color: CATEGORY_COLORS[x.category] || "#4E79A7" } })),
        itemStyle: { borderRadius: [5, 5, 0, 0] },
        label: { show: true, position: "top", fontSize: 10 }
      },
      { name: "累计占比（%）", type: "line", yAxisIndex: 1, symbol: "circle", symbolSize: 6, data: cat.map(x => (x.cum_share * 100).toFixed(1)), lineStyle: { color: "#333", width: 1.6 }, itemStyle: { color: "#333" } }
    ]
  });

  // 6. 品类毛利率
  const mg = [...d.margin].sort((a, b) => b.margin_rate - a.margin_rate);
  chart("chartMargin", {
    tooltip: { ...tooltipCommon, valueFormatter: v => Number(v).toFixed(1) + "%" },
    grid: { left: 50, right: 24, top: 46, bottom: 85, containLabel: true },
    xAxis: { type: "category", data: mg.map(x => x.category), ...axisCommon, axisLabel: { interval: 0, fontSize: 10, rotate: 25, color: "#64748b" } },
    yAxis: { type: "value", name: "毛利率（%）", ...axisCommon },
    series: [{
      type: "bar", barWidth: 28,
      data: mg.map(x => ({ value: (x.margin_rate * 100).toFixed(1), itemStyle: { color: CATEGORY_COLORS[x.category] || "#4E79A7" } })),
      itemStyle: { borderRadius: [5, 5, 0, 0] },
      label: { show: true, position: "top", formatter: "{c}%", fontSize: 10 }
    }]
  });

  // 7. 品牌 Top10
  const br = [...d.brand].sort((a, b) => b.gmv - a.gmv).slice(0, 10).reverse();
  chart("chartBrand", {
    tooltip: { ...tooltipCommon, valueFormatter: v => Number(v).toFixed(3) + " 亿元" },
    grid: { left: 74, right: 55, top: 14, bottom: 20, containLabel: true },
    xAxis: { type: "value", ...axisCommon },
    yAxis: { type: "category", data: br.map(x => x.brand), ...axisCommon, axisLabel: { interval: 0, fontSize: 11, color: "#64748b" } },
    series: [{
      type: "bar", barWidth: 16,
      data: br.map(x => (x.gmv / 1e8).toFixed(3)),
      itemStyle: { color: p => PALETTE[p.dataIndex % PALETTE.length], borderRadius: [0, 5, 5, 0] },
      label: { show: true, position: "right", formatter: p => Number(p.value).toFixed(2), fontSize: 10 }
    }]
  });

  // 8. 商品 Top10
  const pr = [...d.top_products].sort((a, b) => b.gmv - a.gmv).slice(0, 10).reverse();
  chart("chartProducts", {
    tooltip: { ...tooltipCommon, valueFormatter: v => Number(v).toFixed(0) + " 万元" },
    grid: { left: 10, right: 55, top: 10, bottom: 20, containLabel: true },
    xAxis: { type: "value", ...axisCommon },
    yAxis: { type: "category", data: pr.map(x => x.product_name.length > 26 ? x.product_name.slice(0, 26) + "…" : x.product_name), ...axisCommon, axisLabel: { interval: 0, fontSize: 10, color: "#64748b" } },
    series: [{
      type: "bar", barWidth: 15,
      data: pr.map(x => (x.gmv / 1e4).toFixed(0)),
      itemStyle: { color: p => PALETTE[p.dataIndex % PALETTE.length], borderRadius: [0, 5, 5, 0] },
      label: { show: true, position: "right", formatter: p => Number(p.value).toFixed(0), fontSize: 10 }
    }]
  });

  // 9. 价格带
  chart("chartPriceBand", {
    tooltip: tooltipCommon,
    legend: { top: 0, textStyle: { fontSize: 12 } },
    grid: { left: 55, right: 55, top: 64, bottom: 55, containLabel: true },
    xAxis: { type: "category", data: d.price_band.map(x => x.band), ...axisCommon, axisLabel: { interval: 0, fontSize: 10, rotate: 15, color: "#64748b" } },
    yAxis: [
      { type: "value", name: "明细数（万条）", ...axisCommon },
      { type: "value", name: "GMV 占比（%）", ...axisCommon, splitLine: { show: false } }
    ],
    series: [
      {
        name: "明细数（万条）", type: "bar", barWidth: 28,
        data: d.price_band.map(x => (x.items / 1e4).toFixed(1)),
        itemStyle: { color: p => PALETTE[p.dataIndex % PALETTE.length], borderRadius: [5, 5, 0, 0] },
        label: { show: true, position: "top", formatter: "{c}", fontSize: 10 }
      },
      { name: "GMV 占比（%）", type: "line", yAxisIndex: 1, symbol: "circle", symbolSize: 6, data: d.price_band.map(x => (x.gmv_share * 100).toFixed(1)), lineStyle: { color: "#333", width: 1.6 }, itemStyle: { color: "#333" } }
    ]
  });

  // 10. RFM 分层
  const rfm = [...d.adv_rfm].sort((a, b) => b.customers - a.customers);
  chart("chartRfm", {
    tooltip: { ...tooltipCommon, valueFormatter: v => fmt(v) + " 人" },
    grid: { left: 60, right: 20, top: 48, bottom: 90, containLabel: true },
    xAxis: { type: "category", data: rfm.map(x => x.segment), ...axisCommon, axisLabel: { interval: 0, fontSize: 10, rotate: 25, color: "#64748b" } },
    yAxis: { type: "value", name: "客户数", ...axisCommon },
    series: [{
      type: "bar", barWidth: 26,
      data: rfm.map(x => ({ value: x.customers, itemStyle: { color: RFM_COLORS[x.segment] || "#94a3b8" } })),
      itemStyle: { borderRadius: [5, 5, 0, 0] },
      label: { show: true, position: "top", formatter: p => fmt(p.value), fontSize: 10 }
    }]
  });

  // 11. 下单次数
  chart("chartFreq", {
    tooltip: { ...tooltipCommon, valueFormatter: v => fmt(v) + " 人" },
    grid: { left: 60, right: 20, top: 48, bottom: 40, containLabel: true },
    xAxis: { type: "category", data: d.adv_order_freq.map(x => x.orders), ...axisCommon, axisLabel: { interval: 0, fontSize: 9, color: "#64748b" }, name: "下单次数" },
    yAxis: { type: "value", name: "客户数", ...axisCommon },
    series: [{
      type: "bar", barWidth: 18,
      data: d.adv_order_freq.map(x => ({ value: x.customers, itemStyle: { color: freqColor(Number(x.orders)) } })),
      itemStyle: { borderRadius: [4, 4, 0, 0] }
    }]
  });

  // 12. 卖家 Top10
  const se = [...d.adv_sellers].sort((a, b) => b.gmv - a.gmv).slice(0, 10).reverse();
  chart("chartSellers", {
    tooltip: { ...tooltipCommon, valueFormatter: v => Number(v).toFixed(1) + " 万元" },
    grid: { left: 10, right: 60, top: 12, bottom: 20, containLabel: true },
    xAxis: { type: "value", ...axisCommon },
    yAxis: { type: "category", data: se.map(x => x.seller_company_name.length > 24 ? x.seller_company_name.slice(0, 24) + "…" : x.seller_company_name), ...axisCommon, axisLabel: { interval: 0, fontSize: 11, color: "#64748b" } },
    series: [{
      type: "bar", barWidth: 16,
      data: se.map(x => (x.gmv / 1e4).toFixed(1)),
      itemStyle: { color: p => PALETTE[p.dataIndex % PALETTE.length], borderRadius: [0, 5, 5, 0] },
      label: { show: true, position: "right", formatter: p => Number(p.value).toFixed(1), fontSize: 10 }
    }]
  });

  // 13. 州销售
  const geo = [...d.adv_geo].sort((a, b) => b.gmv - a.gmv);
  chart("chartGeo", {
    tooltip: tooltipCommon,
    legend: { top: 0, textStyle: { fontSize: 12 } },
    grid: { left: 55, right: 55, top: 64, bottom: 40, containLabel: true },
    xAxis: { type: "category", data: geo.map(x => x.state), ...axisCommon, axisLabel: { interval: 0, color: "#64748b", fontSize: 11 } },
    yAxis: [
      { type: "value", name: "GMV（亿元）", ...axisCommon },
      { type: "value", name: "延迟率（%）", ...axisCommon, min: 0, max: 15, splitLine: { show: false } }
    ],
    series: [
      {
        name: "GMV（亿元）", type: "bar", barWidth: 28,
        data: geo.map(x => (x.gmv / 1e8).toFixed(2)),
        itemStyle: { color: p => PALETTE[p.dataIndex % PALETTE.length], borderRadius: [5, 5, 0, 0] },
        label: { show: true, position: "top", fontSize: 10 }
      },
      { name: "延迟率（%）", type: "line", yAxisIndex: 1, symbol: "circle", symbolSize: 6, data: geo.map(x => (x.late_rate * 100).toFixed(1)), lineStyle: { color: "#333", width: 1.5 }, itemStyle: { color: "#333" } }
    ]
  });

  // 14. 支付方式
  chart("chartPayment", {
    tooltip: { ...tooltipCommon, valueFormatter: v => Number(v).toFixed(2) + " 亿元" },
    grid: { left: 50, right: 24, top: 46, bottom: 85, containLabel: true },
    xAxis: { type: "category", data: d.adv_payment.map(x => x.payment_type), ...axisCommon, axisLabel: { interval: 0, fontSize: 10, rotate: 20, color: "#64748b" } },
    yAxis: { type: "value", name: "支付金额（亿元）", ...axisCommon },
    series: [{
      type: "bar", barWidth: 26,
      data: d.adv_payment.map(x => (x.amount / 1e8).toFixed(2)),
      itemStyle: { color: p => PALETTE[p.dataIndex % PALETTE.length], borderRadius: [5, 5, 0, 0] },
      label: { show: true, position: "top", fontSize: 10 }
    }]
  });

  // 15. 分期分布（仅信用卡 / 借记卡）
  const instCard = d.adv_installments_card;
  const instList = [...new Set(instCard.map(x => Number(x.installments)))].sort((a, b) => a - b);
  const ccData = instList.map(i => {
    const r = instCard.find(x => Number(x.installments) === i && x.payment_type === "credit_card");
    return r ? r.payments : 0;
  });
  const dcData = instList.map(i => {
    const r = instCard.find(x => Number(x.installments) === i && x.payment_type === "debit_card");
    return r ? r.payments : 0;
  });
  chart("chartInstallments", {
    color: ["#4E79A7", "#F28E2B"],
    tooltip: tooltipCommon,
    legend: { top: 0, textStyle: { fontSize: 12 } },
    grid: { left: 65, right: 20, top: 60, bottom: 45, containLabel: true },
    xAxis: { type: "category", data: instList.map(String), ...axisCommon, axisLabel: { interval: 0, fontSize: 11, color: "#64748b" }, name: "分期数" },
    yAxis: { type: "value", name: "支付笔数", ...axisCommon },
    series: [
      { name: "credit_card", type: "bar", barWidth: 14, data: ccData, itemStyle: { borderRadius: [4, 4, 0, 0] } },
      { name: "debit_card", type: "bar", barWidth: 14, data: dcData, itemStyle: { borderRadius: [4, 4, 0, 0] } }
    ]
  });

  // 16. 配送天数
  chart("chartDelivery", {
    tooltip: { ...tooltipCommon, valueFormatter: v => fmt(v) + " 单" },
    grid: { left: 60, right: 20, top: 48, bottom: 40, containLabel: true },
    xAxis: { type: "category", data: d.adv_delivery_buckets.map(x => x.bucket), ...axisCommon, axisLabel: { interval: 0, fontSize: 11, color: "#64748b" } },
    yAxis: { type: "value", name: "订单数", ...axisCommon },
    series: [{
      type: "bar", barWidth: 26,
      data: d.adv_delivery_buckets.map(x => x.orders),
      itemStyle: { color: p => PALETTE[p.dataIndex % PALETTE.length], borderRadius: [5, 5, 0, 0] },
      label: { show: true, position: "top", formatter: p => fmt(p.value), fontSize: 10 }
    }]
  });

  // 17. 延迟占比
  chart("chartLate", {
    color: ["#E15759", "#4E79A7"],
    tooltip: { trigger: "item", formatter: p => `${p.name}<br/>${fmt(p.value)} 单（${p.percent}%）` },
    legend: { bottom: 0, textStyle: { fontSize: 12 } },
    series: [{
      type: "pie", radius: ["48%", "72%"], center: ["50%", "46%"],
      label: { formatter: "{b}\n{d}%", fontSize: 12 },
      data: [
        { name: "延迟", value: d.adv_late.late_orders },
        { name: "按时", value: d.adv_late.ontime_orders }
      ]
    }]
  });

  // 18. 评分分布
  chart("chartScores", {
    tooltip: { ...tooltipCommon, valueFormatter: v => fmt(v) + " 条" },
    grid: { left: 60, right: 20, top: 48, bottom: 40, containLabel: true },
    xAxis: { type: "category", data: d.adv_review_scores.map(x => x.review_score), ...axisCommon, axisLabel: { interval: 0, fontSize: 11, color: "#64748b" }, name: "评分" },
    yAxis: { type: "value", name: "评价数", ...axisCommon },
    series: [{
      type: "bar", barWidth: 26,
      data: d.adv_review_scores.map(x => x.reviews),
      itemStyle: { color: p => PALETTE[p.dataIndex % PALETTE.length], borderRadius: [5, 5, 0, 0] },
      label: { show: true, position: "top", formatter: p => fmt(p.value), fontSize: 10 }
    }]
  });

  // 19. 延迟 vs 评分
  const lr = [...d.adv_late_review].sort((a, b) => a.is_late - b.is_late);
  chart("chartLateScore", {
    tooltip: { ...tooltipCommon, valueFormatter: v => Number(v).toFixed(2) + " 分" },
    grid: { left: 50, right: 20, top: 48, bottom: 40, containLabel: true },
    xAxis: { type: "category", data: lr.map(x => Number(x.is_late) === 1 ? "延迟送达" : "按时送达"), ...axisCommon, axisLabel: { interval: 0, fontSize: 12, color: "#64748b" } },
    yAxis: { type: "value", name: "平均评分", min: 0, max: 5, ...axisCommon },
    series: [{
      type: "bar", barWidth: 40,
      data: lr.map(x => x.avg_score),
      itemStyle: { color: p => ["#4E79A7", "#E15759"][p.dataIndex % 2], borderRadius: [6, 6, 0, 0] },
      label: { show: true, position: "top", formatter: p => Number(p.value).toFixed(2), fontSize: 12, fontWeight: 600 }
    }]
  });
}

function initNav() {
  const links = [...document.querySelectorAll(".nav a")];
  const sections = links.map(a => document.querySelector(a.getAttribute("href"))).filter(Boolean);
  const setActive = id => links.forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#" + id));
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) setActive(e.target.id); });
  }, { rootMargin: "-35% 0px -60% 0px", threshold: 0 });
  sections.forEach(s => obs.observe(s));
  links.forEach(a => a.addEventListener("click", () => setActive(a.getAttribute("href").slice(1))));
}

window.addEventListener("resize", () => charts.forEach(c => c.resize()));
main();
