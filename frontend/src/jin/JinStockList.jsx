import { useEffect, useState } from "react";
import "../App.css";
import "../css/JinStockList.css";
import InventoryBarChart from "./InventoryBarChart";

// 백엔드(jin_stock.py) 주소. 배포 환경이 다르면 이 값만 바꾸면 됩니다.
const API_BASE = "http://localhost:8000";

const SORT_OPTIONS = [
  { value: "zone_asc", label: "창고 구역 알파벳순 (기본)" },
  { value: "item_id_asc", label: "품목 ID 오름차순" },
  { value: "urgency_asc", label: "재고 부족 긴급도순" },
  { value: "demand_desc", label: "AI 7일 예측수요 높은 순" },
  { value: "popularity_desc", label: "인기도 점수 높은 순" },
];

const isLowStock = (item) => item.stock_level <= item.reorder_point;

async function requestJson(url, options) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    const detail = typeof body?.detail === "string" ? body.detail : null;
    throw new Error(detail ?? `요청에 실패했습니다. (HTTP ${response.status})`);
  }
  return body;
}

function JinStockList() {
  const [category, setCategory] = useState("ALL");
  const [zone, setZone] = useState("ALL");
  const [sortBy, setSortBy] = useState("zone_asc");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [categories, setCategories] = useState([]);
  const [zones, setZones] = useState([]);
  const [viewMode, setViewMode] = useState("list");
  const [idInput, setIdInput] = useState("");
  const [idSearch, setIdSearch] = useState(""); // 검색 버튼/Enter로 적용된 값
  const [result, setResult] = useState({ query: null, items: [], error: "" });

  const query = new URLSearchParams({
    category,
    zone,
    sort_by: sortBy,
    low_stock_only: String(lowStockOnly),
    ...(idSearch && { item_id: idSearch }),
  }).toString();
  const loading = result.query !== query;

  // 필터를 직접 바꾸면 ID 검색은 해제 (검색 중에는 서버가 필터를 무시하므로)
  const clearIdSearch = () => {
    setIdInput("");
    setIdSearch("");
  };

  useEffect(() => {
    // 조건을 빠르게 바꿀 때 이전 응답이 최신 결과를 덮어쓰지 않도록 취소
    const controller = new AbortController();

    requestJson(`${API_BASE}/api/inventory/top10?${query}`, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setCategories(data.categories);
        // 수정 전 백엔드가 아직 실행 중이면 zones가 없으므로 빈 목록으로 처리
        setZones(data.zones ?? []);
        setResult({ query, items: data.items, error: "" });
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        setResult({ query, items: [], error: e.message });
      });

    return () => controller.abort();
  }, [query]);

  return (
    <div className="jin-stock">
      <h2>창고 재고 현황 목록 (Items Master)</h2>
      <p className="jin-desc">재주문점 이하 품목은 '재고 부족'으로 표시되며 즉시 발주 시뮬레이션이 가능합니다.</p>
      <p className="jin-desc">선택한 조건과 정렬 기준의 상위 10개 품목만 표시합니다.</p>

      <div className="jin-controls">
        <label>
          카테고리{" "}
          <select value={category} onChange={(e) => {
            setCategory(e.target.value);
            clearIdSearch();
          }}>
            <option value="ALL">전체 카테고리</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>

        <label>
          창고 구역{" "}
          <select value={zone} onChange={(e) => {
            setZone(e.target.value);
            clearIdSearch();
          }}>
            <option value="ALL">전체 구역</option>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </label>

        <label>
          정렬 기준{" "}
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => {
              setLowStockOnly(e.target.checked);
              clearIdSearch();
            }}
          />
          재고 부족 품목만 보기
        </label>

        <button
          type="button"
          className="jin-btn jin-btn-secondary"
          onClick={() => {
            setCategory("ALL");
            setZone("ALL");
            setSortBy("zone_asc");
            setLowStockOnly(false);
            clearIdSearch();
          }}
        >
          초기화
        </button>

        <form
          className="jin-search"
          onSubmit={(e) => {
            e.preventDefault();
            const keyword = idInput.trim();
            setIdSearch(keyword);
            // 빈 검색은 검색 해제일 뿐이므로 기존 필터를 유지
            if (keyword) {
              setCategory("ALL");
              setZone("ALL");
              setLowStockOnly(false);
            }
          }}
        >
          <label>
            ID
            <input
              type="text"
              placeholder="ITM10001"
              value={idInput}
              onChange={(e) => setIdInput(e.target.value)}
            />
          </label>
          <button type="submit" className="jin-btn jin-btn-secondary">
            검색
          </button>
        </form>

        <button
          type="button"
          className={`view-toggle-btn${viewMode === "chart" ? " active" : ""}`}
          aria-pressed={viewMode === "chart"}
          onClick={() => setViewMode((prev) => (prev === "list" ? "chart" : "list"))}
        >
          {viewMode === "list" ? "그래프로 보기" : "리스트로 보기"}
        </button>
      </div>

      {loading && (
        <p role="status" className="jin-message">
          불러오는 중...
        </p>
      )}
      {!loading && result.error && (
        <p role="alert" className="jin-message jin-error">
          {result.error}
        </p>
      )}

      {/* 표와 그래프는 같은 result.items를 사용하므로 필터가 똑같이 반영됨 */}
      {!loading && !result.error && viewMode === "chart" && (
        <InventoryBarChart items={result.items} />
      )}

      {!loading && !result.error && viewMode === "list" && (
        <div className="jin-table-wrap">
          <table>
            <thead>
              <tr>
                <th>품목 ID</th>
                <th>카테고리</th>
                <th>창고 구역</th>
                <th className="jin-num">현재고</th>
                <th className="jin-num">재주문점</th>
                <th className="jin-num">AI 7일 예측수요</th>
                <th>재고 상태</th>
                <th>액션</th>
              </tr>
            </thead>
            <tbody>
              {result.items.length === 0 && (
                <tr>
                  <td colSpan={8} className="jin-empty">
                    {idSearch ? "일치하는 품목 ID가 없습니다." : "조건에 맞는 품목이 없습니다."}
                  </td>
                </tr>
              )}
              {result.items.map((item) => (
                <tr key={item.item_id}>
                  <td className="jin-id">{item.item_id}</td>
                  <td>{item.category}</td>
                  <td>{item.zone}</td>
                  <td className="jin-num">{item.stock_level}</td>
                  <td className="jin-num">{item.reorder_point}</td>
                  <td className="jin-num">{item.forecasted_demand_next_7d?.toFixed(2) ?? "-"}</td>
                  <td>
                    <span className={`jin-badge ${isLowStock(item) ? "jin-badge-low" : "jin-badge-ok"}`}>
                      {isLowStock(item) ? "재고 부족" : "정상"}
                    </span>
                  </td>
                  <td>
                    {/* TODO: 추후 발주 시뮬레이션 페이지 이동 연결 */}
                    <button type="button" className="jin-btn">
                      발주 시뮬레이션
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default JinStockList;
