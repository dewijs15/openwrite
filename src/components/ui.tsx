import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/* ------------------------------------------------------------------ */
/* Popover menu (portal, fixed positioning, closes on outside/Escape)  */
/* ------------------------------------------------------------------ */

export interface MenuProps {
  trigger: React.ReactNode;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
  buttonClass?: string;
  title?: string;
  disabled?: boolean;
  align?: 'left' | 'right';
  width?: number;
  ariaLabel?: string;
}

export function Menu({ trigger, children, buttonClass = 'rb', title, disabled, align = 'left', width = 220, ariaLabel }: MenuProps) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    setPos(null);
  }, []);

  useLayoutEffect(() => {
    if (!open || !btnRef.current || !panelRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const panel = panelRef.current;
    const pw = panel.offsetWidth;
    const ph = panel.offsetHeight;
    let left = align === 'right' ? r.right - pw : r.left;
    left = Math.max(8, Math.min(left, window.innerWidth - pw - 8));
    let top = r.bottom + 6;
    if (top + ph > window.innerHeight - 8) {
      const above = r.top - 6 - ph;
      top = above > 8 ? above : Math.max(8, window.innerHeight - ph - 8);
    }
    setPos({ top, left });
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
        btnRef.current?.focus();
      }
    };
    const onResize = () => close();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, close]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`${buttonClass}${open ? ' is-open is-active' : ''}`}
        title={title}
        aria-label={ariaLabel || title}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) close();
          else setOpen(true);
        }}
      >
        {trigger}
      </button>
      {open &&
        createPortal(
          <>
            <div className="popover-backdrop" onMouseDown={close} />
            <div
              ref={panelRef}
              className="popover"
              role="menu"
              style={{
                top: pos ? pos.top : 0,
                left: pos ? pos.left : 0,
                width,
                visibility: pos ? 'visible' : 'hidden',
                opacity: pos ? 1 : 0,
              }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {typeof children === 'function' ? children(close) : children}
            </div>
          </>,
          document.body,
        )}
    </>
  );
}

export function MenuItem({
  icon,
  label,
  hint,
  active,
  disabled,
  onClick,
  danger,
}: {
  icon?: React.ReactNode;
  label: React.ReactNode;
  hint?: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  danger?: boolean;
}) {
  return (
    <button type="button" className={`popover-item${active ? ' is-active' : ''}`} disabled={disabled} onClick={onClick} role="menuitem" style={danger ? { color: 'var(--danger)' } : undefined}>
      {icon && <span className="rb-icon" style={{ width: 16 }}>{icon}</span>}
      <span style={{ flex: 1 }}>{label}</span>
      {hint && <span className="kbd">{hint}</span>}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Ribbon building blocks                                              */
/* ------------------------------------------------------------------ */

export function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="ribbon-group" role="group" aria-label={label}>
      <div className="ribbon-group-items">{children}</div>
      <div className="ribbon-group-label">{label}</div>
    </div>
  );
}

export function BigBtn({
  icon,
  label,
  onClick,
  active,
  disabled,
  title,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button type="button" className={`rb rb-lg${active ? ' is-active' : ''}`} onClick={onClick} disabled={disabled} title={title || label} aria-pressed={active}>
      <span className="rb-icon">{icon}</span>
      <span>{label}</span>
    </button>
  );
}

export function Btn({
  icon,
  label,
  onClick,
  active,
  disabled,
  title,
  className = '',
}: {
  icon?: React.ReactNode;
  label?: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  title?: string;
  className?: string;
}) {
  return (
    <button type="button" className={`rb rb-sm${active ? ' is-active' : ''} ${className}`} onClick={onClick} disabled={disabled} title={title || label} aria-pressed={typeof active === 'boolean' ? active : undefined}>
      {icon && <span className="rb-icon">{icon}</span>}
      {label && <span>{label}</span>}
    </button>
  );
}

export function Col({ children }: { children: React.ReactNode }) {
  return <div className="rb-col">{children}</div>;
}

/* Palette helper */
export const PALETTE = [
  '#000000', '#1f2937', '#374151', '#6b7280', '#9ca3af', '#d1d5db', '#f3f4f6', '#ffffff',
  '#7f1d1d', '#dc2626', '#ef4444', '#f87171', '#fca5a5', '#fecaca', '#b91c1c', '#991b1b',
  '#7c2d12', '#ea580c', '#f97316', '#fb923c', '#fdba74', '#c2410c', '#9a3412', '#78350f',
  '#713f12', '#ca8a04', '#eab308', '#facc15', '#fde047', '#a16207', '#854d0e', '#422006',
  '#14532d', '#16a34a', '#22c55e', '#4ade80', '#86efac', '#bbf7d0', '#166534', '#052e16',
  '#164e63', '#0891b2', '#06b6d4', '#22d3ee', '#67e8f9', '#a5f3fc', '#155e75', '#083344',
  '#1e3a8a', '#2563eb', '#3b82f6', '#60a5fa', '#93c5fd', '#bfdbfe', '#1d4ed8', '#172554',
  '#4c1d95', '#7c3aed', '#8b5cf6', '#a78bfa', '#c4b5fd', '#ddd6fe', '#5b21b6', '#2e1065',
  '#831843', '#db2777', '#ec4899', '#f472b6', '#f9a8d4', '#fbcfe8', '#9d174d', '#500724',
  '#042f2e', '#0d9488', '#14b8a6', '#2dd4bf', '#5eead4', '#99f6e4', '#115e59', '#134e4a',
];

export function ColorMenu({
  value,
  onChange,
  title,
  icon,
  allowNone = false,
  noneLabel = 'Automatisch',
  buttonClass = 'color-btn',
  iconSize = 15,
}: {
  value: string;
  onChange: (color: string | null) => void;
  title: string;
  icon: React.ReactNode;
  allowNone?: boolean;
  noneLabel?: string;
  buttonClass?: string;
  iconSize?: number;
}) {
  return (
    <Menu
      buttonClass={buttonClass}
      title={title}
      ariaLabel={title}
      width={236}
      trigger={
        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
          <span style={{ width: iconSize, height: iconSize, display: 'inline-flex' }}>{icon}</span>
          <span className="bar" style={{ background: value || 'transparent' }} />
        </span>
      }
    >
      {(close) => (
        <div>
          <div className="popover-heading">{title}</div>
          {allowNone && (
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                onChange(null);
                close();
              }}
            >
              <span className="swatch swatch-none" style={{ width: 18, height: 18 }} />
              {noneLabel}
            </button>
          )}
          <div className="swatch-grid">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                className={`swatch${value?.toLowerCase() === c.toLowerCase() ? ' is-active' : ''}`}
                style={{ background: c }}
                title={c}
                aria-label={`Kleur ${c}`}
                onClick={() => {
                  onChange(c);
                  close();
                }}
              />
            ))}
          </div>
          <div className="popover-sep" />
          <label className="popover-item" style={{ cursor: 'pointer' }}>
            <span style={{ fontSize: 12 }}>Aangepaste kleur…</span>
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(value || '') ? value : '#2f55e8'}
              onChange={(e) => onChange(e.target.value)}
              style={{ marginLeft: 'auto', width: 28, height: 22, border: 'none', background: 'transparent', padding: 0 }}
              aria-label="Aangepaste kleur kiezen"
            />
          </label>
        </div>
      )}
    </Menu>
  );
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';

export function Modal({
  title,
  subtitle,
  icon,
  size = 'md',
  onClose,
  children,
  footer,
  bodyClass = '',
  headerExtra,
  closeOnBackdrop = true,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  size?: ModalSize;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  bodyClass?: string;
  headerExtra?: React.ReactNode;
  closeOnBackdrop?: boolean;
}) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Popovers stop propagation in capture phase; only close when no popover is open.
        if (document.querySelector('.popover')) return;
        e.stopPropagation();
        onClose();
      }
      if (e.key === 'Tab' && cardRef.current) {
        const focusables = cardRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    const timer = setTimeout(() => {
      if (!cardRef.current) return;
      const autofocus = cardRef.current.querySelector<HTMLElement>('[data-autofocus]');
      if (autofocus) autofocus.focus();
      else cardRef.current.focus();
    }, 30);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(timer);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={cardRef} className={`modal-card modal-${size}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} style={{ outline: 'none' }}>
        <div className="modal-header">
          {icon && <div className="modal-header-icon">{icon}</div>}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="modal-title">{title}</div>
            {subtitle && <div className="modal-subtitle">{subtitle}</div>}
          </div>
          {headerExtra}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Sluiten">
            <X size={18} />
          </button>
        </div>
        {bodyClass === 'no-pad' ? <div className="modal-body no-pad">{children}</div> : <div className="modal-body">{children}</div>}
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

export function Field({ label, children, hint, className = '' }: { label: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <label className={`field ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="hint" style={{ marginTop: 3 }}>{hint}</span>}
    </label>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`switch${checked ? ' is-on' : ''}`} onClick={() => onChange(!checked)} />;
}

export function Tabs({ tabs, value, onChange }: { tabs: { id: string; label: string; icon?: React.ReactNode }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="tabs-row" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={value === t.id} className={`tab-btn${value === t.id ? ' is-active' : ''}`} onClick={() => onChange(t.id)}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            {t.icon}
            {t.label}
          </span>
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, text }: { icon?: React.ReactNode; title: string; text?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '26px 14px', color: 'var(--text-muted)', gap: 6 }}>
      {icon && <div style={{ width: 42, height: 42, borderRadius: 12, background: 'var(--surface-3)', color: 'var(--text-faint)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 2 }}>{icon}</div>}
      <div style={{ fontSize: 13, fontWeight: 650, color: 'var(--text)' }}>{title}</div>
      {text && <div style={{ fontSize: 12, lineHeight: 1.5, maxWidth: 280 }}>{text}</div>}
    </div>
  );
}

export function Row({ children, gap = 8, style }: { children: React.ReactNode; gap?: number; style?: React.CSSProperties }) {
  return <div style={{ display: 'flex', alignItems: 'center', gap, ...style }}>{children}</div>;
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; icon?: React.ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div style={{ display: 'inline-flex', padding: 3, gap: 2, background: 'var(--surface-3)', borderRadius: 9 }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          style={{
            height: 26,
            padding: '0 9px',
            border: 'none',
            borderRadius: 7,
            fontSize: 11.5,
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            background: value === o.value ? 'var(--surface)' : 'transparent',
            color: value === o.value ? 'var(--accent)' : 'var(--text-muted)',
            boxShadow: value === o.value ? 'var(--shadow)' : 'none',
          }}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function fmtDate(ts: number | string | undefined): string {
  if (!ts) return '—';
  const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('nl-NL', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
