import { useEffect, useState } from "react";
import "../css/CategoryTopItemsSection.css";

const CATEGORIES = [
  "Electronics",
  "Pharma",
  "Automotive",
  "Groceries",
  "Apparel",
];

const METRICS = [
  { key: "avg_std_dev", label: "수요 표준편차 높은순" },
  { key: "avg_daily_demand", label: "일평균 수요 높은순" },
  { key: "avg_forecast_7d", label: "7일 예측 수요 높은순" },
];

const METRIC_LABEL_MAP = {
  avg_std_dev: "수요 표준편차 높은순",
  avg_daily_demand: "일평균 수요 높은순",
  avg_forecast_7d: "7일 예측 수요 높은순",
};

const API_BASE_URL = "http://127.0.0.1:8000";

export default function CategoryTopItemsSection() {
  const [selectedCategory, setSelectedCategory] = useState("Electronics");
  const [metric, setMetric] = useState("avg_std_dev");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let ignore = false;

    async function fetchTopItems() {
      setLoading(true);
      setErrorMsg("");

      try {
        const params = new URLSearchParams({
          category: selectedCategory,
          metric,
          limit: "10",
        });
        const res = await fetch(`${API_BASE_URL}/api/category/top-items?${params.toString()}`);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const json = await res.json();
        if (!ignore) {
          setItems(Array.isArray(json.data) ? json.data : []);
        }
      } catch (err) {
        if (!ignore) {
          setErrorMsg(`상위 품목 조회 실패: ${err.message}`);
          setItems([]);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    fetchTopItems();
    return () => {
      ignore = true;
    };
  }, [selectedCategory, metric]);

  return (
    <section className="cts-wrapper">
      {/* 상단 헤더 & 정렬 버튼 카드 */}
      <div className="cts-card">
        <div>
          <h3 className="cts-title">
            카테고리별 상위 10개 품목 조회
          </h3>
          <p className="cts-subtitle"></p>
        </div>

        <div className="cts-metrics-group">
          {METRICS.map((m) => {
            const active = metric === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setMetric(m.key)}
                className={`cts-metric-btn ${active ? "active" : ""}`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 카테고리 선택 바 */}
      <div className="cts-category-bar">
        <div className="cts-category-left">
          <label htmlFor="category-select" className="cts-label">
            카테고리 선택 (5개):
          </label>
          <select
            id="category-select"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setMetric("avg_std_dev");
            }}
            className="cts-select"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="cts-category-list-text">
          {CATEGORIES.join(" · ")}
        </div>
      </div>

      {/* 상위 10개 품목 테이블 카드 */}
      <div className="cts-table-card">
        <div className="cts-table-header">
          <div className="cts-table-title">
            {selectedCategory} 카테고리 상위 10개 품목 (정렬 기준: {METRIC_LABEL_MAP[metric] || metric})
          </div>
          <div className="cts-table-sub">Top 10 Items</div>
        </div>

        <div className="cts-table-scroll">
          <table className="cts-table">
            <thead>
              <tr className="cts-th-row">
                <th className="cts-th-left">품목 ID</th>
                <th className="cts-th-center-left">카테고리</th>
                <th className="cts-th-right">수요 표준편차</th>
                <th className="cts-th-right">일평균 수요</th>
                <th className="cts-th-right-end">7일 예측 수요</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="cts-message-cell">
                    데이터를 불러오는 중...
                  </td>
                </tr>
              ) : errorMsg ? (
                <tr>
                  <td colSpan={5} className="cts-error-cell">
                    {errorMsg}
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="cts-message-cell">
                    표시할 품목이 없습니다.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr
                    key={`${item.item_id}-${idx}`}
                    className={`cts-tr ${idx % 2 !== 0 ? "cts-tr-even" : ""}`}
                  >
                    <td className="cts-td-id">
                      {item.item_id}
                    </td>
                    <td className="cts-td-category">
                      {item.category}
                    </td>
                    <td className="cts-td-std">
                      {Number(item.avg_std_dev ?? 0).toFixed(2)}
                    </td>
                    <td className="cts-td-demand">
                      {Number(item.avg_daily_demand ?? 0).toFixed(2)}
                    </td>
                    <td className="cts-td-forecast">
                      {Number(item.avg_forecast_7d ?? 0).toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}