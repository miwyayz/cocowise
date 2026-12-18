// Komponen tampilan yang dipakai ulang di semua halaman.
import { cx } from "../lib/format";
import AssetImage from "./AssetImage";
import Icon from "./Icon";

export function PageHeading({ title, description, action }) {
  return (
    <div className="page-heading">
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

// Banner bergambar untuk halaman informasi (memakai foto dari folder assets).
export function ImageBanner({ image, title, text }) {
  return (
    <section className="image-banner">
      <AssetImage name={image} className="image-banner-photo" />
      <div className="image-banner-text">
        <strong>{title}</strong>
        <p>{text}</p>
      </div>
    </section>
  );
}

export function Panel({ title, subtitle, action, className, children }) {
  return (
    <section className={cx("panel", className)}>
      {(title || action) && (
        <div className="panel-head">
          {title && <h3>{title}</h3>}
          {action}
        </div>
      )}
      {subtitle && <p className="panel-subtitle">{subtitle}</p>}
      {children}
    </section>
  );
}

export function Notice({ children, tone = "warning", action }) {
  return (
    <div className={cx("notice", tone !== "warning" && `notice-${tone}`)} role={tone === "danger" ? "alert" : "status"}>
      <Icon name="alert" size={18} />
      <p>{children}</p>
      {action}
    </div>
  );
}

export function StatCard({ icon, tone = "neutral", title, value, unit = "", note }) {
  return (
    <div className="stat-card">
      <div className="stat-card-head">
        <span>{title}</span>
        {icon && (
          <span className={cx("stat-icon", `tone-${tone}`)}>
            <Icon name={icon} size={18} />
          </span>
        )}
      </div>
      <h2>
        {value}
        {unit && <small> {unit}</small>}
      </h2>
      <p>{note}</p>
    </div>
  );
}

export function InfoRow({ label, value }) {
  return (
    <div className="info-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function StatusBadge({ tone = "neutral", children }) {
  return <span className={cx("badge", `badge-${tone}`)}>{children}</span>;
}

export function ProgressBar({ value = 0, tone = "leaf", large = false }) {
  const width = Math.min(100, Math.max(0, Number(value) || 0));
  return (
    <div
      className={cx("progress-track", large && "large")}
      role="progressbar"
      aria-valuenow={width}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={cx("progress-value", `fill-${tone}`)} style={{ width: `${width}%` }} />
    </div>
  );
}

export function EmptyState({ icon, title, text, action, tone = "neutral" }) {
  return (
    <div className="empty-state">
      {icon && (
        <span className={cx("empty-icon", `tone-${tone}`)}>
          <Icon name={icon} size={24} />
        </span>
      )}
      {title && <strong>{title}</strong>}
      <p>{text}</p>
      {action}
    </div>
  );
}

export function ErrorPanel({ title, message, onRetry }) {
  return (
    <Panel className="error-panel">
      <EmptyState
        icon="alert"
        tone="danger"
        title={title}
        text={message}
        action={
          onRetry && (
            <button type="button" className="primary-button" onClick={onRetry}>
              Coba lagi
            </button>
          )
        }
      />
    </Panel>
  );
}

export function LoadingSkeleton({ label = "Memuat data…" }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="skeleton skeleton-title" />
      <div className="stats-grid">
        {[0, 1, 2, 3].map((item) => (
          <div className="skeleton skeleton-card" key={item} />
        ))}
      </div>
      <div className="skeleton skeleton-panel" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
