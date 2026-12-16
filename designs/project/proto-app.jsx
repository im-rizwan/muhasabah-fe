// ── App context + state + PhoneShell ─────────────────────────────────────

const AppContext = React.createContext({});
const useApp = () => React.useContext(AppContext);

const INITIAL_PRAYER_STATUS = { Fajr:'on_time', Zuhr:'on_time', Asr:null, Maghrib:null, Isha:null };

const INITIAL_LOGS = [
  { id:1, cat:'prayer', icon:'mosque', title:'Fajr · Prayed on time', sub:'Masjid · Khushu 4/5', time:'05:18', color:tok.em },
  { id:2, cat:'quran',  icon:'book',   title:'Al-Mulk · Recitation',  sub:'30 verses · Juzz 29', time:'06:02', color:tok.em },
  { id:3, cat:'dhikr',  icon:'dhikr',  title:'Morning Azkar',         sub:'100× Subhan-Allah',  time:'07:10', color:tok.em },
  { id:4, cat:'prayer', icon:'mosque', title:'Zuhr · Prayed on time', sub:'Masjid · Khushu 3/5', time:'12:45', color:tok.em },
];

const HADITH = [
  { text:'"The best of people are those who are most beneficial to people."', source:"Prophet \u066e \u00b7 Sahih al-Jami" },
  { text:'"Whoever believes in Allah and the Last Day should speak good or remain silent."', source:"Prophet \u066e \u00b7 Bukhari & Muslim" },
  { text:'"Make things easy, do not make them difficult; give glad tidings, do not repel."', source:"Prophet \u066e \u00b7 Bukhari" },
];

function AppProvider({ children }) {
  const [screen, setScreen]               = React.useState('splash');
  const [history, setHistory]             = React.useState([]);
  const [direction, setDirection]         = React.useState('forward');
  const [user, setUser]                   = React.useState(null);
  const [prayerStatus, setPrayerStatus]   = React.useState(INITIAL_PRAYER_STATUS);
  const [logs, setLogs]                   = React.useState(INITIAL_LOGS);
  const [showLogSheet, setShowLogSheet]   = React.useState(false);
  const [activeTab, setActiveTab]         = React.useState('home');
  const [toast, setToast]                 = React.useState(null);
  const [logCtx, setLogCtx]              = React.useState({}); // pre-fill context for log forms

  // navigate forward
  const navigate = React.useCallback((to, opts={}) => {
    setDirection(opts.direction || 'forward');
    setHistory(h => [...h, screen]);
    if (opts.ctx) setLogCtx(opts.ctx);
    setScreen(to);
  }, [screen]);

  // go back
  const goBack = React.useCallback(() => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setDirection('back');
    setHistory(h => h.slice(0, -1));
    setScreen(prev);
  }, [history]);

  // switch bottom tab
  const switchTab = React.useCallback((tab) => {
    const tabScreens = { home:'home', track:'track', insights:'insights', me:'me' };
    setDirection('fade');
    setActiveTab(tab);
    setHistory([]);
    setScreen(tabScreens[tab]);
  }, []);

  // show a toast for 2.5s
  const showToast = React.useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }, []);

  // log a prayer and update home
  const logPrayer = React.useCallback((data) => {
    setPrayerStatus(s => ({ ...s, [data.prayer]: data.status }));
    setLogs(l => [{
      id: Date.now(), cat:'prayer', icon:'mosque', color:tok.em,
      title:`${data.prayer} · ${STATUS_LABELS[data.status]||data.status}`,
      sub:`${data.location||'—'} · Khushu ${data.khushu}/5`,
      time: new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}),
    }, ...l]);
  }, []);

  const value = {
    screen, navigate, goBack, direction,
    user, setUser,
    prayerStatus, logPrayer,
    logs, setLogs,
    showLogSheet, setShowLogSheet,
    activeTab, switchTab,
    toast, showToast,
    logCtx, setLogCtx,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

const STATUS_LABELS = {
  on_time: 'Prayed on time',
  late: 'Prayed late',
  qada: 'Qada (making up)',
  missed: 'Missed',
};

const STATUS_COLOR = {
  on_time: tok.em,
  late: tok.am,
  qada: tok.ink3,
  missed: tok.ro,
};

// ── PhoneShell ────────────────────────────────────────────────────────────
function PhoneShell({ children }) {
  const { showLogSheet, setShowLogSheet, navigate, toast } = useApp();
  // detect screen size and scale phone to fit
  const [scale, setScale] = React.useState(1);
  React.useEffect(() => {
    const update = () => {
      const sw = window.innerWidth, sh = window.innerHeight;
      const s = Math.min(sw/410, sh/870, 1);
      setScale(s);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return (
    <div style={{transform:`scale(${scale})`,transformOrigin:'center center',transition:'transform .2s'}}>
      <div style={{
        width:390, height:844,
        background:tok.cr,
        borderRadius:47,
        position:'relative',
        overflow:'hidden',
        boxShadow:`
          0 0 0 1px rgba(255,255,255,0.08),
          0 0 0 9px #141210,
          0 0 0 10.5px rgba(255,255,255,0.05),
          0 50px 100px rgba(0,0,0,.9),
          0 30px 60px rgba(0,0,0,.6)
        `,
      }}>
        {children}
        {/* Log picker sheet */}
        {showLogSheet && (
          <div className="sheet-overlay" onClick={()=>setShowLogSheet(false)}>
            <div className="sheet-body" onClick={e=>e.stopPropagation()} style={{maxHeight:'88%'}}>
              <LogPickerSheet onClose={()=>setShowLogSheet(false)} navigate={navigate}/>
            </div>
          </div>
        )}
        {/* Toast */}
        {toast && <div className="toast">{toast}</div>}
      </div>
    </div>
  );
}

// ── Log picker sheet content ───────────────────────────────────────────────
function LogPickerSheet({ onClose, navigate }) {
  const [q, setQ] = React.useState('');
  const cats = [
    {id:'log_prayer',    icon:'mosque',  label:'Prayer',    color:tok.em},
    {id:'log_quran',     icon:'book',    label:'Quran',     color:tok.em},
    {id:'log_dhikr',     icon:'dhikr',   label:'Dhikr',     color:tok.em},
    {id:'log_fast',      icon:'fast',    label:'Fast',      color:tok.em},
    {id:'log_charity',   icon:'charity', label:'Charity',   color:tok.em},
    {id:'log_other_prayer', icon:'sparkle', label:'Sunnah Prayer', color:tok.em},
    {id:'log_study',     icon:'book',    label:'Study',     color:tok.pl},
    {id:'log_skill',     icon:'target',  label:'Skill',     color:tok.pl},
    {id:'log_fitness',   icon:'run',     label:'Fitness',   color:tok.am},
    {id:'log_nutrition', icon:'food',    label:'Nutrition', color:tok.am},
    {id:'log_sleep',     icon:'moon',    label:'Sleep',     color:tok.am},
    {id:'log_fitrah',    icon:'heart',   label:'Fitrah',    color:tok.am},
    {id:'log_task',      icon:'task',    label:'Task',      color:tok.ink5},
    {id:'log_intention', icon:'target',  label:'Intention', color:tok.ink5},
  ];
  const filtered = q ? cats.filter(c=>c.label.toLowerCase().includes(q.toLowerCase())) : cats;
  return (
    <div style={{padding:'16px 20px 32px'}}>
      {/* Handle */}
      <div style={{width:40,height:4,borderRadius:2,background:tok.ink1,margin:'0 auto 16px'}}/>
      <div style={{fontWeight:800,fontSize:22,color:tok.ink7,marginBottom:4}}>What did you do?</div>
      <div style={{fontFamily:tok.fa,fontSize:16,color:tok.ink3,marginBottom:16,direction:'rtl'}}>ماذا سجّلت؟</div>
      {/* Search */}
      <div style={{display:'flex',alignItems:'center',gap:10,padding:'0 14px',height:44,borderRadius:12,background:tok.cr,border:`1.5px solid ${tok.crB}`,marginBottom:20}}>
        <Icon name="search" size={16} color={tok.ink3}/>
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search activity…"
          style={{flex:1,border:'none',outline:'none',fontFamily:tok.f,fontSize:14,background:'transparent',color:tok.ink7}}/>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:10}}>
        {filtered.map(c=>(
          <button key={c.id} onClick={()=>{onClose();navigate(c.id);}} className="tap-scale" style={{
            display:'flex',flexDirection:'column',alignItems:'center',gap:6,
            padding:'12px 4px',borderRadius:14,background:`${c.color}10`,border:`1.5px solid ${c.color}25`,
          }}>
            <div style={{width:40,height:40,borderRadius:11,background:`${c.color}18`,display:'flex',alignItems:'center',justifyContent:'center'}}>
              <Icon name={c.icon} size={20} color={c.color}/>
            </div>
            <span style={{fontSize:11,fontWeight:600,color:tok.ink7,textAlign:'center',lineHeight:1.2}}>{c.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

Object.assign(window, { useApp, AppProvider, AppContext, PhoneShell, STATUS_LABELS, STATUS_COLOR, HADITH, INITIAL_LOGS, PRAYERS, PRAYER_TIMES, PRAYER_AR, LogPickerSheet });
