import React, { useEffect, useRef } from 'react';

export default function DemandTrendChart({ currentStock = 20, predictedDemand = 15, isAlert = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const width = 120;
    const height = 36;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    // Generate simulated 7-day trend leading to predicted demand
    const points = [
      currentStock * 0.8,
      currentStock * 0.9,
      currentStock * 0.85,
      currentStock * 1.05,
      currentStock * 0.95,
      currentStock * 1.1,
      predictedDemand
    ];

    const min = Math.min(...points) * 0.8;
    const max = Math.max(...points) * 1.2;
    const range = max - min || 1;

    ctx.clearRect(0, 0, width, height);

    // Draw Gradient Area
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    if (isAlert) {
      gradient.addColorStop(0, 'rgba(239, 68, 68, 0.35)');
      gradient.addColorStop(1, 'rgba(239, 68, 68, 0.0)');
    } else {
      gradient.addColorStop(0, 'rgba(16, 185, 129, 0.35)');
      gradient.addColorStop(1, 'rgba(16, 185, 129, 0.0)');
    }

    ctx.beginPath();
    points.forEach((val, i) => {
      const x = (i / (points.length - 1)) * (width - 8) + 4;
      const y = height - ((val - min) / range) * (height - 8) - 4;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(width - 4, height);
    ctx.lineTo(4, height);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // Draw Line
    ctx.beginPath();
    points.forEach((val, i) => {
      const x = (i / (points.length - 1)) * (width - 8) + 4;
      const y = height - ((val - min) / range) * (height - 8) - 4;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = isAlert ? '#ef4444' : '#10b981';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Draw Endpoint Dot (Predicted point)
    const endX = (6 / 6) * (width - 8) + 4;
    const endY = height - ((predictedDemand - min) / range) * (height - 8) - 4;
    ctx.beginPath();
    ctx.arc(endX, endY, 3, 0, Math.PI * 2);
    ctx.fillStyle = isAlert ? '#f87171' : '#34d399';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
  }, [currentStock, predictedDemand, isAlert]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '120px', height: '36px' }}
      className="rounded-md opacity-90 group-hover:opacity-100 transition-opacity"
    />
  );
}
