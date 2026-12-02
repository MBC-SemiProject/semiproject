import { useEffect, useState } from "react";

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
    <section
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        width: "100%",
        textAlign: "left",
      }}
    >
      {/* 상단 헤더 & 정렬 버튼 카드 */}
      <div
        style={{
          backgroundColor: "#0b1329",
          border: "1px solid #1e293b",
          borderRadius: "0.75rem",
          padding: "1.125rem 1.35rem",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.75rem",
        }}
      >
        <div>
          <h3
            style={{
              margin: 0,
              fontSize: "1.05rem",
              fontWeight: 700,
              color: "#f8fafc",
            }}
          >
            카테고리별 상위 10개 품목 조회
          </h3>
          <p
            style={{
              margin: "0.25rem 0 0",
              fontSize: "0.8rem",
              color: "#94a3b8",
            }}
          >
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
          {METRICS.map((m) => {
            const active = metric === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setMetric(m.key)}
                style={{
                  padding: "0.45rem 0.8rem",
                  borderRadius: "0.5rem",
                  fontSize: "0.78rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  border: active ? "1px solid #10b981" : "1px solid #334155",
                  backgroundColor: active ? "rgba(16, 185, 129, 0.16)" : "#0f172a",
                  color: active ? "#34d399" : "#e2e8f0",
                  transition: "all 0.15s ease",
                }}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 카테고리 선택 바 */}
      <div
        style={{
          backgroundColor: "#0b1329",
          border: "1px solid #1e293b",
          borderRadius: "0.75rem",
          padding: "0.9rem 1.35rem",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.75rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <label
            htmlFor="category-select"
            style={{
              fontSize: "0.88rem",
              fontWeight: 700,
              color: "#f1f5f9",
            }}
          >
            카테고리 선택 (5개):
          </label>
          <select
            id="category-select"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setMetric("avg_std_dev");
            }}
            style={{
              backgroundColor: "#020617",
              color: "#ffffff",
              border: "1px solid #334155",
              borderRadius: "0.5rem",
              padding: "0.42rem 0.85rem",
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
              outline: "none",
            }}
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
          {CATEGORIES.join(" · ")}
        </div>
      </div>

      {/* 상위 10개 품목 테이블 카드 */}
      <div
        style={{
          backgroundColor: "#0b1329",
          border: "1px solid #1e293b",
          borderRadius: "0.75rem",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "0.95rem 1.35rem",
            borderBottom: "1px solid #1e293b",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.75rem",
          }}
        >
          <div
            style={{
              fontSize: "0.88rem",
              fontWeight: 700,
              color: "#34d399",
            }}
          >
            {selectedCategory} 카테고리 상위 10개 품목 (정렬 기준: {METRIC_LABEL_MAP[metric] || metric})
          </div>
          <div style={{ fontSize: "0.78rem", color: "#94a3b8" }}>Top 10 Items</div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "0.88rem",
            }}
          >
            <thead>
              <tr
                style={{
                  backgroundColor: "#0f172a",
                  borderBottom: "1px solid #1e293b",
                  color: "#94a3b8",
                  fontSize: "0.78rem",
                }}
              >
                <th style={{ padding: "0.75rem 1.35rem", textAlign: "left" }}>품목 ID</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "left" }}>카테고리</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "right" }}>수요 표준편차</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "right" }}>일평균 수요</th>
                <th style={{ padding: "0.75rem 1.35rem", textAlign: "right" }}>7일 예측 수요</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    style={{
                      padding: "1.5rem",
                      textAlign: "center",
                      color: "#94a3b8",
                    }}
                  >
                    데이터를 불러오는 중...
                  </td>
                </tr>
              ) : errorMsg ? (
                <tr>
                  <td
                    colSpan={5}
                    style={{
                      padding: "1.5rem",
                      textAlign: "center",
                      color: "#fb7185",
                    }}
                  >
                    {errorMsg}
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    style={{
                      padding: "1.5rem",
                      textAlign: "center",
                      color: "#94a3b8",
                    }}
                  >
                    표시할 품목이 없습니다.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr
                    key={`${item.item_id}-${idx}`}
                    style={{
                      borderBottom: "1px solid rgba(30, 41, 59, 0.75)",
                      backgroundColor: idx % 2 === 0 ? "transparent" : "rgba(15, 23, 42, 0.35)",
                    }}
                  >
                    <td
                      style={{
                        padding: "0.72rem 1.35rem",
                        fontWeight: 700,
                        color: "#f8fafc",
                        textAlign: "left",
                      }}
                    >
                      {item.item_id}
                    </td>
                    <td
                      style={{
                        padding: "0.72rem 1rem",
                        color: "#cbd5e1",
                        textAlign: "left",
                      }}
                    >
                      {item.category}
                    </td>
                    <td
                      style={{
                        padding: "0.72rem 1rem",
                        fontWeight: 600,
                        color: "#fbbf24",
                        textAlign: "right",
                      }}
                    >
                      {Number(item.avg_std_dev ?? 0).toFixed(2)}
                    </td>
                    <td
                      style={{
                        padding: "0.72rem 1rem",
                        color: "#e2e8f0",
                        textAlign: "right",
                      }}
                    >
                      {Number(item.avg_daily_demand ?? 0).toFixed(2)}
                    </td>
                    <td
                      style={{
                        padding: "0.72rem 1.35rem",
                        fontWeight: 700,
                        color: "#34d399",
                        textAlign: "right",
                      }}
                    >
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