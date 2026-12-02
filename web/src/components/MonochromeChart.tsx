import { useEffect, useRef } from "react";
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  Tooltip,
  type ChartConfiguration,
} from "chart.js";

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

interface SingleBarProps {
  labels: string[];
  values: number[];
  horizontal?: boolean;
  isDark: boolean;
  onBarClick?: (label: string, index: number) => void;
}

export function MonochromeBarChart({ labels, values, horizontal = true, isDark, onBarClick }: SingleBarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const barColor = isDark ? "#60a5fa" : "#1e40af";
    const barHover = isDark ? "#93c5fd" : "#1d4ed8";
    const labelInk = isDark ? "#e2e8f0" : "#0f172a";
    const muted = isDark ? "#94a3b8" : "#64748b";
    const grid = isDark ? "rgba(148,163,184,0.12)" : "rgba(15,23,42,0.07)";

    const config: ChartConfiguration<"bar"> = {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            data: values,
            backgroundColor: barColor,
            hoverBackgroundColor: barHover,
            borderRadius: 4,
            barPercentage: 0.65,
          },
        ],
      },
      options: {
        indexAxis: horizontal ? "y" : "x",
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 160 },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isDark ? "#1e293b" : "#0f172a",
            titleColor: "#f8fafc",
            bodyColor: "#e2e8f0",
            cornerRadius: 6,
            padding: 10,
          },
        },
        scales: {
          x: {
            beginAtZero: !horizontal,
            border: { display: false },
            grid: horizontal ? { color: grid } : { display: false },
            ticks: { color: horizontal ? muted : labelInk, font: { family: "JetBrains Mono, ui-monospace, monospace", size: 11 } },
          },
          y: {
            beginAtZero: horizontal,
            border: { display: false },
            grid: horizontal ? { display: false } : { color: grid },
            ticks: { color: horizontal ? labelInk : muted, font: { family: "Inter, ui-sans-serif, sans-serif", size: 11.5 } },
          },
        },
        onClick: (_, elements) => {
          if (elements.length && onBarClick) {
            const idx = elements[0].index;
            onBarClick(labels[idx], idx);
          }
        },
      },
    };

    chartRef.current = new Chart(canvas, config);
    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [labels, values, horizontal, isDark, onBarClick]);

  return <canvas ref={canvasRef} />;
}

interface StackedTimelineProps {
  months: string[];
  datasets: { label: string; data: number[] }[];
  isDark: boolean;
  onMonthClick?: (ym: string) => void;
}

export function MonochromeStackedTimeline({ months, datasets, isDark, onMonthClick }: StackedTimelineProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const labelInk = isDark ? "#cbd5e1" : "#334155";
    const muted = isDark ? "#94a3b8" : "#64748b";
    const grid = isDark ? "rgba(148,163,184,0.12)" : "rgba(15,23,42,0.07)";
    const palette = isDark
      ? ["#93c5fd", "#60a5fa", "#3b82f6", "#64748b", "#334155"]
      : ["#1e3a8a", "#2563eb", "#60a5fa", "#94a3b8", "#cbd5e1"];

    chartRef.current = new Chart(canvas, {
      type: "bar",
      data: {
        labels: months,
        datasets: datasets.map((ds, idx) => ({
          label: ds.label,
          data: ds.data,
          backgroundColor: palette[idx % palette.length],
          borderRadius: 2,
          borderWidth: 0,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 160 },
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              color: labelInk,
              boxWidth: 10,
              boxHeight: 10,
              usePointStyle: true,
              pointStyle: "rectRounded",
              font: { family: "Inter, ui-sans-serif, sans-serif", size: 11.5 },
            },
          },
          tooltip: {
            backgroundColor: isDark ? "#1e293b" : "#0f172a",
            titleColor: "#f8fafc",
            bodyColor: "#e2e8f0",
            cornerRadius: 6,
            padding: 10,
          },
        },
        scales: {
          x: {
            stacked: true,
            border: { display: false },
            grid: { display: false },
            ticks: { color: muted, font: { family: "JetBrains Mono, ui-monospace, monospace", size: 11 } },
          },
          y: {
            stacked: true,
            beginAtZero: true,
            border: { display: false },
            grid: { color: grid },
            ticks: { color: muted, font: { family: "JetBrains Mono, ui-monospace, monospace", size: 11 } },
          },
        },
        onClick: (_, elements) => {
          if (elements.length && onMonthClick) {
            onMonthClick(months[elements[0].index]);
          }
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [months, datasets, isDark, onMonthClick]);

  return <canvas ref={canvasRef} />;
}
