// ── Home · Track · Insights screens ───────────────────────────────────────

// PRAYERS / PRAYER_TIMES / PRAYER_AR defined in proto-design.jsx

// ── Home ─────────────────────────────────────────────────────────────────
function ScrHome() {
  const { navigate, prayerStatus, logs, activeTab, switchTab, setShowLogSheet, user } = useApp();
  const name = user?.name || 'Amina';
  const done = PRAYERS.filter(p => prayerStatus[p] && prayerStatus[p] !== 'missed').length;
  const [ringPct, setRingPct] = React.useState(0);
  React.useEffect(() => { const t = setTimeout(() => setRingPct(done/5), 350); return () => clearTimeout(t); }, [done]);
  const circ = 2 * Math.PI * 44; // r=44

  const today = new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});

  const hadith = HADITH[0];

  return (
    <Screen bg={tok.cr} statusLight={false}>
      {/* Greeting */}
      <div style={{padding:'4px 20px 0',flexShrink:0}}>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
          <div>
            <div style={{fontSize:13,fontWeight:600,color:tok.ink3,letterSpacing:.3}}>{today.toUpperCase()}</div>
            <div style={{fontSize:24,fontWeight:800,color:tok.ink7,letterSpacing:-.5,lineHeight:1.2}}>As-salām, {name}</div>
          </div>
          <div style={{display:'flex',gap:8}}>
            <IconBtn name="bell" color={tok.ink3}/>
            <button onClick={()=>switchTab('me')} style={{width:38,height:38,borderRadius:'50%',background:tok.em,display:'flex',alignItems:'center',justifyContent:'center',border:'none',fontFamily:tok.f,fontSize:16,fontWeight:800,color:'#fff'}}>
              {name[0]}
            </button>
          </div>
        </div>
      </div>

      <Scrollable pad="12px 20px 24px">
        {/* Prayer Hero Card */}
        <div style={{
          borderRadius:20,overflow:'hidden',marginBottom:16,position:'relative',
          background:`linear-gradient(135deg, ${tok.emD} 0%, ${tok.em} 60%, ${tok.emL} 100%)`,
          boxShadow:`0 12px 32px ${tok.em}40`,
        }}>
          <IslamicPattern opacity={0.07} color="#fff" size={80}/>
          <div style={{padding:'20px 20px 16px',position:'relative'}}>
            {/* Top row */}
            <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between'}}>
              <div>
                <div style={{fontSize:11,fontWeight:700,color:'rgba(255,255,255,0.6)',letterSpacing:1.5}}>NEXT PRAYER</div>
                <div style={{fontSize:34,fontWeight:800,color:'#fff',letterSpacing:-.5,lineHeight:1.1,marginTop:4}}>Asr</div>
                <div style={{fontFamily:tok.fa,fontSize:18,color:'rgba(255,255,255,0.5)',marginTop:2}}>العصر</div>
                <div style={{fontSize:13,color:'rgba(255,255,255,0.7)',marginTop:6,fontWeight:600}}>in 1h 24m · 15:42</div>
              </div>
              {/* Animated ring */}
              <div style={{position:'relative',width:100,height:100}}>
                <svg width="100" height="100" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="44" stroke="rgba(255,255,255,0.15)" strokeWidth="7" fill="none"/>
                  <circle cx="50" cy="50" r="44" stroke="#fff" strokeWidth="7" fill="none"
                    strokeDasharray={`${ringPct*circ} ${circ}`} strokeLinecap="round"
                    transform="rotate(-90 50 50)"
                    style={{transition:'stroke-dasharray 1.2s cubic-bezier(.4,0,.2,1)'}}/>
                </svg>
                <div style={{position:'absolute',inset:0,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center'}}>
                  <div style={{fontSize:26,fontWeight:800,color:'#fff',lineHeight:1}}>{done}</div>
                  <div style={{fontSize:10,color:'rgba(255,255,255,0.55)',fontWeight:600,marginTop:1}}>of 5</div>
                </div>
              </div>
            </div>
            {/* Prayer chips */}
            <div style={{display:'flex',gap:6,marginTop:14}}>
              {PRAYERS.map(p => {
                const st = prayerStatus[p];
                const isNext = p==='Asr' && !st;
                const bg = st==='on_time'?'rgba(255,255,255,0.25)':st==='late'?'rgba(200,146,10,0.4)':st==='missed'?'rgba(194,72,72,0.4)':isNext?'rgba(255,255,255,0.15)':'rgba(255,255,255,0.08)';
                const bdr = st?'transparent':isNext?'rgba(255,255,255,0.5)':'rgba(255,255,255,0.15)';
                return (
                  <button key={p} onClick={()=>navigate('log_prayer',{ctx:{prayer:p}})} className="tap-scale" style={{
                    flex:1,padding:'6px 2px',borderRadius:10,background:bg,
                    border:`1.5px solid ${bdr}`,textAlign:'center',
                  }}>
                    <div style={{fontSize:10,fontWeight:700,color:'rgba(255,255,255,0.9)',letterSpacing:.2}}>{p}</div>
                    <div style={{fontSize:10,color:'rgba(255,255,255,0.6)',marginTop:2}}>
                      {st==='on_time'?'✓':st==='late'?'~':st==='missed'?'✗':isNext?PRAYER_TIMES[p]:'—'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quick log */}
        <SectionHeader title="Quick log" action={()=>setShowLogSheet(true)} actionLabel="All →"/>
        <div style={{display:'flex',gap:10,marginBottom:20,overflowX:'auto',paddingBottom:4}}>
          {[
            {id:'log_prayer', icon:'mosque', label:'Prayer', color:tok.em},
            {id:'log_quran',  icon:'book',   label:'Quran',  color:tok.em},
            {id:'log_dhikr',  icon:'dhikr',  label:'Dhikr',  color:tok.em},
            {id:'log_fast',   icon:'fast',   label:'Fast',   color:tok.em},
            {id:'log_fitness',icon:'run',    label:'Fitness',color:tok.am},
            {id:'log_study',  icon:'book',   label:'Study',  color:tok.pl},
          ].map(q=>(
            <button key={q.id} onClick={()=>navigate(q.id)} className="tap-scale" style={{
              display:'flex',flexDirection:'column',alignItems:'center',gap:6,
              padding:'12px 10px',borderRadius:14,background:'#fff',
              border:`1px solid ${tok.crB}`,minWidth:64,flexShrink:0,
              boxShadow:'0 1px 4px rgba(26,20,16,.06)',
            }}>
              <div style={{width:38,height:38,borderRadius:11,background:`${q.color}12`,display:'flex',alignItems:'center',justifyContent:'center'}}>
                <Icon name={q.icon} size={20} color={q.color}/>
              </div>
              <span style={{fontSize:11,fontWeight:600,color:tok.ink5}}>{q.label}</span>
            </button>
          ))}
        </div>

        {/* Today's Garden */}
        <Card style={{marginBottom:16,overflow:'hidden',position:'relative'}}>
          <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:12}}>
            <div>
              <div style={{fontSize:15,fontWeight:700,color:tok.ink7,letterSpacing:-.2}}>Today's garden</div>
              <div style={{fontSize:12,color:tok.ink3,marginTop:2}}>{done} of 5 prayers · 3 other acts logged</div>
            </div>
            <div style={{
              display:'flex',alignItems:'center',gap:5,padding:'4px 10px',
              borderRadius:999,background:tok.em50,border:`1px solid ${tok.em200}`,
            }}>
              <Icon name="flame" size={13} color={tok.em}/>
              <span style={{fontSize:12,fontWeight:700,color:tok.em}}>12 days</span>
            </div>
          </div>
          {/* Garden SVG */}
          <svg width="100%" height="80" viewBox="0 0 320 80" style={{display:'block'}}>
            <line x1="0" y1="72" x2="320" y2="72" stroke={tok.crB} strokeWidth="1.5"/>
            {[
              {x:20,h:40,full:true},{x:56,h:52,full:true},{x:92,h:32,full:true},
              {x:128,h:58,full:true},{x:164,h:44,full:true},{x:200,h:28,full:true},
              {x:236,h:38,full:false},{x:272,h:24,full:false},{x:308,h:30,full:false},
            ].map((p,i)=>(
              <g key={i}>
                {/* stem */}
                <path d={`M ${p.x} 72 Q ${p.x-3} ${72-p.h*0.6} ${p.x} ${72-p.h}`}
                  stroke={p.full?tok.em:tok.ink2} strokeWidth="1.8" fill="none" strokeLinecap="round"/>
                {/* left leaf */}
                <path d={`M ${p.x} ${72-p.h*0.6} Q ${p.x-10} ${72-p.h*0.7} ${p.x-8} ${72-p.h*0.85}`}
                  stroke={p.full?tok.em:tok.ink2} strokeWidth="1.4" fill={p.full?tok.em200:'transparent'} strokeLinecap="round"/>
                {/* right leaf */}
                <path d={`M ${p.x} ${72-p.h*0.5} Q ${p.x+10} ${72-p.h*0.6} ${p.x+8} ${72-p.h*0.75}`}
                  stroke={p.full?tok.em:tok.ink2} strokeWidth="1.4" fill={p.full?tok.em200:'transparent'} strokeLinecap="round"/>
                {/* top flower */}
                {p.full && <circle cx={p.x} cy={72-p.h} r="5" fill={tok.em} stroke="#fff" strokeWidth="1.5"/>}
                {!p.full && <circle cx={p.x} cy={72-p.h} r="4" fill={tok.ink1}/>}
              </g>
            ))}
            <text x="0" y="80" fontFamily="Plus Jakarta Sans" fontSize="10" fill={tok.ink3} fontWeight="600">Mon</text>
            <text x="272" y="80" fontFamily="Plus Jakarta Sans" fontSize="10" fill={tok.ink3}>Today</text>
          </svg>
          <div style={{marginTop:8,fontSize:12,color:tok.ink3}}>Gentle streak — no judgment if you miss a day 🌱</div>
        </Card>

        {/* Today's activity */}
        <SectionHeader title="Today" action={()=>navigate('activity_log')} actionLabel="See all"/>
        <Card style={{marginBottom:16,padding:'8px 16px'}}>
          {logs.slice(0,4).map((l,i)=>(
            <LogRow key={l.id} {...l} onPress={()=>navigate('edit_log',{ctx:{logId:l.id}})}/>
          ))}
          {logs.length === 0 && (
            <div style={{textAlign:'center',padding:'24px 0',color:tok.ink3,fontSize:14}}>
              No logs yet today. Start with a prayer! 🕌
            </div>
          )}
        </Card>

        {/* Hadith */}
        <div style={{
          borderRadius:16,border:`1px solid ${tok.crB}`,borderLeft:`4px solid ${tok.em}`,
          background:'#fff',padding:'14px 16px',marginBottom:8,
        }}>
          <div style={{fontSize:11,fontWeight:700,color:tok.em,letterSpacing:1,marginBottom:6}}>HADITH OF THE DAY</div>
          <div style={{fontSize:14,color:tok.ink7,lineHeight:1.6,fontStyle:'italic'}}>{hadith.text}</div>
          <div style={{fontSize:11,color:tok.ink3,marginTop:8,fontWeight:600}}>{hadith.source}</div>
        </div>
      </Scrollable>
      <BottomNav activeTab={activeTab} onTab={switchTab} onFab={()=>setShowLogSheet(true)}/>
    </Screen>
  );
}

// ── Track hub ────────────────────────────────────────────────────────────
function ScrTrack() {
  const { navigate, logs, activeTab, switchTab, setShowLogSheet } = useApp();
  const cats = [
    { key:'ibadah',    icon:'mosque',  name:'Ibadah',    ar:'عبادة',  sub:'6 activities', color:tok.em,   bg:tok.em50,   border:tok.em200 },
    { key:'knowledge', icon:'book',    name:'Knowledge', ar:'علم',    sub:'2 activities', color:tok.pl,   bg:tok.plS,    border:'#e0cfe0' },
    { key:'health',    icon:'heart',   name:'Health',    ar:'صحّة',   sub:'4 activities', color:tok.am,   bg:tok.amS,    border:'#f0e0b0' },
    { key:'time',      icon:'task',    name:'Time',      ar:'وقت',    sub:'2 activities', color:tok.ink5, bg:tok.cr100,  border:tok.ink1  },
  ];
  const log_map = { ibadah:'log_prayer', knowledge:'log_study', health:'log_fitness', time:'log_task' };
  const empty_map = { ibadah:'empty_ibadah', knowledge:'empty_knowledge', health:'empty_health', time:'empty_time' };
  return (
    <Screen>
      <TopBar title="Track" arabic="ماذا سجّلت اليوم؟" right={<IconBtn name="search"/>}/>
      <Scrollable>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:20}}>
          {cats.map(c=>(
            <button key={c.key} onClick={()=>navigate(logs.length===0?empty_map[c.key]:log_map[c.key])} className="tap-scale hover-lift" style={{
              padding:'18px 16px',borderRadius:18,background:c.bg,
              border:`1.5px solid ${c.border}`,textAlign:'left',
              boxShadow:`0 2px 8px ${c.color}15`,
            }}>
              <div style={{width:44,height:44,borderRadius:13,background:`${c.color}20`,display:'flex',alignItems:'center',justifyContent:'center',marginBottom:10}}>
                <Icon name={c.icon} size={24} color={c.color}/>
              </div>
              <div style={{fontSize:18,fontWeight:800,color:tok.ink7,letterSpacing:-.3,lineHeight:1}}>{c.name}</div>
              <div style={{fontFamily:tok.fa,fontSize:13,color:c.color,marginTop:2}}>{c.ar}</div>
              <div style={{fontSize:11,color:tok.ink3,marginTop:6,fontWeight:600}}>{c.sub}</div>
            </button>
          ))}
        </div>

        <SectionHeader title="All activities" action={()=>setShowLogSheet(true)} actionLabel="+ Log"/>
        <div style={{display:'flex',gap:6,flexWrap:'wrap',marginBottom:16}}>
          {[
            {l:'Prayer',id:'log_prayer'},{l:'Quran',id:'log_quran'},{l:'Dhikr',id:'log_dhikr'},
            {l:'Fast',id:'log_fast'},{l:'Charity',id:'log_charity'},{l:'Study',id:'log_study'},
            {l:'Skill',id:'log_skill'},{l:'Fitness',id:'log_fitness'},{l:'Sleep',id:'log_sleep'},
            {l:'Fitrah',id:'log_fitrah'},{l:'Task',id:'log_task'},{l:'Intention',id:'log_intention'},
          ].map(a=>(
            <Pill key={a.id} onPress={()=>navigate(a.id)}>{a.l}</Pill>
          ))}
        </div>

        <SectionHeader title="Recent" action={()=>navigate('activity_log')} actionLabel="All"/>
        <Card pad="8px 16px">
          {logs.length===0
            ? <button onClick={()=>navigate('empty_ibadah')} style={{width:'100%',padding:'20px 0',textAlign:'center',background:'none',border:'none',color:tok.ink3,fontFamily:tok.f,fontSize:14}}>No entries yet — tap to see what to track</button>
            : logs.slice(0,6).map(l=>(
              <LogRow key={l.id} {...l} onPress={()=>navigate('edit_log',{ctx:{logId:l.id}})}/>
          ))}
        </Card>
      </Scrollable>
      <BottomNav activeTab={activeTab} onTab={switchTab} onFab={()=>setShowLogSheet(true)}/>
    </Screen>
  );
}

// ── Insights ─────────────────────────────────────────────────────────────
function ScrInsights() {
  const { navigate, logs, activeTab, switchTab, setShowLogSheet, prayerStatus } = useApp();
  const [period, setPeriod] = React.useState('week');
  const done = PRAYERS.filter(p => prayerStatus[p] && prayerStatus[p] !== 'missed').length;
  const pct = Math.round((done/5)*100);

  const heatData = Array.from({length:35},(_,i)=>{
    const vals = [0,1,2,3,4];
    return vals[((i*7+i*3)%5)];
  });
  const heatColors = ['#f0ead8','rgba(29,107,79,0.2)','rgba(29,107,79,0.4)','rgba(29,107,79,0.65)',tok.em];

  return (
    <Screen>
      <TopBar title="Insights" arabic="تأمّل" right={<IconBtn name="download"/>}/>
      <Scrollable>
        {/* Period selector */}
        <div style={{display:'flex',gap:6,marginBottom:16}}>
          {['day','week','month','year'].map(p=>(
            <Pill key={p} active={period===p} onPress={()=>setPeriod(p)} size="md">{p.charAt(0).toUpperCase()+p.slice(1)}</Pill>
          ))}
        </div>

        {/* Hero score */}
        <div style={{
          borderRadius:20,padding:'20px',marginBottom:16,position:'relative',overflow:'hidden',
          background:`linear-gradient(135deg, ${tok.em} 0%, ${tok.emD} 100%)`,
          boxShadow:`0 12px 32px ${tok.em}40`,
        }}>
          <IslamicPattern opacity={0.05} color="#fff" size={80}/>
          <div style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between',marginBottom:14}}>
            <div>
              <div style={{fontSize:11,fontWeight:700,color:'rgba(255,255,255,0.6)',letterSpacing:1}}>THIS WEEK</div>
              <div style={{fontSize:52,fontWeight:800,color:'#fff',lineHeight:1,letterSpacing:-2}}>94<span style={{fontSize:28,letterSpacing:0}}>%</span></div>
              <div style={{fontSize:13,color:'rgba(255,255,255,0.65)',marginTop:4}}>overall consistency</div>
            </div>
            <div style={{textAlign:'right'}}>
              <div style={{display:'inline-flex',gap:6,alignItems:'center',padding:'6px 12px',borderRadius:999,background:'rgba(255,255,255,0.15)',border:'1px solid rgba(255,255,255,0.25)'}}>
                <Icon name="leaf" size={14} color="#fff"/>
                <span style={{fontSize:12,fontWeight:700,color:'#fff'}}>Improving</span>
              </div>
              <div style={{fontSize:12,color:'rgba(255,255,255,0.5)',marginTop:6}}>vs 88% last week</div>
            </div>
          </div>
          {/* Mini bar chart */}
          <div style={{display:'flex',gap:4,alignItems:'flex-end',height:44}}>
            {['M','T','W','T','F','S','S'].map((d,i)=>{
              const h = [80,95,72,100,90,60,85][i];
              return (
                <div key={i} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:4}}>
                  <div style={{width:'100%',height:(h/100)*36,borderRadius:'3px 3px 0 0',background:i===6?'rgba(255,255,255,0.4)':'rgba(255,255,255,0.7)'}}/>
                  <span style={{fontSize:10,color:'rgba(255,255,255,0.5)',fontWeight:600}}>{d}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category breakdown */}
        <SectionHeader title="By category"/>
        {[
          {n:'Prayers', v:`${done}/5 today`, pct:done/5*100, icon:'mosque', color:tok.em},
          {n:'Quran',   v:'30 verses',        pct:71,         icon:'book',   color:tok.pl},
          {n:'Dhikr',   v:'100 counts',       pct:60,         icon:'dhikr',  color:tok.em},
          {n:'Sleep',   v:'avg 6h 5m',        pct:55,         icon:'moon',   color:tok.am},
          {n:'Fitness', v:'20 min run',       pct:50,         icon:'run',    color:tok.am},
        ].map(c=>(
          <Card key={c.n} style={{marginBottom:10,padding:'12px 14px'}}>
            <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:8}}>
              <div style={{width:34,height:34,borderRadius:9,background:`${c.color}15`,display:'flex',alignItems:'center',justifyContent:'center'}}>
                <Icon name={c.icon} size={18} color={c.color}/>
              </div>
              <div style={{flex:1}}>
                <div style={{fontSize:14,fontWeight:700,color:tok.ink7}}>{c.n}</div>
                <div style={{fontSize:12,color:tok.ink3}}>{c.v}</div>
              </div>
              <div style={{fontSize:18,fontWeight:800,color:c.color}}>{Math.round(c.pct)}%</div>
            </div>
            <div style={{height:6,borderRadius:3,background:tok.ink1,overflow:'hidden'}}>
              <div style={{height:'100%',width:`${c.pct}%`,borderRadius:3,background:c.color,transition:'width 1s ease'}}/>
            </div>
          </Card>
        ))}

        {/* Heatmap */}
        <SectionHeader title="Activity heatmap · April" style={{marginTop:8}}/>
        <Card>
          <div style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:4}}>
            {['M','T','W','T','F','S','S'].map(d=>(
              <div key={d} style={{textAlign:'center',fontSize:11,fontWeight:600,color:tok.ink3,paddingBottom:4}}>{d}</div>
            ))}
            {heatData.map((lv,i)=>(
              <div key={i} style={{height:32,borderRadius:6,background:heatColors[lv]}}/>
            ))}
          </div>
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginTop:10}}>
            <span style={{fontSize:11,color:tok.ink3}}>Less</span>
            <div style={{display:'flex',gap:4}}>
              {heatColors.map((c,i)=><div key={i} style={{width:14,height:14,borderRadius:3,background:c}}/>)}
            </div>
            <span style={{fontSize:11,color:tok.ink3}}>More</span>
          </div>
        </Card>

        {/* Gentle insight */}
        <div style={{
          marginTop:16,borderRadius:14,padding:'14px 16px',
          background:tok.em50,border:`1px solid ${tok.em200}`,
        }}>
          <div style={{fontSize:11,fontWeight:700,color:tok.em,letterSpacing:1,marginBottom:6}}>GENTLE REMINDER</div>
          <div style={{fontSize:14,color:tok.ink7,lineHeight:1.5}}>
            You've prayed Fajr on time {done} of the last 7 days — mashaAllah, a beautiful rhythm. 🌅
          </div>
        </div>
        <div style={{height:8}}/>
      </Scrollable>
      <BottomNav activeTab={activeTab} onTab={switchTab} onFab={()=>setShowLogSheet(true)}/>
    </Screen>
  );
}

// ── Activity Log ──────────────────────────────────────────────────────────
function ScrActivityLog() {
  const { navigate, goBack, logs } = useApp();
  const [filter, setFilter] = React.useState('all');
  const filters = ['all','prayer','quran','dhikr','health','time'];
  const filtered = filter==='all' ? logs : logs.filter(l=>l.cat===filter);
  return (
    <Screen>
      <TopBar title="History" left={<IconBtn name="back" onPress={goBack}/>} right={<IconBtn name="filter"/>}/>
      <div style={{padding:'0 20px 8px',flexShrink:0,overflowX:'auto',whiteSpace:'nowrap'}}>
        {filters.map(f=>(
          <Pill key={f} active={filter===f} onPress={()=>setFilter(f)} size="sm" style={{marginRight:6}}>
            {f.charAt(0).toUpperCase()+f.slice(1)}
          </Pill>
        ))}
      </div>
      <Scrollable>
        <div style={{fontSize:13,fontWeight:700,color:tok.ink3,marginBottom:8,letterSpacing:.3}}>TODAY · {new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short'}).toUpperCase()}</div>
        <Card style={{marginBottom:16,padding:'4px 16px'}}>
          {filtered.length>0 ? filtered.map(l=>(
            <LogRow key={l.id} {...l} onPress={()=>navigate('edit_log',{ctx:{logId:l.id}})}/>
          )) : (
            <button onClick={()=>navigate('empty_history')} style={{width:'100%',padding:'24px 0',textAlign:'center',background:'none',border:'none',color:tok.ink3,fontSize:14,fontFamily:tok.f}}>No logs for this filter yet — tap to explore</button>
          )}
        </Card>
        <div style={{fontSize:13,fontWeight:700,color:tok.ink3,marginBottom:8}}>YESTERDAY · 17 APR</div>
        <Card style={{marginBottom:16,padding:'4px 16px'}}>
          {[
            {id:90,icon:'run',  title:'Running · 20 min',      sub:'Medium intensity',     time:'06:30',color:tok.am},
            {id:91,icon:'book', title:'Fiqh · 45 min study',   sub:'Lecture · ibn al-Qayyim',time:'21:00',color:tok.pl},
            {id:92,icon:'fast', title:'Ayyam al-Bidh fast',    sub:'Day 2 of 3',          time:'—',color:tok.em},
          ].map(l=><LogRow key={l.id} {...l} onPress={()=>navigate('edit_log',{ctx:{logId:l.id}})}/>)}
        </Card>
      </Scrollable>
    </Screen>
  );
}

Object.assign(window, { ScrHome, ScrTrack, ScrInsights, ScrActivityLog });
