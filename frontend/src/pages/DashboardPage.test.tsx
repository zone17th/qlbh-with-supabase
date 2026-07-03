import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const dashboardQuery = vi.hoisted(() => ({
  data: {
    summary: {
      totalOrders: 4,
      shippedOrders: 2,
      cancelledOrders: 1,
      paymentPendingOrders: 1,
      pendingShippingOrders: 1,
      totalRevenue: 2000000,
      totalCost: 1200000,
      totalProfit: 800000,
      dailyStatistics: [{
        date: "2026-07-03",
        revenue: 2000000,
        cost: 1200000,
        profit: 800000,
        orderCount: 4,
        shippedOrders: 2,
      }],
      categoryRevenues: [],
    },
    topProducts: [],
  },
  error: null,
  isError: false,
  isFetching: false,
  isLoading: false,
  refetch: vi.fn(),
}));

vi.mock("../hooks/useDashboardSummary", () => ({
  useDashboardSummary: vi.fn(() => dashboardQuery),
}));

vi.mock("../components/DatePicker", () => ({
  DatePicker: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
    <input aria-label="Ngày" value={value} onChange={(event) => onChange(event.currentTarget.value)} />
  ),
}));

vi.mock("recharts", () => {
  const Box = () => <div />;
  return {
    Area: Box,
    AreaChart: Box,
    Bar: Box,
    BarChart: Box,
    CartesianGrid: Box,
    Cell: Box,
    ComposedChart: Box,
    Legend: Box,
    Line: Box,
    Pie: Box,
    PieChart: Box,
    ResponsiveContainer: Box,
    Tooltip: Box,
    XAxis: Box,
    YAxis: Box,
  };
});

import { DashboardPage } from "./DashboardPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("DashboardPage", () => {
  it("uses compact responsive sections for mobile and desktop", () => {
    render(<DashboardPage />);

    const kpiGrid = screen.getByText("Tổng đơn hàng").closest(".grid");
    expect(kpiGrid).toHaveClass("grid-cols-2");
    expect(kpiGrid).toHaveClass("lg:grid-cols-4");

    const title = screen.getByRole("heading", { name: "Tổng quan" });
    expect(title.closest(".rounded-2xl")).toHaveClass("bg-white");

    const dailyChart = screen.getByTestId("daily-chart-shell");
    expect(dailyChart).toHaveClass("h-64");
    expect(dailyChart).toHaveClass("md:h-80");
  });
});
