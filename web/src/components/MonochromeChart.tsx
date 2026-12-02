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

    const ink = isDark ? "#ffffff" : "#0a0a0a";
    const muted = isDark ? "#a3a3a3" : "#52525b";
    const grid = isDark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.08)";

    const config: ChartConfiguration<"bar"> = {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            data: values,
            backgroundColor: ink,
            borderRadius: 6,
            barPercentage: 0.68,
          },
        ],
      },
      options: {
        indexAxis: horizontal ? "y" : "x",
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 180 },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: ink,
            titleColor: isDark ? "#000000" : "#ffffff",
            bodyColor: isDark ? "#000000" : "#ffffff",
            cornerRadius: 6,
          },
        },
        scales: {
          x: {
            beginAtZero: !horizontal,
            grid: horizontal ? { color: grid } : { display: false },
            ticks: { color: horizontal ? muted : ink, font: { family: "ui-monospace, monospace", size: 11 } },
          },
          y: {
            beginAtZero: horizontal,
            grid: horizontal ? { display: false } : { color: grid },
            ticks: { color: horizontal ? ink : muted, font: { size: 11.5 } },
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

    const ink = isDark ? "#ffffff" : "#0a0a0a";
    const muted = isDark ? "#a3a3a3" : "#52525b";
    const grid = isDark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.08)";
    const palette = isDark
      ? ["#ffffff", "#cccccc", "#999999", "#666666", "#404040"]
      : ["#0a0a0a", "#404040", "#737373", "#a3a3a3", "#d4d4d4"];

    chartRef.current = new Chart(canvas, {
      type: "bar",
      data: {
        labels: months,
        datasets: datasets.map((ds, idx) => ({
          label: ds.label,
          data: ds.data,
          backgroundColor: palette[idx % palette.length],
          borderColor: ink,
          borderRadius: 4,
          borderWidth: idx === 4 ? 1 : 0,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 180 },
        plugins: {
          legend: {
            position: "bottom",
            labels: { color: ink, boxWidth: 12, font: { family: "ui-monospace, monospace", size: 11 } },
          },
        },
        scales: {
          x: {
            stacked: true,
            grid: { display: false },
            ticks: { color: muted, font: { family: "ui-monospace, monospace", size: 11 } },
          },
          y: {
            stacked: true,
            beginAtZero: true,
            grid: { color: grid },
            ticks: { color: muted, font: { family: "ui-monospace, monospace", size: 11 } },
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
