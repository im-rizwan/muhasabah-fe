// ── Extra screens: Empty states · Edit log · Prayer time onboarding ───────

// ── Empty state component ─────────────────────────────────────────────────
function EmptyState({ icon, color, title, arabic, body, cta, cta2, onCta, onCta2, quote, quoteSource }) {
  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'0 32px', textAlign:'center' }}>
      {/* Illustrated icon area */}
      <div style={{
        width:100, height:100, borderRadius:28, marginBottom:24,
        background:`${color}12`, border:`1.5px solid ${color}25`,
        display:'flex', alignItems:'center', justifyContent:'center',
        position:'relative', overflow:'hidden',
      }}>
        {/* subtle Islamic geometric ring behind icon */}
        <svg width="100" height="100" viewBox="0 0 100 100" style={{position:'absolute',inset:0}}>
          <circle cx="50" cy="50" r="42" stroke={color} strokeWidth="0.7" fill="none" opacity="0.15" strokeDasharray="3 5"/>
          <circle cx="50" cy="50" r="34" stroke={color} strokeWidth="0.5" fill="none" opacity="0.1"/>
          <polygon points="50,18 62,38 84,42 68,58 72,80 50,68 28,80 32,58 16,42 38,38"
            stroke={color} strokeWidth="0.6" fill="none" opacity="0.1"/>
        </svg>
        <Icon name={icon} size={42} color={color} strokeWidth={1.4}/>
      </div>

      <div style={{ fontSize:22, fontWeight:800, color:tok.ink7, letterSpacing:-.4, lineHeight:1.2, marginBottom:6 }}>{title}</div>
      {arabic && <div style={{ fontFamily:tok.fa, fontSize:16, color:tok.ink3, marginBottom:10 }}>{arabic}</div>}
      <div style={{ fontSize:14, color:tok.ink3, lineHeight:1.6, marginBottom:28, maxWidth:260 }}>{body}</div>

      {quote && (
        <div style={{
          width:'100%', padding:'12px 16px', borderRadius:12,
          background:`${color}08`, border:`1px solid ${color}20`,
          marginBottom:24, textAlign:'left',
        }}>
          <div style={{ fontSize:13, color:tok.ink7, fontStyle:'italic', lineHeight:1.5 }}>{quote}</div>
          {quoteSource && <div style={{ fontSize:11, color:tok.ink3, marginTop:6, fontWeight:600 }}>{quoteSource}</div>}
        </div>
      )}

      <div style={{ width:'100%', display:'flex', flexDirection:'column', gap:10 }}>
        {cta && <Btn onPress={onCta} icon="plus">{cta}</Btn>}
        {cta2 && <Btn variant="secondary" onPress={onCta2}>{cta2}</Btn>}
      </div>
    </div>
  );
}

// ── Empty · Ibadah (no prayers logged) ───────────────────────────────────
function ScrEmptyIbadah() {
  const { navigate, goBack } = useApp();
  return (
    <Screen>
      <TopBar title="Ibadah" arabic="عبادة" left={<IconBtn name="back" onPress={goBack}/>}/>
      <EmptyState
        icon="mosque" color={tok.em}
        title="Begin with Fajr"
        arabic="ابدأ بالفجر"
        body="Every journey of Ibadah begins with a single sincere intention. Log your first prayer and your garden will start to grow."
        quote='"Indeed, prayer prohibits immorality and wrongdoing."'
        quoteSource="Quran 29:45"
        cta="Log a prayer"
        onCta={()=>navigate('log_prayer')}
        cta2="Browse all Ibadah"
        onCta2={()=>navigate('log_other_prayer')}
      />
    </Screen>
  );
}

// ── Empty · Quran ─────────────────────────────────────────────────────────
function ScrEmptyQuran() {
  const { navigate, goBack } = useApp();
  return (
    <Screen>
      <TopBar title="Quran" arabic="القرآن" left={<IconBtn name="back" onPress={goBack}/>}/>
      <EmptyState
        icon="book" color={tok.em}
        title="Start your Quran journey"
        arabic="ابدأ رحلتك مع القرآن"
        body="Track your recitation, memorisation, and reflection. Even one ayah a day is a treasure."
        quote='"The best of you are those who learn the Quran and teach it."'
        quoteSource="Prophet ﷺ · Bukhari"
        cta="Log Quran session"
        onCta={()=>navigate('log_quran')}
      />
    </Screen>
  );
}

// ── Empty · Knowledge ─────────────────────────────────────────────────────
function ScrEmptyKnowledge() {
  const { navigate, goBack } = useApp();
  return (
    <Screen>
      <TopBar title="Knowledge" arabic="علم" left={<IconBtn name="back" onPress={goBack}/>}/>
      <EmptyState
        icon="book" color={tok.pl}
        title="Seek, and keep seeking"
        arabic="اطلب العلم"
        body="No study sessions or skills yet. The angels lower their wings for the seeker of knowledge."
        quote='"Seeking knowledge is an obligation upon every Muslim."'
        quoteSource="Prophet ﷺ · Ibn Majah"
        cta="Log a study session"
        onCta={()=>navigate('log_study')}
        cta2="Track a skill"
        onCta2={()=>navigate('log_skill')}
      />
    </Screen>
  );
}

// ── Empty · Health ────────────────────────────────────────────────────────
function ScrEmptyHealth() {
  const { navigate, goBack } = useApp();
  return (
    <Screen>
      <TopBar title="Health" arabic="صحّة" left={<IconBtn name="back" onPress={goBack}/>}/>
      <EmptyState
        icon="heart" color={tok.am}
        title="The body has a right over you"
        arabic="إنّ لجسدك عليك حقًّا"
        body="The Prophet ﷺ reminded us to care for our bodies. Start gently — any fitness, food, sleep or fitrah act counts."
        quote='"Your body has a right over you, your eyes have a right over you."'
        quoteSource="Prophet ﷺ · Bukhari"
        cta="Log exercise"
        onCta={()=>navigate('log_fitness')}
        cta2="Log sleep"
        onCta2={()=>navigate('log_sleep')}
      />
    </Screen>
  );
}

// ── Empty · Time & Productivity ───────────────────────────────────────────
function ScrEmptyTime() {
  const { navigate, goBack } = useApp();
  return (
    <Screen>
      <TopBar title="Time & Productivity" arabic="وقت" left={<IconBtn name="back" onPress={goBack}/>}/>
      <EmptyState
        icon="target" color={tok.ink5}
        title="Your time is a trust"
        arabic="وقتك أمانة"
        body="Begin with one sincere intention — the niyyah turns habits into worship."
        quote='"Take advantage of five before five: your youth before old age, your health before sickness, your wealth before poverty, your free time before preoccupation, and your life before death."'
        quoteSource="Prophet ﷺ · al-Bayhaqi"
        cta="Set an intention"
        onCta={()=>navigate('log_intention')}
        cta2="Add a task"
        onCta2={()=>navigate('log_task')}
      />
    </Screen>
  );
}

// ── Empty · Insights (no data yet) ───────────────────────────────────────
function ScrEmptyInsights() {
  const { navigate, goBack, switchTab } = useApp();
  return (
    <Screen>
      <TopBar title="Insights" arabic="تأمّل" left={<IconBtn name="back" onPress={goBack}/>}/>
      <EmptyState
        icon="chart" color={tok.em}
        title="Insights grow with your logs"
        body="Start logging your daily acts of worship, health and productivity. After a few days, beautiful patterns will appear here."
        quote={'"Consistency, even if small, is more beloved to Allah than an act done only occasionally."'}
        quoteSource="Prophet ﷺ · Bukhari & Muslim"
        cta="Log something now"
        onCta={()=>switchTab('track')}
        cta2="Go to home"
        onCta2={()=>switchTab('home')}
      />
    </Screen>
  );
}

// ── Empty · History ───────────────────────────────────────────────────────
function ScrEmptyHistory() {
  const { navigate, goBack, setShowLogSheet } = useApp();
  return (
    <Screen>
      <TopBar title="History" left={<IconBtn name="back" onPress={goBack}/>}/>
      <EmptyState
        icon="list" color={tok.em}
        title="No logs yet"
        body="Everything you track will appear here — prayers, Quran, dhikr, sleep and more. Your personal journey, all in one place."
        cta="Log your first act"
        onCta={()=>{ goBack(); setShowLogSheet(true); }}
      />
    </Screen>
  );
}

// ── Edit Log ──────────────────────────────────────────────────────────────
function ScrEditLog() {
  const { goBack, logs, setLogs, showToast, logCtx } = useApp();
  // logCtx.logId indicates which log to edit; fall back to first log
  const logId = logCtx?.logId;
  const original = logs.find(l => l.id === logId) || logs[0] || {
    id: 1, cat:'prayer', icon:'mosque', color:tok.em,
    title:'Zuhr · Prayed on time', sub:'Masjid · Khushu 3/5', time:'12:45',
  };

  // Parse out editable fields from title/sub
  const [status, setStatus]     = React.useState('on_time');
  const [location, setLoc]      = React.useState('Masjid');
  const [khushu, setKhushu]     = React.useState(3);
  const [notes, setNotes]       = React.useState('Focused after a busy morning.');
  const [showConfirm, setShowConfirm] = React.useState(false);

  const statuses = [
    { id:'on_time', label:'Prayed on time', color:tok.em },
    { id:'late',    label:'Prayed late',    color:tok.am },
    { id:'qada',    label:'Qada',           color:tok.ink3 },
    { id:'missed',  label:'Missed',         color:tok.ro },
  ];

  const handleSave = () => {
    setLogs(l => l.map(lg => lg.id === original.id
      ? { ...lg,
          title: `${original.title.split(' · ')[0]} · ${statuses.find(s=>s.id===status)?.label||status}`,
          sub: `${location} · Khushu ${khushu}/5`,
        }
      : lg
    ));
    showToast('Changes saved ✓');
    goBack();
  };

  const handleDelete = () => {
    setLogs(l => l.filter(lg => lg.id !== original.id));
    showToast('Log deleted');
    goBack();
  };

  return (
    <Screen>
      <TopBar
        title="Edit log"
        left={<IconBtn name="back" onPress={goBack}/>}
        right={
          <button onClick={()=>setShowConfirm(true)} style={{background:'none',border:'none',padding:4}}>
            <Icon name="trash" size={20} color={tok.ro}/>
          </button>
        }
      />
      <Scrollable>
        {/* Log identity card */}
        <div style={{
          borderRadius:16, padding:'14px 16px', marginBottom:20,
          background:`${original.color}10`, border:`1.5px solid ${original.color}30`,
          display:'flex', alignItems:'center', gap:12,
        }}>
          <div style={{width:44,height:44,borderRadius:13,background:`${original.color}20`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
            <Icon name={original.icon} size={22} color={original.color}/>
          </div>
          <div style={{flex:1}}>
            <div style={{fontSize:15,fontWeight:700,color:tok.ink7}}>{original.title}</div>
            <div style={{fontSize:12,color:tok.ink3,marginTop:2}}>{original.time} · Logged today</div>
          </div>
        </div>

        {/* Status */}
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>STATUS</div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
            {statuses.map(s=>(
              <button key={s.id} onClick={()=>setStatus(s.id)} className="tap-scale" style={{
                height:44,borderRadius:11,fontFamily:tok.f,fontSize:13,fontWeight:600,
                background:status===s.id?`${s.color}15`:'#fff',
                color:status===s.id?s.color:tok.ink3,
                border:`2px solid ${status===s.id?s.color:tok.crB}`,
                transition:'all .15s',
              }}>{s.label}</button>
            ))}
          </div>
        </div>

        {/* Location */}
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>LOCATION</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {['Masjid','Home (Jamaah)','Home (Solo)','Work','Other'].map(l=>(
              <Pill key={l} active={location===l} onPress={()=>setLoc(l)} size="md">{l}</Pill>
            ))}
          </div>
        </div>

        {/* Khushu */}
        <div style={{marginBottom:20}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3}}>KHUSHU (FOCUS)</div>
            <div style={{fontSize:13,fontWeight:700,color:tok.em}}>{khushu}/5</div>
          </div>
          <StarSlider value={khushu} onChange={setKhushu} min={1} max={5}
            labels={['Distracted','','Neutral','','Deep focus']}/>
        </div>

        <Inp label="Notes" placeholder="Reflection…" value={notes} onChange={setNotes} multiline rows={3}/>

        <div style={{display:'flex',gap:10}}>
          <div style={{flex:1}}><Btn variant="ghost" onPress={goBack}>Cancel</Btn></div>
          <div style={{flex:2}}><Btn onPress={handleSave} icon="check">Save changes</Btn></div>
        </div>

        {/* Delete confirmation sheet */}
        {showConfirm && (
          <div style={{
            position:'fixed',inset:0,background:'rgba(10,8,6,.55)',zIndex:300,
            display:'flex',alignItems:'flex-end',
          }} onClick={()=>setShowConfirm(false)}>
            <div onClick={e=>e.stopPropagation()} style={{
              width:'100%',background:'#fff',borderRadius:'24px 24px 0 0',
              padding:'20px 20px 40px',
            }}>
              <div style={{width:40,height:4,borderRadius:2,background:tok.ink1,margin:'0 auto 20px'}}/>
              <div style={{fontSize:18,fontWeight:800,color:tok.ink7,marginBottom:8}}>Delete this log?</div>
              <div style={{fontSize:14,color:tok.ink3,marginBottom:24,lineHeight:1.5}}>This log will be permanently removed. This action cannot be undone.</div>
              <div style={{display:'flex',gap:10}}>
                <div style={{flex:1}}><Btn variant="ghost" onPress={()=>setShowConfirm(false)}>Keep it</Btn></div>
                <div style={{flex:1}}><Btn variant="danger" onPress={handleDelete}>Delete</Btn></div>
              </div>
            </div>
          </div>
        )}
      </Scrollable>
    </Screen>
  );
}

// ── Prayer Time Onboarding ────────────────────────────────────────────────
function ScrPrayerTimeOnboarding() {
  const { navigate } = useApp();
  const [step, setStep]     = React.useState(0); // 0=method, 1=auto config, 2=manual, 3=done
  const [method, setMethod] = React.useState(null);
  const [calc, setCalc]     = React.useState('Muslim World League');
  const [location, setLocation] = React.useState('Istanbul, Türkiye');
  const [manualTimes, setManualTimes] = React.useState({
    Fajr:'05:12', Zuhr:'12:30', Asr:'15:42', Maghrib:'18:54', Isha:'20:22',
  });

  const calcMethods = [
    'Muslim World League',
    'ISNA (North America)',
    'Egyptian General Authority',
    'Umm Al-Qura (Makkah)',
    'University of Karachi',
    'Tehran (Shia)',
  ];

  // Step 0 — choose method
  if (step === 0) return (
    <Screen>
      <TopBar title="Prayer times" subtitle="Setup · 1 of 3"/>
      <Scrollable>
        <div style={{marginBottom:24}}>
          <div style={{fontSize:24,fontWeight:800,color:tok.ink7,letterSpacing:-.5,lineHeight:1.2}}>How should we calculate your prayer times?</div>
          <div style={{fontSize:14,color:tok.ink3,marginTop:8,lineHeight:1.5}}>You can change this anytime in Settings.</div>
        </div>
        <RadioCard
          icon="globe"
          label="Automatic (recommended)"
          sub="Fetched from a trusted API based on your city & country. Updates daily."
          checked={method==='auto'}
          onPress={()=>setMethod('auto')}
        />
        <RadioCard
          icon="clock"
          label="Manual entry"
          sub="Enter fixed times yourself. Best if you know your local masjid's schedule."
          checked={method==='manual'}
          onPress={()=>setMethod('manual')}
        />
        <div style={{marginTop:12}}>
          <Btn onPress={()=>{
            if(!method) return;
            setStep(method==='auto'?1:2);
          }} disabled={!method}>Continue →</Btn>
        </div>
        <button onClick={()=>navigate('home')} style={{width:'100%',textAlign:'center',marginTop:14,fontSize:14,color:tok.ink3,background:'none',border:'none',fontFamily:tok.f}}>
          Skip for now
        </button>
      </Scrollable>
    </Screen>
  );

  // Step 1 — auto config
  if (step === 1) return (
    <Screen>
      <TopBar title="Automatic times" subtitle="Setup · 2 of 3"
        left={<IconBtn name="back" onPress={()=>setStep(0)}/>}/>
      <Scrollable>
        <div style={{marginBottom:20}}>
          <div style={{fontSize:20,fontWeight:800,color:tok.ink7,letterSpacing:-.4}}>Choose a calculation method</div>
          <div style={{fontSize:13,color:tok.ink3,marginTop:6,lineHeight:1.5}}>Different scholarly bodies use slightly different astronomical formulas.</div>
        </div>
        <PickerField label="Your location" value={location} icon="globe"
          onPress={()=>{}} note="Synced from your profile"/>
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>CALCULATION METHOD</div>
          {calcMethods.map(m=>(
            <RadioCard key={m} label={m} checked={calc===m} onPress={()=>setCalc(m)}/>
          ))}
        </div>
        {/* Preview times */}
        <Card style={{padding:'14px 16px',marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.em,marginBottom:12}}>PREVIEW — {location}</div>
          {PRAYERS.map(p=>(
            <div key={p} style={{display:'flex',alignItems:'center',padding:'8px 0',borderBottom:`1px solid ${tok.crB}`}}>
              <div style={{width:70}}>
                <div style={{fontSize:14,fontWeight:600,color:tok.ink7}}>{p}</div>
                <div style={{fontFamily:tok.fa,fontSize:11,color:tok.ink3}}>{PRAYER_AR[p]}</div>
              </div>
              <div style={{flex:1,fontSize:15,fontWeight:700,color:tok.em}}>{PRAYER_TIMES[p]}</div>
              <div style={{fontSize:11,color:tok.ink3}}>calculated</div>
            </div>
          ))}
        </Card>
        <Btn onPress={()=>setStep(3)}>Confirm times →</Btn>
      </Scrollable>
    </Screen>
  );

  // Step 2 — manual entry
  if (step === 2) return (
    <Screen>
      <TopBar title="Manual times" subtitle="Setup · 2 of 3"
        left={<IconBtn name="back" onPress={()=>setStep(0)}/>}/>
      <Scrollable>
        <div style={{marginBottom:20}}>
          <div style={{fontSize:20,fontWeight:800,color:tok.ink7,letterSpacing:-.4}}>Enter your prayer times</div>
          <div style={{fontSize:13,color:tok.ink3,marginTop:6,lineHeight:1.5}}>You'll need to update these manually when seasons change.</div>
        </div>
        <div style={{
          padding:'12px 14px',borderRadius:12,background:tok.amS,
          border:`1px solid ${tok.am}30`,marginBottom:20,
          display:'flex',gap:10,alignItems:'flex-start',
        }}>
          <Icon name="info" size={18} color={tok.am}/>
          <div style={{fontSize:12,color:tok.am,lineHeight:1.4}}>Manual times don't adjust for daylight saving time automatically.</div>
        </div>
        {PRAYERS.map(p=>(
          <Inp key={p} label={`${p} · ${PRAYER_AR[p]}`}
            value={manualTimes[p]}
            onChange={v=>setManualTimes(t=>({...t,[p]:v}))}
            type="time" icon="clock"/>
        ))}
        <Btn onPress={()=>setStep(3)}>Save prayer times →</Btn>
      </Scrollable>
    </Screen>
  );

  // Step 3 — done / confirmation
  return (
    <Screen bg={tok.emD} statusLight>
      <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:'0 28px'}}>
        {/* Success icon */}
        <div style={{
          width:88,height:88,borderRadius:26,background:'rgba(255,255,255,0.12)',
          border:'2px solid rgba(255,255,255,0.2)',
          display:'flex',alignItems:'center',justifyContent:'center',marginBottom:20,
        }}>
          <Icon name="mosque" size={44} color="#fff" strokeWidth={1.4}/>
        </div>

        <div style={{fontSize:28,fontWeight:800,color:'#fff',textAlign:'center',letterSpacing:-.5,lineHeight:1.2}}>
          Prayer times set! 🕌
        </div>
        <div style={{fontFamily:tok.fa,fontSize:20,color:'rgba(255,255,255,0.45)',marginTop:8}}>الصلاة على وقتها</div>
        <div style={{fontSize:15,color:'rgba(255,255,255,0.6)',textAlign:'center',marginTop:12,lineHeight:1.6}}>
          {method==='auto'
            ? `Using ${calc} · ${location}. Times refresh automatically every 24 hours.`
            : 'Your times are saved. Remember to update them when seasons change.'}
        </div>

        {/* Preview times */}
        <div style={{
          width:'100%',marginTop:28,borderRadius:16,overflow:'hidden',
          background:'rgba(255,255,255,0.08)',border:'1px solid rgba(255,255,255,0.12)',
        }}>
          {PRAYERS.map((p,i)=>(
            <div key={p} style={{
              display:'flex',alignItems:'center',padding:'11px 18px',
              borderBottom:i<4?'1px solid rgba(255,255,255,0.08)':'none',
            }}>
              <div style={{flex:1}}>
                <span style={{fontSize:14,fontWeight:600,color:'rgba(255,255,255,0.85)'}}>{p}</span>
                <span style={{fontFamily:tok.fa,fontSize:12,color:'rgba(255,255,255,0.35)',marginLeft:8}}>{PRAYER_AR[p]}</span>
              </div>
              <div style={{fontSize:16,fontWeight:700,color:'#fff'}}>{method==='manual'?manualTimes[p]:PRAYER_TIMES[p]}</div>
            </div>
          ))}
        </div>

        <button onClick={()=>navigate('home')} className="tap-scale" style={{
          marginTop:28,width:'100%',height:54,borderRadius:14,
          background:'#fff',color:tok.em,fontFamily:tok.f,fontSize:16,fontWeight:700,border:'none',
          boxShadow:'0 8px 24px rgba(0,0,0,0.25)',
        }}>Start tracking →</button>
        <button onClick={()=>setStep(method==='auto'?1:2)} style={{
          marginTop:14,fontSize:14,color:'rgba(255,255,255,0.45)',background:'none',border:'none',fontFamily:tok.f,
        }}>← Edit times</button>
      </div>
    </Screen>
  );
}

Object.assign(window, {
  EmptyState,
  ScrEmptyIbadah, ScrEmptyQuran, ScrEmptyKnowledge,
  ScrEmptyHealth, ScrEmptyTime, ScrEmptyInsights, ScrEmptyHistory,
  ScrEditLog, ScrPrayerTimeOnboarding,
});
