import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "../css/style.css";
import "../css/Dashboard.css";

const API_URL = "http://127.0.0.1:8000/api/dashboard";
const DEFAULT_CATEGORIES = ["Pharma", "Automotive", "Electronics", "Groceries", "Apparel"];

const TIER_META = {
  긴급: { cls: "tier-urgent", desc: "즉시 발주 검토" },
  높음: { cls: "tier-high", desc: "우선 발주 검토" },
  주의: { cls: "tier-watch", desc: "재고 상황 확인" },
  정상: { cls: "tier-normal", desc: "현재 정상 재고" },
};

const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? 0 : Number(v));
const fmt = (v) => num(v).toLocaleString("ko-KR");
const pick = (obj, keys, fallback = "-") => {
  for (const k of keys) if (obj?.[k] !== undefined && obj?.[k] !== null && obj?.[k] !== "") return obj[k];
  return fallback;
};

const getTier = (item) => pick(item, ["priority_tier", "order_status", "status", "urgency"], "정상");
const getStock = (item) => num(pick(item, ["stock_level", "stock"], 0));
const getReorder = (item) => num(pick(item, ["reorder_point", "reorderPoint"], 0));
const getShortage = (item) => num(pick(item, ["shortage_qty", "shortage"], Math.max(getReorder(item) - getStock(item), 0)));
const getNumOrNull = (item, keys) => {
  const v = pick(item, keys, null);
  return v === null || !Number.isFinite(Number(v)) ? null : Number(v);
};

// 조회 조건을 문자열로 만들어 "직전과 같은 조건인지" 비교할 때 사용
const queryKey = (f) => JSON.stringify({ category: f.category, tier: f.tier, search: f.search.trim() });

function findItemArrays(val, depth = 0) {
  if (depth > 6 || !val) return [];
  if (Array.isArray(val)) {
    if (val.some((x) => x && typeof x === "object" && Array.isArray(x.rows))) {
      return val.flatMap((g) => (Array.isArray(g.rows) ? g.rows : []));
    }
    if (val.length && val.every((x) => x && typeof x === "object" && !Array.isArray(x) && pick(x, ["item_id", "itemId", "id"], null) !== null)) {
      return val;
    }
    return val.flatMap((x) => findItemArrays(x, depth + 1));
  }
  if (typeof val !== "object") return [];
  for (const k of ["search_results", "searchResults", "results", "items", "rows", "grouped_top10", "groupedTop10", "urgent_items", "urgentItems", "data"]) {
    if (val[k] !== undefined) {
      const found = findItemArrays(val[k], depth + 1);
      if (found.length) return found;
    }
  }
  return Object.values(val).flatMap((x) => findItemArrays(x, depth + 1));
}

function normalizeItems(data) {
  if (!data) return [];
  const raw = Array.isArray(data.grouped_top10) ? data.grouped_top10.flatMap((g) => (Array.isArray(g.rows) ? g.rows : [])) : [];
  const rows = raw.length ? raw : findItemArrays(data);
  const map = new Map();
  rows.forEach((item, i) => {
    if (!item || typeof item !== "object") return;
    const key = String(pick(item, ["item_id", "itemId", "id"], `unknown-${i}`));
    if (!map.has(key)) map.set(key, item);
  });
  return [...map.values()];
}

function UrgencyBarChart({ stats }) {
  const rows = [["긴급", stats.urgent], ["높음", stats.high], ["주의", stats.watch], ["정상", stats.normal]];
  const sum = rows.reduce((acc, [, v]) => acc + v, 0);
  const max = Math.max(...rows.map(([, v]) => v), 1);

  return (
    <section className="jin-section">
      <div className="jin-chart-head">
        <h2 className="jin-chart-title">긴급도별 품목 현황 그래프</h2>
        <span className="jin-chart-sum">집계 합계: {fmt(sum)}개</span>
      </div>
      <div className="jin-chart-list">
        {rows.map(([label, val]) => {
          const pct = sum > 0 ? ((val / sum) * 100).toFixed(1) : "0.0";
          return (
            <div key={label} className={TIER_META[label].cls}>
              <div className="jin-chart-row-head">
                <span className="jin-chart-label">{label}</span>
                <span>{fmt(val)}개 ({pct}%)</span>
              </div>
              <div className="jin-chart-track">
                {/* 막대 너비는 데이터에 따라 달라지므로 인라인 유지 */}
                <div className="jin-chart-fill" style={{ width: `${Math.max((val / max) * 100, val > 0 ? 4 : 0)}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [category, setCategory] = useState("전체");
  const [tier, setTier] = useState("전체");
  const [search, setSearch] = useState("");
  const [searched, setSearched] = useState(false);

  const loadDashboard = useCallback(async (filters = {}) => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (filters.category && filters.category !== "전체") qs.set("category", filters.category);
      if (filters.tier && filters.tier !== "전체") qs.set("tier", filters.tier);
      if (filters.search?.trim()) qs.set("search", filters.search.trim());
      const url = qs.toString() ? `${API_URL}?${qs}` : API_URL;

      const res = await fetch(url, { headers: { Accept: "application/json" } });
      const text = await res.text();
      const ct = res.headers.get("content-type") || "";
      if (!res.ok) throw new Error(`API 오류: ${res.status}\n${text.slice(0, 400)}`);
      if (!ct.includes("application/json")) throw new Error(`JSON이 아닌 응답\n주소: ${url}\n유형: ${ct}\n${text.slice(0, 250)}`);
      setData(JSON.parse(text));
    } catch (e) {
      setData(null);
      setError(e.message || "데이터를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const stats = useMemo(() => {
    const st = data?.stats ?? {};
    return {
      total: num(pick(st, ["total", "total_items", "total_count"], 0)),
      urgent: num(pick(st, ["urgent", "urgent_count", "emergency"], 0)),
      high: num(pick(st, ["high", "high_count"], 0)),
      watch: num(pick(st, ["watch", "watch_count", "caution"], 0)),
      normal: num(pick(st, ["normal", "normal_count"], 0)),
    };
  }, [data]);

  const allItems = useMemo(() => normalizeItems(data), [data]);

  const searchRows = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return allItems
      .filter((it) => {
        const t = getTier(it);
        if (t === "정상") return false;
        if (category !== "전체" && pick(it, ["category", "category_name"]) !== category) return false;
        if (tier !== "전체" && t !== tier) return false;
        if (kw && !String(pick(it, ["item_id", "itemId", "id"])).toLowerCase().includes(kw)) return false;
        return true;
      })
      .sort((a, b) => {
        const dA = getNumOrNull(a, ["days_of_cover", "daysOfCover", "days_left"]);
        const dB = getNumOrNull(b, ["days_of_cover", "daysOfCover", "days_left"]);
        if (dA === null && dB !== null) return 1;
        if (dB === null && dA !== null) return -1;
        if (dA !== null && dB !== null && dA !== dB) return dA - dB;
        const dailyDiff = num(pick(b, ["daily_demand", "dailyDemand"], 0)) - num(pick(a, ["daily_demand", "dailyDemand"], 0));
        if (dailyDiff) return dailyDiff;
        const fcDiff = num(pick(b, ["forecasted_demand_next_7d", "forecastedDemandNext7d", "forecast"], 0)) - num(pick(a, ["forecasted_demand_next_7d", "forecastedDemandNext7d", "forecast"], 0));
        return fcDiff || getShortage(b) - getShortage(a);
      })
      .map((item, idx) => ({ ...item, display_rank: idx + 1 }));
  }, [allItems, category, tier, search]);

  const categories = useMemo(() => {
    if (!Array.isArray(data?.categories)) return DEFAULT_CATEGORIES;
    return data.categories.map((c) => (typeof c === "string" ? c : c.category ?? c.name)).filter(Boolean);
  }, [data]);

  const lastQuery = useRef(queryKey({ category: "전체", tier: "전체", search: "" }));

  const runSearch = useCallback((filters) => {
    lastQuery.current = queryKey(filters);
    return loadDashboard(filters);
  }, [loadDashboard]);

  // 첫 검색 이후에는 필터가 바뀔 때마다 자동으로 다시 조회
  useEffect(() => {
    if (!searched) return;
    const filters = { category, tier, search };
    if (queryKey(filters) === lastQuery.current) return;
    const t = setTimeout(() => runSearch(filters), 300); // 입력 중에는 0.3초 기다렸다가 요청
    return () => clearTimeout(t);
  }, [searched, category, tier, search, runSearch]);

  const onSearch = (e) => {
    e.preventDefault();
    setSearched(true);
    runSearch({ category, tier, search });
  };

  const onReset = () => {
    setCategory("전체");
    setTier("전체");
    setSearch("");
    setSearched(false); // 안내 문구 화면으로 복귀
    runSearch({ category: "전체", tier: "전체", search: "" });
  };

  const cards = [
    ["전체 품목", stats.total, "", "관리 중인 전체 품목"],
    ["긴급 발주", stats.urgent, TIER_META.긴급.cls, TIER_META.긴급.desc],
    ["높음", stats.high, TIER_META.높음.cls, TIER_META.높음.desc],
    ["주의", stats.watch, TIER_META.주의.cls, TIER_META.주의.desc],
    ["정상", stats.normal, TIER_META.정상.cls, TIER_META.정상.desc],
  ];

  const columns = [
    ["순위", (r, i) => <strong>{r.display_rank ?? i + 1}</strong>],
    ["품목 ID", (r) => pick(r, ["item_id", "itemId", "id"])],
    ["카테고리", (r) => pick(r, ["category", "category_name"])],
    ["구역", (r) => r.zone ?? "-"],
    ["긴급도", (r) => {
      const t = getTier(r);
      const m = TIER_META[t] ?? TIER_META.정상;
      return <span className={`jin-badge ${m.cls}`}>{t}</span>;
    }],
    ["현재 재고", (r) => fmt(getStock(r))],
    ["재주문 기준", (r) => fmt(getReorder(r))],
    ["부족 수량", (r) => fmt(getShortage(r))],
    ["일일 수요", (r) => fmt(num(pick(r, ["daily_demand", "dailyDemand"], 0)))],
    ["7일 예측 수요", (r) => fmt(num(pick(r, ["forecasted_demand_next_7d", "forecastedDemandNext7d", "forecast"], 0)))],
    ["리드타임", (r) => {
      const lt = getNumOrNull(r, ["lead_time_days", "leadTimeDays", "lead_time"]);
      return lt === null ? "-" : `${fmt(lt)}일`;
    }],
    ["소진 예상", (r) => {
      const d = getNumOrNull(r, ["days_of_cover", "daysOfCover", "days_left"]);
      return d === null ? "-" : `${d.toFixed(1)}일`;
    }],
  ];

  return (
    <div className="jin-dashboard">
      <h1>재고 현황 대시보드</h1>

      {error && (
        <div className="jin-box jin-box-error">
          <strong>데이터 로딩 오류</strong>{"\n\n"}{error}
        </div>
      )}
      {loading && <div className="jin-box">재고 데이터를 불러오는 중입니다...</div>}

      {data && (
        <>
          <div className="jin-cards">
            {cards.map(([label, val, cls, desc]) => (
              <div key={label} className={`jin-card ${cls}`}>
                <div className="jin-card-label">{label}</div>
                <div className="jin-card-value">{fmt(val)}</div>
                <div className="jin-card-desc">{desc}</div>
              </div>
            ))}
          </div>

          <UrgencyBarChart stats={stats} />

          <section className="jin-section">
            <h2 className="jin-section-title">긴급도 및 품목 검색</h2>
            <form className="jin-form" onSubmit={onSearch}>
              <select className="jin-control" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="전체">전체 카테고리</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select className="jin-control" value={tier} onChange={(e) => setTier(e.target.value)}>
                <option value="전체">전체 긴급도</option>
                {["긴급", "높음", "주의"].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <input
                className="jin-control jin-control-grow"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="품목 ID 입력"
              />
              <button type="submit" className="jin-btn jin-btn-primary" disabled={loading}>
                {loading ? "검색 중..." : "검색"}
              </button>
              <button type="button" className="jin-btn" onClick={onReset}>초기화</button>
            </form>

            {searched ? (
              <>
                <div className="jin-box">
                  <strong>검색 결과 순위 기준</strong>
                  <div className="jin-box-note">
                    1순위: 재고 소진 예상 일수 오름차순 · 2순위: 일일 수요량 내림차순 · 3순위: 7일 예측 수요량 내림차순 · 4순위: 부족 수량 내림차순
                  </div>
                </div>
                <h3>검색 결과</h3>
                {!searchRows.length ? (
                  <div className="jin-empty">
                    검색 결과가 없습니다.<br /><small>품목 ID 또는 검색 조건을 확인해주세요.</small>
                  </div>
                ) : (
                  <div className="jin-table-wrap">
                    <table>
                      <thead>
                        <tr>{columns.map(([h]) => <th key={h}>{h}</th>)}</tr>
                      </thead>
                      <tbody>
                        {searchRows.map((row, idx) => (
                          <tr key={`${pick(row, ["item_id", "itemId", "id"])}-${idx}`}>
                            {columns.map(([h, cell]) => <td key={h}>{cell(row, idx)}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <div className="jin-intro">
                <div className="jin-intro-title">품목 검색을 진행해주세요.</div>
                <div className="jin-intro-desc">검색 전에는 순위와 품목 목록이 표시되지 않습니다.</div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
