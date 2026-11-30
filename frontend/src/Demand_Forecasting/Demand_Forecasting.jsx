import React, { useEffect, useMemo, useRef, useState } from "react";
import Chart from "chart.js/auto";
import {
  Cpu,
  RotateCcw,
  ShoppingCart,
  SlidersHorizontal,
} from "lucide-react";

const API_BASE_URL = "http://127.0.0.1:8000";

const DEFAULT_ADJ_PCT = 0;
const DEFAULT_SAFETY_FACTOR = 1.5;

const FALLBACK_RAW_ITEMS = [
  {
    id: "ITM10149",
    category: "Pharma",
    zone: "Zone A",
    daily_demand: 28.57,
    demand_std_dev: 9.08,
    item_popularity_score: 0.85,
    stock_level: 115,
    reorder_point: 120,
    lead_time_days: 7,
    holding_cost_per_unit_day: 0.45,
    unit_price: 100,
    cluster: 1,
    baseForecast7d: 210.53,
    defaultAdjPct: DEFAULT_ADJ_PCT,
    defaultSafetyFactor: DEFAULT_SAFETY_FACTOR,
  },
  {
    id: "ITM10000",
    category: "Electronics",
    zone: "Zone A",
    daily_demand: 24.0,
    demand_std_dev: 9.51,
    item_popularity_score: 0.82,
    stock_level: 85,
    reorder_point: 90,
    lead_time_days: 3,
    holding_cost_per_unit_day: 0.4,
    unit_price: 120,
    cluster: 1,
    baseForecast7d: 182.27,
    defaultAdjPct: DEFAULT_ADJ_PCT,
    defaultSafetyFactor: DEFAULT_SAFETY_FACTOR,
  },
  {
    id: "ITM10042",
    category: "Electronics",
    zone: "Zone B",
    daily_demand: 32.5,
    demand_std_dev: 11.2,
    item_popularity_score: 0.88,
    stock_level: 140,
    reorder_point: 110,
    lead_time_days: 4,
    holding_cost_per_unit_day: 0.45,
    unit_price: 95,
    cluster: 2,
    baseForecast7d: 227.5,
    defaultAdjPct: DEFAULT_ADJ_PCT,
    defaultSafetyFactor: DEFAULT_SAFETY_FACTOR,
  },
  {
    id: "ITM10205",
    category: "Pharma",
    zone: "Zone B",
    daily_demand: 36.0,
    demand_std_dev: 8.4,
    item_popularity_score: 0.9,
    stock_level: 95,
    reorder_point: 130,
    lead_time_days: 5,
    holding_cost_per_unit_day: 0.5,
    unit_price: 140,
    cluster: 2,
    baseForecast7d: 252.0,
    defaultAdjPct: DEFAULT_ADJ_PCT,
    defaultSafetyFactor: DEFAULT_SAFETY_FACTOR,
  },
  {
    id: "ITM10311",
    category: "Logistics",
    zone: "Zone A",
    daily_demand: 41.0,
    demand_std_dev: 10.5,
    item_popularity_score: 0.84,
    stock_level: 120,
    reorder_point: 140,
    lead_time_days: 4,
    holding_cost_per_unit_day: 0.3,
    unit_price: 75,
    cluster: 2,
    baseForecast7d: 287.0,
    defaultAdjPct: DEFAULT_ADJ_PCT,
    defaultSafetyFactor: DEFAULT_SAFETY_FACTOR,
  },
  {
    id: "ITM10088",
    category: "Logistics",
    zone: "Zone C",
    daily_demand: 19.0,
    demand_std_dev: 5.4,
    item_popularity_score: 0.65,
    stock_level: 210,
    reorder_point: 75,
    lead_time_days: 2,
    holding_cost_per_unit_day: 0.25,
    unit_price: 60,
    cluster: 0,
    baseForecast7d: 133.0,
    defaultAdjPct: DEFAULT_ADJ_PCT,
    defaultSafetyFactor: DEFAULT_SAFETY_FACTOR,
  },
];

const SCENARIO_PRESETS = {
  danger: {
    stock_level: 115,
    baseForecast7d: 210.53,
    demand_std_dev: 9.08,
    lead_time_days: 7,
    adjustmentPct: DEFAULT_ADJ_PCT,
    safetyFactor: DEFAULT_SAFETY_FACTOR,
  },
  caution: {
    stock_level: 185,
    baseForecast7d: 180.95,
    demand_std_dev: 8.5,
    lead_time_days: 5,
    adjustmentPct: DEFAULT_ADJ_PCT,
    safetyFactor: DEFAULT_SAFETY_FACTOR,
  },
  optimal: {
    stock_level: 320,
    baseForecast7d: 160.0,
    demand_std_dev: 6.0,
    lead_time_days: 3,
    adjustmentPct: DEFAULT_ADJ_PCT,
    safetyFactor: DEFAULT_SAFETY_FACTOR,
  },
};

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const roundStep = (v, step) => {
  const f = 1 / step;
  return Math.round(v * f) / f;
};

const calcOrderQtyFromValues = (stock, forecast7d, safetyStock) =>
  Math.max(
    0,
    Math.round((Number(forecast7d) || 0) + (Number(safetyStock) || 0) - (Number(stock) || 0))
  );

const computePriorityOrderQty = (item) => {
  if (item.priorityOrderQty !== undefined && item.priorityOrderQty !== null) {
    return Math.max(0, Math.round(Number(item.priorityOrderQty) || 0));
  }
  const adjPct =
    item.defaultAdjPct !== undefined && item.defaultAdjPct !== null
      ? Number(item.defaultAdjPct)
      : DEFAULT_ADJ_PCT;
  const sf =
    item.defaultSafetyFactor !== undefined && item.defaultSafetyFactor !== null
      ? Number(item.defaultSafetyFactor)
      : DEFAULT_SAFETY_FACTOR;
  const adj7d = (Number(item.baseForecast7d) || 0) * (1 + adjPct / 100);
  const safeStock = (Number(item.demand_std_dev) || 0) * sf;
  return calcOrderQtyFromValues(item.stock_level, adj7d, safeStock);
};

const RANKED_FALLBACK_ITEMS = [...FALLBACK_RAW_ITEMS]
  .map((item) => ({
    ...item,
    priorityOrderQty: computePriorityOrderQty(item),
  }))
  .sort((a, b) => b.priorityOrderQty - a.priorityOrderQty)
  .map((item, idx) => ({
    ...item,
    priorityRank: idx + 1,
  }));

const styles = {
  wrapper: {
    display: "flex",
    flexDirection: "column",
    gap: "18px",
    color: "#f1f5f9",
    textAlign: "left",
  },
  topPanel: {
    backgroundColor: "#09111e",
    border: "1px solid #17253b",
    borderRadius: "14px",
    padding: "20px 24px",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
  topHeaderRow: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "14px",
  },
  eyebrow: {
    fontSize: "11px",
    fontWeight: 700,
    letterSpacing: "0.08em",
    color: "#38bdf8",
  },
  mainTitle: {
    margin: "4px 0 0",
    fontSize: "22px",
    fontWeight: 700,
    color: "#ffffff",
  },
  rightControls: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
  },
  controlLabel: {
    fontSize: "12px",
    color: "#94a3b8",
  },
  selectBox: {
    backgroundColor: "#0f172a",
    color: "#f8fafc",
    border: "1px solid #293b55",
    borderRadius: "8px",
    padding: "9px 12px",
    fontSize: "13px",
    fontWeight: 600,
    cursor: "pointer",
  },
  top10ToggleBtn: (active) => ({
    backgroundColor: active ? "rgba(16, 185, 129, 0.18)" : "#0f192b",
    color: active ? "#34d399" : "#cbd5e1",
    border: active ? "1px solid rgba(52, 211, 153, 0.55)" : "1px solid #293b55",
    borderRadius: "8px",
    padding: "9px 12px",
    fontSize: "12px",
    fontWeight: 700,
    cursor: "pointer",
  }),
  baseApplyBtn: {
    backgroundColor: "#0f192b",
    color: "#e2e8f0",
    border: "1px solid #293b55",
    borderRadius: "8px",
    padding: "9px 12px",
    fontSize: "12px",
    fontWeight: 700,
    cursor: "pointer",
  },
  heroBanner: {
    background:
      "linear-gradient(90deg, rgba(16, 185, 129, 0.14) 0%, rgba(15, 23, 42, 0.9) 65%)",
    border: "1px solid rgba(16, 185, 129, 0.35)",
    borderRadius: "12px",
    padding: "16px 20px",
    display: "flex",
    flexDirection: "column",
    gap: "12px",
  },
  heroTopRow: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "14px",
  },
  heroLeft: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
  },
  chipIconBox: {
    width: "44px",
    height: "44px",
    borderRadius: "10px",
    backgroundColor: "rgba(16, 185, 129, 0.16)",
    border: "1px solid rgba(16, 185, 129, 0.35)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#34d399",
    flexShrink: 0,
  },
  heroTagLine: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "12px",
    fontWeight: 600,
    color: "#6ee7b7",
    flexWrap: "wrap",
  },
  riskBadgeDanger: {
    backgroundColor: "rgba(239, 68, 68, 0.2)",
    color: "#f87171",
    border: "1px solid rgba(239, 68, 68, 0.45)",
    borderRadius: "6px",
    padding: "1px 7px",
    fontSize: "11px",
    fontWeight: 700,
  },
  riskBadgeCaution: {
    backgroundColor: "rgba(245, 158, 11, 0.2)",
    color: "#fbbf24",
    border: "1px solid rgba(245, 158, 11, 0.45)",
    borderRadius: "6px",
    padding: "1px 7px",
    fontSize: "11px",
    fontWeight: 700,
  },
  riskBadgeSafe: {
    backgroundColor: "rgba(16, 185, 129, 0.2)",
    color: "#34d399",
    border: "1px solid rgba(16, 185, 129, 0.45)",
    borderRadius: "6px",
    padding: "1px 7px",
    fontSize: "11px",
    fontWeight: 700,
  },
  heroHeadline: {
    margin: "4px 0 0",
    fontSize: "23px",
    fontWeight: 800,
    color: "#ffffff",
  },
  heroMetricGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(4, minmax(106px, 1fr))",
    gap: "8px",
    flex: "1 1 420px",
    maxWidth: "620px",
  },
  heroMetricCard: {
    backgroundColor: "rgba(2, 6, 23, 0.65)",
    border: "1px solid rgba(148, 163, 184, 0.18)",
    borderRadius: "8px",
    padding: "8px 11px",
  },
  heroMetricLabel: {
    fontSize: "11px",
    color: "#94a3b8",
  },
  heroMetricValue: {
    fontSize: "14px",
    fontWeight: 700,
    color: "#f8fafc",
    marginTop: "2px",
  },
  heroWarningBar: {
    backgroundColor: "rgba(2, 6, 23, 0.55)",
    border: "1px solid rgba(148, 163, 184, 0.16)",
    borderRadius: "8px",
    padding: "9px 14px",
    fontSize: "12px",
    color: "#e2e8f0",
  },
  middleGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
    gap: "18px",
    alignItems: "stretch",
  },
  leftPanel: {
    backgroundColor: "#09111e",
    border: "1px solid #17253b",
    borderRadius: "14px",
    padding: "20px",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
  },
  panelHeader: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
  },
  panelTitle: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    margin: 0,
    fontSize: "16px",
    fontWeight: 700,
    color: "#ffffff",
  },
  presetBtnGroup: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    flexWrap: "wrap",
  },
  btnDanger: {
    backgroundColor: "rgba(127, 29, 29, 0.45)",
    color: "#fca5a5",
    border: "1px solid rgba(248, 113, 113, 0.4)",
    borderRadius: "6px",
    padding: "5px 9px",
    fontSize: "11px",
    fontWeight: 700,
    cursor: "pointer",
  },
  btnCaution: {
    backgroundColor: "rgba(120, 53, 15, 0.45)",
    color: "#fcd34d",
    border: "1px solid rgba(251, 191, 36, 0.4)",
    borderRadius: "6px",
    padding: "5px 9px",
    fontSize: "11px",
    fontWeight: 700,
    cursor: "pointer",
  },
  btnOptimal: {
    backgroundColor: "rgba(6, 78, 59, 0.55)",
    color: "#6ee7b7",
    border: "1px solid rgba(52, 211, 153, 0.4)",
    borderRadius: "6px",
    padding: "5px 9px",
    fontSize: "11px",
    fontWeight: 700,
    cursor: "pointer",
  },
  btnReset: {
    backgroundColor: "#1e293b",
    color: "#cbd5e1",
    border: "1px solid #334155",
    borderRadius: "6px",
    padding: "5px 9px",
    fontSize: "11px",
    fontWeight: 700,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
  },
  fiveInputGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
    gap: "8px",
  },
  miniInputLabel: {
    display: "block",
    fontSize: "11px",
    color: "#94a3b8",
    marginBottom: "6px",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  miniInput: {
    width: "100%",
    boxSizing: "border-box",
    padding: "8px 8px",
    borderRadius: "8px",
    border: "1px solid #263852",
    backgroundColor: "#0f192b",
    color: "#f8fafc",
    fontSize: "13px",
    fontWeight: 700,
  },
  miniInputHighlight: {
    width: "100%",
    boxSizing: "border-box",
    padding: "8px 8px",
    borderRadius: "8px",
    border: "1px solid #34d399",
    backgroundColor: "#0b1d26",
    color: "#34d399",
    fontSize: "13px",
    fontWeight: 700,
  },
  miniInputBlue: {
    width: "100%",
    boxSizing: "border-box",
    padding: "8px 8px",
    borderRadius: "8px",
    border: "1px solid #3b82f6",
    backgroundColor: "#0c182e",
    color: "#60a5fa",
    fontSize: "13px",
    fontWeight: 700,
  },
  sliderCard: {
    backgroundColor: "#0f192b",
    border: "1px solid #1e2f4a",
    borderRadius: "12px",
    padding: "15px 16px",
  },
  sliderTopRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: "10px",
  },
  sliderLabel: {
    fontSize: "14px",
    fontWeight: 700,
    color: "#f8fafc",
  },
  badgeGreen: {
    backgroundColor: "rgba(16, 185, 129, 0.16)",
    color: "#34d399",
    border: "1px solid rgba(16, 185, 129, 0.35)",
    borderRadius: "6px",
    padding: "3px 9px",
    fontSize: "12px",
    fontWeight: 700,
  },
  badgeBlue: {
    backgroundColor: "rgba(59, 130, 246, 0.18)",
    color: "#60a5fa",
    border: "1px solid rgba(59, 130, 246, 0.38)",
    borderRadius: "6px",
    padding: "3px 9px",
    fontSize: "12px",
    fontWeight: 700,
  },
  rangeInput: {
    width: "100%",
    accentColor: "#10b981",
    cursor: "pointer",
  },
  sliderTicks: {
    display: "flex",
    justifyContent: "space-between",
    marginTop: "6px",
    fontSize: "11px",
    color: "#64748b",
  },
  rightColumn: {
    display: "flex",
    flexDirection: "column",
    gap: "18px",
  },
  orderCard: {
    background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
    border: "1px solid rgba(52, 211, 153, 0.45)",
    borderRadius: "14px",
    padding: "20px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },
  orderHeaderRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    flexWrap: "wrap",
  },
  orderTag: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(2, 6, 23, 0.25)",
    color: "#ecfdf5",
    fontSize: "11px",
    fontWeight: 700,
    letterSpacing: "0.06em",
    padding: "4px 10px",
    borderRadius: "6px",
  },
  deltaBadge: (tone) => ({
    backgroundColor: "rgba(2, 6, 23, 0.35)",
    color:
      tone === "up"
        ? "#fde68a"
        : tone === "down"
        ? "#a7f3d0"
        : "#e2e8f0",
    border: "1px solid rgba(255, 255, 255, 0.22)",
    borderRadius: "6px",
    padding: "3px 9px",
    fontSize: "11px",
    fontWeight: 700,
  }),
  orderTitle: {
    fontSize: "14px",
    fontWeight: 600,
    color: "#d1fae5",
  },
  orderQtyRow: {
    display: "flex",
    alignItems: "baseline",
    gap: "6px",
  },
  orderQtyNum: {
    fontSize: "38px",
    fontWeight: 800,
    color: "#ffffff",
    lineHeight: 1.05,
  },
  orderQtyUnit: {
    fontSize: "16px",
    fontWeight: 600,
    color: "#d1fae5",
  },
  orderCostText: {
    fontSize: "13px",
    color: "#a7f3d0",
  },
  orderBtn: {
    marginTop: "4px",
    width: "100%",
    backgroundColor: "#09111e",
    color: "#ffffff",
    border: "1px solid rgba(255, 255, 255, 0.12)",
    borderRadius: "10px",
    padding: "12px 16px",
    fontSize: "14px",
    fontWeight: 700,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    cursor: "pointer",
  },
  chartCard: {
    backgroundColor: "#09111e",
    border: "1px solid #17253b",
    borderRadius: "14px",
    padding: "16px 20px",
    display: "flex",
    flexDirection: "column",
  },
  cardHeaderRow: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    marginBottom: "12px",
  },
  cardTitle: {
    margin: 0,
    fontSize: "15px",
    fontWeight: 700,
    color: "#f1f5f9",
  },
  cardSubNote: {
    fontSize: "12px",
    color: "#94a3b8",
  },
  chartCanvasWrap: {
    position: "relative",
    height: "220px",
    width: "100%",
  },
  lineChartCanvasWrap: {
    position: "relative",
    height: "210px",
    width: "100%",
  },
  fullTableCard: {
    backgroundColor: "#09111e",
    border: "1px solid #17253b",
    borderRadius: "14px",
    padding: "18px 22px",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
  },
  tableScrollWrap: {
    overflowX: "auto",
    border: "1px solid #17253b",
    borderRadius: "10px",
  },
  trendTable: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "13px",
  },
  th: {
    backgroundColor: "#0f192b",
    color: "#94a3b8",
    fontWeight: 700,
    padding: "10px 14px",
    textAlign: "left",
    borderBottom: "1px solid #1e2f4a",
    whiteSpace: "nowrap",
  },
  td: {
    padding: "9px 14px",
    borderBottom: "1px solid rgba(30, 47, 74, 0.55)",
    color: "#e2e8f0",
    whiteSpace: "nowrap",
  },
  pillDanger: {
    display: "inline-block",
    backgroundColor: "rgba(239, 68, 68, 0.18)",
    color: "#f87171",
    border: "1px solid rgba(239, 68, 68, 0.4)",
    borderRadius: "5px",
    padding: "2px 8px",
    fontSize: "11px",
    fontWeight: 700,
  },
  pillCaution: {
    display: "inline-block",
    backgroundColor: "rgba(245, 158, 11, 0.18)",
    color: "#fbbf24",
    border: "1px solid rgba(245, 158, 11, 0.4)",
    borderRadius: "5px",
    padding: "2px 8px",
    fontSize: "11px",
    fontWeight: 700,
  },
  pillSafe: {
    display: "inline-block",
    backgroundColor: "rgba(16, 185, 129, 0.18)",
    color: "#34d399",
    border: "1px solid rgba(16, 185, 129, 0.4)",
    borderRadius: "5px",
    padding: "2px 8px",
    fontSize: "11px",
    fontWeight: 700,
  },
};

export default function DemandForecasting() {
  const [categories, setCategories] = useState([
    "ALL",
    ...Array.from(new Set(RANKED_FALLBACK_ITEMS.map((item) => item.category))),
  ]);
  const [visibleItems, setVisibleItems] = useState(
    RANKED_FALLBACK_ITEMS.slice(0, 10)
  );
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [top10Only, setTop10Only] = useState(true);
  const [dbMessage, setDbMessage] = useState("warehouse_db 확인 중...");

  const initialItem = visibleItems[0] || RANKED_FALLBACK_ITEMS[0];
  const initialForecast = Number(
    (initialItem.baseForecast7d * (1 + DEFAULT_ADJ_PCT / 100)).toFixed(2)
  );
  const initialSafety = Number(
    (initialItem.demand_std_dev * DEFAULT_SAFETY_FACTOR).toFixed(2)
  );

  const [selectedItemId, setSelectedItemId] = useState(initialItem.id);
  const [baseForecast7d, setBaseForecast7d] = useState(initialItem.baseForecast7d);
  const [adjustmentPct, setAdjustmentPct] = useState(DEFAULT_ADJ_PCT);
  const [safetyFactor, setSafetyFactor] = useState(DEFAULT_SAFETY_FACTOR);

  const [stockLevel, setStockLevel] = useState(initialItem.stock_level);
  const [forecastInput7d, setForecastInput7d] = useState(initialForecast);
  const [stdDev, setStdDev] = useState(initialItem.demand_std_dev);
  const [leadTimeDays, setLeadTimeDays] = useState(initialItem.lead_time_days);
  const [safetyStockInput, setSafetyStockInput] = useState(initialSafety);

  const [baselineOrderQty, setBaselineOrderQty] = useState(() =>
    calcOrderQtyFromValues(
      initialItem.stock_level,
      initialForecast,
      initialSafety
    )
  );

  const [orderNotice, setOrderNotice] = useState("");

  const barCanvasRef = useRef(null);
  const lineCanvasRef = useRef(null);

  const selectedItem = useMemo(
    () =>
      visibleItems.find((item) => item.id === selectedItemId) ||
      RANKED_FALLBACK_ITEMS.find((item) => item.id === selectedItemId) ||
      visibleItems[0] ||
      RANKED_FALLBACK_ITEMS[0],
    [selectedItemId, visibleItems]
  );

  const syncFiveFieldsFromParams = (
    nextBase7d,
    nextAdjPct,
    nextSf,
    nextStock,
    nextStd,
    nextLead,
    updateBaseline = true
  ) => {
    const adj7d = Number((nextBase7d * (1 + nextAdjPct / 100)).toFixed(2));
    const safeStockVal = Number((nextStd * nextSf).toFixed(2));
    setStockLevel(nextStock);
    setForecastInput7d(adj7d);
    setStdDev(nextStd);
    setLeadTimeDays(nextLead);
    setSafetyStockInput(safeStockVal);
    if (updateBaseline) {
      setBaselineOrderQty(calcOrderQtyFromValues(nextStock, adj7d, safeStockVal));
    }
  };

  const applyItemDefaults = async (item) => {
    if (!item) return;
    let resolvedBase7d = Number(item.baseForecast7d) || 0;
    const adjPctVal = DEFAULT_ADJ_PCT;
    const sfVal = DEFAULT_SAFETY_FACTOR;
    const stockVal = Number(item.stock_level) || 0;
    const stdVal = Number(item.demand_std_dev) || 0;
    const leadVal = Number(item.lead_time_days) || 3;

    setBaseForecast7d(resolvedBase7d);
    setAdjustmentPct(adjPctVal);
    setSafetyFactor(sfVal);
    syncFiveFieldsFromParams(
      resolvedBase7d,
      adjPctVal,
      sfVal,
      stockVal,
      stdVal,
      leadVal,
      true
    );
    setOrderNotice("");

    try {
      const res = await fetch(`${API_BASE_URL}/api/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          daily_demand: item.daily_demand,
          demand_std_dev: item.demand_std_dev,
          item_popularity_score: item.item_popularity_score,
          stock_level: item.stock_level,
          reorder_point: item.reorder_point,
          lead_time_days: item.lead_time_days,
          holding_cost_per_unit_day: item.holding_cost_per_unit_day,
          unit_price: item.unit_price,
          category: item.category,
          zone: item.zone,
          cluster: item.cluster,
          adjustment_pct: adjPctVal,
          safety_factor: sfVal,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const val = Number(data.forecasted_demand_next_7d);
        if (!Number.isNaN(val) && val > 0) {
          resolvedBase7d = val;
          const nextAdj7d = Number((resolvedBase7d * (1 + adjPctVal / 100)).toFixed(2));
          const nextSafeStock = Number((stdVal * sfVal).toFixed(2));
          setBaseForecast7d(resolvedBase7d);
          setForecastInput7d(nextAdj7d);
          setBaselineOrderQty(
            calcOrderQtyFromValues(stockVal, nextAdj7d, nextSafeStock)
          );
        }
      }
    } catch {
      // 백엔드 /api/predict 미응답 시 DB/기본값 유지
    }
  };

  useEffect(() => {
    let active = true;

    const loadItemsFromDb = async () => {
      const params = new URLSearchParams({
        top_n: top10Only ? "10" : "100",
      });
      if (selectedCategory !== "ALL") {
        params.set("category", selectedCategory);
      }

      try {
        const res = await fetch(`${API_BASE_URL}/api/items?${params.toString()}`);
        if (!res.ok) throw new Error("DB items fetch failed");
        const data = await res.json();
        if (!active) return;

        const dbCategories = Array.isArray(data.categories) ? data.categories : [];
        const dbItems = Array.isArray(data.items)
          ? data.items.map((item, idx) => ({
              ...item,
              priorityOrderQty: computePriorityOrderQty(item),
              priorityRank: item.priorityRank || idx + 1,
            }))
          : [];

        setCategories(["ALL", ...dbCategories]);
        setVisibleItems(dbItems);
        setDbMessage(`warehouse_db 연결됨 (${dbItems.length}개)`);

        if (dbItems.length > 0) {
          setSelectedItemId(dbItems[0].id);
          applyItemDefaults(dbItems[0]);
        }
      } catch {
        if (!active) return;
        setDbMessage("warehouse_db 미연결 (샘플 데이터 표시 중)");
        const filtered =
          selectedCategory === "ALL"
            ? RANKED_FALLBACK_ITEMS
            : RANKED_FALLBACK_ITEMS.filter((item) => item.category === selectedCategory);
        const sliced = top10Only ? filtered.slice(0, 10) : filtered;
        setVisibleItems(sliced);
        if (sliced.length > 0) {
          setSelectedItemId(sliced[0].id);
          applyItemDefaults(sliced[0]);
        }
      }
    };

    loadItemsFromDb();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategory, top10Only]);

  const handleCategoryChange = (e) => {
    setSelectedCategory(e.target.value);
  };

  const handleToggleTop10 = () => {
    setTop10Only((prev) => !prev);
  };

  const handleSelectItem = (e) => {
    const id = e.target.value;
    setSelectedItemId(id);
    const found =
      visibleItems.find((i) => i.id === id) ||
      RANKED_FALLBACK_ITEMS.find((i) => i.id === id);
    if (found) {
      applyItemDefaults(found);
    }
  };

  const applyScenario = (key) => {
    const p = SCENARIO_PRESETS[key];
    if (!p) return;
    setBaseForecast7d(p.baseForecast7d);
    setAdjustmentPct(DEFAULT_ADJ_PCT);
    setSafetyFactor(DEFAULT_SAFETY_FACTOR);
    syncFiveFieldsFromParams(
      p.baseForecast7d,
      DEFAULT_ADJ_PCT,
      DEFAULT_SAFETY_FACTOR,
      p.stock_level,
      p.demand_std_dev,
      p.lead_time_days,
      true
    );
    setOrderNotice("");
  };

  const handleAdjustmentSlider = (e) => {
    const nextAdj = clamp(roundStep(Number(e.target.value), 1), -20, 50);
    setAdjustmentPct(nextAdj);
    setForecastInput7d(Number((baseForecast7d * (1 + nextAdj / 100)).toFixed(2)));
  };

  const handleSafetySlider = (e) => {
    const nextSf = Number(
      roundStep(clamp(Number(e.target.value), 0.5, 3.0), 0.1).toFixed(1)
    );
    setSafetyFactor(nextSf);
    setSafetyStockInput(Number(((Number(stdDev) || 0) * nextSf).toFixed(2)));
  };

  const handleForecastInputChange = (e) => {
    const val = Math.max(0, Number(e.target.value) || 0);
    setForecastInput7d(val);
    const denom = 1 + adjustmentPct / 100;
    if (denom > 0) {
      setBaseForecast7d(Number((val / denom).toFixed(4)));
    }
  };

  const handleStdDevInputChange = (e) => {
    const val = Math.max(0, Number(e.target.value) || 0);
    setStdDev(val);
    setSafetyStockInput(Number((val * safetyFactor).toFixed(2)));
  };

  const handleSafetyStockInputChange = (e) => {
    const val = Math.max(0, Number(e.target.value) || 0);
    setSafetyStockInput(val);
    if ((Number(stdDev) || 0) > 0) {
      const nextSf = Number(
        roundStep(clamp(val / Number(stdDev), 0.5, 3.0), 0.1).toFixed(1)
      );
      setSafetyFactor(nextSf);
    }
  };

  const handleWheelStock = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 5 : -5;
    setStockLevel((prev) => clamp(Math.round((Number(prev) || 0) + delta), 0, 99999));
  };

  const handleWheelForecast = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 5 : -5;
    const fixedVal = Number(
      clamp(roundStep((Number(forecastInput7d) || 0) + delta, 0.01), 0, 99999).toFixed(2)
    );
    setForecastInput7d(fixedVal);
    const denom = 1 + adjustmentPct / 100;
    if (denom > 0) {
      setBaseForecast7d(Number((fixedVal / denom).toFixed(4)));
    }
  };

  const handleWheelStd = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.5 : -0.5;
    const nextStd = Number(
      clamp(roundStep((Number(stdDev) || 0) + delta, 0.01), 0, 999).toFixed(2)
    );
    setStdDev(nextStd);
    setSafetyStockInput(Number((nextStd * safetyFactor).toFixed(2)));
  };

  const handleWheelLead = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1 : -1;
    setLeadTimeDays((prev) => clamp(Math.round((Number(prev) || 1) + delta), 1, 90));
  };

  const handleWheelSafetyStock = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1 : -1;
    const nextSafe = Number(
      clamp(roundStep((Number(safetyStockInput) || 0) + delta, 0.01), 0, 99999).toFixed(2)
    );
    setSafetyStockInput(nextSafe);
    if ((Number(stdDev) || 0) > 0) {
      const nextSf = Number(
        roundStep(clamp(nextSafe / Number(stdDev), 0.5, 3.0), 0.1).toFixed(1)
      );
      setSafetyFactor(nextSf);
    }
  };

  const handleWheelAdjSlider = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1 : -1;
    const nextAdj = clamp(Math.round(adjustmentPct + delta), -20, 50);
    setAdjustmentPct(nextAdj);
    setForecastInput7d(Number((baseForecast7d * (1 + nextAdj / 100)).toFixed(2)));
  };

  const handleWheelSfSlider = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    const nextSf = Number(
      roundStep(clamp(safetyFactor + delta, 0.5, 3.0), 0.1).toFixed(1)
    );
    setSafetyFactor(nextSf);
    setSafetyStockInput(Number(((Number(stdDev) || 0) * nextSf).toFixed(2)));
  };

  const unitPrice = Number(selectedItem?.unit_price) || 100;

  const calc = useMemo(() => {
    const safeStock = Math.max(0, Number(stockLevel) || 0);
    const adjustedForecast7d = Math.max(0, Number(forecastInput7d) || 0);
    const safeStd = Math.max(0, Number(stdDev) || 0);
    const safeLead = Math.max(1, Number(leadTimeDays) || 1);
    const calculatedSafetyStock = Math.max(0, Number(safetyStockInput) || 0);

    const totalRequired7d = adjustedForecast7d + calculatedSafetyStock;
    const stockSurplusOrDeficit = safeStock - totalRequired7d;
    const recommendedOrderQty = calcOrderQtyFromValues(
      safeStock,
      adjustedForecast7d,
      calculatedSafetyStock
    );
    const estimatedOrderAmount = recommendedOrderQty * unitPrice;

    const dailyAvg = adjustedForecast7d / 7;
    const leadTimeDemand = Number((dailyAvg * safeLead).toFixed(1));
    const cautionDayIdx =
      dailyAvg > 0
        ? Math.max(1, Math.ceil((safeStock - calculatedSafetyStock) / dailyAvg))
        : 7;
    const dangerDayIdx =
      dailyAvg > 0 ? Math.max(1, Math.ceil(safeStock / dailyAvg)) : 7;

    let statusLabel = "적정";
    if (safeStock < adjustedForecast7d) {
      statusLabel = "위험";
    } else if (safeStock < totalRequired7d) {
      statusLabel = "주의";
    }

    let firstCautionDay = null;
    let firstDangerDay = null;

    const dailyRows = Array.from({ length: 8 }, (_, day) => {
      const dayLabel = `D+${day}`;
      const cumulativeUsed = Number((dailyAvg * day).toFixed(1));
      const projectedStock = Number((safeStock - dailyAvg * day).toFixed(1));
      const bufferDiff = Number((projectedStock - calculatedSafetyStock).toFixed(1));

      let dayStatus = "적정";
      if (projectedStock <= 0) {
        dayStatus = "위험";
      } else if (projectedStock < calculatedSafetyStock) {
        dayStatus = "주의";
      }

      const isFirstCaution = dayStatus === "주의" && firstCautionDay === null;
      if (isFirstCaution) {
        firstCautionDay = dayLabel;
      }

      const isFirstDanger = dayStatus === "위험" && firstDangerDay === null;
      if (isFirstDanger) {
        firstDangerDay = dayLabel;
      }

      return {
        dayLabel,
        cumulativeUsed,
        projectedStock,
        safetyStock: calculatedSafetyStock,
        bufferDiff,
        dayStatus,
        isFirstCaution,
        isFirstDanger,
      };
    });

    return {
      safeStock,
      safeStd,
      safeLead,
      dailyAvg: Number(dailyAvg.toFixed(2)),
      leadTimeDemand,
      adjustedForecast7d: Number(adjustedForecast7d.toFixed(2)),
      calculatedSafetyStock: Number(calculatedSafetyStock.toFixed(2)),
      totalRequired7d: Number(totalRequired7d.toFixed(2)),
      stockSurplusOrDeficit: Number(stockSurplusOrDeficit.toFixed(2)),
      recommendedOrderQty,
      estimatedOrderAmount,
      cautionDay: firstCautionDay || `D+${Math.min(7, cautionDayIdx)}`,
      dangerDay: firstDangerDay || `D+${Math.min(7, dangerDayIdx)}`,
      statusLabel,
      dailyRows,
    };
  }, [stockLevel, forecastInput7d, stdDev, leadTimeDays, safetyStockInput, unitPrice]);

  useEffect(() => {
    const canvas = barCanvasRef.current;
    if (!canvas) return;

    const existing = Chart.getChart(canvas);
    if (existing) {
      existing.destroy();
    }

    const chartInstance = new Chart(canvas, {
      type: "bar",
      data: {
        labels: ["현재 보유고", "조정 7일 수요", "권장 발주량"],
        datasets: [
          {
            label: "수량(개)",
            data: [
              calc.safeStock,
              Math.round(calc.adjustedForecast7d),
              calc.recommendedOrderQty,
            ],
            backgroundColor: ["#475569", "#3b82f6", "#10b981"],
            borderRadius: 6,
            barThickness: 48,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 150 },
        plugins: { legend: { display: false } },
        scales: {
          x: {
            ticks: { color: "#cbd5e1", font: { size: 11 } },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: { color: "#94a3b8", font: { size: 10 } },
            grid: { color: "rgba(148, 163, 184, 0.12)" },
          },
        },
      },
    });

    return () => {
      chartInstance.destroy();
    };
  }, [calc.safeStock, calc.adjustedForecast7d, calc.recommendedOrderQty]);

  useEffect(() => {
    const canvas = lineCanvasRef.current;
    if (!canvas) return;

    const existing = Chart.getChart(canvas);
    if (existing) {
      existing.destroy();
    }

    const labels = calc.dailyRows.map((r) => r.dayLabel);
    const projectedSeries = calc.dailyRows.map((r) => r.projectedStock);
    const safetySeries = calc.dailyRows.map((r) => r.safetyStock);

    const chartInstance = new Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "예상 재고",
            data: projectedSeries,
            borderColor: "#38bdf8",
            backgroundColor: "rgba(56, 189, 248, 0.14)",
            borderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 6,
            tension: 0.2,
            fill: true,
          },
          {
            label: "안전재고 기준",
            data: safetySeries,
            borderColor: "#fbbf24",
            borderWidth: 2,
            borderDash: [6, 5],
            pointRadius: 0,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 150 },
        plugins: {
          legend: {
            labels: { color: "#cbd5e1", font: { size: 11 } },
          },
        },
        scales: {
          x: {
            ticks: { color: "#cbd5e1", font: { size: 11 } },
            grid: { color: "rgba(148, 163, 184, 0.08)" },
          },
          y: {
            ticks: { color: "#94a3b8", font: { size: 10 } },
            grid: { color: "rgba(148, 163, 184, 0.12)" },
          },
        },
      },
    });

    return () => {
      chartInstance.destroy();
    };
  }, [calc.dailyRows]);

  const orderDelta = calc.recommendedOrderQty - baselineOrderQty;
  const deltaTone = orderDelta > 0 ? "up" : orderDelta < 0 ? "down" : "flat";
  const deltaLabel =
    orderDelta > 0
      ? `기준 ${baselineOrderQty.toLocaleString()}개 → +${orderDelta.toLocaleString()}개`
      : orderDelta < 0
      ? `기준 ${baselineOrderQty.toLocaleString()}개 → ${orderDelta.toLocaleString()}개`
      : `기준 ${baselineOrderQty.toLocaleString()}개 (변동 없음)`;

  const formattedAdj = `${adjustmentPct >= 0 ? "+" : ""}${adjustmentPct}%`;

  const badgeStyle =
    calc.statusLabel === "위험"
      ? styles.riskBadgeDanger
      : calc.statusLabel === "주의"
      ? styles.riskBadgeCaution
      : styles.riskBadgeSafe;

  return (
    <div style={styles.wrapper}>
      <section style={styles.topPanel}>
        <div style={styles.topHeaderRow}>
          <div>
            <div style={styles.eyebrow}>
              ML DEMAND FORECASTING ENGINE · {dbMessage}
            </div>
            <h1 style={styles.mainTitle}>
              품목별 AI 7일 수요 예측 및 발주량 시뮬레이터
            </h1>
          </div>

          <div style={styles.rightControls}>
            <span style={styles.controlLabel}>카테고리:</span>
            <select
              value={selectedCategory}
              onChange={handleCategoryChange}
              style={styles.selectBox}
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === "ALL" ? "전체 카테고리" : cat}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleToggleTop10}
              style={styles.top10ToggleBtn(top10Only)}
            >
              {top10Only ? "발주량 상위 10개 적용중" : "전체 품목 표시중"}
            </button>

            <span style={styles.controlLabel}>품목 선택:</span>
            <select
              value={selectedItem?.id || ""}
              onChange={handleSelectItem}
              style={styles.selectBox}
            >
              {visibleItems.length === 0 ? (
                <option value="">표시할 품목 없음</option>
              ) : (
                visibleItems.map((item, idx) => (
                  <option key={item.id} value={item.id}>
                    #{idx + 1} · {item.id} ({item.category} · {item.zone} · 재고{" "}
                    {item.stock_level}개 · 발주 {item.priorityOrderQty}개)
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={() => applyItemDefaults(selectedItem)}
              style={styles.baseApplyBtn}
            >
              기본값 반영
            </button>
          </div>
        </div>

        <div style={styles.heroBanner}>
          <div style={styles.heroTopRow}>
            <div style={styles.heroLeft}>
              <div style={styles.chipIconBox}>
                <Cpu size={22} />
              </div>
              <div>
                <div style={styles.heroTagLine}>
                  <span>
                    {selectedItem?.id} · {selectedItem?.category} · {selectedItem?.zone}
                  </span>
                  <span style={badgeStyle}>{calc.statusLabel}</span>
                </div>
                <div style={styles.heroHeadline}>
                  조정 7일 예상 수요{" "}
                  <span style={{ color: "#34d399" }}>
                    {calc.adjustedForecast7d.toFixed(2)}개
                  </span>
                </div>
              </div>
            </div>

            <div style={styles.heroMetricGrid}>
              <div style={styles.heroMetricCard}>
                <div style={styles.heroMetricLabel}>7일 필요 재고</div>
                <div style={styles.heroMetricValue}>
                  {calc.totalRequired7d.toFixed(2)}개
                </div>
              </div>

              <div style={styles.heroMetricCard}>
                <div style={styles.heroMetricLabel}>안전재고</div>
                <div style={{ ...styles.heroMetricValue, color: "#38bdf8" }}>
                  {calc.calculatedSafetyStock.toFixed(2)}개
                </div>
              </div>

              <div style={styles.heroMetricCard}>
                <div style={styles.heroMetricLabel}>7일 재고 과부족</div>
                <div
                  style={{
                    ...styles.heroMetricValue,
                    color: calc.stockSurplusOrDeficit < 0 ? "#f87171" : "#34d399",
                  }}
                >
                  {calc.stockSurplusOrDeficit >= 0
                    ? `+${calc.stockSurplusOrDeficit.toFixed(2)}`
                    : calc.stockSurplusOrDeficit.toFixed(2)}
                  개
                </div>
              </div>

              <div style={styles.heroMetricCard}>
                <div style={styles.heroMetricLabel}>일평균 소진</div>
                <div style={styles.heroMetricValue}>{calc.dailyAvg}개/일</div>
              </div>

              <div style={styles.heroMetricCard}>
                <div style={styles.heroMetricLabel}>주의 진입</div>
                <div style={{ ...styles.heroMetricValue, color: "#fbbf24" }}>
                  {calc.cautionDay}
                </div>
              </div>

              <div style={styles.heroMetricCard}>
                <div style={styles.heroMetricLabel}>위험 진입</div>
                <div style={{ ...styles.heroMetricValue, color: "#f87171" }}>
                  {calc.dangerDay}
                </div>
              </div>

              <div style={styles.heroMetricCard}>
                <div style={styles.heroMetricLabel}>리드타임 ({calc.safeLead}일)</div>
                <div style={{ ...styles.heroMetricValue, color: "#38bdf8" }}>
                  {calc.leadTimeDemand}개
                </div>
              </div>
            </div>
          </div>

          <div style={styles.heroWarningBar}>
            {calc.safeStock < calc.adjustedForecast7d
              ? `현재고(${calc.safeStock.toFixed(1)}개)가 조정 7일 예상 수요(${calc.adjustedForecast7d.toFixed(1)}개)보다 적어 7일 내 재고 부족 위험이 있습니다.`
              : calc.safeStock < calc.totalRequired7d
              ? `현재고(${calc.safeStock.toFixed(1)}개)가 7일 필요 재고(${calc.totalRequired7d.toFixed(1)}개) 기준에 다소 못 미칩니다.`
              : `현재고(${calc.safeStock.toFixed(1)}개)가 7일 필요 재고(${calc.totalRequired7d.toFixed(1)}개) 이상으로 안정적입니다.`}
          </div>
        </div>
      </section>

      <div style={styles.middleGrid}>
        <section style={styles.leftPanel}>
          <div style={styles.panelHeader}>
            <h2 style={styles.panelTitle}>
              <SlidersHorizontal size={17} color="#34d399" />
              입력 및 파라미터 조절
            </h2>

            <div style={styles.presetBtnGroup}>
              <button
                type="button"
                onClick={() => applyScenario("danger")}
                style={styles.btnDanger}
              >
                위험 예시
              </button>
              <button
                type="button"
                onClick={() => applyScenario("caution")}
                style={styles.btnCaution}
              >
                주의 예시
              </button>
              <button
                type="button"
                onClick={() => applyScenario("optimal")}
                style={styles.btnOptimal}
              >
                적정 예시
              </button>
              <button
                type="button"
                onClick={() => applyItemDefaults(selectedItem)}
                style={styles.btnReset}
              >
                <RotateCcw size={12} />
                초기화
              </button>
            </div>
          </div>

          <div style={styles.fiveInputGrid}>
            <div onWheel={handleWheelStock}>
              <label style={styles.miniInputLabel}>현재고 (stock_level)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={stockLevel}
                onChange={(e) =>
                  setStockLevel(Math.max(0, Number(e.target.value) || 0))
                }
                style={styles.miniInput}
              />
            </div>

            <div onWheel={handleWheelForecast}>
              <label style={styles.miniInputLabel}>7일 예상수요</label>
              <input
                type="number"
                min={0}
                step={0.01}
                value={forecastInput7d}
                onChange={handleForecastInputChange}
                style={styles.miniInputHighlight}
              />
            </div>

            <div onWheel={handleWheelStd}>
              <label style={styles.miniInputLabel}>수요 표준편차</label>
              <input
                type="number"
                min={0}
                step={0.01}
                value={stdDev}
                onChange={handleStdDevInputChange}
                style={styles.miniInput}
              />
            </div>

            <div onWheel={handleWheelLead}>
              <label style={styles.miniInputLabel}>리드타임 (일)</label>
              <input
                type="number"
                min={1}
                step={1}
                value={leadTimeDays}
                onChange={(e) =>
                  setLeadTimeDays(Math.max(1, Number(e.target.value) || 1))
                }
                style={styles.miniInput}
              />
            </div>

            <div onWheel={handleWheelSafetyStock}>
              <label style={styles.miniInputLabel}>산출 안전재고</label>
              <input
                type="number"
                min={0}
                step={0.01}
                value={safetyStockInput}
                onChange={handleSafetyStockInputChange}
                style={styles.miniInputBlue}
              />
            </div>
          </div>

          <div style={styles.sliderCard} onWheel={handleWheelAdjSlider}>
            <div style={styles.sliderTopRow}>
              <span style={styles.sliderLabel}>수요 증감률 조정 (%)</span>
              <span style={styles.badgeGreen}>{formattedAdj}</span>
            </div>
            <input
              type="range"
              min={-20}
              max={50}
              step={1}
              value={adjustmentPct}
              onInput={handleAdjustmentSlider}
              onChange={handleAdjustmentSlider}
              style={styles.rangeInput}
            />
            <div style={styles.sliderTicks}>
              <span>-20% (비수기 감소)</span>
              <span>0% (기본 예측)</span>
              <span>+50% (프로모션 급증)</span>
            </div>
          </div>

          <div style={styles.sliderCard} onWheel={handleWheelSfSlider}>
            <div style={styles.sliderTopRow}>
              <span style={styles.sliderLabel}>안전재고 계수 (Safety Factor)</span>
              <span style={styles.badgeBlue}>{safetyFactor.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={3.0}
              step={0.1}
              value={safetyFactor}
              onInput={handleSafetySlider}
              onChange={handleSafetySlider}
              style={styles.rangeInput}
            />
            <div style={styles.sliderTicks}>
              <span>0.5 (최소 버퍼)</span>
              <span>1.5 (표준 권장)</span>
              <span>3.0 (결품 절대 방지)</span>
            </div>
          </div>
        </section>

        <div style={styles.rightColumn}>
          <section style={styles.orderCard}>
            <div style={styles.orderHeaderRow}>
              <span style={styles.orderTag}>OPTIMAL ORDER QUANTITY</span>
              <span style={styles.deltaBadge(deltaTone)}>{deltaLabel}</span>
            </div>
            <div style={styles.orderTitle}>시뮬레이션 최종 권장 발주량</div>
            <div style={styles.orderQtyRow}>
              <span style={styles.orderQtyNum}>
                {calc.recommendedOrderQty.toLocaleString()}
              </span>
              <span style={styles.orderQtyUnit}>개</span>
            </div>
            <div style={styles.orderCostText}>
              예상 발주 금액: ${calc.estimatedOrderAmount.toLocaleString()} (단가 $
              {unitPrice.toLocaleString()})
            </div>

            <button
              type="button"
              onClick={() =>
                setOrderNotice(
                  `${selectedItem?.id || "품목"} ${calc.recommendedOrderQty.toLocaleString()}개 ($${calc.estimatedOrderAmount.toLocaleString()}) 발주 요청이 생성되었습니다.`
                )
              }
              style={styles.orderBtn}
            >
              <ShoppingCart size={16} />
              이 수량으로 즉시 발주 요청 생성
            </button>

            {orderNotice && (
              <div
                style={{
                  fontSize: "12px",
                  color: "#ecfdf5",
                  backgroundColor: "rgba(2, 6, 23, 0.3)",
                  padding: "8px 12px",
                  borderRadius: "8px",
                }}
              >
                {orderNotice}
              </div>
            )}
          </section>

          <section style={styles.chartCard}>
            <div style={styles.cardHeaderRow}>
              <h3 style={styles.cardTitle}>재고 vs 수요 vs 발주</h3>
              <span style={styles.cardSubNote}>단위: 개</span>
            </div>
            <div style={styles.chartCanvasWrap}>
              <canvas ref={barCanvasRef} />
            </div>
          </section>
        </div>
      </div>

      <section style={styles.fullTableCard}>
        <div style={styles.cardHeaderRow}>
          <h3 style={styles.cardTitle}>7일 일별 재고 추이</h3>
          <span style={styles.cardSubNote}>
            일평균 소진: {calc.dailyAvg}개 · 안전재고 기준: {calc.calculatedSafetyStock}개
          </span>
        </div>

        <div style={styles.lineChartCanvasWrap}>
          <canvas ref={lineCanvasRef} />
        </div>

        <div style={styles.tableScrollWrap}>
          <table style={styles.trendTable}>
            <thead>
              <tr>
                <th style={styles.th}>일자</th>
                <th style={styles.th}>누적 소진량</th>
                <th style={styles.th}>예상 재고</th>
                <th style={styles.th}>안전재고 기준</th>
                <th style={styles.th}>안전재고 대비</th>
                <th style={styles.th}>상태</th>
              </tr>
            </thead>
            <tbody>
              {calc.dailyRows.map((row) => {
                const pillStyle =
                  row.dayStatus === "위험"
                    ? styles.pillDanger
                    : row.dayStatus === "주의"
                    ? styles.pillCaution
                    : styles.pillSafe;

                return (
                  <tr key={row.dayLabel}>
                    <td style={{ ...styles.td, fontWeight: 700 }}>{row.dayLabel}</td>
                    <td style={styles.td}>{row.cumulativeUsed.toFixed(1)}개</td>
                    <td style={{ ...styles.td, fontWeight: 700 }}>
                      {row.projectedStock.toFixed(1)}개
                    </td>
                    <td style={styles.td}>{row.safetyStock.toFixed(1)}개</td>
                    <td
                      style={{
                        ...styles.td,
                        color: row.bufferDiff < 0 ? "#f87171" : "#34d399",
                        fontWeight: 600,
                      }}
                    >
                      {row.bufferDiff >= 0
                        ? `+${row.bufferDiff.toFixed(1)}`
                        : row.bufferDiff.toFixed(1)}
                      개
                    </td>
                    <td style={styles.td}>
                      <span style={pillStyle}>
                        {row.dayStatus}
                        {(row.isFirstCaution || row.isFirstDanger) && "(최초 진입)"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}