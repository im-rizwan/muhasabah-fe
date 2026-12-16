// ── Global design system: 5 themes · 4 fonts · live switcher ─────────────

const THEMES = [
  {
    id:'ocean', name:'Ocean Blue', emoji:'🌊',
    colors:{ em:'#0ea5e9', emD:'#0369a1', emL:'#38bdf8',
             em50:'#f0f9ff', em100:'#e0f2fe', em200:'#bae6fd' },
  },
  {
    id:'emerald', name:'Emerald', emoji:'🌿',
    colors:{ em:'#10b981', emD:'#065f46', emL:'#34d399',
             em50:'#ecfdf5', em100:'#d1fae5', em200:'#a7f3d0' },
  },
  {
    id:'violet', name:'Violet', emoji:'✨',
    colors:{ em:'#8b5cf6', emD:'#5b21b6', emL:'#a78bfa',
             em50:'#f5f3ff', em100:'#ede9fe', em200:'#ddd6fe' },
  },
  {
    id:'rose', name:'Rose', emoji:'🌸',
    colors:{ em:'#f43f5e', emD:'#9f1239', emL:'#fb7185',
             em50:'#fff1f2', em100:'#ffe4e6', em200:'#fecdd3' },
  },
  {
    id:'amber', name:'Amber', emoji:'☀️',
    colors:{ em:'#f59e0b', emD:'#b45309', emL:'#fbbf24',
             em50:'#fffbeb', em100:'#fef3c7', em200:'#fde68a' },
  },
];

const FONT_OPTIONS = [
  { id:'jakarta', name:'Jakarta',  val:"'Plus Jakarta Sans',-apple-system,sans-serif", sample:'Aa' },
  { id:'inter',   name:'Inter',    val:"'Inter',-apple-system,sans-serif",              sample:'Aa' },
  { id:'dm',      name:'DM Sans',  val:"'DM Sans',-apple-system,sans-serif",            sample:'Aa' },
  { id:'outfit',  name:'Outfit',   val:"'Outfit',-apple-system,sans-serif",             sample:'Aa' },
];

// ── Load Google Fonts for all options ─────────────────────────────────────
(function loadFonts() {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=DM+Sans:wght@400;500;600;700;800&family=Outfit:wght@400;500;600;700;800&display=swap';
  document.head.appendChild(link);
})();

// ── Apply theme to live tok object + CSS vars ──────────────────────────────
function applyThemeToTok(theme, fontVal) {
  Object.assign(tok, theme.colors);
  if (fontVal) tok.f = fontVal;
  // also update CSS custom properties so any CSS-in-CSS refs update
  const r = document.documentElement;
  r.style.setProperty('--em',   theme.colors.em);
  r.style.setProperty('--em-d', theme.colors.emD);
  r.style.setProperty('--em-l', theme.colors.emL);
  r.style.setProperty('--em50', theme.colors.em50);
  r.style.setProperty('--em100',theme.colors.em100);
  r.style.setProperty('--em200',theme.colors.em200);
  if (fontVal) r.style.setProperty('--font', fontVal);
}

// ── Theme context ──────────────────────────────────────────────────────────
const ThemeCtx = React.createContext({});
const useTheme = () => React.useContext(ThemeCtx);

function ThemeProvider({ children }) {
  const [themeId, setThemeId] = React.useState('ocean');
  const [fontId,  setFontId]  = React.useState('jakarta');
  const [renderKey, setRenderKey] = React.useState(0);
  const [showPanel, setShowPanel] = React.useState(false);

  const selectTheme = (tid) => {
    const t = THEMES.find(x => x.id === tid) || THEMES[0];
    const f = FONT_OPTIONS.find(x => x.id === fontId) || FONT_OPTIONS[0];
    applyThemeToTok(t, f.val);
    setThemeId(tid);
    setRenderKey(k => k + 1);
  };

  const selectFont = (fid) => {
    const t = THEMES.find(x => x.id === themeId) || THEMES[0];
    const f = FONT_OPTIONS.find(x => x.id === fid) || FONT_OPTIONS[0];
    applyThemeToTok(t, f.val);
    setFontId(fid);
    setRenderKey(k => k + 1);
  };

  return (
    <ThemeCtx.Provider value={{ themeId, fontId, renderKey, showPanel, setShowPanel, selectTheme, selectFont }}>
      {children}
    </ThemeCtx.Provider>
  );
}

// ── Theme switcher — floating button + bottom sheet inside phone ───────────
function ThemeSwitcherBtn() {
  const { setShowPanel } = useTheme();
  return (
    <button
      onClick={() => setShowPanel(p => !p)}
      style={{
        position:'fixed', bottom:24, left:'50%', transform:'translateX(-50%)',
        zIndex:9999,
        display:'flex', alignItems:'center', gap:8,
        padding:'10px 20px', borderRadius:999,
        background:'rgba(15,23,42,0.85)',
        backdropFilter:'blur(12px)',
        border:'1px solid rgba(255,255,255,0.12)',
        color:'#fff', fontFamily:tok.f, fontSize:13, fontWeight:600,
        boxShadow:'0 8px 32px rgba(0,0,0,0.4)',
        cursor:'pointer',
        whiteSpace:'nowrap',
      }}
    >
      <span style={{fontSize:16}}>🎨</span>
      <span>Design system</span>
    </button>
  );
}

// ── Theme sheet (rendered inside phone as overlay) ─────────────────────────
function ThemeSheet() {
  const { themeId, fontId, showPanel, setShowPanel, selectTheme, selectFont } = useTheme();
  if (!showPanel) return null;

  return (
    <div style={{
      position:'absolute', inset:0, zIndex:500,
      background:'rgba(15,23,42,0.6)', backdropFilter:'blur(4px)',
      display:'flex', flexDirection:'column', justifyContent:'flex-end',
    }} onClick={() => setShowPanel(false)}>
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background:'#fff', borderRadius:'24px 24px 0 0',
          padding:'20px 20px 40px',
          boxShadow:'0 -8px 40px rgba(0,0,0,0.15)',
          animation:'sheetUp .3s cubic-bezier(.32,0,.67,0) both',
        }}
      >
        {/* Handle */}
        <div style={{width:40,height:4,borderRadius:2,background:tok.ink1,margin:'0 auto 20px'}}/>

        {/* Header */}
        <div style={{fontSize:20,fontWeight:800,color:tok.ink7,letterSpacing:-.4,marginBottom:4}}>
          Design system
        </div>
        <div style={{fontSize:13,color:tok.ink3,marginBottom:20}}>
          Switch themes and fonts live across the whole app
        </div>

        {/* Colour themes */}
        <div style={{fontSize:12,fontWeight:700,color:tok.ink5,letterSpacing:.5,marginBottom:12}}>
          COLOUR THEME
        </div>
        <div style={{display:'flex',gap:10,marginBottom:24,overflowX:'auto',paddingBottom:4}}>
          {THEMES.map(t => {
            const active = themeId === t.id;
            return (
              <button key={t.id} onClick={() => selectTheme(t.id)} style={{
                display:'flex',flexDirection:'column',alignItems:'center',gap:6,
                padding:'10px 8px',borderRadius:14,
                border:`2px solid ${active ? t.colors.em : tok.crB}`,
                background:active ? `${t.colors.em}10` : '#fff',
                flexShrink:0, minWidth:64,
                transition:'all .18s',
              }}>
                {/* Colour swatch */}
                <div style={{
                  width:36,height:36,borderRadius:10,
                  background:`linear-gradient(135deg, ${t.colors.emD}, ${t.colors.em}, ${t.colors.emL})`,
                  boxShadow:active ? `0 4px 14px ${t.colors.em}50` : 'none',
                }}/>
                <span style={{fontSize:11,fontWeight:600,color:active?tok.ink7:tok.ink3}}>{t.name}</span>
                {active && (
                  <div style={{width:6,height:6,borderRadius:'50%',background:t.colors.em}}/>
                )}
              </button>
            );
          })}
        </div>

        {/* Font options */}
        <div style={{fontSize:12,fontWeight:700,color:tok.ink5,letterSpacing:.5,marginBottom:12}}>
          TYPEFACE
        </div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:24}}>
          {FONT_OPTIONS.map(f => {
            const active = fontId === f.id;
            return (
              <button key={f.id} onClick={() => selectFont(f.id)} style={{
                display:'flex',alignItems:'center',gap:10,
                padding:'12px 14px',borderRadius:12,
                border:`2px solid ${active ? tok.em : tok.crB}`,
                background:active ? tok.em50 : '#fff',
                transition:'all .18s',
              }}>
                <div style={{
                  width:36,height:36,borderRadius:9,
                  background:active ? tok.em100 : tok.cr100,
                  display:'flex',alignItems:'center',justifyContent:'center',
                  fontFamily:f.val,fontSize:18,fontWeight:700,color:active?tok.em:tok.ink3,
                  flexShrink:0,
                }}>{f.sample}</div>
                <div style={{textAlign:'left'}}>
                  <div style={{fontSize:13,fontWeight:700,color:active?tok.ink7:tok.ink5,fontFamily:f.val}}>{f.name}</div>
                  <div style={{fontSize:10,color:tok.ink3,marginTop:1,fontFamily:f.val}}>abcdefg 123</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Live preview strip */}
        <div style={{
          padding:'12px 16px',borderRadius:12,
          background:tok.em50,border:`1px solid ${tok.em200}`,
          display:'flex',alignItems:'center',gap:12,
        }}>
          <div style={{width:36,height:36,borderRadius:10,background:tok.em,display:'flex',alignItems:'center',justifyContent:'center'}}>
            <Icon name="mosque" size={20} color="#fff"/>
          </div>
          <div style={{flex:1}}>
            <div style={{fontSize:15,fontWeight:700,color:tok.ink7,fontFamily:tok.f}}>Live preview</div>
            <div style={{fontSize:12,color:tok.em,fontFamily:tok.f}}>Theme applied instantly ✓</div>
          </div>
          <Btn size="sm" onPress={() => setShowPanel(false)} sx={{width:'auto',padding:'0 14px'}}>Done</Btn>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { THEMES, FONT_OPTIONS, ThemeProvider, ThemeCtx, useTheme, ThemeSwitcherBtn, ThemeSheet, applyThemeToTok });
