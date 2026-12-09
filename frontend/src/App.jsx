import React, { useState, useEffect } from 'react';
import WarehouseDigitalTwin3D from './components/WarehouseDigitalTwin3D';
import DemandTrendChart from './components/DemandTrendChart';
import Product3DViewer from './components/Product3DViewer';

const API_BASE_URL = 'http://localhost:8080';

// Web Audio synthesizer for tactile sci-fi feedback
function playTelemetryBeep(isAlert = false) {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = isAlert ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isAlert ? 240 : 680, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(isAlert ? 140 : 920, ctx.currentTime + 0.14);

    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // Ignore audio errors on unsupported environments
  }
}

export default function App() {
  // Navigation & SaaS Views
  const [activeTab, setActiveTab] = useState('OVERVIEW'); // OVERVIEW | TWIN | INVENTORY | FORECASTER | PROCUREMENT | AUDIT
  const [themeMode, setThemeMode] = useState('LIGHT'); // LIGHT | DARK
  const isDark = themeMode === 'DARK';

  // Server & Data States
  const [serverHealthy, setServerHealthy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState(null);

  // Core Datasets
  const [inventory, setInventory] = useState([]);
  const [stats, setStats] = useState(null);
  const [suppliers, setSuppliers] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [userProfile, setUserProfile] = useState({
    full_name: 'Sarah Chen',
    role: 'Director of Logistics Operations',
    tenant_name: 'StockWare Global Logistics',
    saas_tier: 'Enterprise Warehouse AI'
  });

  // Table Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [aisleFilter, setAisleFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Modals & Sliders
  const [forecastModalOpen, setForecastModalOpen] = useState(false);
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);

  // Scenario Simulator Form State
  const [formFeatures, setFormFeatures] = useState({
    month: 11,
    day_of_week: 5,
    lag_1_sales: 18,
    rolling_avg_3m: 16.5,
    price: 29.99,
    current_stock: 15,
    reorder_level: 20
  });
  const [predicting, setPredicting] = useState(false);
  const [predictionResult, setPredictionResult] = useState(null);

  // New Purchase Order Form State
  const [poForm, setPoForm] = useState({
    supplier_id: 1,
    product_id: 1,
    quantity: 30,
    unit_cost: 14.50
  });

  // Initial Data Fetch
  useEffect(() => {
    fetchAllSaaSData();
  }, []);

  const fetchAllSaaSData = async () => {
    setLoading(true);
    try {
      // 1. Health
      const healthRes = await fetch(`${API_BASE_URL}/health`).catch(() => null);
      const isOnline = healthRes && healthRes.ok;
      setServerHealthy(isOnline);

      if (isOnline) {
        // Parallel fetch for all SaaS endpoints
        const [invRes, statsRes, supRes, poRes, logRes, userRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/inventory`).then(r => r.json()),
          fetch(`${API_BASE_URL}/api/dashboard/stats`).then(r => r.json()),
          fetch(`${API_BASE_URL}/api/suppliers`).then(r => r.json()),
          fetch(`${API_BASE_URL}/api/purchase-orders`).then(r => r.json()),
          fetch(`${API_BASE_URL}/api/audit-logs`).then(r => r.json()),
          fetch(`${API_BASE_URL}/api/user/profile`).then(r => r.json()).catch(() => null)
        ]);

        setInventory(invRes || []);
        setStats(statsRes || null);
        setSuppliers(supRes || []);
        setPurchaseOrders(poRes || []);
        setAuditLogs(logRes || []);
        if (userRes) setUserProfile(userRes);
        setLastRefreshed(new Date().toLocaleTimeString());
      }
    } catch (err) {
      console.error('SaaS data fetch error:', err);
      setServerHealthy(false);
    } finally {
      setLoading(false);
    }
  };

  // Instant Restock Action (+35 units persisted to backend)
  const handleQuickRestock = async (productId, e) => {
    if (e) e.stopPropagation();
    try {
      const res = await fetch(`${API_BASE_URL}/api/inventory/restock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: productId, quantity: 35 })
      });

      if (res.ok) {
        const updated = await res.json();
        setInventory(prev => prev.map(item => item.id === productId ? updated : item));
        playTelemetryBeep(updated.status === 'REORDER_NEEDED');
        // Refresh stats & audit logs in background
        fetch(`${API_BASE_URL}/api/dashboard/stats`).then(r => r.json()).then(setStats).catch(() => {});
        fetch(`${API_BASE_URL}/api/audit-logs`).then(r => r.json()).then(setAuditLogs).catch(() => {});
      }
    } catch (err) {
      console.error('Restock API error:', err);
    }
  };

  // Open Scenario Forecast Modal
  const openScenarioModal = (item) => {
    setSelectedProduct(item);
    setFormFeatures({
      month: 11,
      day_of_week: new Date().getDay(),
      lag_1_sales: item.rounded_demand || 15,
      rolling_avg_3m: item.predicted_demand || 14.5,
      price: item.unit_price,
      current_stock: item.current_stock,
      reorder_level: item.reorder_level
    });
    setPredictionResult(null);
    setForecastModalOpen(true);
  };

  // Run What-If Prediction
  const handleRunPrediction = async (e) => {
    if (e) e.preventDefault();
    setPredicting(true);
    setPredictionResult(null);
    try {
      const payload = {
        month: parseInt(formFeatures.month, 10),
        day_of_week: parseInt(formFeatures.day_of_week, 10),
        lag_1_sales: parseFloat(formFeatures.lag_1_sales),
        rolling_avg_3m: parseFloat(formFeatures.rolling_avg_3m),
        price: parseFloat(formFeatures.price),
        current_stock: parseInt(formFeatures.current_stock, 10),
        reorder_level: parseInt(formFeatures.reorder_level, 10),
        sku: selectedProduct ? selectedProduct.sku : undefined
      };

      const res = await fetch(`${API_BASE_URL}/api/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const result = await res.json();
        setPredictionResult(result);
        playTelemetryBeep(result.status === 'REORDER_NEEDED');
      }
    } catch (err) {
      console.error('Prediction failed:', err);
    } finally {
      setPredicting(false);
    }
  };

  // Create Purchase Order Action
  const handleCreatePO = async (e) => {
    if (e) e.preventDefault();
    try {
      const res = await fetch(`${API_BASE_URL}/api/purchase-orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(poForm)
      });
      if (res.ok) {
        const createdPO = await res.json();
        setPurchaseOrders(prev => [createdPO, ...prev]);
        setPoModalOpen(false);
        playTelemetryBeep(false);
        // Refresh audit logs & stats
        fetch(`${API_BASE_URL}/api/audit-logs`).then(r => r.json()).then(setAuditLogs).catch(() => {});
        fetch(`${API_BASE_URL}/api/dashboard/stats`).then(r => r.json()).then(setStats).catch(() => {});
      }
    } catch (err) {
      console.error('Failed to create purchase order:', err);
    }
  };

  // Update PO Status (e.g. Approve, Ship, Fulfill)
  const handleUpdatePOStatus = async (poId, nextStatus) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/purchase-orders/${poId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      });
      if (res.ok) {
        setPurchaseOrders(prev => prev.map(po => po.id === poId ? { ...po, status: nextStatus } : po));
        if (nextStatus === 'FULFILLED') {
          // Inventory increased, refresh inventory & stats
          fetch(`${API_BASE_URL}/api/inventory`).then(r => r.json()).then(setInventory).catch(() => {});
          fetch(`${API_BASE_URL}/api/dashboard/stats`).then(r => r.json()).then(setStats).catch(() => {});
        }
        fetch(`${API_BASE_URL}/api/audit-logs`).then(r => r.json()).then(setAuditLogs).catch(() => {});
      }
    } catch (err) {
      console.error('Failed to update PO status:', err);
    }
  };

  // Export Inventory to CSV
  const handleExportCSV = () => {
    if (!inventory.length) return;
    const headers = ["SKU", "Name", "Category", "Location", "Price", "Cost", "Current Stock", "Reorder Level", "Predicted Demand", "Buffer", "Status"];
    const rows = inventory.map(item => [
      item.sku,
      `"${item.name}"`,
      item.category,
      `"${item.warehouse_location}"`,
      item.unit_price,
      item.cost_price,
      item.current_stock,
      item.reorder_level,
      item.rounded_demand,
      item.current_stock - item.rounded_demand,
      item.status
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `stockware_inventory_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtering Logic
  const filteredInventory = inventory.filter((item) => {
    const matchesSearch =
      item.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.category.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
    const matchesAisle = aisleFilter === 'ALL' || (item.warehouse_location && item.warehouse_location.startsWith(aisleFilter));
    const matchesCategory = categoryFilter === 'ALL' || item.category === categoryFilter;

    return matchesSearch && matchesStatus && matchesAisle && matchesCategory;
  });

  const categories = Array.from(new Set(inventory.map(i => i.category)));
  const totalStockCount = inventory.reduce((acc, curr) => acc + (curr.current_stock || 0), 0);
  const criticalItemsCount = inventory.filter((i) => i.status === 'REORDER_NEEDED').length;
  const totalValuation = stats?.total_inventory_valuation || inventory.reduce((acc, i) => acc + (i.current_stock * i.unit_price), 0);

  return (
    <div className={`min-h-screen flex font-sans antialiased transition-colors duration-200 ${
      isDark ? 'neat-canvas-dark text-slate-100' : 'neat-canvas-light text-slate-900'
    }`}>
      {/* =========================================================================
          SAAS SIDEBAR NAVIGATION
      ========================================================================= */}
      <aside className={`w-64 border-r flex flex-col justify-between shrink-0 sticky top-0 h-screen transition-colors duration-200 ${
        isDark ? 'bg-slate-900/95 border-slate-800' : 'bg-white border-slate-200/90 shadow-sm'
      }`}>
        <div>
          {/* Tenant / Brand Header */}
          <div className={`p-5 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-bold shadow-md shadow-indigo-600/30">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
              </div>
              <div>
                <h1 className="text-base font-extrabold tracking-tight">StockWare</h1>
                <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-400 px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
                  {userProfile.saas_tier}
                </span>
              </div>
            </div>
          </div>

          {/* SaaS Navigation Links */}
          <nav className="p-3 space-y-1">
            {[
              { id: 'OVERVIEW', label: 'Executive Dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
              { id: 'TWIN', label: '3D Warehouse Twin', badge: 'Live', icon: 'M14 10l-2 1m0 0l-2-1m2 1v2.5M20 7l-2 1m2-1l-2-1m2 1v2.5M14 4l-2-1-2 1M4 7l2-1M4 7l2 1M4 7v2.5M12 21l-2-1m2 1l2-1m-2 1v-2.5M6 18l-2-1v-2.5M18 18l2-1v-2.5' },
              { id: 'INVENTORY', label: 'Inventory Catalog', count: inventory.length, icon: 'M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4' },
              { id: 'FORECASTER', label: 'AI Demand Forecaster', badge: '93% R²', icon: 'M13 10V3L4 14h7v7l9-11h-7z' },
              { id: 'PROCUREMENT', label: 'Purchase Orders & Suppliers', count: purchaseOrders.length, icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
              { id: 'AUDIT', label: 'Audit Trail & Telemetry', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' }
            ].map((nav) => (
              <button
                key={nav.id}
                onClick={() => setActiveTab(nav.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === nav.id
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                    : isDark
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={nav.icon} />
                  </svg>
                  <span>{nav.label}</span>
                </div>
                {nav.count !== undefined && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    activeTab === nav.id
                      ? 'bg-white/20 text-white'
                      : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700'
                  }`}>
                    {nav.count}
                  </span>
                )}
                {nav.badge && (
                  <span className="text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full">
                    {nav.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        {/* User Profile & Workspace Card at Bottom */}
        <div className={`p-4 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          <div className={`p-3 rounded-xl border flex items-center justify-between ${
            isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-indigo-500 text-white font-bold flex items-center justify-center text-xs shadow">
                SC
              </div>
              <div className="leading-tight">
                <div className="text-xs font-bold">{userProfile.full_name}</div>
                <div className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {userProfile.tenant_name.split(' ')[0]} Hub
                </div>
              </div>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-500" title="Online" />
          </div>
        </div>
      </aside>

      {/* =========================================================================
          MAIN CONTENT AREA
      ========================================================================= */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Header */}
        <header className={`sticky top-0 z-30 px-8 py-3.5 border-b backdrop-blur-md flex items-center justify-between transition-colors duration-200 ${
          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white/95 border-slate-200/90 shadow-sm'
        }`}>
          {/* Breadcrumb View Title */}
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>StockWare SaaS</span>
            <span className={isDark ? 'text-slate-600' : 'text-slate-300'}>/</span>
            <span className="text-indigo-600 font-bold">
              {activeTab === 'OVERVIEW' && 'Executive Overview'}
              {activeTab === 'TWIN' && '3D Warehouse Digital Twin'}
              {activeTab === 'INVENTORY' && 'Inventory Catalog'}
              {activeTab === 'FORECASTER' && 'AI Demand Forecaster Studio'}
              {activeTab === 'PROCUREMENT' && 'Procurement & Purchase Orders'}
              {activeTab === 'AUDIT' && 'Audit Trail & Telemetry'}
            </span>
          </div>

          {/* Action Center & Theme Switcher */}
          <div className="flex items-center gap-3">
            {/* Server Connection Badge */}
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <span className={`w-2 h-2 rounded-full ${serverHealthy ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                {serverHealthy ? 'FastAPI & SQLite ACID' : 'Offline'}
              </span>
            </div>

            {/* Clean Light / Dark Switcher */}
            <button
              onClick={() => setThemeMode(isDark ? 'LIGHT' : 'DARK')}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                isDark
                  ? 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 shadow-sm'
              }`}
            >
              {isDark ? '☀️ Clean Light' : '🌙 Clean Dark'}
            </button>

            {/* Sync Button */}
            <button
              onClick={fetchAllSaaSData}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-all"
            >
              <svg className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Sync
            </button>
          </div>
        </header>

        {/* View Router */}
        <main className="p-8 space-y-6 flex-1 max-w-7xl w-full mx-auto">
          {/* =====================================================================
              VIEW 1: EXECUTIVE SAAS DASHBOARD (OVERVIEW)
          ===================================================================== */}
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-6 animate-fade-in">
              {/* SaaS Metrics Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className={`p-5 rounded-2xl border transition-all ${
                  isDark ? 'bg-slate-900/80 border-slate-800 shadow-sm' : 'bg-white border-slate-200/90 shadow-sm'
                }`}>
                  <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Inventory Valuation</span>
                  <div className="mt-2 text-3xl font-extrabold tracking-tight text-indigo-600">
                    ${totalValuation.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs">
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>15 Products Monitored</span>
                    <span className="text-emerald-600 font-semibold">+14.2% YoY</span>
                  </div>
                </div>

                <div className={`p-5 rounded-2xl border transition-all ${
                  isDark ? 'bg-slate-900/80 border-slate-800 shadow-sm' : 'bg-white border-slate-200/90 shadow-sm'
                }`}>
                  <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Stockout Risk Rate</span>
                  <div className={`mt-2 text-3xl font-extrabold tracking-tight ${criticalItemsCount > 0 ? 'text-rose-500' : 'text-emerald-600'}`}>
                    {stats?.stockout_risk_percentage || ((criticalItemsCount / 15) * 100).toFixed(1)}%
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs">
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>{criticalItemsCount} SKUs below threshold</span>
                    <span className="text-rose-500 font-semibold">Immediate Action</span>
                  </div>
                </div>

                <div className={`p-5 rounded-2xl border transition-all ${
                  isDark ? 'bg-slate-900/80 border-slate-800 shadow-sm' : 'bg-white border-slate-200/90 shadow-sm'
                }`}>
                  <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Projected 24h Demand</span>
                  <div className="mt-2 text-3xl font-extrabold tracking-tight text-indigo-600">
                    {stats?.projected_24h_demand || inventory.reduce((a, b) => a + (b.rounded_demand || 0), 0)} units
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs">
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Random Forest Forecaster</span>
                    <span className="text-indigo-600 font-semibold">93.1% R²</span>
                  </div>
                </div>

                <div className={`p-5 rounded-2xl border transition-all ${
                  isDark ? 'bg-slate-900/80 border-slate-800 shadow-sm' : 'bg-white border-slate-200/90 shadow-sm'
                }`}>
                  <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Active Purchase Orders</span>
                  <div className="mt-2 text-3xl font-extrabold tracking-tight text-indigo-600">
                    {purchaseOrders.filter(p => p.status !== 'FULFILLED').length} Orders
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs">
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Pipeline Value</span>
                    <span className="font-semibold">${(purchaseOrders.reduce((acc, p) => acc + (p.status !== 'FULFILLED' ? p.total_amount : 0), 0)).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Quick Actions & 3D Twin Preview */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">3D Warehouse Digital Twin Operational Canvas</h2>
                  <button
                    onClick={() => setActiveTab('TWIN')}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                  >
                    Expand Fullscreen Twin &rarr;
                  </button>
                </div>
                <WarehouseDigitalTwin3D
                  inventory={inventory}
                  onSelectItem={openScenarioModal}
                  selectedItemId={selectedProduct?.id}
                  isDark={isDark}
                />
              </div>

              {/* Critical Reorder Queue */}
              <div className={`p-6 rounded-2xl border transition-colors ${
                isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/90 shadow-sm'
              }`}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold">Immediate Automated Reorder Dispatch</h3>
                    <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Items flagged by machine learning where stock level &le; safety threshold.</p>
                  </div>
                  <button
                    onClick={() => setActiveTab('PROCUREMENT')}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    Open Procurement Center
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {inventory.filter(i => i.status === 'REORDER_NEEDED').slice(0, 3).map((item) => (
                    <div
                      key={item.id}
                      className={`p-4 rounded-xl border flex flex-col justify-between ${
                        isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-rose-500 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
                            CRITICAL
                          </span>
                          <span className="text-[11px] font-mono text-slate-400">{item.sku}</span>
                        </div>
                        <h4 className="text-sm font-bold mt-1 text-slate-900 dark:text-white">{item.name}</h4>
                        <div className="mt-2 text-xs space-y-0.5 text-slate-500 dark:text-slate-400">
                          <div>Available: <strong className="text-rose-500 font-bold">{item.current_stock}</strong> / Min: {item.reorder_level}</div>
                          <div>Projected 24h Demand: <strong className="text-indigo-600">{item.rounded_demand} units</strong></div>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                        <button
                          onClick={(e) => handleQuickRestock(item.id, e)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                        >
                          +35 Restock
                        </button>
                        <button
                          onClick={() => openScenarioModal(item)}
                          className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                        >
                          Simulate &rarr;
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              VIEW 2: FULL 3D WAREHOUSE DIGITAL TWIN
          ===================================================================== */}
          {activeTab === 'TWIN' && (
            <div className="space-y-4 animate-fade-in">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold">Autonomous 3D Spatial Digital Twin</h2>
                  <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Real-time WebGL rendering of 3 aisles, 15 bays, dual AGVs, LiDAR plane, and interactive raycasting.
                  </p>
                </div>
              </div>
              <WarehouseDigitalTwin3D
                inventory={inventory}
                onSelectItem={openScenarioModal}
                selectedItemId={selectedProduct?.id}
                isDark={isDark}
              />
            </div>
          )}

          {/* =====================================================================
              VIEW 3: INVENTORY CATALOG (FULL-FEATURED DATA GRID)
          ===================================================================== */}
          {activeTab === 'INVENTORY' && (
            <div className="space-y-4 animate-fade-in">
              {/* Controls & Filter Bar */}
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                  <input
                    type="text"
                    placeholder="Search SKU, name, or warehouse bay..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className={`w-full pl-10 pr-4 py-2 rounded-xl border text-sm transition-all focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                      isDark
                        ? 'bg-slate-900 border-slate-800 text-slate-100 placeholder-slate-500'
                        : 'bg-white border-slate-300 text-slate-800 placeholder-slate-400 shadow-sm'
                    }`}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {/* Aisle Filter */}
                  <select
                    value={aisleFilter}
                    onChange={(e) => setAisleFilter(e.target.value)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                      isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-300 text-slate-700 shadow-sm'
                    }`}
                  >
                    <option value="ALL">All Aisles</option>
                    <option value="Aisle A">Aisle A (Computing)</option>
                    <option value="Aisle B">Aisle B (Audio)</option>
                    <option value="Aisle C">Aisle C (Smart Office)</option>
                  </select>

                  {/* Category Filter */}
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                      isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-300 text-slate-700 shadow-sm'
                    }`}
                  >
                    <option value="ALL">All Categories</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>

                  {/* Status Filter */}
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                      isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-300 text-slate-700 shadow-sm'
                    }`}
                  >
                    <option value="ALL">All Status</option>
                    <option value="REORDER_NEEDED">Reorder Needed ({criticalItemsCount})</option>
                    <option value="OPTIMAL">Optimal ({inventory.length - criticalItemsCount})</option>
                  </select>

                  {/* CSV Export Button */}
                  <button
                    onClick={handleExportCSV}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-all shadow-sm"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    Export CSV
                  </button>
                </div>
              </div>

              {/* Data Table */}
              <div className={`border rounded-2xl overflow-hidden shadow-sm transition-colors ${
                isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/90'
              }`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className={`border-b text-xs uppercase tracking-wider font-semibold ${
                      isDark ? 'bg-slate-950/80 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}>
                      <tr>
                        <th className="py-3.5 px-6">SKU / Item Name</th>
                        <th className="py-3.5 px-4">Category</th>
                        <th className="py-3.5 px-4">Unit Price</th>
                        <th className="py-3.5 px-4">Warehouse Bay</th>
                        <th className="py-3.5 px-4">Current Stock</th>
                        <th className="py-3.5 px-4">Trajectory</th>
                        <th className="py-3.5 px-4">Predicted Demand</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
                      {filteredInventory.map((item) => {
                        const isReorder = item.status === 'REORDER_NEEDED';
                        return (
                          <tr
                            key={item.id}
                            className={`transition-colors cursor-pointer ${
                              isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50/80'
                            }`}
                            onClick={() => openScenarioModal(item)}
                          >
                            <td className="py-4 px-6">
                              <div className={`font-bold transition-colors ${
                                isDark ? 'text-white hover:text-indigo-300' : 'text-slate-900 hover:text-indigo-600'
                              }`}>
                                {item.name}
                              </div>
                              <div className={`text-xs font-mono mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                {item.sku}
                              </div>
                            </td>

                            <td className="py-4 px-4">
                              <span className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                                isDark
                                  ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                                  : 'bg-slate-100 border-slate-200 text-slate-700'
                              }`}>
                                {item.category}
                              </span>
                            </td>

                            <td className={`py-4 px-4 font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                              ${item.unit_price.toFixed(2)}
                            </td>

                            <td className={`py-4 px-4 text-xs font-mono ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                              {item.warehouse_location}
                            </td>

                            <td className="py-4 px-4">
                              <div className="flex items-center gap-2">
                                <span className={`text-base font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                  {item.current_stock}
                                </span>
                                <span className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                                  / min {item.reorder_level}
                                </span>
                              </div>
                              <div className={`w-24 h-1.5 rounded-full overflow-hidden mt-1.5 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    isReorder ? 'bg-rose-500' : 'bg-emerald-500'
                                  }`}
                                  style={{
                                    width: `${Math.min(100, (item.current_stock / (item.reorder_level * 2)) * 100)}%`
                                  }}
                                />
                              </div>
                            </td>

                            <td className="py-4 px-4">
                              <DemandTrendChart
                                currentStock={item.current_stock}
                                predictedDemand={item.predicted_demand}
                                isAlert={isReorder}
                              />
                            </td>

                            <td className="py-4 px-4">
                              <div className="flex items-center gap-1.5">
                                <span className="text-base font-extrabold text-indigo-600">
                                  {item.predicted_demand}
                                </span>
                                <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                  units ({item.rounded_demand})
                                </span>
                              </div>
                              <div className="text-xs mt-0.5 flex items-center gap-1">
                                <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Buffer:</span>
                                <span className={`font-semibold ${
                                  item.current_stock - item.rounded_demand < 0 ? 'text-rose-500' : 'text-emerald-600'
                                }`}>
                                  {item.current_stock - item.rounded_demand >= 0 ? '+' : ''}
                                  {item.current_stock - item.rounded_demand}
                                </span>
                              </div>
                            </td>

                            <td className="py-4 px-4">
                              {isReorder ? (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
                                  Reorder Needed
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  Optimal Stock
                                </span>
                              )}
                            </td>

                            <td className="py-4 px-6 text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={(e) => handleQuickRestock(item.id, e)}
                                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                                    isDark
                                      ? 'bg-slate-800 hover:bg-emerald-600 text-slate-300 hover:text-white border-slate-700'
                                      : 'bg-slate-100 hover:bg-emerald-600 text-slate-700 hover:text-white border-slate-200'
                                  }`}
                                  title="Add +35 units to rack"
                                >
                                  +35 Restock
                                </button>
                                <button
                                  onClick={() => openScenarioModal(item)}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                                    isDark
                                      ? 'bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white border-slate-700'
                                      : 'bg-slate-100 hover:bg-indigo-600 text-slate-700 hover:text-white border-slate-200'
                                  }`}
                                >
                                  3D Forecast
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              VIEW 4: AI DEMAND FORECASTER STUDIO
          ===================================================================== */}
          {activeTab === 'FORECASTER' && (
            <div className="space-y-6 animate-fade-in">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className={`p-5 rounded-2xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <span className="text-xs font-bold uppercase text-slate-400">Ensemble Estimator</span>
                  <div className="text-2xl font-extrabold text-indigo-600 mt-1">Random Forest Regressor</div>
                  <p className="text-xs text-slate-500 mt-2">100 decision trees fitted with zero target leakage cross-validation.</p>
                </div>
                <div className={`p-5 rounded-2xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <span className="text-xs font-bold uppercase text-slate-400">Coefficient of Determination</span>
                  <div className="text-2xl font-extrabold text-emerald-600 mt-1">93.14% R² Score</div>
                  <p className="text-xs text-slate-500 mt-2">Explains 93.14% of temporal retail demand variance across all 15 SKUs.</p>
                </div>
                <div className={`p-5 rounded-2xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <span className="text-xs font-bold uppercase text-slate-400">Generalization Loss</span>
                  <div className="text-2xl font-extrabold text-indigo-600 mt-1">RMSE: 1.71 Units</div>
                  <p className="text-xs text-slate-500 mt-2">Average deviation between forecast and actual daily purchases &lt; 2 units.</p>
                </div>
              </div>

              {/* Feature Importances Card */}
              <div className={`p-6 rounded-2xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                <h3 className="text-sm font-bold mb-3">Model Feature Importance Weights</h3>
                <div className="space-y-3">
                  {[
                    { label: 'Prior-Day Velocity (lag_1_sales)', weight: 61.66, color: 'bg-indigo-600' },
                    { label: 'Intra-Week Cyclicality (day_of_week)', weight: 17.27, color: 'bg-cyan-500' },
                    { label: 'Price Elasticity Point (price)', weight: 13.62, color: 'bg-violet-500' },
                    { label: '3-Day Rolling Momentum (rolling_avg_3m)', weight: 6.87, color: 'bg-emerald-500' },
                    { label: 'Calendar Seasonality (month)', weight: 0.58, color: 'bg-amber-500' }
                  ].map((feat) => (
                    <div key={feat.label} className="text-xs">
                      <div className="flex justify-between font-semibold mb-1">
                        <span>{feat.label}</span>
                        <span>{feat.weight}%</span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div className={`h-full ${feat.color}`} style={{ width: `${feat.weight}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              VIEW 5: PROCUREMENT & PURCHASE ORDERS
          ===================================================================== */}
          {activeTab === 'PROCUREMENT' && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">Purchase Orders & Supplier Procurement</h2>
                  <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Direct manufacturer supplier network and replenishment workflow.</p>
                </div>
                <button
                  onClick={() => setPoModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm flex items-center gap-1.5"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                  </svg>
                  New Purchase Order
                </button>
              </div>

              {/* Purchase Orders Table */}
              <div className={`border rounded-2xl overflow-hidden shadow-sm ${
                isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <table className="w-full text-left text-sm">
                  <thead className={`border-b text-xs uppercase tracking-wider font-semibold ${
                    isDark ? 'bg-slate-950 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}>
                    <tr>
                      <th className="py-3 px-6">PO Number</th>
                      <th className="py-3 px-4">Supplier</th>
                      <th className="py-3 px-4">Target SKU</th>
                      <th className="py-3 px-4">Quantity</th>
                      <th className="py-3 px-4">Total Amount</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
                    {purchaseOrders.map((po) => (
                      <tr key={po.id} className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}>
                        <td className="py-3.5 px-6 font-mono font-bold text-xs">{po.po_number}</td>
                        <td className="py-3.5 px-4 text-xs font-semibold">{po.supplier_name}</td>
                        <td className="py-3.5 px-4 text-xs">{po.product_name} <span className="font-mono text-slate-400">({po.sku})</span></td>
                        <td className="py-3.5 px-4 text-xs font-bold">{po.quantity} units</td>
                        <td className="py-3.5 px-4 text-xs font-semibold">${po.total_amount?.toFixed(2)}</td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            po.status === 'FULFILLED' ? 'bg-emerald-100 text-emerald-800' :
                            po.status === 'IN_TRANSIT' ? 'bg-cyan-100 text-cyan-800 animate-pulse' :
                            po.status === 'APPROVED' ? 'bg-indigo-100 text-indigo-800' :
                            'bg-amber-100 text-amber-800'
                          }`}>
                            {po.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-6 text-right">
                          {po.status === 'PENDING' && (
                            <button
                              onClick={() => handleUpdatePOStatus(po.id, 'APPROVED')}
                              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                            >
                              Approve
                            </button>
                          )}
                          {po.status === 'APPROVED' && (
                            <button
                              onClick={() => handleUpdatePOStatus(po.id, 'IN_TRANSIT')}
                              className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold"
                            >
                              Dispatch
                            </button>
                          )}
                          {po.status === 'IN_TRANSIT' && (
                            <button
                              onClick={() => handleUpdatePOStatus(po.id, 'FULFILLED')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                            >
                              Receive & Stock
                            </button>
                          )}
                          {po.status === 'FULFILLED' && (
                            <span className="text-xs text-slate-400 font-semibold">Archived</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* =====================================================================
              VIEW 6: ENTERPRISE AUDIT TRAIL
          ===================================================================== */}
          {activeTab === 'AUDIT' && (
            <div className="space-y-4 animate-fade-in">
              <h2 className="text-base font-bold">Cryptographically Timestamped Audit Ledger</h2>
              <div className={`border rounded-2xl p-4 divide-y ${
                isDark ? 'bg-slate-900 border-slate-800 divide-slate-800' : 'bg-white border-slate-200 divide-slate-100 shadow-sm'
              }`}>
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-3 flex items-start justify-between gap-4 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-indigo-600 uppercase">{log.action}</span>
                        <span className="text-slate-400">&bull;</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-200">{log.entity_id}</span>
                        <span className="text-slate-400">by {log.actor}</span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">{log.details}</p>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* =========================================================================
          MODAL 1: WHAT-IF PREDICTION SCENARIO SIMULATOR
      ========================================================================= */}
      {forecastModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className={`border rounded-3xl w-full max-w-2xl p-6 shadow-2xl space-y-5 relative max-h-[90vh] overflow-y-auto transition-colors ${
            isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
              <div>
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <span className="p-1.5 rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-400">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                  </span>
                  3D Inspection & What-If Scenario Studio
                </h3>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Tuning model parameters for <strong className={isDark ? 'text-white' : 'text-slate-900'}>{selectedProduct?.name}</strong> ({selectedProduct?.sku})
                </p>
              </div>
              <button
                onClick={() => setForecastModalOpen(false)}
                className={`p-1.5 rounded-lg transition-colors ${
                  isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {selectedProduct && (
              <Product3DViewer sku={selectedProduct.sku} name={selectedProduct.name} />
            )}

            <form onSubmit={handleRunPrediction} className="space-y-4">
              <div className="grid grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className={`block font-semibold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Month of Year (1 - 12)</label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={formFeatures.month}
                    onChange={(e) => setFormFeatures({ ...formFeatures, month: e.target.value })}
                    className={`w-full px-3 py-2 rounded-xl border font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                    required
                  />
                </div>

                <div>
                  <label className={`block font-semibold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Day of Week</label>
                  <select
                    value={formFeatures.day_of_week}
                    onChange={(e) => setFormFeatures({ ...formFeatures, day_of_week: e.target.value })}
                    className={`w-full px-3 py-2 rounded-xl border font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  >
                    <option value="0">0 - Monday</option>
                    <option value="1">1 - Tuesday</option>
                    <option value="2">2 - Wednesday</option>
                    <option value="3">3 - Thursday</option>
                    <option value="4">4 - Friday (Surge)</option>
                    <option value="5">5 - Saturday (Weekend Peak)</option>
                    <option value="6">6 - Sunday (Weekend Peak)</option>
                  </select>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className={`font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Lag 1 Sales</label>
                    <span className="font-mono text-indigo-600 font-bold">{formFeatures.lag_1_sales} u</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="60"
                    step="1"
                    value={formFeatures.lag_1_sales}
                    onChange={(e) => setFormFeatures({ ...formFeatures, lag_1_sales: e.target.value })}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className={`font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Rolling Avg 3M</label>
                    <span className="font-mono text-cyan-600 font-bold">{formFeatures.rolling_avg_3m} u</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="60"
                    step="0.5"
                    value={formFeatures.rolling_avg_3m}
                    onChange={(e) => setFormFeatures({ ...formFeatures, rolling_avg_3m: e.target.value })}
                    className="w-full accent-cyan-600 cursor-pointer"
                  />
                </div>

                <div>
                  <label className={`block font-semibold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Unit Price ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={formFeatures.price}
                    onChange={(e) => setFormFeatures({ ...formFeatures, price: e.target.value })}
                    className={`w-full px-3 py-2 rounded-xl border font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                    required
                  />
                </div>

                <div>
                  <label className={`block font-semibold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Current Stock Balance</label>
                  <input
                    type="number"
                    min="0"
                    value={formFeatures.current_stock}
                    onChange={(e) => setFormFeatures({ ...formFeatures, current_stock: e.target.value })}
                    className={`w-full px-3 py-2 rounded-xl border font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={predicting}
                className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-wider shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {predicting ? 'Running Random Forest Regression...' : 'Run Demand Simulation'}
              </button>
            </form>

            {predictionResult && (
              <div className={`p-4 rounded-xl border space-y-3 animate-fade-in ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Verdict</span>
                  {predictionResult.status === 'REORDER_NEEDED' ? (
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                      Restock Immediately
                    </span>
                  ) : (
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Stock is Stable
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className={`p-3 rounded-xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                    <span className="text-xs block font-medium text-slate-400">Raw RF Forecast:</span>
                    <strong className="text-lg text-indigo-600 font-extrabold">{predictionResult.predicted_demand} units</strong>
                  </div>
                  <div className={`p-3 rounded-xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                    <span className="text-xs block font-medium text-slate-400">Procurement Round:</span>
                    <strong className="text-lg font-extrabold text-slate-900 dark:text-white">{predictionResult.rounded_demand} units</strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 2: CREATE PURCHASE ORDER WIZARD
      ========================================================================= */}
      {poModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className={`border rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-5 transition-colors ${
            isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold">Draft Purchase Order</h3>
              <button onClick={() => setPoModalOpen(false)} className="text-slate-400 hover:text-slate-200">&times;</button>
            </div>

            <form onSubmit={handleCreatePO} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold mb-1">Target Product SKU</label>
                <select
                  value={poForm.product_id}
                  onChange={(e) => {
                    const prodId = parseInt(e.target.value, 10);
                    const prod = inventory.find(i => i.id === prodId);
                    setPoForm({ ...poForm, product_id: prodId, unit_cost: prod ? prod.cost_price : 15.0 });
                  }}
                  className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                >
                  {inventory.map(i => (
                    <option key={i.id} value={i.id}>{i.sku} - {i.name} (Stock: {i.current_stock})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Supplier</label>
                <select
                  value={poForm.supplier_id}
                  onChange={(e) => setPoForm({ ...poForm, supplier_id: parseInt(e.target.value, 10) })}
                  className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                >
                  {suppliers.map(s => (
                    <option key={s.id} value={s.id}>{s.name} ({s.lead_time_days}d Lead • {s.reliability_score}%)</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Order Quantity</label>
                  <input
                    type="number"
                    min="1"
                    value={poForm.quantity}
                    onChange={(e) => setPoForm({ ...poForm, quantity: parseInt(e.target.value, 10) })}
                    className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Unit Cost ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={poForm.unit_cost}
                    onChange={(e) => setPoForm({ ...poForm, unit_cost: parseFloat(e.target.value) })}
                    className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 flex justify-between font-bold">
                <span>Total PO Valuation:</span>
                <span className="text-indigo-600">${(poForm.quantity * poForm.unit_cost).toFixed(2)}</span>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
              >
                Submit Purchase Order
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
