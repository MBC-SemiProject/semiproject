import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const AXIS_TICK = { fill: "#94A3B8", fontSize: 12 };

const SERIES = [
  { key: "stockLevel", name: "현재고", color: "#3B82F6" },
  { key: "reorderPoint", name: "재주문점", color: "#F59E0B" },
  { key: "forecastedDemand", name: "AI 7일 예측수요", color: "#14B8A6" },
];

function CustomTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;

  return (
    <div className="inventory-chart-tooltip">
      <div className="inventory-chart-tooltip-header">
        <strong>{item.item_id}</strong>
        <span className={`jin-badge ${item.isLowStock ? "jin-badge-low" : "jin-badge-ok"}`}>
          {item.isLowStock ? "재고 부족" : "정상"}
        </span>
      </div>
      <div className="inventory-chart-tooltip-meta">
        {item.category} · 구역 {item.zone}
      </div>
      <dl>
        <div>
          <dt>현재고</dt>
          <dd>{item.stockLevel.toLocaleString()}</dd>
        </div>
        <div>
          <dt>재주문점</dt>
          <dd>{item.reorderPoint.toLocaleString()}</dd>
        </div>
        <div>
          <dt>AI 7일 예측수요</dt>
          <dd>{item.forecastedDemand.toFixed(2)}</dd>
        </div>
      </dl>
    </div>
  );
}

function InventoryBarChart({ items }) {
  const chartData = useMemo(
    () =>
      items.map((item) => {
        const stockLevel = Number(item.stock_level) || 0;
        const reorderPoint = Number(item.reorder_point) || 0;
        return {
          item_id: item.item_id,
          category: item.category,
          zone: item.zone,
          stockLevel,
          reorderPoint,
          forecastedDemand: Number((Number(item.forecasted_demand_next_7d) || 0).toFixed(2)),
          isLowStock: stockLevel <= reorderPoint,
        };
      }),
    [items],
  );

  return (
    <div className="inventory-chart-card">
      <div className="inventory-chart-header">
        <h3 className="inventory-chart-title">품목별 재고 비교</h3>
        <p className="inventory-chart-subtitle">현재고 · 재주문점 · AI 7일 예측수요</p>
      </div>

      {chartData.length === 0 ? (
        <div className="inventory-chart-empty">선택한 필터 조건에 해당하는 품목이 없습니다.</div>
      ) : (
        <ResponsiveContainer width="100%" height={460}>
          <BarChart
            data={chartData}
            margin={{ top: 20, right: 24, left: 8, bottom: 16 }}
            barGap={6}
            barCategoryGap="24%"
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#1E293B" />
            <XAxis
              dataKey="item_id"
              interval={0}
              tick={AXIS_TICK}
              axisLine={{ stroke: "#1E293B" }}
              tickLine={false}
            />
            <YAxis
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value) => value.toLocaleString()}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(59, 130, 246, 0.08)" }} />
            <Legend
              iconType="circle"
              formatter={(value) => <span style={{ color: "#CBD5E1" }}>{value}</span>}
            />
            {SERIES.map((series) => (
              <Bar
                key={series.key}
                dataKey={series.key}
                name={series.name}
                fill={series.color}
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export default InventoryBarChart;
