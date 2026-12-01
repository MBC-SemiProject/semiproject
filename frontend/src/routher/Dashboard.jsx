import React, { useEffect, useRef, useState } from "react";
import Plotly from "plotly.js-dist-min";
import "../css/style.css";

const API_BASE = "http://127.0.0.1:8000";

export default function Dashboard() {
  const [data, setData] = useState({
    stats: { total: 0, urgent_count: 0, urgent: 0, high: 0, watch: 0, normal: 0, order_total: 0 },
    grouped_top10: [],
    categories: [],
    has_search: false,
  });
  const [category, setCategory] = useState("전체");
  const [tier, setTier] = useState("전체");
  const [search, setSearch] = useState("");

  const barRef = useRef(null);
  const pieRef = useRef(null);

  const fetchDashboard = async (params = { category: "전체", tier: "전체", search: "" }) => {
    const query = new URLSearchParams(params).toString();
    const res = await fetch(`${API_BASE}/api/dashboard?${query}`);
    const json = await res.json();
    setData(json);
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  useEffect(() => {
    const { urgent, high, watch, normal } = data.stats;
    const labels = ["긴급", "높음", "주의", "정상"];
    const values = [urgent, high, watch, normal];
    const colors = ["#f87171", "#fb923c", "#facc15", "#4ade80"];
    const dark = { paper_bgcolor: "#131a26", plot_bgcolor: "#131a26", font: { color: "#e5ecf5" }, autosize: true };

    if (barRef.current) {
      Plotly.newPlot(
        barRef.current,
        [{ x: labels, y: values, type: "bar", text: values, textposition: "auto", marker: { color: colors } }],
        { ...dark, title: "긴급도별 상품 현황", margin: { t: 50, b: 50, l: 50, r: 20 }, xaxis: { gridcolor: "#263247" }, yaxis: { gridcolor: "#263247" } },
        { responsive: true }
      );
    }
    if (pieRef.current) {
      Plotly.newPlot(
        pieRef.current,
        [{ labels, values, type: "pie", hole: 0.4, marker: { colors, line: { color: "#131a26", width: 2 } } }],
        { ...dark, title: "전체 상품 구성 비율", margin: { t: 50, b: 20, l: 20, r: 20 }, legend: { font: { color: "#e5ecf5" } } },
        { responsive: true }
      );
    }
  }, [data.stats]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchDashboard({ category, tier, search });
  };

  const handleReset = () => {
    setCategory("전체");
    setTier("전체");
    setSearch("");
    fetchDashboard({ category: "전체", tier: "전체", search: "" });
  };

  const { stats, grouped_top10, categories, has_search } = data;

  return (
    <>
      <header className="header">
        <h1>📦 Logistics AI Management System</h1>
        <p>물류 재고 분석 및 긴급 발주 관리 시스템</p>
      </header>

      <main className="container">
        <section>
          <h2>📊 재고 및 발주 현황</h2>
          <div className="kpi-grid">
            <div className="kpi-card"><span>전체 상품</span><strong>{stats.total.toLocaleString()}</strong></div>
            <div className="kpi-card"><span>발주 검토</span><strong>{stats.urgent_count.toLocaleString()}</strong></div>
            <div className="kpi-card 긴급"><span>긴급</span><strong>{stats.urgent.toLocaleString()}</strong></div>
            <div className="kpi-card 높음"><span>높음</span><strong>{stats.high.toLocaleString()}</strong></div>
            <div className="kpi-card 주의"><span>주의</span><strong>{stats.watch.toLocaleString()}</strong></div>
          </div>
        </section>

        <section>
          <h2>📈 긴급도 분석</h2>
          <div className="chart-grid">
            <div className="chart-card"><div ref={barRef} /></div>
            <div className="chart-card"><div ref={pieRef} /></div>
          </div>
        </section>

        <section className="order-summary">
          <h2>📦 발주 권장 수량</h2>
          <div className="kpi-card"><span>전체 권장 발주 수량</span><strong>{stats.order_total.toLocaleString()}개</strong></div>
        </section>

        <section>
          <h2>🔍 긴급 발주 상품 검색</h2>
          <form onSubmit={handleSearch} className="filter-form">
            <label>
              카테고리
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="전체">전체</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label>
              긴급도
              <select value={tier} onChange={(e) => setTier(e.target.value)}>
                {["전체", "긴급", "높음", "주의"].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label>
              상품 ID
              <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="상품 ID 입력" />
            </label>
            <button type="submit">검색</button>
            <button type="button" onClick={handleReset} className="reset-button">초기화</button>
          </form>
        </section>

        <section>
          <h2>🏆 카테고리별 긴급발주 상위 10개</h2>
          {!has_search ? (
            <p className="description">카테고리, 긴급도, 또는 상품 ID를 입력하고 검색 버튼을 눌러 결과를 확인하세요.</p>
          ) : grouped_top10.length > 0 ? (
            <>
              <p className="description">검색 조건에 맞는 긴급 발주 품목을 카테고리별로 묶어 표시합니다.</p>
              {grouped_top10.map((group) => (
                <div className="category-group" key={group.category}>
                  <h3>📁 {group.category} <span className="group-count">({group.count}건)</span></h3>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>순위</th><th>상품 ID</th><th>카테고리</th><th>구역</th><th>현재고</th>
                          <th>재주문점</th><th>부족 수량</th><th>소진 예상</th><th>리드타임</th><th>긴급도</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.rows.map((item) => (
                          <tr key={item.item_id}>
                            <td>{item.category_rank}</td>
                            <td>{item.item_id}</td>
                            <td>{item.category}</td>
                            <td>{item.zone}</td>
                            <td>{Math.round(item.stock_level).toLocaleString()}</td>
                            <td>{Math.round(item.reorder_point).toLocaleString()}</td>
                            <td className="shortage">{Math.round(item.shortage_qty).toLocaleString()}</td>
                            <td>{Number(item.days_of_cover).toFixed(1)}</td>
                            <td>{Math.round(item.lead_time_days).toLocaleString()}</td>
                            <td><span className={`badge ${item.priority_tier}`}>{item.priority_tier}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </>
          ) : (
            <div className="table-wrap">
              <table><tbody><tr><td colSpan={10}>검색 결과가 없습니다.</td></tr></tbody></table>
            </div>
          )}

          <div className="download-buttons">
            <a href={`${API_BASE}/download/csv`}>CSV 다운로드</a>
            <a href={`${API_BASE}/download/excel`}>Excel 다운로드</a>
          </div>
        </section>

        <footer>Logistics AI Management System | Inventory Monitoring</footer>
      </main>
    </>
  );
}