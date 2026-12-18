// src/App.jsx — kerangka aplikasi (sidebar, topbar, navigasi). Isi tiap halaman ada di src/pages.
import { useEffect, useState } from "react";
import AssetImage from "./components/AssetImage";
import Icon from "./components/Icon";
import { ToastProvider } from "./components/Toast";
import { cx } from "./lib/format";
import AIQualityPage from "./pages/AIQualityPage";
import CircularEconomyPage from "./pages/CircularEconomyPage";
import DashboardPage from "./pages/DashboardPage";
import FinancePage from "./pages/FinancePage";

import "./App.css";
import "./ui.css";

const menus = [
  { id: "dashboard", label: "Dashboard & IoT", short: "Dashboard", icon: "dashboard", title: "Dashboard & IoT Monitoring", description: "Kondisi alat dan proses pengeringan biji kakao" },
  { id: "ai", label: "AI Quality Scanner", short: "Scanner", icon: "scan", title: "AI Quality Scanner", description: "Klasifikasi mutu biji kakao dari foto" },
  { id: "circular", label: "Circular Economy", short: "Sirkular", icon: "recycle", title: "Circular Economy", description: "Pengelolaan limbah dan hasil pengolahan kakao" },
  { id: "finance", label: "Sharia Finance", short: "Keuangan", icon: "wallet", title: "Sharia Finance", description: "Pemasukan, pengeluaran, dan alokasi dana kelompok" }
];

const pages = {
  dashboard: DashboardPage,
  ai: AIQualityPage,
  circular: CircularEconomyPage,
  finance: FinancePage
};

function Brand() {
  return (
    <div className="brand">
      <AssetImage
        name="logo"
        alt="COCOWISE — Cocoa Dryer Monitoring Dashboard"
        className="brand-logo"
        fallback={
          <>
            <div className="brand-icon"><Icon name="leaf" size={22} /></div>
            <div>
              <h2>COCOWISE</h2>
              <p>Cocoa Smart Management</p>
            </div>
          </>
        }
      />
    </div>
  );
}

function Sidebar({ activePage, onNavigate }) {
  return (
    <aside className="sidebar">
      <Brand />

      <div className="menu-label">Menu utama</div>

      <nav className="navigation" aria-label="Navigasi utama">
        {menus.map((menu) => (
          <button
            key={menu.id}
            type="button"
            className={cx("nav-item", activePage === menu.id && "active")}
            aria-current={activePage === menu.id ? "page" : undefined}
            onClick={() => onNavigate(menu.id)}
          >
            <Icon name={menu.icon} />
            <span>{menu.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-status">
          <span className="online-dot" />
          COCOWISE Prototype
        </div>
        <p>Integrated Cocoa Management System</p>
      </div>
    </aside>
  );
}

function MobileNav({ activePage, onNavigate }) {
  return (
    <nav className="mobile-nav" aria-label="Navigasi utama">
      {menus.map((menu) => (
        <button
          key={menu.id}
          type="button"
          className={cx("mobile-nav-item", activePage === menu.id && "active")}
          aria-current={activePage === menu.id ? "page" : undefined}
          onClick={() => onNavigate(menu.id)}
        >
          <Icon name={menu.icon} size={22} />
          <span>{menu.short}</span>
        </button>
      ))}
    </nav>
  );
}

function Topbar({ title, description }) {
  return (
    <header className="topbar">
      <div className="topbar-title">
        <div className="topbar-mark">
          <AssetImage name="logo" alt="" className="topbar-logo" fallback={<Icon name="leaf" size={18} />} />
        </div>
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </div>

      <div className="topbar-actions">
        <span className="pill pill-pod">Prototype</span>
        <div className="profile">
          <div className="profile-avatar">A</div>
          <span>Administrator</span>
        </div>
      </div>
    </header>
  );
}

function App() {
  const [activePage, setActivePage] = useState("dashboard");
  const current = menus.find((menu) => menu.id === activePage);
  const Page = pages[activePage];

  useEffect(() => {
    window.scrollTo({ top: 0 });
    document.title = `${current.title} | COCOWISE`;
  }, [current]);

  return (
    <ToastProvider>
      <div className="app-layout">
        <Sidebar activePage={activePage} onNavigate={setActivePage} />

        <main className="main-content">
          <Topbar title={current.title} description={current.description} />

          <div className="page-container" key={activePage}>
            <Page />
          </div>

          <footer className="footer">COCOWISE © 2026 · Cocoa Smart Management System</footer>
        </main>

        <MobileNav activePage={activePage} onNavigate={setActivePage} />
      </div>
    </ToastProvider>
  );
}

export default App;
