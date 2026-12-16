// ── Ibadah log forms ─────────────────────────────────────────────────────

// ── Log Prayer ────────────────────────────────────────────────────────────
function ScrLogPrayer() {
  const { navigate, goBack, logPrayer, showToast, logCtx } = useApp();
  const [prayer, setPrayer]   = React.useState(logCtx?.prayer || 'Asr');
  const [status, setStatus]   = React.useState('on_time');
  const [location, setLoc]    = React.useState('Masjid');
  const [khushu, setKhushu]   = React.useState(4);
  const [date, setDate]       = React.useState('Today');
  const [notes, setNotes]     = React.useState('');

  const handleLog = () => {
    logPrayer({ prayer, status, location, khushu, notes });
    showToast(`${prayer} logged ✓`);
    goBack();
  };

  const statuses = [
    { id:'on_time', label:'Prayed on time', icon:'check_c', color:tok.em },
    { id:'late',    label:'Prayed late',    icon:'clock',   color:tok.am },
    { id:'qada',    label:'Qada (making up)',icon:'moon',   color:tok.ink3 },
    { id:'missed',  label:'Missed',         icon:'x',       color:tok.ro },
  ];
  const locations = ['Masjid','Home (Jamaah)','Home (Solo)','Work','Other'];

  return (
    <Screen>
      <TopBar title="Log Prayer" arabic="الصلاة" left={<IconBtn name="back" onPress={goBack}/>}
        right={<button style={{fontSize:13,fontWeight:600,color:tok.ink3,background:'none',border:'none',fontFamily:tok.f}}>Clear</button>}/>
      <Scrollable>
        {/* Prayer selector */}
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>WHICH PRAYER</div>
          <div style={{display:'flex',gap:6}}>
            {['Fajr','Zuhr','Asr','Maghrib','Isha'].map(p=>(
              <button key={p} onClick={()=>setPrayer(p)} className="tap-scale" style={{
                flex:1,height:48,borderRadius:12,fontFamily:tok.f,fontSize:12,fontWeight:700,
                background:prayer===p?tok.em:tok.crCard,color:prayer===p?'#fff':tok.ink5,
                border:`2px solid ${prayer===p?tok.em:tok.crB}`,
                boxShadow:prayer===p?`0 4px 12px ${tok.em}30`:'none',
                transition:'all .15s',
              }}>
                <div>{p}</div>
                <div style={{fontFamily:tok.fa,fontSize:10,opacity:.7,marginTop:1}}>{PRAYER_AR[p]}</div>
              </button>
            ))}
          </div>
          {/* Jummah chip if Friday */}
          <div style={{marginTop:8}}>
            <Pill active={prayer==='Jummah'} onPress={()=>setPrayer(prayer==='Jummah'?'Asr':'Jummah')} icon="mosque">
              Jummah (Friday)
            </Pill>
          </div>
        </div>

        {/* Status */}
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>STATUS</div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
            {statuses.map(s=>(
              <button key={s.id} onClick={()=>setStatus(s.id)} className="tap-scale" style={{
                display:'flex',alignItems:'center',gap:10,padding:'12px 14px',borderRadius:12,
                border:`2px solid ${status===s.id?s.color:tok.crB}`,
                background:status===s.id?`${s.color}0f`:'#fff',
                textAlign:'left',transition:'all .15s',
              }}>
                <div style={{width:32,height:32,borderRadius:9,background:`${s.color}18`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                  <Icon name={s.icon} size={16} color={s.color}/>
                </div>
                <span style={{fontSize:12,fontWeight:600,color:status===s.id?tok.ink7:tok.ink3,lineHeight:1.3}}>{s.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Location */}
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>LOCATION</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {locations.map(l=>(
              <Pill key={l} active={location===l} onPress={()=>setLoc(l)} size="md">{l}</Pill>
            ))}
            <Pill size="md" onPress={()=>{}} icon="plus">Add</Pill>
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

        {/* Date */}
        <PickerField label="Date" value={date} placeholder="Select date" icon="calendar"
          onPress={()=>setDate('Today')}/>

        {/* Notes */}
        <Inp label="Reflection (optional)" placeholder="Any thoughts on this prayer?" value={notes}
          onChange={setNotes} multiline rows={3} icon="edit"/>

        {/* CTA */}
        <Btn onPress={handleLog} icon="check">Log {prayer}</Btn>
        <div style={{height:8}}/>
      </Scrollable>
    </Screen>
  );
}

// ── Log Quran ─────────────────────────────────────────────────────────────
function ScrLogQuran() {
  const { goBack, setLogs, logs, showToast } = useApp();
  const [surah, setSurah]   = React.useState('Al-Mulk (67)');
  const [type, setType]     = React.useState('Recitation');
  const [verses, setVerses] = React.useState(30);
  const [juzz, setJuzz]     = React.useState('Juzz 29');
  const [notes, setNotes]   = React.useState('');
  const types = ['Recitation','Memorisation','Revision','Tafsir','Translation','Listening'];
  const handleLog = () => {
    setLogs(l=>[{id:Date.now(),cat:'quran',icon:'book',color:tok.em,
      title:`${surah} · ${type}`,sub:`${verses} verses · ${juzz}`,
      time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
    },...l]);
    showToast('Quran session logged ✓');
    goBack();
  };
  return (
    <Screen>
      <TopBar title="Log Quran" arabic="القرآن" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <PickerField label="Surah" value={surah} placeholder="Search surahs…" icon="book"/>
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>TYPE</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {types.map(t=><Pill key={t} active={type===t} onPress={()=>setType(t)} size="md">{t}</Pill>)}
          </div>
        </div>
        <div style={{marginBottom:20}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:10}}>
            <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3}}>VERSES READ</div>
            <div style={{fontSize:26,fontWeight:800,color:tok.em,lineHeight:1}}>{verses}</div>
          </div>
          <RangeSlider value={verses} onChange={setVerses} min={1} max={286}/>
          <div style={{display:'flex',justifyContent:'space-between',marginTop:6,fontSize:11,color:tok.ink3}}>
            <span>1</span><span>100</span><span>200</span><span>286</span>
          </div>
        </div>
        <PickerField label="Juzz (optional)" value={juzz} placeholder="Select juzz"/>
        <PickerField label="Date" value="Today" placeholder="Select date" icon="calendar"/>
        <Inp label="Notes (optional)" placeholder="An ayat that touched you today…" value={notes} onChange={setNotes} multiline rows={3}/>
        <Btn onPress={handleLog} icon="book">Log Quran</Btn>
      </Scrollable>
    </Screen>
  );
}

// ── Log Dhikr (Tasbih) ────────────────────────────────────────────────────
function ScrLogDhikr() {
  const { goBack, setLogs, showToast } = useApp();
  const [dhikr, setDhikr]   = React.useState('Subhan-Allah');
  const [count, setCount]   = React.useState(33);
  const [target, setTarget] = React.useState(100);
  const [pulse, setPulse]   = React.useState(false);
  const [notes, setNotes]   = React.useState('');
  const dhikrList = ['Subhan-Allah','Alhamdulillah','Allahu Akbar','La ilaha illa Allah','Astaghfirullah'];
  const dhikrAr   = {'Subhan-Allah':'سبحان الله','Alhamdulillah':'الحمد لله','Allahu Akbar':'الله أكبر','La ilaha illa Allah':'لا إله إلا الله','Astaghfirullah':'أستغفر الله'};
  const increment = () => {
    setCount(c => c+1);
    setPulse(true);
    setTimeout(() => setPulse(false), 120);
  };
  const handleLog = () => {
    setLogs(l=>[{id:Date.now(),cat:'dhikr',icon:'dhikr',color:tok.em,
      title:dhikr, sub:`${count}× count`,
      time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
    },...l]);
    showToast('Dhikr saved ✓');
    goBack();
  };
  const pct = Math.min(count/target, 1);
  const circ = 2*Math.PI*80;
  return (
    <Screen>
      <TopBar title="Dhikr & Dua" arabic="الذكر" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        {/* Dhikr selector */}
        <div style={{marginBottom:16}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>AZKAR</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {dhikrList.map(d=>(
              <Pill key={d} active={dhikr===d} onPress={()=>{setDhikr(d);setCount(0);}} size="md">{d}</Pill>
            ))}
            <Pill size="md" icon="plus" onPress={()=>{}}>Custom</Pill>
          </div>
        </div>

        {/* Arabic display */}
        <div style={{textAlign:'center',marginBottom:4}}>
          <div style={{fontFamily:tok.fa,fontSize:28,color:tok.em,direction:'rtl'}}>{dhikrAr[dhikr]||dhikr}</div>
        </div>

        {/* Tasbih counter — tap anywhere */}
        <button onClick={increment} style={{
          width:'100%',display:'flex',flexDirection:'column',alignItems:'center',
          background:'none',border:'none',padding:'8px 0 16px',cursor:'pointer',
        }}>
          <div style={{position:'relative',width:200,height:200}}>
            <svg width="200" height="200" viewBox="0 0 200 200">
              <circle cx="100" cy="100" r="80" stroke={tok.ink1} strokeWidth="8" fill={tok.em50}/>
              <circle cx="100" cy="100" r="80" stroke={tok.em} strokeWidth="8" fill="none"
                strokeDasharray={`${pct*circ} ${circ}`} strokeLinecap="round"
                transform="rotate(-90 100 100)"
                style={{transition:'stroke-dasharray .3s ease'}}/>
            </svg>
            <div style={{
              position:'absolute',inset:0,display:'flex',flexDirection:'column',
              alignItems:'center',justifyContent:'center',
              transform:pulse?'scale(1.06)':'scale(1)',transition:'transform .12s',
            }}>
              <div style={{fontSize:64,fontWeight:800,color:tok.ink7,lineHeight:1,letterSpacing:-3}}>{count}</div>
              <div style={{fontSize:13,color:tok.ink3,marginTop:4,fontWeight:600}}>of {target}</div>
            </div>
          </div>
          <div style={{fontSize:13,color:tok.ink3,marginTop:8}}>Tap to count</div>
        </button>

        {/* Controls */}
        <div style={{display:'flex',gap:8,justifyContent:'center',marginBottom:20}}>
          <Pill size="md" onPress={()=>setCount(0)}>Reset</Pill>
          <Pill size="md" onPress={()=>setCount(c=>Math.max(0,c-1))}>−1</Pill>
          <Pill size="md" onPress={()=>{}} icon="plus">Set target</Pill>
        </div>

        {/* If target reached */}
        {count>=target && (
          <div style={{
            display:'flex',alignItems:'center',gap:10,padding:'14px 16px',
            borderRadius:14,background:tok.em50,border:`1px solid ${tok.em200}`,marginBottom:16,
          }}>
            <Icon name="sparkle" size={22} color={tok.em}/>
            <div>
              <div style={{fontSize:14,fontWeight:700,color:tok.em}}>Target reached! MashaAllah 🌟</div>
              <div style={{fontSize:12,color:tok.em,marginTop:2}}>Keep going or save your count.</div>
            </div>
          </div>
        )}

        <PickerField label="Date" value="Today" placeholder="Select date" icon="calendar"/>
        <Inp label="Notes (optional)" placeholder="How did this dhikr make you feel?" value={notes} onChange={setNotes} multiline rows={2}/>
        <Btn onPress={handleLog} icon="check">Save count · {count}×</Btn>
      </Scrollable>
    </Screen>
  );
}

// ── Log Fast ──────────────────────────────────────────────────────────────
function ScrLogFast() {
  const { goBack, setLogs, showToast } = useApp();
  const [confirmed, setConfirmed] = React.useState(true);
  const [type, setType]     = React.useState('Ayyam al-Bidh');
  const [notes, setNotes]   = React.useState('');
  const types = ['Ramadan','Ayyam al-Bidh','Arafah','Ashura','Monday/Thursday','Voluntary'];
  const handleLog = () => {
    if (!confirmed) return;
    setLogs(l=>[{id:Date.now(),cat:'fast',icon:'fast',color:tok.em,
      title:`${type} fast`,sub:'Completed today',
      time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
    },...l]);
    showToast('Fast logged ✓');
    goBack();
  };
  return (
    <Screen>
      <TopBar title="Fasting" arabic="الصيام" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        {/* Confirmation card */}
        <div style={{
          borderRadius:16,padding:'20px',marginBottom:20,
          background:confirmed?tok.em50:'#fff',
          border:`2px solid ${confirmed?tok.em:tok.crB}`,
          transition:'all .2s',
        }}>
          <div style={{display:'flex',alignItems:'center',gap:14}}>
            <div style={{width:48,height:48,borderRadius:14,background:confirmed?tok.em:tok.ink1,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,transition:'all .2s'}}>
              <Icon name="fast" size={26} color={confirmed?'#fff':tok.ink3}/>
            </div>
            <div style={{flex:1}}>
              <div style={{fontSize:17,fontWeight:700,color:tok.ink7,letterSpacing:-.2}}>I fasted today</div>
              {confirmed && <div style={{fontSize:13,color:tok.em,marginTop:2}}>May Allah accept your fast 🤲</div>}
            </div>
            <div onClick={()=>setConfirmed(v=>!v)}>
              <Toggle on={confirmed} onToggle={()=>setConfirmed(v=>!v)}/>
            </div>
          </div>
        </div>

        {/* Type */}
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>TYPE OF FAST</div>
          {types.map(t=>(
            <RadioCard key={t} label={t} checked={type===t} onPress={()=>setType(t)}/>
          ))}
          <Pill size="md" icon="plus" onPress={()=>{}}>Add custom type</Pill>
        </div>

        <PickerField label="Date" value="Today · 14 Shawwal" placeholder="Select date" icon="calendar"/>
        <Inp label="Reflection (optional)" placeholder="How was your fast today?" value={notes} onChange={setNotes} multiline rows={3}/>
        <Btn onPress={handleLog} disabled={!confirmed} icon="check">Log Fast</Btn>
      </Scrollable>
    </Screen>
  );
}

// ── Log Charity ───────────────────────────────────────────────────────────
function ScrLogCharity() {
  const { goBack, setLogs, showToast } = useApp();
  const [confirmed, setConfirmed] = React.useState(true);
  const [type, setType]   = React.useState('Sadaqah');
  const [notes, setNotes] = React.useState('');
  const types = ['Zakah','Sadaqah','Sadaqah Jariya','Gift to family','Other'];
  const handleLog = () => {
    setLogs(l=>[{id:Date.now(),cat:'charity',icon:'charity',color:tok.em,
      title:`${type} given`,sub:'Logged today',
      time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
    },...l]);
    showToast('Charity logged ✓');
    goBack();
  };
  return (
    <Screen>
      <TopBar title="Charity" arabic="الصدقة" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <div style={{
          borderRadius:16,padding:'18px',marginBottom:20,
          background:confirmed?tok.em50:'#fff',border:`2px solid ${confirmed?tok.em:tok.crB}`,transition:'all .2s',
        }}>
          <div style={{display:'flex',alignItems:'center',gap:14}}>
            <div style={{width:48,height:48,borderRadius:14,background:confirmed?tok.em:tok.ink1,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,transition:'all .2s'}}>
              <Icon name="charity" size={24} color={confirmed?'#fff':tok.ink3}/>
            </div>
            <div style={{flex:1}}>
              <div style={{fontSize:17,fontWeight:700,color:tok.ink7}}>I gave charity today</div>
              {confirmed && <div style={{fontSize:13,color:tok.em,marginTop:2}}>Barakah in your wealth 🤲</div>}
            </div>
            <Toggle on={confirmed} onToggle={()=>setConfirmed(v=>!v)}/>
          </div>
        </div>
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>TYPE</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {types.map(t=><Pill key={t} active={type===t} onPress={()=>setType(t)} size="md">{t}</Pill>)}
            <Pill size="md" icon="plus">Add</Pill>
          </div>
        </div>
        <Inp label="Amount (optional)" placeholder="e.g. 50" icon="star" right={<span style={{fontSize:13,color:tok.ink3,paddingLeft:4}}>USD</span>}/>
        <PickerField label="Date" value="Today" icon="calendar"/>
        <Inp label="Notes (optional, private)" placeholder="Recipient / intention…" value={notes} onChange={setNotes} multiline rows={2}/>
        <Btn onPress={handleLog} disabled={!confirmed} icon="check">Log Charity</Btn>
      </Scrollable>
    </Screen>
  );
}

// ── Log Other Prayer (Sunnah) ─────────────────────────────────────────────
function ScrLogOtherPrayer() {
  const { goBack, setLogs, showToast } = useApp();
  const [prayer, setPrayer] = React.useState('Duha');
  const [rakats, setRakats] = React.useState(4);
  const [notes, setNotes]   = React.useState('');
  const prayers = [
    {n:'Tahajjud',ar:'تهجد'},{n:'Duha',ar:'الضحى'},{n:'Witr',ar:'الوتر'},
    {n:'Eid',ar:'العيد'},{n:'Taraweeh',ar:'التراويح'},
  ];
  const handleLog = () => {
    setLogs(l=>[{id:Date.now(),cat:'prayer',icon:'mosque',color:tok.em,
      title:`${prayer} · ${rakats} rakats`,sub:'Sunnah prayer',
      time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
    },...l]);
    showToast(`${prayer} logged ✓`);
    goBack();
  };
  return (
    <Screen>
      <TopBar title="Sunnah Prayer" arabic="نوافل" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>PRAYER</div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:8}}>
            {prayers.map(p=>(
              <button key={p.n} onClick={()=>setPrayer(p.n)} className="tap-scale" style={{
                padding:'12px 8px',borderRadius:12,textAlign:'center',
                border:`2px solid ${prayer===p.n?tok.em:tok.crB}`,
                background:prayer===p.n?tok.em50:'#fff',transition:'all .15s',
              }}>
                <div style={{fontSize:14,fontWeight:700,color:prayer===p.n?tok.em:tok.ink7}}>{p.n}</div>
                <div style={{fontFamily:tok.fa,fontSize:13,color:tok.ink3,marginTop:2}}>{p.ar}</div>
              </button>
            ))}
            <button className="tap-scale" style={{padding:'12px 8px',borderRadius:12,border:`2px dashed ${tok.crB}`,background:'transparent',display:'flex',alignItems:'center',justifyContent:'center',gap:4}}>
              <Icon name="plus" size={14} color={tok.ink3}/>
              <span style={{fontSize:13,color:tok.ink3,fontFamily:tok.f}}>Custom</span>
            </button>
          </div>
        </div>
        {/* Rakat counter */}
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:12}}>RAKATS</div>
          <div style={{display:'flex',alignItems:'center',gap:16,justifyContent:'center'}}>
            <button onClick={()=>setRakats(r=>Math.max(2,r-2))} style={{width:44,height:44,borderRadius:12,background:tok.cr100,border:`1.5px solid ${tok.crB}`,fontSize:20,fontFamily:tok.f,fontWeight:700,color:tok.ink7}}>−</button>
            <div style={{textAlign:'center'}}>
              <div style={{fontSize:48,fontWeight:800,color:tok.em,lineHeight:1}}>{rakats}</div>
              <div style={{fontSize:12,color:tok.ink3,fontWeight:600}}>rakats</div>
            </div>
            <button onClick={()=>setRakats(r=>Math.min(12,r+2))} style={{width:44,height:44,borderRadius:12,background:tok.em,border:'none',fontSize:20,fontFamily:tok.f,fontWeight:700,color:'#fff'}}>+</button>
          </div>
        </div>
        <PickerField label="Date" value="Today · 05:40" icon="calendar"/>
        <Inp label="Notes (optional)" placeholder="Reflection…" value={notes} onChange={setNotes} multiline rows={2}/>
        <Btn onPress={handleLog} icon="check">Log {prayer}</Btn>
      </Scrollable>
    </Screen>
  );
}

Object.assign(window, { ScrLogPrayer, ScrLogQuran, ScrLogDhikr, ScrLogFast, ScrLogCharity, ScrLogOtherPrayer });
