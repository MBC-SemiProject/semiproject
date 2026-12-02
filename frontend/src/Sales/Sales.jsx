import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    PointElement,
    LineElement,
    ArcElement,
    Title,
    Tooltip,
    Legend
} from 'chart.js';
import { Bar, Line, Doughnut } from 'react-chartjs-2';
import '../css/Sales.css';

ChartJS.register(
    CategoryScale,
    LinearScale,
    BarElement,
    PointElement,
    LineElement,
    ArcElement,
    Title,
    Tooltip,
    Legend
);

// 도넛 차트와 범례가 같은 배열을 쓰므로 색/순서가 어긋나지 않음
const CATEGORY_COST = [
    { name: 'Groceries',   value: 35, color: '#10b981' },
    { name: 'Electronics', value: 25, color: '#3b82f6' },
    { name: 'Automotive',  value: 20, color: '#f59e0b' },
    { name: 'Pharma',      value: 12, color: '#8b5cf6' },
    { name: 'Apparel',     value: 8,  color: '#ec4899' },
];

const VIEW_MODES = [
    { key: 'table', label: '📋 테이블' },
    { key: 'bar',   label: '📊 바 그래프' },
    { key: 'line',  label: '📈 꺾은선' },
];

const fmt = (n) => Number(n ?? 0).toLocaleString();

function Sales() {
    const [stats, setStats] = useState([]);
    const [viewMode, setViewMode] = useState('table'); // 'table' | 'bar' | 'line'

    useEffect(() => {
        axios.get('/api/sales/monthly-stats')
            .then(res => {
                if (res.data.status === 'success') {
                    setStats(res.data.data);
                }
            })
            .catch(err => console.error('재무 데이터 로딩 실패:', err));
    }, []);

    // 이번 달 최신 데이터 (없으면 샘플값)
    const currentMonthData = stats.length > 0 ? stats[0] : {
        total_revenue: 2830000,
        total_holding_cost: 215400,
        total_handling_cost: 132323,
        net_profit: 2482277
    };

    // 영업이익률 = 순수익 / 매출
    const profitMargin = currentMonthData.total_revenue > 0
        ? ((currentMonthData.net_profit / currentMonthData.total_revenue) * 100).toFixed(1)
        : '0.0';

    // 월별 재무 정산 차트 데이터 (오래된 달 → 최신 달)
    const sorted = [...stats].sort((a, b) =>
        String(a.target_month).localeCompare(String(b.target_month))
    );
    const financialChartData = {
        labels: sorted.map(item => item.target_month),
        datasets: [
            {
                label: '총 매출 (Revenue)',
                data: sorted.map(item => item.total_revenue),
                backgroundColor: 'rgba(16, 185, 129, 0.6)',
                borderColor: '#10b981',
                borderWidth: 2,
                tension: 0.3,
            },
            {
                label: '순수익 (Net Profit)',
                data: sorted.map(item => item.net_profit),
                backgroundColor: 'rgba(59, 130, 246, 0.6)',
                borderColor: '#3b82f6',
                borderWidth: 2,
                tension: 0.3,
            }
        ],
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false, // .chart-box 높이에 맞춤
        plugins: {
            legend: { position: 'top', labels: { color: '#ffffff' } },
            tooltip: {
                callbacks: {
                    label: (ctx) => `${ctx.dataset.label}: $${fmt(ctx.parsed.y)}`,
                },
            },
        },
        scales: {
            x: { ticks: { color: '#9ca3af' }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: {
                ticks: { color: '#9ca3af', callback: (v) => `$${fmt(v)}` },
                grid: { color: 'rgba(255,255,255,0.05)' },
            },
        },
    };

    // 좌측 도넛 차트 데이터
    const doughnutData = {
        labels: CATEGORY_COST.map(c => c.name),
        datasets: [{
            data: CATEGORY_COST.map(c => c.value),
            backgroundColor: CATEGORY_COST.map(c => c.color),
            borderWidth: 0,
        }]
    };

    const doughnutOptions = {
        cutout: '70%',
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    label: (ctx) => `${ctx.label}: ${ctx.parsed}%`,
                },
            },
        },
    };

    return (
        <div className="sales-container">
            {/* 1. 상단 KPI 카드 4개 */}
            <div className="kpi-grid">
                <div className="kpi-card">
                    <div className="kpi-title">이번 달 총 매출 (Total Revenue)</div>
                    <div className="kpi-value">${fmt(currentMonthData.total_revenue)}</div>
                    <span className="kpi-badge">+6.2% 전월 대비</span>
                </div>
                <div className="kpi-card">
                    <div className="kpi-title">총 보관 비용 (Holding Cost)</div>
                    <div className="kpi-value" style={{ color: '#f59e0b' }}>${fmt(currentMonthData.total_holding_cost)}</div>
                    <div className="kpi-desc">창고 적재 및 유지 비용</div>
                </div>
                <div className="kpi-card">
                    <div className="kpi-title">총 핸들링 비용 (Handling Cost)</div>
                    <div className="kpi-value" style={{ color: '#38bdf8' }}>${fmt(currentMonthData.total_handling_cost)}</div>
                    <div className="kpi-desc">입출고 분류 및 피킹 비용</div>
                </div>
                <div className="kpi-card">
                    <div className="kpi-title">예상 순수익 (Net Profit)</div>
                    <div className="kpi-value" style={{ color: '#10b981' }}>${fmt(currentMonthData.net_profit)}</div>
                    <span className="kpi-badge">영업이익률 {profitMargin}%</span>
                </div>
            </div>

            {/* 2. 하단 메인 그리드 */}
            <div className="main-grid">
                {/* 좌측: 도넛 차트 + 범례 */}
                <div className="panel-card">
                    <h3 className="panel-title">카테고리별 물류 비용 구조</h3>
                    <p className="panel-subtitle">5대 주요 카테고리 보관·핸들링 비용 비중</p>

                    <div className="doughnut-wrap">
                        <Doughnut data={doughnutData} options={doughnutOptions} />
                    </div>

                    <ul className="chart-legend">
                        {CATEGORY_COST.map((c) => (
                            <li key={c.name} className="legend-item">
                                <span className="legend-dot" style={{ '--dot-color': c.color }} />
                                <span className="legend-name">{c.name}</span>
                                <span className="legend-value">{c.value}%</span>
                            </li>
                        ))}
                    </ul>
                </div>

                {/* 우측: 월별 재무 정산 (테이블 ↔ 바 ↔ 꺾은선) */}
                <div className="panel-card">
                    <div className="panel-header">
                        <div>
                            <h3 className="panel-title">월별 재무 정산 내역 (monthly_financial_stats)</h3>
                            <p className="panel-subtitle">월별 총 매출, 보관 비용, 핸들링 비용 및 순수익 스냅샷</p>
                        </div>

                        <div className="view-toggle">
                            {VIEW_MODES.map((m) => (
                                <button
                                    key={m.key}
                                    type="button"
                                    onClick={() => setViewMode(m.key)}
                                    className={`view-toggle-btn ${viewMode === m.key ? 'active' : ''}`}
                                >
                                    {m.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {viewMode === 'table' && (
                        <div className="table-wrap">
                            <table className="fin-table">
                                <thead>
                                    <tr>
                                        <th>대상 연월</th>
                                        <th className="num">총 매출</th>
                                        <th className="num">총 보관 비용</th>
                                        <th className="num">총 핸들링 비용</th>
                                        <th className="num">순수익 (NET PROFIT)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {stats.length > 0 ? stats.map((row, idx) => (
                                        <tr key={idx}>
                                            <td className="month">{row.target_month}</td>
                                            <td className="num">${fmt(row.total_revenue)}</td>
                                            <td className="num text-amber">${fmt(row.total_holding_cost)}</td>
                                            <td className="num text-sky">${fmt(row.total_handling_cost)}</td>
                                            <td className="num text-green">${fmt(row.net_profit)}</td>
                                        </tr>
                                    )) : (
                                        <tr>
                                            <td colSpan="5" className="empty">데이터가 없습니다.</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {viewMode === 'bar' && (
                        <div className="chart-box">
                            <Bar data={financialChartData} options={chartOptions} />
                        </div>
                    )}

                    {viewMode === 'line' && (
                        <div className="chart-box">
                            <Line data={financialChartData} options={chartOptions} />
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default Sales;
