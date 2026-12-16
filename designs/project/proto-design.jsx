// ── Design tokens + all shared primitives ──────────────────────────────────

const tok = {
  // Ocean blue primary
  em:'#0ea5e9', emD:'#0369a1', emL:'#38bdf8',
  em50:'#f0f9ff', em100:'#e0f2fe', em200:'#bae6fd',
  // Pure white backgrounds
  cr:'#ffffff', crCard:'#ffffff', crB:'#e2e8f0', cr100:'#f8fafc',
  // Slate ink scale
  ink:'#0f172a', ink7:'#1e293b', ink5:'#475569', ink3:'#94a3b8', ink2:'#cbd5e1', ink1:'#e2e8f0',
  // Accent tones
  am:'#f59e0b', amS:'#fef3c7', ro:'#ef4444', roS:'#fee2e2', pl:'#8b5cf6', plS:'#ede9fe',
  f:"'Plus Jakarta Sans',-apple-system,sans-serif",
  fa:"'Amiri',serif",
};

// ── Islamic geometric SVG pattern (decorative) ───────────────────────────
const IslamicPattern = ({ opacity=0.06, color='#fff', size=64 }) => (
  <svg style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}>
    <defs>
      <pattern id="igp" x="0" y="0" width={size} height={size} patternUnits="userSpaceOnUse">
        <g stroke={color} strokeWidth="0.6" fill="none" opacity={opacity}>
          <polygon points={`${size/2},4 ${size-8},${size/4} ${size-8},${size*3/4} ${size/2},${size-4} 8,${size*3/4} 8,${size/4}`}/>
          <polygon points={`${size/2},12 ${size-14},${size/4+4} ${size-14},${size*3/4-4} ${size/2},${size-12} 14,${size*3/4-4} 14,${size/4+4}`}/>
          <line x1={size/2} y1="4" x2={size/2} y2={size-4}/>
          <line x1="8" y1={size/4} x2={size-8} y2={size*3/4}/>
          <line x1={size-8} y1={size/4} x2="8" y2={size*3/4}/>
        </g>
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#igp)"/>
  </svg>
);

// ── Icon library ──────────────────────────────────────────────────────────
const ICONS = {
  home:     <><path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-5h-6v5H4a1 1 0 01-1-1z"/></>,
  grid:     <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
  chart:    <><path d="M3 20h18M7 16v4M12 10v10M17 6v14"/></>,
  user:     <><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></>,
  back:     <><path d="M15 5l-8 7 8 7"/></>,
  x:        <><path d="M6 6l12 12M18 6L6 18"/></>,
  check:    <><path d="M4 12l6 6L20 6"/></>,
  plus:     <><path d="M12 5v14M5 12h14"/></>,
  more:     <><circle cx="5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="19" cy="12" r="1.5" fill="currentColor"/></>,
  bell:     <><path d="M6 17l12 0-1-8a5 5 0 00-10 0zm4 3a2 2 0 004 0"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/></>,
  search:   <><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></>,
  calendar: <><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 9h18"/></>,
  clock:    <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></>,
  chevron:  <><path d="M9 5l7 7-7 7"/></>,
  chevDown: <><path d="M5 9l7 7 7-7"/></>,
  edit:     <><path d="M4 20l4-1L20 7a1.4 1.4 0 00-2-2L6 17z"/></>,
  trash:    <><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></>,
  eye:      <><path d="M1 12S5 4 12 4s11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></>,
  lock:     <><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/></>,
  shield:   <><path d="M12 2l8 3v7c0 5-4 9-8 10-4-1-8-5-8-10V5z"/><path d="M8 12l3 3 5-6"/></>,
  mail:     <><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 7l10 7 10-7"/></>,
  download: <><path d="M12 3v14M5 11l7 7 7-7M3 21h18"/></>,
  filter:   <><path d="M3 4h18l-7 8.5V20l-4-2v-5.5z"/></>,
  mosque:   <><path d="M12 2s-2 2-2 4h4c0-2-2-4-2-4zM5 12c0-2 1.5-4 3-5h8c1.5 1 3 3 3 5v8H5z"/><path d="M10 15a2 2 0 014 0v5h-4z"/></>,
  book:     <><path d="M4 4.5C4 3.1 5.1 2 6.5 2H20v20H6.5A2.5 2.5 0 014 19.5z"/><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/></>,
  dhikr:    <><circle cx="12" cy="12" r="8"/><path d="M12 8v4l2 2"/><circle cx="12" cy="2" r="1.5" fill="currentColor"/></>,
  leaf:     <><path d="M4 20c0-8 8-16 16-16-4 8-8 12-16 16z"/><path d="M4 20l8-8"/></>,
  moon:     <><path d="M21 12.8A9 9 0 0111.2 3 9 9 0 1021 12.8z"/></>,
  run:      <><circle cx="14" cy="4" r="2"/><path d="M7 21l3-6 3 3 4-8 3 4M7 12l2-3 3 1 2-4"/></>,
  food:     <><path d="M6 2v12M10 2v5c0 2.8-1.8 5-4 5M18 2a5 5 0 01-5 5v13"/></>,
  heart:    <><path d="M12 21c-1-1-9-6-9-12a5 5 0 0110 0 5 5 0 0110 0c0 6-8 11-9 12-1-1z"/></>,
  target:   <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></>,
  list:     <><path d="M3 6h18M3 12h18M3 18h18"/><circle cx="19" cy="6" r="1.5" fill="currentColor"/><circle cx="19" cy="12" r="1.5" fill="currentColor"/></>,
  fast:     <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2M9 2h6"/></>,
  charity:  <><path d="M12 21l-8-5V8l8-5 8 5v8z"/><path d="M9 12l2 2 4-4"/></>,
  fitness:  <><path d="M6 11h4v6H6zM14 7h4v10h-4zM2 14h4M18 14h4"/></>,
  task:     <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 9h8M8 13h5"/><circle cx="16" cy="14" r="2.5"/><path d="M15 16l1 1 2-2"/></>,
  star:     <><path d="M12 2l3.1 6.3L22 9.3l-5 4.9 1.2 6.9L12 18l-6.2 3.1L7 14.2 2 9.3l6.9-1L12 2z"/></>,
  sparkle:  <><path d="M12 3l1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5z"/><path d="M5 3l.8 2.2L8 6l-2.2.8L5 9l-.8-2.2L2 6l2.2-.8z"/></>,
  flame:    <><path d="M12 2c0 4-4 6-4 10a4 4 0 008 0c0-2-1-3-1-4 1 1 2 2.5 2 4a6 6 0 01-12 0c0-5 4-8 4-10z"/></>,
  info:     <><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></>,
  check_c:  <><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-5"/></>,
};

function Icon({ name, size=20, color='currentColor', strokeWidth=1.7, fill=false }) {
  const d = ICONS[name] || ICONS.info;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24"
      fill={fill ? color : 'none'} stroke={color}
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      style={{flexShrink:0,display:'block'}}>
      {d}
    </svg>
  );
}

// ── StatusBar ─────────────────────────────────────────────────────────────
function StatusBar({ light=false }) {
  const c = light ? 'rgba(255,255,255,0.9)' : tok.ink7;
  return (
    <div style={{height:50,display:'flex',alignItems:'flex-end',justifyContent:'space-between',padding:'0 28px 8px',flexShrink:0}}>
      <span style={{fontWeight:700,fontSize:15,color:c,fontFamily:tok.f,letterSpacing:-.3}}>9:41</span>
      <div style={{position:'absolute',top:10,left:'50%',transform:'translateX(-50%)',width:120,height:32,background:light?'rgba(255,255,255,0.12)':tok.ink7,borderRadius:20}}/>
      <div style={{display:'flex',gap:6,alignItems:'center'}}>
        {/* signal dots */}
        <svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="7" width="3" height="5" rx="1" fill={c}/><rect x="5" y="4" width="3" height="8" rx="1" fill={c}/><rect x="10" y="1" width="3" height="11" rx="1" fill={c}/><rect x="15" y="0" width="3" height="12" rx="1" fill={c} opacity=".3"/></svg>
        {/* wifi */}
        <svg width="16" height="12" viewBox="0 0 16 12"><path d="M1 4Q8-1 15 4M3 7Q8 3 13 7M6 10Q8 8 10 10" stroke={c} strokeWidth="1.4" fill="none" strokeLinecap="round"/></svg>
        {/* battery */}
        <svg width="25" height="12" viewBox="0 0 25 12"><rect x=".5" y=".5" width="21" height="11" rx="3" stroke={c} strokeWidth="1"/><rect x="2" y="2" width="16" height="8" rx="2" fill={c}/><path d="M22 4v4" stroke={c} strokeWidth="2" strokeLinecap="round"/></svg>
      </div>
    </div>
  );
}

// ── TopBar ────────────────────────────────────────────────────────────────
function TopBar({ title, arabic, subtitle, left, right, bg='transparent', titleColor }) {
  return (
    <div style={{display:'flex',alignItems:'center',padding:'4px 20px 12px',background:bg,flexShrink:0,gap:8}}>
      <div style={{width:36,display:'flex',alignItems:'center'}}>{left}</div>
      <div style={{flex:1,textAlign:'center'}}>
        <div style={{fontWeight:700,fontSize:17,color:titleColor||tok.ink7,letterSpacing:-.3,lineHeight:1.2}}>{title}</div>
        {arabic && <div style={{fontFamily:tok.fa,fontSize:13,color:tok.ink3,marginTop:1,direction:'rtl'}}>{arabic}</div>}
        {subtitle && <div style={{fontSize:12,color:tok.ink3,marginTop:1}}>{subtitle}</div>}
      </div>
      <div style={{width:36,display:'flex',alignItems:'center',justifyContent:'flex-end'}}>{right}</div>
    </div>
  );
}

// ── IconBtn ────────────────────────────────────────────────────────────────
function IconBtn({ name, onPress, color, size=20, bg }) {
  return (
    <button onClick={onPress} className="tap-scale" style={{
      width:36,height:36,borderRadius:'50%',background:bg||'transparent',
      display:'flex',alignItems:'center',justifyContent:'center',color:color||tok.ink5,
    }}>
      <Icon name={name} size={size} color={color||tok.ink5}/>
    </button>
  );
}

// ── Primary button ─────────────────────────────────────────────────────────
function Btn({ children, onPress, variant='primary', size='lg', icon, disabled, style:sx={} }) {
  const h = size==='lg'?52:size==='md'?44:36;
  const fs = size==='lg'?16:size==='md'?15:13;
  const styles = {
    primary:{background:tok.em,color:'#fff',border:'none',boxShadow:'0 4px 16px rgba(29,107,79,.28)'},
    secondary:{background:'transparent',color:tok.em,border:`1.5px solid ${tok.em}`},
    ghost:{background:'transparent',color:tok.ink5,border:`1.5px solid ${tok.crB}`},
    danger:{background:tok.ro,color:'#fff',border:'none'},
    'danger-ghost':{background:'transparent',color:tok.ro,border:`1.5px solid ${tok.ro}`},
  };
  const s = styles[variant] || styles.primary;
  return (
    <button onClick={onPress} disabled={disabled} className="tap-scale" style={{
      height:h,width:'100%',borderRadius:14,display:'flex',alignItems:'center',
      justifyContent:'center',gap:8,fontSize:fs,fontWeight:700,letterSpacing:-.2,
      cursor:disabled?'not-allowed':undefined,opacity:disabled?.5:1,
      transition:'all .15s',...s,...sx,
    }}>
      {icon && <Icon name={icon} size={size==='lg'?20:16} color={variant==='primary'||variant==='danger'?'#fff':variant==='secondary'?tok.em:tok.ink5}/>}
      {children}
    </button>
  );
}

// ── Text Input ─────────────────────────────────────────────────────────────
function Inp({ label, placeholder, value, onChange, type='text', note, right, icon, multiline, rows=3, prefix, required }) {
  const [focused, setFocused] = React.useState(false);
  const borderC = focused ? tok.em : tok.crB;
  const shared = {
    flex:1,border:'none',outline:'none',fontFamily:tok.f,fontSize:15,
    color:tok.ink7,background:'transparent',
  };
  return (
    <div style={{marginBottom:16}}>
      {label && <label style={{display:'block',fontWeight:600,fontSize:13,color:tok.ink5,marginBottom:6,letterSpacing:.1}}>
        {label}{required && <span style={{color:tok.em,marginLeft:3}}>*</span>}
      </label>}
      <div style={{
        display:'flex',alignItems:multiline?'flex-start':'center',gap:8,
        padding:multiline?'12px 14px':'0 14px',
        minHeight:multiline?undefined:52,
        border:`1.5px solid ${borderC}`,borderRadius:12,
        background:focused?'#fff':tok.crCard,
        transition:'border-color .15s, background .15s',
        boxShadow:focused?`0 0 0 3px ${tok.em}20`:'none',
      }}>
        {icon && <Icon name={icon} size={18} color={focused?tok.em:tok.ink3}/>}
        {prefix && <span style={{color:tok.ink3,fontSize:15,whiteSpace:'nowrap'}}>{prefix}</span>}
        {multiline
          ? <textarea rows={rows} placeholder={placeholder} value={value} onChange={e=>onChange&&onChange(e.target.value)}
              onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
              style={{...shared,resize:'none',paddingTop:2,lineHeight:1.5}}/>
          : <input type={type} placeholder={placeholder} value={value||''} onChange={e=>onChange&&onChange(e.target.value)}
              onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
              style={{...shared,height:50}}/>
        }
        {right}
      </div>
      {note && <p style={{fontSize:12,color:tok.ink3,marginTop:4}}>{note}</p>}
    </div>
  );
}

// ── PickerField (dropdown-style) ───────────────────────────────────────────
function PickerField({ label, value, placeholder, icon, onPress, note }) {
  return (
    <div style={{marginBottom:16}}>
      {label && <label style={{display:'block',fontWeight:600,fontSize:13,color:tok.ink5,marginBottom:6}}>{label}</label>}
      <button onClick={onPress} className="tap-scale" style={{
        width:'100%',display:'flex',alignItems:'center',gap:10,
        padding:'0 14px',height:52,border:`1.5px solid ${tok.crB}`,borderRadius:12,
        background:tok.crCard,textAlign:'left',
      }}>
        {icon && <Icon name={icon} size={18} color={tok.ink3}/>}
        <span style={{flex:1,fontSize:15,color:value?tok.ink7:tok.ink3,fontFamily:tok.f}}>{value||placeholder}</span>
        <Icon name="chevDown" size={16} color={tok.ink3}/>
      </button>
      {note && <p style={{fontSize:12,color:tok.ink3,marginTop:4}}>{note}</p>}
    </div>
  );
}

// ── Pill / chip ────────────────────────────────────────────────────────────
function Pill({ children, active, onPress, color, size='sm', icon }) {
  const c = color||tok.em;
  const p = size==='lg'?'9px 18px':size==='md'?'7px 14px':'5px 12px';
  const fs = size==='lg'?14:size==='md'?13:12;
  return (
    <button onClick={onPress} className="tap-scale" style={{
      display:'inline-flex',alignItems:'center',gap:5,
      padding:p,borderRadius:999,fontWeight:600,fontSize:fs,fontFamily:tok.f,
      background:active?c:tok.em50,
      color:active?'#fff':c,
      border:`1.5px solid ${active?c:tok.em200}`,
      transition:'all .15s',whiteSpace:'nowrap',flexShrink:0,
    }}>
      {icon && <Icon name={icon} size={fs} color={active?'#fff':c}/>}
      {children}
    </button>
  );
}

// ── Toggle ────────────────────────────────────────────────────────────────
function Toggle({ on, onToggle }) {
  return (
    <button onClick={onToggle} className="tap-scale" style={{
      width:50,height:28,borderRadius:14,
      background:on?tok.em:tok.ink1,border:'none',
      position:'relative',transition:'background .2s',flexShrink:0,
    }}>
      <div style={{
        position:'absolute',top:3,left:on?24:3,
        width:22,height:22,borderRadius:'50%',background:'#fff',
        boxShadow:'0 1px 4px rgba(0,0,0,.2)',
        transition:'left .2s',
      }}/>
    </button>
  );
}

// ── Checkbox ───────────────────────────────────────────────────────────────
function Checkbox({ label, checked, onToggle, sub, size=18 }) {
  return (
    <button onClick={onToggle} style={{
      display:'flex',alignItems:'flex-start',gap:12,
      background:'none',border:'none',width:'100%',textAlign:'left',padding:'2px 0',
    }}>
      <div style={{
        width:size,height:size,borderRadius:5,marginTop:1,flexShrink:0,
        border:`2px solid ${checked?tok.em:tok.ink2}`,
        background:checked?tok.em:'transparent',
        display:'flex',alignItems:'center',justifyContent:'center',
        transition:'all .15s',
      }}>
        {checked && <Icon name="check" size={size-6} color="#fff" strokeWidth={2.5}/>}
      </div>
      <div>
        <div style={{fontSize:15,fontWeight:500,color:tok.ink7,lineHeight:1.4}}>{label}</div>
        {sub && <div style={{fontSize:12,color:tok.ink3,marginTop:2}}>{sub}</div>}
      </div>
    </button>
  );
}

// ── RadioCard ──────────────────────────────────────────────────────────────
function RadioCard({ label, sub, icon, checked, onPress, color }) {
  const c = color||tok.em;
  return (
    <button onClick={onPress} className="tap-scale" style={{
      display:'flex',alignItems:'center',gap:12,padding:'12px 14px',
      border:`2px solid ${checked?c:tok.crB}`,borderRadius:12,
      background:checked?`${c}0f`:'#fff',
      width:'100%',textAlign:'left',marginBottom:8,
      transition:'all .15s',
    }}>
      {icon && <div style={{width:36,height:36,borderRadius:10,background:checked?`${c}20`:tok.cr100,display:'flex',alignItems:'center',justifyContent:'center'}}>
        <Icon name={icon} size={18} color={checked?c:tok.ink3}/>
      </div>}
      <div style={{flex:1}}>
        <div style={{fontSize:15,fontWeight:600,color:checked?tok.ink7:tok.ink5}}>{label}</div>
        {sub && <div style={{fontSize:12,color:tok.ink3,marginTop:1}}>{sub}</div>}
      </div>
      <div style={{width:20,height:20,borderRadius:'50%',border:`2px solid ${checked?c:tok.ink2}`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
        {checked && <div style={{width:10,height:10,borderRadius:'50%',background:c}}/>}
      </div>
    </button>
  );
}

// ── StarSlider (khushu) ────────────────────────────────────────────────────
function StarSlider({ value, onChange, min=1, max=5, labels }) {
  return (
    <div>
      <div style={{display:'flex',gap:8,justifyContent:'center',marginBottom:8}}>
        {Array.from({length:max-min+1}).map((_,i)=>{
          const v=i+min;
          return (
            <button key={v} onClick={()=>onChange(v)} className="tap-scale" style={{
              width:44,height:44,borderRadius:10,border:'none',
              background:v<=value?tok.em:tok.cr100,
              display:'flex',alignItems:'center',justifyContent:'center',
              transition:'all .15s',
            }}>
              <Icon name="star" size={22} color={v<=value?'#fff':tok.ink2} fill={v<=value} strokeWidth={1.5}/>
            </button>
          );
        })}
      </div>
      {labels && (
        <div style={{display:'flex',justifyContent:'space-between',padding:'0 4px'}}>
          {labels.map((l,i)=>(
            <span key={i} style={{fontSize:11,color:tok.ink3,fontWeight:500}}>{l}</span>
          ))}
        </div>
      )}
    </div>
  );
}

// ── RangeSlider ────────────────────────────────────────────────────────────
function RangeSlider({ value, onChange, min=0, max=100, step=1 }) {
  const pct = ((value-min)/(max-min))*100;
  return (
    <div style={{position:'relative',height:6,borderRadius:3,background:tok.ink1}}>
      <div style={{position:'absolute',left:0,top:0,bottom:0,width:`${pct}%`,borderRadius:3,background:tok.em,transition:'width .1s'}}/>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e=>onChange(Number(e.target.value))}
        style={{position:'absolute',inset:0,opacity:0,width:'100%',cursor:'pointer',height:'100%'}}/>
      <div style={{position:'absolute',top:'50%',left:`${pct}%`,transform:'translate(-50%,-50%)',width:22,height:22,borderRadius:'50%',background:'#fff',border:`2px solid ${tok.em}`,boxShadow:'0 2px 6px rgba(0,0,0,.15)',transition:'left .1s',pointerEvents:'none'}}/>
    </div>
  );
}

// ── Card ───────────────────────────────────────────────────────────────────
function Card({ children, style:sx={}, onPress, pad='16px' }) {
  return (
    <div onClick={onPress} style={{
      background:'#fff',borderRadius:16,border:`1px solid ${tok.crB}`,
      boxShadow:'0 1px 4px rgba(26,20,16,.06)',padding:pad,
      cursor:onPress?'pointer':undefined,...sx,
    }}>
      {children}
    </div>
  );
}

// ── SectionHeader ──────────────────────────────────────────────────────────
function SectionHeader({ title, action, actionLabel='See all' }) {
  return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:12}}>
      <h3 style={{fontSize:17,fontWeight:700,color:tok.ink7,letterSpacing:-.3}}>{title}</h3>
      {action && <button onClick={action} style={{fontSize:13,fontWeight:600,color:tok.em,background:'none',border:'none'}}>{actionLabel}</button>}
    </div>
  );
}

// ── Screen wrapper ─────────────────────────────────────────────────────────
function Screen({ children, bg, statusLight=false, fullBg=false }) {
  return (
    <div style={{
      position:'absolute',inset:0,background:bg||tok.cr,
      display:'flex',flexDirection:'column',overflowY:fullBg?undefined:'hidden',
    }}>
      <StatusBar light={statusLight}/>
      {children}
    </div>
  );
}

// ── Scrollable ─────────────────────────────────────────────────────────────
function Scrollable({ children, style:sx={}, pad='0 20px 24px' }) {
  return (
    <div style={{flex:1,overflowY:'auto',WebkitOverflowScrolling:'touch',padding:pad,...sx}}>
      {children}
    </div>
  );
}

// ── BottomNav ──────────────────────────────────────────────────────────────
function BottomNav({ activeTab, onTab, onFab }) {
  const tabs = [
    {id:'home',icon:'home',label:'Home'},
    {id:'track',icon:'grid',label:'Track'},
  ];
  const tabs2 = [
    {id:'insights',icon:'chart',label:'Insights'},
    {id:'me',icon:'user',label:'Me'},
  ];
  return (
    <div style={{
      height:82,background:'#fff',borderTop:`1px solid ${tok.crB}`,
      display:'flex',alignItems:'center',justifyContent:'space-around',
      flexShrink:0,position:'relative',paddingBottom:8,
    }}>
      {tabs.map(t=>(
        <NavTab key={t.id} {...t} active={activeTab===t.id} onPress={()=>onTab(t.id)}/>
      ))}
      {/* FAB */}
      <button onClick={onFab} className="tap-scale" style={{
        width:56,height:56,borderRadius:'50%',
        background:`linear-gradient(135deg, ${tok.emL}, ${tok.em})`,
        border:`3px solid #fff`,display:'flex',alignItems:'center',justifyContent:'center',
        boxShadow:`0 8px 24px ${tok.em}50`,marginBottom:12,
        position:'absolute',bottom:22,left:'50%',transform:'translateX(-50%)',
        zIndex:10,
      }}>
        <Icon name="plus" size={24} color="#fff" strokeWidth={2.5}/>
      </button>
      <div style={{width:56}}/>
      {tabs2.map(t=>(
        <NavTab key={t.id} {...t} active={activeTab===t.id} onPress={()=>onTab(t.id)}/>
      ))}
    </div>
  );
}
function NavTab({ icon, label, active, onPress }) {
  return (
    <button onClick={onPress} style={{
      display:'flex',flexDirection:'column',alignItems:'center',gap:3,
      width:60,background:'none',border:'none',paddingBottom:4,
    }}>
      <Icon name={icon} size={22} color={active?tok.em:tok.ink3} strokeWidth={active?2:1.7}/>
      <span style={{fontSize:10,fontWeight:active?700:500,color:active?tok.em:tok.ink3,letterSpacing:.3}}>{label}</span>
      {active && <div style={{width:4,height:4,borderRadius:'50%',background:tok.em,marginTop:-2}}/>}
    </button>
  );
}

// ── LogRow (activity log item) ─────────────────────────────────────────────
function LogRow({ icon, title, sub, time, color, onPress }) {
  const c = color||tok.em;
  return (
    <button onClick={onPress} style={{
      display:'flex',alignItems:'center',gap:12,padding:'10px 0',
      width:'100%',background:'none',border:'none',textAlign:'left',
      borderBottom:`1px solid ${tok.crB}`,
    }}>
      <div style={{width:38,height:38,borderRadius:10,background:`${c}15`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
        <Icon name={icon} size={18} color={c}/>
      </div>
      <div style={{flex:1,minWidth:0}}>
        <div style={{fontSize:14,fontWeight:600,color:tok.ink7,letterSpacing:-.2,lineHeight:1.3}}>{title}</div>
        <div style={{fontSize:12,color:tok.ink3,marginTop:2,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{sub}</div>
      </div>
      <div style={{fontSize:12,color:tok.ink3,flexShrink:0}}>{time}</div>
    </button>
  );
}

// ── SettingRow ─────────────────────────────────────────────────────────────
function SettingRow({ icon, label, sub, right, onPress, color, danger }) {
  return (
    <button onClick={onPress} style={{
      display:'flex',alignItems:'center',gap:12,padding:'13px 0',
      width:'100%',background:'none',border:'none',textAlign:'left',
      borderBottom:`1px solid ${tok.crB}`,
    }}>
      {icon && <div style={{width:34,height:34,borderRadius:9,background:danger?tok.roS:tok.em50,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
        <Icon name={icon} size={17} color={danger?tok.ro:(color||tok.em)}/>
      </div>}
      <div style={{flex:1}}>
        <div style={{fontSize:15,fontWeight:600,color:danger?tok.ro:tok.ink7}}>{label}</div>
        {sub && <div style={{fontSize:12,color:tok.ink3,marginTop:1}}>{sub}</div>}
      </div>
      {right || <Icon name="chevron" size={16} color={tok.ink2}/>}
    </button>
  );
}

// ── ArabicText ────────────────────────────────────────────────────────────
function Ar({ text, size=16, color, style:sx={} }) {
  return <span style={{fontFamily:tok.fa,fontSize:size,color:color||tok.ink3,direction:'rtl',...sx}}>{text}</span>;
}

// ── Toast ─────────────────────────────────────────────────────────────────
// (rendered by App, triggered via context)

// ── Prayer constants (shared across screens) ──────────────────────────────
const PRAYERS = ['Fajr','Zuhr','Asr','Maghrib','Isha'];
const PRAYER_TIMES = { Fajr:'05:12', Zuhr:'12:30', Asr:'15:42', Maghrib:'18:54', Isha:'20:22' };
const PRAYER_AR = { Fajr:'الفجر', Zuhr:'الظهر', Asr:'العصر', Maghrib:'المغرب', Isha:'العشاء' };

Object.assign(window, {
  tok, IslamicPattern, Icon, StatusBar, TopBar, IconBtn,
  PRAYERS, PRAYER_TIMES, PRAYER_AR,
  Btn, Inp, PickerField, Pill, Toggle, Checkbox,
  RadioCard, StarSlider, RangeSlider, Card, SectionHeader,
  Screen, Scrollable, BottomNav, LogRow, SettingRow, Ar,
});
