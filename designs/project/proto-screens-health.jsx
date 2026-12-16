// ── Knowledge + Health log forms ─────────────────────────────────────────

// ── Islamic Study ─────────────────────────────────────────────────────────
function ScrLogStudy() {
  const { goBack, setLogs, showToast } = useApp();
  const [subject, setSubject] = React.useState('Fiqh');
  const [hours, setHours]     = React.useState('0');
  const [mins, setMins]       = React.useState('45');
  const [mode, setMode]       = React.useState('Lecture');
  const [source, setSource]   = React.useState('');
  const [notes, setNotes]     = React.useState('');
  const subjects = ['Aqeedah','Fiqh','Hadith','Seerah','Islamic History','General'];
  const modes    = ['Book','Online Course','Lecture','One-on-one','Podcast','Other'];
  const handleLog = () => {
    setLogs(l=>[{id:Date.now(),cat:'knowledge',icon:'book',color:tok.pl,
      title:`${subject} · ${hours}h ${mins}m`,sub:`${mode}${source?' · '+source:''}`,
      time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
    },...l]);
    showToast('Study session logged ✓');
    goBack();
  };
  return (
    <Screen>
      <TopBar title="Islamic Study" arabic="طلب العلم" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>SUBJECT</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {subjects.map(s=><Pill key={s} active={subject===s} onPress={()=>setSubject(s)} size="md">{s}</Pill>)}
            <Pill size="md" icon="plus" onPress={()=>{}}>Add</Pill>
          </div>
        </div>
        {/* Duration */}
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>DURATION</div>
          <div style={{display:'flex',gap:12}}>
            <div style={{flex:1}}>
              <Inp label="Hours" value={hours} onChange={setHours} type="number"/>
            </div>
            <div style={{flex:1}}>
              <Inp label="Minutes" value={mins} onChange={setMins} type="number"/>
            </div>
          </div>
          {/* Quick presets */}
          <div style={{display:'flex',gap:6}}>
            {['15m','30m','45m','1h','1h 30m','2h'].map(p=>(
              <button key={p} onClick={()=>{
                const m=p.includes('h')?parseInt(p)*60+(parseInt(p.split('h')[1]||0)):parseInt(p);
                setHours(String(Math.floor(m/60)));setMins(String(m%60));
              }} className="tap-scale" style={{
                padding:'5px 10px',borderRadius:8,fontFamily:tok.f,fontSize:12,fontWeight:600,
                background:tok.cr100,border:`1px solid ${tok.crB}`,color:tok.ink5,
              }}>{p}</button>
            ))}
          </div>
        </div>
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>MODE OF LEARNING</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {modes.map(m=><Pill key={m} active={mode===m} onPress={()=>setMode(m)} size="md">{m}</Pill>)}
          </div>
        </div>
        <Inp label="Source / Teacher (optional)" placeholder="e.g. Sh. Yasir Qadhi, Book title…" value={source} onChange={setSource}/>
        <PickerField label="Date" value="Today" icon="calendar"/>
        <Inp label="Key takeaway (optional)" placeholder="One thing you want to remember…" value={notes} onChange={setNotes} multiline rows={3}/>
        <Btn onPress={handleLog} icon="book">Log Study Session</Btn>
      </Scrollable>
    </Screen>
  );
}

// ── Dunya Skill ───────────────────────────────────────────────────────────
function ScrLogSkill() {
  const { goBack, setLogs, showToast } = useApp();
  const [skill, setSkill]     = React.useState('Arabic grammar');
  const [topic, setTopic]     = React.useState('Form II verb conjugation');
  const [progress, setProgress] = React.useState(62);
  const [notes, setNotes]     = React.useState('');
  const skills = ['Arabic grammar','Python programming','Graphic design','Public speaking','Arabic calligraphy'];
  return (
    <Screen>
      <TopBar title="Dunya Skill" arabic="مهارة" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <PickerField label="Skill" value={skill} placeholder="Select skill" icon="target"/>
        <div style={{marginBottom:16}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:8}}>YOUR SKILLS</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {skills.map(s=>(
              <button key={s} onClick={()=>setSkill(s)} className="tap-scale" style={{
                padding:'6px 12px',borderRadius:9,fontFamily:tok.f,fontSize:12,fontWeight:600,
                background:skill===s?`${tok.pl}15`:tok.cr100,
                border:`1.5px solid ${skill===s?tok.pl:tok.crB}`,
                color:skill===s?tok.pl:tok.ink5,
              }}>{s}</button>
            ))}
            <button className="tap-scale" style={{
              padding:'6px 12px',borderRadius:9,fontFamily:tok.f,fontSize:12,fontWeight:600,
              background:'transparent',border:`1.5px dashed ${tok.crB}`,color:tok.ink3,
              display:'flex',alignItems:'center',gap:4,
            }}><Icon name="plus" size={12} color={tok.ink3}/>Add skill</button>
          </div>
        </div>
        <Inp label="Pending topic (optional)" value={topic} onChange={setTopic} placeholder="What did you work on?"/>
        <div style={{marginBottom:20}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:10}}>
            <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3}}>PROGRESS</div>
            <div style={{fontSize:24,fontWeight:800,color:tok.pl,lineHeight:1}}>{progress}%</div>
          </div>
          <RangeSlider value={progress} onChange={setProgress} min={0} max={100}/>
          <div style={{display:'flex',justifyContent:'space-between',marginTop:6,fontSize:11,color:tok.ink3}}>
            <span>Beginner</span><span>Intermediate</span><span>Advanced</span>
          </div>
          {/* Progress bar visual */}
          <div style={{marginTop:14,padding:'12px 14px',borderRadius:12,background:tok.plS,border:`1px solid ${tok.pl}20`}}>
            <div style={{fontSize:13,fontWeight:600,color:tok.pl,marginBottom:4}}>{skill}</div>
            <div style={{height:8,borderRadius:4,background:`${tok.pl}20`}}>
              <div style={{height:'100%',width:`${progress}%`,borderRadius:4,background:tok.pl,transition:'width .5s'}}/>
            </div>
            <div style={{fontSize:11,color:tok.pl,marginTop:4}}>{progress}% mastery</div>
          </div>
        </div>
        <PickerField label="Date" value="Today" icon="calendar"/>
        <Inp label="Notes" placeholder="What did you practise today?" value={notes} onChange={setNotes} multiline rows={3}/>
        <Btn onPress={()=>{
          setLogs(l=>[{id:Date.now(),cat:'knowledge',icon:'target',color:tok.pl,
            title:`${skill} · ${progress}% progress`,sub:topic,
            time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
          },...l]);
          showToast('Skill logged ✓'); goBack();
        }} icon="target" style={{background:tok.pl,boxShadow:`0 4px 14px ${tok.pl}40`}}>Log Skill</Btn>
      </Scrollable>
    </Screen>
  );
}

// ── Physical Fitness ──────────────────────────────────────────────────────
function ScrLogFitness() {
  const { goBack, setLogs, showToast } = useApp();
  const [activity, setActivity] = React.useState('Running');
  const [qty, setQty]           = React.useState('20');
  const [unit, setUnit]         = React.useState('min');
  const [intensity, setIntensity] = React.useState('Medium');
  const [notes, setNotes]       = React.useState('');
  const activities = ['Running','Swimming','Horse riding','Cycling','Walking','Strength training','Yoga'];
  const intensities = ['Low','Medium','High'];
  const intColors = { Low:tok.em, Medium:tok.am, High:tok.ro };
  return (
    <Screen>
      <TopBar title="Fitness" arabic="اللياقة" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>ACTIVITY</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {activities.map(a=><Pill key={a} active={activity===a} onPress={()=>setActivity(a)} size="md" color={tok.am}>{a}</Pill>)}
            <Pill size="md" icon="plus" color={tok.am}>Add</Pill>
          </div>
        </div>
        <div style={{display:'flex',gap:12,marginBottom:20}}>
          <div style={{flex:2}}>
            <Inp label="Quantity" value={qty} onChange={setQty} type="number"/>
          </div>
          <div style={{flex:1}}>
            <div style={{fontSize:13,fontWeight:700,color:tok.ink5,marginBottom:8}}>Unit</div>
            <div style={{display:'flex',flexDirection:'column',gap:4}}>
              {['min','reps','km'].map(u=>(
                <button key={u} onClick={()=>setUnit(u)} style={{
                  padding:'6px 12px',borderRadius:8,fontFamily:tok.f,fontSize:12,fontWeight:600,
                  background:unit===u?`${tok.am}15`:tok.cr100,
                  border:`1.5px solid ${unit===u?tok.am:tok.crB}`,
                  color:unit===u?tok.am:tok.ink5,
                }}>{u}</button>
              ))}
            </div>
          </div>
        </div>
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>INTENSITY</div>
          <div style={{display:'flex',gap:8}}>
            {intensities.map(i=>(
              <button key={i} onClick={()=>setIntensity(i)} className="tap-scale" style={{
                flex:1,height:44,borderRadius:11,fontFamily:tok.f,fontSize:14,fontWeight:700,
                background:intensity===i?intColors[i]:`${intColors[i]}12`,
                color:intensity===i?'#fff':intColors[i],
                border:`2px solid ${intensity===i?intColors[i]:`${intColors[i]}40`}`,
                transition:'all .15s',
              }}>{i}</button>
            ))}
          </div>
        </div>
        <PickerField label="Date & time" value="Today · 06:30" icon="calendar"/>
        <Inp label="Notes (optional)" placeholder="How did it feel? Personal record?" value={notes} onChange={setNotes} multiline rows={2}/>
        <Btn onPress={()=>{
          setLogs(l=>[{id:Date.now(),cat:'health',icon:'run',color:tok.am,
            title:`${activity} · ${qty} ${unit}`,sub:`${intensity} intensity`,
            time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
          },...l]);
          showToast('Exercise logged ✓'); goBack();
        }} style={{background:tok.am,boxShadow:`0 4px 14px ${tok.am}40`}}>Log Exercise</Btn>
      </Scrollable>
    </Screen>
  );
}

// ── Nutrition ─────────────────────────────────────────────────────────────
function ScrLogNutrition() {
  const { goBack, setLogs, showToast } = useApp();
  const [food, setFood]       = React.useState('Dates (Ajwa)');
  const [consumed, setConsumed] = React.useState(true);
  const [qty, setQty]         = React.useState('7 dates');
  const [notes, setNotes]     = React.useState('');
  const foods = ['Dates (Ajwa)','Black seed (Habbatus Sauda)','Honey','Olive oil','Water','Oats','Eggs','Salmon'];
  return (
    <Screen>
      <TopBar title="Nutrition" arabic="التغذية" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <PickerField label="Food" value={food} placeholder="Search or select food…" icon="food"/>
        <div style={{marginBottom:16}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:8}}>FOODS</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {foods.map(f=>(
              <button key={f} onClick={()=>setFood(f)} className="tap-scale" style={{
                padding:'6px 11px',borderRadius:9,fontFamily:tok.f,fontSize:12,fontWeight:600,
                background:food===f?`${tok.am}15`:tok.cr100,
                border:`1.5px solid ${food===f?tok.am:tok.crB}`,
                color:food===f?tok.am:tok.ink5,
              }}>{f}</button>
            ))}
          </div>
        </div>
        <div style={{
          borderRadius:14,padding:'14px 16px',marginBottom:16,
          background:consumed?tok.em50:'#fff',border:`2px solid ${consumed?tok.em:tok.crB}`,transition:'all .2s',
        }}>
          <div style={{display:'flex',alignItems:'center',gap:12}}>
            <Icon name={consumed?'check_c':'x'} size={22} color={consumed?tok.em:tok.ink3}/>
            <span style={{flex:1,fontSize:15,fontWeight:600,color:tok.ink7}}>I consumed this food</span>
            <Toggle on={consumed} onToggle={()=>setConsumed(v=>!v)}/>
          </div>
        </div>
        <Inp label="Quantity" value={qty} onChange={setQty} placeholder="e.g. 1 cup, handful, 100g"/>
        <PickerField label="Date" value="Today · 05:00 (pre-Fajr)" icon="calendar"/>
        <Inp label="Notes (optional)" placeholder="Sunnah context or meal notes…" value={notes} onChange={setNotes} multiline rows={2}/>
        <Btn onPress={()=>{
          setLogs(l=>[{id:Date.now(),cat:'health',icon:'food',color:tok.am,
            title:`${food}`,sub:`${qty} consumed`,
            time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
          },...l]);
          showToast('Food logged ✓'); goBack();
        }} style={{background:tok.am,boxShadow:`0 4px 14px ${tok.am}40`}}>Log Food</Btn>
      </Scrollable>
    </Screen>
  );
}

// ── Sleep ─────────────────────────────────────────────────────────────────
function ScrLogSleep() {
  const { goBack, setLogs, showToast } = useApp();
  const [bedtime, setBedtime]   = React.useState('22:45');
  const [wakeup, setWakeup]     = React.useState('04:50');
  const [quality, setQuality]   = React.useState(4);
  const [notes, setNotes]       = React.useState('');
  // compute duration
  const [bh,bm] = bedtime.split(':').map(Number);
  const [wh,wm] = wakeup.split(':').map(Number);
  let totalMins = (wh*60+wm) - (bh*60+bm);
  if (totalMins<0) totalMins += 1440;
  const dur = `${Math.floor(totalMins/60)}h ${totalMins%60}m`;
  const qualityLabels = ['Poor','Fair','Okay','Good','Restful'];
  return (
    <Screen>
      <TopBar title="Sleep & Rest" arabic="النوم" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <div style={{display:'flex',gap:12,marginBottom:16}}>
          <div style={{flex:1}}><Inp label="Bedtime" value={bedtime} onChange={setBedtime} icon="moon"/></div>
          <div style={{flex:1}}><Inp label="Woke up" value={wakeup} onChange={setWakeup} icon="clock"/></div>
        </div>
        {/* Duration visual */}
        <Card style={{marginBottom:20,padding:'16px'}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            <div style={{fontSize:14,fontWeight:700,color:tok.ink5}}>Total sleep</div>
            <div style={{fontSize:28,fontWeight:800,color:tok.am,lineHeight:1}}>{dur}</div>
          </div>
          <div style={{position:'relative',height:28,borderRadius:14,background:tok.cr100,overflow:'hidden'}}>
            {/* night block */}
            <div style={{
              position:'absolute',right:0,top:0,bottom:0,
              width:`${(totalMins/1440)*100}%`,
              background:`linear-gradient(90deg,${tok.am}80,${tok.am})`,
              borderRadius:14,
            }}/>
            <div style={{position:'absolute',left:8,top:'50%',transform:'translateY(-50%)',fontSize:11,color:tok.am,fontWeight:700}}>{bedtime}</div>
            <div style={{position:'absolute',right:8,top:'50%',transform:'translateY(-50%)',fontSize:11,color:tok.am,fontWeight:700}}>{wakeup}</div>
          </div>
          {totalMins < 360 && (
            <div style={{marginTop:10,fontSize:12,color:tok.ro,display:'flex',alignItems:'center',gap:6}}>
              <Icon name="info" size={14} color={tok.ro}/>
              Under 6 hours — the Prophet ﷺ recommended sufficient sleep.
            </div>
          )}
        </Card>
        {/* Quality */}
        <div style={{marginBottom:20}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3}}>SLEEP QUALITY</div>
            <div style={{fontSize:15,fontWeight:700,color:tok.am}}>{qualityLabels[quality-1]}</div>
          </div>
          <StarSlider value={quality} onChange={setQuality} min={1} max={5} labels={['Poor','','Okay','','Restful']}/>
        </div>
        <PickerField label="Date" value="Mon 18 Apr" icon="calendar"/>
        <Inp label="Notes (optional)" placeholder="Dreams, interruptions, Qiyam…" value={notes} onChange={setNotes} multiline rows={2}/>
        <Btn onPress={()=>{
          setLogs(l=>[{id:Date.now(),cat:'health',icon:'moon',color:tok.am,
            title:`Sleep · ${dur}`,sub:`Quality ${quality}/5 · ${qualityLabels[quality-1]}`,
            time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
          },...l]);
          showToast('Sleep logged ✓'); goBack();
        }} style={{background:tok.am,boxShadow:`0 4px 14px ${tok.am}40`}}>Log Sleep</Btn>
      </Scrollable>
    </Screen>
  );
}

// ── Fitrah Practices ──────────────────────────────────────────────────────
function ScrLogFitrah() {
  const { goBack, setLogs, showToast } = useApp();
  const allPractices = [
    {k:'miswak',l:'Miswak / brushed teeth'},
    {k:'nails',l:'Clipped nails'},
    {k:'moustache',l:'Trimmed moustache'},
    {k:'ghusl',l:'Ghusl / full bath'},
    {k:'hands',l:'Washed hands before meals'},
    {k:'perfume',l:'Applied perfume / oil'},
    {k:'istinja',l:'Istinja (bathroom etiquette)'},
    {k:'kohl',l:'Kohl (optional, Sunnah)'},
  ];
  const [checked, setChecked] = React.useState({miswak:true,hands:true,ghusl:true});
  const toggle = k => setChecked(c=>({...c,[k]:!c[k]}));
  const count = Object.values(checked).filter(Boolean).length;
  return (
    <Screen>
      <TopBar title="Fitrah Practices" arabic="الفطرة" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <div style={{marginBottom:16,padding:'12px 14px',borderRadius:12,background:tok.em50,border:`1px solid ${tok.em200}`}}>
          <div style={{fontSize:14,fontWeight:700,color:tok.em}}>{count} of {allPractices.length} practices today</div>
          <div style={{fontSize:12,color:tok.em,marginTop:2}}>Select all that apply · at least one required</div>
        </div>
        <Card style={{padding:'8px 16px',marginBottom:16}}>
          {allPractices.map(p=>(
            <div key={p.k} style={{padding:'10px 0',borderBottom:`1px solid ${tok.crB}`}}>
              <Checkbox label={p.l} checked={!!checked[p.k]} onToggle={()=>toggle(p.k)}/>
            </div>
          ))}
          <div style={{padding:'12px 0'}}>
            <button style={{display:'flex',alignItems:'center',gap:6,background:'none',border:'none',color:tok.em,fontFamily:tok.f,fontSize:14,fontWeight:600}}>
              <Icon name="plus" size={16} color={tok.em}/>Add custom practice
            </button>
          </div>
        </Card>
        <PickerField label="Date" value="Today" icon="calendar"/>
        <Btn onPress={()=>{
          if (count===0) return;
          setLogs(l=>[{id:Date.now(),cat:'health',icon:'heart',color:tok.em,
            title:`Fitrah · ${count} practices`,sub:Object.entries(checked).filter(([,v])=>v).map(([k])=>k).join(', '),
            time:new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
          },...l]);
          showToast('Fitrah logged ✓'); goBack();
        }} disabled={count===0} icon="heart">Log Fitrah</Btn>
      </Scrollable>
    </Screen>
  );
}

Object.assign(window, { ScrLogStudy, ScrLogSkill, ScrLogFitness, ScrLogNutrition, ScrLogSleep, ScrLogFitrah });
