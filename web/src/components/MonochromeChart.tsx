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

export function MonochromeBarChart({ labels, values, horizontal = true, onBarClick }: SingleBarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const config: ChartConfiguration<"bar"> = {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            data: values,
            backgroundColor: "#f2f2f4",
            hoverBackgroundColor: "#ff5533",
            borderRadius: 2,
            barPercentage: 0.6,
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
            backgroundColor: "#16161a",
            borderColor: "#25252c",
            borderWidth: 1,
            titleColor: "#f2f2f4",
            bodyColor: "#ff5533",
            cornerRadius: 6,
            padding: 10,
          },
        },
        scales: {
          x: {
            beginAtZero: !horizontal,
            border: { display: false },
            grid: horizontal ? { color: "#1c1c22" } : { display: false },
            ticks: { color: "#8b8b96", font: { family: "Recursive, ui-monospace, monospace", size: 11 } },
          },
          y: {
            beginAtZero: horizontal,
            border: { display: false },
            grid: horizontal ? { display: false } : { color: "#1c1c22" },
            ticks: { color: "#f2f2f4", font: { family: "Recursive, ui-sans-serif, sans-serif", size: 11.5 } },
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
  }, [labels, values, horizontal, onBarClick]);

  return <canvas ref={canvasRef} />;
}

interface StackedTimelineProps {
  months: string[];
  datasets: { label: string; data: number[] }[];
  isDark: boolean;
  onMonthClick?: (ym: string) => void;
}

export function MonochromeStackedTimeline({ months, datasets, onMonthClick }: StackedTimelineProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const palette = ["#ff5533", "#f2f2f4", "#b4b4be", "#8b8b96", "#383842"];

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
              color: "#8b8b96",
              boxWidth: 10,
              boxHeight: 10,
              usePointStyle: true,
              pointStyle: "rectRounded",
              font: { family: "Recursive, ui-sans-serif, sans-serif", size: 11.5 },
            },
          },
          tooltip: {
            backgroundColor: "#16161a",
            borderColor: "#25252c",
            borderWidth: 1,
            titleColor: "#f2f2f4",
            bodyColor: "#f2f2f4",
            cornerRadius: 6,
            padding: 10,
          },
        },
        scales: {
          x: {
            stacked: true,
            border: { display: false },
            grid: { display: false },
            ticks: { color: "#8b8b96", font: { family: "Recursive, ui-monospace, monospace", size: 11 } },
          },
          y: {
            stacked: true,
            beginAtZero: true,
            border: { display: false },
            grid: { color: "#1c1c22" },
            ticks: { color: "#8b8b96", font: { family: "Recursive, ui-monospace, monospace", size: 11 } },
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
  }, [months, datasets, onMonthClick]);

  return <canvas ref={canvasRef} />;
}
