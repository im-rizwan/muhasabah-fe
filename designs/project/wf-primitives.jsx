// Wireframe primitives — sketchy mobile UI building blocks.
// All components designed for a 320x640 phone canvas.

const WF_PHONE_W = 320;
const WF_PHONE_H = 640;

const wfColors = {
  ink:    '#2a2420',
  line:   '#3a342e',
  paper:  '#f5f1e8',
  paper2: '#ede6d2',
  cream:  '#fbf7ec',
  mute:   '#8a8070',
  mute2:  '#bcb2a0',
  accent: 'var(--accent, #1d6b4f)',
  accentSoft: 'rgba(29,107,79,0.12)',
  warn:   '#b8612a',
  warnSoft: 'rgba(184,97,42,0.14)',
  plum:   '#6b3a5a',
  plumSoft: 'rgba(107,58,90,0.12)',
};

const wfFont = {
  sketch: "'Caveat', cursive",
  hand:   "'Kalam', cursive",
  body:   "'Patrick Hand', cursive",
  arabic: "'Amiri', serif",
};

// ─────────────────────────────────────────────────────────
// Phone frame — sketchy iPhone-ish with status bar
// ─────────────────────────────────────────────────────────
function WFPhone({ label, sublabel, children, bg = wfColors.cream, showTabBar = true, showFab = false, activeTab = 'home', fabIcon = '+', statusTime = '9:41', statusRight = true }) {
  return (
    <DCArtboard label={label} width={WF_PHONE_W + 16} height={WF_PHONE_H + 16}
      style={{
        background: 'transparent', boxShadow: 'none', padding: 8, overflow: 'visible',
      }}>
      {/* outer sketchy bezel */}
      <div className="rough-lg" style={{
        width: WF_PHONE_W, height: WF_PHONE_H,
        background: wfColors.ink,
        borderRadius: 36,
        padding: 3,
        position: 'relative',
        boxSizing: 'border-box',
      }}>
        {/* screen */}
        <div style={{
          width: '100%', height: '100%',
          background: bg,
          borderRadius: 32,
          overflow: 'hidden',
          position: 'relative',
          boxSizing: 'border-box',
          display: 'flex', flexDirection: 'column',
        }}>
          {/* status bar */}
          <div style={{
            height: 28, padding: '6px 22px 0', display: 'flex', justifyContent: 'space-between',
            fontFamily: wfFont.hand, fontSize: 11, color: wfColors.ink, flexShrink: 0,
          }}>
            <span style={{ fontWeight: 700 }}>{statusTime}</span>
            {statusRight && (
              <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                <WFDotRow n={3} />
                <WFWifi />
                <WFBattery />
              </span>
            )}
          </div>
          {/* notch */}
          <div style={{
            position: 'absolute', top: 6, left: '50%', transform: 'translateX(-50%)',
            width: 80, height: 18, background: wfColors.ink, borderRadius: 12, zIndex: 5,
          }} />

          {/* content */}
          <div style={{ flex: 1, overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' }}>
            {children}
          </div>

          {/* Tab bar */}
          {showTabBar && <WFTabBar active={activeTab} showFab={showFab} fabIcon={fabIcon} />}
        </div>
      </div>
      {sublabel && (
        <div style={{
          position: 'absolute', top: '100%', left: 8, paddingTop: 10,
          fontFamily: wfFont.sketch, fontSize: 18, color: 'rgba(60,50,40,0.7)',
          whiteSpace: 'nowrap', fontStyle: 'italic',
        }}>↳ {sublabel}</div>
      )}
    </DCArtboard>
  );
}

function WFDotRow({ n = 3 }) {
  return (
    <span style={{ display: 'inline-flex', gap: 2 }}>
      {Array.from({ length: n }).map((_, i) => (
        <span key={i} style={{ width: 3, height: 3, borderRadius: '50%', background: wfColors.ink }} />
      ))}
    </span>
  );
}
function WFWifi() {
  return (
    <svg width="12" height="9" viewBox="0 0 12 9">
      <path d="M 1 3 Q 6 -1 11 3 M 3 5 Q 6 2 9 5 M 5 7 Q 6 6 7 7" stroke={wfColors.ink} strokeWidth="1.1" fill="none" strokeLinecap="round" />
    </svg>
  );
}
function WFBattery() {
  return (
    <svg width="18" height="9" viewBox="0 0 18 9">
      <rect x="0.5" y="0.5" width="15" height="8" rx="2" fill="none" stroke={wfColors.ink} strokeWidth="1" />
      <rect x="16" y="3" width="1.5" height="3" fill={wfColors.ink} />
      <rect x="2" y="2" width="10" height="5" rx="1" fill={wfColors.ink} />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────
// Tab Bar
// ─────────────────────────────────────────────────────────
function WFTabBar({ active = 'home', showFab = false, fabIcon = '+' }) {
  const tabs = [
    { id: 'home',     label: 'Home',     icon: 'home' },
    { id: 'track',    label: 'Track',    icon: 'grid' },
    { id: 'insights', label: 'Insights', icon: 'chart' },
    { id: 'me',       label: 'Me',       icon: 'user' },
  ];
  return (
    <div style={{
      height: 64, flexShrink: 0, borderTop: `1.5px solid ${wfColors.ink}`,
      display: 'flex', alignItems: 'center', justifyContent: 'space-around',
      background: wfColors.cream, position: 'relative',
    }} className="rough">
      {tabs.slice(0,2).map(t => <WFTabItem key={t.id} {...t} active={active === t.id} />)}
      <div style={{ width: 44 }}>
        {showFab && (
          <div style={{
            position: 'absolute', top: -22, left: '50%', transform: 'translateX(-50%)',
            width: 52, height: 52, borderRadius: '50%',
            background: wfColors.accent, border: `2px solid ${wfColors.ink}`,
            boxShadow: `2px 2px 0 ${wfColors.ink}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: wfColors.cream, fontFamily: wfFont.sketch, fontSize: 32, fontWeight: 700,
            lineHeight: 1,
          }} className="rough">{fabIcon}</div>
        )}
      </div>
      {tabs.slice(2).map(t => <WFTabItem key={t.id} {...t} active={active === t.id} />)}
    </div>
  );
}

function WFTabItem({ label, icon, active }) {
  const color = active ? wfColors.accent : wfColors.mute;
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
      color, fontFamily: wfFont.hand, fontSize: 10, fontWeight: active ? 700 : 400,
    }}>
      <WFIcon name={icon} size={20} color={color} />
      <span>{label}</span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Sketchy icons — rough line art
// ─────────────────────────────────────────────────────────
function WFIcon({ name, size = 18, color = wfColors.ink, strokeWidth = 1.6 }) {
  const s = size, c = color, sw = strokeWidth;
  const common = { width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: c, strokeWidth: sw, strokeLinecap: 'round', strokeLinejoin: 'round' };
  switch (name) {
    case 'home':
      return <svg {...common}><path d="M 3 11 L 12 3 L 21 11 L 21 20 Q 21 21 20 21 L 15 21 L 15 14 L 9 14 L 9 21 L 4 21 Q 3 21 3 20 Z" /></svg>;
    case 'grid':
      return <svg {...common}><rect x="3.5" y="3.5" width="7" height="7" rx="1" /><rect x="13.5" y="3.5" width="7" height="7" rx="1" /><rect x="3.5" y="13.5" width="7" height="7" rx="1" /><rect x="13.5" y="13.5" width="7" height="7" rx="1" /></svg>;
    case 'chart':
      return <svg {...common}><path d="M 3 20 L 21 20 M 6 17 L 6 10 M 11 17 L 11 6 M 16 17 L 16 13" /></svg>;
    case 'user':
      return <svg {...common}><circle cx="12" cy="8" r="4" /><path d="M 4 21 Q 6 14 12 14 Q 18 14 20 21" /></svg>;
    case 'plus':
      return <svg {...common}><path d="M 12 5 L 12 19 M 5 12 L 19 12" /></svg>;
    case 'check':
      return <svg {...common}><path d="M 4 12 L 10 18 L 20 6" /></svg>;
    case 'x':
      return <svg {...common}><path d="M 6 6 L 18 18 M 18 6 L 6 18" /></svg>;
    case 'back':
      return <svg {...common}><path d="M 15 5 L 7 12 L 15 19" /></svg>;
    case 'more':
      return <svg {...common}><circle cx="5" cy="12" r="1" fill={c}/><circle cx="12" cy="12" r="1" fill={c}/><circle cx="19" cy="12" r="1" fill={c}/></svg>;
    case 'chevron':
      return <svg {...common}><path d="M 9 5 L 17 12 L 9 19" /></svg>;
    case 'chevron-down':
      return <svg {...common}><path d="M 5 9 L 12 17 L 19 9" /></svg>;
    case 'search':
      return <svg {...common}><circle cx="11" cy="11" r="6" /><path d="M 16 16 L 21 21" /></svg>;
    case 'bell':
      return <svg {...common}><path d="M 6 16 L 18 16 L 17 9 Q 17 5 12 5 Q 7 5 7 9 Z M 10 19 Q 12 21 14 19" /></svg>;
    case 'settings':
      return <svg {...common}><circle cx="12" cy="12" r="3" /><path d="M 12 3 L 12 5 M 12 19 L 12 21 M 3 12 L 5 12 M 19 12 L 21 12 M 6 6 L 7.5 7.5 M 16.5 16.5 L 18 18 M 6 18 L 7.5 16.5 M 16.5 7.5 L 18 6" /></svg>;
    case 'edit':
      return <svg {...common}><path d="M 4 20 L 8 19 L 20 7 L 17 4 L 5 16 Z" /></svg>;
    case 'trash':
      return <svg {...common}><path d="M 5 7 L 19 7 M 9 7 L 9 4 L 15 4 L 15 7 M 7 7 L 8 21 L 16 21 L 17 7" /></svg>;
    case 'calendar':
      return <svg {...common}><rect x="3.5" y="5.5" width="17" height="15" rx="1.5"/><path d="M 8 3 L 8 7 M 16 3 L 16 7 M 3.5 10 L 20.5 10" /></svg>;
    case 'clock':
      return <svg {...common}><circle cx="12" cy="12" r="8" /><path d="M 12 7 L 12 12 L 15 14" /></svg>;
    case 'book':
      return <svg {...common}><path d="M 4 5 Q 8 4 12 5 Q 16 4 20 5 L 20 19 Q 16 18 12 19 Q 8 18 4 19 Z M 12 5 L 12 19" /></svg>;
    case 'moon':
      return <svg {...common}><path d="M 20 14 Q 11 16 8 8 Q 7 6 9 4 Q 4 6 4 12 Q 4 20 12 20 Q 18 20 20 14 Z" /></svg>;
    case 'heart':
      return <svg {...common}><path d="M 12 20 Q 3 14 3 8.5 Q 3 5 6.5 5 Q 10 5 12 8 Q 14 5 17.5 5 Q 21 5 21 8.5 Q 21 14 12 20 Z" /></svg>;
    case 'run':
      return <svg {...common}><circle cx="15" cy="4.5" r="1.5" /><path d="M 8 21 L 11 15 L 8 12 L 11 8 L 14 11 L 18 13 M 14 15 L 17 21" /></svg>;
    case 'food':
      return <svg {...common}><path d="M 6 3 L 6 13 M 10 3 L 10 7 Q 10 13 6 13 M 16 3 Q 19 5 18 13 L 18 21 M 6 13 L 6 21" /></svg>;
    case 'target':
      return <svg {...common}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="1" fill={c} /></svg>;
    case 'list':
      return <svg {...common}><path d="M 4 6 L 20 6 M 4 12 L 20 12 M 4 18 L 20 18" /></svg>;
    case 'mosque':
      return <svg {...common}><path d="M 12 3 Q 12 5 10 6 M 12 3 Q 12 5 14 6 M 5 11 Q 5 9 8 8 L 16 8 Q 19 9 19 11 L 19 20 L 14 20 L 14 15 Q 14 13 12 13 Q 10 13 10 15 L 10 20 L 5 20 Z" /></svg>;
    case 'sparkle':
      return <svg {...common}><path d="M 12 4 L 13 10 L 19 11 L 13 12 L 12 18 L 11 12 L 5 11 L 11 10 Z" /></svg>;
    case 'fast':
      return <svg {...common}><circle cx="12" cy="12" r="8" /><path d="M 12 6 L 12 12 L 16 14" /><path d="M 9 3 L 15 3" strokeWidth={sw*1.2} /></svg>;
    case 'hand-coin':
      return <svg {...common}><circle cx="12" cy="8" r="4" /><path d="M 4 21 Q 4 17 8 16 L 16 16 Q 20 17 20 21" /></svg>;
    case 'filter':
      return <svg {...common}><path d="M 3 5 L 21 5 L 14 13 L 14 20 L 10 18 L 10 13 Z" /></svg>;
    case 'download':
      return <svg {...common}><path d="M 12 4 L 12 16 M 7 11 L 12 16 L 17 11 M 5 20 L 19 20" /></svg>;
    case 'lock':
      return <svg {...common}><rect x="5" y="11" width="14" height="10" rx="1.5" /><path d="M 8 11 L 8 7 Q 8 3 12 3 Q 16 3 16 7 L 16 11" /></svg>;
    case 'shield':
      return <svg {...common}><path d="M 12 3 L 20 6 L 20 12 Q 20 18 12 21 Q 4 18 4 12 L 4 6 Z" /><path d="M 8 12 L 11 15 L 16 9" /></svg>;
    case 'help':
      return <svg {...common}><circle cx="12" cy="12" r="8" /><path d="M 9 9 Q 9 6 12 6 Q 15 6 15 9 Q 15 11 12 12 L 12 14" /><circle cx="12" cy="17.5" r="0.7" fill={c} /></svg>;
    case 'mail':
      return <svg {...common}><rect x="3.5" y="5.5" width="17" height="13" rx="1.5" /><path d="M 4 7 L 12 13 L 20 7" /></svg>;
    case 'mic':
      return <svg {...common}><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M 5 12 Q 5 19 12 19 Q 19 19 19 12 M 12 19 L 12 22" /></svg>;
    case 'eye':
      return <svg {...common}><path d="M 2 12 Q 7 5 12 5 Q 17 5 22 12 Q 17 19 12 19 Q 7 19 2 12 Z" /><circle cx="12" cy="12" r="3" /></svg>;
    case 'flame':
      return <svg {...common}><path d="M 12 3 Q 15 7 14 10 Q 17 9 17 13 Q 17 19 12 21 Q 7 19 7 13 Q 7 10 9 9 Q 8 6 12 3 Z" /></svg>;
    case 'leaf':
      return <svg {...common}><path d="M 4 20 Q 4 8 14 4 Q 20 3 20 9 Q 20 19 8 20 Q 6 20 4 20 Z M 14 10 L 6 18" /></svg>;
    case 'globe':
      return <svg {...common}><circle cx="12" cy="12" r="8" /><path d="M 4 12 L 20 12 M 12 4 Q 16 8 16 12 Q 16 16 12 20 M 12 4 Q 8 8 8 12 Q 8 16 12 20" /></svg>;
    default:
      return <svg {...common}><rect x="4" y="4" width="16" height="16" rx="2" /></svg>;
  }
}

// ─────────────────────────────────────────────────────────
// Top bar
// ─────────────────────────────────────────────────────────
function WFTopBar({ title, left, right, subtitle, arabic }) {
  return (
    <div style={{
      padding: '12px 16px 10px', display: 'flex', alignItems: 'center',
      justifyContent: 'space-between', gap: 8, flexShrink: 0,
    }}>
      <div style={{ width: 24, height: 24, display: 'flex', alignItems: 'center' }}>
        {left}
      </div>
      <div style={{ flex: 1, textAlign: 'center' }}>
        <div style={{ fontFamily: wfFont.sketch, fontSize: 20, fontWeight: 700, color: wfColors.ink, lineHeight: 1.1 }}>{title}</div>
        {arabic && <WFArabic text={arabic} size={13} muted />}
        {subtitle && <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute }}>{subtitle}</div>}
      </div>
      <div style={{ width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
        {right}
      </div>
    </div>
  );
}

function WFArabic({ text, size = 14, muted = false }) {
  return (
    <span className="wf-arabic" style={{
      fontFamily: wfFont.arabic, fontSize: size, color: muted ? wfColors.mute : wfColors.ink,
      direction: 'rtl', letterSpacing: 0,
    }}>{text}</span>
  );
}

// ─────────────────────────────────────────────────────────
// Sketchy box — hand-drawn rectangle
// ─────────────────────────────────────────────────────────
function WFBox({ children, style = {}, className = '', fill, stroke = wfColors.ink, strokeWidth = 1.4, radius = 6, padding, onClick }) {
  return (
    <div
      onClick={onClick}
      className={`rough ${className}`}
      style={{
        background: fill || 'transparent',
        border: `${strokeWidth}px solid ${stroke}`,
        borderRadius: radius,
        padding,
        ...style,
      }}
    >{children}</div>
  );
}

// Handwritten scribble line for "text placeholder"
function WFLine({ width = '100%', height = 6, offset = 0, color = wfColors.mute2 }) {
  return (
    <div style={{
      width, height, background: color, borderRadius: height / 2,
      marginTop: offset, opacity: 0.7,
    }} className="rough" />
  );
}

// Pill / chip
function WFPill({ children, color = wfColors.ink, fill, active, onClick, size = 'sm' }) {
  const pad = size === 'lg' ? '6px 14px' : size === 'md' ? '5px 11px' : '3px 9px';
  const fs = size === 'lg' ? 13 : size === 'md' ? 12 : 11;
  return (
    <span onClick={onClick} className="rough" style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: pad,
      border: `1.3px solid ${color}`,
      borderRadius: 999,
      background: fill || (active ? color : 'transparent'),
      color: active ? wfColors.cream : color,
      fontFamily: wfFont.hand, fontSize: fs, fontWeight: 500,
      lineHeight: 1, whiteSpace: 'nowrap',
    }}>{children}</span>
  );
}

// Primary sketchy button
function WFButton({ children, variant = 'primary', size = 'lg', icon, onClick, style = {} }) {
  const h = size === 'lg' ? 44 : size === 'md' ? 36 : 30;
  const fs = size === 'lg' ? 16 : size === 'md' ? 14 : 12;
  const isPrimary = variant === 'primary';
  return (
    <button onClick={onClick} className="rough" style={{
      height: h, width: '100%', padding: '0 16px',
      background: isPrimary ? wfColors.accent : 'transparent',
      color: isPrimary ? wfColors.cream : wfColors.ink,
      border: `1.6px solid ${isPrimary ? wfColors.ink : wfColors.ink}`,
      borderRadius: 8,
      fontFamily: wfFont.sketch, fontSize: fs + 4, fontWeight: 700, letterSpacing: 0.3,
      boxShadow: isPrimary ? `2px 2px 0 ${wfColors.ink}` : 'none',
      cursor: 'pointer',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
      ...style,
    }}>
      {icon && <WFIcon name={icon} size={18} color={isPrimary ? wfColors.cream : wfColors.ink} />}
      {children}
    </button>
  );
}

// Input field
function WFInput({ label, placeholder, value, icon, note, right, rows = 1 }) {
  return (
    <div style={{ marginBottom: 12 }}>
      {label && (
        <div style={{ fontFamily: wfFont.hand, fontSize: 12, color: wfColors.ink, marginBottom: 5, fontWeight: 700 }}>
          {label}
        </div>
      )}
      <div className="rough" style={{
        display: 'flex', alignItems: rows > 1 ? 'flex-start' : 'center', gap: 8,
        padding: rows > 1 ? '10px 12px' : '0 12px',
        minHeight: rows > 1 ? rows * 18 + 14 : 38,
        border: `1.3px solid ${wfColors.ink}`, borderRadius: 6, background: wfColors.cream,
      }}>
        {icon && <WFIcon name={icon} size={16} color={wfColors.mute} />}
        <span style={{ flex: 1, fontFamily: wfFont.body, fontSize: 13, color: value ? wfColors.ink : wfColors.mute }}>
          {value || placeholder}
        </span>
        {right}
      </div>
      {note && <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, marginTop: 3 }}>{note}</div>}
    </div>
  );
}

// Radio row
function WFRadio({ label, checked, onClick, trailing }) {
  return (
    <div onClick={onClick} className="rough" style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '10px 12px',
      border: `1.3px solid ${checked ? wfColors.accent : wfColors.ink}`,
      borderRadius: 6,
      background: checked ? wfColors.accentSoft : 'transparent',
      marginBottom: 6,
    }}>
      <div style={{
        width: 16, height: 16, borderRadius: '50%',
        border: `1.5px solid ${checked ? wfColors.accent : wfColors.ink}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {checked && <div style={{ width: 8, height: 8, borderRadius: '50%', background: wfColors.accent }} />}
      </div>
      <span style={{ flex: 1, fontFamily: wfFont.body, fontSize: 13, color: wfColors.ink }}>{label}</span>
      {trailing}
    </div>
  );
}

// Checkbox row
function WFCheck({ label, checked, onClick, sub }) {
  return (
    <div onClick={onClick} className="rough" style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '8px 4px',
    }}>
      <div className="rough" style={{
        width: 18, height: 18, borderRadius: 4,
        border: `1.4px solid ${wfColors.ink}`,
        background: checked ? wfColors.accent : 'transparent',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
      }}>
        {checked && <WFIcon name="check" size={13} color={wfColors.cream} strokeWidth={2.2} />}
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontFamily: wfFont.body, fontSize: 13, color: wfColors.ink }}>{label}</div>
        {sub && <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute }}>{sub}</div>}
      </div>
    </div>
  );
}

// Slider
function WFSlider({ label, value, min = 0, max = 100, unit, labels, markers = false }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div style={{ marginBottom: 10 }}>
      {label && (
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ fontFamily: wfFont.hand, fontSize: 12, color: wfColors.ink, fontWeight: 700 }}>{label}</span>
          <span style={{ fontFamily: wfFont.sketch, fontSize: 18, color: wfColors.accent, fontWeight: 700, lineHeight: 1 }}>
            {value}{unit}
          </span>
        </div>
      )}
      <div className="rough" style={{ position: 'relative', height: 8, background: wfColors.paper2, borderRadius: 4, border: `1.2px solid ${wfColors.ink}` }}>
        <div style={{
          position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`,
          background: wfColors.accent, borderRadius: 4,
        }} />
        <div className="rough" style={{
          position: 'absolute', left: `${pct}%`, top: '50%',
          transform: 'translate(-50%,-50%)',
          width: 18, height: 18, borderRadius: '50%',
          background: wfColors.cream, border: `1.6px solid ${wfColors.ink}`,
          boxShadow: `1.5px 1.5px 0 ${wfColors.ink}`,
        }} />
      </div>
      {labels && (
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 5, fontFamily: wfFont.hand, fontSize: 9, color: wfColors.mute }}>
          {labels.map((l, i) => <span key={i}>{l}</span>)}
        </div>
      )}
    </div>
  );
}

// Section header inside a screen
function WFSection({ title, right, style = {} }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 8, ...style }}>
      <span style={{ fontFamily: wfFont.sketch, fontSize: 20, fontWeight: 700, color: wfColors.ink, lineHeight: 1 }}>{title}</span>
      {right}
    </div>
  );
}

// Scrollable region
function WFScroll({ children, style = {}, pad = '0 16px 16px' }) {
  return (
    <div style={{ flex: 1, overflow: 'auto', padding: pad, ...style }}>{children}</div>
  );
}

// Hand-drawn squiggly underline
function WFSquiggle({ width = 60, color = wfColors.accent, top = -2 }) {
  return (
    <svg width={width} height="6" viewBox={`0 0 ${width} 6`} style={{ display: 'block', marginTop: top }}>
      <path d={`M 2 3 Q ${width*0.2} 0 ${width*0.4} 3 T ${width*0.8} 3 T ${width-2} 3`} stroke={color} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

// PostIt-like callout — use on canvas, not in phone
function WFCallout({ children, rotate = -2, color = '#fef4a8', style = {} }) {
  return (
    <div style={{
      background: color, padding: '10px 14px',
      fontFamily: wfFont.sketch, fontSize: 16, color: '#5a4a2a',
      transform: `rotate(${rotate}deg)`,
      boxShadow: '2px 3px 6px rgba(0,0,0,0.15)',
      maxWidth: 240, lineHeight: 1.2,
      ...style,
    }}>{children}</div>
  );
}

// Arrow annotation
function WFArrow({ from, to, color = '#5a4a2a', label, labelOffset = [0, 0] }) {
  // from/to are [x, y]; label optional
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const mid = [from[0] + dx/2, from[1] + dy/2];
  const d = `M ${from[0]} ${from[1]} Q ${mid[0] + (dy > 0 ? 20 : -20)} ${mid[1]} ${to[0]} ${to[1]}`;
  return (
    <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
      <defs>
        <marker id="arrh" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 Z" fill={color} />
        </marker>
      </defs>
      <path d={d} stroke={color} strokeWidth="1.4" fill="none" strokeDasharray="4 3" markerEnd="url(#arrh)" className="rough" />
      {label && (
        <text x={mid[0] + labelOffset[0]} y={mid[1] + labelOffset[1]} fontFamily="Caveat, cursive" fontSize="15" fill={color} fontStyle="italic">{label}</text>
      )}
    </svg>
  );
}

Object.assign(window, {
  WF_PHONE_W, WF_PHONE_H, wfColors, wfFont,
  WFPhone, WFTabBar, WFIcon, WFTopBar, WFArabic,
  WFBox, WFLine, WFPill, WFButton, WFInput, WFRadio, WFCheck, WFSlider,
  WFSection, WFScroll, WFSquiggle, WFCallout, WFArrow,
});
