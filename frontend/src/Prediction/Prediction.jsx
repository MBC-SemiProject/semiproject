import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import '../css/Prediction.css';

export default function Prediction() {
  const [summary, setSummary] = useState({
    total_items: 0,
    total_stock: 0,
    urgent_count: 0,
    demand_growth_rate: 0.0,
  });
  const [trendData, setTrendData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPredictionData = async () => {
      try {
        setLoading(true);
        const [summaryRes, trendRes] = await Promise.all([
          axios.get('http://localhost:8000/api/prediction/summary'),
          axios.get('http://localhost:8000/api/prediction/forecast-trend'),
        ]);

        if (summaryRes.data) {
          setSummary(summaryRes.data);
        }
        if (trendRes.data && Array.isArray(trendRes.data.trend)) {
          setTrendData(trendRes.data.trend);
        }
      } catch (error) {
        console.error('수요 예측 데이터 로드 실패:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchPredictionData();
  }, []);

  const growthRate = Number(summary.demand_growth_rate || 0);
  const formattedGrowth = `${growthRate >= 0 ? '+' : ''}${growthRate.toFixed(1)}%`;

  return (
    <div className="pred-wrapper">
      {/* 향후 7일 예측 수요 증가율 카드 */}
      <div className="pred-kpi-card">
        <div className="pred-kpi-header">
          <span className="pred-kpi-title">향후 7일 예측 수요 증가율</span>
          <div className="pred-kpi-icon-box">
            <TrendingUp size={18} color="#10b981" />
          </div>
        </div>
        <div className="pred-kpi-body">
          <span className={`pred-kpi-value ${growthRate < 0 ? 'negative' : ''}`}>
            {loading ? '...' : formattedGrowth}
          </span>
          <span className="pred-kpi-sub">전주 대비</span>
        </div>
      </div>

      {/* 7일 수요 예측 추이 차트 */}
      <div className="pred-chart-card">
        <div className="pred-chart-header">
          <div>
            <h3 className="pred-chart-title">7일 수요 예측 추이</h3>
            <p className="pred-chart-subtitle">전체 카테고리 합산 일별 수요 예측 및 실적 비교</p>
          </div>
          <div className="pred-legend">
            <span className="pred-legend-item">
              <span className="pred-dot ai" /> AI 예측 수요
            </span>
            <span className="pred-legend-item">
              <span className="pred-dot actual" /> 실제 수요
            </span>
          </div>
        </div>

        <div className="pred-chart-body">
          {loading ? (
            <div className="pred-empty-state">데이터를 불러오는 중입니다...</div>
          ) : trendData.length === 0 ? (
            <div className="pred-empty-state">표시할 최근 7일 출고/예측 데이터가 없습니다.</div>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <ComposedChart
                data={trendData}
                margin={{ top: 16, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="#1e293b"
                  strokeDasharray="3 3"
                  vertical={true}
                  horizontal={true}
                />
                <XAxis
                  dataKey="date"
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 12 }}
                  axisLine={{ stroke: '#1e293b' }}
                  tickLine={false}
                />
                <YAxis
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '13px',
                  }}
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                />
                <Bar
                  dataKey="actual_demand"
                  name="실제 수요"
                  fill="#475569"
                  radius={[6, 6, 0, 0]}
                  barSize={42}
                />
                <Line
                  type="monotone"
                  dataKey="ai_forecast"
                  name="AI 예측 수요"
                  stroke="#10b981"
                  strokeWidth={3}
                  dot={{ r: 5, fill: '#10b981', strokeWidth: 0 }}
                  activeDot={{ r: 7, fill: '#34d399' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}