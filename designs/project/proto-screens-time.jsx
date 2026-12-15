// ── Time & Productivity + Daily Muhasabah ────────────────────────────────

// ── Log Task ─────────────────────────────────────────────────────────────
function ScrLogTask() {
  const { goBack, setLogs, showToast } = useApp();
  const [task, setTask]         = React.useState('');
  const [intention, setIntention] = React.useState('');
  const [priority, setPriority] = React.useState('Medium');
  const [status, setTaskStatus] = React.useState('Not started');
  const [notes, setNotes]       = React.useState('');
  const priorities = ['Low','Medium','High'];
  const statuses   = ['Not started','In progress','Completed'];
  const priorityColor = { Low:tok.em, Medium:tok.am, High:tok.ro };
  const intentions = ['Strengthen family ties','Seek knowledge','Be productive for the Ummah','Health for worship','Earn halal rizq'];
  return (
    <Screen>
      <TopBar title="New Task" arabic="مهمة" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <Inp label="What do you need to do?" required placeholder="e.g. Call mother after Maghrib"
          value={task} onChange={setTask}/>
        {/* Priority */}
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>PRIORITY</div>
          <div style={{display:'flex',gap:8}}>
            {priorities.map(p=>{
              const c = priorityColor[p];
              return (
                <button key={p} onClick={()=>setPriority(p)} className="tap-scale" style={{
                  flex:1,height:40,borderRadius:10,fontFamily:tok.f,fontSize:13,fontWeight:700,
                  background:priority===p?c:`${c}12`,color:priority===p?'#fff':c,
                  border:`2px solid ${priority===p?c:`${c}40`}`,transition:'all .15s',
                }}>{p}</button>
              );
            })}
          </div>
        </div>
        {/* Status */}
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>STATUS</div>
          <div style={{display:'flex',gap:6}}>
            {statuses.map(s=><Pill key={s} active={status===s} onPress={()=>setTaskStatus(s)} size="md">{s}</Pill>)}
          </div>
        </div>
        {/* Link to intention */}
        <div style={{marginBottom:16}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>LINK TO INTENTION (optional)</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {intentions.map(i=>(
              <button key={i} onClick={()=>setIntention(intention===i?'':i)} className="tap-scale" style={{
                padding:'6px 12px',borderRadius:9,fontFamily:tok.f,fontSize:12,fontWeight:600,
                background:intention===i?tok.em50:tok.cr100,
                border:`1.5px solid ${intention===i?tok.em:tok.crB}`,
                color:intention===i?tok.em:tok.ink5,
              }}>{i}</button>
            ))}
          </div>
        </div>
        <PickerField label="Date" value="Today" icon="calendar"/>
        <Inp label="Notes (optional)" placeholder="Details, sub-tasks…" value={notes} onChange={setNotes} multiline rows={2}/>
        <Btn onPress={()=>{
          if(!task.trim()) return;
          setLogs(l=>[{id:Date.now(),cat:'time',icon:'task',color:tok.ink5,
            title:task,sub:`${priority} priority · ${status}${intention?' · '+intention:''}`,
            time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
          },...l]);
          showToast('Task saved ✓'); goBack();
        }} disabled={!task.trim()} icon="check">Save Task</Btn>
      </Scrollable>
    </Screen>
  );
}

// ── Log Intention ─────────────────────────────────────────────────────────
function ScrLogIntention() {
  const { goBack, setLogs, showToast } = useApp();
  const [intention, setIntention] = React.useState('Read Quran daily');
  const [from, setFrom]           = React.useState('18 Apr');
  const [to, setTo]               = React.useState('18 May');
  const [notes, setNotes]         = React.useState('');
  const presets = ['Read Quran daily','Pray Fajr in masjid','Strengthen family ties','Exercise 3× a week','Be productive for the Ummah','Seek beneficial knowledge'];
  return (
    <Screen>
      <TopBar title="Set Intention" arabic="النيّة" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <div style={{marginBottom:12,padding:'14px 16px',borderRadius:14,background:tok.em50,border:`1px solid ${tok.em200}`}}>
          <div style={{fontFamily:tok.fa,fontSize:20,color:tok.em,direction:'rtl',textAlign:'right',marginBottom:4}}>
            إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ
          </div>
          <div style={{fontSize:12,color:tok.em,fontStyle:'italic'}}>"Actions are by intentions." — Bukhari & Muslim</div>
        </div>
        <Inp label="Intention" required placeholder="e.g. Read Quran daily" value={intention} onChange={setIntention}/>
        {/* Presets */}
        <div style={{marginBottom:16}}>
          <div style={{fontSize:12,color:tok.ink3,marginBottom:8,fontWeight:600}}>SUGGESTIONS</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {presets.map(p=>(
              <button key={p} onClick={()=>setIntention(p)} className="tap-scale" style={{
                padding:'6px 11px',borderRadius:9,fontFamily:tok.f,fontSize:12,fontWeight:600,
                background:intention===p?tok.em50:tok.cr100,
                border:`1.5px solid ${intention===p?tok.em:tok.crB}`,
                color:intention===p?tok.em:tok.ink5,
              }}>{p}</button>
            ))}
          </div>
        </div>
        {/* Duration */}
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>DURATION</div>
          <div style={{display:'flex',gap:12}}>
            <div style={{flex:1}}><Inp label="From" value={from} onChange={setFrom} icon="calendar"/></div>
            <div style={{flex:1}}><Inp label="To"   value={to}   onChange={setTo}   icon="calendar"/></div>
          </div>
          {/* Quick durations */}
          <div style={{display:'flex',gap:6}}>
            {['1 week','2 weeks','1 month','3 months','Ramadan'].map(d=>(
              <button key={d} onClick={()=>{}} className="tap-scale" style={{
                padding:'5px 10px',borderRadius:8,fontFamily:tok.f,fontSize:11,fontWeight:600,
                background:tok.cr100,border:`1px solid ${tok.crB}`,color:tok.ink5,
              }}>{d}</button>
            ))}
          </div>
        </div>
        <Inp label="Why this intention? (private)" placeholder="Make it sincere, for Allah." value={notes} onChange={setNotes} multiline rows={3}/>
        <Btn onPress={()=>{
          if(!intention.trim()) return;
          setLogs(l=>[{id:Date.now(),cat:'time',icon:'target',color:tok.ink5,
            title:`Intention: ${intention}`,sub:`${from} → ${to}`,
            time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
          },...l]);
          showToast('Intention set ✓'); goBack();
        }} disabled={!intention.trim()} icon="target">Set Intention</Btn>
      </Scrollable>
    </Screen>
  );
}

// ── Daily Muhasabah Ritual ────────────────────────────────────────────────
function ScrMuhasabah() {
  const { goBack, navigate, prayerStatus, logs, showToast } = useApp();
  const [gratitude, setGratitude] = React.useState('');
  const [repair, setRepair]       = React.useState('');
  const [tomorrow, setTomorrow]   = React.useState('');
  const [step, setStep]           = React.useState(0); // 0=review, 1=questions, 2=dua
  const done = PRAYERS.filter(p => prayerStatus[p]==='on_time').length;
  const todayLogs = logs.slice(0,4);

  if (step === 2) {
    return (
      <Screen bg={tok.emD} statusLight>
        <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:'0 28px'}}>
          <div style={{
            width:80,height:80,borderRadius:24,
            background:'rgba(255,255,255,0.12)',
            display:'flex',alignItems:'center',justifyContent:'center',marginBottom:20,
          }}>
            <Icon name="moon" size={40} color="#fff"/>
          </div>
          <div style={{fontSize:28,fontWeight:800,color:'#fff',textAlign:'center',letterSpacing:-.5,lineHeight:1.2}}>
            Muhasabah complete
          </div>
          <div style={{fontSize:15,color:'rgba(255,255,255,0.6)',textAlign:'center',marginTop:10,lineHeight:1.6}}>
            May Allah accept your day, forgive your shortcomings, and bless your tomorrow.
          </div>
          {/* Dua before sleep */}
          <div style={{
            marginTop:28,padding:'18px 20px',borderRadius:16,
            background:'rgba(255,255,255,0.08)',border:'1px solid rgba(255,255,255,0.12)',width:'100%',
          }}>
            <div style={{fontSize:11,fontWeight:700,color:'rgba(255,255,255,0.4)',letterSpacing:1,marginBottom:10}}>DUA BEFORE SLEEP</div>
            <div style={{fontFamily:tok.fa,fontSize:22,color:'rgba(255,255,255,0.85)',direction:'rtl',textAlign:'right',lineHeight:1.6}}>
              بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا
            </div>
            <div style={{fontSize:13,color:'rgba(255,255,255,0.5)',marginTop:8,fontStyle:'italic'}}>
              "In Your name, O Allah, I die and I live."
            </div>
          </div>
          <button onClick={()=>{showToast('Goodnight 🌙');navigate('home');}} className="tap-scale" style={{
            marginTop:28,width:'100%',height:52,borderRadius:14,background:'rgba(255,255,255,0.15)',
            border:'2px solid rgba(255,255,255,0.3)',fontFamily:tok.f,fontSize:16,fontWeight:700,color:'#fff',
          }}>Goodnight 🌙</button>
        </div>
      </Screen>
    );
  }

  return (
    <Screen>
      <TopBar title="Muhasabah" arabic="محاسبة الليلة"
        left={<IconBtn name="x" onPress={goBack}/>}/>
      <Scrollable>
        {step === 0 ? (
          <>
            {/* Hero */}
            <div style={{
              borderRadius:20,padding:'20px',marginBottom:20,position:'relative',overflow:'hidden',
              background:`linear-gradient(135deg,${tok.emD},${tok.em})`,
            }}>
              <IslamicPattern opacity={0.06} color="#fff" size={60}/>
              <div style={{fontSize:11,fontWeight:700,color:'rgba(255,255,255,0.5)',letterSpacing:1,marginBottom:4}}>{new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}).toUpperCase()}</div>
              <div style={{fontSize:22,fontWeight:800,color:'#fff',letterSpacing:-.3,lineHeight:1.2}}>How did today go?</div>
              <div style={{fontSize:14,color:'rgba(255,255,255,0.6)',marginTop:6}}>Take a quiet moment to reflect.</div>
            </div>
            {/* Today at a glance */}
            <SectionHeader title="Today at a glance"/>
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:8,marginBottom:20}}>
              {[
                {l:'Prayers',v:`${done}/5`,c:done>=4?tok.em:tok.am},
                {l:'Logs',v:`${logs.length}`,c:tok.em},
                {l:'Streak',v:'12',c:tok.am},
                {l:'Fasted',v:'Yes',c:tok.em},
              ].map(s=>(
                <Card key={s.l} style={{textAlign:'center',padding:'12px 8px'}}>
                  <div style={{fontSize:22,fontWeight:800,color:s.c,lineHeight:1}}>{s.v}</div>
                  <div style={{fontSize:10,color:tok.ink3,fontWeight:600,marginTop:3}}>{s.l}</div>
                </Card>
              ))}
            </div>
            {/* Today's activities */}
            <SectionHeader title="Activities"/>
            <Card style={{marginBottom:20,padding:'4px 16px'}}>
              {todayLogs.map(l=><LogRow key={l.id} {...l} onPress={()=>{}}/>)}
            </Card>
            <Btn onPress={()=>setStep(1)}>Reflect on the day →</Btn>
          </>
        ) : (
          <>
            <div style={{marginBottom:20,padding:'14px 16px',borderRadius:14,background:tok.em50,border:`1px solid ${tok.em200}`}}>
              <div style={{fontSize:13,fontWeight:700,color:tok.em}}>Three quiet questions</div>
              <div style={{fontSize:12,color:tok.em,marginTop:2}}>Answer honestly — these are private to you.</div>
            </div>
            {/* Q1 - Gratitude */}
            <Card style={{marginBottom:12,padding:'14px 16px',borderLeft:`4px solid ${tok.em}`}}>
              <div style={{fontSize:11,fontWeight:700,color:tok.em,letterSpacing:1,marginBottom:6}}>GRATITUDE</div>
              <div style={{fontSize:14,color:tok.ink7,marginBottom:10,lineHeight:1.4}}>What is one thing you're grateful to Allah for today?</div>
              <Inp placeholder="A blessing you noticed…" value={gratitude} onChange={setGratitude} multiline rows={2}/>
            </Card>
            {/* Q2 - Repair */}
            <Card style={{marginBottom:12,padding:'14px 16px',borderLeft:`4px solid ${tok.am}`}}>
              <div style={{fontSize:11,fontWeight:700,color:tok.am,letterSpacing:1,marginBottom:6}}>REPAIR</div>
              <div style={{fontSize:14,color:tok.ink7,marginBottom:10,lineHeight:1.4}}>Is there something you want to seek forgiveness for today?</div>
              <Inp placeholder="Private — astaghfirullah…" value={repair} onChange={setRepair} multiline rows={2}/>
            </Card>
            {/* Q3 - Tomorrow */}
            <Card style={{marginBottom:20,padding:'14px 16px',borderLeft:`4px solid ${tok.pl}`}}>
              <div style={{fontSize:11,fontWeight:700,color:tok.pl,letterSpacing:1,marginBottom:6}}>TOMORROW</div>
              <div style={{fontSize:14,color:tok.ink7,marginBottom:10,lineHeight:1.4}}>One small intention for tomorrow?</div>
              <Inp placeholder="Pray Fajr in the masjid…" value={tomorrow} onChange={setTomorrow} multiline rows={2}/>
            </Card>
            <Btn onPress={()=>setStep(2)} icon="moon">Complete muhasabah</Btn>
            <button onClick={()=>setStep(0)} style={{width:'100%',textAlign:'center',marginTop:12,fontSize:14,color:tok.ink3,background:'none',border:'none',fontFamily:tok.f}}>← Back to review</button>
          </>
        )}
      </Scrollable>
    </Screen>
  );
}

Object.assign(window, { ScrLogTask, ScrLogIntention, ScrMuhasabah });
