// ── Me + all Settings screens ─────────────────────────────────────────────

// ── Me / Profile tab ─────────────────────────────────────────────────────
function ScrMe() {
  const { navigate, switchTab, activeTab, setShowLogSheet, user, logs } = useApp();
  const name = user?.name || 'Amina';
  return (
    <Screen>
      <TopBar title="Me"/>
      <Scrollable>
        {/* Profile hero */}
        <div style={{
          borderRadius:20,padding:'20px',marginBottom:20,position:'relative',overflow:'hidden',
          background:`linear-gradient(135deg,${tok.emD},${tok.em})`,
        }}>
          <IslamicPattern opacity={0.07} color="#fff" size={60}/>
          <div style={{display:'flex',alignItems:'center',gap:14,marginBottom:16}}>
            <div style={{
              width:64,height:64,borderRadius:20,background:'rgba(255,255,255,0.15)',
              border:'2px solid rgba(255,255,255,0.3)',
              display:'flex',alignItems:'center',justifyContent:'center',
              fontSize:28,fontWeight:800,color:'#fff',fontFamily:tok.f,flexShrink:0,
            }}>{name[0]}</div>
            <div style={{flex:1}}>
              <div style={{fontSize:22,fontWeight:800,color:'#fff',letterSpacing:-.3,lineHeight:1}}>{name}</div>
              <div style={{fontSize:13,color:'rgba(255,255,255,0.6)',marginTop:4}}>{user?.city||'Istanbul'}, {user?.country||'Türkiye'}</div>
              <div style={{fontSize:12,color:'rgba(255,255,255,0.4)',marginTop:2}}>Member since 4 Rabi' al-Awwal</div>
            </div>
            <button onClick={()=>navigate('account')} style={{background:'rgba(255,255,255,0.12)',border:'1px solid rgba(255,255,255,0.2)',borderRadius:9,padding:'6px 10px'}}>
              <Icon name="edit" size={16} color="#fff"/>
            </button>
          </div>
          {/* Stats */}
          <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:8}}>
            {[
              {l:'Gentle streak',v:'12',sub:'days',c:'rgba(255,255,255,0.9)'},
              {l:'Total logs',   v:`${logs.length+343}`,sub:'entries',c:'rgba(255,255,255,0.9)'},
              {l:'Perfect days', v:'8',sub:'this month',c:'rgba(255,255,255,0.9)'},
            ].map(s=>(
              <div key={s.l} style={{textAlign:'center',padding:'10px 6px',background:'rgba(255,255,255,0.1)',borderRadius:12}}>
                <div style={{fontSize:22,fontWeight:800,color:s.c,lineHeight:1}}>{s.v}</div>
                <div style={{fontSize:10,color:'rgba(255,255,255,0.5)',fontWeight:600,marginTop:3}}>{s.l}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Settings sections */}
        <div style={{marginBottom:6,fontSize:12,fontWeight:700,color:tok.ink3,letterSpacing:.5}}>ACCOUNT</div>
        <Card style={{padding:'0 16px',marginBottom:16}}>
          <SettingRow icon="user"     label="Account settings" sub="Name, email, location" onPress={()=>navigate('account')}/>
          <SettingRow icon="mosque"   label="Prayer times"     sub={`Muslim World League · ${user?.city||'Istanbul'}`} onPress={()=>navigate('prayer_times')}/>
          <SettingRow icon="grid"     label="Tracking preferences" sub="Customise categories & lists" onPress={()=>navigate('tracking_prefs')} right={undefined}/>
        </Card>

        <div style={{marginBottom:6,fontSize:12,fontWeight:700,color:tok.ink3,letterSpacing:.5}}>EXPERIENCE</div>
        <Card style={{padding:'0 16px',marginBottom:16}}>
          <SettingRow icon="bell"   label="Notifications" sub="Athan times, gentle reminders" onPress={()=>navigate('notifications')}/>
          <SettingRow icon="moon"   label="Daily muhasabah" sub="Set reminder before bed" onPress={()=>navigate('muhasabah')}/>
          <SettingRow icon="chart"  label="Weekly insights" sub="Every Sunday 9 pm" onPress={()=>navigate('insights')}/>
        </Card>

        <div style={{marginBottom:6,fontSize:12,fontWeight:700,color:tok.ink3,letterSpacing:.5}}>DATA & PRIVACY</div>
        <Card style={{padding:'0 16px',marginBottom:16}}>
          <SettingRow icon="shield"   label="Privacy & data"  sub="Export, view, delete" onPress={()=>navigate('privacy')}/>
          <SettingRow icon="download" label="Export my data"  sub="CSV download" onPress={()=>{}}/>
        </Card>

        <div style={{marginBottom:6,fontSize:12,fontWeight:700,color:tok.ink3,letterSpacing:.5}}>SUPPORT</div>
        <Card style={{padding:'0 16px',marginBottom:16}}>
          <SettingRow icon="info" label="Help & support" sub="FAQ, contact, glossary" onPress={()=>navigate('help')}/>
          <SettingRow icon="star" label="Rate Muhasabah" sub="Share your experience" onPress={()=>{}}/>
        </Card>

        <button onClick={()=>{}} style={{width:'100%',height:48,borderRadius:12,background:tok.cr100,border:`1.5px solid ${tok.crB}`,fontFamily:tok.f,fontSize:15,fontWeight:600,color:tok.ink3,marginBottom:24}}>Sign out</button>
        <div style={{textAlign:'center',fontSize:11,color:tok.ink3}}>Muhasabah v1.0.0 · Made with 🤍</div>
        <div style={{height:8}}/>
      </Scrollable>
      <BottomNav activeTab={activeTab} onTab={switchTab} onFab={()=>setShowLogSheet(true)}/>
    </Screen>
  );
}

// ── Account Settings ──────────────────────────────────────────────────────
function ScrAccount() {
  const { goBack, user, setUser } = useApp();
  const [name, setName]     = React.useState(user?.name||'Amina');
  const [email, setEmail]   = React.useState('amina@example.com');
  const [age, setAge]       = React.useState(String(user?.age||27));
  const [city, setCity]     = React.useState(user?.city||'Istanbul');
  const [country, setCountry] = React.useState(user?.country||'Türkiye');
  const { showToast } = useApp();
  return (
    <Screen>
      <TopBar title="Account" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        {/* Avatar */}
        <div style={{display:'flex',justifyContent:'center',marginBottom:24}}>
          <div style={{position:'relative'}}>
            <div style={{width:80,height:80,borderRadius:24,background:tok.em,display:'flex',alignItems:'center',justifyContent:'center',fontSize:34,fontWeight:800,color:'#fff',fontFamily:tok.f}}>
              {name[0]||'A'}
            </div>
            <div style={{position:'absolute',bottom:-4,right:-4,width:28,height:28,borderRadius:9,background:'#fff',border:`1.5px solid ${tok.crB}`,display:'flex',alignItems:'center',justifyContent:'center'}}>
              <Icon name="edit" size={14} color={tok.em}/>
            </div>
          </div>
        </div>
        <Inp label="Display name" required value={name} onChange={setName}/>
        <Inp label="Email" value={email} onChange={setEmail} type="email" icon="mail"
          right={<span style={{fontSize:12,fontWeight:600,color:tok.em,whiteSpace:'nowrap'}}>Verified ✓</span>}/>
        <Inp label="Age" value={age} onChange={setAge} type="number"/>
        <Inp label="City" value={city} onChange={setCity} icon="globe"/>
        <PickerField label="Country" value={country} placeholder="Select country" icon="globe"/>
        <PickerField label="Language" value="English" note="More languages coming soon"/>
        <div style={{height:4}}/>
        <Btn onPress={()=>{setUser({name,age:Number(age),city,country});showToast('Saved ✓');}}>Save changes</Btn>
        <div style={{height:24}}/>
        <button onClick={()=>{}} style={{width:'100%',textAlign:'center',fontSize:14,fontWeight:600,color:tok.ro,background:'none',border:'none',fontFamily:tok.f}}>
          Delete account
        </button>
      </Scrollable>
    </Screen>
  );
}

// ── Prayer Times ──────────────────────────────────────────────────────────
function ScrPrayerTimes() {
  const { goBack, showToast } = useApp();
  const [method, setMethod] = React.useState('auto');
  const [calc, setCalc]     = React.useState('Muslim World League');
  const [adjustments, setAdj] = React.useState({ Fajr:0, Zuhr:2, Asr:0, Maghrib:-1, Isha:0 });
  const calcs = ['Muslim World League','ISNA','Egyptian General Authority','Umm Al-Qura (Makkah)','University of Karachi','Tehran'];
  const adjust = (p, d) => setAdj(a=>({...a,[p]:Math.max(-15,Math.min(15,a[p]+d))}));
  return (
    <Screen>
      <TopBar title="Prayer times" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        {/* Method toggle */}
        <div style={{marginBottom:20}}>
          <div style={{fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3,marginBottom:10}}>CALCULATION METHOD</div>
          <div style={{display:'flex',gap:8,padding:'4px',borderRadius:12,background:tok.cr100,border:`1px solid ${tok.crB}`}}>
            {['auto','manual'].map(m=>(
              <button key={m} onClick={()=>setMethod(m)} style={{
                flex:1,height:40,borderRadius:10,fontFamily:tok.f,fontSize:14,fontWeight:700,
                background:method===m?'#fff':'transparent',color:method===m?tok.em:tok.ink3,
                border:'none',boxShadow:method===m?'0 2px 8px rgba(0,0,0,0.08)':'none',
                transition:'all .2s',textTransform:'capitalize',
              }}>{m==='auto'?'Automatic':'Manual'}</button>
            ))}
          </div>
        </div>
        {method==='auto' ? <>
          <PickerField label="Calculation method" value={calc} placeholder="Select method"/>
          <PickerField label="Location" value="Istanbul, Türkiye" icon="globe"
            right={<span style={{fontSize:12,fontWeight:600,color:tok.em}}>edit</span>}/>
          <div style={{marginBottom:6,fontSize:13,fontWeight:700,color:tok.ink5,letterSpacing:.3}}>ADJUSTMENTS (±15 min)</div>
          <Card style={{padding:'8px 16px',marginBottom:16}}>
            {PRAYERS.map(p=>(
              <div key={p} style={{display:'flex',alignItems:'center',padding:'12px 0',borderBottom:`1px solid ${tok.crB}`}}>
                <div style={{width:80}}>
                  <div style={{fontSize:15,fontWeight:700,color:tok.ink7}}>{p}</div>
                  <div style={{fontFamily:tok.fa,fontSize:12,color:tok.ink3}}>{PRAYER_AR[p]}</div>
                </div>
                <div style={{flex:1,fontSize:13,color:tok.ink3}}>{PRAYER_TIMES[p]}</div>
                <div style={{display:'flex',alignItems:'center',gap:10}}>
                  <button onClick={()=>adjust(p,-1)} style={{width:28,height:28,borderRadius:8,background:tok.cr100,border:`1.5px solid ${tok.crB}`,fontFamily:tok.f,fontWeight:700,color:tok.ink5,fontSize:16}}>−</button>
                  <span style={{width:36,textAlign:'center',fontSize:13,fontWeight:700,color:adjustments[p]!==0?tok.em:tok.ink3}}>
                    {adjustments[p]>0?'+':''}{adjustments[p]}m
                  </span>
                  <button onClick={()=>adjust(p,1)} style={{width:28,height:28,borderRadius:8,background:tok.em,border:'none',fontFamily:tok.f,fontWeight:700,color:'#fff',fontSize:16}}>+</button>
                </div>
              </div>
            ))}
          </Card>
          <Btn variant="secondary" icon="clock" onPress={()=>showToast('Prayer times refreshed ✓')}>Refresh prayer times</Btn>
          <div style={{textAlign:'center',marginTop:8,fontSize:12,color:tok.ink3}}>Last refreshed 2h ago · auto every 24h</div>
        </> : <>
          {PRAYERS.map(p=>(
            <Inp key={p} label={p} value={PRAYER_TIMES[p]} icon="clock"/>
          ))}
          <Btn onPress={()=>showToast('Prayer times saved ✓')}>Save prayer times</Btn>
        </>}
      </Scrollable>
    </Screen>
  );
}

// ── Tracking Preferences ──────────────────────────────────────────────────
function ScrTrackingPrefs() {
  const { goBack, navigate } = useApp();
  const sections = [
    { title:'Ibadah', color:tok.em,
      items:['Prayer locations (5)','Dhikr types (8)','Fasting types (5)','Charity types (4)','Other prayer types (5)'] },
    { title:'Knowledge', color:tok.pl,
      items:['Study subjects (6)','Study modes (6)','Dunya skills (3)'] },
    { title:'Health', color:tok.am,
      items:['Fitness activities (3)','Foods (8)','Fitrah practices (7)'] },
    { title:'Time', color:tok.ink5,
      items:['Intention types (4)'] },
  ];
  return (
    <Screen>
      <TopBar title="Tracking" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <div style={{fontSize:14,color:tok.ink3,marginBottom:20,lineHeight:1.5}}>
          Customise each category: add your own activities, subjects, foods, and more.
        </div>
        {sections.map(sec=>(
          <div key={sec.title} style={{marginBottom:16}}>
            <div style={{fontSize:13,fontWeight:700,color:sec.color,marginBottom:8,letterSpacing:.3}}>{sec.title.toUpperCase()}</div>
            <Card style={{padding:'0 16px'}}>
              {sec.items.map(it=>(
                <SettingRow key={it} label={it} onPress={()=>navigate('custom_list')}/>
              ))}
            </Card>
          </div>
        ))}
      </Scrollable>
    </Screen>
  );
}

// ── Custom List Editor ────────────────────────────────────────────────────
function ScrCustomList() {
  const { goBack } = useApp();
  const [items, setItems] = React.useState([
    {id:1,name:'Subhan-Allah',ar:'سبحان الله',def:true},
    {id:2,name:'Alhamdulillah',ar:'الحمد لله',def:true},
    {id:3,name:'Allahu Akbar',ar:'الله أكبر',def:true},
    {id:4,name:'Astaghfirullah',ar:'أستغفر الله',def:true},
    {id:5,name:'Morning Hisn',ar:null,def:false},
    {id:6,name:'Evening Hisn',ar:null,def:false},
  ]);
  const [adding, setAdding] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  return (
    <Screen>
      <TopBar title="Dhikr types" left={<IconBtn name="back" onPress={goBack}/>}
        right={<IconBtn name="plus" onPress={()=>setAdding(true)} color={tok.em}/>}/>
      <Scrollable>
        <div style={{fontSize:13,color:tok.ink3,marginBottom:16}}>Default items cannot be deleted. Your custom items can be edited or removed.</div>
        {adding && (
          <Card style={{marginBottom:16,padding:'14px 16px',border:`2px solid ${tok.em}`}}>
            <Inp label="Name" placeholder="e.g. Ayat al-Kursi" value={newName} onChange={setNewName}/>
            <div style={{display:'flex',gap:8}}>
              <div style={{flex:1}}><Btn size="md" variant="ghost" onPress={()=>setAdding(false)}>Cancel</Btn></div>
              <div style={{flex:1}}><Btn size="md" onPress={()=>{
                if(newName.trim()){setItems(i=>[...i,{id:Date.now(),name:newName.trim(),ar:null,def:false}]);}
                setNewName('');setAdding(false);
              }}>Add</Btn></div>
            </div>
          </Card>
        )}
        <Card style={{padding:'0 16px'}}>
          {items.map((it,i)=>(
            <div key={it.id} style={{display:'flex',alignItems:'center',padding:'12px 0',borderBottom:i<items.length-1?`1px solid ${tok.crB}`:'none'}}>
              <div style={{flex:1}}>
                <div style={{fontSize:14,fontWeight:600,color:tok.ink7}}>{it.name}</div>
                {it.ar && <div style={{fontFamily:tok.fa,fontSize:13,color:tok.ink3,direction:'rtl'}}>{it.ar}</div>}
              </div>
              {it.def
                ? <span style={{fontSize:11,fontWeight:700,color:tok.ink3,background:tok.cr100,padding:'3px 8px',borderRadius:6}}>default</span>
                : <div style={{display:'flex',gap:8}}>
                    <IconBtn name="edit" size={16} color={tok.ink3}/>
                    <IconBtn name="trash" size={16} color={tok.ro} onPress={()=>setItems(items.filter(x=>x.id!==it.id))}/>
                  </div>
              }
            </div>
          ))}
        </Card>
      </Scrollable>
    </Screen>
  );
}

// ── Notifications ─────────────────────────────────────────────────────────
function ScrNotifications() {
  const { goBack } = useApp();
  const [athanOn, setAthanOn] = React.useState({ Fajr:true,Zuhr:true,Asr:true,Maghrib:false,Isha:true });
  const [reminders, setRem] = React.useState({ morning:true, evening:true, quran:true, muhasabah:true, weekly:false });
  const toggleAthan = p => setAthanOn(s=>({...s,[p]:!s[p]}));
  const toggleRem   = k => setRem(s=>({...s,[k]:!s[k]}));
  return (
    <Screen>
      <TopBar title="Notifications" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <div style={{marginBottom:6,fontSize:12,fontWeight:700,color:tok.ink3,letterSpacing:.5}}>ATHAN</div>
        <Card style={{padding:'0 16px',marginBottom:20}}>
          {PRAYERS.map(p=>(
            <div key={p} style={{display:'flex',alignItems:'center',padding:'12px 0',borderBottom:`1px solid ${tok.crB}`}}>
              <div style={{flex:1}}>
                <div style={{fontSize:15,fontWeight:600,color:tok.ink7}}>{p} · {PRAYER_TIMES[p]}</div>
                <div style={{fontSize:12,color:tok.ink3,marginTop:1}}>Athan sound · 5 min before</div>
              </div>
              <Toggle on={athanOn[p]} onToggle={()=>toggleAthan(p)}/>
            </div>
          ))}
        </Card>
        <div style={{marginBottom:6,fontSize:12,fontWeight:700,color:tok.ink3,letterSpacing:.5}}>GENTLE REMINDERS</div>
        <Card style={{padding:'0 16px',marginBottom:16}}>
          {[
            {k:'morning',l:'Morning Azkar',s:'After Fajr'},
            {k:'evening',l:'Evening Azkar',s:'Before Maghrib'},
            {k:'quran',  l:'Quran reminder',s:'8:00 pm'},
            {k:'muhasabah',l:'Daily muhasabah',s:'10:30 pm · before bed'},
            {k:'weekly', l:'Weekly reflection',s:'Sunday 9:00 pm'},
          ].map(r=>(
            <div key={r.k} style={{display:'flex',alignItems:'center',padding:'12px 0',borderBottom:`1px solid ${tok.crB}`}}>
              <div style={{flex:1}}>
                <div style={{fontSize:15,fontWeight:600,color:tok.ink7}}>{r.l}</div>
                <div style={{fontSize:12,color:tok.ink3,marginTop:1}}>{r.s}</div>
              </div>
              <Toggle on={reminders[r.k]} onToggle={()=>toggleRem(r.k)}/>
            </div>
          ))}
        </Card>
      </Scrollable>
    </Screen>
  );
}

// ── Privacy & Data ────────────────────────────────────────────────────────
function ScrPrivacy() {
  const { goBack, navigate, showToast } = useApp();
  return (
    <Screen>
      <TopBar title="Privacy & data" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <div style={{
          borderRadius:16,padding:'16px',marginBottom:20,
          background:tok.em50,border:`1px solid ${tok.em200}`,
          display:'flex',gap:12,alignItems:'flex-start',
        }}>
          <Icon name="shield" size={28} color={tok.em}/>
          <div>
            <div style={{fontSize:16,fontWeight:700,color:tok.em}}>Your data is yours</div>
            <div style={{fontSize:13,color:tok.em,marginTop:4,lineHeight:1.5}}>Encrypted in transit · never sold · stored securely on cloud servers · GDPR compliant</div>
          </div>
        </div>
        <Card style={{padding:'0 16px',marginBottom:16}}>
          <SettingRow icon="eye"      label="View my data"     sub="Everything we store — JSON"   onPress={()=>showToast('Opening data viewer…')}/>
          <SettingRow icon="download" label="Download my data" sub="Export all logs as CSV"        onPress={()=>showToast('Preparing download…')}/>
          <SettingRow icon="lock"     label="Change password"  sub=""                              onPress={()=>navigate('forgot')}/>
          <SettingRow icon="trash"    label="Delete account"   sub="Permanent · irreversible"      onPress={()=>navigate('delete_account')} danger/>
        </Card>
        <div style={{fontSize:12,color:tok.ink3,lineHeight:1.6,padding:'0 4px'}}>
          Data is deleted within 30 days of account removal. For questions email <span style={{color:tok.em,fontWeight:600}}>privacy@muhasabah.app</span>
        </div>
      </Scrollable>
    </Screen>
  );
}

// ── Delete Account ────────────────────────────────────────────────────────
function ScrDeleteAccount() {
  const { goBack } = useApp();
  const [typed, setTyped]   = React.useState('');
  const [pass, setPass]     = React.useState('');
  const [otp, setOtp]       = React.useState('');
  const [step, setStep]     = React.useState(0);
  const valid = typed==='DELETE' && pass.length>=6;
  return (
    <Screen>
      <TopBar title="Delete account" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        <div style={{borderRadius:14,padding:'14px 16px',marginBottom:20,background:tok.roS,border:`1px solid ${tok.ro}30`}}>
          <div style={{fontSize:16,fontWeight:700,color:tok.ro,marginBottom:4}}>⚠ This cannot be undone</div>
          <div style={{fontSize:13,color:tok.ink7,lineHeight:1.5}}>All logs, reflections and your profile will be permanently removed. A confirmation email will be sent.</div>
        </div>
        <Inp label='Type "DELETE" to confirm' required placeholder="DELETE" value={typed} onChange={setTyped}
          note={typed&&typed!=='DELETE'?'Must be uppercase "DELETE"':undefined}/>
        <Inp label="Re-enter password" required placeholder="••••••••" value={pass} onChange={setPass} type="password" icon="lock"/>
        <div style={{height:4}}/>
        <Btn variant="danger" onPress={()=>setStep(1)} disabled={!valid}>Delete my account permanently</Btn>
        <div style={{height:10}}/>
        <Btn variant="ghost" onPress={goBack}>Cancel — keep my account</Btn>
        {step===1 && (
          <div style={{marginTop:16,padding:'14px 16px',borderRadius:14,background:tok.em50,border:`1px solid ${tok.em200}`}}>
            <div style={{fontSize:13,fontWeight:700,color:tok.em,marginBottom:8}}>OTP sent to your email</div>
            <Inp placeholder="Enter 6-digit code" value={otp} onChange={setOtp} type="number"/>
            <Btn variant="danger" disabled={otp.length!==6}>Confirm deletion</Btn>
          </div>
        )}
      </Scrollable>
    </Screen>
  );
}

// ── Help ──────────────────────────────────────────────────────────────────
function ScrHelp() {
  const { goBack } = useApp();
  const [q, setQ] = React.useState('');
  const faqs = [
    'How do I log a prayer?',
    'Changing prayer calculation method',
    'Can I backdate an entry?',
    'Glossary — Qada, Khushu, Dhikr',
    'Exporting all my data',
    'What is the gentle streak?',
    'Is my data shared with anyone?',
    'How do I delete my account?',
  ];
  const filtered = q ? faqs.filter(f=>f.toLowerCase().includes(q.toLowerCase())) : faqs;
  return (
    <Screen>
      <TopBar title="Help & Support" left={<IconBtn name="back" onPress={goBack}/>}/>
      <Scrollable>
        {/* Search */}
        <div style={{display:'flex',alignItems:'center',gap:10,padding:'0 14px',height:48,borderRadius:14,background:'#fff',border:`1.5px solid ${tok.crB}`,marginBottom:20}}>
          <Icon name="search" size={16} color={tok.ink3}/>
          <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search articles…"
            style={{flex:1,border:'none',outline:'none',fontFamily:tok.f,fontSize:14,background:'transparent',color:tok.ink7}}/>
        </div>
        <SectionHeader title="Popular articles"/>
        <Card style={{padding:'0 16px',marginBottom:20}}>
          {filtered.map((f,i)=>(
            <SettingRow key={i} label={f} onPress={()=>{}} right={<Icon name="chevron" size={16} color={tok.ink2}/>}/>
          ))}
        </Card>
        <Btn icon="mail" onPress={()=>{}}>Contact support</Btn>
        <div style={{display:'flex',gap:10,marginTop:10}}>
          <div style={{flex:1}}><Btn variant="secondary" onPress={()=>{}}>Report bug</Btn></div>
          <div style={{flex:1}}><Btn variant="secondary" onPress={()=>{}}>Feature request</Btn></div>
        </div>
        <div style={{textAlign:'center',marginTop:20,fontSize:12,color:tok.ink3}}>support@muhasabah.app</div>
      </Scrollable>
    </Screen>
  );
}

Object.assign(window, { ScrMe, ScrAccount, ScrPrayerTimes, ScrTrackingPrefs, ScrCustomList, ScrNotifications, ScrPrivacy, ScrDeleteAccount, ScrHelp });
