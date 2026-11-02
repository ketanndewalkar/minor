import React, { useEffect, useRef } from 'react';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

export default function CitationChart({ history, theme }) {
  const canvasRef = useRef(null);
  const chartInstanceRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
      chartInstanceRef.current = null;
    }

    if (!history || history.length === 0) {
      const ctx = canvasRef.current.getContext('2d');
      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      return;
    }

    const sorted = [...history].sort((a, b) => parseInt(a.year, 10) - parseInt(b.year, 10));
    const labels = sorted.map((h) => h.year);
    const values = sorted.map((h) => h.citations);

    const isDark = theme === 'dark';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)';
    const textColor = isDark ? '#94a3b8' : '#475569';

    const ctx = canvasRef.current.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 300);
    gradient.addColorStop(0, 'rgba(99, 102, 241, 0.85)');
    gradient.addColorStop(1, 'rgba(168, 85, 247, 0.25)');

    chartInstanceRef.current = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Citations',
            data: values,
            backgroundColor: gradient,
            borderColor: '#6366f1',
            borderWidth: 1.5,
            borderRadius: 6,
            hoverBackgroundColor: '#818cf8'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isDark ? '#1e293b' : '#ffffff',
            titleColor: isDark ? '#f8fafc' : '#0f172a',
            bodyColor: isDark ? '#cbd5e1' : '#334155',
            borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
            borderWidth: 1,
            padding: 12,
            displayColors: false,
            callbacks: {
              title: (items) => `Year: ${items[0].label}`,
              label: (item) => `Citations: ${Number(item.raw).toLocaleString()}`
            }
          }
        },
        scales: {
          x: {
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              font: { family: "'Plus Jakarta Sans', sans-serif" }
            }
          },
          y: {
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              font: { family: "'Plus Jakarta Sans', sans-serif" },
              callback: (val) => Number(val).toLocaleString()
            }
          }
        }
      }
    });

    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
        chartInstanceRef.current = null;
      }
    };
  }, [history, theme]);

  return (
    <div className="card chart-card">
      <div className="card-header">
        <div className="header-left">
          <h3>
            <i className="fa-solid fa-chart-simple"></i> Yearly Citation History
          </h3>
          <p>Annual research citations and trajectory over time</p>
        </div>
        <div className="chart-legend-badge">
          <span className="legend-dot"></span> Citations per year
        </div>
      </div>
      <div className="chart-wrapper">
        <canvas ref={canvasRef}></canvas>
      </div>
    </div>
  );
}

