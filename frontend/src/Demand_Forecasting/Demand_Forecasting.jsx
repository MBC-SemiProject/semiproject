import React, { useEffect, useMemo, useRef, useState } from "react";
import Chart from "chart.js/auto";
import {
  Cpu,
  RotateCcw,
  ShoppingCart,
  SlidersHorizontal,
} from "lucide-react";
import "../css/Demand_Forecasting.css";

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
    Math.round(
      (Number(forecast7d) || 0) + (Number(safetyStock) || 0) - (Number(stock) || 0)
    )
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

export default function DemandForecasting({
  currentUserId,
  onPurchaseOrderCreated,
}) {
  const [categories, setCategories] = useState([
    "ALL",
    ...Array.from(new Set(RANKED_FALLBACK_ITEMS.map((item) => item.category))),
  ]);
  const [visibleItems, setVisibleItems] = useState(
    RANKED_FALLBACK_ITEMS.slice(0, 10)
  );
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [top10Only] = useState(true);
  const [, setDbMessage] = useState("warehouse_db 확인 중...");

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

  const [, setBaselineOrderQty] = useState(() =>
    calcOrderQtyFromValues(
      initialItem.stock_level,
      initialForecast,
      initialSafety
    )
  );

  const [orderNotice, setOrderNotice] = useState("");
  const [creatingOrder, setCreatingOrder] = useState(false);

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
          const nextAdj7d = Number(
            (resolvedBase7d * (1 + adjPctVal / 100)).toFixed(2)
          );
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
        const res = await fetch(
          `${API_BASE_URL}/api/items?${params.toString()}`
        );
        if (!res.ok) throw new Error("DB items fetch failed");
        const data = await res.json();
        if (!active) return;

        const dbCategories = Array.isArray(data.categories)
          ? data.categories
          : [];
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
            : RANKED_FALLBACK_ITEMS.filter(
                (item) => item.category === selectedCategory
              );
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
    setForecastInput7d(
      Number((baseForecast7d * (1 + nextAdj / 100)).toFixed(2))
    );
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
    setStockLevel((prev) =>
      clamp(Math.round((Number(prev) || 0) + delta), 0, 99999)
    );
  };

  const handleWheelForecast = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 5 : -5;
    const fixedVal = Number(
      clamp(
        roundStep((Number(forecastInput7d) || 0) + delta, 0.01),
        0,
        99999
      ).toFixed(2)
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
    setLeadTimeDays((prev) =>
      clamp(Math.round((Number(prev) || 1) + delta), 1, 90)
    );
  };

  const handleWheelSafetyStock = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1 : -1;
    const nextSafe = Number(
      clamp(
        roundStep((Number(safetyStockInput) || 0) + delta, 0.01),
        0,
        99999
      ).toFixed(2)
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
    setForecastInput7d(
      Number((baseForecast7d * (1 + nextAdj / 100)).toFixed(2))
    );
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
      const bufferDiff = Number(
        (projectedStock - calculatedSafetyStock).toFixed(1)
      );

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
  }, [
    stockLevel,
    forecastInput7d,
    stdDev,
    leadTimeDays,
    safetyStockInput,
    unitPrice,
  ]);

  const handleCreatePurchaseOrder = async () => {
    const targetItemId = selectedItem?.id;
    const qty = calc.recommendedOrderQty;
    const parsedUserId = Number(currentUserId);

    if (!targetItemId) {
      setOrderNotice("발주 요청할 품목을 선택해 주세요.");
      return;
    }

    if (qty <= 0) {
      setOrderNotice("권장 발주량이 0개이므로 발주 요청을 생성할 수 없습니다.");
      return;
    }

    if (!Number.isFinite(parsedUserId) || parsedUserId <= 0) {
      setOrderNotice("로그인 사용자 ID를 확인할 수 없어 발주 요청을 생성할 수 없습니다.");
      return;
    }

    const expectedDate = new Date(
      Date.now() + (Number(calc.safeLead) || 3) * 86400000
    )
      .toISOString()
      .slice(0, 10);

    setCreatingOrder(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/transactions/purchase-orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item_id: targetItemId,
          requested_quantity: qty,
          user_id: parsedUserId,
          expected_date: expectedDate,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || "발주 요청 생성에 실패했습니다.");
      }

      onPurchaseOrderCreated?.(data);
      setOrderNotice(
        `PO-${data.order_id} · ${targetItemId} ${qty.toLocaleString()}개 ($${calc.estimatedOrderAmount.toLocaleString()}) 발주 요청이 DB에 생성되었습니다.`
      );
    } catch (err) {
      setOrderNotice(err.message || "발주 요청 생성 중 오류가 발생했습니다.");
    } finally {
      setCreatingOrder(false);
    }
  };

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

  const formattedAdj = `${adjustmentPct >= 0 ? "+" : ""}${adjustmentPct}%`;

  const badgeClass =
    calc.statusLabel === "위험"
      ? "df-risk-badge df-risk-badge--danger"
      : calc.statusLabel === "주의"
      ? "df-risk-badge df-risk-badge--caution"
      : "df-risk-badge df-risk-badge--safe";

  return (
    <div className="df-wrapper">
      <section className="df-top-panel">
        <div className="df-top-header-row">
          <div className="df-right-controls">
            <span className="df-control-label">카테고리:</span>
            <select
              value={selectedCategory}
              onChange={handleCategoryChange}
              className="df-select-box"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === "ALL" ? "전체 카테고리" : cat}
                </option>
              ))}
            </select>

            <span className="df-control-label">품목 선택:</span>
            <select
              value={selectedItem?.id || ""}
              onChange={handleSelectItem}
              className="df-select-box"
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
              className="df-base-apply-btn"
            >
              기본값 반영
            </button>
          </div>
        </div>

        <div className="df-hero-banner">
          <div className="df-hero-top-row">
            <div className="df-hero-left">
              <div className="df-chip-icon-box">
                <Cpu size={22} />
              </div>
              <div>
                <div className="df-hero-tag-line">
                  <span>
                    {selectedItem?.id} · {selectedItem?.category} ·{" "}
                    {selectedItem?.zone}
                  </span>
                  <span className={badgeClass}>{calc.statusLabel}</span>
                </div>
                <div className="df-hero-headline">
                  조정 7일 예상 수요{" "}
                  <span className="df-hero-headline-accent">
                    {calc.adjustedForecast7d.toFixed(2)}개
                  </span>
                </div>
              </div>
            </div>

            <div className="df-hero-metric-grid">
              <div className="df-hero-metric-card">
                <div className="df-hero-metric-label">7일 필요 재고</div>
                <div className="df-hero-metric-value">
                  {calc.totalRequired7d.toFixed(2)}개
                </div>
              </div>

              <div className="df-hero-metric-card">
                <div className="df-hero-metric-label">안전재고</div>
                <div className="df-hero-metric-value df-val--sky">
                  {calc.calculatedSafetyStock.toFixed(2)}개
                </div>
              </div>

              <div className="df-hero-metric-card">
                <div className="df-hero-metric-label">7일 재고 과부족</div>
                <div
                  className={`df-hero-metric-value ${
                    calc.stockSurplusOrDeficit < 0
                      ? "df-val--red"
                      : "df-val--green"
                  }`}
                >
                  {calc.stockSurplusOrDeficit >= 0
                    ? `+${calc.stockSurplusOrDeficit.toFixed(2)}`
                    : calc.stockSurplusOrDeficit.toFixed(2)}
                  개
                </div>
              </div>

              <div className="df-hero-metric-card">
                <div className="df-hero-metric-label">일평균 소진</div>
                <div className="df-hero-metric-value">{calc.dailyAvg}개/일</div>
              </div>

              <div className="df-hero-metric-card">
                <div className="df-hero-metric-label">주의 진입</div>
                <div className="df-hero-metric-value df-val--amber">
                  {calc.cautionDay}
                </div>
              </div>

              <div className="df-hero-metric-card">
                <div className="df-hero-metric-label">위험 진입</div>
                <div className="df-hero-metric-value df-val--red">
                  {calc.dangerDay}
                </div>
              </div>

              <div className="df-hero-metric-card">
                <div className="df-hero-metric-label">
                  리드타임 ({calc.safeLead}일)
                </div>
                <div className="df-hero-metric-value df-val--sky">
                  {calc.leadTimeDemand}개
                </div>
              </div>

              <div className="df-hero-metric-card">
                <div className="df-hero-metric-label">재발주점 (ROP)</div>
                <div className="df-hero-metric-value df-val--purple">
                  {Number(selectedItem?.reorder_point || 0).toLocaleString()}개
                </div>
              </div>
            </div>
          </div>

          <div className="df-hero-warning-bar">
            {calc.safeStock < calc.adjustedForecast7d
              ? `현재고(${calc.safeStock.toFixed(
                  1
                )}개)가 조정 7일 예상 수요(${calc.adjustedForecast7d.toFixed(
                  1
                )}개)보다 적어 7일 내 재고 부족 위험이 있습니다.`
              : calc.safeStock < calc.totalRequired7d
              ? `현재고(${calc.safeStock.toFixed(
                  1
                )}개)가 7일 필요 재고(${calc.totalRequired7d.toFixed(
                  1
                )}개) 기준에 다소 못 미칩니다.`
              : `현재고(${calc.safeStock.toFixed(
                  1
                )}개)가 7일 필요 재고(${calc.totalRequired7d.toFixed(
                  1
                )}개) 이상으로 안정적입니다.`}
          </div>
        </div>
      </section>

      <div className="df-middle-grid">
        <section className="df-left-panel">
          <div className="df-panel-header">
            <h2 className="df-panel-title">
              <SlidersHorizontal size={17} color="#34d399" />
              입력 및 파라미터 조절
            </h2>

            <div className="df-preset-btn-group">
              <button
                type="button"
                onClick={() => applyScenario("danger")}
                className="df-btn-danger"
              >
                위험 예시
              </button>
              <button
                type="button"
                onClick={() => applyScenario("caution")}
                className="df-btn-caution"
              >
                주의 예시
              </button>
              <button
                type="button"
                onClick={() => applyScenario("optimal")}
                className="df-btn-optimal"
              >
                적정 예시
              </button>
              <button
                type="button"
                onClick={() => applyItemDefaults(selectedItem)}
                className="df-btn-reset"
              >
                <RotateCcw size={12} />
                초기화
              </button>
            </div>
          </div>

          <div className="df-five-input-grid">
            <div onWheel={handleWheelStock}>
              <label className="df-mini-input-label">
                현재고 (stock_level)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={stockLevel}
                onChange={(e) =>
                  setStockLevel(Math.max(0, Number(e.target.value) || 0))
                }
                className="df-mini-input"
              />
            </div>

            <div onWheel={handleWheelForecast}>
              <label className="df-mini-input-label">7일 예상수요</label>
              <input
                type="number"
                min={0}
                step={0.01}
                value={forecastInput7d}
                onChange={handleForecastInputChange}
                className="df-mini-input df-mini-input--highlight"
              />
            </div>

            <div onWheel={handleWheelStd}>
              <label className="df-mini-input-label">수요 표준편차</label>
              <input
                type="number"
                min={0}
                step={0.01}
                value={stdDev}
                onChange={handleStdDevInputChange}
                className="df-mini-input"
              />
            </div>

            <div onWheel={handleWheelLead}>
              <label className="df-mini-input-label">리드타임 (일)</label>
              <input
                type="number"
                min={1}
                step={1}
                value={leadTimeDays}
                onChange={(e) =>
                  setLeadTimeDays(Math.max(1, Number(e.target.value) || 1))
                }
                className="df-mini-input"
              />
            </div>

            <div onWheel={handleWheelSafetyStock}>
              <label className="df-mini-input-label">산출 안전재고</label>
              <input
                type="number"
                min={0}
                step={0.01}
                value={safetyStockInput}
                onChange={handleSafetyStockInputChange}
                className="df-mini-input df-mini-input--blue"
              />
            </div>
          </div>

          <div className="df-slider-card" onWheel={handleWheelAdjSlider}>
            <div className="df-slider-top-row">
              <span className="df-slider-label">수요 증감률 조정 (%)</span>
              <span className="df-badge-green">{formattedAdj}</span>
            </div>
            <input
              type="range"
              min={-20}
              max={50}
              step={1}
              value={adjustmentPct}
              onInput={handleAdjustmentSlider}
              onChange={handleAdjustmentSlider}
              className="df-range-input"
            />
            <div className="df-slider-ticks">
              <span>-20% (비수기 감소)</span>
              <span>0% (기본 예측)</span>
              <span>+50% (프로모션 급증)</span>
            </div>
          </div>

          <div className="df-slider-card" onWheel={handleWheelSfSlider}>
            <div className="df-slider-top-row">
              <span className="df-slider-label">
                안전재고 계수 (Safety Factor)
              </span>
              <span className="df-badge-blue">{safetyFactor.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={3.0}
              step={0.1}
              value={safetyFactor}
              onInput={handleSafetySlider}
              onChange={handleSafetySlider}
              className="df-range-input"
            />
            <div className="df-slider-ticks">
              <span>0.5 (최소 버퍼)</span>
              <span>1.5 (표준 권장)</span>
              <span>3.0 (결품 절대 방지)</span>
            </div>
          </div>
        </section>

        <div className="df-right-column">
          <section className="df-order-card">
            <div className="df-order-title">시뮬레이션 최종 권장 발주량</div>
            <div className="df-order-qty-row">
              <span className="df-order-qty-num">
                {calc.recommendedOrderQty.toLocaleString()}
              </span>
              <span className="df-order-qty-unit">개</span>
            </div>
            <div className="df-order-cost-text">
              예상 발주 금액: ${calc.estimatedOrderAmount.toLocaleString()} (단가 $
              {unitPrice.toLocaleString()})
            </div>

            <button
              type="button"
              disabled={creatingOrder || calc.recommendedOrderQty <= 0}
              onClick={handleCreatePurchaseOrder}
              className="df-order-btn"
            >
              <ShoppingCart size={16} />
              {creatingOrder ? "발주 요청 생성 중..." : "이 수량으로 즉시 발주 요청 생성"}
            </button>

            {orderNotice && <div className="df-order-notice">{orderNotice}</div>}
          </section>

          <section className="df-chart-card">
            <div className="df-card-header-row">
              <h3 className="df-card-title">재고 vs 수요 vs 발주</h3>
              <span className="df-card-sub-note">단위: 개</span>
            </div>
            <div className="df-chart-canvas-wrap">
              <canvas ref={barCanvasRef} />
            </div>
          </section>
        </div>
      </div>

      <section className="df-full-table-card">
        <div className="df-card-header-row">
          <h3 className="df-card-title">7일 일별 재고 추이</h3>
          <span className="df-card-sub-note">
            일평균 소진: {calc.dailyAvg}개 · 안전재고 기준:{" "}
            {calc.calculatedSafetyStock}개
          </span>
        </div>

        <div className="df-line-chart-canvas-wrap">
          <canvas ref={lineCanvasRef} />
        </div>

        <div className="df-table-scroll-wrap">
          <table className="df-trend-table">
            <thead>
              <tr>
                <th className="df-th">일자</th>
                <th className="df-th">누적 소진량</th>
                <th className="df-th">예상 재고</th>
                <th className="df-th">안전재고 기준</th>
                <th className="df-th">안전재고 대비</th>
                <th className="df-th">상태</th>
              </tr>
            </thead>
            <tbody>
              {calc.dailyRows.map((row) => {
                const pillClass =
                  row.dayStatus === "위험"
                    ? "df-pill df-pill--danger"
                    : row.dayStatus === "주의"
                    ? "df-pill df-pill--caution"
                    : "df-pill df-pill--safe";

                return (
                  <tr key={row.dayLabel}>
                    <td className="df-td df-td--bold">{row.dayLabel}</td>
                    <td className="df-td">{row.cumulativeUsed.toFixed(1)}개</td>
                    <td className="df-td df-td--bold">
                      {row.projectedStock.toFixed(1)}개
                    </td>
                    <td className="df-td">{row.safetyStock.toFixed(1)}개</td>
                    <td
                      className={`df-td df-td--bold ${
                        row.bufferDiff < 0 ? "df-val--red" : "df-val--green"
                      }`}
                    >
                      {row.bufferDiff >= 0
                        ? `+${row.bufferDiff.toFixed(1)}`
                        : row.bufferDiff.toFixed(1)}
                      개
                    </td>
                    <td className="df-td">
                      <span className={pillClass}>
                        {row.dayStatus}
                        {(row.isFirstCaution || row.isFirstDanger) &&
                          "(최초 진입)"}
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